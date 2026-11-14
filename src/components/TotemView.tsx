import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { Product, OrderItem, SelectedComplement, SelectedComboSubItem, PaymentMethod, Order } from '../types';
import { printOrderReceipt } from '../utils/printer';
import { getAvailableProductsForCurrentShift } from '../utils/shiftUtils';
import { calculateMeiaMeiaPrice, formatMeiaMeiaItemName, getEligibleHalfProducts } from '../utils/pizzaMeiaMeia';
import { formatProductDisplayPrice, getProductChannelPrice, isProductActiveInChannel, getComboOriginalSumPrice } from '../utils/productPriceUtils';
import { getOrderItemUnitTotal, getOrderItemTotal } from '../utils/orderUtils';
import { ComboChoicesStepper } from './ComboChoicesStepper';
import {
  RotateCcw,
  ShoppingCart,
  Star,
  Plus,
  Minus,
  Trash2,
  X,
  QrCode,
  Printer,
  ArrowLeft,
  Delete,
  Check,
  CheckCircle2,
  LogOut,
  Loader2,
  Copy,
  RefreshCw,
  MessageSquare,
  Send,
  Banknote,
  Sparkles,
  MousePointerClick,
  Utensils,
  UtensilsCrossed,
  Folder,
  Clock,
  Layers,
  Store,
} from 'lucide-react';

interface TotemViewProps {
  onBackToAdmin?: () => void;
}

