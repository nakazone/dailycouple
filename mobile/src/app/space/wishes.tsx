// Desejos (seção 8): lista de ideias, presentes, lugares e metas. Privado nunca aparece ao par.
// "Tenho interesse" não é aceite de plano; "Propor plano" abre o fluxo normal de plano.
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, Text, View } from 'react-native';
import { Icon, type IconName } from '../../components/Icon';
import { Card, Chips, ErrorNotice, Header, Row, Section, SmallButton, TextAction, useLoader, EmptyState } from '../../components/space/kit';
import { Button, Field, Screen, Segmented } from '../../components/ui';
import { confirmAction } from '../../lib/confirm';
import { matchIdeas } from '../../lib/dateIdeas';
import { currentLocale } from '../../i18n';
import { spaceApi, type Visibility, type Wish, type WishInput, type WishKind } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, type } from '../../theme';

const KINDS: WishKind[] = ['experience', 'place', 'trip', 'gift', 'goal', 'personal'];
const KIND_ICON: Record<WishKind, IconName> = { experience: 'sparkles', place: 'pin', trip: 'plane', gift: 'gift', goal: 'trophy', personal: 'heart' };
const KIND_TINT: Record<WishKind, keyof typeof colors.tint> = { experience: 'lilac', place: 'mint', trip: 'sky', gift: 'rose', goal: 'sand', personal: 'peach' };

function emptyForm(): WishInput {
  return { visibility: 'shared', kind: 'experience', title: '', note: '', url: '', for_whom: 'us', duration_minutes: null, format: 'any', cost_level: null };
}

