// Celular: token da sessão no armazenamento seguro do sistema.
import * as SecureStore from 'expo-secure-store';

export const tokenStore = {
  get: (k: string) => SecureStore.getItemAsync(k),
  set: (k: string, v: string) => SecureStore.setItemAsync(k, v),
  remove: (k: string) => SecureStore.deleteItemAsync(k),
};
