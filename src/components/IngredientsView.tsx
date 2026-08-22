import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Ingredient } from '../types';
import { Plus, Edit2, Trash2, X, Utensils, Check } from 'lucide-react';

interface IngredientsViewProps {
  embedded?: boolean;
}

export const IngredientsView: React.FC<IngredientsViewProps> = ({ embedded = false }) => {
  const { ingredients, addIngredient, updateIngredient, deleteIngredient } = useStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIngredient, setEditingIngredient] = useState<Ingredient | null>(null);

  const [nome, setNome] = useState('');
  const [ativo, setAtivo] = useState(true);

  // Filter only standard removable ingredients (which do not belong to any complement group)
  const standardIngredients = ingredients.filter((i) => !i.grupoId);

  const handleOpenModal = (ingredient?: Ingredient) => {
    if (ingredient) {
      setEditingIngredient(ingredient);
      setNome(ingredient.nome);
      setAtivo(ingredient.ativo);
    } else {
      setEditingIngredient(null);
      setNome('');
      setAtivo(true);
    }
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;

    const ingData = {
      nome: nome.trim(),
      removivel: true,
      ativo,
      precoAdicional: 0,
    };

    if (editingIngredient) {
      updateIngredient({ ...editingIngredient, ...ingData });
    } else {
      addIngredient(ingData);
    }

    setIsModalOpen(false);
  };

  return (
    <div className={embedded ? 'space-y-6' : 'p-8 space-y-8 max-w-7xl mx-auto'}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-stone-50 p-4 rounded-xl border border-stone-200">
        <div>
          <h2 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
            <Utensils size={18} className="text-[#D94B2B]" />
            Ingredientes Padrão do Cardápio (Removíveis)
          </h2>
          <p className="text-stone-500 text-xs font-medium mt-0.5">
            Cadastre os ingredientes da receita dos pratos e lanches que o cliente pode escolher retirar (ex: "Sem Cebola", "Sem Picles", "Sem Maionese").
          </p>
        </div>
        <button
          onClick={() => handleOpenModal()}
          className="bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold text-xs px-4 py-2.5 rounded-lg transition-all shadow-2xs flex items-center justify-center gap-2 uppercase tracking-wider shrink-0 cursor-pointer"
        >
          <Plus size={16} />
          Novo Ingrediente Padrão
        </button>
      </div>

      {/* Standard Removable Ingredients Table */}
      <div className="space-y-3">
        <div className="bg-white rounded-xl border border-stone-200/90 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200/80 text-[11px] font-semibold text-stone-500 uppercase tracking-widest bg-[#FAF8F5]">
                  <th className="py-3.5 px-6">Ingrediente</th>
                  <th className="py-3.5 px-6">Permite Remoção</th>
                  <th className="py-3.5 px-6">Status</th>
                  <th className="py-3.5 px-6 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-xs">
                {standardIngredients.map((ing) => (
                  <tr key={ing.id} className="hover:bg-[#FAF8F5]/60 transition-colors">
                    <td className="py-4 px-6 font-serif font-bold text-sm text-stone-900">{ing.nome}</td>
                    <td className="py-4 px-6">
                      <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                        Sim (Removível pelo cliente)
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
                          type="button"
                          onClick={() => handleOpenModal(ing)}
                          className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors border border-stone-200/80 cursor-pointer"
                          title="Editar"
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Deseja excluir o ingrediente padrão "${ing.nome}"?`)) {
                              deleteIngredient(ing.id);
                            }
                          }}
                          className="p-1.5 text-[#D94B2B] hover:bg-rose-50 rounded-md transition-colors border border-rose-200/80 cursor-pointer"
                          title="Excluir"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

                {standardIngredients.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-stone-400 text-xs">
                      Nenhum ingrediente padrão cadastrado. Clique em "Novo Ingrediente Padrão" para cadastrar.
                    </td>
                  </tr>
                )}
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
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 p-1 rounded-lg cursor-pointer"
            >
              <X size={18} />
            </button>

            <h2 className="text-lg font-serif font-bold text-stone-900 mb-1 flex items-center gap-2">
              <Utensils size={18} className="text-[#D94B2B]" />
              {editingIngredient ? 'Editar Ingrediente Padrão' : 'Novo Ingrediente Padrão'}
            </h2>
            <p className="text-xs text-stone-500 mb-4">
              Ingrediente de receita que pode ser removido pelo cliente na hora de pedir.
            </p>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Nome do Ingrediente *
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Cebola, Tomate, Alface, Picles, Maionese, Bacon"
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                  autoFocus
                />
              </div>

              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <span className="text-xs font-semibold text-stone-800 block">Ingrediente Ativo</span>
                    <span className="text-[11px] text-stone-500">Disponível para seleção nos produtos</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={ativo}
                    onChange={(e) => setAtivo(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#D94B2B] text-white font-semibold text-xs hover:bg-[#B83214] transition-colors shadow-2xs uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                >
                  <Check size={15} />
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
