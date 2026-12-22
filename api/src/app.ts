// API do DailyCouple. As regras de negócio estão no banco (db/migrations); aqui ficam
// sessão, URLs assinadas do bucket e tradução de erros.
import { sendFailure } from './email.js';
import { integrationRoutes, type IntegrationsConfig } from './integrations.js';
import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { asUser, type Db } from './db.js';
import type { Storage } from './storage.js';
import { deleteAccount, recordTombstone } from './tombstones.js';
import { supportRoutes } from './support.js';

/** Funções que o app pode chamar, com a ordem dos parâmetros. Nada fora desta lista. */
const RPC: Record<string, { params: string[]; returnsRows?: boolean }> = {
  save_profile: { params: ['p_display_name', 'p_locale', 'p_time_zone', 'p_hour_cycle', 'p_city_label'] },
  save_notification_prefs: { params: ['p_moments', 'p_plans', 'p_reminders'] },
  my_space: { params: [] },
  create_invite: { params: [] },
  revoke_invite: { params: [] },
  preview_invite: { params: ['p_secret'] },
  claim_invite: { params: ['p_secret'] },
  pending_claim: { params: [] },
  confirm_pairing: { params: ['p_invite_id'] },
  decline_claim: { params: ['p_invite_id'] },
  end_space: { params: ['p_space_id'] },
  publish_moment: { params: ['p_id', 'p_space_id', 'p_body', 'p_media_id'] },
  delete_moment: { params: ['p_id'] },
  set_reaction: { params: ['p_moment_id', 'p_active', 'p_base_version'] },
  list_moments: { params: ['p_before_seq', 'p_limit'], returnsRows: true },
  search_moments: { params: ['p_query', 'p_limit'], returnsRows: true },
  remind_question: { params: ['p_day'] },
  question_reminded: { params: ['p_day'] },
  last_together_photo: { params: [] },
  set_moment_place: { params: ['p_moment_id', 'p_lat', 'p_lng', 'p_label'] },
  moment_place: { params: ['p_moment_id'] },
  moment_places_map: { params: ['p_limit'], returnsRows: true },
  set_reaction_sticker: { params: ['p_moment_id', 'p_sticker'] },
  moment_stickers: { params: ['p_moment_id'] },
  app_limits: { params: [] },
  // E2 - planos
  propose_plan: { params: ['p_id', 'p_space_id', 'p_kind', 'p_activity', 'p_local_date', 'p_local_time', 'p_zone', 'p_duration_minutes', 'p_link', 'p_note', 'p_occurrence'] },
  propose_change: { params: ['p_plan_id', 'p_base_version', 'p_kind', 'p_activity', 'p_local_date', 'p_local_time', 'p_zone', 'p_duration_minutes', 'p_link', 'p_note', 'p_occurrence'] },
  respond_plan: { params: ['p_revision_id', 'p_response'] },
  cancel_plan: { params: ['p_plan_id'] },
  list_plans: { params: [] },
  next_plan: { params: [] },
  preview_wall_time: { params: ['p_local_date', 'p_local_time', 'p_zone'] },
  // E3 - continuidade
  save_day_window: { params: ['p_awake_from', 'p_awake_to'] },
  save_push_subscription: { params: ['p_endpoint', 'p_p256dh', 'p_auth', 'p_user_agent'] },
  remove_push_subscription: { params: ['p_endpoint'] },
  notification_status: { params: [] },
  request_export: { params: [] },
  my_exports: { params: [] },
  // Hábito leve: status, pergunta do dia, recap
  set_status: { params: ['p_key'] },
  couple_status: { params: [] },
  today_question: { params: [] },
  answer_question: { params: ['p_day', 'p_body'] },
  question_history: { params: ['p_before', 'p_limit'] },
  month_recap: { params: ['p_year', 'p_month'] },
  link_watch_external: { params: ['p_entry_id', 'p_external_id'] },
  send_nudge: { params: ['p_id'] },
  nudge_summary: { params: [] },
  send_doodle: { params: ['p_id', 'p_strokes', 'p_caption', 'p_sticker'] },
  doodle_summary: { params: [] },
  set_avatar: { params: ['p_media_id'] },
  set_cover: { params: ['p_media_id'] },
  set_cover_focus: { params: ['p_x', 'p_y'] },
  set_home_place: { params: ['p_lat', 'p_lng'] },
  reply_question: { params: ['p_id', 'p_day', 'p_body'] },
  question_of_day: { params: ['p_day'] },
  skip_question: { params: ['p_day'] },
  save_cycle_entry: { params: ['p_id', 'p_starts_on', 'p_ends_on'] },
  delete_cycle_entry: { params: ['p_id'] },
  set_care_sharing: { params: ['p_share_cycle', 'p_until'] },
  my_cycle: { params: [] },
  save_purchase: { params: ['p_id', 'p_visibility', 'p_title', 'p_merchant', 'p_url', 'p_status'] },
  delete_purchase: { params: ['p_id'] },
  list_purchases: { params: [] },
  // Nosso espaço (especificação V2): desejos, surpresas, tarefas, rituais, desafios, recompensas,
  // música, séries, localização própria, contexto, cuidados, cartas, preparo da visita e fase.
  accept_reward: { params: ['p_id', 'p_revision'] },
  add_action_item: { params: ['p_id', 'p_action_id', 'p_body'] },
  add_action_note: { params: ['p_id', 'p_action_id', 'p_kind', 'p_body'] },
  add_visit_note: { params: ['p_id', 'p_plan_id', 'p_kind', 'p_body'] },
  cancel_action: { params: ['p_id'] },
  cancel_challenge: { params: ['p_id'] },
  cancel_letter: { params: ['p_id'] },
  cancel_reward: { params: ['p_id'] },
  claim_reward: { params: ['p_id', 'p_claim_id'] },
  confirm_watch_session: { params: ['p_id', 'p_confirm'] },
  couple_context: { params: [] },
  delete_care: { params: ['p_id'] },
  delete_letter: { params: ['p_id'] },
  delete_music_share: { params: ['p_id'] },
  delete_visit_note: { params: ['p_id'] },
  delete_wish: { params: ['p_id'] },
  list_actions: { params: ['p_kind', 'p_context_type', 'p_context_id'] },
  list_care: { params: [] },
  list_challenges: { params: [] },
  list_gifts: { params: [] },
  list_letters: { params: [] },
  list_music: { params: [] },
  list_reveals: { params: [] },
  list_rewards: { params: [] },
  list_visit_notes: { params: ['p_plan_id'] },
  list_watch: { params: [] },
  list_wishes: { params: ['p_include_archived'] },
  location_checkin: { params: ['p_lat', 'p_lon', 'p_accuracy', 'p_captured_at', 'p_minutes'] },
  my_location_state: { params: [] },
  my_progress: { params: [] },
  partner_location: { params: [] },
  pause_ritual: { params: ['p_id', 'p_paused'] },
  propose_plan_from_wish: { params: ['p_wish_id', 'p_plan_id', 'p_kind', 'p_activity', 'p_local_date', 'p_local_time', 'p_zone', 'p_duration_minutes', 'p_link', 'p_note', 'p_occurrence'] },
  propose_reward: { params: ['p_id', 'p_title', 'p_note', 'p_condition_kind', 'p_condition_value', 'p_challenge_id'] },
  propose_watch_session: { params: ['p_id', 'p_entry_id', 'p_season', 'p_episode', 'p_plan_id'] },
  publish_location_point: { params: ['p_session_id', 'p_epoch', 'p_seq', 'p_captured_at', 'p_lat', 'p_lon', 'p_accuracy'] },
  quick_ideas: { params: ['p_minutes', 'p_format', 'p_max_cost'] },
  renew_location_session: { params: ['p_session_id', 'p_epoch'] },
  respond_challenge: { params: ['p_id', 'p_revision', 'p_accept'] },
  respond_participation: { params: ['p_action_id', 'p_revision', 'p_accept'] },
  reveal_gift: { params: ['p_id', 'p_reveal_id', 'p_title', 'p_message'] },
  save_action: { params: ['p_id', 'p_base_version', 'p_visibility', 'p_kind', 'p_title', 'p_note', 'p_rule', 'p_who', 'p_due_date', 'p_freq', 'p_weekdays', 'p_starts_on', 'p_ends_on', 'p_context_type', 'p_context_id'] },
  save_care: { params: ['p_id', 'p_visibility', 'p_category', 'p_body'] },
  save_challenge: { params: ['p_id', 'p_base_version', 'p_title', 'p_goal_count', 'p_starts_on', 'p_ends_on', 'p_mode'] },
  save_gift: { params: ['p_id', 'p_base_version', 'p_title', 'p_note', 'p_source_wish_id', 'p_state'] },
  save_letter: { params: ['p_id', 'p_base_version', 'p_title', 'p_body', 'p_occasion'] },
  save_watch_entry: { params: ['p_id', 'p_base_version', 'p_media_type', 'p_title', 'p_url', 'p_state'] },
  save_wish: { params: ['p_id', 'p_base_version', 'p_visibility', 'p_kind', 'p_title', 'p_note', 'p_url', 'p_for_whom', 'p_price_amount', 'p_price_currency', 'p_duration_minutes', 'p_format', 'p_cost_level'] },
  schedule_letter: { params: ['p_id', 'p_deliver_at'] },
  set_action_item: { params: ['p_item_id', 'p_done', 'p_delete'] },
  set_completion: { params: ['p_occurrence_id', 'p_revision', 'p_done'] },
  set_context_card: { params: ['p_body', 'p_hours'] },
  set_couple_phase: { params: ['p_phase'] },
  set_show_game: { params: ['p_on'] },
  set_watch_progress: { params: ['p_entry_id', 'p_season', 'p_episode', 'p_seen'] },
  set_watch_sharing: { params: ['p_entry_id', 'p_share', 'p_hide_spoilers'] },
  set_wish_interest: { params: ['p_id', 'p_interested'] },
  set_wish_state: { params: ['p_id', 'p_state'] },
  schedule_moment: { params: ['p_id', 'p_body', 'p_deliver_at'] },
  cancel_scheduled_moment: { params: ['p_id'] },
  list_scheduled_moments: { params: [] },
  share_music: { params: ['p_id', 'p_url', 'p_title', 'p_dedication', 'p_plan_id', 'p_image'] },
  skip_occurrence: { params: ['p_occurrence_id', 'p_skip'] },
  start_location_session: { params: ['p_minutes', 'p_device_id'] },
  stop_location_sharing: { params: [] },
};

