// S09 - Momento. Resolve pelo id com a permissão atual (mesmo caminho por Hoje ou Memórias).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Image, Text, View } from 'react-native';
import { HeartButton, HeartIcon, usePhotoUrl } from '../../components/MomentCard';
import { Button, Notice, Screen } from '../../components/ui';
import { currentLocale } from '../../i18n';
import { api, type MomentRow } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { useReactions } from '../../state/reactions';
import { useActiveSpace } from '../../state/session';
import { radius, space, type } from '../../theme';

type View_ = { kind: 'loading' } | { kind: 'ok'; m: MomentRow } | { kind: 'deleted' } | { kind: 'unavailable' } | { kind: 'error' };

export default function MomentDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const active = useActiveSpace();
  const reactions = useReactions();
  const [view, setView] = useState<View_>({ kind: 'loading' });

  useEffect(() => {
    (async () => {
      try {
        // RLS decide: sem vínculo ativo (e sem autoria), a linha nem volta.
        const { data, error } = await supabase.from('moments').select('id, state').eq('id', id).maybeSingle();
        if (error) throw error;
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
    Alert.alert(t('moment.delete'), t('moment.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('moment.delete'),
        style: 'destructive',
        onPress: async () => {
          await api.deleteMoment(m!.id);
          router.back();
        },
      },
    ]);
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
      {mine ? <Button label={t('moment.delete')} variant="secondary" onPress={confirmDelete} /> : null}
    </Screen>
  );
}
