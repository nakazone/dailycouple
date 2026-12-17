// S01 - Boas-vindas: marca, o que o app faz em três linhas e uma única ação.
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { HeartSymbol } from '../components/HeartSymbol';
import { Icon, type IconName } from '../components/Icon';
import { Button, Screen } from '../components/ui';
import { colors, radius, shadow, space, type } from '../theme';

const POINTS: { k: string; icon: IconName; tint: keyof typeof colors.tint }[] = [
  { k: 'clocks', icon: 'clock', tint: 'sky' },
  { k: 'dates', icon: 'calendarHeart', tint: 'rose' },
  { k: 'moments', icon: 'heart', tint: 'lilac' },
];

export default function Welcome() {
  const { t } = useTranslation();
  return (
    <Screen style={{ flexGrow: 1, justifyContent: 'center' }}>
      <View style={{ alignItems: 'center', gap: space.sm }}>
        <HeartSymbol size={140} />
        <BrandLogo width={280} />
        <Text style={[type.body, { textAlign: 'center', color: colors.textMuted }]}>{t('welcome.tagline')}</Text>
      </View>
      <View style={[{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, gap: space.md }, shadow]}>
        {POINTS.map((p) => (
          <View key={p.k} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: colors.tint[p.tint].bg, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={p.icon} size={20} color={colors.tint[p.tint].fg} />
            </View>
            <Text style={[type.body, { flex: 1, fontSize: 15, lineHeight: 21 }]}>{t(`welcome.points.${p.k}`)}</Text>
          </View>
        ))}
      </View>
      <View style={{ gap: space.sm }}>
        <Button label={t('welcome.start')} onPress={() => router.push('/sign-in')} />
        <Text style={[type.caption, { textAlign: 'center' }]}>{t('welcome.free')}</Text>
      </View>
    </Screen>
  );
}
