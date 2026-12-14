// Navegação do espaço ativo: Hoje, Planos, Memórias (seção 3). Conta fica no cabeçalho.
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';
import Svg, { Path, Rect } from 'react-native-svg';
import { useSession } from '../../state/session';
import { colors, font } from '../../theme';

function Icon({ name, color }: { name: 'home' | 'calendar' | 'image'; color: string }) {
  return (
    <Svg width={26} height={26} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7}>
      {name === 'home' ? <Path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z" /> : null}
      {name === 'calendar' ? (
        <>
          <Rect x={4} y={5} width={16} height={15} rx={2} />
          <Path d="M4 10h16M9 3v4M15 3v4" />
        </>
      ) : null}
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
        tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 13 },
        tabBarStyle: { minHeight: 64 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.today'), tabBarIcon: ({ color }) => <Icon name="home" color={String(color)} /> }} />
      <Tabs.Screen name="plans" options={{ title: t('tabs.plans'), tabBarIcon: ({ color }) => <Icon name="calendar" color={String(color)} /> }} />
      <Tabs.Screen name="memories" options={{ title: t('tabs.memories'), tabBarIcon: ({ color }) => <Icon name="image" color={String(color)} /> }} />
    </Tabs>
  );
}
