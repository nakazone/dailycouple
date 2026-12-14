// Persistência local da fila e dos rascunhos, separada por conta (RF09: outra conta
// no mesmo aparelho não recebe rascunhos). Rascunhos não sincronizam entre aparelhos.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { OutboxItem } from './outbox';

const key = (ownerId: string) => `dc.outbox.v1.${ownerId}`;

export async function loadOutbox(ownerId: string): Promise<OutboxItem[]> {
  const raw = await AsyncStorage.getItem(key(ownerId));
  if (!raw) return [];
  try {
    return (JSON.parse(raw) as OutboxItem[]).filter((i) => i.ownerId === ownerId);
  } catch {
    return [];
  }
}

export async function saveOutbox(ownerId: string, items: OutboxItem[]) {
  await AsyncStorage.setItem(key(ownerId), JSON.stringify(items.filter((i) => i.state !== 'published')));
}

/** Cache compartilhado (mural etc.). Limpo ao sair da sessão ou quando o vínculo acaba. */
export async function clearSharedCache() {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('dc.shared.'));
  await AsyncStorage.multiRemove(keys);
}
