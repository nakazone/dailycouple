// Convite aberto antes de entrar na conta: guardamos o token para retomar depois do cadastro.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'dc.pendingInvite.v1';
const TTL = 48 * 3600 * 1000;

export async function savePendingInvite(token: string) {
  await AsyncStorage.setItem(KEY, JSON.stringify({ token, at: Date.now() }));
}

export async function takePendingInvite(): Promise<string | null> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return null;
  await AsyncStorage.removeItem(KEY);
  try {
    const v = JSON.parse(raw) as { token: string; at: number };
    return Date.now() - v.at < TTL && /^[A-Za-z0-9_-]{6,128}$/.test(v.token) ? v.token : null;
  } catch {
    return null;
  }
}
