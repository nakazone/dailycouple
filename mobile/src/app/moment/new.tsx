// S08 - Novo momento; S06 - rascunho antes do vínculo (mesma tela, sem publicar).
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, Text, View } from 'react-native';
import { PlacePicker } from '../../components/PlacePicker';
import { Button, Field, Notice, Screen } from '../../components/ui';
import { pickPhoto } from '../../lib/photo';
import { graphemeCount, MOMENT_TEXT_MAX } from '../../lib/text';
import { useOutbox } from '../../state/outbox';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, type } from '../../theme';

export default function NewMoment() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const { items, currentDraft, updateDraft, publish } = useOutbox();
  const [draftId, setDraftId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraftId(currentDraft().id);
  }, [currentDraft]);

  const item = items.find((i) => i.id === draftId) ?? null;
  if (!item) return null;

  const count = graphemeCount(item.body);
  const tooLong = count > MOMENT_TEXT_MAX;
  const empty = !item.body.trim() && !item.photo;
  const sending = item.state === 'queued' || item.state === 'uploading' || item.state === 'awaiting_confirmation';

  async function choosePhoto() {
    const r = await pickPhoto();
    if (r.kind === 'ok') updateDraft(item!.id, { photoUri: r.uri, photoGps: r.gps });
    else if (r.kind === 'denied') setNotice(t('moment.photoPermission'));
    else if (r.kind === 'too_large' || r.kind === 'failed') setNotice(t('moment.failure.media_rejected'));
  }

  async function onPublish() {
    setNotice(null);
    const out = await publish(item!.id);
    if (out?.state === 'published') router.back();
    else if (out && out.id !== item!.id) {
      setDraftId(out.id); // voltou a rascunho com nova identidade
      setNotice(t('moment.bondChanged'));
    }
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Button label={t('common.back')} variant="text" onPress={() => router.back()} />
        <Text accessibilityRole="header" style={type.title}>{t('moment.newTitle')}</Text>
        <Text style={type.caption}>{t('moment.draftSaved')}</Text>
      </View>

      {item.returnedToDraft ? <Notice>{t('moment.bondChanged')}</Notice> : null}

      {item.photo ? (
        <View>
          <Image source={{ uri: item.photo.uri }} style={{ width: '100%', aspectRatio: 1, borderRadius: radius.md }} accessibilityIgnoresInvertColors />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm, marginTop: space.sm }}>
            <Button label={t('moment.removePhoto')} variant="text" onPress={() => updateDraft(item.id, { photoUri: null })} disabled={sending} />
            <Button label={t('moment.changePhoto')} variant="text" onPress={choosePhoto} disabled={sending} />
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={choosePhoto}
          style={{ height: 160, borderRadius: radius.md, backgroundColor: colors.beige, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={[type.label, { color: colors.primaryText }]}>{t('moment.addPhoto')}</Text>
        </Pressable>
      )}

      <Field
        label={t('moment.noteLabel')}
        placeholder={t('moment.notePlaceholder')}
        value={item.body}
        onChangeText={(body) => updateDraft(item.id, { body })}
        multiline
        editable={!sending}
        error={tooLong ? t('moment.tooLong', { max: MOMENT_TEXT_MAX }) : null}
        hint={t('moment.counter', { count, max: MOMENT_TEXT_MAX })}
      />

      <PlacePicker
        place={item.place ?? null}
        photoGps={item.photo?.gps ?? null}
        onChange={(place) => updateDraft(item.id, { place })}
        disabled={sending}
      />

      <Notice>{active ? t('moment.sharedWith', { name: active.partner.display_name }) : t('moment.privateDraft')}</Notice>

      {item.state !== 'draft' ? (
        <Notice tone={item.state === 'failed' ? 'danger' : 'blush'}>
          {`${t(`moment.state.${item.state}`)}${item.failure ? ` · ${t(`moment.failure.${item.failure}`)}` : ''}`}
        </Notice>
      ) : null}
      {notice ? <Notice>{notice}</Notice> : null}

      {active ? (
        <>
          <Button
            label={item.state === 'failed' ? t('common.retry') : t('moment.publish')}
            onPress={onPublish}
            loading={sending}
            disabled={empty || tooLong}
          />
          <Button label={t('moment.saveDraft')} variant="text" onPress={() => router.back()} disabled={sending} />
        </>
      ) : (
        <Button label={t('moment.saveDraft')} onPress={() => router.back()} />
      )}
    </Screen>
  );
}
