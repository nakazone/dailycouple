// S12 - Detalhe do plano (referência 03 · Aceitar proposta e Reencontro): quem propôs, os dois
// horários em destaque, o estado em uma pílula, aceitar ou sugerir outro horário, e a contagem
// e os preparativos quando é presencial.
// Aceitar/recusar sempre se refere à revisão exibida.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Linking, Text, useWindowDimensions, View } from 'react-native';
import { DateTime } from 'luxon';
import { Avatar } from '../../components/Avatar';
import { Icon, type IconName } from '../../components/Icon';
import { PlanTimes } from '../../components/PlanSummary';
import { dayLabel } from '../../components/PlanRow';
import { BackButton, LinkRow } from '../../components/space/kit';
import { TimesCard } from '../../components/TimesCard';
import { currentLocale } from '../../i18n';
import { Button, Notice, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { bothSides, daysUntilVisit, formatLocalDate, type Plan } from '../../lib/plans';
import { useActiveSpace } from '../../state/session';
import { colors, font, radius, space, type } from '../../theme';
import { errorText } from '../../lib/errorText';
import { confirmAction } from '../../lib/confirm';
import { VisitPrep } from '../../components/VisitPrep';
import { addToCalendar } from '../../lib/saveCalendar';
import { spaceApi, useIntegrationStates } from '../../lib/space';

export default function PlanDetail() {
  const { t } = useTranslation();
  // Tela estreita (texto ampliado ou celular pequeno): o layout se reorganiza em vez de espremer.
  const narrow = useWindowDimensions().width < 340;
  const { id } = useLocalSearchParams<{ id: string }>();
  const active = useActiveSpace();
  const [plan, setPlan] = useState<(Plan & { is_past?: boolean }) | null | undefined>(undefined);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const integ = useIntegrationStates();
  const [gcal, setGcal] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPlan((await api.listPlans()).find((p) => p.id === id) ?? null);
    } catch (e) {
      setMsg(errorText(t, e));
    }
  }, [id, t]);
  useFocusEffect(useCallback(() => void load(), [load]));

  if (!active) return null;
  if (plan === null) {
    return (
      <Screen>
        <Button label={t('common.back')} variant="text" onPress={() => router.back()} />
        <Notice>{t('plans.status.unavailable')}</Notice>
      </Screen>
    );
  }
  if (!plan) return null;

  const me = { zone: active.me.time_zone, hourCycle: active.me.hour_cycle };
  const partner = { name: active.partner.display_name, zone: active.partner.time_zone };
  const nameOf = (uid: string) => (uid === active.me.id ? t('today.you') : active.partner.display_name);
  const pending = plan.pending;
  const canAnswer = pending && pending.proposer_id !== active.me.id && plan.state !== 'cancelled';
  const open = plan.state === 'proposed' || plan.state === 'confirmed';

  async function act(fn: () => Promise<{ status: string; plan?: Plan }>) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      if (r.plan) setPlan(r.plan);
      if (r.status !== 'ok') setMsg(t(`plans.status.${r.status}`, t('common.genericError')));
      await load();
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  const rev = pending ?? plan.confirmed ?? plan.latest;
  const visit = rev.kind === 'in_person';
  const who = {
    me: { name: active.me.display_name, zone: active.me.time_zone, city: active.me.city_label },
    partner: { name: active.partner.display_name, zone: active.partner.time_zone, city: active.partner.city_label },
  };
  const dayIso = rev.starts_at ? DateTime.fromISO(rev.starts_at).setZone(me.zone).toISODate()! : rev.local_date!;
  const days = rev.local_date ? daysUntilVisit(rev.local_date, rev.ref_zone ?? me.zone) : daysUntilVisit(dayIso, me.zone);
  const status: { icon: IconName; text: string; tone: string } =
    plan.state === 'cancelled' || plan.state === 'declined'
      ? { icon: 'clock', text: t(`plans.state.${plan.state}`), tone: colors.cream }
      : plan.is_past
        ? { icon: 'clock', text: t('plans.pastDate'), tone: colors.cream }
        : canAnswer
          ? { icon: 'hourglass', text: plan.confirmed ? t('planDetail.changeForYou') : t('planDetail.waitingYou'), tone: colors.blush }
          : pending
            ? { icon: 'hourglass', text: t('plans.waitingPartner', { name: active.partner.display_name }), tone: colors.blush }
            : { icon: 'check', text: t('planDetail.agreed'), tone: colors.cream };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <BackButton fallback="/agenda" />
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={[type.title, narrow ? { fontSize: 20, lineHeight: 26 } : { fontSize: 26, lineHeight: 32 }]}>{visit ? t('planDetail.visitTitle') : t('planDetail.title')}</Text>
          <Text style={type.caption}>{active.partner.city_label ? `${active.partner.display_name} · ${active.partner.city_label}` : active.partner.display_name}</Text>
        </View>
        {narrow ? null : <Avatar name={active.partner.display_name} path={active.partner.avatar_path} size={48} />}
      </View>

      {visit ? (
        <View style={{ backgroundColor: colors.blush, borderRadius: radius.lg, padding: space.lg, gap: space.md }}>
          {plan.is_past || days < 0 ? (
            <Text style={[type.title, { color: colors.primaryText }]}>{t('plans.pastDate')}</Text>
          ) : days === 0 ? (
            <Text style={[type.title, { color: colors.primaryText, fontSize: 40, lineHeight: 46 }]}>{t('plans.today')}</Text>
          ) : (
            <View>
              <Text style={type.heading}>{t('planDetail.left')}</Text>
              <Text style={{ fontFamily: font.semibold, fontSize: 48, lineHeight: 54, color: colors.primaryText }}>{t('planDetail.days', { count: days })}</Text>
            </View>
          )}
          <Text style={type.heading}>{rev.activity}</Text>
          <InfoRow icon="calendar" text={rev.local_date ? formatLocalDate(rev.local_date, currentLocale()) : dayLabel(dayIso, me.zone, t)} />
          {rev.starts_at ? <InfoRow icon="clock" text={`${t('today.you')} ${bothSides(rev, me.zone, partner.zone, currentLocale(), me.hourCycle)!.me.time}`} /> : null}
          {rev.note ? <InfoRow icon="note" text={rev.note} /> : null}
        </View>
      ) : (
        <>
          <Text style={[type.title, { fontSize: 24, lineHeight: 30 }]}>
            {pending ? t('planDetail.proposed', { name: nameOf(pending.proposer_id), activity: rev.activity }) : rev.activity}
          </Text>
          <InfoRow icon="calendar" text={dayLabel(dayIso, me.zone, t)} />
          <TimesCard rev={rev} {...who} hourCycle={me.hourCycle} note={t('plans.tomorrowFor', { name: active.partner.display_name })} />
          {rev.duration_minutes ? <InfoRow icon="clock" text={t('planDetail.duration', { value: durationText(rev.duration_minutes, t) })} /> : null}
          {rev.note ? <InfoRow icon="note" text={rev.note} /> : null}
          {rev.link ? <Button label={t('plans.openLink')} variant="text" icon={<Icon name="video" size={20} color={colors.primary} />} onPress={() => Linking.openURL(rev.link!)} /> : null}
        </>
      )}

      {plan.confirmed && pending ? (
        <View style={{ gap: space.xs, paddingHorizontal: space.xs }}>
          <Text style={type.overline}>{t('planDetail.before')}</Text>
          <PlanTimes compact rev={plan.confirmed} me={me} partner={partner} />
        </View>
      ) : null}

      <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, backgroundColor: status.tone, borderRadius: radius.pill, minHeight: 48, paddingHorizontal: space.md }}>
        <Icon name={status.icon} size={20} color={colors.primary} />
        <Text style={[type.label, { flexShrink: 1 }]}>{status.text}</Text>
      </View>

      {msg ? <Notice tone="danger">{msg}</Notice> : null}

      {canAnswer && !plan.is_past ? (
        <Button label={plan.confirmed ? t('planDetail.acceptChange') : t('planDetail.accept')} onPress={() => act(() => api.respondPlan(pending!.id, 'accept'))} loading={busy} />
      ) : null}
      {open && !plan.is_past ? (
        <Button
          label={t('planDetail.suggest')}
          variant="secondary"
          onPress={() => router.push({ pathname: '/plan/new', params: { planId: plan.id } })}
          disabled={busy}
        />
      ) : null}
      {open && !plan.is_past ? <Text style={[type.caption, { textAlign: 'center', fontStyle: 'italic' }]}>{t('planDetail.reaccept')}</Text> : null}

      {visit && plan.state !== 'cancelled' && plan.state !== 'declined' ? (
        <VisitPrep planId={plan.id} partnerName={active.partner.display_name} />
      ) : null}

      {plan.confirmed && plan.state === 'confirmed' && !plan.is_past ? (
        <View style={{ gap: space.sm }}>
          <LinkRow icon="calendarPlus" title={t('plans.addToCalendar')} hint={t('plans.addToCalendarHint')} onPress={() => void addToCalendar(plan.id, plan.confirmed!)} />
          {integ.google_calendar === 'connected' ? (
            <LinkRow
              icon="calendar"
              title={t('plans.saveGoogle')}
              onPress={async () => {
                setGcal(null);
                try {
                  const r = await spaceApi.googleCalendarSave(plan.id);
                  setGcal(t(`plans.google.${r.status}`, { defaultValue: t('common.genericError') }));
                } catch (e) {
                  setGcal(errorText(t, e));
                }
              }}
            />
          ) : null}
          {gcal ? <Text style={type.caption}>{gcal}</Text> : null}
        </View>
      ) : null}

      {canAnswer && !plan.is_past ? (
        <Button label={t('plans.decline')} variant="text" onPress={() => act(() => api.respondPlan(pending!.id, 'decline'))} disabled={busy} />
      ) : null}
      {open && !plan.is_past ? (
        <Button
          label={t('plans.cancel')}
          variant="text"
          disabled={busy}
          onPress={() =>
            confirmAction({
              title: t('plans.cancel'),
              message: t('plans.cancelConfirm'),
              cancel: t('plans.keep'),
              confirm: t('plans.cancel'),
              onConfirm: () => void act(() => api.cancelPlan(plan.id)),
            })
          }
        />
      ) : null}
    </Screen>
  );
}

function InfoRow({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm + 4 }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={colors.text} />
      </View>
      <Text style={[type.body, { flex: 1 }]}>{text}</Text>
    </View>
  );
}

function durationText(min: number, t: TFunction) {
  if (min % 60 === 0) return t('planDetail.hours', { count: min / 60 });
  if (min > 60) return `${t('planDetail.hours', { count: Math.floor(min / 60) })} ${t('plans.minutes', { count: min % 60 })}`;
  return t('plans.minutes', { count: min });
}
