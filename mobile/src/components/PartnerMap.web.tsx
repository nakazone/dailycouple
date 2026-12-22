// Mapa da localização do par (referência 06 · Mais perto, por escolha), só no app web.
// Tiles do OpenFreeMap (gratuito, sem chave, uso comercial permitido); a área aproximada é um
// círculo do tamanho da precisão informada, e o mapa não deixa dar zoom além do bairro.
import 'maplibre-gl/dist/maplibre-gl.css';
import { applyBrandTheme } from '../lib/mapTheme';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { colors, radius } from '../theme';

function circle(lat: number, lon: number, meters: number, steps = 64) {
  const pts: [number, number][] = [];
  const dLat = meters / 111_320;
  const dLon = meters / (111_320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    pts.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [pts] } };
}

export function PartnerMap({ lat, lon, accuracy, label }: { lat: number; lon: number; accuracy: number; label: string }) {
  const host = useRef<unknown>(null);
  useEffect(() => {
    let map: import('maplibre-gl').Map | null = null;
    let cancelled = false;
    const el = host.current as unknown as HTMLElement | null;
    if (!el) return;
    const r = Math.max(accuracy, 300); // nunca mais preciso que ~300 m na tela
    void import('maplibre-gl').then(({ default: maplibregl }) => {
      if (cancelled) return;
      map = new maplibregl.Map({
        container: el,
        style: 'https://tiles.openfreemap.org/styles/positron',
        center: [lon, lat],
        zoom: 12.5,
        maxZoom: 14,
        attributionControl: { compact: true },
        cooperativeGestures: true,
      });
      map.on('style.load', () => map && applyBrandTheme(map, 'soft'));
      map.on('load', () => {
        if (!map) return;
        map.addSource('area', { type: 'geojson', data: circle(lat, lon, r) });
        map.addLayer({ id: 'area-fill', type: 'fill', source: 'area', paint: { 'fill-color': colors.rose, 'fill-opacity': 0.25 } });
        map.addLayer({ id: 'area-line', type: 'line', source: 'area', paint: { 'line-color': colors.primary, 'line-width': 2, 'line-opacity': 0.6 } });
        const b = circle(lat, lon, r * 2.2).geometry.coordinates[0];
        const lons = b.map((p) => p[0]);
        const lats = b.map((p) => p[1]);
        map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { duration: 0, maxZoom: 14 });
        const dot = document.createElement('div');
        dot.setAttribute('aria-label', label);
        dot.style.cssText = `width:18px;height:18px;border-radius:9px;background:${colors.primary};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.3)`;
        new maplibregl.Marker({ element: dot }).setLngLat([lon, lat]).addTo(map);
      });
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [lat, lon, accuracy, label]);

  return (
    <View
      ref={host as never}
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ width: '100%', height: 260, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.beige }}
    />
  );
}
