// S11 - Novo plano (e "propor outro horário" num plano existente, com ?planId=; a partir de um desejo, com ?wishId=).
// A pessoa informa um horário de origem; o app mostra a conversão para a outra pessoa.
import * as Crypto from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Switch, Text, View } from 'react-native';
import { DateTimeField } from '../../components/DateTimeField';
import { Button, Field, Notice, Screen, Segmented } from '../../components/ui';
import { currentLocale } from '../../i18n';
import { api, ApiError, type PlanArgs } from '../../lib/api';
import { DATE_IDEAS, type DateIdea } from '../../lib/dateIdeas';
import { DURATIONS, formatDate, wallFields, type Plan, type PlanKind } from '../../lib/plans';
import { formatTime, isValidIanaZone, resolveWallTime } from '../../lib/time';
import { useActiveSpace } from '../../state/session';
import { colors, font, radius, space, touch, type } from '../../theme';
import { errorText } from '../../lib/errorText';
import { spaceApi } from '../../lib/space';

function tomorrowAt(h: number) {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(h, 0, 0, 0);
  return d;
}

export default function NewPlan() {
  const { t } = useTranslation();
  const { planId, wishId, activity: wishActivity } = useLocalSearchParams<{ planId?: string; wishId?: string; activity?: string }>();
  const active = useActiveSpace();
  const [planIdForCreate] = useState(() => Crypto.randomUUID()); // retry não duplica
  const [base, setBase] = useState<Plan | null>(null);
  const [kind, setKind] = useState<PlanKind>('remote');
  const [activity, setActivity] = useState(wishActivity ?? '');
  const [date, setDate] = useState(() => tomorrowAt(0));
  const [time, setTime] = useState(() => tomorrowAt(19));
  const [dateOnly, setDateOnly] = useState(false);
  const [zone, setZone] = useState(active?.me.time_zone ?? '');
  const [duration, setDuration] = useState(60);
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [occurrence, setOccurrence] = useState<'earlier' | 'later' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Abrindo a tela direto pelo link, o perfil chega depois: preenche o fuso quando ele vier.
  useEffect(() => {
    if (!zone && active?.me.time_zone) setZone(active.me.time_zone);
  }, [zone, active?.me.time_zone]);

  // Propor outro horário: começa da versão mais recente do plano.
  useEffect(() => {
    if (!planId) return;
    api.listPlans().then((all) => {
      const p = all.find((x) => x.id === planId);
      if (!p) return;
      setBase(p);
      const r = p.pending ?? p.confirmed ?? p.latest;
      setKind(r.kind);
      setActivity(r.activity);
      setLink(r.link ?? '');
      setNote(r.note ?? '');
      if (r.duration_minutes) setDuration(r.duration_minutes);
      if (r.local_date) {
        setDateOnly(true);
        const [y, m, d] = r.local_date.split('-').map(Number);
        setDate(new Date(y, m - 1, d));
        setZone(r.ref_zone ?? zone);
      } else if (r.origin_zone) setZone(r.origin_zone);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId]);

  const timed = !(kind === 'in_person' && dateOnly);
  const fields = wallFields(date, timed ? time : null);
  const resolution = useMemo(() => {
    if (!timed || !isValidIanaZone(zone)) return null;
    const [y, m, d] = fields.p_local_date.split('-').map(Number);
    const [hh, mm] = fields.p_local_time!.split(':').map(Number);
    return resolveWallTime({ year: y, month: m, day: d, hour: hh, minute: mm }, zone);
  }, [timed, zone, fields.p_local_date, fields.p_local_time]);

  if (!active) return null;
  const partner = active.partner;
  const locale = currentLocale();
  const instant =
    resolution?.kind === 'ok'
      ? resolution.instant
      : resolution?.kind === 'ambiguous' && occurrence
        ? resolution[occurrence]
        : null;

  async function send() {
    setMsg(null);
    if (!activity.trim()) return setMsg(t('plans.status.invalid_activity'));
    if (!isValidIanaZone(zone)) return setMsg(t('plans.status.invalid_time_zone'));
    const args: PlanArgs = {
      p_kind: kind,
      p_activity: activity,
      p_local_date: fields.p_local_date,
      p_local_time: timed ? fields.p_local_time : null,
      p_zone: zone,
      p_duration_minutes: timed ? duration : null,
      p_link: kind === 'remote' && link.trim() ? link.trim() : null,
      p_note: note.trim() || null,
      p_occurrence: occurrence,
    };
    setBusy(true);
    try {
      const r = base
        ? await api.proposeChange({ ...args, p_plan_id: base.id, p_base_version: base.version })
        : wishId
          ? await spaceApi.proposePlanFromWish(wishId, planIdForCreate, args)
          : await api.proposePlan({ ...args, p_id: planIdForCreate, p_space_id: active!.spaceId });
      if (r.status === 'ok' && r.plan) {
        router.replace({ pathname: '/plan/[id]', params: { id: r.plan.id } });
      } else if (r.status === 'nonexistent') setMsg(t('plans.nonexistent'));
      else if (r.status === 'ambiguous') setMsg(t('plans.ambiguous'));
      else {
        if (r.status === 'conflict' && r.plan) setBase(r.plan); // mantém o que foi digitado
        setMsg(t(`plans.status.${r.status}`, t('common.genericError')));
      }
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Button label={t('common.back')} variant="text" onPress={() => router.back()} />
        <Text accessibilityRole="header" style={type.title}>{base ? t('plans.changeTitle') : t('plans.new')}</Text>
      </View>

      <Segmented
        label=""
        value={kind}
        onChange={(k) => {
          setKind(k);
          if (k === 'remote') setDateOnly(false);
        }}
        options={[
          { value: 'remote', label: t('plans.remote') },
          { value: 'in_person', label: t('plans.inPerson') },
        ]}
      />
      <Field label={t('plans.activityLabel')} placeholder={t('plans.activityPlaceholder')} value={activity} onChangeText={setActivity} maxLength={120} />
      {planId ? null : (
        <IdeaChips
          kind={kind}
          onPick={(idea) => {
            setActivity(currentLocale() === 'en-US' ? idea.en : idea.pt);
            if (kind === 'remote' && (DURATIONS as readonly number[]).includes(idea.minutes)) setDuration(idea.minutes);
          }}
        />
      )}
      <DateTimeField label={t('plans.dateLabel')} mode="date" value={date} onChange={setDate} minimumDate={new Date()} is24Hour={active.me.hour_cycle === 'h23'} />

      {kind === 'in_person' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: touch }}>
          <Text style={[type.body, { flex: 1 }]}>{t('plans.dateOnly')}</Text>
          <Switch accessibilityLabel={t('plans.dateOnly')} value={dateOnly} onValueChange={setDateOnly} trackColor={{ true: colors.primary }} />
        </View>
      ) : null}

      {timed ? (
        <DateTimeField
          label={t('plans.timeLabel')}
          mode="time"
          value={time}
          onChange={(d) => {
            setTime(d);
            setOccurrence(null);
          }}
          is24Hour={active.me.hour_cycle === 'h23'}
        />
      ) : null}
      {/* E0: trocar por seletor pesquisável de fusos IANA. */}
      <Field
        label={timed ? t('plans.zoneLabel') : t('plans.refZoneLabel')}
        value={zone}
        onChangeText={setZone}
        autoCapitalize="none"
        error={zone && !isValidIanaZone(zone) ? t('plans.status.invalid_time_zone') : null}
      />

      {resolution?.kind === 'nonexistent' ? <Notice tone="danger">{t('plans.nonexistent')}</Notice> : null}
      {resolution?.kind === 'ambiguous' ? (
        <Notice>
          <View style={{ gap: space.sm }}>
            <Text style={type.body}>{t('plans.ambiguous')}</Text>
            <Segmented
              label=""
              value={occurrence ?? ('' as 'earlier')}
              onChange={setOccurrence}
              options={[
                { value: 'earlier', label: `${t('plans.earlier')} (${formatTime(resolution.earlier, zone, locale, active.me.hour_cycle)} ${new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: 'short' }).formatToParts(resolution.earlier).find((x) => x.type === 'timeZoneName')?.value ?? ''})` },
                { value: 'later', label: `${t('plans.later')} (${formatTime(resolution.later, zone, locale, active.me.hour_cycle)} ${new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: 'short' }).formatToParts(resolution.later).find((x) => x.type === 'timeZoneName')?.value ?? ''})` },
              ]}
            />
          </View>
        </Notice>
      ) : null}

      {instant ? (
        <View accessible style={{ backgroundColor: colors.beige, borderRadius: radius.md, padding: space.md, gap: space.xs }}>
          <Text style={type.label}>{t('plans.forPartner', { name: partner.display_name })}</Text>
          <Text style={type.body}>
            {formatTime(instant, partner.time_zone, locale, active.me.hour_cycle)} · {formatDate(instant, partner.time_zone, locale)}
            {partner.city_label ? ` · ${partner.city_label}` : ''}
          </Text>
          <Text style={type.caption}>{t('plans.sameMoment')}</Text>
        </View>
      ) : null}

      {timed ? (
        <View style={{ gap: space.sm }}>
          <Text style={type.label}>{t('plans.durationLabel')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {DURATIONS.map((d) => (
              <Pressable
                key={d}
                accessibilityRole="radio"
                accessibilityState={{ selected: d === duration, checked: d === duration }} aria-checked={d === duration}
                onPress={() => setDuration(d)}
                style={{ minHeight: touch, minWidth: 64, paddingHorizontal: space.md, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: d === duration ? colors.blush : colors.beige }}
              >
                <Text style={[type.label, d === duration && { color: colors.primaryText }]}>{t('plans.minutes', { count: d })}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {kind === 'remote' ? (
        <Field label={t('plans.linkLabel')} optionalLabel={t('plans.optional')} value={link} onChangeText={setLink} autoCapitalize="none" keyboardType="url" placeholder="https://" />
      ) : null}
      <Field label={t('plans.noteLabel')} optionalLabel={t('plans.optional')} value={note} onChangeText={setNote} multiline maxLength={500} />

      {msg ? <Notice tone="danger">{msg}</Notice> : null}
      <Button
        label={base ? t('plans.sendChange') : t('plans.send')}
        onPress={send}
        loading={busy}
        disabled={timed && !instant}
      />
      <Text style={[type.caption, { textAlign: 'center' }]}>{t('plans.sendHint', { name: partner.display_name })}</Text>
    </Screen>
  );
}

/** Ideias prontas ao propor (benchmark: Lovewick); filtra por à distância ou no reencontro. */
function IdeaChips({ kind, onPick }: { kind: PlanKind; onPick: (i: DateIdea) => void }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const all = DATE_IDEAS.filter((i) => i.format === (kind === 'remote' ? 'remote' : 'in_person'));
  const per = 4;
  const pages = Math.max(1, Math.ceil(all.length / per));
  const shown = all.slice((page % pages) * per, (page % pages) * per + per);
  const en = currentLocale() === 'en-US';
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={type.overline}>{kind === 'remote' ? t('plans.ideas.remote') : t('plans.ideas.inPerson')}</Text>
        <Pressable accessibilityRole="button" onPress={() => setPage(page + 1)} hitSlop={8} style={{ minHeight: 40, justifyContent: 'center' }}>
          <Text style={[type.label, { color: colors.primaryText }]}>{t('plans.ideas.more')}</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {shown.map((i) => (
          <Pressable
            key={i.id}
            accessibilityRole="button"
            accessibilityHint={t('plans.ideas.hint')}
            onPress={() => onPick(i)}
            style={({ pressed }) => ({ maxWidth: '100%', paddingHorizontal: space.md, paddingVertical: space.sm, minHeight: 40, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: pressed ? colors.blushStrong : colors.blush })}
          >
            <Text style={{ fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: colors.text }}>{en ? i.en : i.pt}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
