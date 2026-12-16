// S01 - Boas-vindas
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { BrandLogo } from '../components/BrandLogo';
import { HeartSymbol } from '../components/HeartSymbol';
import { Button, Screen } from '../components/ui';
import { colors, space, type } from '../theme';

export default function Welcome() {
  const { t } = useTranslation();
  return (
    <Screen scroll={false} style={{ justifyContent: 'center' }}>
      <View style={{ alignItems: 'center', gap: space.md, flex: 1, justifyContent: 'center' }}>
        <HeartSymbol size={180} />
        <BrandLogo width={300} />
        <Text style={[type.body, { textAlign: 'center', color: colors.textMuted }]}>{t('welcome.tagline')}</Text>
      </View>
      <Button label={t('welcome.start')} onPress={() => router.push('/sign-in')} />
    </Screen>
  );
}
