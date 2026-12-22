// Topo do Hoje (onda 1 dos benchmarks, 19/12/2026): foto de capa do casal (Between, Couple Joy),
// a assinatura do casal (21/12/2026) e os dois avatares ligados pelo símbolo de fita da marca (o "fio" do Tethered) e a hora de cada um.
// Sem capa, o cartão continua blush com o convite para escolher uma foto de vocês.
// 21/12/2026 (Naka): atrás do nome do casal, um mapa com a cidade de cada um (quando marcada),
// com a foto de cada um na cidade e o símbolo de fita ligando os dois (22/12/2026),
// e a foto de vocês pode ser enquadrada arrastando.
import * as Crypto from 'expo-crypto';
import { useEffect, useMemo, useRef, useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, PanResponder, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { currentLocale } from '../i18n';
import { api } from '../lib/api';
import { errorText } from '../lib/errorText';
import { pickPhoto } from '../lib/photo';
import { dualClock, type HourCycle } from '../lib/time';
import { usePhotoUrl } from '../lib/usePhotoUrl';
import { useSession } from '../state/session';
import { colors, font, radius, scheme, shadow, space, type } from '../theme';
import { Avatar } from './Avatar';
import { CoupleSignature } from './CoupleSignature';
import { COUPLE_MAP_AVAILABLE, CoupleMap } from './CoupleMap';
import { homeOf } from '../lib/place';
import { Icon } from './Icon';

type Person = { name: string; zone: string; city: string | null; avatar?: string | null; home?: { lat: number; lng: number } | null };

const COVER_H = 176;
const AVATAR = 56;

export function CoupleHero({ me, partner, hourCycle }: { me: Person; partner: Person; hourCycle: HourCycle }) {
  const { t } = useTranslation();
  const { space: sp, refresh, profile } = useSession();
  const spaceId = sp?.status === 'active' ? sp.space_id : null;
  const cover = sp?.status === 'active' ? sp.cover_path ?? null : null;
  const { url } = usePhotoUrl(cover);
  const focus = sp?.status === 'active' && sp.cover_focus ? { x: Number(sp.cover_focus.x), y: Number(sp.cover_focus.y) } : { x: 0.5, y: 0.5 };
  const myHome = homeOf(profile);
  const partnerHome = sp?.status === 'active' ? homeOf(sp.partner) : null;
  const showMap = COUPLE_MAP_AVAILABLE && (!!myHome || !!partnerHome);
  const [adjusting, setAdjusting] = useState(false);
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
            <FramedCover
              url={url}
              focus={focus}
              adjusting={adjusting}
              label={t('today.hero.coverLabel')}
              onDone={async (f) => {
                setAdjusting(false);
                if (!f) return;
                try {
                  await api.setCoverFocus(f.x, f.y);
                  await refresh();
                } catch (e) {
                  setMsg(errorText(t, e));
                }
              }}
            />
          ) : null}
          {adjusting ? null : (
            <View style={styles.coverButtons}>
              {url ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t('today.hero.adjustCover')} onPress={() => setAdjusting(true)} hitSlop={8} style={styles.editCover}>
                  <Icon name="move" size={18} color={colors.primary} />
                </Pressable>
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
          )}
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

      <View style={styles.names}>
        {showMap ? (
          <>
            <CoupleMap me={myHome} partner={partnerHome} meWho={{ name: me.name, avatar: me.avatar }} partnerWho={{ name: partner.name, avatar: partner.avatar }} />
            <View pointerEvents="none" style={styles.veil} />
            <Pressable accessibilityRole="button" accessibilityLabel={t('coupleMap.open')} onPress={() => router.push('/couple-map')} hitSlop={8} style={styles.openMap}>
              <Icon name="expand" size={16} color={colors.primary} />
            </Pressable>
          </>
        ) : null}
        <View style={styles.signature}>
          <CoupleSignature a={me.name} b={partner.name} maxWidth={320} />
        </View>

        {showMap ? <View style={{ height: 150 }} /> : null}

        <View style={styles.pair}>
          <Side person={me} time={c.me.time} noAvatar={showMap} />
          {showMap ? <View style={{ width: 76 }} /> : (
            <View style={styles.link} accessible={false}>
              <View style={styles.thread} />
              <View style={styles.knot} />
              <View style={styles.thread} />
            </View>
          )}
          <Side person={partner} time={c.partner.time} note={dayNote ? `${dayNote}, ${c.partner.dayLabel}` : null} noAvatar={showMap} />
        </View>
        {COUPLE_MAP_AVAILABLE && !myHome ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/account/home-place')} hitSlop={6} style={styles.markCity}>
            <Icon name="pin" size={14} color={colors.primaryText} />
            <Text style={[type.caption, { color: colors.primaryText, fontSize: 13, fontFamily: font.semibold }]}>{t('today.hero.markCity')}</Text>
          </Pressable>
        ) : null}
      </View>
      {msg ? <Text accessibilityLiveRegion="polite" style={[type.caption, { color: colors.danger, textAlign: 'center', paddingBottom: space.sm }]}>{msg}</Text> : null}
    </View>
  );
}

/**
 * Foto de capa com ponto de foco: a imagem cobre o espaço e o foco decide o que fica à mostra.
 * No modo de ajuste, arrastar move a foto; Salvar guarda o foco para os dois.
 */
