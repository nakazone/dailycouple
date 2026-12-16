// Sessão, perfil e estado do vínculo. O servidor é a autoridade sobre o vínculo:
// ao voltar ao app, revalidamos e limpamos a visão compartilhada se ele terminou.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api, ApiError, type Profile, type SpaceStatus } from '../lib/api';
import { authApi, getToken, onTokenChange, setRequestLanguage } from '../lib/http';
import { clearSharedCache } from '../lib/outboxStore';
import { disablePush } from '../lib/push';
import { setAppLocale } from '../i18n';

type Ctx = {
  ready: boolean;
  /** Há uma sessão salva no aparelho (o servidor confirma a cada chamada). */
  session: { userId: string } | null;
  profile: Profile | null;
  space: SpaceStatus | null;
  refresh: () => Promise<void>;
  setProfile: (p: Profile) => void;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<{ userId: string } | null>(null);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [space, setSpace] = useState<SpaceStatus | null>(null);
  const lastSpaceId = useRef<string | null>(null);

  const setProfile = useCallback((p: Profile) => {
    setProfileState(p);
    setAppLocale(p.locale);
    setRequestLanguage(p.locale);
  }, []);

  const refresh = useCallback(async () => {
    if (!(await getToken())) {
      setSession(null);
      setProfileState(null);
      setSpace(null);
      return;
    }
    try {
      const p = await api.myProfile();
      // Sem perfil ainda: a sessão existe, mas não sabemos o id antes do cadastro.
      setSession({ userId: p?.id ?? '' });
      if (p) setProfile(p);
      else setProfileState(null);
      const s = p ? await api.mySpace() : { status: 'none' as const };
      const activeId = s.status === 'active' ? s.space_id : null;
      if (lastSpaceId.current && lastSpaceId.current !== activeId) await clearSharedCache();
      lastSpaceId.current = activeId;
      setSpace(s);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'not_authenticated') {
        setSession(null);
        setProfileState(null);
        setSpace(null);
      }
      // Offline: mantemos o que temos, mas as telas compartilhadas pedem permissão atual
      // ao buscar dados e mostram o erro em vez de cache antigo.
    }
  }, [setProfile]);

  useEffect(() => {
    refresh().finally(() => setReady(true));
    const unsub = onTokenChange(() => void refresh());
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void refresh();
    });
    return () => {
      unsub();
      appSub.remove();
    };
  }, [refresh]);

  const signOut = useCallback(async () => {
    await clearSharedCache();
    await disablePush().catch(() => {}); // este aparelho para de receber avisos desta conta
    await authApi.signOut();
    lastSpaceId.current = null;
    setSession(null);
    setProfileState(null);
    setSpace(null);
  }, []);

  const value = useMemo(
    () => ({ ready, session, profile, space, refresh, setProfile, signOut }),
    [ready, session, profile, space, refresh, setProfile, signOut],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const c = useContext(SessionContext);
  if (!c) throw new Error('useSession fora do SessionProvider');
  return c;
}

export function useActiveSpace() {
  const { space, profile } = useSession();
  if (space?.status !== 'active' || !profile) return null;
  return { spaceId: space.space_id, partner: space.partner, me: profile };
}
