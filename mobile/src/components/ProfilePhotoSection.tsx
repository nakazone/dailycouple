// Cartão do perfil na Conta (21/12/2026): foto (toque para trocar), nome, par e cidade.
// Foto de perfil (decisão de Naka, 17/12/2026): aparece no topo das abas e nos momentos.
// Mesmo caminho das fotos dos momentos: otimiza no aparelho (sem metadados), sobe por URL
// assinada para o bucket privado e só o par do vínculo ativo consegue ler.
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { api } from '../lib/api';
import { errorText } from '../lib/errorText';
import { pickPhoto } from '../lib/photo';
import { useSession } from '../state/session';
import { colors, font, radius, shadow, space, type } from '../theme';
import { Icon } from './Icon';
import { Avatar } from './Avatar';
import { SmallButton } from './space/kit';

export function ProfilePhotoSection() {
  const { t } = useTranslation();
  const { profile, space: sp, refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!profile) return null;
  const active = sp?.status === 'active' ? sp.space_id : null;

  async function choose() {
    if (!active) return;
    setMsg(null);
    const pick = await pickPhoto();
    if (pick.kind === 'cancelled') return;
    if (pick.kind !== 'ok') return setMsg(t(pick.kind === 'denied' ? 'moment.photoPermission' : 'moment.failure.media_rejected'));
    setBusy(true);
    try {
      const id = Crypto.randomUUID();
      const reg = await api.registerMedia(id, active);
      if (reg.status !== 'ok') throw new Error(reg.status);
      await api.uploadPhoto(reg.path!, pick.uri);
      const r = await api.setAvatar(id);
      if (r.status !== 'ok') throw new Error(r.status);
      await refresh();
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api.setAvatar(null);
      await refresh();
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  const partner = sp?.status === 'active' ? sp.partner.display_name : null;
  const detail = [partner ? t('account.partner', { name: partner }) : t('account.noPartner'), profile.city_label].filter(Boolean).join(' · ');
  return (
    <View style={[{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, alignItems: 'center', gap: space.sm }, shadow]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={profile.avatar_path ? t('account.photo.change') : t('account.photo.choose')}
        disabled={!active || busy}
        onPress={choose}
        style={{ width: 96, height: 96 }}
      >
        <Avatar name={profile.display_name} path={profile.avatar_path} size={96} />
        {active ? (
          <View style={{ position: 'absolute', right: -2, bottom: -2, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.primary, borderWidth: 3, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
            {busy ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Icon name="camera" size={16} color={colors.onPrimary} />}
          </View>
        ) : null}
      </Pressable>
      <Text style={{ fontFamily: font.display, fontSize: 26, lineHeight: 32, color: colors.text, textAlign: 'center' }}>{profile.display_name}</Text>
      <Text style={[type.caption, { textAlign: 'center' }]}>{detail}</Text>
      <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', justifyContent: 'center', marginTop: space.xs }}>
        <SmallButton label={t('account.editProfile')} onPress={() => router.push('/profile-setup')} />
        {profile.avatar_path ? <SmallButton label={t('account.photo.remove')} tone="muted" disabled={busy} onPress={remove} /> : null}
      </View>
      {msg ? <Text accessibilityLiveRegion="polite" style={[type.caption, { color: colors.danger, textAlign: 'center' }]}>{msg}</Text> : null}
    </View>
  );
}
