// Integrações externas (seção 15). Cada uma só aparece como pronta quando a credencial existe
// no ambiente; nada é simulado. Tokens de pessoa ficam cifrados (AES-256-GCM) e nunca saem
// da API. Um callback atrasado não religa uma conexão desfeita (generation, T57).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import type { Db } from './db.js';
import { asUser } from './db.js';

export const PROVIDERS = ['spotify', 'trakt', 'tmdb', 'google_calendar', 'instagram', 'gymrats', 'strava', 'health'] as const;
type Provider = (typeof PROVIDERS)[number];
type OAuthProvider = 'trakt' | 'google_calendar' | 'spotify';
export type IntegrationState = 'not_configured' | 'unsupported' | 'ready' | 'available' | 'connected';

export type IntegrationsConfig = {
  secret: string;
  apiBase: string; // https://api.dailycouple.app
  appBase: string; // https://app.dailycouple.app
  tmdbToken?: string | null;
  spotify?: { clientId: string; clientSecret: string } | null;
  /** Apps novos do Trakt usam só PKCE, sem secret. */
  trakt?: { clientId: string; clientSecret?: string } | null;
  google?: { clientId: string; clientSecret: string } | null;
  fetch?: typeof fetch;
};

// Google Fotos e Meet saíram da lista (decisão do Naka, 18/12/2026); o mapa é embutido (OpenFreeMap).
// Sem API pública utilizável, ou só com app nativo: o estado diz isso, sem botão falso.
const UNSUPPORTED: Provider[] = ['instagram', 'gymrats', 'health', 'strava'];

export function integrationsFromEnv(env = process.env): Omit<IntegrationsConfig, 'secret' | 'apiBase' | 'appBase'> {
  const pair = (a: string, b: string) => (env[a] && env[b] ? { clientId: env[a]!, clientSecret: env[b]! } : null);
  return {
    tmdbToken: env.TMDB_READ_TOKEN || null,
    spotify: pair('SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET'),
    trakt: env.TRAKT_CLIENT_ID ? { clientId: env.TRAKT_CLIENT_ID, clientSecret: env.TRAKT_CLIENT_SECRET || undefined } : null,
    google: pair('GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'),
  };
}

class Upstream extends Error {
  constructor(public code: string, public status = 502) {
    super(code);
  }
}

