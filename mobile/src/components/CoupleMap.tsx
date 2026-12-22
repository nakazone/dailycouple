// No celular nativo o mapa chega com a etapa nativa; a capa fica blush como antes.
import type { Place } from '../lib/place';
export const COUPLE_MAP_AVAILABLE = false;
export function CoupleMap(_: { me: Place | null; partner: Place | null; meWho?: { name: string; avatar?: string | null }; partnerWho?: { name: string; avatar?: string | null }; interactive?: boolean }) {
  return null;
}
