// T63: RPC interna e DML direto são negados ao papel do cliente.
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

describe('T63: sem atalho pelo banco', () => {
  const internal = [
    'select public.dc_generate_all_occurrences()',
    'select public.dc_deliver_letters()',
    'select public.dc_deliver_scheduled_moments()',
    `select public.dc_raise('x')`,
    'select public.dc_active_space_of(auth.uid())',
    'select public.dc_export_data(auth.uid())',
    'select * from public.dc_claim_notifications(10)',
  ];
  for (const sql of internal) {
    it(`nega ${sql}`, async () => {
      await expect(naka.rows(sql)).rejects.toThrow(/permission denied/);
    });
  }

  const tables = ['xp_ledger', 'xp_entitlements', 'wish_items', 'gift_preparations', 'actions', 'letters',
    'latest_locations', 'location_grants', 'scheduled_moments', 'moments', 'plans', 'notification_intents'];
  for (const t of tables) {
    it(`não lê nem escreve ${t} direto`, async () => {
      const rows = await naka.rows(`select * from public.${t}`).catch((e) => e);
      if (Array.isArray(rows)) expect(rows.filter((r) => r.author_id && r.author_id !== naka.id)).toEqual([]);
      await expect(naka.rows(`delete from public.${t}`)).rejects.toThrow(/permission denied|row-level security|violates/);
    });
  }

  it('não insere XP para si mesmo', async () => {
    await expect(naka.rows(`insert into public.xp_ledger(id, user_id, delta) values ($1, auth.uid(), 1000)`, [uuid()])).rejects.toThrow();
  });
});
