// Navegação do espaço ativo (referências de 17/12/2026): Hoje, Agenda, Momentos e Nós.
// As rotas antigas (/space e /memories) continuam as mesmas para não quebrar links.
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '../../components/Icon';
import { useSession } from '../../state/session';
import { colors, font } from '../../theme';
import { useLayout } from '../../lib/layout';

const icon = (name: IconName) => ({ color, focused }: { color: unknown; focused: boolean }) => (
  <Icon name={name} size={26} color={String(color)} strokeWidth={focused ? 2.3 : 1.8} />
);

export default function TabsLayout() {
  const { t } = useTranslation();
  const { space, ready } = useSession();
  const { desktop } = useLayout();
  if (ready && space?.status !== 'active') return <Redirect href="/" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 12 },
        tabBarStyle: desktop ? { display: 'none' } : { minHeight: 68, paddingTop: 6, backgroundColor: colors.surface, borderTopColor: colors.divider },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.today'), tabBarIcon: icon('home') }} />
      <Tabs.Screen name="agenda" options={{ title: t('tabs.agenda'), tabBarIcon: icon('calendar') }} />
      <Tabs.Screen name="memories" options={{ title: t('tabs.memories'), tabBarIcon: icon('image') }} />
      <Tabs.Screen name="space" options={{ title: t('tabs.space'), tabBarIcon: icon('users') }} />
    </Tabs>
  );
}
