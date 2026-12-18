// Minhas compras (referência 08): registro manual do que vocês compraram em parceiros.
// O app não vende nem acompanha pedidos; o status é o que você informa.
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text, View } from 'react-native';
import { Icon } from '../../components/Icon';
import { Chips, EmptyState, ErrorNotice, Header, Row, SmallButton, useLoader } from '../../components/space/kit';
import { Button, Field, Screen, Segmented } from '../../components/ui';
import { spaceApi, type Purchase, type PurchaseStatus, type Visibility } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, type } from '../../theme';

const STEPS: PurchaseStatus[] = ['planned', 'ordered', 'delivered'];

export default function Purchases() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const list = useLoader(() => spaceApi.listPurchases());
  const [form, setForm] = useState(false);
  const [title, setTitle] = useState('');
  const [merchant, setMerchant] = useState('');
  const [url, setUrl] = useState('');
  const [vis, setVis] = useState<Visibility>('shared');
  const [id, setId] = useState(() => Crypto.randomUUID());
  if (!active) return null;
  const items = (list.data ?? []).filter((p) => p.status !== 'cancelled');
  const save = (p: Purchase, status: PurchaseStatus) => list.run(() => spaceApi.savePurchase(p.id, p.visibility, p.title, p.merchant, p.url, status));

  return (
    <Screen>
      <Header title={t('space.purchases.title')} subtitle={t('space.purchases.subtitle')} />
      <ErrorNotice msg={list.msg} />
      {items.length === 0 && !form ? <EmptyState icon="gift" text={t('space.purchases.empty')} /> : null}
      {items.map((p) => {
        const step = STEPS.indexOf(p.status);
        return (
          <View key={p.id} style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.surface, padding: space.md, gap: space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={{ width: 52, height: 52, borderRadius: radius.sm, backgroundColor: colors.tint.rose.bg, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="gift" size={24} color={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.label}>{p.title}</Text>
                <Text style={type.caption}>
                  {[p.merchant, p.mine ? t('space.purchases.byYou') : t('space.common.byName', { name: active.partner.display_name }), p.visibility === 'private' ? t('space.common.private') : null].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </View>
            <View accessible accessibilityLabel={t(`space.purchases.status.${p.status}`)} style={{ flexDirection: 'row', alignItems: 'center' }}>
              {STEPS.map((s, i) => (
                <View key={s} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' }}>
                    <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : i <= step ? colors.primary : colors.divider }} />
                    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: i <= step ? colors.primary : colors.border, backgroundColor: i < step ? colors.primary : colors.surface, alignItems: 'center', justifyContent: 'center' }}>
                      {i < step ? <Icon name="check" size={14} color={colors.onPrimary} /> : null}
                    </View>
                    <View style={{ flex: 1, height: 2, backgroundColor: i === STEPS.length - 1 ? 'transparent' : i < step ? colors.primary : colors.divider }} />
                  </View>
                  <Text style={[type.caption, { fontSize: 13 }]}>{t(`space.purchases.status.${s}`)}</Text>
                </View>
              ))}
            </View>
            <Row>
              {p.mine && step < STEPS.length - 1 ? <SmallButton label={t(`space.purchases.next.${STEPS[step + 1]}`)} onPress={() => save(p, STEPS[step + 1])} /> : null}
              {p.url ? <SmallButton label={t('space.purchases.open')} tone="muted" onPress={() => void Linking.openURL(p.url!)} /> : null}
              {p.mine ? <SmallButton label={t('space.common.delete')} tone="muted" onPress={() => list.run(() => spaceApi.deletePurchase(p.id))} /> : null}
            </Row>
          </View>
        );
      })}

      {form ? (
        <View style={{ backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md, gap: space.md }}>
          <Field label={t('space.purchases.what')} value={title} onChangeText={setTitle} maxLength={100} />
          <Field label={t('space.purchases.where')} optionalLabel={t('plans.optional')} value={merchant} onChangeText={setMerchant} maxLength={60} />
          <Field label={t('space.common.link')} optionalLabel={t('plans.optional')} value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" placeholder="https://" />
          <Segmented<Visibility>
            label={t('space.common.visibility')}
            value={vis}
            onChange={setVis}
            options={[{ value: 'shared', label: t('space.common.shared') }, { value: 'private', label: t('space.common.private') }]}
          />
          <Text style={type.caption}>{vis === 'private' ? t('space.purchases.privateHint', { name: active.partner.display_name }) : t('space.common.sharedHint')}</Text>
          <Button
            label={t('common.save')}
            loading={list.busy}
            disabled={!title.trim()}
            onPress={() =>
              list.run(() => spaceApi.savePurchase(id, vis, title.trim(), merchant.trim() || null, url.trim() || null, 'ordered'), () => {
                setForm(false); setTitle(''); setMerchant(''); setUrl(''); setId(Crypto.randomUUID());
              })
            }
          />
          <Button label={t('common.cancel')} variant="text" onPress={() => setForm(false)} />
        </View>
      ) : (
        <Button label={t('space.purchases.add')} icon={<Icon name="plus" size={22} color={colors.onPrimary} />} onPress={() => setForm(true)} />
      )}
      <Button label={t('space.purchases.findPartners')} variant="secondary" onPress={() => router.push('/space/partners')} />
      <Text style={type.caption}>{t('space.purchases.footer')}</Text>
    </Screen>
  );
}
