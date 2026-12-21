// S09 - Momento. Resolve pelo id com a permissão atual (mesmo caminho por Hoje ou Memórias).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { isSticker, STICKERS, Sticker, type StickerKey } from '../../components/Sticker';
import { HeartButton, HeartIcon, usePhotoUrl } from '../../components/MomentCard';
import { Icon } from '../../components/Icon';
import { PlaceMap } from '../../components/PlaceMap';
import { PlacePicker } from '../../components/PlacePicker';
import { SmallButton } from '../../components/space/kit';
import { Button, Notice, Screen } from '../../components/ui';
import { errorText } from '../../lib/errorText';
import type { Place } from '../../lib/place';
import { currentLocale } from '../../i18n';
import { api, type MomentRow } from '../../lib/api';
import { useReactions } from '../../state/reactions';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, type } from '../../theme';
import { confirmAction } from '../../lib/confirm';

type View_ = { kind: 'loading' } | { kind: 'ok'; m: MomentRow } | { kind: 'deleted' } | { kind: 'unavailable' } | { kind: 'error' };

export default function MomentDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const active = useActiveSpace();
  const reactions = useReactions();
  const [view, setView] = useState<View_>({ kind: 'loading' });
  const [, force] = useReducer((x: number) => x + 1, 0);

  useEffect(() => {
    (async () => {
      try {
        // RLS decide: sem vínculo ativo (e sem autoria), a linha nem volta.
        const data = await api.momentState(id);
        if (!data) return setView({ kind: 'unavailable' });
        if (data.state === 'deleted') return setView({ kind: 'deleted' });
        // Busca a versão completa pela mesma função do mural.
        let cursor: number | null = null;
        for (let i = 0; i < 10; i++) {
          const page: MomentRow[] = await api.listMoments(cursor, 50);
          const m = page.find((x) => x.id === id);
          if (m) return setView({ kind: 'ok', m });
          if (page.length < 50) break;
          cursor = page.at(-1)!.published_seq;
        }
        setView({ kind: 'unavailable' });
      } catch {
        setView({ kind: 'error' });
      }
    })();
  }, [id]);

  const m = view.kind === 'ok' ? view.m : null;
  const photo = usePhotoUrl(m?.media_path ?? null);
  if (m) reactions.seed(m.id, { active: m.my_reaction_active, version: m.my_reaction_version });

  if (!active || view.kind !== 'ok' || !m) {
    const msg =
      view.kind === 'deleted' ? t('moment.deleted') : view.kind === 'error' ? t('common.offline') : view.kind === 'loading' ? t('common.loading') : t('moment.unavailable');
    return (
      <Screen>
        <Button label={t('common.back')} variant="text" onPress={() => router.back()} />
        <Notice>{msg}</Notice>
      </Screen>
    );
  }

  const mine = m.author_id === active.me.id;
  const author = mine ? t('today.you') : active.partner.display_name;
  const when = new Intl.DateTimeFormat(currentLocale(), {
    weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
    hourCycle: active.me.hour_cycle, timeZone: active.me.time_zone,
  }).format(new Date(m.published_at));

  function confirmDelete() {
    confirmAction({
      title: t('moment.delete'),
      message: t('moment.deleteConfirm'),
      cancel: t('common.cancel'),
      confirm: t('moment.delete'),
      onConfirm: async () => {
        await api.deleteMoment(m!.id);
        router.back();
      },
    });
  }

  return (
    <Screen>
      <Button label={t('common.back')} variant="text" onPress={() => router.back()} />
      <Text style={type.label}>{author} <Text style={type.caption}>· {when}</Text></Text>
      {m.media_path ? (
        photo.url ? (
          <Image source={{ uri: photo.url }} accessibilityLabel={t('moment.photoAlt', { name: author })} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: radius.md }} resizeMode="cover" />
        ) : photo.error ? <Notice>{t('moment.mediaError')}</Notice> : null
      ) : null}
      {m.body ? <Text selectable style={type.body}>{m.body}</Text> : null}
      <MomentPlace momentId={m.id} mine={mine} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        {mine ? (
          m.partner_reacted ? (
            <>
              <HeartIcon filled />
              <Text style={type.caption}>{t('moment.partnerReacted', { name: active.partner.display_name })}</Text>
            </>
          ) : null
        ) : (
          <HeartButton momentId={m.id} />
        )}
      </View>
      <StickerReaction momentId={m.id} mine={mine} partnerName={active.partner.display_name} onReacted={(version) => { reactions.seed(m.id, { active: true, version }); force(); }} />
      {mine ? <Button label={t('moment.delete')} variant="secondary" onPress={confirmDelete} /> : null}
    </Screen>
  );
}

