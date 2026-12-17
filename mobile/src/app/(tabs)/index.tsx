// S07 - Hoje: assinatura, dois horários, compartilhar (ação principal), momento recente e próximo plano.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeartSymbol } from '../../components/HeartSymbol';
import { Icon, type IconName } from '../../components/Icon';
import { TodayHero } from '../../components/TodayHero';
import { MomentCard } from '../../components/MomentCard';
import { Button, Notice } from '../../components/ui';
import { currentLocale } from '../../i18n';
import { api, type CoupleStatus, type DailyQuestion, type MomentRow, type StatusKey } from '../../lib/api';
import { errorText } from '../../lib/errorText';
import { QuestionCard } from '../../components/QuestionCard';
import { StatusSection } from '../../components/StatusSection';
import { formatDay } from '../../lib/time';
import type { Plan } from '../../lib/plans';
import { PlanTimes } from '../../components/PlanSummary';
import { PushPrompt } from '../../components/PushPrompt';
import { nextVisitDays } from '../../lib/plans';
import { useOutbox } from '../../state/outbox';
import { useActiveSpace, useSession } from '../../state/session';
import { colors, radius, shadow, space, touch, type } from '../../theme';

export default function Today() {
  const { t } = useTranslation();
  const { refresh } = useSession();
  const active = useActiveSpace();
  const { items } = useOutbox();
  const [recent, setRecent] = useState<MomentRow[] | null>(null);
  const [next, setNext] = useState<Plan | null>(null);
  const [visit, setVisit] = useState<{ days: number; plan: Plan } | null>(null);
  const [status, setStatus] = useState<CoupleStatus | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [question, setQuestion] = useState<DailyQuestion | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      await refresh();
      const [moments, plan, plans] = await Promise.all([api.listMoments(null, 3), api.nextPlan(), api.listPlans()]);
      setRecent(moments);
      setNext(plan);
      setVisit(nextVisitDays(plans, active?.me.time_zone ?? 'UTC'));
      setError(false);
      // Extras leves: se falharem, o resto da tela continua.
      const [st, q] = await Promise.allSettled([api.coupleStatus(), api.todayQuestion()]);
      if (st.status === 'fulfilled') setStatus(st.value);
      if (q.status === 'fulfilled') setQuestion(q.value);
    } catch {
      setError(true); // sem cache antigo como prova de vínculo (RF09)
    } finally {
      setLoading(false);
    }
  }, [refresh, active?.me.time_zone]);

  useFocusEffect(useCallback(() => void load(), [load]));

  async function chooseStatus(k: StatusKey | null) {
    setStatusBusy(true);
    setStatusError(null);
    try {
      const r = await api.setStatus(k);
      setStatus((s) => ({ partner: s?.partner ?? null, mine: r.mine }));
    } catch (e) {
      setStatusError(errorText(t, e));
    } finally {
      setStatusBusy(false);
    }
  }

  if (!active) return null;
  const { me, partner } = active;
  const pending = items.filter((i) => i.state !== 'draft' && i.state !== 'published');

  const visitInfo = visit
    ? {
        label: visit.days === 0 ? t('today.visitToday') : visit.days === 1 ? t('today.visitTomorrow') : t('today.visitIn', { count: visit.days }),
        activity: visit.plan.confirmed?.activity,
        onPress: () => router.push({ pathname: '/plan/[id]', params: { id: visit.plan.id } }),
      }
    : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: space.lg, paddingTop: space.md, gap: space.lg }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={type.overline}>{formatDay(new Date(), me.time_zone, currentLocale())}</Text>
            <Text accessibilityRole="header" style={type.title}>{t('tabs.today')}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('today.profile')}
            onPress={() => router.push('/account')}
            style={[{ width: touch, height: touch, borderRadius: touch / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, shadow]}
          >
            <Text style={[type.label, { color: colors.primary }]}>{me.display_name.slice(0, 1).toUpperCase()}</Text>
          </Pressable>
        </View>

        <TodayHero
          me={{ name: me.display_name, zone: me.time_zone, city: me.city_label, from: me.awake_from ?? 480, to: me.awake_to ?? 1380 }}
          partner={{ name: partner.display_name, zone: partner.time_zone, city: partner.city_label, from: partner.awake_from ?? 480, to: partner.awake_to ?? 1380 }}
          hourCycle={me.hour_cycle}
          visit={visitInfo}
        />

        <View accessibilityLabel={t('today.quickLabel')} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Quick icon="camera" label={t('today.quick.moment')} primary onPress={() => router.push('/moment/new')} />
          <Quick icon="sunrise" label={t('today.quick.note')} onPress={() => router.push('/space/passage')} />
          <Quick icon="calendarPlus" label={t('today.quick.plan')} onPress={() => router.push('/plan/new')} />
          <Quick icon="mail" label={t('today.quick.letter')} onPress={() => router.push('/space/letters')} />
        </View>

        <StatusSection status={status} partnerName={partner.display_name} onChoose={chooseStatus} busy={statusBusy} />
        {statusError ? <Notice tone="danger">{statusError}</Notice> : null}

        <PushPrompt partnerName={partner.display_name} />

        {pending.map((p) => (
          <Notice key={p.id} tone={p.state === 'failed' ? 'danger' : 'beige'}>
            {`${t(`moment.state.${p.state}`)}${p.failure ? ` · ${t(`moment.failure.${p.failure}`)}` : ''}`}
          </Notice>
        ))}

        {question ? <QuestionCard q={question} partnerName={partner.display_name} /> : null}

        {/* Próximo plano confirmado (com horário primeiro; senão visita por data). Propostas não entram aqui. */}
        <Pressable
          accessibilityRole="button"
          onPress={() => (next ? router.push({ pathname: '/plan/[id]', params: { id: next.id } }) : router.push('/space/plans'))}
          style={({ pressed }) => [
            { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: pressed ? colors.blush : colors.surface, borderRadius: radius.md, padding: space.md },
            shadow,
          ]}
        >
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.tint.rose.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="calendarHeart" color={colors.tint.rose.fg} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={type.overline}>{t('today.nextPlanSoon')}</Text>
            <Text style={type.label}>{next?.confirmed ? next.confirmed.activity : t('today.noPlan')}</Text>
            {next?.confirmed ? (
              <PlanTimes
                compact
                rev={next.confirmed}
                me={{ zone: me.time_zone, hourCycle: me.hour_cycle }}
                partner={{ name: partner.display_name, zone: partner.time_zone }}
              />
            ) : null}
          </View>
          <Icon name="chevron" size={20} color={colors.textMuted} />
        </Pressable>

        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text accessibilityRole="header" style={type.overline}>{t('today.latest')}</Text>
            {recent && recent.length > 0 ? (
              <Pressable accessibilityRole="link" onPress={() => router.push('/memories')} hitSlop={8}>
                <Text style={[type.label, { color: colors.primary }]}>{t('today.seeAll')}</Text>
              </Pressable>
            ) : null}
          </View>
          {error ? (
            <Notice>
              <View style={{ gap: space.sm }}>
                <Text style={type.body}>{t('common.offline')}</Text>
                <Button label={t('common.retry')} variant="text" onPress={load} />
              </View>
            </Notice>
          ) : recent && recent.length === 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/moment/new')}
              style={{ alignItems: 'center', gap: space.sm, padding: space.lg, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.pink }}
            >
              <HeartSymbol size={56} />
              <Text style={type.label}>{t('today.emptyTitle')}</Text>
              <Text style={[type.caption, { textAlign: 'center' }]}>{t('today.emptyBody')}</Text>
            </Pressable>
          ) : recent?.[0] ? (
            <MomentCard m={recent[0]} myId={me.id} partnerName={partner.display_name} />
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Quick({ icon, label, onPress, primary }: { icon: IconName; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ alignItems: 'center', gap: space.xs, width: 76 }}>
      {({ pressed }) => (
        <>
          <View
            style={[
              { width: 60, height: 60, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? (pressed ? colors.primaryPressed : colors.primary) : pressed ? colors.blush : colors.surface },
              shadow,
            ]}
          >
            <Icon name={icon} size={26} color={primary ? colors.onPrimary : colors.primary} />
          </View>
          <Text style={[type.caption, { fontSize: 13, color: colors.text }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}
