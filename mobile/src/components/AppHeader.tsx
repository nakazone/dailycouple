// Topo das abas (referências de 17/12/2026): logo DailyCouple ou título à esquerda,
// avatar redondo à direita (abre a conta) e, opcionalmente, a data de hoje logo abaixo.
import { router } from 'expo-router';
import { Image, Pressable, Text, View } from 'react-native';
import { useSession } from '../state/session';
import { colors, space, type } from '../theme';
import { Avatar } from './Avatar';

const RATIO = 1200 / 5677;

export function AppHeader({ me, title, date }: { me: string; title?: string; date?: string }) {
  const { profile } = useSession();
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1 }}>
          {title ? (
            <Text accessibilityRole="header" style={[type.title, { fontSize: 30, lineHeight: 36 }]}>{title}</Text>
          ) : (
            <Image
              source={require('../../assets/brand/brand-logo.png')}
              style={{ width: 210, height: 210 * RATIO }}
              resizeMode="contain"
              accessible
              accessibilityRole="header"
              accessibilityLabel="DailyCouple"
            />
          )}
        </View>
        <Avatar name={me} path={profile?.avatar_path} onPress={() => router.push('/account')} />
      </View>
      {date ? <Text style={[type.body, { color: colors.textMuted }]}>{date}</Text> : null}
    </View>
  );
}
