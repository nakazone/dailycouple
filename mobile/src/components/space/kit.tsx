// Peças pequenas reaproveitadas pelas telas de "Nosso espaço".
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Switch, Text, View } from 'react-native';
import { errorText } from '../../lib/errorText';
import { colors, font, radius, shadow, space, touch, type } from '../../theme';
import { Sticker, type StickerKey } from '../Sticker';
import { Icon, type IconName } from '../Icon';
import { Button, Notice } from '../ui';
import { useLayout } from '../../lib/layout';

export function BackButton({ fallback = '/space' }: { fallback?: string }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      hitSlop={6}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as never))}
      style={({ pressed }) => [
        { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.blush : colors.surface },
        shadow,
      ]}
    >
      <Icon name="back" size={22} color={colors.text} />
    </Pressable>
  );
}

export function Header({ title, subtitle, noBack, icon, back }: { title: string; subtitle?: string; noBack?: boolean; icon?: IconName; back?: string }) {
  return (
    <View style={{ gap: space.sm }}>
      {noBack ? null : <BackButton fallback={back} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Text accessibilityRole="header" style={[type.title, { flexShrink: 1 }]}>{title}</Text>
        {icon ? <Icon name={icon} size={24} color={colors.primary} /> : null}
      </View>
      {subtitle ? <Text style={type.caption}>{subtitle}</Text> : null}
    </View>
  );
}

export function Card({ children, tone = 'white' }: { children: ReactNode; tone?: 'white' | 'blush' | 'beige' }) {
  return (
    <View
      style={[
        {
          borderRadius: radius.md,
          padding: space.md,
          gap: space.sm,
          backgroundColor: tone === 'blush' ? colors.blush : tone === 'beige' ? colors.beige : colors.surface,
        },
        tone === 'white' ? shadow : null,
      ]}
    >
      {children}
    </View>
  );
}

type Tint = keyof typeof colors.tint;

/** Bloco de entrada para uma área: ícone em círculo colorido, nome e dica curta. */
export function Tile({ icon, tint, title, hint, onPress, badge, wide }: { icon: IconName; tint: Tint; title: string; hint?: string; onPress: () => void; badge?: string | null; wide?: boolean }) {
  const c = colors.tint[tint];
  const roomy = useLayout().wide;
  if (wide) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, hint, badge].filter(Boolean).join('. ')}
        onPress={onPress}
        style={({ pressed }) => [
          { flexBasis: '100%', flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.md, padding: space.md, backgroundColor: pressed ? colors.blush : colors.surface },
          shadow,
        ]}
      >
        <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={22} color={c.fg} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={type.label}>{title}</Text>
          {hint ? <Text style={[type.caption, { fontSize: 13, lineHeight: 18 }]}>{hint}</Text> : null}
        </View>
        <Icon name="chevron" size={20} color={colors.textMuted} />
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, hint, badge].filter(Boolean).join('. ')}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        { flexBasis: roomy ? '30%' : '47%', flexGrow: 1, minHeight: 124, borderWidth: 1, borderColor: hovered ? colors.pink : 'transparent', borderRadius: radius.md, padding: space.md, gap: space.sm, backgroundColor: pressed ? colors.blush : colors.surface, transform: [{ scale: pressed ? 0.97 : 1 }] },
        shadow,
      ]}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={22} color={c.fg} />
        </View>
        {badge ? (
          <View style={{ backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Text style={[type.caption, { color: colors.onPrimary, fontSize: 12, lineHeight: 16, fontFamily: font.semibold }]}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ gap: 2 }}>
        <Text style={type.label}>{title}</Text>
        {hint ? <Text style={[type.caption, { fontSize: 13, lineHeight: 18 }]} numberOfLines={2}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Linha de lista com ícone e seta, para entradas secundárias. */
export function LinkRow({ icon, title, hint, onPress }: { icon: IconName; title: string; hint?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: touch + 16, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: pressed ? colors.blush : colors.surface },
        shadow,
      ]}
    >
      <Icon name={icon} size={22} color={colors.textMuted} />
      <View style={{ flex: 1, paddingVertical: space.sm }}>
        <Text style={type.label}>{title}</Text>
        {hint ? <Text style={type.caption}>{hint}</Text> : null}
      </View>
      <Icon name="chevron" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

export function Chips<T extends string | number>({
  label, value, options, onChange, multi,
}: {
  label?: string;
  value: T | T[] | null;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  multi?: boolean;
}) {
  const isOn = (v: T) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <View style={{ gap: space.sm }}>
      {label ? <Text style={type.label}>{label}</Text> : null}
      <View accessibilityRole={multi ? undefined : 'radiogroup'} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {options.map((o) => {
          const on = isOn(o.value);
          return (
            <Pressable
              key={String(o.value)}
              accessibilityRole={multi ? 'checkbox' : 'radio'}
              accessibilityState={multi ? { checked: on } : { selected: on, checked: on }} aria-checked={on}
              onPress={() => onChange(o.value)}
              style={{
                minHeight: touch - 8, paddingHorizontal: space.md, borderRadius: radius.pill, justifyContent: 'center',
                backgroundColor: on ? colors.primary : colors.surface, borderWidth: 1, borderColor: on ? colors.primary : colors.border,
              }}
            >
              <Text style={[type.label, on && { color: colors.onPrimary }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: touch, gap: space.md }}>
        <Text style={[type.body, { flex: 1 }]}>{label}</Text>
        <Switch
          accessibilityLabel={label}
          value={value}
          onValueChange={onChange}
          trackColor={{ true: colors.primary, false: colors.border }}
          thumbColor={colors.surface}
          {...({ activeThumbColor: colors.surface } as object)}
        />
      </View>
      {hint ? <Text style={type.caption}>{hint}</Text> : null}
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' }}>{children}</View>;
}

export function SmallButton({ label, onPress, tone = 'primary', disabled }: { label: string; onPress: () => void; tone?: 'primary' | 'muted'; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: touch - 8, paddingHorizontal: space.md, borderRadius: radius.pill, justifyContent: 'center',
        borderWidth: 1, borderColor: tone === 'primary' ? colors.primary : colors.border,
        backgroundColor: pressed ? colors.blush : colors.surface, opacity: disabled ? 0.5 : 1,
      })}
    >
      <Text style={[type.label, { color: tone === 'primary' ? colors.primary : colors.textMuted }]}>{label}</Text>
    </Pressable>
  );
}

/** Ação de gerenciamento discreta (editar, arquivar, excluir), longe da ação principal. */
export function TextAction({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={4} style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text style={[type.label, { color: danger ? colors.danger : colors.textMuted }]}>{label}</Text>
    </Pressable>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text accessibilityRole="header" style={type.overline}>{title}</Text>
      {children}
    </View>
  );
}

/** Carrega na volta à tela e oferece `run` para ações com mensagem de erro padrão. */
export function useLoader<T>(fn: () => Promise<T>) {
  const { t } = useTranslation();
  const [data, setData] = useState<T | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setData(await fn());
      setMsg(null);
    } catch (e) {
      setMsg(errorText(t, e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));
  const run = useCallback(
    async (action: () => Promise<{ status?: string } | unknown>, ok?: () => void) => {
      setBusy(true);
      setMsg(null);
      try {
        const r = (await action()) as { status?: string } | null;
        const st = r && typeof r === 'object' && 'status' in r ? r.status : undefined;
        if (st && !['ok', 'deleted'].includes(st)) setMsg(t(`spaceStatus.${st}`, { defaultValue: t('common.genericError') }));
        else ok?.();
        await load();
      } catch (e) {
        setMsg(errorText(t, e));
      } finally {
        setBusy(false);
      }
    },
    [load, t],
  );
  return { data, msg, setMsg, busy, load, run };
}

export function ErrorNotice({ msg }: { msg: string | null }) {
  return msg ? <Notice tone="danger">{msg}</Notice> : null;
}

/** Estado vazio com ícone em círculo colorido, para quando ainda não há nada na área. */
export function EmptyState({ icon, tint = 'rose', text, sticker }: { icon: IconName; tint?: Tint; text: string; sticker?: StickerKey }) {
  const c = colors.tint[tint];
  return (
    <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl, paddingHorizontal: space.lg }}>
      {sticker ? (
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Sticker k={sticker} size={96} />
        </View>
      ) : (
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={32} color={c.fg} strokeWidth={1.7} />
        </View>
      )}
      <Text style={[type.body, { textAlign: 'center', color: colors.textMuted }]}>{text}</Text>
    </View>
  );
}
