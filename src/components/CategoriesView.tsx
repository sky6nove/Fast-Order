import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Category } from '../types';
import { Plus, Edit2, Trash2, GripVertical, X } from 'lucide-react';

export const CategoriesView: React.FC = () => {
  const { categories, addCategory, updateCategory, deleteCategory } = useStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const [nome, setNome] = useState('');
  const [imagem, setImagem] = useState('');
  const [displayOrder, setDisplayOrder] = useState<number>(1);
  const [ativa, setAtiva] = useState(true);

  const handleOpenModal = (category?: Category) => {
    if (category) {
      setEditingCategory(category);
      setNome(category.nome);
      setImagem(category.imagem);
      setDisplayOrder(category.display_order);
      setAtiva(category.ativa);
    } else {
      setEditingCategory(null);
      setNome('');
      setImagem('https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&auto=format&fit=crop&q=80');
      setDisplayOrder(categories.length + 1);
      setAtiva(true);
    }
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;

    if (editingCategory) {
      updateCategory({
        ...editingCategory,
        nome: nome.trim(),
        imagem: imagem.trim(),
        display_order: Number(displayOrder),
        ativa,
      });
    } else {
      addCategory({
        nome: nome.trim(),
        imagem: imagem.trim(),
        display_order: Number(displayOrder),
        ativa,
      });
    }

    setIsModalOpen(false);
  };

  const sortedCategories = [...categories].sort((a, b) => a.display_order - b.display_order);

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-serif font-bold text-stone-900 tracking-tight">Categorias</h1>
          <p className="text-stone-500 text-xs font-medium mt-1">Organização dos produtos em grupos exibidos no Totem</p>
        </div>
        <button
          onClick={() => handleOpenModal()}
          className="bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold text-xs px-5 py-2.5 rounded-lg transition-all shadow-2xs flex items-center gap-2 uppercase tracking-wider"
        >
          <Plus size={16} />
          Nova Categoria
        </button>
      </div>

      {/* Categories Table */}
      <div className="bg-white rounded-xl border border-stone-200/90 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200/80 text-[11px] font-semibold text-stone-500 uppercase tracking-widest bg-[#FAF8F5]">
                <th className="py-3.5 px-6">Ordem</th>
                <th className="py-3.5 px-6">Imagem</th>
                <th className="py-3.5 px-6">Nome</th>
                <th className="py-3.5 px-6">Status</th>
                <th className="py-3.5 px-6 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-xs">
              {sortedCategories.map((cat) => (
                <tr key={cat.id} className="hover:bg-[#FAF8F5]/60 transition-colors">
                  <td className="py-4 px-6 font-semibold text-stone-500">
                    <div className="flex items-center gap-2">
                      <GripVertical size={16} className="text-stone-300" />
                      <span className="font-mono text-sm">{cat.display_order}</span>
                    </div>
                  </td>
                  <td className="py-4 px-6">
                    <img
                      src={cat.imagem}
                      alt={cat.nome}
                      className="w-12 h-12 rounded-lg object-cover border border-stone-200/80 shadow-2xs"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&auto=format&fit=crop&q=80';
                      }}
                    />
                  </td>
                  <td className="py-4 px-6 font-serif font-bold text-sm text-stone-900">{cat.nome}</td>
                  <td className="py-4 px-6">
                    {cat.ativa ? (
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
                        onClick={() => handleOpenModal(cat)}
                        className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors border border-stone-200/80"
                        title="Editar"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Deseja excluir a categoria "${cat.nome}"?`)) {
                            deleteCategory(cat.id);
                          }
                        }}
                        className="p-1.5 text-[#D94B2B] hover:bg-red-50 rounded-md transition-colors border border-rose-200/80"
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

      {/* Modal Nova / Editar Categoria */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-[#FDFCFB] rounded-2xl max-w-md w-full p-6 shadow-xl border border-stone-200 relative">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 p-1 rounded-lg"
            >
              <X size={18} />
            </button>

            <h2 className="text-xl font-serif font-bold text-stone-900 mb-6">
              {editingCategory ? 'Editar Categoria' : 'Nova Categoria'}
            </h2>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Nome da Categoria
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Lanches, Bebidas, Sobremesas"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  URL da Imagem
                </label>
                <input
                  type="url"
                  value={imagem}
                  onChange={(e) => setImagem(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-xs bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Ordem de Exibição
                </label>
                <input
                  type="number"
                  min="1"
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(parseInt(e.target.value) || 1)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-semibold text-stone-700">Categoria Ativa</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ativa}
                    onChange={(e) => setAtiva(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#D94B2B]"></div>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-6 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#D94B2B] text-white font-semibold text-xs hover:bg-[#B83214] transition-colors shadow-2xs uppercase tracking-wider"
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
