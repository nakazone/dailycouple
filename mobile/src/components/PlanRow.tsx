// Linha de plano da Agenda e de Hoje (referência 03): ícone, atividade, data,
// os dois horários e um selo "Proposta" ou "Combinado".
import { router } from 'expo-router';
import { DateTime } from 'luxon';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { agendaRev, bothSides, type Plan } from '../lib/plans';
import type { HourCycle } from '../lib/time';
import { colors, radius, space, type } from '../theme';
import { Icon } from './Icon';

type Who = { name: string; zone: string };

/** "Hoje, 17 de dezembro" / "Sáb., 19 de dez." no fuso de quem vê. */
export function dayLabel(iso: string, zone: string, t: (k: string) => string): string {
  const loc = currentLocale();
  const today = DateTime.now().setZone(zone).startOf('day');
  const d = DateTime.fromISO(iso, { zone }).setLocale(loc);
  const diff = Math.round(d.startOf('day').diff(today, 'days').days);
  const long = d.toFormat(loc === 'en-US' ? 'LLLL d' : "d 'de' LLLL");
  if (diff === 0) return `${t('agenda.today')}, ${long}`;
  if (diff === 1) return `${t('agenda.tomorrow')}, ${long}`;
  const wd = d.toFormat('ccc');
  return `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${d.toFormat(loc === 'en-US' ? 'LLL d' : "d 'de' LLL")}`;
}

export function PlanRow({
  plan, me, partner, hourCycle, tone = 'white', title,
}: { plan: Plan; me: Who; partner: Who; hourCycle: HourCycle; tone?: 'white' | 'cream'; title?: string }) {
  const { t } = useTranslation();
  const rev = agendaRev(plan);
  if (!rev) return null;
  const confirmed = !!plan.confirmed && !plan.pending;
  const sides = bothSides(rev, me.zone, partner.zone, currentLocale(), hourCycle);
  const day = rev.starts_at ? DateTime.fromISO(rev.starts_at).setZone(me.zone).toISODate()! : rev.local_date;
  const visit = rev.kind === 'in_person';
  const chip = confirmed ? t('agenda.chip.confirmed') : plan.confirmed ? t('agenda.chip.change') : t('agenda.chip.proposed');

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })}
      style={({ pressed }) => [
        {
          flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md,
          backgroundColor: tone === 'cream' ? colors.cream : colors.surface,
          borderWidth: tone === 'cream' ? 0 : 1, borderColor: colors.divider,
        },
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={visit ? 'plane' : rev.link ? 'video' : 'calendarHeart'} size={22} color={colors.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={type.label} numberOfLines={2}>{title ?? rev.activity}</Text>
        {day && !title ? <Text style={type.caption}>{dayLabel(day, me.zone, t)}</Text> : null}
        {sides ? (
          <Text style={type.caption}>
            {`${sides.me.time} ${me.name} · ${sides.partner.time} ${partner.name}`}
            {sides.partner.dayOffset ? ` (${sides.partner.dayOffset > 0 ? t('today.tomorrow') : t('today.yesterday')})` : ''}
          </Text>
        ) : (
          <Text style={type.caption}>{t('agenda.allDay')}</Text>
        )}
        {tone === 'cream' ? null : (
          <View style={{ alignSelf: 'flex-start', marginTop: 4, backgroundColor: confirmed ? colors.cream : colors.blush, borderRadius: radius.pill, paddingHorizontal: space.sm + 4, paddingVertical: 4 }}>
            <Text style={[type.caption, { fontSize: 13, lineHeight: 16, color: confirmed ? colors.text : colors.primary }]}>{chip}</Text>
          </View>
        )}
      </View>
      {tone === 'cream' ? <Icon name="chevron" size={20} color={colors.text} /> : null}
    </Pressable>
  );
}
