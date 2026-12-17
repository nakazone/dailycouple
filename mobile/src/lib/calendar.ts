// "Adicionar ao calendário" (seção 7): gera uma cópia .ics do acordo confirmado, que a pessoa
// escolhe salvar. Não é sincronização: mudanças depois não chegam ao calendário.
import type { Revision } from './plans';

const pad = (n: number) => String(n).padStart(2, '0');
const utcStamp = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

/** Escapa texto conforme RFC 5545. */
export function icsEscape(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Dobra linhas longas (75 caracteres; continuação começa com espaço). */
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 75) {
    out.push(rest.slice(0, 75));
    rest = ' ' + rest.slice(75);
  }
  out.push(rest);
  return out.join('\r\n');
}

export function planToIcs(planId: string, rev: Revision, now = new Date()): string | null {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DailyCouple//Plano//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT'];
  lines.push(`UID:${planId}-${rev.id}@dailycouple.app`, `DTSTAMP:${utcStamp(now)}`);
  if (rev.starts_at) {
    const start = new Date(rev.starts_at);
    const end = new Date(start.getTime() + (rev.duration_minutes ?? 60) * 60_000);
    lines.push(`DTSTART:${utcStamp(start)}`, `DTEND:${utcStamp(end)}`);
  } else if (rev.local_date) {
    const [y, m, d] = rev.local_date.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    lines.push(`DTSTART;VALUE=DATE:${y}${pad(m)}${pad(d)}`, `DTEND;VALUE=DATE:${next.getUTCFullYear()}${pad(next.getUTCMonth() + 1)}${pad(next.getUTCDate())}`);
  } else return null;
  lines.push(`SUMMARY:${icsEscape(rev.activity)}`);
  const desc = [rev.note, rev.link].filter(Boolean).join('\n');
  if (desc) lines.push(`DESCRIPTION:${icsEscape(desc)}`);
  if (rev.link) lines.push(`URL:${rev.link}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Link do Google Agenda com os mesmos dados (usado fora do navegador). */
export function googleCalendarUrl(rev: Revision): string | null {
  let dates: string;
  if (rev.starts_at) {
    const start = new Date(rev.starts_at);
    const end = new Date(start.getTime() + (rev.duration_minutes ?? 60) * 60_000);
    dates = `${utcStamp(start)}/${utcStamp(end)}`;
  } else if (rev.local_date) {
    const [y, m, d] = rev.local_date.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    dates = `${y}${pad(m)}${pad(d)}/${next.getUTCFullYear()}${pad(next.getUTCMonth() + 1)}${pad(next.getUTCDate())}`;
  } else return null;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: rev.activity, dates });
  const details = [rev.note, rev.link].filter(Boolean).join('\n');
  if (details) q.set('details', details);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
