import { ApiError, http } from './http';

export type SupportAvailability = {
  status: 'unavailable';
  reason: 'not_configured';
  one_time: true;
  benefits: false;
  offers: [];
};

/** This release has no payment adapter. An unexpected response never enables one. */
export function readSupportAvailability(value: unknown): SupportAvailability {
  if (!value || typeof value !== 'object') throw new ApiError('support_not_available', 503);
  const v = value as Record<string, unknown>;
  if (
    v.status !== 'unavailable' || v.reason !== 'not_configured' ||
    v.one_time !== true || v.benefits !== false ||
    !Array.isArray(v.offers) || v.offers.length !== 0
  ) throw new ApiError('support_not_available', 503);
  return { status: 'unavailable', reason: 'not_configured', one_time: true, benefits: false, offers: [] };
}

export async function getSupportAvailability(): Promise<SupportAvailability> {
  const { data } = await http<unknown>('/v1/support', { method: 'GET' });
  return readSupportAvailability(data);
}
