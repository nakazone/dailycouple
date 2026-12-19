// Figurinhas da marca: o símbolo de fita com uma palavra em Fraunces, num recorte branco.
// Feitas com a arte oficial (sem imagem gerada); a lista fecha com a do servidor.
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { font } from '../theme';
import { HeartSymbol } from './HeartSymbol';

export const STICKERS = ['saudade', 'te_amo', 'bom_dia', 'boa_noite', 'falta_pouco', 'chegou', 'orgulho', 'abraco'] as const;
export type StickerKey = (typeof STICKERS)[number];

// Fundo, cor do texto e inclinação de cada figurinha (paleta da marca).
const LOOK: Record<StickerKey, { bg: string; fg: string; tilt: number }> = {
  saudade: { bg: '#FFF0F4', fg: '#B03449', tilt: -4 },
  te_amo: { bg: '#CC4055', fg: '#FFFFFF', tilt: 3 },
  bom_dia: { bg: '#F8F0EA', fg: '#352A30', tilt: -2 },
  boa_noite: { bg: '#352A30', fg: '#FFF0F4', tilt: 4 },
  falta_pouco: { bg: '#ECA1B7', fg: '#352A30', tilt: -3 },
  chegou: { bg: '#FFFFFF', fg: '#B03449', tilt: 2 },
  orgulho: { bg: '#F3E8DC', fg: '#B03449', tilt: -4 },
  abraco: { bg: '#FBDCE5', fg: '#B03449', tilt: 3 },
};

export function isSticker(k: string | null | undefined): k is StickerKey {
  return !!k && (STICKERS as readonly string[]).includes(k);
}

export function Sticker({ k, size = 96 }: { k: StickerKey; size?: number }) {
  const { t } = useTranslation();
  const look = LOOK[k];
  const s = size / 96;
  return (
    <View
      accessible
      accessibilityLabel={t('doodle.stickerA11y', { label: t(`doodle.stickers.${k}`) })}
      style={{
        width: size, height: size, borderRadius: 24 * s, backgroundColor: look.bg, borderWidth: 4 * s, borderColor: '#FFFFFF',
        alignItems: 'center', justifyContent: 'center', gap: 2 * s, paddingHorizontal: 6 * s,
        transform: [{ rotate: `${look.tilt}deg` }],
        shadowColor: '#352A30', shadowOpacity: 0.16, shadowRadius: 8 * s, shadowOffset: { width: 0, height: 3 * s }, elevation: 3,
      }}
    >
      <View style={{ backgroundColor: look.bg === '#FFFFFF' || look.bg === '#FFF0F4' ? 'transparent' : '#FFFFFF', borderRadius: 99, paddingHorizontal: 4 * s, paddingVertical: 2 * s }}>
        <HeartSymbol size={44 * s} />
      </View>
      <Text numberOfLines={2} adjustsFontSizeToFit style={{ fontFamily: font.display, fontSize: 15 * s, lineHeight: 17 * s, color: look.fg, textAlign: 'center' }}>
        {t(`doodle.stickers.${k}`)}
      </Text>
    </View>
  );
}
