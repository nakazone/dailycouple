// Planos (RF06): tipos vindos da API e formatação nos dois fusos. Puro e testável.
import { DateTime } from 'luxon';
import { dayOffset, formatTime, type AppLocale, type HourCycle } from './time';

export type PlanKind = 'remote' | 'in_person';
export type PlanState = 'proposed' | 'confirmed' | 'declined' | 'cancelled';

export type Revision = {
  id: string;
  plan_id: string;
  rev_no: number;
  proposer_id: string;
  kind: PlanKind;
  activity: string;
  starts_at: string | null;
  origin_zone: string | null;
  duration_minutes: number | null;
  local_date: string | null; // visita por data (YYYY-MM-DD)
  ref_zone: string | null;
  link: string | null;
  note: string | null;
};

export type Plan = {
  id: string;
  state: PlanState;
  version: number;
  created_by: string;
  confirmed: Revision | null;
  pending: Revision | null;
  latest: Revision;
  is_past?: boolean;
};

export const DURATIONS = [15, 30, 45, 60, 90, 120, 180, 240];

/** Data por extenso no fuso dado: "qua., 16 de dez." */
export function formatDate(instant: Date, zone: string, locale: AppLocale): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: zone }).format(instant);
}

/** Data de calendário sem fuso (visita por data): não converte, é a mesma data para os dois. */
export function formatLocalDate(isoDate: string, locale: AppLocale): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

export type SideTime = { time: string; date: string; dayOffset: number };

/** Mesmo instante nos dois fusos (S11/S12). Retorna null para visita por data. */
export function bothSides(
  rev: Pick<Revision, 'starts_at'>,
  myZone: string,
  partnerZone: string,
  locale: AppLocale,
  hourCycle: HourCycle,
): { me: SideTime; partner: SideTime } | null {
  if (!rev.starts_at) return null;
  const at = new Date(rev.starts_at);
  return {
    me: { time: formatTime(at, myZone, locale, hourCycle), date: formatDate(at, myZone, locale), dayOffset: 0 },
    partner: {
      time: formatTime(at, partnerZone, locale, hourCycle),
      date: formatDate(at, partnerZone, locale),
      dayOffset: dayOffset(at, myZone, partnerZone),
    },
  };
}

/** Em quantos dias (calendário do fuso de referência) é a visita por data. */
export function daysUntilVisit(localDate: string, refZone: string, now = new Date()): number {
  const today = DateTime.fromJSDate(now).setZone(refZone).startOf('day');
  const target = DateTime.fromISO(localDate, { zone: refZone }).startOf('day');
  return Math.round(target.diff(today, 'days').days);
}

export function pad2(n: number) {
  return String(n).padStart(2, '0');
}

/** Campos do formulário a partir dos componentes escolhidos no seletor (horário de parede). */
export function wallFields(date: Date, time: Date | null) {
  return {
    p_local_date: `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`,
    p_local_time: time ? `${pad2(time.getHours())}:${pad2(time.getMinutes())}` : null,
  };
}

export type PlanSection = 'pending' | 'upcoming' | 'past';

/** Agrupa para S10: propostas pendentes, confirmados futuros e passados/encerrados. */
export function sectionOf(p: Plan): PlanSection {
  if (p.state === 'cancelled' || p.state === 'declined' || p.is_past) return 'past';
  if (p.state === 'proposed' || p.pending) return 'pending';
  return 'upcoming';
}

/** Dias até o próximo encontro presencial confirmado (null se não houver). */
export function nextVisitDays(plans: Plan[], myZone: string, now = new Date()): { days: number; plan: Plan } | null {
  let best: { days: number; plan: Plan } | null = null;
  for (const p of plans) {
    const r = p.confirmed;
    if (p.state !== 'confirmed' || !r || r.kind !== 'in_person' || p.is_past) continue;
    const days = r.local_date
      ? daysUntilVisit(r.local_date, r.ref_zone ?? myZone, now)
      : r.starts_at
        ? daysUntilVisit(DateTime.fromISO(r.starts_at).setZone(myZone).toISODate()!, myZone, now)
        : null;
    if (days === null || days < 0) continue;
    if (!best || days < best.days) best = { days, plan: p };
  }
  return best;
}

export type Encounter = { plan: Plan; target: Date; end: Date; live: boolean };

/**
 * Próximo encontro confirmado para o countdown da Home: o que está acontecendo agora,
 * senão o que começa primeiro. Visita por data conta até o início do dia no fuso de referência.
 */
export function nextEncounter(plans: Plan[], myZone: string, now = new Date()): Encounter | null {
  let best: Encounter | null = null;
  for (const p of plans) {
    const r = p.confirmed;
    if (p.state !== 'confirmed' || !r) continue;
    let target: DateTime;
    let end: DateTime;
    if (r.starts_at) {
      target = DateTime.fromISO(r.starts_at);
      end = target.plus({ minutes: r.duration_minutes ?? 60 });
    } else if (r.local_date) {
      target = DateTime.fromISO(r.local_date, { zone: r.ref_zone ?? myZone }).startOf('day');
      end = target.plus({ days: 1 });
    } else continue;
    const n = DateTime.fromJSDate(now);
    if (end <= n) continue;
    const e: Encounter = { plan: p, target: target.toJSDate(), end: end.toJSDate(), live: target <= n };
    if (!best || (e.live && !best.live) || (e.live === best.live && e.target < best.target)) best = e;
  }
  return best;
}

/** Dias, horas, minutos e segundos que faltam (nunca negativos). */
export function countdownParts(target: Date, now = new Date()): { d: number; h: number; m: number; s: number } {
  let t = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  const d = Math.floor(t / 86400);
  t -= d * 86400;
  const h = Math.floor(t / 3600);
  t -= h * 3600;
  const m = Math.floor(t / 60);
  return { d, h, m, s: t - m * 60 };
}

/** Revisão que vale para a agenda: a combinada ou, se ainda não houver, a proposta. */
export function agendaRev(p: Plan): Revision | null {
  if (p.state === 'cancelled' || p.state === 'declined') return null;
  return p.confirmed ?? p.pending ?? null;
}

/** Dia do plano (YYYY-MM-DD) no seu fuso; visita por data usa a própria data. */
export function planDay(p: Plan, myZone: string): string | null {
  const r = agendaRev(p);
  if (!r) return null;
  if (r.starts_at) return DateTime.fromISO(r.starts_at).setZone(myZone).toISODate();
  return r.local_date;
}

/** Semana de segunda a domingo que contém hoje, no seu fuso. */
export function weekDays(myZone: string, now = new Date()): string[] {
  const start = DateTime.fromJSDate(now).setZone(myZone).startOf('day');
  const monday = start.minus({ days: start.weekday - 1 });
  return Array.from({ length: 7 }, (_, i) => monday.plus({ days: i }).toISODate()!);
}
