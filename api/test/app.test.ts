// API ponta a ponta: Better Auth real (e-mail + código), Postgres real, bucket falso.
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuth } from '../src/auth.js';
import { sendFailure } from '../src/email.js';
import { createPool, type Db } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import type { Storage } from '../src/storage.js';

const DB = 'dc_api_test';
const admin = process.env.DC_TEST_ADMIN_URL ?? 'postgres://postgres:postgres@localhost/postgres';
const url = admin.replace(/\/[^/]*$/, `/${DB}`);

let db: Db;
let app: ReturnType<typeof createApp>;
const codes = new Map<string, string>();
const bucket = new Map<string, { size: number; contentType: string }>();

const storage: Storage = {
  presignPut: async (p) => `mem://put/${p}`,
  presignGet: async (p) => `mem://get/${p}`,
  head: async (p) => bucket.get(p) ?? null,
  put: async (p, body, contentType) => { bucket.set(p, { size: body.byteLength, contentType }); },
};

async function req(path: string, opts: { token?: string; body?: unknown; method?: string } = {}) {
  const res = await app.request(path, {
    method: opts.method ?? 'POST',
    headers: {
      'content-type': 'application/json',
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
}

async function signIn(email: string) {
  const sent = await req('/api/auth/email-otp/send-verification-otp', { body: { email, type: 'sign-in' } });
  expect(sent.status).toBe(200);
  const r = await req('/api/auth/sign-in/email-otp', { body: { email, otp: codes.get(email) } });
  expect(r.status).toBe(200);
  const token = r.headers.get('set-auth-token');
  expect(token).toBeTruthy();
  return token!;
}

const rpc = (token: string, fn: string, body: Record<string, unknown> = {}) => req(`/v1/rpc/${fn}`, { token, body });

beforeAll(async () => {
  execFileSync('psql', [admin, '-qc', `drop database if exists ${DB} with (force)`]);
  execFileSync('psql', [admin, '-qc', `create database ${DB}`]);
  db = createPool(url);
  const auth = createAuth({
    db,
    secret: 'test-secret-test-secret-test-secret-123',
    baseURL: 'http://localhost:3000',
    sendCode: async (to, code) => {
      if (to.startsWith('falha@')) {
        sendFailure.getStore()!.failed = true;
        throw new Error('sem envio');
      }
      codes.set(to, code);
    },
    rateLimit: false, // todos os testes vêm do mesmo IP
  });
  await migrate(db, auth);
  await migrate(db, auth); // idempotente: segunda execução não reaplica
  app = createApp({
    db,
    storage,
    authHandler: (r) => auth.handler(r),
    userIdFrom: async (r) => (await auth.api.getSession({ headers: r.headers }))?.user.id ?? null,
  });
});
afterAll(async () => {
  await db.end();
});

describe('envio do código', () => {
  it('avisa o app quando o e-mail não sai', async () => {
    const r = await req('/api/auth/email-otp/send-verification-otp', { body: { email: 'falha@example.com', type: 'sign-in' } });
    expect(r.status).toBe(503);
    expect(r.json.error).toBe('email_unavailable');
  });
});

describe('API', () => {
  it('exige sessão e só expõe funções da lista', async () => {
    expect((await req('/v1/rpc/my_space', { body: {} })).status).toBe(401);
    const t = await signIn('alguem@example.com');
    expect((await rpc(t, 'dc_mark_media_uploaded')).status).toBe(404);
    expect((await rpc(t, 'create_invite')).json).toEqual({ error: 'profile_required' });
  });

  it('código errado não entra', async () => {
    await req('/api/auth/email-otp/send-verification-otp', { body: { email: 'x@example.com', type: 'sign-in' } });
    const r = await req('/api/auth/sign-in/email-otp', { body: { email: 'x@example.com', otp: '000000' } });
    expect(r.status).toBeGreaterThanOrEqual(400);
  });

  it('primeira troca completa: perfis, convite, confirmação, foto, reação, memórias, encerrar', async () => {
    const naka = await signIn('naka@example.com');
    const le = await signIn('le@example.com');
    expect((await rpc(naka, 'save_profile', { p_display_name: 'Naka', p_locale: 'pt-BR', p_time_zone: 'America/Los_Angeles', p_hour_cycle: 'h23' })).status).toBe(200);
    await rpc(le, 'save_profile', { p_display_name: 'Lê', p_locale: 'pt-BR', p_time_zone: 'America/New_York', p_hour_cycle: 'h23' });
    expect((await req('/v1/me/profile', { token: le, method: 'GET' })).json.display_name).toBe('Lê');

    const inv = (await rpc(naka, 'create_invite')).json;
    const claim = (await rpc(le, 'claim_invite', { p_secret: inv.code })).json;
    expect(claim.status).toBe('claimed');
    expect((await rpc(naka, 'pending_claim')).json.claimant_name).toBe('Lê');
    const done = (await rpc(naka, 'confirm_pairing', { p_invite_id: claim.invite_id })).json;
    expect(done.status).toBe('active');
    const spaceId = done.space_id;

    // Foto: reserva, upload (falso), conferência no bucket, publicação.
    const mediaId = crypto.randomUUID();
    const reg = (await req('/v1/media', { token: naka, body: { media_id: mediaId, space_id: spaceId } })).json;
    expect(reg.upload_url).toBe(`mem://put/${reg.path}`);
    expect((await req('/v1/media/complete', { token: naka, body: { path: reg.path } })).json.status).toBe('media_missing');
    // Segunda via de envio, pela API: só o dono, só JPEG.
    const up = (token: string, body: Uint8Array, type = 'image/jpeg') =>
      app.request(`/v1/media/upload?path=${encodeURIComponent(reg.path)}`, { method: 'PUT', headers: { 'content-type': type, authorization: `Bearer ${token}` }, body });
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    expect((await up(le, jpeg)).status).toBe(403);
    expect((await up(naka, new Uint8Array([1, 2, 3]))).status).toBe(415);
    expect((await up(naka, jpeg, 'image/png')).status).toBe(415);
    expect((await up(naka, jpeg)).status).toBe(200);
    expect(bucket.get(reg.path)?.size).toBe(7);
    bucket.set(reg.path, { size: 300_000, contentType: 'image/jpeg' });
    expect((await req('/v1/media/complete', { token: le, body: { path: reg.path } })).status).toBe(403);
    expect((await req('/v1/media/complete', { token: naka, body: { path: reg.path } })).json.status).toBe('ok');
    const momentId = crypto.randomUUID();
    const pub = (await rpc(naka, 'publish_moment', { p_id: momentId, p_space_id: spaceId, p_body: 'Achei sua caneca', p_media_id: mediaId })).json;
    expect(pub.status).toBe('published');

    const list = (await rpc(le, 'list_moments', { p_limit: 20 })).json;
    expect(list).toHaveLength(1);
    expect((await req('/v1/media/read-url', { token: le, body: { path: list[0].media_path } })).json.url).toContain('mem://get/');

    expect((await rpc(le, 'set_reaction', { p_moment_id: momentId, p_active: true, p_base_version: 0 })).json.status).toBe('ok');
    expect((await rpc(naka, 'list_moments', {})).json[0].partner_reacted).toBe(true);

    // Plano: Naka propõe 19:00 em LA; Lê aceita a revisão exibida.
    const plan = (await rpc(naka, 'propose_plan', { p_id: crypto.randomUUID(), p_space_id: spaceId, p_kind: 'remote',
      p_activity: 'Nosso date', p_local_date: '2027-12-16', p_local_time: '19:00', p_zone: 'America/Los_Angeles',
      p_duration_minutes: 60 })).json;
    expect(plan.status).toBe('ok');
    const acc = (await rpc(le, 'respond_plan', { p_revision_id: plan.plan.pending.id, p_response: 'accept' })).json;
    expect(acc.plan.state).toBe('confirmed');
    expect((await rpc(naka, 'next_plan')).json.id).toBe(plan.plan.id);

    expect((await rpc(le, 'end_space', { p_space_id: spaceId })).json.status).toBe('ended');
    expect((await req('/v1/media/read-url', { token: le, body: { path: list[0].media_path } })).status).toBe(403);
    expect((await req('/v1/media/read-url', { token: naka, body: { path: list[0].media_path } })).status).toBe(200); // arquivo autoral
    expect((await req(`/v1/moments/${momentId}/state`, { token: le, method: 'GET' })).json).toBeNull();
  });

  it('sem bucket configurado, rotas de foto respondem 503 e o resto funciona', async () => {
    const noStorage = createApp({ db, storage: null, userIdFrom: async () => crypto.randomUUID() });
    const r = await noStorage.request('/v1/media', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
    expect(r.status).toBe(503);
    expect((await noStorage.request('/health').then((x) => x.json())).storage).toBe(false);
  });

  it('limita buscas de convite por IP', async () => {
    const t = await signIn('ip@example.com');
    await rpc(t, 'save_profile', { p_display_name: 'Ip', p_locale: 'pt-BR', p_time_zone: 'America/Sao_Paulo' });
    let last;
    for (let i = 0; i < 31; i++) last = (await rpc(t, 'preview_invite', { p_secret: `NOPE${i}` })).json;
    expect(last.status).toBe('rate_limited');
  });
});
