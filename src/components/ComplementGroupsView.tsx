import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { ComplementGroup } from '../types';
import { ToggleSwitch } from './ToggleSwitch';
import { InlinePriceEdit } from './InlinePriceEdit';
import { Plus, Edit2, Trash2, Layers, X, Check, DollarSign, Tag, AlertCircle, ShoppingBag } from 'lucide-react';

interface ComplementGroupsViewProps {
  embedded?: boolean;
}

interface ItemDraft {
  id?: string;
  nome: string;
  precoAdicional: number;
  ativo: boolean;
}

export const ComplementGroupsView: React.FC<ComplementGroupsViewProps> = ({ embedded = false }) => {
  const {
    complementGroups,
    ingredients,
    saveComplementGroupWithItems,
    deleteComplementGroup,
    addIngredient,
    updateIngredient,
    deleteIngredient,
  } = useStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ComplementGroup | null>(null);

  // Group Form State
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [minimo, setMinimo] = useState(0);
  const [maximo, setMaximo] = useState(1);
  const [obrigatorio, setObrigatorio] = useState(false);
  const [ativo, setAtivo] = useState(true);
  const [finalPedido, setFinalPedido] = useState(false);

  // Items for the group in modal
  const [groupItems, setGroupItems] = useState<ItemDraft[]>([]);
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('0,00');
  const [newItemActive, setNewItemActive] = useState(true);

  // Quick-add on card state
  const [quickAddGroupId, setQuickAddGroupId] = useState<string | null>(null);
  const [quickItemName, setQuickItemName] = useState('');
  const [quickItemPrice, setQuickItemPrice] = useState('0,00');

  const handleOpenModal = (group?: ComplementGroup) => {
    if (group) {
      setEditingGroup(group);
      setNome(group.nome);
      setDescricao(group.descricao || '');
      setMinimo(group.minimo);
      setMaximo(group.maximo);
      setObrigatorio(group.obrigatorio);
      setAtivo(group.ativo);
      setFinalPedido(!!group.finalPedido);

      // Load items for this group
      const existingItems = ingredients
        .filter((i) => i.grupoId === group.id)
        .map((i) => ({
          id: i.id,
          nome: i.nome,
          precoAdicional: i.precoAdicional,
          ativo: i.ativo,
        }));
      setGroupItems(existingItems);
    } else {
      setEditingGroup(null);
      setNome('');
      setDescricao('');
      setMinimo(0);
      setMaximo(1);
      setObrigatorio(false);
      setAtivo(true);
      setFinalPedido(false);
      setGroupItems([]);
    }
    setNewItemName('');
    setNewItemPrice('0,00');
    setNewItemActive(true);
    setIsModalOpen(true);
  };

  const handleAddItemToGroup = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newItemName.trim()) return;

    const parsedPrice = parseFloat(newItemPrice.replace(',', '.')) || 0;
    const newItem: ItemDraft = {
      nome: newItemName.trim(),
      precoAdicional: parsedPrice,
      ativo: newItemActive,
    };

    setGroupItems((prev) => [...prev, newItem]);
    setNewItemName('');
    setNewItemPrice('0,00');
    setNewItemActive(true);
  };

  const handleRemoveItemDraft = (index: number) => {
    setGroupItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateItemDraft = (index: number, field: keyof ItemDraft, value: any) => {
    setGroupItems((prev) =>
      prev.map((item, idx) => {
        if (idx === index) {
          return { ...item, [field]: value };
        }
        return item;
      })
    );
  };

  const handleSaveGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;

    const groupData = {
      id: editingGroup ? editingGroup.id : undefined,
      nome: nome.trim(),
      descricao: descricao.trim(),
      minimo: Number(minimo),
      maximo: Number(maximo),
      obrigatorio,
      ativo,
      finalPedido,
    };

    saveComplementGroupWithItems(groupData, groupItems);
    setIsModalOpen(false);
  };

  const handleQuickAddItemToCard = (groupId: string) => {
    if (!quickItemName.trim()) return;
    const parsedPrice = parseFloat(quickItemPrice.replace(',', '.')) || 0;

    addIngredient({
      nome: quickItemName.trim(),
      removivel: false,
      ativo: true,
      grupoId: groupId,
      precoAdicional: parsedPrice,
    });

    setQuickItemName('');
    setQuickItemPrice('0,00');
    setQuickAddGroupId(null);
  };

  return (
    <div className={embedded ? 'space-y-6' : 'p-8 space-y-8 max-w-7xl mx-auto'}>
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-stone-50 p-4 rounded-xl border border-stone-200">
        <div>
          <h2 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
            <Layers size={18} className="text-[#D94B2B]" />
            Grupos de Complementos & Adicionais
          </h2>
          <p className="text-stone-500 text-xs font-medium mt-0.5">
            Cadastre os grupos (ex: Borda Recheada, Ponto da Carne, Adicionais) e gerencie seus itens e preços diretamente aqui.
          </p>
        </div>
        <button
          onClick={() => handleOpenModal()}
          className="bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold text-xs px-4 py-2.5 rounded-lg transition-all shadow-2xs flex items-center justify-center gap-2 uppercase tracking-wider shrink-0 cursor-pointer"
        >
          <Plus size={16} />
          Novo Grupo de Complemento
        </button>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {complementGroups.map((grp) => {
          const groupIngredients = ingredients.filter((ing) => ing.grupoId === grp.id);
          const isQuickAdding = quickAddGroupId === grp.id;

          return (
            <div
              key={grp.id}
              className="bg-white rounded-xl border border-stone-200/90 shadow-2xs p-5 flex flex-col justify-between space-y-4 hover:shadow-xs transition-shadow"
            >
              <div className="space-y-3">
                {/* Header Title & Badges */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#FAF8F5] text-stone-800 border border-stone-200 flex items-center justify-center shrink-0">
                      <Layers size={16} />
                    </div>
                    <div>
                      <h3 className="text-sm font-serif font-bold text-stone-900 leading-snug">{grp.nome}</h3>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <div className="flex flex-wrap gap-1 justify-end">
                      {grp.finalPedido && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-300/80 flex items-center gap-1">
                          <ShoppingBag size={11} className="text-amber-700" />
                          Final do Pedido
                        </span>
                      )}
                      {grp.obrigatorio ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 text-rose-800 border border-rose-200/80">
                          Obrigatório
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-stone-100 text-stone-600 border border-stone-200">
                          Opcional
                        </span>
                      )}
                    </div>
                    <ToggleSwitch
                      size="sm"
                      checked={grp.ativo}
                      onChange={() => saveComplementGroupWithItems({ ...grp, ativo: !grp.ativo }, groupIngredients)}
                      labelOn="Grupo Ativo"
                      labelOff="Pausado"
                      title={grp.ativo ? 'Clique para pausar este grupo' : 'Clique para ativar este grupo'}
                    />
                  </div>
                </div>

                {grp.descricao && <p className="text-xs text-stone-500 line-clamp-2">{grp.descricao}</p>}

                {/* Min / Max Rules */}
                <div className="bg-[#FAF8F5] border border-stone-200/80 rounded-lg px-3 py-2 flex items-center justify-between text-xs font-medium text-stone-700">
                  <div>
                    Mínimo: <span className="font-serif font-bold text-stone-900">{grp.minimo}</span>
                  </div>
                  <div>
                    Máximo: <span className="font-serif font-bold text-stone-900">{grp.maximo}</span>
                  </div>
                </div>

                {/* Direct Items List in this Group */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      Itens do Grupo ({groupIngredients.length})
                    </span>
                    {!isQuickAdding && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickAddGroupId(grp.id);
                          setQuickItemName('');
                          setQuickItemPrice('0,00');
                        }}
                        className="text-[11px] font-bold text-[#D94B2B] hover:text-[#B83214] flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={12} />
                        Adicionar Item
                      </button>
                    )}
                  </div>

                  {/* Inline quick-add form */}
                  {isQuickAdding && (
                    <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-lg space-y-2 text-xs">
                      <p className="font-bold text-stone-800 text-[11px]">Adicionar novo item neste grupo:</p>
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          placeholder="Nome do item (ex: Catupiry)"
                          value={quickItemName}
                          onChange={(e) => setQuickItemName(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded text-xs text-stone-900 font-medium"
                          autoFocus
                        />
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <span className="absolute left-2 top-1.5 text-stone-400 text-[11px]">R$</span>
                            <input
                              type="text"
                              placeholder="0,00"
                              value={quickItemPrice}
                              onChange={(e) => setQuickItemPrice(e.target.value)}
                              className="w-full pl-7 pr-2 py-1 bg-white border border-stone-300 rounded text-xs text-stone-900 font-medium"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleQuickAddItemToCard(grp.id)}
                            className="px-3 py-1 bg-[#D94B2B] hover:bg-[#B83214] text-white font-bold rounded text-xs cursor-pointer"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickAddGroupId(null)}
                            className="px-2 py-1 bg-stone-200 hover:bg-stone-300 text-stone-700 font-medium rounded text-xs cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Items List */}
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {groupIngredients.map((ing) => (
                      <div
                        key={ing.id}
                        className="flex items-center justify-between p-2 rounded-lg bg-stone-50 border border-stone-200/80 text-xs hover:bg-white transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <span className={`font-medium truncate ${ing.ativo ? 'text-stone-900' : 'text-stone-400 line-through'}`}>
                            {ing.nome}
                          </span>
                          <InlinePriceEdit
                            value={ing.precoAdicional}
                            prefix="+ R$ "
                            min={0}
                            title="Clique para editar o preço adicional (salva automaticamente)"
                            className="font-bold text-[#D94B2B] text-[11px] shrink-0"
                            onSave={(newPreco) => updateIngredient({ ...ing, precoAdicional: newPreco })}
                          />
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <ToggleSwitch
                            size="sm"
                            checked={ing.ativo}
                            onChange={() => updateIngredient({ ...ing, ativo: !ing.ativo })}
                            labelOn="Ativo"
                            labelOff="Pausado"
                            title={ing.ativo ? 'Clique para pausar este item' : 'Clique para ativar este item'}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Deseja remover "${ing.nome}" deste grupo?`)) {
                                deleteIngredient(ing.id);
                              }
                            }}
                            className="text-stone-400 hover:text-rose-600 p-1 rounded transition-colors cursor-pointer"
                            title="Remover Item"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}

                    {groupIngredients.length === 0 && !isQuickAdding && (
                      <div className="p-3 border border-dashed border-stone-300 rounded-lg text-center text-xs text-stone-400">
                        Nenhum item cadastrado neste grupo.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-stone-100 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenModal(grp)}
                  className="flex-1 py-1.5 px-3 rounded-lg border border-stone-200 bg-white text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Edit2 size={13} />
                  Editar Grupo & Itens
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Deseja excluir o grupo "${grp.nome}" e todos os seus itens vinculados?`)) {
                      deleteComplementGroup(grp.id);
                    }
                  }}
                  className="p-1.5 text-[#D94B2B] hover:bg-rose-50 rounded-lg border border-rose-200/80 bg-white transition-colors cursor-pointer"
                  title="Excluir Grupo"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          );
        })}

        {complementGroups.length === 0 && (
          <div className="col-span-full py-12 text-center bg-white rounded-xl border border-stone-200">
            <Layers size={36} className="mx-auto text-stone-300 mb-2" />
            <h3 className="font-serif font-bold text-stone-700 text-sm">Nenhum Grupo de Complemento Cadastrado</h3>
            <p className="text-xs text-stone-500 mt-1">Clique em "Novo Grupo de Complemento" para criar seu primeiro grupo com itens.</p>
          </div>
        )}
      </div>

      {/* ----------------- MODAL NOVO / EDITAR GRUPO COM ITENS DIRETOS ----------------- */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-[#FDFCFB] rounded-2xl max-w-xl w-full p-6 shadow-xl border border-stone-200 relative my-6 max-h-[92vh] overflow-y-auto">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 p-1 rounded-lg cursor-pointer"
            >
              <X size={18} />
            </button>

            <h2 className="text-lg font-serif font-bold text-stone-900 mb-1 flex items-center gap-2">
              <Layers size={20} className="text-[#D94B2B]" />
              {editingGroup ? 'Editar Grupo de Complementos' : 'Novo Grupo de Complementos'}
            </h2>
            <p className="text-xs text-stone-500 mb-5">
              Defina as regras do grupo e cadastre todas as opções e valores diretamente abaixo.
            </p>

            <form onSubmit={handleSaveGroup} className="space-y-5">
              {/* Group Basics */}
              <div className="space-y-3.5 bg-white p-4 rounded-xl border border-stone-200/80">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                  <Tag size={13} /> 1. Configurações do Grupo
                </h3>

                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                    Nome do Grupo *
                  </label>
                  <input
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: Borda Recheada, Ponto da Carne, Bebida, Adicionais"
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                    Descrição do Grupo (opcional)
                  </label>
                  <input
                    type="text"
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    placeholder="Ex: Escolha o tamanho do refrigerante ou o recheio da borda"
                    className="w-full px-3 py-1.5 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-xs bg-white"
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
                      className="w-full px-3 py-1.5 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                    />
                    <span className="text-[10px] text-stone-400 mt-0.5 block">0 = escolha opcional</span>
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
                      className="w-full px-3 py-1.5 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                    />
                    <span className="text-[10px] text-stone-400 mt-0.5 block">Qtd máxima de opções</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2 border-t border-stone-100">
                  <label className="flex items-center justify-between p-2 rounded-lg bg-stone-50 border border-stone-200 cursor-pointer">
                    <span className="text-xs font-semibold text-stone-800">Obrigatório</span>
                    <input
                      type="checkbox"
                      checked={obrigatorio}
                      onChange={(e) => setObrigatorio(e.target.checked)}
                      className="rounded text-[#D94B2B] focus:ring-[#D94B2B] h-4 w-4"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2 rounded-lg bg-stone-50 border border-stone-200 cursor-pointer">
                    <span className="text-xs font-semibold text-stone-800">Grupo Ativo</span>
                    <input
                      type="checkbox"
                      checked={ativo}
                      onChange={(e) => setAtivo(e.target.checked)}
                      className="rounded text-stone-900 focus:ring-stone-900 h-4 w-4"
                    />
                  </label>
                </div>

                {/* Checkbox para Final do Pedido / Sacola */}
                <div className="pt-2 border-t border-stone-100">
                  <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    finalPedido
                      ? 'bg-amber-50/80 border-amber-300 ring-2 ring-amber-400/20'
                      : 'bg-stone-50 border-stone-200 hover:bg-stone-100/70'
                  }`}>
                    <input
                      type="checkbox"
                      checked={finalPedido}
                      onChange={(e) => setFinalPedido(e.target.checked)}
                      className="mt-0.5 rounded text-amber-600 focus:ring-amber-500 h-4 w-4 shrink-0"
                    />
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 font-bold text-xs text-stone-900">
                        <ShoppingBag size={14} className={finalPedido ? 'text-amber-700' : 'text-stone-500'} />
                        Complemento de Final do Pedido (Exibir na Sacola / Checkout)
                      </div>
                      <p className="text-[11px] text-stone-500 leading-snug">
                        Marque esta opção para oferecer este grupo diretamente na sacola de pedidos (ex: <em>"Deseja talher?"</em>, <em>"Deseja sachês?"</em>, <em>"Sacola térmica"</em>). Se tiver valor, soma ao total do pedido.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* ----------------- SECTION: DIRECT INGREDIENTS / ITEMS IN THIS GROUP ----------------- */}
              <div className="space-y-3.5 bg-white p-4 rounded-xl border border-stone-200/80">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                    <DollarSign size={14} className="text-[#D94B2B]" />
                    2. Itens & Opções deste Grupo ({groupItems.length})
                  </h3>
                  <span className="text-[11px] text-stone-500 font-medium">Cadastre os sabores/opções aqui</span>
                </div>

                {/* Form to add new item */}
                <div className="p-3 bg-[#FAF8F5] rounded-xl border border-stone-200/90 space-y-2.5">
                  <p className="text-[11px] font-bold text-stone-700">Adicionar novo item / opção:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-6">
                      <input
                        type="text"
                        placeholder="Nome do item (ex: Catupiry, Bacon Extra, Ao Ponto)"
                        value={newItemName}
                        onChange={(e) => setNewItemName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddItemToGroup();
                          }
                        }}
                        className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-900 bg-white"
                      />
                    </div>
                    <div className="sm:col-span-3 relative">
                      <span className="absolute left-2.5 top-1.5 text-stone-400 text-xs font-semibold">R$</span>
                      <input
                        type="text"
                        placeholder="0,00"
                        value={newItemPrice}
                        onChange={(e) => setNewItemPrice(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddItemToGroup();
                          }
                        }}
                        className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-900 bg-white"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="button"
                        onClick={handleAddItemToGroup}
                        className="w-full py-1.5 px-3 bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus size={14} />
                        Adicionar
                      </button>
                    </div>
                  </div>
                </div>

                {/* Group items table / list */}
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {groupItems.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="p-2.5 rounded-lg border border-stone-200 bg-stone-50/70 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={item.nome}
                          onChange={(e) => handleUpdateItemDraft(idx, 'nome', e.target.value)}
                          placeholder="Nome da opção"
                          className="px-2 py-1 bg-white border border-stone-300 rounded text-xs font-medium text-stone-900"
                        />
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-stone-500 shrink-0">+ R$</span>
                          <input
                            type="number"
                            step="0.50"
                            min="0"
                            value={item.precoAdicional}
                            onChange={(e) =>
                              handleUpdateItemDraft(idx, 'precoAdicional', parseFloat(e.target.value) || 0)
                            }
                            className="w-24 px-2 py-1 bg-white border border-stone-300 rounded text-xs font-bold text-[#D94B2B]"
                          />
                          <label className="flex items-center gap-1 cursor-pointer shrink-0 ml-auto">
                            <input
                              type="checkbox"
                              checked={item.ativo}
                              onChange={(e) => handleUpdateItemDraft(idx, 'ativo', e.target.checked)}
                              className="rounded text-emerald-600 focus:ring-emerald-500 h-3.5 w-3.5"
                            />
                            <span className="text-[10px] font-medium text-stone-600">Ativo</span>
                          </label>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveItemDraft(idx)}
                        className="p-1 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors shrink-0 cursor-pointer"
                        title="Remover Opção"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}

                  {groupItems.length === 0 && (
                    <div className="p-4 border border-dashed border-stone-300 rounded-xl text-center space-y-1">
                      <AlertCircle size={20} className="mx-auto text-amber-600/80" />
                      <p className="text-xs font-bold text-stone-700">Nenhuma opção adicionada ainda</p>
                      <p className="text-[11px] text-stone-500">
                        Adicione pelo menos um item ou opção para que o cliente possa selecioná-lo no cardápio.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Actions */}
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
                  className="px-5 py-2 rounded-lg bg-[#D94B2B] text-white font-semibold text-xs hover:bg-[#B83214] transition-colors shadow-2xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <Check size={15} />
                  Salvar Grupo & Itens
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
