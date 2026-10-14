/**
 * Utilitários para parsing, formatação e manipulação de endereços brasileiros
 */
import { DeliveryRadiusTier, DeliveryHexagonZone, DeliveryZoneMode } from '../types';
import { findMatchingHexagon } from './hexagonUtils';

export interface ParsedAddress {
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  complemento: string;
}

const BRAZILIAN_UFS = new Set([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
]);

export function normalizeAddressForDistance(raw: string): string {
  let text = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, ''); // remove diacritics

  text = text
    .replace(/\bxxi\b/g, '21')
    .replace(/\bxx\b/g, '20')
    .replace(/\bxix\b/g, '19')
    .replace(/\bxviii\b/g, '18')
    .replace(/\bxvii\b/g, '17')
    .replace(/\bxvi\b/g, '16')
    .replace(/\bxv\b/g, '15')
    .replace(/\bxiv\b/g, '14')
    .replace(/\bxiii\b/g, '13')
    .replace(/\bxii\b/g, '12')
    .replace(/\bxi\b/g, '11')
    .replace(/\bx\b/g, '10')
    .replace(/\bix\b/g, '9')
    .replace(/\bviii\b/g, '8')
    .replace(/\bvii\b/g, '7')
    .replace(/\bvi\b/g, '6')
    .replace(/\bv\b/g, '5')
    .replace(/\biv\b/g, '4')
    .replace(/\biii\b/g, '3')
    .replace(/\bii\b/g, '2')
    .replace(/\bi\b/g, '1');

  text = text
    .replace(/\b(rua|r\.|avenida|av\.|alameda|al\.|praça|praca|pça|travessa|trv\.)\b/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}
export function extractValidCep(addressCep: string, combinedAddress: string): string {
  const explicitCep = (addressCep || '').replace(/\D/g, '');
  if (explicitCep.length >= 5) {
    return explicitCep.slice(0, 8);
  }
  const cepMatch = (combinedAddress || '').match(/\b(\d{5})[-\s]?(\d{3})\b/);
  if (cepMatch) {
    return cepMatch[1] + cepMatch[2];
  }
  return '';
}

export function isStreetPrefix(str: string) {
  const norm = (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  return /^(?:rua|r\b|r\.|avenida|av\b|av\.|alameda|al\b|al\.|travessa|trav\b|trav\.|praca|praça|prc\b|rodovia|rod\b|rod\.|estrada|estr\b|estr\.|largo|lrg\b|est\b)/i.test(norm);
}

export function isNeighborhoodOrPrefix(str: string) {
  const norm = (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  if (isStreetPrefix(norm)) return true;
  return /^(?:vila|v\b|v\.|jardim|jd\b|jd\.|bairro|b\b|centro|parque|pq\b|pq\.|balneario|baln\b|praia|morro|alto|altos|chacara|ch\b|fazenda|estancia|reserva|residencial|res\b|condominio|cond\b|setor|st\b|zona|gleba|loteamento|recanto|sitio|nucleo|distrito|est\b|florida|mirim)/i.test(norm);
}

export function extractAddressCityAndState(raw: string) {
  if (!raw) return { city: 'mongagua', state: 'SP' };
  const clean = raw.trim();

  let state = 'SP';
  const validUFs = [
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
    'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
    'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
  ];
  const ufMatch = clean.match(/(?:[-–—,/]|\b)\s*([A-Za-z]{2})\s*(?:,\s*\d{5}|\s*-\s*\d{5}|$|\s*Brasil)/i);
  if (ufMatch && validUFs.includes(ufMatch[1].toUpperCase())) {
    state = ufMatch[1].toUpperCase();
  }

  let city = '';
  const cityUfMatch = clean.match(/[-–—,]\s*([^,-–—\d]+?)\s*[-–—/]\s*[A-Za-z]{2}\b/i);
  if (cityUfMatch) {
    const cand = cityUfMatch[1].trim();
    if (cand && cand.length >= 2 && !isNeighborhoodOrPrefix(cand)) {
      city = cand;
    }
  }

  const cleanLower = clean.toLowerCase();
  if (!city) {
    if (cleanLower.includes('mongagua') || cleanLower.includes('mongaguá')) {
      city = 'Mongaguá';
    } else if (cleanLower.includes('praia grande')) {
      city = 'Praia Grande';
    } else if (cleanLower.includes('itanhaem') || cleanLower.includes('itanhaém')) {
      city = 'Itanhaém';
    } else if (cleanLower.includes('santos')) {
      city = 'Santos';
    } else if (cleanLower.includes('sao vicente') || cleanLower.includes('são vicente')) {
      city = 'São Vicente';
    }
  }

  if (!city) {
    const parts = clean.split(/[-–—,]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i].replace(/\d{5}.*$/, '').replace(/^[A-Z]{2}$/i, '').trim();
        if (p.length >= 3 && !/^\d+$/.test(p) && !/brasil/i.test(p) && !isNeighborhoodOrPrefix(p)) {
          city = p;
          break;
        }
      }
    }
  }

  return { city: (city || 'mongagua').toLowerCase(), state };
}

