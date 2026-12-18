// Cuidados (seção 14.2): o que faz bem e o que evitar. Privado fica só com você.
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { Card, Chips, ErrorNotice, Header, Section, SmallButton, useLoader } from '../../components/space/kit';
import { Field, Screen, Segmented } from '../../components/ui';
import { CycleCard } from '../../components/CycleCard';
import { spaceApi, type CareCategory, type Visibility } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { type } from '../../theme';

const CATS: CareCategory[] = ['food', 'comfort', 'gifts', 'avoid', 'other'];

export default function CareScreen() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const list = useLoader(() => spaceApi.listCare());
  const cycle = useLoader(() => spaceApi.myCycle());
  const [cat, setCat] = useState<CareCategory>('food');
  const [vis, setVis] = useState<Visibility>('shared');
  const [body, setBody] = useState('');
  const [id, setId] = useState(() => Crypto.randomUUID());
  if (!active) return null;
  const mine = (list.data ?? []).filter((c) => c.mine);
  const theirs = (list.data ?? []).filter((c) => !c.mine);

  return (
    <Screen>
      <Header title={t('space.care.title')} subtitle={t('space.care.subtitle')} />
      <CycleCard data={cycle.data ?? null} run={cycle.run} partnerName={active.partner.display_name} />
      <ErrorNotice msg={cycle.msg} />
      <Card tone="blush">
        <Chips label={t('space.care.category')} value={cat} onChange={setCat} options={CATS.map((c) => ({ value: c, label: t(`space.care.cats.${c}`) }))} />
        <Field label={t('space.care.body')} placeholder={t(`space.care.placeholders.${cat}`)} value={body} onChangeText={setBody} maxLength={300} />
        <Segmented<Visibility>
          label={t('space.common.visibility')}
          value={vis}
          onChange={setVis}
          options={[
            { value: 'shared', label: t('space.common.shared') },
            { value: 'private', label: t('space.common.private') },
          ]}
        />
        <SmallButton
          label={t('common.save')}
          disabled={!body.trim() || list.busy}
          onPress={() => list.run(() => spaceApi.saveCare(id, vis, cat, body.trim()), () => { setBody(''); setId(Crypto.randomUUID()); })}
        />
      </Card>
      <ErrorNotice msg={list.msg} />
      <Section title={t('space.care.partnerList', { name: active.partner.display_name })}>
        {theirs.length === 0 ? <Text style={type.caption}>{t('space.care.partnerEmpty', { name: active.partner.display_name })}</Text> : null}
        {theirs.map((c) => (
          <Card key={c.id}>
            <Text style={type.caption}>{t(`space.care.cats.${c.category}`)}</Text>
            <Text style={type.body}>{c.body}</Text>
          </Card>
        ))}
      </Section>
      <Section title={t('space.care.mine')}>
        {mine.map((c) => (
          <Card key={c.id} tone={c.visibility === 'private' ? 'beige' : 'white'}>
            <Text style={type.caption}>
              {t(`space.care.cats.${c.category}`)} · {c.visibility === 'private' ? t('space.common.private') : t('space.common.shared')}
            </Text>
            <Text style={type.body}>{c.body}</Text>
            <SmallButton label={t('space.common.delete')} tone="muted" onPress={() => list.run(() => spaceApi.deleteCare(c.id))} />
          </Card>
        ))}
      </Section>
    </Screen>
  );
}
