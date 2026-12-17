// Desafios e recompensas (seção 10). Desafio só começa com o aceite dos dois; recompensa é um
// acordo do casal, não compra: nada é pago e XP não é moeda.
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { Card, Chips, ErrorNotice, Header, Row, Section, SmallButton, useLoader, EmptyState } from '../../components/space/kit';
import { Button, Field, Notice, Screen } from '../../components/ui';
import { confirmAction } from '../../lib/confirm';
import { fmtDay, localDay, spaceApi, type Challenge, type Reward } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, type } from '../../theme';

function addDays(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return localDay(d);
}

export default function Challenges() {
  const { t, i18n } = useTranslation();
  const active = useActiveSpace();
  const data = useLoader(async () => ({
    challenges: await spaceApi.listChallenges(),
    rewards: await spaceApi.listRewards(),
    progress: await spaceApi.myProgress(),
  }));
  const [cForm, setCForm] = useState(false);
  const [cTitle, setCTitle] = useState('');
  const [goal, setGoal] = useState(7);
  const [days, setDays] = useState(14);
  const [mode, setMode] = useState<Challenge['mode']>('cooperative');
  const [cId, setCId] = useState(() => Crypto.randomUUID());
  const [rForm, setRForm] = useState(false);
  const [rTitle, setRTitle] = useState('');
  const [rKind, setRKind] = useState<Reward['condition_kind']>('none');
  const [rValue, setRValue] = useState('100');
  const [rChallenge, setRChallenge] = useState<string | null>(null);
  const [rId, setRId] = useState(() => Crypto.randomUUID());
  if (!active) return null;
  const partner = active.partner.display_name;
  const game = data.data?.progress?.show_game ?? true;
  const challenges = (data.data?.challenges ?? []).filter((c) => c.state !== 'cancelled');
  const rewards = (data.data?.rewards ?? []).filter((r) => r.state !== 'cancelled');

  return (
    <Screen>
      <Header title={t('space.challenges.title')} subtitle={t('space.challenges.subtitle')} />
      <ErrorNotice msg={data.msg} />

      <Section title={t('space.challenges.challenges')}>
        {!cForm ? <Button label={t('space.challenges.new')} variant="secondary" onPress={() => setCForm(true)} /> : (
          <Card tone="blush">
            <Field label={t('space.challenges.titleLabel')} placeholder={t('space.challenges.titlePlaceholder')} value={cTitle} onChangeText={setCTitle} maxLength={100} />
            <Chips label={t('space.challenges.goal')} value={goal} onChange={setGoal} options={[3, 5, 7, 10, 20, 30].map((g) => ({ value: g, label: String(g) }))} />
            <Chips label={t('space.challenges.duration')} value={days} onChange={setDays} options={[7, 14, 30].map((d) => ({ value: d, label: t('space.challenges.days', { count: d }) }))} />
            <Chips
              label={t('space.challenges.mode')}
              value={mode}
              onChange={setMode}
              options={(['cooperative', 'individual'] as const).map((m) => ({ value: m, label: t(`space.challenges.modes.${m}`) }))}
            />
            <Text style={type.caption}>{t(`space.challenges.modeHints.${mode}`)}</Text>
            <Button
              label={t('space.challenges.propose')}
              loading={data.busy}
              disabled={!cTitle.trim()}
              onPress={() =>
                data.run(() => spaceApi.saveChallenge(cId, null, cTitle.trim(), goal, localDay(), addDays(days - 1), mode), () => {
                  setCForm(false);
                  setCTitle('');
                  setCId(Crypto.randomUUID());
                })
              }
            />
            <Button label={t('common.cancel')} variant="text" onPress={() => setCForm(false)} />
          </Card>
        )}
        {challenges.length === 0 ? <EmptyState icon="trophy" tint="sand" text={t('space.challenges.empty')} /> : null}
        {challenges.map((c) => {
          const me = c.participants.find((p) => p.me);
          const done = c.mode === 'cooperative' ? c.progress.total : c.progress.mine;
          return (
            <Card key={c.id} tone={c.state === 'completed' ? 'beige' : 'white'}>
              <Text style={type.label}>{c.title}</Text>
              <Text style={type.caption}>
                {t(`space.challenges.states.${c.state}`)} · {t(`space.challenges.modes.${c.mode}`)} · {t('space.challenges.until', { date: fmtDay(c.ends_on, i18n.language) })}
              </Text>
              <Bar value={done} max={c.goal_count} />
              <Text style={type.caption}>
                {c.mode === 'cooperative'
                  ? t('space.challenges.progressCoop', { done: c.progress.total, goal: c.goal_count })
                  : t('space.challenges.progressInd', { mine: c.progress.mine, partner: c.progress.partner, name: partner, goal: c.goal_count })}
              </Text>
              {c.steps === 0 && c.state !== 'completed' ? <Text style={type.caption}>{t('space.challenges.noSteps')}</Text> : null}
              <Row>
                {me?.response === 'invited' && c.state === 'proposed' ? (
                  <>
                    <SmallButton label={t('space.actions.accept')} onPress={() => data.run(() => spaceApi.respondChallenge(c.id, me.revision, true))} />
                    <SmallButton label={t('space.actions.decline')} tone="muted" onPress={() => data.run(() => spaceApi.respondChallenge(c.id, me.revision, false))} />
                  </>
                ) : null}
                {c.state === 'proposed' && me?.response === 'accepted' ? <Text style={type.caption}>{t('space.challenges.waiting', { name: partner })}</Text> : null}
                {c.state === 'active' || c.state === 'proposed' ? (
                  <SmallButton
                    label={t('space.challenges.addStep')}
                    onPress={() => router.push({ pathname: '/space/actions', params: { kind: 'ritual', challengeId: c.id, challengeTitle: c.title } })}
                  />
                ) : null}
                {c.mine && (c.state === 'active' || c.state === 'proposed') ? (
                  <SmallButton
                    label={t('space.challenges.cancel')}
                    tone="muted"
                    onPress={() =>
                      confirmAction({
                        title: t('space.challenges.cancel'), message: t('space.challenges.cancelConfirm'), cancel: t('common.cancel'), confirm: t('space.challenges.cancel'),
                        onConfirm: () => void data.run(() => spaceApi.cancelChallenge(c.id)),
                      })
                    }
                  />
                ) : null}
              </Row>
            </Card>
          );
        })}
      </Section>

      <Section title={t('space.challenges.rewards')}>
        <Text style={type.caption}>{t('space.challenges.rewardsHint')}</Text>
        {!rForm ? <Button label={t('space.challenges.newReward')} variant="secondary" onPress={() => setRForm(true)} /> : (
          <Card tone="blush">
            <Field label={t('space.challenges.rewardLabel')} placeholder={t('space.challenges.rewardPlaceholder')} value={rTitle} onChangeText={setRTitle} maxLength={100} />
            <Chips
              label={t('space.challenges.condition')}
              value={rKind}
              onChange={setRKind}
              options={(['none', ...(game ? ['xp_total'] : []), 'challenge'] as Reward['condition_kind'][]).map((k) => ({ value: k, label: t(`space.challenges.conditions.${k}`) }))}
            />
            {rKind === 'xp_total' ? <Field label={t('space.challenges.xpNeeded')} value={rValue} onChangeText={setRValue} keyboardType="number-pad" /> : null}
            {rKind === 'challenge' ? (
              <Chips
                label={t('space.challenges.whichChallenge')}
                value={rChallenge}
                onChange={setRChallenge}
                options={challenges.map((c) => ({ value: c.id, label: c.title }))}
              />
            ) : null}
            <Button
              label={t('space.challenges.propose')}
              loading={data.busy}
              disabled={!rTitle.trim() || (rKind === 'challenge' && !rChallenge) || (rKind === 'xp_total' && !(Number(rValue) > 0))}
              onPress={() =>
                data.run(
                  () => spaceApi.proposeReward(rId, rTitle.trim(), null, rKind, rKind === 'xp_total' ? Number(rValue) : null, rKind === 'challenge' ? rChallenge : null),
                  () => {
                    setRForm(false);
                    setRTitle('');
                    setRId(Crypto.randomUUID());
                  },
                )
              }
            />
            <Button label={t('common.cancel')} variant="text" onPress={() => setRForm(false)} />
          </Card>
        )}
        {rewards.map((r) => (
          <Card key={r.id} tone={r.state === 'redeemed' ? 'beige' : 'white'}>
            <Text style={type.label}>{r.title}</Text>
            <Text style={type.caption}>
              {t(`space.challenges.rewardStates.${r.state}`)} ·{' '}
              {r.condition_kind === 'xp_total'
                ? t('space.challenges.whenXp', { value: r.condition_value })
                : r.condition_kind === 'challenge'
                  ? t('space.challenges.whenChallenge', { title: r.challenge_title ?? '' })
                  : t('space.challenges.conditions.none')}
            </Text>
            {r.needs_review ? <Notice>{t('space.challenges.needsReview')}</Notice> : null}
            <Row>
              {r.state === 'proposed' && !r.i_accepted ? (
                <SmallButton label={t('space.actions.accept')} onPress={() => data.run(() => spaceApi.acceptReward(r.id, r.revision))} />
              ) : null}
              {r.state === 'proposed' && r.i_accepted && !r.partner_accepted ? <Text style={type.caption}>{t('space.challenges.waiting', { name: partner })}</Text> : null}
              {r.state === 'available' && r.condition_met ? (
                <SmallButton label={t('space.challenges.redeem')} onPress={() => data.run(() => spaceApi.claimReward(r.id, Crypto.randomUUID()))} />
              ) : null}
              {r.state === 'available' && !r.condition_met ? <Text style={type.caption}>{t('space.challenges.notYet')}</Text> : null}
              {r.state !== 'redeemed' ? (
                <SmallButton label={t('space.challenges.cancelReward')} tone="muted" onPress={() => data.run(() => spaceApi.cancelReward(r.id))} />
              ) : null}
            </Row>
          </Card>
        ))}
      </Section>
    </Screen>
  );
}

function Bar({ value, max }: { value: number; max: number }) {
  const pct = Math.max(0, Math.min(1, max ? value / max : 0));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max, now: value }} style={{ height: 10, borderRadius: radius.pill, backgroundColor: colors.blushStrong }}>
      <View style={{ width: `${pct * 100}%`, height: 10, borderRadius: radius.pill, backgroundColor: colors.primary }} />
    </View>
  );
}
