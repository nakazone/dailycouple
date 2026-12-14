import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { currentLocale } from '../i18n';
import { api, type MomentRow } from '../lib/api';
import { relativeFrom } from '../lib/time';
import { useReactions } from '../state/reactions';
import { colors, radius, space, touch, type } from '../theme';

export function usePhotoUrl(path: string | null) {
  const [state, setState] = useState<{ url: string | null; error: boolean }>({ url: null, error: false });
  useEffect(() => {
    let alive = true;
    if (!path) return;
    api.photoUrl(path).then((url) => alive && setState({ url, error: !url }));
    return () => {
      alive = false;
    };
  }, [path]);
  return state;
}

export function HeartButton({ momentId }: { momentId: string }) {
  const { t } = useTranslation();
  const reactions = useReactions();
  const on = reactions.visible(momentId);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? t('moment.unreact') : t('moment.react')}
      accessibilityState={{ selected: on }}
      onPress={() => void reactions.set(momentId, !on)}
      hitSlop={8}
      style={styles.heart}
    >
      <HeartIcon filled={on} />
    </Pressable>
  );
}

export function HeartIcon({ filled, size = 28 }: { filled: boolean; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 20.5s-7.5-4.6-9.3-9.1C1.5 8.3 3.4 4.8 6.9 4.5c2-.2 3.6.9 5.1 2.7 1.5-1.8 3.1-2.9 5.1-2.7 3.5.3 5.4 3.8 4.2 6.9-1.8 4.5-9.3 9.1-9.3 9.1z"
        fill={filled ? colors.primary : 'none'}
        stroke={filled ? colors.primary : colors.text}
        strokeWidth={1.6}
      />
    </Svg>
  );
}

export function MomentCard({ m, myId, partnerName }: { m: MomentRow; myId: string; partnerName: string }) {
  const { t } = useTranslation();
  const reactions = useReactions();
  reactions.seed(m.id, { active: m.my_reaction_active, version: m.my_reaction_version });
  const mine = m.author_id === myId;
  const author = mine ? t('today.you') : partnerName;
  const photo = usePhotoUrl(m.media_path);

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/moment/[id]', params: { id: m.id } })}
        style={{ gap: space.md }}
      >
        <Text style={type.label}>
          {author} <Text style={type.caption}>· {relativeFrom(new Date(m.published_at), new Date(), currentLocale())}</Text>
        </Text>
        {m.media_path ? (
          photo.error ? (
            <Text style={type.caption}>{t('moment.mediaError')}</Text>
          ) : photo.url ? (
            <Image
              source={{ uri: photo.url }}
              accessibilityLabel={t('moment.photoAlt', { name: author })}
              style={styles.photo}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.photo, { backgroundColor: colors.beige }]} />
          )
        ) : null}
      </Pressable>
      <View style={styles.row}>
        {m.body ? <Text style={[type.body, { flex: 1 }]}>{m.body}</Text> : <View style={{ flex: 1 }} />}
        {mine ? (
          m.partner_reacted ? (
            <View accessible accessibilityLabel={t('moment.partnerReacted', { name: partnerName })}>
              <HeartIcon filled />
            </View>
          ) : null
        ) : (
          <HeartButton momentId={m.id} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md, paddingVertical: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.divider },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  heart: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center' },
});
