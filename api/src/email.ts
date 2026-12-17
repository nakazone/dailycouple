// Envio do código de acesso. Resend via HTTP; sem chave, só em desenvolvimento, o código
// aparece no log do servidor.
import { AsyncLocalStorage } from 'node:async_hooks';
import { isProd } from './config.js';

/**
 * O Better Auth engole o erro de envio e responde sucesso. Esta marca, aberta por pedido,
 * deixa a rota avisar o app que o código não saiu.
 */
export const sendFailure = new AsyncLocalStorage<{ failed: boolean }>();
const markFailed = () => {
  const s = sendFailure.getStore();
  if (s) s.failed = true;
};

export type SendCode = (to: string, code: string, locale: 'pt-BR' | 'en-US') => Promise<void>;

/**
 * logOnly: e-mails (minúsculos) cujo código vai só para o log do servidor, sem envio.
 * Ponte temporária para a beta dos fundadores enquanto não há domínio verificado no
 * Resend (que, sem domínio, só entrega para o dono da conta). Desligado por padrão.
 */
export function resendSender(apiKey: string | null, from: string, logOnly: Set<string> = new Set()): SendCode {
  return async (to, code, locale) => {
    if (logOnly.has(to.trim().toLowerCase())) {
      console.info(`[auth] código de acesso (OTP_LOG_EMAILS) para ${to}: ${code}`);
      return;
    }
    const subject = locale === 'en-US' ? `Your DailyCouple code: ${code}` : `Seu código do DailyCouple: ${code}`;
    const text =
      locale === 'en-US'
        ? `Your sign-in code is ${code}. It expires in 10 minutes. If you did not ask for it, ignore this email.`
        : `Seu código de acesso é ${code}. Ele vale por 10 minutos. Se não foi você, ignore este e-mail.`;
    if (!apiKey) {
      if (isProd) {
        markFailed();
        throw new Error('RESEND_API_KEY ausente em produção');
      }
      console.info(`[dev] código de acesso para ${to}: ${code}`);
      return;
    }
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, text }),
    }).catch((e: unknown) => {
      markFailed();
      throw e;
    });
    if (!res.ok) {
      const body = (await res.text().catch(() => '')).slice(0, 300);
      console.error(`[auth] Resend recusou o envio (${res.status}): ${body}`);
      markFailed();
      throw new Error(`Falha ao enviar e-mail: ${res.status}`);
    }
    console.info(`[auth] e-mail de código aceito pelo Resend (${res.status})`);
  };
}
