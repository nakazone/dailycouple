// Countdown do próximo encontro na Home: dias, horas, minutos e segundos até o início.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import { api } from '../lib/api';
import { usePhotoUrl } from '../lib/usePhotoUrl';
import { countdownParts, daysUntilVisit, type Encounter } from '../lib/plans';
import { colors, font, radius, space, type } from '../theme';
import { Icon } from './Icon';

export function Countdown({ encounter, onEnded }: { encounter: Encounter | null; onEnded?: () => void }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  // Ao começar ou terminar, a tela recarrega para trocar de estado.
  const target = encounter ? (encounter.live ? encounter.end : encounter.target) : null;
  const crossed = !!target && now >= target;
  useEffect(() => {
    if (crossed) onEnded?.();
  }, [crossed, onEnded]);

  if (!encounter) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/plan/new')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider, borderRadius: radius.md, padding: space.md }}
      >
        <Icon name="calendarPlus" size={22} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={type.caption}>{t('today.countdown.none')}</Text>
          <Text style={[type.label, { color: colors.primaryText }]}>{t('today.countdown.propose')}</Text>
        </View>
        <Icon name="chevron" size={20} color={colors.primary} />
      </Pressable>
    );
  }

  const rev = encounter.plan.confirmed!;
  const open = () => router.push({ pathname: '/plan/[id]', params: { id: encounter.plan.id } });
  const visit = rev.kind === 'in_person';

  if (encounter.live) {
    return (
      <Pressable accessibilityRole="button" onPress={open} style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />
          <Text style={[type.overline, { color: colors.primaryText }]}>{t('today.countdown.live')}</Text>
        </View>
        <Text style={type.heading}>{rev.activity}</Text>
        {rev.link ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(rev.link!)}
            style={{ alignSelf: 'flex-start', backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: space.md, minHeight: 40, justifyContent: 'center' }}
          >
            <Text style={[type.label, { color: colors.onPrimary }]}>{t('today.countdown.join')}</Text>
          </Pressable>
        ) : null}
      </Pressable>
    );
  }

  const c = countdownParts(encounter.target, now);
  // Visita por data: o número grande conta dias de calendário, igual à Agenda e ao plano.
  const bigDays = rev.local_date ? daysUntilVisit(rev.local_date, rev.ref_zone ?? 'UTC', now) : c.d;
  const units: [number, string][] = [
    [c.d, t('today.countdown.units.d')],
    [c.h, t('today.countdown.units.h')],
    [c.m, t('today.countdown.units.m')],
    [c.s, t('today.countdown.units.s')],
  ];
  // Visita: o número de dias é o destaque do Hoje (onda 1: "Together for" do Couple Joy).
  if (visit) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('today.countdown.visit')}: ${rev.activity}. ${t('today.countdown.a11y', { d: c.d, h: c.h, m: c.m })}`}
        onPress={open}
        style={{ backgroundColor: colors.blush, borderRadius: radius.lg, padding: space.lg, gap: space.xs, alignItems: 'center', borderWidth: 1, borderColor: colors.blushStrong }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }} importantForAccessibility="no-hide-descendants">
          <Icon name="plane" size={16} color={colors.primary} />
          <Text style={[type.overline, { color: colors.primaryText }]}>{t('today.countdown.reunion')}</Text>
        </View>
        <View style={{ alignItems: 'center' }} importantForAccessibility="no-hide-descendants">
          <Text style={{ fontFamily: font.display, fontSize: 72, lineHeight: 80, color: colors.primaryText, fontVariant: ['tabular-nums'] }}>{bigDays > 0 ? bigDays : c.h}</Text>
          <Text style={[type.label, { marginTop: -space.xs }]}>
            {bigDays > 0 ? t('today.countdown.daysLeft', { count: bigDays }) : t('today.countdown.hoursLeft', { count: c.h })}
          </Text>
        </View>
        <Text style={[type.caption, { fontVariant: ['tabular-nums'] }]} importantForAccessibility="no-hide-descendants">
          {`${c.d > 0 ? `${String(c.h).padStart(2, '0')}h ` : ''}${String(c.m).padStart(2, '0')}min ${String(c.s).padStart(2, '0')}s · ${rev.activity}`}
        </Text>
        <LastTogether />
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${visit ? t('today.countdown.visit') : t('today.countdown.title')}: ${rev.activity}. ${t('today.countdown.a11y', { d: c.d, h: c.h, m: c.m })}`}
      onPress={open}
      style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider, borderRadius: radius.md, padding: space.md, gap: space.sm }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Icon name={visit ? 'heart' : 'calendarHeart'} size={16} color={colors.primary} />
        <Text style={[type.overline, { color: colors.primaryText, flex: 1 }]} numberOfLines={1}>
          {visit ? t('today.countdown.visit') : t('today.countdown.title')}
        </Text>
        <Icon name="chevron" size={18} color={colors.textMuted} />
      </View>
      <Text style={type.label} numberOfLines={1}>{rev.activity}</Text>
      <View style={{ flexDirection: 'row', gap: space.sm }} importantForAccessibility="no-hide-descendants">
        {units.map(([n, label]) => (
          <View key={label} style={{ flex: 1, alignItems: 'center', backgroundColor: colors.blush, borderRadius: radius.sm, paddingVertical: space.sm }}>
            <Text style={{ fontFamily: font.display, fontSize: 26, lineHeight: 32, color: colors.primaryText, fontVariant: ['tabular-nums'] }}>
              {String(n).padStart(2, '0')}
            </Text>
            <Text style={[type.caption, { fontSize: 12, lineHeight: 16 }]}>{label}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

/** Foto da última vez juntos (benchmark visual: Between e Couple Joy põem a foto junto da contagem). */
function LastTogether() {
  const { t } = useTranslation();
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    api.lastTogetherPhoto().then((r) => alive && setPath(r?.media_path ?? null), () => {});
    return () => { alive = false; };
  }, []);
  const photo = usePhotoUrl(path);
  if (!path || !photo.url) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm, backgroundColor: colors.surface, borderRadius: radius.pill, paddingVertical: 4, paddingLeft: 4, paddingRight: space.md }}>
      <Image source={{ uri: photo.url }} accessibilityLabel={t('today.countdown.lastTogether')} style={{ width: 40, height: 40, borderRadius: 20 }} />
      <Text style={type.caption}>{t('today.countdown.lastTogether')}</Text>
    </View>
  );
}
