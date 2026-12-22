import { Hono } from 'hono';

/** Public availability contract. No prices or receipts exist before a real provider is ready. */
export type SupportAvailability = {
  status: 'unavailable';
  reason: 'not_configured';
  one_time: true;
  benefits: false;
  offers: never[];
};

/**
 * Apoio voluntário is visible in the app, but charging is deliberately unavailable.
 * A future activation must add an approved provider adapter, verified transactions and
 * storefront/market checks. An environment flag or a client-supplied URL is insufficient.
 * These routes neither access the couple's data nor create payment records.
 * Mount only behind the parent /v1 authentication middleware.
 */
export function supportRoutes() {
  const app = new Hono();

  app.get('/support', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json<SupportAvailability>({
      status: 'unavailable',
      reason: 'not_configured',
      one_time: true,
      benefits: false,
      offers: [],
    });
  });

  // No body is processed or forwarded while there is no configured payment adapter.
  app.post('/support/checkout', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json({ error: 'support_not_available' }, 503);
  });

  return app;
}
