// Foto de perfil (decisão de Naka, 17/12/2026): aparece no topo das abas e nos momentos.
// Mesmo caminho das fotos dos momentos: otimiza no aparelho (sem metadados), sobe por URL
// assinada para o bucket privado e só o par do vínculo ativo consegue ler.
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { api } from '../lib/api';
import { errorText } from '../lib/errorText';
import { pickPhoto } from '../lib/photo';
import { useSession } from '../state/session';
import { colors, space, type } from '../theme';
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

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.blush, borderRadius: 18, padding: space.md }}>
      <Avatar name={profile.display_name} path={profile.avatar_path} size={72} />
      <View style={{ flex: 1, gap: space.sm }}>
        <Text style={type.label}>{t('account.photo.title')}</Text>
        {active ? (
          <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
            <SmallButton label={busy ? t('account.photo.sending') : profile.avatar_path ? t('account.photo.change') : t('account.photo.choose')} disabled={busy} onPress={choose} />
            {profile.avatar_path ? <SmallButton label={t('account.photo.remove')} tone="muted" disabled={busy} onPress={remove} /> : null}
          </View>
        ) : (
          <Text style={type.caption}>{t('account.photo.needsBond')}</Text>
        )}
        {msg ? <Text accessibilityLiveRegion="polite" style={[type.caption, { color: colors.danger }]}>{msg}</Text> : null}
      </View>
    </View>
  );
}
