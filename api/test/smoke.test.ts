// Toda função da lista responde sem erro interno para uma pessoa recém-cadastrada.
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuth } from '../src/auth.js';
import { createPool, type Db } from '../src/db.js';
import { migrate } from '../src/migrate.js';

const DB = 'dc_smoke_test';
const admin = process.env.DC_TEST_ADMIN_URL ?? 'postgres://postgres:postgres@localhost/postgres';
let db: Db;
let app: ReturnType<typeof createApp>;
const codes = new Map<string, string>();

beforeAll(async () => {
  execFileSync('psql', [admin, '-qc', `drop database if exists ${DB} with (force)`]);
  execFileSync('psql', [admin, '-qc', `create database ${DB}`]);
  db = createPool(admin.replace(/\/[^/]*$/, `/${DB}`));
  const auth = createAuth({ db, secret: 'test-secret-test-secret-test-secret-123', baseURL: 'http://localhost:3000', sendCode: async (to, c) => void codes.set(to, c), rateLimit: false });
  await migrate(db, auth);
  app = createApp({ db, storage: null, authHandler: (r) => auth.handler(r), userIdFrom: async (r) => (await auth.api.getSession({ headers: r.headers }))?.user.id ?? null });
});
afterAll(async () => db.end());

const post = (path: string, body: unknown, token?: string) =>
  app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });

it('fluxo do cadastro até o convite não dá erro interno', async () => {
  const email = 'novo@example.com';
  await post('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
  const r = await post('/api/auth/sign-in/email-otp', { email, otp: codes.get(email) });
  const t = r.headers.get('set-auth-token')!;
  const me0 = await app.request('/v1/me/profile', { headers: { authorization: `Bearer ${t}` } });
  expect(me0.status).toBe(200);
  const steps: [string, unknown][] = [
    ['save_profile', { p_display_name: 'Naka', p_locale: 'pt-BR', p_time_zone: 'America/Los_Angeles', p_hour_cycle: 'h23', p_city_label: null }],
    ['my_space', {}],
    ['pending_claim', {}],
    ['create_invite', {}],
    ['pending_claim', {}],
    ['app_limits', {}],
    ['list_plans', {}],
    ['next_plan', {}],
    ['save_notification_prefs', { p_moments: true, p_plans: true, p_reminders: true }],
  ];
  for (const [fn, body] of steps) {
    const res = await post(`/v1/rpc/${fn}`, body, t);
    const text = await res.text();
    expect(`${fn} ${res.status} ${text}`).not.toMatch(/ 5\d\d /);
  }
});
