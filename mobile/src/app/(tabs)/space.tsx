// Nosso espaço: entrada para tudo que o casal organiza junto, mais o cartão de contexto e a fase.
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { Card, Chips, ErrorNotice, Header, Row, SmallButton, useLoader } from '../../components/space/kit';
import { Field, Screen } from '../../components/ui';
import { spaceApi, type Phase } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, space, touch, type } from '../../theme';

const LINKS = [
  'plans', 'week', 'passage', 'wishes', 'gifts', 'actions', 'challenges', 'progress', 'letters', 'music', 'watch', 'location', 'care', 'integrations',
] as const;

export default function SpaceHub() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const ctx = useLoader(() => spaceApi.coupleContext());
  const [body, setBody] = useState('');
  const [hours, setHours] = useState(4);
  if (!active) return null;
  const c = ctx.data;

  return (
    <Screen>
      <Header title={t('space.hub.title')} subtitle={t('space.hub.subtitle')} noBack />

      <Card tone="blush">
        <Text style={type.label}>{t('space.hub.contextTitle')}</Text>
        {c?.partner ? (
          <Text style={type.body}>{t('space.hub.partnerContext', { name: active.partner.display_name, body: c.partner.body })}</Text>
        ) : (
          <Text style={type.caption}>{t('space.hub.noPartnerContext', { name: active.partner.display_name })}</Text>
        )}
        {c?.mine ? (
          <Row>
            <Text style={[type.body, { flex: 1 }]}>{t('space.hub.myContext', { body: c.mine.body })}</Text>
            <SmallButton label={t('space.hub.clear')} tone="muted" onPress={() => ctx.run(() => spaceApi.setContextCard('', 1))} />
          </Row>
        ) : null}
        <Field label={t('space.hub.contextLabel')} placeholder={t('space.hub.contextPlaceholder')} value={body} onChangeText={setBody} maxLength={140} />
        <Chips
          label={t('space.hub.contextFor')}
          value={hours}
          onChange={setHours}
          options={[2, 4, 8, 24].map((h) => ({ value: h, label: t('space.hub.hours', { count: h }) }))}
        />
        <SmallButton
          label={t('common.save')}
          disabled={!body.trim() || ctx.busy}
          onPress={() => ctx.run(() => spaceApi.setContextCard(body.trim(), hours), () => setBody(''))}
        />
      </Card>

      <Chips<Phase>
        label={t('space.hub.phase')}
        value={c?.phase ?? 'apart'}
        onChange={(p) => ctx.run(() => spaceApi.setPhase(p))}
        options={(['apart', 'visiting', 'together'] as Phase[]).map((p) => ({ value: p, label: t(`space.hub.phases.${p}`) }))}
      />
      <ErrorNotice msg={ctx.msg} />

      <View>
        {LINKS.map((k) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            onPress={() => router.push(`/space/${k}`)}
            style={({ pressed }) => ({
              minHeight: touch + 16, paddingVertical: space.sm, borderTopWidth: 1, borderColor: colors.divider,
              justifyContent: 'center', backgroundColor: pressed ? colors.blush : undefined,
            })}
          >
            <Text style={type.label}>{t(`space.hub.links.${k}`)}</Text>
            <Text style={type.caption}>{t(`space.hub.linkHints.${k}`)}</Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
