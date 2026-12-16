// Avisos no app nativo: chegam com o build próprio (Expo Push). No Expo Go, ainda não.
export type PushSupport = 'ok' | 'unsupported' | 'needs_install' | 'denied';

export function pushSupport(): PushSupport {
  return 'unsupported';
}
export async function enablePush(): Promise<PushSupport | 'enabled' | 'error'> {
  return 'unsupported';
}
export async function disablePush(): Promise<void> {}
export function registerServiceWorker() {}
