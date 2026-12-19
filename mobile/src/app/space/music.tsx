// Música (seção 12.1): a trilha do casal. No topo, o que o par está ouvindo (se ele mostra),
// o seu compartilhamento e a playlist; depois as dedicatórias, com player sob demanda.
// Dedicar uma música abre tela própria (/space/music-new).
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, Text, View } from 'react-native';
import { Cover, DarkButton, DedicationCard, NowPlayingHero, SPOTIFY_GREEN, TrackCard } from '../../components/music/MusicKit';
import { EmptyState, ErrorNotice, Header, Section, useLoader } from '../../components/space/kit';
import { Button, Notice, Screen } from '../../components/ui';
import { errorText } from '../../lib/errorText';
import { openAuthorize } from '../../lib/openExternal';
import { spaceApi, useIntegrationStates, type SpotifyNow } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, font, radius, space, type } from '../../theme';

const soft = 'rgba(255,255,255,0.75)';

export default function Music() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const { result } = useLocalSearchParams<{ result?: string }>();
  const list = useLoader(() => spaceApi.listMusic());
  const integ = useIntegrationStates();
  const [sp, setSp] = useState<SpotifyNow | null>(null);
  const [playlist, setPlaylist] = useState<{ url: string; mine: boolean } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const spotifyOn = !!integ.spotify && integ.spotify !== 'not_configured';

  const loadSpotify = useCallback(async () => {
    try {
      const [now, pl] = await Promise.all([spaceApi.spotifyNow(), spaceApi.spotifyPlaylist()]);
      setSp(now);
      setPlaylist(pl);
      // Mantém a playlist em dia com as dedicatórias (quem tem a conta dona consegue adicionar).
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

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setMsg(null);
    try {
      const r = (await fn()) as { status?: string } | undefined;
      if (r?.status && r.status !== 'ok') setMsg(t(`spaceStatus.${r.status}`, { defaultValue: t('common.genericError') }));
      await loadSpotify();
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  const items = list.data ?? [];
  const now = sp?.partner?.sharing ? sp.partner.now : null;

  return (
    <Screen>
      <Header title={t('space.music.title')} icon="music" />

      {result ? (
        <Notice tone={result === 'connected' ? 'blush' : 'danger'}>
          {t(`space.integrations.results.${result}`, { name: 'Spotify', defaultValue: t('space.integrations.results.failed', { name: 'Spotify' }) })}
        </Notice>
      ) : null}

      <TrackCard>
        {now ? (
          <NowPlayingHero now={now} label={t('space.music.home.listening', { name: partner })} />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Cover uri={items[0]?.image} size={64} rounded={12} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: font.semibold, fontSize: 18, lineHeight: 24, color: '#fff' }}>{t('space.music.home.title')}</Text>
              <Text style={{ fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: soft }}>
                {sp?.partner?.sharing
                  ? t('space.music.spotify.nothing', { name: partner })
                  : spotifyOn
                    ? t('space.music.spotify.partnerOff', { name: partner })
                    : t('space.music.subtitle')}
              </Text>
            </View>
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          <DarkButton primary icon="plus" label={t('space.music.home.dedicate')} onPress={() => router.push('/space/music-new')} />
          {playlist ? (
            <DarkButton icon="music" label={t('space.music.spotify.playlist')} onPress={() => void Linking.openURL(playlist.url)} />
          ) : sp?.me.connected ? (
            <DarkButton icon="music" label={t('space.music.spotify.createPlaylist')} disabled={busy} onPress={() => void act(() => spaceApi.spotifyPlaylistSync())} />
          ) : null}
        </View>

        {spotifyOn && sp ? (
          sp.me.connected ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: radius.md, padding: space.sm + 4 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: sp.me.sharing ? SPOTIFY_GREEN : 'rgba(255,255,255,0.4)' }} />
              <Text style={{ flex: 1, fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: soft }}>
                {sp.me.sharing ? t('space.music.hero.sharingOn', { name: partner }) : t('space.music.hero.sharingOff')}
              </Text>
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: sp.me.sharing }} aria-checked={sp.me.sharing}
                accessibilityLabel={t('space.music.spotify.share', { name: partner })}
                disabled={busy}
                onPress={() => void act(() => spaceApi.spotifyShare(!sp.me.sharing))}
                hitSlop={8}
                style={{ paddingHorizontal: space.sm, minHeight: 32, justifyContent: 'center' }}
              >
                <Text style={{ fontFamily: font.semibold, fontSize: 14, color: sp.me.sharing ? '#fff' : SPOTIFY_GREEN }}>
                  {sp.me.sharing ? t('space.music.hero.stop') : t('space.music.hero.show')}
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: space.sm, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: radius.md, padding: space.md }}>
              <Text style={{ fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: soft }}>{t('space.music.spotify.connectHint', { name: partner })}</Text>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void act(async () => openAuthorize(await spaceApi.integrationStart('spotify')))}
                style={({ pressed }) => ({
                  alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: space.md,
                  borderRadius: radius.pill, backgroundColor: pressed ? '#169C46' : SPOTIFY_GREEN,
                })}
              >
                <Text style={{ fontFamily: font.semibold, fontSize: 14, color: '#fff' }}>{t('space.music.spotify.connect')}</Text>
              </Pressable>
            </View>
          )
        ) : null}
      </TrackCard>
      <ErrorNotice msg={msg} />
      <ErrorNotice msg={list.msg} />

      <Section title={t('space.music.dedications')}>
        {items.length === 0 ? (
          <View style={{ gap: space.md }}>
            <EmptyState icon="music" tint="lilac" text={t('space.music.home.empty', { name: partner })} />
            <Button label={t('space.music.home.dedicate')} onPress={() => router.push('/space/music-new')} />
          </View>
        ) : (
          items.map((m) => (
            <DedicationCard key={m.id} m={m} partnerName={partner} onDelete={m.mine ? () => list.run(() => spaceApi.deleteMusic(m.id)) : undefined} />
          ))
        )}
      </Section>

      {sp?.me.connected ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => void act(() => spaceApi.integrationDisconnect('spotify'))}
          style={{ alignSelf: 'center', minHeight: 40, justifyContent: 'center' }}
        >
          <Text style={type.caption}>
            {t('space.music.hero.connected')} · <Text style={{ color: colors.primaryText }}>{t('space.music.hero.disconnect')}</Text>
          </Text>
        </Pressable>
      ) : null}
    </Screen>
  );
}
