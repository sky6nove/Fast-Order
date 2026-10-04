import { ItemAlertaEsquecimentoIcone, Product, Order, OrderItem } from '../types';

export interface AlertIconOption {
  id: ItemAlertaEsquecimentoIcone;
  label: string;
  shortLabel: string;
  descricao: string;
  emoji: string;
  thermalSvg: (size?: number) => string;
}

export const ALERT_ICON_OPTIONS: AlertIconOption[] = [
  {
    id: 'bebida',
    label: 'Bebida / Refrigerante / Suco',
    shortLabel: 'BEBIDA',
    descricao: 'Refrigerantes, sucos, cervejas e garrafas',
    emoji: '🥤',
    thermalSvg: (size = 32) => `
      <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Can/Cup Body -->
        <rect x="7" y="10" width="18" height="19" rx="3" fill="#000000" stroke="#000000" stroke-width="2" />
        <!-- Inner Cutout highlight -->
        <path d="M11 14H21V25C21 25.5523 20.5523 26 20 26H12C11.4477 26 11 25.5523 11 25V14Z" fill="#FFFFFF" />
        <!-- Soda can ridges -->
        <line x1="13" y1="18" x2="19" y2="18" stroke="#000000" stroke-width="2" stroke-linecap="round" />
        <line x1="13" y1="22" x2="19" y2="22" stroke="#000000" stroke-width="2" stroke-linecap="round" />
        <!-- Straw / Opening Top -->
        <rect x="10" y="7" width="12" height="3" rx="1.5" fill="#000000" />
        <path d="M21 2L18 7" stroke="#000000" stroke-width="2.5" stroke-linecap="round" />
      </svg>
    `,
  },
  {
    id: 'talher',
    label: 'Talheres / Descartáveis',
    shortLabel: 'TALHER',
    descricao: 'Garfo, faca, colher, guardanapos e sachês',
    emoji: '🍴',
    thermalSvg: (size = 32) => `
      <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Fork -->
        <path d="M8 4V13C8 14.6569 9.34315 16 11 16V28H13V16C14.6569 16 16 14.6569 16 13V4" stroke="#000000" stroke-width="2.5" stroke-linecap="round" />
        <line x1="12" y1="4" x2="12" y2="13" stroke="#000000" stroke-width="2.5" />
        <!-- Knife -->
        <path d="M22 4C19.5 7 19 11 19 16V28H21V4H22Z" fill="#000000" stroke="#000000" stroke-width="1.5" stroke-linejoin="round" />
      </svg>
    `,
  },
  {
    id: 'sobremesa',
    label: 'Sobremesa / Doce / Sorvete',
    shortLabel: 'DOCE',
    descricao: 'Bolos, pudins, sorvetes, milk-shakes e doces',
    emoji: '🍰',
    thermalSvg: (size = 32) => `
      <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Cherry on top -->
        <circle cx="16" cy="7" r="3" fill="#000000" />
        <path d="M16 4C18 2 21 3 22 5" stroke="#000000" stroke-width="2" stroke-linecap="round" />
        <!-- Cake Slice -->
        <path d="M4 25L16 11L28 25H4Z" fill="#000000" stroke="#000000" stroke-width="2" stroke-linejoin="round" />
        <!-- Cream layer cutouts -->
        <line x1="9" y1="21" x2="23" y2="21" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" />
        <line x1="12" y1="16" x2="20" y2="16" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" />
        <line x1="4" y1="28" x2="28" y2="28" stroke="#000000" stroke-width="2.5" stroke-linecap="round" />
      </svg>
    `,
  },
  {
    id: 'molho',
    label: 'Molhos / Sachês Extras / Potes',
    shortLabel: 'MOLHO',
    descricao: 'Molhos especiais, maionese temperada, ketchup e mostarda',
    emoji: '🥫',
    thermalSvg: (size = 32) => `
      <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Sauce Bottle Cap -->
        <path d="M12 4H20V8H12V4Z" fill="#000000" />
        <path d="M14 2H18V4H14V2Z" fill="#000000" />
        <!-- Bottle Body -->
        <path d="M9 11C9 9.34315 10.3431 8 12 8H20C21.6569 8 23 9.34315 23 11V26C23 27.6569 21.6569 29 20 29H12C10.3431 29 9 27.6569 9 26V11Z" fill="#000000" stroke="#000000" stroke-width="2" />
        <!-- Label Cutout -->
        <rect x="12" y="14" width="8" height="9" rx="1.5" fill="#FFFFFF" />
        <line x1="14" y1="18" x2="18" y2="18" stroke="#000000" stroke-width="2" />
      </svg>
    `,
  },
  {
    id: 'gelo',
    label: 'Gelo / Copos Descartáveis',
    shortLabel: 'GELO',
    descricao: 'Copos, gelo em cubo ou acessórios',
    emoji: '🧊',
    thermalSvg: (size = 32) => `
      <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Ice Cube 1 -->
        <rect x="4" y="4" width="11" height="11" rx="2" fill="#000000" />
        <rect x="7" y="7" width="5" height="5" rx="1" fill="#FFFFFF" />
        <!-- Ice Cube 2 -->
        <rect x="17" y="4" width="11" height="11" rx="2" fill="#000000" stroke="#000000" stroke-width="2" />
        <!-- Ice Cube 3 -->
        <rect x="4" y="17" width="11" height="11" rx="2" fill="#000000" stroke="#000000" stroke-width="2" />
        <!-- Ice Cube 4 -->
        <rect x="17" y="17" width="11" height="11" rx="2" fill="#000000" />
        <rect x="20" y="20" width="5" height="5" rx="1" fill="#FFFFFF" />
      </svg>
    `,
  },
  {
    id: 'aviso',
    label: 'Alerta / Item Crítico / Outro',
    shortLabel: 'ALERTA',
    descricao: 'Qualquer outro item que os clientes ou entregadores costumam esquecer',
    emoji: '⚠️',
    thermalSvg: (size = 32) => `
      <svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <!-- Warning Triangle Bold -->
        <path d="M16 3L30 27H2L16 3Z" fill="#000000" stroke="#000000" stroke-width="2" stroke-linejoin="round" />
        <!-- Exclamation inside -->
        <path d="M16 11V18" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" />
        <circle cx="16" cy="22.5" r="1.8" fill="#FFFFFF" />
      </svg>
    `,
  },
];

