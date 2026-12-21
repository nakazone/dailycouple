// Fotos do iPhone/Mac chegam como HEIC. Safari abre; Chrome, Edge e Firefox não, e a
// otimização falhava com "Não foi possível usar esta foto" (21/12/2026). Converte para
// JPEG no próprio navegador. A biblioteca (~3 MB, libheif em wasm) só é baixada quando
// aparece uma foto HEIC.
export async function heicToJpegUri(uri: string, mime?: string | null): Promise<string | null> {
  const blob = await (await fetch(uri)).blob();
  const type = (mime || blob.type || '').toLowerCase();
  const { heicTo, isHeic } = await import('heic-to');
  const heic = type.includes('heic') || type.includes('heif') || (await isHeic(new File([blob], 'foto', { type })));
  if (!heic) return null;
  const jpeg = await heicTo({ blob, type: 'image/jpeg', quality: 0.92 });
  return URL.createObjectURL(jpeg);
}
