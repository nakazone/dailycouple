// Cidade no mapa (Naka, 21/12/2026): o ponto que aparece no mapa atrás do nome do casal.
// Opcional, escolhido por quem usa; guardado arredondado (uns 10 km) e visto só pelo par.
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { Icon } from '../../components/Icon';
import { PLACE_MAP_AVAILABLE, PlaceMap } from '../../components/PlaceMap';
import { Header } from '../../components/space/kit';
import { Button, Notice, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { errorText } from '../../lib/errorText';
import { homeOf, roundHome, type Place } from '../../lib/place';
import { useSession } from '../../state/session';
import { colors, space, type } from '../../theme';

export default function HomePlace() {
  const { t } = useTranslation();
  const { profile, refresh } = useSession();
  const saved = homeOf(profile);
  const [place, setPlace] = useState<Place | null>(saved);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function here() {
    setMsg(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return setMsg(t('moment.place.denied'));
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      setPlace(roundHome({ lat: p.coords.latitude, lng: p.coords.longitude }));
    } catch {
      setMsg(t('moment.place.failed'));
    }
  }

  async function save(p: Place | null) {
    setBusy(true);
    setMsg(null);
    try {
      await api.setHomePlace(p);
      await refresh();
      router.back();
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Header title={t('homePlace.title')} back="/me" />
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
        <Icon name="lock" size={16} color={colors.textMuted} />
        <Text style={[type.caption, { flex: 1 }]}>{t('homePlace.privacy')}</Text>
      </View>
      {PLACE_MAP_AVAILABLE ? (
        <PlaceMap place={place} onPick={(p) => setPlace(roundHome(p))} label={t('homePlace.mapLabel')} height={300} zoom={8} />
      ) : null}
      <Text style={type.caption}>{PLACE_MAP_AVAILABLE ? t('homePlace.tapHint') : t('homePlace.nativeHint')}</Text>
      <Button label={t('homePlace.here')} variant="secondary" icon={<Icon name="locate" size={20} color={colors.primary} />} onPress={here} disabled={busy} />
      {msg ? <Notice tone="danger">{msg}</Notice> : null}
      <Button label={t('homePlace.save')} onPress={() => void save(place)} disabled={!place || busy} loading={busy} />
      {saved ? <Button label={t('homePlace.remove')} variant="text" onPress={() => void save(null)} disabled={busy} /> : null}
    </Screen>
  );
}
