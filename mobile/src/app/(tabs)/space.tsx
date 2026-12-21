// Nós (antes "Nosso espaço"): entrada para tudo que o casal organiza junto, agrupado por intenção,
// com o recado de contexto e a fase do casal no topo.
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { AppHeader } from '../../components/AppHeader';
import { Card, Chips, ErrorNotice, LinkRow, Row, SmallButton, Tile, useLoader } from '../../components/space/kit';
import { Field, Screen, Segmented } from '../../components/ui';
import { useLayout } from '../../lib/layout';
import type { IconName } from '../../components/Icon';
import { spaceApi, type Phase } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, type } from '../../theme';

type Link = { k: string; icon: IconName; tint: keyof typeof colors.tint };
const GROUPS: { g: string; items: Link[] }[] = [
  // 21/12/2026: a Agenda saiu da barra de baixo e entra por aqui.
  { g: 'together', items: [
    { k: 'agenda', icon: 'calendar', tint: 'rose' },
    { k: 'week', icon: 'calendarHeart', tint: 'peach' },
    { k: 'passage', icon: 'sunrise', tint: 'sand' },
  ] },
  { g: 'dreams', items: [
    { k: 'wishes', icon: 'sparkles', tint: 'lilac' },
    { k: 'gifts', icon: 'gift', tint: 'rose' },
    { k: 'letters', icon: 'mail', tint: 'peach' },
    { k: 'partners', icon: 'luggage', tint: 'sky' },
    { k: 'purchases', icon: 'checks', tint: 'sand' },
  ] },
  { g: 'routine', items: [
    { k: 'actions', icon: 'checks', tint: 'mint' },
    { k: 'challenges', icon: 'trophy', tint: 'sand' },
    { k: 'progress', icon: 'trend', tint: 'sky' },
  ] },
  { g: 'fun', items: [
    { k: 'music', icon: 'music', tint: 'lilac' },
    { k: 'watch', icon: 'film', tint: 'sky' },
  ] },
  { g: 'care', items: [
    { k: 'care', icon: 'care', tint: 'rose' },
    { k: 'location', icon: 'pin', tint: 'mint' },
  ] },
];

export default function SpaceHub() {
  const { t } = useTranslation();
  const layout = useLayout();
  const active = useActiveSpace();
  const ctx = useLoader(() => spaceApi.coupleContext());
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState('');
  const [hours, setHours] = useState(4);
  if (!active) return null;
  const c = ctx.data;

  return (
    <Screen width="page">
      <AppHeader me={active.me.display_name} title={t('space.hub.title')} />

      <Card>
        <Text style={type.overline}>{t('space.hub.contextTitle')}</Text>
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
        {editing ? (
          <View style={{ gap: space.md, marginTop: space.xs }}>
            <Text style={type.label}>{t('space.hub.supportTitle')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {(['company', 'rest', 'talk'] as const).map((k) => {
                const label = t(`space.hub.support.${k}`);
                const on = body === label;
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on, checked: on }} aria-checked={on}
                    onPress={() => setBody(label)}
                    style={{ borderRadius: radius.sm, paddingHorizontal: space.md, minHeight: 48, justifyContent: 'center', backgroundColor: on ? colors.blushStrong : colors.surface, borderWidth: 1, borderColor: on ? colors.pink : colors.divider }}
                  >
                    <Text style={[type.label, { fontSize: 14, color: on ? colors.primary : colors.text }]}>{on ? '✓ ' : ''}{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Field label={t('space.hub.contextLabel')} placeholder={t('space.hub.contextPlaceholder')} value={body} onChangeText={setBody} maxLength={140} autoFocus />
            <Chips
              label={t('space.hub.contextFor')}
              value={hours}
              onChange={setHours}
              options={[2, 4, 8, 24].map((h) => ({ value: h, label: t('space.hub.hours', { count: h }) }))}
            />
            <Row>
              <SmallButton
                label={t('common.save')}
                disabled={!body.trim() || ctx.busy}
                onPress={() => ctx.run(() => spaceApi.setContextCard(body.trim(), hours), () => { setBody(''); setEditing(false); })}
              />
              <SmallButton label={t('space.hub.cancel')} tone="muted" onPress={() => setEditing(false)} />
            </Row>
          </View>
        ) : (
          <View style={{ alignSelf: 'flex-start' }}>
            <SmallButton label={t('space.hub.writeContext')} onPress={() => setEditing(true)} />
          </View>
        )}
      </Card>

      <Segmented<Phase>
        label={t('space.hub.phase')}
        value={c?.phase ?? 'apart'}
        onChange={(p) => ctx.run(() => spaceApi.setPhase(p))}
        options={(['apart', 'visiting', 'together'] as Phase[]).map((p) => ({ value: p, label: t(`space.hub.phases.${p}`) }))}
      />
      <ErrorNotice msg={ctx.msg} />

      {GROUPS.map(({ g, items }) => (
        <View key={g} style={{ gap: space.sm }}>
          <Text accessibilityRole="header" style={type.overline}>{t(`space.hub.groups.${g}`)}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm + 4 }}>
            {items.map((l, i) => (
              <Tile
                wide={!layout.wide && items.length % 2 === 1 && i === items.length - 1}
                key={l.k}
                icon={l.icon}
                tint={l.tint}
                title={t(`space.hub.links.${l.k}`)}
                hint={t(`space.hub.tiles.${l.k}`)}
                onPress={() => router.push((l.k === 'agenda' ? '/agenda' : `/space/${l.k}`) as never)}
              />
            ))}
          </View>
        </View>
      ))}

      <LinkRow icon="plug" title={t('space.hub.links.integrations')} hint={t('space.hub.linkHints.integrations')} onPress={() => router.push('/space/integrations')} />
    </Screen>
  );
}
