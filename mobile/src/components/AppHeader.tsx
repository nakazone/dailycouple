// Topo das abas (referências de 17/12/2026): logo DailyCouple ou título à esquerda,
// e, opcionalmente, a data de hoje logo abaixo. Sem avatar: a Conta fica na barra inferior
// (Naka, 21/12/2026).
import type { ReactNode } from 'react';
import { Image, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { colors, space, type } from '../theme';
import { useLayout } from '../lib/layout';

const RATIO = 1200 / 5677;

export function AppHeader({ title, date, desktopTitle, brand }: { me?: string; title?: string; date?: string; desktopTitle?: string; noAvatar?: boolean; brand?: ReactNode }) {
  const { desktop } = useLayout();
  // No computador o logo já está no menu lateral; o topo mostra o nome da tela.
  if (desktop && !title) title = desktopTitle;
  const hideLogo = desktop && !title;
  const w = useWindowDimensions().width;
  const narrow = w < 340;
  const logoW = Math.min(210, w - 120);
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}>
          {title ? (
            <Text accessibilityRole="header" style={[type.title, narrow ? { fontSize: 22, lineHeight: 28 } : { fontSize: 30, lineHeight: 36 }]}>{title}</Text>
          ) : hideLogo ? null : brand ? (
            brand
          ) : (
            <Image
              source={require('../../assets/brand/brand-logo.png')}
              style={{ width: logoW, height: logoW * RATIO }}
              resizeMode="contain"
              accessible
              accessibilityRole="header"
              accessibilityLabel="DailyCouple"
            />
          )}
        </View>
      </View>
      {date ? <Text style={[type.body, { color: colors.textMuted }]}>{date}</Text> : null}
    </View>
  );
}
