// S07 - Hoje (referência 02 + onda 1 dos benchmarks): logo e data, capa do casal com os dois
// ligados pela fita e a hora de cada um, o passo de hoje, a contagem do reencontro,
// "Compartilhar momento" como ação principal, momento recente e plano de hoje.
import { useTabInset } from '../../lib/tabInset';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeartSymbol } from '../../components/HeartSymbol';
import { Icon, type IconName } from '../../components/Icon';
import { AppHeader } from '../../components/AppHeader';
import { Avatar } from '../../components/Avatar';
import { CoupleHero } from '../../components/CoupleHero';
import { pickStep, TodayStep } from '../../components/TodayStep';
import { useBestTime } from '../../components/BestTimeCard';
import { PlanRow } from '../../components/PlanRow';
import { spaceApi, type CoupleContext } from '../../lib/space';
import { DateTime } from 'luxon';
import { MomentCard } from '../../components/MomentCard';
import { Button, Notice } from '../../components/ui';
import { currentLocale } from '../../i18n';
import { api, type CoupleStatus, type DailyQuestion, type Doodle, type MomentRow, type NudgeSummary, type StatusKey } from '../../lib/api';
import { errorText } from '../../lib/errorText';
import { QuestionCard } from '../../components/QuestionCard';
import { StatusSection } from '../../components/StatusSection';
import { formatDay } from '../../lib/time';
import type { Plan } from '../../lib/plans';
import { PushPrompt } from '../../components/PushPrompt';
import { nextEncounter, planDay, sectionOf } from '../../lib/plans';
import { Countdown } from '../../components/Countdown';
import { NudgeButton, NudgeReceived } from '../../components/Nudge';
import { DoodleCard } from '../../components/Doodle';
import { SeasonLine } from '../../components/SeasonLine';
import * as Crypto from 'expo-crypto';
import { MusicHomeCard } from '../../components/music/MusicHomeCard';
import { useOutbox } from '../../state/outbox';
import { useActiveSpace, useSession } from '../../state/session';
import { colors, radius, shadow, space, touch, type } from '../../theme';
import { PAGE_MAX, useLayout } from '../../lib/layout';

export default function Today() {
  const tabInset = useTabInset();
  const { t } = useTranslation();
  const layout = useLayout();
  const { refresh } = useSession();
  const active = useActiveSpace();
  const { items } = useOutbox();
  const [recent, setRecent] = useState<MomentRow[] | null>(null);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [status, setStatus] = useState<CoupleStatus | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [question, setQuestion] = useState<DailyQuestion | null>(null);
  const [nudges, setNudges] = useState<NudgeSummary | null>(null);
  const [doodle, setDoodle] = useState<Doodle | null | undefined>(undefined);
  const [ctx, setCtx] = useState<CoupleContext | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      await refresh();
      const [moments, list] = await Promise.all([api.listMoments(null, 3), api.listPlans()]);
      setRecent(moments);
      setPlans(list);
      setError(false);
      // Extras leves: se falharem, o resto da tela continua.
      const [st, q, nd, cx, dd] = await Promise.allSettled([api.coupleStatus(), api.todayQuestion(), api.nudgeSummary(), spaceApi.coupleContext(), api.doodleSummary()]);
      if (dd.status === 'fulfilled') setDoodle(dd.value.partner);
      if (cx.status === 'fulfilled') setCtx(cx.value);
      if (nd.status === 'fulfilled') setNudges(nd.value);
      if (st.status === 'fulfilled') setStatus(st.value);
      if (q.status === 'fulfilled') setQuestion(q.value);
    } catch {
      setError(true); // sem cache antigo como prova de vínculo (RF09)
    } finally {
      setLoading(false);
    }
  }, [refresh]);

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
  const desktop = layout.desktop;
  const pending = items.filter((i) => i.state !== 'draft' && i.state !== 'published');

  const encounter = plans ? nextEncounter(plans, me.time_zone) : null;
  const todayIso = DateTime.now().setZone(me.time_zone).toISODate();
  const todayPlans = (plans ?? []).filter((p) => p.confirmed && !p.pending && sectionOf(p) === 'upcoming' && planDay(p, me.time_zone) === todayIso);
  const who = { me: { name: me.display_name, zone: me.time_zone }, partner: { name: partner.display_name, zone: partner.time_zone } };

  // Celular: uma coluna, na ordem de sempre. Computador (20/12/2026): o casal no topo,
  // o que fazer agora à esquerda e o que acompanha o dia à direita.
  const top = <>
        <AppHeader me={me.display_name} desktopTitle={t('tabs.today')} date={capitalize(formatDay(new Date(), me.time_zone, currentLocale()))} />
        <SeasonLine myZone={me.time_zone} partnerZone={partner.time_zone} partnerName={partner.display_name} />
        <CoupleHero
          me={{ name: me.display_name, zone: me.time_zone, city: me.city_label, avatar: me.avatar_path }}
          partner={{ name: partner.display_name, zone: partner.time_zone, city: partner.city_label, avatar: partner.avatar_path }}
          hourCycle={me.hour_cycle}
        />
        <BestTimeLine me={me} partner={partner} hourCycle={me.hour_cycle} />
