// S13 - Momentos (referência 02 · 06): grade de momentos paginada pelo servidor (RF07)
// e, na outra aba, as cartas recebidas e as suas agendadas.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MemoryTile } from '../../components/MomentCard';
import { Button, Notice, Segmented } from '../../components/ui';
import { AppHeader } from '../../components/AppHeader';
import { Icon } from '../../components/Icon';
import { LettersPane } from '../../components/LettersPane';
import { api, type MomentRow } from '../../lib/api';
import { RecapCard } from '../../components/RecapCard';
import { EmptyState, LinkRow } from '../../components/space/kit';
import { useActiveSpace, useSession } from '../../state/session';
import { colors, space, type } from '../../theme';

const PAGE = 20;

export default function Memories() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const { space: bond } = useSession();
  const [items, setItems] = useState<MomentRow[]>([]);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const loadingRef = useRef(false);
  const [tab, setTab] = useState<'moments' | 'letters'>('moments');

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
        data={items.length % 2 ? [...items, null] : items}
        keyExtractor={(m) => m?.id ?? 'spacer'}
        numColumns={2}
        columnWrapperStyle={{ gap: space.md - 4 }}
        contentContainerStyle={{ padding: space.lg, paddingTop: space.md, gap: space.md - 4 }}
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBottom: space.sm }}>
            {head}
            <Button label={t('memories.new')} icon={<Icon name="camera" size={22} color={colors.onPrimary} />} onPress={() => router.push('/moment/new')} />
            <LinkRow icon="image" title={t('paper.link')} hint={t('paper.linkHint')} onPress={() => router.push('/memories-print')} />
            <RecapCard
              zone={active.me.time_zone}
              since={bond?.status === 'active' ? bond.activated_at : null}
              partnerName={active.partner.display_name}
            />
          </View>
        }
        renderItem={({ item }) => !item ? <View style={{ flex: 1 }} /> : <MemoryTile m={item} myId={active.me.id} partnerName={active.partner.display_name} />}
        onEndReached={() => !done && !error && void loadPage(false)}
        onEndReachedThreshold={0.5}
        refreshing={loading && items.length === 0}
        onRefresh={() => loadPage(true)}
        ListEmptyComponent={!loading && !error ? <EmptyState icon="image" text={t('memories.empty')} /> : undefined}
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
