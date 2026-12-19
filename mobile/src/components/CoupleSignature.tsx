// Assinatura do casal: fallback proposto na seção 5 (D01 em aberto). Nome de cada pessoa
// em texto + símbolo entre eles. Funciona para qualquer nome, com acentos, sem cortes, e
// o leitor de tela lê os nomes completos. A arte "Naka-coração-Lê" não é usada aqui.
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { colors, font } from '../theme';
import { HeartSymbol } from './HeartSymbol';

export function CoupleSignature({ a, b }: { a: string; b: string }) {
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={t('today.signatureLabel', { a, b })}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}
    >
      <Text style={{ fontFamily: font.semibold, fontSize: 28, color: colors.primaryText }}>{a}</Text>
      <HeartSymbol size={64} />
      <Text style={{ fontFamily: font.semibold, fontSize: 28, color: colors.rose }}>{b}</Text>
    </View>
  );
}
