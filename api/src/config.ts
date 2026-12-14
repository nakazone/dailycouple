// Variáveis de ambiente. No Railway, DATABASE_URL e as do bucket vêm por referência.
function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

export const isProd = process.env.NODE_ENV === 'production';

export function loadConfig() {
  return {
    port: Number(process.env.PORT ?? 3000),
    databaseUrl: need('DATABASE_URL'),
    authSecret: need('BETTER_AUTH_SECRET'),
    authUrl: need('BETTER_AUTH_URL'), // URL pública da API, ex.: https://api.dailycouple.app
    resendKey: process.env.RESEND_API_KEY ?? null,
    emailFrom: process.env.EMAIL_FROM ?? 'DailyCouple <acesso@dailycouple.app>',
    s3: {
      // Railway Buckets: copie as credenciais do bucket para estas variáveis.
      endpoint: need('S3_ENDPOINT'),
      region: process.env.S3_REGION ?? 'auto',
      bucket: need('S3_BUCKET'),
      accessKeyId: need('S3_ACCESS_KEY_ID'),
      secretAccessKey: need('S3_SECRET_ACCESS_KEY'),
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    },
  };
}
export type Config = ReturnType<typeof loadConfig>;
