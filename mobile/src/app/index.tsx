// Decide para onde a pessoa vai conforme o estado no servidor.
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { takePendingInvite } from '../lib/pendingInvite';
import { ActivityIndicator, View } from 'react-native';
import { useSession } from '../state/session';
import { colors } from '../theme';

export default function Index() {
  const { ready, session, profile, space } = useSession();
  // undefined = ainda lendo; null = nenhum convite pendente.
  const [pending, setPending] = useState<string | null | undefined>(undefined);
  const needsInvite = ready && !!session && !!profile && space?.status !== 'active';
  useEffect(() => {
    if (needsInvite && pending === undefined) void takePendingInvite().then(setPending);
  }, [needsInvite, pending]);
  if (!ready || (needsInvite && pending === undefined)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (!session) return <Redirect href="/welcome" />;
  if (!profile) return <Redirect href="/profile-setup" />;
  if (space?.status === 'active') return <Redirect href="/(tabs)" />;
  if (pending) return <Redirect href={{ pathname: '/pairing/join', params: { t: pending } }} />;
  return <Redirect href="/pairing/invite" />;
}
