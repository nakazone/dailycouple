import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { Db } from '../src/db.js';

const unavailable = {
  status: 'unavailable',
  reason: 'not_configured',
  one_time: true,
  benefits: false,
  offers: [],
};

describe('apoio voluntário sem provedor: acesso autenticado e cobrança fechada', () => {
  const query = vi.fn(() => { throw new Error('Support must not access the database'); });
  const connect = vi.fn(() => { throw new Error('Support must not access the database'); });
  const network = vi.fn(() => { throw new Error('Support must not contact a provider'); });
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', network);
    app = createApp({
      db: { query, connect } as unknown as Db,
      storage: null,
      userIdFrom: async (req) => req.headers.get('authorization') === 'Bearer valid-user' ? 'user-without-a-couple' : null,
    });
  });

  afterEach(() => {
    expect(query).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
    expect(network).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each(['GET', 'POST'] as const)('rejects unauthenticated %s access before handling support', async (method) => {
    const path = method === 'GET' ? '/v1/support' : '/v1/support/checkout';
    const res = await app.request(path, { method });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'not_authenticated' });
  });

  it('returns no prices, personal data or receipts, even for a user without a couple', async () => {
    const res = await app.request('/v1/support', { headers: { authorization: 'Bearer valid-user' } });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual(unavailable);
  });

  it('cannot be enabled by a forged offer, receipt, checkout URL or environment flag', async () => {
    vi.stubEnv('SUPPORT_ENABLED', 'true');
    vi.stubEnv('SUPPORT_CHECKOUT_URL', 'https://example.invalid/charge');
    const res = await app.request('/v1/support/checkout?enabled=true&provider=stripe', {
      method: 'POST',
      headers: { authorization: 'Bearer valid-user', 'content-type': 'application/json' },
      body: JSON.stringify({
        enabled: true,
        offer_id: 'support.large',
        amount: 3000,
        currency: 'BRL',
        provider: 'stripe',
        checkout_url: 'https://example.invalid/charge',
        receipt: 'client-supplied-success',
        space_id: 'someone-elses-couple',
      }),
    });
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: 'support_not_available' });

    const state = await app.request('/v1/support', { headers: { authorization: 'Bearer valid-user' } });
    expect(await state.json()).toEqual(unavailable);
  });

  it('rejects retries and malformed checkout bodies without creating effects', async () => {
    for (const body of ['{', '{}', '{}']) {
      const res = await app.request('/v1/support/checkout', {
        method: 'POST',
        headers: { authorization: 'Bearer valid-user', 'content-type': 'application/json' },
        body,
      });
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: 'support_not_available' });
    }
  });
});