export function integrationRoutes(db: Db, cfg: IntegrationsConfig) {
  const f = cfg.fetch ?? fetch;
  const key = createHash('sha256').update(`${cfg.secret}:integrations:v1`).digest();
  const enc = (s: string) => {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([c.update(s, 'utf8'), c.final()]);
    return [iv, c.getAuthTag(), body].map((b) => b.toString('base64url')).join('.');
  };
  const dec = (s: string) => {
    const [iv, tag, body] = s.split('.').map((p) => Buffer.from(p, 'base64url'));
    const d = createDecipheriv('aes-256-gcm', key, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(body), d.final()]).toString('utf8');
  };
  const callbackUrl = (p: OAuthProvider) => `${cfg.apiBase}/v1/integrations/${p}/callback`;

  const oauth: Record<OAuthProvider, { creds: () => IntegrationsConfig['trakt']; authorize: string; token: string; extra: Record<string, string>; basic?: boolean }> = {
    spotify: {
      creds: () => cfg.spotify,
      authorize: 'https://accounts.spotify.com/authorize',
      token: 'https://accounts.spotify.com/api/token',
      // Só o necessário: o que está tocando (se a pessoa ligar) e a playlist do casal.
      extra: { scope: 'user-read-currently-playing playlist-modify-private playlist-modify-public' },
      basic: true,
    },
    trakt: { creds: () => cfg.trakt, authorize: 'https://trakt.tv/oauth/authorize', token: 'https://api.trakt.tv/oauth/token', extra: {} },
    google_calendar: {
      creds: () => cfg.google,
      authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
      token: 'https://oauth2.googleapis.com/token',
      extra: { scope: 'https://www.googleapis.com/auth/calendar.events', access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' },
    },
  };

  async function states(userId: string) {
    const { rows } = await db.query<{ provider: string; state: string }>(
      'select provider, state from public.integration_connections where user_id = $1', [userId]);
    const conn = new Map(rows.map((r) => [r.provider, r.state]));
    return PROVIDERS.map((id): { id: Provider; state: IntegrationState } => {
      if (UNSUPPORTED.includes(id)) return { id, state: 'unsupported' };
      if (id === 'tmdb') return { id, state: cfg.tmdbToken ? 'ready' : 'not_configured' };
      const p = id as OAuthProvider;
      if (!oauth[p].creds()) return { id, state: 'not_configured' };
      return { id, state: conn.get(p) === 'connected' ? 'connected' : 'available' };
    });
  }

  async function tokenRequest(p: OAuthProvider, params: Record<string, string>) {
    const creds = oauth[p].creds()!;
    const body: Record<string, string> = { client_id: creds.clientId, redirect_uri: callbackUrl(p), ...params };
    const headers: Record<string, string> = { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' };
    // Spotify pede o segredo no cabeçalho Basic; os demais aceitam no corpo.
    if (creds.clientSecret && oauth[p].basic) headers.authorization = `Basic ${Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString('base64')}`;
    else if (creds.clientSecret) body.client_secret = creds.clientSecret;
    const r = await f(oauth[p].token, {
      method: 'POST',
      headers,
      body: new URLSearchParams(body).toString(),
    });
    if (!r.ok) throw new Upstream(r.status === 400 || r.status === 401 ? 'grant_invalid' : 'provider_unavailable');
    return (await r.json()) as { access_token: string; refresh_token?: string; expires_in?: number };
  }

  /** Token válido da pessoa; renova quando falta menos de 1 min. */
  async function accessToken(userId: string, p: OAuthProvider): Promise<string> {
    const { rows } = await db.query<{ access_enc: string; refresh_enc: string | null; expires_at: Date | null; generation: number }>(
      `select access_enc, refresh_enc, expires_at, generation from public.integration_connections
        where user_id = $1 and provider = $2 and state = 'connected'`, [userId, p]);
    const row = rows[0];
    if (!row) throw new Upstream('not_connected', 409);
    if (!row.expires_at || row.expires_at.getTime() - Date.now() > 60_000) return dec(row.access_enc);
    if (!row.refresh_enc) throw new Upstream('not_connected', 409);
    try {
      const t = await tokenRequest(p, { grant_type: 'refresh_token', refresh_token: dec(row.refresh_enc) });
      await db.query(
        `update public.integration_connections set access_enc = $3, refresh_enc = coalesce($4, refresh_enc), expires_at = $5, updated_at = now()
          where user_id = $1 and provider = $2 and generation = $6`,
        [userId, p, enc(t.access_token), t.refresh_token ? enc(t.refresh_token) : null, expiry(t.expires_in), row.generation]);
      return t.access_token;
    } catch (e) {
      if (e instanceof Upstream && e.code === 'grant_invalid') {
        await db.query(`update public.integration_connections set state = 'error', updated_at = now() where user_id = $1 and provider = $2 and generation = $3`, [userId, p, row.generation]);
        throw new Upstream('reconnect_needed', 409);
      }
      throw e;
    }
  }
  const expiry = (s?: number) => (s ? new Date(Date.now() + s * 1000) : null);

  // Spotify: busca de músicas com token do app (client credentials), sem conta da pessoa.
  let spotifyApp: { token: string; until: number } | null = null;
  async function spotifyToken() {
    if (spotifyApp && spotifyApp.until > Date.now() + 30_000) return spotifyApp.token;
    const s = cfg.spotify!;
    const r = await f('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        authorization: `Basic ${Buffer.from(`${s.clientId}:${s.clientSecret}`).toString('base64')}`,
      },
      body: 'grant_type=client_credentials',
    });
    if (!r.ok) throw new Upstream('provider_unavailable');
    const j = (await r.json()) as { access_token: string; expires_in: number };
    spotifyApp = { token: j.access_token, until: Date.now() + j.expires_in * 1000 };
    return j.access_token;
  }

  const traktHeaders = (token?: string) => ({
    'content-type': 'application/json',
    'trakt-api-version': '2',
    'trakt-api-key': cfg.trakt!.clientId,
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  });

  const app = new Hono<{ Variables: { userId: string } }>();
  app.onError((err, c) => {
    if (err instanceof Upstream) return c.json({ error: err.code }, err.status as 409);
    console.error(`[integrations] ${c.req.path}: ${err.name}`);
    return c.json({ error: 'provider_unavailable' }, 502);
  });

  app.get('/integrations', async (c) => c.json({ providers: await states(c.get('userId')) }));

  app.post('/integrations/:p/start', async (c) => {
    const p = c.req.param('p') as OAuthProvider;
    if (!(p in oauth) || !oauth[p].creds()) return c.json({ error: 'not_configured' }, 409);
    const userId = c.get('userId');
    // Nova tentativa de conexão: a geração atual vai no state e é conferida no callback.
    const { rows } = await db.query<{ generation: number }>(
      `insert into public.integration_connections(user_id, provider) values ($1, $2)
       on conflict (user_id, provider) do update set updated_at = now() returning generation`, [userId, p]);
    const state = randomBytes(24).toString('base64url');
    const verifier = randomBytes(48).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    await db.query(
      `insert into public.integration_oauth_states(state, user_id, provider, generation, code_verifier, expires_at) values ($1, $2, $3, $4, $5, now() + interval '10 minutes')`,
      [state, userId, p, rows[0].generation, verifier]);
    const q = new URLSearchParams({
      response_type: 'code', client_id: oauth[p].creds()!.clientId, redirect_uri: callbackUrl(p), state,
      code_challenge: challenge, code_challenge_method: 'S256', ...oauth[p].extra,
    });
    return c.json({ url: `${oauth[p].authorize}?${q.toString()}` });
  });

  // Público: o navegador volta do provedor sem o token do app. O state identifica a pessoa.
  app.get('/integrations/:p/callback', async (c) => {
    const p = c.req.param('p') as OAuthProvider;
    // O Spotify volta para Músicas, onde a pessoa usa a conexão; os demais para Integrações.
    const screen = p === 'spotify' ? 'music' : 'integrations';
    const back = (status: string) => c.redirect(`${cfg.appBase}/space/${screen}?provider=${encodeURIComponent(p)}&result=${status}`);
    const state = c.req.query('state') ?? '';
    const { rows } = await db.query<{ user_id: string; provider: string; generation: number; code_verifier: string | null }>(
      `delete from public.integration_oauth_states where state = $1 and expires_at > now() returning user_id, provider, generation, code_verifier`, [state]);
    const s = rows[0];
    if (!s || s.provider !== p || !(p in oauth)) return back('expired');
    const code = c.req.query('code');
    if (!code) return back('denied');
    try {
      const t = await tokenRequest(p, { grant_type: 'authorization_code', code, ...(s.code_verifier ? { code_verifier: s.code_verifier } : {}) });
      const r = await db.query(
        `update public.integration_connections set state = 'connected', access_enc = $3, refresh_enc = $4, expires_at = $5, updated_at = now()
          where user_id = $1 and provider = $2 and generation = $6`,
        [s.user_id, p, enc(t.access_token), t.refresh_token ? enc(t.refresh_token) : null, expiry(t.expires_in), s.generation]);
      return back(r.rowCount ? 'connected' : 'expired');
    } catch {
      return back('failed');
    }
  });

  app.post('/integrations/:p/disconnect', async (c) => {
    const p = c.req.param('p');
    await db.query(
      `update public.integration_connections set state = 'disconnected', access_enc = null, refresh_enc = null, expires_at = null,
              generation = generation + 1, updated_at = now() where user_id = $1 and provider = $2`, [c.get('userId'), p]);
    await db.query('delete from public.integration_oauth_states where user_id = $1 and provider = $2', [c.get('userId'), p]);
    if (p === 'google_calendar') await db.query('delete from public.calendar_event_links where user_id = $1', [c.get('userId')]);
    if (p === 'spotify') {
      await db.query('update public.spotify_prefs set share_now_playing = false, updated_at = now() where user_id = $1', [c.get('userId')]);
      nowCache.delete(c.get('userId'));
    }
    return c.json({ status: 'ok' });
  });

  // TMDB: busca no catálogo (token do app). Devolve só o necessário para escolher.
  app.get('/tmdb/search', async (c) => {
    if (!cfg.tmdbToken) return c.json({ error: 'not_configured' }, 409);
    const q = (c.req.query('q') ?? '').trim().slice(0, 100);
    if (!q) return c.json({ results: [] });
    const lang = c.req.query('lang') === 'en-US' ? 'en-US' : 'pt-BR';
    const r = await f(`https://api.themoviedb.org/3/search/multi?${new URLSearchParams({ query: q, language: lang, include_adult: 'false' })}`, {
      headers: { authorization: `Bearer ${cfg.tmdbToken}`, accept: 'application/json' },
    });
    if (!r.ok) throw new Upstream('provider_unavailable');
    const j = (await r.json()) as { results: { id: number; media_type: string; title?: string; name?: string; release_date?: string; first_air_date?: string; poster_path?: string | null }[] };
    return c.json({
      results: j.results
        .filter((x) => x.media_type === 'movie' || x.media_type === 'tv')
        .slice(0, 10)
        .map((x) => ({
          external_id: `${x.media_type}:${x.id}`,
          media_type: x.media_type === 'tv' ? 'series' : 'movie',
          title: (x.title ?? x.name ?? '').slice(0, 100),
          year: (x.release_date ?? x.first_air_date ?? '').slice(0, 4) || null,
          poster: x.poster_path ? `https://image.tmdb.org/t/p/w92${x.poster_path}` : null,
        })),
    });
  });

  // Spotify: busca de faixas para compartilhar o link (não toca áudio no app).
  app.get('/spotify/search', async (c) => {
    if (!cfg.spotify) return c.json({ error: 'not_configured' }, 409);
    const q = (c.req.query('q') ?? '').trim().slice(0, 100);
    if (!q) return c.json({ results: [] });
    const r = await f(`https://api.spotify.com/v1/search?${new URLSearchParams({ q, type: 'track', limit: '10' })}`, {
      headers: { authorization: `Bearer ${await spotifyToken()}` },
    });
    if (r.status === 429) throw new Upstream('rate_limited', 429);
    if (!r.ok) throw new Upstream('provider_unavailable');
    const j = (await r.json()) as { tracks: { items: { name: string; artists: { name: string }[]; external_urls: { spotify: string }; album?: { images?: { url: string }[] } }[] } };
    return c.json({
      results: j.tracks.items.map((t) => ({
        title: `${t.name} · ${t.artists.map((a) => a.name).join(', ')}`.slice(0, 100),
        url: t.external_urls.spotify,
        image: t.album?.images?.at(-1)?.url ?? null,
        cover: t.album?.images?.[1]?.url ?? t.album?.images?.[0]?.url ?? null,
      })),
    });
  });

  // ----- Spotify com conta da pessoa -----
  const spotifyApi = async (token: string, path: string, init: RequestInit = {}) => {
    const r = await f(`https://api.spotify.com/v1${path}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
    });
    if (r.status === 429) throw new Upstream('rate_limited', 429);
    if (r.status === 401) throw new Upstream('reconnect_needed', 409);
    if (r.status === 403) throw new Upstream('spotify_not_allowed', 409);
    return r;
  };
  const isConnected = async (userId: string, p: OAuthProvider) =>
    (await db.query(`select 1 from public.integration_connections where user_id = $1 and provider = $2 and state = 'connected'`, [userId, p])).rowCount === 1;
  const partnerOf = async (userId: string) =>
    (await db.query<{ id: string | null }>('select public.dc_partner_of($1) as id', [userId])).rows[0]?.id ?? null;
  const spaceOf = async (userId: string) =>
    (await db.query<{ id: string | null }>('select public.dc_active_space_of($1) as id', [userId])).rows[0]?.id ?? null;
  const sharing = async (userId: string) =>
    (await db.query<{ on: boolean }>('select share_now_playing as on from public.spotify_prefs where user_id = $1', [userId])).rows[0]?.on ?? false;

  type NowPlaying = { title: string; artists: string; image: string | null; cover: string | null; url: string | null; is_playing: boolean };
  const nowCache = new Map<string, { at: number; v: NowPlaying | null }>();
  async function nowPlaying(userId: string): Promise<NowPlaying | null> {
    const hit = nowCache.get(userId);
    if (hit && Date.now() - hit.at < 20_000) return hit.v;
    const r = await spotifyApi(await accessToken(userId, 'spotify'), '/me/player/currently-playing');
    let v: NowPlaying | null = null;
    if (r.status === 200) {
      const j = (await r.json()) as { is_playing: boolean; item?: { name: string; artists?: { name: string }[]; album?: { images?: { url: string }[] }; external_urls?: { spotify?: string } } | null };
      if (j.item) {
        v = {
          title: j.item.name.slice(0, 100),
          artists: (j.item.artists ?? []).map((a) => a.name).join(', ').slice(0, 100),
          image: j.item.album?.images?.at(-1)?.url ?? null,
          cover: j.item.album?.images?.[1]?.url ?? j.item.album?.images?.[0]?.url ?? null,
          url: j.item.external_urls?.spotify ?? null,
          is_playing: j.is_playing,
        };
      }
    } else if (r.status !== 204) throw new Upstream('provider_unavailable');
    nowCache.set(userId, { at: Date.now(), v });
    return v;
  }

  // O que o par está ouvindo, só se ele ligou o compartilhamento. Também diz o seu estado.
  app.get('/spotify/now', async (c) => {
    if (!cfg.spotify) return c.json({ error: 'not_configured' }, 409);
    const me = c.get('userId');
    const partner = await partnerOf(me);
    const out = { me: { connected: await isConnected(me, 'spotify'), sharing: await sharing(me) }, partner: null as null | { connected: boolean; sharing: boolean; now: NowPlaying | null } };
    if (partner) {
      const connected = await isConnected(partner, 'spotify');
      const on = connected && (await sharing(partner));
      let now: NowPlaying | null = null;
      if (on) {
        try {
          now = await nowPlaying(partner);
        } catch {
          now = null; // falha do par não quebra a tela de quem pergunta
        }
      }
      out.partner = { connected, sharing: on, now };
    }
    return c.json(out);
  });

  app.post('/spotify/share', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { on?: unknown };
    const on = body.on === true;
    const me = c.get('userId');
    if (on && !(await isConnected(me, 'spotify'))) return c.json({ error: 'not_connected' }, 409);
    await db.query(
      `insert into public.spotify_prefs(user_id, share_now_playing) values ($1, $2)
       on conflict (user_id) do update set share_now_playing = excluded.share_now_playing, updated_at = now()`, [me, on]);
    nowCache.delete(me);
    return c.json({ status: 'ok', sharing: on });
  });

  const trackIdOf = (url: string) => url.match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{22})/)?.[1] ?? null;

  app.get('/spotify/playlist', async (c) => {
    const space = await spaceOf(c.get('userId'));
    if (!space) return c.json({ playlist: null });
    const { rows } = await db.query<{ url: string; owner_id: string }>('select url, owner_id from public.couple_playlists where space_id = $1', [space]);
    return c.json({ playlist: rows[0] ? { url: rows[0].url, mine: rows[0].owner_id === c.get('userId') } : null });
  });

  // Cria a playlist do casal (na conta de quem pede, se ainda não existe) e adiciona as
  // músicas do Spotify dedicadas que ainda não estão nela.
  app.post('/spotify/playlist/sync', async (c) => {
    if (!cfg.spotify) return c.json({ error: 'not_configured' }, 409);
    const me = c.get('userId');
    const space = await spaceOf(me);
    if (!space) return c.json({ status: 'bond_not_active' });
    let pl = (await db.query<{ owner_id: string; playlist_id: string; url: string }>(
      'select owner_id, playlist_id, url from public.couple_playlists where space_id = $1', [space])).rows[0];
    if (!pl) {
      if (!(await isConnected(me, 'spotify'))) return c.json({ error: 'not_connected' }, 409);
      const names = (await db.query<{ a: string; b: string }>(
        `select (select display_name from public.profiles where id = $1) as a, (select display_name from public.profiles where id = public.dc_partner_of($1)) as b`, [me])).rows[0];
      const r = await spotifyApi(await accessToken(me, 'spotify'), '/me/playlists', {
        method: 'POST',
        body: JSON.stringify({ name: `${names?.a ?? ''} ♡ ${names?.b ?? ''}`.trim(), description: 'Músicas que dedicamos um ao outro no DailyCouple.', public: false, collaborative: true }),
      });
      if (!r.ok) throw new Upstream('provider_unavailable');
      const j = (await r.json()) as { id: string; external_urls: { spotify: string } };
      await db.query(
        `insert into public.couple_playlists(space_id, owner_id, playlist_id, url) values ($1, $2, $3, $4) on conflict (space_id) do nothing`,
        [space, me, j.id, j.external_urls.spotify]);
      pl = (await db.query<{ owner_id: string; playlist_id: string; url: string }>(
        'select owner_id, playlist_id, url from public.couple_playlists where space_id = $1', [space])).rows[0];
    }
    const { rows } = await db.query<{ url: string }>(
      `select url from public.music_shares where space_id = $1 and deleted_at is null and provider = 'spotify' order by created_at`, [space]);
    const done = new Set((await db.query<{ track_id: string }>('select track_id from public.couple_playlist_items where space_id = $1', [space])).rows.map((r) => r.track_id));
    const missing = [...new Set(rows.map((r) => trackIdOf(r.url)).filter((x): x is string => !!x && !done.has(x)))].slice(0, 100);
    if (missing.length) {
      if (!(await isConnected(pl.owner_id, 'spotify'))) return c.json({ status: 'owner_not_connected', url: pl.url, mine: pl.owner_id === me });
      const r = await spotifyApi(await accessToken(pl.owner_id, 'spotify'), `/playlists/${encodeURIComponent(pl.playlist_id)}/items`, {
        method: 'POST',
        body: JSON.stringify({ uris: missing.map((id) => `spotify:track:${id}`) }),
      });
      if (r.status === 404) {
        // A playlist foi apagada no Spotify: esquece para criar outra na próxima vez.
        await db.query('delete from public.couple_playlist_items where space_id = $1', [space]);
        await db.query('delete from public.couple_playlists where space_id = $1', [space]);
        return c.json({ status: 'playlist_missing' });
      }
      if (!r.ok) throw new Upstream('provider_unavailable');
      await db.query(
        `insert into public.couple_playlist_items(space_id, track_id) select $1, unnest($2::text[]) on conflict do nothing`, [space, missing]);
    }
    return c.json({ status: 'ok', url: pl.url, mine: pl.owner_id === me, added: missing.length });
  });

  // Trakt: lê o progresso da própria pessoa para um título do catálogo. Não escreve no Trakt.
  app.post('/trakt/progress', async (c) => {
    if (!cfg.trakt) return c.json({ error: 'not_configured' }, 409);
    const { external_id } = (await c.req.json().catch(() => ({}))) as { external_id?: string };
    const m = /^(movie|tv):(\d{1,10})$/.exec(external_id ?? '');
    if (!m) return c.json({ error: 'invalid_entry' }, 400);
    const token = await accessToken(c.get('userId'), 'trakt');
    const type = m[1] === 'tv' ? 'show' : 'movie';
    const sr = await f(`https://api.trakt.tv/search/tmdb/${m[2]}?type=${type}`, { headers: traktHeaders(token) });
    if (!sr.ok) throw new Upstream('provider_unavailable');
    const found = ((await sr.json()) as { [k: string]: { ids: { trakt: number } } }[])[0]?.[type];
    if (!found) return c.json({ status: 'not_found' });
    if (type === 'movie') {
      const hr = await f(`https://api.trakt.tv/sync/history/movies/${found.ids.trakt}?limit=1`, { headers: traktHeaders(token) });
      if (!hr.ok) throw new Upstream('provider_unavailable');
      return c.json({ status: 'ok', movie_seen: ((await hr.json()) as unknown[]).length > 0 });
    }
    const pr = await f(`https://api.trakt.tv/shows/${found.ids.trakt}/progress/watched?hidden=false&specials=false`, { headers: traktHeaders(token) });
    if (!pr.ok) throw new Upstream('provider_unavailable');
    const j = (await pr.json()) as { seasons?: { number: number; episodes: { number: number; completed: boolean }[] }[] };
    let last: { season: number; episode: number } | null = null;
    for (const s of j.seasons ?? []) for (const e of s.episodes) if (e.completed) {
      if (!last || s.number > last.season || (s.number === last.season && e.number > last.episode)) last = { season: s.number, episode: e.number };
    }
    return c.json({ status: 'ok', last });
  });

  // Google Agenda: grava (ou atualiza) uma cópia do acordo confirmado na agenda da pessoa.
  app.post('/google-calendar/plan', async (c) => {
    if (!cfg.google) return c.json({ error: 'not_configured' }, 409);
    const userId = c.get('userId');
    const { plan_id } = (await c.req.json().catch(() => ({}))) as { plan_id?: string };
    if (!plan_id || !/^[0-9a-f-]{36}$/i.test(plan_id)) return c.json({ error: 'not_found' }, 404);
    // Lê o plano como a pessoa: a autorização é a mesma do app.
    const plans = (await asUser(db, userId, (cl) => cl.query('select public.list_plans() as r').then((r) => r.rows[0].r))) as {
      id: string; state: string; confirmed: { id: string; activity: string; starts_at: string | null; duration_minutes: number | null; local_date: string | null; link: string | null; note: string | null } | null;
    }[];
    const plan = plans.find((p) => p.id === plan_id);
    if (!plan || plan.state !== 'confirmed' || !plan.confirmed) return c.json({ status: 'not_confirmed' });
    const rev = plan.confirmed;
    const event: Record<string, unknown> = {
      summary: rev.activity,
      description: [rev.note, rev.link, 'DailyCouple'].filter(Boolean).join('\n'),
      source: { title: 'DailyCouple', url: `${cfg.appBase}/plan/${plan.id}` },
    };
    if (rev.starts_at) {
      const start = new Date(rev.starts_at);
      event.start = { dateTime: start.toISOString() };
      event.end = { dateTime: new Date(start.getTime() + (rev.duration_minutes ?? 60) * 60_000).toISOString() };
    } else if (rev.local_date) {
      const [y, mo, d] = rev.local_date.split('-').map(Number);
      event.start = { date: rev.local_date };
      event.end = { date: new Date(Date.UTC(y, mo - 1, d + 1)).toISOString().slice(0, 10) };
    } else return c.json({ status: 'not_confirmed' });
    const token = await accessToken(userId, 'google_calendar');
    const base = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
    const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
    const link = (await db.query<{ external_event_id: string }>('select external_event_id from public.calendar_event_links where user_id = $1 and plan_id = $2', [userId, plan.id])).rows[0];
    let r = link ? await f(`${base}/${encodeURIComponent(link.external_event_id)}`, { method: 'PATCH', headers, body: JSON.stringify(event) }) : null;
    if (!r || r.status === 404 || r.status === 410) r = await f(base, { method: 'POST', headers, body: JSON.stringify(event) });
    if (!r.ok) throw new Upstream(r.status === 401 || r.status === 403 ? 'reconnect_needed' : 'provider_unavailable', r.status === 401 || r.status === 403 ? 409 : 502);
    const ev = (await r.json()) as { id: string; htmlLink?: string };
    await db.query(
      `insert into public.calendar_event_links(user_id, plan_id, revision_id, external_event_id) values ($1, $2, $3, $4)
       on conflict (user_id, plan_id) do update set revision_id = excluded.revision_id, external_event_id = excluded.external_event_id, updated_at = now()`,
      [userId, plan.id, rev.id, ev.id]);
    return c.json({ status: link ? 'updated' : 'created', url: ev.htmlLink ?? null });
  });

  return app;
}
