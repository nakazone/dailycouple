// S02 - Acesso e recuperação: e-mail + código do provedor (sem verificador próprio, RF01).
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HeartSymbol } from '../components/HeartSymbol';
import { Text, View } from 'react-native';
import { Button, Field, Notice, Screen } from '../components/ui';
import { signInWithGoogle } from '../lib/google';
import { ApiError, authApi } from '../lib/http';
import { NetworkError } from '../lib/outbox';
import { useSession } from '../state/session';
import { space, type } from '../theme';
import { errorText } from '../lib/errorText';

export default function SignIn() {
  const { t } = useTranslation();
  const { refresh } = useSession();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [google, setGoogle] = useState(false);

  useEffect(() => {
    void authApi.googleEnabled().then(setGoogle);
  }, []);

  async function withGoogle() {
    setBusy(true);
    setError(null);
    try {
      if ((await signInWithGoogle()) === 'ok') {
        await refresh();
        router.replace('/');
      }
    } catch (e) {
      setError(e instanceof NetworkError ? t('common.offline') : t('signIn.googleFailed'));
    } finally {
      setBusy(false);
    }
  }

  const normalized = () => email.trim().toLowerCase();

  async function send() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized())) return setError(t('signIn.invalidEmail'));
    setBusy(true);
    setError(null);
    try {
      await authApi.sendCode(normalized());
      setSent(true);
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    setError(null);
    try {
      await authApi.verify(normalized(), code.trim());
      await refresh();
      router.replace('/');
    } catch (e) {
      setError(e instanceof ApiError ? t('signIn.wrongCode') : t('common.offline'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: space.sm }}>
        <HeartSymbol size={88} />
        <Text accessibilityRole="header" style={[type.title, { textAlign: 'center' }]}>{t('signIn.title')}</Text>
      </View>
      {google && !sent ? (
        <>
          <Button label={t('signIn.google')} variant="secondary" onPress={withGoogle} disabled={busy} />
          <Text style={type.body}>{t('signIn.orEmail')}</Text>
        </>
      ) : null}
      <Field
        label={t('signIn.emailLabel')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        editable={!sent}
        error={!sent ? error : null}
      />
      {sent ? (
        <>
          <Notice>{t('signIn.codeSent', { email: email.trim() })}</Notice>
          <Field
            label={t('signIn.codeLabel')}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            error={error}
          />
          <Button label={t('signIn.verify')} onPress={verify} loading={busy} disabled={code.trim().length < 6} />
          <Button label={t('signIn.resend')} variant="text" onPress={send} disabled={busy} />
        </>
      ) : (
        <Button label={t('signIn.sendCode')} onPress={send} loading={busy} />
      )}
    </Screen>
  );
}
