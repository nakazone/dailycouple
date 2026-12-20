// Decoração leve por estação no Hoje: a estação de cada um (podem ser opostas) ou uma data especial.
import { DateTime } from 'luxon';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { seasonFor, specialFor, type Season } from '../lib/season';
import { colors, radius, space, type } from '../theme';
import { Icon, type IconName } from './Icon';

const ICON: Record<Season, IconName> = { summer: 'sun', autumn: 'leaf', winter: 'snowflake', spring: 'flower' };

export function SeasonLine({ myZone, partnerZone, partnerName }: { myZone: string; partnerZone: string; partnerName: string }) {
  const { t } = useTranslation();
  const now = DateTime.now().setZone(myZone);
  const special = specialFor(now.month, now.day, currentLocale());
  const mine = seasonFor(now.month, myZone);
  const theirs = seasonFor(DateTime.now().setZone(partnerZone).month, partnerZone);
  const icon: IconName = special === 'holidays' ? 'gift' : special ? 'heart' : ICON[mine];
  const text = special
    ? t(`today.season.special.${special}`)
    : mine === theirs
      ? t('today.season.same', { season: t(`today.season.names.${mine}`) })
      : t('today.season.split', { mine: t(`today.season.names.${mine}`), theirs: t(`today.season.namesLower.${theirs}`), name: partnerName });
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: space.xs + 2, backgroundColor: colors.blush, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 }}>
      <Icon name={icon} size={15} color={colors.primary} />
      <Text style={[type.caption, { color: colors.primaryText }]}>{text}</Text>
    </View>
  );
}