export function getAlertIconOption(id?: ItemAlertaEsquecimentoIcone): AlertIconOption {
  return ALERT_ICON_OPTIONS.find((o) => o.id === id) || ALERT_ICON_OPTIONS[0];
}

export interface AttentionItemInfo {
  item: OrderItem;
  icone: ItemAlertaEsquecimentoIcone;
  config: AlertIconOption;
}

/**
 * Returns all items in an order that have the forget-alert flag
 */
export function getOrderAttentionItems(order: Order, allProducts?: Product[]): AttentionItemInfo[] {
  const result: AttentionItemInfo[] = [];

  for (const item of (order.itens || [])) {
    let hasAlert = item.alertaEsquecimento;
    let iconId = item.iconeEsquecimento;

    // Fallback: check registered product
    let matchedProd: Product | undefined;
    if (allProducts && allProducts.length > 0) {
      matchedProd = allProducts.find((p) => p.id === item.produtoId);
      if (matchedProd?.alertaEsquecimento) {
        hasAlert = true;
        if (!iconId) {
          iconId = matchedProd.iconeEsquecimento || 'bebida';
        }
      }
    }

    if (hasAlert) {
      const finalIconId: ItemAlertaEsquecimentoIcone = iconId || 'aviso';
      if (!item.nomeProduto && matchedProd?.nome) {
        item.nomeProduto = matchedProd.nome;
      }
      result.push({
        item,
        icone: finalIconId,
        config: getAlertIconOption(finalIconId),
      });
    }

    // Check if this item is a Combo containing sub-items with alert flags (e.g., drinks or desserts inside a Combo)
    if (item.isCombo && item.comboSubItens && item.comboSubItens.length > 0 && allProducts && allProducts.length > 0) {
      for (const sub of item.comboSubItens) {
        const subProd = allProducts.find((p) => p.id === sub.produtoId);
        if (subProd?.alertaEsquecimento) {
          const subIconId: ItemAlertaEsquecimentoIcone = subProd.iconeEsquecimento || 'bebida';
          const syntheticItem: OrderItem = {
            ...item,
            id: `${item.id}-sub-${sub.comboItemId}`,
            produtoId: sub.produtoId,
            nomeProduto: `${sub.nomeProduto} (Combo: ${item.nomeProduto})`,
            quantidade: (item.quantidade || 1) * (sub.quantidade || 1),
            alertaEsquecimento: true,
            iconeEsquecimento: subIconId,
          };
          result.push({
            item: syntheticItem,
            icone: subIconId,
            config: getAlertIconOption(subIconId),
          });
        }
      }
    }
  }

  return result;
}

/**
 * Returns unique alert icon configs present in this order
 */
export function getOrderUniqueAlertIcons(order: Order, allProducts?: Product[]): AlertIconOption[] {
  const attentionItems = getOrderAttentionItems(order, allProducts);
  const seen = new Set<ItemAlertaEsquecimentoIcone>();
  const uniqueConfigs: AlertIconOption[] = [];

  for (const att of attentionItems) {
    if (!seen.has(att.icone)) {
      seen.add(att.icone);
      uniqueConfigs.push(att.config);
    }
  }

  return uniqueConfigs;
}
