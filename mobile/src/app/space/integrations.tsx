// Integrações (seção 15): mostra o estado real. Nenhuma está conectada nesta versão; cada
// item diz o caminho manual que já funciona. Nunca exibimos uma conexão de mentira.
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { Card, ErrorNotice, Header, useLoader } from '../../components/space/kit';
import { Screen } from '../../components/ui';
import { spaceApi } from '../../lib/space';
import { type } from '../../theme';

export default function Integrations() {
  const { t } = useTranslation();
  const list = useLoader(() => spaceApi.integrations());
  return (
    <Screen>
      <Header title={t('space.integrations.title')} subtitle={t('space.integrations.subtitle')} />
      <ErrorNotice msg={list.msg} />
      {(list.data ?? []).map((p) => (
        <Card key={p.id} tone={p.state === 'connected' ? 'blush' : 'white'}>
          <Text style={type.label}>{t(`space.integrations.names.${p.id}`, { defaultValue: p.id })}</Text>
          <Text style={type.caption}>{t(`space.integrations.states.${p.state}`)}</Text>
          <Text style={type.body}>{t(`space.integrations.manual.${p.id}`, { defaultValue: t('space.integrations.manual.default') })}</Text>
        </Card>
      ))}
    </Screen>
  );
}
