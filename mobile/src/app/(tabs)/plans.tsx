// S10 - Planos. Etapa E2 (fusos, revisões imutáveis, aceite por revisão, visita por data).
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { Notice, Screen } from '../../components/ui';
import { type } from '../../theme';

export default function Plans() {
  const { t } = useTranslation();
  return (
    <Screen>
      <Text accessibilityRole="header" style={type.title}>{t('plans.title')}</Text>
      <Notice>{t('plans.comingSoon')}</Notice>
    </Screen>
  );
}
