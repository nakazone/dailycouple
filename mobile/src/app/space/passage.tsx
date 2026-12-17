// Passagem do dia (seção 14): escreva agora e o momento chega no horário local do seu par.
// Até lá só você vê; na entrega vira um momento comum no mural de vocês.
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { Card, Chips, ErrorNotice, Header, Section, SmallButton, useLoader, EmptyState } from '../../components/space/kit';
import { Button, Field, Screen } from '../../components/ui';
import { currentLocale } from '../../i18n';
import { nextLocalTime, spaceApi } from '../../lib/space';
import { formatDate } from '../../lib/plans';
import { formatTime } from '../../lib/time';
import { useActiveSpace } from '../../state/session';
import { type } from '../../theme';

const TIMES = ['07:00', '08:00', '12:00', '18:00', '21:00', '22:30'];

export default function Passage() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const list = useLoader(() => spaceApi.listScheduledMoments());
  const [body, setBody] = useState('');
  const [time, setTime] = useState('08:00');
  const [id, setId] = useState(() => Crypto.randomUUID());
  if (!active) return null;
  const { me, partner } = active;
  const loc = currentLocale();
  const [h, m] = time.split(':').map(Number);
  const at = nextLocalTime(h, m, partner.time_zone);
  const both = (d: Date) =>
    t('space.passage.when', {
      partnerTime: `${formatTime(d, partner.time_zone, loc, me.hour_cycle)}, ${formatDate(d, partner.time_zone, loc)}`,
      myTime: `${formatTime(d, me.time_zone, loc, me.hour_cycle)}, ${formatDate(d, me.time_zone, loc)}`,
      name: partner.display_name,
    });

  return (
    <Screen>
      <Header title={t('space.passage.title')} subtitle={t('space.passage.subtitle', { name: partner.display_name })} />
      <Card tone="blush">
        <Field label={t('space.passage.body')} placeholder={t('space.passage.placeholder')} value={body} onChangeText={setBody} multiline maxLength={2000} />
        <Chips label={t('space.passage.at', { name: partner.display_name })} value={time} onChange={setTime} options={TIMES.map((x) => ({ value: x, label: x }))} />
        <Text style={type.caption}>{both(at)}</Text>
        <ErrorNotice msg={list.msg} />
        <Button
          label={t('space.passage.schedule')}
          loading={list.busy}
          disabled={!body.trim()}
          onPress={() =>
            list.run(() => spaceApi.scheduleMoment(id, body.trim(), at.toISOString()), () => {
              setBody('');
              setId(Crypto.randomUUID());
            })
          }
        />
      </Card>
      <Section title={t('space.passage.scheduled')}>
        {(list.data ?? []).length === 0 ? <EmptyState icon="sunrise" tint="peach" text={t('space.passage.none')} /> : null}
        {(list.data ?? []).map((s) => (
          <Card key={s.id}>
            <Text style={type.body}>{s.body}</Text>
            <Text style={type.caption}>{both(new Date(s.deliver_at))}</Text>
            <SmallButton label={t('space.passage.cancel')} tone="muted" onPress={() => list.run(() => spaceApi.cancelScheduledMoment(s.id))} />
          </Card>
        ))}
      </Section>
    </Screen>
  );
}
