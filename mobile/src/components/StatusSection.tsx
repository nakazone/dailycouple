// Status rápido de um toque (benchmark item 6). Some sozinho depois de 12 h.
// Mostra primeiro como o par está; o seletor do seu status abre só quando você quer trocar.
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { STATUS_KEYS, type CoupleStatus, type StatusKey } from '../lib/api';
import { relativeFrom } from '../lib/time';
import { colors, font, radius, shadow, space, type } from '../theme';

export const STATUS_EMOJI: Record<StatusKey, string> = {
  home: '🏠', awake: '☀️', sleeping: '😴', working: '💼', out: '🚶', busy: '⏳', free: '🙌', missing_you: '🥺', love: '❤️',
};

export function StatusSection({
  status, partnerName, onChoose, busy, extra,
}: { status: CoupleStatus | null; partnerName: string; onChoose: (k: StatusKey | null) => void; busy: boolean; extra?: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const p = status?.partner;
  const mine = status?.mine?.key ?? null;

  return (
    <View style={{ backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md, gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} accessible accessibilityLiveRegion="polite">
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 26 }}>{p ? STATUS_EMOJI[p.key] : '💭'}</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={type.overline}>{t('status.partnerNow', { name: partnerName })}</Text>
          {p ? (
            <Text style={type.heading}>
              {t(`status.keys.${p.key}`)}
              <Text style={type.caption}> · {relativeFrom(new Date(p.set_at), new Date(), currentLocale())}</Text>
            </Text>
          ) : (
            <Text style={type.caption}>{t('status.partnerNone', { name: partnerName })}</Text>
          )}
        </View>
      </View>

      {extra ? (
        <>
          <View style={{ height: 1, backgroundColor: colors.blushStrong }} />
          {extra}
        </>
      ) : null}

      <View style={{ height: 1, backgroundColor: colors.blushStrong }} />

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40 }}
      >
        <Text style={[type.caption, { flex: 1 }]}>
          {mine ? (
            <>
              {t('status.you')}: <Text style={type.label}>{STATUS_EMOJI[mine]} {t(`status.keys.${mine}`)}</Text>
            </>
          ) : (
            t('status.setMine')
          )}
        </Text>
        <Text style={[type.label, { color: colors.primaryText }]}>{open ? t('status.close') : mine ? t('status.change') : '＋'}</Text>
      </Pressable>

      {open ? <StatusPicker mine={mine} busy={busy} onChoose={(k) => { onChoose(k); setOpen(false); }} /> : null}
    </View>
  );
}

/** Os status para escolher (usado no cartão e no bloco da Home). */
export function StatusPicker({ mine, busy, onChoose }: { mine: StatusKey | null; busy: boolean; onChoose: (k: StatusKey | null) => void }) {
  const { t } = useTranslation();
  return (
        <View style={{ gap: space.sm }}>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {STATUS_KEYS.map((k) => {
              const selected = k === mine;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="radio"
                  accessibilityLabel={t(`status.keys.${k}`)}
                  accessibilityState={{ selected, checked: selected, disabled: busy }} aria-checked={selected}
                  accessibilityHint={selected ? t('status.clearHint') : undefined}
                  disabled={busy}
                  onPress={() => {
                    onChoose(selected ? null : k);
                  }}
                  style={({ pressed }) => ({
                    flexBasis: '30%', flexGrow: 1, minHeight: 76, alignItems: 'center', justifyContent: 'center', gap: 4, padding: space.xs,
                    borderRadius: radius.md, borderWidth: 1.5,
                    borderColor: selected ? colors.primary : 'transparent',
                    backgroundColor: selected ? colors.blush : pressed ? colors.blushStrong : colors.background,
                    opacity: busy ? 0.6 : 1,
                  })}
                >
                  <Text style={{ fontSize: 26, lineHeight: 32 }}>{STATUS_EMOJI[k]}</Text>
                  <Text style={[type.caption, { fontSize: 12, lineHeight: 15, textAlign: 'center', color: selected ? colors.primaryText : colors.text, fontFamily: font.semibold }]} numberOfLines={2}>
                    {t(`status.keys.${k}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={type.caption}>{t('status.expires')}</Text>
        </View>
  );
}
