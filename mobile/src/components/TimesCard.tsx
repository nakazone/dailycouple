// Os dois horários de um plano em destaque (referência 03 · Aceitar proposta).
import { Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { bothSides, type Revision } from '../lib/plans';
import type { HourCycle } from '../lib/time';
import { colors, radius, space, type } from '../theme';

type Who = { name: string; zone: string; city: string | null };

export function TimesCard({ rev, me, partner, hourCycle, note }: { rev: Revision; me: Who; partner: Who; hourCycle: HourCycle; note?: string | null }) {
  const s = bothSides(rev, me.zone, partner.zone, currentLocale(), hourCycle);
  if (!s) return null;
  const side = (w: Who, time: string, extra?: string | null) => (
    <View accessible accessibilityLabel={[w.name, w.city, time, extra].filter(Boolean).join(', ')} style={{ flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: space.sm }}>
      <Text style={type.caption} numberOfLines={1}>{w.city ? `${w.name} · ${w.city}` : w.name}</Text>
      <Text style={type.clock} adjustsFontSizeToFit numberOfLines={1}>{time}</Text>
      {extra ? <Text style={[type.caption, { color: colors.primaryText }]}>{extra}</Text> : null}
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.blush, borderRadius: radius.md, paddingVertical: space.md }}>
      {side(me, s.me.time)}
      <View style={{ width: 1, backgroundColor: colors.blushStrong }} />
      {side(partner, s.partner.time, s.partner.dayOffset ? note ?? s.partner.date : null)}
    </View>
  );
}
