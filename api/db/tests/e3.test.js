// E3 no nível do banco: avisos (RF08), exportação e exclusão de conta (RF09), janela acordada.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a, naka, le, spaceId;
const sessions = [];

const dayAhead = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const propose = (s, over = {}) => {
  const p = { id: uuid(), kind: 'remote', activity: 'Filme', date: dayAhead(3), time: '19:00',
    zone: 'America/Los_Angeles', duration: 60, ...over };
  return s.rpc('propose_plan', p.id, spaceId, p.kind, p.activity, p.date, p.time, p.zone, p.duration, null, null, null);
};
const intents = async (where = 'true') =>
  (await a.query(`select * from public.notification_intents where ${where} order by id`)).rows;
const claim = async () => (await a.query('select * from public.dc_claim_notifications(100)')).rows;
const publish = (s, body) => s.rpc('publish_moment', uuid(), spaceId, body, null);

beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/New_York');
  sessions.push(naka, le);
  ({ spaceId } = await pair(naka, le));
});
beforeEach(async () => {
  // Sem silêncio por padrão nos testes (o padrão real é 22:00-08:00).
  await a.query('update public.profiles set quiet_from = 0, quiet_to = 0');
  await a.query(`update public.notification_intents set state = 'cancelled' where state in ('pending', 'sending')`);
});
afterAll(async () => {
  for (const s of sessions) await s.end();
  await a.end();
});

describe('avisos (RF08)', () => {
  it('momento publicado gera um aviso só para o par, sem conteúdo', async () => {
    const m = await publish(naka, 'oi');
    const rows = await claim();
    const mine = rows.filter((r) => r.object_id === m.moment?.id || r.category === 'moment');
    expect(mine).toHaveLength(1);
    expect(mine[0].recipient_id).toBe(le.id);
    expect(mine[0].locale).toBe('pt-BR');
    expect(Object.keys(mine[0])).not.toContain('body');
  });

  it('preferência desligada pula o aviso; ligada de novo volta a avisar', async () => {
    await le.rpc('save_notification_prefs', false, true, true);
    await publish(naka, 'sem aviso');
    expect(await claim()).toHaveLength(0);
    expect((await intents(`category = 'moment'`)).at(-1).state).toBe('skipped');
    await le.rpc('save_notification_prefs', true, true, true);
  });

  it('momento excluído antes do envio cancela o aviso', async () => {
    const id = uuid();
    await naka.rpc('publish_moment', id, spaceId, 'ops', null);
    await naka.rpc('delete_moment', id);
    expect(await claim()).toHaveLength(0);
  });

  it('silêncio no fuso de quem recebe adia o aviso para o fim do silêncio', async () => {
    await a.query(`update public.profiles set quiet_from = 0, quiet_to = 1439 where id = $1`, [le.id]);
    await publish(naka, 'de madrugada');
    expect(await claim()).toHaveLength(0);
    const last = (await intents(`category = 'moment'`)).at(-1);
    expect(last.state).toBe('pending');
    expect(new Date(last.due_at).getTime()).toBeGreaterThan(Date.now());
  });

  it('proposta avisa o par; aceite avisa quem propôs e agenda lembretes 30 min antes para os dois', async () => {
    const r = await propose(naka);
    let rows = await claim();
    expect(rows.map((x) => [x.category, x.recipient_id])).toEqual([['plan_proposed', le.id]]);
    const acc = await le.rpc('respond_plan', r.plan.pending.id, 'accept');
    expect(acc.plan.state).toBe('confirmed');
    rows = await claim();
    expect(rows.map((x) => [x.category, x.recipient_id])).toEqual([['plan_confirmed', naka.id]]);
    const rem = await intents(`category = 'plan_reminder' and state = 'pending' and object_id = '${r.plan.id}'`);
    expect(rem.map((x) => x.recipient_id).sort()).toEqual([naka.id, le.id].sort());
    const start = new Date(acc.plan.confirmed.starts_at).getTime();
    expect(new Date(rem[0].due_at).getTime()).toBe(start - 30 * 60000);
  });

  it('remarcação aceita troca os lembretes; mera proposta não mexe no acordo', async () => {
    const r = await propose(naka);
    await le.rpc('respond_plan', r.plan.pending.id, 'accept');
    const firstRem = await intents(`category = 'plan_reminder' and state = 'pending' and object_id = '${r.plan.id}'`);
    const listed = (await naka.rpc('list_plans')).find((p) => p.id === r.plan.id);
    const ch = await naka.rpc('propose_change', r.plan.id, listed.version, 'remote', 'Filme', dayAhead(5), '20:00',
      'America/Los_Angeles', 60, null, null, null);
    expect(ch.status).toBe('ok');
    expect(await intents(`category = 'plan_reminder' and state = 'pending' and object_id = '${r.plan.id}'`)).toHaveLength(2);
    await le.rpc('respond_plan', ch.plan.pending.id, 'accept');
    const after = await intents(`category = 'plan_reminder' and state = 'pending' and object_id = '${r.plan.id}'`);
    expect(after).toHaveLength(2);
    expect(after.every((x) => !firstRem.some((f) => f.id === x.id))).toBe(true);
  });

  it('lembrete vencido é revalidado: plano cancelado não avisa; silêncio descarta lembrete', async () => {
    const r = await propose(naka);
    await le.rpc('respond_plan', r.plan.pending.id, 'accept');
    await a.query(`update public.notification_intents set due_at = now() - interval '1 minute'
                    where category = 'plan_reminder' and object_id = $1`, [r.plan.id]);
    await a.query(`update public.profiles set quiet_from = 0, quiet_to = 1439 where id = $1`, [le.id]);
    await claim();
    const rem = await intents(`category = 'plan_reminder' and object_id = '${r.plan.id}'`);
    expect(rem.find((x) => x.recipient_id === le.id).state).toBe('expired');
    expect(rem.find((x) => x.recipient_id === naka.id).state).toBe('sending');
    await a.query(`select public.dc_finish_notification($1, 'sent')`, [rem.find((x) => x.recipient_id === naka.id).id]);

    const r2 = await propose(naka);
    await le.rpc('respond_plan', r2.plan.pending.id, 'accept');
    await naka.rpc('cancel_plan', r2.plan.id);
    const after = await intents(`object_id = '${r2.plan.id}' and category = 'plan_reminder'`);
    expect(after.every((x) => x.state === 'cancelled')).toBe(true);
    const cancelled = await intents(`object_id = '${r2.plan.id}' and category = 'plan_cancelled'`);
    expect(cancelled.map((x) => x.recipient_id)).toEqual([le.id]);
  });

  it('inscrição de aparelho: só https, uma por endpoint, muda de dono com a conta', async () => {
    await expect(le.rpc('save_push_subscription', 'http://x', 'k', 'a', null)).rejects.toThrow(/invalid_subscription/);
    await le.rpc('save_push_subscription', 'https://push.example.com/1', 'key', 'auth', 'test');
    expect((await le.rpc('notification_status')).devices).toBe(1);
    await naka.rpc('save_push_subscription', 'https://push.example.com/1', 'key', 'auth', 'test');
    expect((await le.rpc('notification_status')).devices).toBe(0);
    expect((await naka.rpc('notification_status')).devices).toBe(1);
    await naka.rpc('remove_push_subscription', 'https://push.example.com/1');
    expect((await naka.rpc('notification_status')).devices).toBe(0);
    await expect(le.rows('select * from public.push_subscriptions')).rejects.toThrow();
  });
});

