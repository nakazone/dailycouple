// Mapas com a cara do DailyCouple (Naka, 22/12/2026; referência: Couple360). O estilo Positron
// do OpenFreeMap é recolorido na hora: cores naturais e suaves (água azul, áreas verdes, terra
// clara) para manter a impressão de mapa de verdade, com divisas no rosé da marca.
// "clean" (capa do casal): só nomes de países, estados, cidades e mares, e as estradas principais
// bem leves. "soft" (lugar, momentos, localização): ruas e nomes, em tons suaves.
import type { Map as MlMap } from 'maplibre-gl';
import { scheme } from '../theme';

const PALETTE = scheme === 'dark'
  ? { land: '#252024', green: '#26332A', water: '#1C2F3C', boundary: '#8A5266', road: '#3A3236', roadMajor: '#4A3B41', building: '#2F282C', text: '#CDBDC4', waterText: '#8FB2C7', halo: '#252024' }
  : { land: '#F7F3EE', green: '#DDEBD5', water: '#BCD9EA', boundary: '#DDA0B4', road: '#FFFFFF', roadMajor: '#F6E3DF', building: '#EDE6DF', text: '#6E5C64', waterText: '#5D86A0', halo: '#FFFFFF' };

const GREEN = /park|wood|forest|grass|landcover|nature|farmland|cemetery|golf|pitch|scrub|meadow/;

export function applyBrandTheme(map: MlMap, mode: 'clean' | 'soft' = 'soft') {
  for (const layer of map.getStyle()?.layers ?? []) {
    const src = (layer as { 'source-layer'?: string })['source-layer'] ?? '';
    const id = layer.id;
    const key = `${src} ${id}`;
    const hide = () => map.setLayoutProperty(id, 'visibility', 'none');
    const paint = (k: string, v: unknown) => map.setPaintProperty(id, k, v);
    try {
      if (layer.type === 'background') paint('background-color', PALETTE.land);
      else if (layer.type === 'fill') {
        if (/water|ocean/.test(key)) paint('fill-color', PALETTE.water);
        else if (/building/.test(key)) mode === 'clean' ? hide() : paint('fill-color', PALETTE.building);
        else if (/aeroway/.test(key)) mode === 'clean' ? hide() : paint('fill-color', PALETTE.building);
        else if (GREEN.test(key) && !/^landcover$/.test(id)) paint('fill-color', PALETTE.green);
        else if (id === 'landcover') paint('fill-color', PALETTE.land);
        else paint('fill-color', PALETTE.land);
        if (map.getPaintProperty(id, 'fill-outline-color') !== undefined) paint('fill-outline-color', 'rgba(0,0,0,0)');
      } else if (layer.type === 'line') {
        if (/boundary|admin/.test(key) || id === 'b') paint('line-color', PALETTE.boundary);
        else if (/waterway|river/.test(key)) paint('line-color', PALETTE.water);
        else if (/motorway|trunk|highway_major|major/.test(key)) paint('line-color', PALETTE.roadMajor);
        else if (mode === 'clean') hide();
        else paint('line-color', PALETTE.road);
      } else if (layer.type === 'symbol') {
        const place = /place|country|state|city|continent/.test(key);
        const water = /water_name|water|ocean|sea|marine/.test(key);
        if (mode === 'clean' && !place && !water) hide();
        else {
          paint('text-color', water ? PALETTE.waterText : PALETTE.text);
          paint('text-halo-color', PALETTE.halo);
        }
      }
    } catch {
      // Camada sem a propriedade: segue com o resto.
    }
  }
}
