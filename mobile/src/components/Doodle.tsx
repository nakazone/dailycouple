// Bilhete desenhado: a prancheta (traços com o dedo ou o mouse), a visualização do desenho
// e o cartão do Hoje. Coordenadas guardadas de 0 a 1000 para caber em qualquer tela.
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanResponder, Platform, Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { currentLocale } from '../i18n';
import type { Doodle, DoodleStroke } from '../lib/api';
import { relativeFrom } from '../lib/time';
import { colors, font, radius, shadow, space, type } from '../theme';
import { Icon } from './Icon';
import { isSticker, Sticker } from './Sticker';

/** Tinta da marca. O papel é sempre claro, então as cores funcionam também no modo escuro. */
export const INKS = ['#352A30', '#CC4055', '#DF718F', '#ECA1B7', '#C79A6B'] as const;
export const WIDTHS = [10, 20, 34] as const; // em unidades da prancheta (0 a 1000)
export const PAPER = '#FFFCFB';
export const MAX_POINTS = 4000;
export const MAX_STROKES = 120;

export function strokePath(p: number[]): string {
  if (p.length < 2) return '';
  if (p.length === 2) return `M${p[0]} ${p[1]}L${p[0] + 0.1} ${p[1]}`;
  let d = `M${p[0]} ${p[1]}`;
  // Curvas pelos pontos médios: traço macio sem guardar mais pontos.
  for (let i = 2; i < p.length - 2; i += 2) {
    const mx = (p[i] + p[i + 2]) / 2;
    const my = (p[i + 1] + p[i + 3]) / 2;
    d += `Q${p[i]} ${p[i + 1]} ${mx} ${my}`;
  }
  d += `L${p[p.length - 2]} ${p[p.length - 1]}`;
  return d;
}

export function countPoints(strokes: DoodleStroke[]) {
  return strokes.reduce((n, s) => n + s.p.length / 2, 0);
}

export function DoodleView({ strokes, size }: { strokes: DoodleStroke[]; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 1000 1000">
      {strokes.map((s, i) => (
        <Path key={i} d={strokePath(s.p)} stroke={INKS[s.c] ?? INKS[0]} strokeWidth={WIDTHS[s.w - 1] ?? WIDTHS[1]} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      ))}
    </Svg>
  );
}

/** Prancheta quadrada. Ignora pontos a menos de 6 unidades do anterior para não pesar. */
export function DoodlePad({ strokes, onChange, color, width, size, label }: {
  strokes: DoodleStroke[]; onChange: (s: DoodleStroke[]) => void; color: number; width: 1 | 2 | 3; size: number; label: string;
}) {
  const [live, setLive] = useState<number[] | null>(null);
  const cur = useRef<number[] | null>(null);
  const state = useRef({ strokes, onChange, color, width, size });
  state.current = { strokes, onChange, color, width, size };

  const responder = useMemo(() => {
    const at = (e: GestureResponderEvent) => {
      const k = 1000 / state.current.size;
      const clamp = (v: number) => Math.max(0, Math.min(1000, Math.round(v * k)));
      return [clamp(e.nativeEvent.locationX), clamp(e.nativeEvent.locationY)];
    };
    const full = () => state.current.strokes.length >= MAX_STROKES || countPoints(state.current.strokes) >= MAX_POINTS;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        if (full()) return;
        cur.current = at(e);
        setLive([...cur.current]);
      },
      onPanResponderMove: (e) => {
        const p = cur.current;
        if (!p) return;
        const [x, y] = at(e);
        const dx = x - p[p.length - 2];
        const dy = y - p[p.length - 1];
        if (dx * dx + dy * dy < 36) return;
        if (countPoints(state.current.strokes) + p.length / 2 >= MAX_POINTS) return;
        p.push(x, y);
        setLive([...p]);
      },
      onPanResponderRelease: () => finish(),
      onPanResponderTerminate: () => finish(),
    });
    function finish() {
      const p = cur.current;
      cur.current = null;
      setLive(null);
      if (!p) return;
      const s = state.current;
      s.onChange([...s.strokes, { c: s.color, w: s.width, p }]);
    }
  }, []);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      {...responder.panHandlers}
      style={[
        { width: size, height: size, backgroundColor: PAPER, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.blushStrong },
        Platform.OS === 'web' ? ({ touchAction: 'none', cursor: 'crosshair', userSelect: 'none' } as object) : null,
      ]}
    >
      <View pointerEvents="none">
        <DoodleView strokes={live ? [...strokes, { c: color, w: width, p: live }] : strokes} size={size} />
      </View>
    </View>
  );
}

/** Cartão do Hoje: o bilhete do par (48 h) ou o convite para mandar um. */
export function DoodleCard({ doodle, partnerName }: { doodle: Doodle | null; partnerName: string }) {
  const { t } = useTranslation();
  if (!doodle) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/doodle')}
        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: pressed ? colors.blush : colors.surface, borderRadius: radius.md, padding: space.md }, shadow]}
      >
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="pencil" size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.label}>{t('doodle.invite', { name: partnerName })}</Text>
          <Text style={type.caption}>{t('doodle.inviteHint')}</Text>
        </View>
        <Icon name="chevron" size={18} color={colors.textMuted} />
      </Pressable>
    );
  }
  const when = relativeFrom(new Date(doodle.created_at), new Date(), currentLocale());
  return (
    <View style={[{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, gap: space.sm }, shadow]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={type.overline}>{t('doodle.fromPartner', { name: partnerName })}</Text>
        <Text style={type.caption}>{when}</Text>
      </View>
      {doodle.strokes.length ? (
        <View style={{ alignSelf: 'center', paddingBottom: isSticker(doodle.sticker) ? space.lg : 0, paddingRight: isSticker(doodle.sticker) ? space.lg : 0 }}>
          <View style={{ backgroundColor: PAPER, borderRadius: radius.md, padding: space.xs, transform: [{ rotate: '-1.5deg' }], ...shadow }}>
            <DoodleView strokes={doodle.strokes} size={220} />
          </View>
          {isSticker(doodle.sticker) ? (
            <View style={{ position: 'absolute', right: -8, bottom: -4 }}>
              <Sticker k={doodle.sticker} size={96} />
            </View>
          ) : null}
        </View>
      ) : isSticker(doodle.sticker) ? (
        <View style={{ alignSelf: 'center', paddingVertical: space.md }}>
          <Sticker k={doodle.sticker} size={160} />
        </View>
      ) : null}
      {doodle.caption ? (
        <Text style={{ fontFamily: font.display, fontSize: 20, color: colors.text, textAlign: 'center' }}>{doodle.caption}</Text>
      ) : null}
      <Pressable accessibilityRole="button" onPress={() => router.push('/doodle')} hitSlop={8} style={{ alignSelf: 'center', minHeight: 40, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
        <Icon name="pencil" size={16} color={colors.primary} />
        <Text style={[type.label, { color: colors.primaryText }]}>{t('doodle.reply')}</Text>
      </Pressable>
    </View>
  );
}