describe('janela acordada', () => {
  it('salva e aparece para o par', async () => {
    await le.rpc('save_day_window', 7 * 60, 23 * 60 + 30);
    const s = await naka.rpc('my_space');
    expect(s.partner.awake_from).toBe(420);
    expect(s.partner.awake_to).toBe(1410);
    await expect(le.rpc('save_day_window', 600, 600)).rejects.toThrow(/invalid_window/);
  });
});

describe('exportação (RF09)', () => {
  it('pede, monta só o conteúdo de autoria, fica pronta por 24 h e só o dono baixa', async () => {
    await publish(le, 'nota da Lê');
    await publish(naka, 'nota do Naka');
    const req = await naka.rpc('request_export');
    expect(req.status).toBe('ok');
    expect((await naka.rpc('request_export')).status).toBe('in_progress');
    const job = (await a.query('select * from public.dc_claim_export()')).rows[0];
    expect(job.user_id).toBe(naka.id);
    const data = (await a.query('select public.dc_export_data($1) as d', [naka.id])).rows[0].d;
    expect(data.moments.every((m) => m.body !== 'nota da Lê')).toBe(true);
    expect(data.moments.some((m) => m.body === 'nota do Naka')).toBe(true);
    expect(data.profile.display_name).toBe('Naka');
    await a.query(`select public.dc_finish_export($1, true, $2, 10)`, [job.id, `exports/${naka.id}/${job.id}.zip`]);
    const list = await naka.rpc('my_exports');
    expect(list[0].state).toBe('ready');
    expect(await naka.rpc('export_download_path', job.id)).toBe(`exports/${naka.id}/${job.id}.zip`);
    expect(await le.rpc('export_download_path', job.id)).toBeNull();
  });
});

describe('exclusão de conta (RF09)', () => {
  it('encerra o vínculo, apaga o conteúdo autoral e cancela avisos e exportações', async () => {
    const tom = await createUser(a, 'Tom', 'Europe/Lisbon');
    const ana = await createUser(a, 'Ana', 'Europe/Lisbon');
    sessions.push(tom, ana);
    const { spaceId: sp } = await pair(tom, ana);
    const id = uuid();
    await tom.rpc('publish_moment', id, sp, 'meu momento', null);
    await tom.rpc('request_export');
    await expect(tom.rpc('delete_my_account', 'nao')).rejects.toThrow(/confirmation_required/);
    expect((await tom.rpc('delete_my_account', 'DELETE')).status).toBe('deleted');
    expect((await ana.rpc('my_space')).status).toBe('none');
    const space = (await a.query('select state, ended_reason from public.couple_spaces where id = $1', [sp])).rows[0];
    expect(space).toEqual({ state: 'ended', ended_reason: 'account_deleted' });
    const m = (await a.query('select state, body from public.moments where id = $1', [id])).rows[0];
    expect(m).toEqual({ state: 'deleted', body: null });
    const jobs = (await a.query('select state from public.export_jobs where user_id = $1', [tom.id])).rows;
    expect(jobs.every((j) => j.state === 'cancelled')).toBe(true);
    await expect(tom.rpc('request_export')).rejects.toThrow(/profile_required/);
  });
});
