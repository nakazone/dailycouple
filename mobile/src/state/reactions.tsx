import { createContext, useContext, useMemo, useReducer, type ReactNode } from 'react';
import { api } from '../lib/api';
import { ReactionSync } from '../lib/reactions';

const ReactionsContext = createContext<ReactionSync | null>(null);

export function ReactionsProvider({ children }: { children: ReactNode }) {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const sync = useMemo(() => new ReactionSync(api.setReaction, () => rerender()), []);
  return <ReactionsContext.Provider value={sync}>{children}</ReactionsContext.Provider>;
}

export function useReactions() {
  const c = useContext(ReactionsContext);
  if (!c) throw new Error('useReactions fora do ReactionsProvider');
  return c;
}
