// Tokens visuais: identidade DailyCouple v1.1 (paleta de 14/12/2026) e seção 5 da especificação.
// Redesenho 17/12/2026: fundo levemente rosado, superfícies brancas com sombra suave,
// escala de títulos maior e ícones de traço (lucide).
// Rodada 4 (referências de Naka, 17/12/2026): tela quase branca e quente, cartões blush e creme,
// botões pílula vermelhos de largura total, logo no topo das abas.
import { Appearance, Platform, type ViewStyle } from 'react-native';

// Modo escuro (onda 2 dos benchmarks, 19/12/2026): base tinta da marca (#352A30) e acento rosé,
// para conversas à noite. A escolha é lida uma vez ao abrir o app (os estilos são montados com
// estes valores); trocar a aparência recarrega o app. Na web fica no localStorage.
export type AppearancePref = 'system' | 'light' | 'dark';
export const APPEARANCE_KEY = 'dc.appearance';

export function storedAppearance(): AppearancePref {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return 'system';
  const v = localStorage.getItem(APPEARANCE_KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

function resolveScheme(): 'light' | 'dark' {
  const a = storedAppearance();
  if (a !== 'system') return a;
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';
}

export const scheme: 'light' | 'dark' = resolveScheme();
const dark = scheme === 'dark';

const light = {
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
  /** Texto em vermelho: um tom mais fundo para passar de 4,5:1 também sobre blush, creme e bege. */
  primaryText: '#B03449',
  rose: '#DF718F',
  pink: '#ECA1B7',
  primaryPressed: '#B5364A',
  onPrimary: '#FFFFFF',
  divider: '#F1E4E8',
  border: '#E6D6DC',
  danger: '#B3261E',
  dangerBg: '#FBE9E7',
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

/** Escuro: superfícies em tinta, texto claro, rosé no lugar do vermelho para manter o contraste (AA). */
const darkColors: typeof light = {
  background: '#1C1519',
  surface: '#271E23',
  beige: '#352B26',
  cream: '#302627',
  blush: '#35232C',
  blushStrong: '#4A2C39',
  text: '#F6ECEF',
  textMuted: '#C4B3BA',
  primary: '#F07A8E',
  primaryText: '#F28B9C',
  rose: '#F29AB0',
  pink: '#9E5468',
  primaryPressed: '#E0677C',
  onPrimary: '#2A1018',
  divider: '#3A2E33',
  border: '#4A3B42',
  danger: '#FF8A80',
  dangerBg: '#4A2421',
  brandGradient: ['#CC4055', '#DF718F', '#ECA1B7'] as const,
  tint: {
    rose: { bg: '#48252F', fg: '#F5A3B5' },
    peach: { bg: '#47301F', fg: '#F2B48E' },
    lilac: { bg: '#332B47', fg: '#C9B6F2' },
    mint: { bg: '#1F3A30', fg: '#93D6B7' },
    sky: { bg: '#203248', fg: '#A2C6EE' },
    sand: { bg: '#3B3024', fg: '#E2C6A2' },
  },
};

export const colors = dark ? darkColors : light;

export const font = {
  regular: 'Manrope_400Regular',
  semibold: 'Manrope_600SemiBold',
  /** Prévia: serifa só em títulos e números grandes (Fraunces). */
  display: 'Fraunces_600SemiBold',
};

export const type = {
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24, color: colors.text },
  label: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.text },
  caption: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  overline: { fontFamily: font.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.8, color: colors.textMuted, textTransform: 'uppercase' as const },
  heading: { fontFamily: font.semibold, fontSize: 18, lineHeight: 24, color: colors.text },
  title: { fontFamily: font.display, fontSize: 30, lineHeight: 36, color: colors.text, letterSpacing: -0.2 },
  clock: { fontFamily: font.display, fontSize: 40, lineHeight: 46, color: colors.text },
};

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = { sm: 12, md: 18, lg: 24, pill: 999 };
export const touch = 48;

/** Sombra suave dos cartões (web usa boxShadow). */
export const shadow: ViewStyle = Platform.select({
  web: { boxShadow: dark ? '0 2px 12px rgba(0, 0, 0, 0.35)' : '0 2px 12px rgba(53, 42, 48, 0.06), 0 1px 2px rgba(53, 42, 48, 0.04)' } as ViewStyle,
  default: { shadowColor: '#352A30', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
})!;
