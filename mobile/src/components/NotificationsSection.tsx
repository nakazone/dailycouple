// Avisos: este aparelho (Web Push) e preferências por categoria (RF08).
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, Text, View } from 'react-native';
import { api, type Profile } from '../lib/api';
import { enablePush, pushSupport } from '../lib/push';
import { colors, space, type } from '../theme';
import { AccountGroup, AccountRow } from './account/AccountRow';
import { SmallButton } from './space/kit';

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

  const deviceDetail =
    support === 'needs_install' ? t('account.deviceNeedsInstall')
    : support === 'unsupported' ? t('account.deviceUnsupported')
    : support === 'denied' ? t('account.deviceDenied')
    : devices && devices > 0 ? t('account.deviceOnShort')
    : t('account.deviceOffShort');
  const canEnable = support !== 'needs_install' && support !== 'unsupported' && support !== 'denied' && !(devices && devices > 0);

  const row = (label: string, k: keyof typeof prefs) => (
    <View key={k} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, borderTopWidth: 1, borderTopColor: colors.divider, paddingHorizontal: space.md }}>
      <Text style={[type.body, { flex: 1 }]}>{label}</Text>
      <Switch accessibilityLabel={label} value={prefs[k]} onValueChange={(v) => toggle(k, v)} trackColor={{ true: colors.primary, false: colors.border }} thumbColor={colors.onPrimary} {...({ activeThumbColor: colors.onPrimary } as object)} />
    </View>
  );

  return (
    <AccountGroup>
      <AccountRow
        first
        icon="bell"
        tint="rose"
        title={t('account.device')}
        detail={deviceDetail}
        right={canEnable ? <SmallButton label={busy ? t('account.saving') : t('account.deviceEnableShort')} disabled={busy} onPress={enable} /> : <View />}
      >
        {msg ? <Text accessibilityLiveRegion="polite" style={[type.caption, { color: colors.danger }]}>{msg}</Text> : null}
      </AccountRow>
      {row(t('account.notifyMoments'), 'moments')}
      {row(t('account.notifyPlans'), 'plans')}
      {row(t('account.notifyReminders'), 'reminders')}
    </AccountGroup>
  );
}
