// S13 - Memórias: os mesmos momentos, paginados por cursor do servidor (RF07).
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MemoryTile } from '../../components/MomentCard';
import { Button, Notice } from '../../components/ui';
import { api, type MomentRow } from '../../lib/api';
import { RecapCard } from '../../components/RecapCard';
import { EmptyState } from '../../components/space/kit';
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
            <Text accessibilityRole="header" style={type.title}>{t('memories.title')}</Text>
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
