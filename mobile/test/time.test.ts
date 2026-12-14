import { describe, expect, it } from 'vitest';
import { dayOffset, dualClock, isValidIanaZone, resolveWallTime } from '../src/lib/time';

// Referência da spec: 14/12/2026, Naka em LA às 15:00, Lê em NY às 18:00.
const ref = new Date('2026-12-14T23:00:00Z');

describe('dois horários (RF05, AC11)', () => {
  it('mostra 15:00 e 18:00 no mesmo dia', () => {
    const c = dualClock(ref, { zone: 'America/Los_Angeles' }, { zone: 'America/New_York' }, 'pt-BR', 'h23');
    expect(c.me.time).toBe('15:00');
    expect(c.partner.time).toBe('18:00');
    expect(c.partner.dayOffset).toBe(0);
  });
  it('indica amanhã quando o dia da outra pessoa já virou', () => {
    const late = new Date('2026-12-15T07:30:00Z'); // 23:30 em LA, 16:30 em Tóquio do dia 15
    expect(dayOffset(late, 'America/Los_Angeles', 'Asia/Tokyo')).toBe(1);
    expect(dayOffset(late, 'Asia/Tokyo', 'America/Los_Angeles')).toBe(-1);
  });
  it('formato 12 h em inglês', () => {
    const c = dualClock(ref, { zone: 'America/Los_Angeles' }, { zone: 'America/New_York' }, 'en-US', 'h12');
    expect(c.me.time).toMatch(/^3:00\s?PM$/);
  });
  it('encontro ilustrado: 16/12 19:00 em LA = 22:00 em NY', () => {
    const r = resolveWallTime({ year: 2026, month: 12, day: 16, hour: 19, minute: 0 }, 'America/Los_Angeles');
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') {
      const c = dualClock(r.instant, { zone: 'America/Los_Angeles' }, { zone: 'America/New_York' }, 'pt-BR', 'h23');
      expect(c.partner.time).toBe('22:00');
    }
  });
});

describe('mudança de horário de verão (AC13)', () => {
  it('horário inexistente pede outra escolha', () => {
    // 8/3/2026 02:30 não existe em Nova York.
    const r = resolveWallTime({ year: 2026, month: 3, day: 8, hour: 2, minute: 30 }, 'America/New_York');
    expect(r.kind).toBe('nonexistent');
  });
  it('horário repetido pede escolher a ocorrência', () => {
    // 1/11/2026 01:30 acontece duas vezes em Nova York.
    const r = resolveWallTime({ year: 2026, month: 11, day: 1, hour: 1, minute: 30 }, 'America/New_York');
    expect(r.kind).toBe('ambiguous');
    if (r.kind === 'ambiguous') expect(r.later.getTime() - r.earlier.getTime()).toBe(3_600_000);
  });
  it('São Paulo, sem horário de verão, resolve direto', () => {
    const r = resolveWallTime({ year: 2026, month: 2, day: 15, hour: 23, minute: 30 }, 'America/Sao_Paulo');
    expect(r.kind).toBe('ok');
  });
});

describe('fuso IANA', () => {
  it('aceita IANA e recusa abreviações', () => {
    expect(isValidIanaZone('America/New_York')).toBe(true);
    expect(isValidIanaZone('PST')).toBe(false);
    expect(isValidIanaZone('Mars/Olympus')).toBe(false);
  });
});
