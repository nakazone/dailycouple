import { describe, expect, it } from 'vitest';
import { isAwake, nextOverlap } from '../src/lib/bestTime';
import { DateTime } from 'luxon';

const la = { zone: 'America/Los_Angeles', from: 8 * 60, to: 23 * 60 };
const ny = { zone: 'America/New_York', from: 8 * 60, to: 23 * 60 };

describe('melhor hora para conversar', () => {
  it('LA e NY acordados 8h-23h: faixa comum é 8h-20h em LA', () => {
    const now = new Date('2026-12-16T04:00:00Z'); // 20:00 LA, 23:00 NY
    const r = nextOverlap(la, ny, now)!;
    expect(DateTime.fromJSDate(r.start).setZone(la.zone).toFormat('HH:mm')).toBe('08:00');
    expect(DateTime.fromJSDate(r.end).setZone(la.zone).toFormat('HH:mm')).toBe('20:00');
    expect(r.now).toBe(false);
  });

  it('diz "agora" quando a faixa já começou', () => {
    const now = new Date('2026-12-16T18:10:00Z'); // 10:10 LA, 13:10 NY
    const r = nextOverlap(la, ny, now)!;
    expect(r.now).toBe(true);
    expect(r.start.getTime()).toBe(now.getTime());
  });

  it('janela que cruza a meia-noite', () => {
    const night = { zone: 'Asia/Tokyo', from: 22 * 60, to: 2 * 60 };
    expect(isAwake(night, DateTime.fromISO('2026-12-16T23:30', { zone: 'Asia/Tokyo' }))).toBe(true);
    expect(isAwake(night, DateTime.fromISO('2026-12-16T03:00', { zone: 'Asia/Tokyo' }))).toBe(false);
  });

  it('sem faixa comum devolve null', () => {
    const tokyoNight = { zone: 'Asia/Tokyo', from: 9 * 60, to: 10 * 60 };
    const laDay = { zone: 'America/Los_Angeles', from: 9 * 60, to: 10 * 60 };
    expect(nextOverlap(tokyoNight, laDay, new Date('2026-12-16T00:00:00Z'))).toBeNull();
  });
});
