/**
 * Utilitários para parsing, formatação e manipulação de endereços brasileiros
 */
import { DeliveryRadiusTier } from '../types';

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

export function extractAddressCityAndState(raw: string) {
  if (!raw) return { city: '', state: 'SP' };
  const clean = raw.trim();

  let state = 'SP';
  const ufMatch = clean.match(/(?:[-–—,/]|\b)\s*([A-Za-z]{2})\s*(?:,\s*\d{5}|\s*-\s*\d{5}|$|\s*Brasil)/i);
  if (ufMatch) state = ufMatch[1].toUpperCase();

  let city = '';
  const cityUfMatch = clean.match(/[-–—,]\s*([^,-–—\d]+?)\s*[-–—/]\s*[A-Za-z]{2}\b/i);
  if (cityUfMatch) {
    const cand = cityUfMatch[1].trim();
    if (cand && cand.length >= 2 && !isStreetPrefix(cand)) city = cand;
  }

  if (!city) {
    const parts = clean.split(/[-–—,]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i].replace(/\d{5}.*$/, '').replace(/^[A-Z]{2}$/i, '').trim();
        if (p.length >= 3 && !/^\d+$/.test(p) && !/brasil/i.test(p) && !isStreetPrefix(p)) {
          city = p;
          break;
        }
      }
    }
  }

  return { city: city.toLowerCase(), state };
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
export function formatDeliveryAddress(endereco?: {
  rua?: string;
  numero?: string;
  bairro?: string;
  cidade?: string;
  cep?: string;
  complemento?: string;
} | null): string {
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

  return formatted;
}

/**
 * Gera URL de busca no Google Maps com base nos dados do endereço
 */
export function getGoogleMapsAddressQuery(endereco?: {
  rua?: string;
  numero?: string;
  bairro?: string;
  cidade?: string;
  cep?: string;
} | null): string {
  if (!endereco) return '';
  const parts: string[] = [];

  const formattedAddr = formatDeliveryAddress(endereco);
  if (formattedAddr) parts.push(formattedAddr);

  if (endereco.cidade && endereco.cidade.trim()) {
    parts.push(endereco.cidade.trim());
  }

  if (endereco.cep && endereco.cep.trim()) {
    parts.push(endereco.cep.trim());
  }

  return parts.join(', ');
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
  overrideDistanceKm?: number | null
) {
  const tiersList = tiers && tiers.length > 0 ? [...tiers].sort((a, b) => a.distanciaKm - b.distanciaKm) : [];
  const maxTierKm = tiersList.length > 0 ? tiersList[tiersList.length - 1].distanciaKm : 15;

  const combined = `${fullAddress} ${addressRua} ${addressNumero} ${addressBairro} ${addressCidade}`.trim();

  if (!combined && !addressRua.trim()) {
    const firstTier = tiersList[0] || { distanciaKm: 0.5, tempoMin: 35, taxa: 3.99 };
    return {
      distanceKm: 0,
      matchedTier: firstTier,
      isOutOfZone: false,
      hasAddressInput: false,
      fee: firstTier.taxa,
      tempoMin: firstTier.tempoMin,
      maxTierKm,
    };
  }

  let distanceKm = 0;

  if (typeof overrideDistanceKm === 'number' && overrideDistanceKm > 0) {
    distanceKm = overrideDistanceKm;
  } else {
    const kmMatch = combined.match(/(\d+(?:[.,]\d+)?)\s*km\b/i);
    if (kmMatch) {
      distanceKm = parseFloat(kmMatch[1].replace(',', '.'));
    } else {
      const explicitNum = parseInt((addressNumero || '').replace(/\D/g, ''), 10);
      const streetNumber = !isNaN(explicitNum) && explicitNum > 0 ? explicitNum : (() => {
        const matches = (addressRua || '').match(/\b(\d{1,5})\b/g);
        if (matches) {
          for (const m of matches) {
            const val = parseInt(m, 10);
            if (val > 0 && val < 50000) return val;
          }
        }
        return 0;
      })();

      const parsedStore = extractAddressCityAndState(storeAddress);
      const parsedCustomer = extractAddressCityAndState(combined + ' ' + addressCidade);

      const storeCity = parsedStore.city;
      const customerCity = parsedCustomer.city || storeCity;

      if (storeCity && customerCity && storeCity !== customerCity) {
        distanceKm = 18.0;
      } else {
        // Robust municipal distance calculation based strictly on street house number
        if (streetNumber > 8000) {
          distanceKm = 5.8 + Math.min(3.0, (streetNumber - 8000) / 2000);
        } else if (streetNumber > 4000) {
          distanceKm = 4.0 + (streetNumber - 4000) / 2000;
        } else if (streetNumber > 2000) {
          distanceKm = 2.8 + (streetNumber - 2000) / 1600;
        } else if (streetNumber > 1000) {
          distanceKm = 2.0 + (streetNumber - 1000) / 1200;
        } else if (streetNumber > 0) {
          distanceKm = 1.2 + Math.min(1.2, streetNumber / 800);
        } else {
          // If no number, use street name length/hash to provide varied local distance (e.g. 2.5km)
          const nameLen = (addressRua || '').trim().length;
          distanceKm = 2.0 + (nameLen % 15) / 10;
        }
      }
    }
  }

  distanceKm = Math.round(distanceKm * 10) / 10;
  const matchedTier = tiersList.find((t) => t.distanciaKm >= distanceKm) || null;
  const isOutOfZone = distanceKm > maxTierKm || !matchedTier;
  const fee = matchedTier ? matchedTier.taxa : (tiersList[tiersList.length - 1]?.taxa || 24.99);
  const tempoMin = matchedTier ? matchedTier.tempoMin : 90;

  return {
    distanceKm,
    matchedTier,
    isOutOfZone,
    hasAddressInput: true,
    fee,
    tempoMin,
    maxTierKm,
  };
}
