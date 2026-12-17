// "Pensando em você": toque com aviso genérico, limite por minuto e resumo para a Home.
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
  await naka.end();
  await le.end();
  await a.end();
});

describe('toque pensando em você', () => {
  it('chega ao par com aviso, não repete no mesmo minuto e aparece no resumo', async () => {
    const id = uuid();
    expect(await naka.rpc('send_nudge', id)).toEqual({ status: 'ok' });
    expect(await naka.rpc('send_nudge', id)).toEqual({ status: 'ok' }); // mesmo id: sem duplicar
    expect(await naka.rpc('send_nudge', uuid())).toEqual({ status: 'nudge_too_soon' });
    const n = (await a.query(`select recipient_id from public.notification_intents where category = 'nudge'`)).rows;
    expect(n).toHaveLength(1);
    const s = await le.rpc('nudge_summary');
    expect(s.partner_today).toBe(1);
    expect(s.partner_last).not.toBeNull();
    expect((await naka.rpc('nudge_summary')).partner_today).toBe(0);
    // O aviso passa pela revalidação e sai com a categoria certa.
    await a.query('update public.profiles set quiet_from = 0, quiet_to = 0'); // janela vazia: sem silêncio no teste
    const claimed = (await a.query('select category from public.dc_claim_notifications(50)')).rows.map((r) => r.category);
    expect(claimed).toContain('nudge');
  });
});
