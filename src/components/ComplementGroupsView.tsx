import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { ComplementGroup } from '../types';
import { Plus, Edit2, Trash2, Layers, X } from 'lucide-react';

interface ComplementGroupsViewProps {
  embedded?: boolean;
}

export const ComplementGroupsView: React.FC<ComplementGroupsViewProps> = ({ embedded = false }) => {
  const { complementGroups, ingredients, addComplementGroup, updateComplementGroup, deleteComplementGroup } = useStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ComplementGroup | null>(null);

  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [minimo, setMinimo] = useState(0);
  const [maximo, setMaximo] = useState(1);
  const [obrigatorio, setObrigatorio] = useState(false);
  const [ativo, setAtivo] = useState(true);

  const handleOpenModal = (group?: ComplementGroup) => {
    if (group) {
      setEditingGroup(group);
      setNome(group.nome);
      setDescricao(group.descricao || '');
      setMinimo(group.minimo);
      setMaximo(group.maximo);
      setObrigatorio(group.obrigatorio);
      setAtivo(group.ativo);
    } else {
      setEditingGroup(null);
      setNome('');
      setDescricao('');
      setMinimo(0);
      setMaximo(1);
      setObrigatorio(false);
      setAtivo(true);
    }
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;

    const groupData = {
      nome: nome.trim(),
      descricao: descricao.trim(),
      minimo: Number(minimo),
      maximo: Number(maximo),
      obrigatorio,
      ativo,
    };

    if (editingGroup) {
      updateComplementGroup({ ...editingGroup, ...groupData });
    } else {
      addComplementGroup(groupData);
    }

    setIsModalOpen(false);
  };

  return (
    <div className={embedded ? "space-y-6" : "p-8 space-y-8 max-w-7xl mx-auto"}>
      {/* Header */}
      <div className="flex items-center justify-between bg-stone-50 p-4 rounded-xl border border-stone-200">
        <div>
          <h2 className="text-base font-serif font-bold text-stone-900">Grupos de Complementos</h2>
          <p className="text-stone-500 text-xs font-medium mt-0.5">Gerencie grupos como "Ponto da Carne", "Bebidas", etc.</p>
        </div>
        <button
          onClick={() => handleOpenModal()}
          className="bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold text-xs px-4 py-2 rounded-lg transition-all shadow-2xs flex items-center gap-2 uppercase tracking-wider"
        >
          <Plus size={15} />
          Novo Grupo
        </button>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {complementGroups.map((grp) => {
          const groupIngredients = ingredients.filter((ing) => ing.grupoId === grp.id);

          return (
            <div
              key={grp.id}
              className="bg-white rounded-xl border border-stone-200/90 shadow-2xs p-6 flex flex-col justify-between space-y-4 hover:shadow-xs transition-shadow"
            >
              <div className="space-y-3">
                {/* Header Title & Badges */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#FAF8F5] text-stone-800 border border-stone-200 flex items-center justify-center shrink-0">
                      <Layers size={18} />
                    </div>
                    <div>
                      <h3 className="text-base font-serif font-bold text-stone-900">{grp.nome}</h3>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 justify-end">
                    {grp.obrigatorio && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 text-rose-800 border border-rose-200/80">
                        Obrigatório
                      </span>
                    )}
                    {grp.ativo ? (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/80">
                        Ativo
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-stone-100 text-stone-600 border border-stone-200">
                        Inativo
                      </span>
                    )}
                  </div>
                </div>

                {grp.descricao && <p className="text-xs text-stone-500">{grp.descricao}</p>}

                {/* Min / Max box */}
                <div className="bg-[#FAF8F5] border border-stone-200/80 rounded-lg p-3 flex items-center justify-between text-xs font-medium text-stone-700">
                  <div>
                    Mínimo: <span className="font-serif font-bold text-stone-900">{grp.minimo}</span>
                  </div>
                  <div>
                    Máximo: <span className="font-serif font-bold text-stone-900">{grp.maximo}</span>
                  </div>
                </div>

                {/* Ingredients list in group */}
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                    {groupIngredients.length} ingrediente(s) neste grupo
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {groupIngredients.map((ing) => (
                      <span
                        key={ing.id}
                        className="px-2.5 py-1 rounded-md bg-stone-50 text-stone-700 text-xs font-medium border border-stone-200/80"
                      >
                        {ing.nome}
                      </span>
                    ))}
                    {groupIngredients.length === 0 && (
                      <span className="text-xs text-stone-400 italic">Nenhum ingrediente vinculado</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-stone-100 flex items-center gap-2">
                <button
                  onClick={() => handleOpenModal(grp)}
                  className="flex-1 py-1.5 px-3 rounded-lg border border-stone-200 bg-white text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Edit2 size={13} />
                  Editar
                </button>
                <button
                  onClick={() => {
                    if (confirm(`Deseja excluir o grupo "${grp.nome}"?`)) {
                      deleteComplementGroup(grp.id);
                    }
                  }}
                  className="p-1.5 text-[#D94B2B] hover:bg-rose-50 rounded-lg border border-rose-200/80 bg-white transition-colors"
                  title="Excluir"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Editar / Novo Grupo */}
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
              {editingGroup ? 'Editar Grupo' : 'Novo Grupo'}
            </h2>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Nome do Grupo
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Ponto da Carne, Adicionais"
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Descrição
                </label>
                <textarea
                  rows={2}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Descrição opcional..."
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-xs bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                    Seleção Mínima
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={minimo}
                    onChange={(e) => setMinimo(parseInt(e.target.value) || 0)}
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                    Seleção Máxima
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={maximo}
                    onChange={(e) => setMaximo(parseInt(e.target.value) || 1)}
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-800">Grupo Obrigatório</span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={obrigatorio}
                      onChange={(e) => setObrigatorio(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#D94B2B]"></div>
                  </label>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-800">Grupo Ativo</span>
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
