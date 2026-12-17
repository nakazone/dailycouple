// Música (seção 12.1): link + dedicatória. Abre no app de música da pessoa; não tocamos áudio
// nem fingimos integração com o Spotify.
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text } from 'react-native';
import { Card, ErrorNotice, Header, Row, SmallButton, useLoader, EmptyState } from '../../components/space/kit';
import { Field, Screen } from '../../components/ui';
import { spaceApi, useIntegrationStates, type TrackItem } from '../../lib/space';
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
  const integ = useIntegrationStates();
  const [q, setQ] = useState('');
  const [tracks, setTracks] = useState<TrackItem[] | null>(null);
  if (!active) return null;
  async function search() {
    try {
      setTracks(await spaceApi.spotifySearch(q.trim()));
    } catch {
      setTracks([]);
    }
  }

  return (
    <Screen>
      <Header title={t('space.music.title')} subtitle={t('space.music.subtitle')} />
      <Card tone="blush">
        {integ.spotify === 'ready' ? (
          <>
            <Field label={t('space.music.searchSpotify')} value={q} onChangeText={setQ} onSubmitEditing={search} returnKeyType="search" />
            <SmallButton label={t('space.watch.search')} disabled={!q.trim()} onPress={search} />
            {tracks?.length === 0 ? <Text style={type.caption}>{t('space.watch.noResults')}</Text> : null}
            {(tracks ?? []).map((tr) => (
              <SmallButton
                key={tr.url}
                tone={url === tr.url ? 'primary' : 'muted'}
                label={tr.title}
                onPress={() => {
                  setUrl(tr.url);
                  setTitle(tr.title);
                }}
              />
            ))}
          </>
        ) : null}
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
      {(list.data ?? []).length === 0 ? <EmptyState icon="music" tint="lilac" text={t('space.music.empty')} /> : null}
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
