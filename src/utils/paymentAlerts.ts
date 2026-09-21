import { Order } from '../types';

/**
 * Verifica se um pedido requer maquininha de cartão de crédito ou débito na entrega.
 * Regra: se o pedido não estiver pago antecipadamente e o método for cartão.
 */
export function orderRequiresCardMachine(order: Order): boolean {
  // Se o pedido já consta como pago (ex: PIX Online confirmado antecipadamente)
  if (order.pagamentoPendente === false) {
    return false;
  }

  const detail = `${order.formaPagamentoDetalhe || ''} ${order.metodoPagamento || ''}`.toLowerCase();

  return (
    detail.includes('cartão') ||
    detail.includes('cartao') ||
    detail.includes('crédito') ||
    detail.includes('credito') ||
    detail.includes('débito') ||
    detail.includes('debito') ||
    detail.includes('maquininha') ||
    detail.includes('pos')
  );
}

export interface OrderTrocoInfo {
  hasTroco: boolean;
  trocoParaText: string;
  valorTrocoCalculado?: number;
}

/**
 * Analisa se um pedido em dinheiro necessita de troco e extrai o valor a ser levado.
 */
export function getOrderTrocoInfo(order: Order): OrderTrocoInfo {
  const detail = (order.formaPagamentoDetalhe || '').toLowerCase();
  const rawTroco = (order.trocoPara || '').trim();

  // Verifica se o texto de troco é vazio ou expressa "não"
  const isExplicitNoTroco =
    !rawTroco ||
    rawTroco === '0' ||
    rawTroco.toLowerCase() === 'não' ||
    rawTroco.toLowerCase() === 'nao' ||
    rawTroco.toLowerCase() === 'sem troco' ||
    rawTroco.toLowerCase() === 'não precisa' ||
    rawTroco.toLowerCase() === 'nao precisa';

  const hasTrocoInDetail = detail.includes('troco para') || detail.includes('troco p/');
  const hasTroco = (!isExplicitNoTroco && rawTroco.length > 0) || hasTrocoInDetail;

  if (!hasTroco) {
    return { hasTroco: false, trocoParaText: '' };
  }

  let trocoText = !isExplicitNoTroco ? rawTroco : '';
  if (!trocoText && hasTrocoInDetail) {
    const match = detail.match(/troco\s*(?:para|p\/)?\s*r?\$?\s*([0-9.,]+)/i);
    if (match && match[1]) {
      trocoText = match[1];
    }
  }

  let valorTrocoCalculado: number | undefined;
  if (trocoText) {
    // Normaliza número em formato pt-BR ou en-US
    const cleanNum = parseFloat(trocoText.replace(/[^\d.,]/g, '').replace(',', '.'));
    if (!isNaN(cleanNum) && cleanNum > (order.total || 0)) {
      valorTrocoCalculado = cleanNum - (order.total || 0);
    }
  }

  return {
    hasTroco: true,
    trocoParaText: trocoText || rawTroco || 'Troco Solicitado',
    valorTrocoCalculado,
  };
}

/**
 * Encontra o primeiro pedido na lista que necessita de maquininha de cartão.
 * Usado para a regra: "uma vez por itinerário / maquininha somente a primeira vez".
 */
export function getFirstCardMachineOrderId(orders: Order[]): string | null {
  const firstWithCard = orders.find((o) => orderRequiresCardMachine(o));
  return firstWithCard ? firstWithCard.id : null;
}