/**
 * Faz o parsing inteligente de uma string de endereço em partes estruturadas.
 * Exemplo: "Av. Ana Costa, 123, Gonzaga, Santos - SP, Apto 42"
 * Exemplo: "Av São Paulo 10000"
 * Exemplo: "Rua das Palmeiras, 450 - Centro, Curitiba - PR"
 */
export function parseAddressString(rawInput: string): ParsedAddress {
  const result: ParsedAddress = {
    rua: '',
    numero: '',
    bairro: '',
    cidade: '',
    uf: '',
    cep: '',
    complemento: '',
  };

  if (!rawInput || typeof rawInput !== 'string') return result;

  let text = rawInput.trim();

  // 1. Extrair CEP se presente (ex: 11060-001 ou 11060001)
  const cepMatch = text.match(/\b(\d{5}-?\d{3})\b/);
  if (cepMatch) {
    result.cep = cepMatch[1].length === 8 ? `${cepMatch[1].slice(0, 5)}-${cepMatch[1].slice(5)}` : cepMatch[1];
    text = text.replace(cepMatch[0], '').replace(/cep:?\s*/i, '').trim();
  }

  // 2. Extrair Complemento se presente (ex: Apto 23, Bloco B, Casa 2, Fundos)
  const compMatch = text.match(/\b(apto|apt|apartamento|bloco|bl|casa|fundos|frente|sala|cj|conjunto|sobrado)\s*[:.]?\s*([a-zA-Z0-9\-_]+)?/i);
  if (compMatch) {
    result.complemento = compMatch[0].trim();
    text = text.replace(compMatch[0], '').trim();
  }

  // 3. Extrair UF do final (ex: "- SP", ", SP", " SP")
  const ufMatch = text.match(/[-,\s]+([a-zA-Z]{2})\s*$/);
  if (ufMatch && BRAZILIAN_UFS.has(ufMatch[1].toUpperCase())) {
    result.uf = ufMatch[1].toUpperCase();
    text = text.slice(0, text.length - ufMatch[0].length).trim();
  }

  // Limpar pontuações residuais nas pontas
  text = text.replace(/^[,-\s]+|[,-\s]+$/g, '');

  // 4. Dividir por vírgula ou traço se houver múltiplas partes
  if (text.includes(',') || text.includes(' - ')) {
    const parts = text
      .split(/,|\s+-\s+/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (parts.length >= 1) {
      result.rua = parts[0];
    }

    if (parts.length === 2) {
      // Ex: "Av São Paulo, 10000" ou "Av São Paulo, Gonzaga"
      const p1 = parts[1];
      if (/^n[ºo°]?\s*\d+/i.test(p1) || /^\d+[a-zA-Z]?$/.test(p1) || /^s\/?n$/i.test(p1)) {
        result.numero = p1.replace(/^n[ºo°]?\s*/i, '');
      } else {
        result.bairro = p1;
      }
    } else if (parts.length === 3) {
      // Ex: "Av São Paulo, 10000, Gonzaga" ou "Av São Paulo, 10000, Santos"
      result.numero = parts[1].replace(/^n[ºo°]?\s*/i, '');
      result.bairro = parts[2];
    } else if (parts.length >= 4) {
      // Ex: "Av São Paulo, 10000, Gonzaga, Santos"
      result.numero = parts[1].replace(/^n[ºo°]?\s*/i, '');
      result.bairro = parts[2];
      result.cidade = parts[3];
    }
  } else {
    // String direta sem vírgula, ex: "av são paulo 10.000" ou "Rua Augusta 500"
    const numberAtEndMatch = text.match(/^(.+?)(?:\s+(?:n[ºo°]?\s*)?)(\d+[\.\d]*[a-zA-Z]?|s\/?n)$/i);
    if (numberAtEndMatch) {
      result.rua = numberAtEndMatch[1].trim();
      result.numero = numberAtEndMatch[2].trim();
    } else {
      result.rua = text;
    }
  }

  return result;
}

/**
 * Formata um objeto de endereço para exibição na tela sem duplicidades ou rótulos artificiais
 */
// Extrai cidade e estado do endereço da loja para servir de fallback confiável
export function extractStoreCityAndState(storeAddress?: string): { cidade: string; estado: string; fullCityState: string } {
  if (!storeAddress || !storeAddress.trim()) {
    return { cidade: 'Mongaguá', estado: 'SP', fullCityState: 'Mongaguá - SP' };
  }
  const clean = storeAddress.trim();

  // Tenta capturar "Cidade - UF" ou "Cidade / UF" no final do endereço
  const match = clean.match(/[,–—\-]\s*([A-Za-zÀ-ÿ\s.'’]+?)\s*[-/]\s*([A-Za-z]{2})(?:\s*[,–—\-]\s*(?:CEP\s*)?\d{5}-?\d{3})?(?:\s*,\s*Brasil)?$/i);
  if (match) {
    const cand = match[1].trim();
    const uf = match[2].trim().toUpperCase();
    if (BRAZILIAN_UFS.has(uf) && cand.length >= 2 && !isNeighborhoodOrPrefix(cand)) {
      return { cidade: cand, estado: uf, fullCityState: `${cand} - ${uf}` };
    }
  }

  // Tenta capturar cidades conhecidas na string
  const cleanLower = clean.toLowerCase();
  let foundCity = '';
  if (cleanLower.includes('mongagua') || cleanLower.includes('mongaguá')) foundCity = 'Mongaguá';
  else if (cleanLower.includes('praia grande')) foundCity = 'Praia Grande';
  else if (cleanLower.includes('itanhaem') || cleanLower.includes('itanhaém')) foundCity = 'Itanhaém';
  else if (cleanLower.includes('santos')) foundCity = 'Santos';
  else if (cleanLower.includes('sao vicente') || cleanLower.includes('são vicente')) foundCity = 'São Vicente';
  else if (cleanLower.includes('sao paulo') || cleanLower.includes('são paulo')) foundCity = 'São Paulo';

  let uf = 'SP';
  const ufMatch = clean.match(/(?:[-–—,/]|\b)\s*([A-Za-z]{2})\s*(?:$|\s*Brasil)/i);
  if (ufMatch && BRAZILIAN_UFS.has(ufMatch[1].toUpperCase())) {
    uf = ufMatch[1].toUpperCase();
  }

  const finalCity = foundCity || 'Mongaguá';
  return { cidade: finalCity, estado: uf, fullCityState: `${finalCity} - ${uf}` };
}

/**
 * Formata o endereço de entrega para exibição ou compartilhamento.
 * Pode incluir cidade, estado, CEP e complementos.
 */
export function formatDeliveryAddress(
  endereco?: {
    rua?: string;
    numero?: string;
    bairro?: string;
    cidade?: string;
    cep?: string;
    complemento?: string;
    referencia?: string;
  } | null,
  storeAddress?: string,
  options: {
    includeCity?: boolean;
    includeCep?: boolean;
    includeComplement?: boolean;
    includeReference?: boolean;
  } = {}
): string {
  if (!endereco) return '';
  const rua = (endereco.rua || '').trim();
  const numero = (endereco.numero || '').trim();
  const bairro = (endereco.bairro || '').trim();

  if (!rua) return '';

  const isBairroGeneric =
    !bairro ||
    bairro.toLowerCase() === 'bairro' ||
    bairro.toLowerCase() === 'endereço completo' ||
    bairro.toLowerCase() === 'endereco completo';

  const isNumeroGeneric = !numero || numero.toUpperCase() === 'S/N';
  const ruaAlreadyHasNumber = /\d+/.test(rua);

  let formatted = rua;

  // Se a rua não tem número explicitamente e foi informado um número real
  if (!isNumeroGeneric && !rua.includes(numero)) {
    formatted += `, Nº ${numero}`;
  } else if (isNumeroGeneric && !ruaAlreadyHasNumber) {
    formatted += ', S/N';
  }

  // Adiciona o bairro se for um bairro real
  if (!isBairroGeneric) {
    formatted += ` - ${bairro}`;
  }

  // Adiciona Cidade e Estado se solicitado ou padrão
  if (options.includeCity !== false) {
    const storeInfo = extractStoreCityAndState(storeAddress);
    let cidadeStr = (endereco.cidade || '').trim();
    if (cidadeStr) {
      const hasUf = /[-/]\s*[A-Za-z]{2}/.test(cidadeStr);
      if (!hasUf && storeInfo.estado) {
        cidadeStr = `${cidadeStr} - ${storeInfo.estado}`;
      }
      formatted += `, ${cidadeStr}`;
    } else if (storeInfo.fullCityState) {
      formatted += `, ${storeInfo.fullCityState}`;
    }
  }

  // Adiciona Complemento
  if (options.includeComplement && endereco.complemento && endereco.complemento.trim()) {
    formatted += ` (${endereco.complemento.trim()})`;
  }

  // Adiciona Referência
  if (options.includeReference && endereco.referencia && endereco.referencia.trim()) {
    formatted += ` • Ref: ${endereco.referencia.trim()}`;
  }

  // Adiciona CEP
  if (options.includeCep && endereco.cep && endereco.cep.trim()) {
    const cleanCep = endereco.cep.replace(/\D/g, '');
    const formattedCep = cleanCep.length === 8 ? `${cleanCep.slice(0, 5)}-${cleanCep.slice(5)}` : endereco.cep.trim();
    formatted += ` (CEP ${formattedCep})`;
  }

  return formatted;
}

/**
 * Gera a query de busca precisa para o Google Maps / Waze.
 * Garante SEMPRE rua, número, bairro, cidade, estado e país para evitar ambiguidades de cidades homônimas.
 */
export function getGoogleMapsAddressQuery(
  endereco?: {
    rua?: string;
    numero?: string;
    bairro?: string;
    cidade?: string;
    cep?: string;
  } | null,
  storeAddress?: string
): string {
  if (!endereco) return '';
  const parts: string[] = [];

  const rua = (endereco.rua || '').trim();
  const numero = (endereco.numero || '').trim();
  const bairro = (endereco.bairro || '').trim();

  // 1. Rua e Número
  if (rua) {
    let logradouro = rua;
    const ruaHasNum = /\d+/.test(rua);
    if (numero && numero.toUpperCase() !== 'S/N' && !rua.includes(numero)) {
      logradouro += `, ${numero}`;
    } else if (!ruaHasNum && numero.toUpperCase() === 'S/N') {
      logradouro += ', S/N';
    }
    parts.push(logradouro);
  }

  // 2. Bairro
  const isBairroGeneric =
    !bairro ||
    bairro.toLowerCase() === 'bairro' ||
    bairro.toLowerCase() === 'endereço completo' ||
    bairro.toLowerCase() === 'endereco completo';

  if (!isBairroGeneric) {
    parts.push(bairro);
  }

  // 3. Cidade e Estado (resolvido do pedido ou com fallback da loja)
  const storeInfo = extractStoreCityAndState(storeAddress);
  let cidadeStr = (endereco.cidade || '').trim();

  if (cidadeStr) {
    const hasUf = /[-/]\s*[A-Za-z]{2}/.test(cidadeStr);
    if (!hasUf && storeInfo.estado) {
      cidadeStr = `${cidadeStr} - ${storeInfo.estado}`;
    }
    parts.push(cidadeStr);
  } else if (storeInfo.fullCityState) {
    parts.push(storeInfo.fullCityState);
  }

  // 4. CEP
  if (endereco.cep && endereco.cep.trim()) {
    const cleanCep = endereco.cep.replace(/\D/g, '');
    if (cleanCep.length === 8) {
      parts.push(`CEP ${cleanCep.slice(0, 5)}-${cleanCep.slice(5)}`);
    } else {
      parts.push(`CEP ${endereco.cep.trim()}`);
    }
  }

  // 5. País (Brasil)
  parts.push('Brasil');

  return parts.join(', ');
}

/**
 * Gera URL oficial e precisa de busca e navegação no Google Maps
 */
export function getGoogleMapsUrl(
  endereco?: {
    rua?: string;
    numero?: string;
    bairro?: string;
    cidade?: string;
    cep?: string;
    latitude?: number;
    longitude?: number;
  } | null,
  storeAddress?: string
): string {
  if (!endereco) return 'https://www.google.com/maps';

  // Se tiver latitude e longitude válidas
  if (
    typeof endereco.latitude === 'number' &&
    typeof endereco.longitude === 'number' &&
    !isNaN(endereco.latitude) &&
    !isNaN(endereco.longitude) &&
    (Math.abs(endereco.latitude) > 0.001 || Math.abs(endereco.longitude) > 0.001)
  ) {
    return `https://www.google.com/maps/search/?api=1&query=${endereco.latitude},${endereco.longitude}`;
  }

  const query = getGoogleMapsAddressQuery(endereco, storeAddress);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query || 'Brasil')}`;
}

/**
 * Gera URL de navegação direta no Waze
 */
export function getWazeUrl(
  endereco?: {
    rua?: string;
    numero?: string;
    bairro?: string;
    cidade?: string;
    cep?: string;
    latitude?: number;
    longitude?: number;
  } | null,
  storeAddress?: string
): string {
  if (!endereco) return 'https://waze.com';

  if (
    typeof endereco.latitude === 'number' &&
    typeof endereco.longitude === 'number' &&
    !isNaN(endereco.latitude) &&
    !isNaN(endereco.longitude) &&
    (Math.abs(endereco.latitude) > 0.001 || Math.abs(endereco.longitude) > 0.001)
  ) {
    return `https://waze.com/ul?ll=${endereco.latitude},${endereco.longitude}&navigate=yes`;
  }

  const query = getGoogleMapsAddressQuery(endereco, storeAddress);
  return `https://waze.com/ul?q=${encodeURIComponent(query)}&navigate=yes`;
}

// Known neighborhood coordinate map for Baixada Santista (Mongaguá, Praia Grande, Itanhaém)
export const KNOWN_NEIGHBORHOOD_COORDS: Record<string, { lat: number; lon: number }> = {
  'solemar': { lat: -24.0850, lon: -46.6020 },
  'pedreira': { lat: -24.0910, lon: -46.6180 },
  'centro': { lat: -24.0935, lon: -46.6245 },
  'vila oceanopolis': { lat: -24.0960, lon: -46.6320 },
  'oceanopolis': { lat: -24.0960, lon: -46.6320 },
  'vera cruz': { lat: -24.1020, lon: -46.6450 },
  'vila seabra': { lat: -24.10495, lon: -46.65934 },
  'jardim praia grande': { lat: -24.10495, lon: -46.65934 },
  'vila sao paulo': { lat: -24.1060, lon: -46.6630 },
  'vila atlantica': { lat: -24.1080, lon: -46.6670 },
  'jussara': { lat: -24.1100, lon: -46.6700 },
  'itaoca': { lat: -24.1130, lon: -46.6780 },
  'santa eugenia': { lat: -24.1150, lon: -46.6810 },
  'agenor de campos': { lat: -24.1180, lon: -46.6850 },
  'balneario america': { lat: -24.1250, lon: -46.6950 },
  'america': { lat: -24.1250, lon: -46.6950 },
  'balneario itaguai': { lat: -24.1300, lon: -46.7020 },
  'itaguai': { lat: -24.1300, lon: -46.7020 },
  'florida mirim': { lat: -24.1330, lon: -46.7063 },
  'balneario florida': { lat: -24.1350, lon: -46.7100 },
  'regina maria': { lat: -24.1380, lon: -46.7150 },
  'aguapeu': { lat: -24.1420, lon: -46.7250 },
  'balneario mar azul': { lat: -24.1450, lon: -46.7300 },
  'mar azul': { lat: -24.1450, lon: -46.7300 },
  // Praia Grande
  'canto do forte': { lat: -24.0150, lon: -46.4050 },
  'boqueirao': { lat: -24.0100, lon: -46.4150 },
  'guilhermina': { lat: -24.0180, lon: -46.4300 },
  'aviacao': { lat: -24.0220, lon: -46.4450 },
  'tupi': { lat: -24.0280, lon: -46.4600 },
  'ocian': { lat: -24.0350, lon: -46.4800 },
  'mirim': { lat: -24.0450, lon: -46.5100 },
  'maracana': { lat: -24.0550, lon: -46.5350 },
  'caicara': { lat: -24.0620, lon: -46.5550 },
  'real': { lat: -24.0720, lon: -46.5750 },
  // Itanhaém
  'suarao': { lat: -24.1550, lon: -46.7550 },
  'belas artes': { lat: -24.1900, lon: -46.8050 },
  'cibratel': { lat: -24.1980, lon: -46.8200 },
};

export function haversineDistanceCoords(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function findNeighborhoodCoord(text: string) {
  const norm = (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!norm) return null;
  for (const [name, coord] of Object.entries(KNOWN_NEIGHBORHOOD_COORDS)) {
    if (norm.includes(name)) return coord;
  }
  return null;
}

/**
 * Calcula a distância estimada e a taxa de entrega baseada no endereço e nos tiers de raio.
 * O CEP é um facilitador de endereço, mas o cálculo de distância baseia-se no endereço e número reais.
 */
export function getDeliveryRadiusInfo(
  fullAddress: string,
  addressRua: string,
  addressNumero: string,
  addressBairro: string,
  addressCidade: string,
  addressCep: string,
  tiers: DeliveryRadiusTier[],
  storeAddress: string = '',
  overrideDistanceKm?: number | null,
  options?: {
    modoZonas?: DeliveryZoneMode;
    hexagons?: DeliveryHexagonZone[];
    customerCoords?: { lat: number; lon: number } | null;
  }
) {
  const tiersList = tiers && tiers.length > 0 ? [...tiers].sort((a, b) => a.distanciaKm - b.distanciaKm) : [];
  const maxTierKm = tiersList.length > 0 ? tiersList[tiersList.length - 1].distanciaKm : 15;
  const modoZonas: DeliveryZoneMode = options?.modoZonas || 'aros';
  const hexagons = options?.hexagons || [];

  const combined = `${fullAddress} ${addressRua} ${addressNumero} ${addressBairro} ${addressCidade}`.trim();

  if (!combined && !addressRua.trim()) {
    const firstTier = tiersList[0] || { distanciaKm: 1, tempoMin: 35, taxa: 3.99 };
    return {
      distanceKm: 0,
      anelKm: 1,
      matchedTier: firstTier,
      isOutOfZone: false,
      hasAddressInput: false,
      fee: firstTier.taxa,
      tempoMin: firstTier.tempoMin,
      maxTierKm,
      modoZonas,
      matchedHexagon: null as DeliveryHexagonZone | null,
      isInsideHexagon: false,
      isBlockedByHexagon: false,
      hexagonReason: undefined as string | undefined,
    };
  }

  let distanceKm = 0;
  let detectedCustCoord: { lat: number; lon: number } | null = options?.customerCoords || null;

  if (typeof overrideDistanceKm === 'number' && overrideDistanceKm > 0) {
    distanceKm = overrideDistanceKm;
  } else {
    const kmMatch = combined.match(/(\d+(?:[.,]\d+)?)\s*km\b/i);
    if (kmMatch) {
      distanceKm = parseFloat(kmMatch[1].replace(',', '.'));
    } else {
      // Check if store and customer coordinates can be extracted from known neighborhoods
      const storeCoord = findNeighborhoodCoord(storeAddress) || KNOWN_NEIGHBORHOOD_COORDS['vila seabra'];
      const custCoord = findNeighborhoodCoord(addressBairro) || findNeighborhoodCoord(combined) || findNeighborhoodCoord(addressRua);
      if (!detectedCustCoord && custCoord) {
        detectedCustCoord = custCoord;
      }

      if (storeCoord && custCoord) {
        const directDist = haversineDistanceCoords(storeCoord.lat, storeCoord.lon, custCoord.lat, custCoord.lon);
        // Road driving factor in coastal area (avenue/highway navigation)
        distanceKm = Math.round(directDist * 1.38 * 10) / 10;
      } else {
        const parsedStore = extractAddressCityAndState(storeAddress);
        const parsedCustomer = extractAddressCityAndState(combined + ' ' + addressCidade);

        const storeCity = parsedStore.city;
        const customerCity = parsedCustomer.city || storeCity;

        const isLocalArea = !storeCity || !customerCity ||
          storeCity === customerCity ||
          storeCity.includes(customerCity) ||
          customerCity.includes(storeCity) ||
          storeCity.includes('mongagua') ||
          customerCity.includes('mongagua') ||
          customerCity.includes('praia grande') ||
          customerCity.includes('itanhaem');

        if (!isLocalArea && parsedStore.state && parsedCustomer.state && parsedStore.state !== parsedCustomer.state) {
          distanceKm = 25.0;
        } else if (!isLocalArea) {
          distanceKm = 18.0;
        } else {
          // Default local delivery radius estimation
          distanceKm = 4.0;
        }
      }
    }
  }

  // Ring ceiling matching: find smallest ring whose radius covers this distance
  distanceKm = Math.round(distanceKm * 10) / 10;
  const matchedTier = tiersList.find((t) => t.distanciaKm >= distanceKm) || null;
  let isOutOfZone = !matchedTier || distanceKm > maxTierKm;
  let fee = matchedTier ? matchedTier.taxa : (tiersList[tiersList.length - 1]?.taxa || 24.99);
  let tempoMin = matchedTier ? matchedTier.tempoMin : 90;

  // Hexagonal zone evaluation
  let matchedHexagon: DeliveryHexagonZone | null = null;
  let isInsideHexagon = false;
  let isBlockedByHexagon = false;
  let hexagonReason: string | undefined = undefined;

  if (detectedCustCoord) {
    matchedHexagon = findMatchingHexagon(detectedCustCoord.lat, detectedCustCoord.lon, hexagons);
  }

  if (modoZonas === 'hexagono') {
    // SOMENTE realiza entrega dentro do hexágono! O aro é apenas ilustrativo
    if (matchedHexagon) {
      isInsideHexagon = true;
      if (matchedHexagon.bloqueado) {
        isOutOfZone = true;
        isBlockedByHexagon = true;
        hexagonReason = `Região ${matchedHexagon.nome} com entregas temporariamente suspensas`;
        fee = 0;
      } else {
        isOutOfZone = false;
        fee = matchedHexagon.taxa;
        tempoMin = matchedHexagon.tempoMin || 50;
        hexagonReason = `Zona Hexagonal: ${matchedHexagon.nome} (Taxa: R$ ${matchedHexagon.taxa.toFixed(2).replace('.', ',')})`;
      }
    } else {
      // Fora de qualquer hexágono
      isOutOfZone = true;
      hexagonReason = 'Endereço fora da área de entrega autorizada (atendimento restrito aos hexágonos)';
    }
  } else if (modoZonas === 'hibrido') {
    // Híbrido: Aro calcula normalmente, MAS se o pino entrar no hexágono cobra o que está configurado
    if (matchedHexagon) {
      isInsideHexagon = true;
      if (matchedHexagon.bloqueado) {
        isOutOfZone = true;
        isBlockedByHexagon = true;
        hexagonReason = `Restrição de entrega na região ${matchedHexagon.nome}`;
      } else if (matchedHexagon.tipoPreco === 'adicional') {
        const baseAro = matchedTier ? matchedTier.taxa : (tiersList[tiersList.length - 1]?.taxa || 20);
        fee = baseAro + matchedHexagon.taxa;
        tempoMin = Math.max(tempoMin, matchedHexagon.tempoMin || tempoMin);
        isOutOfZone = false;
        hexagonReason = `Aro (R$ ${baseAro.toFixed(2).replace('.', ',')}) + Sobretaxa Regional ${matchedHexagon.nome} (+R$ ${matchedHexagon.taxa.toFixed(2).replace('.', ',')})`;
      } else {
        // Preço fixo diferenciado para a região
        fee = matchedHexagon.taxa;
        tempoMin = matchedHexagon.tempoMin || tempoMin;
        isOutOfZone = false;
        hexagonReason = `Taxa Diferenciada da Região ${matchedHexagon.nome} (R$ ${matchedHexagon.taxa.toFixed(2).replace('.', ',')})`;
      }
    }
  }

  return {
    distanceKm: Number(distanceKm || 0),
    anelKm: matchedTier ? Number(matchedTier.distanciaKm || 0) : Math.ceil(distanceKm || 1),
    matchedTier,
    isOutOfZone,
    hasAddressInput: true,
    fee: Number(fee || 0),
    tempoMin: Number(tempoMin || 30),
    maxTierKm: Number(maxTierKm || 15),
    modoZonas,
    matchedHexagon,
    isInsideHexagon,
    isBlockedByHexagon,
    hexagonReason,
  };
}

export function findAroForDistance(distanceKm: number, tiers?: DeliveryRadiusTier[]) {
  const tiersList = tiers && tiers.length > 0 ? [...tiers].sort((a, b) => a.distanciaKm - b.distanciaKm) : [];
  const dist = Math.round(distanceKm * 10) / 10;
  const matched = tiersList.find((t) => t.distanciaKm >= dist) || null;
  const maxTier = tiersList[tiersList.length - 1];
  return {
    distanceKm: dist,
    matchedTier: matched,
    isOutOfZone: !matched,
    fee: matched ? matched.taxa : (maxTier ? maxTier.taxa : 25),
    tempoMin: matched ? matched.tempoMin : (maxTier ? maxTier.tempoMin : 60),
    maxTierKm: maxTier ? maxTier.distanciaKm : 15,
  };
}
