import React, { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { Product, Category, ComplementGroup, Ingredient, ItemAlertaEsquecimentoIcone, ComboItemConfig } from '../types';
import { ALERT_ICON_OPTIONS, getAlertIconOption } from '../utils/alertIcons';
import { ComplementGroupsView } from './ComplementGroupsView';
import { IngredientsView } from './IngredientsView';
import { ComboBuilderView } from './ComboBuilderView';
import { ToggleSwitch } from './ToggleSwitch';
import { ProductComplementsAccordion } from './ProductComplementsAccordion';
import { ReorderModal } from './ReorderModal';
import { PauseGroupsModal } from './PauseGroupsModal';
import { InlinePriceEdit } from './InlinePriceEdit';
import { formatProductDisplayPrice, getProductChannelPrice, isProductActiveInChannel, getComboOriginalSumPrice } from '../utils/productPriceUtils';
import {
  Plus,
  Edit2,
  Trash2,
  Star,
  X,
  Folder,
  FolderPlus,
  Package,
  GripVertical,
  Check,
  Search,
  Filter,
  Layers,
  Utensils,
  UtensilsCrossed,
  ImageOff,
  LayoutList,
  LayoutGrid,
  AlertTriangle,
  Bell,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  Maximize2,
  Minimize2,
  ArrowUpDown,
  PauseCircle,
  Hash,
} from 'lucide-react';

interface ProductsViewProps {
  initialTab?: 'produtos' | 'categorias' | 'complementos' | 'ingredientes' | 'combos';
}

export const ProductsView: React.FC<ProductsViewProps> = ({ initialTab = 'produtos' }) => {
  const {
    products,
    categories,
    ingredients,
    complementGroups,
    settings,
    addProduct,
    updateProduct,
    deleteProduct,
    addCategory,
    updateCategory,
    deleteCategory,
    updateComplementGroup,
    updateIngredient,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'produtos' | 'categorias' | 'complementos' | 'ingredientes' | 'combos'>(initialTab);
  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [viewMode, setViewMode] = useState<'tabela' | 'cards'>('tabela');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('todas');
  const [selectedChannelFilter, setSelectedChannelFilter] = useState<'todos' | 'balcao' | 'delivery' | 'marketplace'>('todos');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Accordion state: por padrão tudo colapsado (both categories and product complements start collapsed)
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [expandedProductComplements, setExpandedProductComplements] = useState<Set<string>>(new Set());

  // Modals state
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [isReorderModalOpen, setIsReorderModalOpen] = useState(false);
  const [isPauseGroupsModalOpen, setIsPauseGroupsModalOpen] = useState(false);

  // Grupos de pausa cadastrados e contagem de ativos/pausados
  const pauseGroups = settings.gruposPausa || [];
  const activePausedGroupsCount = pauseGroups.filter((g) => {
    const hasPausedProds = products.some((p) => g.produtosIds?.includes(p.id) && !p.ativo);
    const hasPausedComps = ingredients.some((i) => g.complementosIds?.includes(i.id) && !i.ativo);
    return hasPausedProds || hasPausedComps;
  }).length;

  // Product Form State
  const [nome, setNome] = useState('');
  const [preco, setPreco] = useState(''); // Preço Balcão / Base
  const [precoDelivery, setPrecoDelivery] = useState('');
  const [precoMarketplace, setPrecoMarketplace] = useState('');
  const [codigoPdv, setCodigoPdv] = useState('');
  const [descricao, setDescricao] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [imagem, setImagem] = useState('');
  const [ingredientesPadraoIds, setIngredientesPadraoIds] = useState<string[]>([]);
  const [gruposComplementosIds, setGruposComplementosIds] = useState<string[]>([]);
  const [tempoPreparo, setTempoPreparo] = useState<string>('0');
  const [ativo, setAtivo] = useState(true);
  const [ativoBalcao, setAtivoBalcao] = useState(true);
  const [ativoDelivery, setAtivoDelivery] = useState(true);
  const [ativoMarketplace, setAtivoMarketplace] = useState(true);
  const [destaque, setDestaque] = useState(false);
  const [turnosIds, setTurnosIds] = useState<string[]>([]);
  const [permiteMeiaMeia, setPermiteMeiaMeia] = useState(false);
  const [categoriaMeiaMeiaId, setCategoriaMeiaMeiaId] = useState('');
  const [alertaEsquecimento, setAlertaEsquecimento] = useState(false);
  const [iconeEsquecimento, setIconeEsquecimento] = useState<ItemAlertaEsquecimentoIcone>('bebida');
  const [isCombo, setIsCombo] = useState(false);
  const [comboItens, setComboItens] = useState<ComboItemConfig[]>([]);
  const [comboSearchTerm, setComboSearchTerm] = useState('');
  const [comboCategoryFilter, setComboCategoryFilter] = useState<string>('todas');

  // Category Form State
  const [catNome, setCatNome] = useState('');
  const [catImagem, setCatImagem] = useState('');
  const [catDisplayOrder, setCatDisplayOrder] = useState<number>(1);
  const [catAtiva, setCatAtiva] = useState(true);

  const defaultRemovableIngredients = ingredients.filter((i) => i.removivel && !i.grupoId);

  // Category Accordion Toggles
  const toggleCategory = (catId: string) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) {
        next.delete(catId);
      } else {
        next.add(catId);
      }
      return next;
    });
  };

  const expandAllCategories = () => {
    setExpandedCategories(new Set(categories.map((c) => c.id)));
  };

  const collapseAllCategories = () => {
    setExpandedCategories(new Set());
  };

  // Product Complements Accordion Toggles
  const toggleProductComplements = (prodId: string) => {
    setExpandedProductComplements((prev) => {
      const next = new Set(prev);
      if (next.has(prodId)) {
        next.delete(prodId);
      } else {
        next.add(prodId);
      }
      return next;
    });
  };

  // Helper to generate next clean PDV code
  const generateNextCodigoPdv = () => {
    const existingNums = products
      .map((p) => parseInt(String(p.codigoPdv || '').replace(/\D/g, ''), 10))
      .filter((n) => !Number.isNaN(n) && n > 0 && n < 900);
    if (existingNums.length > 0) {
      return String(Math.max(...existingNums) + 1);
    }
    return String(100 + products.length + 1);
  };

  // Open Product Modal
  const handleOpenProductModal = (product?: Product, defaultCatId?: string) => {
    if (product) {
      setEditingProduct(product);
      setNome(product.nome);
      const balcaoVal = getProductChannelPrice(product, 'balcao');
      const deliveryVal = getProductChannelPrice(product, 'delivery');
      const mktVal = getProductChannelPrice(product, 'marketplace');
      setPreco(balcaoVal.toString());
      setPrecoDelivery(deliveryVal.toString());
      setPrecoMarketplace(mktVal.toString());
      setCodigoPdv(product.codigoPdv || '');
      setDescricao(product.descricao);
      setCategoriaId(product.categoriaId);
      setImagem(product.imagem);
      setIngredientesPadraoIds(product.ingredientesPadraoIds || []);
      setGruposComplementosIds(product.gruposComplementosIds || []);
      setTempoPreparo(product.tempoPreparo !== undefined ? product.tempoPreparo.toString() : '0');
      setAtivo(product.ativo);
      setAtivoBalcao(product.ativoBalcao !== false);
      setAtivoDelivery(product.ativoDelivery !== false);
      setAtivoMarketplace(product.ativoMarketplace !== false);
      setDestaque(product.destaque);
      setTurnosIds(product.turnosIds || []);
      setPermiteMeiaMeia(product.permiteMeiaMeia ?? false);
      setCategoriaMeiaMeiaId(product.categoriaMeiaMeiaId || '');
      setAlertaEsquecimento(product.alertaEsquecimento ?? false);
      setIconeEsquecimento(product.iconeEsquecimento || 'bebida');
      setIsCombo(product.isCombo ?? false);
      setComboItens(product.comboItens ? [...product.comboItens] : []);
      setComboSearchTerm('');
      setComboCategoryFilter('todas');
    } else {
      const initialCatId = defaultCatId || categories[0]?.id || '';
      const initialCat = categories.find((c) => c.id === initialCatId);
      const isPizzaCat = initialCat?.nome.toLowerCase().includes('pizza');
      const isDrinkCat = initialCat?.nome.toLowerCase().includes('bebida') || initialCat?.nome.toLowerCase().includes('suco');
      const isComboCat = initialCat?.nome.toLowerCase().includes('combo');

      setEditingProduct(null);
      setNome('');
      setPreco('');
      setPrecoDelivery('');
      setPrecoMarketplace('');
      setCodigoPdv(generateNextCodigoPdv());
      setDescricao('');
      setCategoriaId(initialCatId);
      setImagem('');
      setIngredientesPadraoIds([]);
      setGruposComplementosIds([]);
      setTempoPreparo('0');
      setAtivo(true);
      setAtivoBalcao(true);
      setAtivoDelivery(true);
      setAtivoMarketplace(true);
      setDestaque(false);
      setTurnosIds([]);
      setPermiteMeiaMeia(isPizzaCat ?? false);
      setCategoriaMeiaMeiaId('');
      setAlertaEsquecimento(Boolean(isDrinkCat));
      setIconeEsquecimento(isDrinkCat ? 'bebida' : 'aviso');
      setIsCombo(Boolean(isComboCat));
      setComboItens([]);
      setComboSearchTerm('');
      setComboCategoryFilter('todas');
    }
    setIsProductModalOpen(true);
  };

  // Open Combo Modal directly
  const handleOpenNewComboModal = () => {
    const comboCat = categories.find((c) => c.nome.toLowerCase().includes('combo'));
    handleOpenProductModal(undefined, comboCat?.id);
    setIsCombo(true);
  };

  // Combo Builder Helpers
  const handleAddProductToCombo = (prod: Product) => {
    const hasCompl = Boolean(prod.gruposComplementosIds && prod.gruposComplementosIds.length > 0);
    const newEntry: ComboItemConfig = {
      id: 'citem-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      produtoId: prod.id,
      quantidade: 1,
      usarComplementos: hasCompl,
      permitirRemoverIngredientes: true,
      gruposComplementosAtivosIds: prod.gruposComplementosIds ? [...prod.gruposComplementosIds] : [],
    };
    const updated = [...comboItens, newEntry];
    setComboItens(updated);

    // Auto-generate friendly description if empty
    if (!descricao.trim()) {
      const descParts = updated.map((ci) => {
        const p = products.find((x) => x.id === ci.produtoId);
        return p ? `${ci.quantidade}x ${p.nome}` : '';
      }).filter(Boolean);
      if (descParts.length > 0) {
        setDescricao(`Combo: ${descParts.join(' + ')}`);
      }
    }
  };

  const handleUpdateComboItem = (entryId: string, updater: (item: ComboItemConfig) => ComboItemConfig) => {
    setComboItens((prev) => prev.map((it) => (it.id === entryId ? updater(it) : it)));
  };

  const handleRemoveComboItem = (entryId: string) => {
    setComboItens((prev) => prev.filter((it) => it.id !== entryId));
  };

  // Open Category Modal
  const handleOpenCategoryModal = (category?: Category) => {
    if (category) {
      setEditingCategory(category);
      setCatNome(category.nome);
      setCatImagem(category.imagem || '');
      setCatDisplayOrder(category.display_order);
      setCatAtiva(category.ativa);
    } else {
      setEditingCategory(null);
      setCatNome('');
      setCatImagem('');
      setCatDisplayOrder(categories.length + 1);
      setCatAtiva(true);
    }
    setIsCategoryModalOpen(true);
  };

  // Save Product
  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || !categoriaId) return;

    const numericBalcao = parseFloat(preco.replace(',', '.')) || 0;
    const numericDelivery =
      precoDelivery.trim() !== ''
        ? parseFloat(precoDelivery.replace(',', '.')) || 0
        : numericBalcao;
    const numericMarketplace =
      precoMarketplace.trim() !== ''
        ? parseFloat(precoMarketplace.replace(',', '.')) || 0
        : numericDelivery;
    const parsedTempoPreparo = parseInt(tempoPreparo, 10);

    const productData = {
      nome: nome.trim(),
      preco: numericBalcao,
      precoBalcao: numericBalcao,
      precoDelivery: numericDelivery,
      precoMarketplace: numericMarketplace,
      codigoPdv: codigoPdv.trim() || undefined,
      descricao: descricao.trim(),
      categoriaId,
      imagem: imagem.trim(),
      ingredientesPadraoIds,
      gruposComplementosIds,
      tempoPreparo: !isNaN(parsedTempoPreparo) && parsedTempoPreparo > 0 ? parsedTempoPreparo : 0,
      ativo,
      ativoBalcao,
      ativoDelivery,
      ativoMarketplace,
      destaque,
      turnosIds,
      permiteMeiaMeia,
      categoriaMeiaMeiaId: permiteMeiaMeia ? categoriaMeiaMeiaId : undefined,
      alertaEsquecimento,
      iconeEsquecimento: alertaEsquecimento ? iconeEsquecimento : undefined,
      isCombo,
      comboItens: isCombo ? comboItens : undefined,
    };

    if (editingProduct) {
      updateProduct({ ...editingProduct, ...productData });
    } else {
      addProduct(productData);
    }

    setIsProductModalOpen(false);
  };

  // Save Category
  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catNome.trim()) return;

    if (editingCategory) {
      updateCategory({
        ...editingCategory,
        nome: catNome.trim(),
        imagem: catImagem.trim(),
        display_order: Number(catDisplayOrder),
        ativa: catAtiva,
      });
    } else {
      const newCatId = addCategory({
        nome: catNome.trim(),
        imagem: catImagem.trim(),
        display_order: Number(catDisplayOrder),
        ativa: catAtiva,
      });
      // If product modal is currently open, set newly created category as selected
      if (isProductModalOpen && newCatId) {
        setCategoriaId(newCatId);
      }
    }

    setIsCategoryModalOpen(false);
  };

  const toggleIngredientePadrao = (id: string) => {
    setIngredientesPadraoIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleGrupoComplemento = (id: string) => {
    setGruposComplementosIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleImageFileProduct = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setImagem(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleImageFileCategory = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setCatImagem(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  // Filtered Products
  const filteredProducts = products.filter((p) => {
    const matchesCategory =
      selectedCategoryFilter === 'todas' || p.categoriaId === selectedCategoryFilter;
    const matchesChannel =
      selectedChannelFilter === 'todos' || isProductActiveInChannel(p, selectedChannelFilter);
    const term = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !term ||
      p.nome.toLowerCase().includes(term) ||
      p.descricao.toLowerCase().includes(term) ||
      (p.codigoPdv && p.codigoPdv.toLowerCase().includes(term));
    return matchesCategory && matchesChannel && matchesSearch;
  });

  const sortedCategories = [...categories].sort((a, b) => a.display_order - b.display_order);

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <h1 className="text-3xl font-serif font-bold text-stone-900 tracking-tight">
            Gestão de Produtos
          </h1>
          <p className="text-stone-500 text-xs font-medium mt-1">
            Cadastre, pause e organize produtos, categorias, grupos de complementos e ingredientes
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsReorderModalOpen(true)}
            className="bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold text-xs px-4 py-2.5 rounded-lg transition-all border border-stone-300 flex items-center gap-2 cursor-pointer"
          >
            <ArrowUpDown size={16} className="text-stone-700" />
            <span>Reordenar</span>
          </button>
          <button
            onClick={() => setIsPauseGroupsModalOpen(true)}
            className="bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold text-xs px-4 py-2.5 rounded-lg transition-all border border-stone-300 flex items-center gap-2 cursor-pointer relative"
            title="Criar e gerenciar grupos de pausa imediata de produtos e complementos"
          >
            <PauseCircle size={16} className="text-amber-600" />
            <span>Grupo de Pausa</span>
            {pauseGroups.length > 0 && (
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none ${
                  activePausedGroupsCount > 0
                    ? 'bg-amber-500 text-white animate-pulse'
                    : 'bg-stone-200 text-stone-700'
                }`}
              >
                {pauseGroups.length}
              </span>
            )}
          </button>
          <button
            onClick={() => handleOpenCategoryModal()}
            className="bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold text-xs px-4 py-2.5 rounded-lg transition-all border border-stone-300 flex items-center gap-2 cursor-pointer"
          >
            <FolderPlus size={16} className="text-stone-700" />
            <span>Nova Categoria</span>
          </button>
          <button
            onClick={() => setActiveTab('combos')}
            className="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs px-4 py-2.5 rounded-lg transition-all shadow-2xs flex items-center gap-2 uppercase tracking-wider cursor-pointer"
            title="Abrir página dedicada para Montar Combo no estilo complementos"
          >
            <Layers size={16} />
            <span>Montar Combo</span>
          </button>
          <button
            onClick={() => handleOpenProductModal()}
            className="bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold text-xs px-5 py-2.5 rounded-lg transition-all shadow-2xs flex items-center gap-2 uppercase tracking-wider cursor-pointer"
          >
            <Plus size={16} />
            <span>Novo Produto</span>
          </button>
        </div>
      </div>

      {/* Main Tab Navigation: Produtos, Categorias, Complementos, Ingredientes */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 bg-stone-100/80 p-1 rounded-xl border border-stone-200/90 w-fit">
          <button
            onClick={() => setActiveTab('produtos')}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'produtos'
                ? 'bg-white text-stone-900 shadow-2xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Package size={15} />
            <span>Produtos ({products.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('categorias')}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'categorias'
                ? 'bg-white text-stone-900 shadow-2xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Folder size={15} />
            <span>Categorias ({categories.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('complementos')}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'complementos'
                ? 'bg-white text-stone-900 shadow-2xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Layers size={15} />
            <span>Complementos ({complementGroups.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('combos')}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'combos'
                ? 'bg-white text-[#D94B2B] shadow-2xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Layers size={15} className="text-[#D94B2B]" />
            <span>Montar Combo ({products.filter((p) => p.isCombo).length})</span>
          </button>
          <button
            onClick={() => setActiveTab('ingredientes')}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'ingredientes'
                ? 'bg-white text-stone-900 shadow-2xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Utensils size={15} />
            <span>Ingredientes Padrão ({ingredients.filter((i) => !i.grupoId).length})</span>
          </button>
        </div>

        {/* Search Bar & View Mode Toggle for Products Tab */}
        {activeTab === 'produtos' && (
          <div className="flex items-center gap-3 max-w-md w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search size={15} className="absolute left-3 top-2.5 text-stone-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar nome ou Cód. PDV..."
                className="w-full pl-9 pr-3 py-2 bg-white border border-stone-300 rounded-lg text-xs font-medium text-stone-900 focus:outline-none focus:border-[#D94B2B]"
              />
            </div>

            {/* Visual Mode Selector */}
            <div className="flex items-center p-1 bg-stone-100/90 rounded-xl border border-stone-200/90 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('tabela')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'tabela'
                    ? 'bg-white text-stone-900 shadow-2xs border border-stone-200/60'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
                title="Modo Tabela (Estilo Categorias)"
              >
                <LayoutList size={14} />
                <span className="hidden sm:inline">Tabela</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-white text-stone-900 shadow-2xs border border-stone-200/60'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
                title="Modo Cards (Grade)"
              >
                <LayoutGrid size={14} />
                <span className="hidden sm:inline">Cards</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ----------------- TAB 1: PRODUTOS ----------------- */}
      {activeTab === 'produtos' && (
        <div className="space-y-6">
          {/* Category Filter Pills + Expand/Collapse All Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200/80 pb-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar flex-1">
              <span className="text-xs font-bold text-stone-400 uppercase tracking-wider shrink-0 flex items-center gap-1 mr-1">
                <Filter size={13} /> Filtrar:
              </span>
              <button
                onClick={() => setSelectedCategoryFilter('todas')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategoryFilter === 'todas'
                    ? 'bg-stone-900 text-white shadow-2xs'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                Todas as Categorias ({products.length})
              </button>

              {sortedCategories.map((cat) => {
                const count = products.filter((p) => p.categoriaId === cat.id).length;
                const isSelected = selectedCategoryFilter === cat.id;

                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategoryFilter(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[#D94B2B] text-white shadow-2xs'
                        : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <span>{cat.nome}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Quick Expand / Collapse Categories Controls */}
            {selectedCategoryFilter === 'todas' && selectedChannelFilter === 'todos' && !searchTerm && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={expandAllCategories}
                  className="px-2.5 py-1 text-[11px] font-semibold text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                  title="Expandir todas as categorias"
                >
                  <Maximize2 size={12} />
                  <span>Expandir Todas</span>
                </button>
                <button
                  type="button"
                  onClick={collapseAllCategories}
                  className="px-2.5 py-1 text-[11px] font-semibold text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                  title="Recolher todas as categorias"
                >
                  <Minimize2 size={12} />
                  <span>Recolher Todas</span>
                </button>
              </div>
            )}
          </div>

          {/* Channel Availability Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3.5 py-2.5 rounded-xl border border-stone-200/90 shadow-2xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider mr-1">
                Área / Canal:
              </span>
              {[
                { id: 'todos' as const, label: 'Todos os Canais', count: products.length },
                {
                  id: 'balcao' as const,
                  label: '🏪 Balcão / Totem',
                  count: products.filter((p) => isProductActiveInChannel(p, 'balcao')).length,
                },
                {
                  id: 'delivery' as const,
                  label: '🛵 Delivery',
                  count: products.filter((p) => isProductActiveInChannel(p, 'delivery')).length,
                },
                {
                  id: 'marketplace' as const,
                  label: '🛍️ Marketplace (iFood)',
                  count: products.filter((p) => isProductActiveInChannel(p, 'marketplace')).length,
                },
              ].map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedChannelFilter(ch.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                    selectedChannelFilter === ch.id
                      ? 'bg-stone-900 text-white shadow-2xs'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  <span>{ch.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      selectedChannelFilter === ch.id
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-stone-600 border border-stone-200'
                    }`}
                  >
                    {ch.count}
                  </span>
                </button>
              ))}
            </div>
            <span className="text-[11px] text-stone-500 hidden lg:inline">
              💡 Clique nos preços para editar por canal ou nos botões <strong>Balcão / Delivery / iFood</strong> para ativar/desativar por área
            </span>
          </div>

          {/* Grouped View by Category if "Todas as Categorias" selected */}
          {selectedCategoryFilter === 'todas' && selectedChannelFilter === 'todos' && !searchTerm ? (
            <div className="space-y-4">
              {sortedCategories.map((cat) => {
                const catProducts = products.filter((p) => p.categoriaId === cat.id);
                const isCatExpanded = expandedCategories.has(cat.id);
                const activeCount = catProducts.filter((p) => p.ativo).length;
                const pausedCount = catProducts.length - activeCount;

                return (
                  <div
                    key={cat.id}
                    className="bg-white rounded-xl border border-stone-200/90 shadow-2xs overflow-hidden transition-all"
                  >
                    {/* Collapsible Category Header Bar */}
                    <div
                      onClick={() => toggleCategory(cat.id)}
                      className={`w-full flex items-center justify-between p-3 sm:p-4 border-b border-stone-200/80 cursor-pointer select-none transition-colors ${
                        cat.ativa
                          ? 'bg-stone-100/90 hover:bg-stone-200/70'
                          : 'bg-stone-100/60 hover:bg-stone-200/50 opacity-85'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Chevron Collapse Indicator */}
                        <div
                          className={`w-7 h-7 rounded-lg bg-white border border-stone-300 flex items-center justify-center text-stone-700 transition-transform duration-200 shrink-0 ${
                            isCatExpanded ? 'rotate-90 text-[#D94B2B] border-stone-400' : ''
                          }`}
                        >
                          <ChevronRight size={16} />
                        </div>

                        {/* Category Image */}
                        {cat.imagem ? (
                          <img
                            src={cat.imagem}
                            alt={cat.nome}
                            className={`w-8 h-8 rounded-lg object-cover border border-stone-300 shadow-2xs shrink-0 ${
                              !cat.ativa ? 'grayscale opacity-75' : ''
                            }`}
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <div
                            className={`w-8 h-8 rounded-lg bg-stone-200/90 border border-stone-300 flex items-center justify-center text-stone-500 shrink-0 shadow-2xs ${
                              !cat.ativa ? 'grayscale opacity-75' : ''
                            }`}
                          >
                            <Folder size={15} />
                          </div>
                        )}

                        {/* Category Name & Count Badges */}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2
                              className={`text-base font-serif font-bold truncate ${
                                cat.ativa ? 'text-stone-900' : 'text-stone-500'
                              }`}
                            >
                              {cat.nome}
                            </h2>
                            {!cat.ativa && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-stone-200 text-stone-700 border border-stone-300 uppercase tracking-wider">
                                Pausada
                              </span>
                            )}
                            <span className="text-xs font-sans font-semibold text-stone-600 bg-white border border-stone-200 px-2 py-0.5 rounded-full">
                              {catProducts.length} {catProducts.length === 1 ? 'produto' : 'produtos'}
                            </span>
                            {catProducts.length > 0 && (
                              <span className="text-[10px] font-semibold text-stone-500 hidden sm:inline">
                                ({activeCount} ativos{pausedCount > 0 ? `, ${pausedCount} pausados` : ''})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Header Actions */}
                      <div className="flex items-center gap-2.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <ToggleSwitch
                          size="sm"
                          checked={cat.ativa}
                          onChange={() => updateCategory({ ...cat, ativa: !cat.ativa })}
                          labelOn="Categoria Ativa"
                          labelOff="Pausada"
                          title={
                            cat.ativa
                              ? 'Clique para pausar toda esta categoria no cardápio'
                              : 'Clique para ativar toda esta categoria no cardápio'
                          }
                        />
                        <button
                          type="button"
                          onClick={() => handleOpenCategoryModal(cat)}
                          className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-white rounded-lg transition-colors border border-transparent hover:border-stone-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          title="Editar Categoria"
                        >
                          <Edit2 size={13} />
                          <span className="hidden md:inline">Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenProductModal(undefined, cat.id)}
                          className="px-2.5 py-1.5 bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer shadow-2xs"
                        >
                          <Plus size={13} />
                          <span>Adicionar Item</span>
                        </button>
                      </div>
                    </div>

                    {/* Collapsible Content Area */}
                    {isCatExpanded && (
                      <div className="p-4 bg-stone-50/40">
                        {/* Hierarchy Alert Banner when category is paused */}
                        {!cat.ativa && (
                          <div className="mb-4 p-3 bg-amber-50/90 border border-amber-200/90 rounded-xl flex flex-wrap items-center justify-between gap-3 text-amber-900 shadow-2xs">
                            <div className="flex items-center gap-2.5 text-xs">
                              <span className="text-base shrink-0">⏸️</span>
                              <div>
                                <span className="font-bold block text-amber-950">
                                  Hierarquia: Categoria Pausada
                                </span>
                                <span className="text-[11px] text-amber-800/90 block">
                                  Todos os {catProducts.length} produtos desta categoria estão temporariamente ocultos no Totem, Delivery e PDV.
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => updateCategory({ ...cat, ativa: true })}
                              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold whitespace-nowrap transition-colors shadow-2xs cursor-pointer shrink-0"
                            >
                              Reativar Categoria
                            </button>
                          </div>
                        )}

                        {catProducts.length > 0 ? (
                          viewMode === 'tabela' ? (
                            <div className="bg-white rounded-xl border border-stone-200 shadow-2xs overflow-hidden">
                              <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                  <thead>
                                    <tr className="border-b border-stone-200 text-[11px] font-semibold text-stone-500 uppercase tracking-widest bg-[#FAF8F5]">
                                      <th className="py-3 px-4">Imagem</th>
                                      <th className="py-3 px-4">Produto & Cód. PDV</th>
                                      <th className="py-3 px-4">Complementos</th>
                                      <th className="py-3 px-4">Preços por Canal</th>
                                      <th className="py-3 px-4">Canais & Liga/Desliga</th>
                                      <th className="py-3 px-4 text-right">Ações</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-stone-100 text-xs font-medium">
                                    {catProducts.map((prod) => {
                                      const hasComplements =
                                        prod.gruposComplementosIds && prod.gruposComplementosIds.length > 0;
                                      const isComplementsExpanded = expandedProductComplements.has(prod.id);
                                      const linkedGroups = (prod.gruposComplementosIds || [])
                                        .map((id) => complementGroups.find((g) => g.id === id))
                                        .filter(Boolean) as ComplementGroup[];

                                      return (
                                        <React.Fragment key={prod.id}>
                                          <tr
                                            className={`hover:bg-[#FAF8F5]/60 transition-colors ${
                                              !prod.ativo ? 'bg-stone-50/70' : ''
                                            }`}
                                          >
                                            <td className="py-3 px-4">
                                              {prod.imagem ? (
                                                <img
                                                  src={prod.imagem}
                                                  alt={prod.nome}
                                                  className={`w-11 h-11 rounded-lg object-cover border border-stone-200 shadow-2xs ${
                                                    !prod.ativo ? 'grayscale opacity-70' : ''
                                                  }`}
                                                  onError={(e) => {
                                                    (e.target as HTMLImageElement).style.display = 'none';
                                                  }}
                                                />
                                              ) : (
                                                <div
                                                  className={`w-11 h-11 rounded-lg bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-400 shrink-0 shadow-2xs ${
                                                    !prod.ativo ? 'grayscale opacity-70' : ''
                                                  }`}
                                                >
                                                  <UtensilsCrossed size={16} />
                                                </div>
                                              )}
                                            </td>
                                            <td className="py-3 px-4">
                                              <div className="flex items-center gap-2 flex-wrap">
                                                <span
                                                  className={`font-serif font-bold text-sm ${
                                                    prod.ativo ? 'text-stone-900' : 'text-stone-500'
                                                  }`}
                                                >
                                                  {prod.nome}
                                                </span>
                                                {prod.isCombo && (
                                                  <span className="bg-purple-100 text-purple-900 border border-purple-300 px-1.5 py-0.2 rounded text-[10px] font-bold flex items-center gap-1 shadow-2xs">
                                                    🍱 Combo ({prod.comboItens?.length || 0} {(prod.comboItens?.length || 0) === 1 ? 'item' : 'itens'})
                                                  </span>
                                                )}
                                                {prod.permiteMeiaMeia && (
                                                  <span className="bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.2 rounded text-[10px] font-bold flex items-center gap-1">
                                                    🍕 ½ a ½
                                                  </span>
                                                )}
                                                {prod.alertaEsquecimento && (
                                                  <span className="bg-stone-900 text-white border border-stone-800 px-1.5 py-0.2 rounded text-[10px] font-bold flex items-center gap-1 shadow-2xs">
                                                    <span>{getAlertIconOption(prod.iconeEsquecimento).emoji}</span>
                                                    <span>Alerta</span>
                                                  </span>
                                                )}
                                                {prod.destaque && (
                                                  <span className="bg-amber-100 text-amber-900 border border-amber-200 px-1.5 py-0.2 rounded text-[10px] font-semibold flex items-center gap-0.5">
                                                    <Star size={10} className="fill-amber-700 text-amber-700" />
                                                    Destaque
                                                  </span>
                                                )}
                                              </div>
                                              {prod.descricao && (
                                                <p className="text-[11px] text-stone-500 line-clamp-1 mt-0.5">
                                                  {prod.descricao}
                                                </p>
                                              )}
                                            </td>

                                            {/* Complements Accordion Toggle Column */}
                                            <td className="py-3 px-4 whitespace-nowrap">
                                              {hasComplements ? (
                                                <button
                                                  type="button"
                                                  onClick={() => toggleProductComplements(prod.id)}
                                                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all border cursor-pointer ${
                                                    isComplementsExpanded
                                                      ? 'bg-amber-100 text-amber-950 border-amber-300 shadow-2xs'
                                                      : 'bg-stone-100 hover:bg-stone-200 text-stone-700 border-stone-200'
                                                  }`}
                                                  title={
                                                    isComplementsExpanded
                                                      ? 'Recolher complementos'
                                                      : 'Expandir e gerenciar complementos'
                                                  }
                                                >
                                                  <Layers
                                                    size={13}
                                                    className={
                                                      isComplementsExpanded ? 'text-amber-700' : 'text-stone-500'
                                                    }
                                                  />
                                                  <span>
                                                    {linkedGroups.length}{' '}
                                                    {linkedGroups.length === 1 ? 'Grupo' : 'Grupos'}
                                                  </span>
                                                  {isComplementsExpanded ? (
                                                    <ChevronUp size={13} />
                                                  ) : (
                                                    <ChevronDown size={13} />
                                                  )}
                                                </button>
                                              ) : (
                                                <span className="text-[11px] text-stone-400 italic">
                                                  Sem complementos
                                                </span>
                                              )}
                                            </td>

                                            <td className="py-3 px-4 font-serif font-bold text-[#D94B2B] text-sm whitespace-nowrap">
                                              <InlinePriceEdit
                                                value={prod.preco}
                                                title="Clique para editar o preço deste produto (salva automaticamente)"
                                                onSave={(newPreco) =>
                                                  updateProduct({ ...prod, preco: newPreco })
                                                }
                                              />
                                            </td>

                                            {/* Status: Switch Toggle (Liga/Desliga) */}
                                            <td className="py-3 px-4 whitespace-nowrap">
                                              <ToggleSwitch
                                                checked={prod.ativo}
                                                onChange={() =>
                                                  updateProduct({ ...prod, ativo: !prod.ativo })
                                                }
                                                labelOn="Ativo"
                                                labelOff="Pausado"
                                                title={
                                                  prod.ativo
                                                    ? 'Clique para pausar produto no cardápio'
                                                    : 'Clique para ativar produto no cardápio'
                                                }
                                              />
                                            </td>

                                            <td className="py-3 px-4 text-right whitespace-nowrap">
                                              <div className="flex items-center justify-end gap-1.5">
                                                <button
                                                  onClick={() => handleOpenProductModal(prod)}
                                                  className="px-2.5 py-1 rounded-lg border border-stone-200 bg-white text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors inline-flex items-center gap-1 cursor-pointer"
                                                >
                                                  <Edit2 size={12} />
                                                  <span>Editar</span>
                                                </button>
                                                <button
                                                  onClick={() => {
                                                    if (confirm(`Deseja excluir o produto "${prod.nome}"?`)) {
                                                      deleteProduct(prod.id);
                                                    }
                                                  }}
                                                  className="p-1 text-[#D94B2B] hover:bg-rose-50 rounded-lg border border-rose-200/80 bg-white transition-colors cursor-pointer"
                                                  title="Excluir"
                                                >
                                                  <Trash2 size={14} />
                                                </button>
                                              </div>
                                            </td>
                                          </tr>

                                          {/* Nested Complements Subpanel */}
                                          {hasComplements && isComplementsExpanded && (
                                            <tr className="bg-stone-100/50">
                                              <td colSpan={6} className="p-3 sm:p-4 pl-8 sm:pl-14">
                                                <ProductComplementsAccordion
                                                  product={prod}
                                                  complementGroups={complementGroups}
                                                  ingredients={ingredients}
                                                  onToggleGroup={(grp) =>
                                                    updateComplementGroup({ ...grp, ativo: !grp.ativo })
                                                  }
                                                  onToggleIngredient={(ing) =>
                                                    updateIngredient({ ...ing, ativo: !ing.ativo })
                                                  }
                                                  onClose={() => toggleProductComplements(prod.id)}
                                                />
                                              </td>
                                            </tr>
                                          )}
                                        </React.Fragment>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                              {catProducts.map((prod) => (
                                <ProductCard
                                  key={prod.id}
                                  product={prod}
                                  categoryName={cat.nome}
                                  categoryActive={cat.ativa}
                                  complementGroups={complementGroups}
                                  ingredients={ingredients}
                                  isComplementsExpanded={expandedProductComplements.has(prod.id)}
                                  onToggleComplements={() => toggleProductComplements(prod.id)}
                                  onUpdatePrice={(newPreco) =>
                                    updateProduct({ ...prod, preco: newPreco, precoBalcao: newPreco })
                                  }
                                  onUpdateProduct={(updated) => updateProduct(updated)}
                                  onToggleActive={() =>
                                    updateProduct({ ...prod, ativo: !prod.ativo })
                                  }
                                  onToggleGroup={(grp) =>
                                    updateComplementGroup({ ...grp, ativo: !grp.ativo })
                                  }
                                  onToggleIngredient={(ing) =>
                                    updateIngredient({ ...ing, ativo: !ing.ativo })
                                  }
                                  onEdit={() => handleOpenProductModal(prod)}
                                  onDelete={() => {
                                    if (confirm(`Deseja excluir o produto "${prod.nome}"?`)) {
                                      deleteProduct(prod.id);
                                    }
                                  }}
                                />
                              ))}
                            </div>
                          )
                        ) : (
                          <div className="p-6 bg-white rounded-xl border border-dashed border-stone-300 text-center space-y-2">
                            <p className="text-xs text-stone-500 font-medium">
                              Nenhum produto cadastrado nesta categoria.
                            </p>
                            <button
                              onClick={() => handleOpenProductModal(undefined, cat.id)}
                              className="text-xs font-bold text-[#D94B2B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus size={13} /> Adicionar primeiro produto em {cat.nome}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* Flat View for Filtered or Searched Products */
            <div className="space-y-4">
              {/* If a single category is selected in the filter, show category controls and pause switch */}
              {selectedCategoryFilter !== 'todas' && !searchTerm && (() => {
                const activeCat = categories.find((c) => c.id === selectedCategoryFilter);
                if (!activeCat) return null;
                const catProds = products.filter((p) => p.categoriaId === activeCat.id);
                const activeCount = catProds.filter((p) => p.ativo).length;
                const pausedCount = catProds.length - activeCount;

                return (
                  <div className="bg-white p-4 rounded-xl border border-stone-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {activeCat.imagem ? (
                        <img
                          src={activeCat.imagem}
                          alt={activeCat.nome}
                          className={`w-10 h-10 rounded-lg object-cover border border-stone-200 shadow-2xs ${
                            !activeCat.ativa ? 'grayscale opacity-75' : ''
                          }`}
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <div
                          className={`w-10 h-10 rounded-lg bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-400 shrink-0 shadow-2xs ${
                            !activeCat.ativa ? 'grayscale opacity-75' : ''
                          }`}
                        >
                          <Folder size={18} />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-base font-serif font-bold text-stone-900">{activeCat.nome}</h2>
                          {!activeCat.ativa && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-stone-200 text-stone-700 border border-stone-300 uppercase tracking-wider">
                              Categoria Pausada
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500">
                          {catProds.length} produtos ({activeCount} ativos{pausedCount > 0 ? `, ${pausedCount} pausados` : ''})
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <ToggleSwitch
                        size="md"
                        checked={activeCat.ativa}
                        onChange={() => updateCategory({ ...activeCat, ativa: !activeCat.ativa })}
                        labelOn="Categoria Ativa"
                        labelOff="Pausada"
                        title={
                          activeCat.ativa
                            ? 'Clique para pausar toda esta categoria no cardápio'
                            : 'Clique para ativar toda esta categoria no cardápio'
                        }
                      />
                      <button
                        type="button"
                        onClick={() => handleOpenCategoryModal(activeCat)}
                        className="p-2 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors border border-stone-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        title="Editar Categoria"
                      >
                        <Edit2 size={13} />
                        <span className="hidden sm:inline">Editar</span>
                      </button>
                    </div>
                  </div>
                );
              })()}

              {viewMode === 'tabela' ? (
                <div className="bg-white rounded-xl border border-stone-200 shadow-2xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200 text-[11px] font-semibold text-stone-500 uppercase tracking-widest bg-[#FAF8F5]">
                        <th className="py-3.5 px-6">Imagem</th>
                        <th className="py-3.5 px-6">Produto & Cód. PDV</th>
                        <th className="py-3.5 px-6">Categoria</th>
                        <th className="py-3.5 px-6">Complementos</th>
                        <th className="py-3.5 px-6">Preços por Canal</th>
                        <th className="py-3.5 px-6">Canais & Liga/Desliga</th>
                        <th className="py-3.5 px-6 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-xs font-medium">
                      {filteredProducts.map((prod) => {
                        const parentCat = categories.find((c) => c.id === prod.categoriaId);
                        const catName = parentCat?.nome || 'Sem Categoria';
                        const isCatActive = parentCat ? parentCat.ativa : true;
                        const hasComplements =
                          prod.gruposComplementosIds && prod.gruposComplementosIds.length > 0;
                        const isComplementsExpanded = expandedProductComplements.has(prod.id);
                        const linkedGroups = (prod.gruposComplementosIds || [])
                          .map((id) => complementGroups.find((g) => g.id === id))
                          .filter(Boolean) as ComplementGroup[];

                        return (
                          <React.Fragment key={prod.id}>
                            <tr
                              className={`hover:bg-[#FAF8F5]/60 transition-colors ${
                                !prod.ativo || !isCatActive ? 'bg-stone-50/70' : ''
                              }`}
                            >
                              <td className="py-3.5 px-6">
                                {prod.imagem ? (
                                  <img
                                    src={prod.imagem}
                                    alt={prod.nome}
                                    className={`w-11 h-11 rounded-lg object-cover border border-stone-200 shadow-2xs ${
                                      !prod.ativo || !isCatActive ? 'grayscale opacity-70' : ''
                                    }`}
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <div
                                    className={`w-11 h-11 rounded-lg bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-400 shrink-0 shadow-2xs ${
                                      !prod.ativo || !isCatActive ? 'grayscale opacity-70' : ''
                                    }`}
                                  >
                                    <UtensilsCrossed size={16} />
                                  </div>
                                )}
                              </td>
                              <td className="py-3.5 px-6">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className={`font-serif font-bold text-sm ${
                                      prod.ativo && isCatActive ? 'text-stone-900' : 'text-stone-500'
                                    }`}
                                  >
                                    {prod.nome}
                                  </span>
                                  {!isCatActive && (
                                    <span className="bg-stone-200 text-stone-700 border border-stone-300 px-1.5 py-0.2 rounded text-[10px] font-bold">
                                      ⏸️ Cat. Pausada
                                    </span>
                                  )}
                                  {prod.isCombo && (
                                    <span className="bg-purple-100 text-purple-900 border border-purple-300 px-1.5 py-0.2 rounded text-[10px] font-bold flex items-center gap-1 shadow-2xs">
                                      🍱 Combo ({prod.comboItens?.length || 0} {(prod.comboItens?.length || 0) === 1 ? 'item' : 'itens'})
                                    </span>
                                  )}
                                  {prod.permiteMeiaMeia && (
                                    <span className="bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.2 rounded text-[10px] font-bold flex items-center gap-1">
                                      🍕 ½ a ½
                                    </span>
                                  )}
                                  {prod.alertaEsquecimento && (
                                    <span className="bg-stone-900 text-white border border-stone-800 px-1.5 py-0.2 rounded text-[10px] font-bold flex items-center gap-1 shadow-2xs">
                                      <span>{getAlertIconOption(prod.iconeEsquecimento).emoji}</span>
                                      <span>Alerta</span>
                                    </span>
                                  )}
                                  {prod.destaque && (
                                    <span className="bg-amber-100 text-amber-900 border border-amber-200 px-1.5 py-0.2 rounded text-[10px] font-semibold flex items-center gap-0.5">
                                      <Star size={10} className="fill-amber-700 text-amber-700" />
                                      Destaque
                                    </span>
                                  )}
                                  {prod.codigoPdv ? (
                                    <span
                                      className="bg-stone-100 text-stone-800 border border-stone-300 px-1.5 py-0.2 rounded text-[10px] font-mono font-bold flex items-center gap-0.5"
                                      title="Código PDV para Marketplaces (iFood)"
                                    >
                                      <Hash size={10} className="text-stone-500" />
                                      PDV: {prod.codigoPdv}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenProductModal(prod)}
                                      className="text-[10px] text-stone-400 hover:text-[#D94B2B] underline cursor-pointer"
                                      title="Definir Código PDV para iFood/Marketplaces"
                                    >
                                      + Cód. PDV
                                    </button>
                                  )}
                                </div>
                                {prod.descricao && (
                                  <p className="text-[11px] text-stone-500 line-clamp-1 mt-0.5">
                                    {prod.descricao}
                                  </p>
                                )}
                              </td>
                              <td className="py-3.5 px-6 font-semibold text-stone-600">{catName}</td>

                              {/* Complements Accordion Toggle Column */}
                              <td className="py-3.5 px-6 whitespace-nowrap">
                                {hasComplements ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleProductComplements(prod.id)}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all border cursor-pointer ${
                                      isComplementsExpanded
                                        ? 'bg-amber-100 text-amber-950 border-amber-300 shadow-2xs'
                                        : 'bg-stone-100 hover:bg-stone-200 text-stone-700 border-stone-200'
                                    }`}
                                    title={
                                      isComplementsExpanded
                                        ? 'Recolher complementos'
                                        : 'Expandir e gerenciar complementos'
                                    }
                                  >
                                    <Layers
                                      size={13}
                                      className={
                                        isComplementsExpanded ? 'text-amber-700' : 'text-stone-500'
                                      }
                                    />
                                    <span>
                                      {linkedGroups.length} {linkedGroups.length === 1 ? 'Grupo' : 'Grupos'}
                                    </span>
                                    {isComplementsExpanded ? (
                                      <ChevronUp size={13} />
                                    ) : (
                                      <ChevronDown size={13} />
                                    )}
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-stone-400 italic">Sem complementos</span>
                                )}
                              </td>

                              <td className="py-3.5 px-6 whitespace-nowrap">
                                <div className="space-y-1 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className={`text-[10px] font-bold uppercase tracking-wider ${prod.ativoBalcao !== false ? 'text-stone-600' : 'text-stone-400 line-through'}`}>
                                      🏪 Balcão:
                                    </span>
                                    <span className="font-serif font-bold text-stone-900">
                                      <InlinePriceEdit
                                        value={getProductChannelPrice(prod, 'balcao')}
                                        title="Editar preço no Balcão / Totem / PDV"
                                        onSave={(newPreco) =>
                                          updateProduct({ ...prod, preco: newPreco, precoBalcao: newPreco })
                                        }
                                      />
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className={`text-[10px] font-bold uppercase tracking-wider ${prod.ativoDelivery !== false ? 'text-amber-800' : 'text-stone-400 line-through'}`}>
                                      🛵 Delivery:
                                    </span>
                                    <span className="font-serif font-bold text-[#D94B2B]">
                                      <InlinePriceEdit
                                        value={getProductChannelPrice(prod, 'delivery')}
                                        title="Editar preço no Cardápio Delivery"
                                        onSave={(newPreco) =>
                                          updateProduct({ ...prod, precoDelivery: newPreco })
                                        }
                                      />
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className={`text-[10px] font-bold uppercase tracking-wider ${prod.ativoMarketplace !== false ? 'text-rose-700' : 'text-stone-400 line-through'}`}>
                                      🛍️ iFood/Mkt:
                                    </span>
                                    <span className="font-serif font-bold text-rose-700">
                                      <InlinePriceEdit
                                        value={getProductChannelPrice(prod, 'marketplace')}
                                        title="Editar preço nos Marketplaces (iFood)"
                                        onSave={(newPreco) =>
                                          updateProduct({ ...prod, precoMarketplace: newPreco })
                                        }
                                      />
                                    </span>
                                  </div>
                                </div>
                              </td>

                              {/* Status: Switch Toggle (Liga/Desliga) + Canais */}
                              <td className="py-3.5 px-6 whitespace-nowrap">
                                <div className="space-y-1.5">
                                  <ToggleSwitch
                                    checked={prod.ativo}
                                    onChange={() =>
                                      updateProduct({ ...prod, ativo: !prod.ativo })
                                    }
                                    labelOn="Ativo Geral"
                                    labelOff="Pausado"
                                    title={
                                      prod.ativo
                                        ? 'Clique para pausar produto em todos os canais'
                                        : 'Clique para ativar produto'
                                    }
                                  />
                                  <div className="flex items-center gap-1 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateProduct({
                                          ...prod,
                                          ativoBalcao: !(prod.ativoBalcao !== false),
                                        })
                                      }
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-all cursor-pointer flex items-center gap-0.5 ${
                                        prod.ativo && prod.ativoBalcao !== false
                                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                          : 'bg-stone-100 text-stone-400 border-stone-200 line-through hover:bg-stone-200'
                                      }`}
                                      title="Ativar / Desativar este produto no Balcão e Totem"
                                    >
                                      <span>🏪 Balcão</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateProduct({
                                          ...prod,
                                          ativoDelivery: !(prod.ativoDelivery !== false),
                                        })
                                      }
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-all cursor-pointer flex items-center gap-0.5 ${
                                        prod.ativo && prod.ativoDelivery !== false
                                          ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                                          : 'bg-stone-100 text-stone-400 border-stone-200 line-through hover:bg-stone-200'
                                      }`}
                                      title="Ativar / Desativar este produto no Cardápio Delivery"
                                    >
                                      <span>🛵 Delivery</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateProduct({
                                          ...prod,
                                          ativoMarketplace: !(prod.ativoMarketplace !== false),
                                        })
                                      }
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-all cursor-pointer flex items-center gap-0.5 ${
                                        prod.ativo && prod.ativoMarketplace !== false
                                          ? 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100'
                                          : 'bg-stone-100 text-stone-400 border-stone-200 line-through hover:bg-stone-200'
                                      }`}
                                      title="Ativar / Desativar este produto nos Marketplaces (iFood)"
                                    >
                                      <span>🛍️ iFood</span>
                                    </button>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3.5 px-6 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => handleOpenProductModal(prod)}
                                    className="px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Edit2 size={13} />
                                    <span>Editar</span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (confirm(`Deseja excluir o produto "${prod.nome}"?`)) {
                                        deleteProduct(prod.id);
                                      }
                                    }}
                                    className="p-1.5 text-[#D94B2B] hover:bg-rose-50 rounded-lg border border-rose-200/80 bg-white transition-colors cursor-pointer"
                                    title="Excluir"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {/* Nested Complements Subpanel */}
                            {hasComplements && isComplementsExpanded && (
                              <tr className="bg-stone-100/50">
                                <td colSpan={7} className="p-4 pl-14">
                                  <ProductComplementsAccordion
                                    product={prod}
                                    complementGroups={complementGroups}
                                    ingredients={ingredients}
                                    onToggleGroup={(grp) =>
                                      updateComplementGroup({ ...grp, ativo: !grp.ativo })
                                    }
                                    onToggleIngredient={(ing) =>
                                      updateIngredient({ ...ing, ativo: !ing.ativo })
                                    }
                                    onClose={() => toggleProductComplements(prod.id)}
                                  />
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}

                      {filteredProducts.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-stone-500 font-medium text-xs">
                            Nenhum produto encontrado.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredProducts.map((prod) => {
                  const parentCat = categories.find((c) => c.id === prod.categoriaId);
                  const catName = parentCat?.nome || 'Sem Categoria';
                  const isCatActive = parentCat ? parentCat.ativa : true;
                  return (
                    <ProductCard
                      key={prod.id}
                      product={prod}
                      categoryName={catName}
                      categoryActive={isCatActive}
                      complementGroups={complementGroups}
                      ingredients={ingredients}
                      isComplementsExpanded={expandedProductComplements.has(prod.id)}
                      onToggleComplements={() => toggleProductComplements(prod.id)}
                      onUpdatePrice={(newPreco) =>
                        updateProduct({ ...prod, preco: newPreco, precoBalcao: newPreco })
                      }
                      onUpdateProduct={(updated) => updateProduct(updated)}
                      onToggleActive={() =>
                        updateProduct({ ...prod, ativo: !prod.ativo })
                      }
                      onToggleGroup={(grp) =>
                        updateComplementGroup({ ...grp, ativo: !grp.ativo })
                      }
                      onToggleIngredient={(ing) =>
                        updateIngredient({ ...ing, ativo: !ing.ativo })
                      }
                      onEdit={() => handleOpenProductModal(prod)}
                      onDelete={() => {
                        if (confirm(`Deseja excluir o produto "${prod.nome}"?`)) {
                          deleteProduct(prod.id);
                        }
                      }}
                    />
                  );
                })}

                {filteredProducts.length === 0 && (
                  <div className="col-span-full py-12 text-center bg-white rounded-xl border border-stone-200">
                    <p className="text-stone-500 font-medium text-xs">Nenhum produto encontrado.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    )}

      {/* ----------------- TAB 2: GERENCIAR CATEGORIAS ----------------- */}
      {activeTab === 'categorias' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between bg-stone-50 p-4 rounded-xl border border-stone-200">
            <div>
              <h2 className="text-base font-serif font-bold text-stone-900">Categorias Cadastradas</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Defina a ordem de exibição das categorias no Totem de autoatendimento
              </p>
            </div>
            <button
              onClick={() => handleOpenCategoryModal()}
              className="bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold text-xs px-4 py-2 rounded-lg transition-all shadow-2xs flex items-center gap-2 uppercase tracking-wider"
            >
              <Plus size={15} />
              Nova Categoria
            </button>
          </div>

          <div className="bg-white rounded-xl border border-stone-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 text-[11px] font-semibold text-stone-500 uppercase tracking-widest bg-[#FAF8F5]">
                    <th className="py-3.5 px-6">Ordem</th>
                    <th className="py-3.5 px-6">Imagem</th>
                    <th className="py-3.5 px-6">Nome da Categoria</th>
                    <th className="py-3.5 px-6 text-center">Produtos</th>
                    <th className="py-3.5 px-6">Status</th>
                    <th className="py-3.5 px-6 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-xs font-medium">
                  {sortedCategories.map((cat) => {
                    const prodCount = products.filter((p) => p.categoriaId === cat.id).length;

                    return (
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
                              className="w-11 h-11 rounded-lg object-cover border border-stone-200 shadow-2xs"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-lg bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-400 shadow-2xs">
                              <Folder size={18} />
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
                        <td className="py-4 px-6 text-center">
                          <span className="px-2.5 py-1 bg-stone-100 text-stone-700 rounded-md font-bold text-xs border border-stone-200">
                            {prodCount}
                          </span>
                        </td>
                        <td className="py-4 px-6 whitespace-nowrap">
                          <ToggleSwitch
                            size="sm"
                            checked={cat.ativa}
                            onChange={() => updateCategory({ ...cat, ativa: !cat.ativa })}
                            labelOn="Ativa"
                            labelOff="Pausada"
                            title={
                              cat.ativa
                                ? 'Clique para pausar esta categoria no cardápio'
                                : 'Clique para ativar esta categoria no cardápio'
                            }
                          />
                        </td>
                        <td className="py-4 px-6 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => {
                                setSelectedCategoryFilter(cat.id);
                                setActiveTab('produtos');
                              }}
                              className="px-2.5 py-1 text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-md transition-colors text-xs font-semibold border border-stone-200"
                              title="Ver produtos desta categoria"
                            >
                              Ver Produtos
                            </button>
                            <button
                              onClick={() => handleOpenCategoryModal(cat)}
                              className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors border border-stone-200"
                              title="Editar Categoria"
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
                              title="Excluir Categoria"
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
      )}

      {/* ----------------- TAB 3: GERENCIAR COMPLEMENTOS ----------------- */}
      {activeTab === 'complementos' && (
        <ComplementGroupsView embedded />
      )}

      {/* ----------------- TAB 4: GERENCIAR INGREDIENTES ----------------- */}
      {activeTab === 'ingredientes' && (
        <IngredientsView embedded />
      )}

      {/* ----------------- TAB 5: PÁGINA DEDICADA MONTAR COMBO ----------------- */}
      {activeTab === 'combos' && (
        <ComboBuilderView />
      )}

      {/* ----------------- MODAL NOVO / EDITAR PRODUTO ----------------- */}
      {isProductModalOpen && (
        <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-[#FDFCFB] rounded-2xl max-w-lg w-full p-6 shadow-xl border border-stone-200 relative my-8 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsProductModalOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 p-1 rounded-lg"
            >
              <X size={18} />
            </button>

            <h2 className="text-xl font-serif font-bold text-stone-900 mb-5">
              {editingProduct ? 'Editar Produto' : 'Novo Produto'}
            </h2>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                    Nome do Produto
                  </label>
                  <input
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: X-Burguer Especial"
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                      Código PDV
                    </label>
                    <button
                      type="button"
                      onClick={() => setCodigoPdv(generateNextCodigoPdv())}
                      className="text-[10px] font-bold text-[#D94B2B] hover:underline cursor-pointer"
                      title="Gerar código sequencial automaticamente"
                    >
                      Gerar
                    </button>
                  </div>
                  <input
                    type="text"
                    value={codigoPdv}
                    onChange={(e) => setCodigoPdv(e.target.value)}
                    placeholder="Ex: 101"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-mono font-bold text-stone-900 text-sm bg-white"
                  />
                </div>
              </div>

              {/* Preços e Ativação por Canal (Balcão, Delivery e Marketplace / iFood) */}
              <div className="p-3.5 bg-[#FAF8F5] border border-stone-200/90 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-stone-900 uppercase tracking-wider">
                      Preços & Disponibilidade por Área / Canal
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      Defina preços diferenciados e ative/desative o produto no Balcão, Delivery e Marketplaces (iFood)
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {/* 1. Canal Balcão / Totem / PDV */}
                  <div
                    className={`p-2.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      ativoBalcao
                        ? 'bg-white border-emerald-200 shadow-2xs'
                        : 'bg-stone-100/80 border-stone-200 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between sm:justify-start gap-2.5">
                      <ToggleSwitch
                        size="sm"
                        checked={ativoBalcao}
                        onChange={() => setAtivoBalcao(!ativoBalcao)}
                        labelOn="Ativo"
                        labelOff="Inativo"
                      />
                      <div>
                        <span className="text-xs font-bold text-stone-900 block">
                          🏪 Balcão / Totem / PDV
                        </span>
                        <span className="text-[10px] text-stone-500 block">
                          {ativoBalcao ? 'Visível no autoatendimento e balcão' : 'Oculto no balcão (ex: exclusivo delivery)'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 sm:w-40">
                      <span className="text-xs font-bold text-stone-500">R$</span>
                      <input
                        type="text"
                        required
                        value={preco}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPreco(val);
                          if (!editingProduct && !precoDelivery) {
                            // auto-fill if empty on new product
                          }
                        }}
                        placeholder="0,00"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-bold text-stone-900 text-sm bg-white text-right"
                      />
                    </div>
                  </div>

                  {/* 2. Canal Cardápio Delivery */}
                  <div
                    className={`p-2.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      ativoDelivery
                        ? 'bg-white border-amber-200 shadow-2xs'
                        : 'bg-stone-100/80 border-stone-200 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between sm:justify-start gap-2.5">
                      <ToggleSwitch
                        size="sm"
                        checked={ativoDelivery}
                        onChange={() => setAtivoDelivery(!ativoDelivery)}
                        labelOn="Ativo"
                        labelOff="Inativo"
                      />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-stone-900">
                            🛵 Cardápio Delivery
                          </span>
                          <button
                            type="button"
                            onClick={() => setPrecoDelivery(preco)}
                            className="px-1.5 py-0.5 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 text-[10px] font-bold border border-stone-200 cursor-pointer"
                            title="Copiar preço do Balcão"
                          >
                            = Balcão
                          </button>
                        </div>
                        <span className="text-[10px] text-stone-500 block">
                          {ativoDelivery ? 'Disponível no app/site Delivery' : 'Oculto no Cardápio Delivery'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 sm:w-40">
                      <span className="text-xs font-bold text-stone-500">R$</span>
                      <input
                        type="text"
                        value={precoDelivery}
                        onChange={(e) => setPrecoDelivery(e.target.value)}
                        placeholder={preco || '0,00'}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-bold text-[#D94B2B] text-sm bg-white text-right"
                      />
                    </div>
                  </div>

                  {/* 3. Canal Marketplace (iFood) */}
                  <div
                    className={`p-2.5 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      ativoMarketplace
                        ? 'bg-white border-rose-200 shadow-2xs'
                        : 'bg-stone-100/80 border-stone-200 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between sm:justify-start gap-2.5">
                      <ToggleSwitch
                        size="sm"
                        checked={ativoMarketplace}
                        onChange={() => setAtivoMarketplace(!ativoMarketplace)}
                        labelOn="Ativo"
                        labelOff="Inativo"
                      />
                      <div>
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="text-xs font-bold text-stone-900">
                            🛍️ Marketplace (iFood)
                          </span>
                          <button
                            type="button"
                            onClick={() => setPrecoMarketplace(precoDelivery || preco)}
                            className="px-1.5 py-0.5 rounded bg-stone-100 hover:bg-stone-200 text-stone-700 text-[10px] font-bold border border-stone-200 cursor-pointer"
                            title="Copiar preço do Delivery"
                          >
                            = Delivery
                          </button>
                          {[12, 15, 20].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => {
                                const base = parseFloat((precoDelivery || preco || '0').replace(',', '.')) || 0;
                                if (base > 0) {
                                  const calc = (base * (1 + pct / 100)).toFixed(2);
                                  setPrecoMarketplace(calc);
                                }
                              }}
                              className="px-1.5 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-800 text-[10px] font-bold border border-rose-200 cursor-pointer"
                              title={`Aplicar +${pct}% sobre o preço Delivery/Balcão`}
                            >
                              +{pct}%
                            </button>
                          ))}
                        </div>
                        <span className="text-[10px] text-stone-500 block">
                          Usa o <strong>Código PDV ({codigoPdv || 'não definido'})</strong> para vincular no iFood
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 sm:w-40">
                      <span className="text-xs font-bold text-stone-500">R$</span>
                      <input
                        type="text"
                        value={precoMarketplace}
                        onChange={(e) => setPrecoMarketplace(e.target.value)}
                        placeholder={precoDelivery || preco || '0,00'}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-bold text-rose-700 text-sm bg-white text-right"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Descrição
                </label>
                <textarea
                  rows={2}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Ingredientes e detalhes do produto..."
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-xs bg-white"
                />
              </div>

              {/* Category Select + Quick Add Category Button */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                    Categoria
                  </label>
                  <button
                    type="button"
                    onClick={() => handleOpenCategoryModal()}
                    className="text-[11px] font-bold text-[#D94B2B] hover:underline flex items-center gap-1"
                  >
                    <Plus size={12} /> Nova Categoria
                  </button>
                </div>
                <select
                  value={categoriaId}
                  onChange={(e) => setCategoriaId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-xs bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>

              {/* Image Input */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                    Imagem do Produto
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
                      Produto sem imagem
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 mb-2 p-3 bg-stone-50/80 rounded-xl border border-stone-200/90">
                  {imagem ? (
                    <div className="relative shrink-0 group">
                      <img
                        src={imagem}
                        alt="Preview"
                        className="w-16 h-16 rounded-xl object-cover border border-stone-200 shadow-2xs"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src =
                            'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&auto=format&fit=crop&q=80';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setImagem('')}
                        title="Remover imagem deste produto"
                        className="absolute -top-1.5 -right-1.5 w-6 h-6 bg-red-600 hover:bg-red-700 text-white rounded-full flex items-center justify-center shadow-xs cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-white border border-dashed border-stone-300 flex flex-col items-center justify-center text-stone-400 shrink-0 gap-0.5 shadow-2xs">
                      <ImageOff size={18} className="text-stone-400" />
                      <span className="text-[9px] font-bold text-stone-400 uppercase">Sem foto</span>
                    </div>
                  )}

                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="file"
                        id="product-image-file"
                        accept="image/*"
                        onChange={handleImageFileProduct}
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

              {/* Ingredientes Padrão (removíveis) */}
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Ingredientes Padrão (removíveis)
                </label>
                <div className="p-3 bg-[#FAF8F5] border border-stone-200/80 rounded-xl grid grid-cols-3 gap-2 max-h-32 overflow-y-auto">
                  {defaultRemovableIngredients.map((ing) => (
                    <label key={ing.id} className="flex items-center gap-2 cursor-pointer text-xs font-medium text-stone-800">
                      <input
                        type="checkbox"
                        checked={ingredientesPadraoIds.includes(ing.id)}
                        onChange={() => toggleIngredientePadrao(ing.id)}
                        className="rounded border-stone-300 text-[#D94B2B] focus:ring-[#D94B2B] h-4 w-4"
                      />
                      <span>{ing.nome}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Grupos de Complementos */}
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                  Grupos de Complementos
                </label>
                <div className="p-3 bg-[#FAF8F5] border border-stone-200/80 rounded-xl grid grid-cols-2 gap-2 max-h-32 overflow-y-auto">
                  {complementGroups.map((grp) => (
                    <label key={grp.id} className="flex items-center gap-2 cursor-pointer text-xs font-medium text-stone-800">
                      <input
                        type="checkbox"
                        checked={gruposComplementosIds.includes(grp.id)}
                        onChange={() => toggleGrupoComplemento(grp.id)}
                        className="rounded border-stone-300 text-[#D94B2B] focus:ring-[#D94B2B] h-4 w-4"
                      />
                      <span>{grp.nome}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Tempo de Preparo */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                    Tempo de Preparo (minutos)
                  </label>
                  <span className="text-[11px] font-semibold text-stone-500">
                    {parseInt(tempoPreparo, 10) > 0 ? `${parseInt(tempoPreparo, 10)} min` : 'Não aplicar (0 min)'}
                  </span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={tempoPreparo}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/[^0-9]/g, '');
                    setTempoPreparo(cleaned);
                  }}
                  onBlur={() => {
                    if (!tempoPreparo.trim()) {
                      setTempoPreparo('0');
                    }
                  }}
                  placeholder="0 (não aplicar)"
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                />
                <p className="text-[11px] text-stone-500 mt-1">
                  Digite manualmente o tempo em minutos. Se deixar <strong>0</strong>, o tempo de preparo não será aplicado.
                </p>
              </div>

              {/* Turnos / Horários de Exibição */}
              {settings.turno?.turnos && settings.turno.turnos.length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                    Turnos de Exibição Vinculados
                  </label>
                  <p className="text-[11px] text-stone-500 mb-1.5 leading-tight">
                    Selecione os turnos nos quais este produto deve aparecer. Se nenhum for marcado, o produto ficará disponível em todos os turnos normais.
                  </p>
                  <div className="p-3 bg-[#FAF8F5] border border-stone-200/80 rounded-xl space-y-2 max-h-36 overflow-y-auto">
                    {settings.turno.turnos.map((t) => {
                      const isChecked = turnosIds.includes(t.id);
                      return (
                        <label
                          key={t.id}
                          className={`flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                            isChecked
                              ? 'bg-white border-stone-800 text-stone-900 shadow-2xs font-semibold'
                              : 'bg-white/60 border-stone-200 text-stone-600 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                if (isChecked) {
                                  setTurnosIds(turnosIds.filter((id) => id !== t.id));
                                } else {
                                  setTurnosIds([...turnosIds, t.id]);
                                }
                              }}
                              className="rounded border-stone-300 text-stone-900 focus:ring-stone-900 h-4 w-4"
                            />
                            <span>{t.nome}</span>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              t.tipo === 'especial'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : 'bg-blue-100 text-blue-900 border border-blue-200'
                            }`}
                          >
                            {t.tipo === 'especial' ? '⭐ Turno Especial' : 'Turno Normal'}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Opção Produto Combo (Montar Combo buscando produtos já cadastrados) */}
              <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-xl space-y-3 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">🍱</span>
                    <div>
                      <span className="text-xs font-bold text-purple-950 block">
                        Montar Produto Combo (Vincular Produtos Cadastrados)
                      </span>
                      <span className="text-[11px] text-purple-800/90 block leading-tight">
                        Busque outros produtos já cadastrados e escolha se vai usar os complementos deles ou somente o item principal
                      </span>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={isCombo}
                      onChange={(e) => setIsCombo(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-700"></div>
                  </label>
                </div>

                {isCombo && (
                  <div className="pt-3 border-t border-purple-200 space-y-3.5">
                    {/* 1. Buscador de Produtos Cadastrados para Adicionar ao Combo */}
                    <div className="bg-white p-3 rounded-xl border border-purple-200 space-y-2.5 shadow-2xs">
                      <label className="block text-[11px] font-bold text-purple-950 uppercase tracking-wider">
                        1. Buscar Produtos Já Cadastrados para Adicionar ao Combo:
                      </label>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <Search size={14} className="absolute left-2.5 top-2.5 text-stone-400" />
                          <input
                            type="text"
                            value={comboSearchTerm}
                            onChange={(e) => setComboSearchTerm(e.target.value)}
                            placeholder="Buscar produto pelo nome ou código PDV..."
                            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-stone-300 bg-white text-stone-900 focus:outline-hidden focus:border-purple-600"
                          />
                        </div>
                        <select
                          value={comboCategoryFilter}
                          onChange={(e) => setComboCategoryFilter(e.target.value)}
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 bg-white text-stone-800 font-medium focus:outline-hidden focus:border-purple-600"
                        >
                          <option value="todas">Todas as Categorias</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nome}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Lista de produtos filtrados */}
                      <div className="max-h-44 overflow-y-auto divide-y divide-stone-100 border border-stone-200 rounded-lg bg-stone-50/50">
                        {products
                          .filter((p) => {
                            if (editingProduct && p.id === editingProduct.id) return false;
                            if (comboCategoryFilter !== 'todas' && p.categoriaId !== comboCategoryFilter) return false;
                            const term = comboSearchTerm.toLowerCase().trim();
                            if (!term) return true;
                            return (
                              p.nome.toLowerCase().includes(term) ||
                              (p.codigoPdv && p.codigoPdv.toLowerCase().includes(term))
                            );
                          })
                          .map((p) => {
                            const pCat = categories.find((c) => c.id === p.categoriaId)?.nome || 'Geral';
                            const pComplCount = p.gruposComplementosIds?.length || 0;
                            const alreadyInComboCount = comboItens
                              .filter((ci) => ci.produtoId === p.id)
                              .reduce((acc, ci) => acc + (ci.quantidade || 1), 0);

                            return (
                              <div
                                key={p.id}
                                className="p-2 flex items-center justify-between gap-2 hover:bg-purple-50/60 transition-colors text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {p.imagem ? (
                                    <img
                                      src={p.imagem}
                                      alt={p.nome}
                                      className="w-8 h-8 rounded-md object-cover border border-stone-200 shrink-0"
                                      onError={(e) => {
                                        (e.target as HTMLImageElement).style.display = 'none';
                                      }}
                                    />
                                  ) : (
                                    <div className="w-8 h-8 rounded-md bg-stone-200 flex items-center justify-center text-stone-400 shrink-0">
                                      <Utensils size={12} />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-bold text-stone-900 truncate">{p.nome}</span>
                                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-stone-200 text-stone-700 font-semibold">
                                        {pCat}
                                      </span>
                                      {pComplCount > 0 && (
                                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-semibold border border-amber-200">
                                          {pComplCount} {pComplCount === 1 ? 'grupo compl.' : 'grupos compl.'}
                                        </span>
                                      )}
                                      {alreadyInComboCount > 0 && (
                                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-purple-600 text-white font-bold">
                                          No combo ({alreadyInComboCount}x)
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[10px] text-stone-500">
                                      Balcão: R$ {getProductChannelPrice(p, 'balcao').toFixed(2).replace('.', ',')} • Delivery: R$ {getProductChannelPrice(p, 'delivery').toFixed(2).replace('.', ',')}
                                    </span>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleAddProductToCombo(p)}
                                  className="px-2.5 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold text-[11px] flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs"
                                >
                                  <Plus size={12} /> Adicionar
                                </button>
                              </div>
                            );
                          })}
                      </div>
                    </div>

                    {/* 2. Itens Selecionados no Combo e Configuração (Complementos vs Somente Item Principal) */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-bold text-purple-950 uppercase tracking-wider">
                          2. Produtos que Compõem este Combo ({comboItens.length}):
                        </label>
                        {comboItens.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const descParts = comboItens
                                .map((ci) => {
                                  const p = products.find((x) => x.id === ci.produtoId);
                                  return p ? `${ci.quantidade}x ${p.nome}` : '';
                                })
                                .filter(Boolean);
                              if (descParts.length > 0) {
                                setDescricao(`Combo: ${descParts.join(' + ')}`);
                              }
                            }}
                            className="text-[10px] font-bold text-purple-800 hover:underline cursor-pointer"
                          >
                            Gerar descrição automática dos itens
                          </button>
                        )}
                      </div>

                      {comboItens.length === 0 ? (
                        <div className="p-4 bg-white/80 rounded-xl border border-dashed border-purple-300 text-center text-xs text-purple-800">
                          Nenhum produto adicionado ao combo ainda. Busque e clique em <strong>"+ Adicionar"</strong> na lista acima.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {comboItens.map((entry, idx) => {
                            const linkedProd = products.find((p) => p.id === entry.produtoId);
                            if (!linkedProd) {
                              return (
                                <div
                                  key={entry.id}
                                  className="p-2.5 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between text-xs text-red-800"
                                >
                                  <span>⚠️ Produto original removido do cadastro</span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveComboItem(entry.id)}
                                    className="text-red-700 font-bold underline cursor-pointer"
                                  >
                                    Remover
                                  </button>
                                </div>
                              );
                            }

                            const prodComplGroups = (linkedProd.gruposComplementosIds || [])
                              .map((gId) => complementGroups.find((g) => g.id === gId))
                              .filter(Boolean) as ComplementGroup[];
                            const hasProdComplements = prodComplGroups.length > 0;
                            const hasDefaultIngs = Boolean(
                              linkedProd.ingredientesPadraoIds && linkedProd.ingredientesPadraoIds.length > 0
                            );

                            return (
                              <div
                                key={entry.id}
                                className="p-3 bg-white rounded-xl border border-purple-200 shadow-2xs space-y-2.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-900 font-bold text-[11px] flex items-center justify-center shrink-0 border border-purple-300">
                                      {idx + 1}
                                    </span>
                                    <div>
                                      <h4 className="text-xs font-bold text-stone-900">{linkedProd.nome}</h4>
                                      <span className="text-[10px] text-stone-500">
                                        Preço avulso: R$ {getProductChannelPrice(linkedProd, 'balcao').toFixed(2).replace('.', ',')} (Balcão) / R$ {getProductChannelPrice(linkedProd, 'delivery').toFixed(2).replace('.', ',')} (Delivery)
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    {/* Quantidade deste item no combo */}
                                    <div className="flex items-center border border-stone-300 rounded-lg bg-stone-50 overflow-hidden">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateComboItem(entry.id, (it) => ({
                                            ...it,
                                            quantidade: Math.max(1, (it.quantidade || 1) - 1),
                                          }))
                                        }
                                        className="px-2 py-0.5 text-xs font-bold text-stone-700 hover:bg-stone-200 cursor-pointer"
                                      >
                                        -
                                      </button>
                                      <span className="px-2 text-xs font-bold text-stone-900">
                                        {entry.quantidade || 1}x
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateComboItem(entry.id, (it) => ({
                                            ...it,
                                            quantidade: (it.quantidade || 1) + 1,
                                          }))
                                        }
                                        className="px-2 py-0.5 text-xs font-bold text-stone-700 hover:bg-stone-200 cursor-pointer"
                                      >
                                        +
                                      </button>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => handleRemoveComboItem(entry.id)}
                                      className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer"
                                      title="Remover item do combo"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                </div>

                                {/* Escolha Principal: Usar Complementos dele OU Somente o Item Principal */}
                                <div className="pt-2 border-t border-stone-100 space-y-2">
                                  <span className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider">
                                    Modo de Uso deste Produto no Combo:
                                  </span>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateComboItem(entry.id, (it) => ({
                                          ...it,
                                          usarComplementos: false,
                                        }))
                                      }
                                      className={`p-2 rounded-lg border text-left transition-all cursor-pointer flex items-center justify-between ${
                                        !entry.usarComplementos
                                          ? 'bg-stone-900 text-white border-stone-900 font-bold shadow-2xs'
                                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                                      }`}
                                    >
                                      <div>
                                        <span className="text-xs block">Somente o Item Principal</span>
                                        <span
                                          className={`text-[10px] block ${
                                            !entry.usarComplementos ? 'text-stone-300 font-normal' : 'text-stone-500'
                                          }`}
                                        >
                                          Não pergunta complementos deste item
                                        </span>
                                      </div>
                                      {!entry.usarComplementos && <Check size={14} className="shrink-0" />}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateComboItem(entry.id, (it) => ({
                                          ...it,
                                          usarComplementos: true,
                                          gruposComplementosAtivosIds:
                                            it.gruposComplementosAtivosIds && it.gruposComplementosAtivosIds.length > 0
                                              ? it.gruposComplementosAtivosIds
                                              : linkedProd.gruposComplementosIds || [],
                                        }))
                                      }
                                      className={`p-2 rounded-lg border text-left transition-all cursor-pointer flex items-center justify-between ${
                                        entry.usarComplementos
                                          ? 'bg-purple-700 text-white border-purple-800 font-bold shadow-2xs'
                                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                                      }`}
                                    >
                                      <div>
                                        <span className="text-xs block">Usar Complementos Dele</span>
                                        <span
                                          className={`text-[10px] block ${
                                            entry.usarComplementos ? 'text-purple-200 font-normal' : 'text-stone-500'
                                          }`}
                                        >
                                          {hasProdComplements
                                            ? `Exibe os complementos (${prodComplGroups.length} ${prodComplGroups.length === 1 ? 'grupo' : 'grupos'})`
                                            : 'Este item não possui complementos cadastrados'}
                                        </span>
                                      </div>
                                      {entry.usarComplementos && <Check size={14} className="shrink-0" />}
                                    </button>
                                  </div>

                                  {/* Se usarComplementos estiver ativo e o produto tiver grupos, permite escolher quais grupos exibir */}
                                  {entry.usarComplementos && hasProdComplements && (
                                    <div className="p-2.5 bg-purple-50/70 rounded-lg border border-purple-200 space-y-1.5">
                                      <span className="block text-[10px] font-bold text-purple-950 uppercase">
                                        Grupos de Complementos de "{linkedProd.nome}" ativos neste Combo:
                                      </span>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                        {prodComplGroups.map((grp) => {
                                          const activeIds =
                                            entry.gruposComplementosAtivosIds ?? linkedProd.gruposComplementosIds ?? [];
                                          const isGrpChecked = activeIds.includes(grp.id);
                                          return (
                                            <label
                                              key={grp.id}
                                              className="flex items-center gap-1.5 text-[11px] font-medium text-stone-800 bg-white px-2 py-1 rounded border border-purple-200 cursor-pointer"
                                            >
                                              <input
                                                type="checkbox"
                                                checked={isGrpChecked}
                                                onChange={() => {
                                                  const nextIds = isGrpChecked
                                                    ? activeIds.filter((id) => id !== grp.id)
                                                    : [...activeIds, grp.id];
                                                  handleUpdateComboItem(entry.id, (it) => ({
                                                    ...it,
                                                    gruposComplementosAtivosIds: nextIds,
                                                  }));
                                                }}
                                                className="rounded border-stone-300 text-purple-700 focus:ring-purple-700 h-3.5 w-3.5"
                                              />
                                              <span className="truncate">{grp.nome}</span>
                                              <span className="text-[9px] text-stone-500 ml-auto shrink-0">
                                                {grp.obrigatorio ? '(Obrig.)' : '(Opc.)'}
                                              </span>
                                            </label>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}

                                  {/* Opção de permitir remover ingredientes padrão do item */}
                                  {hasDefaultIngs && (
                                    <label className="flex items-center gap-2 text-[11px] font-medium text-stone-700 pt-1 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={entry.permitirRemoverIngredientes !== false}
                                        onChange={(e) =>
                                          handleUpdateComboItem(entry.id, (it) => ({
                                            ...it,
                                            permitirRemoverIngredientes: e.target.checked,
                                          }))
                                        }
                                        className="rounded border-stone-300 text-purple-700 focus:ring-purple-700 h-3.5 w-3.5"
                                      />
                                      <span>
                                        Permitir que o cliente remova ingredientes padrão de{' '}
                                        <strong>{linkedProd.nome}</strong>
                                      </span>
                                    </label>
                                  )}
                                </div>
                              </div>
                            );
                          })}

                          {/* Resumo de Preços dos Itens Somados vs Preço do Combo */}
                          {(() => {
                            const sumBalcao = comboItens.reduce((acc, ci) => {
                              const p = products.find((x) => x.id === ci.produtoId);
                              return acc + (p ? getProductChannelPrice(p, 'balcao') * (ci.quantidade || 1) : 0);
                            }, 0);
                            const sumDelivery = comboItens.reduce((acc, ci) => {
                              const p = products.find((x) => x.id === ci.produtoId);
                              return acc + (p ? getProductChannelPrice(p, 'delivery') * (ci.quantidade || 1) : 0);
                            }, 0);

                            return (
                              <div className="p-3 bg-purple-100/80 border border-purple-300 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-purple-950">
                                <div>
                                  <span className="font-bold block">
                                    💡 Soma avulsa dos itens: Balcão R$ {sumBalcao.toFixed(2).replace('.', ',')} | Delivery R$ {sumDelivery.toFixed(2).replace('.', ',')}
                                  </span>
                                  <span className="text-[10px] text-purple-800 block">
                                    Você pode usar a soma total ou definir um preço promocional nos campos de preço acima.
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPreco(sumBalcao.toFixed(2));
                                      setPrecoDelivery(sumDelivery.toFixed(2));
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-purple-50 text-purple-900 border border-purple-300 font-bold text-[11px] cursor-pointer shadow-2xs"
                                  >
                                    Usar Soma Total
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPreco((sumBalcao * 0.9).toFixed(2));
                                      setPrecoDelivery((sumDelivery * 0.9).toFixed(2));
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold text-[11px] cursor-pointer shadow-2xs"
                                  >
                                    Aplicar -10% Desc.
                                  </button>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Opção Pizza Meio a Meio (2 Sabores) */}
              <div className="p-3.5 bg-amber-50/60 border border-amber-200/80 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-base">🍕</span>
                    <div>
                      <span className="text-xs font-bold text-stone-900 block">
                        Permitir Pizza Meio a Meio (2 Sabores)
                      </span>
                      <span className="text-[11px] text-stone-500 block leading-tight">
                        Habilita a escolha de duas metades no Totem, Delivery e PDV
                      </span>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={permiteMeiaMeia}
                      onChange={(e) => setPermiteMeiaMeia(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                  </label>
                </div>

                {permiteMeiaMeia && (
                  <div className="pt-2 border-t border-amber-200/60">
                    <label className="block text-[11px] font-semibold text-stone-700 uppercase tracking-wider mb-1">
                      Categoria dos Sabores da 2ª Metade
                    </label>
                    <select
                      value={categoriaMeiaMeiaId}
                      onChange={(e) => setCategoriaMeiaMeiaId(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-amber-300 text-xs font-medium text-stone-900 bg-white focus:outline-hidden focus:border-amber-600"
                    >
                      <option value="">Mesma categoria deste produto ({categories.find((c) => c.id === categoriaId)?.nome || 'Padrão'})</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-amber-900 mt-1">
                      Ao selecionar "Meio a Meio", o cliente poderá escolher este produto como 1ª metade e combinar com outro sabor desta categoria.
                    </p>
                  </div>
                )}
              </div>

              {/* Opção Produto Passível de Esquecimento (Alerta Delivery / Comanda) */}
              <div className="p-4 bg-stone-900 text-white rounded-xl border border-stone-800 space-y-3 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">⚠️</span>
                    <div>
                      <span className="text-xs font-bold text-white block">
                        Produto Passível de Esquecimento (Alerta na Comanda)
                      </span>
                      <span className="text-[11px] text-stone-300 block leading-tight">
                        Ex: refrigerantes, talheres, molhos, sobremesas. Imprime ícone P&B ao lado do número do pedido.
                      </span>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={alertaEsquecimento}
                      onChange={(e) => setAlertaEsquecimento(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-stone-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-400 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                  </label>
                </div>

                {alertaEsquecimento && (
                  <div className="pt-3 border-t border-stone-800 space-y-2">
                    <label className="block text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                      Selecione o Ícone Preto & Branco para Impressão na Comanda:
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {ALERT_ICON_OPTIONS.map((opt) => {
                        const isSelected = iconeEsquecimento === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setIconeEsquecimento(opt.id)}
                            className={`p-2.5 rounded-lg border text-left flex flex-col justify-between transition-all ${
                              isSelected
                                ? 'bg-amber-500/20 border-amber-400 text-white ring-2 ring-amber-400/50'
                                : 'bg-stone-800/80 border-stone-700 text-stone-300 hover:bg-stone-800'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 mb-1.5">
                              <div className="w-8 h-8 rounded-md bg-white flex items-center justify-center p-1 border border-stone-300">
                                <div
                                  className="w-6 h-6 flex items-center justify-center"
                                  dangerouslySetInnerHTML={{ __html: opt.thermalSvg(24) }}
                                />
                              </div>
                              <span className="text-sm">{opt.emoji}</span>
                            </div>
                            <div>
                              <p className="text-xs font-bold text-white line-clamp-1">{opt.shortLabel}</p>
                              <p className="text-[10px] text-stone-400 line-clamp-1">{opt.label}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[10px] text-stone-400 italic pt-1">
                      ℹ️ O número do pedido será deslocado para a esquerda na comanda térmica, exibindo este ícone em tamanho médio ao lado para alertar o atendente e o entregador.
                    </p>
                  </div>
                )}
              </div>

              {/* Switches */}
              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-3">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ativo}
                      onChange={(e) => setAtivo(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-stone-900"></div>
                  </label>
                  <span className="text-xs font-semibold text-stone-800">Produto Ativo</span>
                </div>

                <div className="flex items-center gap-3">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={destaque}
                      onChange={(e) => setDestaque(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#D94B2B]"></div>
                  </label>
                  <span className="text-xs font-semibold text-stone-800">Destaque</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-5 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#D94B2B] text-white font-semibold text-xs hover:bg-[#B83214] transition-colors shadow-2xs uppercase tracking-wider"
                >
                  Salvar Produto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ----------------- MODAL NOVO / EDITAR CATEGORIA ----------------- */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-60">
          <div className="bg-[#FDFCFB] rounded-2xl max-w-md w-full p-6 shadow-xl border border-stone-200 relative">
            <button
              onClick={() => setIsCategoryModalOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 p-1 rounded-lg"
            >
              <X size={18} />
            </button>

            <h2 className="text-xl font-serif font-bold text-stone-900 mb-5">
              {editingCategory ? 'Editar Categoria' : 'Nova Categoria'}
            </h2>

            <form onSubmit={handleSaveCategory} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Nome da Categoria
                </label>
                <input
                  type="text"
                  required
                  value={catNome}
                  onChange={(e) => setCatNome(e.target.value)}
                  placeholder="Ex: Lanches, Bebidas, Porções..."
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Ordem de Exibição
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={catDisplayOrder}
                  onChange={(e) => setCatDisplayOrder(parseInt(e.target.value) || 1)}
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                />
              </div>

              {/* Image Input for Category */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                    Imagem de Capa
                  </label>
                  {catImagem ? (
                    <button
                      type="button"
                      onClick={() => setCatImagem('')}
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
                  {catImagem ? (
                    <div className="relative shrink-0 group">
                      <img
                        src={catImagem}
                        alt="Preview Categoria"
                        className="w-14 h-14 rounded-xl object-cover border border-stone-200 shadow-2xs"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src =
                            'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&auto=format&fit=crop&q=80';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setCatImagem('')}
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
                        onChange={handleImageFileCategory}
                        className="text-xs text-stone-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-md file:border-0 file:text-[11px] file:font-semibold file:bg-white file:text-stone-700 file:border file:border-stone-200 hover:file:bg-stone-100 cursor-pointer"
                      />
                      {catImagem && (
                        <button
                          type="button"
                          onClick={() => setCatImagem('')}
                          className="px-2.5 py-1 text-[11px] font-semibold text-stone-600 hover:text-red-600 bg-white hover:bg-red-50 border border-stone-200 rounded-md transition-colors shrink-0 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 size={12} /> Limpar
                        </button>
                      )}
                    </div>
                    <input
                      type="url"
                      value={catImagem}
                      onChange={(e) => setCatImagem(e.target.value)}
                      placeholder="Ou cole a URL da imagem (opcional)..."
                      className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-xs text-stone-900 bg-white focus:outline-hidden focus:border-[#D94B2B]"
                    />
                  </div>
                </div>
              </div>

              {/* Active Toggle */}
              <div className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200">
                <div>
                  <span className="text-xs font-bold text-stone-800 block">Categoria Ativa</span>
                  <span className="text-[11px] text-stone-500 block">
                    Quando pausada, fica oculta no Totem, Delivery e PDV
                  </span>
                </div>
                <ToggleSwitch
                  size="md"
                  checked={catAtiva}
                  onChange={() => setCatAtiva(!catAtiva)}
                  labelOn="Ativa"
                  labelOff="Pausada"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#D94B2B] text-white font-semibold text-xs hover:bg-[#B83214] transition-colors shadow-2xs uppercase tracking-wider"
                >
                  Salvar Categoria
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ReorderModal
        isOpen={isReorderModalOpen}
        onClose={() => setIsReorderModalOpen(false)}
        initialTab={activeTab === 'categorias' ? 'categorias' : activeTab === 'complementos' ? 'complementos' : activeTab === 'ingredientes' ? 'ingredientes' : 'produtos'}
      />

      <PauseGroupsModal
        isOpen={isPauseGroupsModalOpen}
        onClose={() => setIsPauseGroupsModalOpen(false)}
      />
    </div>
  );
};

// Reusable Product Card Component
interface ProductCardProps {
  product: Product;
  categoryName: string;
  categoryActive?: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onToggleActive?: () => void;
  onUpdatePrice?: (newPrice: number) => void;
  onUpdateProduct?: (updatedProduct: Product) => void;
  complementGroups?: ComplementGroup[];
  ingredients?: Ingredient[];
  isComplementsExpanded?: boolean;
  onToggleComplements?: () => void;
  onToggleGroup?: (group: ComplementGroup) => void;
  onToggleIngredient?: (ingredient: Ingredient) => void;
}

const ProductCard: React.FC<ProductCardProps> = ({
  product,
  categoryName,
  categoryActive = true,
  onEdit,
  onDelete,
  onToggleActive,
  onUpdatePrice,
  onUpdateProduct,
  complementGroups = [],
  ingredients = [],
  isComplementsExpanded = false,
  onToggleComplements,
  onToggleGroup,
  onToggleIngredient,
}) => {
  const hasComplements =
    product.gruposComplementosIds && product.gruposComplementosIds.length > 0;
  const linkedGroups = (product.gruposComplementosIds || [])
    .map((id) => complementGroups.find((g) => g.id === id))
    .filter(Boolean) as ComplementGroup[];

  const isGloballyActive = product.ativo && categoryActive;

  return (
    <div
      className={`bg-white rounded-xl border ${
        isGloballyActive
          ? 'border-stone-200/90'
          : !categoryActive
          ? 'border-amber-300 bg-amber-50/20 opacity-85'
          : 'border-stone-300 opacity-75 bg-stone-50/50'
      } shadow-2xs overflow-hidden flex flex-col justify-between transition-all hover:shadow-xs relative`}
    >
      <div>
        {/* Image & Badges */}
        <div className="relative h-44 w-full bg-stone-100 overflow-hidden">
          {product.imagem ? (
            <img
              src={product.imagem}
              alt={product.nome}
              className={`w-full h-full object-cover transition-all ${
                !isGloballyActive ? 'grayscale' : ''
              }`}
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-stone-100 to-stone-200/80 flex flex-col items-center justify-center text-stone-400 gap-1">
              <UtensilsCrossed size={32} className="text-stone-300" />
              <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest">Sem foto</span>
            </div>
          )}
          {!categoryActive && (
            <div className="absolute top-3 left-3 bg-stone-900/90 text-amber-300 border border-stone-800 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider shadow-2xs flex items-center gap-1 backdrop-blur-xs">
              <span>⏸️</span>
              <span>Cat. Pausada</span>
            </div>
          )}
          {categoryActive && product.destaque && (
            <div className="absolute top-3 left-3 bg-amber-100 text-amber-900 border border-amber-200/90 px-2.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider shadow-2xs flex items-center gap-1">
              <Star size={11} className="fill-amber-700 text-amber-700" />
              Destaque
            </div>
          )}
          {product.isCombo && (
            <div className="absolute top-11 left-3 bg-purple-700/95 text-white border border-purple-500 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider shadow-2xs flex items-center gap-1 backdrop-blur-xs">
              🍱 Combo ({product.comboItens?.length || 0} {(product.comboItens?.length || 0) === 1 ? 'item' : 'itens'})
            </div>
          )}
          {product.permiteMeiaMeia && (
            <div className="absolute bottom-3 left-3 bg-amber-100/95 text-amber-950 border border-amber-300 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider shadow-2xs flex items-center gap-1 backdrop-blur-xs">
              🍕 ½ a ½ (2 Sabores)
            </div>
          )}
          {product.alertaEsquecimento && (
            <div className="absolute bottom-3 right-3 bg-stone-900/95 text-white border border-stone-800 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider shadow-2xs flex items-center gap-1 backdrop-blur-xs">
              <span>{getAlertIconOption(product.iconeEsquecimento).emoji}</span>
              <span>Alerta: {getAlertIconOption(product.iconeEsquecimento).shortLabel}</span>
            </div>
          )}

          {/* Quick Toggle in Card Image Top-Right */}
          {onToggleActive && (
            <div className="absolute top-3 right-3 bg-white/95 backdrop-blur-xs px-2 py-1 rounded-lg shadow-2xs border border-stone-200">
              <ToggleSwitch
                size="sm"
                checked={product.ativo}
                onChange={onToggleActive}
                labelOn="Ativo"
                labelOff="Pausado"
              />
            </div>
          )}
        </div>

        {/* Content */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <h3
              className={`text-base font-serif font-bold leading-snug ${
                product.ativo ? 'text-stone-900' : 'text-stone-500'
              }`}
            >
              {product.nome}
            </h3>
            {product.codigoPdv && (
              <span
                className="bg-stone-100 text-stone-800 border border-stone-300 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 flex items-center gap-0.5"
                title="Código PDV para Marketplaces (iFood)"
              >
                <Hash size={10} className="text-stone-500" />
                PDV: {product.codigoPdv}
              </span>
            )}
          </div>

          {/* Preços e Ativação por Canal no Card */}
          <div className="p-2.5 bg-stone-50 rounded-xl border border-stone-200/80 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateProduct?.({
                    ...product,
                    ativoBalcao: !(product.ativoBalcao !== false),
                  })
                }
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-all cursor-pointer ${
                  product.ativo && product.ativoBalcao !== false
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-stone-100 text-stone-400 border-stone-200 line-through'
                }`}
                title="Clique para ativar/desativar no Balcão"
              >
                🏪 Balcão
              </button>
              <InlinePriceEdit
                value={getProductChannelPrice(product, 'balcao')}
                title="Editar preço no Balcão"
                className="font-serif font-bold text-stone-900"
                onSave={(newPreco) =>
                  onUpdateProduct
                    ? onUpdateProduct({ ...product, preco: newPreco, precoBalcao: newPreco })
                    : onUpdatePrice?.(newPreco)
                }
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateProduct?.({
                    ...product,
                    ativoDelivery: !(product.ativoDelivery !== false),
                  })
                }
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-all cursor-pointer ${
                  product.ativo && product.ativoDelivery !== false
                    ? 'bg-amber-50 text-amber-900 border-amber-300'
                    : 'bg-stone-100 text-stone-400 border-stone-200 line-through'
                }`}
                title="Clique para ativar/desativar no Delivery"
              >
                🛵 Delivery
              </button>
              <InlinePriceEdit
                value={getProductChannelPrice(product, 'delivery')}
                title="Editar preço no Delivery"
                className="font-serif font-bold text-[#D94B2B]"
                onSave={(newPreco) =>
                  onUpdateProduct?.({ ...product, precoDelivery: newPreco })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateProduct?.({
                    ...product,
                    ativoMarketplace: !(product.ativoMarketplace !== false),
                  })
                }
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-all cursor-pointer ${
                  product.ativo && product.ativoMarketplace !== false
                    ? 'bg-rose-50 text-rose-800 border-rose-300'
                    : 'bg-stone-100 text-stone-400 border-stone-200 line-through'
                }`}
                title="Clique para ativar/desativar no Marketplace (iFood)"
              >
                🛍️ iFood / Mkt
              </button>
              <InlinePriceEdit
                value={getProductChannelPrice(product, 'marketplace')}
                title="Editar preço no Marketplace (iFood)"
                className="font-serif font-bold text-rose-700"
                onSave={(newPreco) =>
                  onUpdateProduct?.({ ...product, precoMarketplace: newPreco })
                }
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold uppercase tracking-wider text-stone-400">
              {categoryName}
            </span>
            {hasComplements && onToggleComplements && (
              <button
                type="button"
                onClick={onToggleComplements}
                className={`px-2 py-0.5 rounded-md font-semibold flex items-center gap-1 text-[11px] border transition-colors cursor-pointer ${
                  isComplementsExpanded
                    ? 'bg-amber-100 text-amber-950 border-amber-300'
                    : 'bg-stone-100 hover:bg-stone-200 text-stone-700 border-stone-200'
                }`}
                title={
                  isComplementsExpanded
                    ? 'Recolher complementos'
                    : 'Ver e gerenciar complementos'
                }
              >
                <Layers size={12} className="text-amber-700" />
                <span>
                  {linkedGroups.length} {linkedGroups.length === 1 ? 'Grupo' : 'Grupos'}
                </span>
                {isComplementsExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
            )}
          </div>

          <p className="text-xs text-stone-600 line-clamp-2 min-h-[32px]">
            {product.descricao || 'Sem descrição'}
          </p>

          {/* Expanded Complements within Card */}
          {hasComplements && isComplementsExpanded && onToggleGroup && onToggleIngredient && (
            <div className="pt-2 border-t border-stone-100">
              <ProductComplementsAccordion
                product={product}
                complementGroups={complementGroups}
                ingredients={ingredients}
                onToggleGroup={onToggleGroup}
                onToggleIngredient={onToggleIngredient}
                onClose={onToggleComplements}
                isCompact={true}
              />
            </div>
          )}
        </div>
      </div>

      {/* Action Footer */}
      <div className="p-3 border-t border-stone-100 flex items-center justify-between gap-2 bg-[#FAF8F5]/60">
        <div className="flex-1 flex items-center gap-2">
          <button
            onClick={onEdit}
            className="flex-1 py-1.5 px-3 rounded-lg border border-stone-200 bg-white text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <Edit2 size={13} />
            Editar
          </button>
          <button
            onClick={onDelete}
            className="p-1.5 text-[#D94B2B] hover:bg-rose-50 rounded-lg border border-rose-200/80 bg-white transition-colors cursor-pointer"
            title="Excluir"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductsView;
