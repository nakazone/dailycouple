// Pergunta do dia: responder, ver as duas respostas (a do par só depois da sua), conversar sobre
// elas (onda 1 dos benchmarks: Paired, Agapé e Couple Joy abrem um papo depois da revelação) e o histórico.
import * as Crypto from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { CategoryChip, questionText } from '../components/QuestionCard';
import { Button, Field, Notice, Screen } from '../components/ui';
import { currentLocale } from '../i18n';
import { api, type DailyQuestion, type QuestionReply } from '../lib/api';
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

  async function skip() {
    if (!q) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.skipQuestion(q.day);
      if (r.question) setQ(r.question);
      if (r.status !== 'ok') setError(t('question.skipNotAllowed'));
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
          {q.category ? <View style={{ alignSelf: 'flex-start' }}><CategoryChip category={q.category} /></View> : null}
          <Text style={[type.title, { color: colors.primaryText }]}>{questionText(q)}</Text>
          {q.mine ? (
            <>
              <AnswerBlock who={t('today.you')} text={q.mine.body} />
              {q.partner ? (
                <>
                  <AnswerBlock who={partnerName} text={q.partner.body} />
                  <Conversation q={q} partnerName={partnerName} onChange={setQ} />
                </>
              ) : (
                <>
                  <Notice tone="blush">{t('question.waiting', { name: partnerName })}</Notice>
                  <RemindButton day={q.day} partnerName={partnerName} />
                </>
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
              {q.can_skip ? <Button label={t('question.skip')} variant="text" onPress={skip} disabled={busy} accessibilityHint={t('question.skipHint', { name: partnerName })} /> : null}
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

const REPLY_MAX = 300;

/** Conversa curta depois que os dois responderam. Mensagens do dia, em balões. */
function Conversation({ q, partnerName, onChange }: { q: DailyQuestion; partnerName: string; onChange: (q: DailyQuestion) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const replies = q.replies ?? [];
  const tooLong = text.trim().length > REPLY_MAX;

  async function send() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api.replyQuestion(Crypto.randomUUID(), q.day, text);
      if (r.status === 'ok' && r.question) {
        onChange(r.question);
        setText('');
      } else {
        setErr(t(`question.talk.${r.status}`));
      }
    } catch (e) {
      setErr(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: space.sm }}>
      <Text accessibilityRole="header" style={[type.overline, { color: colors.primaryText, marginTop: space.sm }]}>{t('question.talk.title')}</Text>
      {replies.length === 0 ? <Text style={type.caption}>{t('question.talk.empty', { name: partnerName })}</Text> : null}
      {replies.map((r) => <Bubble key={r.id} r={r} who={r.mine ? t('today.you') : partnerName} />)}
      {err ? <Notice tone="danger">{err}</Notice> : null}
      <Field
        label={t('question.talk.label')}
        value={text}
        onChangeText={setText}
        multiline
        maxLength={REPLY_MAX + 50}
        error={tooLong ? t('moment.tooLong', { max: REPLY_MAX }) : null}
      />
      <Button label={t('question.talk.send')} variant="secondary" onPress={send} loading={busy} disabled={!text.trim() || tooLong} />
    </View>
  );
}

function Bubble({ r, who }: { r: QuestionReply; who: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`${who}: ${r.body}`}
      style={{
        alignSelf: r.mine ? 'flex-end' : 'flex-start', maxWidth: '85%', paddingHorizontal: space.md, paddingVertical: space.sm,
        borderRadius: radius.md, backgroundColor: r.mine ? colors.blushStrong : colors.cream,
        borderBottomRightRadius: r.mine ? 4 : radius.md, borderBottomLeftRadius: r.mine ? radius.md : 4,
      }}
    >
      <Text style={type.body}>{r.body}</Text>
    </View>
  );
}

/** Lembrar o par de responder: um toque por dia, com aviso genérico (padrão do Couple Joy). */
function RemindButton({ day, partnerName }: { day: string; partnerName: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    api.questionReminded(day).then((r) => r && setState('sent'), () => {});
  }, [day]);
  async function remind() {
    setState('busy');
    setMsg(null);
    try {
      const r = await api.remindQuestion(day);
      if (r.status === 'ok' || r.status === 'already_reminded') setState('sent');
      else { setState('idle'); setMsg(t(`question.remindStatus.${r.status}`, { defaultValue: t('common.genericError'), name: partnerName })); }
    } catch (e) {
      setState('idle');
      setMsg(errorText(t, e));
    }
  }
  if (state === 'sent') return <Text accessibilityLiveRegion="polite" style={[type.caption, { textAlign: 'center' }]}>{t('question.reminded', { name: partnerName })}</Text>;
  return (
    <View style={{ gap: space.xs }}>
      <Button variant="secondary" label={t('question.remind', { name: partnerName })} onPress={remind} loading={state === 'busy'} />
      {msg ? <Text style={[type.caption, { color: colors.danger }]}>{msg}</Text> : null}
    </View>
  );
}
