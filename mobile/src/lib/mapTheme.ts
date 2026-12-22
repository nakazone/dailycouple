// Mapas com a cara do DailyCouple (Naka, 22/12/2026; referência: Couple360). O estilo Positron
// do OpenFreeMap é recolorido na hora: cores naturais e suaves (água azul, áreas verdes, terra
// clara) para manter a impressão de mapa de verdade, com divisas no rosé da marca.
// "clean" (capa do casal): divisas de países e estados, rios, estradas, áreas verdes e nomes de
// lugares e mares, sem nomes de ruas, pontos nem prédios. "soft" (lugar, momentos, localização): tudo.
import type { Map as MlMap } from 'maplibre-gl';
import { scheme } from '../theme';

// Relevo (Naka, 22/12/2026: "a estilização do mapa ainda não está suficiente"): sombras das
// montanhas em rosé, a partir dos tiles de elevação abertos do AWS Open Data (Terrarium, sem chave).
const DEM_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const RELIEF = scheme === 'dark'
  ? { shadow: '#0E0A0C', highlight: '#5A4350', accent: '#3A2A31' }
  : { shadow: '#8E5470', highlight: '#FFFFFF', accent: '#D9AFC0' };

const PALETTE = scheme === 'dark'
  ? { land: '#252024', green: '#26332A', water: '#1C2F3C', country: '#B06A84', state: '#7E4F61', road: '#3A3236', roadMajor: '#4A3B41', building: '#2F282C', text: '#CDBDC4', waterText: '#8FB2C7', halo: '#252024' }
  : { land: '#FAF4EC', green: '#D6E8CB', water: '#A9D3EC', country: '#C9879C', state: '#D7A3B5', road: '#FFFFFF', roadMajor: '#F1DDD8', building: '#EDE6DF', text: '#6E5C64', waterText: '#5D86A0', halo: '#FFFFFF' };

const GREEN = /park|wood|forest|grass|nature|farmland|cemetery|golf|pitch|scrub|meadow/;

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
        else if (/aeroway/.test(key)) paint('fill-color', PALETTE.building);
        else if (GREEN.test(key)) {
          paint('fill-color', PALETTE.green);
          paint('fill-opacity', 0.75);
        }
        else paint('fill-color', PALETTE.land);
        if (map.getPaintProperty(id, 'fill-outline-color') !== undefined) paint('fill-outline-color', 'rgba(0,0,0,0)');
      } else if (layer.type === 'line') {
        // Divisas de países e estados bem visíveis (Naka, 22/12/2026), no rosé da marca.
        if (/boundary_state|admin_level_4|state/.test(key)) {
          paint('line-color', PALETTE.state);
          paint('line-opacity', 1);
          paint('line-width', ['interpolate', ['linear'], ['zoom'], 2, 0.8, 6, 1.2, 12, 2]);
        } else if (/boundary|admin/.test(key) || id === 'b') {
          paint('line-color', PALETTE.country);
          paint('line-opacity', 1);
          paint('line-width', ['interpolate', ['linear'], ['zoom'], 2, 1.1, 6, 1.6, 12, 2.6]);
          if (map.getPaintProperty(id, 'line-blur') !== undefined) paint('line-blur', 0);
        } else if (/waterway|river/.test(key)) paint('line-color', PALETTE.water);
        else if (/motorway|trunk|major/.test(key)) paint('line-color', PALETTE.roadMajor);
        else if (/railway/.test(key)) mode === 'clean' ? hide() : paint('line-color', PALETTE.roadMajor);
        else paint('line-color', PALETTE.road);
      } else if (layer.type === 'symbol') {
        // Nomes de lugares e de águas sempre; nomes de ruas e pontos só nos mapas de lugar.
        const place = /^place/.test(id) || src === 'place';
        const water = /water_name/.test(key);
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
  addRelief(map, mode);
}

function addRelief(map: MlMap, mode: 'clean' | 'soft') {
  try {
    if (map.getLayer('dc-relief')) return;
    if (!map.getSource('dc-dem')) {
      map.addSource('dc-dem', { type: 'raster-dem', tiles: [DEM_TILES], tileSize: 256, maxzoom: 12, encoding: 'terrarium', attribution: 'Mapzen, AWS Open Data' });
    }
    // Logo abaixo da água (o fundo do mar fica liso) e abaixo das áreas verdes, que ficam um
    // pouco transparentes para o relevo aparecer por baixo.
    const layers = map.getStyle()?.layers ?? [];
    const firstLine = layers.find((l) => (l.type === 'fill' && /water|ocean/.test(`${(l as { 'source-layer'?: string })['source-layer'] ?? ''} ${l.id}`)) || l.type === 'line' || l.type === 'symbol');
    map.addLayer({
      id: 'dc-relief',
      type: 'hillshade',
      source: 'dc-dem',
      paint: {
        'hillshade-shadow-color': RELIEF.shadow,
        'hillshade-highlight-color': RELIEF.highlight,
        'hillshade-accent-color': RELIEF.accent,
        'hillshade-exaggeration': mode === 'clean' ? 0.8 : 0.35,
      },
    }, firstLine?.id);
  } catch {
    // Sem relevo o mapa continua funcionando.
  }
}
