// Pergunta do dia na tela Hoje (benchmark item 7). Opcional, sem sequência.
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { Icon } from './Icon';
import { currentLocale } from '../i18n';
import type { DailyQuestion } from '../lib/api';
import { colors, radius, space, type } from '../theme';

export function questionText(q: DailyQuestion) {
  return currentLocale() === 'pt-BR' ? q.text_pt : q.text_en;
}

export function CategoryChip({ category }: { category: string }) {
  const { t } = useTranslation();
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: space.sm + 2, paddingVertical: 2 }}>
      <Text style={[type.caption, { fontSize: 12, lineHeight: 18, color: colors.primaryText }]}>{t(`question.categories.${category}`)}</Text>
    </View>
  );
}

export function QuestionCard({ q, partnerName }: { q: DailyQuestion; partnerName: string }) {
  const { t } = useTranslation();
  const state = !q.mine ? (q.partner_answered ? 'partnerWaiting' : 'answer') : q.partner ? 'both' : 'waiting';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/question')}
      style={({ pressed }) => [
        { backgroundColor: pressed ? colors.blushStrong : colors.blush, borderRadius: radius.md, padding: space.md, gap: space.sm, borderWidth: 1, borderColor: colors.blushStrong },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Icon name="question" size={18} color={colors.primary} />
        <Text style={[type.overline, { color: colors.primaryText, flex: 1 }]}>{t('question.title')}</Text>
        {q.category ? <CategoryChip category={q.category} /> : null}
      </View>
      <Text style={[type.heading, { fontSize: 20, lineHeight: 28 }]}>{questionText(q)}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
        <Text style={[type.label, { color: state !== 'waiting' ? colors.primary : colors.textMuted }]}>
          {t(`question.card.${state}`, { name: partnerName })}
        </Text>
        {state !== 'waiting' ? <Icon name="chevron" size={18} color={colors.primary} /> : null}
      </View>
    </Pressable>
  );
}
