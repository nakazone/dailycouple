// Entrar com Google pelo navegador do sistema; a API devolve o token pelo deep link.
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { ApiError, base, setToken } from './http';
import { parseOAuthReturn } from './oauthReturn';

WebBrowser.maybeCompleteAuthSession();

/** 'ok' = entrou; 'cancel' = a pessoa fechou o navegador. Erros viram ApiError. */
export async function signInWithGoogle(): Promise<'ok' | 'cancel'> {
  const back = Linking.createURL('oauth');
  const start = `${base}/oauth/google/start?redirect=${encodeURIComponent(back)}`;
  const res = await WebBrowser.openAuthSessionAsync(start, back);
  if (res.type !== 'success') return 'cancel';
  const out = parseOAuthReturn(res.url);
  if (!out) throw new ApiError('oauth_failed');
  if ('error' in out) {
    if (out.error === 'access_denied') return 'cancel';
    throw new ApiError(out.error);
  }
  await setToken(out.token);
  return 'ok';
}
