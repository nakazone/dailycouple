import { createHash } from 'node:crypto';
// Integrações pela API com provedores falsos: estados reais, OAuth com generation (T57),
// tokens cifrados, renovação, busca TMDB/Spotify, progresso Trakt e cópia no Google Agenda.
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuth } from '../src/auth.js';
import { createPool, type Db } from '../src/db.js';
import { migrate } from '../src/migrate.js';

const DB = 'dc_integrations_test';
const admin = process.env.DC_TEST_ADMIN_URL ?? 'postgres://postgres:postgres@localhost/postgres';
let db: Db;
let app: ReturnType<typeof createApp>;
let bare: ReturnType<typeof createApp>;
const codes = new Map<string, string>();
const calls: { url: string; init?: RequestInit }[] = [];
let tokenCount = 0;

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const fakeFetch: typeof fetch = async (input, init) => {
  const url = String(input);
  calls.push({ url, init });
  if (url === 'https://api.trakt.tv/oauth/token' || url === 'https://oauth2.googleapis.com/token') {
    const body = new URLSearchParams(String(init?.body));
    if (body.get('code') === 'bad') return json({ error: 'invalid_grant' }, 400);
    if (url.includes('trakt') && body.has('client_secret')) return json({ error: 'unexpected_secret' }, 400);
    if (body.get('grant_type') === 'authorization_code' && !body.get('code_verifier')) return json({ error: 'pkce_required' }, 400);
    tokenCount += 1;
    return json({ access_token: `at-${tokenCount}`, refresh_token: `rt-${tokenCount}`, expires_in: 3600 });
  }
  if (url === 'https://accounts.spotify.com/api/token') {
    const body = new URLSearchParams(String(init?.body));
    if (body.get('grant_type') === 'client_credentials') return json({ access_token: 'app-token', expires_in: 3600 });
    if (body.has('client_secret') || !String((init?.headers as Record<string, string>)?.authorization ?? '').startsWith('Basic ')) return json({ error: 'invalid_client' }, 400);
    tokenCount += 1;
    return json({ access_token: `sp-${tokenCount}`, refresh_token: `spr-${tokenCount}`, expires_in: 3600 });
  }
  if (url === 'https://api.spotify.com/v1/me/player/currently-playing') {
    return json({ is_playing: true, item: { name: 'Velha Infância', artists: [{ name: 'Tribalistas' }], album: { images: [{ url: 'big' }, { url: 'small' }] }, external_urls: { spotify: 'https://open.spotify.com/track/x' } } });
  }
  if (url === 'https://api.spotify.com/v1/me/playlists' && init?.method === 'POST') return json({ id: 'pl1', external_urls: { spotify: 'https://open.spotify.com/playlist/pl1' } }, 201);
  if (url === 'https://api.spotify.com/v1/playlists/pl1/items' && init?.method === 'POST') return json({ snapshot_id: 's' }, 201);
  if (url.startsWith('https://api.spotify.com/v1/search')) {
    return json({ tracks: { items: [{ name: 'Nossa Música', artists: [{ name: 'Banda' }], external_urls: { spotify: 'https://open.spotify.com/track/1' } }] } });
  }
  if (url.startsWith('https://api.themoviedb.org/3/search/multi')) {
    return json({ results: [
      { id: 70523, media_type: 'tv', name: 'Dark', first_air_date: '2017-12-01', poster_path: '/p.jpg' },
      { id: 1, media_type: 'person', name: 'Alguém' },
    ] });
  }
  if (url.startsWith('https://api.trakt.tv/search/tmdb/70523')) return json([{ show: { ids: { trakt: 99 } } }]);
  if (url.startsWith('https://api.trakt.tv/shows/99/progress/watched')) {
    return json({ seasons: [{ number: 1, episodes: [{ number: 1, completed: true }, { number: 2, completed: true }, { number: 3, completed: false }] }] });
  }
  if (url === 'https://www.googleapis.com/calendar/v3/calendars/primary/events') return json({ id: 'ev1', htmlLink: 'https://calendar.google.com/ev1' });
  if (url.startsWith('https://www.googleapis.com/calendar/v3/calendars/primary/events/ev1')) return json({ id: 'ev1' });
  return json({ error: 'unexpected' }, 500);
};

