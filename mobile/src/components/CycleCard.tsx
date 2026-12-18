// Meu ciclo (referência 06 · Meus cuidados): registro manual, privado por padrão.
// A semana mostra os dias registrados; o par só vê algo se você ligar em Compartilhar cuidados.
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { DateTime } from 'luxon';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { fmtDay, localDay, spaceApi, type MyCycle } from '../lib/space';
import { colors, font, radius, space, type } from '../theme';
import { DateTimeField } from './DateTimeField';
import { Icon } from './Icon';
import { Row, SmallButton, Toggle } from './space/kit';

const inEntry = (d: string, e: { starts_on: string; ends_on: string | null }) => d >= e.starts_on && d <= (e.ends_on ?? e.starts_on);

export function CycleCard({ data, run, partnerName }: { data: MyCycle | null; partnerName: string; run: (fn: () => Promise<unknown>, ok?: () => void) => Promise<void> }) {
  const { t } = useTranslation();
  const loc = currentLocale();
  const [adding, setAdding] = useState(false);
  const [start, setStart] = useState(() => new Date());
  const [hasEnd, setHasEnd] = useState(false);
  const [end, setEnd] = useState(() => new Date());
  const today = DateTime.now().startOf('day');
  const monday = today.minus({ days: today.weekday - 1 });
  const days = Array.from({ length: 7 }, (_, i) => monday.plus({ days: i }));
  const entries = data?.entries ?? [];
  const last = entries[0];
  const shared = !!data?.sharing?.share_cycle;
  const range = (e: { starts_on: string; ends_on: string | null }) =>
    e.ends_on && e.ends_on !== e.starts_on ? `${fmtDay(e.starts_on, loc)} – ${fmtDay(e.ends_on, loc)}` : fmtDay(e.starts_on, loc);

  return (
    <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.surface, padding: space.md, gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text accessibilityRole="header" style={[type.heading, { flex: 1 }]}>{t('space.cycle.title')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: shared ? colors.blush : colors.cream, borderRadius: radius.pill, paddingHorizontal: space.sm + 2, paddingVertical: 6 }}>
          <Icon name={shared ? 'users' : 'lock'} size={14} color={colors.text} />
          <Text style={[type.caption, { fontSize: 13, lineHeight: 16, color: colors.text }]}>{shared ? t('space.cycle.sharedPill') : t('space.cycle.onlyYou')}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants">
        {days.map((d) => {
          const iso = d.toISODate()!;
          const on = entries.some((e) => inEntry(iso, e));
          return (
            <View key={iso} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <Text style={[type.caption, { fontSize: 12 }]}>{d.setLocale(loc).toFormat('ccc').replace('.', '')}</Text>
              <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.blushStrong : 'transparent' }}>
                <Text style={{ fontFamily: font.semibold, fontSize: 17, color: on ? colors.primary : colors.text }}>{d.day}</Text>
              </View>
            </View>
          );
        })}
      </View>
      <Text style={[type.body, { textAlign: 'center' }]}>{last ? t('space.cycle.last', { range: range(last) }) : t('space.cycle.none')}</Text>

      {adding ? (
        <View style={{ gap: space.sm }}>
          <DateTimeField label={t('space.cycle.start')} mode="date" value={start} onChange={setStart} is24Hour />
          <Toggle label={t('space.cycle.hasEnd')} value={hasEnd} onChange={setHasEnd} />
          {hasEnd ? <DateTimeField label={t('space.cycle.end')} mode="date" value={end} onChange={setEnd} minimumDate={start} is24Hour /> : null}
          <Row>
            <SmallButton
              label={t('common.save')}
              onPress={() => run(() => spaceApi.saveCycleEntry(Crypto.randomUUID(), localDay(start), hasEnd ? localDay(end) : null), () => setAdding(false))}
            />
            <SmallButton label={t('common.cancel')} tone="muted" onPress={() => setAdding(false)} />
          </Row>
        </View>
      ) : (
        <SmallButton label={t('space.cycle.add')} onPress={() => setAdding(true)} />
      )}

      {entries.length > 1 ? (
        <View style={{ gap: space.xs }}>
          {entries.slice(0, 6).map((e) => (
            <Row key={e.id}>
              <Text style={[type.caption, { flex: 1 }]}>{range(e)}</Text>
              <SmallButton label="✕" tone="muted" onPress={() => run(() => spaceApi.deleteCycleEntry(e.id))} />
            </Row>
          ))}
        </View>
      ) : null}

      {data?.partner ? (
        <View style={{ backgroundColor: colors.blush, borderRadius: radius.sm, padding: space.md }}>
          <Text style={type.label}>{t('space.cycle.partnerShared', { name: partnerName })}</Text>
          <Text style={type.caption}>{t('space.cycle.partnerLast', { range: range(data.partner) })}</Text>
        </View>
      ) : null}
      <SmallButton label={t('space.cycle.manage')} tone="muted" onPress={() => router.push('/space/care-sharing')} />
    </View>
  );
}
