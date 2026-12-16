// Avisos: este aparelho (Web Push) e preferências por categoria (RF08).
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, Text, View } from 'react-native';
import { api, type Profile } from '../lib/api';
import { enablePush, pushSupport } from '../lib/push';
import { colors, space, type } from '../theme';
import { Button, Notice } from './ui';

export function NotificationsSection({ profile, onChange }: { profile: Profile; onChange: () => Promise<void> }) {
  const { t } = useTranslation();
  const [prefs, setPrefs] = useState({ moments: profile.notify_moments, plans: profile.notify_plans, reminders: profile.notify_reminders });
  const [devices, setDevices] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const support = pushSupport();

  const load = useCallback(async () => {
    try {
      setDevices((await api.notificationStatus()).devices);
    } catch {
      setDevices(null);
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function toggle(k: keyof typeof prefs, v: boolean) {
    const next = { ...prefs, [k]: v };
    setPrefs(next);
    try {
      await api.saveNotificationPrefs(next.moments, next.plans, next.reminders);
      await onChange();
    } catch {
      setPrefs(prefs);
    }
  }

  async function enable() {
    setBusy(true);
    setMsg(null);
    const r = await enablePush();
    setBusy(false);
    if (r === 'enabled') await load();
    else setMsg(t(r === 'needs_install' ? 'account.deviceNeedsInstall' : r === 'denied' ? 'account.deviceDenied' : r === 'error' ? 'account.deviceError' : 'account.deviceUnsupported'));
  }

  const row = (label: string, k: keyof typeof prefs) => (
    <View key={k} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
      <Text style={[type.body, { flex: 1 }]}>{label}</Text>
      <Switch accessibilityLabel={label} value={prefs[k]} onValueChange={(v) => toggle(k, v)} trackColor={{ true: colors.primary, false: colors.border }} thumbColor={colors.onPrimary} {...({ activeThumbColor: colors.onPrimary } as object)} />
    </View>
  );

  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.label}>{t('account.notifications')}</Text>
      {support === 'needs_install' ? (
        <Notice tone="blush">{t('account.deviceNeedsInstall')}</Notice>
      ) : support === 'unsupported' ? (
        <Notice>{t('account.deviceUnsupported')}</Notice>
      ) : support === 'denied' ? (
        <Notice tone="danger">{t('account.deviceDenied')}</Notice>
      ) : devices && devices > 0 ? (
        <Notice tone="blush">{t('account.deviceOn')}</Notice>
      ) : (
        <Button label={t('account.deviceEnable')} variant="secondary" onPress={enable} loading={busy} />
      )}
      {msg ? <Notice tone="danger">{msg}</Notice> : null}
      {row(t('account.notifyMoments'), 'moments')}
      {row(t('account.notifyPlans'), 'plans')}
      {row(t('account.notifyReminders'), 'reminders')}
      <Text style={type.caption}>{t('account.quietInfo')}</Text>
    </View>
  );
}
