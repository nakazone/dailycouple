// S15 - Encerrar vínculo (Fluxo C). Confirmação individual; não exige o parceiro.
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { Button, Notice, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { clearSharedCache } from '../../lib/outboxStore';
import { useSession } from '../../state/session';
import { type } from '../../theme';

export default function EndBond() {
  const { t } = useTranslation();
  const { space, refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (space?.status !== 'active') return null;

  async function end() {
    setBusy(true);
    setError(false);
    try {
      await api.endSpace(space!.status === 'active' ? space!.space_id : '');
      await clearSharedCache();
      await refresh();
      router.replace('/');
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Button label={t('common.back')} variant="text" onPress={() => router.back()} />
      <Text accessibilityRole="header" style={type.title}>{t('endBond.title')}</Text>
      <Text style={type.body}>{t('endBond.body1')}</Text>
      <Text style={type.body}>{t('endBond.body2')}</Text>
      <Text style={type.body}>{t('endBond.body3')}</Text>
      {error ? <Notice tone="danger">{t('common.offline')}</Notice> : null}
      <Button label={t('endBond.confirm')} onPress={end} loading={busy} />
    </Screen>
  );
}
