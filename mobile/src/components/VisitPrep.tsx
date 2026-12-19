// Preparação da visita (seção 14.4; referência 03 · Reencontro): chegada, hospedagem e quem busca
// viram uma lista de preparativos (marcada quando há uma nota daquele tipo), mais links e notas.
import * as Crypto from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';
import { errorText } from '../lib/errorText';
import { spaceApi, type VisitNote } from '../lib/space';
import { colors, radius, space, type } from '../theme';
import { Icon } from './Icon';
import { Card, Chips, ErrorNotice, Row, SmallButton } from './space/kit';
import { Button, Field } from './ui';

const KINDS: VisitNote['kind'][] = ['arrival', 'pickup', 'stay', 'link', 'note'];

export function VisitPrep({ planId, partnerName }: { planId: string; partnerName: string }) {
  const { t } = useTranslation();
  const [notes, setNotes] = useState<VisitNote[]>([]);
  const [kind, setKind] = useState<VisitNote['kind']>('arrival');
  const [body, setBody] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const load = useCallback(async () => {
    try {
      setNotes(await spaceApi.listVisitNotes(planId));
    } catch (e) {
      setMsg(errorText(t, e));
    }
  }, [planId, t]);
  useFocusEffect(useCallback(() => void load(), [load]));

  async function add() {
    setMsg(null);
    try {
      setNotes(await spaceApi.addVisitNote(Crypto.randomUUID(), planId, kind, body.trim()));
      setBody('');
    } catch (e) {
      setMsg(errorText(t, e));
    }
  }

  const has = (k: VisitNote['kind']) => notes.some((n) => n.kind === k);
  const steps: VisitNote['kind'][] = ['arrival', 'stay', 'pickup'];
  const start = (k: VisitNote['kind']) => {
    setKind(k);
    setOpen(true);
  };

  return (
    <View style={{ gap: space.md }}>
      <Text accessibilityRole="header" style={type.heading}>{t('space.visit.checklist')}</Text>
      <View style={{ borderWidth: 1, borderColor: colors.divider, borderRadius: radius.md, paddingHorizontal: space.md, backgroundColor: colors.surface }}>
        {steps.map((k, i) => {
          const done = has(k);
          return (
            <Pressable
              key={k}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: done }} aria-checked={done}
              onPress={() => start(k)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, borderTopWidth: i ? 1 : 0, borderColor: colors.divider }}
            >
              <Icon name={done ? 'boxChecked' : 'box'} size={26} color={done ? colors.primary : colors.textMuted} />
              <View style={{ flex: 1 }}>
                <Text style={type.body}>{t(`space.visit.steps.${k}`)}</Text>
                {done ? <Text style={type.caption} numberOfLines={1}>{notes.filter((n) => n.kind === k).map((n) => n.body).join(' · ')}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      {notes.filter((n) => !steps.includes(n.kind)).map((n) => (
        <Row key={n.id}>
          <Text style={[type.body, { flex: 1 }]}>
            <Text style={type.caption}>{t(`space.visit.kinds.${n.kind}`)} · {n.mine ? t('space.common.you') : partnerName}  </Text>
            {n.body}
          </Text>
          {n.mine ? <SmallButton label="✕" tone="muted" onPress={async () => { await spaceApi.deleteVisitNote(n.id); void load(); }} /> : null}
        </Row>
      ))}

      {open ? (
        <Card tone="beige">
          {notes.filter((n) => steps.includes(n.kind)).map((n) => (
            <Row key={n.id}>
              <Text style={[type.body, { flex: 1 }]}>
                <Text style={type.caption}>{t(`space.visit.kinds.${n.kind}`)} · {n.mine ? t('space.common.you') : partnerName}  </Text>
                {n.body}
              </Text>
              {n.mine ? <SmallButton label="✕" tone="muted" onPress={async () => { await spaceApi.deleteVisitNote(n.id); void load(); }} /> : null}
            </Row>
          ))}
          <Chips value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: t(`space.visit.kinds.${k}`) }))} />
          <Field
            label={t('space.visit.detail')}
            placeholder={t(`space.visit.placeholders.${kind}`)}
            value={body}
            onChangeText={setBody}
            maxLength={500}
            autoCapitalize={kind === 'link' ? 'none' : 'sentences'}
          />
          <ErrorNotice msg={msg} />
          <SmallButton label={t('space.actions.add')} disabled={!body.trim()} onPress={add} />
        </Card>
      ) : (
        <Button label={t('space.visit.prepare')} icon={<Icon name="plane" size={22} color={colors.onPrimary} />} onPress={() => setOpen(true)} />
      )}
    </View>
  );
}
