// Navegação do espaço ativo. 21/12/2026 (Naka): barra flutuante de vidro com Hoje,
// Momentos (linha do tempo), Mapa, Nós e Conta. A Agenda continua em /agenda (entra por Nós
// e pelo Hoje), fora da barra. No computador a barra some e vale o menu lateral.
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassTabBar } from '../../components/GlassBar';
import { Icon, type IconName } from '../../components/Icon';
import { useLayout } from '../../lib/layout';
import { TabInset } from '../../lib/tabInset';
import { useSession } from '../../state/session';
import { colors } from '../../theme';

const icon = (name: IconName) => ({ color, focused }: { color: unknown; focused: boolean }) => (
  <Icon name={name} size={24} color={String(color)} strokeWidth={focused ? 2.4 : 1.8} />
);

const BAR_H = 60;

export default function TabsLayout() {
  const { t } = useTranslation();
  const { space, ready } = useSession();
  const { desktop } = useLayout();
  const insets = useSafeAreaInsets();
  if (ready && space?.status !== 'active') return <Redirect href="/" />;
  const bottom = Math.max(insets.bottom, 10) + 6;
  return (
    <TabInset.Provider value={desktop ? 0 : BAR_H + bottom + 16}>
      <Tabs
        tabBar={(props) => (desktop ? null : <GlassTabBar {...props} bottom={bottom} height={BAR_H} />)}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen name="index" options={{ title: t('tabs.today'), tabBarIcon: icon('home') }} />
        <Tabs.Screen name="memories" options={{ title: t('tabs.memories'), tabBarIcon: icon('image') }} />
        <Tabs.Screen name="map" options={{ title: t('tabs.map'), tabBarIcon: icon('pin') }} />
        <Tabs.Screen name="space" options={{ title: t('tabs.space'), tabBarIcon: icon('users') }} />
        <Tabs.Screen name="me" options={{ title: t('tabs.account'), tabBarIcon: icon('user') }} />
        <Tabs.Screen name="agenda" options={{ href: null, title: t('tabs.agenda') }} />
      </Tabs>
    </TabInset.Provider>
  );
}
