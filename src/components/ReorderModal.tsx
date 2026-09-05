import React, { useState, useRef, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { Category, Product, ComplementGroup, Ingredient } from '../types';
import { 
  X, 
  GripVertical, 
  ChevronUp, 
  ChevronDown, 
  ChevronRight,
  Folder, 
  Package, 
  Layers, 
  Utensils, 
  ArrowUpDown,
  Filter,
  ArrowLeft
} from 'lucide-react';

interface ReorderModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'categorias' | 'produtos' | 'complementos' | 'ingredientes';
}

export const ReorderModal: React.FC<ReorderModalProps> = ({ isOpen, onClose, initialTab = 'categorias' }) => {
  const { 
    categories, 
    products, 
    complementGroups, 
    ingredients, 
    reorderCategories, 
    reorderProducts, 
    reorderComplementGroups, 
    reorderIngredients 
  } = useStore();

  const [activeTab, setActiveTab] = useState<'categorias' | 'produtos' | 'complementos' | 'ingredientes'>('categorias');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('');
  const [selectedGroupForItems, setSelectedGroupForItems] = useState<string | null>(null);

  // Local state for ordering lists
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [groupMovedIds, setGroupMovedIds] = useState<string[]>([]);
  const [ingredientIds, setIngredientIds] = useState<string[]>([]);

  // Drag and drop state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const prevIsOpenRef = useRef(isOpen);

  // Reset tab/filter only when modal transitions from closed to open
  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      setActiveTab('categorias');
      setSelectedGroupForItems(null);
      const sortedCats = [...categories].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
      if (sortedCats.length > 0) {
        setSelectedCategoryFilter(sortedCats[0].id);
      }
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, categories]);

  // Synchronize local lists when data changes
  useEffect(() => {
    if (isOpen) {
      const sortedCats = [...categories].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
      setCategoryIds(sortedCats.map((c) => c.id));
      if (!selectedCategoryFilter && sortedCats.length > 0) {
        setSelectedCategoryFilter(sortedCats[0].id);
      }

      const sortedProds = [...products].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
      setProductIds(sortedProds.map((p) => p.id));

      const sortedGroups = [...complementGroups].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
      setGroupMovedIds(sortedGroups.map((g) => g.id));

      const sortedIngs = [...ingredients].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
      setIngredientIds(sortedIngs.map((i) => i.id));
    }
  }, [isOpen, categories, products, complementGroups, ingredients]);

  if (!isOpen) return null;

  const moveItem = (listType: 'cat' | 'prod' | 'grp' | 'ing', index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;

    if (listType === 'cat') {
      const arr = [...categoryIds];
      if (targetIndex < 0 || targetIndex >= arr.length) return;
      const temp = arr[index];
      arr[index] = arr[targetIndex];
      arr[targetIndex] = temp;
      setCategoryIds(arr);
      reorderCategories(arr);
    } else if (listType === 'prod') {
      if (targetIndex < 0 || targetIndex >= filteredProductIds.length) return;
      const currentId = filteredProductIds[index];
      const targetId = filteredProductIds[targetIndex];

      const masterIdx1 = productIds.indexOf(currentId);
      const masterIdx2 = productIds.indexOf(targetId);
      if (masterIdx1 === -1 || masterIdx2 === -1) return;

      const arr = [...productIds];
      arr[masterIdx1] = targetId;
      arr[masterIdx2] = currentId;
      setProductIds(arr);
      reorderProducts(arr);
    } else if (listType === 'grp') {
      const arr = [...groupMovedIds];
      if (targetIndex < 0 || targetIndex >= arr.length) return;
      const temp = arr[index];
      arr[index] = arr[targetIndex];
      arr[targetIndex] = temp;
      setGroupMovedIds(arr);
      reorderComplementGroups(arr);
    } else if (listType === 'ing') {
      if (targetIndex < 0 || targetIndex >= filteredIngredientIds.length) return;
      const currentId = filteredIngredientIds[index];
      const targetId = filteredIngredientIds[targetIndex];

      const masterIdx1 = ingredientIds.indexOf(currentId);
      const masterIdx2 = ingredientIds.indexOf(targetId);
      if (masterIdx1 === -1 || masterIdx2 === -1) return;

      const arr = [...ingredientIds];
      arr[masterIdx1] = targetId;
      arr[masterIdx2] = currentId;
      setIngredientIds(arr);
      reorderIngredients(arr);
    }
  };

  const reorderToIndex = (listType: 'cat' | 'prod' | 'grp' | 'ing', fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;

    if (listType === 'cat') {
      const arr = [...categoryIds];
      if (toIndex >= arr.length) return;
      const [moved] = arr.splice(fromIndex, 1);
      arr.splice(toIndex, 0, moved);
      setCategoryIds(arr);
      reorderCategories(arr);
    } else if (listType === 'prod') {
      if (fromIndex >= filteredProductIds.length || toIndex >= filteredProductIds.length) return;
      const currentId = filteredProductIds[fromIndex];
      const targetId = filteredProductIds[toIndex];

      const masterIdx1 = productIds.indexOf(currentId);
      const masterIdx2 = productIds.indexOf(targetId);
      if (masterIdx1 === -1 || masterIdx2 === -1) return;

      const arr = [...productIds];
      const [moved] = arr.splice(masterIdx1, 1);
      const newMasterTargetIdx = arr.indexOf(targetId);
      arr.splice(masterIdx1 < masterIdx2 ? newMasterTargetIdx + 1 : newMasterTargetIdx, 0, moved);
      setProductIds(arr);
      reorderProducts(arr);
    } else if (listType === 'grp') {
      const arr = [...groupMovedIds];
      if (toIndex >= arr.length) return;
      const [moved] = arr.splice(fromIndex, 1);
      arr.splice(toIndex, 0, moved);
      setGroupMovedIds(arr);
      reorderComplementGroups(arr);
    } else if (listType === 'ing') {
      if (fromIndex >= filteredIngredientIds.length || toIndex >= filteredIngredientIds.length) return;
      const currentId = filteredIngredientIds[fromIndex];
      const targetId = filteredIngredientIds[toIndex];

      const masterIdx1 = ingredientIds.indexOf(currentId);
      const masterIdx2 = ingredientIds.indexOf(targetId);
      if (masterIdx1 === -1 || masterIdx2 === -1) return;

      const arr = [...ingredientIds];
      const [moved] = arr.splice(masterIdx1, 1);
      const newMasterTargetIdx = arr.indexOf(targetId);
      arr.splice(masterIdx1 < masterIdx2 ? newMasterTargetIdx + 1 : newMasterTargetIdx, 0, moved);
      setIngredientIds(arr);
      reorderIngredients(arr);
    }
  };

  // Filtered products for reordering
  const filteredProductIds = productIds.filter((id) => {
    const p = products.find((prod) => prod.id === id);
    if (!p) return false;
    if (selectedCategoryFilter && p.categoriaId !== selectedCategoryFilter) return false;
    return true;
  });

  // Filtered ingredients for reordering (either standard ingredients or items in a specific complement group)
  const filteredIngredientIds = ingredientIds.filter((id) => {
    const i = ingredients.find((ing) => ing.id === id);
    if (!i) return false;
    if (selectedGroupForItems) {
      return i.grupoId === selectedGroupForItems;
    } else {
      return !i.grupoId; // Default removable ingredients
    }
  });

  const categoryMap = new Map<string, Category>(categories.map((c) => [c.id, c]));
  const groupMap = new Map<string, ComplementGroup>(complementGroups.map((g) => [g.id, g]));
  const activeGroup = selectedGroupForItems ? groupMap.get(selectedGroupForItems) : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 bg-stone-50">
          <div>
            <h2 className="text-lg font-serif font-bold text-stone-900 flex items-center gap-2">
              <ArrowUpDown size={20} className="text-[#D94B2B]" />
              <span>Reordenar Cardápio e Elementos</span>
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Arraste pelos botões de alça ou use as setas. Alterações são salvas instantaneamente.
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-stone-200/85 hover:bg-stone-300 text-stone-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Tabs Bar */}
        <div className="flex border-b border-stone-200 bg-stone-100/60 px-6 pt-3 gap-2 overflow-x-auto">
          <button
            onClick={() => {
              setSelectedGroupForItems(null);
              setActiveTab('categorias');
            }}
            className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all flex items-center gap-2 cursor-pointer border-b-2 ${
              activeTab === 'categorias'
                ? 'bg-white text-[#D94B2B] border-[#D94B2B] shadow-2xs'
                : 'text-stone-600 hover:text-stone-900 border-transparent'
            }`}
          >
            <Folder size={15} />
            <span>Categorias ({categoryIds.length})</span>
          </button>

          <button
            onClick={() => {
              setSelectedGroupForItems(null);
              setActiveTab('produtos');
              if (!selectedCategoryFilter && categories.length > 0) {
                setSelectedCategoryFilter(categories[0].id);
              }
            }}
            className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all flex items-center gap-2 cursor-pointer border-b-2 ${
              activeTab === 'produtos'
                ? 'bg-white text-[#D94B2B] border-[#D94B2B] shadow-2xs'
                : 'text-stone-600 hover:text-stone-900 border-transparent'
            }`}
          >
            <Package size={15} />
            <span>Produtos ({productIds.length})</span>
          </button>

          <button
            onClick={() => {
              setSelectedGroupForItems(null);
              setActiveTab('complementos');
            }}
            className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all flex items-center gap-2 cursor-pointer border-b-2 ${
              activeTab === 'complementos'
                ? 'bg-white text-[#D94B2B] border-[#D94B2B] shadow-2xs'
                : 'text-stone-600 hover:text-stone-900 border-transparent'
            }`}
          >
            <Layers size={15} />
            <span>Grupos de Complementos ({groupMovedIds.length})</span>
          </button>

          <button
            onClick={() => {
              setSelectedGroupForItems(null);
              setActiveTab('ingredientes');
            }}
            className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all flex items-center gap-2 cursor-pointer border-b-2 ${
              activeTab === 'ingredientes'
                ? 'bg-white text-[#D94B2B] border-[#D94B2B] shadow-2xs'
                : 'text-stone-600 hover:text-stone-900 border-transparent'
            }`}
          >
            <Utensils size={15} />
            <span>Ingredientes Padrão / Removíveis</span>
          </button>
        </div>

        {/* Filter bar for products if active */}
        {activeTab === 'produtos' && (
          <div className="px-6 py-3 bg-stone-50 border-b border-stone-200 flex items-center gap-3">
            <Filter size={15} className="text-stone-400" />
            <span className="text-xs font-semibold text-stone-600">Categoria:</span>
            <select
              value={selectedCategoryFilter}
              onChange={(e) => setSelectedCategoryFilter(e.target.value)}
              className="text-xs font-medium bg-white border border-stone-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#D94B2B]/30"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome} ({products.filter((p) => p.categoriaId === c.id).length})
                </option>
              ))}
            </select>
            <span className="text-[11px] text-stone-500 ml-auto">
              Mostrando {filteredProductIds.length} itens
            </span>
          </div>
        )}

        {/* Header bar when viewing items of a specific complement group */}
        {activeTab === 'complementos' && selectedGroupForItems && activeGroup && (
          <div className="px-6 py-3 bg-amber-50/80 border-b border-amber-200 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedGroupForItems(null)}
                className="p-1.5 rounded-lg bg-white hover:bg-amber-100 text-amber-800 transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-bold border border-amber-300 shadow-2xs"
              >
                <ArrowLeft size={14} />
                <span>Voltar aos Grupos</span>
              </button>
              <div>
                <h3 className="text-xs font-bold text-amber-900">
                  Opcionais do Grupo: <span className="underline">{activeGroup.nome}</span>
                </h3>
                <p className="text-[11px] text-amber-700">Reordene os itens arrastando ou usando as setas</p>
              </div>
            </div>
            <span className="text-xs font-bold text-amber-800 bg-white px-2.5 py-1 rounded-lg border border-amber-300">
              {filteredIngredientIds.length} opcionais
            </span>
          </div>
        )}

        {/* Modal Body / Reorder List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-2 bg-stone-50/50">
          
          {/* CATEGORIAS TAB */}
          {activeTab === 'categorias' && (
            categoryIds.length === 0 ? (
              <p className="text-center text-xs text-stone-500 py-8">Nenhuma categoria cadastrada.</p>
            ) : (
              categoryIds.map((id, index) => {
                const cat = categories.find((c) => c.id === id);
                if (!cat) return null;
                const prodCount = products.filter((p) => p.categoriaId === cat.id).length;
                const isDragging = draggedIndex === index;
                const isDragOver = dragOverIndex === index;

                return (
                  <div 
                    key={cat.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      setDraggedIndex(index);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverIndex(index);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedIndex !== null) {
                        reorderToIndex('cat', draggedIndex, index);
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedIndex(null);
                      setDragOverIndex(null);
                    }}
                    onClick={() => {
                      setSelectedCategoryFilter(cat.id);
                      setActiveTab('produtos');
                    }}
                    className={`bg-white rounded-xl p-3.5 border transition-all cursor-pointer group shadow-2xs flex items-center justify-between gap-4 ${
                      isDragging ? 'opacity-40 border-dashed border-stone-400' :
                      isDragOver ? 'border-[#D94B2B] bg-orange-50/30 shadow-md scale-[1.01]' :
                      'border-stone-200/80 hover:border-[#D94B2B] hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-lg bg-stone-100 text-stone-700 font-mono font-bold text-xs flex items-center justify-center border border-stone-200">
                        {index + 1}
                      </span>
                      {cat.imagem ? (
                        <img src={cat.imagem} alt={cat.nome} className="w-10 h-10 rounded-lg object-cover border border-stone-200" />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-stone-100 flex items-center justify-center text-stone-400">
                          <Folder size={18} />
                        </div>
                      )}
                      <div>
                        <h4 className="text-xs font-bold text-stone-900 group-hover:text-[#D94B2B] transition-colors flex items-center gap-1.5">
                          <span>{cat.nome}</span>
                          <span className="text-[10px] text-stone-400 font-normal opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
                            Ver produtos <ChevronRight size={12} />
                          </span>
                        </h4>
                        <span className="text-[11px] text-stone-500">{prodCount} produtos cadastrados</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => moveItem('cat', index, 'up')}
                        disabled={index === 0}
                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title="Mover para Cima"
                      >
                        <ChevronUp size={16} />
                      </button>
                      <button
                        onClick={() => moveItem('cat', index, 'down')}
                        disabled={index === categoryIds.length - 1}
                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title="Mover para Baixo"
                      >
                        <ChevronDown size={16} />
                      </button>
                      <div className="p-1.5 text-stone-400 cursor-grab active:cursor-grabbing hover:text-stone-700 transition-colors" title="Arraste para reordenar">
                        <GripVertical size={16} />
                      </div>
                    </div>
                  </div>
                );
              })
            )
          )}

          {/* PRODUTOS TAB */}
          {activeTab === 'produtos' && (
            filteredProductIds.length === 0 ? (
              <p className="text-center text-xs text-stone-500 py-8">Nenhum produto encontrado nesta categoria.</p>
            ) : (
              filteredProductIds.map((id, index) => {
                const prod = products.find((p) => p.id === id);
                if (!prod) return null;
                const cat = categoryMap.get(prod.categoriaId);
                const isDragging = draggedIndex === index;
                const isDragOver = dragOverIndex === index;

                return (
                  <div 
                    key={prod.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      setDraggedIndex(index);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverIndex(index);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedIndex !== null) {
                        reorderToIndex('prod', draggedIndex, index);
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedIndex(null);
                      setDragOverIndex(null);
                    }}
                    className={`bg-white rounded-xl p-3 border transition-all shadow-2xs flex items-center justify-between gap-4 ${
                      isDragging ? 'opacity-40 border-dashed border-stone-400' :
                      isDragOver ? 'border-[#D94B2B] bg-orange-50/30 shadow-md scale-[1.01]' :
                      'border-stone-200/80 hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-lg bg-stone-100 text-stone-700 font-mono font-bold text-xs flex items-center justify-center border border-stone-200">
                        {index + 1}
                      </span>
                      {prod.imagem ? (
                        <img src={prod.imagem} alt={prod.nome} className="w-10 h-10 rounded-lg object-cover border border-stone-200" />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-stone-100 flex items-center justify-center text-stone-400">
                          <Package size={18} />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-stone-900">{prod.nome}</h4>
                          <span className="text-[10px] bg-stone-100 text-stone-600 px-2 py-0.5 rounded-md font-medium">
                            R$ {prod.preco.toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                        <span className="text-[11px] text-stone-500">{cat ? cat.nome : 'Sem Categoria'}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => moveItem('prod', index, 'up')}
                        disabled={index === 0}
                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title="Mover para Cima"
                      >
                        <ChevronUp size={16} />
                      </button>
                      <button
                        onClick={() => moveItem('prod', index, 'down')}
                        disabled={index === filteredProductIds.length - 1}
                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title="Mover para Baixo"
                      >
                        <ChevronDown size={16} />
                      </button>
                      <div className="p-1.5 text-stone-400 cursor-grab active:cursor-grabbing hover:text-stone-700 transition-colors" title="Arraste para reordenar">
                        <GripVertical size={16} />
                      </div>
                    </div>
                  </div>
                );
              })
            )
          )}

          {/* GRUPOS DE COMPLEMENTOS TAB */}
          {activeTab === 'complementos' && !selectedGroupForItems && (
            groupMovedIds.length === 0 ? (
              <p className="text-center text-xs text-stone-500 py-8">Nenhum grupo de complementos cadastrado.</p>
            ) : (
              groupMovedIds.map((id, index) => {
                const grp = complementGroups.find((g) => g.id === id);
                if (!grp) return null;
                const itemsCount = ingredients.filter((i) => i.grupoId === grp.id).length;
                const isDragging = draggedIndex === index;
                const isDragOver = dragOverIndex === index;

                return (
                  <div 
                    key={grp.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      setDraggedIndex(index);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverIndex(index);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedIndex !== null) {
                        reorderToIndex('grp', draggedIndex, index);
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedIndex(null);
                      setDragOverIndex(null);
                    }}
                    onClick={() => setSelectedGroupForItems(grp.id)}
                    className={`bg-white rounded-xl p-3.5 border transition-all cursor-pointer group shadow-2xs flex items-center justify-between gap-4 ${
                      isDragging ? 'opacity-40 border-dashed border-stone-400' :
                      isDragOver ? 'border-amber-500 bg-amber-50/30 shadow-md scale-[1.01]' :
                      'border-stone-200/80 hover:border-amber-500 hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-lg bg-stone-100 text-stone-700 font-mono font-bold text-xs flex items-center justify-center border border-stone-200">
                        {index + 1}
                      </span>
                      <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
                        <Layers size={18} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-stone-900 group-hover:text-amber-700 transition-colors flex items-center gap-1.5">
                            <span>{grp.nome}</span>
                            <span className="text-[10px] text-amber-600 font-semibold opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
                              Ver opcionais <ChevronRight size={12} />
                            </span>
                          </h4>
                          {grp.obrigatorio && (
                            <span className="text-[10px] bg-red-50 text-red-700 px-2 py-0.5 rounded-md font-semibold border border-red-200">
                              Obrigatório
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-stone-500">{itemsCount} opcionais vinculados (Clique para reordenar)</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => moveItem('grp', index, 'up')}
                        disabled={index === 0}
                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title="Mover para Cima"
                      >
                        <ChevronUp size={16} />
                      </button>
                      <button
                        onClick={() => moveItem('grp', index, 'down')}
                        disabled={index === groupMovedIds.length - 1}
                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title="Mover para Baixo"
                      >
                        <ChevronDown size={16} />
                      </button>
                      <div className="p-1.5 text-stone-400 cursor-grab active:cursor-grabbing hover:text-stone-700 transition-colors" title="Arraste para reordenar">
                        <GripVertical size={16} />
                      </div>
                    </div>
                  </div>
                );
              })
            )
          )}

          {/* ITENS DO GRUPO DE COMPLEMENTOS SELECIONADO */}
          {activeTab === 'complementos' && selectedGroupForItems && (
            filteredIngredientIds.length === 0 ? (
              <p className="text-center text-xs text-stone-500 py-8">Nenhum opcional cadastrado neste grupo.</p>
            ) : (
              filteredIngredientIds.map((id, index) => {
                const ing = ingredients.find((i) => i.id === id);
                if (!ing) return null;
                const isDragging = draggedIndex === index;
                const isDragOver = dragOverIndex === index;

                return (
                  <div 
                    key={ing.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      setDraggedIndex(index);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverIndex(index);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedIndex !== null) {
                        reorderToIndex('ing', draggedIndex, index);
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedIndex(null);
                      setDragOverIndex(null);
                    }}
                    className={`bg-white rounded-xl p-3.5 border transition-all shadow-2xs flex items-center justify-between gap-4 ${
                      isDragging ? 'opacity-40 border-dashed border-stone-400' :
                      isDragOver ? 'border-amber-400 bg-amber-50/30 shadow-md scale-[1.01]' :
                      'border-stone-200/80 hover:border-amber-400'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-800 font-mono font-bold text-xs flex items-center justify-center border border-amber-200">
                        {index + 1}
                      </span>
                      <div className="w-10 h-10 rounded-lg bg-stone-100 text-stone-600 flex items-center justify-center border border-stone-200">
                        <Utensils size={18} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-stone-900">{ing.nome}</h4>
                          {ing.precoAdicional > 0 && (
                            <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md font-semibold">
                              + R$ {ing.precoAdicional.toFixed(2).replace('.', ',')}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-stone-500">Opcional do grupo {activeGroup?.nome}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => moveItem('ing', index, 'up')}
                        disabled={index === 0}
                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title="Mover para Cima"
                      >
                        <ChevronUp size={16} />
                      </button>
                      <button
                        onClick={() => moveItem('ing', index, 'down')}
                        disabled={index === filteredIngredientIds.length - 1}
                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title="Mover para Baixo"
                      >
                        <ChevronDown size={16} />
                      </button>
                      <div className="p-1.5 text-stone-400 cursor-grab active:cursor-grabbing hover:text-stone-700 transition-colors" title="Arraste para reordenar">
                        <GripVertical size={16} />
                      </div>
                    </div>
                  </div>
                );
              })
            )
          )}

          {/* INGREDIENTES PADRÃO / REMOVÍVEIS TAB */}
          {activeTab === 'ingredientes' && (
            filteredIngredientIds.length === 0 ? (
              <p className="text-center text-xs text-stone-500 py-8">Nenhum ingrediente padrão ou removível cadastrado.</p>
            ) : (
              filteredIngredientIds.map((id, index) => {
                const ing = ingredients.find((i) => i.id === id);
                if (!ing) return null;
                const isDragging = draggedIndex === index;
                const isDragOver = dragOverIndex === index;

                return (
                  <div 
                    key={ing.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      setDraggedIndex(index);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverIndex(index);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedIndex !== null) {
                        reorderToIndex('ing', draggedIndex, index);
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }
                    }}
                    onDragEnd={() => {
                      setDraggedIndex(null);
                      setDragOverIndex(null);
                    }}
                    className={`bg-white rounded-xl p-3.5 border transition-all shadow-2xs flex items-center justify-between gap-4 ${
                      isDragging ? 'opacity-40 border-dashed border-stone-400' :
                      isDragOver ? 'border-stone-400 bg-stone-100/50 shadow-md scale-[1.01]' :
                      'border-stone-200/80 hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 h-7 rounded-lg bg-stone-100 text-stone-700 font-mono font-bold text-xs flex items-center justify-center border border-stone-200">
                        {index + 1}
                      </span>
                      <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200">
                        <Utensils size={18} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-stone-900">{ing.nome}</h4>
                          {ing.precoAdicional > 0 && (
                            <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md font-semibold">
                              + R$ {ing.precoAdicional.toFixed(2).replace('.', ',')}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-stone-500">Ingrediente Padrão do Cardápio (Removível)</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => moveItem('ing', index, 'up')}
                        disabled={index === 0}
                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title="Mover para Cima"
                      >
                        <ChevronUp size={16} />
                      </button>
                      <button
                        onClick={() => moveItem('ing', index, 'down')}
                        disabled={index === filteredIngredientIds.length - 1}
                        className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title="Mover para Baixo"
                      >
                        <ChevronDown size={16} />
                      </button>
                      <div className="p-1.5 text-stone-400 cursor-grab active:cursor-grabbing hover:text-stone-700 transition-colors" title="Arraste para reordenar">
                        <GripVertical size={16} />
                      </div>
                    </div>
                  </div>
                );
              })
            )
          )}

        </div>

      </div>
    </div>
  );
};
