// Mapa dos momentos: lugar opcional, só de quem publicou, arredondado, só no vínculo.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a, naka, le, stranger, spaceId;
beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/Sao_Paulo');
  stranger = await createUser(a, 'Outra', 'America/Chicago');
  spaceId = (await pair(naka, le)).spaceId;
});
afterAll(async () => {
  for (const c of [naka, le, stranger, a]) await c.end();
});

const map = (u) => u.rows('select * from public.moment_places_map(300)');

describe('lugar dos momentos', () => {
  it('quem publicou define, o ponto é arredondado e o par vê no mapa', async () => {
    const id = uuid();
    await naka.rpc('publish_moment', id, spaceId, 'Pôr do sol no Arpoador', null);
    const r = await naka.rpc('set_moment_place', id, -22.988765, -43.193412, '  Arpoador ');
    expect(r.status).toBe('ok');
    expect(Number(r.place.lat)).toBe(-22.989);
    expect(Number(r.place.lng)).toBe(-43.193);
    expect(r.place.label).toBe('Arpoador');
    const rows = await map(le);
    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe('Arpoador');
    expect(Number((await le.rpc('moment_place', id)).lat)).toBe(-22.989);
    expect(await map(stranger)).toHaveLength(0);
    expect(await stranger.rpc('moment_place', id)).toBeNull();
  });

  it('o par e estranhos não mudam o lugar; valores inválidos são recusados', async () => {
    const id = uuid();
    await naka.rpc('publish_moment', id, spaceId, 'Café', null);
    await expect(le.rpc('set_moment_place', id, 1, 1, null)).rejects.toThrow(/not_found/);
    await expect(stranger.rpc('set_moment_place', id, 1, 1, null)).rejects.toThrow(/not_found/);
    await expect(naka.rpc('set_moment_place', id, 91, 1, null)).rejects.toThrow(/invalid_place/);
    await expect(naka.rpc('set_moment_place', id, 1, 1, 'x'.repeat(61))).rejects.toThrow(/invalid_place/);
  });

  it('tirar o lugar e apagar o momento somem do mapa', async () => {
    const id = uuid();
    await le.rpc('publish_moment', id, spaceId, 'Museu', null);
    await le.rpc('set_moment_place', id, 40.7794, -73.9632, null);
    expect((await map(naka)).some((m) => m.id === id)).toBe(true);
    await le.rpc('set_moment_place', id, null, null, null);
    expect((await map(naka)).some((m) => m.id === id)).toBe(false);
    await le.rpc('set_moment_place', id, 40.7794, -73.9632, 'Met');
    await le.rpc('delete_moment', id);
    expect((await map(naka)).some((m) => m.id === id)).toBe(false);
    expect((await a.query('select count(*)::int n from public.moment_places where moment_id = $1', [id])).rows[0].n).toBe(0);
  });
});