export const TotemView: React.FC<TotemViewProps> = ({ onBackToAdmin }) => {
  const { categories, products, complementGroups, ingredients, settings, createOrder, confirmPayment, playCallSound, orders } = useStore();

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [cart, setCart] = useState<OrderItem[]>([]);

  // Customization Modal State
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [removedDefaultIngs, setRemovedDefaultIngs] = useState<string[]>([]);
  const [selectedComplements, setSelectedComplements] = useState<SelectedComplement[]>([]);
  const [comboSubItemsState, setComboSubItemsState] = useState<SelectedComboSubItem[]>([]);
  const [comboChoiceSelections, setComboChoiceSelections] = useState<Record<string, Record<string, number>>>({});
  const [itemQuantity, setItemQuantity] = useState(1);
  const [isMeiaMeiaMode, setIsMeiaMeiaMode] = useState(false);
  const [secondHalfProduct, setSecondHalfProduct] = useState<Product | null>(null);
  const [secondHalfRemovedIngs, setSecondHalfRemovedIngs] = useState<string[]>([]);
  const [secondHalfSearch, setSecondHalfSearch] = useState('');
  const [meiaMeiaError, setMeiaMeiaError] = useState<string | null>(null);

  // Cart & Checkout Flow Modals
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<'cart' | 'data' | 'payment' | 'ticket' | null>(null);
  const [cartComplements, setCartComplements] = useState<SelectedComplement[]>([]);
  const [cartComplementsError, setCartComplementsError] = useState<string | null>(null);

  const checkoutComplementGroups = useMemo(() => {
    return (complementGroups || []).filter((g) => g.ativo && g.finalPedido && g.ativoBalcao !== false);
  }, [complementGroups]);

  const handleToggleCartComplement = (group: any, ing: any) => {
    setCartComplementsError(null);
    const inGroup = cartComplements.filter((c) => c.grupoId === group.id);
    const ingCount = inGroup.filter((c) => c.ingredienteId === ing.id).length;

    if (group.maximo === 1) {
      if (ingCount > 0) {
        if (group.obrigatorio || group.minimo >= 1) return;
        setCartComplements((prev) =>
          prev.filter((c) => !(c.grupoId === group.id && c.ingredienteId === ing.id))
        );
      } else {
        setCartComplements((prev) => [
          ...prev.filter((c) => c.grupoId !== group.id),
          {
            grupoId: group.id,
            grupoNome: group.nome,
            ingredienteId: ing.id,
            ingredienteNome: ing.nome,
            preco: ing.precoAdicional,
          },
        ]);
      }
    } else {
      if (inGroup.length < group.maximo) {
        setCartComplements((prev) => [
          ...prev,
          {
            grupoId: group.id,
            grupoNome: group.nome,
            ingredienteId: ing.id,
            ingredienteNome: ing.nome,
            preco: ing.precoAdicional,
          },
        ]);
      }
    }
  };

  const handleUpdateCartComplementQuantity = (group: any, ing: any, delta: number) => {
    setCartComplementsError(null);
    setCartComplements((prev) => {
      const inGroup = prev.filter((c) => c.grupoId === group.id);
      if (delta > 0) {
        if (group.maximo === 1) {
          return [
            ...prev.filter((c) => c.grupoId !== group.id),
            {
              grupoId: group.id,
              grupoNome: group.nome,
              ingredienteId: ing.id,
              ingredienteNome: ing.nome,
              preco: ing.precoAdicional,
            },
          ];
        }
        if (inGroup.length >= group.maximo) return prev;
        return [
          ...prev,
          {
            grupoId: group.id,
            grupoNome: group.nome,
            ingredienteId: ing.id,
            ingredienteNome: ing.nome,
            preco: ing.precoAdicional,
          },
        ];
      } else {
        const idx = prev.findIndex((c) => c.grupoId === group.id && c.ingredienteId === ing.id);
        if (idx === -1) return prev;
        const next = [...prev];
        next.splice(idx, 1);
        return next;
      }
    });
  };

  // Customer Data & Keyboard
  const [customerName, setCustomerName] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [activeInput, setActiveInput] = useState<'name' | 'whatsapp'>('name');
  const [isShiftKey, setIsShiftKey] = useState(false);

  // Payment Selection & PIX QR Code State
  const [selectedPayment, setSelectedPayment] = useState<PaymentMethod>('Caixa');
  const [generatedOrderTicket, setGeneratedOrderTicket] = useState<{ senha: string; total: number } | null>(null);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<Order | null>(null);
  const [pixQrCodeUrl, setPixQrCodeUrl] = useState<string>('');
  const [pixQrCodeBase64, setPixQrCodeBase64] = useState<string>('');
  const [pixCopyPaste, setPixCopyPaste] = useState<string>('');
  const [pixLoading, setPixLoading] = useState<boolean>(false);
  const [copiedPix, setCopiedPix] = useState<boolean>(false);
  const [pixError, setPixError] = useState<string>('');
  const [pixPaymentId, setPixPaymentId] = useState<string | number | null>(null);
  const [pixStatus, setPixStatus] = useState<'pending' | 'approved' | 'rejected' | null>(null);
  const [isSubmittingCaixa, setIsSubmittingCaixa] = useState<boolean>(false);
  const isSubmittingOrderRef = useRef<boolean>(false);
  const hasCompletedOrderSessionRef = useRef<boolean>(false);

  const handleCopyPixCode = () => {
    if (!pixCopyPaste) return;
    let success = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(pixCopyPaste);
        success = true;
      }
    } catch {
      // fallback
    }

    if (!success) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = pixCopyPaste;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        success = true;
      } catch {
        // ignore
      }
    }

    setCopiedPix(true);
    setTimeout(() => setCopiedPix(false), 2500);
  };

  // Inactivity Timer & Screensaver (Tela de Descanso) State
  const [isScreensaverActive, setIsScreensaverActive] = useState(false);

  // Auto-fill customer name from previous order if WhatsApp matches
  useEffect(() => {
    if (!customerWhatsapp) return;
    const cleanWa = customerWhatsapp.replace(/\D/g, '');
    if (cleanWa.length < 10) return;

    if (!customerName || customerName.trim() === '') {
      const found = (orders || []).find((o) => {
        if (!o.whatsapp || !o.cliente) return false;
        const cleanO = o.whatsapp.replace(/\D/g, '');
        return cleanO === cleanWa || (cleanO.length >= 10 && cleanWa.endsWith(cleanO.slice(-10)));
      });
      if (found && found.cliente) {
        setCustomerName(found.cliente);
      }
    }
  }, [customerWhatsapp, customerName, orders]);
  const [totemWaMsg, setTotemWaMsg] = useState<string>('');
  const [totemSendingWa, setTotemSendingWa] = useState<boolean>(false);

  const handleTotemSendPixWhatsApp = async () => {
    if (!pixCopyPaste || !customerWhatsapp || !generatedOrderTicket) return;
    setTotemSendingWa(true);
    setTotemWaMsg('');

    const msgIntro = `Olá ${customerName || 'Cliente'}! 👋\n\nSegue abaixo o código PIX Copia e Cola para pagamento do seu pedido *#${generatedOrderTicket.senha}* (Valor: *R$ ${generatedOrderTicket.total.toFixed(2).replace('.', ',')}*):`;
    const msgPixCode = pixCopyPaste.trim();
    const msgInstructions = `💡 Copie a mensagem acima com o código PIX, abra o aplicativo do seu banco, escolha PIX -> Copia e Cola e conclua o pagamento.`;

    const fullMessage = `${msgIntro}\n\n${msgPixCode}\n\n${msgInstructions}`;

    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: customerWhatsapp,
          messages: [msgIntro, msgPixCode, msgInstructions],
          message: fullMessage,
        }),
      });

      const data = await res.json();
      if (data.success && data.method === 'baileys') {
        setTotemWaMsg('Código PIX enviado em mensagem separada no WhatsApp!');
      } else if (data.waLink) {
        window.open(data.waLink, '_blank');
        setTotemWaMsg('WhatsApp aberto para envio!');
      } else {
        setTotemWaMsg('Enviado via WhatsApp!');
      }
    } catch (err) {
      console.error('Erro ao enviar WhatsApp:', err);
      let clean = customerWhatsapp.replace(/\D/g, '');
      if (clean.length === 10 || clean.length === 11) clean = `55${clean}`;
      window.open(`https://wa.me/${clean}?text=${encodeURIComponent(msgPixCode)}`, '_blank');
      setTotemWaMsg('WhatsApp aberto com código PIX!');
    } finally {
      setTotemSendingWa(false);
    }
  };

  const activeCategories = useMemo(() => {
    return categories.filter((c) => c.ativa).sort((a, b) => a.display_order - b.display_order);
  }, [categories]);

  const activeCategoryIds = useMemo(() => {
    return new Set(activeCategories.map((c) => c.id));
  }, [activeCategories]);

  // Filter products according to current shift rules and active category hierarchy
  const { availableProducts: activeProducts, shiftStatus } = useMemo(() => {
    const res = getAvailableProductsForCurrentShift(
      products,
      settings.turno,
      new Date(),
      categories,
      'balcao'
    );
    return {
      ...res,
      availableProducts: res.availableProducts.filter((p) => isProductActiveInChannel(p, 'balcao')),
    };
  }, [products, settings.turno, categories]);

  const displayedProducts = useMemo(() => {
    return activeProducts.filter((p) => {
      // Hierarquia: produto pertencente a categoria pausada NUNCA é exibido
      if (!activeCategoryIds.has(p.categoriaId)) return false;
      if (selectedCategoryId !== 'all' && p.categoriaId !== selectedCategoryId) return false;
      return true;
    });
  }, [activeProducts, activeCategoryIds, selectedCategoryId]);

  const eligibleSecondHalves = useMemo(() => {
    if (!customizingProduct) return [];
    const eligible = getEligibleHalfProducts(customizingProduct, activeProducts, 'balcao');
    if (!secondHalfSearch.trim()) return eligible;
    const term = secondHalfSearch.toLowerCase();
    return eligible.filter(
      (p) => p.nome.toLowerCase().includes(term) || p.descricao.toLowerCase().includes(term)
    );
  }, [customizingProduct, activeProducts, secondHalfSearch]);

  // Open Customization Modal
  const handleOpenCustomize = (product: Product) => {
    setCustomizingProduct(product);
    setRemovedDefaultIngs([]);
    setSelectedComplements([]);
    setItemQuantity(1);
    setIsMeiaMeiaMode(false);
    setSecondHalfProduct(null);
    setSecondHalfRemovedIngs([]);
    setSecondHalfSearch('');
    setMeiaMeiaError(null);
    setComboChoiceSelections({});

    if (product.isCombo && product.comboItens && product.comboItens.length > 0) {
      const initialSubs: SelectedComboSubItem[] = product.comboItens.map((cItem) => {
        const subProd = products.find((p) => p.id === cItem.produtoId);
        return {
          comboItemId: cItem.id,
          produtoId: cItem.produtoId,
          nomeProduto: subProd?.nome || 'Item do Combo',
          quantidade: cItem.quantidade || 1,
          usarComplementos: cItem.usarComplementos,
          ingredientesRemovidos: [],
          complementosSelecionados: [],
        };
      });
      setComboSubItemsState(initialSubs);
    } else {
      setComboSubItemsState([]);
    }
  };

  const handleToggleComboSubItemRemoveDefault = (comboItemId: string, ingName: string) => {
    setComboSubItemsState((prev) =>
      prev.map((sub) => {
        if (sub.comboItemId !== comboItemId) return sub;
        const exists = sub.ingredientesRemovidos.includes(ingName);
        return {
          ...sub,
          ingredientesRemovidos: exists
            ? sub.ingredientesRemovidos.filter((n) => n !== ingName)
            : [...sub.ingredientesRemovidos, ingName],
        };
      })
    );
  };

  const handleToggleComboSubItemComplement = (
    comboItemId: string,
    grpId: string,
    grpNome: string,
    ingId: string,
    ingNome: string,
    preco: number,
    maximo: number,
    delta: number = 0
  ) => {
    setComboSubItemsState((prev) =>
      prev.map((sub) => {
        if (sub.comboItemId !== comboItemId) return sub;
        const current = [...sub.complementosSelecionados];
        const countInGroup = current.filter((c) => c.grupoId === grpId).length;
        const ingCount = current.filter((c) => c.grupoId === grpId && c.ingredienteId === ingId).length;

        let updated = current;
        if (delta < 0) {
          const idx = updated.findIndex((c) => c.grupoId === grpId && c.ingredienteId === ingId);
          if (idx !== -1) updated.splice(idx, 1);
        } else if (delta > 0) {
          if (maximo === 1) {
            const filtered = updated.filter((c) => c.grupoId !== grpId);
            updated = [...filtered, { grupoId: grpId, grupoNome: grpNome, ingredienteId: ingId, ingredienteNome: ingNome, preco }];
          } else if (countInGroup < maximo) {
            updated = [...updated, { grupoId: grpId, grupoNome: grpNome, ingredienteId: ingId, ingredienteNome: ingNome, preco }];
          }
        } else {
          if (maximo === 1) {
            if (ingCount > 0) {
              updated = updated.filter((c) => !(c.grupoId === grpId && c.ingredienteId === ingId));
            } else {
              const filtered = updated.filter((c) => c.grupoId !== grpId);
              updated = [...filtered, { grupoId: grpId, grupoNome: grpNome, ingredienteId: ingId, ingredienteNome: ingNome, preco }];
            }
          } else if (countInGroup < maximo) {
            updated = [...updated, { grupoId: grpId, grupoNome: grpNome, ingredienteId: ingId, ingredienteNome: ingNome, preco }];
          }
        }
        return {
          ...sub,
          complementosSelecionados: updated,
        };
      })
    );
  };

  const handleToggleRemoveDefault = (ingName: string) => {
    setRemovedDefaultIngs((prev) =>
      prev.includes(ingName) ? prev.filter((n) => n !== ingName) : [...prev, ingName]
    );
  };

  const handleToggleSecondHalfRemoveDefault = (ingName: string) => {
    setSecondHalfRemovedIngs((prev) =>
      prev.includes(ingName) ? prev.filter((n) => n !== ingName) : [...prev, ingName]
    );
  };

  const handleToggleComplement = (
    grpId: string,
    grpNome: string,
    ingId: string,
    ingNome: string,
    preco: number,
    maximo: number,
    delta: number = 0
  ) => {
    setSelectedComplements((prev) => {
      const countInGroup = prev.filter((c) => c.grupoId === grpId).length;
      const ingCount = prev.filter((c) => c.grupoId === grpId && c.ingredienteId === ingId).length;

      if (delta < 0) {
        const idx = prev.findIndex((c) => c.grupoId === grpId && c.ingredienteId === ingId);
        if (idx === -1) return prev;
        const next = [...prev];
        next.splice(idx, 1);
        return next;
      }

      if (delta > 0) {
        if (maximo === 1) {
          const filtered = prev.filter((c) => c.grupoId !== grpId);
          return [...filtered, { grupoId: grpId, grupoNome: grpNome, ingredienteId: ingId, ingredienteNome: ingNome, preco }];
        }
        if (countInGroup < maximo) {
          return [...prev, { grupoId: grpId, grupoNome: grpNome, ingredienteId: ingId, ingredienteNome: ingNome, preco }];
        }
        return prev;
      }

      if (maximo === 1) {
        if (ingCount > 0) {
          return prev.filter((c) => !(c.grupoId === grpId && c.ingredienteId === ingId));
        }
        const filtered = prev.filter((c) => c.grupoId !== grpId);
        return [...filtered, { grupoId: grpId, grupoNome: grpNome, ingredienteId: ingId, ingredienteNome: ingNome, preco }];
      } else {
        if (countInGroup < maximo) {
          return [...prev, { grupoId: grpId, grupoNome: grpNome, ingredienteId: ingId, ingredienteNome: ingNome, preco }];
        }
        return prev;
      }
    });
  };

  const handleUpdateComboSubItemComplementQty = handleToggleComboSubItemComplement;
  const handleUpdateComplementQty = handleToggleComplement;

  const calculateCustomizedItemUnitPrice = () => {
    if (!customizingProduct) return 0;
    let basePrice = getProductChannelPrice(customizingProduct, 'balcao');
    if (isMeiaMeiaMode && secondHalfProduct) {
      basePrice = calculateMeiaMeiaPrice(
        getProductChannelPrice(customizingProduct, 'balcao'),
        getProductChannelPrice(secondHalfProduct, 'balcao'),
        settings.regraCalculoMeiaMeia ?? 'maior_valor'
      );
    }
    const complementsPrice = selectedComplements.reduce((acc, c) => acc + c.preco, 0);
    const comboSubComplementsPrice = comboSubItemsState.reduce((sum, sub) => {
      const subCompSum = sub.complementosSelecionados.reduce((acc, c) => acc + c.preco, 0);
      return sum + subCompSum * (sub.quantidade || 1);
    }, 0);
    let comboChoicesExtra = 0;
    if (customizingProduct.isCombo && customizingProduct.comboGrupos) {
      for (const grp of customizingProduct.comboGrupos) {
        if (!grp.ativo) continue;
        const map = comboChoiceSelections[grp.id] || {};
        for (const opt of grp.opcoes || []) {
          const q = map[opt.id] || 0;
          if (q > 0) comboChoicesExtra += (opt.precoAdicional || 0) * q;
        }
      }
    }
    return basePrice + complementsPrice + comboSubComplementsPrice + comboChoicesExtra;
  };

  const handleAddToCart = () => {
    if (!customizingProduct) return;
    setMeiaMeiaError(null);

    if (isMeiaMeiaMode && !secondHalfProduct) {
      setMeiaMeiaError('Por favor, selecione o 2º sabor da sua Pizza Meio a Meio antes de adicionar.');
      return;
    }

    // Validate required ComboChoiceGroups (Etapas de Montar Combo no estilo complementos)
    const chosenGroupSubItems: SelectedComboSubItem[] = [];
    if (customizingProduct.isCombo && customizingProduct.comboGrupos && customizingProduct.comboGrupos.length > 0) {
      for (const grp of customizingProduct.comboGrupos) {
        if (!grp.ativo) continue;
        const activeOpts = (grp.opcoes || []).filter((o) => o.ativo);
        if (activeOpts.length === 0) continue;

        const grpMap = comboChoiceSelections[grp.id] || {};
        const selectedCount = Object.values(grpMap).reduce((a: number, b: any) => a + Number(b || 0), 0);
        const minReq = grp.obrigatorio ? Math.max(1, grp.minimo || 1) : (grp.minimo || 0);

        if (selectedCount < minReq) {
          setMeiaMeiaError(`Por favor, selecione pelo menos ${minReq} opção(ões) na etapa "${grp.nome}".`);
          return;
        }

        for (const opt of activeOpts) {
          const qty = grpMap[opt.id] || 0;
          if (qty > 0) {
            chosenGroupSubItems.push({
              comboItemId: opt.id,
              grupoId: grp.id,
              grupoNome: grp.nome,
              precoAdicional: opt.precoAdicional || 0,
              produtoId: opt.produtoId,
              nomeProduto: opt.nome,
              quantidade: qty,
              usarComplementos: false,
              ingredientesRemovidos: [],
              complementosSelecionados: [],
            });
          }
        }
      }
    }

    // Validate required complement groups inside combo sub-items if usarComplementos is true
    if (customizingProduct.isCombo && customizingProduct.comboItens) {
      for (const cItem of customizingProduct.comboItens) {
        if (!cItem.usarComplementos) continue;
        const subProd = products.find((p) => p.id === cItem.produtoId);
        if (!subProd || !subProd.gruposComplementosIds) continue;
        const subState = comboSubItemsState.find((s) => s.comboItemId === cItem.id);
        const activeGroupIds = cItem.gruposComplementosAtivosIds
          ? subProd.gruposComplementosIds.filter((id) => cItem.gruposComplementosAtivosIds!.includes(id))
          : subProd.gruposComplementosIds;

        for (const gId of activeGroupIds) {
          const grp = complementGroups.find((g) => g.id === gId);
          if (!grp || !grp.ativo) continue;
          const minRequired = grp.obrigatorio ? Math.max(1, grp.minimo || 1) : (grp.minimo || 0);
          if (minRequired > 0) {
            const count = (subState?.complementosSelecionados || []).filter((c) => c.grupoId === gId).length;
            if (count < minRequired) {
              setMeiaMeiaError(`Por favor, selecione pelo menos ${minRequired} opção(ões) em "${grp.nome}" para o item "${subProd.nome}".`);
              return;
            }
          }
        }
      }
    }

    let basePrice = getProductChannelPrice(customizingProduct, 'balcao');
    if (isMeiaMeiaMode && secondHalfProduct) {
      basePrice = calculateMeiaMeiaPrice(
        getProductChannelPrice(customizingProduct, 'balcao'),
        getProductChannelPrice(secondHalfProduct, 'balcao'),
        settings.regraCalculoMeiaMeia ?? 'maior_valor'
      );
    }
    let comboChoicesExtra = 0;
    if (customizingProduct.isCombo && customizingProduct.comboGrupos) {
      for (const grp of customizingProduct.comboGrupos) {
        if (!grp.ativo) continue;
        const map = comboChoiceSelections[grp.id] || {};
        for (const opt of grp.opcoes || []) {
          const q = map[opt.id] || 0;
          if (q > 0) comboChoicesExtra += (opt.precoAdicional || 0) * q;
        }
      }
    }
    const unitPrice = basePrice + comboChoicesExtra;
    const itemName = isMeiaMeiaMode && secondHalfProduct
      ? formatMeiaMeiaItemName(customizingProduct.nome, secondHalfProduct.nome)
      : customizingProduct.nome;

    const allComboSubItems = [...comboSubItemsState, ...chosenGroupSubItems];

    const newItem: OrderItem = {
      id: 'cart-item-' + Date.now(),
      produtoId: customizingProduct.id,
      codigoPdv: customizingProduct.codigoPdv,
      nomeProduto: itemName,
      precoUnitario: unitPrice,
      quantidade: itemQuantity,
      ingredientesRemovidos: removedDefaultIngs,
      complementosSelecionados: selectedComplements,
      isCombo: Boolean(customizingProduct.isCombo && allComboSubItems.length > 0),
      comboSubItens: customizingProduct.isCombo && allComboSubItems.length > 0 ? allComboSubItems : undefined,
      isMeiaMeia: isMeiaMeiaMode && Boolean(secondHalfProduct),
      meia1: isMeiaMeiaMode && secondHalfProduct
        ? {
            produtoId: customizingProduct.id,
            nome: customizingProduct.nome,
            precoOriginal: getProductChannelPrice(customizingProduct, 'balcao'),
            ingredientesRemovidos: removedDefaultIngs,
          }
        : undefined,
      meia2: isMeiaMeiaMode && secondHalfProduct
        ? {
            produtoId: secondHalfProduct.id,
            nome: secondHalfProduct.nome,
            precoOriginal: getProductChannelPrice(secondHalfProduct, 'balcao'),
            ingredientesRemovidos: secondHalfRemovedIngs,
          }
        : undefined,
      tipoCalculoMeia: isMeiaMeiaMode && secondHalfProduct
        ? (settings.regraCalculoMeiaMeia ?? 'maior_valor')
        : undefined,
      alertaEsquecimento: customizingProduct.alertaEsquecimento,
      iconeEsquecimento: customizingProduct.iconeEsquecimento,
    };

    setCart((prev) => [...prev, newItem]);
    setCustomizingProduct(null);
  };

  const cartItemsSubtotal = cart.reduce((acc, item) => acc + getOrderItemTotal(item), 0);
  const cartComplementsTotal = (cartComplements || []).reduce((sum, c) => sum + Number(c?.preco || 0), 0);
  const cartTotal = cartItemsSubtotal + cartComplementsTotal;
  const cartItemCount = cart.reduce((acc, item) => acc + item.quantidade, 0);

  // Helper to approve and create PIX order ONLY when payment is verified and confirmed
  const handleApprovePixOrder = useCallback(() => {
    // Verificações rigorosas anti-duplicidade e segurança
    if (hasCompletedOrderSessionRef.current || isSubmittingOrderRef.current || lastCreatedOrder || cart.length === 0) {
      return;
    }

    hasCompletedOrderSessionRef.current = true;
    isSubmittingOrderRef.current = true;

    try {
      const created = createOrder(
        customerName || 'Cliente Totem',
        customerWhatsapp,
        cart,
        cartTotal,
        'PIX',
        {
          formaPagamentoDetalhe: 'PIX Totem (Mercado Pago Aprovado)',
          pagamentoPendente: false,
          status: 'Pago',
          tipoPedido: 'balcao',
          complementosPedido: cartComplements,
        }
      );

      setLastCreatedOrder(created);
      setGeneratedOrderTicket({ senha: created.senha, total: created.total });
      setPixStatus('approved');
      // Limpeza imediata do carrinho para prevenir qualquer reenvio ou injeção duplicada
      setCart([]);
      setCartComplements([]);
      setPixPaymentId(null);
      playCallSound?.();

      if (settings.impressoras?.totem?.modo === 'automatica') {
        printOrderReceipt(created, settings, 'totem');
      }
    } finally {
      isSubmittingOrderRef.current = false;
    }
  }, [lastCreatedOrder, cart, cartComplements, customerName, customerWhatsapp, cartTotal, createOrder, playCallSound, settings]);

  // Auto-polling Mercado Pago Payment Status every 3 seconds - Apenas para pagamentos reais
  useEffect(() => {
    if (checkoutStep !== 'ticket' || selectedPayment !== 'PIX' || !pixPaymentId || pixStatus === 'approved') {
      return;
    }

    const token = settings.mercadoPagoToken?.trim();
    if (!token) return;

    // Se paymentId não for numérico ou ID válido do gateway, não tenta aprovação
    if (typeof pixPaymentId === 'string' && pixPaymentId.startsWith('pix-')) {
      return;
    }

    const interval = setInterval(async () => {
      try {
        const response = await fetch('/api/pix/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, paymentId: pixPaymentId }),
        });

        if (response.ok) {
          const data = await response.json();
          // Validação estrita: somente aprova se o status retornado pela API oficial for 'approved'
          if (data && data.status === 'approved' && data.id) {
            handleApprovePixOrder();
            clearInterval(interval);
          } else if (data.status === 'rejected' || data.status === 'cancelled') {
            setPixStatus('rejected');
          }
        }
      } catch (err) {
        console.warn('Erro na verificação do pagamento PIX:', err);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [checkoutStep, selectedPayment, pixPaymentId, pixStatus, settings.mercadoPagoToken, handleApprovePixOrder]);

  const handleRemoveFromCart = (id: string) => {
    setCart((prev) => prev.filter((i) => i.id !== id));
  };

  const handleUpdateCartQuantity = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.id === id) {
            const newQty = item.quantidade + delta;
            return newQty > 0 ? { ...item, quantidade: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as OrderItem[]
    );
  };

  const formatWhatsapp = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 11);
    if (digits.length === 0) return '';
    if (digits.length <= 2) return `(${digits}`;
    if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  };

  // Virtual Keyboard Input Handler
  const handleKeyPress = (key: string) => {
    if (activeInput === 'name') {
      let targetVal = customerName;
      if (key === 'BACKSPACE') {
        targetVal = targetVal.slice(0, -1);
      } else if (key === 'CLEAR') {
        targetVal = '';
      } else if (key === 'SPACE') {
        targetVal += ' ';
      } else {
        const charToAdd = isShiftKey ? key.toUpperCase() : key.toLowerCase();
        targetVal += charToAdd;
      }
      setCustomerName(targetVal);
    } else {
      let digits = customerWhatsapp.replace(/\D/g, '');
      if (key === 'BACKSPACE') {
        digits = digits.slice(0, -1);
      } else if (key === 'CLEAR') {
        digits = '';
      } else if (/\d/.test(key)) {
        if (digits.length < 11) {
          digits += key;
        }
      }
      setCustomerWhatsapp(formatWhatsapp(digits));
    }
  };

  // Process Final Order
  const handleConfirmOrder = async (paymentMethod: PaymentMethod) => {
    if (isSubmittingOrderRef.current) return;
    if (cart.length === 0) return;

    if (paymentMethod === 'Caixa') {
      if (lastCreatedOrder) {
        setSelectedPayment('Caixa');
        return;
      }

      isSubmittingOrderRef.current = true;
      setIsSubmittingCaixa(true);
      try {
        setSelectedPayment('Caixa');
        const created = createOrder(
          customerName || 'Cliente Totem',
          customerWhatsapp,
          cart,
          cartTotal,
          'Caixa',
          {
            formaPagamentoDetalhe: 'Pagar no Caixa',
            pagamentoPendente: true,
            status: 'Aguardando Pagamento',
            tipoPedido: 'balcao',
            complementosPedido: cartComplements,
          }
        );

        setLastCreatedOrder(created);
        setGeneratedOrderTicket({ senha: created.senha, total: created.total });
        // Clear cart so duplicate orders cannot be created
        setCart([]);
        setCartComplements([]);
        setCheckoutStep('ticket');

        // Automatic printing for Totem (Caixa)
        if (settings.impressoras?.totem?.modo === 'automatica') {
          printOrderReceipt(created, settings, 'totem');
        }
      } finally {
        setIsSubmittingCaixa(false);
        isSubmittingOrderRef.current = false;
      }
      return;
    }

    // Payment method is PIX: DO NOT create order in system until PIX is confirmed
    setSelectedPayment('PIX');
    setLastCreatedOrder(null);
    const previewSenha = `#${String(settings.contadorSenha).padStart(3, '0')}`;
    setGeneratedOrderTicket({ senha: previewSenha, total: cartTotal });
    setCheckoutStep('ticket');

    setPixLoading(true);
    setPixQrCodeUrl('');
    setPixQrCodeBase64('');
    setPixCopyPaste('');
    setCopiedPix(false);
    setPixError('');
    setPixPaymentId(null);
    setPixStatus('pending');

    const token = settings.mercadoPagoToken?.trim();

    try {
      const response = await fetch('/api/pix', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          token: token || '',
          amount: cartTotal,
          description: `Pedido ${previewSenha} - ${settings.nomeLoja || 'FastOrder'}`,
          payerName: customerName || 'Cliente Totem',
        }),
      });

      const data = await response.json();

      if (!response.ok || data.error) {
        setPixError(data.error || 'Erro ao gerar o QR Code no Mercado Pago.');
        setPixStatus(null);
      } else {
        if (data.id) {
          setPixPaymentId(data.id);
          setPixStatus('pending');
        }
        if (data.qrCodeBase64) {
          setPixQrCodeBase64(data.qrCodeBase64);
        }
        if (data.qrCode) {
          setPixCopyPaste(data.qrCode);
          setPixQrCodeUrl(
            `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(
              data.qrCode
            )}`
          );
        }
      }
    } catch (err: any) {
      console.error('Erro na chamada /api/pix:', err);
      setPixError('Não foi possível conectar ao servidor para gerar o PIX.');
      setPixStatus(null);
    } finally {
      setPixLoading(false);
    }
  };

  // Dedicated handler for "Pagar no Balcão e Finalizar" on the PIX screen
  // Guarantees single-order creation, switches screen to Caixa, clears cart, and prevents duplicate clicking
  const handlePayAtCounterAndFinalize = async () => {
    // If already submitting or an order has already been finalized in this session, do not duplicate
    if (isSubmittingOrderRef.current || isSubmittingCaixa || hasCompletedOrderSessionRef.current) {
      return;
    }
    if (lastCreatedOrder) {
      setSelectedPayment('Caixa');
      setCheckoutStep('ticket');
      return;
    }
    if (cart.length === 0) {
      if (generatedOrderTicket) {
        setSelectedPayment('Caixa');
        setCheckoutStep('ticket');
      }
      return;
    }

    isSubmittingOrderRef.current = true;
    hasCompletedOrderSessionRef.current = true;
    setIsSubmittingCaixa(true);
    try {
      setSelectedPayment('Caixa');
      const created = createOrder(
        customerName || 'Cliente Totem',
        customerWhatsapp,
        cart,
        cartTotal,
        'Caixa',
        {
          formaPagamentoDetalhe: 'Pagar no Caixa',
          pagamentoPendente: true,
          status: 'Aguardando Pagamento',
          tipoPedido: 'balcao',
          complementosPedido: cartComplements,
        }
      );

      setLastCreatedOrder(created);
      setGeneratedOrderTicket({ senha: created.senha, total: created.total });
      // Clear cart immediately so duplicate orders can never be generated
      setCart([]);
      setCartComplements([]);
      setCheckoutStep('ticket');

      // Stop any pending PIX polling
      setPixPaymentId(null);

      // Automatic printing for Totem (Caixa)
      if (settings.impressoras?.totem?.modo === 'automatica') {
        printOrderReceipt(created, settings, 'totem');
      }
    } catch (err) {
      console.error('Erro ao finalizar pedido no balcão:', err);
      hasCompletedOrderSessionRef.current = false;
    } finally {
      setIsSubmittingCaixa(false);
      isSubmittingOrderRef.current = false;
    }
  };

  const handleResetTotem = () => {
    hasCompletedOrderSessionRef.current = false;
    isSubmittingOrderRef.current = false;
    setLastCreatedOrder(null);
    setCart([]);
    setCartComplements([]);
    setCartComplementsError(null);
    setCustomizingProduct(null);
    setIsCartOpen(false);
    setCheckoutStep(null);
    setCustomerName('');
    setCustomerWhatsapp('');
    setActiveInput('name');
    setGeneratedOrderTicket(null);
    setPixQrCodeUrl('');
    setPixQrCodeBase64('');
    setPixCopyPaste('');
    setPixLoading(false);
    setPixPaymentId(null);
    setPixStatus(null);
    setPixError('');
  };

  // Inactivity timeout handler (Tela de Descanso)
  const timeoutMinutes = settings.totemTempoInatividadeMinutos ?? 4;
  const timeoutMs = (timeoutMinutes > 0 ? timeoutMinutes : 4) * 60 * 1000;

  useEffect(() => {
    if (timeoutMinutes <= 0) return;

    let timer: NodeJS.Timeout;

    const resetInactivityTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        handleResetTotem();
        setIsScreensaverActive(true);
      }, timeoutMs);
    };

    resetInactivityTimer();

    const handleUserInteraction = () => {
      if (isScreensaverActive) {
        setIsScreensaverActive(false);
        handleResetTotem();
      } else {
        resetInactivityTimer();
      }
    };

    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];
    events.forEach((evt) => window.addEventListener(evt, handleUserInteraction, { passive: true }));

    return () => {
      clearTimeout(timer);
      events.forEach((evt) => window.removeEventListener(evt, handleUserInteraction));
    };
  }, [timeoutMs, timeoutMinutes, isScreensaverActive]);

  const keyboardRows = [
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ç'],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
  ];

  return (
    <div className="min-h-screen bg-[#FDFCFB] text-[#1A1A1B] flex flex-col font-sans select-none relative overflow-x-hidden">
      {/* Main Totem Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-8 space-y-8 pb-28">
        {/* Banner de Aviso de Turno Especial ou Pausa */}
        {shiftStatus.mode === 'especial' && (
          <div className="bg-amber-500 text-stone-950 px-5 py-3.5 rounded-2xl shadow-sm flex items-center justify-between gap-3 font-medium text-xs sm:text-sm border border-amber-400">
            <div className="flex items-center gap-2.5">
              <span className="bg-white/25 p-1.5 rounded-xl text-xl">⭐</span>
              <div>
                <strong className="font-bold text-base text-stone-950">Turno Especial</strong>
              </div>
            </div>
            <span className="bg-white text-amber-950 px-3.5 py-1.5 rounded-xl font-extrabold text-xs uppercase tracking-wider shrink-0 shadow-2xs">
              CARDÁPIO ESPECIAL
            </span>
          </div>
        )}

        {shiftStatus.mode === 'pausado' && (
          <div className="bg-stone-800 text-amber-300 px-5 py-3 rounded-2xl shadow-sm flex items-center gap-3 font-medium text-xs sm:text-sm border border-stone-700">
            <span className="text-xl">⏸️</span>
            <div>
              <strong className="font-bold text-white">Atendimento em Pausa Programada:</strong> {shiftStatus.message}
            </div>
          </div>
        )}
        {/* Totem Hero Banner */}
        <section className="relative w-full h-44 sm:h-56 rounded-2xl overflow-hidden shadow-sm border border-stone-200/80 bg-stone-900 flex items-end p-6 text-white">
          {settings.bannerUrl ? (
            <>
              <img
                src={settings.bannerUrl}
                alt="Banner Promocional"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/20" />
            </>
          ) : (
            <div className="absolute inset-0 bg-gradient-to-r from-amber-900 via-stone-900 to-amber-950" />
          )}

          <div className="relative z-10 flex items-center gap-4">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt="Logo"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover border-2 border-amber-400 shadow-md bg-white shrink-0"
              />
            ) : (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-amber-500 text-stone-950 flex items-center justify-center font-serif font-extrabold text-xl border-2 border-amber-400 shadow-md shrink-0">
                {settings.nomeLoja ? settings.nomeLoja.slice(0, 2).toUpperCase() : 'HL'}
              </div>
            )}
            <div>
              <span className="text-[10px] font-extrabold bg-[#D94B2B] text-white px-2.5 py-0.5 rounded uppercase tracking-wider mb-1 inline-block">
                Destaque da Loja
              </span>
              <h2 className="text-2xl sm:text-3xl font-serif font-bold text-white tracking-tight drop-shadow-sm">
                {settings.nomeLoja || 'Sua Loja'}
              </h2>
              <p className="text-xs sm:text-sm text-stone-200 font-medium drop-shadow-xs">
                Faça seu pedido no totem e retire no balcão!
              </p>
            </div>
          </div>
        </section>

        {/* Categories Bar */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#D94B2B] uppercase tracking-widest">Selecione a Categoria</p>
            <span className="text-xs font-medium text-stone-500">
              {activeCategories.length} {activeCategories.length === 1 ? 'categoria' : 'categorias'} ativas
            </span>
          </div>

          <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
            <button
              onClick={() => setSelectedCategoryId('all')}
              className={`px-5 py-2.5 rounded-xl font-semibold text-xs uppercase tracking-wider shrink-0 transition-all flex items-center gap-2 border ${
                selectedCategoryId === 'all'
                  ? 'bg-[#D94B2B] text-white border-[#D94B2B] shadow-xs'
                  : 'bg-white text-stone-800 border-stone-200/90 hover:bg-[#FAF8F5]'
              }`}
            >
              <span>Todos os Itens</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  selectedCategoryId === 'all' ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-600'
                }`}
              >
                {activeProducts.length}
              </span>
            </button>

            {activeCategories.map((cat) => {
              const isSelected = selectedCategoryId === cat.id;
              const count = activeProducts.filter((p) => p.categoriaId === cat.id).length;

              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`px-4 py-2.5 rounded-xl font-semibold text-xs uppercase tracking-wider shrink-0 transition-all flex items-center gap-2.5 border ${
                    isSelected
                      ? 'bg-[#D94B2B] text-white border-[#D94B2B] shadow-xs'
                      : 'bg-white text-stone-800 border-stone-200/90 hover:bg-[#FAF8F5]'
                  }`}
                >
                  {cat.imagem && (
                    <img
                      src={cat.imagem}
                      alt={cat.nome}
                      className="w-6 h-6 rounded-md object-cover border border-stone-200/50"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  )}
                  <span>{cat.nome}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-600'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Categorized Products Display */}
        <section className="space-y-8">
          {selectedCategoryId === 'all' ? (
            /* Grouped View by Category */
            activeCategories.map((cat) => {
              const catProducts = activeProducts.filter((p) => p.categoriaId === cat.id);
              if (catProducts.length === 0) return null;

              return (
                <div key={cat.id} className="space-y-4">
                  {/* Category Header Bar */}
                  <div className="flex items-center justify-between border-b border-stone-200/90 pb-3">
                    <div className="flex items-center gap-3">
                      {cat.imagem && (
                        <img
                          src={cat.imagem}
                          alt={cat.nome}
                          className="w-8 h-8 rounded-lg object-cover border border-stone-200 shadow-2xs"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      )}
                      <div>
                        <h2 className="text-xl font-serif font-bold text-stone-900 leading-none">{cat.nome}</h2>
                        <span className="text-[11px] font-semibold text-stone-400 uppercase tracking-wider">
                          {catProducts.length} {catProducts.length === 1 ? 'item' : 'itens'}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className="text-xs font-semibold text-[#D94B2B] hover:underline cursor-pointer"
                    >
                      Ver apenas {cat.nome} &rarr;
                    </button>
                  </div>

                  {/* Product Cards Grid for this Category */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {catProducts.map((prod) => (
                      <TotemProductCard
                        key={prod.id}
                        product={prod}
                        categoryName={cat.nome}
                        onCustomize={() => handleOpenCustomize(prod)}
                      />
                    ))}
                  </div>
                </div>
              );
            })
          ) : (
            /* Single Category Filtered View */
            (() => {
              const selectedCat = activeCategories.find((c) => c.id === selectedCategoryId);
              const catProducts = activeProducts.filter((p) => p.categoriaId === selectedCategoryId);

              return (
                <div className="space-y-6">
                  {selectedCat && (
                    <div className="flex items-center justify-between border-b border-stone-200/80 pb-4">
                      <div className="flex items-center gap-4">
                        {selectedCat.imagem && (
                          <img
                            src={selectedCat.imagem}
                            alt={selectedCat.nome}
                            className="w-12 h-12 rounded-xl object-cover border border-stone-200 shadow-2xs"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        )}
                        <div>
                          <h2 className="text-2xl font-serif font-bold text-stone-900">{selectedCat.nome}</h2>
                          <p className="text-xs font-semibold text-stone-500 uppercase tracking-widest mt-0.5">
                            {catProducts.length} {catProducts.length === 1 ? 'item disponível' : 'itens disponíveis'}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => setSelectedCategoryId('all')}
                        className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-xs rounded-lg transition-colors border border-stone-200 cursor-pointer"
                      >
                        Mostrar Todos os Itens
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {catProducts.map((prod) => (
                      <TotemProductCard
                        key={prod.id}
                        product={prod}
                        categoryName={selectedCat?.nome || 'Item'}
                        onCustomize={() => handleOpenCustomize(prod)}
                      />
                    ))}
                  </div>

                  {catProducts.length === 0 && (
                    <div className="text-center py-12 bg-white rounded-2xl border border-stone-200">
                      <p className="text-stone-500 text-xs font-medium">Nenhum item disponível nesta categoria.</p>
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </section>
      </main>

      {/* Floating Bottom Cart Bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-6 right-6 z-40">
          <button
            onClick={() => {
              setIsCartOpen(true);
              setCheckoutStep('cart');
            }}
            className="bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold px-6 py-3.5 rounded-xl shadow-lg flex items-center gap-4 text-sm active:scale-95 transition-all border border-red-400/40"
          >
            <div className="relative">
              <ShoppingCart size={20} />
              <span className="absolute -top-2 -right-2 bg-stone-900 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                {cartItemCount}
              </span>
            </div>
            <span className="font-serif text-base">Ver Pedido</span>
            <span className="bg-white/20 px-3 py-1 rounded-lg text-white font-serif font-bold">
              R$ {cartTotal.toFixed(2).replace('.', ',')}
            </span>
          </button>
        </div>
      )}

      {/* Product Customization Modal */}
      {customizingProduct && (
        <div
          onClick={() => setCustomizingProduct(null)}
          className="fixed inset-0 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FDFCFB] text-stone-900 rounded-2xl max-w-lg w-full p-6 shadow-xl border border-stone-200 relative space-y-6 my-8 max-h-[90vh] overflow-y-auto cursor-default"
          >
            <button
              onClick={() => setCustomizingProduct(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-900 p-2 rounded-lg bg-stone-100"
            >
              <X size={18} />
            </button>

            {/* Product Header */}
            <div className="flex gap-4 items-center border-b border-stone-200/80 pb-4">
              {customizingProduct.imagem && (
                <img
                  src={customizingProduct.imagem}
                  alt={customizingProduct.nome}
                  className="w-20 h-20 rounded-xl object-cover border border-stone-200 shrink-0"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                  }}
                />
              )}
              <div className="flex-1">
                <span className="text-[10px] font-semibold text-[#D94B2B] uppercase tracking-widest">Personalizar Item</span>
                <h3 className="text-xl font-serif font-bold text-stone-900">{customizingProduct.nome}</h3>
                <p className="text-xs text-stone-500 leading-relaxed">{customizingProduct.descricao}</p>
                <div className="flex items-center justify-between mt-1">
                  <p className="text-lg font-serif font-bold text-[#D94B2B]">
                    R$ {calculateCustomizedItemUnitPrice().toFixed(2).replace('.', ',')}
                  </p>
                  {isMeiaMeiaMode && secondHalfProduct && (
                    <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full border border-amber-200">
                      {settings.regraCalculoMeiaMeia === 'media' ? 'Preço Médio' : 'Maior Valor'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Pizza Meio a Meio Mode Switcher for Totem */}
            {customizingProduct.permiteMeiaMeia && (
              <div className="border border-amber-200 bg-amber-50/70 p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xl">🍕</span>
                    <span className="text-xs font-bold text-stone-900 uppercase tracking-wider">
                      Tipo da Pizza
                    </span>
                  </div>
                  <span className="text-[10px] font-bold text-amber-900 bg-amber-200/80 px-2.5 py-0.5 rounded-full">
                    Opção Meio a Meio
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMeiaMeiaMode(false);
                      setMeiaMeiaError(null);
                    }}
                    className={`p-3 rounded-xl text-xs font-bold border transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                      !isMeiaMeiaMode
                        ? 'bg-[#D94B2B] text-white border-[#B83214] shadow-sm'
                        : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <span className="text-sm">🍕 Pizza Inteira</span>
                    <span className={`text-[10px] font-normal ${!isMeiaMeiaMode ? 'text-white/90' : 'text-stone-500'}`}>
                      1 Sabor - R$ {getProductChannelPrice(customizingProduct, 'balcao').toFixed(2).replace('.', ',')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsMeiaMeiaMode(true);
                      setMeiaMeiaError(null);
                    }}
                    className={`p-3 rounded-xl text-xs font-bold border transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                      isMeiaMeiaMode
                        ? 'bg-[#D94B2B] text-white border-[#B83214] shadow-sm'
                        : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <span className="text-sm">🍕½ Meio a Meio</span>
                    <span className={`text-[10px] font-normal ${isMeiaMeiaMode ? 'text-white/90' : 'text-stone-500'}`}>
                      {secondHalfProduct
                        ? `R$ ${calculateCustomizedItemUnitPrice().toFixed(2).replace('.', ',')}`
                        : 'Escolha 2 Sabores'}
                    </span>
                  </button>
                </div>

                {isMeiaMeiaMode && (
                  <div className="space-y-3 pt-3 border-t border-amber-200/90">
                    {/* 1st half box */}
                    <div className="bg-white p-3 rounded-xl border border-amber-300 text-xs">
                      <div className="flex items-center justify-between font-bold text-stone-900">
                        <span>1ª Metade: <strong className="text-amber-800">{customizingProduct.nome}</strong></span>
                        <span className="text-stone-500 font-normal">R$ {getProductChannelPrice(customizingProduct, 'balcao').toFixed(2).replace('.', ',')}</span>
                      </div>
                    </div>

                    {/* 2nd half selection */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-stone-900">
                          2ª Metade: {secondHalfProduct ? <strong className="text-amber-800">{secondHalfProduct.nome}</strong> : <span className="text-rose-600 font-bold">* Toque para escolher</span>}
                        </span>
                        {secondHalfProduct && (
                          <button
                            type="button"
                            onClick={() => {
                              setSecondHalfProduct(null);
                              setSecondHalfRemovedIngs([]);
                            }}
                            className="text-[10px] text-rose-600 hover:underline font-bold"
                          >
                            Trocar 2º Sabor
                          </button>
                        )}
                      </div>

                      {/* Search */}
                      <input
                        type="text"
                        value={secondHalfSearch}
                        onChange={(e) => setSecondHalfSearch(e.target.value)}
                        placeholder="Buscar sabor..."
                        className="w-full px-3 py-2 text-xs rounded-xl border border-stone-200 bg-white"
                      />

                      {/* Product list */}
                      <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                        {eligibleSecondHalves.map((p) => {
                          const isSelected = secondHalfProduct?.id === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setSecondHalfProduct(p);
                                setSecondHalfRemovedIngs([]);
                                setMeiaMeiaError(null);
                              }}
                              className={`w-full p-2.5 rounded-xl text-left border transition-all cursor-pointer flex items-center justify-between ${
                                isSelected
                                  ? 'bg-[#D94B2B] text-white border-[#B83214]'
                                  : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                              }`}
                            >
                              <div className="flex-1 min-w-0 pr-2">
                                <p className="text-xs font-bold truncate">{p.nome}</p>
                                <p className={`text-[10px] truncate ${isSelected ? 'text-white/80' : 'text-stone-500'}`}>{p.descricao}</p>
                              </div>
                              <span className={`font-serif font-bold text-xs shrink-0 ${isSelected ? 'text-white' : 'text-[#D94B2B]'}`}>
                                R$ {getProductChannelPrice(p, 'balcao').toFixed(2).replace('.', ',')}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Removable ingredients for 2nd half */}
                      {secondHalfProduct && secondHalfProduct.ingredientesPadraoIds && secondHalfProduct.ingredientesPadraoIds.length > 0 && (
                        <div className="pt-2 border-t border-amber-200/90">
                          <h5 className="text-[11px] font-bold text-stone-700 uppercase tracking-widest mb-1">
                            Remover da 2ª Metade ({secondHalfProduct.nome}):
                          </h5>
                          <div className="grid grid-cols-2 gap-1.5">
                            {secondHalfProduct.ingredientesPadraoIds.map((ingId) => {
                              const ing = ingredients.find((i) => i.id === ingId);
                              if (!ing) return null;
                              const isRemoved = secondHalfRemovedIngs.includes(ing.nome);

                              return (
                                <button
                                  key={ing.id}
                                  onClick={() => handleToggleSecondHalfRemoveDefault(ing.nome)}
                                  type="button"
                                  className={`p-2 rounded-lg border text-[11px] font-medium flex items-center justify-between ${
                                    isRemoved
                                      ? 'bg-rose-50 text-rose-800 border-rose-300 line-through'
                                      : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                                  }`}
                                >
                                  <span>{ing.nome}</span>
                                  {isRemoved ? <X size={12} className="text-rose-600" /> : <Check size={12} className="text-emerald-600" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {meiaMeiaError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl flex items-center gap-2">
                <span>{meiaMeiaError}</span>
              </div>
            )}

            {/* Montar Combo Passo a Passo por Etapas (Estilo Complementos) */}
            {customizingProduct.isCombo && customizingProduct.comboGrupos && customizingProduct.comboGrupos.length > 0 && (
              <ComboChoicesStepper
                comboGrupos={customizingProduct.comboGrupos}
                products={products}
                selections={comboChoiceSelections}
                onChangeSelections={setComboChoiceSelections}
              />
            )}

            {/* Combo Sub-Items Customization */}
            {customizingProduct.isCombo && customizingProduct.comboItens && customizingProduct.comboItens.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-violet-200 pb-2">
                  <h4 className="text-xs font-extrabold text-violet-900 uppercase tracking-widest flex items-center gap-1.5">
                    <Layers size={15} className="text-violet-700" /> Itens inclusos no Combo
                  </h4>
                  <span className="text-[10px] font-bold bg-violet-100 text-violet-800 px-2 py-0.5 rounded-full border border-violet-200">
                    {customizingProduct.comboItens.reduce((acc, i) => acc + (i.quantidade || 1), 0)} itens
                  </span>
                </div>

                <div className="space-y-3">
                  {customizingProduct.comboItens.map((cItem, idx) => {
                    const subProd = products.find((p) => p.id === cItem.produtoId);
                    if (!subProd) return null;
                    const subState = comboSubItemsState.find((s) => s.comboItemId === cItem.id);
                    const allowRemoveIngs = cItem.permitirRemoverIngredientes !== false;
                    const activeGroupIds = cItem.usarComplementos && subProd.gruposComplementosIds
                      ? (cItem.gruposComplementosAtivosIds
                          ? subProd.gruposComplementosIds.filter((id) => cItem.gruposComplementosAtivosIds!.includes(id))
                          : subProd.gruposComplementosIds)
                      : [];

                    return (
                      <div
                        key={cItem.id}
                        className="p-3.5 rounded-xl bg-violet-50/50 border border-violet-200/80 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="bg-violet-600 text-white text-[11px] font-extrabold px-2 py-0.5 rounded-md">
                              {cItem.quantidade}x
                            </span>
                            <div>
                              <p className="text-xs font-bold text-stone-900">{subProd.nome}</p>
                              {subProd.descricao && (
                                <p className="text-[10px] text-stone-500 line-clamp-1">{subProd.descricao}</p>
                              )}
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              cItem.usarComplementos && activeGroupIds.length > 0
                                ? 'bg-violet-100 text-violet-800 border-violet-300'
                                : 'bg-stone-100 text-stone-600 border-stone-200'
                            }`}
                          >
                            {cItem.usarComplementos && activeGroupIds.length > 0
                              ? 'Com Complementos'
                              : 'Item Principal'}
                          </span>
                        </div>

                        {/* Removable ingredients for this sub-product */}
                        {allowRemoveIngs && subProd.ingredientesPadraoIds && subProd.ingredientesPadraoIds.length > 0 && (
                          <div className="space-y-1.5 pt-2 border-t border-violet-200/60">
                            <p className="text-[10px] font-bold text-stone-600 uppercase tracking-wider">
                              Ingredientes Padrão de {subProd.nome} (toque para remover):
                            </p>
                            <div className="grid grid-cols-2 gap-1.5">
                              {subProd.ingredientesPadraoIds.map((ingId) => {
                                const ing = ingredients.find((i) => i.id === ingId);
                                if (!ing) return null;
                                const isRemoved = subState?.ingredientesRemovidos.includes(ing.nome) ?? false;
                                return (
                                  <button
                                    key={ing.id}
                                    type="button"
                                    onClick={() => handleToggleComboSubItemRemoveDefault(cItem.id, ing.nome)}
                                    className={`p-2 rounded-lg border text-[11px] font-medium flex items-center justify-between transition-all ${
                                      isRemoved
                                        ? 'bg-rose-50 text-rose-800 border-rose-300 line-through'
                                        : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                                    }`}
                                  >
                                    <span className="truncate pr-1">{ing.nome}</span>
                                    {isRemoved ? <X size={12} className="text-rose-600 shrink-0" /> : <Check size={12} className="text-emerald-600 shrink-0" />}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Complement groups for this sub-product if usarComplementos is true */}
                        {cItem.usarComplementos && activeGroupIds.length > 0 && (
                          <div className="space-y-3 pt-2 border-t border-violet-200/60">
                            {activeGroupIds.map((grpId) => {
                              const grp = complementGroups.find((g) => g.id === grpId);
                              if (!grp || !grp.ativo) return null;
                              const groupIngs = ingredients.filter((i) => i.grupoId === grp.id && i.ativo);
                              if (groupIngs.length === 0) return null;

                              return (
                                <div key={grp.id} className="space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-bold text-violet-950 uppercase tracking-wider">
                                      {grp.nome} ({subProd.nome})
                                    </span>
                                    <span className="text-[10px] font-bold text-[#D94B2B]">
                                      {grp.obrigatorio ? 'Obrigatório' : 'Opcional'} (Até {grp.maximo})
                                    </span>
                                  </div>
                                  <div className="space-y-1.5">
                                    {groupIngs.map((ing) => {
                                      const ingCount = (subState?.complementosSelecionados || []).filter(
                                        (c) => c.grupoId === grp.id && c.ingredienteId === ing.id
                                      ).length;
                                      const isSelected = ingCount > 0;
                                      const groupSelectedCount = (subState?.complementosSelecionados || []).filter(
                                        (c) => c.grupoId === grp.id
                                      ).length;
                                      const maxAllowed = grp.maximo || 99;
                                      const isMultiQty = maxAllowed > 1;
                                      const isMaxGroupReached = groupSelectedCount >= maxAllowed;

                                      if (isMultiQty) {
                                        return (
                                          <div
                                            key={ing.id}
                                            onClick={() => {
                                              if (ingCount === 0 && !isMaxGroupReached) {
                                                handleUpdateComboSubItemComplementQty(
                                                  cItem.id,
                                                  grp.id,
                                                  grp.nome,
                                                  ing.id,
                                                  ing.nome,
                                                  ing.precoAdicional,
                                                  grp.maximo,
                                                  1
                                                );
                                              }
                                            }}
                                            className={`w-full p-2.5 rounded-lg border text-xs font-medium flex items-center justify-between transition-all ${
                                              isSelected
                                                ? 'bg-violet-50 text-stone-900 border-violet-500 ring-1 ring-violet-400/50'
                                                : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50 cursor-pointer'
                                            }`}
                                          >
                                            <div className="flex flex-col text-left">
                                              <span className="font-semibold text-stone-900">
                                                {ingCount > 0 && (
                                                  <span className="text-violet-700 font-extrabold mr-1">{ingCount}x</span>
                                                )}
                                                {ing.nome}
                                              </span>
                                              {ing.precoAdicional > 0 ? (
                                                <span className="text-[11px] font-bold text-violet-700">
                                                  + R$ {ing.precoAdicional.toFixed(2).replace('.', ',')}
                                                </span>
                                              ) : (
                                                <span className="text-[10px] text-emerald-700 font-semibold">R$ 0,00</span>
                                              )}
                                            </div>
                                            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                              {ingCount > 0 ? (
                                                <div className="flex items-center gap-1.5 bg-white border border-violet-300 rounded-lg px-1 py-0.5 shadow-2xs">
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleUpdateComboSubItemComplementQty(
                                                        cItem.id,
                                                        grp.id,
                                                        grp.nome,
                                                        ing.id,
                                                        ing.nome,
                                                        ing.precoAdicional,
                                                        grp.maximo,
                                                        -1
                                                      )
                                                    }
                                                    className="w-6 h-6 rounded-md bg-stone-100 hover:bg-stone-200 text-stone-800 flex items-center justify-center font-bold cursor-pointer"
                                                  >
                                                    <Minus size={12} />
                                                  </button>
                                                  <span className="w-5 text-center font-extrabold text-xs text-violet-950">
                                                    {ingCount}
                                                  </span>
                                                  <button
                                                    type="button"
                                                    disabled={isMaxGroupReached}
                                                    onClick={() =>
                                                      handleUpdateComboSubItemComplementQty(
                                                        cItem.id,
                                                        grp.id,
                                                        grp.nome,
                                                        ing.id,
                                                        ing.nome,
                                                        ing.precoAdicional,
                                                        grp.maximo,
                                                        1
                                                      )
                                                    }
                                                    className={`w-6 h-6 rounded-md flex items-center justify-center font-bold transition-colors ${
                                                      isMaxGroupReached
                                                        ? 'bg-stone-100 text-stone-300 cursor-not-allowed'
                                                        : 'bg-violet-700 hover:bg-violet-800 text-white cursor-pointer'
                                                    }`}
                                                  >
                                                    <Plus size={12} />
                                                  </button>
                                                </div>
                                              ) : (
                                                <button
                                                  type="button"
                                                  disabled={isMaxGroupReached}
                                                  onClick={() =>
                                                    handleUpdateComboSubItemComplementQty(
                                                      cItem.id,
                                                      grp.id,
                                                      grp.nome,
                                                      ing.id,
                                                      ing.nome,
                                                      ing.precoAdicional,
                                                      grp.maximo,
                                                      1
                                                    )
                                                  }
                                                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-colors ${
                                                    isMaxGroupReached
                                                      ? 'bg-stone-50 text-stone-300 border-stone-200 cursor-not-allowed'
                                                      : 'bg-stone-100 hover:bg-violet-100 text-violet-900 border-stone-200 cursor-pointer'
                                                  }`}
                                                >
                                                  <Plus size={12} /> Adicionar
                                                </button>
                                              )}
                                            </div>
                                          </div>
                                        );
                                      }

                                      return (
                                        <button
                                          key={ing.id}
                                          type="button"
                                          onClick={() =>
                                            handleToggleComboSubItemComplement(
                                              cItem.id,
                                              grp.id,
                                              grp.nome,
                                              ing.id,
                                              ing.nome,
                                              ing.precoAdicional,
                                              grp.maximo
                                            )
                                          }
                                          className={`w-full p-2.5 rounded-lg border text-xs font-medium flex items-center justify-between transition-all ${
                                            isSelected
                                              ? 'bg-violet-700 text-white border-violet-700'
                                              : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                                          }`}
                                        >
                                          <span>{ing.nome}</span>
                                          <div className="flex items-center gap-2">
                                            {ing.precoAdicional > 0 ? (
                                              <span className={`text-[11px] font-bold ${isSelected ? 'text-white' : 'text-violet-700'}`}>
                                                + R$ {ing.precoAdicional.toFixed(2).replace('.', ',')}
                                              </span>
                                            ) : (
                                              <span className="text-[10px] opacity-70">R$ 0,00</span>
                                            )}
                                            <div
                                              className={`w-4 h-4 rounded border flex items-center justify-center ${
                                                isSelected ? 'bg-white text-violet-700 border-white' : 'border-stone-400'
                                              }`}
                                            >
                                              {isSelected && <Check size={11} strokeWidth={3} />}
                                            </div>
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Default Removable Ingredients */}
            {customizingProduct.ingredientesPadraoIds?.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-[11px] font-semibold text-stone-500 uppercase tracking-widest">
                  {isMeiaMeiaMode ? `Ingredientes Padrão da 1ª Metade (${customizingProduct.nome})` : 'Ingredientes Padrão (toque para remover)'}
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  {customizingProduct.ingredientesPadraoIds.map((ingId) => {
                    const ing = ingredients.find((i) => i.id === ingId);
                    if (!ing) return null;
                    const isRemoved = removedDefaultIngs.includes(ing.nome);

                    return (
                      <button
                        key={ing.id}
                        onClick={() => handleToggleRemoveDefault(ing.nome)}
                        type="button"
                        className={`p-3 rounded-lg border text-xs font-medium flex items-center justify-between transition-all ${
                          isRemoved
                            ? 'bg-rose-50 text-rose-800 border-rose-300 line-through'
                            : 'bg-white text-stone-800 border-stone-200 hover:bg-[#FAF8F5]'
                        }`}
                      >
                        <span>{ing.nome}</span>
                        {isRemoved ? <X size={14} className="text-rose-600" /> : <Check size={14} className="text-emerald-600" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Complement Groups */}
            {customizingProduct.gruposComplementosIds?.length > 0 && (
              <div className="space-y-4">
                {customizingProduct.gruposComplementosIds.map((grpId) => {
                  const grp = complementGroups.find((g) => g.id === grpId);
                  if (!grp || !grp.ativo || grp.ativoBalcao === false) return null;

                  const groupIngs = ingredients.filter((i) => i.grupoId === grp.id && i.ativo);

                  return (
                    <div key={grp.id} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[11px] font-semibold text-stone-700 uppercase tracking-widest">
                          {grp.nome}
                        </h4>
                        <span className="text-[11px] font-semibold text-[#D94B2B]">
                          {grp.obrigatorio ? 'Obrigatório' : 'Opcional'} (Escolha até {grp.maximo})
                        </span>
                      </div>

                      <div className="space-y-2">
                        {groupIngs.map((ing) => {
                          const ingCount = selectedComplements.filter(
                            (c) => c.grupoId === grp.id && c.ingredienteId === ing.id
                          ).length;
                          const isSelected = ingCount > 0;
                          const groupSelectedCount = selectedComplements.filter(
                            (c) => c.grupoId === grp.id
                          ).length;
                          const maxAllowed = grp.maximo || 99;
                          const isMultiQty = maxAllowed > 1;
                          const isMaxGroupReached = groupSelectedCount >= maxAllowed;

                          if (isMultiQty) {
                            return (
                              <div
                                key={ing.id}
                                onClick={() => {
                                  if (ingCount === 0 && !isMaxGroupReached) {
                                    handleUpdateComplementQty(
                                      grp.id,
                                      grp.nome,
                                      ing.id,
                                      ing.nome,
                                      ing.precoAdicional,
                                      grp.maximo,
                                      1
                                    );
                                  }
                                }}
                                className={`w-full p-3 rounded-lg border text-xs font-medium flex items-center justify-between transition-all ${
                                  isSelected
                                    ? 'bg-orange-50/90 text-stone-900 border-[#D94B2B] ring-1 ring-[#D94B2B]/40'
                                    : 'bg-white text-stone-800 border-stone-200 hover:bg-[#FAF8F5] cursor-pointer'
                                }`}
                              >
                                <div className="flex flex-col text-left">
                                  <span className="font-semibold text-stone-900">
                                    {ingCount > 0 && (
                                      <span className="text-[#D94B2B] font-extrabold mr-1">{ingCount}x</span>
                                    )}
                                    {ing.nome}
                                  </span>
                                  {ing.precoAdicional > 0 ? (
                                    <span className="text-[11px] font-bold text-[#D94B2B]">
                                      + R$ {ing.precoAdicional.toFixed(2).replace('.', ',')}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-emerald-700 font-semibold">R$ 0,00</span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                  {ingCount > 0 ? (
                                    <div className="flex items-center gap-1.5 bg-white border border-orange-300 rounded-lg px-1 py-0.5 shadow-2xs">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateComplementQty(
                                            grp.id,
                                            grp.nome,
                                            ing.id,
                                            ing.nome,
                                            ing.precoAdicional,
                                            grp.maximo,
                                            -1
                                          )
                                        }
                                        className="w-7 h-7 rounded-md bg-stone-100 hover:bg-stone-200 text-stone-800 flex items-center justify-center font-bold cursor-pointer"
                                      >
                                        <Minus size={13} />
                                      </button>
                                      <span className="w-6 text-center font-extrabold text-xs text-stone-900">
                                        {ingCount}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={isMaxGroupReached}
                                        onClick={() =>
                                          handleUpdateComplementQty(
                                            grp.id,
                                            grp.nome,
                                            ing.id,
                                            ing.nome,
                                            ing.precoAdicional,
                                            grp.maximo,
                                            1
                                          )
                                        }
                                        className={`w-7 h-7 rounded-md flex items-center justify-center font-bold transition-colors ${
                                          isMaxGroupReached
                                            ? 'bg-stone-100 text-stone-300 cursor-not-allowed'
                                            : 'bg-[#D94B2B] hover:bg-[#B83214] text-white cursor-pointer'
                                        }`}
                                      >
                                        <Plus size={13} />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isMaxGroupReached}
                                      onClick={() =>
                                        handleUpdateComplementQty(
                                          grp.id,
                                          grp.nome,
                                          ing.id,
                                          ing.nome,
                                          ing.precoAdicional,
                                          grp.maximo,
                                          1
                                        )
                                      }
                                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-colors ${
                                        isMaxGroupReached
                                          ? 'bg-stone-50 text-stone-300 border-stone-200 cursor-not-allowed'
                                          : 'bg-stone-100 hover:bg-orange-100 text-[#D94B2B] border-stone-200 cursor-pointer'
                                      }`}
                                    >
                                      <Plus size={12} /> Adicionar
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          }

                          return (
                            <button
                              key={ing.id}
                              type="button"
                              onClick={() =>
                                handleToggleComplement(
                                  grp.id,
                                  grp.nome,
                                  ing.id,
                                  ing.nome,
                                  ing.precoAdicional,
                                  grp.maximo
                                )
                              }
                              className={`w-full p-3 rounded-lg border text-xs font-medium flex items-center justify-between transition-all ${
                                isSelected
                                  ? 'bg-[#D94B2B] text-white border-[#D94B2B]'
                                  : 'bg-white text-stone-800 border-stone-200 hover:bg-[#FAF8F5]'
                              }`}
                            >
                              <span>{ing.nome}</span>
                              <div className="flex items-center gap-2">
                                {ing.precoAdicional > 0 ? (
                                  <span className={`text-[11px] font-bold ${isSelected ? 'text-white' : 'text-[#D94B2B]'}`}>
                                    + R$ {ing.precoAdicional.toFixed(2).replace('.', ',')}
                                  </span>
                                ) : (
                                  <span className="text-[11px] opacity-70">R$ 0,00</span>
                                )}
                                <div
                                  className={`w-4 h-4 rounded border flex items-center justify-center ${
                                    isSelected ? 'bg-white text-[#D94B2B] border-white' : 'border-stone-400'
                                  }`}
                                >
                                  {isSelected && <Check size={11} strokeWidth={3} />}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quantity Controls */}
            <div className="flex items-center justify-between pt-4 border-t border-stone-200">
              <span className="text-xs font-semibold text-stone-600 uppercase tracking-widest">Quantidade</span>
              <div className="flex items-center gap-3 bg-white p-1.5 rounded-lg border border-stone-200">
                <button
                  type="button"
                  onClick={() => setItemQuantity((q) => Math.max(1, q - 1))}
                  className="w-7 h-7 rounded bg-stone-100 text-stone-800 font-bold flex items-center justify-center hover:bg-stone-200"
                >
                  <Minus size={12} />
                </button>
                <span className="w-6 text-center font-serif font-bold text-sm">{itemQuantity}</span>
                <button
                  type="button"
                  onClick={() => setItemQuantity((q) => q + 1)}
                  className="w-7 h-7 rounded bg-stone-100 text-stone-800 font-bold flex items-center justify-center hover:bg-stone-200"
                >
                  <Plus size={12} />
                </button>
              </div>
            </div>

            {/* Submit Add to Cart Button */}
            <button
              type="button"
              onClick={handleAddToCart}
              className="w-full py-3.5 rounded-xl bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold text-sm shadow-sm transition-all flex items-center justify-between px-6 uppercase tracking-wider"
            >
              <span>Adicionar ao Pedido</span>
              <span className="font-serif font-bold text-base">
                R$ {(calculateCustomizedItemUnitPrice() * itemQuantity).toFixed(2).replace('.', ',')}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Cart Drawer / Modal */}
      {isCartOpen && checkoutStep === 'cart' && (
        <div
          onClick={() => setIsCartOpen(false)}
          className="fixed inset-0 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FDFCFB] text-stone-900 rounded-2xl max-w-lg w-full p-6 shadow-xl border border-stone-200 relative space-y-5 max-h-[90vh] overflow-y-auto cursor-default"
          >
            <button
              onClick={() => setIsCartOpen(false)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-900 p-2 rounded-lg bg-stone-100"
            >
              <X size={18} />
            </button>

            <h2 className="text-xl font-serif font-bold text-stone-900 flex items-center gap-2">
              <ShoppingCart size={20} className="text-[#D94B2B]" /> Seu Pedido
            </h2>

            {/* Item List */}
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div key={item.id} className="p-4 bg-white rounded-xl border border-stone-200/90 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="font-serif font-bold text-sm text-stone-900">{item.nomeProduto}</h4>
                        {item.isCombo && (
                          <span className="text-[10px] font-bold bg-violet-100 text-violet-900 px-2 py-0.5 rounded-full border border-violet-200 flex items-center gap-1">
                            <Layers size={10} /> Combo
                          </span>
                        )}
                        {item.isMeiaMeia && (
                          <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full border border-amber-200">
                            🍕 2 Sabores
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#D94B2B] font-semibold">
                        R$ {getOrderItemUnitTotal(item).toFixed(2).replace('.', ',')} cada
                      </p>
                    </div>
                    <button
                      onClick={() => handleRemoveFromCart(item.id)}
                      className="text-stone-400 hover:text-rose-600 p-1"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  {item.isCombo && item.comboSubItens && item.comboSubItens.length > 0 && (
                    <div className="text-xs text-stone-700 bg-violet-50/70 p-2.5 rounded-xl border border-violet-200/80 space-y-1.5">
                      {item.comboSubItens.map((sub, sIdx) => (
                        <div key={sIdx} className="space-y-0.5">
                          <p className="font-bold text-violet-950">
                            • {sub.quantidade}x {sub.nomeProduto}
                          </p>
                          {sub.ingredientesRemovidos && sub.ingredientesRemovidos.length > 0 && (
                            <p className="text-rose-600 text-[11px] pl-3 font-medium">
                              ❌ Sem: {sub.ingredientesRemovidos.join(', ')}
                            </p>
                          )}
                          {sub.complementosSelecionados && sub.complementosSelecionados.length > 0 && (
                            <p className="text-emerald-700 text-[11px] pl-3 font-medium">
                              ✅ + {sub.complementosSelecionados.map((c) => `${c.ingredienteNome}${Number(c.preco) > 0 ? ` (+R$ ${Number(c.preco).toFixed(2).replace('.', ',')})` : ''}`).join(', ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {item.isMeiaMeia && item.meia1 && item.meia2 && (
                    <div className="text-xs text-stone-700 bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/80 space-y-1">
                      <p>• <strong>½ {item.meia1.nome}</strong> (R$ {item.meia1.precoOriginal.toFixed(2).replace('.', ',')})</p>
                      {item.meia1.ingredientesRemovidos && item.meia1.ingredientesRemovidos.length > 0 && (
                        <p className="text-rose-600 text-[11px] pl-3 font-medium">Sem: {item.meia1.ingredientesRemovidos.join(', ')}</p>
                      )}
                      <p>• <strong>½ {item.meia2.nome}</strong> (R$ {item.meia2.precoOriginal.toFixed(2).replace('.', ',')})</p>
                      {item.meia2.ingredientesRemovidos && item.meia2.ingredientesRemovidos.length > 0 && (
                        <p className="text-rose-600 text-[11px] pl-3 font-medium">Sem: {item.meia2.ingredientesRemovidos.join(', ')}</p>
                      )}
                      <p className="text-[10px] text-stone-500 italic pt-1 border-t border-amber-200/60">
                        Regra: {item.tipoCalculoMeia === 'media' ? 'Valor Médio' : 'Maior Valor'}
                      </p>
                    </div>
                  )}

                  {!item.isMeiaMeia && item.ingredientesRemovidos.length > 0 && (
                    <p className="text-xs text-rose-700 font-medium">
                      ❌ Sem: {item.ingredientesRemovidos.join(', ')}
                    </p>
                  )}

                  {item.complementosSelecionados.length > 0 && (
                    <p className="text-xs text-emerald-700 font-medium">
                      ✅ + {item.complementosSelecionados.map((c) => `${c.ingredienteNome}${Number(c.preco) > 0 ? ` (+R$ ${Number(c.preco).toFixed(2).replace('.', ',')})` : ''}`).join(', ')}
                    </p>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                    <div className="flex items-center gap-2 bg-stone-100 px-2 py-1 rounded-md">
                      <button
                        onClick={() => handleUpdateCartQuantity(item.id, -1)}
                        className="text-stone-600 hover:text-stone-900 p-1"
                      >
                        <Minus size={11} />
                      </button>
                      <span className="font-bold text-xs px-2">{item.quantidade}</span>
                      <button
                        onClick={() => handleUpdateCartQuantity(item.id, 1)}
                        className="text-stone-600 hover:text-stone-900 p-1"
                      >
                        <Plus size={11} />
                      </button>
                    </div>
                    <span className="font-serif font-bold text-sm text-stone-900">
                      R$ {getOrderItemTotal(item).toFixed(2).replace('.', ',')}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Complementos de Final do Pedido (Exibir na Sacola / Checkout) */}
            {checkoutComplementGroups.length > 0 && (
              <div className="space-y-4 pt-3 border-t border-stone-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers size={14} className="text-[#D94B2B]" /> Adicionais / Opções do Pedido
                  </span>
                </div>

                {cartComplementsError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold">
                    {cartComplementsError}
                  </div>
                )}

                {checkoutComplementGroups.map((grp) => {
                  const groupIngs = ingredients.filter((i) => i.grupoId === grp.id && i.ativo);
                  const selectedInGroup = cartComplements.filter((c) => c.grupoId === grp.id);
                  const minReq = grp.minimo && grp.minimo > 0 ? grp.minimo : grp.obrigatorio ? 1 : 0;
                  const maxAllowed = grp.maximo || 99;
                  const isMultiQty = maxAllowed > 1;
                  const isMaxGroupReached = selectedInGroup.length >= maxAllowed;

                  return (
                    <div
                      key={grp.id}
                      className="p-3.5 rounded-xl border border-stone-200 bg-white space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-xs text-stone-900">{grp.nome}</h4>
                          <p className="text-[11px] text-stone-500">
                            {minReq > 0
                              ? `Escolha de ${minReq} até ${grp.maximo} ${grp.maximo === 1 ? 'opção' : 'opções'}`
                              : `Opcional • Escolha até ${grp.maximo} ${grp.maximo === 1 ? 'opção' : 'opções'}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {selectedInGroup.length > 0 && (
                            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-orange-100 text-[#D94B2B] border border-orange-300">
                              {selectedInGroup.length}/{grp.maximo}
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                              grp.obrigatorio || minReq > 0
                                ? selectedInGroup.length >= minReq
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                                : 'bg-stone-100 text-stone-600'
                            }`}
                          >
                            {grp.obrigatorio || minReq > 0
                              ? selectedInGroup.length >= minReq
                                ? 'Concluído'
                                : 'Obrigatório'
                              : 'Opcional'}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        {groupIngs.map((ing) => {
                          const ingCount = selectedInGroup.filter((c) => c.ingredienteId === ing.id).length;
                          const isSelected = ingCount > 0;

                          if (isMultiQty) {
                            return (
                              <div
                                key={ing.id}
                                onClick={() => {
                                  if (ingCount === 0 && !isMaxGroupReached) {
                                    handleUpdateCartComplementQuantity(grp, ing, 1);
                                  }
                                }}
                                className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between ${
                                  isSelected
                                    ? 'border-[#D94B2B] bg-orange-50/80 text-stone-900 ring-1 ring-[#D94B2B]/40'
                                    : 'border-stone-200 bg-stone-50/70 hover:bg-stone-100 text-stone-800 cursor-pointer'
                                }`}
                              >
                                <div className="flex flex-col">
                                  <span className="text-xs font-semibold text-stone-900">
                                    {ingCount > 0 && (
                                      <span className="text-[#D94B2B] font-extrabold mr-1">{ingCount}x</span>
                                    )}
                                    {ing.nome}
                                  </span>
                                  {ing.precoAdicional > 0 ? (
                                    <span className="text-[11px] font-bold text-[#D94B2B]">
                                      + R$ {ing.precoAdicional.toFixed(2).replace('.', ',')} cada
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-semibold text-emerald-700">R$ 0,00</span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                                  {ingCount > 0 ? (
                                    <div className="flex items-center gap-1.5 bg-white border border-orange-300 rounded-lg px-1 py-0.5 shadow-2xs">
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateCartComplementQuantity(grp, ing, -1)}
                                        className="w-7 h-7 rounded-md bg-stone-100 hover:bg-stone-200 text-stone-800 flex items-center justify-center font-bold cursor-pointer"
                                      >
                                        <Minus size={13} />
                                      </button>
                                      <span className="w-6 text-center font-extrabold text-xs text-stone-900">
                                        {ingCount}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={isMaxGroupReached}
                                        onClick={() => handleUpdateCartComplementQuantity(grp, ing, 1)}
                                        className={`w-7 h-7 rounded-md flex items-center justify-center font-bold transition-colors ${
                                          isMaxGroupReached
                                            ? 'bg-stone-100 text-stone-300 cursor-not-allowed'
                                            : 'bg-[#D94B2B] hover:bg-[#B83214] text-white cursor-pointer'
                                        }`}
                                      >
                                        <Plus size={13} />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isMaxGroupReached}
                                      onClick={() => handleUpdateCartComplementQuantity(grp, ing, 1)}
                                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-colors ${
                                        isMaxGroupReached
                                          ? 'bg-stone-50 text-stone-300 border-stone-200 cursor-not-allowed'
                                          : 'bg-white hover:bg-orange-100 text-[#D94B2B] border-stone-200 cursor-pointer shadow-2xs'
                                      }`}
                                    >
                                      <Plus size={12} /> Adicionar
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          }

                          return (
                            <button
                              key={ing.id}
                              type="button"
                              onClick={() => handleToggleCartComplement(grp, ing)}
                              className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                                isSelected
                                  ? 'border-[#D94B2B] bg-orange-50/80 text-stone-900'
                                  : 'border-stone-200 bg-stone-50/70 hover:bg-stone-100 text-stone-800'
                              }`}
                            >
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={`w-4 h-4 rounded flex items-center justify-center border ${
                                    isSelected
                                      ? 'bg-[#D94B2B] border-[#D94B2B] text-white'
                                      : 'border-stone-300 bg-white'
                                  }`}
                                >
                                  {isSelected && <Check size={11} strokeWidth={3} />}
                                </div>
                                <span className="text-xs font-medium">{ing.nome}</span>
                              </div>
                              {ing.precoAdicional > 0 ? (
                                <span className="text-xs font-semibold text-[#D94B2B]">
                                  + R$ {ing.precoAdicional.toFixed(2).replace('.', ',')}
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                                  R$ 0,00
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Total Footer */}
            <div className="border-t border-stone-200 pt-4 flex items-center justify-between">
              <span className="font-semibold text-xs text-stone-500 uppercase tracking-widest">Total do Pedido</span>
              <span className="text-2xl font-serif font-bold text-[#D94B2B]">
                R$ {cartTotal.toFixed(2).replace('.', ',')}
              </span>
            </div>

            <button
              onClick={() => {
                setCartComplementsError(null);
                for (const grp of checkoutComplementGroups) {
                  if (grp.obrigatorio || (grp.minimo && grp.minimo > 0)) {
                    const minReq = grp.minimo && grp.minimo > 0 ? grp.minimo : 1;
                    const count = cartComplements.filter((c) => c.grupoId === grp.id).length;
                    if (count < minReq) {
                      setCartComplementsError(`Por favor, responda a opção obrigatória: "${grp.nome}".`);
                      return;
                    }
                  }
                }
                setActiveInput('name');
                setCheckoutStep('data');
              }}
              className="w-full py-3.5 rounded-xl bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold text-sm shadow-sm transition-all uppercase tracking-wider cursor-pointer"
            >
              Avançar para Identificação
            </button>
          </div>
        </div>
      )}

      {/* Customer Data & Keyboard Modal */}
      {isCartOpen && checkoutStep === 'data' && (
        <div
          onClick={() => setIsCartOpen(false)}
          className="fixed inset-0 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FDFCFB] text-stone-900 rounded-2xl max-w-md w-full shadow-xl border border-stone-200 overflow-hidden cursor-default"
          >
            <div className="bg-[#18181B] text-white px-6 py-4 flex items-center justify-between border-b border-stone-800">
              <button
                onClick={() => {
                  if (activeInput === 'whatsapp') {
                    setActiveInput('name');
                  } else {
                    setCheckoutStep('cart');
                  }
                }}
                className="text-stone-300 hover:text-white p-1"
              >
                <ArrowLeft size={18} />
              </button>
              <h3 className="text-base font-serif font-bold text-white">Identificação do Cliente</h3>
              <button onClick={() => setIsCartOpen(false)} className="text-stone-300 hover:text-white p-1">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-600 uppercase tracking-widest mb-1.5">
                  Seu nome <span className="text-[#D94B2B]">*</span>
                </label>
                <input
                  type="text"
                  readOnly
                  onClick={() => setActiveInput('name')}
                  value={customerName}
                  placeholder="Toque para digitar seu nome"
                  className={`w-full px-4 py-2.5 rounded-lg border font-medium text-stone-900 bg-white text-sm focus:outline-hidden ${
                    activeInput === 'name' ? 'ring-2 ring-[#D94B2B] border-[#D94B2B]' : 'border-stone-300'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 uppercase tracking-widest mb-1.5">
                  WhatsApp (opcional)
                </label>
                <input
                  type="text"
                  readOnly
                  onClick={() => setActiveInput('whatsapp')}
                  value={customerWhatsapp}
                  placeholder="(00) 00000-0000"
                  className={`w-full px-4 py-2.5 rounded-lg border font-medium text-stone-900 bg-white text-sm focus:outline-hidden ${
                    activeInput === 'whatsapp' ? 'ring-2 ring-[#D94B2B] border-[#D94B2B]' : 'border-stone-300'
                  }`}
                />
              </div>

              {/* Touch Keyboard */}
              {activeInput === 'whatsapp' ? (
                /* Numeric Keypad for WhatsApp */
                <div className="bg-stone-100 p-3 rounded-xl border border-stone-200 space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-stone-500 px-1 mb-1">
                    <span>Teclado Numérico</span>
                    <span className="text-[#D94B2B] flex items-center gap-1 font-bold">
                      <Check size={11} /> Digite o WhatsApp (Opcional)
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 max-w-xs mx-auto">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
                      <button
                        key={num}
                        onClick={() => handleKeyPress(num)}
                        className="h-10 rounded-lg bg-white hover:bg-stone-200 active:bg-[#D94B2B] active:text-white text-stone-900 font-bold text-sm border border-stone-200/90 shadow-2xs flex items-center justify-center transition-colors"
                      >
                        {num}
                      </button>
                    ))}
                    <button
                      onClick={() => handleKeyPress('CLEAR')}
                      className="h-10 rounded-lg bg-stone-200 hover:bg-stone-300 active:bg-stone-400 text-stone-700 font-semibold text-xs border border-stone-300 flex items-center justify-center"
                    >
                      Limpar
                    </button>
                    <button
                      onClick={() => handleKeyPress('0')}
                      className="h-10 rounded-lg bg-white hover:bg-stone-200 active:bg-[#D94B2B] active:text-white text-stone-900 font-bold text-sm border border-stone-200/90 shadow-2xs flex items-center justify-center transition-colors"
                    >
                      0
                    </button>
                    <button
                      onClick={() => handleKeyPress('BACKSPACE')}
                      className="h-10 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-900 font-semibold text-xs border border-rose-200 flex items-center justify-center gap-1"
                    >
                      <Delete size={13} /> Apagar
                    </button>
                  </div>
                </div>
              ) : (
                /* QWERTY Alphabetic Keyboard for Name */
                <div className="bg-stone-100 p-3 rounded-xl border border-stone-200 space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-stone-500 px-1 mb-1">
                    <span>Teclado Touch</span>
                    <span className="text-[#D94B2B] flex items-center gap-1 font-bold">
                      <Check size={11} /> Digite seu Nome
                    </span>
                  </div>

                  {keyboardRows.map((row, rIdx) => (
                    <div key={rIdx} className="flex justify-center gap-1">
                      {row.map((key) => (
                        <button
                          key={key}
                          onClick={() => handleKeyPress(key)}
                          className="w-8 h-9 rounded bg-white hover:bg-stone-200 active:bg-[#D94B2B] active:text-white text-stone-900 font-semibold text-xs border border-stone-200/90 shadow-2xs flex items-center justify-center transition-colors"
                        >
                          {isShiftKey ? key.toUpperCase() : key}
                        </button>
                      ))}
                    </div>
                  ))}

                  <div className="flex justify-center gap-1 pt-1">
                    <button
                      onClick={() => setIsShiftKey(!isShiftKey)}
                      className={`px-3 h-9 rounded font-semibold text-xs border ${
                        isShiftKey ? 'bg-[#D94B2B] text-white border-[#D94B2B]' : 'bg-white text-stone-700 border-stone-200'
                      }`}
                    >
                      ⇧
                    </button>
                    <button
                      onClick={() => handleKeyPress('SPACE')}
                      className="flex-1 h-9 rounded bg-white hover:bg-stone-200 text-stone-900 font-semibold text-xs border border-stone-200 shadow-2xs"
                    >
                      Espaço
                    </button>
                    <button
                      onClick={() => handleKeyPress('BACKSPACE')}
                      className="px-3 h-9 rounded bg-rose-100 hover:bg-rose-200 text-rose-900 font-semibold text-xs border border-rose-200 flex items-center gap-1"
                    >
                      <Delete size={13} /> Apagar
                    </button>
                  </div>
                </div>
              )}

              <button
                onClick={() => {
                  if (activeInput === 'name') {
                    if (!customerName.trim()) return;
                    setActiveInput('whatsapp');
                  } else {
                    setCheckoutStep('payment');
                  }
                }}
                disabled={activeInput === 'name' ? !customerName.trim() : false}
                className="w-full py-3.5 rounded-xl bg-[#D94B2B] hover:bg-[#B83214] disabled:opacity-50 text-white font-semibold text-sm shadow-sm transition-all uppercase tracking-wider flex items-center justify-center gap-2"
              >
                {activeInput === 'name' ? 'Avançar' : 'Avançar para Pagamento'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Selection Modal */}
      {isCartOpen && checkoutStep === 'payment' && (
        <div
          onClick={() => setIsCartOpen(false)}
          className="fixed inset-0 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FDFCFB] text-stone-900 rounded-2xl max-w-md w-full shadow-xl border border-stone-200 overflow-hidden cursor-default"
          >
            <div className="bg-[#18181B] text-white px-6 py-4 flex items-center justify-between border-b border-stone-800">
              <button
                onClick={() => setCheckoutStep('data')}
                className="text-stone-300 hover:text-white p-1"
              >
                <ArrowLeft size={18} />
              </button>
              <h3 className="text-base font-serif font-bold text-white">Forma de Pagamento</h3>
              <button onClick={() => setIsCartOpen(false)} className="text-stone-300 hover:text-white p-1">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-6 text-center">
              <div>
                <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-widest mb-1">Total a Pagar</p>
                <p className="text-3xl font-serif font-bold text-[#D94B2B]">
                  R$ {cartTotal.toFixed(2).replace('.', ',')}
                </p>
              </div>

              <div className="space-y-3">
                {(settings.totemAceitaPix ?? true) && (
                  <button
                    onClick={() => {
                      setSelectedPayment('PIX');
                      handleConfirmOrder('PIX');
                    }}
                    className="w-full p-4 rounded-xl bg-white text-stone-900 font-medium border border-stone-200 hover:border-[#D94B2B] hover:bg-[#FAF8F5] transition-all flex items-center gap-4 text-left shadow-2xs group"
                  >
                    <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-center shrink-0">
                      <QrCode size={20} />
                    </div>
                    <div>
                      <span className="block font-serif font-bold text-stone-900 text-sm group-hover:text-[#D94B2B]">
                        Pagar com PIX
                      </span>
                      <span className="block text-xs text-stone-500">
                        Escaneie o QR Code no seu banco
                      </span>
                    </div>
                  </button>
                )}

                {(settings.totemAceitaPagarNoCaixa ?? true) && (
                  <button
                    onClick={() => {
                      setSelectedPayment('Caixa');
                      handleConfirmOrder('Caixa');
                    }}
                    className="w-full p-4 rounded-xl bg-white text-stone-900 font-medium border border-stone-200 hover:border-[#D94B2B] hover:bg-[#FAF8F5] transition-all flex items-center gap-4 text-left shadow-2xs group"
                  >
                    <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
                      <Printer size={20} />
                    </div>
                    <div>
                      <span className="block font-serif font-bold text-stone-900 text-sm group-hover:text-[#D94B2B]">
                        Pagar no Caixa
                      </span>
                      <span className="block text-xs text-stone-500">
                        Retire seu ticket e pague no balcão
                      </span>
                    </div>
                  </button>
                )}

                {!(settings.totemAceitaPix ?? true) && !(settings.totemAceitaPagarNoCaixa ?? true) && (
                  <div className="p-4 bg-stone-100 rounded-xl text-stone-500 text-xs font-semibold">
                    Nenhuma forma de pagamento habilitada no Totem momento.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ticket Printed / Success Modal */}
      {checkoutStep === 'ticket' && generatedOrderTicket && (
        <div
          onClick={handleResetTotem}
          className="fixed inset-0 bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FDFCFB] text-stone-900 rounded-2xl max-w-sm w-full shadow-2xl border border-stone-200 overflow-hidden cursor-default"
          >
            <div className="bg-[#18181B] text-white px-6 py-4 text-center border-b border-stone-800">
              <h3 className="text-lg font-serif font-bold text-white">
                {selectedPayment === 'PIX' ? 'Pagamento PIX Gerado' : 'Pedido Confirmado'}
              </h3>
            </div>

            <div className="p-6 space-y-5 text-center">
              <div className="bg-amber-50/80 text-stone-900 p-6 rounded-xl border border-amber-200 shadow-2xs space-y-2">
                <p className="text-[10px] font-semibold text-stone-500 uppercase tracking-widest">Seu Número do Pedido</p>
                <p className="text-5xl font-serif font-bold text-[#D94B2B]">{generatedOrderTicket.senha}</p>
                <p className="text-xs font-semibold text-stone-700">
                  Total: R$ {generatedOrderTicket.total.toFixed(2).replace('.', ',')}
                </p>
              </div>

              {selectedPayment === 'PIX' ? (
                <div className="space-y-3 bg-stone-100 p-4 rounded-xl border border-stone-200">
                  {pixLoading ? (
                    <div className="py-8 flex flex-col items-center justify-center gap-2">
                      <Loader2 className="animate-spin text-[#D94B2B]" size={32} />
                      <p className="text-xs font-semibold text-stone-600">Gerando QR Code PIX Mercado Pago...</p>
                    </div>
                  ) : pixStatus === 'approved' ? (
                    <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-center space-y-2">
                      <div className="w-12 h-12 bg-emerald-500 text-white rounded-full mx-auto flex items-center justify-center shadow-xs">
                        <CheckCircle2 size={28} />
                      </div>
                      <p className="text-xs font-bold text-emerald-950 uppercase tracking-wide">
                        Pagamento Aprovado com Sucesso!
                      </p>
                      <p className="text-[11px] text-emerald-800 leading-snug">
                        Seu pedido <strong>#{generatedOrderTicket.senha}</strong> foi enviado para a cozinha.
                      </p>
                    </div>
                  ) : pixError ? (
                    <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-center space-y-1.5">
                      <p className="text-xs font-bold text-rose-800">Atenção no PIX Mercado Pago</p>
                      <p className="text-[11px] text-rose-700 leading-snug">{pixError}</p>
                      <p className="text-[10px] text-stone-500 pt-1">
                        Pague no balcão apresentando seu número de pedido <strong>#{generatedOrderTicket.senha}</strong>
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="w-44 h-44 bg-white p-2 rounded-xl mx-auto flex items-center justify-center border border-stone-300 shadow-xs relative">
                        {pixQrCodeBase64 ? (
                          <img
                            src={pixQrCodeBase64}
                            alt="QR Code PIX Mercado Pago"
                            className="w-full h-full object-contain rounded-lg"
                          />
                        ) : pixQrCodeUrl ? (
                          <img
                            src={pixQrCodeUrl}
                            alt="QR Code PIX"
                            className="w-full h-full object-contain rounded-lg"
                          />
                        ) : (
                          <QrCode size={110} className="text-stone-900" />
                        )}
                      </div>

                      {pixCopyPaste && (
                        <div className="space-y-3 pt-1">
                          {/* 1. SEÇÃO EXCLUSIVA E SEPARADA: PIX COPIA E COLA */}
                          <div className="p-3 bg-white rounded-xl border border-stone-300 shadow-2xs space-y-2 text-left">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-stone-800 flex items-center gap-1.5 uppercase tracking-wide">
                                <Copy size={13} className="text-[#D94B2B]" />
                                PIX Copia e Cola
                              </span>
                              <span className="text-[10px] text-stone-400 font-semibold">Código para app do banco</span>
                            </div>

                            {/* Campo de exibição e seleção direta do código */}
                            <div className="relative">
                              <input
                                type="text"
                                readOnly
                                value={pixCopyPaste}
                                onClick={(e) => {
                                  (e.target as HTMLInputElement).select();
                                  handleCopyPixCode();
                                }}
                                className="w-full bg-stone-50 hover:bg-stone-100 text-stone-700 text-[11px] font-mono px-2.5 py-1.5 rounded-lg border border-stone-200 cursor-pointer truncate focus:outline-none focus:ring-1 focus:ring-[#D94B2B]"
                                title="Toque para selecionar e copiar"
                              />
                            </div>

                            <button
                              type="button"
                              onClick={handleCopyPixCode}
                              className={`w-full py-2.5 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer ${
                                copiedPix
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  : 'bg-stone-900 hover:bg-black text-white'
                              }`}
                            >
                              {copiedPix ? (
                                <>
                                  <Check size={15} className="stroke-[3]" />
                                  <span>Código PIX Copiado com Sucesso!</span>
                                </>
                              ) : (
                                <>
                                  <Copy size={14} />
                                  <span>Copiar Código PIX (Copia e Cola)</span>
                                </>
                              )}
                            </button>
                          </div>

                          {/* 2. SEPARADOR VISUAL */}
                          <div className="relative flex items-center justify-center py-0.5">
                            <div className="border-t border-stone-300/80 w-full"></div>
                            <span className="bg-stone-100 px-3 text-[10px] font-bold text-stone-500 uppercase tracking-wider shrink-0">
                              ou no seu celular
                            </span>
                            <div className="border-t border-stone-300/80 w-full"></div>
                          </div>

                          {/* 3. SEÇÃO SEPARADA: RECEBER VIA WHATSAPP */}
                          <div className="p-3 bg-stone-900 text-white rounded-xl border border-stone-800 space-y-2 text-left shadow-2xs">
                            <div className="space-y-0.5">
                              <label className="block text-[11px] font-bold text-emerald-400 flex items-center gap-1.5 uppercase tracking-wide">
                                <MessageSquare size={13} className="text-emerald-400" />
                                Receber Copia e Cola via WhatsApp
                              </label>
                              <p className="text-[10px] text-stone-300 leading-tight">
                                Receba o código PIX no WhatsApp enviado em mensagem separada para copiar com 1 toque no celular
                              </p>
                            </div>

                            <div className="flex gap-2 pt-0.5">
                              <input
                                type="text"
                                placeholder="DDD + WhatsApp (ex: 11999998888)"
                                value={customerWhatsapp}
                                onChange={(e) => setCustomerWhatsapp(e.target.value)}
                                className="flex-1 bg-stone-950 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-stone-500 focus:outline-none focus:border-emerald-500 font-mono"
                              />
                              <button
                                type="button"
                                disabled={totemSendingWa || !customerWhatsapp.trim()}
                                onClick={handleTotemSendPixWhatsApp}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer shadow-xs"
                              >
                                {totemSendingWa ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                                <span>Enviar</span>
                              </button>
                            </div>

                            {totemWaMsg && (
                              <p className="text-[10px] font-semibold text-emerald-400 text-center pt-0.5 animate-fade-in flex items-center justify-center gap-1">
                                <CheckCircle2 size={12} />
                                <span>{totemWaMsg}</span>
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-center gap-1.5 text-xs text-amber-900 font-semibold bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                        <Loader2 className="animate-spin text-amber-600" size={15} />
                        <span>Aguardando confirmação do pagamento...</span>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <p className="text-xs text-stone-600">
                  Dirija-se ao balcão com o número do pedido para efetuar o pagamento.
                </p>
              )}

              {/* Print Button for Totem - Only if PIX is approved or payment is non-PIX */}
              {(selectedPayment !== 'PIX' || pixStatus === 'approved') &&
                lastCreatedOrder &&
                settings.impressoras?.totem?.modo !== 'desativado' && (
                  <button
                    type="button"
                    onClick={() => printOrderReceipt(lastCreatedOrder, settings, 'totem')}
                    className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-2 uppercase tracking-wider"
                  >
                    <Printer size={16} /> Imprimir Comprovante / Pedido
                  </button>
                )}

              {/* Conditional Action Buttons */}
              {selectedPayment === 'PIX' ? (
                pixStatus === 'approved' ? (
                  <button
                    onClick={handleResetTotem}
                    className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 uppercase tracking-wider"
                  >
                    <Check size={18} strokeWidth={2.5} /> Finalizar
                  </button>
                ) : (
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsCartOpen(true);
                        setCheckoutStep('cart');
                      }}
                      className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-2 uppercase tracking-wider cursor-pointer"
                    >
                      <ShoppingCart size={16} /> Editar Carrinho / Continuar Comprando
                    </button>

                    <button
                      onClick={() => setCheckoutStep('payment')}
                      className="w-full py-3 rounded-xl bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold text-xs shadow-sm transition-all flex items-center justify-center gap-2 uppercase tracking-wider"
                    >
                      <RefreshCw size={15} /> Trocar Modo de Pagamento
                    </button>

                    <button
                      type="button"
                      disabled={isSubmittingCaixa || Boolean(lastCreatedOrder) || hasCompletedOrderSessionRef.current}
                      onClick={handlePayAtCounterAndFinalize}
                      className="w-full py-3.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold text-xs shadow-sm transition-all flex items-center justify-center gap-2 uppercase tracking-wider cursor-pointer border border-stone-800 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isSubmittingCaixa ? (
                        <>
                          <Loader2 size={15} className="animate-spin text-amber-400" />
                          <span>Finalizando Pedido no Balcão...</span>
                        </>
                      ) : (
                        <>
                          <Store size={16} className="text-amber-400" />
                          <span>Pagar no Balcão e Finalizar</span>
                        </>
                      )}
                    </button>
                  </div>
                )
              ) : (
                <div className="space-y-2 pt-1">
                  <button
                    onClick={handleResetTotem}
                    className="w-full py-3.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold text-xs shadow-sm transition-all flex items-center justify-center gap-2 uppercase tracking-wider"
                  >
                    <Check size={16} strokeWidth={2.5} /> Finalizar
                  </button>

                  <button
                    onClick={() => setCheckoutStep('payment')}
                    className="w-full py-2 text-stone-600 hover:text-stone-900 text-xs font-medium transition-colors text-center"
                  >
                    Trocar Modo de Pagamento
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TELA DE DESCANSO / SCREENSAVER DO TOTEM */}
      {isScreensaverActive && (
        <div
          onClick={() => {
            setIsScreensaverActive(false);
            handleResetTotem();
          }}
          className="fixed inset-0 z-50 bg-stone-950 text-white flex flex-col justify-between p-6 md:p-12 cursor-pointer select-none overflow-hidden"
        >
          <style>{`
            @keyframes totemMarquee {
              0% { transform: translateX(0%); }
              100% { transform: translateX(-50%); }
            }
            .animate-totem-marquee {
              display: flex;
              width: 200%;
              animation: totemMarquee 25s linear infinite;
            }
          `}</style>

          {/* Background Image Banner if exists */}
          {settings.bannerUrl ? (
            <div className="absolute inset-0 z-0 opacity-30">
              <img
                src={settings.bannerUrl}
                alt="Banner Totem"
                className="w-full h-full object-cover scale-105 transition-transform duration-10000 ease-linear animate-pulse"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/80 to-stone-950/60" />
            </div>
          ) : (
            <div className="absolute inset-0 z-0 bg-gradient-to-br from-stone-900 via-amber-950/30 to-stone-950">
              <div className="absolute -top-32 -left-32 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl" />
              <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl" />
            </div>
          )}

          {/* Top Info Bar */}
          <div className="relative z-10 flex items-center justify-between w-full max-w-5xl mx-auto">
            <div className="flex items-center gap-2.5 bg-stone-900/80 backdrop-blur-md px-4 py-2 rounded-full border border-stone-800">
              <span className="w-3 h-3 rounded-full bg-emerald-500 animate-ping" />
              <span className="text-xs font-bold tracking-wider text-stone-300 uppercase">Totem de Autoatendimento</span>
            </div>
            {onBackToAdmin && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onBackToAdmin();
                }}
                className="px-4 py-2 rounded-full bg-stone-900/80 hover:bg-stone-800 text-stone-300 font-semibold text-xs border border-stone-800 flex items-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut size={14} /> Sair do Totem
              </button>
            )}
          </div>

          {/* Main Central Call-To-Action */}
          <div className="relative z-10 flex flex-col items-center justify-center text-center my-auto max-w-3xl mx-auto space-y-8">
            {/* Store Logo or Icon */}
            {settings.logoUrl ? (
              <div className="relative group">
                <div className="absolute -inset-1 rounded-3xl bg-gradient-to-r from-amber-500 to-orange-500 opacity-75 blur-lg group-hover:opacity-100 transition duration-1000 animate-pulse" />
                <img
                  src={settings.logoUrl}
                  alt={settings.nomeLoja || 'Logo'}
                  className="relative w-36 h-36 md:w-44 md:h-44 rounded-2xl object-cover border-4 border-amber-500 shadow-2xl bg-stone-900"
                />
              </div>
            ) : (
              <div className="w-32 h-32 md:w-40 md:h-40 rounded-3xl bg-amber-500 text-stone-950 flex items-center justify-center font-bold font-serif text-5xl md:text-6xl shadow-2xl shadow-amber-500/30 border-4 border-amber-400">
                {settings.nomeLoja ? settings.nomeLoja.slice(0, 2).toUpperCase() : 'HL'}
              </div>
            )}

            <div className="space-y-3">
              <h1 className="text-4xl md:text-6xl font-serif font-black text-white tracking-tight leading-tight">
                {settings.nomeLoja || 'Faça seu Pedido'}
              </h1>
              <p className="text-lg md:text-xl font-medium text-stone-300 max-w-xl mx-auto">
                Escolha seus lanches, monte seu pedido e pague direto no totem!
              </p>
            </div>

            {/* Pulsing Touch Button */}
            <div className="pt-4">
              <div className="inline-flex items-center gap-4 px-8 md:px-12 py-5 md:py-6 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-black text-xl md:text-3xl tracking-wide shadow-2xl shadow-amber-500/50 animate-pulse border-2 border-amber-200">
                <Sparkles size={28} className="text-stone-950 shrink-0" />
                <span>TOQUE NA TELA PARA FAZER SEU PEDIDO</span>
                <MousePointerClick size={32} className="text-stone-950 shrink-0 animate-bounce" />
              </div>
            </div>
          </div>

          {/* Bottom Scrolling Banner */}
          <div className="relative z-10 w-full overflow-hidden border-t border-stone-800/80 pt-4">
            <div className="animate-totem-marquee whitespace-nowrap flex items-center gap-8 text-amber-400 font-bold text-sm tracking-widest uppercase opacity-90">
              <span className="flex items-center gap-2"><Utensils size={16} /> Lanches Artesanais</span>
              <span>•</span>
              <span className="flex items-center gap-2"><Sparkles size={16} /> Bebidas Geladas</span>
              <span>•</span>
              <span className="flex items-center gap-2"><Utensils size={16} /> Porções e Acompanhamentos</span>
              <span>•</span>
              <span className="flex items-center gap-2"><Sparkles size={16} /> Pagamento Rápido via PIX ou Caixa</span>
              <span>•</span>
              <span className="flex items-center gap-2"><Utensils size={16} /> Lanches Artesanais</span>
              <span>•</span>
              <span className="flex items-center gap-2"><Sparkles size={16} /> Bebidas Geladas</span>
              <span>•</span>
              <span className="flex items-center gap-2"><Utensils size={16} /> Porções e Acompanhamentos</span>
              <span>•</span>
              <span className="flex items-center gap-2"><Sparkles size={16} /> Pagamento Rápido via PIX ou Caixa</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface TotemProductCardProps {
  product: Product;
  categoryName: string;
  onCustomize: () => void;
}

const TotemProductCard: React.FC<TotemProductCardProps> = ({
  product,
  categoryName,
  onCustomize,
}) => {
  const { ingredients, complementGroups, products } = useStore();
  return (
    <div
      onClick={onCustomize}
      className="bg-white rounded-xl border border-stone-200/90 overflow-hidden shadow-2xs flex flex-col justify-between hover:border-[#D94B2B]/50 hover:shadow-md transition-all group relative cursor-pointer"
    >
      <div>
        {product.imagem && (
          <div className="relative h-44 w-full overflow-hidden bg-stone-100">
            <img
              src={product.imagem}
              alt={product.nome}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
            <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
              {product.destaque && (
                <span className="bg-[#D94B2B] text-white text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-widest shadow-2xs">
                  Destaque
                </span>
              )}
              {product.isCombo && (
                <span className="bg-violet-700 text-white text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-widest shadow-2xs flex items-center gap-1">
                  <Layers size={10} /> Combo
                </span>
              )}
              <span className="bg-stone-900/80 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded-md uppercase tracking-wider">
                {categoryName}
              </span>
            </div>
          </div>
        )}

        <div className="p-4 space-y-1.5">
          {!product.imagem && (
            <div className="flex items-center gap-1.5 flex-wrap mb-1">
              {product.destaque && (
                <span className="bg-[#D94B2B] text-white text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-widest shadow-2xs">
                  Destaque
                </span>
              )}
              {product.isCombo && (
                <span className="bg-violet-700 text-white text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-widest shadow-2xs flex items-center gap-1">
                  <Layers size={10} /> Combo
                </span>
              )}
              <span className="bg-stone-100 text-stone-700 text-[10px] font-semibold px-2 py-0.5 rounded-md uppercase tracking-wider border border-stone-200">
                {categoryName}
              </span>
            </div>
          )}
          <h3 className="font-serif font-bold text-base text-stone-900 leading-snug group-hover:text-[#D94B2B] transition-colors">{product.nome}</h3>
          <p className="text-xs text-stone-500 line-clamp-2 min-h-[32px] leading-relaxed">
            {product.descricao || 'Delicioso item do cardápio'}
          </p>
          {product.isCombo && product.comboItens && product.comboItens.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {product.comboItens.map((ci) => {
                const sp = products.find((p) => p.id === ci.produtoId);
                if (!sp) return null;
                return (
                  <span
                    key={ci.id}
                    className="text-[10px] font-bold bg-violet-50 text-violet-800 border border-violet-200 px-1.5 py-0.5 rounded"
                  >
                    {ci.quantidade}x {sp.nome}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="p-4 pt-0 flex items-center justify-between gap-2 mt-2 border-t border-stone-100 pt-3">
        <span className="text-lg font-serif font-bold text-[#D94B2B]">
          {formatProductDisplayPrice(product, ingredients, complementGroups, 'balcao', products)}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCustomize();
          }}
          className="bg-stone-900 group-hover:bg-[#D94B2B] text-white font-semibold text-xs px-4 py-2 rounded-lg transition-all shadow-2xs active:scale-95 flex items-center gap-1 uppercase tracking-wider"
        >
          Adicionar
        </button>
      </div>
    </div>
  );
};
