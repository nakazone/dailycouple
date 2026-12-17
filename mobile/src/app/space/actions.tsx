// Tarefas e rituais (seção 9). Atribuir ao par é um convite: só vale depois do aceite.
// Concluir é por ocorrência; na regra "juntos" a ocorrência fecha só com os dois.
import * as Crypto from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { DateTimeField } from '../../components/DateTimeField';
import { Card, Chips, ErrorNotice, Header, Row, Section, SmallButton, Toggle, useLoader, EmptyState } from '../../components/space/kit';
import { Button, Field, Screen, Segmented } from '../../components/ui';
import { confirmAction } from '../../lib/confirm';
import { fmtDay, localDay, spaceApi, type Action, type ActionInput, type Visibility } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, touch, type } from '../../theme';

type Kind = 'task' | 'ritual';

export default function Actions() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const params = useLocalSearchParams<{ kind?: Kind; challengeId?: string; challengeTitle?: string }>();
  const [kind, setKind] = useState<Kind>(params.kind === 'ritual' ? 'ritual' : 'task');
  const list = useLoader(() => spaceApi.listActions(null));
  const [form, setForm] = useState<ActionInput | null>(null);
  const [hasDue, setHasDue] = useState(false);
  const [due, setDue] = useState(() => new Date());
  const [newId, setNewId] = useState(() => Crypto.randomUUID());
  const [open, setOpen] = useState<string | null>(null);
  if (!active) return null;
  const partner = active.partner.display_name;

  const set = <K extends keyof ActionInput>(k: K, v: ActionInput[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const startForm = () => {
    setHasDue(false);
    setForm({
      visibility: 'shared', kind, title: '', note: '', rule: 'individual', who: 'me',
      freq: kind === 'ritual' ? 'daily' : null, weekdays: [], starts_on: localDay(),
      context_type: params.challengeId ? 'challenge' : null, context_id: params.challengeId ?? null,
    });
  };

  function save() {
    if (!form) return;
    const input: ActionInput = {
      ...form,
      kind,
      title: form.title.trim(),
      note: form.note?.trim() || null,
      who: form.visibility === 'private' ? 'me' : form.who,
      rule: form.who === 'both' ? form.rule : 'individual',
      due_date: kind === 'task' && hasDue ? localDay(due) : null,
      weekdays: form.freq === 'weekly' ? form.weekdays : null,
    };
    void list.run(() => spaceApi.saveAction(newId, null, input), () => {
      setForm(null);
      setNewId(Crypto.randomUUID());
    });
  }

  const items = (list.data ?? []).filter((a) => a.kind === kind && a.state !== 'cancelled');
  const weekdayNames = t('space.actions.weekdays').split(',');

  return (
    <Screen>
      <Header title={t('space.actions.title')} subtitle={t('space.actions.subtitle')} />
      <Segmented
        label=""
        value={kind}
        onChange={(k) => {
          setKind(k);
          setForm(null);
        }}
        options={[
          { value: 'task', label: t('space.actions.tasks') },
          { value: 'ritual', label: t('space.actions.rituals') },
        ]}
      />
      {params.challengeTitle ? <Text style={type.caption}>{t('space.actions.forChallenge', { title: params.challengeTitle })}</Text> : null}

      {!form ? <Button label={kind === 'task' ? t('space.actions.newTask') : t('space.actions.newRitual')} onPress={startForm} /> : null}
      {form ? (
        <Card tone="blush">
          <Field label={t('space.actions.titleLabel')} value={form.title} onChangeText={(v) => set('title', v)} maxLength={100} />
          <Segmented<Visibility>
            label={t('space.common.visibility')}
            value={form.visibility}
            onChange={(v) => set('visibility', v)}
            options={[
              { value: 'shared', label: t('space.common.shared') },
              { value: 'private', label: t('space.common.private') },
            ]}
          />
          {form.visibility === 'shared' ? (
            <>
              <Chips
                label={t('space.actions.who')}
                value={form.who}
                onChange={(v) => set('who', v)}
                options={(['me', 'partner', 'both'] as const).map((v) => ({ value: v, label: t(`space.actions.whoOpts.${v}`, { name: partner }) }))}
              />
              {form.who !== 'me' ? <Text style={type.caption}>{t('space.actions.inviteHint', { name: partner })}</Text> : null}
              {form.who === 'both' ? (
                <Chips
                  label={t('space.actions.rule')}
                  value={form.rule}
                  onChange={(v) => set('rule', v)}
                  options={(['individual', 'joint'] as const).map((v) => ({ value: v, label: t(`space.actions.rules.${v}`) }))}
                />
              ) : null}
            </>
          ) : (
            <Text style={type.caption}>{t('space.common.privateHint')}</Text>
          )}
          {kind === 'task' ? (
            <>
              <Toggle label={t('space.actions.hasDue')} value={hasDue} onChange={setHasDue} />
              {hasDue ? <DateTimeField label={t('space.actions.due')} mode="date" value={due} onChange={setDue} minimumDate={new Date()} is24Hour /> : null}
            </>
          ) : (
            <>
              <Chips
                label={t('space.actions.freq')}
                value={form.freq ?? 'daily'}
                onChange={(v) => set('freq', v)}
                options={(['daily', 'weekly'] as const).map((v) => ({ value: v, label: t(`space.actions.freqs.${v}`) }))}
              />
              {form.freq === 'weekly' ? (
                <Chips
                  multi
                  label={t('space.actions.days')}
                  value={form.weekdays ?? []}
                  onChange={(d) => {
                    const cur = form.weekdays ?? [];
                    set('weekdays', cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort());
                  }}
                  options={weekdayNames.map((n, i) => ({ value: i, label: n }))}
                />
              ) : null}
            </>
          )}
          <Field label={t('space.common.note')} optionalLabel={t('plans.optional')} value={form.note ?? ''} onChangeText={(v) => set('note', v)} multiline maxLength={2000} />
          <ErrorNotice msg={list.msg} />
          <Button
            label={t('common.save')}
            loading={list.busy}
            onPress={save}
            disabled={!form.title.trim() || (kind === 'ritual' && form.freq === 'weekly' && !form.weekdays?.length)}
          />
          <Button label={t('common.cancel')} variant="text" onPress={() => setForm(null)} />
        </Card>
      ) : (
        <ErrorNotice msg={list.msg} />
      )}

      {items.length === 0 ? <EmptyState icon="checks" tint="mint" text={t(kind === 'task' ? 'space.actions.emptyTasks' : 'space.actions.emptyRituals')} /> : null}
      {items.map((a) => (
        <ActionCard key={a.id} a={a} open={open === a.id} onToggle={() => setOpen(open === a.id ? null : a.id)} run={list.run} partner={partner} weekdayNames={weekdayNames} />
      ))}
    </Screen>
  );
}

function ActionCard({
  a, open, onToggle, run, partner, weekdayNames,
}: {
  a: Action; open: boolean; onToggle: () => void; partner: string; weekdayNames: string[];
  run: (fn: () => Promise<unknown>, ok?: () => void) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const [item, setItem] = useState('');
  const [note, setNote] = useState('');
  const [noteKind, setNoteKind] = useState<'note' | 'blocker' | 'help'>('note');
  const me = a.participants.find((p) => p.me);
  const other = a.participants.find((p) => !p.me);
  const invited = me?.response === 'invited';
  const today = localDay();
  const occs = a.kind === 'task' ? a.occurrences.slice(-1) : a.occurrences.filter((o) => o.starts_on <= today).slice(-7);

  const who = !other ? (me ? t('space.actions.whoOpts.me') : t('space.actions.whoOpts.partner', { name: partner }))
    : me ? t('space.actions.whoOpts.both') : t('space.actions.whoOpts.partner', { name: partner });

  return (
    <Card tone={a.state === 'done' ? 'beige' : 'white'}>
      <Pressable accessibilityRole="button" onPress={onToggle} style={{ gap: space.xs }}>
        <Text style={type.label}>{a.title}</Text>
        <Text style={type.caption}>
          {[
            a.visibility === 'private' ? t('space.common.private') : who,
            a.rule === 'joint' ? t('space.actions.rules.joint') : null,
            a.kind === 'ritual' ? (a.freq === 'weekly' ? (a.weekdays ?? []).map((d) => weekdayNames[d]).join(' ') : t('space.actions.freqs.daily')) : null,
            a.due_date ? t('space.actions.dueOn', { date: fmtDay(a.due_date, i18n.language) }) : null,
            a.paused ? t('space.actions.paused') : t(`space.actions.states.${a.state}`),
          ].filter(Boolean).join(' · ')}
        </Text>
        {other && other.response !== 'accepted' ? (
          <Text style={type.caption}>{t(`space.actions.partnerResponse.${other.response}`, { name: partner })}</Text>
        ) : null}
      </Pressable>

      {invited ? (
        <Row>
          <SmallButton label={t('space.actions.accept')} onPress={() => run(() => spaceApi.respondParticipation(a.id, me!.revision, true))} />
          <SmallButton label={t('space.actions.decline')} tone="muted" onPress={() => run(() => spaceApi.respondParticipation(a.id, me!.revision, false))} />
        </Row>
      ) : null}

      {me && !invited && a.state === 'active' && !a.paused ? (
        <View style={{ gap: space.xs }}>
          {occs.map((o) => (
            <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: o.my_done, disabled: o.state === 'skipped' }}
                accessibilityLabel={a.kind === 'ritual' ? fmtDay(o.starts_on, i18n.language, true) : a.title}
                disabled={o.state === 'skipped' || o.state === 'cancelled'}
                onPress={() => run(() => spaceApi.setCompletion(o.id, o.revision, !o.my_done))}
                style={{
                  width: touch - 8, height: touch - 8, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.primary,
                  alignItems: 'center', justifyContent: 'center', backgroundColor: o.my_done ? colors.primary : colors.background,
                }}
              >
                <Text style={[type.label, { color: colors.onPrimary }]}>{o.my_done ? '✓' : ''}</Text>
              </Pressable>
              <Text style={[type.body, { flex: 1 }]}>
                {a.kind === 'ritual' ? fmtDay(o.starts_on, i18n.language, true) : t('space.actions.markDone')}
                {o.state === 'skipped' ? ` · ${t('space.actions.skipped')}` : ''}
                {a.rule === 'joint' && o.partner_done ? ` · ${t('space.actions.partnerDid', { name: partner })}` : ''}
                {a.rule === 'joint' && o.my_done && !o.partner_done ? ` · ${t('space.actions.waitingPartner', { name: partner })}` : ''}
              </Text>
              {a.kind === 'ritual' && o.state !== 'done' ? (
                <SmallButton label={o.state === 'skipped' ? t('space.actions.unskip') : t('space.actions.skip')} tone="muted" onPress={() => run(() => spaceApi.skipOccurrence(o.id, o.state !== 'skipped'))} />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {open ? (
        <View style={{ gap: space.sm }}>
          {a.note ? <Text style={type.body}>{a.note}</Text> : null}
          <Section title={t('space.actions.checklist')}>
            {a.items.map((i) => (
              <Row key={i.id}>
                <SmallButton label={`${i.done ? '✓ ' : ''}${i.body}`} tone={i.done ? 'primary' : 'muted'} onPress={() => run(() => spaceApi.setActionItem(i.id, !i.done))} />
                {i.mine ? <SmallButton label="✕" tone="muted" onPress={() => run(() => spaceApi.setActionItem(i.id, null, true))} /> : null}
              </Row>
            ))}
            <Row>
              <View style={{ flex: 1 }}>
                <Field label={t('space.actions.addItem')} value={item} onChangeText={setItem} maxLength={200} />
              </View>
            </Row>
            <SmallButton label={t('space.actions.add')} disabled={!item.trim()} onPress={() => run(() => spaceApi.addActionItem(Crypto.randomUUID(), a.id, item.trim()), () => setItem(''))} />
          </Section>
          <Section title={t('space.actions.notes')}>
            {a.notes.map((n) => (
              <Text key={n.id} style={type.body}>
                {n.mine ? t('space.common.you') : partner} · {t(`space.actions.noteKinds.${n.kind}`)}: {n.body}
              </Text>
            ))}
            <Chips value={noteKind} onChange={setNoteKind} options={(['note', 'blocker', 'help'] as const).map((k) => ({ value: k, label: t(`space.actions.noteKinds.${k}`) }))} />
            <Field label={t('space.actions.addNote')} value={note} onChangeText={setNote} maxLength={1000} />
            <SmallButton label={t('space.actions.add')} disabled={!note.trim()} onPress={() => run(() => spaceApi.addActionNote(Crypto.randomUUID(), a.id, noteKind, note.trim()), () => setNote(''))} />
          </Section>
          <Text style={type.caption}>{t('space.actions.doneCount', { count: a.done_count })}</Text>
          {a.mine ? (
            <Row>
              {a.kind === 'ritual' ? (
                <SmallButton label={a.paused ? t('space.actions.resume') : t('space.actions.pause')} tone="muted" onPress={() => run(() => spaceApi.pauseRitual(a.id, !a.paused))} />
              ) : null}
              <SmallButton
                label={t('space.actions.cancel')}
                tone="muted"
                onPress={() =>
                  confirmAction({
                    title: t('space.actions.cancel'), message: t('space.actions.cancelConfirm'), cancel: t('common.cancel'), confirm: t('space.actions.cancel'),
                    onConfirm: () => void run(() => spaceApi.cancelAction(a.id)),
                  })
                }
              />
            </Row>
          ) : null}
        </View>
      ) : (
        <SmallButton label={t('space.actions.details')} tone="muted" onPress={onToggle} />
      )}
    </Card>
  );
}
