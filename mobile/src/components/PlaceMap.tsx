// No celular nativo o mapa chega com a etapa nativa; aqui não desenha nada.
import type { Place } from '../lib/place';
export const PLACE_MAP_AVAILABLE = false;
export function PlaceMap(_: { place: Place | null; onPick?: (p: Place) => void; label: string; height?: number; zoom?: number }) {
  return null;
}