/** Limite por origem (IP) nas buscas de convite, além do limite por conta no banco (RF02). */
const PAIRING_FNS = new Set(['preview_invite', 'claim_invite']);
const PAIRING_PER_IP_PER_HOUR = 30;

export type AppDeps = {
  db: Db;
  /** null = bucket não configurado: rotas de foto respondem 503. */
  storage: Storage | null;
  /** Resolve a pessoa a partir da requisição (Better Auth em produção). */
  userIdFrom: (req: Request) => Promise<string | null>;
  /** Rotas do Better Auth (/api/auth/*). */
  authHandler?: (req: Request) => Promise<Response>;
  clientIp?: (c: Context) => string;
  /** Chave pública VAPID para o navegador se inscrever nos avisos (null = avisos desligados). */
  pushPublicKey?: string | null;
  /** Login social pelo navegador (/oauth/*). */
  oauth?: Hono;
  /** Integrações externas; sem isto, todas aparecem como não configuradas. */
  integrations?: IntegrationsConfig;
};

type Env = { Variables: { userId: string } };

export function createApp(deps: AppDeps) {
  const app = new Hono<Env>();
  const ipHits = new Map<string, number[]>();
  const ipOf = deps.clientIp ?? ((c: Context) => c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown');

  app.use('*', cors({ origin: (o) => o ?? '*', allowHeaders: ['Authorization', 'Content-Type'], exposeHeaders: ['set-auth-token'] }));

  app.get('/health', (c) => c.json({ ok: true, storage: !!deps.storage }));

  // Diagnóstico do bucket: no máximo uma verificação por minuto.
  let lastCheck: { at: number; result: unknown } | null = null;
  app.get('/health/storage', async (c) => {
    if (!deps.storage?.selfTest) return c.json({ ok: false, step: 'not_configured' });
    if (!lastCheck || Date.now() - lastCheck.at > 60_000) {
      lastCheck = { at: Date.now(), result: await deps.storage.selfTest() };
    }
    return c.json(lastCheck.result);
  });

  app.use('/v1/media/*', async (c, next) => {
    if (!deps.storage) return c.json({ error: 'storage_unavailable' }, 503);
    await next();
  });
  app.use('/v1/media', async (c, next) => {
    if (!deps.storage) return c.json({ error: 'storage_unavailable' }, 503);
    await next();
  });

  if (deps.authHandler) {
    const handler = deps.authHandler;
    app.post('/api/auth/email-otp/send-verification-otp', async (c) => {
      const mark = { failed: false };
      const res = await sendFailure.run(mark, () => handler(c.req.raw));
      if (mark.failed) return c.json({ error: 'email_unavailable' }, 503);
      return res;
    });
    app.on(['GET', 'POST'], '/api/auth/*', (c) => handler(c.req.raw));
  }
  if (deps.oauth) app.route('/oauth', deps.oauth);

  app.use('/v1/*', async (c, next) => {
    // Volta do provedor (Trakt, Google) vem do navegador sem o token do app: o state identifica a pessoa.
    if (c.req.method === 'GET' && /^\/v1\/integrations\/[a-z_]+\/callback$/.test(c.req.path)) return next();
    const id = await deps.userIdFrom(c.req.raw);
    if (!id) return c.json({ error: 'not_authenticated' }, 401);
    c.set('userId', id);
    await next();
  });

  app.onError((err, c) => {
    const code = /dc:(\w+)/.exec(err.message)?.[1];
    if (code) return c.json({ error: code }, 400);
    // Sem corpo da requisição nos logs: pode conter texto íntimo ou segredo de convite.
    console.error(`[api] ${c.req.method} ${c.req.path}: ${(err as { code?: string }).code ?? err.name}`);
    return c.json({ error: 'internal' }, 500);
  });

  const call = (c: pg.PoolClient, fn: string, args: unknown[], rows = false) => {
    const placeholders = args.map((_, i) => `$${i + 1}`).join(', ');
    return rows
      ? c.query(`select * from public.${fn}(${placeholders})`, args).then((r) => r.rows)
      : c.query(`select public.${fn}(${placeholders}) as r`, args).then((r) => r.rows[0].r);
  };

  app.route('/v1', integrationRoutes(deps.db, deps.integrations ?? { secret: 'unset', apiBase: '', appBase: '' }));
  app.route('/v1', supportRoutes());

  app.post('/v1/rpc/:fn', async (c) => {
    const fn = c.req.param('fn');
    const spec = RPC[fn];
    if (!spec) return c.json({ error: 'unknown_function' }, 404);
    if (fn === 'request_export' && !deps.storage) return c.json({ error: 'storage_unavailable' }, 503);
    if (PAIRING_FNS.has(fn)) {
      const ip = ipOf(c);
      const now = Date.now();
      const hits = (ipHits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
      if (hits.length >= PAIRING_PER_IP_PER_HOUR) return c.json({ status: 'rate_limited' });
      hits.push(now);
      ipHits.set(ip, hits);
    }
    const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
    const args = spec.params.map((p) => body[p] ?? null);
    const out = await asUser(deps.db, c.get('userId'), (cl) => call(cl, fn, args, spec.returnsRows));
    return c.json(out ?? null);
  });

  app.get('/v1/push/key', (c) => c.json({ key: deps.pushPublicKey ?? null }));

  // Exportação pronta: URL assinada curta, revalidando dono e prazo agora (RF09).
  app.get('/v1/exports/:id/download', async (c) => {
    if (!deps.storage) return c.json({ error: 'storage_unavailable' }, 503);
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return c.json({ error: 'not_found' }, 404);
    const path = (await asUser(deps.db, c.get('userId'), (cl) => call(cl, 'export_download_path', [id]))) as string | null;
    if (!path) return c.json({ error: 'not_found' }, 404);
    return c.json({ url: await deps.storage.presignGet(path) });
  });

  // Exclusão de conta (RF09): conteúdo indisponível e vínculo encerrado no banco; depois
  // as sessões e o login somem, para que entrar de novo crie uma conta nova e vazia.
  app.post('/v1/me/delete', async (c) => {
    const { confirm } = (await c.req.json().catch(() => ({}))) as { confirm?: string };
    const uid = c.get('userId');
    if (confirm !== 'DELETE') {
      // A função SQL devolve o erro de confirmação no formato de sempre.
      return c.json(await asUser(deps.db, uid, (cl) => call(cl, 'delete_my_account', [confirm ?? null])));
    }
    // Marcador antes de apagar: se o backup for restaurado depois, a exclusão é reaplicada.
    try {
      await recordTombstone(deps.storage, uid);
    } catch (e) {
      console.error(`[delete] marcador não gravado: ${(e as Error).name}`);
    }
    return c.json(await deleteAccount(deps.db, uid));
  });

  app.get('/v1/me/profile', async (c) => {
    const rows = await asUser(deps.db, c.get('userId'), (cl) =>
      cl.query('select * from public.profiles where id = auth.uid() and deleted_at is null').then((r) => r.rows),
    );
    return c.json(rows[0] ?? null);
  });

  /** Consulta direta (RLS decide): estado de um momento para a tela de detalhe. */
  app.get('/v1/moments/:id/state', async (c) => {
    const rows = await asUser(deps.db, c.get('userId'), (cl) =>
      cl.query('select id, state from public.moments where id = $1', [c.req.param('id')]).then((r) => r.rows),
    );
    return c.json(rows[0] ?? null);
  });

  // Foto, passo 1: reserva o caminho e devolve URL de upload assinada (10 min).
  app.post('/v1/media', async (c) => {
    const { media_id, space_id } = (await c.req.json()) as { media_id: string; space_id: string };
    const reg = (await asUser(deps.db, c.get('userId'), (cl) => call(cl, 'register_media', [media_id, space_id]))) as {
      status: string;
      path?: string;
    };
    if (reg.status !== 'ok') return c.json(reg);
    return c.json({ ...reg, upload_url: await deps.storage!.presignPut(reg.path!, 'image/jpeg') });
  });

  // Foto, passo 1b (21/12/2026): envio pela própria API, para quando o navegador não consegue
  // mandar direto ao bucket (CORS do bucket). Mesmas regras: só o dono, só caminho reservado,
  // só JPEG, até 6 MB. O passo 2 continua igual.
  app.put('/v1/media/upload', async (c) => {
    const path = c.req.query('path') ?? '';
    if (!path || !deps.storage?.put) return c.json({ status: 'unavailable' }, 503);
    const can = await asUser(deps.db, c.get('userId'), (cl) => call(cl, 'dc_can_upload_object', [path]));
    if (!can) return c.json({ status: 'forbidden' }, 403);
    if (!(c.req.header('content-type') ?? '').startsWith('image/jpeg')) return c.json({ status: 'media_invalid' }, 415);
    const len = Number(c.req.header('content-length') ?? '0');
    if (len > UPLOAD_PROXY_MAX) return c.json({ status: 'media_invalid' }, 413);
    const body = new Uint8Array(await c.req.arrayBuffer());
    if (body.byteLength === 0 || body.byteLength > UPLOAD_PROXY_MAX) return c.json({ status: 'media_invalid' }, 413);
    if (body[0] !== 0xff || body[1] !== 0xd8) return c.json({ status: 'media_invalid' }, 415);
    await deps.storage.put(path, body, 'image/jpeg');
    return c.json({ status: 'ok' });
  });

  // Foto, passo 2: confere o objeto no bucket e marca como enviado.
  app.post('/v1/media/complete', async (c) => {
    const { path } = (await c.req.json()) as { path: string };
    const can = await asUser(deps.db, c.get('userId'), (cl) => call(cl, 'dc_can_upload_object', [path]));
    if (!can) return c.json({ status: 'forbidden' }, 403);
    const obj = await deps.storage!.head(path);
    if (!obj) return c.json({ status: 'media_missing' });
    const mediaId = path.split('/').at(-1);
    const r = await deps.db.query('select public.dc_mark_media_uploaded($1, $2, $3) as r', [mediaId, obj.size, obj.contentType]);
    return c.json({ status: r.rows[0].r });
  });

  // Leitura: URL assinada curta, só se a permissão atual permitir (RF09).
  app.post('/v1/media/read-url', async (c) => {
    const { path } = (await c.req.json()) as { path: string };
    const can = await asUser(deps.db, c.get('userId'), (cl) => call(cl, 'dc_can_read_object', [path]));
    if (!can) return c.json({ error: 'forbidden' }, 403);
    return c.json({ url: await deps.storage!.presignGet(path) });
  });

  return app;
}

export const newId = randomUUID;
export const UPLOAD_PROXY_MAX = 6 * 1024 * 1024;
