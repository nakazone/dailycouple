// Topo das abas (referências de 17/12/2026): logo DailyCouple ou título à esquerda,
// avatar redondo à direita (abre a conta) e, opcionalmente, a data de hoje logo abaixo.
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, Text, View } from 'react-native';
import { colors, font, shadow, space, type } from '../theme';

const RATIO = 1200 / 5677;

export function Avatar({ name, size = 52, onPress }: { name: string; size?: number; onPress?: () => void }) {
  const { t } = useTranslation();
  const body = (
    <View
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.blush, borderWidth: 2, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
        shadow,
      ]}
    >
      <Text style={{ fontFamily: font.semibold, fontSize: size * 0.4, color: colors.primary }}>{name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('today.profile')} onPress={onPress} hitSlop={6}>
      {body}
    </Pressable>
  );
}

export function AppHeader({ me, title, date }: { me: string; title?: string; date?: string }) {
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
        <Avatar name={me} onPress={() => router.push('/account')} />
      </View>
      {date ? <Text style={[type.body, { color: colors.textMuted }]}>{date}</Text> : null}
    </View>
  );
}
