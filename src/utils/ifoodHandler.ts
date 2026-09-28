import { Order, OrderItem, SelectedComplement, IfoodSettings, IfoodOrderDetails, OrderStatus, PaymentMethod, Product } from '../types';
import { getProductChannelPrice, isProductActiveInChannel } from './productPriceUtils';

// In-memory token cache for iFood OAuth2
interface CachedToken {
  accessToken: string;
  expiresAt: number;
}
const tokenCache: Record<string, CachedToken> = {};

const IFOOD_BASE_URL = 'https://merchant-api.ifood.com.br';

/**
 * Obtém o Bearer token OAuth2 da API do iFood com cache em memória
 */
export async function getIfoodAccessToken(settings: IfoodSettings): Promise<string> {
  const { clientId, clientSecret } = settings;
  if (!clientId || !clientSecret) {
    throw new Error('Client ID e Client Secret do iFood são obrigatórios.');
  }

  const cacheKey = `${clientId.trim()}_${clientSecret.trim()}`;
  const now = Date.now();
  if (tokenCache[cacheKey] && tokenCache[cacheKey].expiresAt > now + 60000) {
    return tokenCache[cacheKey].accessToken;
  }

  const params = new URLSearchParams();
  params.append('grantType', 'client_credentials');
  params.append('clientId', clientId.trim());
  params.append('clientSecret', clientSecret.trim());

  const response = await fetch(`${IFOOD_BASE_URL}/authentication/v1.0/oauth/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': 'application/json',
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const errorText = await response.text();
    let msg = `Falha na autenticação com iFood (HTTP ${response.status})`;
    try {
      const errJson = JSON.parse(errorText);
      msg = errJson.error?.message || errJson.message || msg;
    } catch {
      if (errorText) msg += `: ${errorText.slice(0, 150)}`;
    }
    throw new Error(msg);
  }

  const data = (await response.json()) as { accessToken: string; expiresIn: number };
  const expiresInMs = (data.expiresIn || 21600) * 1000;
  tokenCache[cacheKey] = {
    accessToken: data.accessToken,
    expiresAt: now + expiresInMs,
  };

  return data.accessToken;
}

export function extractValidMerchantUuids(raw?: string): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return raw
    .split(/[,;\s]+/)
    .map((item) => item.trim().replace(/^["']|["']$/g, ''))
    .filter((item) => uuidRegex.test(item));
}

/**
 * Testa a conexão e credenciais com a API de Merchant do iFood
 */
export async function testIfoodConnection(settings: IfoodSettings): Promise<{
  success: boolean;
  message: string;
  merchantNome?: string;
  merchantId?: string;
}> {
  try {
    const token = await getIfoodAccessToken(settings);
    let merchantId = (settings.merchantId || '').trim();

    // Se o usuário colou uma URL completa ou string com caracteres extras, extrai o UUID
    const matchedUuid = merchantId.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    if (matchedUuid) {
      merchantId = matchedUuid[0];
    }

    // 1. Tenta listar merchants associados ao token
    try {
      const listResp = await fetch(`${IFOOD_BASE_URL}/merchant/v1.0/merchants`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
        },
      });

      if (listResp.ok) {
        const merchantsList = await listResp.json();
        if (Array.isArray(merchantsList) && merchantsList.length > 0) {
          const matched = merchantId
            ? merchantsList.find((m: any) => m.id?.toLowerCase() === merchantId.toLowerCase())
            : merchantsList[0];

          if (matched) {
            return {
              success: true,
              message: `Conexão verificada com sucesso! Loja "${matched.name || matched.corporateName || 'iFood'}" conectada.`,
              merchantNome: matched.name || matched.corporateName,
              merchantId: matched.id,
            };
          } else if (!merchantId && merchantsList[0]) {
            return {
              success: true,
              message: `Conexão OAuth2 OK! Loja identificada automaticamente: "${merchantsList[0].name || 'Loja iFood'}".`,
              merchantNome: merchantsList[0].name,
              merchantId: merchantsList[0].id,
            };
          }
        }
      }
    } catch {
      // segue para consulta direta se listagem não estiver disponível
    }

    // 2. Se temos um UUID válido para merchantId, consulta status direto
    const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(merchantId);
    if (merchantId && isValidUuid) {
      try {
        const response = await fetch(`${IFOOD_BASE_URL}/merchant/v1.0/merchants/${merchantId}/status`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json',
          },
        });

        if (response.ok) {
          const statusData = await response.json();
          return {
            success: true,
            message: 'Conexão com iFood verificada com sucesso! Loja ativa e comunicando normalmente.',
            merchantNome: statusData?.[0]?.name || statusData?.name || `Loja iFood (${merchantId.slice(0, 8)}...)`,
            merchantId,
          };
        }
      } catch {}

      try {
        const detailResp = await fetch(`${IFOOD_BASE_URL}/merchant/v1.0/merchants/${merchantId}`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json',
          },
        });

        if (detailResp.ok) {
          const detailData = await detailResp.json();
          return {
            success: true,
            message: 'Conexão com iFood verificada com sucesso!',
            merchantNome: detailData?.name || `Loja iFood`,
            merchantId,
          };
        }
      } catch {}
    }

    if (merchantId && !isValidUuid) {
      return {
        success: false,
        message: 'O Merchant ID informado não é um UUID válido do iFood (formato esperado: 8a4c1234-5678-90ab-cdef-1234567890ab). Deixe em branco se preferir que o iFood identifique a loja automaticamente.',
      };
    }

    return {
      success: true,
      message: 'Autenticação com o iFood realizada com sucesso! Credenciais OAuth2 válidas.',
      merchantId: merchantId || undefined,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Erro ao conectar com a API do iFood.',
    };
  }
}

/**
 * Consulta eventos pendentes no iFood via Polling (/events:polling)
 */
export async function pollIfoodEvents(settings: IfoodSettings): Promise<any[]> {
  const token = await getIfoodAccessToken(settings);
  const validMerchants = extractValidMerchantUuids(settings.merchantId);

  // URL padrão da documentação do iFood sem query params não suportados
  const url = `${IFOOD_BASE_URL}/order/v1.0/events:polling`;

  const headers: Record<string, string> = {
    'Authorization': `Bearer ${token}`,
    'Accept': 'application/json',
  };

  // O header 'x-polling-merchants' só deve ser enviado se houver UUID(s) válidos.
  // Segundo a documentação do iFood, se for omitido, eventos de todas as lojas autorizadas pelo token são retornados normalmente.
  if (validMerchants.length > 0) {
    headers['x-polling-merchants'] = validMerchants.join(',');
  }

  let response = await fetch(url, {
    method: 'GET',
    headers,
  });

  // Resiliência contra erro 400 no header x-polling-merchants:
  // Se o iFood retornar 400 por causa de x-polling-merchants (ex: merchant desvinculado ou formato rejeitado pelo gateway),
  // retenta imediatamente sem o header para obter os eventos padrão.
  if (!response.ok && response.status === 400 && headers['x-polling-merchants']) {
    const errorBody = await response.text();
    if (errorBody.toLowerCase().includes('x-polling-merchants')) {
      console.warn('Aviso: iFood rejeitou header x-polling-merchants. Retentando polling sem filtro de merchant...');
      delete headers['x-polling-merchants'];
      response = await fetch(url, {
        method: 'GET',
        headers,
      });
    } else {
      throw new Error(`Erro no polling do iFood (400): ${errorBody.slice(0, 150)}`);
    }
  }

  if (response.status === 204) {
    return [];
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Erro no polling do iFood (${response.status}): ${errorText.slice(0, 150)}`);
  }

  return (await response.json()) as any[];
}

