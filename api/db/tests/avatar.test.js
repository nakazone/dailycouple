// Foto de perfil: mesmo fluxo de upload dos momentos; só a pessoa e o par leem.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a, naka, le, stranger, spaceId;
beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/New_York');
  stranger = await createUser(a, 'Outra', 'America/Chicago');
  spaceId = (await pair(naka, le)).spaceId;
});
afterAll(async () => {
  for (const c of [naka, le, stranger, a]) await c.end();
});

async function upload(user) {
  const id = uuid();
  const reg = await user.rpc('register_media', id, spaceId);
  return { id, path: reg.path };
}
const mark = (id) => a.query(`select public.dc_mark_media_uploaded($1, 1000, 'image/jpeg')`, [id]);

describe('foto de perfil', () => {
  it('só vale depois do upload conferido e aparece para o par', async () => {
    const m = await upload(naka);
    expect((await naka.rpc('set_avatar', m.id)).status).toBe('media_not_ready');
    await mark(m.id);
    expect(await naka.rpc('set_avatar', m.id)).toEqual({ status: 'ok', avatar_path: m.path });
    expect(await naka.rpc('set_avatar', m.id)).toEqual({ status: 'ok', avatar_path: m.path }); // idempotente
    expect(await le.rpc('dc_can_read_object', m.path)).toBe(true);
    expect(await naka.rpc('dc_can_read_object', m.path)).toBe(true);
    expect(await stranger.rpc('dc_can_read_object', m.path)).toBe(false);
    expect((await le.rpc('my_space')).partner.avatar_path).toBe(m.path);
    // Ninguém usa a foto de outra pessoa.
    await expect(le.rpc('set_avatar', m.id)).rejects.toThrow(/dc:not_found/);
  });

  it('trocar ou remover revoga a foto antiga', async () => {
    const old = (await le.rpc('my_space')).partner.avatar_path;
    const m = await upload(naka);
    await mark(m.id);
    await naka.rpc('set_avatar', m.id);
    expect(await le.rpc('dc_can_read_object', old)).toBe(false);
    expect(await le.rpc('dc_can_read_object', m.path)).toBe(true);
    expect((await naka.rpc('set_avatar', null)).status).toBe('ok');
    expect(await le.rpc('dc_can_read_object', m.path)).toBe(false);
    expect((await le.rpc('my_space')).partner.avatar_path).toBeNull();
  });
});
