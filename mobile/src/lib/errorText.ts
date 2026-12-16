// Mensagem de erro para a pessoa: "sem conexão" só quando a rede falhou de verdade.
// Nos outros casos mostra o código, para sabermos o que aconteceu.
import type { TFunction } from 'i18next';
import { ApiError } from './http';
import { NetworkError } from './outbox';

export function errorText(t: TFunction, e: unknown): string {
  if (e instanceof NetworkError) return t('common.offline');
  if (e instanceof ApiError) {
    const known = t(`errors.${e.code}`, { defaultValue: '' });
    return known || `${t('common.genericError')} (${e.code}${e.httpStatus ? ` ${e.httpStatus}` : ''})`;
  }
  return `${t('common.genericError')} (${e instanceof Error ? e.message.slice(0, 80) : String(e)})`;
}
