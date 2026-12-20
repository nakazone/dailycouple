// Tarefas e rituais (seção 9). Atribuir ao par é um convite: só vale depois do aceite.
// Concluir é por ocorrência; na regra "juntos" a ocorrência fecha só com os dois.
import * as Crypto from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { DateTimeField } from '../../components/DateTimeField';
import { Icon } from '../../components/Icon';
import { Card, Chips, ErrorNotice, Header, Row, Section, SmallButton, TextAction, Toggle, useLoader, EmptyState } from '../../components/space/kit';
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
  const [filter, setFilter] = useState<'today' | 'next' | 'done'>('today');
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

  const today = localDay();
  const items = (list.data ?? [])
    .filter((a) => a.kind === kind && a.state !== 'cancelled')
    .filter((a) =>
      filter === 'done' ? a.state === 'done'
        : a.state === 'done' ? false
        : kind === 'ritual' ? (filter === 'today') === a.occurrences.some((o) => o.starts_on === today) || (filter === 'today' && a.paused)
        : filter === 'next' ? !!a.due_date && a.due_date > today
        : !a.due_date || a.due_date <= today,
    );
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

      {!form ? (
        <Segmented
          hideLabel
          label={t('space.actions.filterLabel')}
          value={filter}
          onChange={setFilter}
          options={(['today', 'next', 'done'] as const).map((f) => ({ value: f, label: t(`space.actions.filters.${f}`) }))}
        />
      ) : null}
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

      {!form && items.length === 0 ? (
        <EmptyState icon="checks" tint="mint" text={filter === 'today' ? t(kind === 'task' ? 'space.actions.emptyTasks' : 'space.actions.emptyRituals') : t(`space.actions.emptyFilter.${filter}`)} />
      ) : null}
      {!form ? items.map((a) => (
        <ActionCard key={a.id} a={a} open={open === a.id} onToggle={() => setOpen(open === a.id ? null : a.id)} run={list.run} partner={partner} weekdayNames={weekdayNames} />
      )) : null}
      {!form ? (
        <Button
          label={kind === 'task' ? t('space.actions.newTask') : t('space.actions.newRitual')}
          icon={<Icon name="plus" size={22} color={colors.onPrimary} />}
          onPress={startForm}
        />
      ) : null}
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
  const today = localDay();
  const [item, setItem] = useState('');
  const [note, setNote] = useState('');
  const [noteKind, setNoteKind] = useState<'note' | 'blocker' | 'help'>('note');
  const me = a.participants.find((p) => p.me);
  const other = a.participants.find((p) => !p.me);
  const invited = me?.response === 'invited';
  const occs = a.kind === 'task' ? a.occurrences.slice(-1) : a.occurrences.filter((o) => o.starts_on <= today).slice(-7);

  const who = !other ? (me ? t('space.actions.whoOpts.me') : t('space.actions.whoOpts.partner', { name: partner }))
    : me ? t('space.actions.whoOpts.both') : t('space.actions.whoOpts.partner', { name: partner });

  const primary = a.kind === 'task' ? a.occurrences.at(-1) : a.occurrences.find((o) => o.starts_on === today);
  const canCheck = !!me && !invited && a.state === 'active' && !a.paused && !!primary && primary.state !== 'skipped' && primary.state !== 'cancelled';
  const checked = a.state === 'done' || !!primary?.my_done;
  const sub = [
    a.visibility === 'private' ? t('space.common.private') : who,
    other && other.response !== 'accepted' ? t(`space.actions.partnerResponse.${other.response}`, { name: partner }) : null,
    a.rule === 'joint' ? t('space.actions.rules.joint') : null,
    a.kind === 'ritual' ? (a.freq === 'weekly' ? (a.weekdays ?? []).map((d) => weekdayNames[d]).join(' ') : t('space.actions.freqs.daily')) : null,
    a.due_date ? t('space.actions.dueOn', { date: fmtDay(a.due_date, i18n.language) }) : null,
    a.paused ? t('space.actions.paused') : null,
    a.rule === 'joint' && primary?.partner_done ? t('space.actions.partnerDid', { name: partner }) : null,
    a.rule === 'joint' && primary?.my_done && !primary.partner_done ? t('space.actions.waitingPartner', { name: partner }) : null,
  ].filter(Boolean).join(' · ');

  return (
    <View style={{ borderRadius: radius.md, padding: space.md, gap: space.sm, backgroundColor: checked ? colors.blush : colors.surface, borderWidth: checked ? 0 : 1, borderColor: colors.divider }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        {canCheck ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: primary!.my_done }} aria-checked={primary!.my_done}
            accessibilityLabel={a.title}
            hitSlop={8}
            onPress={() => run(() => spaceApi.setCompletion(primary!.id, primary!.revision, !primary!.my_done))}
          >
            <Icon name={primary!.my_done ? 'boxChecked' : 'box'} size={32} color={primary!.my_done ? colors.primary : colors.text} strokeWidth={1.6} />
          </Pressable>
        ) : (
          <Icon name={checked ? 'boxChecked' : a.kind === 'ritual' ? 'sunrise' : 'checks'} size={30} color={checked ? colors.primary : colors.textMuted} strokeWidth={1.6} />
        )}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onToggle} style={{ flex: 1, gap: 2 }}>
          <Text style={type.label}>{a.title}</Text>
          <Text style={type.caption}>{sub}</Text>
        </Pressable>
        {me && !invited && a.visibility === 'shared' && a.state === 'active' && other ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setNoteKind('help');
              if (!open) onToggle();
            }}
            style={{ borderWidth: 1, borderColor: colors.pink, borderRadius: radius.pill, paddingHorizontal: space.sm + 4, minHeight: 36, justifyContent: 'center' }}
          >
            <Text style={[type.caption, { color: colors.primaryText, fontSize: 13 }]}>{t('space.actions.askHelp')}</Text>
          </Pressable>
        ) : null}
      </View>

      {invited ? (
        <View style={{ gap: space.xs }}>
          <Button label={t('space.actions.accept')} onPress={() => run(() => spaceApi.respondParticipation(a.id, me!.revision, true))} />
          <View style={{ alignItems: 'center' }}>
            <TextAction label={t('space.actions.decline')} onPress={() => run(() => spaceApi.respondParticipation(a.id, me!.revision, false))} />
          </View>
        </View>
      ) : null}

      {open && a.kind === 'ritual' && me && !invited && a.state === 'active' && !a.paused ? (
        <View style={{ gap: space.xs }}>
          {occs.map((o) => (
            <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: o.my_done, disabled: o.state === 'skipped' }} aria-checked={o.my_done}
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
                {i.mine ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${t('space.common.delete')}: ${i.body}`} onPress={() => run(() => spaceApi.setActionItem(i.id, null, true))} hitSlop={4} style={{ width: 44, height: 44, marginLeft: space.md, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="close" size={16} color={colors.textMuted} />
                  </Pressable>
                ) : null}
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
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: space.xs }}>
              {a.kind === 'ritual' ? (
                <TextAction label={a.paused ? t('space.actions.resume') : t('space.actions.pause')} onPress={() => run(() => spaceApi.pauseRitual(a.id, !a.paused))} />
              ) : null}
              <TextAction
                danger
                label={t('space.actions.cancel')}
                onPress={() =>
                  confirmAction({
                    title: t('space.actions.cancel'), message: t('space.actions.cancelConfirm'), cancel: t('common.cancel'), confirm: t('space.actions.cancel'),
                    onConfirm: () => void run(() => spaceApi.cancelAction(a.id)),
                  })
                }
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
