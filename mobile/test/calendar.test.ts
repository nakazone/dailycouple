import { describe, expect, it } from 'vitest';
import { icsEscape, planToIcs } from '../src/lib/calendar';
import type { Revision } from '../src/lib/plans';

const base: Revision = {
  id: 'r1', plan_id: 'p1', rev_no: 1, proposer_id: 'u', kind: 'remote', activity: 'Jantar, por vídeo',
  starts_at: '2026-12-20T03:00:00.000Z', origin_zone: 'America/Los_Angeles', duration_minutes: 90,
  local_date: null, ref_zone: null, link: 'https://meet.example.com/x', note: 'Levar; vinho',
};

describe('.ics do plano confirmado', () => {
  it('com hora: instante UTC e duração', () => {
    const ics = planToIcs('p1', base, new Date('2026-12-17T00:00:00Z'))!;
    expect(ics).toContain('DTSTART:20261220T030000Z');
    expect(ics).toContain('DTEND:20261220T043000Z');
    expect(ics).toContain('SUMMARY:Jantar\\, por vídeo');
    expect(ics).toContain('UID:p1-r1@dailycouple.app');
    expect(ics.split('\r\n').every((l) => l.length <= 75)).toBe(true);
  });
  it('visita por data: dia inteiro, sem converter fuso', () => {
    const ics = planToIcs('p1', { ...base, starts_at: null, local_date: '2026-12-31', link: null, note: null })!;
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
    expect(ics).not.toContain('DESCRIPTION');
  });
  it('escapa texto', () => {
    expect(icsEscape('a;b,c\nd')).toBe('a\\;b\\,c\\nd');
  });
});
