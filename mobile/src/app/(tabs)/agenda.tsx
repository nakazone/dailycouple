// Agenda (referência 03 · Nossa semana): semana de segunda a domingo, os dois relógios,
// o reencontro presencial, os planos do dia escolhido e os próximos, e "Combinar horário".
import { useTabInset } from '../../lib/tabInset';
import { router, useFocusEffect } from 'expo-router';
import { DateTime } from 'luxon';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '../../components/AppHeader';
import { DualClock } from '../../components/DualClock';
import { Icon } from '../../components/Icon';
import { PlanRow, dayLabel } from '../../components/PlanRow';
import { LinkRow } from '../../components/space/kit';
import { Button, Notice } from '../../components/ui';
import { currentLocale } from '../../i18n';
import { api } from '../../lib/api';
import { nextVisitDays, planDay, sectionOf, weekDays, type Plan } from '../../lib/plans';
import { useActiveSpace } from '../../state/session';
import { colors, font, radius, space, type } from '../../theme';
import { useFrame } from '../../lib/layout';

export default function Agenda() {
  const tabInset = useTabInset();
  const frame = useFrame();
  const { t } = useTranslation();
  // Tela estreita (texto ampliado ou celular pequeno): o layout se reorganiza em vez de espremer.
  const narrow = useWindowDimensions().width < 340;
  const active = useActiveSpace();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setPlans(await api.listPlans());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  if (!active) return null;
  const { me, partner } = active;
  const zone = me.time_zone;
  const loc = currentLocale();
  const today = DateTime.now().setZone(zone).toISODate()!;
  const days = weekDays(zone);
  const selected = picked ?? today;
  const live = (plans ?? []).filter((p) => sectionOf(p) !== 'past');
  const busy = new Set(live.map((p) => planDay(p, zone)).filter(Boolean) as string[]);
  const onDay = live.filter((p) => planDay(p, zone) === selected);
  const next = live
    .filter((p) => !onDay.includes(p) && (planDay(p, zone) ?? '') >= today)
    .sort((a, b) => (planDay(a, zone) ?? '').localeCompare(planDay(b, zone) ?? ''));
  const visit = plans ? nextVisitDays(plans, zone) : null;
  const who = { me: { name: me.display_name, zone }, partner: { name: partner.display_name, zone: partner.time_zone } };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <ScrollView
        contentContainerStyle={[{ padding: space.lg, paddingTop: space.md, gap: space.lg }, frame, tabInset ? { paddingBottom: tabInset + space.md } : null]}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        <AppHeader me={me.display_name} />
        <Text accessibilityRole="header" style={type.title}>{t('agenda.title')}</Text>

        <ScrollView horizontal={narrow} scrollEnabled={narrow} showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ flexGrow: 1 }}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexGrow: 1, backgroundColor: colors.blush, borderRadius: radius.md, padding: 4 }}>
          {days.map((d) => {
            const dt = DateTime.fromISO(d).setLocale(loc);
            const on = d === selected;
            return (
              <Pressable
                key={d}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={dayLabel(d, zone, t)}
                onPress={() => setPicked(d)}
                style={{ flex: 1, minWidth: narrow ? 48 : undefined, alignItems: 'center', paddingVertical: space.sm, borderRadius: radius.sm, backgroundColor: on ? colors.primary : 'transparent', gap: 2 }}
              >
                <Text style={{ fontFamily: font.regular, fontSize: 13, color: on ? colors.onPrimary : colors.textMuted }}>
                  {dt.toFormat('ccc').replace('.', '')}
                </Text>
                <Text style={{ fontFamily: font.semibold, fontSize: 20, lineHeight: 26, color: on ? colors.onPrimary : d === today ? colors.primary : colors.text }}>
                  {dt.day}
                </Text>
                <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: busy.has(d) ? (on ? colors.onPrimary : colors.primary) : 'transparent' }} />
              </Pressable>
            );
          })}
        </View>
        </ScrollView>

        <DualClock
          me={{ name: me.display_name, zone, city: me.city_label }}
          partner={{ name: partner.display_name, zone: partner.time_zone, city: partner.city_label }}
          hourCycle={me.hour_cycle}
        />

        {visit ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/plan/[id]', params: { id: visit.plan.id } })}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md }}
          >
            <View style={{ alignItems: 'center', minWidth: 64 }}>
              <Text style={{ fontFamily: font.semibold, fontSize: 34, lineHeight: 40, color: colors.primaryText }}>{visit.days}</Text>
              <Text style={[type.caption, { color: colors.primaryText }]}>{t('agenda.days', { count: visit.days })}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={type.overline}>{t('agenda.reunion')}</Text>
              <Text style={type.label} numberOfLines={1}>{visit.plan.confirmed!.activity}</Text>
              <Text style={type.caption}>{dayLabel(planDay(visit.plan, zone)!, zone, t)}</Text>
            </View>
            <Icon name="chevron" size={20} color={colors.text} />
          </Pressable>
        ) : null}

        {error ? <Notice>{t('common.offline')}</Notice> : null}

        <View style={{ gap: space.sm }}>
          <Text style={type.overline}>{dayLabel(selected, zone, t)}</Text>
          {plans && onDay.length === 0 ? <Text style={type.caption}>{t('agenda.free')}</Text> : null}
          {onDay.map((p) => <PlanRow key={p.id} plan={p} {...who} hourCycle={me.hour_cycle} />)}
        </View>

        {next.length ? (
          <View style={{ gap: space.sm }}>
            <Text style={type.overline}>{t('agenda.next')}</Text>
            {next.map((p) => <PlanRow key={p.id} plan={p} {...who} hourCycle={me.hour_cycle} />)}
          </View>
        ) : null}

        <Button label={t('agenda.propose')} icon={<Icon name="calendarPlus" size={22} color={colors.onPrimary} />} onPress={() => router.push('/plan/new')} />

        <View style={{ gap: space.sm }}>
          <LinkRow icon="clock" title={t('agenda.weekLink')} hint={t('agenda.weekHint')} onPress={() => router.push('/space/week')} />
          <LinkRow icon="calendarHeart" title={t('agenda.historyLink')} hint={t('agenda.historyHint')} onPress={() => router.push('/space/plans')} />
          <LinkRow icon="sunrise" title={t('agenda.passageLink')} hint={t('agenda.passageHint')} onPress={() => router.push('/space/passage')} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
