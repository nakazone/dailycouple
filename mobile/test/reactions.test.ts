import { describe, expect, it } from 'vitest';
import { ReactionSync, type SetReactionResult } from '../src/lib/reactions';

// Servidor falso com a mesma regra do set_reaction no banco.
function fakeServer() {
  const state = { active: false, version: 0 };
  const log: string[] = [];
  const send = async (_id: string, active: boolean, base: number): Promise<SetReactionResult> => {
    await new Promise((r) => setTimeout(r, Math.random() * 5));
    log.push(`${active}@${base}`);
    if (state.active === active) return { status: 'ok', ...state };
    if (state.version !== base) return { status: 'conflict', ...state };
    state.active = active;
    state.version++;
    return { status: 'ok', ...state };
  };
  return { state, send, log };
}

describe('reação (RF04, AC09)', () => {
  it('toques rápidos convergem para a última intenção, sem alternar por repetição', async () => {
    const srv = fakeServer();
    const sync = new ReactionSync(srv.send);
    sync.seed('m1', { active: false, version: 0 });
    const p = [sync.set('m1', true), sync.set('m1', false), sync.set('m1', true)];
    await Promise.all(p);
    expect(srv.state.active).toBe(true);
    expect(sync.visible('m1')).toBe(true);
  });

  it('versão desatualizada (outro aparelho mudou) reaplica só a intenção vigente', async () => {
    const srv = fakeServer();
    srv.state.active = true; srv.state.version = 3; // outro aparelho já ativou
    const sync = new ReactionSync(srv.send);
    sync.seed('m1', { active: false, version: 1 }); // leitura antiga
    await sync.set('m1', true);
    expect(srv.state).toEqual({ active: true, version: 3 }); // nada a fazer: já está como quero
    await sync.set('m1', false);
    expect(srv.state).toEqual({ active: false, version: 4 });
  });

  it('momento excluído ou vínculo encerrado: some a reação local', async () => {
    const sync = new ReactionSync(async () => ({ status: 'unavailable' }));
    await sync.set('m1', true);
    expect(sync.visible('m1')).toBe(false);
  });
});
