import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Ingredient } from '../types';
import { Plus, Edit2, Trash2, X } from 'lucide-react';

interface IngredientsViewProps {
  embedded?: boolean;
}

export const IngredientsView: React.FC<IngredientsViewProps> = ({ embedded = false }) => {
  const { ingredients, complementGroups, addIngredient, updateIngredient, deleteIngredient } = useStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIngredient, setEditingIngredient] = useState<Ingredient | null>(null);

  const [nome, setNome] = useState('');
  const [isComplement, setIsComplement] = useState(false);
  const [grupoId, setGrupoId] = useState('');
  const [precoAdicional, setPrecoAdicional] = useState('0.00');
  const [ativo, setAtivo] = useState(true);

  const standardIngredients = ingredients.filter((i) => !i.grupoId);
  const complementIngredients = ingredients.filter((i) => !!i.grupoId);

  const handleOpenModal = (ingredient?: Ingredient) => {
    if (ingredient) {
      setEditingIngredient(ingredient);
      setNome(ingredient.nome);
      setIsComplement(!!ingredient.grupoId);
      setGrupoId(ingredient.grupoId || (complementGroups[0]?.id || ''));
      setPrecoAdicional(ingredient.precoAdicional.toString());
      setAtivo(ingredient.ativo);
    } else {
      setEditingIngredient(null);
      setNome('');
      setIsComplement(false);
      setGrupoId(complementGroups[0]?.id || '');
      setPrecoAdicional('0.00');
      setAtivo(true);
    }
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;

    const numericPrice = isComplement ? parseFloat(precoAdicional.replace(',', '.')) || 0 : 0;

    const ingData = {
      nome: nome.trim(),
      removivel: !isComplement,
      ativo,
      grupoId: isComplement ? grupoId : undefined,
      precoAdicional: numericPrice,
    };

    if (editingIngredient) {
      updateIngredient({ ...editingIngredient, ...ingData });
    } else {
      addIngredient(ingData);
    }

    setIsModalOpen(false);
  };

  return (
    <div className={embedded ? "space-y-6" : "p-8 space-y-8 max-w-7xl mx-auto"}>
      {/* Header */}
      <div className="flex items-center justify-between bg-stone-50 p-4 rounded-xl border border-stone-200">
        <div>
          <h2 className="text-base font-serif font-bold text-stone-900">Ingredientes</h2>
          <p className="text-stone-500 text-xs font-medium mt-0.5">Ingredientes padrão e opções de complementos</p>
        </div>
        <button
          onClick={() => handleOpenModal()}
          className="bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold text-xs px-4 py-2 rounded-lg transition-all shadow-2xs flex items-center gap-2 uppercase tracking-wider"
        >
          <Plus size={15} />
          Novo Ingrediente
        </button>
      </div>

      {/* Section 1: Ingredientes Padrão (removíveis) */}
      <div className="space-y-3">
        <h2 className="text-base font-serif font-bold text-stone-900">Ingredientes Padrão (removíveis)</h2>
        <div className="bg-white rounded-xl border border-stone-200/90 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200/80 text-[11px] font-semibold text-stone-500 uppercase tracking-widest bg-[#FAF8F5]">
                  <th className="py-3.5 px-6">Nome</th>
                  <th className="py-3.5 px-6">Removível</th>
                  <th className="py-3.5 px-6">Status</th>
                  <th className="py-3.5 px-6 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-xs">
                {standardIngredients.map((ing) => (
                  <tr key={ing.id} className="hover:bg-[#FAF8F5]/60 transition-colors">
                    <td className="py-4 px-6 font-serif font-bold text-sm text-stone-900">{ing.nome}</td>
                    <td className="py-4 px-6">
                      <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-stone-100 text-stone-800 border border-stone-200">
                        Sim
                      </span>
                    </td>
                    <td className="py-4 px-6">
                      {ing.ativo ? (
                        <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                          Ativo
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-stone-100 text-stone-600 border border-stone-200">
                          Inativo
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-6 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleOpenModal(ing)}
                          className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors border border-stone-200/80"
                          title="Editar"
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Deseja excluir o ingrediente "${ing.nome}"?`)) {
                              deleteIngredient(ing.id);
                            }
                          }}
                          className="p-1.5 text-[#D94B2B] hover:bg-rose-50 rounded-md transition-colors border border-rose-200/80"
                          title="Excluir"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Section 2: Ingredientes de Complementos */}
      <div className="space-y-3 pt-4">
        <h2 className="text-base font-serif font-bold text-stone-900">Ingredientes de Complementos</h2>
        <div className="bg-white rounded-xl border border-stone-200/90 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200/80 text-[11px] font-semibold text-stone-500 uppercase tracking-widest bg-[#FAF8F5]">
                  <th className="py-3.5 px-6">Nome</th>
                  <th className="py-3.5 px-6">Grupo</th>
                  <th className="py-3.5 px-6">Preço Adicional</th>
                  <th className="py-3.5 px-6">Status</th>
                  <th className="py-3.5 px-6 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-xs">
                {complementIngredients.map((ing) => {
                  const grpName = complementGroups.find((g) => g.id === ing.grupoId)?.nome || 'Sem Grupo';

                  return (
                    <tr key={ing.id} className="hover:bg-[#FAF8F5]/60 transition-colors">
                      <td className="py-4 px-6 font-serif font-bold text-sm text-stone-900">{ing.nome}</td>
                      <td className="py-4 px-6 text-stone-700 font-medium">{grpName}</td>
                      <td className="py-4 px-6">
                        {ing.precoAdicional > 0 ? (
                          <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 rounded-md">
                            + R$ {ing.precoAdicional.toFixed(2).replace('.', ',')}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-stone-500">Grátis</span>
                        )}
                      </td>
                      <td className="py-4 px-6">
                        {ing.ativo ? (
                          <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                            Ativo
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-stone-100 text-stone-600 border border-stone-200">
                            Inativo
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-6 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenModal(ing)}
                            className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors border border-stone-200/80"
                            title="Editar"
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            onClick={() => {
                              if (confirm(`Deseja excluir o ingrediente "${ing.nome}"?`)) {
                                deleteIngredient(ing.id);
                              }
                            }}
                            className="p-1.5 text-[#D94B2B] hover:bg-rose-50 rounded-md transition-colors border border-rose-200/80"
                            title="Excluir"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal Editar / Novo Ingrediente */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[#FDFCFB] rounded-2xl max-w-md w-full p-6 shadow-xl border border-stone-200 relative">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 p-1 rounded-lg"
            >
              <X size={18} />
            </button>

            <h2 className="text-xl font-serif font-bold text-stone-900 mb-5">
              {editingIngredient ? 'Editar Ingrediente' : 'Novo Ingrediente'}
            </h2>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Nome do Ingrediente
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Bacon, Queijo, Picles"
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                />
              </div>

              {/* Tipo Radio */}
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-2">
                  Tipo de Ingrediente
                </label>
                <div className="space-y-2">
                  <label className="flex items-start gap-2.5 cursor-pointer p-2.5 rounded-lg border border-stone-200 bg-[#FAF8F5] hover:bg-stone-100">
                    <input
                      type="radio"
                      name="tipoIngrediente"
                      checked={!isComplement}
                      onChange={() => setIsComplement(false)}
                      className="mt-0.5 text-[#D94B2B] focus:ring-[#D94B2B]"
                    />
                    <div>
                      <span className="block text-xs font-semibold text-stone-900">Ingrediente Padrão</span>
                      <span className="block text-[11px] text-stone-500">
                        Vem no lanche por padrão e pode ser removido pelo cliente
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer p-2.5 rounded-lg border border-stone-200 bg-[#FAF8F5] hover:bg-stone-100">
                    <input
                      type="radio"
                      name="tipoIngrediente"
                      checked={isComplement}
                      onChange={() => setIsComplement(true)}
                      className="mt-0.5 text-[#D94B2B] focus:ring-[#D94B2B]"
                    />
                    <div>
                      <span className="block text-xs font-semibold text-stone-900">Opção de Complemento</span>
                      <span className="block text-[11px] text-stone-500">
                        Pertence a um grupo de adicionais/escolhas com preço extra opcional
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Conditional Complement Fields */}
              {isComplement && (
                <div className="space-y-3 pt-1 border-t border-stone-200">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                      Grupo de Complemento
                    </label>
                    <select
                      value={grupoId}
                      onChange={(e) => setGrupoId(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-xs bg-white"
                    >
                      {complementGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.nome}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                      Preço Adicional (R$)
                    </label>
                    <input
                      type="text"
                      value={precoAdicional}
                      onChange={(e) => setPrecoAdicional(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                    />
                  </div>
                </div>
              )}

              {/* Status Switch */}
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-semibold text-stone-800">Status Ativo</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ativo}
                    onChange={(e) => setAtivo(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-stone-900"></div>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-5 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#D94B2B] text-white font-semibold text-xs hover:bg-[#B83214] transition-colors shadow-2xs uppercase tracking-wider"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
