// Autenticação por e-mail + código (e Google, se configurado) com Better Auth (biblioteca mantida; RF01 pede não
// construir verificador próprio). O app recebe um token de sessão (plugin bearer).
import { betterAuth } from 'better-auth';
import { bearer, emailOTP } from 'better-auth/plugins';
import type { Db } from './db.js';
import type { SendCode } from './email.js';

export function createAuth(opts: { db: Db; secret: string; baseURL: string; sendCode: SendCode; rateLimit?: boolean; google?: { clientId: string; clientSecret: string } | null; webOrigins?: string[] }) {
  return betterAuth({
    database: opts.db,
    secret: opts.secret,
    baseURL: opts.baseURL,
    basePath: '/api/auth',
    // App nativo (esquema) e a versão web, que manda Origin em toda chamada.
    trustedOrigins: ['dailycouple://', ...(opts.webOrigins ?? [])],
    advanced: {
      database: { generateId: 'uuid' },
      // IP do cliente para o limite de tentativas. Atrás do Cloudflare o x-forwarded-for tem
      // dois saltos (que o Better Auth recusa), então vale primeiro o cf-connecting-ip.
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip', 'x-real-ip', 'x-forwarded-for'] },
    },
    // Google: a mesma pessoa que já entrou por e-mail continua na mesma conta.
    socialProviders: opts.google
      ? { google: { clientId: opts.google.clientId, clientSecret: opts.google.clientSecret, prompt: 'select_account' } }
      : {},
    account: { accountLinking: { enabled: true, trustedProviders: ['google'] } },
    session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: opts.rateLimit ?? true, window: 60, max: 30, storage: 'database' },
    plugins: [
      bearer(),
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        allowedAttempts: 5,
        storeOTP: 'hashed',
        async sendVerificationOTP({ email, otp }, ctx) {
          const lang = ctx?.request?.headers.get('accept-language') ?? '';
          await opts.sendCode(email, otp, lang.toLowerCase().startsWith('en') ? 'en-US' : 'pt-BR');
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
