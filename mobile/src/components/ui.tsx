// Componentes básicos: um botão principal por formulário, alvos de 48x48, estados
// comunicados por texto (não só por cor).
import type { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius, shadow, space, touch, type } from '../theme';
import { PAGE_MAX, READ_MAX, useLayout } from '../lib/layout';
import { useTabInset } from '../lib/tabInset';

export function Screen({ children, scroll = true, style, width = 'read' }: { children: ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle>; width?: 'read' | 'page' }) {
  const { wide, desktop } = useLayout();
  const tabInset = useTabInset();
  // No computador o conteúdo fica centralizado numa coluna confortável de ler.
  const frame: ViewStyle | null = wide ? { width: '100%', maxWidth: width === 'page' ? PAGE_MAX : READ_MAX, alignSelf: 'center', paddingHorizontal: desktop ? space.xl : space.lg, paddingTop: desktop ? space.xl : space.lg } : null;
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      {scroll ? (
        <ScrollView contentContainerStyle={[styles.content, frame, style, tabInset ? { paddingBottom: tabInset + space.md } : null]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }, frame, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'text';
  disabled?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  accessibilityHint?: string;
};

export function Button({ label, onPress, variant = 'primary', disabled, loading, icon, accessibilityHint }: ButtonProps) {
  const isPrimary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        isPrimary && { backgroundColor: pressed ? colors.primaryPressed : colors.primary },
        variant === 'secondary' && styles.secondary,
        variant === 'text' && styles.textButton,
        (disabled || loading) && { opacity: 0.5 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? colors.onPrimary : colors.primary} />
      ) : (
        <View style={styles.buttonInner}>
          {icon}
          <Text style={[type.label, { fontSize: 17, color: isPrimary ? colors.onPrimary : colors.primary }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Field({
  label, error, hint, optionalLabel, ...input
}: TextInputProps & { label: string; error?: string | null; hint?: string; optionalLabel?: string }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.label}>
        {label}
        {optionalLabel ? <Text style={type.caption}> {optionalLabel}</Text> : null}
      </Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        {...input}
        style={[styles.input, input.multiline && { minHeight: 120, textAlignVertical: 'top' }, !!error && { borderColor: colors.danger }]}
      />
      {hint && !error ? <Text style={type.caption}>{hint}</Text> : null}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[type.caption, { color: colors.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function Notice({ children, tone = 'beige' }: { children: ReactNode; tone?: 'beige' | 'blush' | 'danger' }) {
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: tone === 'blush' ? colors.blush : tone === 'danger' ? colors.dangerBg : colors.beige }]}
    >
      {typeof children === 'string' ? <Text style={type.body}>{children}</Text> : children}
    </View>
  );
}

export function Segmented<T extends string>({
  value, options, onChange, label, hideLabel,
}: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string; hideLabel?: boolean }) {
  return (
    <View style={{ gap: space.sm }}>
      {hideLabel ? null : <Text style={type.label}>{label}</Text>}
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.segmented}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected, checked: selected }} aria-checked={selected}
              onPress={() => onChange(o.value)}
              style={[styles.segment, selected && [{ backgroundColor: colors.surface }, shadow]]}
            >
              <Text numberOfLines={1} adjustsFontSizeToFit style={[type.label, { fontSize: 14, paddingHorizontal: 4 }, selected && { color: colors.primaryText }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.lg },
  button: {
    minHeight: touch + 8,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  secondary: { borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.surface },
  textButton: { minHeight: touch, backgroundColor: 'transparent' },
  input: {
    ...type.body,
    minHeight: touch + 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.md - 4,
  },
  notice: { borderRadius: radius.md, padding: space.md },
  segmented: { flexDirection: 'row', backgroundColor: colors.blush, borderRadius: radius.pill, padding: space.xs },
  segment: { flex: 1, minHeight: touch - 4, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
});
