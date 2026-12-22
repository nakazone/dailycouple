// Mapa da capa do casal (Naka, 21-22/12/2026; referência de layout: Couple360).
// Mapa com as cores da marca, sem ruas nem nomes, e por cima: a foto de cada um na sua cidade
// e o símbolo de fita do logo no meio do caminho, com as pontas da fita ligadas às duas cidades
// e a distância embaixo. O mapa não recebe toque; o leitor de tela ouve só a distância.
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { currentLocale } from '../i18n';
import { applyBrandTheme } from '../lib/mapTheme';
import type { Place } from '../lib/place';
import { colors, font, shadow } from '../theme';
import { Avatar } from './Avatar';
import { MAP_STYLE } from './PlaceMap.web';

export const COUPLE_MAP_AVAILABLE = true;

type Who = { name: string; avatar?: string | null };
type Pt = { x: number; y: number };

const SYMBOL = require('../../assets/brand/brand-symbol.png');
const SYMBOL_RATIO = 307 / 720;
/** Altura das pontas da fita no desenho do símbolo (fração da altura). */
const END_Y = 0.8;
const END_LEFT = '#DC3F5E';
const END_RIGHT = '#F28CAE';
const PIN = 40;

/** Distância em linha reta entre os pontos (já arredondados), em km. */
export function distanceKm(a: Place, b: Place) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function distanceText(km: number, locale: string) {
  const miles = locale === 'en-US';
  const v = miles ? km * 0.621371 : km;
  const rounded = v >= 100 ? Math.round(v / 10) * 10 : Math.max(1, Math.round(v));
  return `${rounded.toLocaleString(locale)} ${miles ? 'mi' : 'km'}`;
}

