import { Product, StoreSettings, ProductChannel } from '../types';
import { isProductActiveInChannel } from './productPriceUtils';

/**
 * Calculates the price of a half-and-half pizza based on the store's calculation rule.
 */
export function calculateMeiaMeiaPrice(
  preco1: number,
  preco2: number,
  regra: 'maior_valor' | 'media' = 'maior_valor'
): number {
  if (regra === 'media') {
    return (preco1 + preco2) / 2;
  }
  return Math.max(preco1, preco2);
}

/**
 * Formats the name for a half-and-half pizza order item.
 */
export function formatMeiaMeiaItemName(nome1: string, nome2: string): string {
  // Clean prefixes if they already include "Pizza"
  const clean1 = nome1.replace(/^pizza\s+/i, '');
  const clean2 = nome2.replace(/^pizza\s+/i, '');
  return `Pizza ½ ${clean1} / ½ ${clean2}`;
}

/**
 * Gets all eligible products that can be selected as the second half.
 */
export function getEligibleHalfProducts(
  primaryProduct: Product,
  allProducts: Product[],
  channel?: ProductChannel
): Product[] {
  const activeProducts = allProducts.filter((p) =>
    channel ? isProductActiveInChannel(p, channel) : p.ativo
  );

  // If primary product specifies a specific category for half-and-half:
  if (primaryProduct.categoriaMeiaMeiaId) {
    const fromCategory = activeProducts.filter(
      (p) => p.categoriaId === primaryProduct.categoriaMeiaMeiaId
    );
    if (fromCategory.length > 0) {
      return fromCategory;
    }
  }

  // Otherwise, match products in the same category that also have permiteMeiaMeia or are in the same category
  const sameCategory = activeProducts.filter((p) => p.categoriaId === primaryProduct.categoriaId);
  if (sameCategory.length > 0) {
    return sameCategory;
  }

  // Fallback to all products with permiteMeiaMeia
  const allMeiaMeia = activeProducts.filter((p) => p.permiteMeiaMeia);
  return allMeiaMeia.length > 0 ? allMeiaMeia : activeProducts;
}
