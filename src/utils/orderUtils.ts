import { Order, OrderItem } from '../types';
import { parseOrderDate } from '../components/OrdersView';

/**
 * Parses the scheduled date and time string from order.agendadoPara
 */
export function parseScheduledDate(agendadoPara?: string, fallbackCreationDate?: string): Date | null {
  if (!agendadoPara) return null;

  const creationDate = fallbackCreationDate ? parseOrderDate(fallbackCreationDate) : new Date();

  // Try direct ISO/Date string parsing first
  if (!isNaN(Date.parse(agendadoPara))) {
    return new Date(agendadoPara);
  }

  // Look for time HH:MM pattern (e.g. "19:30", "Hoje às 19:30", "09/08/2026 às 19:30", "09/08 às 19:30")
  const timeMatch = agendadoPara.match(/(\d{1,2}):(\d{2})/);
  if (!timeMatch) return null;

  const hours = parseInt(timeMatch[1], 10);
  const minutes = parseInt(timeMatch[2], 10);

  // Check if DD/MM/YYYY or DD/MM is present
  const dateMatch = agendadoPara.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);

  let targetDate = new Date(creationDate);

  if (dateMatch) {
    const day = parseInt(dateMatch[1], 10);
    const month = parseInt(dateMatch[2], 10) - 1; // 0-indexed
    let year = dateMatch[3] ? parseInt(dateMatch[3], 10) : creationDate.getFullYear();
    if (year < 100) year += 2000;
    targetDate = new Date(year, month, day, hours, minutes, 0, 0);
  } else {
    if (agendadoPara.toLowerCase().includes('amanhã') || agendadoPara.toLowerCase().includes('amanha')) {
      targetDate.setDate(targetDate.getDate() + 1);
    }
    targetDate.setHours(hours, minutes, 0, 0);
  }

  return targetDate;
}

/**
 * Checks if a scheduled order is due to enter preparation (now >= scheduledTime - prepMinutes).
 * If it's not a scheduled order, returns true.
 */
export function isScheduledOrderDueForPrep(order: Order, defaultPrepMinutes: number = 30): boolean {
  if (!order.isAgendado && !order.agendadoPara) {
    return true; // Not a scheduled order, always due immediately
  }

  const scheduledTargetDate = parseScheduledDate(order.agendadoPara, order.dataCriacao);
  if (!scheduledTargetDate) return true; // Fallback if format unrecognized

  const prepMinutes = defaultPrepMinutes || 30;
  const prepStartTime = new Date(scheduledTargetDate.getTime() - prepMinutes * 60 * 1000);

  const now = new Date();
  return now.getTime() >= prepStartTime.getTime();
}

/**
 * Calculates delay in minutes for an order.
 * Returns 0 if not delayed or if order is completed/cancelled.
 */
export function getOrderDelayMinutes(order: Order, defaultPrepMinutes: number = 30): number {
  if (order.status === 'Pronto' || order.status === 'Entregue' || order.status === 'Cancelado') {
    return 0;
  }

  const now = new Date();
  const prepMinutes = defaultPrepMinutes || 30;

  if (order.isAgendado || order.agendadoPara) {
    const scheduledTargetDate = parseScheduledDate(order.agendadoPara, order.dataCriacao);
    if (!scheduledTargetDate) return 0;

    // Delayed if current time exceeds scheduled target delivery/pickup time
    if (now.getTime() > scheduledTargetDate.getTime()) {
      return Math.floor((now.getTime() - scheduledTargetDate.getTime()) / (60 * 1000));
    }
    return 0;
  } else {
    // For regular orders, target completion time = creation time + prepMinutes
    const creationDate = parseOrderDate(order.dataCriacao);
    const targetPrepCompletionDate = new Date(creationDate.getTime() + prepMinutes * 60 * 1000);

    if (now.getTime() > targetPrepCompletionDate.getTime()) {
      return Math.floor((now.getTime() - targetPrepCompletionDate.getTime()) / (60 * 1000));
    }
    return 0;
  }
}

/**
 * Rigorously checks if an order is fully paid.
 * Any pending status, unpaid flag, or "a cobrar" payment method will return false.
 */
