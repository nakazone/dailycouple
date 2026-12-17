// Cartas para abrir depois (seção 14.3). Antes da entrega o par vê só que há cartas a caminho,
// sem título nem data. Cancelar antes da entrega impede a revelação.
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { DateTimeField } from '../../components/DateTimeField';
import { Card, ErrorNotice, Header, Row, Section, SmallButton, useLoader } from '../../components/space/kit';
import { Button, Field, Notice, Screen } from '../../components/ui';
import { confirmAction } from '../../lib/confirm';
import { spaceApi, type Letter } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { type } from '../../theme';

function tomorrowAt(h: number) {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(h, 0, 0, 0);
  return d;
}

export default function Letters() {
  const { t, i18n } = useTranslation();
  const active = useActiveSpace();
  const list = useLoader(() => spaceApi.listLetters());
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [occasion, setOccasion] = useState('');
  const [date, setDate] = useState(() => tomorrowAt(0));
  const [time, setTime] = useState(() => tomorrowAt(9));
  const [id, setId] = useState(() => Crypto.randomUUID());
  const [scheduling, setScheduling] = useState<Letter | null>(null);
  if (!active) return null;
  const partner = active.partner.display_name;
  const d = list.data;
  const when = (iso: string) => new Date(iso).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });
  const at = () => {
    const x = new Date(date);
    x.setHours(time.getHours(), time.getMinutes(), 0, 0);
    return x;
  };

  return (
    <Screen>
      <Header title={t('space.letters.title')} subtitle={t('space.letters.subtitle', { name: partner })} />
      {d?.incoming ? <Notice tone="blush">{t('space.letters.incoming', { count: d.incoming, name: partner })}</Notice> : null}

      {!writing ? <Button label={t('space.letters.write')} onPress={() => setWriting(true)} /> : (
        <Card tone="blush">
          <Field label={t('space.letters.titleLabel')} value={title} onChangeText={setTitle} maxLength={100} />
          <Field label={t('space.letters.occasion')} optionalLabel={t('plans.optional')} placeholder={t('space.letters.occasionPlaceholder')} value={occasion} onChangeText={setOccasion} maxLength={60} />
          <Field label={t('space.letters.body')} value={body} onChangeText={setBody} multiline maxLength={2000} />
          <Button
            label={t('space.letters.saveDraft')}
            loading={list.busy}
            disabled={!title.trim() || !body.trim()}
            onPress={() =>
              list.run(() => spaceApi.saveLetter(id, null, title.trim(), body.trim(), occasion.trim() || null), () => {
                setWriting(false);
                setTitle('');
                setBody('');
                setOccasion('');
                setId(Crypto.randomUUID());
              })
            }
          />
          <Button label={t('common.cancel')} variant="text" onPress={() => setWriting(false)} />
        </Card>
      )}

      {scheduling ? (
        <Card tone="beige">
          <Text style={type.label}>{t('space.letters.scheduleTitle', { title: scheduling.title })}</Text>
          <DateTimeField label={t('plans.dateLabel')} mode="date" value={date} onChange={setDate} minimumDate={new Date()} is24Hour={active.me.hour_cycle === 'h23'} />
          <DateTimeField label={t('plans.timeLabel')} mode="time" value={time} onChange={setTime} is24Hour={active.me.hour_cycle === 'h23'} />
          <Text style={type.caption}>{t('space.letters.scheduleHint', { name: partner })}</Text>
          <Button
            label={t('space.letters.schedule')}
            loading={list.busy}
            onPress={() => list.run(() => spaceApi.scheduleLetter(scheduling.id, at().toISOString()), () => setScheduling(null))}
          />
          <Button label={t('common.cancel')} variant="text" onPress={() => setScheduling(null)} />
        </Card>
      ) : null}
      <ErrorNotice msg={list.msg} />

      <Section title={t('space.letters.received')}>
        {(d?.received ?? []).length === 0 ? <Text style={type.caption}>{t('space.letters.noneReceived')}</Text> : null}
        {(d?.received ?? []).map((l) => (
          <Card key={l.id} tone="blush">
            <Text style={type.label}>{l.title}</Text>
            <Text style={type.caption}>
              {l.occasion ? `${l.occasion} · ` : ''}
              {l.delivered_at ? when(l.delivered_at) : ''}
            </Text>
            <Text style={type.body}>{l.body}</Text>
          </Card>
        ))}
      </Section>

      <Section title={t('space.letters.written')}>
        {(d?.written ?? []).map((l) => (
          <Card key={l.id} tone={l.state === 'delivered' ? 'beige' : 'white'}>
            <Text style={type.label}>{l.title}</Text>
            <Text style={type.caption}>
              {l.state === 'scheduled' && l.deliver_at
                ? t('space.letters.scheduledFor', { when: when(l.deliver_at) })
                : l.state === 'delivered' && l.delivered_at
                  ? t('space.letters.deliveredAt', { when: when(l.delivered_at) })
                  : t('space.letters.draft')}
            </Text>
            <Text style={type.body} numberOfLines={3}>{l.body}</Text>
            <Row>
              {l.state === 'draft' ? <SmallButton label={t('space.letters.schedule')} onPress={() => setScheduling(l)} /> : null}
              {l.state === 'scheduled' ? (
                <SmallButton label={t('space.letters.cancelDelivery')} tone="muted" onPress={() => list.run(() => spaceApi.cancelLetter(l.id))} />
              ) : null}
              {l.state !== 'delivered' ? (
                <SmallButton
                  label={t('space.common.delete')}
                  tone="muted"
                  onPress={() =>
                    confirmAction({
                      title: t('space.common.delete'), message: t('space.letters.deleteConfirm'), cancel: t('common.cancel'), confirm: t('space.common.delete'),
                      onConfirm: () => void list.run(() => spaceApi.deleteLetter(l.id)),
                    })
                  }
                />
              ) : null}
            </Row>
          </Card>
        ))}
      </Section>
    </Screen>
  );
}
