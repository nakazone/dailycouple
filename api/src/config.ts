// Variáveis de ambiente. No Railway, DATABASE_URL e as do bucket vêm por referência.
function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

function either(a: string, b: string): string {
  const v = process.env[a] || process.env[b];
  if (!v) throw new Error(`Variável de ambiente ausente: ${a} (ou ${b})`);
  return v;
}

function hasAny(...names: string[]) {
  return names.some((n) => !!process.env[n]);
}

export const isProd = process.env.NODE_ENV === 'production';

export function loadConfig() {
  return {
    port: Number(process.env.PORT ?? 3000),
    databaseUrl: need('DATABASE_URL'),
    authSecret: need('BETTER_AUTH_SECRET'),
    authUrl: need('BETTER_AUTH_URL'), // URL pública da API, ex.: https://api.dailycouple.app
    resendKey: process.env.RESEND_API_KEY ?? null,
    // Temporário: lista separada por vírgulas de e-mails cujo código sai no log (sem domínio no Resend).
    otpLogEmails: new Set((process.env.OTP_LOG_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)),
    // Entrar com Google (opcional): cliente OAuth do tipo "Aplicativo da Web" no Google Cloud.
    google:
      process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
        ? { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }
        : null,
    // Beta: aceita voltar para o Expo Go (exp://). Desligar quando o app for por build próprio.
    // Avisos (Web Push). Gere as chaves com: npx web-push generate-vapid-keys
    push:
      process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
        ? {
            publicKey: process.env.VAPID_PUBLIC_KEY,
            privateKey: process.env.VAPID_PRIVATE_KEY,
            subject: process.env.VAPID_SUBJECT ?? 'https://dailycouple.app',
          }
        : null,
    // Versão web do app: origens para onde o login com Google pode voltar.
    webAppOrigins: (process.env.WEB_APP_ORIGINS ?? 'https://app.dailycouple.app')
      .split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter((o) => o.startsWith('https://') || (!isProd && o.startsWith('http://localhost'))),
    oauthAllowExpoGo: process.env.OAUTH_ALLOW_EXPO_GO === 'true',
    // Sem domínio verificado no Resend, onboarding@resend.dev só entrega no e-mail dono da conta Resend.
    emailFrom: process.env.EMAIL_FROM ?? 'DailyCouple <onboarding@resend.dev>',
    // Fotos: opcional para a API subir. Sem bucket, login, convite e notas funcionam e as
    // rotas de foto respondem 503 "storage_unavailable".
    s3: hasAny('AWS_ENDPOINT_URL', 'S3_ENDPOINT')
      ? {
          // Aceita os nomes que o Railway Bucket expõe (AWS_*) ou S3_* definidos à mão.
          endpoint: either('AWS_ENDPOINT_URL', 'S3_ENDPOINT'),
          region: process.env.AWS_DEFAULT_REGION || process.env.S3_REGION || 'auto',
          bucket: either('AWS_S3_BUCKET_NAME', 'S3_BUCKET'),
          accessKeyId: either('AWS_ACCESS_KEY_ID', 'S3_ACCESS_KEY_ID'),
          secretAccessKey: either('AWS_SECRET_ACCESS_KEY', 'S3_SECRET_ACCESS_KEY'),
          forcePathStyle: (process.env.AWS_S3_URL_STYLE ?? '') === 'path' || process.env.S3_FORCE_PATH_STYLE === 'true',
        }
      : null,
  };
}
export type Config = ReturnType<typeof loadConfig>;
