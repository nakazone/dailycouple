// Localização (seção 13): cada pessoa liga o próprio envio, por tempo limitado. Check-in é um
// ponto só; a sessão temporária envia enquanto esta tela está aberta (sem segundo plano).
// O par vê só o último ponto, com idade e precisão; nunca trilha nem histórico.
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Text } from 'react-native';
import { PartnerMap } from '../../components/PartnerMap';
import { Card, Chips, ErrorNotice, Header, Row, SmallButton, useLoader } from '../../components/space/kit';
import { Button, Notice, Screen } from '../../components/ui';
import { spaceApi, straightLineMeters, type PartnerLocation } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { type } from '../../theme';

type Fix = { lat: number; lon: number; accuracy: number; at: string };

async function currentFix(): Promise<Fix | 'denied'> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') return 'denied';
  const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: Math.max(1, p.coords.accuracy ?? 100), at: new Date(p.timestamp).toISOString() };
}

function distanceText(m: number, locale: string) {
  return m < 1000 ? `${Math.round(m)} m` : `${new Intl.NumberFormat(locale, { maximumFractionDigits: m < 10000 ? 1 : 0 }).format(m / 1000)} km`;
}

export default function LocationScreen() {
  const { t, i18n } = useTranslation();
  const active = useActiveSpace();
  const data = useLoader(async () => ({ mine: await spaceApi.myLocationState(), partner: await spaceApi.partnerLocation() }));
  const [checkinMin, setCheckinMin] = useState<15 | 30 | 60>(30);
  const [sessionMin, setSessionMin] = useState(60);
  const [myFix, setMyFix] = useState<Fix | null>(null);
  const [denied, setDenied] = useState(false);
  const [sending, setSending] = useState(false);
  const [netDown, setNetDown] = useState(false);
  const lastSent = useRef(0);
  const [deviceId] = useState(() => `web-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`);

  const mine = data.data?.mine;
  const partnerLoc: PartnerLocation | undefined = data.data?.partner;
  const sessionActive = mine?.active && mine.mode === 'session';

  // Sessão ativa: envia um ponto a cada 30 s e renova o prazo enquanto a tela estiver aberta.
  useEffect(() => {
    if (!sessionActive || !mine?.active) return;
    let stop = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    const { session_id, epoch } = mine;
    setSending(true);
    (async () => {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted' || stop) {
        setDenied(perm.status !== 'granted');
        setSending(false);
        return;
      }
      // Lê a posição a cada 30 s em vez de esperar o aparelho avisar que mudou: parado,
      // o navegador não avisa nada e o par ficaria com um ponto velho.
      const send = async (p: Location.LocationObject) => {
        const now = Date.now();
        if (now - lastSent.current < 25_000) return;
        lastSent.current = now;
        const fix = { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: Math.max(1, p.coords.accuracy ?? 100), at: new Date(p.timestamp).toISOString() };
        setMyFix(fix);
        try {
          const r = await spaceApi.publishLocationPoint(session_id, epoch, now, fix.at, fix.lat, fix.lon, fix.accuracy);
          setNetDown(false);
          if (r.status === 'location_expired' || r.status === 'stale_epoch') void data.load();
        } catch {
          // Sem rede: avisa na tela e a próxima leitura tenta de novo sozinha.
          setNetDown(true);
          lastSent.current = 0;
        }
      };
      const tick = () => {
        if (stop) return;
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).then(send, () => {});
      };
      if (stop) return;
      tick();
      poll = setInterval(tick, 30_000);
    })();
    const renew = setInterval(() => void spaceApi.renewLocationSession(session_id, epoch).then((r) => { if (r.status !== 'ok') void data.load(); }, () => setNetDown(true)), 5 * 60_000);
    return () => {
      stop = true;
      clearInterval(renew);
      if (poll) clearInterval(poll);
      setSending(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionActive, mine?.active ? mine.session_id : null]);

  // Atualiza a posição do par a cada 30 s com a tela aberta.
  useEffect(() => {
    const i = setInterval(() => void data.load(), 30_000);
    return () => clearInterval(i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!active) return null;
  const partner = active.partner.display_name;

  async function checkin() {
    await data.run(async () => {
      const fix = await currentFix();
      if (fix === 'denied') {
        setDenied(true);
        return { status: 'ok' };
      }
      setMyFix(fix);
      return spaceApi.locationCheckin(fix.lat, fix.lon, fix.accuracy, fix.at, checkinMin);
    });
  }

  async function startSession() {
    await data.run(async () => {
      const fix = await currentFix();
      if (fix === 'denied') {
        setDenied(true);
        return { status: 'ok' };
      }
      setMyFix(fix);
      const s = await spaceApi.startLocationSession(sessionMin, deviceId);
      if (s.status === 'ok') {
        lastSent.current = Date.now();
        await spaceApi.publishLocationPoint(s.session_id, s.epoch, Date.now(), fix.at, fix.lat, fix.lon, fix.accuracy);
      }
      return s;
    });
  }

  const until = (iso: string) => new Date(iso).toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' });

  return (
    <Screen>
      <Header title={t('space.location.title')} subtitle={t('space.location.subtitle', { name: partner })} />
      {denied ? <Notice tone="danger">{t('space.location.denied')}</Notice> : null}
      <ErrorNotice msg={data.msg} />

      <Card tone="blush">
        <Text style={type.label}>{t('space.location.partnerTitle', { name: partner })}</Text>
        {partnerLoc?.status === 'ok' ? (
          <>
            <PartnerMap lat={partnerLoc.lat} lon={partnerLoc.lon} accuracy={partnerLoc.accuracy_m} label={t('space.location.mapLabel', { name: partner })} />
            <Text style={type.body}>
              {t('space.location.age', { minutes: Math.max(0, Math.round(partnerLoc.age_seconds / 60)) })} · {t('space.location.accuracy', { meters: Math.round(partnerLoc.accuracy_m) })}
            </Text>
            {myFix ? (
              <Text style={type.body}>{t('space.location.distance', { distance: distanceText(straightLineMeters(myFix, partnerLoc), i18n.language) })}</Text>
            ) : (
              <Text style={type.caption}>{t('space.location.distanceNeedsMine')}</Text>
            )}
            <Text style={type.caption}>{t('space.location.validUntil', { time: until(partnerLoc.expires_at) })}</Text>
            <SmallButton
              label={t('space.location.openMap')}
              tone="muted"
              onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${partnerLoc.lat.toFixed(5)},${partnerLoc.lon.toFixed(5)}`)}
            />
            <Text style={[type.caption, { fontSize: 12 }]}>{t('space.location.mapCredit')}</Text>
          </>
        ) : (
          <Text style={type.caption}>{t('space.location.partnerNone', { name: partner })}</Text>
        )}
      </Card>

      {mine?.active ? (
        <Card tone="beige">
          <Text style={type.label}>{mine.mode === 'session' ? t('space.location.sharingSession') : t('space.location.sharingCheckin')}</Text>
          <Text style={type.body}>{t('space.location.until', { time: until(mine.expires_at), name: partner })}</Text>
          {mine.mode === 'session' ? <Text style={type.caption}>{!sending ? t('space.location.paused') : netDown ? t('space.location.offline') : t('space.location.keepOpen')}</Text> : null}
          <Button label={t('space.location.stop')} onPress={() => data.run(() => spaceApi.stopLocationSharing())} loading={data.busy} />
        </Card>
      ) : (
        <>
          <Card>
            <Text style={type.label}>{t('space.location.checkinTitle')}</Text>
            <Text style={type.caption}>{t('space.location.checkinHint')}</Text>
            <Chips value={checkinMin} onChange={setCheckinMin} options={([15, 30, 60] as const).map((m) => ({ value: m, label: t('plans.minutes', { count: m }) }))} />
            <SmallButton label={t('space.location.checkin')} disabled={data.busy} onPress={checkin} />
          </Card>
          <Card>
            <Text style={type.label}>{t('space.location.sessionTitle')}</Text>
            <Text style={type.caption}>{t('space.location.sessionHint')}</Text>
            <Chips value={sessionMin} onChange={setSessionMin} options={[30, 60, 120, 240].map((m) => ({ value: m, label: t('plans.minutes', { count: m }) }))} />
            <SmallButton label={t('space.location.startSession')} disabled={data.busy} onPress={startSession} />
          </Card>
        </>
      )}
      <Row>
        <Text style={type.caption}>{t('space.location.footer')}</Text>
      </Row>
    </Screen>
  );
}
