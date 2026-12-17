// Peças pequenas reaproveitadas pelas telas de "Nosso espaço".
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Switch, Text, View } from 'react-native';
import { errorText } from '../../lib/errorText';
import { colors, radius, space, touch, type } from '../../theme';
import { Button, Notice } from '../ui';

export function Header({ title, subtitle, noBack }: { title: string; subtitle?: string; noBack?: boolean }) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: space.xs }}>
      {noBack ? null : (
        <View style={{ alignSelf: 'flex-start' }}>
          <Button label={t('common.back')} variant="text" onPress={() => (router.canGoBack() ? router.back() : router.replace('/space'))} />
        </View>
      )}
      <Text accessibilityRole="header" style={type.title}>{title}</Text>
      {subtitle ? <Text style={type.caption}>{subtitle}</Text> : null}
    </View>
  );
}

export function Card({ children, tone = 'white' }: { children: ReactNode; tone?: 'white' | 'blush' | 'beige' }) {
  return (
    <View
      style={{
        borderRadius: radius.md,
        padding: space.md,
        gap: space.sm,
        backgroundColor: tone === 'blush' ? colors.blush : tone === 'beige' ? colors.beige : colors.background,
        borderWidth: tone === 'white' ? 1 : 0,
        borderColor: colors.divider,
      }}
    >
      {children}
    </View>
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
              accessibilityState={multi ? { checked: on } : { selected: on }}
              onPress={() => onChange(o.value)}
              style={{
                minHeight: touch - 8, paddingHorizontal: space.md, borderRadius: radius.pill, justifyContent: 'center',
                backgroundColor: on ? colors.blush : colors.beige, borderWidth: on ? 1 : 0, borderColor: colors.primary,
              }}
            >
              <Text style={[type.label, on && { color: colors.primary }]}>{o.label}</Text>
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
        <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: colors.primary }} />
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
        backgroundColor: pressed ? colors.blush : colors.background, opacity: disabled ? 0.5 : 1,
      })}
    >
      <Text style={[type.label, { color: tone === 'primary' ? colors.primary : colors.textMuted }]}>{label}</Text>
    </Pressable>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.label}>{title}</Text>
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
