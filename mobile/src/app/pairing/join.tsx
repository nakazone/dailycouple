// S05 - Conectar contas. Abre pelo link (?t=token) ou pelo código manual.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { Button, Field, Notice, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useSession } from '../../state/session';
import { space as sp, type } from '../../theme';
import { errorText } from '../../lib/errorText';
import { savePendingInvite } from '../../lib/pendingInvite';

export default function JoinScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ t?: string }>();
  const { session, profile, space, refresh } = useSession();
  const [secret, setSecret] = useState(params.t ?? '');
  const [issuer, setIssuer] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (params.t && !(session && profile)) void savePendingInvite(String(params.t));
  }, [params.t, session, profile]);

  useEffect(() => {
    if (params.t && session && profile) void lookup(params.t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.t, session, profile]);

  // Depois do pedido, espera a confirmação de quem convidou.
  useEffect(() => {
    if (!requested) return;
    const id = setInterval(() => void refresh(), 10_000);
    return () => clearInterval(id);
  }, [requested, refresh]);
  useEffect(() => {
    if (space?.status === 'active') router.replace('/(tabs)');
  }, [space]);

  if (!session || !profile) {
    // Precisa entrar na própria conta antes; o link continua válido.
    return (
      <Screen>
        <Text style={type.title}>{t('join.title')}</Text>
        <Notice>{t('errors.profile_required')}</Notice>
        <Button label={t('welcome.start')} onPress={() => router.replace('/')} />
      </Screen>
    );
  }

  function explain(status: string) {
    setMsg(t(`join.status.${status}`, t('common.genericError')));
  }

  async function lookup(s = secret) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.previewInvite(s.trim());
      if ((r.status === 'issued' || r.status === 'claimed') && !r.claimed_by_other) setIssuer(r.issuer_name ?? '');
      else explain(r.claimed_by_other ? 'claimed_by_other' : r.status);
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  async function request() {
    setBusy(true);
    try {
      const r = await api.claimInvite(secret.trim());
      if (r.status === 'claimed') setRequested(true);
      else if (r.status === 'already_connected') {
        await refresh();
        router.replace('/(tabs)');
      } else explain(r.status);
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text accessibilityRole="header" style={type.title}>{t('join.title')}</Text>
      {!issuer ? (
        <>
          <Field label={t('join.codeLabel')} value={secret} onChangeText={setSecret} autoCapitalize="characters" autoCorrect={false} />
          <Button label={t('join.lookup')} onPress={() => lookup()} loading={busy} disabled={secret.trim().length < 6} />
        </>
      ) : requested ? (
        <Notice tone="blush">{t('join.requested', { name: issuer })}</Notice>
      ) : (
        <View style={{ gap: sp.md }}>
          <Text style={type.body}>{t('join.from', { name: issuer })}</Text>
          <Button label={t('join.request')} onPress={request} loading={busy} />
        </View>
      )}
      {msg ? <Notice>{msg}</Notice> : null}
      {requested ? <Button label={t('common.back')} variant="text" onPress={() => router.replace('/')} /> : null}
    </Screen>
  );
}