/**
 * Envia o reconhecimento de eventos processados para o iFood (/events/acknowledgment)
 */
export async function acknowledgeIfoodEvents(settings: IfoodSettings, eventIds: string[]): Promise<boolean> {
  if (!eventIds || eventIds.length === 0) return true;

  const token = await getIfoodAccessToken(settings);
  const body = eventIds.map((id) => ({ id }));

  const response = await fetch(`${IFOOD_BASE_URL}/order/v1.0/events/acknowledgment`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  return response.ok || response.status === 202;
}

/**
 * Busca detalhes completos de um pedido no iFood
 */
export async function getIfoodOrderDetails(settings: IfoodSettings, orderId: string): Promise<any> {
  const token = await getIfoodAccessToken(settings);
  const response = await fetch(`${IFOOD_BASE_URL}/order/v1.0/orders/${orderId}`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/json',
    },
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Erro ao buscar pedido ${orderId} no iFood (${response.status}): ${errText.slice(0, 150)}`);
  }

  return await response.json();
}

/**
 * Confirma recebimento do pedido no iFood (CONFIRMED)
 */
export async function confirmIfoodOrder(settings: IfoodSettings, orderId: string): Promise<boolean> {
  const token = await getIfoodAccessToken(settings);
  const response = await fetch(`${IFOOD_BASE_URL}/order/v1.0/orders/${orderId}/confirm`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/json',
    },
  });
  return response.ok || response.status === 202;
}

/**
 * Despacha o pedido no iFood (DISPATCHED - Saiu para entrega)
 */
export async function dispatchIfoodOrder(settings: IfoodSettings, orderId: string): Promise<boolean> {
  const token = await getIfoodAccessToken(settings);
  const response = await fetch(`${IFOOD_BASE_URL}/order/v1.0/orders/${orderId}/dispatch`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/json',
    },
  });
  return response.ok || response.status === 202;
}

/**
 * Solicita cancelamento do pedido no iFood
 */
export async function cancelIfoodOrder(
  settings: IfoodSettings,
  orderId: string,
  reason: string = 'PROBLEMAS OPERACIONAIS',
  cancellationCode: string = '501'
): Promise<boolean> {
  const token = await getIfoodAccessToken(settings);
  const response = await fetch(`${IFOOD_BASE_URL}/order/v1.0/orders/${orderId}/requestCancellation`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      reason,
      cancellationCode,
    }),
  });
  return response.ok || response.status === 202;
}

/**
 * Converte o formato do pedido retornado pelo iFood para o formato interno do aplicativo
 */
export function mapIfoodOrderToAppOrder(ifoodData: any, catalogProducts?: Product[]): Order {
  const displayId = String(ifoodData.displayId || ifoodData.id.slice(-4));
  const orderId = ifoodData.id;
  const isTakeout = ifoodData.orderType === 'TAKEOUT' || ifoodData.delivery?.deliveredBy === 'CUSTOMER';

  // Endereço de entrega e coordenadas
  const deliveryAddr = ifoodData.delivery?.deliveryAddress;
  const coordinates = deliveryAddr?.coordinates;
  const deliveryFee = Number(ifoodData.total?.deliveryFee || 0);

  // Mapear itens do iFood (vinculando pelo Código PDV / externalCode quando disponível)
  const mappedItens: OrderItem[] = (ifoodData.items || []).map((item: any, idx: number) => {
    const extCode = String(item.externalCode || item.codigoPdv || '').trim();
    const matchedProd = Array.isArray(catalogProducts)
      ? catalogProducts.find(
          (p) =>
            (extCode && p.codigoPdv && String(p.codigoPdv).trim().toLowerCase() === extCode.toLowerCase()) ||
            p.nome.trim().toLowerCase() === String(item.name || '').trim().toLowerCase()
        )
      : undefined;

    const rawPrice = Number(item.unitPrice || item.price || (item.totalPrice / (item.quantity || 1)) || 0);
    const itemPreco = rawPrice > 0 ? rawPrice : matchedProd ? getProductChannelPrice(matchedProd, 'marketplace') : 0;
    const complements: SelectedComplement[] = [];

    if (Array.isArray(item.options)) {
      item.options.forEach((opt: any) => {
        complements.push({
          grupoId: 'ifood-opt',
          grupoNome: 'Adicionais iFood',
          ingredienteId: opt.id || `opt-${Math.random()}`,
          ingredienteNome: opt.name,
          preco: Number(opt.unitPrice || opt.price || 0),
        });
      });
    }

    return {
      id: `ifood-item-${item.id || idx}`,
      produtoId: matchedProd ? matchedProd.id : `ifood-prod-${item.id || idx}`,
      codigoPdv: extCode || matchedProd?.codigoPdv || undefined,
      nomeProduto: matchedProd ? matchedProd.nome : item.name,
      precoUnitario: itemPreco,
      quantidade: Number(item.quantity || 1),
      observacao: item.observations || '',
      ingredientesRemovidos: [],
      complementosSelecionados: complements,
      alertaEsquecimento: matchedProd?.alertaEsquecimento,
      iconeEsquecimento: matchedProd?.iconeEsquecimento,
    };
  });

  // Mapear pagamentos
  const payments = ifoodData.payments?.methods || [];
  const firstPayment = payments[0] || {};
  const isOnlinePayment = firstPayment.type === 'ONLINE' || ifoodData.payments?.prepaid === true;

  const methodStr = (firstPayment.method || '').toUpperCase();
  let metodoPagamento: PaymentMethod = 'Caixa';
  let formaDetalhe = isOnlinePayment ? 'iFood Online (Pago no App)' : 'iFood Offline';

  if (methodStr.includes('PIX')) {
    metodoPagamento = 'PIX';
    formaDetalhe = isOnlinePayment ? 'iFood PIX (Pago no App)' : 'iFood PIX na Entrega';
  } else if (methodStr.includes('DEBIT') || methodStr.includes('DEBITO')) {
    metodoPagamento = 'Caixa';
    formaDetalhe = isOnlinePayment ? 'iFood Débito Online' : 'iFood Débito na Maquininha';
  } else if (methodStr.includes('CASH') || methodStr.includes('DINHEIRO')) {
    metodoPagamento = 'Caixa';
    formaDetalhe = 'iFood Dinheiro na Entrega';
  } else if (methodStr.includes('CREDIT') || methodStr.includes('CREDITO')) {
    metodoPagamento = 'Caixa';
    formaDetalhe = isOnlinePayment ? 'iFood Crédito (Pago no App)' : 'iFood Crédito na Maquininha';
  }

  // Código localizador: 8 dígitos padronizados derivados do displayId
  const cleanDisplayDigits = displayId.replace(/\D/g, '');
  const codigoLocalizador = cleanDisplayDigits.padStart(8, '0').slice(-8);

  const createdAt = ifoodData.createdAt ? new Date(ifoodData.createdAt).toLocaleString('pt-BR') : new Date().toLocaleString('pt-BR');

  const ifoodDetails: IfoodOrderDetails = {
    orderId,
    displayId,
    createdAt: ifoodData.createdAt || new Date().toISOString(),
    orderTiming: ifoodData.orderTiming || 'IMMEDIATE',
    deliveryBy: ifoodData.delivery?.deliveredBy === 'IFOOD' ? 'IFOOD' : 'MERCHANT',
    customer: {
      id: ifoodData.customer?.id,
      name: ifoodData.customer?.name || 'Cliente iFood',
      phone: ifoodData.customer?.phone?.number || '',
      documentNumber: ifoodData.customer?.documentNumber || '',
    },
    deliveryAddress: deliveryAddr ? {
      streetName: deliveryAddr.streetName || '',
      streetNumber: deliveryAddr.streetNumber || '',
      formattedAddress: deliveryAddr.formattedAddress || `${deliveryAddr.streetName}, ${deliveryAddr.streetNumber}`,
      neighborhood: deliveryAddr.neighborhood || '',
      complement: deliveryAddr.complement || '',
      reference: deliveryAddr.reference || '',
      postalCode: deliveryAddr.postalCode || '',
      city: deliveryAddr.city || '',
      state: deliveryAddr.state || '',
      coordinates: coordinates ? {
        latitude: Number(coordinates.latitude),
        longitude: Number(coordinates.longitude),
      } : undefined,
    } : undefined,
    payments: {
      prepaid: isOnlinePayment,
      pending: isOnlinePayment ? 0 : Number(ifoodData.total?.orderAmount || 0),
      methods: payments,
    },
  };

  const status: OrderStatus = isOnlinePayment ? 'Pago' : 'Aguardando Pagamento';

  const newOrder: Order = {
    id: `ifood-${orderId}`,
    senha: `#${displayId}`,
    codigoLocalizador,
    cliente: ifoodData.customer?.name || 'Cliente iFood',
    whatsapp: ifoodData.customer?.phone?.number || '',
    tipoPedido: isTakeout ? 'retirada' : 'delivery',
    origem: 'ifood',
    ifoodOrderId: orderId,
    ifoodDisplayId: displayId,
    ifoodDetails,
    itens: mappedItens,
    total: Number(ifoodData.total?.orderAmount || 0),
    metodoPagamento,
    formaPagamentoDetalhe: formaDetalhe,
    pagamentoPendente: !isOnlinePayment,
    status,
    noPainel: true,
    dataCriacao: createdAt,
    dataAtualizacao: createdAt,
    enderecoEntrega: isTakeout ? undefined : {
      rua: deliveryAddr?.streetName || 'Endereço iFood',
      numero: deliveryAddr?.streetNumber || 'S/N',
      bairro: deliveryAddr?.neighborhood || '',
      cidade: deliveryAddr?.city || '',
      cep: deliveryAddr?.postalCode || '',
      complemento: deliveryAddr?.complement || '',
      referencia: deliveryAddr?.reference || '',
      taxaEntrega: deliveryFee,
      latitude: coordinates ? Number(coordinates.latitude) : undefined,
      longitude: coordinates ? Number(coordinates.longitude) : undefined,
    },
  };

  return newOrder;
}

