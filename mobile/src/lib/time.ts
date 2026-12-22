// Horários de cada pessoa (RF05) e conversão de horário de parede em instante (RF06).
// Puro: sem React Native, para ser testado com vitest.
import { DateTime } from 'luxon';

export type HourCycle = 'h23' | 'h12';
export type AppLocale = 'pt-BR' | 'en-US';

export function isValidIanaZone(zone: string): boolean {
  return zone.includes('/') && DateTime.now().setZone(zone).isValid;
}

/** Relação do dia local da outra pessoa com o meu: -1 ontem, 0 mesmo dia, 1 amanhã. */
export function dayOffset(instant: Date, myZone: string, otherZone: string): number {
  const mine = DateTime.fromJSDate(instant).setZone(myZone).startOf('day');
  const other = DateTime.fromJSDate(instant).setZone(otherZone).startOf('day');
  // Compara as datas de calendário, não os instantes.
  const a = DateTime.utc(mine.year, mine.month, mine.day);
  const b = DateTime.utc(other.year, other.month, other.day);
  return Math.round(b.diff(a, 'days').days);
}

export function formatTime(instant: Date, zone: string, locale: AppLocale, hourCycle: HourCycle): string {
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    hourCycle,
    timeZone: zone,
  }).format(instant);
}

/** Data com mês por extenso/abreviado, nunca numérica ambígua (seção 10). */
export function formatDay(instant: Date, zone: string, locale: AppLocale, style: 'long' | 'short' = 'long'): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: style,
    day: 'numeric',
    month: style,
    timeZone: zone,
  }).format(instant);
}

export type ClockSide = {
  time: string;
  /** -1, 0 ou 1 em relação ao dia de quem está vendo. */
  dayOffset: number;
  /** Data local por extenso, útil quando o dia difere. */
  dayLabel: string;
};

export function dualClock(
  instant: Date,
  me: { zone: string },
  partner: { zone: string },
  locale: AppLocale,
  hourCycle: HourCycle,
): { me: ClockSide; partner: ClockSide } {
  return {
    me: {
      time: formatTime(instant, me.zone, locale, hourCycle),
      dayOffset: 0,
      dayLabel: formatDay(instant, me.zone, locale, 'short'),
    },
    partner: {
      time: formatTime(instant, partner.zone, locale, hourCycle),
      dayOffset: dayOffset(instant, me.zone, partner.zone),
      dayLabel: formatDay(instant, partner.zone, locale, 'short'),
    },
  };
}

export type WallTime = { year: number; month: number; day: number; hour: number; minute: number };

export type WallTimeResolution =
  | { kind: 'ok'; instant: Date }
  /** Horário pulado na mudança para o horário de verão: precisa escolher outro. */
  | { kind: 'nonexistent'; suggestion: Date }
  /** Horário repetido na volta do horário de verão: precisa escolher a ocorrência. */
  | { kind: 'ambiguous'; earlier: Date; later: Date };

/**
 * Converte um horário de parede num fuso em instante, sem deslocar silenciosamente (AC13).
 * O servidor refaz este cálculo; o app usa para mostrar a conversão antes de enviar.
 */
export function resolveWallTime(w: WallTime, zone: string): WallTimeResolution {
  const dt = DateTime.fromObject(w, { zone });
  const sameWall = (d: DateTime) =>
    d.year === w.year && d.month === w.month && d.day === w.day && d.hour === w.hour && d.minute === w.minute;

  if (!sameWall(dt)) {
    // Luxon empurra horários inexistentes para frente; sugerimos esse instante, mas pedimos escolha.
    return { kind: 'nonexistent', suggestion: dt.toJSDate() };
  }
  // Procura outra ocorrência do mesmo horário de parede com o offset vizinho.
  const candidates = new Set<number>();
  for (const probeHours of [-3, 3]) {
    const probeOffset = dt.plus({ hours: probeHours }).offset; // minutos
    const utcMillis = DateTime.utc(w.year, w.month, w.day, w.hour, w.minute).toMillis() - probeOffset * 60_000;
    const back = DateTime.fromMillis(utcMillis, { zone });
    if (sameWall(back)) candidates.add(utcMillis);
  }
  candidates.add(dt.toMillis());
  const sorted = [...candidates].sort((a, b) => a - b);
  if (sorted.length > 1) {
    return { kind: 'ambiguous', earlier: new Date(sorted[0]), later: new Date(sorted[sorted.length - 1]) };
  }
  return { kind: 'ok', instant: dt.toJSDate() };
}

/** Fuso sugerido pelo aparelho (sempre corrigível pela pessoa). */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
}

/** "há 2h", "há 3 min" etc. */
export function relativeFrom(instant: Date, now: Date, locale: AppLocale): string {
  const diffMin = Math.round((instant.getTime() - now.getTime()) / 60_000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
  const diffH = Math.round(diffMin / 60);
  if (Math.abs(diffH) < 24) return rtf.format(diffH, 'hour');
  return rtf.format(Math.round(diffH / 24), 'day');
}

/** Diferença de fuso da outra pessoa em relação a mim, em minutos (positivo: ela está à frente). */
export function zoneGapMinutes(instant: Date, myZone: string, otherZone: string): number {
  const at = DateTime.fromJSDate(instant);
  return at.setZone(otherZone).offset - at.setZone(myZone).offset;
}

/** "+3 h", "−2 h 30" ou null quando é o mesmo horário. */
export function formatGap(minutes: number): string | null {
  if (minutes === 0) return null;
  const sign = minutes > 0 ? '+' : '−';
  const a = Math.abs(minutes);
  const h = Math.floor(a / 60);
  const m = a % 60;
  return `${sign}${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`;
}

/** Noite local (19h às 6h), para o ícone de lua ou sol ao lado do relógio. */
export function isNight(instant: Date, zone: string): boolean {
  const h = DateTime.fromJSDate(instant).setZone(zone).hour;
  return h < 6 || h >= 19;
}
