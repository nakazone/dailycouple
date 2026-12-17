// S10 - Planos: pendentes, combinados e passados. Sem contador para o que não foi aceito.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PlanTimes } from '../../components/PlanSummary';
import { Button, Notice } from '../../components/ui';
import { api } from '../../lib/api';
import { sectionOf, type Plan, type PlanSection } from '../../lib/plans';
import { useActiveSpace } from '../../state/session';
import { colors, space, type } from '../../theme';

export default function Plans() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setPlans(await api.listPlans());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  if (!active) return null;
  const sections: { key: PlanSection; title: string }[] = [
    { key: 'pending', title: t('plans.sectionPending') },
    { key: 'upcoming', title: t('plans.sectionUpcoming') },
    { key: 'past', title: t('plans.sectionPast') },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: space.lg, gap: space.lg }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        <Text accessibilityRole="header" style={type.title}>{t('plans.title')}</Text>
        <Button label={t('plans.new')} onPress={() => router.push('/plan/new')} />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/space')}
          style={({ pressed }) => ({ backgroundColor: pressed ? colors.beige : colors.blush, borderRadius: 16, padding: space.md, gap: space.xs })}
        >
          <Text style={type.label}>{t('space.hub.entry')}</Text>
          <Text style={type.caption}>{t('space.hub.entryHint')}</Text>
        </Pressable>
        {error ? <Notice>{t('common.offline')}</Notice> : null}
        {plans && plans.length === 0 ? <Text style={type.caption}>{t('plans.empty')}</Text> : null}
        {sections.map(({ key, title }) => {
          const items = (plans ?? []).filter((p) => sectionOf(p) === key);
          if (!items.length) return null;
          return (
            <View key={key} style={{ gap: space.sm }}>
              <Text style={type.label}>{title}</Text>
              {items.map((p) => {
                const rev = p.pending ?? p.confirmed ?? p.latest;
                return (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: '/plan/[id]', params: { id: p.id } })}
                    style={{ paddingVertical: space.md, borderTopWidth: 1, borderColor: colors.divider, gap: space.xs }}
                  >
                    <Text style={type.label}>{rev.activity}</Text>
                    <PlanTimes
                      compact
                      rev={p.confirmed ?? rev}
                      me={{ zone: active.me.time_zone, hourCycle: active.me.hour_cycle }}
                      partner={{ name: active.partner.display_name, zone: active.partner.time_zone }}
                    />
                    <Text style={type.caption}>
                      {p.is_past && p.state === 'confirmed' ? t('plans.pastDate') : t(`plans.state.${p.state}`)}
                      {p.state === 'confirmed' && p.pending ? ` · ${t('plans.changePending')}` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
