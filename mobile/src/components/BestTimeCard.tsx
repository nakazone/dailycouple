// "Melhor hora para conversar" na tela Hoje.
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';
import { DateTime } from 'luxon';
import { nextOverlap } from '../lib/bestTime';
import { formatTime, type HourCycle } from '../lib/time';
import { currentLocale } from '../i18n';
import { colors, radius, space, type } from '../theme';

type Who = { zone: string; from: number; to: number };

/** Frase principal e a linha do par para a melhor hora de conversar. */
export type BestTime = { line: string; sub: string | null; now: boolean; big: string; small: string };

export function useBestTime(me: Who, partner: Who, partnerName: string, hourCycle: HourCycle): BestTime {
  const { t } = useTranslation();
  const r = nextOverlap(me, partner);
  const loc = currentLocale();
  const f = (d: Date, zone: string) => formatTime(d, zone, loc, hourCycle);
  if (!r) return { line: t('today.bestNone'), sub: null, now: false, big: '—', small: t('today.tiles.bestNone') };
  const today = DateTime.now().setZone(me.zone).startOf('day');
  const tomorrow = DateTime.fromJSDate(r.start).setZone(me.zone).startOf('day') > today;
  return {
    line: r.now
      ? t('today.bestNow', { end: f(r.end, me.zone) })
      : t(tomorrow ? 'today.bestNextTomorrow' : 'today.bestNext', { start: f(r.start, me.zone), end: f(r.end, me.zone) }),
    sub: t('today.bestPartner', { name: partnerName, start: f(r.start, partner.zone), end: f(r.end, partner.zone) }),
    now: r.now,
    // Versão curta para o bloco da Home: a hora em destaque e uma linha embaixo.
    big: r.now ? t('today.tiles.now') : f(r.start, me.zone),
    small: r.now ? t('today.tiles.until', { end: f(r.end, me.zone) }) : t(tomorrow ? 'today.tiles.tomorrowUntil' : 'today.tiles.todayUntil', { end: f(r.end, me.zone) }),
  };
}

export function BestTimeCard({ me, partner, partnerName, hourCycle }: { me: Who; partner: Who; partnerName: string; hourCycle: HourCycle }) {
  const { t } = useTranslation();
  const r = nextOverlap(me, partner);
  const loc = currentLocale();
  const f = (d: Date, zone: string) => formatTime(d, zone, loc, hourCycle);
  let line: string;
  let sub: string | null = null;
  if (!r) line = t('today.bestNone');
  else {
    const today = DateTime.now().setZone(me.zone).startOf('day');
    const startDay = DateTime.fromJSDate(r.start).setZone(me.zone).startOf('day');
    const tomorrow = startDay > today;
    line = r.now
      ? t('today.bestNow', { end: f(r.end, me.zone) })
      : t(tomorrow ? 'today.bestNextTomorrow' : 'today.bestNext', { start: f(r.start, me.zone), end: f(r.end, me.zone) });
    sub = t('today.bestPartner', { name: partnerName, start: f(r.start, partner.zone), end: f(r.end, partner.zone) });
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/account')}
      style={{ backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md, gap: space.xs }}
    >
      <Text style={type.label}>{t('today.bestTime')}</Text>
      <Text style={type.body}>{line}</Text>
      {sub ? <Text style={type.caption}>{sub}</Text> : null}
    </Pressable>
  );
}
