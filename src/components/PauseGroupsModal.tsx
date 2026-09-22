import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { PauseGroup, Product, Ingredient, ComplementGroup } from '../types';
import {
  X,
  Plus,
  PauseCircle,
  PlayCircle,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Package,
  Layers,
  ChevronRight,
  ChevronDown,
  Check,
  RotateCcw,
  Sparkles,
} from 'lucide-react';

interface PauseGroupsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const COLOR_MAP: Record<
  NonNullable<PauseGroup['cor']>,
  { bg: string; text: string; border: string; badge: string; ring: string }
> = {
  amber: {
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    ring: 'focus:ring-amber-500',
  },
  red: {
    bg: 'bg-rose-50',
    text: 'text-rose-800',
    border: 'border-rose-200',
    badge: 'bg-rose-100 text-rose-900 border-rose-300',
    ring: 'focus:ring-rose-500',
  },
  blue: {
    bg: 'bg-sky-50',
    text: 'text-sky-800',
    border: 'border-sky-200',
    badge: 'bg-sky-100 text-sky-900 border-sky-300',
    ring: 'focus:ring-sky-500',
  },
  emerald: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    badge: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    ring: 'focus:ring-emerald-500',
  },
  purple: {
    bg: 'bg-purple-50',
    text: 'text-purple-800',
    border: 'border-purple-200',
    badge: 'bg-purple-100 text-purple-900 border-purple-300',
    ring: 'focus:ring-purple-500',
  },
  stone: {
    bg: 'bg-stone-50',
    text: 'text-stone-800',
    border: 'border-stone-200',
    badge: 'bg-stone-100 text-stone-900 border-stone-300',
    ring: 'focus:ring-stone-500',
  },
};

