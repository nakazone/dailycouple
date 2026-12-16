// Entrar com Google pelo navegador do sistema (funciona no Expo Go e nos builds).
// 1. O app abre /oauth/google/start?redirect=<deep link do app>.
// 2. O Better Auth leva ao Google e volta para /api/auth/callback/google, que cria a sessão.
// 3. /oauth/finish lê a sessão do cookie, apaga os cookies do navegador e devolve o token
//    ao app pelo deep link. O endereço de volta fica num cookie preso a esta tentativa,
//    para que um link de terceiros não consiga mandar o token para outro lugar.
import { Hono } from 'hono';
import { deleteCookie, getCookie } from 'hono/cookie';
import type { Auth } from './auth.js';

const RETURN_COOKIE = 'dc_oauth_return';

/** Endereços de volta aceitos: o esquema do app, a versão web (/oauth) e, se ligado, o Expo Go. */
export function allowedReturn(url: string, allowExpoGo: boolean, webOrigins: string[] = []): boolean {
  if (url.length > 300 || /[\s<>"]/.test(url)) return false;
  if (url.startsWith('dailycouple://')) return true;
  if (webOrigins.some((o) => url === `${o}/oauth`)) return true;
  return allowExpoGo && /^exps?:\/\/[^/]+/.test(url);
}

function withParams(url: string, params: Record<string, string>) {
  const q = new URLSearchParams(params).toString();
  return url + (url.includes('?') ? '&' : '?') + q;
}

export function oauthRoutes(auth: Auth, opts: { google: boolean; allowExpoGo: boolean; secure: boolean; webOrigins?: string[] }) {
  const r = new Hono();

  r.get('/providers', (c) => c.json({ google: opts.google }));

  r.get('/google/start', async (c) => {
    const back = c.req.query('redirect') ?? '';
    if (!opts.google) return c.text('Login com Google não configurado.', 503);
    if (!allowedReturn(back, opts.allowExpoGo, opts.webOrigins)) return c.text('Endereço de retorno não permitido.', 400);
    const res = await auth.api.signInSocial({
      body: { provider: 'google', callbackURL: '/oauth/finish', errorCallbackURL: '/oauth/finish' },
      headers: c.req.raw.headers,
      asResponse: true,
    });
    const body = (await res.json().catch(() => null)) as { url?: string } | null;
    if (!res.ok || !body?.url) return c.text('Não foi possível iniciar o login com Google.', 502);
    const out = new Headers({ Location: body.url, 'Cache-Control': 'no-store' });
    for (const ck of res.headers.getSetCookie()) out.append('Set-Cookie', ck);
    out.append(
      'Set-Cookie',
      `${RETURN_COOKIE}=${encodeURIComponent(back)}; Path=/oauth; Max-Age=600; HttpOnly; SameSite=Lax${opts.secure ? '; Secure' : ''}`,
    );
    return new Response(null, { status: 302, headers: out });
  });

  r.get('/finish', async (c) => {
    const back = getCookie(c, RETURN_COOKIE);
    deleteCookie(c, RETURN_COOKIE, { path: '/oauth', secure: opts.secure });
    // Apaga a sessão do navegador: quem fica com ela é o app.
    for (const name of Object.keys(getCookie(c))) {
      if (name.includes('better-auth')) deleteCookie(c, name, { path: '/', secure: name.startsWith('__Secure-') || opts.secure });
    }
    c.header('Cache-Control', 'no-store');
    if (!back || !allowedReturn(back, opts.allowExpoGo, opts.webOrigins)) return c.text('Login expirado. Volte ao app e tente de novo.', 400);
    const error = c.req.query('error');
    const s = error ? null : await auth.api.getSession({ headers: c.req.raw.headers });
    if (!s) return c.redirect(withParams(back, { error: error ?? 'no_session' }));
    return c.redirect(withParams(back, { token: s.session.token }));
  });

  return r;
}
