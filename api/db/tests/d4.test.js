// D4/D5 e extras: música, séries e filmes, localização, contexto, cuidados, cartas, visita, fase.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a, naka, le, carol, spaceId;
const sessions = [];

beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/New_York');
  carol = await createUser(a, 'Carol');
  sessions.push(naka, le, carol);
  ({ spaceId } = await pair(naka, le));
});
afterAll(async () => {
  for (const s of sessions) await s.end();
  await a.end();
});

const now = () => new Date().toISOString();

describe('música', () => {
  it('link com dedicatória aparece ao par; provedor reconhecido; nunca para terceiros', async () => {
    const id = uuid();
    await naka.rpc('share_music', id, 'https://open.spotify.com/track/abc', 'Nossa música', 'Lembrei de você', null);
    await naka.rpc('share_music', id, 'https://open.spotify.com/track/abc', 'Nossa música', 'Lembrei de você', null);
    const seen = await le.rpc('list_music');
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ provider: 'spotify', dedication: 'Lembrei de você', mine: false });
    expect(await carol.rpc('list_music')).toEqual([]);
    await expect(naka.rpc('share_music', uuid(), 'http://inseguro.com', null, null, null)).rejects.toThrow(/invalid_url/);
    await le.rpc('delete_music_share', id); // só o autor apaga
    expect(await le.rpc('list_music')).toHaveLength(1);
    await naka.rpc('delete_music_share', id);
    expect(await le.rpc('list_music')).toEqual([]);
  });

  it('guarda a capa do Spotify e recusa imagem de outro lugar', async () => {
    const id = uuid();
    await naka.rpc('share_music', id, 'https://open.spotify.com/track/abc', 'Capa', null, null, 'https://i.scdn.co/image/ab67616d0000485172cc8a2b');
    expect((await le.rpc('list_music'))[0].image).toBe('https://i.scdn.co/image/ab67616d0000485172cc8a2b');
    await expect(naka.rpc('share_music', uuid(), 'https://open.spotify.com/track/x', null, null, null, 'https://evil.example/x.png')).rejects.toThrow(/invalid_url/);
    await naka.rpc('delete_music_share', id);
    expect((await a.query('select image_url from public.music_shares where id = $1', [id])).rows[0].image_url).toBeNull();
  });
});

describe('séries e filmes', () => {
  it('progresso é individual e só aparece com compartilhamento; anti-spoiler na API (T48, T49)', async () => {
    const id = uuid();
    await naka.rpc('save_watch_entry', id, null, 'series', 'Dark', null, 'watching');
    await naka.rpc('set_watch_progress', id, 1, 3, true);
    let e = (await le.rpc('list_watch')).find((x) => x.id === id);
    expect(e.my_last).toBeNull();
    expect(e.partner_shares).toBe(false);
    expect(e.partner_last).toBeNull();
    await naka.rpc('set_watch_sharing', id, true, true);
    e = (await le.rpc('list_watch')).find((x) => x.id === id);
    // Lê não viu nada e esconde spoilers: sabe só que o par está à frente.
    expect(e.partner_ahead).toBe(true);
    expect(e.partner_last).toBeNull();
    expect(JSON.stringify(e)).not.toContain('S01E03');
    await le.rpc('set_watch_sharing', id, true, false);
    e = (await le.rpc('list_watch')).find((x) => x.id === id);
    expect(e.partner_last).toMatchObject({ season: 1, episode: 3 });
    expect(e.next_common).toEqual({ season: 1, episode: 1 });
    await le.rpc('set_watch_progress', id, 1, 2, true);
    e = (await le.rpc('list_watch')).find((x) => x.id === id);
    expect(e.next_common).toEqual({ season: 1, episode: 3 });
  });

  it('marcar sozinho não avança o par; sessão conjunta só com as duas confirmações (T51)', async () => {
    const id = uuid();
    await le.rpc('save_watch_entry', id, null, 'series', 'Severance', null, 'want');
    await le.rpc('set_watch_progress', id, 1, 1, true);
    const naka1 = (await naka.rpc('list_watch')).find((x) => x.id === id);
    expect(naka1.my_last).toBeNull();
    const sid = uuid();
    await le.rpc('propose_watch_session', sid, id, 1, 2, null);
    let rows = (await a.query('select * from public.user_watch_progress where entry_id = $1 and unit_key = $2', [id, 'S01E02'])).rows;
    expect(rows).toHaveLength(0);
    await naka.rpc('confirm_watch_session', sid, true);
    rows = (await a.query('select user_id from public.user_watch_progress where entry_id = $1 and unit_key = $2', [id, 'S01E02'])).rows;
    expect(rows.map((r) => r.user_id).sort()).toEqual([naka.id, le.id].sort());
    await expect(carol.rpc('confirm_watch_session', sid, true)).rejects.toThrow(/not_found/);
  });
});

