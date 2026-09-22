import React from 'react';
import { Product, ComplementGroup, Ingredient } from '../types';
import { ToggleSwitch } from './ToggleSwitch';
import { InlinePriceEdit } from './InlinePriceEdit';
import { useStore } from '../context/StoreContext';
import { Layers, ChevronUp, AlertCircle } from 'lucide-react';

interface ProductComplementsAccordionProps {
  product: Product;
  complementGroups: ComplementGroup[];
  ingredients: Ingredient[];
  onToggleGroup: (group: ComplementGroup) => void;
  onToggleIngredient: (ingredient: Ingredient) => void;
  onUpdateIngredientPrice?: (ingredient: Ingredient, newPrice: number) => void;
  onClose?: () => void;
  isCompact?: boolean;
}

export const ProductComplementsAccordion: React.FC<ProductComplementsAccordionProps> = ({
  product,
  complementGroups,
  ingredients,
  onToggleGroup,
  onToggleIngredient,
  onUpdateIngredientPrice,
  onClose,
  isCompact = false,
}) => {
  const { updateIngredient } = useStore();
  const linkedGroups = (product.gruposComplementosIds || [])
    .map((gId) => complementGroups.find((g) => g.id === gId))
    .filter((g): g is ComplementGroup => Boolean(g));

  if (linkedGroups.length === 0) {
    return (
      <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
        <AlertCircle size={14} className="text-amber-600 shrink-0" />
        <span>Nenhum grupo de complemento associado a este produto.</span>
      </div>
    );
  }

  return (
    <div className={`bg-stone-50/90 rounded-xl border border-stone-200/90 ${isCompact ? 'p-3' : 'p-4'} shadow-2xs space-y-3`}>
      <div className="flex items-center justify-between border-b border-stone-200 pb-2">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-800">
            <Layers size={13} />
          </div>
          <div>
            <span className="font-serif font-bold text-stone-900 text-xs sm:text-sm">
              Complementos vinculados ({linkedGroups.length} {linkedGroups.length === 1 ? 'grupo' : 'grupos'})
            </span>
            <p className="text-[10px] text-stone-500">
              Use as chaves liga/desliga para pausar ou ativar grupos e itens em tempo real
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] font-semibold text-stone-500 hover:text-stone-800 flex items-center gap-1 px-2 py-1 rounded-md hover:bg-stone-200/70 transition-colors"
          >
            <ChevronUp size={13} />
            <span>Recolher</span>
          </button>
        )}
      </div>

      <div className={`grid ${isCompact ? 'grid-cols-1 gap-2.5' : 'grid-cols-1 md:grid-cols-2 gap-3'}`}>
        {linkedGroups.map((grp) => {
          const groupItems = ingredients.filter((i) => i.grupoId === grp.id);

          return (
            <div
              key={grp.id}
              className={`p-3 rounded-lg border transition-all ${
                grp.ativo
                  ? 'bg-white border-stone-200/90 shadow-2xs'
                  : 'bg-stone-100/80 border-stone-300 opacity-75'
              }`}
            >
              {/* Group Header */}
              <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2 mb-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-serif font-bold text-stone-900 text-xs truncate">
                      {grp.nome}
                    </span>
                    {grp.obrigatorio && (
                      <span className="bg-rose-100 text-rose-800 text-[9px] font-bold px-1.5 py-0.2 rounded border border-rose-200 shrink-0">
                        Obrigatório
                      </span>
                    )}
                    {grp.finalPedido && (
                      <span className="bg-blue-100 text-blue-800 text-[9px] font-bold px-1.5 py-0.2 rounded border border-blue-200 shrink-0">
                        Final Pedido
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-stone-500 mt-0.5">
                    Mín: {grp.minimo} • Máx: {grp.maximo}
                  </p>
                </div>

                <div className="shrink-0">
                  <ToggleSwitch
                    size="sm"
                    checked={grp.ativo}
                    onChange={() => onToggleGroup(grp)}
                    labelOn="Grupo Ativo"
                    labelOff="Pausado"
                    title={grp.ativo ? 'Clique para pausar este grupo' : 'Clique para ativar este grupo'}
                  />
                </div>
              </div>

              {/* Items List */}
              <div className="space-y-1.5">
                {groupItems.length > 0 ? (
                  groupItems.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between p-1.5 px-2 rounded-md text-xs border transition-all ${
                        item.ativo && grp.ativo
                          ? 'bg-stone-50 border-stone-200 text-stone-800'
                          : 'bg-stone-100/80 border-stone-200/60 text-stone-400'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <span className={`font-medium truncate ${!item.ativo ? 'line-through text-stone-400' : ''}`}>
                          {item.nome}
                        </span>
                        <InlinePriceEdit
                          value={item.precoAdicional}
                          prefix="+ R$ "
                          min={0}
                          title="Clique para editar o valor deste complemento (salva automaticamente)"
                          className="text-[10px] font-bold text-stone-600 hover:text-stone-900 shrink-0"
                          onSave={(newPreco) => {
                            if (onUpdateIngredientPrice) {
                              onUpdateIngredientPrice(item, newPreco);
                            } else {
                              updateIngredient({ ...item, precoAdicional: newPreco });
                            }
                          }}
                        />
                      </div>

                      <div className="shrink-0">
                        <ToggleSwitch
                          size="sm"
                          checked={item.ativo}
                          onChange={() => onToggleIngredient(item)}
                          labelOn="Ativo"
                          labelOff="Pausado"
                          title={item.ativo ? 'Clique para pausar este item' : 'Clique para ativar este item'}
                        />
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-[10px] text-stone-400 italic text-center py-1.5">
                    Nenhum item cadastrado neste grupo.
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
export default ProductComplementsAccordion;
