import { gpsFromExif, type Place } from './place';
// Celular: a galeria entrega o EXIF quando pedido (ver photo.ts).
export async function photoGps(_uri: string, exif?: Record<string, unknown> | null): Promise<Place | null> {
  return gpsFromExif(exif);
}
