// Música (seção 12.1): link + dedicatória. Abre no app de música da pessoa; não tocamos áudio
// nem fingimos integração com o Spotify.
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text } from 'react-native';
import { Card, ErrorNotice, Header, Row, SmallButton, useLoader } from '../../components/space/kit';
import { Field, Screen } from '../../components/ui';
import { spaceApi } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { type } from '../../theme';

export default function Music() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const list = useLoader(() => spaceApi.listMusic());
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [ded, setDed] = useState('');
  const [id, setId] = useState(() => Crypto.randomUUID());
  if (!active) return null;

  return (
    <Screen>
      <Header title={t('space.music.title')} subtitle={t('space.music.subtitle')} />
      <Card tone="blush">
        <Field label={t('space.music.link')} value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" placeholder="https://open.spotify.com/..." />
        <Field label={t('space.music.songTitle')} optionalLabel={t('plans.optional')} value={title} onChangeText={setTitle} maxLength={100} />
        <Field label={t('space.music.dedication')} optionalLabel={t('plans.optional')} value={ded} onChangeText={setDed} multiline maxLength={500} />
        <SmallButton
          label={t('space.music.send')}
          disabled={!url.trim() || list.busy}
          onPress={() =>
            list.run(() => spaceApi.shareMusic(id, url.trim(), title.trim() || null, ded.trim() || null), () => {
              setUrl('');
              setTitle('');
              setDed('');
              setId(Crypto.randomUUID());
            })
          }
        />
      </Card>
      <ErrorNotice msg={list.msg} />
      {(list.data ?? []).length === 0 ? <Text style={type.caption}>{t('space.music.empty')}</Text> : null}
      {(list.data ?? []).map((m) => (
        <Card key={m.id}>
          <Text style={type.label}>{m.title ?? t(`space.music.providers.${m.provider}`, { defaultValue: m.provider })}</Text>
          <Text style={type.caption}>
            {m.mine ? t('space.common.byYou') : t('space.common.byName', { name: active.partner.display_name })} ·{' '}
            {t(`space.music.providers.${m.provider}`, { defaultValue: m.provider })} · {new Date(m.created_at).toLocaleDateString()}
          </Text>
          {m.dedication ? <Text style={type.body}>“{m.dedication}”</Text> : null}
          <Row>
            <SmallButton label={t('space.music.open')} onPress={() => Linking.openURL(m.url)} />
            {m.mine ? <SmallButton label={t('space.common.delete')} tone="muted" onPress={() => list.run(() => spaceApi.deleteMusic(m.id))} /> : null}
          </Row>
        </Card>
      ))}
    </Screen>
  );
}
