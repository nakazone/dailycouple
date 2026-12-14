// Texto: contagem de caracteres percebidos e limpeza de nomes (RF01, seção 9).

const INVISIBLE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F​‎‏‪-‮⁠-⁯﻿]/g;

/** Mesma regra do servidor (dc_clean_text): sem controles invisíveis, NFC, sem bordas. */
export function cleanText(input: string): string {
  return input.replace(INVISIBLE, '').normalize('NFC').trim();
}

/** Nome de exibição: uma linha, espaços colapsados. Não é chave de identidade. */
export function cleanName(input: string): string {
  return cleanText(input.replace(/[\n\r\t]/g, ' ')).replace(/\s{2,}/g, ' ');
}

type SegmenterCtor = new (locale?: string, opts?: { granularity: 'grapheme' }) => {
  segment(s: string): Iterable<unknown>;
};

/** Conta grafemas (o que a pessoa vê como "um caractere"): é, 👩‍❤️‍👨, 🇧🇷 contam 1. */
export function graphemeCount(input: string): number {
  const Segmenter = (Intl as unknown as { Segmenter?: SegmenterCtor }).Segmenter;
  if (Segmenter) {
    let n = 0;
    for (const _ of new Segmenter(undefined, { granularity: 'grapheme' }).segment(input)) n++;
    return n;
  }
  // Fallback aproximado para motores sem Intl.Segmenter.
  const s = input.normalize('NFC');
  const re =
    /(?:\p{Regional_Indicator}{2})|(?:\P{M}\p{M}*(?:️|⃣)?(?:\p{Emoji_Modifier})?(?:‍\P{M}\p{M}*️?(?:\p{Emoji_Modifier})?)*)/gu;
  return s.match(re)?.length ?? 0;
}

export const MOMENT_TEXT_MAX = 2000;
export const NAME_MAX = 60;
