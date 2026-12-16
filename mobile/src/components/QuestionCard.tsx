// Pergunta do dia na tela Hoje (benchmark item 7). Opcional, sem sequência.
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';
import { currentLocale } from '../i18n';
import type { DailyQuestion } from '../lib/api';
import { colors, radius, space, type } from '../theme';

export function questionText(q: DailyQuestion) {
  return currentLocale() === 'pt-BR' ? q.text_pt : q.text_en;
}

export function QuestionCard({ q, partnerName }: { q: DailyQuestion; partnerName: string }) {
  const { t } = useTranslation();
  const state = !q.mine ? (q.partner_answered ? 'partnerWaiting' : 'answer') : q.partner ? 'both' : 'waiting';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/question')}
      style={{ backgroundColor: colors.beige, borderRadius: radius.md, padding: space.md, gap: space.xs }}
    >
      <Text style={type.label}>{t('question.title')}</Text>
      <Text style={type.body}>{questionText(q)}</Text>
      <Text style={[type.caption, state !== 'waiting' && { color: colors.primary }]}>
        {t(`question.card.${state}`, { name: partnerName })}
      </Text>
    </Pressable>
  );
}
