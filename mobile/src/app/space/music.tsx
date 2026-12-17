// Música (seção 12.1): dedicatórias com link de qualquer app. Com o Spotify conectado:
// o que o par está ouvindo (se ele escolheu mostrar), a playlist do casal e o player embutido.
import * as Crypto from 'expo-crypto';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import { NowPlayingRow } from '../../components/NowPlaying';
import { SpotifyEmbed } from '../../components/SpotifyEmbed';
import { Card, EmptyState, ErrorNotice, Header, Row, Section, SmallButton, Toggle, useLoader } from '../../components/space/kit';
import { Field, Notice, Screen } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { errorText } from '../../lib/errorText';
import { openAuthorize } from '../../lib/openExternal';
import { spaceApi, spotifyTrackId, useIntegrationStates, type SpotifyNow, type TrackItem } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, type } from '../../theme';

const GREEN = '#1DB954';

export default function Music() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const { result } = useLocalSearchParams<{ result?: string }>();
  const list = useLoader(() => spaceApi.listMusic());
  const integ = useIntegrationStates();
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [ded, setDed] = useState('');
  const [id, setId] = useState(() => Crypto.randomUUID());
  const [q, setQ] = useState('');
  const [tracks, setTracks] = useState<TrackItem[] | null>(null);
  const [sp, setSp] = useState<SpotifyNow | null>(null);
  const [playlist, setPlaylist] = useState<{ url: string; mine: boolean } | null>(null);
  const [spMsg, setSpMsg] = useState<string | null>(null);
  const [spBusy, setSpBusy] = useState(false);
  const spotifyOn = !!integ.spotify && integ.spotify !== 'not_configured';

  const loadSpotify = useCallback(async () => {
    try {
      const [now, pl] = await Promise.all([spaceApi.spotifyNow(), spaceApi.spotifyPlaylist()]);
      setSp(now);
      setPlaylist(pl);
      // Mantém a playlist em dia com as dedicatórias (só quem tem a conta dona consegue adicionar).
      if (pl && now.me.connected) {
        const r = await spaceApi.spotifyPlaylistSync().catch(() => null);
        if (r?.status === 'playlist_missing') setPlaylist(null);
      }
    } catch {
      setSp(null);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void loadSpotify();
      const iv = setInterval(() => void spaceApi.spotifyNow().then(setSp).catch(() => {}), 30_000);
      return () => clearInterval(iv);
    }, [loadSpotify]),
  );

  if (!active) return null;
  const partner = active.partner.display_name;

  async function spotifyAction(fn: () => Promise<unknown>) {
    setSpBusy(true);
    setSpMsg(null);
    try {
      const r = (await fn()) as { status?: string } | undefined;
      if (r?.status && r.status !== 'ok') setSpMsg(t(`spaceStatus.${r.status}`, { defaultValue: t('common.genericError') }));
      await loadSpotify();
    } catch (e) {
      setSpMsg(errorText(t, e));
    } finally {
      setSpBusy(false);
    }
  }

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

      {spotifyOn && sp ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="music" size={16} color="#fff" />
            </View>
            <Text style={type.heading}>{t('space.music.spotify.title')}</Text>
          </View>

          {result ? (
            <Notice tone={result === 'connected' ? 'blush' : 'danger'}>
              {t(`space.integrations.results.${result}`, { name: 'Spotify', defaultValue: t('space.integrations.results.failed', { name: 'Spotify' }) })}
            </Notice>
          ) : null}
          {sp.partner?.sharing ? (
            sp.partner.now ? (
              <NowPlayingRow now={sp.partner.now} partnerName={partner} />
            ) : (
              <Text style={type.caption}>{t('space.music.spotify.nothing', { name: partner })}</Text>
            )
          ) : (
            <Text style={type.caption}>{t('space.music.spotify.partnerOff', { name: partner })}</Text>
          )}

          {sp.me.connected ? (
            <Toggle
              label={t('space.music.spotify.share', { name: partner })}
              hint={t('space.music.spotify.shareHint')}
              value={sp.me.sharing}
              onChange={(on) => void spotifyAction(() => spaceApi.spotifyShare(on))}
            />
          ) : (
            <View style={{ gap: space.sm }}>
              <Text style={type.body}>{t('space.music.spotify.connectHint', { name: partner })}</Text>
              <View style={{ alignSelf: 'flex-start' }}>
                <SmallButton label={t('space.music.spotify.connect')} disabled={spBusy} onPress={() => void spotifyAction(async () => openAuthorize(await spaceApi.integrationStart('spotify')))} />
              </View>
            </View>
          )}

          <View style={{ height: 1, backgroundColor: colors.divider }} />
          <View style={{ gap: 2 }}>
            <Text style={type.label}>{t('space.music.spotify.playlist')}</Text>
            <Text style={type.caption}>{t('space.music.spotify.playlistHint')}</Text>
          </View>
          {playlist ? (
            <View style={{ alignSelf: 'flex-start' }}>
              <SmallButton label={t('space.music.spotify.openPlaylist')} onPress={() => void Linking.openURL(playlist.url)} />
            </View>
          ) : sp.me.connected ? (
            <View style={{ alignSelf: 'flex-start' }}>
              <SmallButton label={t('space.music.spotify.createPlaylist')} disabled={spBusy} onPress={() => void spotifyAction(() => spaceApi.spotifyPlaylistSync())} />
            </View>
          ) : null}
          <ErrorNotice msg={spMsg} />
        </Card>
      ) : null}

      <Card tone="blush">
        {spotifyOn ? (
          <>
            <Field
              label={t('space.music.searchSpotify')}
              value={q}
              onChangeText={setQ}
              onSubmitEditing={search}
              returnKeyType="search"
            />
            <View style={{ alignSelf: 'flex-start' }}>
              <SmallButton label={t('space.watch.search')} disabled={!q.trim()} onPress={search} />
            </View>
            {tracks?.length === 0 ? <Text style={type.caption}>{t('space.watch.noResults')}</Text> : null}
            {tracks && tracks.length > 0 ? <Text style={type.caption}>{t('space.music.searchResults')}</Text> : null}
            {(tracks ?? []).map((tr) => {
              const on = url === tr.url;
              return (
                <Pressable
                  key={tr.url}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    setUrl(tr.url);
                    setTitle(tr.title);
                  }}
                  style={{
                    flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm, borderRadius: radius.sm,
                    backgroundColor: colors.surface, borderWidth: 1.5, borderColor: on ? colors.primary : 'transparent',
                  }}
                >
                  {tr.image ? <Image source={{ uri: tr.image }} style={{ width: 40, height: 40, borderRadius: 6 }} /> : <Icon name="music" />}
                  <Text style={[type.label, { flex: 1 }]} numberOfLines={2}>{tr.title}</Text>
                </Pressable>
              );
            })}
          </>
        ) : null}
        <Field label={t('space.music.link')} value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" placeholder="https://open.spotify.com/..." />
        <Field label={t('space.music.songTitle')} optionalLabel={t('plans.optional')} value={title} onChangeText={setTitle} maxLength={100} />
        <Field label={t('space.music.dedication')} optionalLabel={t('plans.optional')} value={ded} onChangeText={setDed} multiline maxLength={500} />
        <View style={{ alignSelf: 'flex-start' }}>
          <SmallButton
            label={t('space.music.send')}
            disabled={!url.trim() || list.busy}
            onPress={() =>
              list.run(() => spaceApi.shareMusic(id, url.trim(), title.trim() || null, ded.trim() || null), () => {
                setUrl('');
                setTitle('');
                setDed('');
                setTracks(null);
                setQ('');
                setId(Crypto.randomUUID());
                if (playlist && sp?.me.connected) void spaceApi.spotifyPlaylistSync().catch(() => {});
              })
            }
          />
        </View>
      </Card>
      <ErrorNotice msg={list.msg} />

      <Section title={t('space.music.title')}>
        {(list.data ?? []).length === 0 ? <EmptyState icon="music" tint="lilac" text={t('space.music.empty')} /> : null}
        {(list.data ?? []).map((m) => {
          const track = m.provider === 'spotify' ? spotifyTrackId(m.url) : null;
          return (
            <Card key={m.id}>
              <Text style={type.caption}>
                {m.mine ? t('space.common.byYou') : t('space.common.byName', { name: partner })} ·{' '}
                {t(`space.music.providers.${m.provider}`, { defaultValue: m.provider })} · {new Date(m.created_at).toLocaleDateString()}
              </Text>
              {m.dedication ? <Text style={[type.body, { fontSize: 17, lineHeight: 25 }]}>“{m.dedication}”</Text> : null}
              {track ? <SpotifyEmbed trackId={track} title={m.title ?? 'Spotify'} /> : <Text style={type.label}>{m.title ?? t(`space.music.providers.${m.provider}`, { defaultValue: m.provider })}</Text>}
              <Row>
                <SmallButton label={track ? t('space.music.spotify.listenOn') : t('space.music.open')} onPress={() => Linking.openURL(m.url)} />
                {m.mine ? <SmallButton label={t('space.common.delete')} tone="muted" onPress={() => list.run(() => spaceApi.deleteMusic(m.id))} /> : null}
              </Row>
            </Card>
          );
        })}
      </Section>
    </Screen>
  );
}