/** Reagir com uma figurinha da marca (sem contagem). O autor vê a figurinha do par. */
function StickerReaction({ momentId, mine, partnerName, onReacted }: { momentId: string; mine: boolean; partnerName: string; onReacted: (version: number) => void }) {
  const { t } = useTranslation();
  const [st, setSt] = useState<{ mine: string | null; partner: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.momentStickers(momentId).then(setSt, () => setSt(null));
  }, [momentId]);
  if (!st) return null;
  if (mine) {
    return isSticker(st.partner) ? (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Sticker k={st.partner} size={72} />
        <Text style={[type.caption, { flex: 1 }]}>{t('moment.partnerSticker', { name: partnerName })}</Text>
      </View>
    ) : null;
  }
  async function pick(k: StickerKey) {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api.setReactionSticker(momentId, k);
      if (r.status === 'ok') {
        setSt({ ...st!, mine: k });
        if (typeof r.version === 'number') onReacted(r.version); // o coração acompanha: a figurinha também é reação
      }
    } catch {
      /* sem rede: a figurinha anterior continua */
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.overline}>{t('moment.reactSticker')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: space.sm, paddingHorizontal: 2 }}>
        {STICKERS.map((k) => (
          <Pressable
            key={k}
            accessibilityRole="radio"
            accessibilityState={{ selected: st.mine === k, checked: st.mine === k }}
            aria-checked={st.mine === k}
            accessibilityLabel={t(`doodle.stickers.${k}`)}
            onPress={() => void pick(k)}
            style={{ padding: 4, borderRadius: 22, borderWidth: 2, borderColor: st.mine === k ? colors.primary : 'transparent' }}
          >
            <Sticker k={k} size={60} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/** Lugar do momento: linha com o nome e mapa pequeno; quem publicou pode marcar ou mudar. */
function MomentPlace({ momentId, mine }: { momentId: string; mine: boolean }) {
  const { t } = useTranslation();
  const [place, setPlace] = useState<Place | null | undefined>(undefined);
  const [draft, setDraft] = useState<Place | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    api.momentPlace(momentId).then(setPlace, () => setPlace(null));
  }, [momentId]);
  if (place === undefined) return null;

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.setMomentPlace(momentId, draft);
      setPlace(r.place);
      setEditing(false);
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <View style={{ gap: space.sm }}>
        <PlacePicker place={draft} onChange={setDraft} disabled={busy} />
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <SmallButton label={busy ? t('account.saving') : t('moment.place.save')} disabled={busy} onPress={save} />
          <SmallButton label={t('common.cancel')} tone="muted" disabled={busy} onPress={() => setEditing(false)} />
        </View>
        {msg ? <Text accessibilityLiveRegion="polite" style={[type.caption, { color: colors.danger }]}>{msg}</Text> : null}
      </View>
    );
  }
  if (!place) {
    return mine ? (
      <View style={{ flexDirection: 'row' }}>
        <SmallButton label={t('moment.place.add')} onPress={() => { setDraft(null); setEditing(true); }} />
      </View>
    ) : null;
  }
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Icon name="pin" size={18} color={colors.primary} />
        <Text style={[type.label, { flex: 1 }]}>{place.label || t('moment.place.marked')}</Text>
        {mine ? <SmallButton label={t('moment.place.edit')} tone="muted" onPress={() => { setDraft(place); setEditing(true); }} /> : null}
      </View>
      <PlaceMap place={place} label={place.label || t('moment.place.marked')} height={180} />
    </View>
  );
}
