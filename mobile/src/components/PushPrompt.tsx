// Pedido de avisos no contexto de um benefício (RF08), depois do vínculo. Some ao ativar ou recusar.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { api } from '../lib/api';
import { enablePush, pushSupport } from '../lib/push';
import { colors, radius, space, type } from '../theme';
import { Button } from './ui';

const KEY = 'dc.pushPrompt.dismissed.v1';

export function PushPrompt({ partnerName }: { partnerName: string }) {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const s = pushSupport();
    if (s === 'unsupported' || s === 'denied') return;
    void (async () => {
      if (await AsyncStorage.getItem(KEY)) return;
      try {
        if ((await api.notificationStatus()).devices > 0) return;
      } catch {
        return;
      }
      setShow(true);
    })();
  }, []);

  if (!show) return null;

  async function enable() {
    if (pushSupport() === 'needs_install') return setNote(t('account.deviceNeedsInstall'));
    setBusy(true);
    const r = await enablePush();
    setBusy(false);
    if (r === 'enabled' || r === 'denied') {
      await AsyncStorage.setItem(KEY, '1');
      setShow(false);
    } else setNote(t(r === 'needs_install' ? 'account.deviceNeedsInstall' : 'account.deviceError'));
  }
  async function later() {
    await AsyncStorage.setItem(KEY, '1');
    setShow(false);
  }

  return (
    <View style={{ backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
      <Text style={type.label}>{t('pushPrompt.title', { name: partnerName })}</Text>
      <Text style={type.caption}>{note ?? t('pushPrompt.body')}</Text>
      <Button label={t('pushPrompt.enable')} onPress={enable} loading={busy} />
      <Button label={t('pushPrompt.later')} variant="text" onPress={later} />
    </View>
  );
}