function FramedCover({ url, focus, adjusting, label, onDone }: {
  url: string; focus: { x: number; y: number }; adjusting: boolean; label: string; onDone: (f: { x: number; y: number } | null) => void;
}) {
  const { t } = useTranslation();
  const [box, setBox] = useState({ w: 0, h: COVER_H });
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [f, setF] = useState(focus);
  useEffect(() => {
    if (!adjusting) setF(focus);
  }, [focus.x, focus.y, adjusting]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let alive = true;
    Image.getSize(url, (w, h) => alive && setNat({ w, h }), () => {});
    return () => { alive = false; };
  }, [url]);

  const scale = nat && box.w ? Math.max(box.w / nat.w, box.h / nat.h) : 0;
  const dw = nat ? nat.w * scale : 0;
  const dh = nat ? nat.h * scale : 0;
  const spareX = Math.max(0, dw - box.w);
  const spareY = Math.max(0, dh - box.h);

  const live = useRef({ f, spareX, spareY, start: f });
  live.current.f = f;
  live.current.spareX = spareX;
  live.current.spareY = spareY;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { live.current.start = live.current.f; },
    onPanResponderMove: (_, g) => {
      const { start, spareX: sx, spareY: sy } = live.current;
      setF({ x: sx ? clamp(start.x - g.dx / sx) : 0.5, y: sy ? clamp(start.y - g.dy / sy) : 0.5 });
    },
  }), []);

  const step = (dy: number, dx = 0) => setF((p) => ({ x: clamp(p.x + dx), y: clamp(p.y + dy) }));

  return (
    <View style={[StyleSheet.absoluteFill, { userSelect: 'none' } as object]} onLayout={(e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {nat && box.w ? (
        <Image
          source={{ uri: url }}
          accessibilityRole="image"
          accessibilityLabel={label}
          style={{ position: 'absolute', width: dw, height: dh, left: -spareX * f.x, top: -spareY * f.y }}
        />
      ) : (
        <Image source={{ uri: url }} accessibilityRole="image" accessibilityLabel={label} style={StyleSheet.absoluteFill} resizeMode="cover" />
      )}
      {adjusting ? (
        <>
          <View
            {...pan.panHandlers}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={t('today.hero.dragHint')}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1)}
            style={[StyleSheet.absoluteFill, styles.dragArea]}
          >
            <View style={styles.dragHint} pointerEvents="none">
              <Icon name="move" size={16} color={colors.onPrimary} />
              <Text style={{ fontFamily: font.semibold, fontSize: 13, color: colors.onPrimary }}>{t('today.hero.dragHint')}</Text>
            </View>
          </View>
          <View style={styles.adjustBar}>
            <Pressable accessibilityRole="button" onPress={() => onDone(null)} style={[styles.adjustBtn, { backgroundColor: 'rgba(255,255,255,0.92)' }]}>
              <Text style={[type.label, { fontSize: 14, color: '#352A30' }]}>{t('common.cancel')}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => onDone(f)} style={[styles.adjustBtn, { backgroundColor: '#CC4055' }]}>
              <Text style={[type.label, { fontSize: 14, color: '#FFFFFF' }]}>{t('common.save')}</Text>
            </Pressable>
          </View>
        </>
      ) : null}
    </View>
  );
}

function Side({ person, time, note, noAvatar }: { person: Person; time: string; note?: string | null; noAvatar?: boolean }) {
  // O nome já está na assinatura acima; aqui fica só a cidade (o leitor de tela ouve os dois).
  return (
    <View accessible accessibilityLabel={[person.name, person.city, time, note].filter(Boolean).join(', ')} style={styles.side}>
      {noAvatar ? null : <Avatar name={person.name} path={person.avatar} size={AVATAR} />}
      {person.city ? <Text style={[type.caption, { textAlign: 'center' }]} numberOfLines={1}>{person.city}</Text> : null}
      <Text style={styles.time} adjustsFontSizeToFit numberOfLines={1}>{time}</Text>
      {note ? <Text style={[type.caption, { color: colors.primaryText, fontSize: 12 }]} numberOfLines={1}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.blush, borderRadius: radius.lg, overflow: 'hidden' },
  names: { position: 'relative', paddingBottom: space.md, overflow: 'hidden' },
  veil: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.blush, opacity: scheme === 'dark' ? 0.18 : 0.08 },
  markCity: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'center', marginTop: space.sm,
    paddingHorizontal: space.md, minHeight: 32, borderRadius: radius.pill, backgroundColor: colors.surface,
  },
  openMap: { position: 'absolute', top: space.sm, right: space.sm, zIndex: 2, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
  coverButtons: { position: 'absolute', top: space.sm, right: space.sm, flexDirection: 'row', gap: space.sm },
  dragArea: { cursor: 'grab', userSelect: 'none', touchAction: 'none', backgroundColor: 'rgba(0,0,0,0.12)', alignItems: 'center', justifyContent: 'center' } as object,
  dragHint: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: 'rgba(53,42,48,0.7)' },
  adjustBar: { position: 'absolute', bottom: space.sm, right: space.sm, flexDirection: 'row', gap: space.sm },
  adjustBtn: { minHeight: 36, paddingHorizontal: space.md, borderRadius: radius.pill, justifyContent: 'center' },
  editCover: {
    width: 36, height: 36, borderRadius: 18,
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
