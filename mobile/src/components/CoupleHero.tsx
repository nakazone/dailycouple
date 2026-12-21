// Topo do Hoje (onda 1 dos benchmarks, 19/12/2026): foto de capa do casal (Between, Couple Joy),
// a assinatura do casal (21/12/2026) e os dois avatares ligados pelo símbolo de fita da marca (o "fio" do Tethered) e a hora de cada um.
// Sem capa, o cartão continua blush com o convite para escolher uma foto de vocês.
import * as Crypto from 'expo-crypto';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { api } from '../lib/api';
import { errorText } from '../lib/errorText';
import { pickPhoto } from '../lib/photo';
import { dualClock, type HourCycle } from '../lib/time';
import { usePhotoUrl } from '../lib/usePhotoUrl';
import { useSession } from '../state/session';
import { colors, font, radius, shadow, space, type } from '../theme';
import { Avatar } from './Avatar';
import { CoupleSignature } from './CoupleSignature';
import { Icon } from './Icon';

type Person = { name: string; zone: string; city: string | null; avatar?: string | null };

const COVER_H = 176;
const AVATAR = 56;

export function CoupleHero({ me, partner, hourCycle }: { me: Person; partner: Person; hourCycle: HourCycle }) {
  const { t } = useTranslation();
  const { space: sp, refresh } = useSession();
  const spaceId = sp?.status === 'active' ? sp.space_id : null;
  const cover = sp?.status === 'active' ? sp.cover_path ?? null : null;
  const { url } = usePhotoUrl(cover);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  const c = dualClock(now, { zone: me.zone }, { zone: partner.zone }, currentLocale(), hourCycle);
  const dayNote = c.partner.dayOffset === 1 ? t('today.tomorrow') : c.partner.dayOffset === -1 ? t('today.yesterday') : null;

  async function chooseCover() {
    if (!spaceId || busy) return;
    setMsg(null);
    const pick = await pickPhoto();
    if (pick.kind === 'cancelled') return;
    if (pick.kind !== 'ok') return setMsg(t(pick.kind === 'denied' ? 'moment.photoPermission' : 'moment.failure.media_rejected'));
    setBusy(true);
    try {
      const id = Crypto.randomUUID();
      const reg = await api.registerMedia(id, spaceId);
      if (reg.status !== 'ok') throw new Error(reg.status);
      await api.uploadPhoto(reg.path!, pick.uri);
      const r = await api.setCover(id);
      if (r.status !== 'ok') throw new Error(r.status);
      await refresh();
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.card, shadow as object]}>
      {cover ? (
        <View style={{ height: COVER_H, backgroundColor: colors.blushStrong }}>
          {url ? (
            <Image source={{ uri: url }} accessibilityRole="image" accessibilityLabel={t('today.hero.coverLabel')} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('today.hero.changeCover')}
            onPress={chooseCover}
            hitSlop={8}
            style={styles.editCover}
          >
            {busy ? <ActivityIndicator color={colors.primary} size="small" /> : <Icon name="camera" size={18} color={colors.primary} />}
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={chooseCover}
          style={({ pressed }) => [styles.noCover, pressed && { backgroundColor: colors.blushStrong }]}
        >
          {busy ? <ActivityIndicator color={colors.primary} size="small" /> : <Icon name="camera" size={18} color={colors.primary} />}
          <Text style={[type.label, { color: colors.primaryText, fontSize: 14 }]}>{t('today.hero.addCover')}</Text>
        </Pressable>
      )}

      <View style={styles.signature}>
        <CoupleSignature a={me.name} b={partner.name} maxWidth={320} />
      </View>

      <View style={styles.pair}>
        <Side person={me} time={c.me.time} />
        <View style={styles.link} accessible={false}>
          <View style={styles.thread} />
          <View style={styles.knot} />
          <View style={styles.thread} />
        </View>
        <Side person={partner} time={c.partner.time} note={dayNote ? `${dayNote}, ${c.partner.dayLabel}` : null} />
      </View>
      {msg ? <Text accessibilityLiveRegion="polite" style={[type.caption, { color: colors.danger, textAlign: 'center', paddingBottom: space.sm }]}>{msg}</Text> : null}
    </View>
  );
}

function Side({ person, time, note }: { person: Person; time: string; note?: string | null }) {
  // O nome já está na assinatura acima; aqui fica só a cidade (o leitor de tela ouve os dois).
  return (
    <View accessible accessibilityLabel={[person.name, person.city, time, note].filter(Boolean).join(', ')} style={styles.side}>
      <Avatar name={person.name} path={person.avatar} size={AVATAR} />
      {person.city ? <Text style={[type.caption, { textAlign: 'center' }]} numberOfLines={1}>{person.city}</Text> : null}
      <Text style={styles.time} adjustsFontSizeToFit numberOfLines={1}>{time}</Text>
      {note ? <Text style={[type.caption, { color: colors.primaryText, fontSize: 12 }]} numberOfLines={1}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.blush, borderRadius: radius.lg, overflow: 'hidden', paddingBottom: space.md },
  editCover: {
    position: 'absolute', top: space.sm, right: space.sm, width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center',
  },
  noCover: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs + 2,
    alignSelf: 'center', marginTop: space.md, paddingHorizontal: space.md, minHeight: 36, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.blushStrong, backgroundColor: colors.surface,
  },
  pair: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: space.sm },
  side: { flex: 1, alignItems: 'center', gap: 2 },
  link: { width: 76, flexDirection: 'row', alignItems: 'center', height: AVATAR, marginTop: 0 },
  thread: { flex: 1, height: 2, backgroundColor: colors.pink, borderRadius: 1 },
  knot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.rose, marginHorizontal: 2 },
  signature: { paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.sm, alignItems: 'center' },
  time: { fontFamily: font.display, fontSize: 36, lineHeight: 44, color: colors.text, fontVariant: ['tabular-nums'], marginTop: space.xs },
});
