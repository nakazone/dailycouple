// E3 pela API: avisos (com envio falso), exportação em ZIP e exclusão de conta.
import { execFileSync } from 'node:child_process';
import { unzipSync, strFromU8 } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuth } from '../src/auth.js';
import { createPool, type Db } from '../src/db.js';
import { exportOnce, purgeOnce } from '../src/exporter.js';
import { migrate } from '../src/migrate.js';
import { reapplyDeletions } from '../src/tombstones.js';
import { dispatchOnce, notificationPayload, type Sender } from '../src/push.js';
import type { Storage } from '../src/storage.js';

const DB = 'dc_e3_api_test';
const admin = process.env.DC_TEST_ADMIN_URL ?? 'postgres://postgres:postgres@localhost/postgres';
let db: Db;
let app: ReturnType<typeof createApp>;
const codes = new Map<string, string>();
const bucket = new Map<string, Uint8Array>();
const storage: Storage = {
  presignPut: async (p) => `mem://put/${p}`,
  presignGet: async (p) => `mem://get/${p}`,
  head: async (p) => (bucket.has(p) ? { size: bucket.get(p)!.byteLength, contentType: 'image/jpeg' } : null),
  put: async (p, b) => void bucket.set(p, b),
  get: async (p) => bucket.get(p) ?? null,
  remove: async (p) => void bucket.delete(p),
  list: async (prefix) => [...bucket.keys()].filter((k) => k.startsWith(prefix)),
};

