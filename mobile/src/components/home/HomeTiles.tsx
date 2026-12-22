// Blocos da Home em cartões (Naka, 21/12/2026, com os benchmarks Couple Joy, Cupla e Paired):
// atalhos em quadrados coloridos e uma grade de cartões com o que muda no dia
// (reencontro, melhor hora, status de quem você ama e o "Pensando em você").
import { router, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, Text, View } from 'react-native';
import { api, type CoupleStatus } from '../../lib/api';
import { countdownParts, daysUntilVisit, type Encounter } from '../../lib/plans';
import { usePhotoUrl } from '../../lib/usePhotoUrl';
import { currentLocale } from '../../i18n';
import { relativeFrom } from '../../lib/time';
import { colors, font, radius, shadow, space, type } from '../../theme';
import { Icon, type IconName } from '../Icon';
import { STATUS_EMOJI } from '../StatusSection';
import type { BestTime } from '../BestTimeCard';

type Tone = keyof typeof colors.tint;

/** Cartão quadrado da grade: rótulo pequeno em cima, destaque no meio, uma linha embaixo. */
export function Tile({
  tone, icon, label, value, caption, onPress, a11y, corner, valueSize = 30, expanded,
}: {
  tone: Tone; icon: IconName; label: string; value: ReactNode; caption?: string; onPress: () => void; a11y: string;
  corner?: ReactNode; valueSize?: number; expanded?: boolean;
}) {
  const c = colors.tint[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1, flexBasis: 0, minWidth: 0, minHeight: 128, borderRadius: radius.md, padding: space.md, gap: space.xs, justifyContent: 'space-between',
        backgroundColor: c.bg, opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 }} importantForAccessibility="no-hide-descendants">
        <Icon name={icon} size={16} color={c.fg} strokeWidth={2.2} />
        <Text style={[type.overline, { color: colors.text, flex: 1, fontSize: 11, letterSpacing: 0.6 }]} numberOfLines={1}>{label}</Text>
        {corner}
      </View>
      <View importantForAccessibility="no-hide-descendants">
        {typeof value === 'string' ? (
          <Text style={{ fontFamily: font.display, fontSize: valueSize, lineHeight: valueSize + 6, color: colors.text, fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
            {value}
          </Text>
        ) : value}
        {caption ? <Text style={[type.caption, { fontSize: 13, lineHeight: 18 }]} numberOfLines={2}>{caption}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Reencontro ou próximo encontro, com a foto da última vez juntos no canto quando houver. */
export function ReunionTile({ encounter, onEnded }: { encounter: Encounter | null; onEnded?: () => void }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const target = encounter ? (encounter.live ? encounter.end : encounter.target) : null;
  const crossed = !!target && now >= target;
  useEffect(() => {
    if (crossed) onEnded?.();
  }, [crossed, onEnded]);
  const last = useLastTogether(!!encounter && encounter.plan.confirmed?.kind === 'in_person');

  if (!encounter) {
    return (
      <Tile tone="sky" icon="calendarPlus" label={t('today.tiles.reunion')} value={t('today.tiles.noneValue')} valueSize={22}
        caption={t('today.countdown.propose')} a11y={`${t('today.countdown.none')}. ${t('today.countdown.propose')}`} onPress={() => router.push('/plan/new')} />
    );
  }
  const rev = encounter.plan.confirmed!;
  const open = () => router.push({ pathname: '/plan/[id]', params: { id: encounter.plan.id } });
  if (encounter.live) {
    return (
      <Tile tone="sky" icon="calendarHeart" label={t('today.tiles.live')} a11y={`${t('today.countdown.live')}: ${rev.activity}`} onPress={open}
        value={<Text style={{ fontFamily: font.display, fontSize: 20, lineHeight: 25, color: colors.text }} numberOfLines={3}>{rev.activity}</Text>} />
    );
  }
  const c = countdownParts(encounter.target, now);
  const visit = rev.kind === 'in_person';
  const days = rev.local_date ? daysUntilVisit(rev.local_date, rev.ref_zone ?? 'UTC', now) : c.d;
  const value = days > 0 ? String(days) : c.h > 0 ? `${c.h}h` : `${c.m}min`;
  const caption = days > 0 ? t('today.tiles.days', { count: days }) : t('today.tiles.soon');
  const label = visit ? t('today.tiles.reunion') : t('today.countdown.title');
  return (
    <Tile
      tone="sky" icon={visit ? 'plane' : 'calendarHeart'} label={label} value={value} valueSize={40}
      caption={`${caption} · ${rev.activity}`}
      a11y={`${label}: ${rev.activity}. ${t('today.countdown.a11y', { d: c.d, h: c.h, m: c.m })}`}
      onPress={open}
      corner={last ? <Image source={{ uri: last }} accessibilityLabel={t('today.countdown.lastTogether')} style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.surface }} /> : null}
    />
  );
}

function useLastTogether(enabled: boolean) {
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    api.lastTogetherPhoto().then((r) => alive && setPath(r?.media_path ?? null), () => {});
    return () => { alive = false; };
  }, [enabled]);
  return usePhotoUrl(enabled ? path : null).url ?? null;
}

export function BestTimeTile({ best }: { best: BestTime }) {
  const { t } = useTranslation();
  return (
    <Tile tone="lilac" icon="clock" label={t('today.tiles.bestTime')} value={best.big} valueSize={best.now ? 30 : 30}
      caption={best.small} a11y={`${t('today.bestTime')}: ${best.line} ${best.sub ?? ''}`} onPress={() => router.push('/space/week')} />
  );
}

