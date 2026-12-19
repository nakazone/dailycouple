// S14 - Conta e preferências.
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { DayWindowSection } from '../../components/DayWindowSection';
import { ExportSection } from '../../components/ExportSection';
import { NotificationsSection } from '../../components/NotificationsSection';
import { ProfilePhotoSection } from '../../components/ProfilePhotoSection';
import { AppearanceSection } from '../../components/AppearanceSection';
import { Button, Screen } from '../../components/ui';
import { useSession } from '../../state/session';
import { space, type } from '../../theme';

export default function Account() {
  const { t } = useTranslation();
  const { profile, space: sp, signOut, refresh, setProfile } = useSession();
  if (!profile) return null;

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
      <ProfilePhotoSection />
      <Button label={t('profile.title')} variant="secondary" onPress={() => router.push('/profile-setup')} />

      <NotificationsSection profile={profile} onChange={refresh} />
      <AppearanceSection />
      <DayWindowSection profile={profile} onSaved={setProfile} />

      <Text style={type.label}>{t('account.data')}</Text>
      <ExportSection />

      {sp?.status === 'active' ? (
        <Button label={t('account.endBond')} variant="secondary" onPress={() => router.push('/account/end-bond')} />
      ) : null}
      <Button label={t('account.deleteAccount')} variant="text" onPress={() => router.push('/account/delete')} />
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
