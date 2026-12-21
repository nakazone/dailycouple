// Chamadas à API (Railway). Toda escrita vira uma função do banco, que revalida tudo.
import { NetworkError, type PublishResult, type RegisterResult } from './outbox';
import type { SetReactionResult } from './reactions';
import type { AppLocale, HourCycle } from './time';
import type { Plan } from './plans';
import type { Place } from './place';
import { ApiError, base, getToken, http } from './http';

export { ApiError };

export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  return (await http<T>(`/v1/rpc/${fn}`, { body: args })).data;
}

// URL de upload assinada da última reserva de cada caminho.
const uploadUrls = new Map<string, string>();

export type Profile = {
  id: string;
  display_name: string;
  locale: AppLocale;
  time_zone: string;
  hour_cycle: HourCycle;
  city_label: string | null;
  notify_moments: boolean;
  notify_plans: boolean;
  notify_reminders: boolean;
  awake_from: number;
  awake_to: number;
  avatar_path?: string | null;
  home_lat?: number | string | null;
  home_lng?: number | string | null;
};

export type Partner = {
  id: string;
  display_name: string;
  time_zone: string;
  city_label: string | null;
  awake_from?: number;
  awake_to?: number;
  avatar_path?: string | null;
  /** Cidade no mapa, arredondada a 0,1 grau (opcional). */
  home_lat?: number | string | null;
  home_lng?: number | string | null;
};

export type ExportJob = {
  id: string;
  state: 'requested' | 'processing' | 'ready' | 'failed' | 'expired' | 'cancelled';
  created_at: string;
  ready_at: string | null;
  expires_at: string | null;
  bytes: number | null;
};

export type NotificationStatus = { devices: number; moments: boolean; plans: boolean; reminders: boolean };

export const STATUS_KEYS = ['home', 'awake', 'sleeping', 'working', 'out', 'busy', 'free', 'missing_you', 'love'] as const;
export type StatusKey = (typeof STATUS_KEYS)[number];
export type MemberStatus = { key: StatusKey; set_at: string; expires_at: string } | null;
export type CoupleStatus = { mine: MemberStatus; partner: MemberStatus };

export type DoodleStroke = { c: number; w: 1 | 2 | 3; p: number[] };
export type Doodle = { id: string; mine: boolean; strokes: DoodleStroke[]; caption: string | null; sticker?: string | null; created_at: string };
export type NudgeSummary = { partner_last: string | null; partner_today: number; mine_last: string | null };
export type Answer = { body: string; at: string } | null;
export type DailyQuestion = {
  day: string;
  question_id: number;
  text_pt: string;
  text_en: string;
  mine: Answer;
  partner_answered: boolean;
  partner: Answer;
  /** Conversa depois que os dois responderam (onda 1 dos benchmarks). */
  replies?: QuestionReply[];
  category?: QuestionCategory;
  can_skip?: boolean;
};
export type QuestionCategory = 'distance' | 'reunion' | 'routine' | 'future' | 'fun' | 'deep' | 'memories';
export type QuestionReply = { id: string; mine: boolean; body: string; at: string };

export type MonthRecap = {
  year: number;
  month: number;
  moments_mine: number;
  moments_partner: number;
  photos: number;
  days_with_moments: number;
  reactions: number;
  plans_confirmed: number;
  questions_both: number;
  first: { id: string; author_id: string; body: string | null; published_at: string } | null;
  photo_moments: { id: string; author_id: string; media_path: string }[];
};

export type SpaceStatus =
  | { status: 'none' }
  | { status: 'waiting'; space_id: string; space_state: string; invite_expires_at: string | null }
  | { status: 'active'; space_id: string; activated_at: string; version: number; partner: Partner; cover_path?: string | null; cover_focus?: { x: number | string; y: number | string } | null };

