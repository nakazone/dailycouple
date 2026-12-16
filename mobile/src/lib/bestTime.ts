// "Melhor hora para conversar": próxima faixa em que os dois costumam estar acordados.
// Puro (Luxon), para testar com vitest. Janelas em minutos do dia local; podem cruzar meia-noite.
import { DateTime } from 'luxon';

export type DayWindow = { zone: string; from: number; to: number };

export function isAwake(w: DayWindow, at: DateTime): boolean {
  const l = at.setZone(w.zone);
  const m = l.hour * 60 + l.minute;
  return w.from <= w.to ? m >= w.from && m < w.to : m >= w.from || m < w.to;
}

const STEP = 15;

/**
 * Procura nas próximas 36 h a primeira faixa comum de pelo menos 30 min.
 * now = true quando a faixa já começou.
 */
export function nextOverlap(a: DayWindow, b: DayWindow, from = new Date()): { start: Date; end: Date; now: boolean } | null {
  let t = DateTime.fromJSDate(from).toUTC().startOf('minute');
  t = t.minus({ minutes: t.minute % STEP });
  const limit = t.plus({ hours: 36 });
  let start: DateTime | null = null;
  for (let c = t; c < limit; c = c.plus({ minutes: STEP })) {
    const both = isAwake(a, c) && isAwake(b, c);
    if (both && !start) start = c;
    if (!both && start) {
      if (c.diff(start, 'minutes').minutes >= 30 && c.toJSDate() > from) {
        return { start: (start < DateTime.fromJSDate(from) ? DateTime.fromJSDate(from) : start).toJSDate(), end: c.toJSDate(), now: start.toJSDate() <= from };
      }
      start = null;
    }
  }
  if (start && limit.diff(start, 'minutes').minutes >= 30) {
    return { start: (start < DateTime.fromJSDate(from) ? DateTime.fromJSDate(from) : start).toJSDate(), end: limit.toJSDate(), now: start.toJSDate() <= from };
  }
  return null;
}

export const minutesToHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
