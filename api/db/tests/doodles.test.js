// Bilhete desenhado: traços validados, aviso genérico, limite e resumo para o Hoje.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a, naka, le, stranger;
beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/New_York');
  stranger = await createUser(a, 'Outra', 'America/Chicago');
  await pair(naka, le);
});
afterAll(async () => {
  for (const c of [naka, le, stranger, a]) await c.end();
});

const heart = [{ c: 0, w: 2, p: [500, 300, 300, 150, 150, 400, 500, 800, 850, 400, 700, 150, 500, 300] }];

describe('bilhete desenhado', () => {
  it('chega ao par com aviso genérico e aparece no resumo dos dois', async () => {
    const id = uuid();
    expect(await naka.rpc('send_doodle', id, JSON.stringify(heart), '  Saudade  ')).toEqual({ status: 'ok' });
    expect(await naka.rpc('send_doodle', id, JSON.stringify(heart), null)).toEqual({ status: 'ok' });
    expect(await naka.rpc('send_doodle', uuid(), JSON.stringify(heart), null)).toEqual({ status: 'too_soon' });
    await expect(le.rpc('send_doodle', id, JSON.stringify(heart), null)).rejects.toThrow(/dc:id_conflict/);
    const s = await le.rpc('doodle_summary');
    expect(s.mine).toBeNull();
    expect(s.partner).toMatchObject({ id, mine: false, caption: 'Saudade', strokes: heart });
    expect((await naka.rpc('doodle_summary')).mine.id).toBe(id);
    const n = (await a.query(`select recipient_id from public.notification_intents where category = 'doodle'`)).rows;
    expect(n).toHaveLength(1);
    await a.query('update public.profiles set quiet_from = 0, quiet_to = 0');
    const claimed = (await a.query('select category from public.dc_claim_notifications(50)')).rows.map((r) => r.category);
    expect(claimed).toContain('doodle');
  });

  it('recusa traços fora do formato e quem não tem par', async () => {
    const bad = [
      [],
      [{ c: 9, w: 1, p: [1, 2] }],
      [{ c: 0, w: 1, p: [1, 2, 3] }],
      [{ c: 0, w: 1, p: [1, 2000] }],
      [{ c: 0, w: 1, p: [1.5, 2] }],
      [{ c: 0, w: 1, p: [1, 2], x: 'oi' }],
      [{ c: 0, w: 1, p: Array(8002).fill(1) }],
      { c: 0 },
    ];
    for (const b of bad) await expect(le.rpc('send_doodle', uuid(), JSON.stringify(b), null)).rejects.toThrow(/dc:invalid_doodle/);
    await expect(le.rpc('send_doodle', uuid(), JSON.stringify(heart), 'x'.repeat(81))).rejects.toThrow(/dc:text_too_long/);
    expect((await stranger.rpc('send_doodle', uuid(), JSON.stringify(heart), null)).status).toBe('bond_not_active');
    expect(await stranger.rpc('doodle_summary')).toEqual({ partner: null, mine: null });
  });

  it('some do resumo depois de 48 h', async () => {
    await a.query(`update public.doodles set created_at = now() - interval '49 hours'`);
    expect((await le.rpc('doodle_summary')).partner).toBeNull();
  });
});

describe('figurinhas no bilhete', () => {
  it('manda só a figurinha, ou com desenho; recusa figurinha fora da lista', async () => {
    await a.query(`update public.doodles set created_at = now() - interval '3 days'`);
    const id = uuid();
    expect(await le.rpc('send_doodle', id, '[]', null, 'saudade')).toEqual({ status: 'ok' });
    expect((await naka.rpc('doodle_summary')).partner).toMatchObject({ id, sticker: 'saudade', strokes: [] });
    await a.query(`update public.doodles set created_at = now() - interval '3 minutes'`);
    await expect(le.rpc('send_doodle', uuid(), '[]', null, 'beijo_pago')).rejects.toThrow(/dc:invalid_doodle/);
    await expect(le.rpc('send_doodle', uuid(), '[]', null, null)).rejects.toThrow(/dc:invalid_doodle/);
    expect(await le.rpc('send_doodle', uuid(), JSON.stringify(heart), 'oi', 'te_amo')).toEqual({ status: 'ok' });
    expect((await naka.rpc('doodle_summary')).partner.sticker).toBe('te_amo');
  });
});
