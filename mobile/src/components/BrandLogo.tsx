// Logotipo DailyCouple (lettering personalizado da identidade v1.1, em imagem).
import { Image } from 'react-native';

const RATIO = 1200 / 5677;

export function BrandLogo({ width = 280 }: { width?: number }) {
  return (
    <Image
      source={require('../../assets/brand/brand-logo.png')}
      style={{ width, height: width * RATIO }}
      resizeMode="contain"
      accessible
      accessibilityRole="header"
      accessibilityLabel="DailyCouple"
    />
  );
}
