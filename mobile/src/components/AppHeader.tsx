// Topo das abas (referências de 17/12/2026): logo DailyCouple ou título à esquerda,
// avatar redondo à direita (abre a conta) e, opcionalmente, a data de hoje logo abaixo.
import { router } from 'expo-router';
import { Image, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { useSession } from '../state/session';
import { colors, space, type } from '../theme';
import { Avatar } from './Avatar';
import { useLayout } from '../lib/layout';

const RATIO = 1200 / 5677;

export function AppHeader({ me, title, date, desktopTitle, noAvatar }: { me: string; title?: string; date?: string; desktopTitle?: string; noAvatar?: boolean }) {
  const { profile } = useSession();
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
          ) : hideLogo ? null : (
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
        {noAvatar ? null : <Avatar name={me} path={profile?.avatar_path} onPress={() => router.navigate('/me')} />}
      </View>
      {date ? <Text style={[type.body, { color: colors.textMuted }]}>{date}</Text> : null}
    </View>
  );
}
