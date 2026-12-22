// "Pensando em você": botão com corações que sobem ao tocar, e o aviso de quem recebeu.
import * as Crypto from 'expo-crypto';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { api, type NudgeSummary } from '../lib/api';
import { relativeFrom } from '../lib/time';
import { colors, font, radius, shadow, space, type } from '../theme';
import { Icon } from './Icon';

const native = Platform.OS !== 'web';

export function NudgeButton({ partnerName, onSent, tile }: { partnerName: string; onSent?: () => void; tile?: boolean }) {
  const { t } = useTranslation();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const hearts = useRef([0, 1, 2, 3, 4].map(() => new Animated.Value(0))).current;

  async function burst() {
    if (await AccessibilityInfo.isReduceMotionEnabled()) return;
    Animated.sequence([
      Animated.timing(scale, { toValue: 0.92, duration: 90, useNativeDriver: native }),
      Animated.spring(scale, { toValue: 1, friction: 3, tension: 160, useNativeDriver: native }),
    ]).start();
    hearts.forEach((h, i) => {
      h.setValue(0);
      Animated.timing(h, { toValue: 1, duration: 900 + i * 120, delay: i * 60, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
    });
  }

  async function send() {
    if (busy) return;
    setBusy(true);
    void burst();
    try {
      const r = await api.sendNudge(Crypto.randomUUID());
      setMsg(r.status === 'ok' ? t('today.nudge.sent', { name: partnerName }) : r.status === 'nudge_too_soon' ? t('today.nudge.tooSoon') : t(`spaceStatus.${r.status}`, { defaultValue: t('common.genericError') }));
      if (r.status === 'ok') onSent?.();
    } catch {
      setMsg(t('common.offline'));
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(null), 3500);
    }
  }

  const burstLayer = (
      <>
      {hearts.map((h, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          style={{
            position: 'absolute', left: '50%', top: 0, marginLeft: -9 + (i - 2) * 16,
            opacity: h.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
            transform: [
              { translateY: h.interpolate({ inputRange: [0, 1], outputRange: [8, -70 - i * 8] }) },
              { scale: h.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.2] }) },
            ],
          }}
        >
          <Text style={{ fontSize: 18 }}>💗</Text>
        </Animated.View>
      ))}
      </>
  );

  // Bloco da Home: mesmo toque, num cartão largo abaixo do status (22/12/2026).
  if (tile) {
    return (
      <Animated.View style={{ transform: [{ scale }] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('today.nudge.send', { name: partnerName })}
          onPress={send}
          style={({ pressed }) => ({
            flexDirection: 'row', alignItems: 'center', minHeight: 76, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: space.sm + 4, gap: space.md,
            backgroundColor: pressed ? colors.primaryPressed : colors.primary,
          })}
        >
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' }}>
            {burstLayer}
            <Icon name="heart" size={22} color={colors.onPrimary} strokeWidth={2.4} />
          </View>
          <View style={{ gap: 2, flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.onPrimary }} numberOfLines={2}>{t('today.nudge.send', { name: partnerName })}</Text>
            <Text accessibilityLiveRegion="polite" style={{ fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.onPrimary, opacity: 0.9 }} numberOfLines={2}>
              {msg ?? t('today.tiles.nudgeHint')}
            </Text>
          </View>
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <View style={{ alignItems: 'center', gap: space.xs }}>
      <View>
        {burstLayer}
        <Animated.View style={{ transform: [{ scale }] }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('today.nudge.send', { name: partnerName })}
            onPress={send}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: pressed ? colors.blushStrong : colors.blush,
              borderRadius: radius.pill, paddingHorizontal: space.lg, minHeight: 44,
            })}
          >
            <Icon name="heart" size={18} color={colors.primary} strokeWidth={2.4} />
            <Text style={{ fontFamily: font.semibold, fontSize: 15, color: colors.primaryText }}>{t('today.nudge.send', { name: partnerName })}</Text>
          </Pressable>
        </Animated.View>
      </View>
      {msg ? <Text accessibilityLiveRegion="polite" style={{ fontFamily: font.semibold, fontSize: 13, color: colors.primaryText }}>{msg}</Text> : null}
    </View>
  );
}

/** Faixa na Home quando o par mandou um toque nas últimas 24 h. */
export function NudgeReceived({ summary, partnerName, onBack }: { summary: NudgeSummary; partnerName: string; onBack: () => void }) {
  const { t } = useTranslation();
  if (!summary.partner_last) return null;
  const when = relativeFrom(new Date(summary.partner_last), new Date(), currentLocale());
  const text = summary.partner_today > 1 ? t('today.nudge.receivedMany', { name: partnerName, count: summary.partner_today }) : t('today.nudge.received', { name: partnerName });
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.md, padding: space.md }, shadow]}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 22 }}>💗</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={type.label}>{text}</Text>
        <Text style={type.caption}>{when}</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={onBack} hitSlop={8} style={{ paddingHorizontal: space.sm, minHeight: 40, justifyContent: 'center' }}>
        <Text style={[type.label, { color: colors.primaryText }]}>{t('today.nudge.back')}</Text>
      </Pressable>
    </View>
  );
}
