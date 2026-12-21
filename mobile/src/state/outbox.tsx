// Rascunhos e fila de envio da pessoa logada, persistidos no aparelho.
import * as Crypto from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { api } from '../lib/api';
import type { Place } from '../lib/place';
import { canEdit, enqueue, newDraft, processItem, withPhoto, type OutboxDeps, type OutboxItem } from '../lib/outbox';
import { loadOutbox, saveOutbox } from '../lib/outboxStore';
import { useSession } from './session';

const deps: OutboxDeps = {
  newId: () => Crypto.randomUUID(),
  now: () => Date.now(),
  registerMedia: api.registerMedia,
  upload: api.uploadPhoto,
  // O lugar vai logo depois da publicação; se falhar, o momento continua publicado sem lugar.
  publish: async (id, spaceId, body, mediaId, place) => {
    const r = await api.publishMoment(id, spaceId, body, mediaId);
    if (r.status === 'published' && place) await api.setMomentPlace(id, place).catch(() => undefined);
    return r;
  },
};

type Ctx = {
  items: OutboxItem[];
  /** Rascunho em edição (cria um se não houver). */
  currentDraft: () => OutboxItem;
  updateDraft: (id: string, patch: { body?: string; photoUri?: string | null; photoGps?: Place | null; place?: Place | null }) => void;
  publish: (id: string) => Promise<OutboxItem | null>;
  retryAll: () => Promise<void>;
  discard: (id: string) => void;
};

const OutboxContext = createContext<Ctx | null>(null);

export function OutboxProvider({ children }: { children: ReactNode }) {
  const { profile, space } = useSession();
  const ownerId = profile?.id ?? null; // rascunhos separados por conta
  const [items, setItems] = useState<OutboxItem[]>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const spaceId = space?.status === 'active' ? space.space_id : null;
  const spaceRef = useRef(spaceId);
  spaceRef.current = spaceId;

  useEffect(() => {
    setItems([]);
    if (ownerId) loadOutbox(ownerId).then(setItems);
  }, [ownerId]);

  const commit = useCallback(
    (next: OutboxItem[]) => {
      itemsRef.current = next;
      setItems(next);
      if (ownerId) void saveOutbox(ownerId, next);
    },
    [ownerId],
  );

  const replace = useCallback(
    (id: string, item: OutboxItem | null) => {
      const rest = itemsRef.current.filter((i) => i.id !== id);
      commit(item ? [...rest, item] : rest);
    },
    [commit],
  );

  const currentDraft = useCallback(() => {
    const existing = itemsRef.current.find((i) => canEdit(i));
    if (existing) return existing;
    const d = newDraft(ownerId!, deps);
    commit([...itemsRef.current, d]);
    return d;
  }, [commit, ownerId]);

  const updateDraft = useCallback(
    (id: string, patch: { body?: string; photoUri?: string | null; photoGps?: Place | null; place?: Place | null }) => {
      const cur = itemsRef.current.find((i) => i.id === id);
      if (!cur || !canEdit(cur)) return;
      let next: OutboxItem = { ...cur, updatedAt: Date.now() };
      if (patch.body !== undefined) next.body = patch.body;
      if (patch.photoUri === null) next.photo = null;
      else if (patch.photoUri) next = withPhoto(next, patch.photoUri, deps, patch.photoGps ?? null);
      if (patch.place !== undefined) next.place = patch.place;
      replace(id, next);
    },
    [replace],
  );

  const run = useCallback(
    async (item: OutboxItem) => {
      const out = await processItem(item, spaceRef.current, deps, (step) => replace(item.id, step));
      if (out && out.id !== item.id) {
        replace(item.id, null);
        replace(out.id, out);
      } else replace(item.id, out);
      return out;
    },
    [replace],
  );

  const publish = useCallback(
    async (id: string) => {
      const cur = itemsRef.current.find((i) => i.id === id);
      if (!cur || !spaceRef.current) return cur ?? null;
      const queued = enqueue(cur, spaceRef.current, deps);
      replace(id, queued);
      if (queued.id !== id) return queued; // voltou a rascunho (vínculo mudou)
      return run(queued);
    },
    [replace, run],
  );

  const retryAll = useCallback(async () => {
    for (const i of itemsRef.current.filter((x) => x.state === 'queued' || x.state === 'failed')) {
      if (i.failure === 'conflict' || i.failure === 'quota') continue;
      await run(i);
    }
  }, [run]);

  // Retoma a fila ao abrir o app e quando o vínculo muda.
  useEffect(() => {
    if (ownerId) void retryAll();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void retryAll());
    return () => sub.remove();
  }, [ownerId, spaceId, retryAll]);

  const discard = useCallback((id: string) => replace(id, null), [replace]);

  const value = useMemo(
    () => ({ items, currentDraft, updateDraft, publish, retryAll, discard }),
    [items, currentDraft, updateDraft, publish, retryAll, discard],
  );
  return <OutboxContext.Provider value={value}>{children}</OutboxContext.Provider>;
}

export function useOutbox() {
  const c = useContext(OutboxContext);
  if (!c) throw new Error('useOutbox fora do OutboxProvider');
  return c;
}
