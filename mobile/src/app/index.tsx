// Decide para onde a pessoa vai conforme o estado no servidor.
import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useSession } from '../state/session';
import { colors } from '../theme';

export default function Index() {
  const { ready, session, profile, space } = useSession();
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (!session) return <Redirect href="/welcome" />;
  if (!profile) return <Redirect href="/profile-setup" />;
  if (space?.status === 'active') return <Redirect href="/(tabs)" />;
  return <Redirect href="/pairing/invite" />;
}