export function isOrderFullyPaid(order?: Order | null): boolean {
  if (!order) return false;
  if (order.status === 'Cancelado') return false;
  if (order.pagamentoPendente === true) return false;
  if (order.status === 'Aguardando Pagamento') return false;

  // When the operator or system has explicitly marked pagamentoPendente as false, respect it
  if (order.pagamentoPendente === false) {
    return true;
  }

  const detalhe = (order.formaPagamentoDetalhe || '').toLowerCase();

  // Fallback for legacy orders where pagamentoPendente is undefined
  if (
    detalhe.includes('a cobrar') ||
    detalhe.includes('pendente') ||
    detalhe.includes('aguardando') ||
    detalhe.includes('pagar no caixa') ||
    detalhe.includes('pagar na') ||
    detalhe.includes('na entrega') ||
    detalhe.includes('no balcão') ||
    detalhe.includes('no balcao') ||
    detalhe.includes('maquininha')
  ) {
    if (!detalhe.includes('pago no caixa') && !detalhe.includes('confirmado') && !detalhe.includes('aprovado')) {
      return false;
    }
  }

  if (order.status === 'Pago' || (order.status === 'Entregue' && !order.pagamentoPendente)) {
    return true;
  }

  if (
    detalhe.includes('aprovado') ||
    detalhe.includes('pago no caixa') ||
    detalhe.includes('✓ pago') ||
    detalhe.includes('confirmado') ||
    detalhe.includes('pix totem') ||
    detalhe.includes('pix (caixa)') ||
    detalhe.includes('pix transferência') ||
    detalhe.includes('pix transferencia')
  ) {
    return true;
  }

  return false;
}

/**
 * Generates an 8-digit random numerical locator code (e.g. "84920153").
 */
export function generateCodigoLocalizador(): string {
  return Math.floor(10000000 + Math.random() * 90000000).toString();
}

/**
 * Returns the 8-digit locator code of an order.
 * If not present, generates a stable 8-digit code derived from the order ID/ticket.
 */
export function getOrderCodigoLocalizador(order?: Order | null): string {
  if (!order) return '';
  if (order.codigoLocalizador && /^\d{8}$/.test(order.codigoLocalizador)) {
    return order.codigoLocalizador;
  }
  let hash = 0;
  const str = order.id || order.senha || 'order';
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  const stable = ((hash % 90000000) + 10000000).toString();
  return stable;
}

/**
 * Normaliza e formata o número do pedido com exatamente um caractere '#'
 * Ex: '#007' -> '#007', '007' -> '#007', '##007' -> '#007'
 */
export function formatOrderNumber(senha?: string | number): string {
  if (!senha) return '';
  const str = String(senha).trim();
  const clean = str.replace(/^#+/, '');
  return `#${clean}`;
}

/**
 * Retorna o timestamp em milissegundos da criação do pedido.
 * Avalia order.dataCriacao (DD/MM/YYYY, ISO, etc.) e o ID (ord-<timestamp>).
 */
export function getOrderTimestamp(order?: Order | null): number {
  if (!order) return Date.now();

  // Try extracting timestamp from ID 'ord-1727271234567'
  if (order.id && order.id.startsWith('ord-')) {
    const raw = order.id.replace('ord-', '').split('-')[0];
    const ts = parseInt(raw, 10);
    if (!isNaN(ts) && ts > 1600000000000) {
      return ts;
    }
  }

  // Try parsing dataCriacao
  if (order.dataCriacao) {
    try {
      const d = parseOrderDate(order.dataCriacao);
      if (!isNaN(d.getTime())) {
        return d.getTime();
      }
    } catch (e) {}
  }

  return Date.now();
}

export const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
export const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;

/**
 * Returns the effective reference timestamp (in ms) for order age calculation.
 * For scheduled orders, uses the later of creation time or scheduled target time.
 */
export function getOrderReferenceTimestamp(order?: Order | null): number {
  if (!order) return Date.now();
  const createdTs = getOrderTimestamp(order);
  if (order.isAgendado || order.agendadoPara) {
    const sched = parseScheduledDate(order.agendadoPara, order.dataCriacao);
    if (sched && !isNaN(sched.getTime())) {
      return Math.max(createdTs, sched.getTime());
    }
  }
  return createdTs;
}

/**
 * Returns the age of the order in milliseconds.
 */
export function getOrderAgeMs(order?: Order | null, nowMs: number = Date.now()): number {
  if (!order) return 0;
  const refTs = getOrderReferenceTimestamp(order);
  return Math.max(0, nowMs - refTs);
}

/**
 * Checks if an order is 24 hours old or older.
 */
export function isOrderOlderThan24Hours(order?: Order | null, nowMs: number = Date.now()): boolean {
  return getOrderAgeMs(order, nowMs) >= TWENTY_FOUR_HOURS_MS;
}

/**
 * Checks if an order is 48 hours old or older (archived to Performance History only).
 */
export function isOrderOlderThan48Hours(order?: Order | null, nowMs: number = Date.now()): boolean {
  return getOrderAgeMs(order, nowMs) >= FORTY_EIGHT_HOURS_MS;
}

/**
 * Formats the confirmed payment detail preserving the customer's chosen payment method
 * when an order is automatically completed after 24 hours.
 */
export function buildConfirmedPaymentDetail(order: Order): string {
  const rawDetail = (order.formaPagamentoDetalhe || '').trim();
  const method = order.metodoPagamento || 'PIX';

  let baseLabel = rawDetail || method;
  baseLabel = baseLabel
    .replace(/\(?\s*pendente\s*\)?/gi, '')
    .replace(/\(?\s*aguardando[^)]*\)?/gi, '')
    .replace(/\(?\s*a cobrar[^)]*\)?/gi, '')
    .replace(/pagar no caixa/gi, 'Caixa / Dinheiro')
    .trim();

  if (!baseLabel) {
    baseLabel = method;
  }

  const lower = baseLabel.toLowerCase();
  if (lower.includes('confirmado') || lower.includes('aprovado') || lower.includes('pago no caixa')) {
    return baseLabel;
  }

  return `${baseLabel} (Confirmado)`;
}