/**
 * Status dos dois lado a lado (Naka, 22/12/2026: "muito ruim a exibição"): à esquerda como o par está,
 * à direita o seu. Tocar abre a escolha do seu status logo abaixo.
 */
export function StatusTile({ status, partnerName, open, onToggle }: { status: CoupleStatus | null; partnerName: string; open: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  const p = status?.partner ?? null;
  const mine = status?.mine ?? null;
  const now = new Date();
  const partnerValue = p ? t(`status.keys.${p.key}`) : t('status.notYet');
  const mineValue = mine ? t(`status.keys.${mine.key}`) : t('status.tapToSet');
  const c = colors.tint.peach;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${partnerName}: ${partnerValue}. ${t('status.you')}: ${mineValue}`}
      accessibilityHint={mine ? t('status.tapToChange') : undefined}
      onPress={onToggle}
      style={({ pressed }) => ({ flex: 1, flexDirection: 'row', borderRadius: radius.md, backgroundColor: c.bg, padding: space.md, gap: space.md, opacity: pressed ? 0.85 : 1 })}
    >
      <StatusHalf who={partnerName} emoji={p ? STATUS_EMOJI[p.key] : null} value={partnerValue} muted={!p}
        caption={p ? relativeFrom(new Date(p.set_at), now, currentLocale()) : null} />
      <View style={{ width: 1, backgroundColor: c.fg, opacity: 0.18 }} />
      <StatusHalf who={t('status.you')} emoji={mine ? STATUS_EMOJI[mine.key] : null} value={mineValue} action={!mine}
        caption={mine ? t('status.tapToChange') : null} open={open} />
    </Pressable>
  );
}

function StatusHalf({ who, emoji, value, caption, muted, action, open }: {
  who: string; emoji: string | null; value: string; caption: string | null; muted?: boolean; action?: boolean; open?: boolean;
}) {
  return (
    <View style={{ flex: 1, minWidth: 0, gap: space.sm }} importantForAccessibility="no-hide-descendants">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={{
          width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: emoji ? colors.surface : 'transparent',
          borderWidth: emoji ? 0 : 1.5, borderStyle: 'dashed', borderColor: colors.tint.peach.fg,
        }}>
          {emoji ? <Text style={{ fontSize: 24 }}>{emoji}</Text> : <Icon name={action ? 'plus' : 'clock'} size={18} color={colors.tint.peach.fg} strokeWidth={2.2} />}
        </View>
        <Text style={[type.overline, { flex: 1, fontSize: 11, letterSpacing: 0.6, color: colors.text }]} numberOfLines={1}>{who}</Text>
        {open ? <Icon name="close" size={16} color={colors.textMuted} /> : null}
      </View>
      <View style={{ gap: 1 }}>
        <Text style={{ fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: action ? colors.primaryText : muted ? colors.textMuted : colors.text }} numberOfLines={2}>
          {value}
        </Text>
        {caption ? <Text style={[type.caption, { fontSize: 12, lineHeight: 16 }]} numberOfLines={1}>{caption}</Text> : null}
      </View>
    </View>
  );
}

const QUICK: { key: 'moment' | 'note' | 'plan' | 'letter'; icon: IconName; to: Href; tone?: Tone }[] = [
  { key: 'moment', icon: 'camera', to: '/moment/new' },
  { key: 'note', icon: 'sunrise', to: '/space/passage', tone: 'peach' },
  { key: 'plan', icon: 'calendarPlus', to: '/plan/new', tone: 'sky' },
  { key: 'letter', icon: 'mail', to: '/space/letters', tone: 'lilac' },
];

/** Quatro atalhos em quadrados: Momento em destaque (era o botão grande "Compartilhar momento"). */
export function QuickActions() {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="toolbar" accessibilityLabel={t('today.quickLabel')} style={{ flexDirection: 'row', gap: space.sm }}>
      {QUICK.map((q) => {
        const main = !q.tone;
        const c = q.tone ? colors.tint[q.tone] : null;
        return (
          <Pressable
            key={q.key}
            accessibilityRole="button"
            accessibilityLabel={main ? t('today.shareMoment') : t(`today.quick.${q.key}`)}
            onPress={() => router.push(q.to)}
            style={({ pressed }) => [{
              flex: 1, aspectRatio: 1, maxHeight: 96, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: space.xs + 2,
              backgroundColor: main ? (pressed ? colors.primaryPressed : colors.primary) : colors.surface, opacity: pressed && !main ? 0.85 : 1,
            }, main ? null : shadow]}
          >
            <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: main ? 'rgba(255,255,255,0.22)' : c!.bg }}>
              <Icon name={q.icon} size={20} color={main ? colors.onPrimary : c!.fg} strokeWidth={2.1} />
            </View>
            <Text style={{ fontFamily: font.semibold, fontSize: 13, lineHeight: 17, color: main ? colors.onPrimary : colors.text }} numberOfLines={1}>
              {t(`today.quick.${q.key}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Título de seção da Home com "Ver todos" opcional. */
export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: -space.xs }}>
      <Text accessibilityRole="header" style={type.overline}>{title}</Text>
      {action && onAction ? (
        <Pressable accessibilityRole="link" onPress={onAction} hitSlop={8}>
          <Text style={[type.label, { color: colors.primaryText }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
