// S04 - Seu convite (+ confirmação do pedido recebido) e acesso ao rascunho (S06).
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, Text, View } from 'react-native';
import { Button, Notice, Screen } from '../../components/ui';
import { currentLocale } from '../../i18n';
import { api } from '../../lib/api';
import { authApi } from '../../lib/http';
import { useSession } from '../../state/session';
import { colors, font, radius, shadow, space, type } from '../../theme';
import { HeartSymbol } from '../../components/HeartSymbol';
import { errorText } from '../../lib/errorText';

type Invite = { token: string; code: string; expires_at: string };
type Claim = { invite_id: string; claimant_name: string; claim_expires_at: string };

export default function InviteScreen() {
  const { t } = useTranslation();
  const { space: status, refresh, signOut } = useSession();
  // Mostra com qual conta a pessoa entrou: evita esperar convite na conta errada.
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    void authApi.email().then(setEmail);
  }, []);
  // O token só existe na memória desta tela: o servidor guarda apenas o hash.
  const [invite, setInvite] = useState<Invite | null>(null);
  const [claim, setClaim] = useState<Claim | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const poll = useCallback(async () => {
    try {
      setClaim(await api.pendingClaim());
      await refresh();
    } catch (e) {
      setMsg(errorText(t, e));
    }
  }, [refresh, t]);

  useFocusEffect(
    useCallback(() => {
      void poll();
      const id = setInterval(poll, 10_000); // E3: trocar por aviso/realtime
      return () => clearInterval(id);
    }, [poll]),
  );

  if (status?.status === 'active') {
    router.replace('/(tabs)');
    return null;
  }

  const expired = invite && new Date(invite.expires_at) <= new Date();
  // Link https (Vercel) que abre o app; sem site configurado, usa o esquema do app.
  const web = (process.env.EXPO_PUBLIC_WEB_URL ?? 'https://dailycouple.app').replace(/\/$/, '');
  const link = !invite
    ? ''
    : web
      ? `${web}/j/${invite.token}`
      : Linking.createURL('/pairing/join', { queryParams: { t: invite.token } });

  async function create() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.createInvite();
      if (r.status === 'too_soon') setMsg(t('invite.tooSoon'));
      else setInvite(r);
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!claim) return;
    setBusy(true);
    try {
      const r = await api.confirmPairing(claim.invite_id);
      if (r.status === 'active' || r.status === 'already_connected') {
        await refresh();
        router.replace('/(tabs)');
      } else if (r.status === 'claim_expired') setMsg(t('invite.claimExpired'));
      else setMsg(t(`join.status.${r.status}`, t('common.genericError')));
      await poll();
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  async function decline() {
    if (!claim) return;
    await api.declineClaim(claim.invite_id);
    setInvite(null);
    setClaim(null);
  }

  const when = (iso: string) =>
    new Intl.DateTimeFormat(currentLocale(), { weekday: 'short', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: space.sm }}>
        <HeartSymbol size={96} />
        <Text accessibilityRole="header" style={[type.title, { textAlign: 'center' }]}>{t('invite.title')}</Text>
      </View>

      {claim ? (
        <Notice tone="blush">
          <View style={{ gap: space.md }}>
            <Text style={type.label}>{t('invite.claimTitle', { name: claim.claimant_name })}</Text>
            <Text style={type.body}>{t('invite.claimBody')}</Text>
            <Button label={t('invite.confirm', { name: claim.claimant_name })} onPress={confirm} loading={busy} />
            <Button label={t('invite.decline')} variant="text" onPress={decline} />
          </View>
        </Notice>
      ) : null}

      <Text style={[type.body, { textAlign: 'center', color: colors.textMuted }]}>{t('invite.intro')}</Text>

      {!invite && !claim ? (
        <View style={[{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, gap: space.md }, shadow]}>
          {(['one', 'two', 'three'] as const).map((k, i) => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={[type.label, { color: colors.primaryText }]}>{i + 1}</Text>
              </View>
              <Text style={[type.body, { flex: 1, fontSize: 15 }]}>{t(`invite.steps.${k}`)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {invite && !expired ? (
        <View style={{ gap: space.md }}>
          <Text style={type.caption}>{t('invite.code')}</Text>
          <Text selectable accessibilityLabel={invite.code.split('').join(' ')} style={{ fontFamily: font.semibold, fontSize: 32, letterSpacing: 4, color: colors.text }}>
            {invite.code.slice(0, 4)}-{invite.code.slice(4)}
          </Text>
          <Text style={type.caption}>{t('invite.expiresAt', { when: when(invite.expires_at) })}</Text>
          <Button
            label={t('invite.share')}
            onPress={() => Share.share({ message: t('invite.shareMessage', { link, code: invite.code }) })}
          />
          <Button
            label={t('invite.copy')}
            variant="secondary"
            onPress={async () => {
              await Clipboard.setStringAsync(invite.code);
              setMsg(t('invite.copied'));
            }}
          />
          <Text style={[type.caption, { textAlign: 'center' }]}>{t('invite.waiting')}</Text>
        </View>
      ) : (
        <>
          {expired ? <Notice>{t('invite.expired')}</Notice> : null}
          {status?.status === 'waiting' && !invite && status.invite_expires_at ? (
            <Text style={type.caption}>{t('invite.expiresAt', { when: when(status.invite_expires_at) })}</Text>
          ) : null}
          <Button label={expired || status?.status === 'waiting' ? t('invite.regenerate') : t('invite.create')} onPress={create} loading={busy} />
        </>
      )}

      {msg ? <Notice>{msg}</Notice> : null}

      <Button label={t('invite.prepareDraft')} variant="secondary" onPress={() => router.push('/moment/new')} />
      <Button label={t('invite.haveCode')} variant="text" onPress={() => router.push('/pairing/join')} />
      <Button label={t('account.title')} variant="text" onPress={() => router.push('/account')} />
      {email ? <Text style={[type.caption, { textAlign: 'center' }]}>{t('invite.signedInAs', { email })}</Text> : null}
      <Button
        label={t('invite.otherAccount')}
        variant="text"
        onPress={async () => {
          await signOut();
          router.replace('/welcome');
        }}
      />
    </Screen>
  );
}