export default function Wishes() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const [view, setView] = useState<'all' | 'mine' | 'quick'>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number>(60);
  const [fmt, setFmt] = useState<'remote' | 'in_person'>('remote');
  const list = useLoader(() => spaceApi.listWishes(false));
  const [ideas, setIdeas] = useState<Wish[] | null>(null);
  const [form, setForm] = useState<WishInput | null>(null);
  const [editing, setEditing] = useState<Wish | null>(null);
  const [newId, setNewId] = useState(() => Crypto.randomUUID());
  if (!active) return null;

  const set = <K extends keyof WishInput>(k: K, v: WishInput[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  async function findIdeas(m = minutes, f = fmt) {
    try {
      setIdeas(await spaceApi.quickIdeas(m, f, null));
    } catch {
      setIdeas([]);
    }
  }

  function save() {
    if (!form) return;
    const id = editing?.id ?? newId;
    void list.run(
      () => spaceApi.saveWish(id, editing?.version ?? null, { ...form, title: form.title.trim(), url: form.url?.trim() || null, note: form.note?.trim() || null }),
      () => {
        setForm(null);
        setEditing(null);
        setNewId(Crypto.randomUUID());
      },
    );
  }

  const items = view === 'quick' ? ideas ?? [] : (list.data ?? []).filter((w) => (view === 'mine' ? w.visibility === 'private' : w.visibility === 'shared'));

  return (
    <Screen>
      <Header title={t('space.wishes.title')} subtitle={t('space.wishes.subtitle')} />
      <Segmented
        label={t('space.wishes.title')}
        value={view}
        onChange={(v) => {
          setView(v);
          if (v === 'quick') void findIdeas();
        }}
        hideLabel
        options={[
          { value: 'all', label: t('space.wishes.sharedTab') },
          { value: 'mine', label: t('space.wishes.mineTab') },
          { value: 'quick', label: t('space.wishes.quick') },
        ]}
      />

      {view === 'quick' ? (
        <Card tone="beige">
          <Chips
            label={t('space.wishes.timeWeHave')}
            value={minutes}
            onChange={(m) => {
              setMinutes(m);
              void findIdeas(m, fmt);
            }}
            options={[30, 60, 120, 240].map((m) => ({ value: m, label: t('plans.minutes', { count: m }) }))}
          />
          <Chips
            label={t('space.wishes.formatLabel')}
            value={fmt}
            onChange={(f) => {
              setFmt(f);
              void findIdeas(minutes, f);
            }}
            options={[
              { value: 'remote', label: t('plans.remote') },
              { value: 'in_person', label: t('plans.inPerson') },
            ]}
          />
          <Text style={type.caption}>{t('space.wishes.quickHint')}</Text>
        </Card>
      ) : null}

      

      {form ? (
        <Card tone="blush">
          <Segmented<Visibility>
            label={t('space.common.visibility')}
            value={form.visibility}
            onChange={(v) => set('visibility', v)}
            options={[
              { value: 'shared', label: t('space.common.shared') },
              { value: 'private', label: t('space.common.private') },
            ]}
          />
          <Text style={type.caption}>{form.visibility === 'private' ? t('space.common.privateHint') : t('space.common.sharedHint')}</Text>
          <Chips label={t('space.wishes.kind')} value={form.kind} onChange={(k) => set('kind', k)} options={KINDS.map((k) => ({ value: k, label: t(`space.wishes.kinds.${k}`) }))} />
          <Field label={t('space.wishes.titleLabel')} value={form.title} onChangeText={(v) => set('title', v)} maxLength={100} />
          <Chips
            label={t('space.wishes.forWhom')}
            value={form.for_whom ?? 'us'}
            onChange={(v) => set('for_whom', v)}
            options={(['us', 'me', 'partner'] as const).map((v) => ({ value: v, label: t(`space.wishes.whom.${v}`, { name: active.partner.display_name }) }))}
          />
          <Field label={t('space.common.link')} optionalLabel={t('plans.optional')} value={form.url ?? ''} onChangeText={(v) => set('url', v)} autoCapitalize="none" keyboardType="url" placeholder="https://" />
          <Field label={t('space.common.note')} optionalLabel={t('plans.optional')} value={form.note ?? ''} onChangeText={(v) => set('note', v)} multiline maxLength={2000} />
          <Chips
            label={t('space.wishes.duration')}
            value={form.duration_minutes ?? 0}
            onChange={(v) => set('duration_minutes', v || null)}
            options={[0, 30, 60, 120, 240].map((m) => ({ value: m, label: m ? t('plans.minutes', { count: m }) : t('space.wishes.noDuration') }))}
          />
          <Chips
            label={t('space.wishes.formatLabel')}
            value={form.format ?? 'any'}
            onChange={(v) => set('format', v)}
            options={[
              { value: 'any', label: t('space.wishes.formatAny') },
              { value: 'remote', label: t('plans.remote') },
              { value: 'in_person', label: t('plans.inPerson') },
            ]}
          />
          <Chips
            label={t('space.wishes.cost')}
            value={form.cost_level ?? -1}
            onChange={(v) => set('cost_level', v < 0 ? null : v)}
            options={[-1, 0, 1, 2, 3].map((c) => ({ value: c, label: t(`space.wishes.costs.${c < 0 ? 'none' : c}`) }))}
          />
          <ErrorNotice msg={list.msg} />
          <Button label={t('common.save')} onPress={save} loading={list.busy} disabled={!form.title.trim()} />
          <Button label={t('common.cancel')} variant="text" onPress={() => { setForm(null); setEditing(null); }} />
        </Card>
      ) : (
        <ErrorNotice msg={list.msg} />
      )}

      {items.length === 0 && view !== 'quick' ? <EmptyState icon="sparkles" tint="lilac" sticker="falta_pouco" text={t('space.wishes.empty')} /> : null}

      <Section title={view === 'quick' && items.length ? t('space.wishes.ideasFound', { count: items.length }) : ''}>
        {items.map((w) => (
          <View key={w.id} style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.divider, backgroundColor: w.state === 'done' ? colors.cream : colors.surface, padding: space.sm + 4, gap: space.sm }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: openId === w.id }} onPress={() => setOpenId(openId === w.id ? null : w.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={{ width: 76, height: 76, borderRadius: radius.sm, backgroundColor: colors.tint[KIND_TINT[w.kind]].bg, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={KIND_ICON[w.kind]} size={32} color={colors.tint[KIND_TINT[w.kind]].fg} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={type.label} numberOfLines={2}>{w.title}</Text>
                <Text style={type.caption}>
                  {[
                    t(`space.wishes.kinds.${w.kind}`),
                    w.visibility === 'private' ? null : w.mine ? null : t('space.common.byName', { name: active.partner.display_name }),
                    w.state !== 'idea' ? t(`space.wishes.states.${w.state}`) : null,
                    w.duration_minutes ? t('plans.minutes', { count: w.duration_minutes }) : null,
                  ].filter(Boolean).join(' · ')}
                </Text>
                {w.partner_interest ? (
                  <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.blush, borderRadius: radius.pill, paddingHorizontal: space.sm + 2, paddingVertical: 4 }}>
                    <Icon name="heart" size={14} color={colors.primary} />
                    <Text style={[type.caption, { fontSize: 13, lineHeight: 16, color: colors.primaryText }]}>{t('space.wishes.partnerAlso', { name: active.partner.display_name })}</Text>
                  </View>
                ) : null}
              </View>
              <Icon name="chevron" size={20} color={colors.text} />
            </Pressable>
            {openId !== w.id ? null : (<>
            {w.note ? <Text style={type.body}>{w.note}</Text> : null}
            {w.plans.length ? <Text style={type.caption}>{t('space.wishes.plannedCount', { count: w.plans.length })}</Text> : null}
            {/* Uma ação principal por cartão (benchmark: botões lado a lado causam toques errados). */}
            {w.visibility === 'shared' && w.state !== 'done' ? (
              <Button
                label={t('space.wishes.proposePlan')}
                onPress={() => router.push({ pathname: '/plan/new', params: { wishId: w.id, activity: w.title } })}
              />
            ) : null}
            <Row>
              {w.visibility === 'shared' ? (
                <SmallButton
                  label={w.my_interest ? t('space.wishes.interested') : t('space.wishes.interest')}
                  tone={w.my_interest ? 'primary' : 'muted'}
                  onPress={() => list.run(() => spaceApi.setWishInterest(w.id, !w.my_interest))}
                />
              ) : null}
              {w.url ? <SmallButton label={t('space.common.openLink')} tone="muted" onPress={() => Linking.openURL(w.url!)} /> : null}
              {!w.mine ? (
                <SmallButton
                  label={t('space.wishes.prepareGift')}
                  tone="muted"
                  onPress={() =>
                    list.run(() => spaceApi.saveGift(Crypto.randomUUID(), null, w.title, null, w.id, 'preparing'), () => router.push('/space/gifts'))
                  }
                />
              ) : null}
            </Row>
            {w.mine ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: space.xs }}>
                <TextAction label={t('space.common.edit')} onPress={() => { setEditing(w); setForm({ ...w }); }} />
                {w.state !== 'done' ? <TextAction label={t('space.wishes.markDone')} onPress={() => list.run(() => spaceApi.setWishState(w.id, 'done'))} /> : null}
                <TextAction label={t('space.wishes.archive')} onPress={() => list.run(() => spaceApi.setWishState(w.id, 'archived'))} />
                <TextAction
                  danger
                  label={t('space.common.delete')}
                  onPress={() =>
                    confirmAction({
                      title: t('space.common.delete'), message: t('space.wishes.deleteConfirm'), cancel: t('common.cancel'), confirm: t('space.common.delete'),
                      onConfirm: () => void list.run(() => spaceApi.deleteWish(w.id)),
                    })
                  }
                />
              </View>
            ) : null}
            </>)}
          </View>
        ))}
      </Section>
      {view === 'quick' ? (
        <Section title={t('space.wishes.ready.title')}>
          <Text style={type.caption}>{t('space.wishes.ready.hint')}</Text>
          {matchIdeas(fmt, minutes).map((idea) => {
            const title = currentLocale() === 'pt-BR' ? idea.pt : idea.en;
            const saved = (list.data ?? []).some((w) => w.title === title && w.state !== 'deleted' && w.state !== 'archived');
            return (
              <View key={idea.id} style={{ borderRadius: radius.md, backgroundColor: colors.blush, padding: space.sm + 4, gap: space.sm }}>
                <Text style={type.label}>{title}</Text>
                <Text style={type.caption}>
                  {[t('plans.minutes', { count: idea.minutes }), t(`space.wishes.costs.${idea.cost}`)].join(' · ')}
                </Text>
                <Row>
                  <SmallButton
                    label={saved ? t('space.wishes.ready.saved') : t('space.wishes.ready.save')}
                    tone={saved ? 'muted' : 'primary'}
                    disabled={saved || list.busy}
                    onPress={() =>
                      list.run(() =>
                        spaceApi.saveWish(Crypto.randomUUID(), null, {
                          visibility: 'shared', kind: 'experience', title, for_whom: 'us',
                          duration_minutes: idea.minutes, format: idea.format, cost_level: idea.cost,
                        }),
                      )
                    }
                  />
                  <SmallButton
                    label={t('space.wishes.proposePlan')}
                    tone="muted"
                    onPress={() => router.push({ pathname: '/plan/new', params: { activity: title } })}
                  />
                </Row>
              </View>
            );
          })}
        </Section>
      ) : null}
      {view !== 'quick' && !form ? (
        <Button label={t('space.wishes.new')} icon={<Icon name="plus" size={22} color={colors.onPrimary} />} onPress={() => setForm({ ...emptyForm(), visibility: view === 'mine' ? 'private' : 'shared' })} />
      ) : null}
      <Text style={[type.caption, { marginTop: space.sm }]}>{t('space.wishes.footer')}</Text>
    </Screen>
  );
}
