// S14 - Conta e preferências. Redesenho 21/12/2026 (Naka: "desconexa do restante do app"):
// mesmo cabeçalho das telas de Nós, cartão de perfil e grupos em cartões brancos com
// ícones em círculo, sem textos de explicação.
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AccountGroup, AccountRow } from './AccountRow';
import { AppearanceSection } from '../AppearanceSection';
import { DayWindowSection } from '../DayWindowSection';
import { ExportSection } from '../ExportSection';
import { NotificationsSection } from '../NotificationsSection';
import { ProfilePhotoSection } from '../ProfilePhotoSection';
import { AppHeader } from '../AppHeader';
import { Header, Section } from '../space/kit';
import { Screen } from '../ui';
import { useSession } from '../../state/session';
import { homeOf } from '../../lib/place';

export function AccountScreen({ inTab }: { inTab?: boolean }) {
  const { t } = useTranslation();
  const { profile, space: sp, signOut, refresh, setProfile } = useSession();
  if (!profile) return null;

  return (
    <Screen>
      {inTab ? <AppHeader me={profile.display_name} title={t('account.title')} noAvatar /> : <Header title={t('account.title')} back="/" />}
      <ProfilePhotoSection />

      <Section title={t('account.notifications')}>
        <NotificationsSection profile={profile} onChange={refresh} />
      </Section>

      <Section title={t('account.preferences')}>
        {sp?.status === 'active' ? (
          <AccountGroup>
            <AccountRow first icon="pin" tint="sky" title={t('homePlace.title')} detail={homeOf(profile) ? t('homePlace.on') : t('homePlace.off')} onPress={() => router.push('/account/home-place')} />
          </AccountGroup>
        ) : null}
        <DayWindowSection profile={profile} onSaved={setProfile} />
        <AppearanceSection />
      </Section>

      <Section title={t('support.section')}>
        <AccountGroup>
          <AccountRow first icon="heart" title={t('support.title')} detail={t('support.entry')} onPress={() => router.push('/account/support')} />
        </AccountGroup>
      </Section>

      <Section title={t('account.data')}>
        <AccountGroup>
          <ExportSection first />
          {sp?.status === 'active' ? (
            <AccountRow icon="unlink" tint="sand" title={t('account.endBond')} onPress={() => router.push('/account/end-bond')} />
          ) : null}
          <AccountRow
            icon="logout"
            tint="sand"
            title={t('account.signOut')}
            onPress={async () => {
              await signOut();
              router.replace('/welcome');
            }}
          />
          <AccountRow icon="trash" danger title={t('account.deleteAccount')} onPress={() => router.push('/account/delete')} />
        </AccountGroup>
      </Section>
    </Screen>
  );
}
