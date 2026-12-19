// Bilhete desenhado para o par: rabisco + frase curta. Chega como aviso genérico e aparece no Hoje
// dele por 48 h (onda 3 dos benchmarks; no app nativo vai também para o widget).
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { DoodlePad, INKS, WIDTHS } from '../components/Doodle';
import { Icon } from '../components/Icon';
import { STICKERS, Sticker, type StickerKey } from '../components/Sticker';
import { Button, Field, Notice, Screen } from '../components/ui';
import { api, type DoodleStroke } from '../lib/api';
import { errorText } from '../lib/errorText';
import { useActiveSpace } from '../state/session';
import { colors, font, radius, space, type } from '../theme';

const CAPTION_MAX = 80;

export default function DoodleScreen() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const { width } = useWindowDimensions();
  const [strokes, setStrokes] = useState<DoodleStroke[]>([]);
  const [color, setColor] = useState(1);
  const [w, setW] = useState<1 | 2 | 3>(2);
  const [caption, setCaption] = useState('');
  const [sticker, setSticker] = useState<StickerKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const id = useRef(Crypto.randomUUID());

  if (!active) return null;
  const partnerName = active.partner.display_name;
  const size = Math.min(width - space.lg * 2, 420);
  const tooLong = caption.trim().length > CAPTION_MAX;

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const r = await api.sendDoodle(id.current, strokes, caption.trim() || null, sticker);
      if (r.status === 'ok') {
        setSent(true);
        setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/')), 1200);
      } else {
        setError(r.status === 'too_soon' ? t('doodle.tooSoon') : r.status === 'rate_limited' ? t('doodle.rateLimited') : t(`spaceStatus.${r.status}`, { defaultValue: t('common.genericError') }));
      }
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Button label={t('common.back')} variant="text" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <Text accessibilityRole="header" style={type.title}>{t('doodle.title', { name: partnerName })}</Text>
      <Text style={type.caption}>{t('doodle.hint')}</Text>

      <View style={{ gap: space.sm }}>
        <Text style={type.label}>{t('doodle.stickerLabel')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.sm }}>
          {STICKERS.map((k) => (
            <Pressable
              key={k}
              accessibilityRole="radio"
              accessibilityState={{ selected: sticker === k, checked: sticker === k }} aria-checked={sticker === k}
              accessibilityLabel={t(`doodle.stickers.${k}`)}
              onPress={() => setSticker(sticker === k ? null : k)}
              style={{ padding: 6, borderRadius: 26, borderWidth: 2, borderColor: sticker === k ? colors.primary : 'transparent' }}
            >
              <Sticker k={k} size={64} />
            </Pressable>
          ))}
        </View>
        <Text style={type.caption}>{t('doodle.stickerHint')}</Text>
      </View>

      <View style={{ alignItems: 'center', gap: space.md }}>
        <DoodlePad strokes={strokes} onChange={setStrokes} color={color} width={w} size={size} label={t('doodle.padLabel')} />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap', justifyContent: 'center' }}>
          {INKS.map((ink, i) => (
            <Pressable
              key={ink}
              accessibilityRole="radio"
              accessibilityState={{ selected: color === i, checked: color === i }} aria-checked={color === i}
              accessibilityLabel={t(`doodle.inks.${i}`)}
              onPress={() => setColor(i)}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: 2, borderColor: color === i ? colors.primary : 'transparent' }}
            >
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: ink }} />
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, justifyContent: 'center' }}>
          {([1, 2, 3] as const).map((k) => (
            <Pressable
              key={k}
              accessibilityRole="radio"
              accessibilityState={{ selected: w === k, checked: w === k }} aria-checked={w === k}
              accessibilityLabel={t(`doodle.widths.${k}`)}
              onPress={() => setW(k)}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: w === k ? colors.blush : 'transparent' }}
            >
              <View style={{ width: WIDTHS[k - 1] / 2.4, height: WIDTHS[k - 1] / 2.4, borderRadius: 99, backgroundColor: INKS[color] }} />
            </Pressable>
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <ToolButton icon="undo" label={t('doodle.undo')} disabled={!strokes.length} onPress={() => setStrokes(strokes.slice(0, -1))} />
          <ToolButton icon="eraser" label={t('doodle.clear')} disabled={!strokes.length} onPress={() => setStrokes([])} />
        </View>
      </View>

      <Field
        label={t('doodle.captionLabel')}
        value={caption}
        onChangeText={setCaption}
        placeholder={t('doodle.captionPlaceholder')}
        maxLength={CAPTION_MAX + 10}
        error={tooLong ? t('doodle.captionTooLong', { max: CAPTION_MAX }) : undefined}
      />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {sent ? <Notice tone="blush">{t('doodle.sent', { name: partnerName })}</Notice> : null}
      <Button label={t('doodle.send', { name: partnerName })} onPress={send} loading={busy} disabled={(!strokes.length && !sticker) || tooLong || sent} />
      <Text style={[type.caption, { textAlign: 'center' }]}>{t('doodle.privacy')}</Text>
    </Screen>
  );
}

function ToolButton({ icon, label, onPress, disabled }: { icon: 'undo' | 'eraser'; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: pressed ? colors.blush : 'transparent', opacity: disabled ? 0.4 : 1 })}
    >
      <Icon name={icon} size={18} color={colors.primary} />
      <Text style={{ fontFamily: font.semibold, fontSize: 15, color: colors.primaryText }}>{label}</Text>
    </Pressable>
  );
}
