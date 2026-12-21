// Fila privada de envio de momentos (RF03, seção 7 regras 1-3). Puro e testável.
//
// Estados: draft -> queued -> uploading -> awaiting_confirmation -> published
//                                   \-> failed (recuperável; conteúdo preservado)
// Regras:
//  * A identidade (id) nasce no rascunho e nunca muda: retry não duplica.
//  * Ao entrar na fila, o item fica preso ao espaço (geração de vínculo) daquele momento.
//    Se o vínculo mudou, o item volta a rascunho privado, sem espaço: nunca é redirecionado.
//  * "published" só depois da confirmação do servidor, nunca só porque o upload terminou.

import type { Place } from './place';

export type OutboxState = 'draft' | 'queued' | 'uploading' | 'awaiting_confirmation' | 'published' | 'failed';

export type OutboxFailure = 'network' | 'conflict' | 'quota' | 'media_rejected' | 'unknown';

export type OutboxItem = {
  id: string;
  ownerId: string;
  spaceId: string | null;
  body: string;
  photo: { uri: string; mediaId: string; uploaded: boolean; gps?: Place | null } | null;
  /** Lugar escolhido por quem publica (opcional). */
  place?: Place | null;
  state: OutboxState;
  failure?: OutboxFailure;
  /** Motivo de ter voltado a rascunho (ex.: vínculo encerrado). */
  returnedToDraft?: 'bond_changed';
  updatedAt: number;
};

export type PublishResult =
  | { status: 'published'; duplicate?: boolean }
  | { status: 'deleted' }
  | { status: 'conflict' }
  | { status: 'bond_not_active' }
  | { status: 'media_missing' };

export type RegisterResult = { status: 'ok'; path: string } | { status: 'bond_not_active' } | { status: 'quota_reached' };

export interface OutboxDeps {
  registerMedia(mediaId: string, spaceId: string): Promise<RegisterResult>;
  upload(path: string, uri: string): Promise<void>;
  publish(id: string, spaceId: string, body: string, mediaId: string | null, place?: Place | null): Promise<PublishResult>;
  newId(): string;
  now(): number;
}

export class NetworkError extends Error {}

export function newDraft(ownerId: string, deps: Pick<OutboxDeps, 'newId' | 'now'>): OutboxItem {
  return { id: deps.newId(), ownerId, spaceId: null, body: '', photo: null, state: 'draft', updatedAt: deps.now() };
}

export function withPhoto(item: OutboxItem, uri: string, deps: Pick<OutboxDeps, 'newId' | 'now'>, gps: Place | null = null): OutboxItem {
  // Trocar a foto gera outra mídia; a identidade do momento continua a mesma enquanto não foi enviado.
  return { ...item, photo: { uri, mediaId: deps.newId(), uploaded: false, gps }, updatedAt: deps.now() };
}

export function canEdit(item: OutboxItem): boolean {
  return item.state === 'draft' || item.state === 'failed';
}

/**
 * Põe na fila, preso ao espaço atual. Um item que já foi tentado em outro espaço não
 * segue: volta a rascunho (com nova identidade) e a pessoa decide se publica de novo.
 */
export function enqueue(item: OutboxItem, spaceId: string, deps: Pick<OutboxDeps, 'newId' | 'now'>): OutboxItem {
  if (!canEdit(item)) return item;
  if (!item.body.trim() && !item.photo) throw new Error('empty_moment');
  if (item.spaceId && item.spaceId !== spaceId) return backToDraft(item, deps);
  return { ...item, spaceId, state: 'queued', failure: undefined, returnedToDraft: undefined, updatedAt: deps.now() };
}

/** Volta a rascunho privado. Nova identidade: a anterior pertence ao espaço antigo no servidor. */
export function backToDraft(item: OutboxItem, deps: Pick<OutboxDeps, 'newId' | 'now'>): OutboxItem {
  return {
    ...item,
    id: deps.newId(),
    photo: item.photo && { ...item.photo, mediaId: deps.newId(), uploaded: false },
    spaceId: null,
    state: 'draft',
    failure: undefined,
    returnedToDraft: 'bond_changed',
    updatedAt: deps.now(),
  };
}

/**
 * Processa um item da fila. `currentSpaceId` é o vínculo ativo agora (ou null).
 * `onStep` recebe os estados intermediários para a interface.
 * Retorna o item final, ou null se ele deve sair da fila (publicado e confirmado já é
 * retornado como "published"; "deleted" retorna null).
 */
export async function processItem(
  item: OutboxItem,
  currentSpaceId: string | null,
  deps: OutboxDeps,
  onStep: (i: OutboxItem) => void = () => {},
): Promise<OutboxItem | null> {
  if (item.state !== 'queued' && item.state !== 'failed') return item;
  if (!item.spaceId) return { ...item, state: 'draft', updatedAt: deps.now() };
  if (item.spaceId !== currentSpaceId) return backToDraft(item, deps);
  const spaceId = item.spaceId;
  let cur: OutboxItem = { ...item, failure: undefined };

  const fail = (failure: OutboxFailure): OutboxItem => ({ ...cur, state: 'failed', failure, updatedAt: deps.now() });
  const toDraft = (): OutboxItem => backToDraft(cur, deps);

  try {
    if (cur.photo && !cur.photo.uploaded) {
      cur = { ...cur, state: 'uploading', updatedAt: deps.now() };
      onStep(cur);
      const reg = await deps.registerMedia(cur.photo!.mediaId, spaceId);
      if (reg.status === 'bond_not_active') return toDraft();
      if (reg.status === 'quota_reached') return fail('quota');
      await deps.upload(reg.path, cur.photo!.uri);
      cur = { ...cur, photo: { ...cur.photo!, uploaded: true } };
    }

    cur = { ...cur, state: 'awaiting_confirmation', updatedAt: deps.now() };
    onStep(cur);
    const res = await deps.publish(cur.id, spaceId, cur.body, cur.photo?.mediaId ?? null, cur.place ?? null);
    switch (res.status) {
      case 'published':
        return { ...cur, state: 'published', updatedAt: deps.now() };
      case 'deleted':
        return null; // excluído pelo autor: não ressuscita
      case 'conflict':
        return fail('conflict');
      case 'bond_not_active':
        return toDraft();
      case 'media_missing':
        cur = { ...cur, photo: cur.photo && { ...cur.photo, uploaded: false } };
        return fail('network');
    }
  } catch (e) {
    if (e instanceof NetworkError) return fail('network');
    if (e instanceof Error && /media_invalid/.test(e.message)) return fail('media_rejected');
    return fail('unknown');
  }
}
