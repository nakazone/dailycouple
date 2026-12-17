// Fora do navegador: abre o Google Agenda já preenchido (o app nativo da próxima etapa
// poderá salvar o .ics direto).
import { Linking } from 'react-native';
import { googleCalendarUrl } from './calendar';
import type { Revision } from './plans';

export async function addToCalendar(_planId: string, rev: Revision) {
  const url = googleCalendarUrl(rev);
  if (url) await Linking.openURL(url);
}