/** Momento com lugar, para o mapa. O Postgres devolve numeric como texto: normalizamos. */
export type MapMoment = { id: string; author_id: string; body: string | null; media_path: string | null; published_at: string; lat: number; lng: number; label: string | null };
const toPlace = (p: { lat: unknown; lng: unknown; label?: unknown } | null): Place | null =>
  p ? { lat: Number(p.lat), lng: Number(p.lng), label: (p.label as string | null) ?? null } : null;

async function uploadViaApi(path: string, blob: Blob) {
  const t = await getToken();
  let res: Response;
  try {
    res = await fetch(`${base}/v1/media/upload?path=${encodeURIComponent(path)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg', ...(t ? { Authorization: `Bearer ${t}` } : {}) },
      body: blob,
    });
  } catch (e) {
    throw new NetworkError(String(e));
  }
  if (res.status === 413 || res.status === 415) throw new Error('media_invalid');
  if (!res.ok) throw new NetworkError(`upload ${res.status}`);
}

export type MomentRow = {
  id: string;
  author_id: string;
  body: string | null;
  media_path: string | null;
  published_at: string;
  published_seq: number;
  my_reaction_active: boolean;
  my_reaction_version: number;
  partner_reacted: boolean;
};

export const api = {
  myProfile: async () => (await http<Profile | null>('/v1/me/profile', { method: 'GET' })).data,
  saveProfile: (p: { name: string; locale: AppLocale; zone: string; hourCycle: HourCycle; city: string | null }) =>
    rpc<Profile>('save_profile', {
      p_display_name: p.name,
      p_locale: p.locale,
      p_time_zone: p.zone,
      p_hour_cycle: p.hourCycle,
      p_city_label: p.city,
    }),
  saveNotificationPrefs: (moments: boolean, plans: boolean, reminders: boolean) =>
    rpc<void>('save_notification_prefs', { p_moments: moments, p_plans: plans, p_reminders: reminders }),
  mySpace: () => rpc<SpaceStatus>('my_space'),
  saveDayWindow: (from: number, to: number) => rpc<Profile>('save_day_window', { p_awake_from: from, p_awake_to: to }),
  notificationStatus: () => rpc<NotificationStatus>('notification_status'),
  requestExport: () => rpc<{ status: 'ok' | 'in_progress' | 'too_many'; job?: ExportJob }>('request_export'),
  myExports: () => rpc<ExportJob[]>('my_exports'),
  exportUrl: async (id: string) => (await http<{ url: string }>(`/v1/exports/${id}/download`, { method: 'GET' })).data.url,
  deleteAccount: async () => (await http<{ status: string }>('/v1/me/delete', { body: { confirm: 'DELETE' } })).data,

  createInvite: () =>
    rpc<
      | { status: 'ok'; space_id: string; token: string; code: string; expires_at: string }
      | { status: 'too_soon'; retry_at: string }
    >('create_invite'),
  revokeInvite: () => rpc<void>('revoke_invite'),
  previewInvite: (secret: string) =>
    rpc<{ status: string; issuer_name?: string; expires_at?: string; claimed_by_other?: boolean }>('preview_invite', {
      p_secret: secret,
    }),
  claimInvite: (secret: string) =>
    rpc<{ status: string; invite_id?: string; issuer_name?: string; claim_expires_at?: string }>('claim_invite', {
      p_secret: secret,
    }),
  pendingClaim: () =>
    rpc<{ invite_id: string; claimant_name: string; claim_expires_at: string; expires_at: string } | null>(
      'pending_claim',
    ),
  confirmPairing: (inviteId: string) => rpc<{ status: string; space_id?: string }>('confirm_pairing', { p_invite_id: inviteId }),
  declineClaim: (inviteId: string) => rpc<void>('decline_claim', { p_invite_id: inviteId }),
  endSpace: (spaceId: string) => rpc<{ status: string }>('end_space', { p_space_id: spaceId }),

  async registerMedia(mediaId: string, spaceId: string): Promise<RegisterResult> {
    const r = (await http<RegisterResult & { upload_url?: string }>('/v1/media', { body: { media_id: mediaId, space_id: spaceId } })).data;
    if (r.status === 'ok' && r.upload_url) uploadUrls.set(r.path, r.upload_url);
    return r;
  },
  /** Envia direto ao bucket privado pela URL assinada e pede à API para conferir o objeto. */
  async uploadPhoto(path: string, uri: string) {
    const url = uploadUrls.get(path);
    if (!url) throw new NetworkError('upload_url_missing');
    let blob: Blob;
    try {
      blob = await (await fetch(uri)).blob();
    } catch (e) {
      throw new NetworkError(String(e));
    }
    try {
      const put = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
      if (!put.ok) throw new Error(`put ${put.status}`);
    } catch {
      // O navegador pode ser barrado pelo CORS do bucket (21/12/2026: "You're offline" ao
      // escolher foto). Segunda via: a própria API recebe o arquivo e grava no bucket.
      await uploadViaApi(path, blob);
    }
    const done = (await http<{ status: string }>('/v1/media/complete', { body: { path } })).data;
    if (done.status === 'media_invalid') throw new Error('media_invalid');
    if (done.status !== 'ok') throw new NetworkError(done.status);
    uploadUrls.delete(path);
  },
  publishMoment: (id: string, spaceId: string, body: string, mediaId: string | null) =>
    rpc<PublishResult>('publish_moment', { p_id: id, p_space_id: spaceId, p_body: body, p_media_id: mediaId }),
  setMomentPlace: async (momentId: string, place: Place | null) => {
    const r = await rpc<{ status: 'ok'; place: Place | null }>('set_moment_place', { p_moment_id: momentId, p_lat: place?.lat ?? null, p_lng: place?.lng ?? null, p_label: place?.label ?? null });
    return { ...r, place: toPlace(r.place) };
  },
  momentPlace: async (momentId: string) => toPlace(await rpc<Place | null>('moment_place', { p_moment_id: momentId })),
  momentPlacesMap: async () =>
    (await rpc<MapMoment[]>('moment_places_map', { p_limit: 300 })).map((m) => ({ ...m, lat: Number(m.lat), lng: Number(m.lng) })),
  deleteMoment: (id: string) => rpc<{ status: string }>('delete_moment', { p_id: id }),
  setReaction: (momentId: string, active: boolean, baseVersion: number) =>
    rpc<SetReactionResult>('set_reaction', { p_moment_id: momentId, p_active: active, p_base_version: baseVersion }),
  searchMoments: (query: string) => rpc<MomentRow[]>('search_moments', { p_query: query, p_limit: 30 }),
  remindQuestion: (day: string) => rpc<{ status: string }>('remind_question', { p_day: day }),
  lastTogetherPhoto: () => rpc<{ media_path: string; published_at: string; moment_id: string } | null>('last_together_photo'),
  setReactionSticker: (momentId: string, sticker: string | null) => rpc<{ status: string; sticker?: string | null; version?: number }>('set_reaction_sticker', { p_moment_id: momentId, p_sticker: sticker }),
  momentStickers: (momentId: string) => rpc<{ mine: string | null; partner: string | null } | null>('moment_stickers', { p_moment_id: momentId }),
  questionReminded: (day: string) => rpc<boolean>('question_reminded', { p_day: day }),
  listMoments: (beforeSeq: number | null, limit = 20) =>
    rpc<MomentRow[]>('list_moments', { p_before_seq: beforeSeq, p_limit: limit }),

  /** URL assinada de 5 min; a API revalida a permissão atual antes de assinar. */
  async photoUrl(path: string): Promise<string | null> {
    try {
      return (await http<{ url: string }>('/v1/media/read-url', { body: { path } })).data.url;
    } catch {
      return null;
    }
  },
  setAvatar: (mediaId: string | null) =>
    rpc<{ status: 'ok' | 'media_not_ready'; avatar_path?: string | null }>('set_avatar', { p_media_id: mediaId }),
  momentState: async (id: string) =>
    (await http<{ id: string; state: 'published' | 'deleted' } | null>(`/v1/moments/${id}/state`, { method: 'GET' })).data,

  // Hábito leve: status, pergunta do dia, recap do mês
  setStatus: (key: StatusKey | null) => rpc<{ status: 'ok'; mine: MemberStatus }>('set_status', { p_key: key }),
  coupleStatus: () => rpc<CoupleStatus>('couple_status'),
  todayQuestion: () => rpc<DailyQuestion | null>('today_question'),
  skipQuestion: (day: string) =>
    rpc<{ status: 'ok' | 'not_allowed' | 'day_closed' | 'bond_not_active'; question?: DailyQuestion }>('skip_question', { p_day: day }),
  questionOfDay: (day: string) => rpc<DailyQuestion | null>('question_of_day', { p_day: day }),
  replyQuestion: (id: string, day: string, body: string) =>
    rpc<{ status: 'ok' | 'not_revealed' | 'limit' | 'bond_not_active'; question?: DailyQuestion }>('reply_question', { p_id: id, p_day: day, p_body: body }),
  setCover: (mediaId: string | null) =>
    rpc<{ status: 'ok' | 'media_not_ready' | 'bond_not_active'; cover_path?: string | null }>('set_cover', { p_media_id: mediaId }),
  setCoverFocus: (x: number, y: number) => rpc<{ status: 'ok' | 'bond_not_active' }>('set_cover_focus', { p_x: x, p_y: y }),
  setHomePlace: (p: { lat: number; lng: number } | null) => rpc<{ status: 'ok' }>('set_home_place', { p_lat: p?.lat ?? null, p_lng: p?.lng ?? null }),
  sendNudge: (id: string) => rpc<{ status: string }>('send_nudge', { p_id: id }),
  nudgeSummary: () => rpc<NudgeSummary>('nudge_summary'),
  // Traços vão como texto JSON: o driver do Postgres trataria um array como array SQL.
  sendDoodle: (id: string, strokes: DoodleStroke[], caption: string | null, sticker: string | null = null) =>
    rpc<{ status: string }>('send_doodle', { p_id: id, p_strokes: JSON.stringify(strokes), p_caption: caption, p_sticker: sticker }),
  doodleSummary: () => rpc<{ partner: Doodle | null; mine: Doodle | null }>('doodle_summary'),
  answerQuestion: (day: string, body: string) =>
    rpc<{ status: 'ok' | 'day_closed'; question?: DailyQuestion }>('answer_question', { p_day: day, p_body: body }),
  questionHistory: (before: string | null, limit = 20) =>
    rpc<DailyQuestion[]>('question_history', { p_before: before, p_limit: limit }),
  monthRecap: (year: number, month: number) => rpc<MonthRecap | null>('month_recap', { p_year: year, p_month: month }),

  // E2 - planos
  listPlans: () => rpc<Plan[]>('list_plans'),
  nextPlan: () => rpc<Plan | null>('next_plan'),
  proposePlan: (args: PlanArgs & { p_id: string; p_space_id: string }) => rpc<PlanResult>('propose_plan', args),
  proposeChange: (args: PlanArgs & { p_plan_id: string; p_base_version: number }) => rpc<PlanResult>('propose_change', args),
  respondPlan: (revisionId: string, response: 'accept' | 'decline') =>
    rpc<PlanResult>('respond_plan', { p_revision_id: revisionId, p_response: response }),
  cancelPlan: (planId: string) => rpc<PlanResult>('cancel_plan', { p_plan_id: planId }),
};

export type PlanArgs = {
  p_kind: 'remote' | 'in_person';
  p_activity: string;
  p_local_date: string;
  p_local_time: string | null;
  p_zone: string;
  p_duration_minutes: number | null;
  p_link: string | null;
  p_note: string | null;
  p_occurrence: 'earlier' | 'later' | null;
};

export type PlanResult = {
  status: string;
  plan?: Plan;
  suggestion?: string;
  earlier?: string;
  later?: string;
};
