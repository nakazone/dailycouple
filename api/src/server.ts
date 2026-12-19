import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { createAuth } from './auth.js';
import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { resendSender } from './email.js';
import { oauthRoutes } from './oauth.js';
import { exportOnce, purgeOnce } from './exporter.js';
import { dispatchOnce, webPushSender } from './push.js';
import { migrate } from './migrate.js';
import { integrationsFromEnv } from './integrations.js';
import { s3Storage } from './storage.js';
import { reapplyDeletions } from './tombstones.js';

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

const storage = cfg.s3 ? s3Storage(cfg.s3) : null;
// Depois de restaurar um backup, contas já excluídas voltariam: reaplica as exclusões ao subir.
void reapplyDeletions(db, storage).then(
  (n) => n && console.warn(`[tombstones] ${n} conta(s) excluída(s) de novo após restauração`),
  (e) => console.error(`[tombstones] ${(e as Error).name}`),
);
const app = createApp({
  db,
  storage,
  pushPublicKey: cfg.push?.publicKey ?? null,
  integrations: {
    secret: cfg.authSecret,
    apiBase: cfg.authUrl.replace(/\/$/, ''),
    appBase: cfg.webAppOrigins[0] ?? 'https://app.dailycouple.app',
    ...integrationsFromEnv(),
  },
  authHandler: (req) => auth.handler(req),
  oauth: oauthRoutes(auth, { google: !!cfg.google, allowExpoGo: cfg.oauthAllowExpoGo, webOrigins: cfg.webAppOrigins, secure: cfg.authUrl.startsWith('https://') }),
  async userIdFrom(req) {
    const s = await auth.api.getSession({ headers: req.headers });
    return s?.user.id ?? null;
  },
});

serve({ fetch: app.fetch, port: cfg.port }, (i) => console.info(`[api] ouvindo na porta ${i.port}`));

// Trabalhos em segundo plano. Cada rodada é curta e segura de repetir; o banco usa
// "skip locked", então mais de uma instância da API não duplica envios.
function every(ms: number, name: string, fn: () => Promise<unknown>) {
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await fn();
    } catch (e) {
      console.error(`[${name}] ${(e as Error).name}: ${(e as Error).message.slice(0, 120)}`);
    } finally {
      running = false;
    }
  }, ms).unref();
}
// Nosso espaço: ocorrências dos rituais dos próximos dias e entrega das cartas agendadas.
every(10 * 60_000, 'rituals', () => db.query('select public.dc_generate_all_occurrences()'));
every(60_000, 'letters', () => db.query('select public.dc_deliver_letters()'));
every(30_000, 'day-passage', () => db.query('select public.dc_deliver_scheduled_moments()'));
if (cfg.push) {
  const send = webPushSender(cfg.push);
  every(15_000, 'push', () => dispatchOnce(db, send));
} else {
  console.warn('[push] VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY ausentes: avisos desligados');
}
if (storage) {
  every(10_000, 'export', () => exportOnce(db, storage));
  every(10 * 60_000, 'purge', () => purgeOnce(db, storage));
}
