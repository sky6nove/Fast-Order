import { Product, Ingredient, ComplementGroup, ProductChannel } from '../types';

/**
 * Retorna o preço do produto para o canal especificado:
 * - 'balcao': precoBalcao ?? preco
 * - 'delivery': precoDelivery ?? preco
 * - 'marketplace': precoMarketplace ?? precoDelivery ?? preco
 */
export function getProductChannelPrice(
  product: Product,
  channel: ProductChannel = 'balcao'
): number {
  const base = Number(product.preco) || 0;
  if (channel === 'balcao') {
    return product.precoBalcao !== undefined && product.precoBalcao !== null && !Number.isNaN(Number(product.precoBalcao))
      ? Number(product.precoBalcao)
      : base;
  }
  if (channel === 'delivery') {
    return product.precoDelivery !== undefined && product.precoDelivery !== null && !Number.isNaN(Number(product.precoDelivery))
      ? Number(product.precoDelivery)
      : base;
  }
  if (channel === 'marketplace') {
    if (product.precoMarketplace !== undefined && product.precoMarketplace !== null && !Number.isNaN(Number(product.precoMarketplace))) {
      return Number(product.precoMarketplace);
    }
    if (product.precoDelivery !== undefined && product.precoDelivery !== null && !Number.isNaN(Number(product.precoDelivery))) {
      return Number(product.precoDelivery);
    }
    return base;
  }
  return base;
}

/**
 * Verifica se o produto está ativo tanto na chave geral quanto no canal de venda específico.
 */
export function isProductActiveInChannel(
  product: Product,
  channel: ProductChannel
): boolean {
  if (!product.ativo) return false;
  if (channel === 'balcao') {
    return product.ativoBalcao !== false;
  }
  if (channel === 'delivery') {
    return product.ativoDelivery !== false;
  }
  if (channel === 'marketplace') {
    return product.ativoMarketplace !== false;
  }
  return true;
}

export function formatProductDisplayPrice(
  product: Product,
  ingredients: Ingredient[],
  complementGroups: ComplementGroup[],
  channel: ProductChannel = 'balcao'
): string {
  const basePrice = getProductChannelPrice(product, channel) || 0;

  if (basePrice === 0) {
    let minPrice = 0;
    if (product.gruposComplementosIds && product.gruposComplementosIds.length > 0) {
      let lowestOptionPrice = Infinity;
      let requiredSum = 0;

      for (const gId of product.gruposComplementosIds) {
        const group = complementGroups.find((g) => g.id === gId);
        if (!group || !group.ativo) continue;

        const groupIngs = ingredients.filter((i) => i.grupoId === gId && i.ativo);
        if (groupIngs.length === 0) continue;

        const minIngPrice = Math.min(...groupIngs.map((i) => i.precoAdicional || 0));

        if (group.obrigatorio || group.minimo > 0) {
          requiredSum += minIngPrice;
        } else {
          if (minIngPrice < lowestOptionPrice) {
            lowestOptionPrice = minIngPrice;
          }
        }
      }

      if (requiredSum > 0) {
        minPrice = requiredSum;
      } else if (lowestOptionPrice !== Infinity) {
        minPrice = lowestOptionPrice;
      }
    }

    if (minPrice > 0) {
      return `a partir de R$ ${minPrice.toFixed(2).replace('.', ',')}`;
    }
    return 'R$ 0,00';
  }

  return `R$ ${basePrice.toFixed(2).replace('.', ',')}`;
}
