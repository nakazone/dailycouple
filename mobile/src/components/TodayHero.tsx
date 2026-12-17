// Cartão principal de Hoje: o casal, os dois relógios, a melhor hora para conversar
// e a contagem para o próximo encontro, sobre o degradê da marca.
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { dualClock, type HourCycle } from '../lib/time';
import { font, radius, space } from '../theme';
import { useBestTime } from './BestTimeCard';
import { Gradient } from './Gradient';
import { Icon } from './Icon';

type Person = { name: string; zone: string; city: string | null; from: number; to: number };

const white = '#FFFFFF';
const soft = 'rgba(255,255,255,0.82)';

export function TodayHero({
  me, partner, hourCycle, countdown, action,
}: { me: Person; partner: Person; hourCycle: HourCycle; countdown: ReactNode; action?: ReactNode }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  const c = dualClock(now, { zone: me.zone }, { zone: partner.zone }, currentLocale(), hourCycle);
  const dayNote = c.partner.dayOffset === 1 ? t('today.tomorrow') : c.partner.dayOffset === -1 ? t('today.yesterday') : null;
  const best = useBestTime(
    { zone: me.zone, from: me.from, to: me.to },
    { zone: partner.zone, from: partner.from, to: partner.to },
    partner.name,
    hourCycle,
  );

  return (
    <Gradient style={{ borderRadius: radius.lg, padding: space.lg, gap: space.lg }}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={t('today.signatureLabel', { a: me.name, b: partner.name })}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm }}
      >
        <Text style={{ fontFamily: font.semibold, fontSize: 26, color: white }}>{me.name}</Text>
        <Beat>
          <Icon name="heart" size={22} color={white} strokeWidth={2.2} />
        </Beat>
        <Text style={{ fontFamily: font.semibold, fontSize: 26, color: white }}>{partner.name}</Text>
      </View>

      <View style={{ flexDirection: 'row' }}>
        <Clock label={me.city ? `${t('today.you')} · ${me.city}` : t('today.you')} time={c.me.time} />
        <View style={{ width: 1, backgroundColor: 'rgba(255,255,255,0.35)' }} />
        <Clock
          label={partner.city ? `${partner.name} · ${partner.city}` : partner.name}
          time={c.partner.time}
          note={dayNote ? `${dayNote}, ${c.partner.dayLabel}` : null}
        />
      </View>

      {action}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('today.bestTime')}. ${best.line} ${best.sub ?? ''}`}
        onPress={() => router.push('/account')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: radius.md, padding: space.md - 4 }}
      >
        <Icon name="clock" size={20} color={white} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: white }}>{best.line}</Text>
          {best.sub ? <Text style={{ fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: soft }}>{best.sub}</Text> : null}
        </View>
      </Pressable>

      {countdown}
    </Gradient>
  );
}

function Clock({ label, time, note }: { label: string; time: string; note?: string | null }) {
  return (
    <View accessible accessibilityLabel={[label, time, note].filter(Boolean).join(', ')} style={{ flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: space.sm }}>
      <Text style={{ fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: soft }} numberOfLines={1}>{label}</Text>
      <Text style={{ fontFamily: font.semibold, fontSize: 40, lineHeight: 46, color: white }} adjustsFontSizeToFit numberOfLines={1}>{time}</Text>
      {note ? <Text style={{ fontFamily: font.semibold, fontSize: 13, lineHeight: 18, color: white }}>{note}</Text> : null}
    </View>
  );
}

/** Batida suave do coração entre os nomes (desligada quando o sistema pede menos movimento). */
function Beat({ children }: { children: ReactNode }) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || cancelled) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 1.18, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
          Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
          Animated.delay(1800),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [v]);
  return <Animated.View style={{ transform: [{ scale: v }] }}>{children}</Animated.View>;
}
