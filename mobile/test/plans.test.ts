import { describe, expect, it } from 'vitest';
import { bothSides, daysUntilVisit, formatLocalDate, sectionOf, wallFields, type Plan } from '../src/lib/plans';

describe('planos no app (AC11, AC12)', () => {
  it('encontro ilustrado: 19:00 em LA, 22:00 em NY', () => {
    const s = bothSides({ starts_at: '2026-12-17T03:00:00Z' }, 'America/Los_Angeles', 'America/New_York', 'pt-BR', 'h23')!;
    expect(s.me.time).toBe('19:00');
    expect(s.partner.time).toBe('22:00');
    expect(s.partner.dayOffset).toBe(0);
  });
  it('dia diferente para a outra pessoa fica explícito', () => {
    const s = bothSides({ starts_at: '2026-12-17T07:30:00Z' }, 'America/Los_Angeles', 'Asia/Tokyo', 'pt-BR', 'h23')!;
    expect(s.partner.dayOffset).toBe(1);
  });
  it('visita por data não converte a data', () => {
    expect(bothSides({ starts_at: null }, 'America/Los_Angeles', 'Asia/Tokyo', 'pt-BR', 'h23')).toBeNull();
    expect(formatLocalDate('2026-12-24', 'pt-BR')).toMatch(/24 de dezembro de 2026/);
    expect(daysUntilVisit('2026-12-24', 'America/New_York', new Date('2026-12-14T23:00:00Z'))).toBe(10);
  });
  it('campos de parede vêm do que a pessoa escolheu no seletor', () => {
    expect(wallFields(new Date(2026, 11, 16), new Date(2026, 0, 1, 19, 5))).toEqual({ p_local_date: '2026-12-16', p_local_time: '19:05' });
    expect(wallFields(new Date(2026, 11, 16), null).p_local_time).toBeNull();
  });
  it('seções da lista', () => {
    const base = { id: '1', version: 1, created_by: 'a', confirmed: null, pending: null, latest: {} } as unknown as Plan;
    expect(sectionOf({ ...base, state: 'proposed' })).toBe('pending');
    expect(sectionOf({ ...base, state: 'confirmed' })).toBe('upcoming');
    expect(sectionOf({ ...base, state: 'confirmed', pending: {} as never })).toBe('pending');
    expect(sectionOf({ ...base, state: 'confirmed', is_past: true })).toBe('past');
    expect(sectionOf({ ...base, state: 'cancelled' })).toBe('past');
  });
});

import { nextVisitDays } from '../src/lib/plans';
describe('contagem do reencontro', () => {
  it('pega o encontro presencial confirmado mais próximo', () => {
    const rev = (over: object) => ({ id: 'r', plan_id: 'p', rev_no: 1, proposer_id: 'u', kind: 'in_person', activity: 'Visita',
      starts_at: null, origin_zone: null, duration_minutes: null, local_date: '2026-12-25', ref_zone: 'America/New_York',
      link: null, note: null, ...over }) as never;
    const plan = (id: string, r: never, state = 'confirmed') => ({ id, state, version: 1, created_by: 'u', confirmed: r, pending: null, latest: r }) as never;
    const now = new Date('2026-12-16T18:00:00Z');
    const r = nextVisitDays([plan('a', rev({ local_date: '2026-12-25' })), plan('b', rev({ local_date: '2026-12-20' })),
      plan('c', rev({ kind: 'remote', local_date: '2026-12-17' }))], 'America/Los_Angeles', now)!;
    expect(r.plan.id).toBe('b');
    expect(r.days).toBe(4);
  });
});

describe('countdown do próximo encontro', () => {
  const rev = (o: Partial<import('../src/lib/plans').Revision>) => ({
    id: 'r', plan_id: 'p', rev_no: 1, proposer_id: 'u', kind: 'remote' as const, activity: 'x', starts_at: null, origin_zone: null,
    duration_minutes: 60, local_date: null, ref_zone: null, link: null, note: null, ...o,
  });
  const plan = (id: string, r: ReturnType<typeof rev>, state: 'confirmed' | 'proposed' = 'confirmed') =>
    ({ id, state, version: 1, created_by: 'u', confirmed: state === 'confirmed' ? r : null, pending: null, latest: r });
  const now = new Date('2026-12-17T20:00:00Z');

  it('escolhe o que começa primeiro e ignora propostas e encontros que já acabaram', async () => {
    const { nextEncounter } = await import('../src/lib/plans');
    const e = nextEncounter([
      plan('a', rev({ starts_at: '2026-12-20T03:00:00Z' })),
      plan('b', rev({ starts_at: '2026-12-18T03:00:00Z' })),
      plan('c', rev({ starts_at: '2026-12-17T10:00:00Z' })),
      plan('d', rev({ starts_at: '2026-12-17T21:00:00Z' }), 'proposed'),
    ], 'America/Los_Angeles', now);
    expect(e?.plan.id).toBe('b');
    expect(e?.live).toBe(false);
  });

  it('marca como agora o encontro em andamento e conta visita por data até o início do dia', async () => {
    const { nextEncounter } = await import('../src/lib/plans');
    const live = nextEncounter([plan('a', rev({ starts_at: '2026-12-17T19:30:00Z' })), plan('b', rev({ starts_at: '2026-12-17T20:30:00Z' }))], 'UTC', now);
    expect(live?.plan.id).toBe('a');
    expect(live?.live).toBe(true);
    const visit = nextEncounter([plan('v', rev({ kind: 'in_person', local_date: '2026-12-24', ref_zone: 'America/New_York' }))], 'UTC', now);
    expect(visit?.target.toISOString()).toBe('2026-12-24T05:00:00.000Z');
  });

  it('quebra o tempo em dias, horas, minutos e segundos', async () => {
    const { countdownParts } = await import('../src/lib/plans');
    expect(countdownParts(new Date('2026-12-19T01:02:03Z'), now)).toEqual({ d: 1, h: 5, m: 2, s: 3 });
    expect(countdownParts(new Date('2026-12-17T19:00:00Z'), now)).toEqual({ d: 0, h: 0, m: 0, s: 0 });
  });
});

import { planDay, weekDays } from '../src/lib/plans';

describe('agenda da semana', () => {
  it('semana começa na segunda, no seu fuso', () => {
    // quinta, 17/12/2026 às 15:00 em Los Angeles (23:00 UTC)
    const w = weekDays('America/Los_Angeles', new Date('2026-12-17T23:00:00Z'));
    expect(w[0]).toBe('2026-12-14');
    expect(w[6]).toBe('2026-12-20');
  });
  it('dia do plano usa o seu fuso e ignora recusados', () => {
    const rev = { starts_at: '2026-12-18T04:00:00Z', local_date: null } as never;
    const p = { id: '1', state: 'confirmed', version: 1, created_by: 'a', confirmed: rev, pending: null, latest: rev } as never;
    expect(planDay(p, 'America/Los_Angeles')).toBe('2026-12-17');
    expect(planDay(p, 'America/New_York')).toBe('2026-12-17');
    expect(planDay({ ...(p as object), state: 'declined' } as never, 'America/Los_Angeles')).toBeNull();
  });
});
