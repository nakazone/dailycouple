// Aba Mapa (21/12/2026, barra nova do Naka): os momentos onde foram marcados e o atalho para
// a localização compartilhada do par (sempre por escolha de cada um).
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppHeader } from '../../components/AppHeader';
import { MomentsMap } from '../../components/MomentsMap';
import { PLACE_MAP_AVAILABLE } from '../../components/PlaceMap';
import { EmptyState, LinkRow } from '../../components/space/kit';
import { Screen } from '../../components/ui';
import { useActiveSpace } from '../../state/session';

export default function MapTab() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  if (!active) return null;
  return (
    <Screen width="page">
      <AppHeader me={active.me.display_name} title={t('map.title')} />
      {PLACE_MAP_AVAILABLE ? (
        <MomentsMap myId={active.me.id} partnerName={active.partner.display_name} you={t('today.you')} />
      ) : (
        <EmptyState icon="pin" text={t('map.nativeSoon')} />
      )}
      <LinkRow icon="pin" title={t('map.partnerLocation', { name: active.partner.display_name })} onPress={() => router.push('/space/location')} />
      <LinkRow icon="camera" title={t('map.addPlace')} onPress={() => router.push('/moment/new')} />
    </Screen>
  );
}
