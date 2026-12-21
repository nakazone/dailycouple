import { describe, expect, it } from 'vitest';
import {
  enqueue, newDraft, NetworkError, processItem, withPhoto,
  type OutboxDeps, type PublishResult,
} from '../src/lib/outbox';

function fakeDeps(over: Partial<OutboxDeps> = {}) {
  let n = 0;
  const calls: string[] = [];
  const deps: OutboxDeps = {
    newId: () => `id-${++n}`,
    now: () => 1,
    registerMedia: async (m, s) => { calls.push(`register:${m}`); return { status: 'ok', path: `${s}/u/${m}` }; },
    upload: async (p) => { calls.push(`upload:${p}`); },
    publish: async (id) => { calls.push(`publish:${id}`); return { status: 'published' }; },
    ...over,
  };
  return { deps, calls };
}

describe('fila de envio (RF03, AC05-AC10)', () => {
  it('rascunho antes do vínculo fica privado até a pessoa publicar (AC05)', () => {
    const { deps } = fakeDeps();
    const d = { ...newDraft('naka', deps), body: 'oi' };
    expect(d.state).toBe('draft');
    expect(d.spaceId).toBeNull();
  });

  it('publicado só após confirmação do servidor; passos intermediários visíveis', async () => {
    const { deps, calls } = fakeDeps();
    let d = withPhoto({ ...newDraft('naka', deps), body: 'caneca' }, 'file://a.jpg', deps);
    d = enqueue(d, 'S1', deps);
    const steps: string[] = [];
    const out = await processItem(d, 'S1', deps, (i) => steps.push(i.state));
    expect(steps).toEqual(['uploading', 'awaiting_confirmation']);
    expect(out?.state).toBe('published');
    expect(calls).toEqual(['register:id-2', 'upload:S1/u/id-2', 'publish:id-1']);
  });

  it('falha de rede preserva conteúdo e identidade; retry não refaz upload (AC06/AC07)', async () => {
    let attempt = 0;
    const { deps, calls } = fakeDeps({
      publish: async (id): Promise<PublishResult> => {
        calls.push(`publish:${id}`);
        if (attempt++ === 0) throw new NetworkError('offline');
        return { status: 'published', duplicate: true };
      },
    });
    let d = enqueue(withPhoto({ ...newDraft('naka', deps), body: 'texto' }, 'file://a.jpg', deps), 'S1', deps);
    const failed = await processItem(d, 'S1', deps);
    expect(failed).toMatchObject({ state: 'failed', failure: 'network', body: 'texto', id: d.id });
    expect(failed?.photo?.uploaded).toBe(true);
    const ok = await processItem(failed!, 'S1', deps);
    expect(ok?.state).toBe('published');
    expect(calls.filter((c) => c.startsWith('upload'))).toHaveLength(1);
    expect(calls.filter((c) => c.startsWith('publish'))).toEqual([`publish:${d.id}`, `publish:${d.id}`]);
  });

  it('retry de algo já excluído sai da fila sem recriar (AC08)', async () => {
    const { deps } = fakeDeps({ publish: async () => ({ status: 'deleted' }) });
    const d = enqueue({ ...newDraft('naka', deps), body: 'x' }, 'S1', deps);
    expect(await processItem(d, 'S1', deps)).toBeNull();
  });

  it('fila antiga não vai para nova parceria: volta a rascunho sem espaço (AC10)', async () => {
    const { deps, calls } = fakeDeps();
    const d = enqueue({ ...newDraft('naka', deps), body: 'para o antigo' }, 'S1', deps);
    const out = await processItem(d, 'S2', deps);
    expect(out).toMatchObject({ state: 'draft', spaceId: null, returnedToDraft: 'bond_changed', body: 'para o antigo' });
    expect(out!.id).not.toBe(d.id);
    expect(calls).toHaveLength(0);
  });

  it('vínculo encerrado no servidor durante o envio também volta a rascunho', async () => {
    const { deps } = fakeDeps({ publish: async () => ({ status: 'bond_not_active' }) });
    const d = enqueue({ ...newDraft('naka', deps), body: 'x' }, 'S1', deps);
    expect((await processItem(d, 'S1', deps))?.state).toBe('draft');
  });

  it('cota atingida é falha explicada, conteúdo fica (AC25)', async () => {
    const { deps } = fakeDeps({ registerMedia: async () => ({ status: 'quota_reached' }) });
    const d = enqueue(withPhoto({ ...newDraft('naka', deps), body: 'x' }, 'f', deps), 'S1', deps);
    expect(await processItem(d, 'S1', deps)).toMatchObject({ state: 'failed', failure: 'quota', body: 'x' });
  });

  it('não enfileira momento vazio', () => {
    const { deps } = fakeDeps();
    expect(() => enqueue(newDraft('naka', deps), 'S1', deps)).toThrow('empty_moment');
  });
});

describe('lugar do momento', () => {
  it('o lugar escolhido segue junto com a publicação; sem escolha vai nulo', async () => {
    const seen: unknown[] = [];
    const { deps } = fakeDeps({ publish: async (_id, _s, _b, _m, place) => { seen.push(place); return { status: 'published' }; } });
    const a = enqueue({ ...newDraft('naka', deps), body: 'praia', place: { lat: -22.989, lng: -43.193, label: 'Arpoador' } }, 'S1', deps);
    await processItem(a, 'S1', deps);
    const b = enqueue({ ...newDraft('naka', deps), body: 'sem lugar' }, 'S1', deps);
    await processItem(b, 'S1', deps);
    expect(seen).toEqual([{ lat: -22.989, lng: -43.193, label: 'Arpoador' }, null]);
  });
  it('a foto guarda o GPS só como sugestão', () => {
    const { deps } = fakeDeps();
    const d = withPhoto(newDraft('naka', deps), 'file://a.jpg', deps, { lat: 1, lng: 2 });
    expect(d.photo?.gps).toEqual({ lat: 1, lng: 2 });
    expect(d.place).toBeUndefined();
  });
});
