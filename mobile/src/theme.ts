// Tokens visuais: identidade DailyCouple v1.1 (paleta de 14/12/2026) e seção 5 da especificação.
// Redesenho 17/12/2026: fundo levemente rosado, superfícies brancas com sombra suave,
// escala de títulos maior e ícones de traço (lucide).
// Rodada 4 (referências de Naka, 17/12/2026): tela quase branca e quente, cartões blush e creme,
// botões pílula vermelhos de largura total, logo no topo das abas.
import { Platform, type ViewStyle } from 'react-native';

export const colors = {
  /** Fundo das telas. */
  background: '#FFFCFB',
  /** Cartões, campos e botões claros sobre o fundo. */
  surface: '#FFFFFF',
  beige: '#F3E8DC',
  /** Cartões creme (planos do dia, avisos). */
  cream: '#F8F0EA',
  blush: '#FFF0F4',
  blushStrong: '#FBDCE5',
  text: '#352A30',
  textMuted: '#6E6168', // 5.9:1 sobre branco
  primary: '#CC4055',
  rose: '#DF718F',
  pink: '#ECA1B7',
  primaryPressed: '#B5364A',
  onPrimary: '#FFFFFF',
  divider: '#F1E4E8',
  border: '#E6D6DC',
  danger: '#B3261E',
  brandGradient: ['#CC4055', '#DF718F', '#ECA1B7'] as const,
  /** Tons suaves para os ícones das áreas de "Nosso espaço". */
  tint: {
    rose: { bg: '#FDE7ED', fg: '#CC4055' },
    peach: { bg: '#FDEBDD', fg: '#B5582B' },
    lilac: { bg: '#EFE8FB', fg: '#6B4FB0' },
    mint: { bg: '#E2F4EC', fg: '#2F7A5B' },
    sky: { bg: '#E3EFFB', fg: '#2F639E' },
    sand: { bg: '#F3E8DC', fg: '#7A5A3A' },
  },
};

export const font = {
  regular: 'Manrope_400Regular',
  semibold: 'Manrope_600SemiBold',
};

export const type = {
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24, color: colors.text },
  label: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.text },
  caption: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  overline: { fontFamily: font.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.8, color: colors.textMuted, textTransform: 'uppercase' as const },
  heading: { fontFamily: font.semibold, fontSize: 18, lineHeight: 24, color: colors.text },
  title: { fontFamily: font.semibold, fontSize: 28, lineHeight: 34, color: colors.text, letterSpacing: -0.3 },
  clock: { fontFamily: font.semibold, fontSize: 40, lineHeight: 46, color: colors.text },
};

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = { sm: 12, md: 18, lg: 24, pill: 999 };
export const touch = 48;

/** Sombra suave dos cartões (web usa boxShadow). */
export const shadow: ViewStyle = Platform.select({
  web: { boxShadow: '0 2px 12px rgba(53, 42, 48, 0.06), 0 1px 2px rgba(53, 42, 48, 0.04)' } as ViewStyle,
  default: { shadowColor: '#352A30', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
})!;
