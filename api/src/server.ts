import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { createAuth } from './auth.js';
import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { resendSender } from './email.js';
import { oauthRoutes } from './oauth.js';
import { migrate } from './migrate.js';
import { s3Storage } from './storage.js';

const cfg = loadConfig();
const db = createPool(cfg.databaseUrl);
const auth = createAuth({
  db, secret: cfg.authSecret, baseURL: cfg.authUrl, sendCode: resendSender(cfg.resendKey, cfg.emailFrom, cfg.otpLogEmails),
  google: cfg.google,
  webOrigins: cfg.webAppOrigins,
});
if (!cfg.google) console.warn('[auth] GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET ausentes: login com Google desligado');
if (cfg.otpLogEmails.size) console.warn(`[auth] OTP_LOG_EMAILS ativo para ${cfg.otpLogEmails.size} e-mail(s): remova quando o domínio do Resend estiver verificado`);

await migrate(db, auth);
if (!cfg.s3) console.warn('[api] bucket não configurado (AWS_ENDPOINT_URL): fotos desativadas');

const app = createApp({
  db,
  storage: cfg.s3 ? s3Storage(cfg.s3) : null,
  authHandler: (req) => auth.handler(req),
  oauth: oauthRoutes(auth, { google: !!cfg.google, allowExpoGo: cfg.oauthAllowExpoGo, webOrigins: cfg.webAppOrigins, secure: cfg.authUrl.startsWith('https://') }),
  async userIdFrom(req) {
    const s = await auth.api.getSession({ headers: req.headers });
    return s?.user.id ?? null;
  },
});

serve({ fetch: app.fetch, port: cfg.port }, (i) => console.info(`[api] ouvindo na porta ${i.port}`));
