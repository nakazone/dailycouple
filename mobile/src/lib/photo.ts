// Foto (seção 9): até 20 MB na entrada; versão otimizada até 2048 px e 5 MB.
// Re-codificar em JPEG aplica a orientação e descarta metadados (inclusive localização).
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

const INPUT_MAX_BYTES = 20 * 1024 * 1024;
const MAX_SIDE = 2048;
const OUTPUT_MAX_BYTES = 5 * 1024 * 1024;

export type PickResult =
  | { kind: 'ok'; uri: string }
  | { kind: 'cancelled' }
  | { kind: 'denied' }
  | { kind: 'too_large' }
  | { kind: 'failed' };

export async function pickPhoto(): Promise<PickResult> {
  // A galeria do sistema não exige permissão ampla na maioria das versões; se exigir e
  // a pessoa recusar, a nota continua disponível.
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, exif: false });
  if (res.canceled) return { kind: 'cancelled' };
  const asset = res.assets[0];
  if (asset.fileSize && asset.fileSize > INPUT_MAX_BYTES) return { kind: 'too_large' };
  try {
    return { kind: 'ok', uri: await optimize(asset.uri) };
  } catch {
    return { kind: 'failed' };
  }
}

async function optimize(uri: string): Promise<string> {
  for (const compress of [0.82, 0.7, 0.55]) {
    const ref = await ImageManipulator.manipulate(uri, { maxWidth: MAX_SIDE, maxHeight: MAX_SIDE }).renderAsync();
    const out = await ref.saveAsync({ compress, format: SaveFormat.JPEG });
    const size = (await (await fetch(out.uri)).blob()).size;
    if (size <= OUTPUT_MAX_BYTES) return out.uri;
  }
  throw new Error('too_large_after_compress');
}
