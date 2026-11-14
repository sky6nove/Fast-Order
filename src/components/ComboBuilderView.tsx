import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { Product, ComboChoiceGroup, ComboChoiceOption, ComplementGroup, Ingredient } from '../types';
import {
  PackagePlus,
  Plus,
  Edit2,
  Trash2,
  X,
  Check,
  Search,
  Layers,
  Tag,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  UtensilsCrossed,
  Image as ImageIcon,
  Copy,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  DollarSign,
  FolderSearch,
} from 'lucide-react';
import { ToggleSwitch } from './ToggleSwitch';
import { InlinePriceEdit } from './InlinePriceEdit';

export const ComboBuilderView: React.FC = () => {
  const {
    products,
    categories,
    complementGroups,
    ingredients,
    addProduct,
    updateProduct,
    deleteProduct,
    addIngredient,
  } = useStore();

  // Lista de produtos que são Combos
  const comboProducts = useMemo(() => {
    return products.filter((p) => p.isCombo);
  }, [products]);

  // Lista de produtos normais do cardápio (para escolher nas etapas)
  const regularProducts = useMemo(() => {
    return products.filter((p) => !p.isCombo);
  }, [products]);

  // Lista de complementos/adicionais cadastrados (que pertencem a algum grupo)
  const complementItems = useMemo(() => {
    return ingredients.filter((i) => Boolean(i.grupoId));
  }, [ingredients]);

  // Combo selecionado para gerenciar as etapas (inicia vazio: nenhum aberto por padrão)
  const [selectedComboId, setSelectedComboId] = useState<string>('');

  const activeCombo = useMemo(() => {
    if (!selectedComboId) return null;
    return comboProducts.find((c) => c.id === selectedComboId) || null;
  }, [comboProducts, selectedComboId]);

  // Todas as etapas existentes em todos os combos (para poder copiar de outra etapa)
  const allExistingComboStages = useMemo(() => {
    const list: Array<{ comboId: string; comboNome: string; group: ComboChoiceGroup }> = [];
    for (const c of comboProducts) {
      for (const g of c.comboGrupos || []) {
        list.push({ comboId: c.id, comboNome: c.nome, group: g });
      }
    }
    return list;
  }, [comboProducts]);

  // Modal de Criar / Editar Produto Combo (Cabeçalho do Combo)
  const [isComboModalOpen, setIsComboModalOpen] = useState(false);
  const [editingComboProduct, setEditingComboProduct] = useState<Product | null>(null);
  const [comboNome, setComboNome] = useState('');
  const [comboDescricao, setComboDescricao] = useState('');
  const [comboPreco, setComboPreco] = useState('0.00');
  const [comboPrecoDelivery, setComboPrecoDelivery] = useState('0.00');
  const [comboCategoriaId, setComboCategoriaId] = useState('');
  const [comboImagem, setComboImagem] = useState('');
  const [comboDestaque, setComboDestaque] = useState(false);

  // Modal de Criar / Editar Etapa do Combo
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ComboChoiceGroup | null>(null);
  const [grpNome, setGrpNome] = useState('');
  const [grpDescricao, setGrpDescricao] = useState('');
  const [grpMinimo, setGrpMinimo] = useState(1);
  const [grpMaximo, setGrpMaximo] = useState(1);
  const [grpObrigatorio, setGrpObrigatorio] = useState(true);
  const [grpAtivo, setGrpAtivo] = useState(true);
  const [grpPrecoPadrao, setGrpPrecoPadrao] = useState('0.00');
  const [grpOpcoes, setGrpOpcoes] = useState<ComboChoiceOption[]>([]);

  // Abas e estados dentro do Modal de Etapa
  // Fontes para preencher/adicionar itens na etapa: 'produtos' | 'complementos' | 'novo' | 'copiar_etapa'
  const [modalSourceTab, setModalSourceTab] = useState<'produtos' | 'complementos' | 'novo' | 'copiar_etapa'>('produtos');
  const [modalSearchQuery, setModalSearchQuery] = useState('');
  const [modalCategoryFilter, setModalCategoryFilter] = useState('all');
  const [modalCompGroupFilter, setModalCompGroupFilter] = useState('all');
  const [modalPriceRule, setModalPriceRule] = useState<'gratis' | 'original' | 'fixo'>('gratis');
  const [copyStageSearch, setCopyStageSearch] = useState('');

  // Campos para criar "Complemento / Item Novo no Combo" dentro do modal
  const [newOptNome, setNewOptNome] = useState('');
  const [newOptPreco, setNewOptPreco] = useState('0.00');
  const [newOptDescricao, setNewOptDescricao] = useState('');
  const [newOptImagem, setNewOptImagem] = useState('');
  const [saveNewOptToCatalog, setSaveNewOptToCatalog] = useState(false);
  const [saveNewOptGroupId, setSaveNewOptGroupId] = useState('');

  // Quick Add direto no card da Etapa (Produtos, Complementos ou Novo no Combo)
  const [quickAddGroupId, setQuickAddGroupId] = useState<string | null>(null);
  const [quickAddTab, setQuickAddTab] = useState<'produtos' | 'complementos' | 'novo'>('produtos');
  const [quickAddPrice, setQuickAddPrice] = useState('0,00');
  const [quickAddSearch, setQuickAddSearch] = useState('');
  const [quickNewNome, setQuickNewNome] = useState('');
  const [quickNewPreco, setQuickNewPreco] = useState('0,00');
  const [quickNewDesc, setQuickNewDesc] = useState('');

  // Edição rápida de preço em lote no card da etapa
  const [bulkPriceGroupId, setBulkPriceGroupId] = useState<string | null>(null);
  const [bulkPriceValue, setBulkPriceValue] = useState('0,00');

  // Modal de Simulação / Preview da Montagem
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewStepIndex, setPreviewStepIndex] = useState(0);
  const [previewSearch, setPreviewSearch] = useState('');
  const [previewSelections, setPreviewSelections] = useState<Record<string, Record<string, number>>>({});

  // Abrir modal para Novo Combo ou Editar Combo
  const handleOpenComboModal = (combo?: Product) => {
    if (combo) {
      setEditingComboProduct(combo);
      setComboNome(combo.nome);
      setComboDescricao(combo.descricao);
      setComboPreco(combo.preco.toFixed(2));
      setComboPrecoDelivery((combo.precoDelivery ?? combo.preco).toFixed(2));
      setComboCategoriaId(combo.categoriaId || categories[0]?.id || '');
      setComboImagem(combo.imagem);
      setComboDestaque(combo.destaque);
    } else {
      setEditingComboProduct(null);
      setComboNome('');
      setComboDescricao('');
      setComboPreco('49.90');
      setComboPrecoDelivery('49.90');
      setComboCategoriaId(categories[0]?.id || '');
      setComboImagem('https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?auto=format&fit=crop&w=600&q=80');
      setComboDestaque(false);
    }
    setIsComboModalOpen(true);
  };

  const handleSaveComboProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPreco = parseFloat(comboPreco.replace(',', '.')) || 0;
    const parsedDelivery = parseFloat(comboPrecoDelivery.replace(',', '.')) || parsedPreco;

    if (editingComboProduct) {
      updateProduct({
        ...editingComboProduct,
        nome: comboNome.trim(),
        descricao: comboDescricao.trim(),
        preco: parsedPreco,
        precoBalcao: parsedPreco,
        precoDelivery: parsedDelivery,
        categoriaId: comboCategoriaId || categories[0]?.id || '',
        imagem: comboImagem,
        destaque: comboDestaque,
        isCombo: true,
      });
    } else {
      const newId = `combo-${Date.now()}`;
      // Criar novo produto combo SEM etapas pré-definidas por padrão
      const newProduct: Product = {
        id: newId,
        nome: comboNome.trim(),
        descricao: comboDescricao.trim() || 'Monte seu combo escolhendo seus itens favoritos!',
        preco: parsedPreco,
        precoBalcao: parsedPreco,
        precoDelivery: parsedDelivery,
        precoMarketplace: parsedDelivery,
        imagem: comboImagem || 'https://images.unsplash.com/photo-1594212699903-ec8a3eca50f5?auto=format&fit=crop&w=600&q=80',
        categoriaId: comboCategoriaId || categories[0]?.id || '',
        ingredientesPadraoIds: [],
        gruposComplementosIds: [],
        tempoPreparo: 25,
        ativo: true,
        ativoBalcao: true,
        ativoDelivery: true,
        ativoMarketplace: true,
        destaque: comboDestaque,
        isCombo: true,
        comboItens: [],
        comboGrupos: [],
      };
      addProduct(newProduct);
    }
    setIsComboModalOpen(false);
  };

  // Funções para manipular as etapas (ComboChoiceGroup) do activeCombo
  const saveComboGroups = (newGroups: ComboChoiceGroup[]) => {
    if (!activeCombo) return;
    updateProduct({
      ...activeCombo,
      comboGrupos: newGroups,
    });
  };

  const handleOpenGroupModal = (
    group?: ComboChoiceGroup,
    initialTab: 'produtos' | 'complementos' | 'novo' | 'copiar_etapa' = 'produtos'
  ) => {
    setModalSearchQuery('');
    setModalCategoryFilter('all');
    setModalCompGroupFilter('all');
    setCopyStageSearch('');
    setModalSourceTab(initialTab);
    setNewOptNome('');
    setNewOptPreco('0.00');
    setNewOptDescricao('');
    setNewOptImagem('');
    setSaveNewOptToCatalog(false);
    setSaveNewOptGroupId(complementGroups[0]?.id || '');

    if (group) {
      setEditingGroup(group);
      setGrpNome(group.nome);
      setGrpDescricao(group.descricao || '');
      setGrpMinimo(group.minimo);
      setGrpMaximo(group.maximo);
      setGrpObrigatorio(group.obrigatorio);
      setGrpAtivo(group.ativo);
      setGrpPrecoPadrao((group.precoEtapaPadrao ?? 0).toFixed(2));
      setGrpOpcoes([...group.opcoes]);
    } else {
      setEditingGroup(null);
      setGrpNome('');
      setGrpDescricao('');
      setGrpMinimo(1);
      setGrpMaximo(1);
      setGrpObrigatorio(true);
      setGrpAtivo(true);
      setGrpPrecoPadrao('0.00');
      setGrpOpcoes([]);
    }
    setIsGroupModalOpen(true);
  };

  // Copiar dados de outra etapa existente para o modal atual
  const handleCopyFromExistingStage = (sourceGroup: ComboChoiceGroup) => {
    setGrpNome(sourceGroup.nome);
    setGrpDescricao(sourceGroup.descricao || '');
    setGrpMinimo(sourceGroup.minimo);
    setGrpMaximo(sourceGroup.maximo);
    setGrpObrigatorio(sourceGroup.obrigatorio);
    setGrpAtivo(sourceGroup.ativo);
    if (sourceGroup.precoEtapaPadrao !== undefined) {
      setGrpPrecoPadrao(sourceGroup.precoEtapaPadrao.toFixed(2));
    }
    const clonedOptions: ComboChoiceOption[] = (sourceGroup.opcoes || []).map((opt) => ({
      ...opt,
      id: `copt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    }));
    setGrpOpcoes(clonedOptions);
    setModalSourceTab('produtos');
  };

  // Importar um "Grupo de Complementos & Adicionais" inteiro como Etapa (ou apenas adicionar seus itens)
  const handleImportComplementGroup = (
    compGroup: ComplementGroup,
    mode: 'full_stage' | 'only_items'
  ) => {
    const groupIngs = complementItems.filter((i) => i.grupoId === compGroup.id);
    const fixedStageVal = parseFloat(grpPrecoPadrao.replace(',', '.')) || 0;

    if (mode === 'full_stage') {
      setGrpNome(compGroup.nome);
      setGrpDescricao(compGroup.descricao || '');
      setGrpMinimo(compGroup.minimo);
      setGrpMaximo(compGroup.maximo);
      setGrpObrigatorio(compGroup.obrigatorio);
      setGrpAtivo(compGroup.ativo);
    }

    const mappedOptions: ComboChoiceOption[] = groupIngs.map((ing) => {
      const price =
        modalPriceRule === 'original'
          ? ing.precoAdicional || 0
          : modalPriceRule === 'fixo'
          ? fixedStageVal
          : ing.precoAdicional || 0; // Para grupos de complementos, manter o preço adicional por padrão a menos que zerado
      return {
        id: `copt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        produtoId: ing.id,
        nome: ing.nome,
        descricao: `Complemento do grupo "${compGroup.nome}"`,
        precoAdicional: modalPriceRule === 'gratis' ? 0 : price,
        ativo: ing.ativo,
        origemTipo: 'complemento',
        grupoComplementoId: compGroup.id,
      };
    });

    if (mode === 'full_stage') {
      setGrpOpcoes(mappedOptions);
    } else {
      setGrpOpcoes((prev) => {
        const existingIds = new Set(prev.map((o) => o.produtoId));
        const toAdd = mappedOptions.filter((m) => !existingIds.has(m.produtoId));
        return [...prev, ...toAdd];
      });
    }
  };

  const handleDuplicateGroup = (group: ComboChoiceGroup) => {
    if (!activeCombo) return;
    const currentGroups = activeCombo.comboGrupos || [];
    const duplicated: ComboChoiceGroup = {
      ...group,
      id: `cgrp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      nome: `${group.nome} (Cópia)`,
      opcoes: group.opcoes.map((opt) => ({
        ...opt,
        id: `copt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      })),
    };
    saveComboGroups([...currentGroups, duplicated]);
  };

  const handleMoveGroup = (index: number, direction: 'up' | 'down') => {
    if (!activeCombo) return;
    const groups = [...(activeCombo.comboGrupos || [])];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= groups.length) return;
    const temp = groups[index];
    groups[index] = groups[targetIdx];
    groups[targetIdx] = temp;
    saveComboGroups(groups);
  };

  const handleDeleteGroup = (groupId: string) => {
    if (!activeCombo) return;
    const currentGroups = activeCombo.comboGrupos || [];
    saveComboGroups(currentGroups.filter((g) => g.id !== groupId));
  };

  const handleToggleGroupActive = (group: ComboChoiceGroup) => {
    if (!activeCombo) return;
    const currentGroups = activeCombo.comboGrupos || [];
    saveComboGroups(
      currentGroups.map((g) => (g.id === group.id ? { ...g, ativo: !g.ativo } : g))
    );
  };

  // Calcular preço inicial ao adicionar produto ou complemento no modal conforme regra escolhida
  const getInitialPriceForModalItem = (originalPrice: number) => {
    if (modalPriceRule === 'original') return originalPrice;
    if (modalPriceRule === 'fixo') return parseFloat(grpPrecoPadrao.replace(',', '.')) || 0;
    return 0;
  };

  // Adicionar/Remover produto dentro do Modal de Etapa
  const handleToggleProductInModal = (prod: Product) => {
    const exists = grpOpcoes.find((o) => o.produtoId === prod.id);
    if (exists) {
      setGrpOpcoes((prev) => prev.filter((o) => o.produtoId !== prod.id));
    } else {
      const newOpt: ComboChoiceOption = {
        id: `copt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        produtoId: prod.id,
        nome: prod.nome,
        descricao: prod.descricao,
        imagem: prod.imagem,
        precoAdicional: getInitialPriceForModalItem(prod.preco),
        ativo: true,
        origemTipo: 'produto',
      };
      setGrpOpcoes((prev) => [...prev, newOpt]);
    }
  };

  // Adicionar/Remover um complemento individual dentro do Modal de Etapa
  const handleToggleComplementInModal = (ing: Ingredient, groupName?: string) => {
    const exists = grpOpcoes.find((o) => o.produtoId === ing.id);
    if (exists) {
      setGrpOpcoes((prev) => prev.filter((o) => o.produtoId !== ing.id));
    } else {
      const defaultPrice =
        modalPriceRule === 'gratis'
          ? 0
          : modalPriceRule === 'fixo'
          ? parseFloat(grpPrecoPadrao.replace(',', '.')) || 0
          : ing.precoAdicional || 0;
      const newOpt: ComboChoiceOption = {
        id: `copt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        produtoId: ing.id,
        nome: ing.nome,
        descricao: groupName ? `Complemento (${groupName})` : undefined,
        precoAdicional: defaultPrice,
        ativo: ing.ativo,
        origemTipo: 'complemento',
        grupoComplementoId: ing.grupoId,
      };
      setGrpOpcoes((prev) => [...prev, newOpt]);
    }
  };

  // Criar um Complemento / Item Novo diretamente na Etapa do Combo (no modal)
  const handleAddNewCustomOptionInModal = () => {
    if (!newOptNome.trim()) return;
    const parsedPrice = parseFloat(newOptPreco.replace(',', '.')) || 0;
    const customId = `combo-custom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

    if (saveNewOptToCatalog && saveNewOptGroupId) {
      addIngredient({
        nome: newOptNome.trim(),
        removivel: false,
        ativo: true,
        grupoId: saveNewOptGroupId,
        precoAdicional: parsedPrice,
      });
    }

    const newOpt: ComboChoiceOption = {
      id: `copt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      produtoId: customId,
      nome: newOptNome.trim(),
      descricao: newOptDescricao.trim() || undefined,
      imagem: newOptImagem.trim() || undefined,
      precoAdicional: parsedPrice,
      ativo: true,
      origemTipo: 'novo',
    };

    setGrpOpcoes((prev) => [...prev, newOpt]);
    setNewOptNome('');
    setNewOptPreco(grpPrecoPadrao || '0.00');
    setNewOptDescricao('');
    setNewOptImagem('');
  };

  // Aplicar preço em todos os itens já selecionados no modal da etapa
  const handleApplyStagePriceToAllInModal = (mode: 'padrao' | 'gratis' | 'original') => {
    const fixedVal = parseFloat(grpPrecoPadrao.replace(',', '.')) || 0;
    setGrpOpcoes((prev) =>
      prev.map((opt) => {
        if (mode === 'gratis') {
          return { ...opt, precoAdicional: 0 };
        }
        if (mode === 'padrao') {
          return { ...opt, precoAdicional: fixedVal };
        }
        // mode === 'original': busca no cardápio de produtos ou nos complementos
        const foundProd = products.find((p) => p.id === opt.produtoId);
        if (foundProd) return { ...opt, precoAdicional: foundProd.preco };
        const foundIng = ingredients.find((i) => i.id === opt.produtoId);
        if (foundIng) return { ...opt, precoAdicional: foundIng.precoAdicional || 0 };
        return opt;
      })
    );
  };

  const handleSaveGroupModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCombo || !grpNome.trim()) return;

    const currentGroups = activeCombo.comboGrupos || [];
    const parsedStagePrice = parseFloat(grpPrecoPadrao.replace(',', '.')) || 0;
    const groupData: ComboChoiceGroup = {
      id: editingGroup ? editingGroup.id : `cgrp-${Date.now()}`,
      nome: grpNome.trim(),
      descricao: grpDescricao.trim() || undefined,
      minimo: grpObrigatorio ? Math.max(1, grpMinimo) : Math.max(0, grpMinimo),
      maximo: Math.max(1, grpMaximo),
      obrigatorio: grpObrigatorio,
      ativo: grpAtivo,
      precoEtapaPadrao: parsedStagePrice,
      opcoes: grpOpcoes,
    };

    if (editingGroup) {
      saveComboGroups(currentGroups.map((g) => (g.id === editingGroup.id ? groupData : g)));
    } else {
      saveComboGroups([...currentGroups, groupData]);
    }

    setIsGroupModalOpen(false);
  };

  // Edições rápidas direto no Card da Etapa (Produtos, Complementos ou Novo no Combo)
  const handleQuickAddOption = (groupId: string, prod: Product) => {
    if (!activeCombo) return;
    const parsedPrice = parseFloat(quickAddPrice.replace(',', '.')) || 0;
    const newOpt: ComboChoiceOption = {
      id: `copt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      produtoId: prod.id,
      nome: prod.nome,
      descricao: prod.descricao,
      imagem: prod.imagem,
      precoAdicional: parsedPrice,
      ativo: true,
      origemTipo: 'produto',
    };

    const currentGroups = activeCombo.comboGrupos || [];
    saveComboGroups(
      currentGroups.map((g) =>
        g.id === groupId ? { ...g, opcoes: [...g.opcoes, newOpt] } : g
      )
    );
  };

  const handleQuickAddComplementOption = (groupId: string, ing: Ingredient, groupName?: string) => {
    if (!activeCombo) return;
    const customQuickPrice = quickAddPrice.trim() !== '' && quickAddPrice !== '0,00' && quickAddPrice !== '0.00'
      ? parseFloat(quickAddPrice.replace(',', '.')) || 0
      : ing.precoAdicional || 0;

    const newOpt: ComboChoiceOption = {
      id: `copt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      produtoId: ing.id,
      nome: ing.nome,
      descricao: groupName ? `Complemento (${groupName})` : undefined,
      precoAdicional: customQuickPrice,
      ativo: ing.ativo,
      origemTipo: 'complemento',
      grupoComplementoId: ing.grupoId,
    };

    const currentGroups = activeCombo.comboGrupos || [];
    saveComboGroups(
      currentGroups.map((g) =>
        g.id === groupId ? { ...g, opcoes: [...g.opcoes, newOpt] } : g
      )
    );
  };

  const handleQuickAddEntireComplementGroup = (groupId: string, compGrp: ComplementGroup, keepPrices: boolean) => {
    if (!activeCombo) return;
    const groupIngs = complementItems.filter((i) => i.grupoId === compGrp.id);
    if (groupIngs.length === 0) return;

    const newOpts: ComboChoiceOption[] = groupIngs.map((ing) => ({
      id: `copt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      produtoId: ing.id,
      nome: ing.nome,
      descricao: `Complemento (${compGrp.nome})`,
      precoAdicional: keepPrices ? ing.precoAdicional || 0 : 0,
      ativo: ing.ativo,
      origemTipo: 'complemento',
      grupoComplementoId: compGrp.id,
    }));

    const currentGroups = activeCombo.comboGrupos || [];
    saveComboGroups(
      currentGroups.map((g) =>
        g.id === groupId ? { ...g, opcoes: [...g.opcoes, ...newOpts] } : g
      )
    );
  };

  const handleQuickCreateNewComboOption = (groupId: string) => {
    if (!activeCombo || !quickNewNome.trim()) return;
    const parsedPrice = parseFloat(quickNewPreco.replace(',', '.')) || 0;
    const newOpt: ComboChoiceOption = {
      id: `copt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      produtoId: `combo-custom-${Date.now()}`,
      nome: quickNewNome.trim(),
      descricao: quickNewDesc.trim() || undefined,
      precoAdicional: parsedPrice,
      ativo: true,
      origemTipo: 'novo',
    };

    const currentGroups = activeCombo.comboGrupos || [];
    saveComboGroups(
      currentGroups.map((g) =>
        g.id === groupId ? { ...g, opcoes: [...g.opcoes, newOpt] } : g
      )
    );
    setQuickNewNome('');
    setQuickNewPreco('0,00');
    setQuickNewDesc('');
  };

  // Aplicar preço em lote direto no card da etapa
  const handleApplyBulkPriceOnCard = (groupId: string, mode: 'fixed' | 'zero' | 'original') => {
    if (!activeCombo) return;
    const val = parseFloat(bulkPriceValue.replace(',', '.')) || 0;
    const currentGroups = activeCombo.comboGrupos || [];
    saveComboGroups(
      currentGroups.map((g) => {
        if (g.id !== groupId) return g;
        return {
          ...g,
          precoEtapaPadrao: mode === 'fixed' ? val : mode === 'zero' ? 0 : g.precoEtapaPadrao,
          opcoes: g.opcoes.map((opt) => {
            if (mode === 'zero') return { ...opt, precoAdicional: 0 };
            if (mode === 'fixed') return { ...opt, precoAdicional: val };
            const p = products.find((pr) => pr.id === opt.produtoId);
            if (p) return { ...opt, precoAdicional: p.preco };
            const ing = ingredients.find((i) => i.id === opt.produtoId);
            if (ing) return { ...opt, precoAdicional: ing.precoAdicional || 0 };
            return opt;
          }),
        };
      })
    );
    setBulkPriceGroupId(null);
  };

  const handleUpdateOptionInline = (
    groupId: string,
    optionId: string,
    changes: Partial<ComboChoiceOption>
  ) => {
    if (!activeCombo) return;
    const currentGroups = activeCombo.comboGrupos || [];
    saveComboGroups(
      currentGroups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              opcoes: g.opcoes.map((opt) =>
                opt.id === optionId ? { ...opt, ...changes } : opt
              ),
            }
          : g
      )
    );
  };

  const handleDeleteOptionInline = (groupId: string, optionId: string) => {
    if (!activeCombo) return;
    const currentGroups = activeCombo.comboGrupos || [];
    saveComboGroups(
      currentGroups.map((g) =>
        g.id === groupId
          ? { ...g, opcoes: g.opcoes.filter((opt) => opt.id !== optionId) }
          : g
      )
    );
  };

  // Produtos filtrados para o Modal
  const filteredModalProducts = useMemo(() => {
    return regularProducts.filter((p) => {
      const matchesCat = modalCategoryFilter === 'all' || p.categoriaId === modalCategoryFilter;
      const matchesSearch =
        !modalSearchQuery.trim() ||
        p.nome.toLowerCase().includes(modalSearchQuery.toLowerCase()) ||
        p.descricao.toLowerCase().includes(modalSearchQuery.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [regularProducts, modalCategoryFilter, modalSearchQuery]);

  // Grupos de Complementos filtrados para o Modal
  const filteredModalComplementGroups = useMemo(() => {
    return complementGroups.filter((grp) => {
      if (modalCompGroupFilter !== 'all' && grp.id !== modalCompGroupFilter) return false;
      if (!modalSearchQuery.trim()) return true;
      const q = modalSearchQuery.toLowerCase();
      const groupIngs = complementItems.filter((i) => i.grupoId === grp.id);
      return (
        grp.nome.toLowerCase().includes(q) ||
        (grp.descricao || '').toLowerCase().includes(q) ||
        groupIngs.some((i) => i.nome.toLowerCase().includes(q))
      );
    });
  }, [complementGroups, complementItems, modalCompGroupFilter, modalSearchQuery]);

  // Funções da Simulação / Preview Passo a Passo
  const activePreviewGroups = useMemo(() => {
    return (activeCombo?.comboGrupos || []).filter((g) => g.ativo && g.opcoes.some((o) => o.ativo));
  }, [activeCombo]);

  const currentPreviewGroup = activePreviewGroups[previewStepIndex] || null;

  const getStepSelectedTotal = (groupId: string): number => {
    const map = (previewSelections[groupId] || {}) as Record<string, number>;
    return Object.values(map).reduce((sum: number, qty: any): number => sum + Number(qty || 0), 0);
  };

  const handleChangePreviewQty = (group: ComboChoiceGroup, option: ComboChoiceOption, delta: number) => {
    setPreviewSelections((prev) => {
      const groupMap = { ...((prev[group.id] || {}) as Record<string, number>) };
      const currentQty = Number(groupMap[option.id] || 0);
      const totalInGroup: number = Object.values(groupMap).reduce((a: number, b: any): number => a + Number(b || 0), 0);

      if (delta > 0) {
        if (group.maximo === 1 && totalInGroup >= 1) {
          // Se máximo é 1, troca a seleção automaticamente para facilitar
          return {
            ...prev,
            [group.id]: { [option.id]: 1 },
          };
        }
        if (totalInGroup >= group.maximo) return prev;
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

  const previewAdditionalTotal = useMemo(() => {
    let extra = 0;
    for (const grp of activePreviewGroups) {
      const map = previewSelections[grp.id] || {};
      for (const opt of grp.opcoes) {
        const qty = map[opt.id] || 0;
        if (qty > 0) {
          extra += (opt.precoAdicional || 0) * qty;
        }
      }
    }
    return extra;
  }, [activePreviewGroups, previewSelections]);

  return (
    <div className="space-y-6">
      {/* CABEÇALHO DA PÁGINA DEDICADA MONTAR COMBO */}
      <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#D94B2B]/10 border border-[#D94B2B]/20 flex items-center justify-center text-[#D94B2B] shrink-0">
            <PackagePlus size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-serif font-bold text-stone-900">
                Montar Combo (Estilo Complementos por Etapas)
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-200">
                Passo a Passo Interativo
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-1 max-w-2xl">
              Crie combos onde o cliente avança por etapas (ex: <strong>1º Escolha o Lanche</strong>, <strong>2º Escolha a Bebida</strong>, <strong>3º Escolha o Acompanhamento</strong>), definindo a quantidade máxima permitida, se é obrigatório ou opcional e os produtos disponíveis em cada etapa.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {activeCombo && (
            <button
              type="button"
              onClick={() => {
                setPreviewStepIndex(0);
                setPreviewSearch('');
                setPreviewSelections({});
                setIsPreviewOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-stone-800 font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Eye size={15} className="text-[#D94B2B]" />
              Simular Tela do Cliente
            </button>
          )}
          <button
            type="button"
            onClick={() => handleOpenComboModal()}
            className="px-4 py-2 bg-[#D94B2B] text-white font-bold text-xs rounded-xl hover:bg-[#B83214] transition-colors flex items-center gap-1.5 shadow-2xs uppercase tracking-wider cursor-pointer"
          >
            <Plus size={16} />
            Novo Produto Combo
          </button>
        </div>
      </div>

      {/* BARRA DE SELEÇÃO DO COMBO ATIVO */}
      {comboProducts.length > 0 ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
              Clique em um Combo para Mostrar ou Ocultar suas Etapas ({comboProducts.length}):
            </span>
            {activeCombo && (
              <button
                type="button"
                onClick={() => setSelectedComboId('')}
                className="text-xs font-bold text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 px-3 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
              >
                <ChevronUp size={14} />
                Ocultar Etapas Abertas
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {comboProducts.map((combo) => {
              const isSelected = activeCombo?.id === combo.id;
              const etapasCount = (combo.comboGrupos || []).length;
              const totalOpcoes = (combo.comboGrupos || []).reduce(
                (acc, g) => acc + g.opcoes.length,
                0
              );

              return (
                <div
                  key={combo.id}
                  onClick={() =>
                    setSelectedComboId((prev) => (prev === combo.id ? '' : combo.id))
                  }
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 select-none ${
                    isSelected
                      ? 'bg-[#FFFDFB] border-[#D94B2B] ring-2 ring-[#D94B2B]/15 shadow-xs'
                      : 'bg-white border-stone-200/90 hover:border-stone-300'
                  }`}
                >
                  <img
                    src={combo.imagem}
                    alt={combo.nome}
                    className="w-16 h-16 rounded-xl object-cover border border-stone-200 shrink-0 bg-stone-100"
                    referrerPolicy="no-referrer"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <h3 className="font-serif font-bold text-stone-900 text-sm truncate">
                        {combo.nome}
                      </h3>
                      <span className="font-bold text-xs text-[#D94B2B] shrink-0">
                        R$ {combo.preco.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500 truncate mt-0.5">
                      {combo.descricao || 'Sem descrição'}
                    </p>
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-stone-100">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 font-bold text-[10px]">
                          {etapasCount} {etapasCount === 1 ? 'Etapa' : 'Etapas'}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 font-bold text-[10px]">
                          {totalOpcoes} Opções
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md font-bold text-[10px] flex items-center gap-0.5 ${
                            isSelected
                              ? 'bg-[#D94B2B] text-white'
                              : 'bg-stone-100 text-stone-600'
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <span>Ocultar</span>
                              <ChevronUp size={11} />
                            </>
                          ) : (
                            <>
                              <span>Etapas</span>
                              <ChevronDown size={11} />
                            </>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleOpenComboModal(combo)}
                          className="p-1 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                          title="Editar Nome, Foto e Preço do Combo"
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Deseja excluir o combo "${combo.nome}"?`)) {
                              if (selectedComboId === combo.id) setSelectedComboId('');
                              deleteProduct(combo.id);
                            }
                          }}
                          className="p-1 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Excluir Combo"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center space-y-3">
          <PackagePlus size={42} className="mx-auto text-[#D94B2B]/60" />
          <h3 className="font-serif font-bold text-stone-800 text-base">
            Nenhum Combo Cadastrado Ainda
          </h3>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Clique no botão abaixo para criar seu primeiro Combo e configurar as etapas de escolha de lanches, bebidas, complementos e acompanhamentos!
          </p>
          <button
            type="button"
            onClick={() => handleOpenComboModal()}
            className="px-5 py-2.5 bg-[#D94B2B] text-white font-bold text-xs rounded-xl hover:bg-[#B83214] transition-colors inline-flex items-center gap-2 shadow-xs uppercase tracking-wider cursor-pointer"
          >
            <Plus size={16} />
            Criar Primeiro Combo
          </button>
        </div>
      )}

      {/* ÁREA DE GESTÃO DAS ETAPAS DO COMBO SELECIONADO (ESTILO COMPLEMENTOS) */}
      {activeCombo && (
        <div className="space-y-4 pt-2">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#FAF8F5] p-4 rounded-2xl border border-stone-200/90">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#D94B2B]">
                  Configurando Etapas do Combo:
                </span>
                <span className="font-serif font-bold text-stone-900 text-base">
                  {activeCombo.nome}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedComboId('')}
                  className="text-[11px] font-semibold text-stone-500 hover:text-stone-800 underline ml-1 cursor-pointer"
                >
                  (Esconder)
                </button>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                Crie etapas do zero, copie de outra etapa existente, busque um <strong>Grupo de Complementos & Adicionais</strong> ou crie novos complementos e preços direto no combo.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {allExistingComboStages.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleOpenGroupModal(undefined, 'copiar_etapa')}
                  className="px-3 py-2 bg-white border border-stone-300 text-stone-700 font-bold text-xs rounded-xl hover:bg-stone-100 transition-colors flex items-center gap-1.5 cursor-pointer"
                  title="Criar nova etapa copiando outra etapa já existente"
                >
                  <Copy size={14} className="text-[#D94B2B]" />
                  Copiar Etapa
                </button>
              )}
              <button
                type="button"
                onClick={() => handleOpenGroupModal(undefined, 'complementos')}
                className="px-3 py-2 bg-white border border-stone-300 text-stone-700 font-bold text-xs rounded-xl hover:bg-stone-100 transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Buscar em Grupos de Complementos & Adicionais para usar como etapa ou importar itens"
              >
                <FolderSearch size={14} className="text-[#D94B2B]" />
                Buscar Grupo de Complementos
              </button>
              <button
                type="button"
                onClick={() => handleOpenGroupModal(undefined, 'produtos')}
                className="px-4 py-2.5 bg-stone-900 text-white font-bold text-xs rounded-xl hover:bg-stone-800 transition-colors flex items-center gap-1.5 shadow-2xs uppercase tracking-wider cursor-pointer"
              >
                <Plus size={15} />
                Nova Etapa de Escolha
              </button>
            </div>
          </div>

          {/* GRID DE CARDS DAS ETAPAS */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {(activeCombo.comboGrupos || []).map((grp, idx) => {
              const isQuickAdding = quickAddGroupId === grp.id;
              const isBulkPricing = bulkPriceGroupId === grp.id;
              const totalStages = (activeCombo.comboGrupos || []).length;

              return (
                <div
                  key={grp.id}
                  className={`bg-white rounded-2xl p-5 border shadow-2xs flex flex-col justify-between transition-all ${
                    grp.ativo ? 'border-stone-200/80' : 'border-stone-200/40 opacity-60 bg-stone-50'
                  }`}
                >
                  <div>
                    {/* Top Row: Step Number Badge + Active Toggle + Order Buttons */}
                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-[#D94B2B] text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                          {idx + 1}º
                        </span>
                        <h3 className="font-serif font-bold text-base text-stone-900 leading-snug truncate">
                          {grp.nome}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveGroup(idx, 'up')}
                          className="p-1 text-stone-400 hover:text-stone-700 disabled:opacity-30 rounded cursor-pointer"
                          title="Mover etapa para antes"
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === totalStages - 1}
                          onClick={() => handleMoveGroup(idx, 'down')}
                          className="p-1 text-stone-400 hover:text-stone-700 disabled:opacity-30 rounded cursor-pointer"
                          title="Mover etapa para depois"
                        >
                          <ArrowDown size={13} />
                        </button>
                        <ToggleSwitch
                          size="sm"
                          checked={grp.ativo}
                          onChange={() => handleToggleGroupActive(grp)}
                          labelOn="Ativa"
                          labelOff="Pausada"
                        />
                      </div>
                    </div>

                    {grp.descricao && (
                      <p className="text-xs text-stone-500 mb-3 line-clamp-2">{grp.descricao}</p>
                    )}

                    {/* Rules Tags + Botão Preço da Etapa */}
                    <div className="flex flex-wrap items-center gap-1.5 mb-3">
                      <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-stone-100 text-stone-700 border border-stone-200">
                        Escolha até {grp.maximo} {grp.maximo === 1 ? 'opção' : 'opções'} (Mín: {grp.minimo})
                      </span>
                      {grp.obrigatorio ? (
                        <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-stone-800 text-white uppercase tracking-wider">
                          Obrigatório
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-stone-100 text-stone-600 uppercase tracking-wider">
                          Opcional
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (isBulkPricing) {
                            setBulkPriceGroupId(null);
                          } else {
                            setBulkPriceGroupId(grp.id);
                            setBulkPriceValue(
                              grp.precoEtapaPadrao ? grp.precoEtapaPadrao.toFixed(2).replace('.', ',') : '0,00'
                            );
                          }
                        }}
                        className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 flex items-center gap-1 cursor-pointer ml-auto"
                        title="Definir ou ajustar preços de todos os itens desta etapa"
                      >
                        <DollarSign size={11} />
                        Preços da Etapa
                      </button>
                    </div>

                    {/* Box de Ajuste Rápido de Preços da Etapa */}
                    {isBulkPricing && (
                      <div className="mb-3 p-2.5 rounded-xl bg-stone-100 border border-stone-200 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-stone-700 text-[11px]">
                            Ajustar Preços desta Etapa:
                          </span>
                          <button
                            type="button"
                            onClick={() => setBulkPriceGroupId(null)}
                            className="text-stone-400 hover:text-stone-700 cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-stone-600">R$</span>
                          <input
                            type="text"
                            value={bulkPriceValue}
                            onChange={(e) => setBulkPriceValue(e.target.value)}
                            placeholder="0,00"
                            className="w-20 px-2 py-1 rounded bg-white border border-stone-300 text-xs font-bold text-[#D94B2B]"
                          />
                          <button
                            type="button"
                            onClick={() => handleApplyBulkPriceOnCard(grp.id, 'fixed')}
                            className="px-2.5 py-1 rounded bg-[#D94B2B] text-white font-bold text-[10px] hover:bg-[#B83214] cursor-pointer"
                          >
                            Aplicar em Todos
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5 pt-1 border-t border-stone-200/80">
                          <button
                            type="button"
                            onClick={() => handleApplyBulkPriceOnCard(grp.id, 'zero')}
                            className="flex-1 py-1 px-2 rounded bg-white border border-stone-300 text-stone-700 font-bold text-[10px] hover:bg-stone-50 cursor-pointer"
                          >
                            Zerar Todos (R$ 0,00)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApplyBulkPriceOnCard(grp.id, 'original')}
                            className="flex-1 py-1 px-2 rounded bg-white border border-stone-300 text-stone-700 font-bold text-[10px] hover:bg-stone-50 cursor-pointer"
                          >
                            Puxar Preço Original
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Lista de Produtos / Complementos Vinculados a esta Etapa */}
                    <div className="mb-4">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                          Opções da Etapa ({grp.opcoes.length})
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            if (isQuickAdding) {
                              setQuickAddGroupId(null);
                            } else {
                              setQuickAddGroupId(grp.id);
                              setQuickAddTab('produtos');
                              setQuickAddPrice('0,00');
                              setQuickAddSearch('');
                            }
                          }}
                          className="text-[11px] font-bold text-[#D94B2B] hover:text-[#B83214] flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={12} />
                          {isQuickAdding ? 'Fechar' : 'Adicionar Produto / Complemento'}
                        </button>
                      </div>

                      {/* Quick Add Box com 3 Abas: Produtos | Complementos | + Novo no Combo */}
                      {isQuickAdding && (
                        <div className="mb-2.5 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                          <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-amber-200/80">
                            <button
                              type="button"
                              onClick={() => {
                                setQuickAddTab('produtos');
                                setQuickAddSearch('');
                              }}
                              className={`flex-1 py-1 px-2 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                                quickAddTab === 'produtos'
                                  ? 'bg-[#D94B2B] text-white'
                                  : 'text-stone-600 hover:bg-stone-100'
                              }`}
                            >
                              Produtos
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setQuickAddTab('complementos');
                                setQuickAddSearch('');
                              }}
                              className={`flex-1 py-1 px-2 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                                quickAddTab === 'complementos'
                                  ? 'bg-[#D94B2B] text-white'
                                  : 'text-stone-600 hover:bg-stone-100'
                              }`}
                            >
                              Complementos
                            </button>
                            <button
                              type="button"
                              onClick={() => setQuickAddTab('novo')}
                              className={`flex-1 py-1 px-2 rounded text-[10px] font-bold transition-colors cursor-pointer ${
                                quickAddTab === 'novo'
                                  ? 'bg-[#D94B2B] text-white'
                                  : 'text-stone-600 hover:bg-stone-100'
                              }`}
                            >
                              + Novo no Combo
                            </button>
                          </div>

                          {quickAddTab === 'produtos' && (
                            <>
                              <div className="flex items-center gap-1.5">
                                <div className="relative flex-1">
                                  <Search size={12} className="absolute left-2.5 top-2 text-stone-400" />
                                  <input
                                    type="text"
                                    placeholder="Buscar produto do cardápio..."
                                    value={quickAddSearch}
                                    onChange={(e) => setQuickAddSearch(e.target.value)}
                                    className="w-full pl-7 pr-2 py-1 bg-white border border-stone-300 rounded-lg text-xs text-stone-900 focus:outline-hidden focus:border-[#D94B2B]"
                                  />
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <span className="text-[10px] font-bold text-stone-500">+R$</span>
                                  <input
                                    type="text"
                                    value={quickAddPrice}
                                    onChange={(e) => setQuickAddPrice(e.target.value)}
                                    className="w-14 px-1.5 py-1 bg-white border border-stone-300 rounded-lg text-xs font-bold text-[#D94B2B]"
                                    title="Preço adicional na etapa ao incluir"
                                  />
                                </div>
                              </div>

                              <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                                {regularProducts
                                  .filter(
                                    (p) =>
                                      !quickAddSearch.trim() ||
                                      p.nome.toLowerCase().includes(quickAddSearch.toLowerCase())
                                  )
                                  .map((prod) => {
                                    const alreadyIn = grp.opcoes.some((o) => o.produtoId === prod.id);
                                    return (
                                      <div
                                        key={prod.id}
                                        className="flex items-center justify-between p-1.5 rounded-lg bg-white border border-stone-200/80 text-xs hover:border-stone-300"
                                      >
                                        <div className="flex items-center gap-2 min-w-0 pr-2">
                                          <img
                                            src={prod.imagem}
                                            alt={prod.nome}
                                            className="w-7 h-7 rounded object-cover shrink-0 bg-stone-100"
                                            referrerPolicy="no-referrer"
                                          />
                                          <div className="min-w-0">
                                            <p className="font-semibold text-stone-800 truncate text-[11px]">
                                              {prod.nome}
                                            </p>
                                            <p className="text-[10px] text-stone-400">
                                              Cardápio: R$ {prod.preco.toFixed(2)}
                                            </p>
                                          </div>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => handleQuickAddOption(grp.id, prod)}
                                          className={`px-2 py-1 rounded text-[10px] font-bold transition-colors shrink-0 cursor-pointer ${
                                            alreadyIn
                                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                              : 'bg-[#D94B2B] text-white hover:bg-[#B83214]'
                                          }`}
                                        >
                                          {alreadyIn ? '+ Repetir' : '+ Incluir'}
                                        </button>
                                      </div>
                                    );
                                  })}
                              </div>
                            </>
                          )}

                          {quickAddTab === 'complementos' && (
                            <>
                              <div className="relative">
                                <Search size={12} className="absolute left-2.5 top-2 text-stone-400" />
                                <input
                                  type="text"
                                  placeholder="Buscar grupo ou complemento..."
                                  value={quickAddSearch}
                                  onChange={(e) => setQuickAddSearch(e.target.value)}
                                  className="w-full pl-7 pr-2.5 py-1 bg-white border border-stone-300 rounded-lg text-xs text-stone-900 focus:outline-hidden focus:border-[#D94B2B]"
                                />
                              </div>

                              <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
                                {complementGroups
                                  .filter((cg) => {
                                    if (!quickAddSearch.trim()) return true;
                                    const q = quickAddSearch.toLowerCase();
                                    const ings = complementItems.filter((i) => i.grupoId === cg.id);
                                    return (
                                      cg.nome.toLowerCase().includes(q) ||
                                      ings.some((i) => i.nome.toLowerCase().includes(q))
                                    );
                                  })
                                  .map((cg) => {
                                    const ings = complementItems.filter((i) => i.grupoId === cg.id);
                                    return (
                                      <div
                                        key={cg.id}
                                        className="p-2 rounded-lg bg-white border border-stone-200 space-y-1.5"
                                      >
                                        <div className="flex items-center justify-between gap-1">
                                          <span className="font-bold text-[11px] text-stone-800 truncate">
                                            🧩 {cg.nome} ({ings.length})
                                          </span>
                                          <div className="flex items-center gap-1 shrink-0">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleQuickAddEntireComplementGroup(grp.id, cg, true)
                                              }
                                              className="px-1.5 py-0.5 rounded bg-stone-800 text-white text-[9px] font-bold hover:bg-stone-700 cursor-pointer"
                                              title="Importar todos os itens deste grupo mantendo seus preços"
                                            >
                                              + Grupo (c/ Preços)
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleQuickAddEntireComplementGroup(grp.id, cg, false)
                                              }
                                              className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-300 text-[9px] font-bold hover:bg-stone-200 cursor-pointer"
                                              title="Importar todos os itens deste grupo com preço R$ 0,00"
                                            >
                                              + R$ 0,00
                                            </button>
                                          </div>
                                        </div>
                                        <div className="space-y-1 pt-1 border-t border-stone-100">
                                          {ings.map((ing) => {
                                            const alreadyIn = grp.opcoes.some(
                                              (o) => o.produtoId === ing.id
                                            );
                                            return (
                                              <div
                                                key={ing.id}
                                                className="flex items-center justify-between text-[11px] pl-2 py-0.5"
                                              >
                                                <span className="text-stone-700 truncate">
                                                  {ing.nome}{' '}
                                                  <strong className="text-[#D94B2B]">
                                                    (+R$ {(ing.precoAdicional || 0).toFixed(2)})
                                                  </strong>
                                                </span>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleQuickAddComplementOption(grp.id, ing, cg.nome)
                                                  }
                                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                                                    alreadyIn
                                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                      : 'bg-[#D94B2B]/10 text-[#D94B2B] hover:bg-[#D94B2B] hover:text-white'
                                                  }`}
                                                >
                                                  {alreadyIn ? '+ Repetir' : '+ Add'}
                                                </button>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    );
                                  })}
                              </div>
                            </>
                          )}

                          {quickAddTab === 'novo' && (
                            <div className="space-y-2 bg-white p-2 rounded-lg border border-stone-200">
                              <p className="text-[10px] font-bold text-stone-600 uppercase">
                                Criar Complemento / Opção Nova na Etapa:
                              </p>
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  placeholder="Nome (ex: Cheddar Extra, Coca Lata...)"
                                  value={quickNewNome}
                                  onChange={(e) => setQuickNewNome(e.target.value)}
                                  className="flex-1 px-2 py-1 rounded border border-stone-300 text-xs text-stone-900"
                                />
                                <input
                                  type="text"
                                  placeholder="R$ 0,00"
                                  value={quickNewPreco}
                                  onChange={(e) => setQuickNewPreco(e.target.value)}
                                  className="w-20 px-2 py-1 rounded border border-stone-300 text-xs font-bold text-[#D94B2B]"
                                  title="Preço na etapa (0,00 = incluso)"
                                />
                              </div>
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  placeholder="Descrição opcional..."
                                  value={quickNewDesc}
                                  onChange={(e) => setQuickNewDesc(e.target.value)}
                                  className="flex-1 px-2 py-1 rounded border border-stone-300 text-[11px] text-stone-700"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleQuickCreateNewComboOption(grp.id)}
                                  className="px-3 py-1 rounded bg-[#D94B2B] text-white font-bold text-[11px] hover:bg-[#B83214] shrink-0 cursor-pointer"
                                >
                                  + Criar
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Lista de Produtos / Complementos já dentro da Etapa */}
                      <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                        {grp.opcoes.map((opt) => {
                          const linkedProd = products.find((p) => p.id === opt.produtoId);
                          const thumb = opt.imagem || linkedProd?.imagem;
                          return (
                            <div
                              key={opt.id}
                              className="flex items-center justify-between p-2 rounded-xl bg-stone-50 border border-stone-200/80 text-xs hover:bg-white transition-colors"
                            >
                              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt={opt.nome}
                                    className="w-9 h-9 rounded-lg object-cover border border-stone-200 shrink-0 bg-stone-100"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  <div className="w-9 h-9 rounded-lg bg-stone-200 flex items-center justify-center text-stone-400 shrink-0">
                                    <UtensilsCrossed size={14} />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`font-semibold block truncate ${
                                        opt.ativo ? 'text-stone-900' : 'text-stone-400 line-through'
                                      }`}
                                    >
                                      {opt.nome}
                                    </span>
                                    {opt.origemTipo === 'complemento' && (
                                      <span className="px-1.5 py-0.2 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[9px] font-bold shrink-0">
                                        Compl.
                                      </span>
                                    )}
                                    {opt.origemTipo === 'novo' && (
                                      <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-bold shrink-0">
                                        Novo
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-0.5">
                                    <span className="text-[10px] text-stone-400">Preço na etapa:</span>
                                    <InlinePriceEdit
                                      value={opt.precoAdicional}
                                      prefix="+ R$ "
                                      min={0}
                                      title="Clique para definir o valor deste item nesta etapa (0 = incluso no combo)"
                                      className="font-bold text-[#D94B2B] text-[11px] shrink-0"
                                      onSave={(newPreco) =>
                                        handleUpdateOptionInline(grp.id, opt.id, {
                                          precoAdicional: newPreco,
                                        })
                                      }
                                    />
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <ToggleSwitch
                                  size="sm"
                                  checked={opt.ativo}
                                  onChange={() =>
                                    handleUpdateOptionInline(grp.id, opt.id, { ativo: !opt.ativo })
                                  }
                                  labelOn="Ativo"
                                  labelOff="Pausado"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleDeleteOptionInline(grp.id, opt.id)}
                                  className="text-stone-400 hover:text-rose-600 p-1 rounded transition-colors cursor-pointer"
                                  title="Remover opção desta etapa"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {grp.opcoes.length === 0 && !isQuickAdding && (
                          <div className="p-4 border border-dashed border-stone-300 rounded-xl text-center text-xs text-stone-400">
                            Nenhuma opção vinculada. Clique em <strong>"Adicionar Produto / Complemento"</strong> ou <strong>"Editar Etapa"</strong>.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons do Card da Etapa */}
                  <div className="pt-3 border-t border-stone-100 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenGroupModal(grp)}
                      className="flex-1 py-1.5 px-3 rounded-lg border border-stone-200 bg-white text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Edit2 size={13} />
                      Editar Etapa / Opções
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateGroup(grp)}
                      className="p-1.5 text-stone-600 hover:bg-stone-100 rounded-lg border border-stone-200 bg-white transition-colors cursor-pointer"
                      title="Copiar / Duplicar esta Etapa"
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Deseja excluir a etapa "${grp.nome}" deste combo?`)) {
                          handleDeleteGroup(grp.id);
                        }
                      }}
                      className="p-1.5 text-[#D94B2B] hover:bg-rose-50 rounded-lg border border-rose-200/80 bg-white transition-colors cursor-pointer"
                      title="Excluir Etapa"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}

            {(activeCombo.comboGrupos || []).length === 0 && (
              <div className="col-span-full py-10 text-center bg-white rounded-2xl border border-stone-200 p-6 space-y-3">
                <Layers size={36} className="mx-auto text-stone-300" />
                <div>
                  <h3 className="font-serif font-bold text-stone-700 text-sm">
                    Nenhuma Etapa Configurada neste Combo
                  </h3>
                  <p className="text-xs text-stone-500 mt-1 max-w-lg mx-auto">
                    Crie uma nova etapa em branco, copie uma etapa já pronta de outro combo ou busque um <strong>Grupo de Complementos & Adicionais</strong>.
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
                  <button
                    type="button"
                    onClick={() => handleOpenGroupModal(undefined, 'produtos')}
                    className="px-4 py-2 bg-[#D94B2B] text-white font-bold text-xs rounded-xl hover:bg-[#B83214] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus size={15} />
                    Criar Nova Etapa
                  </button>
                  {allExistingComboStages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleOpenGroupModal(undefined, 'copiar_etapa')}
                      className="px-3.5 py-2 bg-white border border-stone-300 text-stone-700 font-bold text-xs rounded-xl hover:bg-stone-100 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy size={14} className="text-[#D94B2B]" />
                      Copiar Outra Etapa
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenGroupModal(undefined, 'complementos')}
                    className="px-3.5 py-2 bg-white border border-stone-300 text-stone-700 font-bold text-xs rounded-xl hover:bg-stone-100 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FolderSearch size={14} className="text-[#D94B2B]" />
                    Buscar Grupo de Complementos
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ----------------- MODAL: CRIAR / EDITAR PRODUTO COMBO ----------------- */}
      {isComboModalOpen && (
        <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-[#FDFCFB] rounded-2xl max-w-lg w-full p-6 shadow-xl border border-stone-200 relative my-6">
            <button
              onClick={() => setIsComboModalOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 p-1 rounded-lg cursor-pointer"
            >
              <X size={18} />
            </button>

            <h2 className="text-lg font-serif font-bold text-stone-900 mb-1 flex items-center gap-2">
              <PackagePlus size={20} className="text-[#D94B2B]" />
              {editingComboProduct ? 'Editar Informações do Combo' : 'Novo Produto Combo'}
            </h2>
            <p className="text-xs text-stone-500 mb-5">
              Defina o nome, valor base e categoria onde este Combo aparecerá no cardápio.
            </p>

            <form onSubmit={handleSaveComboProduct} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Nome do Combo *
                </label>
                <input
                  type="text"
                  required
                  value={comboNome}
                  onChange={(e) => setComboNome(e.target.value)}
                  placeholder="Ex: Combo Casal 2 Lanches + 2 Bebidas, Combo Família..."
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Descrição do Combo
                </label>
                <textarea
                  rows={2}
                  value={comboDescricao}
                  onChange={(e) => setComboDescricao(e.target.value)}
                  placeholder="Ex: Escolha 2 lanches artesanais + 2 porções + 2 bebidas à sua escolha!"
                  className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-xs bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                    Preço Base (Balcão/Totem) R$
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={comboPreco}
                    onChange={(e) => {
                      setComboPreco(e.target.value);
                      setComboPrecoDelivery(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-bold text-[#D94B2B] text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                    Preço Delivery R$
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={comboPrecoDelivery}
                    onChange={(e) => setComboPrecoDelivery(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-bold text-stone-900 text-sm bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Categoria no Cardápio
                </label>
                <select
                  value={comboCategoriaId}
                  onChange={(e) => setComboCategoriaId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm font-medium text-stone-900"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Foto de Capa do Combo (URL ou Arquivo)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={comboImagem}
                    onChange={(e) => setComboImagem(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-900"
                  />
                  <label className="px-3 py-2 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 cursor-pointer flex items-center gap-1.5 shrink-0">
                    <ImageIcon size={14} />
                    <span>Enviar Foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onloadend = () => setComboImagem(reader.result as string);
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-stone-50 border border-stone-200 cursor-pointer">
                <span className="text-xs font-semibold text-stone-800">
                  Destacar este Combo no topo do Cardápio
                </span>
                <input
                  type="checkbox"
                  checked={comboDestaque}
                  onChange={(e) => setComboDestaque(e.target.checked)}
                  className="rounded text-[#D94B2B] focus:ring-[#D94B2B] h-4 w-4"
                />
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setIsComboModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 font-semibold text-xs hover:bg-stone-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#D94B2B] text-white font-bold text-xs hover:bg-[#B83214] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <Check size={15} />
                  Salvar Combo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ----------------- MODAL: CRIAR / EDITAR ETAPA DO COMBO E SELECIONAR PRODUTOS / COMPLEMENTOS ----------------- */}
      {isGroupModalOpen && (
        <div className="fixed inset-0 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-[#FDFCFB] rounded-2xl max-w-3xl w-full p-6 shadow-xl border border-stone-200 relative my-6 max-h-[92vh] overflow-y-auto">
            <button
              onClick={() => setIsGroupModalOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 p-1 rounded-lg cursor-pointer"
            >
              <X size={18} />
            </button>

            <h2 className="text-lg font-serif font-bold text-stone-900 mb-1 flex items-center gap-2">
              <Layers size={20} className="text-[#D94B2B]" />
              {editingGroup ? 'Editar Etapa de Escolha do Combo' : 'Nova Etapa de Escolha do Combo'}
            </h2>
            <p className="text-xs text-stone-500 mb-4">
              Configure a etapa, copie de outra etapa existente, busque um <strong>Grupo de Complementos & Adicionais</strong> ou crie complementos e preços exclusivos para este combo.
            </p>

            <form onSubmit={handleSaveGroupModal} className="space-y-4">
              {/* 1. Configurações e Preços da Etapa */}
              <div className="space-y-3.5 bg-white p-4 rounded-xl border border-stone-200/80">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                    <Tag size={13} className="text-[#D94B2B]" /> 1. Regras e Preços da Etapa
                  </h3>
                  {allExistingComboStages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setModalSourceTab('copiar_etapa')}
                      className="text-[11px] font-bold text-[#D94B2B] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Copy size={12} />
                      Copiar dados de outra etapa existente
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                      Título da Etapa *
                    </label>
                    <input
                      type="text"
                      required
                      value={grpNome}
                      onChange={(e) => setGrpNome(e.target.value)}
                      placeholder="Ex: Escolha o Lanche, Escolha a Bebida, Adicionais..."
                      className="w-full px-3.5 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                      Subtítulo / Instrução (opcional)
                    </label>
                    <input
                      type="text"
                      value={grpDescricao}
                      onChange={(e) => setGrpDescricao(e.target.value)}
                      placeholder="Ex: Escolha até 1 opção"
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] font-medium text-stone-900 text-xs bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                      Qtd. Mínima
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={grpMinimo}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        setGrpMinimo(val);
                        if (val > 0) setGrpObrigatorio(true);
                      }}
                      className="w-full px-3 py-1.5 rounded-lg border border-stone-300 font-bold text-stone-900 text-sm bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                      Qtd. Máxima
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={grpMaximo}
                      onChange={(e) => setGrpMaximo(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-full px-3 py-1.5 rounded-lg border border-stone-300 font-bold text-[#D94B2B] text-sm bg-white"
                    />
                  </div>

                  <label className="flex items-center justify-between p-2.5 rounded-lg bg-stone-50 border border-stone-200 cursor-pointer mt-auto">
                    <span className="text-xs font-bold text-stone-800">Obrigatório</span>
                    <input
                      type="checkbox"
                      checked={grpObrigatorio}
                      onChange={(e) => {
                        setGrpObrigatorio(e.target.checked);
                        if (e.target.checked && grpMinimo === 0) setGrpMinimo(1);
                        if (!e.target.checked) setGrpMinimo(0);
                      }}
                      className="rounded text-[#D94B2B] focus:ring-[#D94B2B] h-4 w-4"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2.5 rounded-lg bg-stone-50 border border-stone-200 cursor-pointer mt-auto">
                    <span className="text-xs font-bold text-stone-800">Etapa Ativa</span>
                    <input
                      type="checkbox"
                      checked={grpAtivo}
                      onChange={(e) => setGrpAtivo(e.target.checked)}
                      className="rounded text-stone-900 focus:ring-stone-900 h-4 w-4"
                    />
                  </label>
                </div>

                {/* Controle de Preços da Etapa */}
                <div className="pt-3 border-t border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-amber-50/40 p-3 rounded-xl border border-amber-200/60">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-stone-800 flex items-center gap-1">
                      <DollarSign size={13} className="text-[#D94B2B]" />
                      Preços da Etapa (Como precificar itens adicionados):
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      {[
                        { id: 'gratis' as const, label: 'Incluso no Combo (R$ 0,00)' },
                        { id: 'original' as const, label: 'Usar Preço Original (Cardápio/Compl.)' },
                        { id: 'fixo' as const, label: 'Valor Fixo da Etapa' },
                      ].map((rule) => (
                        <button
                          key={rule.id}
                          type="button"
                          onClick={() => setModalPriceRule(rule.id)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                            modalPriceRule === rule.id
                              ? 'bg-[#D94B2B] text-white'
                              : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
                          }`}
                        >
                          {rule.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <span className="text-[10px] font-bold text-stone-600">Valor Etapa R$</span>
                    <input
                      type="number"
                      step="0.50"
                      min="0"
                      value={grpPrecoPadrao}
                      onChange={(e) => setGrpPrecoPadrao(e.target.value)}
                      className="w-20 px-2 py-1 rounded-lg border border-stone-300 bg-white text-xs font-bold text-[#D94B2B]"
                    />
                    {grpOpcoes.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleApplyStagePriceToAllInModal('padrao')}
                          className="px-2 py-1 rounded-lg bg-stone-800 text-white text-[10px] font-bold hover:bg-stone-700 cursor-pointer"
                          title="Aplicar este valor em todos os itens já selecionados nesta etapa"
                        >
                          Aplicar em Todos
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApplyStagePriceToAllInModal('original')}
                          className="px-2 py-1 rounded-lg bg-white border border-stone-300 text-stone-700 text-[10px] font-bold hover:bg-stone-50 cursor-pointer"
                          title="Puxar preço original do produto ou complemento para todos os itens desta etapa"
                        >
                          Preços Originais
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* 2. Fontes de Opções: Produtos | Grupos de Complementos & Adicionais | + Novo no Combo | Copiar Etapa */}
              <div className="space-y-3 bg-white p-4 rounded-xl border border-stone-200/80">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                    <UtensilsCrossed size={14} className="text-[#D94B2B]" />
                    2. Escolher ou Criar Opções da Etapa ({grpOpcoes.length} na etapa)
                  </h3>
                </div>

                {/* Abas de Origem */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-stone-100 p-1 rounded-xl border border-stone-200">
                  <button
                    type="button"
                    onClick={() => {
                      setModalSourceTab('produtos');
                      setModalSearchQuery('');
                    }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      modalSourceTab === 'produtos'
                        ? 'bg-white text-[#D94B2B] shadow-2xs border border-stone-200/80'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <UtensilsCrossed size={13} />
                    <span>Produtos Cardápio</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setModalSourceTab('complementos');
                      setModalSearchQuery('');
                    }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      modalSourceTab === 'complementos'
                        ? 'bg-white text-[#D94B2B] shadow-2xs border border-stone-200/80'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <FolderSearch size={13} />
                    <span>Grupos de Complementos</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalSourceTab('novo')}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      modalSourceTab === 'novo'
                        ? 'bg-white text-[#D94B2B] shadow-2xs border border-stone-200/80'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <Plus size={13} />
                    <span>+ Complemento Novo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalSourceTab('copiar_etapa')}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      modalSourceTab === 'copiar_etapa'
                        ? 'bg-white text-[#D94B2B] shadow-2xs border border-stone-200/80'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <Copy size={13} />
                    <span>Copiar Outra Etapa</span>
                  </button>
                </div>

                {/* ABA 1: PRODUTOS DO CARDÁPIO */}
                {modalSourceTab === 'produtos' && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Search size={14} className="absolute left-3 top-2.5 text-stone-400" />
                        <input
                          type="text"
                          value={modalSearchQuery}
                          onChange={(e) => setModalSearchQuery(e.target.value)}
                          placeholder="Buscar produto pelo nome..."
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-900 bg-white"
                        />
                      </div>
                      <select
                        value={modalCategoryFilter}
                        onChange={(e) => setModalCategoryFilter(e.target.value)}
                        className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 bg-white"
                      >
                        <option value="all">Todas as Categorias</option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.nome}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="max-h-48 overflow-y-auto border border-stone-200 rounded-xl divide-y divide-stone-100">
                      {filteredModalProducts.map((prod) => {
                        const selectedOpt = grpOpcoes.find((o) => o.produtoId === prod.id);
                        const isSelected = !!selectedOpt;
                        return (
                          <div
                            key={prod.id}
                            className={`p-2.5 flex items-center justify-between gap-3 transition-colors ${
                              isSelected ? 'bg-amber-50/60' : 'hover:bg-stone-50'
                            }`}
                          >
                            <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleProductInModal(prod)}
                                className="rounded text-[#D94B2B] focus:ring-[#D94B2B] h-4 w-4 shrink-0"
                              />
                              <img
                                src={prod.imagem}
                                alt={prod.nome}
                                className="w-9 h-9 rounded-lg object-cover border border-stone-200 shrink-0 bg-stone-100"
                                referrerPolicy="no-referrer"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-stone-900 truncate">{prod.nome}</p>
                                <p className="text-[10px] text-stone-500">
                                  Preço Cardápio: <strong>R$ {prod.preco.toFixed(2)}</strong>
                                </p>
                              </div>
                            </label>

                            {isSelected && selectedOpt && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[10px] font-semibold text-stone-500">
                                  Preço na Etapa R$
                                </span>
                                <input
                                  type="number"
                                  step="0.50"
                                  min="0"
                                  value={selectedOpt.precoAdicional}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value) || 0;
                                    setGrpOpcoes((prev) =>
                                      prev.map((o) =>
                                        o.produtoId === prod.id ? { ...o, precoAdicional: val } : o
                                      )
                                    );
                                  }}
                                  className="w-20 px-2 py-1 rounded border border-stone-300 bg-white text-xs font-bold text-[#D94B2B]"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ABA 2: BUSCAR GRUPOS DE COMPLEMENTOS & ADICIONAIS */}
                {modalSourceTab === 'complementos' && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Search size={14} className="absolute left-3 top-2.5 text-stone-400" />
                        <input
                          type="text"
                          value={modalSearchQuery}
                          onChange={(e) => setModalSearchQuery(e.target.value)}
                          placeholder="Buscar Grupo de Complementos ou adicional pelo nome..."
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-900 bg-white"
                        />
                      </div>
                      <select
                        value={modalCompGroupFilter}
                        onChange={(e) => setModalCompGroupFilter(e.target.value)}
                        className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 bg-white"
                      >
                        <option value="all">Todos os Grupos ({complementGroups.length})</option>
                        {complementGroups.map((cg) => (
                          <option key={cg.id} value={cg.id}>
                            {cg.nome}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="max-h-56 overflow-y-auto space-y-2.5 pr-1">
                      {filteredModalComplementGroups.map((cg) => {
                        const groupIngs = complementItems.filter((i) => i.grupoId === cg.id);
                        return (
                          <div
                            key={cg.id}
                            className="border border-stone-200 rounded-xl overflow-hidden bg-stone-50/50"
                          >
                            <div className="p-2.5 bg-stone-100/90 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-serif font-bold text-xs text-stone-900">
                                    🧩 {cg.nome}
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-white border border-stone-200 text-[10px] font-bold text-stone-600">
                                    Mín: {cg.minimo} / Máx: {cg.maximo} •{' '}
                                    {cg.obrigatorio ? 'Obrigatório' : 'Opcional'}
                                  </span>
                                </div>
                                {cg.descricao && (
                                  <p className="text-[10px] text-stone-500 mt-0.5">{cg.descricao}</p>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleImportComplementGroup(cg, 'full_stage')}
                                  className="px-2.5 py-1 rounded-lg bg-[#D94B2B] hover:bg-[#B83214] text-white font-bold text-[10px] cursor-pointer"
                                  title="Copia o Nome, Regras (Mín/Máx/Obrigatório) e todos os Complementos deste grupo para esta etapa"
                                >
                                  Usar Grupo como Etapa
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleImportComplementGroup(cg, 'only_items')}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-stone-300 hover:bg-stone-50 text-stone-700 font-bold text-[10px] cursor-pointer"
                                  title="Adiciona todos os complementos deste grupo na etapa mantendo o título atual"
                                >
                                  + Todos os Itens ({groupIngs.length})
                                </button>
                              </div>
                            </div>

                            <div className="divide-y divide-stone-100 bg-white">
                              {groupIngs.map((ing) => {
                                const selectedOpt = grpOpcoes.find((o) => o.produtoId === ing.id);
                                const isSelected = !!selectedOpt;
                                return (
                                  <div
                                    key={ing.id}
                                    className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                                      isSelected ? 'bg-amber-50/60' : 'hover:bg-stone-50'
                                    }`}
                                  >
                                    <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => handleToggleComplementInModal(ing, cg.nome)}
                                        className="rounded text-[#D94B2B] focus:ring-[#D94B2B] h-4 w-4 shrink-0"
                                      />
                                      <span className="font-semibold text-stone-800 truncate">
                                        {ing.nome}
                                      </span>
                                      <span className="text-[10px] text-stone-400">
                                        (Original: +R$ {(ing.precoAdicional || 0).toFixed(2)})
                                      </span>
                                    </label>

                                    {isSelected && selectedOpt && (
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span className="text-[10px] text-stone-500">Preço R$</span>
                                        <input
                                          type="number"
                                          step="0.50"
                                          min="0"
                                          value={selectedOpt.precoAdicional}
                                          onChange={(e) => {
                                            const val = parseFloat(e.target.value) || 0;
                                            setGrpOpcoes((prev) =>
                                              prev.map((o) =>
                                                o.produtoId === ing.id
                                                  ? { ...o, precoAdicional: val }
                                                  : o
                                              )
                                            );
                                          }}
                                          className="w-20 px-2 py-0.5 rounded border border-stone-300 bg-white text-xs font-bold text-[#D94B2B]"
                                        />
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                              {groupIngs.length === 0 && (
                                <p className="p-2.5 text-[11px] text-stone-400 text-center">
                                  Nenhum item cadastrado neste grupo.
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ABA 3: CRIAR COMPLEMENTO / ITEM NOVO NO COMBO */}
                {modalSourceTab === 'novo' && (
                  <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/80 space-y-3">
                    <p className="text-xs font-bold text-stone-800">
                      ✨ Criar Novo Complemento ou Opção Direto para esta Etapa do Combo:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                          Nome do Complemento / Opção *
                        </label>
                        <input
                          type="text"
                          value={newOptNome}
                          onChange={(e) => setNewOptNome(e.target.value)}
                          placeholder="Ex: Bacon em Dobro, Batata Cheddar, Coca-Cola Lata..."
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-medium text-stone-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                          Preço na Etapa (R$)
                        </label>
                        <input
                          type="number"
                          step="0.50"
                          min="0"
                          value={newOptPreco}
                          onChange={(e) => setNewOptPreco(e.target.value)}
                          placeholder="0.00"
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-bold text-[#D94B2B]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                          Descrição (Opcional)
                        </label>
                        <input
                          type="text"
                          value={newOptDescricao}
                          onChange={(e) => setNewOptDescricao(e.target.value)}
                          placeholder="Ex: Porção individual de 150g"
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs text-stone-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-stone-600 mb-1">
                          Foto URL (Opcional)
                        </label>
                        <input
                          type="text"
                          value={newOptImagem}
                          onChange={(e) => setNewOptImagem(e.target.value)}
                          placeholder="https://..."
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs text-stone-900"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200/70">
                      <div className="flex items-center gap-2 flex-wrap">
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-stone-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={saveNewOptToCatalog}
                            onChange={(e) => setSaveNewOptToCatalog(e.target.checked)}
                            className="rounded text-[#D94B2B] focus:ring-[#D94B2B] h-3.5 w-3.5"
                          />
                          <span>Salvar também em Grupos de Complementos:</span>
                        </label>
                        {saveNewOptToCatalog && (
                          <select
                            value={saveNewOptGroupId}
                            onChange={(e) => setSaveNewOptGroupId(e.target.value)}
                            className="px-2 py-1 rounded border border-stone-300 bg-white text-xs font-semibold text-stone-800"
                          >
                            {complementGroups.map((cg) => (
                              <option key={cg.id} value={cg.id}>
                                {cg.nome}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleAddNewCustomOptionInModal}
                        className="px-4 py-1.5 rounded-lg bg-[#D94B2B] hover:bg-[#B83214] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <Plus size={14} />
                        Incluir na Etapa
                      </button>
                    </div>
                  </div>
                )}

                {/* ABA 4: COPIAR DE OUTRA ETAPA EXISTENTE */}
                {modalSourceTab === 'copiar_etapa' && (
                  <div className="space-y-2.5 pt-1">
                    <div className="relative">
                      <Search size={14} className="absolute left-3 top-2.5 text-stone-400" />
                      <input
                        type="text"
                        value={copyStageSearch}
                        onChange={(e) => setCopyStageSearch(e.target.value)}
                        placeholder="Buscar etapa por nome ou nome do combo..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-900 bg-white"
                      />
                    </div>

                    <div className="max-h-48 overflow-y-auto divide-y divide-stone-100 border border-stone-200 rounded-xl bg-white">
                      {allExistingComboStages
                        .filter(
                          (item) =>
                            !copyStageSearch.trim() ||
                            item.group.nome.toLowerCase().includes(copyStageSearch.toLowerCase()) ||
                            item.comboNome.toLowerCase().includes(copyStageSearch.toLowerCase())
                        )
                        .map((item) => (
                          <div
                            key={`${item.comboId}-${item.group.id}`}
                            className="p-2.5 flex items-center justify-between gap-3 hover:bg-stone-50"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-xs text-stone-900">
                                  {item.group.nome}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 text-[10px] font-semibold">
                                  Combo: {item.comboNome}
                                </span>
                              </div>
                              <p className="text-[10px] text-stone-500 mt-0.5">
                                Mín: {item.group.minimo} • Máx: {item.group.maximo} •{' '}
                                {item.group.obrigatorio ? 'Obrigatório' : 'Opcional'} •{' '}
                                <strong>{item.group.opcoes.length} opções</strong>
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyFromExistingStage(item.group)}
                              className="px-3 py-1.5 rounded-lg bg-[#D94B2B] hover:bg-[#B83214] text-white font-bold text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Copy size={12} />
                              Copiar Etapa
                            </button>
                          </div>
                        ))}

                      {allExistingComboStages.length === 0 && (
                        <p className="p-4 text-center text-xs text-stone-400">
                          Nenhuma outra etapa cadastrada nos combos para copiar.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* LISTA DE OPÇÕES SELECIONADAS NA ETAPA E EDIÇÃO INDIVIDUAL DE PREÇOS */}
                {grpOpcoes.length > 0 && (
                  <div className="pt-3 border-t border-stone-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-stone-600">
                        Itens e Preços desta Etapa ({grpOpcoes.length}):
                      </span>
                      <button
                        type="button"
                        onClick={() => setGrpOpcoes([])}
                        className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Limpar Todos
                      </button>
                    </div>

                    <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                      {grpOpcoes.map((opt) => (
                        <div
                          key={opt.id}
                          className="flex items-center justify-between gap-2 p-2 rounded-lg bg-stone-50 border border-stone-200 text-xs"
                        >
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <input
                              type="text"
                              value={opt.nome}
                              onChange={(e) => {
                                const val = e.target.value;
                                setGrpOpcoes((prev) =>
                                  prev.map((o) => (o.id === opt.id ? { ...o, nome: val } : o))
                                );
                              }}
                              className="flex-1 min-w-0 px-2 py-1 rounded border border-stone-200 bg-white font-semibold text-stone-900 text-xs"
                            />
                            {opt.origemTipo === 'complemento' && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[9px] font-bold shrink-0">
                                Complemento
                              </span>
                            )}
                            {opt.origemTipo === 'novo' && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-bold shrink-0">
                                Novo no Combo
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] font-semibold text-stone-500">+ R$</span>
                            <input
                              type="number"
                              step="0.50"
                              min="0"
                              value={opt.precoAdicional}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setGrpOpcoes((prev) =>
                                  prev.map((o) =>
                                    o.id === opt.id ? { ...o, precoAdicional: val } : o
                                  )
                                );
                              }}
                              className="w-20 px-2 py-1 rounded border border-stone-300 bg-white text-xs font-bold text-[#D94B2B]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setGrpOpcoes((prev) => prev.filter((o) => o.id !== opt.id))
                              }
                              className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                              title="Remover da etapa"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Botões do Modal */}
              <div className="flex justify-end gap-3 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setIsGroupModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 font-semibold text-xs hover:bg-stone-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-[#D94B2B] text-white font-bold text-xs hover:bg-[#B83214] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <Check size={15} />
                  Salvar Etapa ({grpOpcoes.length} itens)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ----------------- MODAL SIMULADOR DO CLIENTE (EXATAMENTE COMO NAS IMAGENS ENVIADAS) ----------------- */}
      {isPreviewOpen && activeCombo && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Top Bar da Simulação */}
            <div className="px-4 py-3 bg-stone-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="text-amber-400" />
                <span className="text-xs font-bold uppercase tracking-wider">
                  Visão do Cliente: {activeCombo.nome}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="text-stone-400 hover:text-white p-1 rounded cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {currentPreviewGroup ? (
              <>
                {/* Cabeçalho da Etapa (Igual à imagem enviada: Título + Escolha até X opções + Badge Obrigatório + Busca) */}
                <div className="p-4 bg-[#FAF8F5] border-b border-stone-200 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-serif font-bold text-stone-900 text-base">
                        {currentPreviewGroup.nome}
                      </h3>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {currentPreviewGroup.descricao ||
                          `Escolha até ${currentPreviewGroup.maximo} ${
                            currentPreviewGroup.maximo === 1 ? 'opção' : 'opções'
                          }`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded bg-stone-200/80 text-stone-700 font-bold text-[10px]">
                        {getStepSelectedTotal(currentPreviewGroup.id)}/{currentPreviewGroup.maximo}
                      </span>
                      {currentPreviewGroup.obrigatorio ? (
                        <span className="px-2.5 py-1 rounded bg-stone-700 text-white font-bold text-[10px] uppercase tracking-wider">
                          Obrigatório
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded bg-stone-200 text-stone-700 font-bold text-[10px] uppercase tracking-wider">
                          Opcional
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Barra de pesquisa "Digite para buscar..." como na imagem */}
                  <div className="relative">
                    <Search size={15} className="absolute left-3 top-2.5 text-stone-400" />
                    <input
                      type="text"
                      value={previewSearch}
                      onChange={(e) => setPreviewSearch(e.target.value)}
                      placeholder="Digite para buscar..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 bg-white text-xs text-stone-900 focus:outline-hidden focus:border-[#D94B2B]"
                    />
                  </div>
                </div>

                {/* Lista de Produtos da Etapa com Nome, Descrição, Foto e Botão + */}
                <div className="flex-1 overflow-y-auto divide-y divide-stone-200/70 px-4">
                  {currentPreviewGroup.opcoes
                    .filter(
                      (o) =>
                        o.ativo &&
                        (!previewSearch.trim() ||
                          o.nome.toLowerCase().includes(previewSearch.toLowerCase()) ||
                          (o.descricao || '').toLowerCase().includes(previewSearch.toLowerCase()))
                    )
                    .map((opt) => {
                      const prod = products.find((p) => p.id === opt.produtoId);
                      const img = opt.imagem || prod?.imagem;
                      const desc = opt.descricao ?? prod?.descricao ?? '';
                      const qty = (previewSelections[currentPreviewGroup.id] || {})[opt.id] || 0;

                      return (
                        <div
                          key={opt.id}
                          className="py-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex-1 min-w-0 pr-2">
                            <h4 className="font-bold text-stone-900 text-xs sm:text-sm leading-snug">
                              {opt.nome}
                            </h4>
                            {desc && (
                              <p className="text-[11px] text-stone-500 line-clamp-2 mt-0.5 leading-relaxed">
                                {desc}
                              </p>
                            )}
                            {opt.precoAdicional > 0 && (
                              <span className="inline-block mt-1 text-xs font-bold text-[#D94B2B]">
                                + R$ {opt.precoAdicional.toFixed(2)}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            {img && (
                              <img
                                src={img}
                                alt={opt.nome}
                                className="w-14 h-14 rounded-xl object-cover border border-stone-200 bg-stone-100"
                                referrerPolicy="no-referrer"
                              />
                            )}

                            {qty > 0 ? (
                              <div className="flex items-center gap-1.5 bg-stone-100 rounded-xl p-1 border border-stone-200">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleChangePreviewQty(currentPreviewGroup, opt, -1)
                                  }
                                  className="w-6 h-6 rounded-lg bg-white text-stone-700 font-bold text-xs flex items-center justify-center shadow-2xs cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="text-xs font-bold text-stone-900 w-4 text-center">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleChangePreviewQty(currentPreviewGroup, opt, 1)
                                  }
                                  className="w-6 h-6 rounded-lg bg-[#D94B2B] text-white font-bold text-xs flex items-center justify-center shadow-2xs cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleChangePreviewQty(currentPreviewGroup, opt, 1)}
                                className="w-8 h-8 rounded-xl border border-stone-200 bg-stone-50 hover:bg-[#D94B2B] hover:text-white hover:border-[#D94B2B] text-[#D94B2B] flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Plus size={16} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>

                {/* Rodapé de Navegação Voltar / Avançar (Igual às imagens de referência, no nosso design) */}
                <div className="p-3.5 bg-white border-t border-stone-200 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={previewStepIndex === 0}
                    onClick={() => {
                      setPreviewSearch('');
                      setPreviewStepIndex((i) => Math.max(0, i - 1));
                    }}
                    className="px-4 py-2.5 rounded-xl bg-stone-700 text-white font-bold text-xs disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ChevronLeft size={15} />
                    Voltar
                  </button>

                  <div className="text-center">
                    <span className="block text-[10px] text-stone-400 font-bold uppercase">
                      Etapa {previewStepIndex + 1} de {activePreviewGroups.length}
                    </span>
                    <span className="text-xs font-bold text-stone-900">
                      Total: R$ {(activeCombo.preco + previewAdditionalTotal).toFixed(2)}
                    </span>
                  </div>

                  {previewStepIndex < activePreviewGroups.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewSearch('');
                        setPreviewStepIndex((i) => i + 1);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#D94B2B] hover:bg-[#B83214] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      Avançar
                      <ChevronRight size={15} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsPreviewOpen(false)}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <CheckCircle2 size={15} />
                      Concluir
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="p-8 text-center space-y-2">
                <AlertCircle size={32} className="mx-auto text-amber-500" />
                <p className="text-sm font-bold text-stone-800">
                  Nenhuma etapa com produtos ativos neste combo
                </p>
                <p className="text-xs text-stone-500">
                  Adicione produtos nas etapas do combo para visualizar a simulação passo a passo.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
