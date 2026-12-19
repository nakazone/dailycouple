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

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Manrope_400Regular, Manrope_600SemiBold, Fraunces_600SemiBold });
  useEffect(() => registerServiceWorker(), []);
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <OutboxProvider>
          <ReactionsProvider>
            <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
              <Stack.Screen name="moment/new" options={{ presentation: 'modal' }} />
            </Stack>
          </ReactionsProvider>
        </OutboxProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
