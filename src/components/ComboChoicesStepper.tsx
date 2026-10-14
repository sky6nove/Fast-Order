import React, { useState, useMemo } from 'react';
import { ComboChoiceGroup, ComboChoiceOption, Product } from '../types';
import { Search, Plus, Minus, ChevronLeft, ChevronRight, Check } from 'lucide-react';

interface ComboChoicesStepperProps {
  comboGrupos: ComboChoiceGroup[];
  products: Product[];
  selections: Record<string, Record<string, number>>;
  onChangeSelections: React.Dispatch<React.SetStateAction<Record<string, Record<string, number>>>>;
}

export const ComboChoicesStepper: React.FC<ComboChoicesStepperProps> = ({
  comboGrupos,
  products,
  selections,
  onChangeSelections,
}) => {
  const activeGroups = useMemo(() => {
    return (comboGrupos || []).filter((g) => g.ativo && g.opcoes && g.opcoes.some((o) => o.ativo));
  }, [comboGrupos]);

  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  if (activeGroups.length === 0) return null;

  const safeStepIdx = Math.min(currentStepIdx, activeGroups.length - 1);
  const currentGroup = activeGroups[safeStepIdx];

  const getGroupTotalSelected = (groupId: string): number => {
    const map = (selections[groupId] || {}) as Record<string, number>;
    return Object.values(map).reduce((sum: number, q: any): number => sum + Number(q || 0), 0);
  };

  const handleSelectOption = (group: ComboChoiceGroup, option: ComboChoiceOption, delta: number) => {
    onChangeSelections((prev) => {
      const groupMap = { ...((prev[group.id] || {}) as Record<string, number>) };
      const currentQty = Number(groupMap[option.id] || 0);
      const totalSelected: number = Object.values(groupMap).reduce((a: number, b: any): number => a + Number(b || 0), 0);

      if (delta > 0) {
        if (group.maximo === 1 && totalSelected >= 1) {
          // Substitui automaticamente se o limite máximo for 1
          return {
            ...prev,
            [group.id]: { [option.id]: 1 },
          };
        }
        if (totalSelected >= group.maximo) return prev;
        groupMap[option.id] = currentQty + 1;
      } else {
        if (currentQty <= 0) return prev;
        const nextQty = currentQty - 1;
        if (nextQty <= 0) {
          delete groupMap[option.id];
        } else {
          groupMap[option.id] = nextQty;
        }
      }

      return {
        ...prev,
        [group.id]: groupMap,
      };
    });
  };

  const selectedCount = getGroupTotalSelected(currentGroup.id);
  const minRequired = currentGroup.obrigatorio ? Math.max(1, currentGroup.minimo || 1) : currentGroup.minimo || 0;
  const isCurrentStepComplete = selectedCount >= minRequired;

  const filteredOptions = currentGroup.opcoes.filter((opt) => {
    if (!opt.ativo) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      opt.nome.toLowerCase().includes(q) ||
      (opt.descricao || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="rounded-2xl border border-stone-200 bg-white overflow-hidden shadow-2xs">
      {/* Navegação de Etapas no Topo (Estilo das Imagens: Voltar / Etapa X de Y / Avançar) */}
      <div className="px-3.5 py-2.5 bg-stone-100 border-b border-stone-200 flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={safeStepIdx === 0}
          onClick={() => {
            setSearchQuery('');
            setCurrentStepIdx((i) => Math.max(0, i - 1));
          }}
          className="px-3 py-1.5 rounded-lg bg-stone-700 hover:bg-stone-800 text-white font-bold text-xs disabled:opacity-35 flex items-center gap-1 transition-colors cursor-pointer"
        >
          <ChevronLeft size={14} />
          Voltar
        </button>

        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
          {activeGroups.map((grp, idx) => {
            const count = getGroupTotalSelected(grp.id);
            const req = grp.obrigatorio ? Math.max(1, grp.minimo || 1) : grp.minimo || 0;
            const done = count >= req && count > 0;
            const isCurrent = idx === safeStepIdx;
            return (
              <button
                key={grp.id}
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentStepIdx(idx);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 shrink-0 cursor-pointer ${
                  isCurrent
                    ? 'bg-[#D94B2B] text-white shadow-2xs'
                    : done
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-white text-stone-600 border border-stone-200'
                }`}
              >
                <span>{idx + 1}º</span>
                {done && <Check size={11} strokeWidth={3} />}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={safeStepIdx >= activeGroups.length - 1}
          onClick={() => {
            setSearchQuery('');
            setCurrentStepIdx((i) => Math.min(activeGroups.length - 1, i + 1));
          }}
          className={`px-3 py-1.5 rounded-lg font-bold text-xs disabled:opacity-35 flex items-center gap-1 transition-colors cursor-pointer ${
            isCurrentStepComplete
              ? 'bg-[#D94B2B] hover:bg-[#B83214] text-white shadow-2xs'
              : 'bg-stone-700 hover:bg-stone-800 text-white'
          }`}
        >
          Avançar
          <ChevronRight size={14} />
        </button>
      </div>

      {/* Cabeçalho da Etapa Atual (Igual à referência: "Escolha o Lanche - I", "Escolha até 1 opção", Badge "Obrigatório" e Busca) */}
      <div className="p-4 bg-[#FAF8F5] border-b border-stone-200 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h4 className="font-serif font-bold text-stone-900 text-sm sm:text-base">
              {currentGroup.nome}
            </h4>
            <p className="text-xs text-stone-500 mt-0.5">
              {currentGroup.descricao ||
                `Escolha até ${currentGroup.maximo} ${
                  currentGroup.maximo === 1 ? 'opção' : 'opções'
                }`}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2 py-0.5 rounded bg-stone-200/80 text-stone-800 font-bold text-[10px]">
              {selectedCount}/{currentGroup.maximo}
            </span>
            {currentGroup.obrigatorio ? (
              <span
                className={`px-2.5 py-1 rounded font-bold text-[10px] uppercase tracking-wider ${
                  isCurrentStepComplete
                    ? 'bg-emerald-600 text-white'
                    : 'bg-stone-700 text-white'
                }`}
              >
                {isCurrentStepComplete ? 'Concluído' : 'Obrigatório'}
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded bg-stone-200 text-stone-700 font-bold text-[10px] uppercase tracking-wider">
                Opcional
              </span>
            )}
          </div>
        </div>

        {/* Barra de Pesquisa "Digite para buscar..." */}
        <div className="relative">
          <Search size={14} className="absolute left-3 top-2.5 text-stone-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Digite para buscar..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-stone-300 bg-white text-xs text-stone-900 focus:outline-hidden focus:border-[#D94B2B]"
          />
        </div>
      </div>

      {/* Lista de Produtos da Etapa com Foto, Descrição e Botão + */}
      <div className="divide-y divide-stone-200/70 max-h-80 overflow-y-auto px-4">
        {filteredOptions.map((opt) => {
          const linkedProd = products.find((p) => p.id === opt.produtoId);
          const img = opt.imagem || linkedProd?.imagem;
          const desc = opt.descricao ?? linkedProd?.descricao ?? '';
          const qty = (selections[currentGroup.id] || {})[opt.id] || 0;

          return (
            <div
              key={opt.id}
              onClick={() => {
                if (qty === 0) {
                  handleSelectOption(currentGroup, opt, 1);
                  // Se máximo é 1 e já completou a etapa, avança automaticamente para a próxima etapa após breve instante
                  if (currentGroup.maximo === 1 && safeStepIdx < activeGroups.length - 1) {
                    setTimeout(() => {
                      setSearchQuery('');
                      setCurrentStepIdx((prev) => Math.min(activeGroups.length - 1, prev + 1));
                    }, 220);
                  }
                }
              }}
              className={`py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                qty > 0 ? 'bg-amber-50/40 -mx-4 px-4' : 'hover:bg-stone-50/60 -mx-4 px-4'
              }`}
            >
              <div className="flex-1 min-w-0 pr-2">
                <h5 className="font-bold text-stone-900 text-xs sm:text-sm leading-snug">
                  {opt.nome}
                </h5>
                {desc && (
                  <p className="text-[11px] text-stone-500 line-clamp-2 mt-0.5 leading-relaxed">
                    {desc}
                  </p>
                )}
                {opt.precoAdicional > 0 && (
                  <span className="inline-block mt-1 text-xs font-bold text-[#D94B2B]">
                    + R$ {opt.precoAdicional.toFixed(2).replace('.', ',')}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                {img && (
                  <img
                    src={img}
                    alt={opt.nome}
                    className="w-14 h-14 rounded-xl object-cover border border-stone-200 bg-stone-100 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                )}

                {qty > 0 ? (
                  <div className="flex items-center gap-1.5 bg-white rounded-xl p-1 border border-[#D94B2B]/40 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => handleSelectOption(currentGroup, opt, -1)}
                      className="w-6 h-6 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-xs flex items-center justify-center cursor-pointer"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="text-xs font-extrabold text-[#D94B2B] w-4 text-center">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectOption(currentGroup, opt, 1)}
                      className="w-6 h-6 rounded-lg bg-[#D94B2B] hover:bg-[#B83214] text-white font-bold text-xs flex items-center justify-center cursor-pointer"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectOption(currentGroup, opt, 1);
                      if (currentGroup.maximo === 1 && safeStepIdx < activeGroups.length - 1) {
                        setTimeout(() => {
                          setSearchQuery('');
                          setCurrentStepIdx((prev) => Math.min(activeGroups.length - 1, prev + 1));
                        }, 220);
                      }
                    }}
                    className="w-8 h-8 rounded-xl border border-stone-200 bg-stone-50 hover:bg-[#D94B2B] hover:text-white hover:border-[#D94B2B] text-[#D94B2B] flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Plus size={16} />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {filteredOptions.length === 0 && (
          <div className="py-6 text-center text-xs text-stone-400">
            Nenhum produto encontrado para "{searchQuery}".
          </div>
        )}
      </div>
    </div>
  );
};
