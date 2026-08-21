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
