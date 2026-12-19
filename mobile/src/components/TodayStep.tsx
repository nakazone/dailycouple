// "Seu passo de hoje" (onda 1 dos benchmarks): a única coisa pendente agora, no topo do Hoje.
// Os líderes (Paired, Agapé) mostram uma ação por dia; aqui a ordem é: responder a pergunta,
// responder a proposta do par, continuar a conversa, reagir ao momento do par. Sem pendências,
// o cartão diz que vocês estão em dia (sem sequência nem cobrança).
import { router, type Href } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import type { DailyQuestion, MomentRow } from '../lib/api';
import type { Plan } from '../lib/plans';
import { colors, radius, space, type } from '../theme';
import { Icon, type IconName } from './Icon';
import { questionText } from './QuestionCard';

export type Step = { key: string; icon: IconName; title: string; body?: string; to: Href } | null;

export function pickStep(
  t: TFunction,
  args: { myId: string; partnerName: string; question: DailyQuestion | null; plans: Plan[] | null; recent: MomentRow[] | null },
): Step {
  const { myId, partnerName: name, question: q, plans, recent } = args;
  if (q && !q.mine) {
    return {
      key: 'answer', icon: 'question', to: '/question',
      title: q.partner_answered ? t('today.step.answerWaiting', { name }) : t('today.step.answer'),
      body: questionText(q),
    };
  }
  const proposal = (plans ?? []).find((p) => p.pending && p.pending.proposer_id !== myId && p.state !== 'cancelled' && p.state !== 'declined');
  if (proposal?.pending) {
    return {
      key: 'proposal', icon: 'calendarHeart', title: t('today.step.proposal', { name }), body: proposal.pending.activity,
      to: { pathname: '/plan/[id]', params: { id: proposal.id } },
    };
  }
  if (q?.mine && q.partner) {
    const replies = q.replies ?? [];
    const last = replies[replies.length - 1];
    if (last && !last.mine) return { key: 'reply', icon: 'note', title: t('today.step.replied', { name }), body: last.body, to: '/question' };
    if (replies.length === 0) return { key: 'talk', icon: 'note', title: t('today.step.talk', { name }), body: q.partner.body, to: '/question' };
  }
  const m = recent?.[0];
  if (m && m.author_id !== myId && !m.my_reaction_active) {
    return {
      key: 'react', icon: 'heart', title: t('today.step.react', { name }), body: m.body ?? undefined,
      to: { pathname: '/moment/[id]', params: { id: m.id } },
    };
  }
  return null;
}

export function TodayStep({ step }: { step: Step }) {
  const { t } = useTranslation();
  if (!step) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs }}>
        <Icon name="check" size={18} color={colors.primary} />
        <Text style={[type.caption, { flex: 1 }]}>{t('today.step.done')}</Text>
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('today.step.label')}: ${step.title}`}
      onPress={() => router.push(step.to)}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md,
        backgroundColor: pressed ? colors.blushStrong : colors.surface, borderWidth: 1.5, borderColor: colors.pink,
      })}
    >
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={step.icon} size={22} color={colors.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.overline, { color: colors.primaryText }]}>{t('today.step.label')}</Text>
        <Text style={type.label} numberOfLines={2}>{step.title}</Text>
        {step.body ? <Text style={type.caption} numberOfLines={2}>{step.body}</Text> : null}
      </View>
      <Icon name="chevron" size={20} color={colors.primary} />
    </Pressable>
  );
}
