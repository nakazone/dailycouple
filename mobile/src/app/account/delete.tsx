// S16 - Excluir conta (RF09). Confirmação digitada; não há como desfazer.
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { Button, Field, Notice, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { errorText } from '../../lib/errorText';
import { setToken } from '../../lib/http';
import { clearSharedCache } from '../../lib/outboxStore';
import { disablePush } from '../../lib/push';
import { type } from '../../theme';

export default function DeleteAccount() {
  const { t } = useTranslation();
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = word.trim().toUpperCase() === t('deleteAccount.word');

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await disablePush().catch(() => {});
      await api.deleteAccount();
      await clearSharedCache();
      await setToken(null);
      router.replace('/welcome');
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Button label={t('common.back')} variant="text" onPress={() => router.back()} />
      <Text accessibilityRole="header" style={type.title}>{t('deleteAccount.title')}</Text>
      <Text style={type.body}>{t('deleteAccount.body1')}</Text>
      <Text style={type.body}>{t('deleteAccount.body2')}</Text>
      <Text style={type.body}>{t('deleteAccount.body3')}</Text>
      <Field label={t('deleteAccount.typeLabel')} value={word} onChangeText={setWord} autoCapitalize="characters" autoCorrect={false} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button label={t('deleteAccount.confirm')} onPress={remove} loading={busy} disabled={!ok} />
    </Screen>
  );
}
