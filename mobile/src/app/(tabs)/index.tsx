// S07 - Hoje: assinatura, dois horários, compartilhar (ação principal), momento recente e próximo plano.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { CoupleSignature } from '../../components/CoupleSignature';
import { DualClock } from '../../components/DualClock';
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
import { BestTimeCard } from '../../components/BestTimeCard';
import { PushPrompt } from '../../components/PushPrompt';
import { nextVisitDays } from '../../lib/plans';
import { useOutbox } from '../../state/outbox';
import { useActiveSpace, useSession } from '../../state/session';
import { colors, radius, space, touch, type } from '../../theme';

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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: space.lg, gap: space.lg }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: space.xs }}>
            <CoupleSignature a={me.display_name} b={partner.display_name} />
            <Text style={[type.caption, { textAlign: 'center' }]}>{formatDay(new Date(), me.time_zone, currentLocale())}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('today.profile')}
            onPress={() => router.push('/account')}
            style={{ width: touch, height: touch, borderRadius: touch / 2, backgroundColor: colors.beige, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={type.label}>{me.display_name.slice(0, 1).toUpperCase()}</Text>
          </Pressable>
        </View>

        <DualClock
          me={{ name: me.display_name, zone: me.time_zone, city: me.city_label }}
          partner={{ name: partner.display_name, zone: partner.time_zone, city: partner.city_label }}
          hourCycle={me.hour_cycle}
        />

        {visit ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/plan/[id]', params: { id: visit.plan.id } })}
            style={{ alignItems: 'center', gap: space.xs }}
          >
            <Text style={[type.title, { color: colors.primary, textAlign: 'center' }]}>
              {visit.days === 0 ? t('today.visitToday') : visit.days === 1 ? t('today.visitTomorrow') : t('today.visitIn', { count: visit.days })}
            </Text>
            <Text style={type.caption}>{visit.plan.confirmed?.activity}</Text>
          </Pressable>
        ) : null}

        <Button label={t('today.share')} onPress={() => router.push('/moment/new')} icon={<CameraIcon />} />

        <StatusSection status={status} partnerName={partner.display_name} onChoose={chooseStatus} busy={statusBusy} />
        {statusError ? <Notice tone="danger">{statusError}</Notice> : null}

        <PushPrompt partnerName={partner.display_name} />

        {pending.map((p) => (
          <Notice key={p.id} tone={p.state === 'failed' ? 'danger' : 'beige'}>
            {`${t(`moment.state.${p.state}`)}${p.failure ? ` · ${t(`moment.failure.${p.failure}`)}` : ''}`}
          </Notice>
        ))}

        {error ? (
          <Notice>
            <View style={{ gap: space.sm }}>
              <Text style={type.body}>{t('common.offline')}</Text>
              <Button label={t('common.retry')} variant="text" onPress={load} />
            </View>
          </Notice>
        ) : recent && recent.length === 0 ? (
          <View style={{ gap: space.xs }}>
            <Text style={type.label}>{t('today.emptyTitle')}</Text>
            <Text style={type.caption}>{t('today.emptyBody')}</Text>
          </View>
        ) : recent?.[0] ? (
          <MomentCard m={recent[0]} myId={me.id} partnerName={partner.display_name} />
        ) : null}

        {question ? <QuestionCard q={question} partnerName={partner.display_name} /> : null}

        <BestTimeCard
          me={{ zone: me.time_zone, from: me.awake_from ?? 480, to: me.awake_to ?? 1380 }}
          partner={{ zone: partner.time_zone, from: partner.awake_from ?? 480, to: partner.awake_to ?? 1380 }}
          partnerName={partner.display_name}
          hourCycle={me.hour_cycle}
        />

        {/* Próximo plano confirmado (com horário primeiro; senão visita por data). Propostas não entram aqui. */}
        <Pressable
          accessibilityRole="button"
          onPress={() => (next ? router.push({ pathname: '/plan/[id]', params: { id: next.id } }) : router.push('/(tabs)/plans'))}
          style={{ backgroundColor: colors.beige, borderRadius: radius.md, padding: space.md, gap: space.xs }}
        >
          <Text style={type.label}>{next?.confirmed ? next.confirmed.activity : t('today.nextPlan')}</Text>
          {next?.confirmed ? (
            <PlanTimes
              compact
              rev={next.confirmed}
              me={{ zone: me.time_zone, hourCycle: me.hour_cycle }}
              partner={{ name: partner.display_name, zone: partner.time_zone }}
            />
          ) : (
            <Text style={type.caption}>{t('today.noPlan')}</Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function CameraIcon() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={colors.onPrimary} strokeWidth={1.8}>
      <Path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <Circle cx={12} cy={13} r={3.5} />
    </Svg>
  );
}
