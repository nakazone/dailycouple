// Cenários AC11-AC18 (planos) no nível do banco.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, createUser, pair, resetDatabase, uuid } from './helpers.js';

let a, naka, le, spaceId;
const sessions = [];

// Data local futura em LA, formato YYYY-MM-DD, n dias à frente.
function dayAhead(n) {
  const d = new Date(Date.now() + n * 86400000);
  return d.toISOString().slice(0, 10);
}
const propose = (s, over = {}) => {
  const p = {
    id: uuid(), space: spaceId, kind: 'remote', activity: 'Nosso date', date: dayAhead(3), time: '19:00',
    zone: 'America/Los_Angeles', duration: 60, link: 'https://meet.example.com/date', note: null, occ: null, ...over,
  };
  return s.rpc('propose_plan', p.id, p.space, p.kind, p.activity, p.date, p.time, p.zone, p.duration, p.link, p.note, p.occ);
};
const change = (s, plan, over = {}) => {
  const p = { kind: 'remote', activity: 'Nosso date', date: dayAhead(4), time: '20:00', zone: 'America/Los_Angeles',
    duration: 60, link: null, note: null, occ: null, ...over };
  return s.rpc('propose_change', plan.id, plan.version, p.kind, p.activity, p.date, p.time, p.zone, p.duration, p.link, p.note, p.occ);
};

beforeAll(async () => {
  resetDatabase();
  a = await admin();
  naka = await createUser(a, 'Naka', 'America/Los_Angeles');
  le = await createUser(a, 'Lê', 'America/New_York');
  sessions.push(naka, le);
  ({ spaceId } = await pair(naka, le));
});
afterAll(async () => {
  for (const s of sessions) await s.end();
  await a.end();
});

