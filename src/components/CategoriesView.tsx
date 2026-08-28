import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Category } from '../types';
import { ToggleSwitch } from './ToggleSwitch';
import { Plus, Edit2, Trash2, GripVertical, X, Folder, ImageOff } from 'lucide-react';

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
      setImagem(category.imagem || '');
      setDisplayOrder(category.display_order);
      setAtiva(category.ativa);
    } else {
      setEditingCategory(null);
      setNome('');
      setImagem('');
      setDisplayOrder(categories.length + 1);
      setAtiva(true);
    }
    setIsModalOpen(true);
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setImagem(reader.result as string);
      reader.readAsDataURL(file);
    }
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
                    {cat.imagem ? (
                      <img
                        src={cat.imagem}
                        alt={cat.nome}
                        className="w-12 h-12 rounded-lg object-cover border border-stone-200/80 shadow-2xs"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-400 shadow-2xs">
                        <Folder size={20} />
                      </div>
                    )}
                  </td>
                  <td className="py-4 px-6 font-serif font-bold text-sm text-stone-900">
                    <div className="flex items-center gap-2">
                      <span className={cat.ativa ? 'text-stone-900' : 'text-stone-400'}>{cat.nome}</span>
                      {!cat.ativa && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-stone-200 text-stone-700 uppercase tracking-wider">
                          Pausada
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-4 px-6 whitespace-nowrap">
                    <ToggleSwitch
                      size="sm"
                      checked={cat.ativa}
                      onChange={() => updateCategory({ ...cat, ativa: !cat.ativa })}
                      labelOn="Ativa"
                      labelOff="Pausada"
                      title={cat.ativa ? 'Clique para pausar esta categoria no cardápio' : 'Clique para ativar esta categoria no cardápio'}
                    />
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
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                    Imagem de Capa
                  </label>
                  {imagem ? (
                    <button
                      type="button"
                      onClick={() => setImagem('')}
                      className="text-[11px] font-bold text-red-600 hover:text-red-700 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={12} />
                      Excluir Imagem (Ficar Sem)
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-stone-400 italic">
                      Categoria sem imagem
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 mb-2 p-3 bg-stone-50/80 rounded-xl border border-stone-200/90">
                  {imagem ? (
                    <div className="relative shrink-0 group">
                      <img
                        src={imagem}
                        alt="Preview Categoria"
                        className="w-14 h-14 rounded-xl object-cover border border-stone-200 shadow-2xs"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src =
                            'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&auto=format&fit=crop&q=80';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setImagem('')}
                        title="Remover imagem desta categoria"
                        className="absolute -top-1.5 -right-1.5 w-6 h-6 bg-red-600 hover:bg-red-700 text-white rounded-full flex items-center justify-center shadow-xs cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-white border border-dashed border-stone-300 flex flex-col items-center justify-center text-stone-400 shrink-0 gap-0.5 shadow-2xs">
                      <ImageOff size={16} className="text-stone-400" />
                      <span className="text-[8px] font-bold text-stone-400 uppercase">Sem foto</span>
                    </div>
                  )}

                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="file"
                        id="category-image-file"
                        accept="image/*"
                        onChange={handleImageFile}
                        className="text-xs text-stone-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-[11px] file:font-semibold file:bg-white file:text-stone-700 file:border file:border-stone-200 hover:file:bg-stone-100 cursor-pointer"
                      />
                      {imagem && (
                        <button
                          type="button"
                          onClick={() => setImagem('')}
                          className="px-2.5 py-1 text-[11px] font-semibold text-stone-600 hover:text-red-600 bg-white hover:bg-red-50 border border-stone-200 rounded-md transition-colors shrink-0 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 size={12} /> Limpar
                        </button>
                      )}
                    </div>
                    <input
                      type="url"
                      value={imagem}
                      onChange={(e) => setImagem(e.target.value)}
                      placeholder="Ou cole a URL da imagem (opcional)..."
                      className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-xs text-stone-900 bg-white focus:outline-hidden focus:border-[#D94B2B]"
                    />
                  </div>
                </div>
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

              <div className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200">
                <div>
                  <span className="text-xs font-bold text-stone-800 block">Categoria Ativa</span>
                  <span className="text-[11px] text-stone-500 block">
                    Quando pausada, fica oculta no Totem, Delivery e PDV
                  </span>
                </div>
                <ToggleSwitch
                  size="md"
                  checked={ativa}
                  onChange={() => setAtiva(!ativa)}
                  labelOn="Ativa"
                  labelOff="Pausada"
                />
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
