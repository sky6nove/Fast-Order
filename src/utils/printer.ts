import { Order, StoreSettings } from '../types';

export function printOrderReceipt(
  order: Order,
  settings: StoreSettings,
  section: 'totem' | 'pedidos' | 'cozinha',
  force: boolean = false
) {
  const printerConfig = settings.impressoras?.[section] || {
    modo: 'botao',
    impressora: 'Impressora Padrão (80mm)',
  };

  if (!force && printerConfig.modo === 'desativado') {
    return;
  }

  const printWindow = window.open('', '_blank', 'width=380,height=600');
  if (!printWindow) {
    // If popups are blocked fallback to browser print on main window or notify
    window.print();
    return;
  }

  const sectionLabel =
    section === 'totem'
      ? 'VIA TOTEM'
      : section === 'cozinha'
      ? 'VIA COZINHA'
      : 'VIA CAIXA / PEDIDOS';

  const hideValues = Boolean('ocultarValores' in printerConfig && printerConfig.ocultarValores);

  const itemsHtml = order.itens
    .map(
      (item) => `
    <div style="border-bottom: 1px dashed #000; padding: 6px 0;">
      <div style="display: flex; justify-content: space-between; font-size: 13px; font-weight: 900;">
        <span>${item.quantidade}x ${item.nomeProduto}</span>
        ${!hideValues ? `<span>R$ ${(item.precoUnitario * item.quantidade).toFixed(2).replace('.', ',')}</span>` : ''}
      </div>
      ${
        item.ingredientesRemovidos.length > 0
          ? `<div style="font-size: 11px; font-weight: 900; color: #000; margin-top: 2px;">SEM: ${item.ingredientesRemovidos.join(', ')}</div>`
          : ''
      }
      ${
        item.complementosSelecionados.length > 0
          ? `<div style="font-size: 11px; font-weight: 900; color: #000; margin-top: 2px;">COM: ${item.complementosSelecionados
              .map((c) => c.ingredienteNome)
              .join(', ')}</div>`
          : ''
      }
      ${
        item.observacao
          ? `<div style="font-size: 11px; font-weight: 900; color: #000; margin-top: 2px;">OBS: "${item.observacao}"</div>`
          : ''
      }
    </div>
  `
    )
    .join('');

  const isPaid =
    order.status === 'Pago' ||
    order.status === 'Entregue' ||
    (!order.pagamentoPendente && order.status !== 'Aguardando Pagamento');

  const paymentMethodText = order.formaPagamentoDetalhe || order.metodoPagamento || 'A combinar';

  let trocoHtml = '';
  if (order.trocoPara) {
    const trocoParaNum = parseFloat(String(order.trocoPara).replace(',', '.'));
    if (!isNaN(trocoParaNum) && trocoParaNum > 0) {
      const valTroco = Math.max(0, trocoParaNum - order.total);
      trocoHtml = `
        <div style="font-size: 12px; margin-top: 4px; font-weight: 900;">
          Troco para: R$ ${trocoParaNum.toFixed(2).replace('.', ',')}
        </div>
        <div style="font-size: 13px; font-weight: 900; text-decoration: underline;">
          Valor do Troco: R$ ${valTroco.toFixed(2).replace('.', ',')}
        </div>
      `;
    }
  }

  const paymentBoxHtml = isPaid
    ? `<div style="margin-top: 10px; padding: 8px; border: 2px solid #000; text-align: center; font-size: 14px; font-weight: 900; background: #e0e0e0; text-transform: uppercase;">
        (NÃO COBRAR - PEDIDO PAGO)
       </div>`
    : `<div style="margin-top: 10px; padding: 8px; border: 2px dashed #000; text-align: center; font-size: 13px; font-weight: 900; background: #fafafa;">
        <div style="font-size: 14px; font-weight: 900; text-transform: uppercase;">Cobrar do cliente (${paymentMethodText})</div>
        ${trocoHtml}
       </div>`;

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Imprimir Pedido #${order.senha} - ${sectionLabel}</title>
        <style>
          @page { size: auto; margin: 0; }
          * {
            font-weight: 900 !important;
            box-sizing: border-box;
          }
          body {
            font-family: 'Courier New', Courier, monospace;
            width: 280px;
            margin: 0 auto;
            padding: 12px;
            font-size: 12px;
            font-weight: 900;
            color: #000;
            background: #fff;
          }
          .header {
            text-align: center;
            border-bottom: 2px solid #000;
            padding-bottom: 8px;
            margin-bottom: 10px;
          }
          .store-name { font-size: 16px; font-weight: 900; text-transform: uppercase; }
          .via { font-size: 11px; font-weight: 900; margin-top: 4px; background: #000; color: #fff; display: inline-block; padding: 2px 6px; border-radius: 3px; }
          .senha-label { font-size: 11px; font-weight: 900; margin-top: 8px; color: #000; }
          .senha { font-size: 38px; font-weight: 900; letter-spacing: -1px; margin: 2px 0; }
          .info { font-size: 12px; font-weight: 900; margin-bottom: 10px; line-height: 1.4; color: #000; }
          .items-title { font-size: 12px; font-weight: 900; border-top: 2px solid #000; padding-top: 6px; margin-top: 6px; color: #000; }
          .total { font-size: 17px; font-weight: 900; text-align: right; margin-top: 10px; border-top: 2px solid #000; padding-top: 6px; color: #000; }
          .footer { text-align: center; font-size: 11px; font-weight: 900; margin-top: 15px; color: #000; border-top: 1px dashed #000; padding-top: 8px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="store-name">${settings.nomeLoja || 'Hora do Lanche'}</div>
          <div class="via">${sectionLabel}</div>
          <div class="senha-label">SENHA DE ATENDIMENTO</div>
          <div class="senha">#${order.senha}</div>
        </div>
        <div class="info">
          <div><strong>Data/Hora:</strong> ${order.dataCriacao}</div>
          <div><strong>Tipo:</strong> ${order.tipoPedido === 'delivery' ? '🛵 DELIVERY (ENTREGA)' : '🏪 RETIRADA / BALCÃO'}</div>
          <div><strong>Cliente:</strong> ${order.cliente || 'Cliente Totem'}</div>
          ${order.whatsapp ? `<div><strong>WhatsApp:</strong> ${order.whatsapp}</div>` : ''}
          <div><strong>Pagamento:</strong> ${order.formaPagamentoDetalhe || order.metodoPagamento}</div>
          <div><strong>Status:</strong> ${order.status}</div>
          ${
            order.enderecoEntrega
              ? `
            <div style="border: 2px solid #000; padding: 6px; margin-top: 6px; background: #f4f4f4;">
              <div style="font-size: 13px; font-weight: 900; border-bottom: 1px solid #000; padding-bottom: 2px; margin-bottom: 4px; text-transform: uppercase;">
                📍 ENDEREÇO DE ENTREGA:
              </div>
              <div><strong>Rua:</strong> ${order.enderecoEntrega.rua}, Nº ${order.enderecoEntrega.numero}</div>
              <div><strong>Bairro:</strong> ${order.enderecoEntrega.bairro}</div>
              ${order.enderecoEntrega.cidade ? `<div><strong>Cidade:</strong> ${order.enderecoEntrega.cidade}</div>` : ''}
              ${order.enderecoEntrega.cep ? `<div><strong>CEP:</strong> ${order.enderecoEntrega.cep}</div>` : ''}
              ${order.enderecoEntrega.complemento ? `<div><strong>Complemento:</strong> ${order.enderecoEntrega.complemento}</div>` : ''}
              ${
                order.enderecoEntrega.taxaEntrega > 0
                  ? `<div style="margin-top: 2px; border-top: 1px dashed #000; padding-top: 2px;"><strong>Taxa Entrega:</strong> R$ ${order.enderecoEntrega.taxaEntrega.toFixed(2).replace('.', ',')}</div>`
                  : ''
              }
            </div>`
              : ''
          }
        </div>
        <div class="items-title">ITENS DO PEDIDO:</div>
        ${itemsHtml}
        ${
          !hideValues
            ? `<div class="total">TOTAL: R$ ${order.total.toFixed(2).replace('.', ',')}</div>`
            : ''
        }
        ${paymentBoxHtml}
        <div class="footer">
          <div>Impressora: ${printerConfig.impressora || 'Padrão'}</div>
          <div>Sistema de Gestão FastOrder</div>
        </div>
        <script>
          window.onload = function() {
            window.print();
            setTimeout(function() { window.close(); }, 500);
          };
        </script>
      </body>
    </html>
  `);
  printWindow.document.close();
}
