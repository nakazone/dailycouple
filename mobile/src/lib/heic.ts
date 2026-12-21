// No celular a galeria já entrega JPEG; só o navegador precisa converter HEIC (ver heic.web.ts).
export async function heicToJpegUri(_uri: string, _mime?: string | null): Promise<string | null> {
  return null;
}