</>;
  const mobile = <>
        {recent && plans ? (
          <TodayStep step={pickStep(t, { myId: me.id, partnerName: partner.display_name, question, plans, recent })} />
        ) : null}
        {plans ? <Countdown encounter={encounter} onEnded={load} /> : null}
        {ctx?.partner ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/space')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md }}
          >
            <Avatar name={partner.display_name} path={partner.avatar_path} size={44} />
            <Text style={[type.body, { flex: 1 }]}>
              {t('today.shared', { name: partner.display_name })}
              {'\n'}
              <Text style={type.label}>{ctx.partner.body}</Text>
            </Text>
            <Text style={[type.label, { color: colors.primaryText }]}>{t('today.seeShared')}</Text>
          </Pressable>
        ) : null}
        <Button
          label={t('today.shareMoment')}
          icon={<Icon name="camera" size={24} color={colors.onPrimary} />}
          onPress={() => router.push('/moment/new')}
        />
        {doodle !== undefined ? <DoodleCard doodle={doodle} partnerName={partner.display_name} /> : null}
        <View style={{ alignItems: 'center' }}>
          <NudgeButton partnerName={partner.display_name} />
        </View>
        <StatusSection
          status={status}
          partnerName={partner.display_name}
          onChoose={chooseStatus}
          busy={statusBusy}
        />
        {statusError ? <Notice tone="danger">{statusError}</Notice> : null}
        {nudges?.partner_last && (!nudges.mine_last || nudges.mine_last < nudges.partner_last) ? (
          <NudgeReceived
            summary={nudges}
            partnerName={partner.display_name}
            onBack={() => void api.sendNudge(Crypto.randomUUID()).then(() => setNudges({ ...nudges, mine_last: new Date().toISOString() }), () => {})}
          />
        ) : null}
        <PushPrompt partnerName={partner.display_name} />
        {pending.map((p) => (
          <Notice key={p.id} tone={p.state === 'failed' ? 'danger' : 'beige'}>
            {`${t(`moment.state.${p.state}`)}${p.failure ? ` · ${t(`moment.failure.${p.failure}`)}` : ''}`}
          </Notice>
        ))}
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text accessibilityRole="header" style={type.overline}>{t('today.latest')}</Text>
            {recent && recent.length > 0 ? (
              <Pressable accessibilityRole="link" onPress={() => router.push('/memories')} hitSlop={8}>
                <Text style={[type.label, { color: colors.primaryText }]}>{t('today.seeAll')}</Text>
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
            <MomentCard m={recent[0]} myId={me.id} partnerName={partner.display_name} avatarPath={recent[0].author_id === me.id ? me.avatar_path : partner.avatar_path} />
          ) : null}
        </View>
        {todayPlans.map((p) => (
          <PlanRow key={p.id} plan={p} {...who} hourCycle={me.hour_cycle} tone="cream" title={t('today.planToday', { activity: p.confirmed!.activity })} />
        ))}
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Quick icon="sunrise" label={t('today.quick.note')} onPress={() => router.push('/space/passage')} />
          <Quick icon="calendarPlus" label={t('today.quick.plan')} onPress={() => router.push('/plan/new')} />
          <Quick icon="mail" label={t('today.quick.letter')} onPress={() => router.push('/space/letters')} />
        </View>
        <MusicHomeCard partnerName={partner.display_name} />
        {question ? <QuestionCard q={question} partnerName={partner.display_name} /> : null}