/**
 * If an order is older than 24 hours and was forgotten in an open state
 * (not 'Cancelado', and either status !== 'Entregue' or pagamentoPendente is true),
 * automatically transitions it to 'Entregue' (Concluído) with the chosen payment method confirmed.
 */
export function normalizeForgottenOrderAfter24h(
  order: Order,
  nowMs: number = Date.now()
): { order: Order; changed: boolean } {
  if (!order || order.status === 'Cancelado') {
    return { order, changed: false };
  }

  if (!isOrderOlderThan24Hours(order, nowMs)) {
    return { order, changed: false };
  }

  const needsCompletion =
    order.status !== 'Entregue' ||
    Boolean(order.pagamentoPendente) ||
    Boolean(order.noPainel) ||
    !isOrderFullyPaid(order);

  if (!needsCompletion) {
    return { order, changed: false };
  }

  const confirmedDetail = buildConfirmedPaymentDetail(order);
  const updatedOrder: Order = {
    ...order,
    status: 'Entregue',
    pagamentoPendente: false,
    noPainel: false,
    metodoPagamento: order.metodoPagamento || 'PIX',
    formaPagamentoDetalhe: confirmedDetail,
  };

  return { order: updatedOrder, changed: true };
}

/**
 * Batch-normalizes an array of orders, auto-completing any forgotten orders >= 24h old.
 */
export function normalizeAllForgottenOrdersAfter24h(
  orders: Order[],
  nowMs: number = Date.now()
): { orders: Order[]; changed: boolean } {
  if (!Array.isArray(orders) || orders.length === 0) {
    return { orders: orders || [], changed: false };
  }

  let anyChanged = false;
  const nextOrders = orders.map((ord) => {
    const res = normalizeForgottenOrderAfter24h(ord, nowMs);
    if (res.changed) {
      anyChanged = true;
    }
    return res.order;
  });

  return { orders: anyChanged ? nextOrders : orders, changed: anyChanged };
}

/**
 * Calculates the total price of complements/additionals for 1 unit of an OrderItem.
 */
export function getOrderItemComplementsUnitPrice(item: OrderItem): number {
  const compSum = (item.complementosSelecionados || []).reduce(
    (s, c) => s + Number(c.preco || 0),
    0
  );
  const comboSubCompSum = (item.comboSubItens || []).reduce((subSum, sub) => {
    const sc = (sub.complementosSelecionados || []).reduce(
      (s, c) => s + Number(c.preco || 0),
      0
    );
    return subSum + sc * (Number(sub.quantidade) || 1);
  }, 0);
  return compSum + comboSubCompSum;
}

/**
 * Calculates the total unit price of an OrderItem (base precoUnitario + complements).
 */
export function getOrderItemUnitTotal(item: OrderItem): number {
  return Number(item.precoUnitario || 0) + getOrderItemComplementsUnitPrice(item);
}

/**
 * Calculates the line total of an OrderItem ((base precoUnitario + complements) * quantidade).
 */
export function getOrderItemTotal(item: OrderItem): number {
  return getOrderItemUnitTotal(item) * (Number(item.quantidade) || 1);
}



