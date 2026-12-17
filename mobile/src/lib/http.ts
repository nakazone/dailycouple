// Cliente HTTP da API (Railway). Guarda o token de sessão no armazenamento seguro.
import { tokenStore } from './tokenStore';
import { NetworkError } from './outbox';

export class ApiError extends Error {
  constructor(public code: string, public httpStatus = 400) {
    super(code);
  }
}

const TOKEN_KEY = 'dc.session.token';
export const base = (process.env.EXPO_PUBLIC_API_URL ?? 'https://api.dailycouple.app').replace(/\/$/, '');


let token: string | null | undefined;
let lang = 'pt-BR';
const listeners = new Set<() => void>();

export function setRequestLanguage(l: string) {
  lang = l;
}

export async function getToken() {
  if (token === undefined) token = await tokenStore.get(TOKEN_KEY);
  return token;
}

export async function setToken(t: string | null) {
  token = t;
  if (t) await tokenStore.set(TOKEN_KEY, t);
  else await tokenStore.remove(TOKEN_KEY);
  listeners.forEach((l) => l());
}

export function onTokenChange(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export async function http<T>(
  path: string,
  opts: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<{ data: T; headers: Headers }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Accept-Language': lang };
  if (opts.auth !== false) {
    const t = await getToken();
    if (t) headers.Authorization = `Bearer ${t}`;
  }
  let res: Response;
  try {
    res = await fetch(base + path, {
      method: opts.method ?? 'POST',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch (e) {
    throw new NetworkError(String(e));
  }
  let text: string;
  try {
    text = await res.text();
  } catch (e) {
    throw new NetworkError(String(e));
  }
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Resposta que não é JSON (ex.: página de erro de um proxy).
    throw new ApiError('bad_response', res.status);
  }
  if (res.status === 401 && opts.auth !== false) {
    await setToken(null); // sessão vencida ou revogada
    throw new ApiError('not_authenticated', 401);
  }
  if (!res.ok) {
    const code = (data && (data.error ?? data.code)) || 'unknown';
    throw new ApiError(String(code).toLowerCase(), res.status);
  }
  return { data: data as T, headers: res.headers };
}

/** E-mail + código (Better Auth). */
export const authApi = {
  async sendCode(email: string) {
    await http('/api/auth/email-otp/send-verification-otp', { body: { email, type: 'sign-in' }, auth: false });
  },
  async verify(email: string, otp: string) {
    const { headers } = await http('/api/auth/sign-in/email-otp', { body: { email, otp }, auth: false });
    const t = headers.get('set-auth-token');
    if (!t) throw new ApiError('invalid_otp');
    await setToken(t);
  },
  /** Liga o botão do Google só se a API tiver as chaves. */
  async googleEnabled() {
    try {
      const { data } = await http<{ google: boolean }>('/oauth/providers', { method: 'GET', auth: false });
      return !!data?.google;
    } catch {
      return false;
    }
  },
  /** E-mail da conta desta sessão, para a pessoa ver com qual conta entrou. */
  async email(): Promise<string | null> {
    try {
      const { data } = await http<{ user?: { email?: string } } | null>('/api/auth/get-session', { method: 'GET' });
      return data?.user?.email ?? null;
    } catch {
      return null;
    }
  },
  async signOut() {
    try {
      await http('/api/auth/sign-out', { body: {} });
    } catch {
      // Sem rede: a sessão local some mesmo assim; o servidor expira a dele.
    }
    await setToken(null);
  },
};
