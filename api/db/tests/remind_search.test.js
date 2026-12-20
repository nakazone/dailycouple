// Lembrar o par da pergunta do dia e busca em Momentos.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a, naka, le, stranger, spaceId;
beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/New_York');
  stranger = await createUser(a, 'Outra', 'America/Chicago');
  spaceId = (await pair(naka, le)).spaceId;
});
afterAll(async () => {
  for (const c of [naka, le, stranger, a]) await c.end();
});

describe('lembrar o par da pergunta', () => {
  it('só depois de responder, uma vez por dia, e não se o par já respondeu', async () => {
    const q = await naka.rpc('today_question');
    expect((await naka.rpc('remind_question', q.day)).status).toBe('answer_first');
    await naka.rpc('answer_question', q.day, 'Praia');
    const before = (await a.query(`select count(*)::int n from public.notification_intents where category = 'question'`)).rows[0].n;
    expect((await naka.rpc('remind_question', q.day)).status).toBe('ok');
    expect(await naka.rpc('question_reminded', q.day)).toBe(true);
    expect((await naka.rpc('remind_question', q.day)).status).toBe('already_reminded');
    const after = (await a.query(`select count(*)::int n from public.notification_intents where category = 'question'`)).rows[0].n;
    expect(after).toBe(before + 1);
    await le.rpc('answer_question', q.day, 'Montanha');
    expect((await le.rpc('remind_question', q.day)).status).toBe('already_answered');
    expect((await naka.rpc('remind_question', '2000-01-01')).status).toBe('day_closed');
    expect((await stranger.rpc('remind_question', q.day)).status).toBe('bond_not_active');
  });
});

const search = (u, term) => u.rows('select * from public.search_moments($1, 30)', [term]);

describe('busca em momentos', () => {
  it('acha sem acento e sem maiúscula, só no espaço do casal', async () => {
    await naka.rpc('publish_moment', uuid(), spaceId, 'Café da manhã em São Paulo', null);
    await le.rpc('publish_moment', uuid(), spaceId, 'Saudade do CAFE de domingo', null);
    await le.rpc('publish_moment', uuid(), spaceId, 'Chuva hoje', null);
    const r = await search(naka, 'cafe');
    expect(r.map((m) => m.body).sort()).toEqual(['Café da manhã em São Paulo', 'Saudade do CAFE de domingo']);
    expect(await search(naka, 'sao paulo')).toHaveLength(1);
    expect(await search(naka, 'c')).toHaveLength(0);
    expect(await search(naka, '100%')).toHaveLength(0);
    expect(await search(stranger, 'cafe')).toHaveLength(0);
  });
});

describe('foto da última vez juntos', () => {
  it('pega a foto publicada durante o último reencontro passado', async () => {
    expect(await naka.rpc('last_together_photo')).toBeNull();
    // Reencontro confirmado há 3 dias, direto no banco.
    const plan = uuid(); const rev = uuid();
    await a.query(`insert into public.plans(id, space_id, created_by, state, version) values ($1, $2, (select user_id from public.space_members where space_id = $2 limit 1), 'confirmed', 1)`, [plan, spaceId]);
    await a.query(`insert into public.plan_revisions(id, plan_id, rev_no, proposer_id, kind, activity, local_date, ref_zone, content_hash)
                   values ($1, $2, 1, (select created_by from public.plans where id = $2), 'in_person', 'Visita', (now() - interval '3 days')::date, 'UTC', '\\x00')`, [rev, plan]);
    await a.query('update public.plans set confirmed_revision_id = $1 where id = $2', [rev, plan]);
    const m = uuid();
    const reg = await le.rpc('register_media', m, spaceId);
    await a.query(`select public.dc_mark_media_uploaded($1, 1000, 'image/jpeg')`, [m]);
    const mid = uuid();
    await le.rpc('publish_moment', mid, spaceId, 'Juntos', m);
    await a.query(`update public.moments set published_at = now() - interval '2 days' where id = $1`, [mid]);
    const r = await naka.rpc('last_together_photo');
    expect(r.media_path).toBe(reg.path);
    expect(r.moment_id).toBe(mid);
    expect(await stranger.rpc('last_together_photo')).toBeNull();
  });
});

describe('reação com figurinha', () => {
  it('o par reage com figurinha; o autor vê; sem contagem e sem reagir ao próprio momento', async () => {
    const mid = uuid();
    await naka.rpc('publish_moment', mid, spaceId, 'Pôr do sol', null);
    expect(await naka.rpc('moment_stickers', mid)).toEqual({ mine: null, partner: null });
    expect((await le.rpc('set_reaction_sticker', mid, 'saudade')).status).toBe('ok');
    expect(await naka.rpc('moment_stickers', mid)).toEqual({ mine: null, partner: 'saudade' });
    expect((await le.rpc('set_reaction_sticker', mid, 'te_amo')).sticker).toBe('te_amo');
    expect((await le.rpc('moment_stickers', mid)).mine).toBe('te_amo');
    await expect(naka.rpc('set_reaction_sticker', mid, 'saudade')).rejects.toThrow(/dc:own_moment/);
    await expect(le.rpc('set_reaction_sticker', mid, 'pago')).rejects.toThrow(/dc:invalid_sticker/);
    expect(await stranger.rpc('moment_stickers', mid)).toBeNull();
    const rows = await naka.rows('select partner_reacted from public.list_moments(null, 50) where id = $1', [mid]);
    expect(rows[0].partner_reacted).toBe(true);
  });
});