/**
 * Gera um pedido simulado de teste do iFood com coordenadas de GPS realistas
 */
export function createSimulatedIfoodOrder(
  lojaLat?: number,
  lojaLon?: number,
  catalogProducts?: Product[]
): Order {
  const randomDisplayNum = Math.floor(1000 + Math.random() * 9000);
  const randomUuid = `sim-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

  // Coordenadas calculadas ligeiramente afastadas da loja (~1 a 2km)
  const baseLat = lojaLat || -23.55052;
  const baseLon = lojaLon || -46.633308;
  const latOffset = (Math.random() - 0.5) * 0.02;
  const lonOffset = (Math.random() - 0.5) * 0.02;
  const deliveryLat = parseFloat((baseLat + latOffset).toFixed(6));
  const deliveryLon = parseFloat((baseLon + lonOffset).toFixed(6));

  const sampleNames = ['Gabriel Silva', 'Mariana Costa', 'Lucas Oliveira', 'Beatriz Ferreira', 'Thiago Mendes'];
  const sampleNeighborhoods = ['Centro', 'Jardim das Flores', 'Bela Vista', 'Vila Nova', 'Planalto'];
  const sampleStreets = ['Rua das Palmeiras', 'Av. Brasil', 'Rua São Paulo', 'Alameda Santos', 'Rua XV de Novembro'];

  const customerName = sampleNames[Math.floor(Math.random() * sampleNames.length)];
  const neighborhood = sampleNeighborhoods[Math.floor(Math.random() * sampleNeighborhoods.length)];
  const street = sampleStreets[Math.floor(Math.random() * sampleStreets.length)];
  const streetNumber = String(Math.floor(50 + Math.random() * 950));
  const complement = Math.random() > 0.4 ? `Apto ${Math.floor(11 + Math.random() * 90)}, Bloco B` : '';
  const reference = 'Próximo à padaria central (tocar interfone)';

  const displayId = String(randomDisplayNum);
  const codigoLocalizador = displayId.padStart(8, '0');

  const marketplaceActiveProds = Array.isArray(catalogProducts)
    ? catalogProducts.filter((p) => isProductActiveInChannel(p, 'marketplace'))
    : [];

  const itens: OrderItem[] =
    marketplaceActiveProds.length >= 2
      ? marketplaceActiveProds.slice(0, 3).map((p, idx) => ({
          id: `ifood-item-${idx + 1}`,
          produtoId: p.id,
          codigoPdv: p.codigoPdv || undefined,
          nomeProduto: p.nome,
          precoUnitario: getProductChannelPrice(p, 'marketplace'),
          quantidade: 1,
          observacao: idx === 0 ? 'Pedido via Marketplace (iFood)' : '',
          ingredientesRemovidos: [],
          complementosSelecionados: [],
          alertaEsquecimento: p.alertaEsquecimento,
          iconeEsquecimento: p.iconeEsquecimento,
        }))
      : [
          {
            id: `ifood-item-1`,
            produtoId: `ifood-prod-1`,
            codigoPdv: '202',
            nomeProduto: 'X-Burger Artesanal Especial',
            precoUnitario: 34.90,
            quantidade: 1,
            observacao: 'Sem cebola, por favor',
            ingredientesRemovidos: [],
            complementosSelecionados: [
              {
                grupoId: 'bacon',
                grupoNome: 'Adicionais',
                ingredienteId: 'bacon-extra',
                ingredienteNome: 'Bacon Crocante Extra',
                preco: 4.50,
              },
            ],
          },
          {
            id: `ifood-item-2`,
            produtoId: `ifood-prod-2`,
            codigoPdv: '302',
            nomeProduto: 'Batata Frita Rústica Crocante',
            precoUnitario: 19.90,
            quantidade: 1,
            observacao: 'Maionese da casa à parte',
            ingredientesRemovidos: [],
            complementosSelecionados: [],
          },
          {
            id: `ifood-item-3`,
            produtoId: `ifood-prod-3`,
            codigoPdv: '402',
            nomeProduto: 'Refrigerante Lata 350ml',
            precoUnitario: 8.90,
            quantidade: 1,
            observacao: 'Bem gelado',
            ingredientesRemovidos: [],
            complementosSelecionados: [],
          },
        ];

  const subTotal = itens.reduce((acc, it) => {
    const compSum = (it.complementosSelecionados || []).reduce((s, c) => s + c.preco, 0);
    return acc + (it.precoUnitario + compSum) * it.quantidade;
  }, 0);
  const taxaEntrega = 7.50;
  const total = subTotal + taxaEntrega;

  const now = new Date();
  const createdAt = now.toLocaleString('pt-BR');

  const order: Order = {
    id: `ifood-${randomUuid}`,
    senha: `#${displayId}`,
    codigoLocalizador,
    cliente: `${customerName} (iFood)`,
    whatsapp: '11988887777',
    tipoPedido: 'delivery',
    origem: 'ifood',
    ifoodOrderId: randomUuid,
    ifoodDisplayId: displayId,
    ifoodDetails: {
      orderId: randomUuid,
      displayId,
      createdAt: now.toISOString(),
      orderTiming: 'IMMEDIATE',
      deliveryBy: 'MERCHANT',
      customer: {
        id: `cust-${randomDisplayNum}`,
        name: customerName,
        phone: '11988887777',
      },
      deliveryAddress: {
        streetName: street,
        streetNumber,
        formattedAddress: `${street}, ${streetNumber} - ${neighborhood}`,
        neighborhood,
        complement,
        reference,
        postalCode: '01310-100',
        city: 'São Paulo',
        state: 'SP',
        coordinates: {
          latitude: deliveryLat,
          longitude: deliveryLon,
        },
      },
      payments: {
        prepaid: true,
        pending: 0,
        methods: [
          {
            value: total,
            currency: 'BRL',
            method: 'CREDIT',
            type: 'ONLINE',
            card: { brand: 'MASTERCARD' },
          },
        ],
      },
      rawStatus: 'PLACED',
    },
    itens,
    total,
    metodoPagamento: 'Caixa',
    formaPagamentoDetalhe: 'iFood Online (Pago no App)',
    pagamentoPendente: false,
    status: 'Pago',
    noPainel: true,
    dataCriacao: createdAt,
    dataAtualizacao: createdAt,
    enderecoEntrega: {
      rua: street,
      numero: streetNumber,
      bairro: neighborhood,
      cidade: 'São Paulo',
      cep: '01310-100',
      complemento: complement,
      referencia: reference,
      taxaEntrega,
      latitude: deliveryLat,
      longitude: deliveryLon,
    },
  };

  return order;
}
