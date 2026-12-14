import { describe, expect, it } from 'vitest';
import { cleanName, graphemeCount } from '../src/lib/text';

describe('texto (RF01, seção 9)', () => {
  it('normaliza Lê decomposto e remove invisíveis', () => {
    expect(cleanName('  Lê​ ')).toBe('Lê');
    expect(cleanName('Ana\n  Maria')).toBe('Ana Maria');
  });
  it('conta caracteres percebidos', () => {
    expect(graphemeCount('Lê')).toBe(2);
    expect(graphemeCount('👩‍❤️‍👨')).toBe(1);
    expect(graphemeCount('🇧🇷❤️')).toBe(2);
  });
});
