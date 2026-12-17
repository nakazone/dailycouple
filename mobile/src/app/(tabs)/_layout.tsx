// Navegação do espaço ativo: Hoje, Nosso espaço (com os encontros), Memórias. Conta fica no cabeçalho.
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';
import Svg, { Path, Rect } from 'react-native-svg';
import { useSession } from '../../state/session';
import { colors, font } from '../../theme';

function Icon({ name, color }: { name: 'home' | 'heart' | 'image'; color: string }) {
  return (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7}>
      {name === 'home' ? <Path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z" /> : null}
      {name === 'heart' ? <Path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" /> : null}
      {name === 'image' ? (
        <>
          <Rect x={4} y={4} width={16} height={16} rx={2} />
          <Path d="M4 16l5-5 4 4 3-3 4 4" />
        </>
      ) : null}
    </Svg>
  );
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const { space, ready } = useSession();
  if (ready && space?.status !== 'active') return <Redirect href="/" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 12 },
        tabBarStyle: { minHeight: 64, backgroundColor: colors.surface, borderTopColor: colors.divider },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.today'), tabBarIcon: ({ color }) => <Icon name="home" color={String(color)} /> }} />
      <Tabs.Screen name="space" options={{ title: t('tabs.space'), tabBarIcon: ({ color }) => <Icon name="heart" color={String(color)} /> }} />
      <Tabs.Screen name="memories" options={{ title: t('tabs.memories'), tabBarIcon: ({ color }) => <Icon name="image" color={String(color)} /> }} />
    </Tabs>
  );
}
