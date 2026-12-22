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
// Onde as pontas da fita encostam nas linhas, medido no desenho do símbolo (720 x 307):
// ponto no meio da fita, direção da fita saindo para fora, espessura e as duas cores (base e brilho).
const ENDS = {
  left: { x: 24 / 720, y: 260.5 / 307, dx: -1, dy: -0.71, core: '#DA344F', shine: '#F26A80' },
  right: { x: 696 / 720, y: 262.5 / 307, dx: 1, dy: -0.73, core: '#F387AA', shine: '#FBB3CD' },
};
const THICK = 21 / 720;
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

export function CoupleMap({ me, partner, meWho, partnerWho, interactive }: { me: Place | null; partner: Place | null; meWho?: Who; partnerWho?: Who; interactive?: boolean }) {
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
        interactive: !!interactive,
        attributionControl: interactive ? { compact: true } : false,
        maxZoom: 12,
        fadeDuration: 0,
        renderWorldCopies: false,
      });
      const project = () => {
        if (!map) return;
        const pr = (p: Place | null) => (p ? map!.project([p.lng, p.lat]) : null);
        const a = pr(me);
        const bb = pr(partner);
        setPts({ a: a ? { x: a.x, y: a.y } : null, b: bb ? { x: bb.x, y: bb.y } : null, w: el.clientWidth });
      };
      const place = () => {
        if (!map) return;
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (list.length === 2) {
          const b = new maplibregl.LngLatBounds([list[0].lng, list[0].lat], [list[0].lng, list[0].lat]);
          b.extend([list[1].lng, list[1].lat]);
          // A faixa do meio do cartão, entre a assinatura e os relógios, recebe os dois pontos.
          const wide = w / Math.max(1, h) > 2.2;
          const padding = interactive
            ? { top: h * 0.25, bottom: h * 0.25, left: w * 0.15, right: w * 0.15 }
            : wide
            ? { top: h * 0.34, bottom: h * 0.34, left: w * 0.3, right: w * 0.3 }
            : { top: h * 0.36, bottom: h * 0.38, left: w * 0.16, right: w * 0.16 };
          map.fitBounds(b, { padding, maxZoom: 9, duration: 0 });
        } else map.jumpTo({ center: [list[0].lng, list[0].lat], zoom: 5 });
        project();
      };
      map.on('style.load', () => map && applyBrandTheme(map, 'clean'));
      place();
      if (interactive) {
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        map.on('move', project);
        map.on('resize', project);
      } else map.on('resize', place);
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
    <View pointerEvents={interactive ? 'box-none' : 'none'} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
      <View ref={host as never} aria-hidden={!interactive} importantForAccessibility={interactive ? 'auto' : 'no-hide-descendants'} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      {pts ? <Overlay pts={pts} meWho={meWho} partnerWho={partnerWho} label={label} a11y={label ? t('today.hero.distance', { distance: label }) : null} /> : null}
    </View>
  );
}

function Overlay({ pts, meWho, partnerWho, label, a11y }: { pts: { a: Pt | null; b: Pt | null; w: number }; meWho?: Who; partnerWho?: Who; label: string | null; a11y: string | null }) {
  const { a, b } = pts;
  let ribbon = null;
  if (a && b) {
    const [L, R] = a.x <= b.x ? [a, b] : [b, a];
    const span = Math.hypot(R.x - L.x, R.y - L.y);
    const sw = Math.max(90, Math.min(170, span * 0.5, pts.w * 0.45));
    const sh = sw * SYMBOL_RATIO;
    const cx = (L.x + R.x) / 2;
    const cy = (L.y + R.y) / 2;
    const left = cx - sw / 2;
    const top = cy - sh * 0.62;
    const width = Math.max(2.5, THICK * sw);
    // Cada linha sai da ponta da fita na mesma direção e espessura, por trás do símbolo
    // (a ponta afinada do desenho fica por cima), e faz uma curva suave até a cidade.
    const strand = (end: typeof ENDS.left, P: Pt) => {
      const A = { x: left + end.x * sw, y: top + end.y * sh };
      const n = Math.hypot(end.dx, end.dy);
      const tx = end.dx / n;
      const ty = end.dy / n;
      const d = Math.hypot(P.x - A.x, P.y - A.y);
      const k = Math.min(90, d * 0.45);
      const c1 = { x: A.x + tx * k, y: A.y + ty * k };
      const c2 = { x: P.x + (A.x - P.x) * 0.35, y: P.y };
      const path = `M ${A.x} ${A.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${P.x} ${P.y}`;
      return (
        <>
          <Path d={path} stroke={end.core} strokeWidth={width} strokeLinecap="round" fill="none" />
          <Path d={path} stroke={end.shine} strokeOpacity={0.75} strokeWidth={width * 0.32} strokeLinecap="round" fill="none" transform={`translate(0 ${-width * 0.22})`} />
        </>
      );
    };
    ribbon = (
      <>
        <Svg style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }} pointerEvents="none">
          {strand(ENDS.left, L)}
          {strand(ENDS.right, R)}
        </Svg>
        <Image source={SYMBOL} accessibilityIgnoresInvertColors style={{ position: 'absolute', left, top, width: sw, height: sh }} resizeMode="contain" />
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
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      {ribbon}
      {pin(a, meWho, aLeft ? ENDS.left.core : ENDS.right.core)}
      {pin(b, partnerWho, aLeft ? ENDS.right.core : ENDS.left.core)}
    </View>
  );
}
