// S12 - Detalhe do plano: acordo vigente e mudança em análise, nos dois horários.
// Aceitar/recusar sempre se refere à revisão exibida.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';
import { PlanTimes } from '../../components/PlanSummary';
import { Button, Notice, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import type { Plan, Revision } from '../../lib/plans';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, type } from '../../theme';
import { errorText } from '../../lib/errorText';
import { confirmAction } from '../../lib/confirm';
import { VisitPrep } from '../../components/VisitPrep';
import { addToCalendar } from '../../lib/saveCalendar';
import { spaceApi, useIntegrationStates } from '../../lib/space';

export default function PlanDetail() {
  const { t } = useTranslation();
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

  const Block = ({ title, rev, tone }: { title: string; rev: Revision; tone: string }) => (
    <View style={{ backgroundColor: tone, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
      <Text style={type.caption}>{title}</Text>
      <PlanTimes rev={rev} me={me} partner={partner} />
      {rev.link ? <Button label={t('plans.openLink')} variant="text" onPress={() => Linking.openURL(rev.link!)} /> : null}
      {rev.note ? <Text style={type.body}>{rev.note}</Text> : null}
      <Text style={type.caption}>{t('plans.proposedBy', { name: nameOf(rev.proposer_id) })}</Text>
    </View>
  );

  return (
    <Screen>
      <Button label={t('common.back')} variant="text" onPress={() => router.back()} />
      <Text accessibilityRole="header" style={type.title}>{(pending ?? plan.confirmed ?? plan.latest).activity}</Text>
      <Text style={type.label}>
        {plan.is_past && plan.state === 'confirmed' ? t('plans.pastDate') : t(`plans.state.${plan.state}`)}
      </Text>

      {plan.confirmed ? <Block title={t('plans.confirmedLabel')} rev={plan.confirmed} tone={colors.blush} /> : null}
      {plan.confirmed && plan.state === 'confirmed' && !plan.is_past ? (
        <>
          <Button label={t('plans.addToCalendar')} variant="secondary" onPress={() => void addToCalendar(plan.id, plan.confirmed!)} />
          <Text style={type.caption}>{t('plans.addToCalendarHint')}</Text>
          {integ.google_calendar === 'connected' ? (
            <Button
              label={t('plans.saveGoogle')}
              variant="secondary"
              disabled={busy}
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
        </>
      ) : null}
      {pending ? (
        <Block title={plan.confirmed ? t('plans.changePending') : t(`plans.state.proposed`)} rev={pending} tone={colors.beige} />
      ) : null}
      {!plan.confirmed && !pending ? <Block title={t(`plans.state.${plan.state}`)} rev={plan.latest} tone={colors.beige} /> : null}

      {(plan.confirmed ?? pending ?? plan.latest).kind === 'in_person' && plan.state !== 'cancelled' ? (
        <VisitPrep planId={plan.id} partnerName={active.partner.display_name} />
      ) : null}

      {msg ? <Notice tone="danger">{msg}</Notice> : null}

      {canAnswer && !plan.is_past ? (
        <>
          <Button label={t('plans.accept')} onPress={() => act(() => api.respondPlan(pending!.id, 'accept'))} loading={busy} />
          <Button label={t('plans.decline')} variant="secondary" onPress={() => act(() => api.respondPlan(pending!.id, 'decline'))} disabled={busy} />
        </>
      ) : pending && open ? (
        <Text style={type.caption}>{t('plans.waitingPartner', { name: active.partner.display_name })}</Text>
      ) : null}

      {open ? (
        <Button
          label={t('plans.suggest')}
          variant={canAnswer ? 'text' : 'secondary'}
          onPress={() => router.push({ pathname: '/plan/new', params: { planId: plan.id } })}
          disabled={busy}
        />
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
