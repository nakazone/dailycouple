// Símbolo da marca (identidade v1.1): coração em laço, do vermelho ao rosa.
// Arte aprovada em PNG com fundo recortado; ver assets/brand e o pacote de branding.
import { Image } from 'react-native';

const RATIO = 2212 / 5180; // altura / largura da arte recortada

/** size = largura em pontos. */
export function HeartSymbol({ size = 64 }: { size?: number }) {
  return (
    <Image
      source={size > 80 ? require('../../assets/brand/brand-symbol.png') : require('../../assets/brand/brand-symbol-small.png')}
      style={{ width: size, height: size * RATIO }}
      resizeMode="contain"
      accessible={false}
    />
  );
}
