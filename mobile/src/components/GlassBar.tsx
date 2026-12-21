// Fundo de vidro da barra de abas (21/12/2026, pedido do Naka: "Glass Effect").
// Web: desfoque de fundo real (backdrop-filter). Celular nativo: o mesmo tom translúcido
// sem desfoque até a etapa nativa (expo-blur/glass entram com o build nativo).
import { useEffect, useRef } from 'react';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, font, scheme } from '../theme';

export const GLASS = scheme === 'dark'
  ? { bg: 'rgba(39,30,35,0.62)', border: 'rgba(255,255,255,0.10)', active: 'rgba(240,122,142,0.16)' }
  : { bg: 'rgba(255,252,251,0.66)', border: 'rgba(255,255,255,0.75)', active: 'rgba(204,64,85,0.09)' };

export function GlassBar() {
  const ref = useRef<unknown>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = ref.current as HTMLElement | null;
    if (!el) return;
    el.style.setProperty('backdrop-filter', 'blur(22px) saturate(180%)');
    el.style.setProperty('-webkit-backdrop-filter', 'blur(22px) saturate(180%)');
  }, []);
  return <View ref={ref as never} style={[StyleSheet.absoluteFill, { backgroundColor: GLASS.bg, borderRadius: 30, borderWidth: 1, borderColor: GLASS.border }]} />;
}

/**
 * Barra de abas flutuante de vidro, desenhada sob medida: ícone + nome, aba ativa com uma
 * pílula suave. Abas sem botão (href: null, como a Agenda) não aparecem.
 */
export function GlassTabBar({ state, descriptors, emitter, navigateToTab, bottom, height }: BottomTabBarProps & { bottom: number; height: number }) {
  return (
    <View
      style={{
        position: 'absolute', left: 12, right: 12, bottom, height, borderRadius: 30,
        shadowColor: '#352A30', shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 8 }, elevation: 8,
      }}
    >
      <GlassBar />
      <View accessibilityRole="tablist" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, gap: 2 }}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const hidden = (options.tabBarItemStyle as { display?: string } | undefined)?.display === 'none';
          if (hidden) return null;
          const focused = index === state.index;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const color = focused ? colors.primary : colors.textMuted;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              aria-selected={focused}
              accessibilityLabel={label}
              onPress={() => {
                const ev = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !ev.defaultPrevented) navigateToTab(route.key);
              }}
              style={({ pressed }) => ({
                flex: 1, height: height - 12, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 2,
                backgroundColor: focused ? GLASS.active : pressed ? GLASS.active : 'transparent',
              })}
            >
              {options.tabBarIcon?.({ focused, color, size: 23 })}
              <Text numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 11, lineHeight: 14, color }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
