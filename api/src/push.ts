// Envio dos avisos (RF08). O texto é genérico: nunca leva nota, foto, link ou nome do plano.
import * as webpush from 'web-push';
import type { Db } from './db.js';

export type PushConfig = { publicKey: string; privateKey: string; subject: string };
export type Category = 'moment' | 'plan_proposed' | 'plan_confirmed' | 'plan_cancelled' | 'plan_reminder' | 'status' | 'question' | 'action' | 'gift' | 'letter' | 'nudge' | 'doodle';

// Desde 21/12/2026 (Naka): o aviso usa o nome do par como aparece no app e os nomes atuais
// das telas (Momentos, Encontro, Pequenas ações, Bilhete). Continua sem conteúdo.
const TEXT: Record<'pt-BR' | 'en-US', Record<Category, (name: string) => string>> = {
  'pt-BR': {
    moment: (n) => `${n} compartilhou um momento novo.`,
    plan_proposed: (n) => `${n} propôs um encontro. Toque para responder.`,
    plan_confirmed: () => 'Encontro confirmado pelos dois.',
    plan_cancelled: () => 'Um encontro foi cancelado.',
    plan_reminder: () => 'Seu encontro começa em 30 minutos.',
    status: (n) => `${n} atualizou o status.`,
    question: (n) => `Novidade de ${n} na pergunta do dia.`,
    action: (n) => `Novidade de ${n} em Pequenas ações.`,
    gift: (n) => `${n} tem uma surpresa para você.`,
    letter: (n) => `Chegou uma carta de ${n}.`,
    nudge: (n) => `${n} mandou um carinho. Toque para retribuir.`,
    doodle: (n) => `${n} te mandou um bilhete.`,
  },
  'en-US': {
    moment: (n) => `${n} shared a new moment.`,
    plan_proposed: (n) => `${n} proposed a date. Tap to reply.`,
    plan_confirmed: () => 'Date confirmed by both of you.',
    plan_cancelled: () => 'A date was cancelled.',
    plan_reminder: () => 'Your date starts in 30 minutes.',
    status: (n) => `${n} updated their status.`,
    question: (n) => `${n} added something to today's question.`,
    action: (n) => `${n} added something to Small actions.`,
    gift: (n) => `${n} has a surprise for you.`,
    letter: (n) => `A letter from ${n} just arrived.`,
    nudge: (n) => `${n} sent you some love. Tap to send it back.`,
    doodle: (n) => `${n} sent you a note.`,
  },
};

// Títulos fofos por tipo de aviso (Naka, 21/12/2026). Também sem conteúdo.
const TITLE: Record<'pt-BR' | 'en-US', Record<Category, string>> = {
  'pt-BR': {
    moment: 'Um momento pra você 📸',
    plan_proposed: 'Bora se ver? 💌',
    plan_confirmed: 'Tá marcado! 🥰',
    plan_cancelled: 'Mudança de planos 🫶',
    plan_reminder: 'Tá quase na hora 💞',
    status: 'Notícias do seu amor ✨',
    question: 'Pergunta do dia 💭',
    action: 'Pequenas ações 🌱',
    gift: 'Psiu, tem surpresa 🎁',
    letter: 'Correio do coração 💌',
    nudge: 'Pensando em você 💓',
    doodle: 'Bilhetinho 💗',
  },
  'en-US': {
    moment: 'A moment for you 📸',
    plan_proposed: 'Want to meet up? 💌',
    plan_confirmed: "It's a date! 🥰",
    plan_cancelled: 'Change of plans 🫶',
    plan_reminder: 'Almost time 💞',
    status: 'News from your love ✨',
    question: "Today's question 💭",
    action: 'Small actions 🌱',
    gift: 'Psst, a surprise 🎁',
    letter: 'Love mail 💌',
    nudge: 'Thinking of you 💓',
    doodle: 'A little note 💗',
  },
};

const FALLBACK = { 'pt-BR': 'Seu par', 'en-US': 'Your partner' } as const;

/** Nome do par como aparece no app (curto o bastante para a notificação). */
export function partnerLabel(name: string | null | undefined, lang: 'pt-BR' | 'en-US') {
  const n = (name ?? '').replace(/\s+/g, ' ').trim();
  if (!n) return FALLBACK[lang];
  return n.length > 30 ? `${n.slice(0, 29).trimEnd()}…` : n;
}

export function notificationPayload(category: Category, locale: string, objectId: string, partnerName?: string | null) {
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
  return { title: TITLE[lang][category], body: TEXT[lang][category](partnerLabel(partnerName, lang)), url, tag: category === 'status' || category === 'nudge' ? category : `${category}:${objectId}` };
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
    const partner = await db.query<{ display_name: string }>(
      `select p.display_name from public.space_members me
         join public.space_members o on o.space_id = me.space_id and o.user_id <> me.user_id and o.state = 'active'
         join public.profiles p on p.id = o.user_id
        where me.user_id = $1 and me.state = 'active' limit 1`,
      [n.recipient_id],
    );
    const payload = JSON.stringify(notificationPayload(n.category, n.locale, n.object_id, partner.rows[0]?.display_name));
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
