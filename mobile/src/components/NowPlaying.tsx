// "Ouvindo agora": a música que o par está ouvindo no Spotify, quando ele escolheu mostrar.
import { useTranslation } from 'react-i18next';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import type { NowPlaying as Np } from '../lib/space';
import { colors, radius, space, type } from '../theme';
import { Icon } from './Icon';

export function NowPlayingRow({ now, partnerName }: { now: Np; partnerName: string }) {
  const { t } = useTranslation();
  const label = now.is_playing ? t('space.music.spotify.partnerNow', { name: partnerName }) : t('space.music.spotify.partnerPaused', { name: partnerName });
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${label}: ${now.title}, ${now.artists}`}
      disabled={!now.url}
      onPress={() => now.url && void Linking.openURL(now.url)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}
    >
      {now.image ? (
        <Image source={{ uri: now.image }} style={{ width: 48, height: 48, borderRadius: radius.sm - 4 }} />
      ) : (
        <View style={{ width: 48, height: 48, borderRadius: radius.sm - 4, backgroundColor: colors.tint.lilac.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="music" color={colors.tint.lilac.fg} />
        </View>
      )}
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {now.is_playing ? <Bars /> : null}
          <Text style={[type.overline, { color: '#1DB954' }]} numberOfLines={1}>{label}</Text>
        </View>
        <Text style={type.label} numberOfLines={1}>{now.title}</Text>
        <Text style={[type.caption, { fontSize: 13, lineHeight: 18 }]} numberOfLines={1}>{now.artists}</Text>
      </View>
      {now.url ? <Icon name="chevron" size={18} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

/** Três barrinhas de equalizador (estáticas, sem animação constante). */
function Bars() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 12 }}>
      {[7, 12, 9].map((h, i) => <View key={i} style={{ width: 3, height: h, borderRadius: 1, backgroundColor: '#1DB954' }} />)}
    </View>
  );
}
