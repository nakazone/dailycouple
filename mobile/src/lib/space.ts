// Nosso espaço (especificação V2): desejos, surpresas, tarefas, rituais, desafios, recompensas,
// música, séries, localização própria, contexto, cuidados, cartas, preparo da visita e fase.
// Toda regra mora no banco; aqui só há tipos e chamadas.
import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { http } from './http';
import { rpc, type PlanArgs, type PlanResult } from './api';

export type Visibility = 'private' | 'shared';
export type WishKind = 'personal' | 'gift' | 'experience' | 'place' | 'trip' | 'goal';
export type WishState = 'idea' | 'planned' | 'done' | 'archived' | 'deleted';
export type Wish = {
  id: string; mine: boolean; visibility: Visibility; kind: WishKind; title: string; note: string | null;
  url: string | null; for_whom: 'me' | 'partner' | 'us' | null; price_amount: number | null; price_currency: string | null;
  duration_minutes: number | null; format: 'remote' | 'in_person' | 'any' | null; cost_level: number | null;
  state: WishState; revision: number; version: number; my_interest: boolean; partner_interest: boolean;
  plans: { plan_id: string; state: string }[];
};
export type WishInput = {
  visibility: Visibility; kind: WishKind; title: string; note?: string | null; url?: string | null;
  for_whom?: Wish['for_whom']; duration_minutes?: number | null; format?: Wish['format']; cost_level?: number | null;
};

export type Gift = {
  id: string; title: string; note: string | null; state: 'preparing' | 'ready' | 'revealed' | 'cancelled'; version: number;
  source_wish_id: string | null; source_wish_title: string | null;
};
export type Reveal = { id: string; from_me: boolean; title: string; message: string | null; revealed_at: string };

export type Occurrence = {
  id: string; period_key: string; starts_on: string; state: 'pending' | 'done' | 'skipped' | 'cancelled';
  revision: number; my_done: boolean; partner_done: boolean;
};
export type Action = {
  id: string; mine: boolean; visibility: Visibility; kind: 'task' | 'ritual'; title: string; note: string | null;
  rule: 'individual' | 'joint'; zone: string; due_date: string | null; freq: 'daily' | 'weekly' | null;
  weekdays: number[] | null; starts_on: string | null; ends_on: string | null; paused: boolean;
  context_type: 'plan' | 'wish' | 'challenge' | null; context_id: string | null;
  state: 'proposed' | 'active' | 'done' | 'cancelled'; revision: number; version: number;
  participants: { me: boolean; response: 'invited' | 'accepted' | 'declined'; revision: number; required: boolean }[];
  occurrences: Occurrence[];
  items: { id: string; body: string; done: boolean; mine: boolean; done_by_me: boolean }[];
  notes: { id: string; kind: 'note' | 'blocker' | 'help'; body: string; mine: boolean; created_at: string }[];
  done_count: number;
};
export type ActionInput = {
  visibility: Visibility; kind: 'task' | 'ritual'; title: string; note?: string | null; rule: 'individual' | 'joint';
  who: 'me' | 'partner' | 'both'; due_date?: string | null; freq?: 'daily' | 'weekly' | null; weekdays?: number[] | null;
  starts_on?: string | null; ends_on?: string | null; context_type?: Action['context_type']; context_id?: string | null;
};

export type Challenge = {
  id: string; mine: boolean; title: string; goal_count: number; starts_on: string; ends_on: string;
  mode: 'cooperative' | 'individual'; revision: number; version: number;
  state: 'proposed' | 'active' | 'completed' | 'cancelled' | 'ended'; completed_at: string | null;
  participants: { me: boolean; response: string; revision: number }[];
  progress: { total: number; mine: number; partner: number }; steps: number;
};
export type Reward = {
  id: string; mine: boolean; title: string; note: string | null; condition_kind: 'none' | 'xp_total' | 'challenge';
  condition_value: number | null; challenge_id: string | null; challenge_title: string | null; revision: number;
  state: 'proposed' | 'available' | 'redeemed' | 'cancelled'; redeemed_at: string | null; redeemed_by_me: boolean;
  i_accepted: boolean; partner_accepted: boolean; condition_met: boolean; needs_review: boolean;
};
export type Progress = {
  show_game: boolean; policy: { xp_per_occurrence: number; daily_cap: number; zone: string };
  xp_me: number; xp_partner: number; xp_couple: number; slots_today: number;
  achievements: { key: string; achieved_at: string }[];
} | null;

