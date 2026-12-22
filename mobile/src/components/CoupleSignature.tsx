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
import { matchArtwork, SIGNATURE_MATCH, textSignatureLayout } from '../lib/signature';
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
    match: SIGNATURE_MATCH.nakaLeticia,
  },
];

/** A arte do casal, se houver; a ordem dos dois perfis não importa. */
export function findArtwork(a: string, b: string): SignatureArtwork | null {
  return matchArtwork(ARTWORKS, a, b);
}

type Props = {
  a: string;
  b: string;
  /** Alinhamento no espaço disponível (topo do app: à esquerda). */
  align?: 'center' | 'left';
  /** Largura máxima em pontos; o contêiner pode ser menor. */
  maxWidth?: number;
  /** Tamanho do texto no modo sem arte. */
  size?: number;
};

export function CoupleSignature({ a, b, maxWidth = 320, size = 26, align = 'center' }: Props) {
  const ai = align === 'left' ? 'flex-start' as const : 'center' as const;
  const { t } = useTranslation();
  const art = findArtwork(a, b);
  const [avail, setAvail] = useState(maxWidth);
  const w = Math.max(0, Math.min(avail, maxWidth));
  if (art) {
    return (
      // Tamanho calculado a partir da largura disponível: largura = min(espaço, maxWidth) e
      // altura pela proporção real do arquivo. Fica igual no web e no celular (o web media
      // mal uma <Image> só com width 100% + aspectRatio).
      <View style={{ width: '100%', alignItems: ai }} onLayout={(e) => setAvail(e.nativeEvent.layout.width)}>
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
  // Sem arte: nomes completos, sem reticências. Em linha quando cabem; senão empilhados
  // (nome / símbolo / nome), cada um podendo quebrar entre palavras.
  const { size: fs, stacked } = textSignatureLayout(a, b, Math.min(avail, maxWidth), size);
  const nameStyle = { fontFamily: font.display, fontSize: fs, lineHeight: Math.round(fs * 1.25), color: colors.primaryText, textAlign: 'center' as const };
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={t('today.signatureLabel', { a, b })}
      onLayout={(e) => setAvail(e.nativeEvent.layout.width || maxWidth)}
      style={{ width: '100%', maxWidth, alignSelf: ai, alignItems: ai }}
    >
      <View style={stacked ? { alignItems: 'center', gap: 2, maxWidth: '100%' } : { flexDirection: 'row', alignItems: 'center', columnGap: 6 }}>
        <Text style={nameStyle}>{a}</Text>
        <HeartSymbol size={Math.round(fs * (stacked ? 1.2 : 1.5))} />
        <Text style={nameStyle}>{b}</Text>
      </View>
    </View>
  );
}
