// Linha das listas da Conta: ícone em círculo, título, detalhe curto e, à direita, uma ação
// ou a seta. Várias linhas ficam dentro de um mesmo cartão, separadas por um fio.
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors, radius, shadow, space, type } from '../../theme';
import { Icon, type IconName } from '../Icon';

type Tint = keyof typeof colors.tint;

export function AccountGroup({ children }: { children: ReactNode }) {
  return <View style={[{ backgroundColor: colors.surface, borderRadius: radius.md, overflow: 'hidden' }, shadow]}>{children}</View>;
}

export function AccountRow({ icon, tint = 'rose', title, detail, right, onPress, danger, first, children }: {
  icon: IconName; tint?: Tint; title: string; detail?: string | null; right?: ReactNode; onPress?: () => void; danger?: boolean; first?: boolean; children?: ReactNode;
}) {
  const c = colors.tint[tint];
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: danger ? colors.blush : c.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={19} color={danger ? colors.danger : c.fg} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={[type.label, danger ? { color: colors.danger } : null]}>{title}</Text>
          {detail ? <Text style={[type.caption, { fontSize: 13, lineHeight: 18 }]}>{detail}</Text> : null}
        </View>
        {right ?? (onPress ? <Icon name="chevron" size={20} color={colors.textMuted} /> : null)}
      </View>
      {children}
    </>
  );
  const style = { paddingHorizontal: space.md, paddingVertical: space.sm + 4, gap: space.sm, minHeight: 60, justifyContent: 'center' as const, borderTopWidth: first ? 0 : 1, borderTopColor: colors.divider };
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, detail].filter(Boolean).join('. ')} onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [style, { backgroundColor: pressed || hovered ? colors.blush : 'transparent' }]}>
      {body}
    </Pressable>
  );
}
