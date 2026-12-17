// Séries e filmes (seção 12.2): lista do casal com progresso individual. O par só vê seu
// progresso se você compartilhar; com anti-spoiler, a API nem envia onde o par está.
// "Assistimos juntos" só conta para os dois depois que cada um confirma.
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text, TextInput, View } from 'react-native';
import { Card, Chips, ErrorNotice, Header, Row, SmallButton, Toggle, useLoader, EmptyState } from '../../components/space/kit';
import { Button, Field, Screen, styles as ui } from '../../components/ui';
import { epLabel, spaceApi, useIntegrationStates, type CatalogItem, type WatchEntry } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, type } from '../../theme';
import { Avatar } from '../../components/Avatar';
import { Icon } from '../../components/Icon';

export default function Watch() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const list = useLoader(() => spaceApi.listWatch());
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [media, setMedia] = useState<WatchEntry['media_type']>('series');
  const [url, setUrl] = useState('');
  const [id, setId] = useState(() => Crypto.randomUUID());
  const integ = useIntegrationStates();
  const { i18n } = useTranslation();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<CatalogItem[] | null>(null);
  const [picked, setPicked] = useState<CatalogItem | null>(null);
  if (!active) return null;
  const tmdb = integ.tmdb === 'ready';

  async function search() {
    try {
      setResults(await spaceApi.tmdbSearch(q.trim(), i18n.language));
    } catch {
      setResults([]);
    }
  }

  return (
    <Screen>
      <Header title={t('space.watch.title')} subtitle={t('space.watch.subtitle')} />
      {!adding ? <Button label={t('space.watch.add')} onPress={() => setAdding(true)} /> : (
        <Card tone="blush">
          {tmdb ? (
            <>
              <Field label={t('space.watch.searchCatalog')} value={q} onChangeText={setQ} onSubmitEditing={search} returnKeyType="search" />
              <SmallButton label={t('space.watch.search')} disabled={!q.trim()} onPress={search} />
              {results?.length === 0 ? <Text style={type.caption}>{t('space.watch.noResults')}</Text> : null}
              {(results ?? []).map((r) => (
                <SmallButton
                  key={r.external_id}
                  tone={picked?.external_id === r.external_id ? 'primary' : 'muted'}
                  label={`${r.title}${r.year ? ` (${r.year})` : ''} · ${t(`space.watch.media.${r.media_type}`)}`}
                  onPress={() => {
                    setPicked(r);
                    setTitle(r.title);
                    setMedia(r.media_type);
                  }}
                />
              ))}
              <Text style={type.caption}>{t('space.integrations.tmdbCredit')}</Text>
            </>
          ) : null}
          <Chips value={media} onChange={setMedia} options={(['series', 'movie'] as const).map((m) => ({ value: m, label: t(`space.watch.media.${m}`) }))} />
          <Field label={t('space.watch.titleLabel')} value={title} onChangeText={setTitle} maxLength={100} />
          <Field label={t('space.common.link')} optionalLabel={t('plans.optional')} value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" placeholder="https://" />
          <Button
            label={t('common.save')}
            disabled={!title.trim()}
            loading={list.busy}
            onPress={() =>
              list.run(
                async () => {
                  const r = await spaceApi.saveWatch(id, null, media, title.trim(), url.trim() || null, 'want');
                  if (r.status === 'ok' && picked && picked.media_type === media) return spaceApi.linkWatchExternal(id, picked.external_id);
                  return r;
                },
                () => {
                  setAdding(false);
                  setTitle('');
                  setUrl('');
                  setQ('');
                  setResults(null);
                  setPicked(null);
                  setId(Crypto.randomUUID());
                },
              )
            }
          />
          <Button label={t('common.cancel')} variant="text" onPress={() => setAdding(false)} />
        </Card>
      )}
      <ErrorNotice msg={list.msg} />
      {(list.data ?? []).length === 0 ? <EmptyState icon="film" tint="sky" text={t('space.watch.empty')} /> : null}
      {(list.data ?? []).map((e) => (
        <Entry key={e.id} e={e} run={list.run} partner={active.partner.display_name} trakt={integ.trakt === 'connected'} />
      ))}
      <Text style={type.caption}>{t('space.watch.footer')}</Text>
    </Screen>
  );
}

