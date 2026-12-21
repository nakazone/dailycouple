// Janela em que a pessoa costuma estar acordada (base da "melhor hora para conversar").
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { api, type Profile } from '../lib/api';
import { errorText } from '../lib/errorText';
import { colors, space, type } from '../theme';
import { AccountGroup, AccountRow } from './account/AccountRow';
import { DateTimeField } from './DateTimeField';
import { SmallButton } from './space/kit';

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
    <AccountGroup>
      <AccountRow first icon="sunrise" tint="peach" title={t('account.dayWindow')}>
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <DateTimeField label={t('account.wakeUp')} mode="time" value={from} onChange={setFrom} is24Hour={is24} />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <DateTimeField label={t('account.sleep')} mode="time" value={to} onChange={setTo} is24Hour={is24} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
          <SmallButton label={busy ? t('account.saving') : t('account.saveWindow')} disabled={busy} onPress={save} />
          {msg ? <Text accessibilityLiveRegion="polite" style={[type.caption, { color: msg.ok ? colors.primaryText : colors.danger, flexShrink: 1 }]}>{msg.text}</Text> : null}
        </View>
      </AccountRow>
    </AccountGroup>
  );
}
