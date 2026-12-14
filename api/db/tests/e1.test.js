// Cenários AC01-AC10 da especificação, no nível do banco.
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { admin, as, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a;
const sessions = [];
async function user(name, tz) {
  const s = await createUser(a, name, tz);
  sessions.push(s);
  return s;
}
// A API confere o objeto no bucket e marca a mídia como enviada (papel de serviço).
async function markUploaded(mediaId, size = 1000, mime = 'image/jpeg') {
  return (await a.query('select public.dc_mark_media_uploaded($1, $2, $3) as r', [mediaId, size, mime])).rows[0].r;
}

beforeAll(async () => {
  resetDatabase();
  a = await admin();
});
afterAll(async () => {
  for (const s of sessions) await s.end();
  await a.end();
});

describe('perfil (RF01, RF05)', () => {
  it('normaliza o nome, remove invisíveis e aceita acentos', async () => {
    const le = await user('  Lê​  ', 'America/New_York');
    const [p] = await le.rows('select display_name from public.profiles where id = $1', [le.id]);
    expect(p.display_name).toBe('Lê'); // NFC, sem espaço de largura zero
  });
  it('recusa fuso que não é IANA', async () => {
    const u = await user('X');
    await expect(u.rpc('save_profile', 'X', 'pt-BR', 'PST', 'h23', null)).rejects.toThrow('dc:invalid_time_zone');
  });
});

describe('convite e pareamento (RF02)', () => {
  it('AC01/AC03: ativa só depois de pedido + confirmação do emissor; nada é liberado antes', async () => {
    const naka = await user('Naka', 'America/Los_Angeles');
    const le = await user('Lê', 'America/New_York');
    const inv = await naka.rpc('create_invite');
    expect(inv.status).toBe('ok');
    expect(inv.code).toMatch(/^[A-Z2-9]{8}$/);

    const preview = await le.rpc('preview_invite', inv.code.toLowerCase().replace(/(.{4})/, '$1-'));
    expect(preview).toMatchObject({ status: 'issued', issuer_name: 'Naka' });

    const claim = await le.rpc('claim_invite', inv.token);
    expect(claim.status).toBe('claimed');
    expect((await le.rpc('my_space')).status).toBe('none');
    expect(await le.rows('select * from public.list_moments()')).toHaveLength(0);
    expect(await le.rows('select * from public.couple_spaces')).toHaveLength(0);

    expect((await naka.rpc('pending_claim')).claimant_name).toBe('Lê');
    const done = await naka.rpc('confirm_pairing', claim.invite_id);
    expect(done.status).toBe('active');
    const mine = await le.rpc('my_space');
    expect(mine).toMatchObject({ status: 'active', partner: { display_name: 'Naka', time_zone: 'America/Los_Angeles' } });
  });

  it('não aceita o próprio convite', async () => {
    const u = await user('Solo');
    const inv = await u.rpc('create_invite');
    expect((await u.rpc('claim_invite', inv.token)).status).toBe('own_invite');
  });

  it('AC02: expirado, revogado (reemitido), usado ou reivindicado por outra pessoa não ativa', async () => {
    const x = await user('X1');
    const y = await user('Y1');
    const z = await user('Z1');

    const first = await x.rpc('create_invite');
    await a.query(`update public.pairing_attempts set attempted_at = now() - interval '1 minute' where user_id = $1`, [x.id]);
    const second = await x.rpc('create_invite');
    expect((await y.rpc('claim_invite', first.token)).status).toBe('revoked');

    const c = await y.rpc('claim_invite', second.code);
    expect(c.status).toBe('claimed');
    expect((await z.rpc('claim_invite', second.token)).status).toBe('claimed_by_other');

    await a.query(`update public.pairing_invites set expires_at = now() - interval '1 second' where id = $1`, [c.invite_id]);
    expect((await x.rpc('confirm_pairing', c.invite_id)).status).toBe('expired');
    expect((await y.rpc('claim_invite', second.token)).status).toBe('expired');
    expect((await y.rpc('my_space')).status).toBe('none');
  });

  it('reemissão respeita o intervalo mínimo', async () => {
    const u = await user('Pressa');
    expect((await u.rpc('create_invite')).status).toBe('ok');
    expect((await u.rpc('create_invite')).status).toBe('too_soon');
  });

  it('claim vencido pede nova tentativa e o convite volta a aceitar pedido', async () => {
    const x = await user('X2');
    const y = await user('Y2');
    const inv = await x.rpc('create_invite');
    const c = await y.rpc('claim_invite', inv.token);
    await a.query(`update public.pairing_invites set claim_expires_at = now() - interval '1 second' where id = $1`, [c.invite_id]);
    expect((await x.rpc('confirm_pairing', c.invite_id)).status).toBe('claim_expired');
    expect((await y.rpc('claim_invite', inv.token)).status).toBe('claimed');
    expect((await x.rpc('confirm_pairing', c.invite_id)).status).toBe('active');
  });

  it('limita tentativas erradas por conta (sem enumeração livre)', async () => {
    const u = await user('Curioso');
    for (let i = 0; i < 10; i++) expect((await u.rpc('claim_invite', 'ZZZZZZZZ')).status).toBe('not_found');
    expect((await u.rpc('claim_invite', 'ZZZZZZZZ')).status).toBe('rate_limited');
    const [{ n }] = await a.query(`select count(*)::int n from public.pairing_attempts where user_id = $1`, [u.id])
      .then((r) => r.rows);
    expect(n).toBe(10); // o segredo tentado nunca é gravado
  });

  it('AC04: convites cruzados confirmados ao mesmo tempo resultam em um único espaço', async () => {
    const p = await user('P');
    const q = await user('Q');
    const ip = await p.rpc('create_invite');
    const iq = await q.rpc('create_invite');
    const cq = await q.rpc('claim_invite', ip.token); // Q pede no espaço de P
    const cp = await p.rpc('claim_invite', iq.token); // P pede no espaço de Q
    const [r1, r2] = await Promise.all([
      p.rpc('confirm_pairing', cq.invite_id),
      q.rpc('confirm_pairing', cp.invite_id),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual(['active', 'already_connected']);
    const [{ n }] = (await a.query(
      `select count(*)::int n from public.space_members where user_id in ($1, $2) and state = 'active'`, [p.id, q.id])).rows;
    expect(n).toBe(2);
    expect((await p.rpc('my_space')).space_id).toBe((await q.rpc('my_space')).space_id);
  });

  it('AC04: a mesma pessoa reivindica dois convites e os dois emissores confirmam juntos', async () => {
    const e1 = await user('E1');
    const e2 = await user('E2');
    const c = await user('C');
    const i1 = await e1.rpc('create_invite');
    const i2 = await e2.rpc('create_invite');
    const c1 = await c.rpc('claim_invite', i1.token);
    const c2 = await c.rpc('claim_invite', i2.token);
    const res = await Promise.all([e1.rpc('confirm_pairing', c1.invite_id), e2.rpc('confirm_pairing', c2.invite_id)]);
    expect(res.filter((r) => r.status === 'active')).toHaveLength(1);
    const [{ n }] = (await a.query(
      `select count(*)::int n from public.space_members where user_id = $1 and state = 'active'`, [c.id])).rows;
    expect(n).toBe(1);
  });

  it('quem já tem vínculo não reivindica outro convite', async () => {
    const x = await user('X3');
    const y = await user('Y3');
    const z = await user('Z3');
    await pair(x, y);
    const iz = await z.rpc('create_invite');
    expect((await y.rpc('claim_invite', iz.token)).status).toBe('already_bonded');
  });
});

describe('momentos e reações (RF03, RF04, RF07)', () => {
  let naka, le, spaceId;
  beforeAll(async () => {
    naka = await user('Naka2', 'America/Los_Angeles');
    le = await user('Lê2', 'America/New_York');
    ({ spaceId } = await pair(naka, le));
  });

  it('AC07: retry com a mesma identidade devolve o mesmo momento, sem duplicar', async () => {
    const id = uuid();
    const r1 = await naka.rpc('publish_moment', id, spaceId, 'Bom dia ☕', null);
    const r2 = await naka.rpc('publish_moment', id, spaceId, 'Bom dia ☕', null);
    expect(r1.status).toBe('published');
    expect(r2).toMatchObject({ status: 'published', duplicate: true, published_seq: r1.published_seq });
    expect((await naka.rpc('publish_moment', id, spaceId, 'outro texto', null)).status).toBe('conflict');
    const [{ n }] = (await a.query('select count(*)::int n from public.moments where id = $1', [id])).rows;
    expect(n).toBe(1);
  });

  it('AC08: exclusão vence retry antigo; tombstone sem conteúdo', async () => {
    const id = uuid();
    await le.rpc('publish_moment', id, spaceId, 'apagar', null);
    expect((await naka.rpc('delete_moment', id).catch((e) => e.message))).toBe('dc:not_author');
    await le.rpc('delete_moment', id);
    expect((await le.rpc('publish_moment', id, spaceId, 'apagar', null)).status).toBe('deleted');
    const [row] = (await a.query('select body, media_id, state from public.moments where id = $1', [id])).rows;
    expect(row).toEqual({ body: null, media_id: null, state: 'deleted' });
    const ids = (await naka.rows('select id from public.list_moments()')).map((r) => r.id);
    expect(ids).not.toContain(id);
  });

  it('exclusão antes da criação chegar impede a criação posterior', async () => {
    const id = uuid();
    await le.rpc('delete_moment', id);
    expect((await le.rpc('publish_moment', id, spaceId, 'atrasado', null)).status).toBe('deleted');
  });

  it('foto: só publica com objeto no caminho reservado e dentro do limite', async () => {
    const mediaId = uuid();
    const reg = await naka.rpc('register_media', mediaId, spaceId);
    expect(reg.path).toBe(`${spaceId}/${naka.id}/${mediaId}`);
    const id = uuid();
    expect((await naka.rpc('publish_moment', id, spaceId, 'foto', mediaId)).status).toBe('media_missing');
    expect(await markUploaded(mediaId, 6 * 1024 * 1024)).toBe('media_invalid');
    expect(await markUploaded(mediaId, 1000, 'image/gif')).toBe('media_invalid');
    expect(await markUploaded(mediaId, 120000)).toBe('ok');
    expect(await le.rpc('dc_can_read_object', reg.path)).toBe(false); // ainda não publicada
    expect((await naka.rpc('publish_moment', id, spaceId, 'foto', mediaId)).status).toBe('published');
    // O parceiro pode ler o objeto; um terceiro não; ninguém além do dono sobe nesse caminho.
    expect(await le.rpc('dc_can_read_object', reg.path)).toBe(true);
    const stranger = await user('Estranho');
    expect(await stranger.rpc('dc_can_read_object', reg.path)).toBe(false);
    expect(await le.rpc('dc_can_upload_object', reg.path)).toBe(false);
    // Excluir revoga leituras futuras da mídia.
    await naka.rpc('delete_moment', id);
    expect(await le.rpc('dc_can_read_object', reg.path)).toBe(false);
  });

  it('AC09: reação é estado desejado; repetir não alterna; versão antiga dá conflito', async () => {
    const id = uuid();
    await le.rpc('publish_moment', id, spaceId, 'reaja', null);
    await expect(le.rpc('set_reaction', id, true, 0)).rejects.toThrow('dc:own_moment');

    const r1 = await naka.rpc('set_reaction', id, true, 0);
    expect(r1).toMatchObject({ status: 'ok', active: true, version: 1 });
    expect(await naka.rpc('set_reaction', id, true, 0)).toMatchObject({ status: 'ok', active: true, version: 1 });
    const off = await naka.rpc('set_reaction', id, false, 1);
    expect(off).toMatchObject({ status: 'ok', active: false, version: 2 });
    // Resposta antiga chegando depois (base 1, quer ativar): conflito, o app reaplica a intenção vigente.
    expect(await naka.rpc('set_reaction', id, true, 1)).toMatchObject({ status: 'conflict', active: false, version: 2 });

    const [row] = await le.rows('select partner_reacted from public.list_moments() where id = $1', [id]);
    expect(row.partner_reacted).toBe(false);
    await naka.rpc('set_reaction', id, true, 2);
    const [row2] = await le.rows('select partner_reacted from public.list_moments() where id = $1', [id]);
    expect(row2.partner_reacted).toBe(true);
  });

  it('RF07: paginação por cursor não repete nem perde itens com novas publicações', async () => {
    for (let i = 0; i < 25; i++) await naka.rpc('publish_moment', uuid(), spaceId, `m${i}`, null);
    const page1 = await le.rows('select id, published_seq from public.list_moments(null, 20)');
    expect(page1).toHaveLength(20);
    await naka.rpc('publish_moment', uuid(), spaceId, 'chegou no meio', null);
    const cursor = page1.at(-1).published_seq;
    const page2 = await le.rows('select id from public.list_moments($1, 20)', [cursor]);
    const all = [...page1.map((r) => r.id), ...page2.map((r) => r.id)];
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('encerrar vínculo (RF09) e filas antigas (AC10)', () => {
  it('ex-parceiro perde acesso; autor mantém o próprio arquivo; fila antiga não vai para nova parceria', async () => {
    const x = await user('Ana');
    const y = await user('Bia');
    const z = await user('Cris');
    const { spaceId } = await pair(x, y);
    const mx = uuid();
    const my = uuid();
    await x.rpc('publish_moment', mx, spaceId, 'de Ana', null);
    await y.rpc('publish_moment', my, spaceId, 'de Bia', null);

    expect((await y.rpc('end_space', spaceId)).status).toBe('ended');
    expect((await x.rpc('my_space')).status).toBe('none');

    // Ana não lê mais o momento de Bia, mas lê o seu.
    const visible = (await x.rows('select id from public.moments')).map((r) => r.id);
    expect(visible).toContain(mx);
    expect(visible).not.toContain(my);
    expect(await x.rows('select * from public.list_moments()')).toHaveLength(0);

    await a.query(`update public.pairing_attempts set attempted_at = now() - interval '1 hour' where user_id = $1`, [x.id]);
    // Nova parceria Ana + Cris. Um item da fila antiga de Ana (espaço anterior) não é enviado.
    const { spaceId: s2 } = await pair(x, z);
    expect(s2).not.toBe(spaceId);
    expect((await x.rpc('publish_moment', uuid(), spaceId, 'fila antiga', null)).status).toBe('bond_not_active');
    expect((await z.rows('select * from public.list_moments()'))).toHaveLength(0);
    expect((await z.rows('select id from public.moments')).map((r) => r.id)).not.toContain(mx);
  });
});
