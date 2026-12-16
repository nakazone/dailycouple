// Navegador: campos nativos <input type="date|time"> (o seletor do próprio celular).
import { createElement } from 'react';
import { Text, View } from 'react-native';
import { colors, radius, space, touch, type } from '../theme';

const pad = (n: number) => String(n).padStart(2, '0');
const toValue = (d: Date, mode: 'date' | 'time') =>
  mode === 'date' ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function DateTimeField({
  label, value, mode, onChange, minimumDate,
}: { label: string; value: Date; mode: 'date' | 'time'; onChange: (d: Date) => void; minimumDate?: Date; is24Hour: boolean }) {
  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.label}>{label}</Text>
      {createElement('input', {
        type: mode,
        'aria-label': label,
        value: toValue(value, mode),
        min: mode === 'date' && minimumDate ? toValue(minimumDate, 'date') : undefined,
        onChange: (e: { target: { value: string } }) => {
          const v = e.target.value;
          if (!v) return;
          const next = new Date(value);
          if (mode === 'date') {
            const [y, m, d] = v.split('-').map(Number);
            next.setFullYear(y, m - 1, d);
          } else {
            const [h, mi] = v.split(':').map(Number);
            next.setHours(h, mi, 0, 0);
          }
          onChange(next);
        },
        style: {
          minHeight: touch + 8,
          border: `1px solid ${colors.border}`,
          borderRadius: radius.sm,
          padding: `0 ${space.md}px`,
          fontFamily: type.body.fontFamily,
          fontSize: 16,
          color: colors.text,
          background: colors.background,
        },
      })}
    </View>
  );
}
