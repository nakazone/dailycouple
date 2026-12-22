// Mapas com a cara do DailyCouple (Naka, 22/12/2026, referência: Couple360): o estilo
// Positron do OpenFreeMap é recolorido na hora com a paleta da marca (terra creme, água rosada,
// divisas rosé). "clean" tira ruas e nomes (fundo da capa do casal); "soft" mantém as ruas e
// os nomes em tons suaves (mapas de lugar, momentos e localização).
import type { Map as MlMap } from 'maplibre-gl';
import { scheme } from '../theme';

const PALETTE = scheme === 'dark'
  ? { land: '#2A2025', landAlt: '#30252A', water: '#3D2733', boundary: '#6A4253', road: '#3A2D33', building: '#33282D', text: '#C4B3BA', halo: '#2A2025' }
  : { land: '#FFF8F5', landAlt: '#FCEFEA', water: '#F5D7E1', boundary: '#E9B3C4', road: '#FFFFFF', building: '#F7E6E3', text: '#8A6F7A', halo: '#FFF8F5' };

export function applyBrandTheme(map: MlMap, mode: 'clean' | 'soft' = 'soft') {
  const style = map.getStyle();
  for (const layer of style?.layers ?? []) {
    const src = (layer as { 'source-layer'?: string })['source-layer'] ?? '';
    const id = layer.id;
    const hide = () => map.setLayoutProperty(id, 'visibility', 'none');
    try {
      if (layer.type === 'background') map.setPaintProperty(id, 'background-color', PALETTE.land);
      else if (layer.type === 'fill') {
        if (src === 'water' || /water|ocean/.test(id)) map.setPaintProperty(id, 'fill-color', PALETTE.water);
        else if (src === 'building' || /building/.test(id)) mode === 'clean' ? hide() : map.setPaintProperty(id, 'fill-color', PALETTE.building);
        else if (src === 'aeroway' || /aeroway/.test(id)) hide();
        else map.setPaintProperty(id, 'fill-color', /land$|^land\b/.test(id) ? PALETTE.land : PALETTE.landAlt);
        if (map.getPaintProperty(id, 'fill-outline-color') !== undefined) map.setPaintProperty(id, 'fill-outline-color', 'rgba(0,0,0,0)');
      } else if (layer.type === 'line') {
        if (src === 'boundary' || /boundary|admin/.test(id) || id === 'b') map.setPaintProperty(id, 'line-color', PALETTE.boundary);
        else if (src === 'waterway' || /waterway|river/.test(id)) mode === 'clean' ? hide() : map.setPaintProperty(id, 'line-color', PALETTE.water);
        else if (mode === 'clean') hide();
        else map.setPaintProperty(id, 'line-color', PALETTE.road);
      } else if (layer.type === 'symbol') {
        if (mode === 'clean') hide();
        else {
          map.setPaintProperty(id, 'text-color', PALETTE.text);
          map.setPaintProperty(id, 'text-halo-color', PALETTE.halo);
        }
      }
    } catch {
      // Camada sem a propriedade: segue com o resto.
    }
  }
}
