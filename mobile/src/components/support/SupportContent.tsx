import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Icon, type IconName } from '../Icon';
import { Card, Section } from '../space/kit';
import { Button } from '../ui';
import { colors, radius, space, type } from '../../theme';

export type SupportStatus = 'loading' | 'unavailable' | 'error';

/** Public information only. No checkout URL, purchase handler or personal data. */
export function SupportContent({ status, onRetry, onReturn }: {
  status: SupportStatus;
  onRetry: () => void;
  onReturn: () => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <View style={{ backgroundColor: colors.blush, borderRadius: radius.lg, padding: space.lg, gap: space.md }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="heart" size={27} color={colors.primary} />
        </View>
        <Text style={type.title}>{t('support.headline')}</Text>
        <Text style={type.body}>{t('support.intro')}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
          <Icon name="check" size={20} color={colors.primaryText} />
          <Text style={[type.label, { flex: 1, color: colors.primaryText }]}>{t('support.free')}</Text>
        </View>
      </View>

      <View accessibilityLiveRegion="polite" style={{ gap: space.sm }}>
        {status === 'loading' ? (
          <Card tone="beige">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <ActivityIndicator color={colors.primary} />
              <Text style={type.body}>{t('support.loading')}</Text>
            </View>
          </Card>
        ) : (
          <Card tone="beige">
            <Text style={type.heading}>{t('support.unavailable')}</Text>
            <Text style={type.body}>{t(status === 'error' ? 'support.error' : 'support.unavailableDetail')}</Text>
          </Card>
        )}
        {status === 'error' ? <Button label={t('support.retry')} variant="secondary" onPress={onRetry} /> : null}
        <Text style={[type.caption, { textAlign: 'center' }]}>{t('support.noCharge')}</Text>
        <Button label={t('support.return')} onPress={onReturn} />
      </View>

      <Section title={t('support.helps')}>
        <Card>
          <Detail icon="home" title={t('support.upkeep')} body={t('support.upkeepDetail')} />
          <View style={{ height: 1, backgroundColor: colors.divider, marginVertical: space.sm }} />
          <Detail icon="sparkles" title={t('support.improvements')} body={t('support.improvementsDetail')} />
        </Card>
      </Section>

      <Section title={t('support.principles')}>
        <Detail icon="heart" title={t('support.oneTime')} body={t('support.oneTimeDetail')} />
        <Detail icon="users" title={t('support.noBenefits')} body={t('support.noBenefitsDetail')} />
        <Detail icon="lock" title={t('support.private')} body={t('support.privateDetail')} />
      </Section>

      <Section title={t('support.questions')}>
        <Card>
          <Question title={t('support.requiredQuestion')} answer={t('support.requiredAnswer')} />
          <Question title={t('support.recurrenceQuestion')} answer={t('support.recurrenceAnswer')} />
          <Question title={t('support.useQuestion')} answer={t('support.useAnswer')} />
        </Card>
      </Section>
    </>
  );
}

function Detail({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: space.xs }}>
      <Icon name={icon} size={22} color={colors.primaryText} />
      <View style={{ flex: 1, gap: space.xs }}>
        <Text style={type.label}>{title}</Text>
        <Text style={type.caption}>{body}</Text>
      </View>
    </View>
  );
}

function Question({ title, answer }: { title: string; answer: string }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={title}
        onPress={() => setExpanded((v) => !v)}
        style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, borderRadius: radius.sm, backgroundColor: pressed ? colors.blush : 'transparent' })}
      >
        <Text style={[type.label, { flex: 1 }]}>{title}</Text>
        <Icon name={expanded ? 'close' : 'plus'} size={18} color={colors.textMuted} />
      </Pressable>
      {expanded ? <Text style={[type.body, { paddingBottom: space.md }]}>{answer}</Text> : null}
    </View>
  );
}
