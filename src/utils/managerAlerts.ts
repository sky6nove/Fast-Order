import { AppUser, ManagerAlertSettings } from '../types';

export type ManagerAlertEvent = keyof ManagerAlertSettings;

export interface ManagerAlertPayload {
  titulo: string;
  descricao: string;
  operador?: string;
  infoExtra?: string;
}

export interface ManagerAlertResult {
  notifiedCount: number;
  recipients: Array<{ nome: string; whatsapp: string }>;
  success: boolean;
}

/**
 * Dispara alertas automáticos para gerentes e administradores que possuam
 * número de WhatsApp cadastrado e a opção do evento marcada em "Alertas do Gerente".
 */
export async function notifyManagersOnEvent(
  event: ManagerAlertEvent,
  payload: ManagerAlertPayload,
  users: AppUser[],
  storeName: string
): Promise<ManagerAlertResult> {
  const eligibleManagers = (users || []).filter((u) => {
    if (!u.ativo) return false;
    const cleanPhone = (u.whatsapp || '').replace(/\D/g, '');
    if (cleanPhone.length < 8) return false;
    return !!u.alertasGerente?.[event];
  });

  if (eligibleManagers.length === 0) {
    return { notifiedCount: 0, recipients: [], success: true };
  }

  const nowStr = new Date().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const eventLabel =
    event === 'pausaTurno'
      ? 'PAUSA / CONTROLE DE TURNO'
      : event === 'pausaProduto'
      ? 'PAUSA DE PRODUTO / CARDÁPIO'
      : event === 'cancelamentoPedido'
      ? 'CANCELAMENTO DE PEDIDO'
      : 'MOVIMENTAÇÃO DE CAIXA';

  const messageText =
    `🔔 *ALERTA DO GERENTE - ${(storeName || 'FASTORDER').toUpperCase()}*\n` +
    `━━━━━━━━━━━━━━━━━━━\n` +
    `📌 *Categoria:* ${eventLabel}\n` +
    `⚠️ *Aviso:* ${payload.titulo}\n` +
    `📝 *Detalhe:* ${payload.descricao}\n` +
    (payload.operador ? `👤 *Operador:* ${payload.operador}\n` : '') +
    (payload.infoExtra ? `ℹ️ *Info:* ${payload.infoExtra}\n` : '') +
    `⏰ *Horário:* ${nowStr}\n` +
    `━━━━━━━━━━━━━━━━━━━\n` +
    `_Sistema de Gestão FastOrder_`;

  const dispatchedRecipients: Array<{ nome: string; whatsapp: string }> = [];

  for (const manager of eligibleManagers) {
    try {
      const cleanPhone = (manager.whatsapp || '').replace(/\D/g, '');
      await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          message: messageText,
        }),
      });
      dispatchedRecipients.push({ nome: manager.nome || manager.username, whatsapp: manager.whatsapp || '' });
    } catch (err) {
      console.warn(`Erro ao enviar alerta WhatsApp para ${manager.nome}:`, err);
    }
  }

  return {
    notifiedCount: dispatchedRecipients.length,
    recipients: dispatchedRecipients,
    success: true,
  };
}
