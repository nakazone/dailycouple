// Navegador: vai para o Google na mesma aba; a API volta para /oauth?token=... deste site.
import { base } from './http';

export async function signInWithGoogle(): Promise<'ok' | 'cancel'> {
  const back = `${window.location.origin}/oauth`;
  window.location.assign(`${base}/oauth/google/start?redirect=${encodeURIComponent(back)}`);
  return new Promise(() => {}); // a página vai ser trocada
}
