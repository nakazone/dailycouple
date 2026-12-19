// Envio dos avisos (RF08). O texto é genérico: nunca leva nota, foto, link ou nome do plano.
import * as webpush from 'web-push';
import type { Db } from './db.js';

export type PushConfig = { publicKey: string; privateKey: string; subject: string };
export type Category = 'moment' | 'plan_proposed' | 'plan_confirmed' | 'plan_cancelled' | 'plan_reminder' | 'status' | 'question' | 'action' | 'gift' | 'letter' | 'nudge' | 'doodle';

const TEXT: Record<'pt-BR' | 'en-US', Record<Category, string>> = {
  'pt-BR': {
    moment: 'Chegou um momento novo do seu par.',
    plan_proposed: 'Seu par propôs um plano. Toque para responder.',
    plan_confirmed: 'Plano confirmado pelos dois.',
    plan_cancelled: 'Um plano foi cancelado.',
    plan_reminder: 'Seu encontro começa em 30 minutos.',
    status: 'Seu par atualizou o status.',
    question: 'Novidade na pergunta do dia.',
    action: 'Há algo novo em Nosso espaço.',
    gift: 'Seu par tem uma surpresa para você.',
    letter: 'Chegou uma carta para você.',
    nudge: 'Seu par está pensando em você.',
    doodle: 'Seu par te mandou um bilhete.',
  },
  'en-US': {
    moment: 'Your partner shared a new moment.',
    plan_proposed: 'Your partner proposed a plan. Tap to reply.',
    plan_confirmed: 'Plan confirmed by both of you.',
    plan_cancelled: 'A plan was cancelled.',
    plan_reminder: 'Your date starts in 30 minutes.',
    status: 'Your partner updated their status.',
    question: "Something new in today's question.",
    action: 'Something new in Our space.',
    gift: 'Your partner has a surprise for you.',
    letter: 'A letter just arrived for you.',
    nudge: 'Your partner is thinking of you.',
    doodle: 'Your partner sent you a note.',
  },
};

export function notificationPayload(category: Category, locale: string, objectId: string) {
  const lang = locale === 'en-US' ? 'en-US' : 'pt-BR';
  const url =
    category === 'moment' ? `/moment/${objectId}`
    : category === 'status' || category === 'nudge' || category === 'doodle' ? '/'
    : category === 'question' ? '/question'
    : category === 'action' ? '/space/actions'
    : category === 'gift' ? '/space/gifts'
    : category === 'letter' ? '/space/letters'
    : `/plan/${objectId}`;
  // Status usa uma etiqueta só: o aviso novo substitui o anterior na tela.
  return { title: 'DailyCouple', body: TEXT[lang][category], url, tag: category === 'status' || category === 'nudge' ? category : `${category}:${objectId}` };
}

type Sub = { id: string; endpoint: string; p256dh: string; auth_key: string };
export type Sender = (sub: Sub, payload: string) => Promise<{ ok: boolean; gone: boolean }>;

export function webPushSender(cfg: PushConfig): Sender {
  webpush.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
  return async (sub, payload) => {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } }, payload, {
        TTL: 3600,
        urgency: 'normal',
      });
      return { ok: true, gone: false };
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      return { ok: false, gone: status === 404 || status === 410 };
    }
  };
}

/** Uma rodada: pega avisos vencidos e revalidados no banco e entrega em cada aparelho. */
export async function dispatchOnce(db: Db, send: Sender): Promise<number> {
  await db.query('select public.dc_requeue_stuck_notifications()');
  const { rows } = await db.query<{ intent_id: string; recipient_id: string; category: Category; locale: string; object_id: string }>(
    'select * from public.dc_claim_notifications(50)',
  );
  for (const n of rows) {
    const subs = (
      await db.query<Sub>('select id, endpoint, p256dh, auth_key from public.push_subscriptions where user_id = $1', [n.recipient_id])
    ).rows;
    if (!subs.length) {
      await db.query(`select public.dc_finish_notification($1, 'skipped')`, [n.intent_id]);
      continue;
    }
    const payload = JSON.stringify(notificationPayload(n.category, n.locale, n.object_id));
    let delivered = false;
    for (const s of subs) {
      const r = await send(s, payload);
      if (r.ok) {
        delivered = true;
        await db.query('update public.push_subscriptions set last_success_at = now(), failures = 0 where id = $1', [s.id]);
      } else if (r.gone) {
        await db.query('delete from public.push_subscriptions where id = $1', [s.id]);
      } else {
        await db.query('update public.push_subscriptions set failures = failures + 1 where id = $1', [s.id]);
      }
    }
    await db.query('select public.dc_finish_notification($1, $2)', [n.intent_id, delivered ? 'sent' : 'failed']);
  }
  return rows.length;
}