export function CoupleMap({ me, partner, meWho, partnerWho }: { me: Place | null; partner: Place | null; meWho?: Who; partnerWho?: Who }) {
  const { t } = useTranslation();
  const host = useRef<unknown>(null);
  const [pts, setPts] = useState<{ a: Pt | null; b: Pt | null; w: number } | null>(null);
  const key = `${me?.lat},${me?.lng}|${partner?.lat},${partner?.lng}`;

  useEffect(() => {
    const el = host.current as unknown as HTMLElement | null;
    if (!el || (!me && !partner)) return;
    let cancelled = false;
    let map: import('maplibre-gl').Map | null = null;
    void import('maplibre-gl').then(({ default: maplibregl }) => {
      if (cancelled) return;
      const list = [me, partner].filter(Boolean) as Place[];
      map = new maplibregl.Map({
        container: el,
        style: MAP_STYLE,
        center: [list[0].lng, list[0].lat],
        zoom: 3,
        interactive: false,
        attributionControl: false,
        fadeDuration: 0,
        renderWorldCopies: false,
      });
      const place = () => {
        if (!map) return;
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (list.length === 2) {
          const b = new maplibregl.LngLatBounds([list[0].lng, list[0].lat], [list[0].lng, list[0].lat]);
          b.extend([list[1].lng, list[1].lat]);
          // A faixa do meio do cartão, entre a assinatura e os relógios, recebe os dois pontos.
          const wide = w / Math.max(1, h) > 2.2;
          const padding = wide
            ? { top: h * 0.34, bottom: h * 0.34, left: w * 0.3, right: w * 0.3 }
            : { top: h * 0.36, bottom: h * 0.38, left: w * 0.16, right: w * 0.16 };
          map.fitBounds(b, { padding, maxZoom: 9, duration: 0 });
        } else map.jumpTo({ center: [list[0].lng, list[0].lat], zoom: 5 });
        const pr = (p: Place | null) => (p ? map!.project([p.lng, p.lat]) : null);
        const a = pr(me);
        const bb = pr(partner);
        setPts({ a: a ? { x: a.x, y: a.y } : null, b: bb ? { x: bb.x, y: bb.y } : null, w });
      };
      map.on('style.load', () => map && applyBrandTheme(map, 'clean'));
      place();
      map.on('resize', place);
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!me && !partner) return null;
  const km = me && partner ? distanceKm(me, partner) : null;
  const label = km != null ? distanceText(km, currentLocale()) : null;

  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      <View ref={host as never} aria-hidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      {pts ? <Overlay pts={pts} meWho={meWho} partnerWho={partnerWho} label={label} a11y={label ? t('today.hero.distance', { distance: label }) : null} /> : null}
    </View>
  );
}

function Overlay({ pts, meWho, partnerWho, label, a11y }: { pts: { a: Pt | null; b: Pt | null; w: number }; meWho?: Who; partnerWho?: Who; label: string | null; a11y: string | null }) {
  const { a, b } = pts;
  let ribbon = null;
  if (a && b) {
    const [L, R, lColor, rColor] = a.x <= b.x ? [a, b, END_LEFT, END_RIGHT] : [b, a, END_LEFT, END_RIGHT];
    const span = R.x - L.x;
    const sw = Math.max(64, Math.min(150, span * 0.42, pts.w * 0.4));
    const sh = sw * SYMBOL_RATIO;
    const cx = (L.x + R.x) / 2;
    const cy = (L.y + R.y) / 2;
    const top = cy - sh * END_Y;
    const e1 = { x: cx - sw / 2 + 1, y: top + sh * END_Y };
    const e2 = { x: cx + sw / 2 - 1, y: top + sh * END_Y };
    // Curvas que saem na horizontal das pontas da fita e chegam em cada cidade.
    const curve = (p: Pt, e: Pt, toRight: boolean) => {
      const dx = Math.abs(e.x - p.x);
      const c2x = toRight ? e.x + dx * 0.45 : e.x - dx * 0.45;
      return `M ${p.x} ${p.y} C ${p.x + (e.x - p.x) * 0.35} ${p.y}, ${c2x} ${e.y}, ${e.x} ${e.y}`;
    };
    ribbon = (
      <>
        <Svg style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }} pointerEvents="none">
          <Path d={curve(L, e1, false)} stroke={lColor} strokeWidth={3.2} strokeLinecap="round" fill="none" />
          <Path d={curve(R, e2, true)} stroke={rColor} strokeWidth={3.2} strokeLinecap="round" fill="none" />
        </Svg>
        <Image source={SYMBOL} accessibilityIgnoresInvertColors style={{ position: 'absolute', left: cx - sw / 2, top, width: sw, height: sh }} resizeMode="contain" />
        {label ? (
          <View accessible accessibilityLabel={a11y ?? label} style={[{ position: 'absolute', left: cx - 60, width: 120, top: top + sh + 2, alignItems: 'center' }]}>
            <View style={[{ backgroundColor: colors.surface, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }, shadow]}>
              <Text style={{ fontFamily: font.semibold, fontSize: 12, lineHeight: 16, color: colors.primaryText, fontVariant: ['tabular-nums'] }}>{label}</Text>
            </View>
          </View>
        ) : null}
      </>
    );
  }
  const pin = (p: Pt | null, who: Who | undefined, ring: string) =>
    p && who ? (
      <View style={{ position: 'absolute', left: p.x - PIN / 2 - 3, top: p.y - PIN / 2 - 3, padding: 3, borderRadius: 999, backgroundColor: ring }} importantForAccessibility="no-hide-descendants" aria-hidden>
        <Avatar name={who.name} path={who.avatar} size={PIN} />
      </View>
    ) : null;
  // A cor do aro acompanha a ponta da fita daquele lado (vermelho à esquerda, rosa à direita).
  const aLeft = !b || !a || a.x <= b.x;
  return (
    <>
      {ribbon}
      {pin(a, meWho, aLeft ? END_LEFT : END_RIGHT)}
      {pin(b, partnerWho, aLeft ? END_RIGHT : END_LEFT)}
    </>
  );
}