async function req(a: typeof app, path: string, opts: { token?: string; body?: unknown; method?: string } = {}) {
  const res = await a.request(path, {
    method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
    headers: { 'content-type': 'application/json', ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let parsed: unknown = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
  return { status: res.status, headers: res.headers, json: parsed as any };
}
let naka: string, le: string, spaceId: string;
const rpc = (t: string, fn: string, body: Record<string, unknown> = {}) => req(app, `/v1/rpc/${fn}`, { token: t, body }).then((r) => r.json);
async function signIn(email: string) {
  await req(app, '/api/auth/email-otp/send-verification-otp', { body: { email, type: 'sign-in' } });
  const r = await req(app, '/api/auth/sign-in/email-otp', { body: { email, otp: codes.get(email) } });
  return r.headers.get('set-auth-token')!;
}

beforeAll(async () => {
  execFileSync('psql', [admin, '-qc', `drop database if exists ${DB} with (force)`]);
  execFileSync('psql', [admin, '-qc', `create database ${DB}`]);
  db = createPool(admin.replace(/\/[^/]*$/, `/${DB}`));
  const auth = createAuth({ db, secret: 'test-secret-test-secret-test-secret-123', baseURL: 'http://localhost:3000', sendCode: async (to, c) => void codes.set(to, c), rateLimit: false });
  await migrate(db, auth);
  const userIdFrom = async (r: Request) => (await auth.api.getSession({ headers: r.headers }))?.user.id ?? null;
  app = createApp({
    db, storage: null, authHandler: (r) => auth.handler(r), userIdFrom,
    integrations: {
      secret: 'test-secret', apiBase: 'https://api.test', appBase: 'https://app.test', fetch: fakeFetch,
      tmdbToken: 'tmdb', spotify: { clientId: 'sp', clientSecret: 'sps' }, trakt: { clientId: 'tr' },
      google: { clientId: 'go', clientSecret: 'gos' },
    },
  });
  bare = createApp({ db, storage: null, authHandler: (r) => auth.handler(r), userIdFrom });
  naka = await signIn('naka@example.com');
  le = await signIn('le@example.com');
  await rpc(naka, 'save_profile', { p_display_name: 'Naka', p_locale: 'pt-BR', p_time_zone: 'America/Los_Angeles', p_hour_cycle: 'h23' });
  await rpc(le, 'save_profile', { p_display_name: 'Lê', p_locale: 'pt-BR', p_time_zone: 'America/New_York', p_hour_cycle: 'h23' });
  const inv = await rpc(naka, 'create_invite');
  const claim = await rpc(le, 'claim_invite', { p_secret: inv.token });
  spaceId = (await rpc(naka, 'confirm_pairing', { p_invite_id: claim.invite_id })).space_id;
});
afterAll(async () => db.end());

const stateOf = (list: { id: string; state: string }[], id: string) => list.find((p) => p.id === id)?.state;

async function connect(token: string, p: 'trakt' | 'google_calendar' | 'spotify', code = 'good') {
  const start = await req(app, `/v1/integrations/${p}/start`, { token, body: {} });
  const url = new URL(start.json.url);
  const state = url.searchParams.get('state')!;
  const cb = await req(app, `/v1/integrations/${p}/callback?code=${code}&state=${state}`);
  return { start, url, state, cb };
}

describe('integrações', () => {
  it('sem credenciais tudo aparece como não configurado ou não suportado', async () => {
    const r = await req(bare, '/v1/integrations', { token: naka });
    expect(stateOf(r.json.providers, 'spotify')).toBe('not_configured');
    expect(stateOf(r.json.providers, 'google_calendar')).toBe('not_configured');
    expect(stateOf(r.json.providers, 'instagram')).toBe('unsupported');
    expect((await req(bare, '/v1/tmdb/search?q=dark', { token: naka })).status).toBe(409);
    expect((await req(bare, '/v1/integrations/trakt/start', { token: naka, body: {} })).status).toBe(409);
  });

  it('exige sessão, menos no retorno do provedor', async () => {
    expect((await req(app, '/v1/integrations')).status).toBe(401);
    const cb = await req(app, '/v1/integrations/trakt/callback?code=x&state=nao-existe');
    expect(cb.status).toBe(302);
    expect(cb.headers.get('location')).toBe('https://app.test/space/integrations?provider=trakt&result=expired');
  });

  it('conecta Trakt, guarda token cifrado e o state só vale uma vez', async () => {
    const { url, state, cb } = await connect(naka, 'trakt');
    expect(url.origin + url.pathname).toBe('https://trakt.tv/oauth/authorize');
    expect(url.searchParams.get('redirect_uri')).toBe('https://api.test/v1/integrations/trakt/callback');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(cb.headers.get('location')).toContain('result=connected');
    const tok = calls.filter((x) => x.url === 'https://api.trakt.tv/oauth/token').at(-1)!;
    const sent = new URLSearchParams(String(tok.init?.body));
    expect(createHash('sha256').update(sent.get('code_verifier')!).digest('base64url')).toBe(url.searchParams.get('code_challenge'));
    expect(sent.has('client_secret')).toBe(false);
    const row = (await db.query(`select * from public.integration_connections where provider = 'trakt'`)).rows[0];
    expect(row.state).toBe('connected');
    expect(row.access_enc).not.toContain('at-');
    const again = await req(app, `/v1/integrations/trakt/callback?code=good&state=${state}`);
    expect(again.headers.get('location')).toContain('result=expired');
    expect(stateOf((await req(app, '/v1/integrations', { token: naka })).json.providers, 'trakt')).toBe('connected');
    expect(stateOf((await req(app, '/v1/integrations', { token: le })).json.providers, 'trakt')).toBe('available');
  });

  it('T57: callback que chega depois de desconectar não religa', async () => {
    const start = await req(app, '/v1/integrations/trakt/start', { token: le, body: {} });
    const state = new URL(start.json.url).searchParams.get('state')!;
    await req(app, '/v1/integrations/trakt/disconnect', { token: le, body: {} });
    const late = await req(app, `/v1/integrations/trakt/callback?code=good&state=${state}`);
    expect(late.headers.get('location')).toContain('result=expired');
    expect(stateOf((await req(app, '/v1/integrations', { token: le })).json.providers, 'trakt')).toBe('available');
  });

  it('código recusado pelo provedor volta como falha', async () => {
    const { cb } = await connect(le, 'trakt', 'bad');
    expect(cb.headers.get('location')).toContain('result=failed');
  });

  it('busca TMDB e Spotify devolvem só o necessário', async () => {
    const t = await req(app, '/v1/tmdb/search?q=dark', { token: naka });
    expect(t.json.results).toEqual([{ external_id: 'tv:70523', media_type: 'series', title: 'Dark', year: '2017', poster: 'https://image.tmdb.org/t/p/w92/p.jpg' }]);
    const s = await req(app, '/v1/spotify/search?q=nossa', { token: naka });
    expect(s.json.results[0]).toMatchObject({ title: 'Nossa Música · Banda', url: 'https://open.spotify.com/track/1' });
  });

  it('importa o progresso do Trakt e renova o token vencido', async () => {
    await db.query(`update public.integration_connections set expires_at = now() where provider = 'trakt'`);
    const before = tokenCount;
    const r = await req(app, '/v1/trakt/progress', { token: naka, body: { external_id: 'tv:70523' } });
    expect(r.json).toEqual({ status: 'ok', last: { season: 1, episode: 2 } });
    expect(tokenCount).toBe(before + 1);
    expect((await req(app, '/v1/trakt/progress', { token: le, body: { external_id: 'tv:70523' } })).status).toBe(409);
  });

  it('liga o título do catálogo ao item da lista e mostra o id', async () => {
    const id = crypto.randomUUID();
    await rpc(naka, 'save_watch_entry', { p_id: id, p_base_version: null, p_media_type: 'series', p_title: 'Dark', p_url: null, p_state: 'want' });
    expect(await rpc(naka, 'link_watch_external', { p_entry_id: id, p_external_id: 'tv:70523' })).toEqual({ status: 'ok' });
    const list = await rpc(le, 'list_watch');
    expect(list[0].external_id).toBe('tv:70523');
  });

  it('Google Agenda: cria a cópia do plano confirmado e depois atualiza a mesma', async () => {
    await connect(naka, 'google_calendar');
    const planId = crypto.randomUUID();
    const day = new Date(Date.now() + 5 * 86400e3).toISOString().slice(0, 10);
    const p = await rpc(naka, 'propose_plan', {
      p_id: planId, p_space_id: spaceId, p_kind: 'remote', p_activity: 'Cinema online', p_local_date: day, p_local_time: '20:00',
      p_zone: 'America/Los_Angeles', p_duration_minutes: 90, p_link: null, p_note: null, p_occurrence: null,
    });
    expect((await req(app, '/v1/google-calendar/plan', { token: naka, body: { plan_id: planId } })).json.status).toBe('not_confirmed');
    await rpc(le, 'respond_plan', { p_revision_id: p.plan.pending.id, p_response: 'accept' });
    const c1 = await req(app, '/v1/google-calendar/plan', { token: naka, body: { plan_id: planId } });
    expect(c1.json).toEqual({ status: 'created', url: 'https://calendar.google.com/ev1' });
    const created = calls.filter((c) => c.url === 'https://www.googleapis.com/calendar/v3/calendars/primary/events').at(-1)!;
    const ev = JSON.parse(String(created.init!.body));
    expect(ev.summary).toBe('Cinema online');
    expect(ev.end.dateTime).toBe(new Date(new Date(ev.start.dateTime).getTime() + 90 * 60_000).toISOString());
    const c2 = await req(app, '/v1/google-calendar/plan', { token: naka, body: { plan_id: planId } });
    expect(c2.json.status).toBe('updated');
    // Quem não conectou não grava nada; terceiro não lê o plano.
    expect((await req(app, '/v1/google-calendar/plan', { token: le, body: { plan_id: planId } })).status).toBe(409);
  });

  it('Spotify: ouvindo agora só aparece quando o par liga, e a playlist do casal recebe as dedicadas', async () => {
    const { cb } = await connect(le, 'spotify');
    expect(cb.headers.get('location')).toContain('result=connected');
    let now = await req(app, '/v1/spotify/now', { token: naka });
    expect(now.json.partner).toEqual({ connected: true, sharing: false, now: null });
    expect((await req(app, '/v1/spotify/share', { token: naka, body: { on: true } })).status).toBe(409); // Naka não conectou
    expect((await req(app, '/v1/spotify/share', { token: le, body: { on: true } })).json.sharing).toBe(true);
    now = await req(app, '/v1/spotify/now', { token: naka });
    expect(now.json.partner.now).toEqual({ title: 'Velha Infância', artists: 'Tribalistas', image: 'small', cover: 'small', url: 'https://open.spotify.com/track/x', is_playing: true });
    expect(now.json.me).toEqual({ connected: false, sharing: false });

    await rpc(naka, 'share_music', { p_id: crypto.randomUUID(), p_url: 'https://open.spotify.com/intl-pt/track/4uLU6hMCjMI75M1A2tKUQC?si=1', p_title: null, p_dedication: 'pra você', p_plan_id: null });
    await rpc(naka, 'share_music', { p_id: crypto.randomUUID(), p_url: 'https://music.apple.com/x', p_title: null, p_dedication: null, p_plan_id: null });
    expect((await req(app, '/v1/spotify/playlist/sync', { token: naka, body: {} })).status).toBe(409); // sem conta, não cria
    const s1 = await req(app, '/v1/spotify/playlist/sync', { token: le, body: {} });
    expect(s1.json).toEqual({ status: 'ok', url: 'https://open.spotify.com/playlist/pl1', mine: true, added: 1 });
    const add = calls.filter((c) => c.url === 'https://api.spotify.com/v1/playlists/pl1/items').at(-1)!;
    expect(JSON.parse(String(add.init!.body))).toEqual({ uris: ['spotify:track:4uLU6hMCjMI75M1A2tKUQC'] });
    const s2 = await req(app, '/v1/spotify/playlist/sync', { token: naka, body: {} });
    expect(s2.json).toMatchObject({ status: 'ok', mine: false, added: 0 });
    expect((await req(app, '/v1/spotify/playlist', { token: naka })).json.playlist).toEqual({ url: 'https://open.spotify.com/playlist/pl1', mine: false });

    await req(app, '/v1/integrations/spotify/disconnect', { token: le, body: {} });
    now = await req(app, '/v1/spotify/now', { token: naka });
    expect(now.json.partner).toEqual({ connected: false, sharing: false, now: null });
  });
});