describe('localização', () => {
  it('check-in tem validade; par vê só o último ponto; parar apaga (T52, T53)', async () => {
    expect(await le.rpc('partner_location')).toEqual({ status: 'none' });
    const r = await naka.rpc('location_checkin', 34.05, -118.25, 30, now(), 15);
    expect(r.status).toBe('ok');
    const p = await le.rpc('partner_location');
    expect(p).toMatchObject({ status: 'ok', mode: 'checkin', accuracy_m: 30 });
    expect(await carol.rpc('partner_location')).toEqual({ status: 'none' });
    expect(await naka.rpc('partner_location')).toEqual({ status: 'none' });
    await expect(naka.rpc('location_checkin', 1, 1, 10, now(), 120)).rejects.toThrow(/invalid_duration/);
    await naka.rpc('stop_location_sharing');
    expect(await le.rpc('partner_location')).toEqual({ status: 'none' });
    expect((await a.query('select * from public.latest_locations where owner_id = $1', [naka.id])).rows).toHaveLength(0);
  });

  it('sessão temporária: amostra velha, relógio adiantado, sequência e epoch antiga são recusadas (T55)', async () => {
    const s1 = await naka.rpc('start_location_session', 30, 'device-aaaaaaaa');
    const old = new Date(Date.now() - 10 * 60e3).toISOString();
    const future = new Date(Date.now() + 5 * 60e3).toISOString();
    expect((await naka.rpc('publish_location_point', s1.session_id, s1.epoch, 1, old, 1, 1, 10)).status).toBe('sample_too_old');
    expect((await naka.rpc('publish_location_point', s1.session_id, s1.epoch, 1, future, 1, 1, 10)).status).toBe('clock_skew');
    const t = now();
    expect((await naka.rpc('publish_location_point', s1.session_id, s1.epoch, 2, t, 10, 20, 15)).status).toBe('ok');
    expect((await naka.rpc('publish_location_point', s1.session_id, s1.epoch, 2, t, 10, 20, 15)).duplicate).toBe(true);
    expect((await naka.rpc('publish_location_point', s1.session_id, s1.epoch, 1, now(), 11, 21, 15)).status).toBe('stale_sequence');
    // Nova sessão em outro aparelho: a anterior não volta.
    const s2 = await naka.rpc('start_location_session', 30, 'device-bbbbbbbb');
    expect(s2.epoch).toBeGreaterThan(s1.epoch);
    expect((await naka.rpc('publish_location_point', s1.session_id, s1.epoch, 3, now(), 12, 22, 15)).status).toBe('location_expired');
    expect((await naka.rpc('renew_location_session', s1.session_id, s1.epoch)).status).toBe('location_expired');
    expect((await le.rpc('partner_location')).status).toBe('none');
    expect((await naka.rpc('publish_location_point', s2.session_id, s2.epoch, 1, now(), 12, 22, 15)).status).toBe('ok');
    expect((await le.rpc('partner_location')).lat).toBe(12);
    expect((await naka.rpc('my_location_state')).active).toBe(true);
  });

  it('ponto vencido some para o par mesmo sem limpeza (T56)', async () => {
    await a.query(`update public.latest_locations set expires_at = now() - interval '1 second' where owner_id = $1`, [naka.id]);
    expect(await le.rpc('partner_location')).toEqual({ status: 'none' });
    await naka.rpc('stop_location_sharing');
  });
});

