// Tokens visuais: identidade DailyCouple v1.1 (paleta de 14/12/2026) e seção 5 da especificação.
export const colors = {
  background: '#FFFFFF',
  beige: '#F3E8DC',
  blush: '#FFF0F4',
  text: '#352A30',
  textMuted: '#6E6168', // 5.9:1 sobre branco
  primary: '#CC4055',
  rose: '#DF718F',
  pink: '#ECA1B7',
  primaryPressed: '#B5364A',
  onPrimary: '#FFFFFF',
  divider: '#EADFD6',
  border: '#DCD0C6',
  danger: '#B3261E',
  brandGradient: ['#CC4055', '#DF718F', '#ECA1B7'] as const,
};

export const font = {
  regular: 'Manrope_400Regular',
  semibold: 'Manrope_600SemiBold',
};

export const type = {
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24, color: colors.text },
  label: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: colors.text },
  caption: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  title: { fontFamily: font.semibold, fontSize: 22, lineHeight: 28, color: colors.text },
  clock: { fontFamily: font.semibold, fontSize: 40, lineHeight: 46, color: colors.text },
};

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = { sm: 12, md: 16, pill: 999 };
export const touch = 48;
