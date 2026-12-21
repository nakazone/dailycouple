// Escolha do lugar de um momento: local da foto (quando a foto tem), onde estou agora ou um
// ponto no mapa. Sempre opcional; nada é lido ou enviado sem a pessoa tocar.
import * as Location from 'expo-location';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, View } from 'react-native';
import { roundPlace, type Place } from '../lib/place';
import { colors, radius, space, type } from '../theme';
import { Icon } from './Icon';
import { PLACE_MAP_AVAILABLE, PlaceMap } from './PlaceMap';
import { SmallButton } from './space/kit';

export function PlacePicker({ place, photoGps, onChange, disabled }: {
  place: Place | null; photoGps?: Place | null; onChange: (p: Place | null) => void; disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function here() {
    setMsg(null);
    setBusy(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return setMsg(t('moment.place.denied'));
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      onChange(roundPlace({ lat: p.coords.latitude, lng: p.coords.longitude, label: place?.label ?? null }));
    } catch {
      setMsg(t('moment.place.failed'));
    } finally {
      setBusy(false);
    }
  }

  const set = (p: Place) => onChange({ ...p, label: place?.label ?? null });

  return (
    <View style={{ gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Icon name="pin" size={20} color={colors.primary} />
        <Text style={[type.label, { flex: 1 }]}>{t('moment.place.title')}</Text>
        {place ? <SmallButton label={t('moment.place.remove')} tone="muted" disabled={disabled} onPress={() => { onChange(null); setPicking(false); }} /> : null}
      </View>

      {place ? (
        <TextInput
          accessibilityLabel={t('moment.place.labelField')}
          placeholder={t('moment.place.labelPlaceholder')}
          placeholderTextColor={colors.textMuted}
          value={place.label ?? ''}
          maxLength={60}
          editable={!disabled}
          onChangeText={(label) => onChange({ ...place, label })}
          style={[type.body, { minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, color: colors.text }]}
        />
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {photoGps ? <SmallButton label={t('moment.place.fromPhoto')} disabled={disabled} onPress={() => { set(photoGps); setPicking(false); }} /> : null}
        <SmallButton label={busy ? t('moment.place.locating') : t('moment.place.here')} disabled={disabled || busy} onPress={here} />
        {PLACE_MAP_AVAILABLE ? (
          <SmallButton label={picking ? t('moment.place.doneMap') : t('moment.place.onMap')} disabled={disabled} onPress={() => setPicking((v) => !v)} />
        ) : null}
      </View>
      {msg ? <Text accessibilityLiveRegion="polite" style={[type.caption, { color: colors.danger }]}>{msg}</Text> : null}

      {picking || place ? (
        <PlaceMap place={place} label={place?.label || t('moment.place.title')} onPick={picking ? set : undefined} height={picking ? 280 : 160} key={picking ? 'pick' : 'view'} />
      ) : null}
    </View>
  );
}
