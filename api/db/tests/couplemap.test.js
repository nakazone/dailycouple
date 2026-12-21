// Capa do casal: cidade de cada um no mapa (aproximada, só o par vê) e enquadramento da foto.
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

describe('cidade no mapa', () => {
  it('é arredondada, o par vê e dá para apagar', async () => {
    const r = await naka.rpc('set_home_place', 37.774929, -122.419416);
    expect(r.status).toBe('ok');
    expect(Number(r.home.lat)).toBe(37.8);
    expect(Number(r.home.lng)).toBe(-122.4);
    const p = (await le.rpc('my_space')).partner;
    expect(Number(p.home_lat)).toBe(37.8);
    expect(Number(p.home_lng)).toBe(-122.4);
    expect((await stranger.rpc('my_space')).status).toBe('none');
    await naka.rpc('set_home_place', null, null);
    expect((await le.rpc('my_space')).partner.home_lat).toBeNull();
  });

  it('recusa ponto inválido', async () => {
    await expect(naka.rpc('set_home_place', 95, 10)).rejects.toThrow(/invalid_place/);
    await expect(naka.rpc('set_home_place', 10, 190)).rejects.toThrow(/invalid_place/);
  });

  it('entra na cópia dos dados de quem marcou', async () => {
    await le.rpc('set_home_place', -23.55, -46.63);
    const d = (await a.query('select public.dc_export_data($1) as d', [le.id])).rows[0].d;
    expect([Number(d.home_place.lat), Number(d.home_place.lng)]).toEqual([-23.6, -46.6]);
  });
});

describe('enquadramento da capa', () => {
  it('qualquer um dos dois ajusta; o valor fica entre 0 e 1; foto nova volta ao centro', async () => {
    expect(await le.rpc('set_cover_focus', 0.2, 1.7)).toEqual({ status: 'ok', x: 0.2, y: 1 });
    const f = (await naka.rpc('my_space')).cover_focus;
    expect([Number(f.x), Number(f.y)]).toEqual([0.2, 1]);
    const id = uuid();
    await naka.rpc('register_media', id, spaceId);
    await a.query(`select public.dc_mark_media_uploaded($1, 1000, 'image/jpeg')`, [id]);
    await naka.rpc('set_cover', id);
    const g = (await le.rpc('my_space')).cover_focus;
    expect([Number(g.x), Number(g.y)]).toEqual([0.5, 0.5]);
    expect((await stranger.rpc('set_cover_focus', 0.1, 0.1)).status).toBe('bond_not_active');
  });
});
