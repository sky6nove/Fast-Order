import QRCode from 'qrcode';
import { Order, StoreSettings, Product } from '../types';
import { getOrderAttentionItems, getOrderUniqueAlertIcons } from './alertIcons';
import { isOrderFullyPaid, getOrderCodigoLocalizador, formatOrderNumber, getOrderItemComplementsUnitPrice, getOrderItemTotal } from './orderUtils';

export async function printOrderReceipt(
  order: Order,
  settings: StoreSettings,
  section: 'totem' | 'pedidos' | 'cozinha',
  force: boolean = false,
  allProducts?: Product[]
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
    window.print();
    return;
  }

  const codigoLocalizador = getOrderCodigoLocalizador(order);

  let qrCodeDataUrl = '';
  try {
    // O QRCode representa diretamente o código localizador para escaneamento no portal de entregas
    qrCodeDataUrl = await QRCode.toDataURL(codigoLocalizador, { width: 140, margin: 1 });
  } catch (e) {
    console.error('QR code generation error', e);
  }

  const sectionLabel =
    section === 'totem'
      ? 'VIA TOTEM'
      : section === 'cozinha'
      ? 'VIA COZINHA'
      : 'VIA CAIXA / PEDIDOS';

  const hideValues = Boolean('ocultarValores' in printerConfig && printerConfig.ocultarValores);

  const attentionItems = getOrderAttentionItems(order, allProducts);
  const uniqueAlertIcons = getOrderUniqueAlertIcons(order, allProducts);

  const itemsHtml = order.itens
    .map((item) => {
      const compUnitSum = getOrderItemComplementsUnitPrice(item);
      const itemTotalValue = getOrderItemTotal(item);
      const qty = Number(item.quantidade) || 1;
      const baseUnit = Number(item.precoUnitario || 0);

      return `
    <div style="border-bottom: 1px dashed #000; padding: 6px 0;">
      <div style="display: flex; justify-content: space-between; font-size: 13px; font-weight: 900;">
        <span>${qty}x ${item.nomeProduto}${item.isCombo ? ' [COMBO]' : ''}</span>
        ${!hideValues ? `<span>R$ ${itemTotalValue.toFixed(2).replace('.', ',')}</span>` : ''}
      </div>
      ${
        !hideValues && compUnitSum > 0
          ? `<div style="display: flex; justify-content: space-between; font-size: 10px; color: #333; padding-left: 8px; margin-top: 2px;">
               <span>Valor base (${qty}x R$ ${baseUnit.toFixed(2).replace('.', ',')})</span>
               <span>R$ ${(baseUnit * qty).toFixed(2).replace('.', ',')}</span>
             </div>`
          : ''
      }
      ${
        item.isCombo && item.comboSubItens && item.comboSubItens.length > 0
          ? `<div style="font-size: 11px; font-weight: 900; color: #000; margin-top: 3px; background: #eee; padding: 3px 5px; border-radius: 3px;">
              ${item.comboSubItens
                .map(
                  (sub) => `
                <div style="margin-bottom: 2px;">
                  <div>• ${sub.quantidade}x ${sub.nomeProduto}</div>
                  ${
                    sub.ingredientesRemovidos && sub.ingredientesRemovidos.length > 0
                      ? `<div style="padding-left: 8px; font-size: 10px;">SEM: ${sub.ingredientesRemovidos.join(', ')}</div>`
                      : ''
                  }
                  ${
                    sub.complementosSelecionados && sub.complementosSelecionados.length > 0
                      ? `<div style="padding-left: 8px; font-size: 10px;">
                          ${sub.complementosSelecionados
                            .map((c) => {
                              const cp = Number(c.preco || 0);
                              return `<div style="display: flex; justify-content: space-between;">
                                <span>+ ${c.ingredienteNome}</span>
                                ${!hideValues ? `<span>${cp > 0 ? `+R$ ${cp.toFixed(2).replace('.', ',')}` : 'R$ 0,00'}</span>` : ''}
                              </div>`;
                            })
                            .join('')}
                        </div>`
                      : ''
                  }
                </div>
              `
                )
                .join('')}
             </div>`
          : ''
      }
      ${
        item.isMeiaMeia && item.meia1 && item.meia2
          ? `<div style="font-size: 11px; font-weight: 900; color: #000; margin-top: 2px; background: #eee; padding: 3px 5px; border-radius: 3px;">
              <div>🍕 ½ ${item.meia1.nome} ${!hideValues ? `(R$ ${item.meia1.precoOriginal.toFixed(2).replace('.', ',')})` : ''}</div>
              <div>🍕 ½ ${item.meia2.nome} ${!hideValues ? `(R$ ${item.meia2.precoOriginal.toFixed(2).replace('.', ',')})` : ''}</div>
              ${!hideValues ? `<div style="font-size: 10px; font-style: italic; color: #444;">Regra: Cobrado pelo ${item.tipoCalculoMeia === 'media' ? 'valor médio' : 'maior valor'}</div>` : ''}
             </div>`
          : ''
      }
      ${
        item.ingredientesRemovidos.length > 0
          ? `<div style="font-size: 11px; font-weight: 900; color: #000; margin-top: 2px; padding-left: 8px;">SEM: ${item.ingredientesRemovidos.join(', ')}</div>`
          : ''
      }
      ${
        item.complementosSelecionados.length > 0
          ? `<div style="font-size: 11px; font-weight: 900; color: #000; margin-top: 2px; padding-left: 8px;">
              ${item.complementosSelecionados
                .map((c) => {
                  const cp = Number(c.preco || 0);
                  const totalComp = cp * qty;
                  return `<div style="display: flex; justify-content: space-between;">
                    <span>+ ${c.ingredienteNome}${qty > 1 && cp > 0 ? ` (${qty}x R$ ${cp.toFixed(2).replace('.', ',')})` : ''}</span>
                    ${!hideValues ? `<span>${cp > 0 ? `+R$ ${totalComp.toFixed(2).replace('.', ',')}` : 'R$ 0,00'}</span>` : ''}
                  </div>`;
                })
                .join('')}
            </div>`
          : ''
      }
      ${
        item.observacao
          ? `<div style="font-size: 11px; font-weight: 900; color: #000; margin-top: 2px;">OBS: "${item.observacao}"</div>`
          : ''
      }
    </div>
  `;
    })
    .join('');

  const groupedComplements = (order.complementosPedido || []).reduce((acc: Record<string, { nome: string; grupoNome: string; preco: number; count: number }>, c) => {
    const key = `${c.grupoId || ''}_${c.ingredienteId || c.ingredienteNome || c.nome}`;
    const name = c.ingredienteNome || c.nome || 'Complemento';
    const qty = Number(c.quantidade) || 1;
    const price = Number(c.preco) || 0;
    if (!acc[key]) {
      acc[key] = {
        nome: name,
        grupoNome: c.grupoNome || 'Adicional da Sacola',
        preco: price,
        count: qty,
      };
    } else {
      acc[key].count += qty;
    }
    return acc;
  }, {});

  const groupedComplementsList = Object.values(groupedComplements);

  let complementosPedidoHtml = '';
  if (groupedComplementsList.length > 0) {
    complementosPedidoHtml = `
      <div style="border: 2px dashed #000; padding: 6px; margin: 8px 0; background: #fafafa;">
        <div style="font-size: 11px; font-weight: 900; text-transform: uppercase; border-bottom: 1.5px solid #000; padding-bottom: 3px; margin-bottom: 4px;">
          🛍️ COMPLEMENTOS DA SACOLA / FINAL DO PEDIDO:
        </div>
        ${groupedComplementsList
          .map(
            (c) => `
          <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: 900; margin-top: 3px;">
            <span>• ${c.count > 1 ? `${c.count}x ` : ''}${c.nome} <span style="font-size: 9px; font-weight: normal; color: #444;">(${c.grupoNome})</span></span>
            ${!hideValues ? `<span>${c.preco > 0 ? `R$ ${(c.preco * c.count).toFixed(2).replace('.', ',')}` : 'R$ 0,00'}</span>` : ''}
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  const isPaid = isOrderFullyPaid(order);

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

  const trocaNoticeHtml = order.trocaFormaPagamento
    ? `<div style="margin-top: 6px; padding: 4px; border: 1px dashed #000; font-size: 10px; font-weight: 900; background: #fff; text-align: left;">
        ⚠️ FORMA ALTERADA PELO CLIENTE (${order.trocaFormaPagamento.dataHora}):<br/>
        De: ${order.trocaFormaPagamento.formaAntiga}<br/>
        Para: ${order.trocaFormaPagamento.novaForma}
       </div>`
    : '';

  const paymentBoxHtml = isPaid
    ? `<div style="margin-top: 10px; padding: 8px; border: 2px solid #000; text-align: center; font-size: 14px; font-weight: 900; background: #e0e0e0; text-transform: uppercase;">
        (NÃO COBRAR - PEDIDO PAGO)
       </div>`
    : `<div style="margin-top: 10px; padding: 8px; border: 2px dashed #000; text-align: center; font-size: 13px; font-weight: 900; background: #fafafa;">
        <div style="font-size: 14px; font-weight: 900; text-transform: uppercase;">Cobrar do cliente (${paymentMethodText})</div>
        ${trocoHtml}
        ${trocaNoticeHtml}
       </div>`;

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>Imprimir Pedido ${formatOrderNumber(order.senha)} - ${sectionLabel}</title>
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
            margin-bottom: 8px;
          }
          .store-name { font-size: 16px; font-weight: 900; text-transform: uppercase; }
          .via { font-size: 11px; font-weight: 900; margin-top: 4px; background: #000; color: #fff; display: inline-block; padding: 2px 6px; border-radius: 3px; }
          .senha-container {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 6px;
            margin-top: 8px;
            padding-top: 4px;
            border-top: 1px dashed #000;
          }
          .senha-left {
            text-align: left;
            flex: 1;
          }
          .senha-label { font-size: 10px; font-weight: 900; color: #000; text-transform: uppercase; letter-spacing: 0.5px; }
          .senha { font-size: 38px; font-weight: 900; letter-spacing: -1.5px; margin: 1px 0 0 0; line-height: 1; }
          .alert-icons-wrap {
            display: flex;
            align-items: center;
            gap: 4px;
            flex-wrap: wrap;
            justify-content: flex-end;
          }
          .alert-icon-card {
            border: 2.5px solid #000;
            border-radius: 4px;
            padding: 2px 4px;
            background: #fff;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            min-width: 44px;
            text-align: center;
          }
          .alert-icon-label {
            font-size: 8px;
            font-weight: 900;
            text-transform: uppercase;
            color: #000;
            line-height: 1;
            margin-top: 1px;
          }
          .attention-box {
            margin: 8px 0;
            padding: 6px 8px;
            border: 2.5px solid #000;
            background: #fff;
            text-align: left;
          }
          .attention-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 2px solid #000;
            padding-bottom: 3px;
            margin-bottom: 4px;
            font-size: 11px;
            font-weight: 900;
            text-transform: uppercase;
          }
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
          
          <!-- Order Number shifted left with Alert Icons beside it -->
          <div class="senha-container">
            <div class="senha-left">
              <div class="senha-label">NÚMERO DO PEDIDO</div>
              <div class="senha">${formatOrderNumber(order.senha)}</div>
              <div style="margin-top: 5px; padding-top: 3px; border-top: 1px dotted #000; text-align: left;">
                <div style="font-size: 9px; font-weight: 900; text-transform: uppercase; color: #000; letter-spacing: 0.5px;">CÓDIGO LOCALIZADOR:</div>
                <div style="font-size: 17px; font-weight: 900; letter-spacing: 2px; font-family: 'Courier New', Courier, monospace; line-height: 1.1;">${codigoLocalizador}</div>
              </div>
            </div>
            ${
              uniqueAlertIcons.length > 0
                ? `
              <div class="alert-icons-wrap">
                ${uniqueAlertIcons
                  .map(
                    (icon) => `
                  <div class="alert-icon-card">
                    <div style="width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">
                      ${icon.thermalSvg(28)}
                    </div>
                    <span class="alert-icon-label">${icon.shortLabel}</span>
                  </div>
                `
                  )
                  .join('')}
              </div>`
                : ''
            }
          </div>

          ${
            order.isComplemento
              ? `
          <div style="border: 2px dashed #000; padding: 6px; margin: 8px 0; text-align: center; font-weight: 900; background: #eee;">
            <div style="font-size: 15px; letter-spacing: 1px;">*** ROTA DE COMPLEMENTO ***</div>
            <div style="font-size: 12px; margin-top: 2px;">MOTIVO: ${order.complementoInfo?.motivo || 'Complemento'}</div>
            ${order.complementoInfo?.relato ? `<div style="font-size: 11px; margin-top: 2px;">OBS: "${order.complementoInfo.relato}"</div>` : ''}
            <div style="font-size: 11px; margin-top: 2px;">Taxa Entregador: R$ ${(order.enderecoEntrega?.taxaEntrega || 0).toFixed(2).replace('.', ',')}</div>
          </div>
          `
              : ''
          }
        </div>

        ${
          attentionItems.length > 0 || groupedComplementsList.length > 0
            ? `
          <div class="attention-box">
            <div class="attention-header">
              <span>⚠️ NÃO ESQUECER (${attentionItems.length + groupedComplementsList.length}):</span>
              <span style="background: #000; color: #fff; padding: 1px 4px; border-radius: 2px; font-size: 9px;">CONFERIR</span>
            </div>
            <div style="font-size: 11px; font-weight: 900; line-height: 1.4;">
              ${attentionItems
                .map(
                  (att) => `
                <div style="display: flex; align-items: center; gap: 4px; margin-top: 2px;">
                  <span>[  ]</span>
                  <span><strong>${att.item.quantidade}x ${att.item.nomeProduto}</strong></span>
                </div>
              `
                )
                .join('')}
              ${groupedComplementsList
                .map(
                  (c) => `
                <div style="display: flex; align-items: center; gap: 4px; margin-top: 2px;">
                  <span>[  ]</span>
                  <span><strong>${c.count > 1 ? `${c.count}x ` : ''}${c.nome}</strong> (${c.grupoNome})</span>
                </div>
              `
                )
                .join('')}
            </div>
          </div>`
            : ''
        }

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
              ${order.enderecoEntrega.referencia ? `<div><strong>Referência:</strong> ${order.enderecoEntrega.referencia}</div>` : ''}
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
        ${complementosPedidoHtml}
        ${
          !hideValues
            ? `<div class="total">TOTAL: R$ ${order.total.toFixed(2).replace('.', ',')}</div>`
            : ''
        }
        ${paymentBoxHtml}
        ${
          qrCodeDataUrl
            ? `
          <div style="text-align: center; margin: 12px 0; border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 8px 0;">
            <img src="${qrCodeDataUrl}" alt="QR Code Localizador" style="width: 115px; height: 115px; display: block; margin: 0 auto;" />
            <div style="font-size: 13px; font-weight: 900; margin-top: 5px; letter-spacing: 2px; font-family: 'Courier New', Courier, monospace;">LOCALIZADOR: ${codigoLocalizador}</div>
            <div style="font-size: 9px; font-weight: 900; color: #000; margin-top: 2px; text-transform: uppercase;">📱 ESCANEIE OU DIGITE NO SEU PORTAL DE ENTREGAS</div>
          </div>`
            : ''
        }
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
