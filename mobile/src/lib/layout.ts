// Tamanhos de tela (versão para computador, 20/12/2026). No celular nada muda;
// a partir de 1024 px o app ganha menu lateral e colunas.
import { Platform, useWindowDimensions } from 'react-native';

export const DESKTOP_MIN = 1024;
export const WIDE_MIN = 720;
/** Largura máxima do conteúdo de leitura (formulários, detalhes). */
export const READ_MAX = 760;
/** Largura máxima das telas principais (Hoje, Momentos, Nosso espaço). */
export const PAGE_MAX = 1180;
export const SIDEBAR_W = 264;

export function useLayout() {
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= DESKTOP_MIN;
  const content = desktop ? width - SIDEBAR_W : width;
  return { width, content, desktop, wide: content >= WIDE_MIN };
}

/** Moldura do conteúdo rolável em telas largas: centraliza e limita a largura. */
export function useFrame(kind: 'read' | 'page' = 'read') {
  const { wide, desktop } = useLayout();
  if (!wide) return null;
  return { width: '100%' as const, maxWidth: kind === 'page' ? PAGE_MAX : READ_MAX, alignSelf: 'center' as const, padding: desktop ? 32 : 24 };
}
