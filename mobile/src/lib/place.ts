// Lugar de um momento (21/12/2026). Sempre escolha de quem publica; guardado arredondado
// (~100 m) no servidor. Aqui ficam o tipo e a leitura do GPS que vem com a própria foto.
export type Place = { lat: number; lng: number; label?: string | null };

const valid = (lat: unknown, lng: unknown) =>
  typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)
  && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

/** Arredonda como o servidor (3 casas). */
export const roundPlace = (p: Place): Place => ({ ...p, lat: Math.round(p.lat * 1000) / 1000, lng: Math.round(p.lng * 1000) / 1000 });

/**
 * GPS do EXIF entregue pela galeria no celular. iOS e Android usam chaves diferentes:
 * GPSLatitude + GPSLatitudeRef (Android e iOS achatado) ou {GPS}.Latitude/LatitudeRef (iOS).
 */
export function gpsFromExif(exif: Record<string, unknown> | null | undefined): Place | null {
  if (!exif) return null;
  const g = (exif['{GPS}'] as Record<string, unknown> | undefined) ?? null;
  const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN);
  let lat = num(exif.GPSLatitude ?? g?.Latitude);
  let lng = num(exif.GPSLongitude ?? g?.Longitude);
  const latRef = String(exif.GPSLatitudeRef ?? g?.LatitudeRef ?? 'N').toUpperCase();
  const lngRef = String(exif.GPSLongitudeRef ?? g?.LongitudeRef ?? 'E').toUpperCase();
  if (latRef === 'S' && lat > 0) lat = -lat;
  if (lngRef === 'W' && lng > 0) lng = -lng;
  return valid(lat, lng) ? { lat, lng } : null;
}

export function isValidPlace(p: { lat: unknown; lng: unknown } | null | undefined): p is Place {
  return !!p && valid(p.lat, p.lng);
}
