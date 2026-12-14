// Chamadas ao backend. Toda escrita vai por RPC; o servidor revalida tudo.
import { supabase } from './supabase';
import { NetworkError, type PublishResult, type RegisterResult } from './outbox';
import type { SetReactionResult } from './reactions';
import type { AppLocale, HourCycle } from './time';

export class ApiError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

function raise(error: { message: string } | null): never {
  const msg = error?.message ?? 'unknown';
  const code = /dc:(\w+)/.exec(msg)?.[1];
  if (code) throw new ApiError(code);
  if (/fetch|network|timeout/i.test(msg)) throw new NetworkError(msg);
  throw new ApiError('unknown');
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  let res;
  try {
    res = await supabase.rpc(fn, args);
  } catch (e) {
    throw new NetworkError(String(e));
  }
  if (res.error) raise(res.error);
  return res.data as T;
}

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
};

export type Partner = { id: string; display_name: string; time_zone: string; city_label: string | null };

export type SpaceStatus =
  | { status: 'none' }
  | { status: 'waiting'; space_id: string; space_state: string; invite_expires_at: string | null }
  | { status: 'active'; space_id: string; activated_at: string; version: number; partner: Partner };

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
  async myProfile(): Promise<Profile | null> {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return null;
    const { data, error } = await supabase.from('profiles').select('*').eq('id', u.user.id).maybeSingle();
    if (error) raise(error);
    return data as Profile | null;
  },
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

  registerMedia: (mediaId: string, spaceId: string) =>
    rpc<RegisterResult>('register_media', { p_media_id: mediaId, p_space_id: spaceId }),
  async uploadPhoto(path: string, uri: string) {
    let body: ArrayBuffer;
    try {
      body = await (await fetch(uri)).arrayBuffer();
    } catch (e) {
      throw new NetworkError(String(e));
    }
    const { error } = await supabase.storage.from('moments').upload(path, body, {
      contentType: 'image/jpeg',
      upsert: false,
    });
    // Já enviado numa tentativa anterior cuja resposta se perdeu: segue para publicar.
    if (error && !/exists|duplicate/i.test(error.message)) throw new NetworkError(error.message);
  },
  publishMoment: (id: string, spaceId: string, body: string, mediaId: string | null) =>
    rpc<PublishResult>('publish_moment', { p_id: id, p_space_id: spaceId, p_body: body, p_media_id: mediaId }),
  deleteMoment: (id: string) => rpc<{ status: string }>('delete_moment', { p_id: id }),
  setReaction: (momentId: string, active: boolean, baseVersion: number) =>
    rpc<SetReactionResult>('set_reaction', { p_moment_id: momentId, p_active: active, p_base_version: baseVersion }),
  listMoments: (beforeSeq: number | null, limit = 20) =>
    rpc<MomentRow[]>('list_moments', { p_before_seq: beforeSeq, p_limit: limit }),

  /** URL assinada de curta duração; o Storage revalida a permissão ao assinar. */
  async photoUrl(path: string): Promise<string | null> {
    const { data, error } = await supabase.storage.from('moments').createSignedUrl(path, 300);
    return error ? null : data.signedUrl;
  },
};
