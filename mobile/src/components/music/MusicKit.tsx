// Peças do módulo de música: capa, cartão escuro "trilha", cartão de dedicatória com player.
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import { spotifyTrackId, type MusicShare, type NowPlaying } from '../../lib/space';
import { colors, font, radius, shadow, space, type } from '../../theme';
import { Gradient } from '../Gradient';
import { Icon } from '../Icon';
import { SpotifyEmbed } from '../SpotifyEmbed';

export const SPOTIFY_GREEN = '#1DB954';
/** Degradê escuro da "trilha" (tinta da marca → vinho), para a música se destacar do resto. */
export const TRACK_GRADIENT = ['#2E2229', '#4A2638', '#7A2E48'] as const;
const onDark = '#FFFFFF';
const onDarkSoft = 'rgba(255,255,255,0.72)';

export function Cover({ uri, size, rounded = 10 }: { uri: string | null | undefined; size: number; rounded?: number }) {
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: rounded, backgroundColor: 'rgba(255,255,255,0.1)' }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: rounded, backgroundColor: colors.tint.lilac.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="music" size={Math.round(size * 0.42)} color={colors.tint.lilac.fg} />
    </View>
  );
}

export function TrackCard({ children, onPress, label }: { children: ReactNode; onPress?: () => void; label?: string }) {
  const body = <Gradient stops={TRACK_GRADIENT} style={{ borderRadius: radius.lg, padding: space.md + 4, gap: space.md }}>{children}</Gradient>;
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      {body}
    </Pressable>
  ) : (
    body
  );
}

/** Linha grande "ouvindo agora" para fundo escuro. */
export function NowPlayingHero({ now, label }: { now: NowPlaying; label: string }) {
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Cover uri={now.cover ?? now.image} size={76} rounded={12} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {now.is_playing ? <Bars /> : null}
          <Text style={[type.overline, { color: SPOTIFY_GREEN }]} numberOfLines={1}>{label}</Text>
        </View>
        <Text style={{ fontFamily: font.semibold, fontSize: 18, lineHeight: 24, color: onDark }} numberOfLines={2}>{now.title}</Text>
        <Text style={{ fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: onDarkSoft }} numberOfLines={1}>{now.artists}</Text>
      </View>
      {now.url ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('space.music.spotify.listenOn')}
          onPress={() => void Linking.openURL(now.url!)}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: SPOTIFY_GREEN, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: '#fff', fontSize: 18, marginLeft: 3 }}>▶</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Bars() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 12 }}>
      {[7, 12, 9].map((h, i) => <View key={i} style={{ width: 3, height: h, borderRadius: 1, backgroundColor: SPOTIFY_GREEN }} />)}
    </View>
  );
}

/** Botão claro sobre o fundo escuro. */
export function DarkButton({ label, icon, onPress, primary, disabled }: { label: string; icon?: 'plus' | 'music' | 'heart' | 'chevron'; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 42, paddingHorizontal: space.md,
        borderRadius: radius.pill, flexGrow: 1,
        backgroundColor: primary ? (pressed ? '#F4F4F4' : '#FFFFFF') : pressed ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.14)',
        opacity: disabled ? 0.5 : 1,
      })}
    >
      {icon ? <Icon name={icon} size={18} color={primary ? colors.primary : onDark} strokeWidth={2.2} /> : null}
      <Text style={{ fontFamily: font.semibold, fontSize: 14, color: primary ? colors.primary : onDark }}>{label}</Text>
    </Pressable>
  );
}

/** Dedicatória: capa, música, de quem, a frase e o player sob demanda. */
export function DedicationCard({ m, partnerName, onDelete }: { m: MusicShare; partnerName: string; onDelete?: () => void }) {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState(false);
  const track = m.provider === 'spotify' ? spotifyTrackId(m.url) : null;
  const who = m.mine ? t('space.common.byYou') : t('space.common.byName', { name: partnerName });
  const date = new Date(m.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const title = m.title ?? t(`space.music.providers.${m.provider}`, { defaultValue: m.provider });
  return (
    <View style={[{ backgroundColor: colors.surface, borderRadius: radius.md, padding: space.md, gap: space.md }, shadow]}>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
        <Cover uri={m.image} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={type.label} numberOfLines={2}>{title}</Text>
          <Text style={[type.caption, { fontSize: 13, lineHeight: 18 }]}>
            {who} · {date} · {t(`space.music.providers.${m.provider}`, { defaultValue: m.provider })}
          </Text>
        </View>
      </View>
      {m.dedication ? (
        <View style={{ borderLeftWidth: 3, borderLeftColor: colors.pink, paddingLeft: space.md }}>
          <Text style={[type.body, { fontSize: 16, lineHeight: 24, fontStyle: 'italic' }]}>“{m.dedication}”</Text>
        </View>
      ) : null}
      {playing && track ? <SpotifyEmbed trackId={track} title={title} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {track ? (
          <Chip label={playing ? t('space.music.hidePlayer') : t('space.music.playHere')} icon={!playing} onPress={() => setPlaying(!playing)} accent />
        ) : null}
        <Chip label={track ? t('space.music.spotify.listenOn') : t('space.music.open')} onPress={() => void Linking.openURL(m.url)} />
        {onDelete ? <Chip label={t('space.common.delete')} onPress={onDelete} muted /> : null}
      </View>
    </View>
  );
}

function Chip({ label, onPress, accent, muted, icon }: { label: string; onPress: () => void; accent?: boolean; muted?: boolean; icon?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: space.md, borderRadius: radius.pill,
        backgroundColor: accent ? (pressed ? '#169C46' : SPOTIFY_GREEN) : pressed ? colors.blush : colors.surface,
        borderWidth: accent ? 0 : 1, borderColor: colors.border,
      })}
    >
      {icon ? <Text style={{ color: '#fff', fontSize: 12 }}>▶</Text> : null}
      <Text style={[type.label, { fontSize: 14, color: accent ? '#fff' : muted ? colors.textMuted : colors.text }]}>{label}</Text>
    </Pressable>
  );
}
