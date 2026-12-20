import { describe, expect, it } from 'vitest';
import { isSouthern, seasonFor, specialFor } from '../src/lib/season';

describe('estação e datas especiais', () => {
  it('inverte no hemisfério sul', () => {
    expect(seasonFor(12, 'America/Los_Angeles')).toBe('winter');
    expect(seasonFor(12, 'America/Sao_Paulo')).toBe('summer');
    expect(seasonFor(4, 'Europe/London')).toBe('spring');
    expect(seasonFor(4, 'Australia/Sydney')).toBe('autumn');
    expect(isSouthern('America/Argentina/Buenos_Aires')).toBe(true);
    expect(isSouthern('America/New_York')).toBe(false);
  });
  it('datas especiais por idioma', () => {
    expect(specialFor(12, 24, 'pt-BR')).toBe('holidays');
    expect(specialFor(1, 7, 'pt-BR')).toBeNull();
    expect(specialFor(6, 12, 'pt-BR')).toBe('namorados');
    expect(specialFor(2, 14, 'en-US')).toBe('valentines');
    expect(specialFor(2, 14, 'pt-BR')).toBeNull();
  });
});
