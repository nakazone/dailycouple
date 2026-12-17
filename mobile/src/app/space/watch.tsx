// Séries e filmes (seção 12.2): lista do casal com progresso individual. O par só vê seu
// progresso se você compartilhar; com anti-spoiler, a API nem envia onde o par está.
// "Assistimos juntos" só conta para os dois depois que cada um confirma.
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text, TextInput, View } from 'react-native';
import { Card, Chips, ErrorNotice, Header, Row, SmallButton, Toggle, useLoader } from '../../components/space/kit';
import { Button, Field, Screen, styles as ui } from '../../components/ui';
import { epLabel, spaceApi, type WatchEntry } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { space, type } from '../../theme';

export default function Watch() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const list = useLoader(() => spaceApi.listWatch());
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [media, setMedia] = useState<WatchEntry['media_type']>('series');
  const [url, setUrl] = useState('');
  const [id, setId] = useState(() => Crypto.randomUUID());
  if (!active) return null;

  return (
    <Screen>
      <Header title={t('space.watch.title')} subtitle={t('space.watch.subtitle')} />
      {!adding ? <Button label={t('space.watch.add')} onPress={() => setAdding(true)} /> : (
        <Card tone="blush">
          <Chips value={media} onChange={setMedia} options={(['series', 'movie'] as const).map((m) => ({ value: m, label: t(`space.watch.media.${m}`) }))} />
          <Field label={t('space.watch.titleLabel')} value={title} onChangeText={setTitle} maxLength={100} />
          <Field label={t('space.common.link')} optionalLabel={t('plans.optional')} value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" placeholder="https://" />
          <Button
            label={t('common.save')}
            disabled={!title.trim()}
            loading={list.busy}
            onPress={() =>
              list.run(() => spaceApi.saveWatch(id, null, media, title.trim(), url.trim() || null, 'want'), () => {
                setAdding(false);
                setTitle('');
                setUrl('');
                setId(Crypto.randomUUID());
              })
            }
          />
          <Button label={t('common.cancel')} variant="text" onPress={() => setAdding(false)} />
        </Card>
      )}
      <ErrorNotice msg={list.msg} />
      {(list.data ?? []).length === 0 ? <Text style={type.caption}>{t('space.watch.empty')}</Text> : null}
      {(list.data ?? []).map((e) => (
        <Entry key={e.id} e={e} run={list.run} partner={active.partner.display_name} />
      ))}
      <Text style={type.caption}>{t('space.watch.footer')}</Text>
    </Screen>
  );
}

function Entry({ e, run, partner }: { e: WatchEntry; partner: string; run: (fn: () => Promise<unknown>, ok?: () => void) => Promise<void> }) {
  const { t } = useTranslation();
  const next = e.my_last ? { season: e.my_last.season, episode: e.my_last.episode + 1 } : { season: 1, episode: 1 };
  const [season, setSeason] = useState(String(next.season));
  const [episode, setEpisode] = useState(String(next.episode));
  const s = Number(season);
  const ep = Number(episode);
  const valid = e.media_type === 'movie' || (s >= 0 && ep >= 1);
  const pending = e.sessions.filter((x) => x.state === 'proposed');

  return (
    <Card>
      <Text style={type.label}>{e.title}</Text>
      <Text style={type.caption}>
        {t(`space.watch.media.${e.media_type}`)} · {t(`space.watch.states.${e.state}`)}
      </Text>
      <Chips
        value={e.state}
        onChange={(st) => run(() => spaceApi.saveWatch(e.id, e.version, e.media_type, e.title, e.url, st))}
        options={(['want', 'watching', 'done', 'dropped'] as const).map((v) => ({ value: v, label: t(`space.watch.states.${v}`) }))}
      />
      {e.media_type === 'series' ? (
        <>
          <Text style={type.body}>{e.my_last ? t('space.watch.myLast', { ep: epLabel(e.my_last) }) : t('space.watch.notStarted')}</Text>
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
            <Text style={type.label}>{t('space.watch.season')}</Text>
            <TextInput accessibilityLabel={t('space.watch.season')} style={[ui.input, { width: 64 }]} keyboardType="number-pad" value={season} onChangeText={setSeason} />
            <Text style={type.label}>{t('space.watch.episode')}</Text>
            <TextInput accessibilityLabel={t('space.watch.episode')} style={[ui.input, { width: 64 }]} keyboardType="number-pad" value={episode} onChangeText={setEpisode} />
          </View>
          <Row>
            <SmallButton label={t('space.watch.markSeen')} disabled={!valid} onPress={() => run(() => spaceApi.setWatchProgress(e.id, s, ep, true))} />
            <SmallButton label={t('space.watch.watchedTogether')} tone="muted" disabled={!valid} onPress={() => run(() => spaceApi.proposeWatchSession(Crypto.randomUUID(), e.id, s, ep))} />
          </Row>
        </>
      ) : (
        <Row>
          <SmallButton
            label={e.my_movie_seen ? t('space.watch.seenMovie') : t('space.watch.markSeen')}
            tone={e.my_movie_seen ? 'primary' : 'muted'}
            onPress={() => run(() => spaceApi.setWatchProgress(e.id, null, null, !e.my_movie_seen))}
          />
          <SmallButton label={t('space.watch.watchedTogether')} tone="muted" onPress={() => run(() => spaceApi.proposeWatchSession(Crypto.randomUUID(), e.id, null, null))} />
        </Row>
      )}

      {pending.map((x) => (
        <Card key={x.id} tone="beige">
          <Text style={type.body}>
            {t('space.watch.sessionProposed', { unit: x.unit === 'movie' ? t('space.watch.media.movie') : x.unit })}
          </Text>
          {x.i_confirmed ? (
            <Text style={type.caption}>{t('space.watch.waitingPartner', { name: partner })}</Text>
          ) : (
            <Row>
              <SmallButton label={t('space.watch.confirm')} onPress={() => run(() => spaceApi.confirmWatchSession(x.id, true))} />
              <SmallButton label={t('space.watch.notTogether')} tone="muted" onPress={() => run(() => spaceApi.confirmWatchSession(x.id, false))} />
            </Row>
          )}
        </Card>
      ))}

      {e.partner_shares ? (
        <Text style={type.caption}>
          {e.media_type === 'movie'
            ? e.partner_movie_seen ? t('space.watch.partnerSawMovie', { name: partner }) : t('space.watch.partnerNotSeenMovie', { name: partner })
            : e.partner_ahead
              ? t('space.watch.partnerAhead', { name: partner })
              : e.partner_last
                ? t('space.watch.partnerAt', { name: partner, ep: epLabel(e.partner_last) })
                : t('space.watch.partnerNotStarted', { name: partner })}
        </Text>
      ) : (
        <Text style={type.caption}>{t('space.watch.partnerPrivate', { name: partner })}</Text>
      )}
      {e.next_common ? <Text style={type.label}>{t('space.watch.nextCommon', { ep: epLabel(e.next_common) })}</Text> : null}

      <Toggle label={t('space.watch.share', { name: partner })} value={e.my_share} onChange={(v) => run(() => spaceApi.setWatchSharing(e.id, v, e.my_hide_spoilers))} />
      {e.media_type === 'series' ? (
        <Toggle label={t('space.watch.hideSpoilers')} hint={t('space.watch.hideSpoilersHint')} value={e.my_hide_spoilers} onChange={(v) => run(() => spaceApi.setWatchSharing(e.id, e.my_share, v))} />
      ) : null}
      {e.url ? <SmallButton label={t('space.common.openLink')} tone="muted" onPress={() => Linking.openURL(e.url!)} /> : null}
    </Card>
  );
}
