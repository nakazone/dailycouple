// S07 - Hoje. Logo e data, a capa do casal com a hora de cada um, o passo de hoje e, desde
// 21/12/2026 (Naka, com os benchmarks Couple Joy, Cupla e Paired), tudo em cartões: atalhos em
// quadrados, uma grade com reencontro, melhor hora, status e "Pensando em você", e os cartões
// de pergunta, momento, bilhete e música.
import { useTabInset } from '../../lib/tabInset';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeartSymbol } from '../../components/HeartSymbol';
import { AppHeader } from '../../components/AppHeader';
import { Avatar } from '../../components/Avatar';
import { CoupleHero } from '../../components/CoupleHero';
import { CoupleSignature } from '../../components/CoupleSignature';
import { pickStep, TodayStep } from '../../components/TodayStep';
import { useBestTime } from '../../components/BestTimeCard';
import { BestTimeTile, QuickActions, ReunionTile, SectionTitle, StatusTile } from '../../components/home/HomeTiles';
import { PlanRow } from '../../components/PlanRow';
import { spaceApi, type CoupleContext } from '../../lib/space';
import { DateTime } from 'luxon';
import { MomentCard } from '../../components/MomentCard';
import { Button, Notice } from '../../components/ui';
import { currentLocale } from '../../i18n';
import { api, type CoupleStatus, type DailyQuestion, type Doodle, type MomentRow, type NudgeSummary, type StatusKey } from '../../lib/api';
import { errorText } from '../../lib/errorText';
import { QuestionCard } from '../../components/QuestionCard';
import { StatusPicker } from '../../components/StatusSection';
import { formatDay } from '../../lib/time';
import type { Plan } from '../../lib/plans';
import { PushPrompt } from '../../components/PushPrompt';
import { nextEncounter, planDay, sectionOf } from '../../lib/plans';
import { NudgeButton, NudgeReceived } from '../../components/Nudge';
import { DoodleCard } from '../../components/Doodle';
import { SeasonLine } from '../../components/SeasonLine';
import * as Crypto from 'expo-crypto';
import { MusicHomeCard } from '../../components/music/MusicHomeCard';
import { useOutbox } from '../../state/outbox';
import { useActiveSpace, useSession } from '../../state/session';
import { colors, radius, shadow, space, type } from '../../theme';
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
  const [statusOpen, setStatusOpen] = useState(false);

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
      setStatusOpen(false);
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

  const best = useBestTime(
    { zone: me.time_zone, from: me.awake_from ?? 480, to: me.awake_to ?? 1380 },
    { zone: partner.time_zone, from: partner.awake_from ?? 480, to: partner.awake_to ?? 1380 },
    partner.display_name,
    me.hour_cycle,
  );

  const top = <>
        <AppHeader
          desktopTitle={t('tabs.today')}
          brand={<CoupleSignature a={me.display_name} b={partner.display_name} maxWidth={Math.min(280, layout.width - 48)} align="left" />}
          date={capitalize(formatDay(new Date(), me.time_zone, currentLocale()))} />
        <SeasonLine myZone={me.time_zone} partnerZone={partner.time_zone} partnerName={partner.display_name} />
        <CoupleHero
          me={{ name: me.display_name, zone: me.time_zone, city: me.city_label, avatar: me.avatar_path }}
          partner={{ name: partner.display_name, zone: partner.time_zone, city: partner.city_label, avatar: partner.avatar_path }}
          hourCycle={me.hour_cycle}
        />
</>;
  const notices = <>
        {pending.map((p) => (
          <Notice key={p.id} tone={p.state === 'failed' ? 'danger' : 'beige'}>
            {`${t(`moment.state.${p.state}`)}${p.failure ? ` · ${t(`moment.failure.${p.failure}`)}` : ''}`}
          </Notice>
        ))}
        {nudges?.partner_last && (!nudges.mine_last || nudges.mine_last < nudges.partner_last) ? (
          <NudgeReceived
            summary={nudges}
            partnerName={partner.display_name}
            onBack={() => void api.sendNudge(Crypto.randomUUID()).then(() => setNudges({ ...nudges, mine_last: new Date().toISOString() }), () => {})}
          />
        ) : null}
