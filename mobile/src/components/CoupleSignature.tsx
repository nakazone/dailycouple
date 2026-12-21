// Assinatura do casal (21/12/2026, formato enviado pelo Naka: "COMO-IMPLEMENTAR.md").
// Nome de perfil e arte da assinatura são coisas separadas:
// - quando existe uma arte pronta para o casal (lettering + coração contínuo gerados no
//   OpenArt e conferidos: alfa real, grafia exata, sem cortes), mostramos UMA imagem inteira,
//   com a proporção real do arquivo e `contain`; nunca montamos a arte em pedaços;
// - para qualquer outro casal, nomes legíveis em texto com o símbolo de fita entre eles.
// O leitor de tela sempre ouve "A e B" no idioma da interface.
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Image, Text, View, type ImageSourcePropType } from 'react-native';
import { colors, font } from '../theme';
import { HeartSymbol } from './HeartSymbol';

export type SignatureArtwork = {
  source: ImageSourcePropType;
  /** Dimensões reais do arquivo, com a margem transparente. */
  pixelWidth: number;
  pixelHeight: number;
  /** Os nomes escritos na imagem, na ordem em que aparecem. */
  names: readonly [string, string];
  /** Nomes de perfil aceitos para cada lado (sem acento e sem diferença de maiúsculas). */
  match: readonly [readonly string[], readonly string[]];
};

// Naka ♡ Leticia: OpenArt, projeto DailyCouple, Seedream 5.5 (20/12/2026). Arquivo recortado
// para 1280 × 311 px (4× a largura máxima de 320 pt). O perfil da Lê pode estar como "Lê".
export const ARTWORKS: readonly SignatureArtwork[] = [
  {
    source: require('../../assets/brand/naka-coracao-leticia.png'),
    pixelWidth: 1280,
    pixelHeight: 311,
    names: ['Naka', 'Leticia'],
    match: [['naka'], ['leticia', 'le']],
  },
];

const norm = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().split(/\s+/)[0] ?? '';

/** A arte do casal, se houver; a ordem dos dois perfis não importa. */
export function findArtwork(a: string, b: string): SignatureArtwork | null {
  const x = norm(a);
  const y = norm(b);
  for (const art of ARTWORKS) {
    const [l, r] = art.match;
    if ((l.includes(x) && r.includes(y)) || (l.includes(y) && r.includes(x))) return art;
  }
  return null;
}

type Props = {
  a: string;
  b: string;
  /** Largura máxima em pontos; o contêiner pode ser menor. */
  maxWidth?: number;
  /** Tamanho do texto no modo sem arte. */
  size?: number;
};

export function CoupleSignature({ a, b, maxWidth = 320, size = 26 }: Props) {
  const { t } = useTranslation();
  const art = findArtwork(a, b);
  const [avail, setAvail] = useState(maxWidth);
  const w = Math.max(0, Math.min(avail, maxWidth));
  if (art) {
    return (
      // Tamanho calculado a partir da largura disponível: largura = min(espaço, maxWidth) e
      // altura pela proporção real do arquivo. Fica igual no web e no celular (o web media
      // mal uma <Image> só com width 100% + aspectRatio).
      <View style={{ width: '100%', alignItems: 'center' }} onLayout={(e) => setAvail(e.nativeEvent.layout.width)}>
        <Image
          source={art.source}
          resizeMode="contain"
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('today.signatureLabel', { a: art.names[0], b: art.names[1] })}
          style={{ width: w, height: w * (art.pixelHeight / art.pixelWidth) }}
        />
      </View>
    );
  }
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={t('today.signatureLabel', { a, b })}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 6, maxWidth, alignSelf: 'center' }}
    >
      <Text numberOfLines={1} style={{ fontFamily: font.display, fontSize: size, lineHeight: size * 1.25, color: colors.primaryText, flexShrink: 1 }}>{a}</Text>
      <HeartSymbol size={Math.round(size * 1.5)} />
      <Text numberOfLines={1} style={{ fontFamily: font.display, fontSize: size, lineHeight: size * 1.25, color: colors.primaryText, flexShrink: 1 }}>{b}</Text>
    </View>
  );
}
