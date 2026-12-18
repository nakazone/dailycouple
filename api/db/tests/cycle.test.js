// Meu ciclo (privado por padrão, compartilhado só por escolha e até um horário) e Minhas compras.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a, naka, le;
beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/New_York');
  await pair(naka, le);
});
afterAll(async () => {
  for (const c of [naka, le, a]) await c.end();
});
const day = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);

describe('meu ciclo', () => {
  it('fica só com a pessoa até ela compartilhar', async () => {
    const id = uuid();
    expect((await le.rpc('save_cycle_entry', id, day(-1), null)).status).toBe('ok');
    expect((await le.rpc('my_cycle')).entries).toHaveLength(1);
    expect((await naka.rpc('my_cycle')).partner).toBeNull();
    await le.rpc('set_care_sharing', true, null);
    const seen = (await naka.rpc('my_cycle')).partner;
    expect(seen.starts_on).toBe(day(-1));
    expect(Object.keys(seen).sort()).toEqual(['ends_on', 'share_until', 'starts_on']);
    // Prazo vencido esconde de novo.
    await a.query(`update public.care_sharing set share_until = now() - interval '1 minute'`);
    expect((await naka.rpc('my_cycle')).partner).toBeNull();
    await le.rpc('set_care_sharing', false, null);
    expect((await naka.rpc('my_cycle')).partner).toBeNull();
  });

  it('valida datas e não deixa mexer no registro de outra pessoa', async () => {
    await expect(le.rpc('save_cycle_entry', uuid(), day(5), null)).rejects.toThrow(/invalid_dates/);
    await expect(le.rpc('save_cycle_entry', uuid(), day(-3), day(-5))).rejects.toThrow(/invalid_dates/);
    const id = (await le.rpc('my_cycle')).entries[0].id;
    await expect(naka.rpc('save_cycle_entry', id, day(-2), null)).rejects.toThrow(/not_found/);
    await naka.rpc('delete_cycle_entry', id);
    expect((await le.rpc('my_cycle')).entries).toHaveLength(1);
  });
});

describe('minhas compras', () => {
  it('compartilhada aparece para o par; privada não', async () => {
    await naka.rpc('save_purchase', uuid(), 'shared', 'Flores para a Lê', 'Floricultura', 'https://example.com/p', 'ordered');
    await naka.rpc('save_purchase', uuid(), 'private', 'Surpresa', null, null, 'planned');
    expect(await naka.rpc('list_purchases')).toHaveLength(2);
    const seen = await le.rpc('list_purchases');
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ title: 'Flores para a Lê', mine: false, status: 'ordered' });
    await expect(naka.rpc('save_purchase', uuid(), 'shared', 'x', null, 'http://inseguro', 'planned')).rejects.toThrow(/invalid_link/);
  });
});
