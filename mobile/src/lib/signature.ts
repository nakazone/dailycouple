// Regra que decide se um casal tem arte de assinatura pronta (21/12/2026). Sem dependência
// de React Native para poder ser testada; as artes ficam em components/CoupleSignature.tsx.

export type ArtworkMatch = {
  /** Nomes de perfil aceitos para cada lado, já sem acento e em minúsculas. */
  match: readonly [readonly string[], readonly string[]];
};

/** Primeiro nome, sem acento, sem diferença de maiúsculas. "Letícia Souza" -> "leticia". */
export function signatureKey(name: string): string {
  return (name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .split(/\s+/)[0] ?? '';
}

/** A arte do casal, se houver; a ordem dos dois perfis não importa. */
export function matchArtwork<T extends ArtworkMatch>(arts: readonly T[], a: string, b: string): T | null {
  const x = signatureKey(a);
  const y = signatureKey(b);
  if (!x || !y) return null;
  for (const art of arts) {
    const [l, r] = art.match;
    if ((l.includes(x) && r.includes(y)) || (l.includes(y) && r.includes(x))) return art;
  }
  return null;
}

/** Nomes aceitos por arte. O perfil da Leticia está como "Lê" no app. */
export const SIGNATURE_MATCH = {
  nakaLeticia: [['naka'], ['leticia', 'le']],
} as const satisfies Record<string, ArtworkMatch['match']>;

// Nomes sem arte: quanto cabe em uma linha. Estimativa conservadora para a Fraunces 600
// (largura média de um caractere ~0,6 do tamanho da fonte); erra para o lado de empilhar.
const CHAR_EM = 0.6;
const MIN_SIZE = 15;

export type TextSignatureLayout = { size: number; stacked: boolean };

/**
 * Tamanho e disposição dos nomes em texto: em linha ("Ana ♡ Bia") quando cabe; senão
 * empilhado (nome / símbolo / nome), sem cortar com reticências. O tamanho diminui só o
 * necessário para a palavra mais longa caber na largura, até um mínimo legível.
 */
export function textSignatureLayout(a: string, b: string, maxWidth: number, size: number): TextSignatureLayout {
  const len = (s: string) => Array.from(s.trim()).length;
  const longestWord = Math.max(1, ...[a, b].flatMap((n) => n.trim().split(/\s+/)).map(len));
  const fit = Math.max(MIN_SIZE, Math.min(size, Math.floor(maxWidth / (longestWord * CHAR_EM))));
  const heart = fit * 1.5 + 12;
  const inline = (len(a) + len(b)) * fit * CHAR_EM + heart <= maxWidth;
  return { size: fit, stacked: !inline };
}