export type MusicShare = {
  id: string; mine: boolean; url: string; provider: string; title: string | null; dedication: string | null;
  plan_id: string | null; created_at: string; image: string | null;
};
export type Ep = { season: number; episode: number } | null;
export type WatchEntry = {
  id: string; mine: boolean; media_type: 'movie' | 'series'; title: string; url: string | null;
  state: 'want' | 'watching' | 'done' | 'dropped'; version: number; my_last: Ep; my_movie_seen: boolean;
  my_share: boolean; my_hide_spoilers: boolean; partner_shares: boolean; partner_last: Ep; partner_ahead: boolean;
  partner_movie_seen: boolean | null; next_common: Ep;
  sessions: { id: string; unit: string; state: 'proposed' | 'confirmed'; i_confirmed: boolean; partner_confirmed: boolean }[];
  external_id?: string | null;
};

export type MyLocation =
  | { active: false }
  | { active: true; mode: 'checkin' | 'session'; expires_at: string; session_id: string; epoch: number; lease_until: string; last_captured_at: string | null };
export type PartnerLocation =
  | { status: 'none' }
  | { status: 'ok'; mode: 'checkin' | 'session'; lat: number; lon: number; accuracy_m: number; captured_at: string; expires_at: string; age_seconds: number };

export type Phase = 'apart' | 'visiting' | 'together';
export type CoupleContext = {
  mine: { body: string; expires_at: string } | null;
  partner: { body: string; expires_at: string } | null;
  phase: Phase | null;
};
export type CareCategory = 'food' | 'comfort' | 'gifts' | 'avoid' | 'other';
export type CycleEntry = { id: string; starts_on: string; ends_on: string | null };
export type MyCycle = {
  entries: CycleEntry[];
  sharing: { share_cycle: boolean; share_until: string | null } | null;
  partner: { starts_on: string; ends_on: string | null; share_until: string | null } | null;
};
export type PurchaseStatus = 'planned' | 'ordered' | 'delivered' | 'cancelled';
export type Purchase = {
  id: string; mine: boolean; visibility: Visibility; title: string; merchant: string | null; url: string | null;
  status: PurchaseStatus; created_at: string;
};
export type Care = { id: string; mine: boolean; visibility: Visibility; category: CareCategory; body: string };
export type Letter = {
  id: string; title: string; body: string; occasion: string | null; state: 'draft' | 'scheduled' | 'delivered';
  deliver_at: string | null; delivered_at: string | null; version: number;
};
export type Letters = { written: Letter[]; received: Omit<Letter, 'state' | 'deliver_at' | 'version'>[]; incoming: number };
export type VisitNote = { id: string; kind: 'arrival' | 'pickup' | 'stay' | 'link' | 'note'; body: string; mine: boolean; created_at: string };
export type IntegrationState = 'not_configured' | 'unsupported' | 'ready' | 'available' | 'connected';
export type Integration = { id: string; state: IntegrationState };
export type CatalogItem = { external_id: string; media_type: 'movie' | 'series'; title: string; year: string | null; poster: string | null };
export type TrackItem = { title: string; url: string; image: string | null; cover: string | null };

type Status<K extends string, T> = { status: string; duplicate?: boolean } & { [P in K]?: T };

