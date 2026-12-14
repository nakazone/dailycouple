import { describe, expect, it } from 'vitest';
import ptBR from '../src/i18n/pt-BR';
import enUS from '../src/i18n/en-US';

function keys(o: object, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [prefix + k] : keys(v, `${prefix}${k}.`)));
}
function vars(s: string) { return [...s.matchAll(/{{(\w+)}}/g)].map((m) => m[1]).sort(); }
function get(o: any, path: string) { return path.split('.').reduce((a, k) => a[k], o); }

describe('idiomas (D05, AC23)', () => {
  it('PT-BR e EN-US têm as mesmas chaves e as mesmas variáveis', () => {
    expect(keys(enUS).sort()).toEqual(keys(ptBR).sort());
    for (const k of keys(ptBR)) expect(vars(get(enUS, k)), k).toEqual(vars(get(ptBR, k)));
  });
});
