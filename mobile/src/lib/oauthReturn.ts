// Lê o deep link de volta do login com Google: ?token=... ou ?error=...
export type OAuthReturn = { token: string } | { error: string };

export function parseOAuthReturn(url: string): OAuthReturn | null {
  const q = url.indexOf('?');
  if (q < 0) return null;
  const params = new URLSearchParams(url.slice(q + 1).split('#')[0]);
  const token = params.get('token');
  if (token && /^[A-Za-z0-9._%-]{16,512}$/.test(token)) return { token };
  const error = params.get('error');
  return error ? { error } : null;
}
