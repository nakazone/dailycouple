// S02 - Acesso e recuperação: e-mail + código do provedor (sem verificador próprio, RF01).
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { Button, Field, Notice, Screen } from '../components/ui';
import { supabase } from '../lib/supabase';
import { useSession } from '../state/session';
import { type } from '../theme';

export default function SignIn() {
  const { t } = useTranslation();
  const { refresh } = useSession();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    const e = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return setError(t('signIn.invalidEmail'));
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithOtp({ email: e, options: { shouldCreateUser: true } });
    setBusy(false);
    if (err) return setError(/fetch|network/i.test(err.message) ? t('common.offline') : t('common.genericError'));
    setSent(true);
  }

  async function verify() {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (err) return setError(/fetch|network/i.test(err.message) ? t('common.offline') : t('signIn.wrongCode'));
    await refresh();
    router.replace('/');
  }

  return (
    <Screen>
      <Text accessibilityRole="header" style={type.title}>{t('signIn.title')}</Text>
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
