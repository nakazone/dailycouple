// Campo de data ou hora. iOS: seletor compacto embutido. Android: diálogo do sistema.
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { colors, radius, space, touch, type } from '../theme';

export function DateTimeField({
  label, value, mode, onChange, minimumDate, is24Hour,
}: { label: string; value: Date; mode: 'date' | 'time'; onChange: (d: Date) => void; minimumDate?: Date; is24Hour: boolean }) {
  const [open, setOpen] = useState(false);
  const text =
    mode === 'date'
      ? new Intl.DateTimeFormat(currentLocale(), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).format(value)
      : new Intl.DateTimeFormat(currentLocale(), { hour: 'numeric', minute: '2-digit', hourCycle: is24Hour ? 'h23' : 'h12' }).format(value);
  const handle = (e: DateTimePickerEvent, d?: Date) => {
    setOpen(false);
    if (e.type === 'set' && d) onChange(d);
  };
  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.label}>{label}</Text>
      {Platform.OS === 'ios' ? (
        <View style={{ alignItems: 'flex-start' }}>
          <DateTimePicker
            value={value}
            mode={mode}
            display="compact"
            minimumDate={minimumDate}
            locale={currentLocale()}
            onChange={(_, d) => d && onChange(d)}
            accessibilityLabel={label}
          />
        </View>
      ) : (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${text}`}
            onPress={() => setOpen(true)}
            style={{ minHeight: touch + 8, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, justifyContent: 'center', paddingHorizontal: space.md }}
          >
            <Text style={type.body}>{text}</Text>
          </Pressable>
          {open ? <DateTimePicker value={value} mode={mode} is24Hour={is24Hour} minimumDate={minimumDate} onChange={handle} /> : null}
        </>
      )}
    </View>
  );
}
