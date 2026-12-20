// Campo de busca com ícone e botão de limpar.
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { colors, font, radius, space } from '../theme';
import { Icon } from './Icon';

export function SearchField({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.pill, borderWidth: focused ? 2 : 1, borderColor: focused ? colors.primary : colors.border, paddingLeft: space.md, minHeight: 48 }}>
      <View style={{ flexShrink: 0 }}><Icon name="search" size={18} color={colors.textMuted} /></View>
      <TextInput
        accessibilityLabel={label}
        accessibilityRole="search"
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        returnKeyType="search"
        maxLength={80}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{ flex: 1, minWidth: 0, outlineStyle: 'none', fontFamily: font.regular, fontSize: 16, color: colors.text, paddingVertical: space.sm } as object}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ✕`} onPress={() => onChange('')} hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={18} color={colors.textMuted} />
        </Pressable>
      ) : <View style={{ width: space.md }} />}
    </View>
  );
}