</>;
  const mainCol = <>
        {recent && plans ? (
          <TodayStep step={pickStep(t, { myId: me.id, partnerName: partner.display_name, question, plans, recent })} />
        ) : null}
        {plans ? <Countdown encounter={encounter} onEnded={load} /> : null}
        {ctx?.partner ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/space')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md }}
          >
            <Avatar name={partner.display_name} path={partner.avatar_path} size={44} />
            <Text style={[type.body, { flex: 1 }]}>
              {t('today.shared', { name: partner.display_name })}
              {'\n'}
              <Text style={type.label}>{ctx.partner.body}</Text>
            </Text>
            <Text style={[type.label, { color: colors.primaryText }]}>{t('today.seeShared')}</Text>
          </Pressable>
        ) : null}
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text accessibilityRole="header" style={type.overline}>{t('today.latest')}</Text>
            {recent && recent.length > 0 ? (
              <Pressable accessibilityRole="link" onPress={() => router.push('/memories')} hitSlop={8}>
                <Text style={[type.label, { color: colors.primaryText }]}>{t('today.seeAll')}</Text>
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
            <MomentCard m={recent[0]} myId={me.id} partnerName={partner.display_name} avatarPath={recent[0].author_id === me.id ? me.avatar_path : partner.avatar_path} />
          ) : null}
        </View>
        {todayPlans.map((p) => (
          <PlanRow key={p.id} plan={p} {...who} hourCycle={me.hour_cycle} tone="cream" title={t('today.planToday', { activity: p.confirmed!.activity })} />
        ))}
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Quick icon="sunrise" label={t('today.quick.note')} onPress={() => router.push('/space/passage')} />
          <Quick icon="calendarPlus" label={t('today.quick.plan')} onPress={() => router.push('/plan/new')} />
          <Quick icon="mail" label={t('today.quick.letter')} onPress={() => router.push('/space/letters')} />
        </View>
</>;
  const sideCol = <>
        {pending.map((p) => (
          <Notice key={p.id} tone={p.state === 'failed' ? 'danger' : 'beige'}>
            {`${t(`moment.state.${p.state}`)}${p.failure ? ` · ${t(`moment.failure.${p.failure}`)}` : ''}`}
          </Notice>
        ))}
        {doodle !== undefined ? <DoodleCard doodle={doodle} partnerName={partner.display_name} /> : null}
        <StatusSection
          status={status}
          partnerName={partner.display_name}
          onChoose={chooseStatus}
          busy={statusBusy}
        />
        {statusError ? <Notice tone="danger">{statusError}</Notice> : null}
        {nudges?.partner_last && (!nudges.mine_last || nudges.mine_last < nudges.partner_last) ? (
          <NudgeReceived
            summary={nudges}
            partnerName={partner.display_name}
            onBack={() => void api.sendNudge(Crypto.randomUUID()).then(() => setNudges({ ...nudges, mine_last: new Date().toISOString() }), () => {})}
          />
        ) : null}
        <View style={{ alignItems: 'center' }}>
          <NudgeButton partnerName={partner.display_name} />
        </View>
        <PushPrompt partnerName={partner.display_name} />
        {question ? <QuestionCard q={question} partnerName={partner.display_name} /> : null}
        <MusicHomeCard partnerName={partner.display_name} />
</>;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <ScrollView
        contentContainerStyle={[{ padding: space.lg, paddingTop: space.md, gap: space.md + 4 }, desktop ? { width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center', padding: space.xl } : null, tabInset ? { paddingBottom: tabInset + space.md } : null]}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        {top}
        {desktop ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.lg }}>
            <View style={{ flex: 1.45, gap: space.md + 4, minWidth: 0 }}>{mainCol}</View>
            <View style={{ flex: 1, gap: space.md + 4, minWidth: 0, maxWidth: 420 }}>{sideCol}</View>
          </View>
        ) : mobile}
      </ScrollView>
    </SafeAreaView>
  );
}

function Quick({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs + 2, minHeight: touch,
        borderRadius: radius.pill, borderWidth: 1, borderColor: colors.divider, backgroundColor: pressed ? colors.blush : colors.surface,
      })}
    >
      <Icon name={icon} size={18} color={colors.primary} />
      <Text style={[type.label, { fontSize: 14 }]}>{label}</Text>
    </Pressable>
  );
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

type Person = { display_name: string; time_zone: string; awake_from?: number | null; awake_to?: number | null };

/** Melhor hora para conversar, em uma linha abaixo dos relógios. */
function BestTimeLine({ me, partner, hourCycle }: { me: Person; partner: Person; hourCycle: 'h23' | 'h12' }) {
  const best = useBestTime(
    { zone: me.time_zone, from: me.awake_from ?? 480, to: me.awake_to ?? 1380 },
    { zone: partner.time_zone, from: partner.awake_from ?? 480, to: partner.awake_to ?? 1380 },
    partner.display_name,
    hourCycle,
  );
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push('/space/week')} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: -space.xs, paddingHorizontal: space.xs }}>
      <Icon name="clock" size={18} color={colors.primary} />
      <Text style={[type.caption, { flex: 1 }]} numberOfLines={2}>
        <Text style={[type.caption, { color: colors.text, fontFamily: type.label.fontFamily }]}>{best.line}</Text>
        {best.sub ? ` ${best.sub}` : ''}
      </Text>
    </Pressable>
  );
}
