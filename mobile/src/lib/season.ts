// Estação do ano e datas especiais para a decoração leve do Hoje (benchmark: Cozy Couples muda a cada estação).
// Hemisfério pelo fuso: casais a distância podem estar em estações opostas.

export type Season = 'summer' | 'autumn' | 'winter' | 'spring';
export type Special = 'holidays' | 'valentines' | 'namorados' | null;

const SOUTH = /^(America\/(Sao_Paulo|Bahia|Fortaleza|Recife|Belem|Maceio|Araguaina|Santarem|Noronha|Cuiaba|Campo_Grande|Porto_Velho|Rio_Branco|Manaus|Argentina\/.*|Buenos_Aires|Montevideo|Asuncion|Santiago|Punta_Arenas|La_Paz|Lima)|Australia\/.*|Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea)|Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone|Maseru|Mbabane|Luanda|Lubumbashi|Blantyre|Dar_es_Salaam)|Indian\/(Mauritius|Reunion|Antananarivo))$/;

export function isSouthern(zone: string) {
  return SOUTH.test(zone);
}

/** Estação meteorológica (meses inteiros), invertida no hemisfério sul. */
export function seasonFor(month: number, zone: string): Season {
  const north: Season = month === 12 || month <= 2 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'autumn';
  if (!isSouthern(zone)) return north;
  return ({ winter: 'summer', summer: 'winter', spring: 'autumn', autumn: 'spring' } as const)[north];
}

export function specialFor(month: number, day: number, locale: string): Special {
  if ((month === 12 && day >= 20) || (month === 1 && day <= 6)) return 'holidays';
  if (locale === 'pt-BR' ? month === 6 && day === 12 : month === 2 && day === 14) return locale === 'pt-BR' ? 'namorados' : 'valentines';
  return null;
}
