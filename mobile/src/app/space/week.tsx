// Combinar a semana (seção 14): próximos 7 dias com encontros e as tarefas e rituais aceitos
// por você, mais a janela comum para conversar. Propostas aparecem marcadas como pendentes.
import { router } from 'expo-router';
import { DateTime } from 'luxon';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { BestTimeCard } from '../../components/BestTimeCard';
import { Card, ErrorNotice, Header, useLoader } from '../../components/space/kit';
import { Screen } from '../../components/ui';
import { currentLocale } from '../../i18n';
import { api } from '../../lib/api';
import { formatTime } from '../../lib/time';
import { spaceApi } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, space, type } from '../../theme';

type Entry = { key: string; time: string | null; label: string; sub: string; onPress?: () => void; pending?: boolean };

export default function Week() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const data = useLoader(async () => ({ plans: await api.listPlans(), actions: await spaceApi.listActions(null) }));
  if (!active) return null;
  const { me, partner } = active;
  const zone = me.time_zone;
  const loc = currentLocale();
  const today = DateTime.now().setZone(zone).startOf('day');
  const days = Array.from({ length: 7 }, (_, i) => today.plus({ days: i }));
  const byDay = new Map<string, Entry[]>(days.map((d) => [d.toISODate()!, []]));
  const push = (day: string, e: Entry) => byDay.get(day)?.push(e);

  for (const p of data.data?.plans ?? []) {
    if (p.state === 'cancelled' || p.state === 'declined') continue;
    const rev = p.confirmed ?? p.pending;
    if (!rev) continue;
    const pending = !p.confirmed;
    const open = () => router.push({ pathname: '/plan/[id]', params: { id: p.id } });
    if (rev.starts_at) {
      const dt = DateTime.fromISO(rev.starts_at).setZone(zone);
      push(dt.toISODate()!, {
        key: p.id, time: formatTime(dt.toJSDate(), zone, loc, me.hour_cycle), label: rev.activity, onPress: open, pending,
        sub: `${t('week.forPartner', { name: partner.display_name, time: formatTime(dt.toJSDate(), partner.time_zone, loc, me.hour_cycle) })}${pending ? ` · ${t('week.pending')}` : ''}`,
      });
    } else if (rev.local_date) {
      push(rev.local_date, { key: p.id, time: null, label: rev.activity, onPress: open, pending, sub: `${t('week.allDay')}${pending ? ` · ${t('week.pending')}` : ''}` });
    }
  }
  for (const a of data.data?.actions ?? []) {
    const mine = a.participants.find((x) => x.me);
    if (a.state !== 'active' || a.paused || mine?.response !== 'accepted') continue;
    for (const o of a.occurrences) {
      if (o.state === 'cancelled' || o.state === 'skipped') continue;
      const day = a.kind === 'task' ? a.due_date : o.starts_on;
      if (!day) continue;
      push(day, {
        key: o.id, time: null, label: a.title,
        sub: [t(a.kind === 'task' ? 'week.task' : 'week.ritual'), o.my_done ? t('week.done') : null].filter(Boolean).join(' · '),
        onPress: () => router.push({ pathname: '/space/actions', params: { kind: a.kind } }),
      });
    }
  }

  return (
    <Screen>
      <Header title={t('week.title')} subtitle={t('week.subtitle')} />
      <BestTimeCard
        me={{ zone, from: me.awake_from ?? 480, to: me.awake_to ?? 1380 }}
        partner={{ zone: partner.time_zone, from: partner.awake_from ?? 480, to: partner.awake_to ?? 1380 }}
        partnerName={partner.display_name}
        hourCycle={me.hour_cycle}
      />
      <ErrorNotice msg={data.msg} />
      {days.map((d) => {
        const items = byDay.get(d.toISODate()!)!.sort((x, y) => (x.time ?? '').localeCompare(y.time ?? ''));
        return (
          <View key={d.toISODate()} style={{ gap: space.sm }}>
            <Text style={type.label}>
              {d.equals(today) ? t('week.today') : d.setLocale(loc).toFormat(loc === 'en-US' ? 'cccc, LLL d' : "cccc, d 'de' LLL")}
            </Text>
            {items.length === 0 ? <Text style={type.caption}>{t('week.free')}</Text> : null}
            {items.map((e) => (
              <Pressable key={e.key} accessibilityRole="button" onPress={e.onPress}>
                <Card tone={e.pending ? 'beige' : 'white'}>
                  <Text style={type.body}>
                    {e.time ? <Text style={[type.label, { color: colors.primaryText }]}>{e.time} </Text> : null}
                    {e.label}
                  </Text>
                  <Text style={type.caption}>{e.sub}</Text>
                </Card>
              </Pressable>
            ))}
          </View>
        );
      })}
    </Screen>
  );
}
