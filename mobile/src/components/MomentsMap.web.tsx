// Mapa dos momentos (21/12/2026, ideia do Naka): cada momento com lugar vira um card com a
// foto no ponto onde foi marcado. Vários no mesmo ponto viram uma pilha com contador; tocar
// abre o momento (ou a lista do ponto). Lugares são sempre escolha de quem publicou.
import 'maplibre-gl/dist/maplibre-gl.css';
import { applyBrandTheme } from '../lib/mapTheme';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { api, type MapMoment } from '../lib/api';
import { useLayout } from '../lib/layout';
import { colors, radius, space, type } from '../theme';
import { EmptyState } from './space/kit';
import { MAP_STYLE } from './PlaceMap.web';

type Group = { key: string; lat: number; lng: number; items: MapMoment[] };

function groups(list: MapMoment[]): Group[] {
  const by = new Map<string, Group>();
  for (const m of list) {
    const key = `${m.lat.toFixed(3)},${m.lng.toFixed(3)}`;
    const g = by.get(key) ?? { key, lat: m.lat, lng: m.lng, items: [] };
    g.items.push(m);
    by.set(key, g);
  }
  return [...by.values()];
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function MomentsMap({ myId, partnerName, you }: { myId: string; partnerName: string; you: string }) {
  const { t } = useTranslation();
  const layout = useLayout();
  const host = useRef<unknown>(null);
  const [list, setList] = useState<MapMoment[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api.momentPlacesMap().then(setList, () => setFailed(true));
  }, []);

  useEffect(() => {
    if (!list?.length) return;
    let cancelled = false;
    let map: import('maplibre-gl').Map | null = null;
    const el = host.current as unknown as HTMLElement | null;
    if (!el) return;
    const gs = groups(list);
    const fmt = new Intl.DateTimeFormat(currentLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
    void Promise.all([
      import('maplibre-gl'),
      Promise.all(list.map((m) => (m.media_path ? api.photoUrl(m.media_path).catch(() => null) : Promise.resolve(null)))),
    ]).then(([{ default: maplibregl }, urls]) => {
      if (cancelled) return;
      const urlOf = new Map(list.map((m, i) => [m.id, urls[i]]));
      map = new maplibregl.Map({ container: el, style: MAP_STYLE, center: [gs[0].lng, gs[0].lat], zoom: 3, attributionControl: { compact: true }, cooperativeGestures: !layout.desktop });
      map.on('style.load', () => map && applyBrandTheme(map, 'soft'));
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

      for (const g of gs) {
        const top = g.items[0];
        const url = urlOf.get(top.id);
        const name = top.label || t('moment.place.marked');
        const card = document.createElement('button');
        card.type = 'button';
        card.setAttribute('aria-label', `${name}. ${t('moment.place.count', { count: g.items.length })}`);
        card.style.cssText = `position:relative;padding:0;border:0;background:transparent;cursor:pointer;display:flex;flex-direction:column;align-items:center;`;
        const face = url
          ? `<img src="${esc(url)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block"/>`
          : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;padding:6px;box-sizing:border-box;font:600 11px/1.25 Manrope,system-ui;color:${colors.primaryText};text-align:center;overflow:hidden">${esc((top.body || '♡').slice(0, 40))}</div>`;
        const stack = g.items.length > 1
          ? `<div style="position:absolute;inset:0;transform:rotate(6deg) translate(4px,2px);background:#fff;border-radius:14px;box-shadow:0 2px 8px rgba(0,0,0,.18)"></div>`
          : '';
        const badge = g.items.length > 1
          ? `<span style="position:absolute;top:-8px;right:-8px;min-width:22px;height:22px;border-radius:11px;background:${colors.primary};color:#fff;font:700 12px/22px Manrope,system-ui;text-align:center;padding:0 6px;box-sizing:border-box;border:2px solid #fff">${g.items.length}</span>`
          : '';
        card.innerHTML = `
          <div style="position:relative;width:64px;height:64px">
            ${stack}
            <div style="position:absolute;inset:0;border-radius:14px;overflow:hidden;border:3px solid #fff;background:${colors.blush};box-shadow:0 3px 10px rgba(0,0,0,.25)">${face}</div>
            ${badge}
          </div>
          <div style="width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-top:8px solid #fff;filter:drop-shadow(0 2px 1px rgba(0,0,0,.15))"></div>
          ${top.label ? `<span style="margin-top:2px;max-width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:600 12px/16px Manrope,system-ui;color:#352A30;background:rgba(255,255,255,.92);padding:1px 7px;border-radius:9px">${esc(top.label)}</span>` : ''}`;

        if (g.items.length === 1) {
          card.addEventListener('click', () => router.push(`/moment/${top.id}`));
        } else {
          const box = document.createElement('div');
          box.style.cssText = 'display:flex;flex-direction:column;gap:8px;max-height:260px;overflow:auto;min-width:200px';
          for (const m of g.items) {
            const u = urlOf.get(m.id);
            const who = m.author_id === myId ? you : partnerName;
            const row = document.createElement('button');
            row.type = 'button';
            row.setAttribute('aria-label', `${t('moment.place.open')}: ${who}, ${fmt.format(new Date(m.published_at))}`);
            row.style.cssText = 'display:flex;gap:10px;align-items:center;border:0;background:transparent;padding:2px;cursor:pointer;text-align:left';
            row.innerHTML = `${u ? `<img src="${esc(u)}" alt="" style="width:44px;height:44px;border-radius:10px;object-fit:cover"/>` : `<span style="width:44px;height:44px;border-radius:10px;background:${colors.blush};display:inline-block"></span>`}
              <span style="font:13px/1.3 Manrope,system-ui;color:#352A30"><b>${esc(who)}</b> · ${esc(fmt.format(new Date(m.published_at)))}<br/>${esc((m.body || '').slice(0, 50))}</span>`;
            row.addEventListener('click', () => router.push(`/moment/${m.id}`));
            box.appendChild(row);
          }
          const popup = new maplibregl.Popup({ offset: 36, closeButton: true, maxWidth: '260px' }).setDOMContent(box);
          card.addEventListener('click', (e) => { e.stopPropagation(); popup.setLngLat([g.lng, g.lat]).addTo(map!); });
        }
        new maplibregl.Marker({ element: card, anchor: 'bottom' }).setLngLat([g.lng, g.lat]).addTo(map);
      }
      if (gs.length > 1) {
        const lons = gs.map((g) => g.lng);
        const lats = gs.map((g) => g.lat);
        map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: { top: 120, bottom: 60, left: 70, right: 70 }, maxZoom: 13, duration: 0 });
      } else map.jumpTo({ center: [gs[0].lng, gs[0].lat], zoom: 12 });
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [list, myId, partnerName, you, t, layout.desktop]);

  if (failed) return <Text style={type.caption}>{t('common.offline')}</Text>;
  if (!list) return null;
  if (!list.length) return <EmptyState icon="pin" text={t('moment.place.mapEmpty')} />;
  return (
    <View style={{ gap: space.sm }}>
      <View
        ref={host as never}
        accessibilityRole="none"
        style={{ width: '100%', height: layout.desktop ? 620 : 480, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.beige }}
      />
      <Text style={type.caption}>{t('moment.place.count', { count: list.length })}</Text>
    </View>
  );
}
