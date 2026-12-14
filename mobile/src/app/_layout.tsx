import '../i18n';
import { Manrope_400Regular, Manrope_600SemiBold, useFonts } from '@expo-google-fonts/manrope';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OutboxProvider } from '../state/outbox';
import { ReactionsProvider } from '../state/reactions';
import { SessionProvider } from '../state/session';
import { colors } from '../theme';

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Manrope_400Regular, Manrope_600SemiBold });
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <OutboxProvider>
          <ReactionsProvider>
            <StatusBar style="dark" />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
              <Stack.Screen name="moment/new" options={{ presentation: 'modal' }} />
            </Stack>
          </ReactionsProvider>
        </OutboxProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
