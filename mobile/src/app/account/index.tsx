// S14 - Conta e preferências.
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, Text, View } from 'react-native';
import { Button, Notice, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useSession } from '../../state/session';
import { colors, space, type } from '../../theme';

export default function Account() {
  const { t } = useTranslation();
  const { profile, space: sp, signOut, refresh } = useSession();
  const [prefs, setPrefs] = useState({
    moments: profile?.notify_moments ?? true,
    plans: profile?.notify_plans ?? true,
    reminders: profile?.notify_reminders ?? true,
  });
  if (!profile) return null;

  async function toggle(k: keyof typeof prefs, v: boolean) {
    const next = { ...prefs, [k]: v };
    setPrefs(next);
    try {
      await api.saveNotificationPrefs(next.moments, next.plans, next.reminders);
      await refresh();
    } catch {
      setPrefs(prefs);
    }
  }

  const row = (label: string, k: keyof typeof prefs) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
      <Text style={[type.body, { flex: 1 }]}>{label}</Text>
      <Switch accessibilityLabel={label} value={prefs[k]} onValueChange={(v) => toggle(k, v)} trackColor={{ true: colors.primary }} />
    </View>
  );

  return (
    <Screen>
      <Button label={t('common.back')} variant="text" onPress={() => router.back()} />
      <Text accessibilityRole="header" style={type.title}>{t('account.title')}</Text>
      <View style={{ gap: space.xs }}>
        <Text style={type.label}>{profile.display_name}</Text>
        <Text style={type.caption}>
          {sp?.status === 'active' ? t('account.partner', { name: sp.partner.display_name }) : t('account.noPartner')}
        </Text>
        <Text style={type.caption}>{`${t('account.zone')}: ${profile.time_zone}`}</Text>
      </View>
      <Button label={t('profile.title')} variant="secondary" onPress={() => router.push('/profile-setup')} />

      <Text style={type.label}>{t('account.notifications')}</Text>
      {row(t('account.notifyMoments'), 'moments')}
      {row(t('account.notifyPlans'), 'plans')}
      {row(t('account.notifyReminders'), 'reminders')}

      <Text style={type.label}>{t('account.data')}</Text>
      <Notice>{t('account.dataSoon')}</Notice>

      {sp?.status === 'active' ? (
        <Button label={t('account.endBond')} variant="secondary" onPress={() => router.push('/account/end-bond')} />
      ) : null}
      <Button
        label={t('account.signOut')}
        variant="text"
        onPress={async () => {
          await signOut();
          router.replace('/welcome');
        }}
      />
    </Screen>
  );
}
