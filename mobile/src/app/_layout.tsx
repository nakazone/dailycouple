import '../i18n';
import { Manrope_400Regular, Manrope_600SemiBold, useFonts } from '@expo-google-fonts/manrope';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OutboxProvider } from '../state/outbox';
import { ReactionsProvider } from '../state/reactions';
import { SessionProvider } from '../state/session';
import { colors, scheme } from '../theme';
import { registerServiceWorker } from '../lib/push';
import { useEffect } from 'react';
import { View } from 'react-native';
import { DesktopSidebar } from '../components/DesktopSidebar';
import { useLayout } from '../lib/layout';

export default function RootLayout() {
  const { desktop } = useLayout();
  const [fontsLoaded] = useFonts({ Manrope_400Regular, Manrope_600SemiBold, Fraunces_600SemiBold });
  useEffect(() => registerServiceWorker(), []);
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <OutboxProvider>
          <ReactionsProvider>
            <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
            <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.background }}>
              {desktop ? <DesktopSidebar /> : null}
              <View style={{ flex: 1 }}>
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
                  <Stack.Screen name="moment/new" options={{ presentation: desktop ? 'card' : 'modal' }} />
                </Stack>
              </View>
            </View>
          </ReactionsProvider>
        </OutboxProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
