import { Order } from '../types';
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
  if (order.pagamentoPendente) return false;
  if (order.status === 'Aguardando Pagamento') return false;

  const detalhe = (order.formaPagamentoDetalhe || '').toLowerCase();
  const metodo = (order.metodoPagamento || '').toLowerCase();

  // If description indicates payment is pending or to be charged on delivery/counter
  if (
    detalhe.includes('a cobrar') ||
    detalhe.includes('pendente') ||
    detalhe.includes('pagar na') ||
    detalhe.includes('na entrega') ||
    detalhe.includes('no balcão') ||
    detalhe.includes('no balcao') ||
    detalhe.includes('maquininha')
  ) {
    // Unless explicitly marked as confirmed / paid at cashier
    if (!detalhe.includes('pago no caixa') && !detalhe.includes('confirmado') && !detalhe.includes('aprovado')) {
      return false;
    }
  }

  // Check if status is marked as Pago or Entregue (without pending payment)
  if (order.status === 'Pago' || (order.status === 'Entregue' && !order.pagamentoPendente)) {
    return true;
  }

  // Online PIX or card with approved status
  if (
    detalhe.includes('aprovado') ||
    detalhe.includes('pago no caixa') ||
    detalhe.includes('✓ pago') ||
    detalhe.includes('confirmado')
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

