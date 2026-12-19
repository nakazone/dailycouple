// Dedicar uma música: busca no Spotify com capas (ou link de outro app), prévia da escolha
// e a dedicatória. Depois de enviar, a playlist do casal é atualizada e volta para Músicas.
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Cover, SPOTIFY_GREEN } from '../../components/music/MusicKit';
import { ErrorNotice, Header } from '../../components/space/kit';
import { Icon } from '../../components/Icon';
import { Button, Field, Screen } from '../../components/ui';
import { errorText } from '../../lib/errorText';
import { spaceApi, useIntegrationStates, type TrackItem } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, radius, shadow, space, type } from '../../theme';

export default function DedicateSong() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const integ = useIntegrationStates();
  const spotifyOn = !!integ.spotify && integ.spotify !== 'not_configured';
  const [q, setQ] = useState('');
  const [tracks, setTracks] = useState<TrackItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [chosen, setChosen] = useState<TrackItem | null>(null);
  const [manual, setManual] = useState(false);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [ded, setDed] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const id = useRef(Crypto.randomUUID()).current;

  // Busca enquanto digita (com pausa curta), só quando o Spotify está configurado.
  useEffect(() => {
    if (!spotifyOn || manual) return;
    const term = q.trim();
    if (term.length < 2) {
      setTracks(null);
      return;
    }
    let alive = true;
    setSearching(true);
    const h = setTimeout(() => {
      spaceApi.spotifySearch(term).then(
        (r) => alive && setTracks(r),
        () => alive && setTracks([]),
      ).finally(() => alive && setSearching(false));
    }, 400);
    return () => {
      alive = false;
      clearTimeout(h);
    };
  }, [q, spotifyOn, manual]);

  if (!active) return null;
  const partner = active.partner.display_name;
  const link = chosen ? chosen.url : url.trim();
  const songTitle = chosen ? chosen.title : title.trim();

  async function send() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await spaceApi.shareMusic(id, link, songTitle || null, ded.trim() || null, null, chosen?.cover ?? null);
      if (r.status !== 'ok') {
        setMsg(t(`spaceStatus.${r.status}`, { defaultValue: t('common.genericError') }));
        return;
      }
      void spaceApi.spotifyPlaylistSync().catch(() => {}); // entra na playlist, se houver
      if (router.canGoBack()) router.back();
      else router.replace('/space/music');
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Header title={t('space.music.new.title')} subtitle={t('space.music.new.subtitle', { name: partner })} />

      {chosen ? (
        <View style={[{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, gap: space.md, alignItems: 'center' }, shadow]}>
          <Cover uri={chosen.cover ?? chosen.image} size={160} rounded={16} />
          <Text style={[type.heading, { textAlign: 'center' }]}>{chosen.title}</Text>
          <Pressable accessibilityRole="button" onPress={() => setChosen(null)} hitSlop={8}>
            <Text style={[type.label, { color: colors.primaryText }]}>{t('space.music.new.change')}</Text>
          </Pressable>
        </View>
      ) : manual || !spotifyOn ? (
        <View style={{ gap: space.md }}>
          <Field label={t('space.music.link')} value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" placeholder="https://..." />
          <Field label={t('space.music.songTitle')} optionalLabel={t('plans.optional')} value={title} onChangeText={setTitle} maxLength={100} />
          {spotifyOn ? (
            <Pressable accessibilityRole="button" onPress={() => setManual(false)} hitSlop={8}>
              <Text style={[type.label, { color: colors.primaryText }]}>{t('space.music.searchSpotify')}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={{ gap: space.sm }}>
          <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 52 }, shadow]}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: SPOTIFY_GREEN, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="music" size={13} color="#fff" />
            </View>
            <TextInput
              accessibilityLabel={t('space.music.searchSpotify')}
              placeholder={t('space.music.new.searchPlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={q}
              onChangeText={setQ}
              autoFocus
              returnKeyType="search"
              style={[type.body, { flex: 1, minHeight: 48, outlineStyle: 'none' } as object]}
            />
            {searching ? <ActivityIndicator color={colors.primary} /> : null}
          </View>
          {tracks?.length === 0 ? <Text style={[type.caption, { textAlign: 'center' }]}>{t('space.watch.noResults')}</Text> : null}
          {(tracks ?? []).map((tr) => (
            <Pressable
              key={tr.url}
              accessibilityRole="button"
              accessibilityLabel={tr.title}
              onPress={() => setChosen(tr)}
              style={({ pressed }) => [
                { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm, borderRadius: radius.md, backgroundColor: pressed ? colors.blush : colors.surface },
                shadow,
              ]}
            >
              <Cover uri={tr.image} size={48} rounded={8} />
              <Text style={[type.label, { flex: 1 }]} numberOfLines={2}>{tr.title}</Text>
              <Icon name="plus" size={20} color={colors.primary} />
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" onPress={() => setManual(true)} hitSlop={8} style={{ alignSelf: 'center', minHeight: 40, justifyContent: 'center' }}>
            <Text style={[type.label, { color: colors.primaryText }]}>{t('space.music.new.otherApp')}</Text>
          </Pressable>
        </View>
      )}

      {chosen || manual || !spotifyOn ? (
        <>
          <Field
            label={t('space.music.dedication')}
            optionalLabel={t('plans.optional')}
            placeholder={t('space.music.new.dedicationPlaceholder')}
            value={ded}
            onChangeText={setDed}
            multiline
            maxLength={500}
          />
          <ErrorNotice msg={msg} />
          <Button label={t('space.music.new.send', { name: partner })} onPress={send} loading={busy} disabled={!link} />
        </>
      ) : null}
    </Screen>
  );
}
