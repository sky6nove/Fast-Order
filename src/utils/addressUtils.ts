/**
 * Utilitários para parsing, formatação e manipulação de endereços brasileiros
 */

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
