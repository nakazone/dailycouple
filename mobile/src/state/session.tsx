// Sessão, perfil e estado do vínculo. O servidor é a autoridade sobre o vínculo:
// ao voltar ao app, revalidamos e limpamos a visão compartilhada se ele terminou.
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api, type Profile, type SpaceStatus } from '../lib/api';
import { supabase } from '../lib/supabase';
import { clearSharedCache } from '../lib/outboxStore';
import { setAppLocale } from '../i18n';

type Ctx = {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  space: SpaceStatus | null;
  refresh: () => Promise<void>;
  setProfile: (p: Profile) => void;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [space, setSpace] = useState<SpaceStatus | null>(null);
  const lastSpaceId = useRef<string | null>(null);

  const setProfile = useCallback((p: Profile) => {
    setProfileState(p);
    setAppLocale(p.locale);
  }, []);

  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    setSession(data.session);
    if (!data.session) {
      setProfileState(null);
      setSpace(null);
      return;
    }
    try {
      const p = await api.myProfile();
      if (p) setProfile(p);
      else setProfileState(null);
      const s = p ? await api.mySpace() : { status: 'none' as const };
      const activeId = s.status === 'active' ? s.space_id : null;
      if (lastSpaceId.current && lastSpaceId.current !== activeId) await clearSharedCache();
      lastSpaceId.current = activeId;
      setSpace(s);
    } catch {
      // Offline: mantemos o que temos, mas as telas compartilhadas pedem permissão atual
      // ao buscar dados e mostram o erro em vez de cache antigo.
    }
  }, [setProfile]);

  useEffect(() => {
    refresh().finally(() => setReady(true));
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      void refresh();
    });
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void refresh();
    });
    return () => {
      sub.subscription.unsubscribe();
      appSub.remove();
    };
  }, [refresh]);

  const signOut = useCallback(async () => {
    await clearSharedCache();
    await supabase.auth.signOut();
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
