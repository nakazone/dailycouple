// Janela em que a pessoa costuma estar acordada (base da "melhor hora para conversar").
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { api, type Profile } from '../lib/api';
import { errorText } from '../lib/errorText';
import { space, type } from '../theme';
import { DateTimeField } from './DateTimeField';
import { Button, Notice } from './ui';

const toDate = (m: number) => {
  const d = new Date();
  d.setHours(Math.floor(m / 60), m % 60, 0, 0);
  return d;
};
const toMinutes = (d: Date) => d.getHours() * 60 + d.getMinutes();

export function DayWindowSection({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const { t } = useTranslation();
  const [from, setFrom] = useState(toDate(profile.awake_from ?? 480));
  const [to, setTo] = useState(toDate(profile.awake_to ?? 1380));
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const is24 = profile.hour_cycle === 'h23';

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      onSaved(await api.saveDayWindow(toMinutes(from), toMinutes(to)));
      setMsg({ text: t('account.windowSaved'), ok: true });
    } catch (e) {
      setMsg({ text: errorText(t, e), ok: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.label}>{t('account.dayWindow')}</Text>
      <Text style={type.caption}>{t('account.dayWindowHint')}</Text>
      <DateTimeField label={t('account.wakeUp')} mode="time" value={from} onChange={setFrom} is24Hour={is24} />
      <DateTimeField label={t('account.sleep')} mode="time" value={to} onChange={setTo} is24Hour={is24} />
      <Button label={t('account.saveWindow')} variant="secondary" onPress={save} loading={busy} />
      {msg ? <Notice tone={msg.ok ? 'blush' : 'danger'}>{msg.text}</Notice> : null}
    </View>
  );
}
