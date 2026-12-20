// Surpresas (seção 8.4): a preparação é só de quem prepara. O par não vê nada, nem contagem,
// até a revelação; revelar cria uma projeção nova, sem a nota privada.
import * as Crypto from 'expo-crypto';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { Icon } from '../../components/Icon';
import { Card, ErrorNotice, Header, Row, Section, SmallButton, useLoader, EmptyState } from '../../components/space/kit';
import { Button, Field, Notice, Screen } from '../../components/ui';
import { confirmAction } from '../../lib/confirm';
import { spaceApi, type Gift } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, type } from '../../theme';

export default function Gifts() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const data = useLoader(async () => ({ gifts: await spaceApi.listGifts(), reveals: await spaceApi.listReveals() }));
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [newId, setNewId] = useState(() => Crypto.randomUUID());
  const [revealing, setRevealing] = useState<Gift | null>(null);
  const [revealId, setRevealId] = useState(() => Crypto.randomUUID());
  const [revTitle, setRevTitle] = useState('');
  const [message, setMessage] = useState('');
  if (!active) return null;
  const gifts = (data.data?.gifts ?? []).filter((g) => g.state !== 'cancelled' && g.state !== 'revealed');
  const reveals = data.data?.reveals ?? [];

  return (
    <Screen>
      <Header title={t('space.gifts.titleFor', { name: active.partner.display_name })} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md }}>
        <Icon name="lock" size={24} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={type.label}>{t('space.gifts.onlyYou')}</Text>
          <Text style={type.caption}>{t('space.gifts.privacy', { name: active.partner.display_name })}</Text>
        </View>
      </View>

      <Card tone="beige">
        <Field label={t('space.gifts.idea')} value={title} onChangeText={setTitle} maxLength={100} />
        <Field label={t('space.gifts.privateNote')} optionalLabel={t('plans.optional')} value={note} onChangeText={setNote} multiline maxLength={2000} />
        <SmallButton
          label={t('common.save')}
          disabled={!title.trim() || data.busy}
          onPress={() =>
            data.run(() => spaceApi.saveGift(newId, null, title.trim(), note.trim() || null, null, 'preparing'), () => {
              setTitle('');
              setNote('');
              setNewId(Crypto.randomUUID());
            })
          }
        />
      </Card>
      <ErrorNotice msg={data.msg} />

      {revealing ? (
        <Card tone="blush">
          <Text style={type.label}>{t('space.gifts.revealTitle')}</Text>
          <Text style={type.caption}>{t('space.gifts.revealHint', { name: active.partner.display_name })}</Text>
          <Field label={t('space.gifts.revealWhat')} value={revTitle} onChangeText={setRevTitle} maxLength={100} />
          <Field label={t('space.gifts.revealMessage')} optionalLabel={t('plans.optional')} value={message} onChangeText={setMessage} multiline maxLength={1000} />
          <Button
            label={t('space.gifts.revealNow')}
            loading={data.busy}
            disabled={!revTitle.trim()}
            onPress={() =>
              data.run(() => spaceApi.revealGift(revealing.id, revealId, revTitle.trim(), message.trim() || null), () => {
                setRevealing(null);
                setRevealId(Crypto.randomUUID());
              })
            }
          />
          <Button label={t('common.cancel')} variant="text" onPress={() => setRevealing(null)} />
        </Card>
      ) : null}

      <Section title={t('space.gifts.preparing')}>
        {gifts.length === 0 ? <EmptyState icon="gift" sticker="abraco" text={t('space.gifts.empty')} /> : null}
        {gifts.map((g) => (
          <View key={g.id} style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.surface, padding: space.md, gap: space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={{ width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.tint.rose.bg, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="gift" size={28} color={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={type.label}>{g.title}</Text>
                <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: g.state === 'ready' ? colors.tint.mint.bg : colors.cream, borderRadius: radius.pill, paddingHorizontal: space.sm + 2, paddingVertical: 4 }}>
                  <Icon name="check" size={14} color={g.state === 'ready' ? colors.tint.mint.fg : colors.text} />
                  <Text style={[type.caption, { fontSize: 13, lineHeight: 16, color: g.state === 'ready' ? colors.tint.mint.fg : colors.text }]}>{t(`space.gifts.states.${g.state}`)}</Text>
                </View>
                {g.source_wish_title ? <Text style={type.caption}>{t('space.gifts.fromWish', { title: g.source_wish_title })}</Text> : null}
              </View>
            </View>
            {g.note ? <Text style={type.body}>{g.note}</Text> : null}
            <Row>
              {g.state === 'preparing' ? (
                <SmallButton label={t('space.gifts.markReady')} tone="muted" onPress={() => data.run(() => spaceApi.saveGift(g.id, g.version, g.title, g.note, g.source_wish_id, 'ready'))} />
              ) : null}
              <SmallButton
                label={t('space.gifts.reveal')}
                onPress={() => {
                  setRevealing(g);
                  setRevTitle(g.title);
                  setMessage('');
                }}
              />
              <SmallButton
                label={t('space.gifts.cancel')}
                tone="muted"
                onPress={() =>
                  confirmAction({
                    title: t('space.gifts.cancel'), message: t('space.gifts.cancelConfirm'), cancel: t('common.cancel'), confirm: t('space.gifts.cancel'),
                    onConfirm: () => void data.run(() => spaceApi.saveGift(g.id, g.version, g.title, g.note, g.source_wish_id, 'cancelled')),
                  })
                }
              />
            </Row>
          </View>
        ))}
      </Section>

      <Section title={t('space.gifts.revealed')}>
        {reveals.length === 0 ? <Text style={type.caption}>{t('space.gifts.noReveals')}</Text> : null}
        {reveals.map((r) => (
          <Card key={r.id} tone="blush">
            <Text style={type.label}>{r.title}</Text>
            <Text style={type.caption}>{r.from_me ? t('space.gifts.fromYou') : t('space.gifts.fromPartner', { name: active.partner.display_name })}</Text>
            {r.message ? <Text style={type.body}>{r.message}</Text> : null}
          </Card>
        ))}
      </Section>
    </Screen>
  );
}