describe('planos (RF06)', () => {
  it('AC11: o horário vira um instante; os dois fusos veem o mesmo momento', async () => {
    const r = await propose(naka, { date: '2027-12-16', time: '19:00' });
    expect(r.status).toBe('ok');
    const start = new Date(r.plan.pending.starts_at);
    expect(start.toISOString()).toBe('2027-12-17T03:00:00.000Z'); // 19:00 LA = 22:00 NY
    expect(r.plan.state).toBe('proposed');
    expect(r.plan.confirmed).toBeNull();
  });

  it('criação repetida com a mesma identidade não duplica', async () => {
    const id = uuid();
    const r1 = await propose(naka, { id });
    const r2 = await propose(naka, { id });
    expect(r2.duplicate).toBe(true);
    expect(r2.plan.id).toBe(r1.plan.id);
  });

  it('validações: antecedência, duração, link https só remoto, data sem hora só presencial', async () => {
    const now = new Date(Date.now() + 2 * 60000); // daqui a 2 min, em UTC
    const hhmm = now.toISOString().slice(11, 16);
    expect((await propose(naka, { date: now.toISOString().slice(0, 10), time: hhmm, zone: 'UTC' })).status).toBe('invalid_time_zone');
    expect((await propose(naka, { date: now.toISOString().slice(0, 10), time: hhmm, zone: 'Europe/London' })).status).toMatch(/in_past|ok/);
    expect((await propose(naka, { duration: 10 })).status).toBe('invalid_duration');
    expect((await propose(naka, { duration: 300 })).status).toBe('invalid_duration');
    expect((await propose(naka, { link: 'http://inseguro.example.com' })).status).toBe('invalid_link');
    expect((await propose(naka, { kind: 'in_person', link: 'https://x.example.com' })).status).toBe('invalid_link');
    expect((await propose(naka, { time: null, link: null })).status).toBe('time_required');
    expect((await propose(naka, { kind: 'in_person', time: null, link: null, date: '2020-01-01' })).status).toBe('in_past');
  });

  it('AC13: horário inexistente e repetido exigem escolha válida', async () => {
    expect((await propose(le, { date: '2027-03-14', time: '02:30', zone: 'America/New_York' })).status).toBe('nonexistent');
    const amb = await propose(le, { date: '2027-11-07', time: '01:30', zone: 'America/New_York' });
    expect(amb.status).toBe('ambiguous');
    const later = await propose(le, { date: '2027-11-07', time: '01:30', zone: 'America/New_York', occ: 'later' });
    expect(later.status).toBe('ok');
    expect(new Date(later.plan.pending.starts_at).toISOString()).toBe('2027-11-07T06:30:00.000Z');
    const earlier = await propose(le, { date: '2027-11-07', time: '01:30', zone: 'America/New_York', occ: 'earlier' });
    expect(new Date(earlier.plan.pending.starts_at).toISOString()).toBe('2027-11-07T05:30:00.000Z');
  });

  it('visita por data guarda só a data e o fuso de referência', async () => {
    const r = await propose(naka, { kind: 'in_person', activity: 'Reencontro', time: null, link: null, date: dayAhead(20), zone: 'America/New_York' });
    expect(r.status).toBe('ok');
    expect(r.plan.pending.starts_at).toBeNull();
    expect(r.plan.pending.ref_zone).toBe('America/New_York');
    const ok = await le.rpc('respond_plan', r.plan.pending.id, 'accept');
    expect(ok.plan.state).toBe('confirmed');
  });

  it('quem propõe não aceita a própria proposta; recusa inicial deixa o plano recusado', async () => {
    const r = await propose(naka);
    await expect(naka.rpc('respond_plan', r.plan.pending.id, 'accept')).rejects.toThrow('dc:own_proposal');
    const d = await le.rpc('respond_plan', r.plan.pending.id, 'decline');
    expect(d.plan.state).toBe('declined');
  });

  it('AC14: aceitar uma revisão que já mudou mostra conflito e a proposta atual', async () => {
    const r = await propose(naka);
    const alt = await change(le, r.plan, { time: '21:00' }); // Lê sugere alternativa
    expect(alt.status).toBe('ok');
    const stale = await le.rpc('respond_plan', r.plan.pending.id, 'accept');
    expect(stale.status).toBe('conflict');
    expect(stale.plan.pending.id).toBe(alt.plan.pending.id);
    // Naka aceita a alternativa de Lê
    const ok = await naka.rpc('respond_plan', alt.plan.pending.id, 'accept');
    expect(ok.plan.state).toBe('confirmed');
    expect(ok.plan.confirmed.id).toBe(alt.plan.pending.id);
  });

  it('mudança concorrente com versão antiga dá conflito', async () => {
    const r = await propose(naka);
    await change(le, r.plan);
    expect((await change(naka, r.plan)).status).toBe('conflict');
  });

  it('AC15: remarcação pendente mantém o acordo vigente até os dois aceitarem', async () => {
    const r = await propose(naka);
    const conf = await le.rpc('respond_plan', r.plan.pending.id, 'accept');
    const confirmedId = conf.plan.confirmed.id;
    const move = await change(le, conf.plan, { time: '18:00' });
    expect(move.plan.state).toBe('confirmed');
    expect(move.plan.confirmed.id).toBe(confirmedId);
    expect(move.plan.pending).not.toBeNull();
    const dec = await naka.rpc('respond_plan', move.plan.pending.id, 'decline');
    expect(dec.plan.state).toBe('confirmed');
    expect(dec.plan.confirmed.id).toBe(confirmedId); // recusar preserva o acordo
    expect(dec.plan.pending).toBeNull();
  });

  it('AC16/AC17: cancelar invalida; aceitar proposta já passada é recusado', async () => {
    const r = await propose(naka);
    const c = await le.rpc('cancel_plan', r.plan.id);
    expect(c.plan.state).toBe('cancelled');
    expect((await le.rpc('respond_plan', r.plan.pending.id, 'accept')).status).toBe('cancelled');

    const p = await propose(naka);
    await a.query(`update public.plan_revisions set starts_at = now() - interval '1 minute' where id = $1`, [p.plan.pending.id]);
    expect((await le.rpc('respond_plan', p.plan.pending.id, 'accept')).status).toBe('past');
    const listed = (await le.rpc('list_plans')).find((x) => x.id === p.plan.id);
    expect(listed.is_past).toBe(true);
    expect(listed.state).toBe('proposed'); // passado não vira "realizado"
  });

  it('próximo plano: confirmado com horário primeiro, depois visita por data', async () => {
    const n = await naka.rpc('next_plan');
    expect(n.confirmed.starts_at).not.toBeNull();
  });

  it('AC12: mudar o fuso da pessoa não muda o instante combinado', async () => {
    const r = await propose(naka, { date: '2027-12-20', time: '10:00' });
    const ok = await le.rpc('respond_plan', r.plan.pending.id, 'accept');
    await le.rpc('save_profile', 'Lê', 'pt-BR', 'Europe/Lisbon', 'h23', null);
    const after = (await le.rpc('list_plans')).find((x) => x.id === r.plan.id);
    expect(after.confirmed.starts_at).toBe(ok.plan.confirmed.starts_at);
  });

  it('encerrar vínculo cancela os planos; ex-parceiro não lê mais', async () => {
    const r = await propose(naka);
    await naka.rpc('end_space', spaceId);
    const [row] = (await a.query('select state from public.plans where id = $1', [r.plan.id])).rows;
    expect(row.state).toBe('cancelled');
    expect(await le.rpc('list_plans')).toEqual([]);
    expect(await le.rows('select id from public.plans')).toEqual([]);
  });
});