describe('contexto, cuidados, cartas, visita, fase', () => {
  it('cartão de contexto expira e pode ser apagado', async () => {
    await le.rpc('set_context_card', 'Dia de prova, respondo à noite', 4);
    expect((await naka.rpc('couple_context')).partner.body).toBe('Dia de prova, respondo à noite');
    await a.query(`update public.context_cards set expires_at = now() - interval '1 second'`);
    expect((await naka.rpc('couple_context')).partner).toBeNull();
    await le.rpc('set_context_card', 'De novo', 1);
    await le.rpc('set_context_card', '', 1);
    expect((await naka.rpc('couple_context')).partner).toBeNull();
    await expect(le.rpc('set_context_card', 'x', 72)).rejects.toThrow(/invalid_duration/);
  });

  it('cuidados privados ficam só com o dono', async () => {
    const priv = uuid();
    const shared = uuid();
    await le.rpc('save_care', priv, 'private', 'avoid', 'Não gosto de flores');
    await le.rpc('save_care', shared, 'shared', 'food', 'Ama chocolate amargo');
    const seen = await naka.rpc('list_care');
    expect(seen.map((c) => c.id)).toEqual([shared]);
    await expect(naka.rpc('save_care', shared, 'shared', 'food', 'hack')).rejects.toThrow(/not_found/);
    expect((await le.rpc('list_care'))).toHaveLength(2);
  });

  it('carta agendada não vaza antes da entrega; cancelar impede; entrega notifica', async () => {
    const id = uuid();
    await naka.rpc('save_letter', id, null, 'Para abrir no aniversário', 'Feliz aniversário!', 'aniversário');
    const later = new Date(Date.now() + 3600e3).toISOString();
    await naka.rpc('schedule_letter', id, later);
    let inbox = await le.rpc('list_letters');
    expect(inbox.received).toEqual([]);
    expect(inbox.incoming).toBe(1);
    expect(JSON.stringify(inbox)).not.toContain('aniversário');
    await naka.rpc('cancel_letter', id);
    expect((await le.rpc('list_letters')).incoming).toBe(0);
    await naka.rpc('schedule_letter', id, later);
    await a.query(`update public.letters set deliver_at = now() - interval '1 second' where id = $1`, [id]);
    expect((await a.query('select public.dc_deliver_letters() n')).rows[0].n).toBe(1);
    inbox = await le.rpc('list_letters');
    expect(inbox.received[0]).toMatchObject({ id, body: 'Feliz aniversário!' });
    const n = (await a.query(`select * from public.notification_intents where category = 'letter' and object_id = $1`, [id])).rows;
    expect(n).toHaveLength(1);
    expect(n[0].recipient_id).toBe(le.id);
    expect((await naka.rpc('cancel_letter', id)).status).toBe('not_cancellable');
  });

  it('preparo da visita mostra autoria e é só do casal; fase é escolhida', async () => {
    const plan = uuid();
    const day = new Date(Date.now() + 20 * 86400e3).toISOString().slice(0, 10);
    await naka.rpc('propose_plan', plan, spaceId, 'in_person', 'Visita em Miami', day, null, 'America/New_York', null, null, null, null);
    await naka.rpc('add_visit_note', uuid(), plan, 'arrival', 'Voo chega 14h');
    const notes = await le.rpc('add_visit_note', uuid(), plan, 'pickup', 'Busco no aeroporto');
    expect(notes.map((n) => n.mine)).toEqual([false, true]);
    await expect(carol.rpc('list_visit_notes', plan)).resolves.toEqual([]);
    await expect(le.rpc('add_visit_note', uuid(), plan, 'link', 'http://x.com')).rejects.toThrow(/invalid_url/);
    await le.rpc('set_couple_phase', 'visiting');
    expect((await naka.rpc('couple_context')).phase).toBe('visiting');
  });

  it('exportação inclui o conteúdo novo do próprio usuário', async () => {
    const d = (await a.query('select public.dc_export_data($1) as d', [le.id])).rows[0].d;
    expect(JSON.stringify(d)).toContain('Ama chocolate amargo');
    expect(JSON.stringify(d)).toContain('Busco no aeroporto');
  });

  it('fim do vínculo para localização, contexto e cartas agendadas', async () => {
    await naka.rpc('location_checkin', 1, 1, 10, now(), 30);
    await le.rpc('set_context_card', 'Oi', 2);
    const id = uuid();
    await le.rpc('save_letter', id, null, 'Depois', 'Texto', null);
    await le.rpc('schedule_letter', id, new Date(Date.now() + 3600e3).toISOString());
    await naka.rpc('end_space', spaceId);
    expect((await a.query('select * from public.latest_locations')).rows).toHaveLength(0);
    expect((await a.query('select * from public.context_cards')).rows).toHaveLength(0);
    expect((await a.query('select state from public.letters where id = $1', [id])).rows[0].state).toBe('cancelled');
    expect(await naka.rpc('list_music')).toEqual([]);
    expect((await le.rpc('list_letters')).received).toEqual([]);
  });
});
