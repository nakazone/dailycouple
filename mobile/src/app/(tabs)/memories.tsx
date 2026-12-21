// S13 - Momentos (referência 02 · 06): grade de momentos paginada pelo servidor (RF07)
// e, na outra aba, as cartas recebidas e as suas agendadas.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DateTime } from 'luxon';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MemoryTile, MomentCard } from '../../components/MomentCard';
import { SearchField } from '../../components/SearchField';
import { PAGE_MAX, READ_MAX, useLayout } from '../../lib/layout';
import { currentLocale } from '../../i18n';
import { Button, Notice, Segmented } from '../../components/ui';
import { AppHeader } from '../../components/AppHeader';
import { MomentsMap } from '../../components/MomentsMap';
import { PLACE_MAP_AVAILABLE } from '../../components/PlaceMap';
import { Icon } from '../../components/Icon';
import { LettersPane } from '../../components/LettersPane';
import { api, type MomentRow } from '../../lib/api';
import { RecapCard } from '../../components/RecapCard';
import { EmptyState, LinkRow } from '../../components/space/kit';
import { useActiveSpace, useSession } from '../../state/session';
import { colors, font, radius, space, type } from '../../theme';

const PAGE = 20;
const VIEW_KEY = 'dc.memories.view';

export default function Memories() {
  const { t } = useTranslation();
  const layout = useLayout();
  const active = useActiveSpace();
  const { space: bond } = useSession();
  const [items, setItems] = useState<MomentRow[]>([]);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const loadingRef = useRef(false);
  const [tab, setTab] = useState<'moments' | 'letters'>('moments');
  const [view, setView] = useState<MemView>('grid');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<MomentRow[] | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(VIEW_KEY).then((v) => (v === 'timeline' || (v === 'map' && PLACE_MAP_AVAILABLE)) && setView(v), () => {});
  }, []);
  function pickView(v: MemView) {
    setView(v);
    void AsyncStorage.setItem(VIEW_KEY, v).catch(() => {});
  }

  // Busca no servidor (sem acento, sem maiúscula) a partir de 2 letras, com uma pausa curta.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setFound(null); return; }
    let alive = true;
    const h = setTimeout(() => {
      api.searchMoments(q).then((r) => alive && setFound(r), () => alive && setFound([]));
    }, 300);
    return () => { alive = false; clearTimeout(h); };
  }, [query]);

  const loadPage = useCallback(async (reset: boolean) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    try {
      const cursor = reset ? null : (items.at(-1)?.published_seq ?? null);
      const page = await api.listMoments(cursor, PAGE);
      setItems((prev) => {
        const base = reset ? [] : prev;
        const seen = new Set(base.map((m) => m.id)); // identidade do item: sem duplicar
        return [...base, ...page.filter((m) => !seen.has(m.id))];
      });
      setDone(page.length < PAGE);
      setError(false);
    } catch {
      setError(true);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [items]);

  useFocusEffect(useCallback(() => void loadPage(true), [])); // eslint-disable-line react-hooks/exhaustive-deps

  if (!active) return null;
  const head = (
    <View style={{ gap: space.md }}>
      <AppHeader me={active.me.display_name} title={t('memories.title')} />
      <Segmented
        hideLabel
        label={t('memories.title')}
        value={tab}
        onChange={setTab}
        options={[{ value: 'moments', label: t('memories.tabs.moments') }, { value: 'letters', label: t('memories.tabs.letters') }]}
      />
    </View>
  );
  const searching = query.trim().length >= 2;
  const onMap = view === 'map' && !searching;
  const list = onMap ? [] : searching ? (found ?? []) : items;
  const grid = view === 'grid';
  // Computador: mais colunas na grade e conteúdo centralizado.
  const cols = grid ? (layout.content >= 1240 ? 4 : layout.wide ? 3 : 2) : 1;
  const pad = grid && list.length % cols ? Array(cols - (list.length % cols)).fill(null) : [];
  const frame = layout.wide ? { width: '100%' as const, maxWidth: grid || onMap ? PAGE_MAX : READ_MAX, alignSelf: 'center' as const, padding: layout.desktop ? space.xl : space.lg } : null;
  if (tab === 'letters') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <LettersPane header={head} />
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <FlatList
        key={`${view}-${cols}`}
        data={[...list, ...pad]}
        keyExtractor={(m, i) => m?.id ?? `spacer-${i}`}
        numColumns={cols}
        columnWrapperStyle={grid ? { gap: space.md - 4 } : undefined}
        contentContainerStyle={[{ padding: space.lg, paddingTop: space.md, gap: space.md - 4 }, frame]}
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBottom: space.sm }}>
            {head}
            {searching ? null : (
              <>
                <View style={layout.wide ? { flexDirection: 'row', alignItems: 'center', gap: space.md } : { gap: space.md }}>
                  <View style={layout.wide ? { flex: 1 } : null}>
                    <Button label={t('memories.new')} icon={<Icon name="camera" size={22} color={colors.onPrimary} />} onPress={() => router.push('/moment/new')} />
                  </View>
                  <View style={layout.wide ? { flex: 1 } : null}>
                    <LinkRow icon="image" title={t('paper.link')} hint={t('paper.linkHint')} onPress={() => router.push('/memories-print')} />
                  </View>
                </View>
                {onMap ? null : (
                  <RecapCard
                    zone={active.me.time_zone}
                    since={bond?.status === 'active' ? bond.activated_at : null}
                    partnerName={active.partner.display_name}
                  />
                )}
              </>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <SearchField value={query} onChange={setQuery} label={t('memories.search')} placeholder={t('memories.searchPlaceholder')} />
              </View>
              <ViewToggle value={view} onChange={pickView} />
            </View>
            {searching && found ? <Text style={type.caption}>{t('memories.found', { count: found.length })}</Text> : null}
            {onMap ? <MomentsMap myId={active.me.id} partnerName={active.partner.display_name} you={t('today.you')} /> : null}
          </View>
        }
        renderItem={({ item }) =>
          !item ? <View style={{ flex: 1 }} />
          : grid ? <MemoryTile m={item} myId={active.me.id} partnerName={active.partner.display_name} />
          : <TimelineRow m={item} zone={active.me.time_zone} myId={active.me.id} partnerName={active.partner.display_name} avatarPath={item.author_id === active.me.id ? active.me.avatar_path : active.partner.avatar_path} />}
        onEndReached={() => !onMap && !searching && !done && !error && void loadPage(false)}
        onEndReachedThreshold={0.5}
        refreshing={loading && items.length === 0}
        onRefresh={() => loadPage(true)}
        ListEmptyComponent={onMap ? undefined : searching ? (found ? <EmptyState icon="search" text={t('memories.noResults')} /> : undefined) : !loading && !error ? <EmptyState icon="image" sticker="saudade" text={t('memories.empty')} /> : undefined}
        ListFooterComponent={
          error ? (
            <View style={{ gap: space.sm }}>
              <Notice>{t('memories.pageError')}</Notice>
              <Button label={t('common.retry')} variant="text" onPress={() => loadPage(items.length === 0)} />
            </View>
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

type MemView = 'grid' | 'timeline' | 'map';
const VIEWS: readonly MemView[] = PLACE_MAP_AVAILABLE ? ['grid', 'timeline', 'map'] : ['grid', 'timeline'];
const VIEW_ICON = { grid: 'grid', timeline: 'timeline', map: 'pin' } as const;

function ViewToggle({ value, onChange }: { value: MemView; onChange: (v: MemView) => void }) {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('memories.viewLabel')} style={{ flexDirection: 'row', backgroundColor: colors.blush, borderRadius: radius.pill, padding: 3 }}>
      {VIEWS.map((v) => (
        <Pressable
          key={v}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === v, checked: value === v }}
          aria-checked={value === v}
          accessibilityLabel={t(`memories.views.${v}`)}
          onPress={() => onChange(v)}
          style={{ width: 44, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: value === v ? colors.surface : 'transparent' }}
        >
          <Icon name={VIEW_ICON[v]} size={18} color={value === v ? colors.primary : colors.textMuted} />
        </Pressable>
      ))}
    </View>
  );
}

/** Linha do tempo: a data na lateral e o momento inteiro ao lado. */
function TimelineRow({ m, zone, myId, partnerName, avatarPath }: { m: MomentRow; zone: string; myId: string; partnerName: string; avatarPath?: string | null }) {
  const d = DateTime.fromISO(m.published_at).setZone(zone).setLocale(currentLocale());
  return (
    <View style={{ flexDirection: 'row', gap: space.md }}>
      <View style={{ width: 48, alignItems: 'center', paddingTop: space.sm }}>
        <Text style={{ fontFamily: font.display, fontSize: 26, lineHeight: 30, color: colors.primaryText }}>{d.day}</Text>
        <Text style={[type.caption, { textTransform: 'uppercase', letterSpacing: 0.6 }]}>{d.toFormat('LLL').replace('.', '')}</Text>
        <View style={{ flex: 1, width: 2, backgroundColor: colors.blushStrong, marginTop: space.sm, borderRadius: 1 }} />
      </View>
      <View style={{ flex: 1, paddingBottom: space.sm }}>
        <MomentCard m={m} myId={myId} partnerName={partnerName} avatarPath={avatarPath} />
      </View>
    </View>
  );
}
