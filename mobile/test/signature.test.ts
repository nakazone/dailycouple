import { describe, expect, it } from 'vitest';
import { matchArtwork, signatureKey, SIGNATURE_MATCH, textSignatureLayout } from '../src/lib/signature';

const ARTS = [{ id: 'naka-leticia', match: SIGNATURE_MATCH.nakaLeticia }];
const pick = (a: string, b: string) => matchArtwork(ARTS, a, b)?.id ?? 'texto';

describe('signatureKey', () => {
  it('usa o primeiro nome sem acento', () => {
    expect(signatureKey('Letícia Souza')).toBe('leticia');
    expect(signatureKey('  LÊ ')).toBe('le');
    expect(signatureKey('')).toBe('');
  });
});

describe('arte da assinatura', () => {
  it.each([
    ['Naka', 'Lê'],
    ['Naka', 'Leticia'],
    ['Naka', 'Letícia'],
    ['naka', 'LETICIA'],
    ['Lê', 'Naka'],
    ['Naka Nakazone', 'Letícia Souza'],
    [' Naka ', ' Le '],
  ])('%s + %s usa a arte', (a, b) => expect(pick(a, b)).toBe('naka-leticia'));

  it.each([
    ['Naka', 'Marina'],
    ['Nakamura', 'Leticia'],
    ['Naka', 'Leti'],
    ['Naka', 'Naka'],
    ['Lê', 'Leticia'],
    ['Ana', 'Lê'],
    ['Naka', ''],
    ['', 'Leticia'],
    ['João', 'José'],
    ['さくら', 'ハルト'],
    ['Ana 🌸', 'Bia'],
    ['Maria Eduarda', 'Christopher Alexander'],
  ])('%s + %s mostra os nomes em texto', (a, b) => expect(pick(a, b)).toBe('texto'));
});

describe('nomes em texto', () => {
  it('curtos ficam em uma linha no tamanho pedido', () => {
    expect(textSignatureLayout('Naka', 'Marina', 320, 26)).toEqual({ size: 26, stacked: false });
    expect(textSignatureLayout('J', 'K', 208, 18)).toEqual({ size: 18, stacked: false });
  });
  it('longos empilham sem cortar', () => {
    expect(textSignatureLayout('Maria Eduarda', 'Christopher', 320, 26).stacked).toBe(true);
    expect(textSignatureLayout('Maria Eduarda Albuquerque de Souza', 'Christopher Alexander Montgomery', 320, 26)).toEqual({ size: 26, stacked: true });
  });
  it('palavra muito longa diminui a fonte até caber, com mínimo legível', () => {
    const l = textSignatureLayout('Wolfeschlegelsteinhausen', 'Bartholomew', 320, 26);
    expect(l.stacked).toBe(true);
    expect(l.size).toBeLessThan(26);
    expect(24 * 0.6 * l.size).toBeLessThanOrEqual(320);
    expect(textSignatureLayout('A'.repeat(80), 'B', 208, 18).size).toBe(15);
  });
});
