// Preparação da visita (seção 14.4): chegada, quem busca, hospedagem, links e notas, com autoria.
import * as Crypto from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { errorText } from '../lib/errorText';
import { spaceApi, type VisitNote } from '../lib/space';
import { space, type } from '../theme';
import { Card, Chips, ErrorNotice, Row, SmallButton } from './space/kit';
import { Field } from './ui';

const KINDS: VisitNote['kind'][] = ['arrival', 'pickup', 'stay', 'link', 'note'];

export function VisitPrep({ planId, partnerName }: { planId: string; partnerName: string }) {
  const { t } = useTranslation();
  const [notes, setNotes] = useState<VisitNote[]>([]);
  const [kind, setKind] = useState<VisitNote['kind']>('arrival');
  const [body, setBody] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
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

  return (
    <Card tone="beige">
      <Text style={type.label}>{t('space.visit.title')}</Text>
      {notes.length === 0 ? <Text style={type.caption}>{t('space.visit.empty')}</Text> : null}
      {notes.map((n) => (
        <View key={n.id} style={{ gap: space.xs }}>
          <Text style={type.caption}>
            {t(`space.visit.kinds.${n.kind}`)} · {n.mine ? t('space.common.you') : partnerName}
          </Text>
          <Row>
            <Text style={[type.body, { flex: 1 }]}>{n.body}</Text>
            {n.mine ? (
              <SmallButton label="✕" tone="muted" onPress={async () => { await spaceApi.deleteVisitNote(n.id); void load(); }} />
            ) : null}
          </Row>
        </View>
      ))}
      <Chips value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: t(`space.visit.kinds.${k}`) }))} />
      <Field
        label={t('space.visit.add')}
        placeholder={t(`space.visit.placeholders.${kind}`)}
        value={body}
        onChangeText={setBody}
        maxLength={500}
        autoCapitalize={kind === 'link' ? 'none' : 'sentences'}
      />
      <ErrorNotice msg={msg} />
      <SmallButton label={t('space.actions.add')} disabled={!body.trim()} onPress={add} />
    </Card>
  );
}
