// Login com Google: início, retorno e entrega do token ao app (sem chamar o Google).
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuth } from '../src/auth.js';
import { createPool, type Db } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { allowedReturn, oauthRoutes } from '../src/oauth.js';

const DB = 'dc_oauth_test';
const admin = process.env.DC_TEST_ADMIN_URL ?? 'postgres://postgres:postgres@localhost/postgres';
const url = admin.replace(/\/[^/]*$/, `/${DB}`);
const APP = 'dailycouple://oauth';

let db: Db;
let app: ReturnType<typeof createApp>;
const codes = new Map<string, string>();

const cookiesOf = (h: Headers) => h.getSetCookie().map((c) => c.split(';')[0]).join('; ');

beforeAll(async () => {
  execFileSync('psql', [admin, '-qc', `drop database if exists ${DB} with (force)`]);
  execFileSync('psql', [admin, '-qc', `create database ${DB}`]);
  db = createPool(url);
  const auth = createAuth({
    db,
    secret: 'test-secret-test-secret-test-secret-123',
    baseURL: 'http://localhost:3000',
    sendCode: async (to, code) => void codes.set(to, code),
    rateLimit: false,
    google: { clientId: 'test-client.apps.googleusercontent.com', clientSecret: 'test-secret' },
  });
  await migrate(db, auth);
  app = createApp({
    db,
    storage: null,
    authHandler: (r) => auth.handler(r),
    userIdFrom: async (r) => (await auth.api.getSession({ headers: r.headers }))?.user.id ?? null,
    oauth: oauthRoutes(auth, { google: true, allowExpoGo: false, secure: false }),
  });
});
afterAll(async () => {
  await db.end();
});

describe('login com Google', () => {
  it('só aceita voltar para o app (e Expo Go quando ligado)', () => {
    expect(allowedReturn('dailycouple://oauth', false)).toBe(true);
    expect(allowedReturn('exp://192.168.0.2:8081/--/oauth', false)).toBe(false);
    expect(allowedReturn('exp://192.168.0.2:8081/--/oauth', true)).toBe(true);
    expect(allowedReturn('https://evil.example/x', true)).toBe(false);
    expect(allowedReturn('javascript:alert(1)', true)).toBe(false);
    const web = ['https://app.dailycouple.app'];
    expect(allowedReturn('https://app.dailycouple.app/oauth', false, web)).toBe(true);
    expect(allowedReturn('https://app.dailycouple.app.evil.example/oauth', false, web)).toBe(false);
    expect(allowedReturn('https://app.dailycouple.app/other', false, web)).toBe(false);
  });

  it('informa se o Google está ligado', async () => {
    const r = await app.request('/oauth/providers');
    expect(await r.json()).toEqual({ google: true });
  });

  it('inicia no Google e guarda o retorno num cookie', async () => {
    expect((await app.request('/oauth/google/start?redirect=https://evil.example')).status).toBe(400);
    const r = await app.request(`/oauth/google/start?redirect=${encodeURIComponent(APP)}`);
    expect(r.status).toBe(302);
    const loc = new URL(r.headers.get('location')!);
    expect(loc.host).toBe('accounts.google.com');
    expect(loc.searchParams.get('client_id')).toBe('test-client.apps.googleusercontent.com');
    expect(loc.searchParams.get('redirect_uri')).toBe('http://localhost:3000/api/auth/callback/google');
    expect(cookiesOf(r.headers)).toContain('dc_oauth_return=');
  });

  it('sem o cookie da tentativa, não entrega nada', async () => {
    expect((await app.request('/oauth/finish')).status).toBe(400);
  });

  it('devolve o erro ao app quando não há sessão', async () => {
    const r = await app.request('/oauth/finish?error=access_denied', { headers: { cookie: `dc_oauth_return=${encodeURIComponent(APP)}` } });
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe(`${APP}?error=access_denied`);
  });

  it('entrega ao app um token que funciona como sessão', async () => {
    const email = 'google@example.com';
    await app.request('/api/auth/email-otp/send-verification-otp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, type: 'sign-in' }),
    });
    const signed = await app.request('/api/auth/sign-in/email-otp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, otp: codes.get(email) }),
    });
    const session = cookiesOf(signed.headers);
    const r = await app.request('/oauth/finish', { headers: { cookie: `${session}; dc_oauth_return=${encodeURIComponent(APP)}` } });
    expect(r.status).toBe(302);
    const loc = new URL(r.headers.get('location')!);
    const token = loc.searchParams.get('token')!;
    expect(token).toBeTruthy();
    expect(r.headers.getSetCookie().some((c) => c.includes('better-auth.session_token=;'))).toBe(true);
    const me = await app.request('/v1/me/profile', { headers: { authorization: `Bearer ${token}` } });
    expect(me.status).not.toBe(401);
  });
});
