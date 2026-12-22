// Mapa do casal em tela cheia (Naka, 22/12/2026: "ver divisão dos estados, detalhes do mapa"):
// o mesmo mapa da capa, agora com zoom e arraste para ver os detalhes.
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { COUPLE_MAP_AVAILABLE, CoupleMap } from '../components/CoupleMap';
import { Header } from '../components/space/kit';
import { Notice, Screen } from '../components/ui';
import { homeOf } from '../lib/place';
import { useActiveSpace, useSession } from '../state/session';
import { colors, radius } from '../theme';

export default function CoupleMapScreen() {
  const { t } = useTranslation();
  const { profile } = useSession();
  const active = useActiveSpace();
  if (!active || !profile) return null;
  const me = homeOf(profile);
  const partner = homeOf(active.partner);
  return (
    <Screen scroll={false} width="page">
      <Header title={t('coupleMap.title')} back="/" />
      {COUPLE_MAP_AVAILABLE && (me || partner) ? (
        <View style={{ flex: 1, minHeight: 420, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.blush }}>
          <CoupleMap
            interactive
            me={me}
            partner={partner}
            meWho={{ name: profile.display_name, avatar: profile.avatar_path }}
            partnerWho={{ name: active.partner.display_name, avatar: active.partner.avatar_path }}
          />
        </View>
      ) : (
        <Notice>{t('coupleMap.empty')}</Notice>
      )}
    </Screen>
  );
}
