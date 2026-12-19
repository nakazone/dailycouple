// Recap do mês nas Memórias (benchmark item 8): contagens simples e as fotos do mês.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, Text, View } from 'react-native';
import { DateTime } from 'luxon';
import { currentLocale } from '../i18n';
import { api, type MonthRecap } from '../lib/api';
import { colors, radius, space, touch, type } from '../theme';
import { usePhotoUrl } from './MomentCard';

export function RecapCard({ zone, since, partnerName }: { zone: string; since: string | null; partnerName: string }) {
  const { t } = useTranslation();
  const now = DateTime.now().setZone(zone).startOf('month');
  const first = since ? DateTime.fromISO(since).setZone(zone).startOf('month') : now;
  const [month, setMonth] = useState(now);
  const [recap, setRecap] = useState<MonthRecap | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    setRecap(null);
    setError(false);
    api.monthRecap(month.year, month.month).then(
      (r) => alive && setRecap(r),
      () => alive && setError(true),
    );
    return () => {
      alive = false;
    };
  }, [month.year, month.month]);

  const raw = month.setLocale(currentLocale()).toFormat('LLLL yyyy');
  const label = raw.charAt(0).toUpperCase() + raw.slice(1);
  const canPrev = month > first;
  const canNext = month < now;
  const total = recap ? recap.moments_mine + recap.moments_partner : 0;

  return (
    <View style={{ backgroundColor: colors.blush, borderRadius: radius.lg, padding: space.md, gap: space.md, borderWidth: 1, borderColor: colors.blushStrong }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Arrow label={t('recap.prev')} glyph="‹" disabled={!canPrev} onPress={() => setMonth(month.minus({ months: 1 }))} />
        <Text accessibilityRole="header" style={[type.label, { flex: 1, textAlign: 'center' }]}>
          {t('recap.title', { month: label })}
        </Text>
        <Arrow label={t('recap.next')} glyph="›" disabled={!canNext} onPress={() => setMonth(month.plus({ months: 1 }))} />
      </View>
      {error ? (
        <Text style={type.caption}>{t('memories.pageError')}</Text>
      ) : !recap ? null : total === 0 && recap.plans_confirmed === 0 && recap.questions_both === 0 ? (
        <Text style={type.caption}>{t('recap.empty')}</Text>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {total > 0 ? (
              <Stat n={total} label={t('recap.moments', { count: total })} sub={t('recap.split', { mine: recap.moments_mine, partner: recap.moments_partner, name: partnerName })} />
            ) : null}
            {recap.days_with_moments > 0 ? <Stat n={recap.days_with_moments} label={t('recap.days', { count: recap.days_with_moments })} /> : null}
            {recap.photos > 0 ? <Stat n={recap.photos} label={t('recap.photos', { count: recap.photos })} /> : null}
            {recap.reactions > 0 ? <Stat n={recap.reactions} label={t('recap.reactions', { count: recap.reactions })} /> : null}
            {recap.questions_both > 0 ? <Stat n={recap.questions_both} label={t('recap.questions', { count: recap.questions_both })} /> : null}
            {recap.plans_confirmed > 0 ? <Stat n={recap.plans_confirmed} label={t('recap.plans', { count: recap.plans_confirmed })} /> : null}
          </View>
          {recap.photo_moments.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
              {recap.photo_moments.map((p) => (
                <Thumb key={p.id} id={p.id} path={p.media_path} alt={t('recap.photoAlt')} />
              ))}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

function Stat({ n, label, sub }: { n: number; label: string; sub?: string }) {
  return (
    <View style={{ flexBasis: '30%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.sm, padding: space.sm }}>
      <Text style={[type.title, { color: colors.primaryText }]}>{n}</Text>
      <Text style={type.caption}>{label}</Text>
      {sub ? <Text style={[type.caption, { fontSize: 12 }]}>{sub}</Text> : null}
    </View>
  );
}

function Thumb({ id, path, alt }: { id: string; path: string; alt: string }) {
  const { url } = usePhotoUrl(path);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={alt}
      onPress={() => router.push({ pathname: '/moment/[id]', params: { id } })}
      style={{ width: '32%', aspectRatio: 1, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.beige }}
    >
      {url ? <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
    </Pressable>
  );
}

function Arrow({ label, glyph, disabled, onPress }: { label: string; glyph: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ width: touch, height: touch, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.3 : 1 }}
    >
      <Text style={[type.title, { color: colors.primaryText }]}>{glyph}</Text>
    </Pressable>
  );
}
