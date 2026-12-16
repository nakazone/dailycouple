// Pergunta do dia: responder, ver as duas respostas (a do par só depois da sua) e o histórico.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { questionText } from '../components/QuestionCard';
import { Button, Field, Notice, Screen } from '../components/ui';
import { currentLocale } from '../i18n';
import { api, type DailyQuestion } from '../lib/api';
import { errorText } from '../lib/errorText';
import { useActiveSpace } from '../state/session';
import { colors, radius, space, type } from '../theme';

const MAX = 500;

function dayLabel(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return new Intl.DateTimeFormat(currentLocale(), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

export default function QuestionScreen() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const [q, setQ] = useState<DailyQuestion | null>(null);
  const [history, setHistory] = useState<DailyQuestion[]>([]);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const [today, past] = await Promise.all([api.todayQuestion(), api.questionHistory(null, 30)]);
      setQ(today);
      setHistory(past.filter((h) => h.day !== today?.day));
      setError(null);
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setLoaded(true);
    }
  }, [t]);

  useFocusEffect(useCallback(() => void load(), [load]));

  async function send() {
    if (!q) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.answerQuestion(q.day, body);
      if (r.status === 'day_closed') {
        setError(t('question.dayClosed'));
        await load();
      } else if (r.question) {
        setQ(r.question);
        setBody('');
      }
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  if (!active) return null;
  const partnerName = active.partner.display_name;
  const tooLong = body.trim().length > MAX;

  return (
    <Screen>
      <Button label={t('common.back')} variant="text" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <Text accessibilityRole="header" style={type.title}>{t('question.title')}</Text>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {q ? (
        <View style={{ gap: space.md }}>
          <Text style={[type.title, { color: colors.primary }]}>{questionText(q)}</Text>
          {q.mine ? (
            <>
              <AnswerBlock who={t('today.you')} text={q.mine.body} />
              {q.partner ? (
                <AnswerBlock who={partnerName} text={q.partner.body} />
              ) : (
                <Notice tone="blush">{t('question.waiting', { name: partnerName })}</Notice>
              )}
            </>
          ) : (
            <>
              <Text style={type.caption}>
                {q.partner_answered ? t('question.partnerAnswered', { name: partnerName }) : t('question.hint', { name: partnerName })}
              </Text>
              <Field
                label={t('question.answerLabel')}
                value={body}
                onChangeText={setBody}
                multiline
                maxLength={MAX + 50}
                error={tooLong ? t('moment.tooLong', { max: MAX }) : null}
                hint={t('moment.counter', { count: body.trim().length, max: MAX })}
              />
              <Button label={t('question.send')} onPress={send} loading={busy} disabled={!body.trim() || tooLong} />
            </>
          )}
        </View>
      ) : loaded && !error ? (
        <Text style={type.caption}>{t('question.none')}</Text>
      ) : null}

      {history.length > 0 ? (
        <View style={{ gap: space.md }}>
          <Text accessibilityRole="header" style={type.label}>{t('question.history')}</Text>
          {history.map((h) => (
            <View key={h.day} style={{ backgroundColor: colors.beige, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
              <Text style={type.caption}>{dayLabel(h.day)}</Text>
              <Text style={type.label}>{questionText(h)}</Text>
              {h.mine ? <Text style={type.body}><Text style={type.label}>{t('today.you')}: </Text>{h.mine.body}</Text> : null}
              {h.partner ? <Text style={type.body}><Text style={type.label}>{partnerName}: </Text>{h.partner.body}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

function AnswerBlock({ who, text }: { who: string; text: string }) {
  return (
    <View style={{ backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md, gap: space.xs }}>
      <Text style={type.label}>{who}</Text>
      <Text style={type.body}>{text}</Text>
    </View>
  );
}
