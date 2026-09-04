import { Product, Ingredient, ComplementGroup } from '../types';

export function formatProductDisplayPrice(
  product: Product,
  ingredients: Ingredient[],
  complementGroups: ComplementGroup[]
): string {
  const basePrice = product.preco || 0;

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
