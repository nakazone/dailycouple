// Mapa pequeno de um lugar (momento): mostra o ponto e, com onPick, deixa escolher tocando.
// Mesmo mapa da Localização: maplibre + OpenFreeMap (sem chave), carregado só quando aparece.
import 'maplibre-gl/dist/maplibre-gl.css';
import { applyBrandTheme } from '../lib/mapTheme';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { roundPlace, type Place } from '../lib/place';
import { colors, radius } from '../theme';

export const PLACE_MAP_AVAILABLE = true;
export const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron';

export function pinElement(label: string) {
  const el = document.createElement('div');
  el.setAttribute('aria-label', label);
  el.setAttribute('role', 'img');
  el.style.cssText = `box-sizing:border-box;width:22px;height:22px;border-radius:50%;background:${colors.primary};border:4px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3)`;
  return el;
}

export function PlaceMap({ place, onPick, label, height = 220, zoom = 13 }: { place: Place | null; onPick?: (p: Place) => void; label: string; height?: number; zoom?: number }) {
  const host = useRef<unknown>(null);
  const mapRef = useRef<import('maplibre-gl').Map | null>(null);
  const markerRef = useRef<import('maplibre-gl').Marker | null>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  useEffect(() => {
    let cancelled = false;
    const el = host.current as unknown as HTMLElement | null;
    if (!el) return;
    void import('maplibre-gl').then(({ default: maplibregl }) => {
      if (cancelled) return;
      const map = new maplibregl.Map({
        container: el,
        style: MAP_STYLE,
        center: place ? [place.lng, place.lat] : [-20, 15],
        zoom: place ? zoom : 1.3,
        attributionControl: { compact: true },
        cooperativeGestures: !onPick,
      });
      mapRef.current = map;
      map.on('style.load', () => applyBrandTheme(map, 'soft'));
      if (onPick) {
        map.getCanvas().style.cursor = 'crosshair';
        map.on('click', (e) => pickRef.current?.(roundPlace({ lat: e.lngLat.lat, lng: e.lngLat.lng })));
      }
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // O mapa nasce uma vez; o ponto é atualizado no efeito abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let tries = 0;
    const place_ = place;
    const apply = () => {
      const map = mapRef.current;
      if (!map) {
        if (tries++ < 40) setTimeout(apply, 100);
        return;
      }
      void import('maplibre-gl').then(({ default: maplibregl }) => {
        markerRef.current?.remove();
        markerRef.current = null;
        if (!place_) return;
        markerRef.current = new maplibregl.Marker({ element: pinElement(label) }).setLngLat([place_.lng, place_.lat]).addTo(map);
        if (!onPick) map.jumpTo({ center: [place_.lng, place_.lat], zoom });
        else if (map.getZoom() < 9) map.easeTo({ center: [place_.lng, place_.lat], zoom, duration: 400 });
      });
    };
    apply();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place?.lat, place?.lng, label]);

  return (
    <View
      ref={host as never}
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ width: '100%', height, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.beige }}
    />
  );
}
