// Dois horários (RF05): mostra "amanhã"/"ontem" e a data quando os dias diferem.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { dualClock, type HourCycle } from '../lib/time';
import { colors, radius, space, type } from '../theme';

type Person = { name: string; zone: string; city: string | null };

export function DualClock({ me, partner, hourCycle }: { me: Person; partner: Person; hourCycle: HourCycle }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);
  const c = dualClock(now, { zone: me.zone }, { zone: partner.zone }, currentLocale(), hourCycle);
  const dayNote =
    c.partner.dayOffset === 1 ? t('today.tomorrow') : c.partner.dayOffset === -1 ? t('today.yesterday') : null;

  return (
    <View style={styles.box}>
      <Side label={me.city ? `${t('today.you')} · ${me.city}` : t('today.you')} time={c.me.time} />
      <View style={styles.divider} />
      <Side
        label={partner.city ? `${partner.name} · ${partner.city}` : partner.name}
        time={c.partner.time}
        note={dayNote ? `${dayNote}, ${c.partner.dayLabel}` : null}
      />
    </View>
  );
}

function Side({ label, time, note }: { label: string; time: string; note?: string | null }) {
  return (
    <View accessible accessibilityLabel={[label, time, note].filter(Boolean).join(', ')} style={styles.side}>
      <Text style={type.caption} numberOfLines={2}>{label}</Text>
      <Text style={type.clock} adjustsFontSizeToFit numberOfLines={1}>{time}</Text>
      {note ? <Text style={[type.caption, { color: colors.primary }]}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', backgroundColor: colors.blush, borderRadius: radius.md, paddingVertical: space.md },
  side: { flex: 1, alignItems: 'center', gap: space.xs, paddingHorizontal: space.sm },
  divider: { width: StyleSheet.hairlineWidth, backgroundColor: colors.border },
});
