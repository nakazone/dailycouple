// Desejos (seção 8): lista de ideias, presentes, lugares e metas. Privado nunca aparece ao par.
// "Tenho interesse" não é aceite de plano; "Propor plano" abre o fluxo normal de plano.
import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text } from 'react-native';
import { Card, Chips, ErrorNotice, Header, Row, Section, SmallButton, useLoader, EmptyState } from '../../components/space/kit';
import { Button, Field, Screen, Segmented } from '../../components/ui';
import { confirmAction } from '../../lib/confirm';
import { spaceApi, type Visibility, type Wish, type WishInput, type WishKind } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { space, type } from '../../theme';

const KINDS: WishKind[] = ['experience', 'place', 'trip', 'gift', 'goal', 'personal'];

function emptyForm(): WishInput {
  return { visibility: 'shared', kind: 'experience', title: '', note: '', url: '', for_whom: 'us', duration_minutes: null, format: 'any', cost_level: null };
}

export default function Wishes() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const [view, setView] = useState<'all' | 'quick'>('all');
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

  const items = view === 'quick' ? ideas ?? [] : list.data ?? [];

  return (
    <Screen>
      <Header title={t('space.wishes.title')} subtitle={t('space.wishes.subtitle')} />
      <Segmented
        label=""
        value={view}
        onChange={(v) => {
          setView(v);
          if (v === 'quick') void findIdeas();
        }}
        options={[
          { value: 'all', label: t('space.wishes.all') },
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

      {view === 'all' && !form ? <Button label={t('space.wishes.new')} onPress={() => setForm(emptyForm())} /> : null}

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

      {items.length === 0 ? <EmptyState icon="sparkles" tint="lilac" text={view === 'quick' ? t('space.wishes.noIdeas') : t('space.wishes.empty')} /> : null}

      <Section title={view === 'quick' ? t('space.wishes.ideasFound', { count: items.length }) : ''}>
        {items.map((w) => (
          <Card key={w.id} tone={w.state === 'done' ? 'beige' : 'white'}>
            <Text style={type.label}>{w.title}</Text>
            <Text style={type.caption}>
              {[
                t(`space.wishes.kinds.${w.kind}`),
                w.visibility === 'private' ? t('space.common.private') : w.mine ? t('space.common.byYou') : t('space.common.byName', { name: active.partner.display_name }),
                t(`space.wishes.states.${w.state}`),
                w.duration_minutes ? t('plans.minutes', { count: w.duration_minutes }) : null,
              ].filter(Boolean).join(' · ')}
            </Text>
            {w.note ? <Text style={type.body}>{w.note}</Text> : null}
            {w.partner_interest ? <Text style={type.caption}>{t('space.wishes.partnerInterested', { name: active.partner.display_name })}</Text> : null}
            {w.plans.length ? <Text style={type.caption}>{t('space.wishes.plannedCount', { count: w.plans.length })}</Text> : null}
            <Row>
              {w.url ? <SmallButton label={t('space.common.openLink')} tone="muted" onPress={() => Linking.openURL(w.url!)} /> : null}
              {w.visibility === 'shared' ? (
                <SmallButton
                  label={w.my_interest ? t('space.wishes.interested') : t('space.wishes.interest')}
                  tone={w.my_interest ? 'primary' : 'muted'}
                  onPress={() => list.run(() => spaceApi.setWishInterest(w.id, !w.my_interest))}
                />
              ) : null}
              {w.visibility === 'shared' && w.state !== 'done' ? (
                <SmallButton
                  label={t('space.wishes.proposePlan')}
                  onPress={() => router.push({ pathname: '/plan/new', params: { wishId: w.id, activity: w.title } })}
                />
              ) : null}
              {!w.mine ? (
                <SmallButton
                  label={t('space.wishes.prepareGift')}
                  tone="muted"
                  onPress={() =>
                    list.run(() => spaceApi.saveGift(Crypto.randomUUID(), null, w.title, null, w.id, 'preparing'), () => router.push('/space/gifts'))
                  }
                />
              ) : null}
              {w.mine ? (
                <>
                  <SmallButton label={t('space.common.edit')} tone="muted" onPress={() => { setEditing(w); setForm({ ...w }); }} />
                  {w.state !== 'done' ? (
                    <SmallButton label={t('space.wishes.markDone')} tone="muted" onPress={() => list.run(() => spaceApi.setWishState(w.id, 'done'))} />
                  ) : null}
                  <SmallButton label={t('space.wishes.archive')} tone="muted" onPress={() => list.run(() => spaceApi.setWishState(w.id, 'archived'))} />
                  <SmallButton
                    label={t('space.common.delete')}
                    tone="muted"
                    onPress={() =>
                      confirmAction({
                        title: t('space.common.delete'), message: t('space.wishes.deleteConfirm'), cancel: t('common.cancel'), confirm: t('space.common.delete'),
                        onConfirm: () => void list.run(() => spaceApi.deleteWish(w.id)),
                      })
                    }
                  />
                </>
              ) : null}
            </Row>
          </Card>
        ))}
      </Section>
      <Text style={[type.caption, { marginTop: space.sm }]}>{t('space.wishes.footer')}</Text>
    </Screen>
  );
}