export const PauseGroupsModal: React.FC<PauseGroupsModalProps> = ({ isOpen, onClose }) => {
  const {
    settings,
    products,
    categories,
    ingredients,
    complementGroups,
    addPauseGroup,
    updatePauseGroup,
    deletePauseGroup,
    togglePauseGroup,
    batchUpdateItemsStatus,
  } = useStore();

  const pauseGroups: PauseGroup[] = useMemo(() => settings.gruposPausa || [], [settings.gruposPausa]);

  // View state: 'list' | 'create' | 'edit'
  const [view, setView] = useState<'list' | 'create' | 'edit'>('list');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);

  // Form states
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [cor, setCor] = useState<NonNullable<PauseGroup['cor']>>('amber');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [selectedComplementIds, setSelectedComplementIds] = useState<string[]>([]);

  // Item selector tabs & search
  const [itemSelectorTab, setItemSelectorTab] = useState<'produtos' | 'complementos'>('produtos');
  const [itemSearch, setItemSearch] = useState('');
  const [listSearch, setListSearch] = useState('');

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  const showToast = (type: 'success' | 'info' | 'error', text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => {
      setToastMessage((cur) => (cur?.text === text ? null : cur));
    }, 3500);
  };

  // Ingredients that are complements (with grupoId or additional price)
  const complementIngredients = useMemo(() => {
    return ingredients.filter((ing) => ing.grupoId);
  }, [ingredients]);

  if (!isOpen) return null;

  // Filtered groups for the main list
  const filteredGroups = pauseGroups.filter(
    (g) =>
      g.nome.toLowerCase().includes(listSearch.toLowerCase()) ||
      (g.descricao && g.descricao.toLowerCase().includes(listSearch.toLowerCase()))
  );

  type GroupStatusType = 'all_paused' | 'all_active' | 'partial' | 'empty';

  // Get status for a given group
  const getGroupStatus = (
    group: PauseGroup
  ): { status: GroupStatusType; activeCount: number; pausedCount: number; totalItems: number } => {
    const groupProducts = products.filter((p) => group.produtosIds.includes(p.id));
    const groupComplements = ingredients.filter((i) => group.complementosIds.includes(i.id));

    const totalItems = groupProducts.length + groupComplements.length;
    if (totalItems === 0) return { status: 'empty', activeCount: 0, pausedCount: 0, totalItems: 0 };

    const pausedProducts = groupProducts.filter((p) => !p.ativo).length;
    const pausedComplements = groupComplements.filter((i) => !i.ativo).length;
    const pausedCount = pausedProducts + pausedComplements;
    const activeCount = totalItems - pausedCount;

    if (pausedCount === totalItems) {
      return { status: 'all_paused', activeCount, pausedCount, totalItems };
    }
    if (activeCount === totalItems) {
      return { status: 'all_active', activeCount, pausedCount, totalItems };
    }
    return { status: 'partial', activeCount, pausedCount, totalItems };
  };

  // Open creation form
  const handleOpenCreate = () => {
    setNome('');
    setDescricao('');
    setCor('amber');
    setSelectedProductIds([]);
    setSelectedComplementIds([]);
    setItemSelectorTab('produtos');
    setItemSearch('');
    setEditingGroupId(null);
    setView('create');
  };

  // Open edit form
  const handleOpenEdit = (group: PauseGroup) => {
    setNome(group.nome);
    setDescricao(group.descricao || '');
    setCor(group.cor || 'amber');
    setSelectedProductIds([...group.produtosIds]);
    setSelectedComplementIds([...group.complementosIds]);
    setItemSelectorTab('produtos');
    setItemSearch('');
    setEditingGroupId(group.id);
    setView('edit');
  };

  // Save form
  const handleSaveGroup = (pauseImmediately = false) => {
    if (!nome.trim()) {
      showToast('error', 'Digite um nome para o grupo de pausa.');
      return;
    }

    if (selectedProductIds.length === 0 && selectedComplementIds.length === 0) {
      showToast('error', 'Selecione ao menos um produto ou complemento para incluir no grupo.');
      return;
    }

    if (view === 'create') {
      const newGroupData = {
        nome: nome.trim(),
        descricao: descricao.trim() || undefined,
        cor,
        produtosIds: selectedProductIds,
        complementosIds: selectedComplementIds,
      };
      addPauseGroup(newGroupData);

      if (pauseImmediately) {
        batchUpdateItemsStatus(selectedProductIds, selectedComplementIds, false);
        showToast(
          'success',
          `Grupo "${nome.trim()}" criado e ${selectedProductIds.length + selectedComplementIds.length} itens pausados imediatamente!`
        );
      } else {
        showToast('success', `Grupo de pausa "${nome.trim()}" criado com sucesso!`);
      }
    } else if (view === 'edit' && editingGroupId) {
      const updatedGroup: PauseGroup = {
        id: editingGroupId,
        nome: nome.trim(),
        descricao: descricao.trim() || undefined,
        cor,
        produtosIds: selectedProductIds,
        complementosIds: selectedComplementIds,
      };
      updatePauseGroup(updatedGroup);

      if (pauseImmediately) {
        batchUpdateItemsStatus(selectedProductIds, selectedComplementIds, false);
        showToast('success', `Grupo atualizado e itens pausados imediatamente!`);
      } else {
        showToast('success', `Grupo "${nome.trim()}" atualizado com sucesso!`);
      }
    }

    setView('list');
  };

  // Delete group
  const handleDeleteGroup = (group: PauseGroup) => {
    if (confirm(`Tem certeza que deseja excluir o grupo de pausa "${group.nome}"? Os produtos e complementos não serão apagados.`)) {
      deletePauseGroup(group.id);
      showToast('info', `Grupo "${group.nome}" excluído.`);
    }
  };

  // Toggle group pause/unpause with 1 click
  const handleToggleGroup = (group: PauseGroup, currentStatus: 'all_paused' | 'all_active' | 'partial' | 'empty') => {
    const shouldPause = currentStatus !== 'all_paused'; // If not already fully paused, pause all
    togglePauseGroup(group.id, shouldPause);

    const count = group.produtosIds.length + group.complementosIds.length;
    if (shouldPause) {
      showToast('success', `⏸️ Grupo "${group.nome}" pausado! ${count} item(ns) indisponíveis no cardápio.`);
    } else {
      showToast('success', `▶️ Grupo "${group.nome}" reativado! Todos os ${count} item(ns) estão disponíveis novamente.`);
    }
  };

  // Toggle single product selection in form
  const toggleProductSelect = (id: string) => {
    setSelectedProductIds((prev) => (prev.includes(id) ? prev.filter((pId) => pId !== id) : [...prev, id]));
  };

  // Toggle single complement selection in form
  const toggleComplementSelect = (id: string) => {
    setSelectedComplementIds((prev) => (prev.includes(id) ? prev.filter((cId) => cId !== id) : [...prev, id]));
  };

  // Bulk select all products in a category
  const toggleCategoryProducts = (catId: string) => {
    const catProds = products.filter((p) => p.categoriaId === catId);
    const catProdIds = catProds.map((p) => p.id);
    const allSelected = catProdIds.every((id) => selectedProductIds.includes(id));

    if (allSelected) {
      setSelectedProductIds((prev) => prev.filter((id) => !catProdIds.includes(id)));
    } else {
      setSelectedProductIds((prev) => Array.from(new Set([...prev, ...catProdIds])));
    }
  };

  // Bulk select all complements in a complement group
  const toggleGroupComplements = (groupId: string) => {
    const groupComps = complementIngredients.filter((i) => i.grupoId === groupId);
    const groupCompIds = groupComps.map((i) => i.id);
    const allSelected = groupCompIds.every((id) => selectedComplementIds.includes(id));

    if (allSelected) {
      setSelectedComplementIds((prev) => prev.filter((id) => !groupCompIds.includes(id)));
    } else {
      setSelectedComplementIds((prev) => Array.from(new Set([...prev, ...groupCompIds])));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-stone-200">
        {/* Toast Notification */}
        {toastMessage && (
          <div
            className={`px-4 py-2.5 text-xs font-bold flex items-center justify-between transition-all ${
              toastMessage.type === 'success'
                ? 'bg-emerald-600 text-white'
                : toastMessage.type === 'error'
                ? 'bg-rose-600 text-white'
                : 'bg-stone-800 text-white'
            }`}
          >
            <span>{toastMessage.text}</span>
            <button
              onClick={() => setToastMessage(null)}
              className="text-white/80 hover:text-white p-0.5 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Header Bar */}
        <div className="px-5 py-4 bg-stone-900 text-white flex items-center justify-between border-b border-stone-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <PauseCircle size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white tracking-tight">Grupo de Pausa</h2>
                <span className="text-[10px] uppercase font-extrabold bg-amber-500 text-stone-950 px-2 py-0.5 rounded-md">
                  1-Clique
                </span>
              </div>
              <p className="text-xs text-stone-400 font-medium">
                Pausa ou reativa produtos e complementos instantaneamente no cardápio
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {view === 'list' && (
              <button
                onClick={handleOpenCreate}
                className="bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs px-3.5 py-2 rounded-xl transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={16} />
                <span>Novo Grupo</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-stone-50/50">
          {view === 'list' ? (
            /* ==================== LIST VIEW ==================== */
            <div className="space-y-4">
              {/* Search & Stats Bar */}
              {pauseGroups.length > 0 && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-stone-200">
                  <div className="relative flex-1">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      placeholder="Buscar grupo de pausa por nome..."
                      value={listSearch}
                      onChange={(e) => setListSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-1.5 text-xs rounded-lg border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    />
                  </div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-stone-600 shrink-0">
                    <span className="bg-stone-100 px-2.5 py-1 rounded-lg border border-stone-200">
                      {pauseGroups.length} {pauseGroups.length === 1 ? 'grupo' : 'grupos'}
                    </span>
                  </div>
                </div>
              )}

              {/* Group Cards */}
              {filteredGroups.length === 0 ? (
                <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center max-w-lg mx-auto space-y-4 my-6">
                  <div className="w-16 h-16 rounded-2xl bg-amber-100 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-inner">
                    <Layers size={32} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-stone-900">
                      {listSearch ? 'Nenhum grupo encontrado' : 'Nenhum grupo de pausa criado ainda'}
                    </h3>
                    <p className="text-xs text-stone-500 mt-1.5 leading-relaxed">
                      {listSearch
                        ? 'Tente buscar com outro termo ou limpe a busca.'
                        : 'Crie grupos com produtos e complementos (ex: "Falta de Queijo", "Bebidas Alcoólicas", "Sobremesas Artesanais") para pausar e reativar tudo com um único clique quando um ingrediente acabar ou a demanda estiver alta.'}
                    </p>
                  </div>
                  {!listSearch && (
                    <button
                      onClick={handleOpenCreate}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#D94B2B] hover:bg-[#B83214] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                    >
                      <Plus size={16} />
                      <span>Criar Primeiro Grupo de Pausa</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredGroups.map((group) => {
                    const groupProds = products.filter((p) => group.produtosIds.includes(p.id));
                    const groupComps = ingredients.filter((i) => group.complementosIds.includes(i.id));
                    const stats = getGroupStatus(group);
                    const colorStyle = COLOR_MAP[group.cor || 'amber'] || COLOR_MAP.amber;

                    return (
                      <div
                        key={group.id}
                        className={`bg-white rounded-2xl border ${
                          stats.status === 'all_paused'
                            ? 'border-rose-300 ring-2 ring-rose-500/10'
                            : stats.status === 'partial'
                            ? 'border-amber-300'
                            : 'border-stone-200'
                        } p-4 shadow-2xs hover:shadow-xs transition-all flex flex-col justify-between`}
                      >
                        <div>
                          {/* Card Header */}
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-3 h-3 rounded-full shrink-0 ${
                                  stats.status === 'all_paused'
                                    ? 'bg-rose-500 ring-4 ring-rose-100'
                                    : stats.status === 'all_active'
                                    ? 'bg-emerald-500 ring-4 ring-emerald-100'
                                    : 'bg-amber-500 ring-4 ring-amber-100'
                                }`}
                              />
                              <div className="min-w-0">
                                <h3 className="text-sm font-bold text-stone-900 truncate" title={group.nome}>
                                  {group.nome}
                                </h3>
                                {group.descricao && (
                                  <p className="text-[11px] text-stone-500 line-clamp-1 mt-0.5">
                                    {group.descricao}
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Status Badge */}
                            <span
                              className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                                stats.status === 'all_paused'
                                  ? 'bg-rose-100 text-rose-800 border-rose-200'
                                  : stats.status === 'all_active'
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                  : 'bg-amber-100 text-amber-900 border-amber-200'
                              }`}
                            >
                              {stats.status === 'all_paused'
                                ? 'PAUSADO'
                                : stats.status === 'all_active'
                                ? 'TODOS ATIVOS'
                                : `${stats.pausedCount}/${stats.totalItems} PAUSADOS`}
                            </span>
                          </div>

                          {/* Items summary */}
                          <div className="flex items-center gap-2 mt-3 text-[11px] font-semibold text-stone-600">
                            <span className="inline-flex items-center gap-1 bg-stone-100 px-2 py-0.5 rounded-md border border-stone-200">
                              <Package size={12} className="text-stone-500" />
                              {group.produtosIds.length} produto(s)
                            </span>
                            <span className="inline-flex items-center gap-1 bg-stone-100 px-2 py-0.5 rounded-md border border-stone-200">
                              <Layers size={12} className="text-stone-500" />
                              {group.complementosIds.length} complemento(s)
                            </span>
                          </div>

                          {/* Items pills preview */}
                          <div className="mt-3 flex flex-wrap gap-1.5 max-h-20 overflow-y-auto pr-1">
                            {groupProds.map((p) => (
                              <span
                                key={p.id}
                                className={`text-[10px] px-2 py-0.5 rounded-md border font-medium flex items-center gap-1 ${
                                  !p.ativo
                                    ? 'bg-rose-50 text-rose-700 border-rose-200 line-through opacity-75'
                                    : 'bg-stone-50 text-stone-700 border-stone-200'
                                }`}
                                title={!p.ativo ? `${p.nome} (Atualmente Pausado)` : p.nome}
                              >
                                <span>📦</span>
                                <span className="truncate max-w-[120px]">{p.nome}</span>
                              </span>
                            ))}
                            {groupComps.map((i) => (
                              <span
                                key={i.id}
                                className={`text-[10px] px-2 py-0.5 rounded-md border font-medium flex items-center gap-1 ${
                                  !i.ativo
                                    ? 'bg-rose-50 text-rose-700 border-rose-200 line-through opacity-75'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                                title={!i.ativo ? `${i.nome} (Atualmente Pausado)` : i.nome}
                              >
                                <span>🧩</span>
                                <span className="truncate max-w-[120px]">{i.nome}</span>
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Action Footer */}
                        <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                          {/* 1-Click Immediate Pause/Unpause Button */}
                          <button
                            type="button"
                            onClick={() => handleToggleGroup(group, stats.status)}
                            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer ${
                              stats.status === 'all_paused'
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                : 'bg-rose-600 hover:bg-rose-500 text-white'
                            }`}
                          >
                            {stats.status === 'all_paused' ? (
                              <>
                                <PlayCircle size={15} />
                                <span>Reativar Grupo</span>
                              </>
                            ) : (
                              <>
                                <PauseCircle size={15} />
                                <span>Pausar Imediatamente</span>
                              </>
                            )}
                          </button>

                          {/* Edit / Delete Buttons */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(group)}
                              className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                              title="Editar itens do grupo"
                            >
                              <Edit2 size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteGroup(group)}
                              className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Excluir grupo"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* ==================== FORM VIEW (CREATE / EDIT) ==================== */
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <div>
                  <button
                    onClick={() => setView('list')}
                    className="text-xs font-semibold text-stone-500 hover:text-stone-800 flex items-center gap-1 cursor-pointer mb-1"
                  >
                    <span>← Voltar para lista</span>
                  </button>
                  <h3 className="text-base font-bold text-stone-900">
                    {view === 'create' ? 'Criar Novo Grupo de Pausa' : `Editar Grupo: ${nome || 'Sem Nome'}`}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setView('list')}
                    className="px-3 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-200/70 rounded-lg transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveGroup(false)}
                    className="px-4 py-1.5 bg-[#D94B2B] hover:bg-[#B83214] text-white text-xs font-bold rounded-xl transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                  >
                    <Check size={14} />
                    <span>Salvar Grupo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveGroup(true)}
                    className="px-4 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl transition-colors shadow-2xs cursor-pointer flex items-center gap-1.5"
                    title="Salva o grupo e já pausa todos os itens selecionados agora"
                  >
                    <PauseCircle size={14} />
                    <span>Salvar e Pausar Agora</span>
                  </button>
                </div>
              </div>

              {/* Group Basics: Nome, Cor, Descrição */}
              <div className="bg-white p-4 rounded-xl border border-stone-200 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-stone-800 mb-1">
                      Nome do Grupo <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Falta de Bacon, Sobremesas, Pizzas Doces, Cervejas..."
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-800 mb-1">
                      Cor de Identificação
                    </label>
                    <div className="flex items-center gap-1.5 pt-1">
                      {(['amber', 'red', 'blue', 'emerald', 'purple', 'stone'] as const).map((colorKey) => (
                        <button
                          key={colorKey}
                          type="button"
                          onClick={() => setCor(colorKey)}
                          className={`w-7 h-7 rounded-lg border-2 transition-all cursor-pointer ${
                            cor === colorKey ? 'ring-2 ring-stone-900 scale-110' : 'opacity-70 hover:opacity-100'
                          } ${
                            colorKey === 'amber'
                              ? 'bg-amber-500 border-amber-600'
                              : colorKey === 'red'
                              ? 'bg-rose-500 border-rose-600'
                              : colorKey === 'blue'
                              ? 'bg-sky-500 border-sky-600'
                              : colorKey === 'emerald'
                              ? 'bg-emerald-500 border-emerald-600'
                              : colorKey === 'purple'
                              ? 'bg-purple-500 border-purple-600'
                              : 'bg-stone-500 border-stone-600'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">
                    Descrição ou Motivo <span className="text-stone-400 font-normal">(Opcional)</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Pausar quando o fornecedor atrasar a entrega de insumo"
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Items Selector Tabs */}
              <div className="bg-white rounded-xl border border-stone-200 overflow-hidden shadow-2xs">
                <div className="p-3 bg-stone-100/80 border-b border-stone-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  {/* Selector Tabs */}
                  <div className="flex items-center gap-1 bg-stone-200/70 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setItemSelectorTab('produtos')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                        itemSelectorTab === 'produtos'
                          ? 'bg-white text-stone-900 shadow-2xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <Package size={14} />
                      <span>Produtos ({selectedProductIds.length} selecionados)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setItemSelectorTab('complementos')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                        itemSelectorTab === 'complementos'
                          ? 'bg-white text-stone-900 shadow-2xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <Layers size={14} />
                      <span>Complementos ({selectedComplementIds.length} selecionados)</span>
                    </button>
                  </div>

                  {/* Search inside selector */}
                  <div className="relative w-full sm:w-64">
                    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      placeholder={itemSelectorTab === 'produtos' ? 'Filtrar produtos...' : 'Filtrar complementos...'}
                      value={itemSearch}
                      onChange={(e) => setItemSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    />
                  </div>
                </div>

                {/* Tab 1: Produtos */}
                {itemSelectorTab === 'produtos' && (
                  <div className="p-4 space-y-4 max-h-96 overflow-y-auto">
                    {categories.map((cat) => {
                      const catProds = products.filter(
                        (p) =>
                          p.categoriaId === cat.id &&
                          (p.nome.toLowerCase().includes(itemSearch.toLowerCase()) ||
                            cat.nome.toLowerCase().includes(itemSearch.toLowerCase()))
                      );

                      if (catProds.length === 0) return null;

                      const catProdIds = catProds.map((p) => p.id);
                      const allCatSelected = catProdIds.every((id) => selectedProductIds.includes(id));

                      return (
                        <div key={cat.id} className="border border-stone-200 rounded-xl overflow-hidden">
                          {/* Category Sub-header with Bulk Select */}
                          <div className="bg-stone-100/90 px-3 py-2 flex items-center justify-between border-b border-stone-200">
                            <span className="text-xs font-bold text-stone-800">{cat.nome}</span>
                            <button
                              type="button"
                              onClick={() => toggleCategoryProducts(cat.id)}
                              className="text-[11px] font-semibold text-[#D94B2B] hover:text-[#B83214] cursor-pointer"
                            >
                              {allCatSelected ? 'Desmarcar Categoria' : 'Marcar Toda Categoria'}
                            </button>
                          </div>

                          {/* Product Grid */}
                          <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                            {catProds.map((prod) => {
                              const isSelected = selectedProductIds.includes(prod.id);
                              return (
                                <div
                                  key={prod.id}
                                  onClick={() => toggleProductSelect(prod.id)}
                                  className={`p-2.5 rounded-lg border text-xs cursor-pointer select-none transition-all flex items-center gap-2.5 ${
                                    isSelected
                                      ? 'bg-amber-50/80 border-amber-300 shadow-2xs'
                                      : 'bg-white border-stone-200 hover:bg-stone-50'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => {}} // Handled by parent div
                                    className="w-4 h-4 rounded-sm text-amber-600 focus:ring-amber-500 shrink-0 cursor-pointer"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="font-semibold text-stone-900 truncate">{prod.nome}</div>
                                    <div className="flex items-center gap-1.5 text-[10px] text-stone-500 mt-0.5">
                                      <span>R$ {prod.preco.toFixed(2).replace('.', ',')}</span>
                                      {!prod.ativo && (
                                        <span className="text-rose-600 font-bold bg-rose-50 px-1 rounded-sm border border-rose-200">
                                          Pausado
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Tab 2: Complementos & Adicionais */}
                {itemSelectorTab === 'complementos' && (
                  <div className="p-4 space-y-4 max-h-96 overflow-y-auto">
                    {complementGroups.map((grp) => {
                      const groupComps = complementIngredients.filter(
                        (i) =>
                          i.grupoId === grp.id &&
                          (i.nome.toLowerCase().includes(itemSearch.toLowerCase()) ||
                            grp.nome.toLowerCase().includes(itemSearch.toLowerCase()))
                      );

                      if (groupComps.length === 0) return null;

                      const groupCompIds = groupComps.map((i) => i.id);
                      const allGroupSelected = groupCompIds.every((id) => selectedComplementIds.includes(id));

                      return (
                        <div key={grp.id} className="border border-stone-200 rounded-xl overflow-hidden">
                          {/* Complement Group Sub-header with Bulk Select */}
                          <div className="bg-stone-100/90 px-3 py-2 flex items-center justify-between border-b border-stone-200">
                            <span className="text-xs font-bold text-stone-800">{grp.nome}</span>
                            <button
                              type="button"
                              onClick={() => toggleGroupComplements(grp.id)}
                              className="text-[11px] font-semibold text-[#D94B2B] hover:text-[#B83214] cursor-pointer"
                            >
                              {allGroupSelected ? 'Desmarcar Grupo' : 'Marcar Todo Grupo'}
                            </button>
                          </div>

                          {/* Complements Grid */}
                          <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                            {groupComps.map((ing) => {
                              const isSelected = selectedComplementIds.includes(ing.id);
                              return (
                                <div
                                  key={ing.id}
                                  onClick={() => toggleComplementSelect(ing.id)}
                                  className={`p-2.5 rounded-lg border text-xs cursor-pointer select-none transition-all flex items-center gap-2.5 ${
                                    isSelected
                                      ? 'bg-amber-50/80 border-amber-300 shadow-2xs'
                                      : 'bg-white border-stone-200 hover:bg-stone-50'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => {}} // Handled by parent div
                                    className="w-4 h-4 rounded-sm text-amber-600 focus:ring-amber-500 shrink-0 cursor-pointer"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="font-semibold text-stone-900 truncate">{ing.nome}</div>
                                    <div className="flex items-center gap-1.5 text-[10px] text-stone-500 mt-0.5">
                                      {ing.precoAdicional > 0 ? (
                                        <span>+ R$ {ing.precoAdicional.toFixed(2).replace('.', ',')}</span>
                                      ) : (
                                        <span className="text-stone-400">Sem acréscimo</span>
                                      )}
                                      {!ing.ativo && (
                                        <span className="text-rose-600 font-bold bg-rose-50 px-1 rounded-sm border border-rose-200">
                                          Pausado
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Footer Selection Counter */}
                <div className="bg-stone-50 px-4 py-2.5 border-t border-stone-200 flex items-center justify-between text-xs font-semibold text-stone-600">
                  <div className="flex items-center gap-2">
                    <span className="bg-white px-2 py-1 rounded-md border border-stone-200">
                      Total: {selectedProductIds.length} produtos + {selectedComplementIds.length} complementos
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProductIds([]);
                        setSelectedComplementIds([]);
                      }}
                      className="text-[11px] text-stone-500 hover:text-stone-800 underline cursor-pointer"
                    >
                      Limpar Todas Seleções
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
