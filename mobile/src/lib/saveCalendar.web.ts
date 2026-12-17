// Navegador: baixa o .ics; o celular oferece abrir no Calendário (Apple, Google, Outlook).
import { planToIcs } from './calendar';
import type { Revision } from './plans';

export async function addToCalendar(planId: string, rev: Revision) {
  const ics = planToIcs(planId, rev);
  if (!ics) return;
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dailycouple-${rev.activity.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40) || 'plano'}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
