// Integrações (seção 15): estado real de cada uma. Só conecta o que tem credencial no servidor;
// o resto diz por quê e qual caminho manual já funciona. Nunca exibimos conexão de mentira.
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { Card, ErrorNotice, Header, SmallButton, useLoader } from '../../components/space/kit';
import { Notice, Screen } from '../../components/ui';
import { openAuthorize } from '../../lib/openExternal';
import { spaceApi } from '../../lib/space';
import { type } from '../../theme';

const OAUTH = new Set(['trakt', 'google_calendar']);

export default function Integrations() {
  const { t } = useTranslation();
  const { provider, result } = useLocalSearchParams<{ provider?: string; result?: string }>();
  const list = useLoader(() => spaceApi.integrations());
  const name = (id: string) => t(`space.integrations.names.${id}`, { defaultValue: id });

  return (
    <Screen>
      <Header title={t('space.integrations.title')} subtitle={t('space.integrations.subtitle')} />
      {provider && result ? (
        <Notice tone={result === 'connected' ? 'blush' : 'danger'}>
          {t(`space.integrations.results.${result}`, { name: name(provider), defaultValue: t('space.integrations.results.failed', { name: name(provider) }) })}
        </Notice>
      ) : null}
      <ErrorNotice msg={list.msg} />
      {(list.data ?? []).map((p) => (
        <Card key={p.id} tone={p.state === 'connected' || p.state === 'ready' ? 'blush' : 'white'}>
          <Text style={type.label}>{name(p.id)}</Text>
          <Text style={type.caption}>{t(`space.integrations.states.${p.state}`)}</Text>
          <Text style={type.body}>
            {p.state === 'ready' || p.state === 'connected' || p.state === 'available'
              ? t(`space.integrations.use.${p.id}`, { defaultValue: '' })
              : t(`space.integrations.manual.${p.id}`, { defaultValue: t('space.integrations.manual.default') })}
          </Text>
          {OAUTH.has(p.id) && p.state === 'available' ? (
            <SmallButton label={t('space.integrations.connect')} disabled={list.busy} onPress={() => list.run(async () => openAuthorize(await spaceApi.integrationStart(p.id)))} />
          ) : null}
          {OAUTH.has(p.id) && p.state === 'connected' ? (
            <SmallButton label={t('space.integrations.disconnect')} tone="muted" disabled={list.busy} onPress={() => list.run(() => spaceApi.integrationDisconnect(p.id))} />
          ) : null}
        </Card>
      ))}
      <Text style={type.caption}>{t('space.integrations.tmdbCredit')}</Text>
    </Screen>
  );
}