export const spaceApi = {
  // Desejos
  listWishes: (archived = false) => rpc<Wish[]>('list_wishes', { p_include_archived: archived }),
  saveWish: (id: string, base: number | null, w: WishInput) =>
    rpc<Status<'wish', Wish>>('save_wish', {
      p_id: id, p_base_version: base, p_visibility: w.visibility, p_kind: w.kind, p_title: w.title, p_note: w.note ?? null,
      p_url: w.url ?? null, p_for_whom: w.for_whom ?? null, p_price_amount: null, p_price_currency: null,
      p_duration_minutes: w.duration_minutes ?? null, p_format: w.format ?? null, p_cost_level: w.cost_level ?? null,
    }),
  setWishInterest: (id: string, on: boolean) => rpc<Status<'wish', Wish>>('set_wish_interest', { p_id: id, p_interested: on }),
  setWishState: (id: string, state: WishState) => rpc<Status<'wish', Wish>>('set_wish_state', { p_id: id, p_state: state }),
  deleteWish: (id: string) => rpc<{ status: string }>('delete_wish', { p_id: id }),
  proposePlanFromWish: (wishId: string, planId: string, args: PlanArgs) =>
    rpc<PlanResult>('propose_plan_from_wish', { p_wish_id: wishId, p_plan_id: planId, ...args }),
  quickIdeas: (minutes: number | null, format: string | null, maxCost: number | null) =>
    rpc<Wish[]>('quick_ideas', { p_minutes: minutes, p_format: format, p_max_cost: maxCost }),

  // Surpresas
  listGifts: () => rpc<Gift[]>('list_gifts'),
  saveGift: (id: string, base: number | null, title: string, note: string | null, wishId: string | null, state: Gift['state']) =>
    rpc<Status<'gift', Gift>>('save_gift', { p_id: id, p_base_version: base, p_title: title, p_note: note, p_source_wish_id: wishId, p_state: state }),
  revealGift: (id: string, revealId: string, title: string, message: string | null) =>
    rpc<{ status: string }>('reveal_gift', { p_id: id, p_reveal_id: revealId, p_title: title, p_message: message }),
  listReveals: () => rpc<Reveal[]>('list_reveals'),

  // Tarefas e rituais
  listActions: (kind: 'task' | 'ritual' | null, ctype: string | null = null, cid: string | null = null) =>
    rpc<Action[]>('list_actions', { p_kind: kind, p_context_type: ctype, p_context_id: cid }),
  saveAction: (id: string, base: number | null, a: ActionInput) =>
    rpc<Status<'action', Action>>('save_action', {
      p_id: id, p_base_version: base, p_visibility: a.visibility, p_kind: a.kind, p_title: a.title, p_note: a.note ?? null,
      p_rule: a.rule, p_who: a.who, p_due_date: a.due_date ?? null, p_freq: a.freq ?? null, p_weekdays: a.weekdays ?? null,
      p_starts_on: a.starts_on ?? null, p_ends_on: a.ends_on ?? null, p_context_type: a.context_type ?? null, p_context_id: a.context_id ?? null,
    }),
  respondParticipation: (id: string, revision: number, accept: boolean) =>
    rpc<Status<'action', Action>>('respond_participation', { p_action_id: id, p_revision: revision, p_accept: accept }),
  setCompletion: (occId: string, revision: number, done: boolean) =>
    rpc<Status<'action', Action>>('set_completion', { p_occurrence_id: occId, p_revision: revision, p_done: done }),
  skipOccurrence: (occId: string, skip: boolean) => rpc<Status<'action', Action>>('skip_occurrence', { p_occurrence_id: occId, p_skip: skip }),
  pauseRitual: (id: string, paused: boolean) => rpc<Status<'action', Action>>('pause_ritual', { p_id: id, p_paused: paused }),
  cancelAction: (id: string) => rpc<{ status: string }>('cancel_action', { p_id: id }),
  addActionItem: (id: string, actionId: string, body: string) => rpc<Status<'action', Action>>('add_action_item', { p_id: id, p_action_id: actionId, p_body: body }),
  setActionItem: (itemId: string, done: boolean | null, del = false) =>
    rpc<Status<'action', Action>>('set_action_item', { p_item_id: itemId, p_done: done, p_delete: del }),
  addActionNote: (id: string, actionId: string, kind: 'note' | 'blocker' | 'help', body: string) =>
    rpc<Status<'action', Action>>('add_action_note', { p_id: id, p_action_id: actionId, p_kind: kind, p_body: body }),

  // Desafios, recompensas e progresso
  listChallenges: () => rpc<Challenge[]>('list_challenges'),
  saveChallenge: (id: string, base: number | null, title: string, goal: number, startsOn: string, endsOn: string, mode: Challenge['mode']) =>
    rpc<Status<'challenge', Challenge>>('save_challenge', {
      p_id: id, p_base_version: base, p_title: title, p_goal_count: goal, p_starts_on: startsOn, p_ends_on: endsOn, p_mode: mode,
    }),
  respondChallenge: (id: string, revision: number, accept: boolean) =>
    rpc<Status<'challenge', Challenge>>('respond_challenge', { p_id: id, p_revision: revision, p_accept: accept }),
  cancelChallenge: (id: string) => rpc<{ status: string }>('cancel_challenge', { p_id: id }),
  listRewards: () => rpc<Reward[]>('list_rewards'),
  proposeReward: (id: string, title: string, note: string | null, kind: Reward['condition_kind'], value: number | null, challengeId: string | null) =>
    rpc<Status<'reward', Reward>>('propose_reward', {
      p_id: id, p_title: title, p_note: note, p_condition_kind: kind, p_condition_value: value, p_challenge_id: challengeId,
    }),
  acceptReward: (id: string, revision: number) => rpc<Status<'reward', Reward>>('accept_reward', { p_id: id, p_revision: revision }),
  claimReward: (id: string, claimId: string) => rpc<Status<'reward', Reward>>('claim_reward', { p_id: id, p_claim_id: claimId }),
  cancelReward: (id: string) => rpc<{ status: string }>('cancel_reward', { p_id: id }),
  myProgress: () => rpc<Progress>('my_progress'),
  setShowGame: (on: boolean) => rpc<{ status: string }>('set_show_game', { p_on: on }),

  // Música
  listMusic: () => rpc<MusicShare[]>('list_music'),
  shareMusic: (id: string, url: string, title: string | null, dedication: string | null, planId: string | null = null, image: string | null = null) =>
    rpc<{ status: string }>('share_music', { p_id: id, p_url: url, p_title: title, p_dedication: dedication, p_plan_id: planId, p_image: image }),
  deleteMusic: (id: string) => rpc<{ status: string }>('delete_music_share', { p_id: id }),

  // Séries e filmes
  listWatch: () => rpc<WatchEntry[]>('list_watch'),
  saveWatch: (id: string, base: number | null, media: WatchEntry['media_type'], title: string, url: string | null, state: WatchEntry['state']) =>
    rpc<Status<'entry', WatchEntry>>('save_watch_entry', { p_id: id, p_base_version: base, p_media_type: media, p_title: title, p_url: url, p_state: state }),
  setWatchProgress: (entryId: string, season: number | null, episode: number | null, seen: boolean) =>
    rpc<Status<'entry', WatchEntry>>('set_watch_progress', { p_entry_id: entryId, p_season: season, p_episode: episode, p_seen: seen }),
  setWatchSharing: (entryId: string, share: boolean, hide: boolean) =>
    rpc<Status<'entry', WatchEntry>>('set_watch_sharing', { p_entry_id: entryId, p_share: share, p_hide_spoilers: hide }),
  proposeWatchSession: (id: string, entryId: string, season: number | null, episode: number | null) =>
    rpc<Status<'entry', WatchEntry>>('propose_watch_session', { p_id: id, p_entry_id: entryId, p_season: season, p_episode: episode, p_plan_id: null }),
  confirmWatchSession: (id: string, confirm: boolean) => rpc<Status<'entry', WatchEntry>>('confirm_watch_session', { p_id: id, p_confirm: confirm }),

  // Localização própria
  locationCheckin: (lat: number, lon: number, accuracy: number, capturedAt: string, minutes: 15 | 30 | 60) =>
    rpc<{ status: string; expires_at?: string }>('location_checkin', { p_lat: lat, p_lon: lon, p_accuracy: accuracy, p_captured_at: capturedAt, p_minutes: minutes }),
  startLocationSession: (minutes: number, deviceId: string) =>
    rpc<{ status: string; session_id: string; epoch: number; lease_until: string; expires_at: string }>('start_location_session', {
      p_minutes: minutes, p_device_id: deviceId,
    }),
  publishLocationPoint: (sessionId: string, epoch: number, seq: number, capturedAt: string, lat: number, lon: number, accuracy: number) =>
    rpc<{ status: string; duplicate?: boolean }>('publish_location_point', {
      p_session_id: sessionId, p_epoch: epoch, p_seq: seq, p_captured_at: capturedAt, p_lat: lat, p_lon: lon, p_accuracy: accuracy,
    }),
  renewLocationSession: (sessionId: string, epoch: number) =>
    rpc<{ status: string; lease_until?: string }>('renew_location_session', { p_session_id: sessionId, p_epoch: epoch }),
  stopLocationSharing: () => rpc<{ status: string }>('stop_location_sharing'),
  myLocationState: () => rpc<MyLocation>('my_location_state'),
  partnerLocation: () => rpc<PartnerLocation>('partner_location'),

  // Contexto, cuidados, cartas, visita, fase
  coupleContext: () => rpc<CoupleContext>('couple_context'),
  setContextCard: (body: string, hours: number) => rpc<{ status: string }>('set_context_card', { p_body: body, p_hours: hours }),
  setPhase: (phase: Phase) => rpc<{ status: string }>('set_couple_phase', { p_phase: phase }),
  listCare: () => rpc<Care[]>('list_care'),
  myCycle: () => rpc<MyCycle>('my_cycle'),
  saveCycleEntry: (id: string, startsOn: string, endsOn: string | null) =>
    rpc<{ status: string }>('save_cycle_entry', { p_id: id, p_starts_on: startsOn, p_ends_on: endsOn }),
  deleteCycleEntry: (id: string) => rpc<{ status: string }>('delete_cycle_entry', { p_id: id }),
  setCareSharing: (shareCycle: boolean, until: string | null) =>
    rpc<{ status: string }>('set_care_sharing', { p_share_cycle: shareCycle, p_until: until }),
  listPurchases: () => rpc<Purchase[]>('list_purchases'),
  savePurchase: (id: string, visibility: Visibility, title: string, merchant: string | null, url: string | null, status: PurchaseStatus) =>
    rpc<{ status: string }>('save_purchase', { p_id: id, p_visibility: visibility, p_title: title, p_merchant: merchant, p_url: url, p_status: status }),
  deletePurchase: (id: string) => rpc<{ status: string }>('delete_purchase', { p_id: id }),
  saveCare: (id: string, visibility: Visibility, category: CareCategory, body: string) =>
    rpc<{ status: string }>('save_care', { p_id: id, p_visibility: visibility, p_category: category, p_body: body }),
  deleteCare: (id: string) => rpc<{ status: string }>('delete_care', { p_id: id }),
  listLetters: () => rpc<Letters>('list_letters'),
  saveLetter: (id: string, base: number | null, title: string, body: string, occasion: string | null) =>
    rpc<{ status: string }>('save_letter', { p_id: id, p_base_version: base, p_title: title, p_body: body, p_occasion: occasion }),
  scheduleLetter: (id: string, at: string) => rpc<{ status: string }>('schedule_letter', { p_id: id, p_deliver_at: at }),
  cancelLetter: (id: string) => rpc<{ status: string }>('cancel_letter', { p_id: id }),
  deleteLetter: (id: string) => rpc<{ status: string }>('delete_letter', { p_id: id }),
  listVisitNotes: (planId: string) => rpc<VisitNote[]>('list_visit_notes', { p_plan_id: planId }),
  addVisitNote: (id: string, planId: string, kind: VisitNote['kind'], body: string) =>
    rpc<VisitNote[]>('add_visit_note', { p_id: id, p_plan_id: planId, p_kind: kind, p_body: body }),
  deleteVisitNote: (id: string) => rpc<{ status: string }>('delete_visit_note', { p_id: id }),

  // Passagem do dia
  scheduleMoment: (id: string, body: string, at: string) => rpc<{ status: string; duplicate?: boolean }>('schedule_moment', { p_id: id, p_body: body, p_deliver_at: at }),
  cancelScheduledMoment: (id: string) => rpc<{ status: string }>('cancel_scheduled_moment', { p_id: id }),
  listScheduledMoments: () => rpc<{ id: string; body: string; deliver_at: string }[]>('list_scheduled_moments'),

  // Integrações: estado real, nunca simulado.
  integrations: async () => (await http<{ providers: Integration[] }>('/v1/integrations', { method: 'GET' })).data.providers,
  integrationStart: async (p: string) => (await http<{ url: string }>(`/v1/integrations/${p}/start`, { body: {} })).data.url,
  integrationDisconnect: async (p: string) => (await http<{ status: string }>(`/v1/integrations/${p}/disconnect`, { body: {} })).data,
  tmdbSearch: async (q: string, lang: string) =>
    (await http<{ results: CatalogItem[] }>(`/v1/tmdb/search?${new URLSearchParams({ q, lang })}`, { method: 'GET' })).data.results,
  spotifySearch: async (q: string) => (await http<{ results: TrackItem[] }>(`/v1/spotify/search?${new URLSearchParams({ q })}`, { method: 'GET' })).data.results,
  traktProgress: async (externalId: string) =>
    (await http<{ status: string; last?: { season: number; episode: number } | null; movie_seen?: boolean }>('/v1/trakt/progress', { body: { external_id: externalId } })).data,
  googleCalendarSave: async (planId: string) =>
    (await http<{ status: string; url?: string | null }>('/v1/google-calendar/plan', { body: { plan_id: planId } })).data,
  spotifyNow: async () => (await http<SpotifyNow>('/v1/spotify/now', { method: 'GET' })).data,
  spotifyShare: async (on: boolean) => (await http<{ status: string; sharing: boolean }>('/v1/spotify/share', { body: { on } })).data,
  spotifyPlaylist: async () => (await http<{ playlist: { url: string; mine: boolean } | null }>('/v1/spotify/playlist', { method: 'GET' })).data.playlist,
  spotifyPlaylistSync: async () => (await http<{ status: string; url?: string; mine?: boolean; added?: number }>('/v1/spotify/playlist/sync', { body: {} })).data,
  linkWatchExternal: (entryId: string, externalId: string) => rpc<{ status: string }>('link_watch_external', { p_entry_id: entryId, p_external_id: externalId }),
};

