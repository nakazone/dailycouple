// Figurinhas da marca, iguais às do site. A lista fecha com a do servidor.
import { useTranslation } from 'react-i18next';
import { Image } from 'react-native';
import { currentLocale } from '../i18n';

export const STICKERS = ['saudade', 'te_amo', 'bom_dia', 'boa_noite', 'falta_pouco', 'chegou', 'orgulho', 'abraco'] as const;
export type StickerKey = (typeof STICKERS)[number];

// Mesma arte recortada do site (tools/site/stickers.py): laço oficial + palavra em Fraunces,
// contorno branco. Cada idioma tem a sua imagem; o número é a proporção largura/altura.
type Art = [number, number];
const ART: Record<StickerKey, { pt: Art; en: Art }> = {
  saudade: { pt: [require('../../assets/stickers/saudade-pt.webp'), 1.591], en: [require('../../assets/stickers/saudade-en.webp'), 1.209] },
  te_amo: { pt: [require('../../assets/stickers/te_amo-pt.webp'), 1.455], en: [require('../../assets/stickers/te_amo-en.webp'), 1.641] },
  bom_dia: { pt: [require('../../assets/stickers/bom_dia-pt.webp'), 1.559], en: [require('../../assets/stickers/bom_dia-en.webp'), 1.241] },
  boa_noite: { pt: [require('../../assets/stickers/boa_noite-pt.webp'), 1.714], en: [require('../../assets/stickers/boa_noite-en.webp'), 0.959] },
  falta_pouco: { pt: [require('../../assets/stickers/falta_pouco-pt.webp'), 0.991], en: [require('../../assets/stickers/falta_pouco-en.webp'), 1.095] },
  chegou: { pt: [require('../../assets/stickers/chegou-pt.webp'), 1.209], en: [require('../../assets/stickers/chegou-en.webp'), 1.245] },
  orgulho: { pt: [require('../../assets/stickers/orgulho-pt.webp'), 1.245], en: [require('../../assets/stickers/orgulho-en.webp'), 1.309] },
  abraco: { pt: [require('../../assets/stickers/abraco-pt.webp'), 1.259], en: [require('../../assets/stickers/abraco-en.webp'), 1.441] },
};

export function isSticker(k: string | null | undefined): k is StickerKey {
  return !!k && (STICKERS as readonly string[]).includes(k);
}

/** `size` é a caixa de referência (a antiga figurinha quadrada); a arte ocupa a altura e cresce na largura. */
export function Sticker({ k, size = 96 }: { k: StickerKey; size?: number }) {
  const { t } = useTranslation();
  const [src, ratio] = ART[k][currentLocale() === 'en-US' ? 'en' : 'pt'];
  const h = size * 0.9;
  return (
    <Image
      source={src}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('doodle.stickerA11y', { label: t(`doodle.stickers.${k}`) })}
      style={{ height: h, width: h * ratio }}
      resizeMode="contain"
    />
  );
}
