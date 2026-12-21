// Navegador: lê só o GPS do arquivo original (antes de re-codificar sem metadados).
// exifr só é baixado quando a pessoa escolhe uma foto.
import { isValidPlace, type Place } from './place';
export async function photoGps(uri: string): Promise<Place | null> {
  try {
    const blob = await (await fetch(uri)).blob();
    const { gps } = await import('exifr');
    const g = await gps(blob);
    const p = g ? { lat: g.latitude, lng: g.longitude } : null;
    return isValidPlace(p) ? p : null;
  } catch {
    return null;
  }
}
