// Status rápido de um toque (benchmark item 6). Some sozinho depois de 12 h.
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { STATUS_KEYS, type CoupleStatus, type StatusKey } from '../lib/api';
import { relativeFrom } from '../lib/time';
import { colors, radius, space, type } from '../theme';

export const STATUS_EMOJI: Record<StatusKey, string> = {
  home: '🏠', awake: '☀️', sleeping: '😴', working: '💼', out: '🚶', busy: '⏳', free: '🙌', missing_you: '🥺', love: '❤️',
};

export function StatusSection({
  status, partnerName, onChoose, busy,
}: { status: CoupleStatus | null; partnerName: string; onChoose: (k: StatusKey | null) => void; busy: boolean }) {
  const { t } = useTranslation();
  const p = status?.partner;
  const mine = status?.mine?.key ?? null;
  return (
    <View style={{ backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
      <Text style={type.label}>{t('status.title')}</Text>
      <Text style={type.body} accessibilityLiveRegion="polite">
        {p
          ? `${partnerName}: ${STATUS_EMOJI[p.key]} ${t(`status.keys.${p.key}`)} · ${relativeFrom(new Date(p.set_at), new Date(), currentLocale())}`
          : t('status.partnerNone', { name: partnerName })}
      </Text>
      <Text style={type.caption}>{t('status.mine')}</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {STATUS_KEYS.map((k) => {
          const selected = k === mine;
          return (
            <Pressable
              key={k}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled: busy }}
              accessibilityHint={selected ? t('status.clearHint') : undefined}
              disabled={busy}
              onPress={() => onChoose(selected ? null : k)}
              style={{
                minHeight: 40, paddingHorizontal: space.md, justifyContent: 'center', borderRadius: radius.pill,
                borderWidth: 1, borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected ? colors.primary : colors.background, opacity: busy ? 0.6 : 1,
              }}
            >
              <Text style={[type.label, { color: selected ? colors.onPrimary : colors.text }]}>
                {STATUS_EMOJI[k]} {t(`status.keys.${k}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {mine ? <Text style={type.caption}>{t('status.expires')}</Text> : null}
    </View>
  );
}
