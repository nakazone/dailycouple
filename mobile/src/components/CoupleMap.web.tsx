// Fundo da assinatura do casal (Naka, 21/12/2026): mapa com a cidade de cada um e um fio
// tracejado entre os dois. Só enfeite: sem toque, sem zoom, escondido do leitor de tela
// (as cidades já aparecem em texto embaixo dos avatares).
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import type { Place } from '../lib/place';
import { colors } from '../theme';
import { MAP_STYLE } from './PlaceMap.web';

export const COUPLE_MAP_AVAILABLE = true;

function dot(color: string) {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `box-sizing:border-box;width:18px;height:18px;border-radius:50%;background:${color};border:3px solid #fff;box-shadow:0 0 0 6px ${color}33,0 2px 6px rgba(0,0,0,.25)`;
  return el;
}

/** Curva suave entre os dois pontos, para o fio não parecer uma régua. */
function arc(a: Place, b: Place, steps = 48): [number, number][] {
  const mx = (a.lng + b.lng) / 2;
  const my = (a.lat + b.lat) / 2;
  const dx = b.lng - a.lng;
  const dy = b.lat - a.lat;
  const k = 0.18;
  const cx = mx - dy * k;
  const cy = my + dx * k;
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([u * u * a.lng + 2 * u * t * cx + t * t * b.lng, u * u * a.lat + 2 * u * t * cy + t * t * b.lat]);
  }
  return out;
}

export function CoupleMap({ me, partner }: { me: Place | null; partner: Place | null }) {
  const host = useRef<unknown>(null);
  const key = `${me?.lat},${me?.lng}|${partner?.lat},${partner?.lng}`;

  useEffect(() => {
    const el = host.current as unknown as HTMLElement | null;
    if (!el || (!me && !partner)) return;
    let cancelled = false;
    let map: import('maplibre-gl').Map | null = null;
    void import('maplibre-gl').then(({ default: maplibregl }) => {
      if (cancelled) return;
      const pts = [me, partner].filter(Boolean) as Place[];
      map = new maplibregl.Map({
        container: el,
        style: MAP_STYLE,
        center: [pts[0].lng, pts[0].lat],
        zoom: 3,
        interactive: false,
        attributionControl: false,
        fadeDuration: 0,
        renderWorldCopies: false,
      });
      const fit = () => {
        if (!map) return;
        if (pts.length === 2) {
          const b = new maplibregl.LngLatBounds([pts[0].lng, pts[0].lat], [pts[0].lng, pts[0].lat]);
          arc(pts[0], pts[1]).forEach((c) => b.extend(c));
          const w = el.clientWidth;
          const h = el.clientHeight;
          // Celular: o fio fica embaixo da assinatura, perto dos avatares. Cartão largo (computador):
          // pouca altura, então a margem vertical encolhe.
          const wide = w / Math.max(1, h) > 2.2;
          const padding = wide ? { top: h * 0.1, bottom: h * 0.08, left: w * 0.32, right: w * 0.32 } : { top: h * 0.42, bottom: h * 0.14, left: w * 0.2, right: w * 0.2 };
          map.fitBounds(b, { padding, maxZoom: 9, duration: 0 });
        } else map.jumpTo({ center: [pts[0].lng, pts[0].lat], zoom: 5 });
      };
      fit();
      if (me) new maplibregl.Marker({ element: dot(colors.primary) }).setLngLat([me.lng, me.lat]).addTo(map);
      if (partner) new maplibregl.Marker({ element: dot(colors.rose) }).setLngLat([partner.lng, partner.lat]).addTo(map);
      map.on('load', () => {
        if (!map || !me || !partner) return;
        map.addSource('fio', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: arc(me, partner) } } });
        map.addLayer({ id: 'fio', type: 'line', source: 'fio', layout: { 'line-cap': 'round' }, paint: { 'line-color': colors.primary, 'line-width': 2.5, 'line-dasharray': [1.5, 2] } });
      });
      map.on('resize', fit);
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!me && !partner) return null;
  return (
    <View
      ref={host as never}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
    />
  );
}