function Entry({ e, run, partner, trakt }: { e: WatchEntry; partner: string; trakt: boolean; run: (fn: () => Promise<unknown>, ok?: () => void) => Promise<void> }) {
  const { t } = useTranslation();
  const next = e.my_last ? { season: e.my_last.season, episode: e.my_last.episode + 1 } : { season: 1, episode: 1 };
  const [season, setSeason] = useState(String(next.season));
  const [episode, setEpisode] = useState(String(next.episode));
  const s = Number(season);
  const ep = Number(episode);
  const valid = e.media_type === 'movie' || (s >= 0 && ep >= 1);
  const pending = e.sessions.filter((x) => x.state === 'proposed');
  const active = useActiveSpace();
  const [editing, setEditing] = useState(false);
  const mineText = e.media_type === 'movie'
    ? e.my_movie_seen ? t('space.watch.seenMovie') : t('space.watch.notStarted')
    : e.my_last ? epLabel(e.my_last) : t('space.watch.notStarted');
  const partnerText = !e.partner_shares
    ? t('space.watch.partnerPrivateShort')
    : e.media_type === 'movie'
      ? e.partner_movie_seen ? t('space.watch.seenMovie') : t('space.watch.notStarted')
      : e.partner_ahead ? t('space.watch.aheadShort') : e.partner_last ? epLabel(e.partner_last) : t('space.watch.notStarted');

  return (
    <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.surface, padding: space.md, gap: space.sm + 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ width: 48, height: 48, borderRadius: radius.sm, backgroundColor: colors.tint.sky.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="film" size={24} color={colors.tint.sky.fg} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.heading}>{e.title}</Text>
          <Text style={type.caption}>{t(`space.watch.media.${e.media_type}`)} · {t(`space.watch.states.${e.state}`)}</Text>
        </View>
      </View>
      {active ? (
        <>
          <PersonRow name={active.me.display_name} path={active.me.avatar_path} text={mineText} />
          <PersonRow name={active.partner.display_name} path={active.partner.avatar_path} text={partnerText} />
        </>
      ) : null}
      {e.next_common ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm + 4, backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md }}>
          <Icon name="calendarHeart" size={22} color={colors.primary} />
          <Text style={[type.label, { flex: 1 }]}>{t('space.watch.nextCommon', { ep: epLabel(e.next_common) })}</Text>
        </View>
      ) : null}
      {!editing ? <Button label={t('space.watch.markMine')} variant="secondary" onPress={() => setEditing(true)} /> : null}
      {editing ? (<>
      <Chips
        value={e.state}
        onChange={(st) => run(() => spaceApi.saveWatch(e.id, e.version, e.media_type, e.title, e.url, st))}
        options={(['want', 'watching', 'done', 'dropped'] as const).map((v) => ({ value: v, label: t(`space.watch.states.${v}`) }))}
      />
      {e.media_type === 'series' ? (
        <>
          <Text style={type.body}>{e.my_last ? t('space.watch.myLast', { ep: epLabel(e.my_last) }) : t('space.watch.notStarted')}</Text>
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
            <Text style={type.label}>{t('space.watch.season')}</Text>
            <TextInput accessibilityLabel={t('space.watch.season')} style={[ui.input, { width: 64 }]} keyboardType="number-pad" value={season} onChangeText={setSeason} />
            <Text style={type.label}>{t('space.watch.episode')}</Text>
            <TextInput accessibilityLabel={t('space.watch.episode')} style={[ui.input, { width: 64 }]} keyboardType="number-pad" value={episode} onChangeText={setEpisode} />
          </View>
          <Row>
            <SmallButton label={t('space.watch.markSeen')} disabled={!valid} onPress={() => run(() => spaceApi.setWatchProgress(e.id, s, ep, true))} />
            <SmallButton label={t('space.watch.watchedTogether')} tone="muted" disabled={!valid} onPress={() => run(() => spaceApi.proposeWatchSession(Crypto.randomUUID(), e.id, s, ep))} />
          </Row>
        </>
      ) : (
        <Row>
          <SmallButton
            label={e.my_movie_seen ? t('space.watch.seenMovie') : t('space.watch.markSeen')}
            tone={e.my_movie_seen ? 'primary' : 'muted'}
            onPress={() => run(() => spaceApi.setWatchProgress(e.id, null, null, !e.my_movie_seen))}
          />
          <SmallButton label={t('space.watch.watchedTogether')} tone="muted" onPress={() => run(() => spaceApi.proposeWatchSession(Crypto.randomUUID(), e.id, null, null))} />
        </Row>
      )}

      </>) : null}
      {pending.map((x) => (
        <Card key={x.id} tone="beige">
          <Text style={type.body}>
            {t('space.watch.sessionProposed', { unit: x.unit === 'movie' ? t('space.watch.media.movie') : x.unit })}
          </Text>
          {x.i_confirmed ? (
            <Text style={type.caption}>{t('space.watch.waitingPartner', { name: partner })}</Text>
          ) : (
            <Row>
              <SmallButton label={t('space.watch.confirm')} onPress={() => run(() => spaceApi.confirmWatchSession(x.id, true))} />
              <SmallButton label={t('space.watch.notTogether')} tone="muted" onPress={() => run(() => spaceApi.confirmWatchSession(x.id, false))} />
            </Row>
          )}
        </Card>
      ))}
      {editing ? (<>
      {e.partner_shares ? (
        <Text style={type.caption}>
          {e.media_type === 'movie'
            ? e.partner_movie_seen ? t('space.watch.partnerSawMovie', { name: partner }) : t('space.watch.partnerNotSeenMovie', { name: partner })
            : e.partner_ahead
              ? t('space.watch.partnerAhead', { name: partner })
              : e.partner_last
                ? t('space.watch.partnerAt', { name: partner, ep: epLabel(e.partner_last) })
                : t('space.watch.partnerNotStarted', { name: partner })}
        </Text>
      ) : null}

      <Toggle label={t('space.watch.share', { name: partner })} value={e.my_share} onChange={(v) => run(() => spaceApi.setWatchSharing(e.id, v, e.my_hide_spoilers))} />
      {e.media_type === 'series' ? (
        <Toggle label={t('space.watch.hideSpoilers')} hint={t('space.watch.hideSpoilersHint')} value={e.my_hide_spoilers} onChange={(v) => run(() => spaceApi.setWatchSharing(e.id, e.my_share, v))} />
      ) : null}
      {trakt && e.external_id ? (
        <SmallButton
          label={t('space.watch.importTrakt')}
          tone="muted"
          onPress={() =>
            run(async () => {
              const r = await spaceApi.traktProgress(e.external_id!);
              if (r.status !== 'ok') return { status: 'trakt_not_found' };
              if (e.media_type === 'movie') return r.movie_seen ? spaceApi.setWatchProgress(e.id, null, null, true) : { status: 'trakt_nothing' };
              return r.last ? spaceApi.setWatchProgress(e.id, r.last.season, r.last.episode, true) : { status: 'trakt_nothing' };
            })
          }
        />
      ) : null}
      {e.url ? <SmallButton label={t('space.common.openLink')} tone="muted" onPress={() => Linking.openURL(e.url!)} /> : null}
      <Button label={t('space.watch.doneEditing')} variant="text" onPress={() => setEditing(false)} />
      </>) : null}
    </View>
  );
}

function PersonRow({ name, path, text }: { name: string; path?: string | null; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Avatar name={name} path={path} size={44} />
      <Text style={[type.body, { flex: 1 }]}>
        <Text style={type.label}>{name}</Text> · {text}
      </Text>
    </View>
  );
}