async function req(path: string, opts: { token?: string; body?: unknown; method?: string } = {}) {
  const res = await app.request(path, {
    method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
    headers: { 'content-type': 'application/json', ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
}
async function signIn(email: string) {
  await req('/api/auth/email-otp/send-verification-otp', { body: { email, type: 'sign-in' } });
  const r = await req('/api/auth/sign-in/email-otp', { body: { email, otp: codes.get(email) } });
  return r.headers.get('set-auth-token')!;
}
const rpc = (t: string, fn: string, body: Record<string, unknown> = {}) => req(`/v1/rpc/${fn}`, { token: t, body }).then((r) => r.json);

let naka: string, le: string, spaceId: string;

beforeAll(async () => {
  execFileSync('psql', [admin, '-qc', `drop database if exists ${DB} with (force)`]);
  execFileSync('psql', [admin, '-qc', `create database ${DB}`]);
  db = createPool(admin.replace(/\/[^/]*$/, `/${DB}`));
  const auth = createAuth({ db, secret: 'test-secret-test-secret-test-secret-123', baseURL: 'http://localhost:3000', sendCode: async (to, c) => void codes.set(to, c), rateLimit: false });
  await migrate(db, auth);
  app = createApp({ db, storage, pushPublicKey: 'BPUBKEY', authHandler: (r) => auth.handler(r), userIdFrom: async (r) => (await auth.api.getSession({ headers: r.headers }))?.user.id ?? null });
  naka = await signIn('naka@example.com');
  le = await signIn('le@example.com');
  await rpc(naka, 'save_profile', { p_display_name: 'Naka', p_locale: 'pt-BR', p_time_zone: 'America/Los_Angeles', p_hour_cycle: 'h23' });
  await rpc(le, 'save_profile', { p_display_name: 'Lê', p_locale: 'en-US', p_time_zone: 'America/New_York', p_hour_cycle: 'h12' });
  const inv = await rpc(naka, 'create_invite');
  const claim = await rpc(le, 'claim_invite', { p_secret: inv.token });
  spaceId = (await rpc(naka, 'confirm_pairing', { p_invite_id: claim.invite_id })).space_id;
  await db.query('update public.profiles set quiet_from = 0, quiet_to = 0');
});
afterAll(async () => db.end());

describe('avisos', () => {
  it('chave pública e inscrição do aparelho', async () => {
    expect((await req('/v1/push/key', { token: le })).json).toEqual({ key: 'BPUBKEY' });
    expect(await rpc(le, 'save_push_subscription', { p_endpoint: 'https://push.example.com/le', p_p256dh: 'k', p_auth: 'a' })).toEqual({ status: 'ok' });
  });

  it('entrega o aviso genérico no idioma de quem recebe e remove aparelho que sumiu', async () => {
    const sent: { endpoint: string; payload: string }[] = [];
    const send: Sender = async (s, payload) => {
      sent.push({ endpoint: s.endpoint, payload });
      return s.endpoint.endsWith('/gone') ? { ok: false, gone: true } : { ok: true, gone: false };
    };
    await rpc(le, 'save_push_subscription', { p_endpoint: 'https://push.example.com/gone', p_p256dh: 'k', p_auth: 'a' });
    await rpc(naka, 'publish_moment', { p_id: crypto.randomUUID(), p_space_id: spaceId, p_body: 'texto íntimo', p_media_id: null });
    expect(await dispatchOnce(db, send)).toBe(1);
    expect(sent).toHaveLength(2);
    const p = JSON.parse(sent[0].payload);
    expect(p.body).toBe('Naka shared a new moment.');
    expect(p.title).toBe('A moment for you 📸');
    expect(sent[0].payload).not.toContain('íntimo');
    expect((await rpc(le, 'notification_status')).devices).toBe(1);
    expect(await dispatchOnce(db, send)).toBe(0); // nada repetido
  });

  it('textos não citam conteúdo', () => {
    expect(notificationPayload('plan_reminder', 'pt-BR', 'x').body).toBe('Seu encontro começa em 30 minutos.');
    expect(notificationPayload('plan_proposed', 'pt-BR', 'x', 'Lê').body).toBe('Lê propôs um encontro. Toque para responder.');
    expect(notificationPayload('nudge', 'pt-BR', 'x', null).title).toBe('Pensando em você 💓');
    expect(notificationPayload('nudge', 'pt-BR', 'x', null).body).toBe('Seu par mandou um carinho. Toque para retribuir.');
    expect(notificationPayload('doodle', 'en-US', 'x', '  Ana   Maria ').body).toBe('Ana Maria sent you a note.');
    expect(notificationPayload('moment', 'pt-BR', 'x', 'M'.repeat(60)).body.startsWith(`${'M'.repeat(29)}… compartilhou`)).toBe(true);
  });
});

describe('exportação', () => {
  it('gera um ZIP só com o conteúdo de quem pediu e entrega URL curta', async () => {
    const mediaId = crypto.randomUUID();
    const reg = (await req('/v1/media', { token: naka, body: { media_id: mediaId, space_id: spaceId } })).json;
    bucket.set(reg.path, new Uint8Array([0xff, 0xd8, 0xff, 0xd9]));
    await req('/v1/media/complete', { token: naka, body: { path: reg.path } });
    await rpc(naka, 'publish_moment', { p_id: crypto.randomUUID(), p_space_id: spaceId, p_body: 'com foto', p_media_id: mediaId });
    await rpc(le, 'publish_moment', { p_id: crypto.randomUUID(), p_space_id: spaceId, p_body: 'da Lê', p_media_id: null });

    const r = await rpc(naka, 'request_export');
    expect(r.status).toBe('ok');
    expect(await exportOnce(db, storage)).toBe(true);
    const list = await rpc(naka, 'my_exports');
    expect(list[0].state).toBe('ready');
    const dl = await req(`/v1/exports/${list[0].id}/download`, { token: naka });
    expect(dl.json.url).toMatch(/^mem:\/\/get\/exports\//);
    expect((await req(`/v1/exports/${list[0].id}/download`, { token: le })).status).toBe(404);

    const zip = unzipSync(bucket.get(dl.json.url.replace('mem://get/', ''))!);
    const names = Object.keys(zip);
    expect(names).toContain('momentos.html');
    expect(names.some((n) => n.startsWith('fotos/'))).toBe(true);
    const html = strFromU8(zip['momentos.html']);
    expect(html).toContain('com foto');
    expect(html).not.toContain('da Lê');
  });
});

describe('exclusão de conta', () => {
  it('pede confirmação, encerra tudo, derruba a sessão e um novo login começa do zero', async () => {
    expect((await req('/v1/me/delete', { token: le, body: { confirm: 'no' } })).json).toEqual({ error: 'confirmation_required' });
    const r = await req('/v1/me/delete', { token: le, body: { confirm: 'DELETE' } });
    expect(r.json).toEqual({ status: 'deleted' });
    expect((await req('/v1/me/profile', { token: le })).status).toBe(401);
    expect((await rpc(naka, 'my_space')).status).toBe('none');
    const again = await signIn('le@example.com');
    expect((await req('/v1/me/profile', { token: again })).json).toBeNull();
    expect(await purgeOnce(db, storage)).toBeGreaterThanOrEqual(0);
  });
});

describe('restauração de backup (T27)', () => {
  it('a exclusão deixa um marcador só com o id e é reaplicada se a conta voltar', async () => {
    const tomb = [...bucket.keys()].filter((k) => k.startsWith('_tombstones/'));
    expect(tomb).toHaveLength(1);
    const mark = JSON.parse(new TextDecoder().decode(bucket.get(tomb[0])!));
    expect(Object.keys(mark).sort()).toEqual(['deleted_at', 'id']);
    // Simula o backup antigo: a conta e o perfil reaparecem no banco.
    await db.query(`insert into "user"(id, name, email, "emailVerified", "createdAt", "updatedAt") values ($1, 'Lê', 'le-old@example.com', true, now(), now())`, [mark.id]);
    await db.query(`update public.profiles set deleted_at = null where id = $1`, [mark.id]);
    expect(await reapplyDeletions(db, storage)).toBe(1);
    expect((await db.query('select 1 from "user" where id = $1', [mark.id])).rowCount).toBe(0);
    expect((await db.query('select deleted_at from public.profiles where id = $1', [mark.id])).rows[0]?.deleted_at ?? 'gone').not.toBeNull();
    // Rodar de novo não faz nada.
    expect(await reapplyDeletions(db, storage)).toBe(0);
  });
});