</>;
  const step = recent && plans ? (
    <TodayStep step={pickStep(t, { myId: me.id, partnerName: partner.display_name, question, plans, recent })} />
  ) : null;
  // Grade 2 x 2 de cartões: o que muda durante o dia.
  const grid = <>
        <View style={{ gap: space.sm + 4 }}>
          <View style={{ flexDirection: 'row', gap: space.sm + 4 }}>
            <Cell>{plans ? <ReunionTile encounter={encounter} onEnded={load} /> : null}</Cell>
            <Cell><BestTimeTile best={best} /></Cell>
          </View>
          <View style={{ flexDirection: 'row', gap: space.sm + 4 }}>
            <Cell><StatusTile status={status} partnerName={partner.display_name} open={statusOpen} onToggle={() => setStatusOpen((o) => !o)} /></Cell>
            <Cell><NudgeButton tile partnerName={partner.display_name} /></Cell>
          </View>
        </View>
        {statusOpen ? (
          <View style={[{ backgroundColor: colors.surface, borderRadius: radius.md, padding: space.md, gap: space.sm }, shadow]}>
            <Text style={type.label}>{t('status.setMine')}</Text>
            <StatusPicker mine={status?.mine?.key ?? null} busy={statusBusy} onChoose={chooseStatus} />
          </View>
        ) : null}
        {statusError ? <Notice tone="danger">{statusError}</Notice> : null}
</>;
  const shared = ctx?.partner ? (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/space')}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.md, padding: space.md }, shadow]}
    >
      <Avatar name={partner.display_name} path={partner.avatar_path} size={44} />
      <Text style={[type.body, { flex: 1 }]}>
        {t('today.shared', { name: partner.display_name })}
        {'\n'}
        <Text style={type.label}>{ctx.partner.body}</Text>
      </Text>
      <Text style={[type.label, { color: colors.primaryText }]}>{t('today.seeShared')}</Text>
    </Pressable>
  ) : null;
  const latest = (
    <View style={{ gap: space.sm + 4 }}>
      <SectionTitle title={t('today.latest')} action={recent && recent.length > 0 ? t('today.seeAll') : undefined} onAction={() => router.push('/memories')} />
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
  );
  const planCards = todayPlans.map((p) => (
    <PlanRow key={p.id} plan={p} {...who} hourCycle={me.hour_cycle} tone="cream" title={t('today.planToday', { activity: p.confirmed!.activity })} />
  ));
  const questionCard = question ? <QuestionCard q={question} partnerName={partner.display_name} /> : null;
  const doodleCard = doodle !== undefined ? <DoodleCard doodle={doodle} partnerName={partner.display_name} /> : null;

  // Celular: uma coluna de cartões. Computador: o casal no topo, o que fazer agora à
  // esquerda e o que acompanha o dia à direita.
  const mobile = <>
        {notices}
        {step}
        <QuickActions />
        {grid}
        {planCards}
        {shared}
        {questionCard}
        {latest}
        {doodleCard}
        <MusicHomeCard partnerName={partner.display_name} />
        <PushPrompt partnerName={partner.display_name} />
</>;
  const mainCol = <>
        {step}
        <QuickActions />
        {grid}
        {planCards}
        {latest}
</>;
  const sideCol = <>
        {notices}
        {shared}
        {questionCard}
        {doodleCard}
        <MusicHomeCard partnerName={partner.display_name} />
        <PushPrompt partnerName={partner.display_name} />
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

/** Metade exata da linha da grade, seja qual for o conteúdo. */
function Cell({ children }: { children: ReactNode }) {
  return <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, flexDirection: 'row' }}>{children}</View>;
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
