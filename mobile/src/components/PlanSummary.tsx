// Uma revisão de plano nos dois fusos (S10/S12). Visita por data mostra a data local do
// reencontro, sem converter.
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { bothSides, daysUntilVisit, formatLocalDate, type Revision } from '../lib/plans';
import type { HourCycle } from '../lib/time';
import { colors, space, type } from '../theme';

type Props = {
  rev: Revision;
  me: { zone: string; hourCycle: HourCycle };
  partner: { name: string; zone: string };
  compact?: boolean;
};

export function PlanTimes({ rev, me, partner, compact }: Props) {
  const { t } = useTranslation();
  const locale = currentLocale();
  const s = bothSides(rev, me.zone, partner.zone, locale, me.hourCycle);
  if (!s) {
    const days = daysUntilVisit(rev.local_date!, rev.ref_zone!);
    return (
      <View style={{ gap: space.xs }}>
        <Text style={type.body}>{formatLocalDate(rev.local_date!, locale)}</Text>
        <Text style={type.caption}>
          {t('plans.visitDate')}
          {days === 0 ? ` · ${t('plans.today')}` : days > 0 ? ` · ${t('plans.inDays', { count: days })}` : ''}
        </Text>
      </View>
    );
  }
  const dayNote =
    s.partner.dayOffset === 1
      ? t('plans.tomorrowFor', { name: partner.name })
      : s.partner.dayOffset === -1
        ? t('plans.yesterdayFor', { name: partner.name })
        : null;
  return (
    <View style={{ gap: space.xs }}>
      <Text style={compact ? type.body : type.label}>
        {s.me.date} · {t('today.you')} {s.me.time} · {partner.name} {s.partner.time}
      </Text>
      {dayNote ? <Text style={[type.caption, { color: colors.primaryText }]}>{`${s.partner.date} · ${dayNote}`}</Text> : null}
      {!compact && rev.duration_minutes ? (
        <Text style={type.caption}>{t('plans.minutes', { count: rev.duration_minutes })}</Text>
      ) : null}
    </View>
  );
}
