// Passagem do dia: momento agendado só aparece para o par na entrega.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a, naka, le, spaceId;
beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/New_York');
  ({ spaceId } = await pair(naka, le));
});
afterAll(async () => {
  await naka.end();
  await le.end();
  await a.end();
});

describe('passagem do dia', () => {
  it('não vaza antes; na entrega vira momento comum com aviso; cancelar impede', async () => {
    const id = uuid();
    const at = new Date(Date.now() + 3600e3).toISOString();
    await naka.rpc('schedule_moment', id, 'Bom dia, amor!', at);
    expect((await naka.rpc('schedule_moment', id, 'Bom dia, amor!', at)).duplicate).toBe(true);
    expect(await naka.rpc('list_scheduled_moments')).toHaveLength(1);
    expect(await le.rpc('list_scheduled_moments')).toEqual([]);
    expect(await le.rows('select * from public.list_moments(null, null)')).toEqual([]);
    await a.query(`update public.scheduled_moments set deliver_at = now() - interval '1 second' where id = $1`, [id]);
    expect((await a.query('select public.dc_deliver_scheduled_moments() n')).rows[0].n).toBe(1);
    const seen = await le.rows('select * from public.list_moments(null, null)');
    expect(seen.map((m) => m.id)).toEqual([id]);
    const n = (await a.query(`select * from public.notification_intents where category = 'moment' and object_id = $1`, [id])).rows;
    expect(n).toHaveLength(1);

    const c = uuid();
    await naka.rpc('schedule_moment', c, 'Outro', at);
    expect((await naka.rpc('cancel_scheduled_moment', c)).status).toBe('ok');
    await a.query(`update public.scheduled_moments set deliver_at = now() - interval '1 second' where id = $1`, [c]);
    expect((await a.query('select public.dc_deliver_scheduled_moments() n')).rows[0].n).toBe(0);
  });

  it('valida prazo e cancela se o vínculo acabou', async () => {
    await expect(naka.rpc('schedule_moment', uuid(), 'x', new Date(Date.now() + 9 * 86400e3).toISOString())).rejects.toThrow(/too_far/);
    await expect(naka.rpc('schedule_moment', uuid(), 'x', new Date(Date.now() - 3600e3).toISOString())).rejects.toThrow(/in_past/);
    const id = uuid();
    await naka.rpc('schedule_moment', id, 'Depois', new Date(Date.now() + 3600e3).toISOString());
    await naka.rpc('end_space', spaceId);
    await a.query(`update public.scheduled_moments set deliver_at = now() - interval '1 second' where id = $1`, [id]);
    await a.query('select public.dc_deliver_scheduled_moments()');
    expect((await a.query('select state from public.scheduled_moments where id = $1', [id])).rows[0].state).toBe('cancelled');
  });
});