/** Distância em linha reta (haversine), em metros. Não é rota nem tempo de viagem. */
export function straightLineMeters(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371e3;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Data local AAAA-MM-DD do aparelho. */
export function localDay(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function epLabel(e: Ep) {
  return e ? `T${e.season} E${e.episode}` : '';
}

/** "2026-12-29" → "29 de dez." / "Dec 29", sem mudar o dia por causa de fuso. */
export function fmtDay(ymd: string | null, locale: string, weekday = false) {
  if (!ymd) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { day: 'numeric', month: 'short', ...(weekday ? { weekday: 'short' } : {}) });
}

/** Próxima ocorrência de HH:MM no fuso dado (hoje se ainda não passou, senão amanhã). */
export function nextLocalTime(hour: number, minute: number, zone: string, now = new Date()): Date {
  const n = DateTime.fromJSDate(now).setZone(zone);
  let t = n.set({ hour, minute, second: 0, millisecond: 0 });
  if (t <= n) t = t.plus({ days: 1 });
  return t.toJSDate();
}

/** Estados das integrações, carregados uma vez por tela. */
export type NowPlaying = { title: string; artists: string; image: string | null; cover: string | null; url: string | null; is_playing: boolean };
export type SpotifyNow = {
  me: { connected: boolean; sharing: boolean };
  partner: { connected: boolean; sharing: boolean; now: NowPlaying | null } | null;
};

/** Id da faixa num link do Spotify (open.spotify.com/.../track/ID), para o player embutido. */
export function spotifyTrackId(url: string): string | null {
  return url.match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]{22})/)?.[1] ?? null;
}

export function useIntegrationStates() {
  const [map, setMap] = useState<Record<string, IntegrationState>>({});
  useEffect(() => {
    spaceApi.integrations().then((l) => setMap(Object.fromEntries(l.map((i) => [i.id, i.state])))).catch(() => {});
  }, []);
  return map;
}
