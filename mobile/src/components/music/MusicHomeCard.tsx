// Card "Música de vocês" na Home: o que o par está ouvindo agora (se ele mostra), senão a
// última dedicatória; atalhos para dedicar e para a playlist do casal.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../Icon';
import { Linking, Pressable, Text, View } from 'react-native';
import { spaceApi, type MusicShare, type SpotifyNow } from '../../lib/space';
import { font, space, type } from '../../theme';
import { Cover, DarkButton, NowPlayingHero, SPOTIFY_GREEN, TrackCard } from './MusicKit';

export function MusicHomeCard({ partnerName }: { partnerName: string }) {
  const { t } = useTranslation();
  const [sp, setSp] = useState<SpotifyNow | null>(null);
  const [last, setLast] = useState<MusicShare | null | undefined>(undefined);
  const [playlist, setPlaylist] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      const load = () => {
        void spaceApi.spotifyNow().then((v) => alive && setSp(v), () => alive && setSp(null));
      };
      load();
      void spaceApi.listMusic().then((l) => alive && setLast(l[0] ?? null), () => alive && setLast(null));
      void spaceApi.spotifyPlaylist().then((p) => alive && setPlaylist(p?.url ?? null), () => {});
      const iv = setInterval(load, 30_000);
      return () => {
        alive = false;
        clearInterval(iv);
      };
    }, []),
  );

  if (last === undefined) return null;
  const now = sp?.partner?.sharing ? sp.partner.now : null;

  return (
    <TrackCard>
      {/* O cartão tem botões dentro; por isso o link para a tela de músicas fica só no título. */}
      <Pressable accessibilityRole="link" onPress={() => router.push('/space/music')} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 32 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: SPOTIFY_GREEN }} />
        <Text style={[type.overline, { color: 'rgba(255,255,255,0.75)', flex: 1 }]}>{t('space.music.home.title')}</Text>
        <Icon name="chevron" size={18} color="rgba(255,255,255,0.75)" />
      </Pressable>

      {now ? (
        <NowPlayingHero now={now} label={t('space.music.home.listening', { name: partnerName })} />
      ) : last ? (
        <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
          <Cover uri={last.image} size={64} rounded={12} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.overline, { color: SPOTIFY_GREEN }]} numberOfLines={1}>
              {last.mine ? t('space.music.home.lastMine') : t('space.music.home.lastFrom', { name: partnerName })}
            </Text>
            <Text style={{ fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: '#fff' }} numberOfLines={1}>
              {last.title ?? t(`space.music.providers.${last.provider}`, { defaultValue: last.provider })}
            </Text>
            {last.dedication ? (
              <Text style={{ fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.8)', fontStyle: 'italic' }} numberOfLines={2}>
                “{last.dedication}”
              </Text>
            ) : null}
          </View>
        </View>
      ) : (
        <Text style={{ fontFamily: font.semibold, fontSize: 17, lineHeight: 24, color: '#fff' }}>{t('space.music.home.empty', { name: partnerName })}</Text>
      )}

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <DarkButton primary icon="plus" label={t('space.music.home.dedicate')} onPress={() => router.push('/space/music-new')} />
        {playlist ? <DarkButton icon="music" label={t('space.music.home.playlist')} onPress={() => void Linking.openURL(playlist)} /> : null}
      </View>
    </TrackCard>
  );
}
