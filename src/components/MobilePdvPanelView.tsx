import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import {
  Order,
  OrderStatus,
  Product,
  OrderItem,
  SelectedComplement,
  SelectedComboSubItem,
  ComplementGroup,
  Ingredient,
  ProductChannel,
} from '../types';
import { printOrderReceipt } from '../utils/printer';
import { isOrderInCurrentShift, parseOrderDate } from './OrdersView';
import {
  isScheduledOrderDueForPrep,
  getOrderDelayMinutes,
  isOrderFullyPaid,
  isOrderOlderThan24Hours,
  isOrderOlderThan48Hours,
  normalizeForgottenOrderAfter24h,
  getOrderItemComplementsUnitPrice,
  getOrderItemTotal,
} from '../utils/orderUtils';
import { getAvailableProductsForCurrentShift, getCurrentShiftStatus, getPauseRemainingFormatted, formatPauseDurationLabel } from '../utils/shiftUtils';
import { calculateMeiaMeiaPrice, formatMeiaMeiaItemName, getEligibleHalfProducts } from '../utils/pizzaMeiaMeia';
import { getDeliveryRadiusInfo } from '../utils/addressUtils';
import { formatProductDisplayPrice, getProductChannelPrice, isProductActiveInChannel } from '../utils/productPriceUtils';
import { ComboChoicesStepper } from './ComboChoicesStepper';
import { DraftOrder } from './PdvPanelView';
import { ShiftPauseModal } from './ShiftPauseModal';
import {
  Smartphone,
  Store,
  Bell,
  Clock,
  Calendar,
  CheckCircle2,
  Bike,
  Plus,
  Minus,
  Search,
  Volume2,
  VolumeX,
  ArrowLeft,
  X,
  Printer,
  ChevronRight,
  User,
  Phone,
  MapPin,
  Banknote,
  CreditCard,
  QrCode,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  AlertTriangle,
  Megaphone,
  ShoppingBag,
  History,
  Check,
  RefreshCw,
  Trash2,
  FileText,
  Loader2,
  Copy,
  MessageSquare,
  MessageCircle,
  Building2,
  Send,
  RotateCcw,
  Layers,
  SlidersHorizontal,
  Receipt,
  Pause,
  Play,
} from 'lucide-react';

interface MobilePdvPanelViewProps {
  onBackToAdmin: () => void;
}

export const MobilePdvPanelView: React.FC<MobilePdvPanelViewProps> = ({ onBackToAdmin }) => {
  const {
    orders,
    categories,
    products,
    complementGroups,
    ingredients,
    createOrder,
    updateOrderStatus,
    sendOrderToPanel,
    confirmPayment,
    markOutForDelivery,
    dismissTrocaFormaPagamento,
    settings,
    updateSettings,
    playCallSound,
    playPixAlertSound,
    sendOrderChatMessage,
    respondOrderCancellation,
    markOrderChatMessagesAsRead,
    markAllOrdersChatMessagesAsRead,
    confirmIfoodOrderAction,
    dispatchIfoodOrderAction,
    cancelIfoodOrderAction,
    syncIfoodOrders,
    users,
    currentUser,
    pauseShift,
    unpauseShift,
  } = useStore();

  // Bottom Navigation Tabs: 'novo' | 'ativo' | 'lancar' | 'agendados' | 'historico'
  const [activeTab, setActiveTab] = useState<'novo' | 'ativo' | 'lancar' | 'agendados' | 'historico'>('novo');
  const [autoAccept, setAutoAccept] = useState<boolean>(false);
  const [soundAlertEnabled, setSoundAlertEnabled] = useState<boolean>(true);
  const [pixSoundAlertEnabled, setPixSoundAlertEnabled] = useState<boolean>(() => {
    return settings.alertaSonoroPixPendente ?? true;
  });

  // Shift Pause Modal State (15m, 30m, 1h, 12h, 24h, ate despausar)
  const [showShiftPauseModal, setShowShiftPauseModal] = useState<boolean>(false);
  const [nowTimeTick, setNowTimeTick] = useState<Date>(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowTimeTick(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const pauseRemaining = useMemo(() => {
    return getPauseRemainingFormatted(settings.turno?.pausaAtual);
  }, [settings.turno?.pausaAtual, nowTimeTick]);

  // Mobile Sub-Step inside 'lancar' (Manual POS Order Builder): 'cardapio' vs 'sacola'
  const [mobileDraftStep, setMobileDraftStep] = useState<'cardapio' | 'sacola'>('cardapio');
  // Mobile Quick Settings Sheet
  const [showSettingsSheet, setShowSettingsSheet] = useState<boolean>(false);

  // Central Messages & Customer Interactions Modal State
  const [showCentralMessagesModal, setShowCentralMessagesModal] = useState<boolean>(false);
  const [centralMessagesFilter, setCentralMessagesFilter] = useState<'pendentes' | 'todas'>('pendentes');

  // Chat modal state in Mobile PDV
  const [pdvChatOrder, setPdvChatOrder] = useState<Order | null>(null);
  const [pdvChatInput, setPdvChatInput] = useState<string>('');
  const pdvChatScrollRef = useRef<HTMLDivElement>(null);

  const togglePixSoundAlert = () => {
    const nextVal = !pixSoundAlertEnabled;
    setPixSoundAlertEnabled(nextVal);
    updateSettings({ alertaSonoroPixPendente: nextVal });
  };

  const handleOpenPdvChat = (ord: Order) => {
    setPdvChatOrder(ord);
    markOrderChatMessagesAsRead(ord.id);
  };

  const handleSendPdvChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdvChatOrder || !pdvChatInput.trim()) return;
    sendOrderChatMessage(pdvChatOrder.id, pdvChatInput.trim(), 'operador', 'Operador PDV Mobile');
    setPdvChatInput('');
  };

  useEffect(() => {
    if (pdvChatOrder && pdvChatScrollRef.current) {
      pdvChatScrollRef.current.scrollTop = pdvChatScrollRef.current.scrollHeight;
    }
  }, [pdvChatOrder, orders]);

  // Shift status & PDV Menu Mode ('especial' vs 'completo')
  const shiftStatus = useMemo(() => {
    return getCurrentShiftStatus(settings.turno);
  }, [settings.turno]);

  const [pdvMenuMode, setPdvMenuMode] = useState<'especial' | 'completo'>(
    shiftStatus.mode === 'especial' ? 'especial' : 'completo'
  );

  useEffect(() => {
    if (shiftStatus.mode === 'especial') {
      setPdvMenuMode('especial');
    }
  }, [shiftStatus.mode]);

  const activeCategories = useMemo(() => {
    return categories.filter((c) => c.ativa).sort((a, b) => a.display_order - b.display_order);
  }, [categories]);

  const activeCategoryIds = useMemo(() => {
    return new Set(activeCategories.map((c) => c.id));
  }, [activeCategories]);

  // Draft Manual Orders State
  const [drafts, setDrafts] = useState<DraftOrder[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const activeDraft = drafts.find((d) => d.id === activeDraftId) || null;
  const activeDraftChannel: ProductChannel = activeDraft?.tipoPedido === 'delivery' ? 'delivery' : 'balcao';

  const pdvProducts = useMemo(() => {
    if (pdvMenuMode === 'especial') {
      const { availableProducts } = getAvailableProductsForCurrentShift(
        products,
        settings.turno,
        new Date(),
        categories,
        activeDraftChannel
      );
      return availableProducts.filter((p) => activeCategoryIds.has(p.categoriaId) && isProductActiveInChannel(p, activeDraftChannel));
    }
    return products.filter((p) => activeCategoryIds.has(p.categoriaId) && isProductActiveInChannel(p, activeDraftChannel));
  }, [products, settings.turno, pdvMenuMode, categories, activeCategoryIds, activeDraftChannel]);

  // Search & Filter for Draft Menu
  const [menuSearchTerm, setMenuSearchTerm] = useState<string>('');
  const [menuCategoryId, setMenuCategoryId] = useState<string>('all');
  const [paymentError, setPaymentError] = useState<boolean>(false);

  // Customizing Product Modal State for Draft
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [removedDefaultIngs, setRemovedDefaultIngs] = useState<string[]>([]);
  const [selectedComplements, setSelectedComplements] = useState<SelectedComplement[]>([]);
  const [comboSubItemsState, setComboSubItemsState] = useState<SelectedComboSubItem[]>([]);
  const [comboChoiceSelections, setComboChoiceSelections] = useState<Record<string, Record<string, number>>>({});
  const [itemNotes, setItemNotes] = useState<string>('');
  const [itemQuantity, setItemQuantity] = useState<number>(1);
  const [missingComplementGroupIds, setMissingComplementGroupIds] = useState<string[]>([]);
  const [isMeiaMeiaMode, setIsMeiaMeiaMode] = useState<boolean>(false);
  const [secondHalfProduct, setSecondHalfProduct] = useState<Product | null>(null);
  const [secondHalfRemovedIngs, setSecondHalfRemovedIngs] = useState<string[]>([]);
  const [secondHalfSearch, setSecondHalfSearch] = useState<string>('');
  const [meiaMeiaError, setMeiaMeiaError] = useState<string | null>(null);

  const eligibleSecondHalves = useMemo(() => {
    if (!customizingProduct) return [];
    const eligible = getEligibleHalfProducts(customizingProduct, pdvProducts, activeDraftChannel);
    if (!secondHalfSearch.trim()) return eligible;
    const term = secondHalfSearch.toLowerCase();
    return eligible.filter(
      (p) => p.nome.toLowerCase().includes(term) || p.descricao.toLowerCase().includes(term)
    );
  }, [customizingProduct, pdvProducts, secondHalfSearch, activeDraftChannel]);

  const calculatedMeiaMeiaUnitPrice = useMemo(() => {
    if (!customizingProduct) return 0;
    const p1 = getProductChannelPrice(customizingProduct, activeDraftChannel);
    if (isMeiaMeiaMode && secondHalfProduct) {
      const p2 = getProductChannelPrice(secondHalfProduct, activeDraftChannel);
      return calculateMeiaMeiaPrice(
        p1,
        p2,
        settings.regraCalculoMeiaMeia ?? 'maior_valor'
      );
    }
    return p1;
  }, [customizingProduct, isMeiaMeiaMode, secondHalfProduct, settings.regraCalculoMeiaMeia, activeDraftChannel]);

  // Selected Order in Mobile PDV Bottom Sheet / Fullscreen Drawer
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  // New Incoming Order Popup Modal State
  const [newOrderPopup, setNewOrderPopup] = useState<Order | null>(null);

  // Refusal / Cancellation Modal State
  const [refuseModalOrder, setRefuseModalOrder] = useState<Order | null>(null);
  const [refuseReason, setRefuseReason] = useState<string>('');

  // Cashier Payment Modal State ("Receber Pagamento no Caixa")
  const [paymentModalOrder, setPaymentModalOrder] = useState<Order | null>(null);
  const [paymentModalShouldDeliver, setPaymentModalShouldDeliver] = useState<boolean>(false);
  const [selectedCashierMethod, setSelectedCashierMethod] = useState<string | null>(null);
  const [cashierTroco, setCashierTroco] = useState<string>('');
  const [cashierPixQrBase64, setCashierPixQrBase64] = useState<string>('');
  const [cashierPixCopiaCola, setCashierPixCopiaCola] = useState<string>('');
  const [cashierPixQrUrl, setCashierPixQrUrl] = useState<string>('');
  const [cashierPixLoading, setCashierPixLoading] = useState<boolean>(false);
  const [copiedCashierPix, setCopiedCashierPix] = useState<boolean>(false);
  const [paymentSuccessMsg, setPaymentSuccessMsg] = useState<boolean>(false);

  // WhatsApp Sending state
  const [cashierWaPhone, setCashierWaPhone] = useState<string>('');
  const [sendingWa, setSendingWa] = useState<boolean>(false);
  const [waSuccessMsg, setWaSuccessMsg] = useState<string>('');

  // iFood Quick Sync State
  const [syncingIfoodNow, setSyncingIfoodNow] = useState<boolean>(false);
  const handleSyncIfoodNow = async () => {
    setSyncingIfoodNow(true);
    try {
      await syncIfoodOrders();
    } catch (e) {
      console.error(e);
    } finally {
      setSyncingIfoodNow(false);
    }
  };

  // Active filter chip inside 'ativo' tab for fast 1-thumb filtering
  const [activeFilterChip, setActiveFilterChip] = useState<'todos' | 'preparando' | 'pronto' | 'rota'>('todos');

  const openCashierPaymentModal = (ord: Order, shouldDeliver: boolean = false) => {
    setPaymentModalOrder(ord);
    setPaymentModalShouldDeliver(shouldDeliver);
    const isPixTransf = ord.formaPagamentoDetalhe === 'Pagamento PIX Transferência' || Boolean(ord.pixTransferenciaInfo);
    setSelectedCashierMethod(isPixTransf ? 'Pagamento PIX Transferência' : null);
    setCashierTroco('');
    setCashierPixQrBase64('');
    setCashierPixCopiaCola('');
    setCashierPixQrUrl('');
    setPaymentSuccessMsg(false);
    setCashierWaPhone(ord.whatsapp || '');
    setWaSuccessMsg('');
  };

  const handleSelectPaymentMethod = async (method: string) => {
    setSelectedCashierMethod(method);

    if (method === 'PIX (Caixa)' && paymentModalOrder) {
      setCashierPixLoading(true);
      setCopiedCashierPix(false);
      setWaSuccessMsg('');
      setCashierWaPhone(paymentModalOrder.whatsapp || '');

      try {
        const res = await fetch('/api/pix', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: settings.mercadoPagoToken?.trim() || '',
            amount: paymentModalOrder.total,
            description: `Pedido #${paymentModalOrder.senha} - ${settings.nomeLoja || 'FastOrder'}`,
            payerName: paymentModalOrder.cliente || 'Cliente',
            orderId: paymentModalOrder.id,
          }),
        });

        const data = await res.json();

        if (data.qrCodeBase64) {
          setCashierPixQrBase64(data.qrCodeBase64);
        } else {
          setCashierPixQrBase64('');
        }

        if (data.qrCode) {
          setCashierPixCopiaCola(data.qrCode);
          setCashierPixQrUrl(
            `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=10&data=${encodeURIComponent(data.qrCode)}`
          );
        }
      } catch (e) {
        console.error('Erro gerando PIX no caixa:', e);
      } finally {
        setCashierPixLoading(false);
      }
    }
  };

  const handleSendPixWhatsApp = async () => {
    if (!cashierPixCopiaCola || !cashierWaPhone || !paymentModalOrder) return;
    setSendingWa(true);
    setWaSuccessMsg('');

    const formattedOrderNumber = paymentModalOrder.senha
      ? (paymentModalOrder.senha.startsWith('#') ? paymentModalOrder.senha : `#${paymentModalOrder.senha}`)
      : '#000';

    const msgExplicacao = `Olá ${paymentModalOrder.cliente || 'Cliente'}! 👋\n\nSegue o código PIX Copia e Cola para pagamento do seu pedido *${formattedOrderNumber}* (Valor: *R$ ${paymentModalOrder.total.toFixed(2).replace('.', ',')}*):`;
    const msgChave = cashierPixCopiaCola.trim();
    const msgInstrucao = `Abra o aplicativo do seu banco, escolha PIX -> Copia e Cola e cole o código acima para concluir o pagamento.`;

    const combinedMessage = `${msgExplicacao}\n\n${msgChave}\n\n${msgInstrucao}`;

    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cashierWaPhone,
          messages: [msgExplicacao, msgChave, msgInstrucao],
          message: combinedMessage,
        }),
      });

      const data = await res.json();
      if (data.success && data.method === 'baileys') {
        setWaSuccessMsg('Enviado com sucesso! (Chave PIX em mensagem separada)');
      } else if (data.waLink) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(msgChave).catch(() => {});
        }
        window.open(data.waLink, '_blank');
        setWaSuccessMsg('WhatsApp aberto! (Chave PIX copiada)');
      } else {
        setWaSuccessMsg('Enviado via WhatsApp!');
      }
    } catch (err) {
      let clean = cashierWaPhone.replace(/\D/g, '');
      if (clean.length === 10 || clean.length === 11) clean = `55${clean}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(msgChave).catch(() => {});
      }
      window.open(`https://wa.me/${clean}?text=${encodeURIComponent(combinedMessage)}`, '_blank');
      setWaSuccessMsg('WhatsApp aberto! (Chave PIX copiada)');
    } finally {
      setSendingWa(false);
    }
  };

  const handleConfirmCashierPayment = () => {
    if (!paymentModalOrder || !selectedCashierMethod) return;

    let finalDetail = selectedCashierMethod;
    if (selectedCashierMethod === 'Dinheiro' && cashierTroco.trim()) {
      finalDetail = `Dinheiro (Troco para R$ ${cashierTroco.trim()})`;
    }

    confirmPayment(
      paymentModalOrder.id,
      finalDetail,
      paymentModalShouldDeliver ? 'Entregue' : undefined
    );
    setPaymentSuccessMsg(true);

    const updatedForPrint: Order = {
      ...paymentModalOrder,
      pagamentoPendente: false,
      formaPagamentoDetalhe: finalDetail,
      status: paymentModalShouldDeliver
        ? 'Entregue'
        : paymentModalOrder.status === 'Aguardando Pagamento'
        ? 'Pago'
        : paymentModalOrder.status,
    };

    if (settings.impressoras?.pedidos?.modo === 'automatica') {
      printOrderReceipt(updatedForPrint, settings, 'pedidos');
    }
    if (settings.impressoras?.cozinha?.modo === 'automatica') {
      printOrderReceipt(updatedForPrint, settings, 'cozinha');
    }

    setTimeout(() => {
      setPaymentSuccessMsg(false);
      setPaymentModalOrder(null);
      setSelectedCashierMethod(null);
      setCashierTroco('');
      setCashierPixQrBase64('');
      setCashierPixCopiaCola('');
      setCashierPixQrUrl('');
    }, 800);
  };

  // --- DRAFT MANUAL ORDER HANDLERS ---
  const handleCreateNewDraft = () => {
    const nextNum = (drafts.length > 0 ? Math.max(...drafts.map((d) => d.draftNumber)) : 0) + 1;
    const newDraft: DraftOrder = {
      id: 'draft-' + Date.now(),
      draftNumber: nextNum,
      clienteNome: '',
      clienteWhatsapp: '',
      tipoPedido: 'balcao',
      isAgendado: false,
      agendadoData: '',
      agendadoHora: '',
      endereco: {
        cep: '',
        rua: '',
        numero: '',
        bairro: '',
        complemento: '',
        pontoReferencia: '',
      },
      itens: [],
      complementosPedido: [],
      metodoPagamento: '',
      statusPagamento: '',
      trocoPara: '',
      observacoes: '',
    };
    setDrafts((prev) => [...prev, newDraft]);
    setActiveDraftId(newDraft.id);
    setMobileDraftStep('cardapio');
    setActiveTab('lancar');
    setSelectedOrderId(null);
  };

  const handleRemoveDraft = (draftId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setDrafts((prev) => {
      const remaining = prev.filter((d) => d.id !== draftId);
      if (activeDraftId === draftId) {
        if (remaining.length > 0) {
          setActiveDraftId(remaining[remaining.length - 1].id);
        } else {
          setActiveDraftId(null);
        }
      }
      return remaining;
    });
  };

  const updateActiveDraft = (updater: (draft: DraftOrder) => DraftOrder) => {
    if (!activeDraftId) return;
    setDrafts((prev) =>
      prev.map((d) => (d.id === activeDraftId ? updater(d) : d))
    );
  };

  const formatPhone = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 11);
    if (!digits) return '';
    if (digits.length <= 2) return `(${digits}`;
    if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
    if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
  };

  const [isSearchingCep, setIsSearchingCep] = useState<boolean>(false);
  const [cepStatusMessage, setCepStatusMessage] = useState<string>('');
  const [searchedTerm, setSearchedTerm] = useState<{ type: 'phone' | 'name'; query: string } | null>(null);
  const [dismissedHistoryKey, setDismissedHistoryKey] = useState<string>('');

  const handleSearchCep = async (cepInput: string) => {
    const clean = cepInput.replace(/\D/g, '');
    if (clean.length !== 8) {
      setCepStatusMessage('O CEP deve conter 8 dígitos.');
      return;
    }
    setIsSearchingCep(true);
    setCepStatusMessage('');
    try {
      const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
      const data = await res.json();
      if (data.erro) {
        setCepStatusMessage('CEP não encontrado.');
      } else {
        updateActiveDraft((d) => ({
          ...d,
          endereco: {
            ...d.endereco,
            cep: cepInput,
            rua: data.logradouro || d.endereco.rua,
            bairro: data.bairro || d.endereco.bairro,
            complemento: d.endereco.complemento,
          },
        }));
        setCepStatusMessage('Endereço preenchido!');
      }
    } catch {
      setCepStatusMessage('Erro ao consultar CEP.');
    } finally {
      setIsSearchingCep(false);
    }
  };

  // Customer History Lookup
  const activePhoneClean = activeDraft?.clienteWhatsapp ? activeDraft.clienteWhatsapp.replace(/\D/g, '') : '';
  const activeNameClean = activeDraft?.clienteNome ? activeDraft.clienteNome.trim() : '';

  const handleTriggerCustomerSearch = () => {
    if (activePhoneClean.length >= 4) {
      setDismissedHistoryKey('');
      setSearchedTerm({ type: 'phone', query: activePhoneClean });
      return;
    }
    const allowSearchByName = settings.pdvBuscarClientePorNomeEmBranco ?? true;
    if (!allowSearchByName) return;
    if (activeNameClean.length >= 2) {
      setDismissedHistoryKey('');
      setSearchedTerm({ type: 'name', query: activeNameClean.toLowerCase() });
    }
  };

  const customerHistory = useMemo(() => {
    if (!searchedTerm || !searchedTerm.query) {
      return { foundName: '', items: [] };
    }
    const currentKey = `${searchedTerm.type}:${searchedTerm.query}`;
    if (currentKey === dismissedHistoryKey) {
      return { foundName: '', items: [] };
    }

    let matched: Order[] = [];
    if (searchedTerm.type === 'phone') {
      matched = orders.filter((o) => {
        const w = o.whatsapp ? o.whatsapp.replace(/\D/g, '') : '';
        return (w && w.includes(searchedTerm.query)) || (w.length >= 8 && searchedTerm.query.includes(w));
      });
    } else {
      matched = orders.filter((o) => {
        const n = (o.cliente || '').trim().toLowerCase();
        return n && !n.startsWith('cliente #') && !n.startsWith('#') && n.includes(searchedTerm.query);
      });
    }

    if (matched.length === 0) return { foundName: '', items: [] };

    let defaultName = '';
    for (const o of matched) {
      if (o.cliente && !o.cliente.startsWith('Cliente #') && !o.cliente.startsWith('#')) {
        defaultName = o.cliente;
        break;
      }
    }

    const items: Array<{
      name: string;
      phone?: string;
      cep?: string;
      rua: string;
      numero: string;
      bairro: string;
      complemento?: string;
    }> = [];

    for (const o of matched) {
      const itemName = (o.cliente && !o.cliente.startsWith('Cliente #') && !o.cliente.startsWith('#'))
        ? o.cliente
        : defaultName;
      const itemPhone = o.whatsapp || '';
      const e = o.enderecoEntrega;
      const rua = e?.rua || '';
      const numero = e?.numero || '';
      const bairro = e?.bairro || '';
      const cep = e?.cep || '';
      const complemento = e?.complemento || '';

      const key = `${(itemName || '').trim().toLowerCase()}|${itemPhone.replace(/\D/g, '')}|${rua.trim().toLowerCase()}|${numero.trim().toLowerCase()}|${bairro.trim().toLowerCase()}`;
      const exists = items.some(
        (i) => `${i.name.trim().toLowerCase()}|${(i.phone || '').replace(/\D/g, '')}|${i.rua.trim().toLowerCase()}|${i.numero.trim().toLowerCase()}|${i.bairro.trim().toLowerCase()}` === key
      );

      if (!exists) {
        items.push({
          name: itemName || 'Cliente',
          phone: itemPhone,
          cep,
          rua,
          numero,
          bairro,
          complemento,
        });
        if (items.length >= 5) break;
      }
    }

    return { foundName: defaultName, items };
  }, [searchedTerm, orders, dismissedHistoryKey]);

  const handleUseCustomerHistory = (item: {
    name: string;
    phone?: string;
    cep?: string;
    rua?: string;
    numero?: string;
    bairro?: string;
    complemento?: string;
  }) => {
    updateActiveDraft((d) => ({
      ...d,
      clienteNome: item.name || d.clienteNome,
      clienteWhatsapp: item.phone ? formatPhone(item.phone) : d.clienteWhatsapp,
      endereco: {
        ...d.endereco,
        cep: item.cep || d.endereco.cep || '',
        rua: item.rua || d.endereco.rua,
        numero: item.numero || d.endereco.numero,
        bairro: item.bairro || d.endereco.bairro,
        complemento: item.complemento || d.endereco.complemento,
      },
    }));
    if (searchedTerm) {
      setDismissedHistoryKey(`${searchedTerm.type}:${searchedTerm.query}`);
    }
    setSearchedTerm(null);
  };

  const handleOpenProductCustomization = (product: Product) => {
    if (!activeDraftId) {
      // Auto create a draft if none exists when tapping a product
      const nextNum = (drafts.length > 0 ? Math.max(...drafts.map((d) => d.draftNumber)) : 0) + 1;
      const newDraft: DraftOrder = {
        id: 'draft-' + Date.now(),
        draftNumber: nextNum,
        clienteNome: '',
        clienteWhatsapp: '',
        tipoPedido: 'balcao',
        isAgendado: false,
        agendadoData: '',
        agendadoHora: '',
        endereco: { cep: '', rua: '', numero: '', bairro: '', complemento: '', pontoReferencia: '' },
        itens: [],
        complementosPedido: [],
        metodoPagamento: '',
        statusPagamento: '',
        trocoPara: '',
        observacoes: '',
      };
      setDrafts((prev) => [...prev, newDraft]);
      setActiveDraftId(newDraft.id);
    }

    const hasComplements =
      (product.isCombo && ((product.comboItens && product.comboItens.length > 0) || (product.comboGrupos && product.comboGrupos.length > 0))) ||
      (product.gruposComplementosIds && product.gruposComplementosIds.length > 0) ||
      (product.ingredientesPadraoIds && product.ingredientesPadraoIds.length > 0) ||
      product.permiteMeiaMeia;

    const allowsOneClick = settings.pdvAdicionarSemVariacaoUmClique ?? false;

    if (!hasComplements && allowsOneClick && activeDraftId) {
      const newItem: OrderItem = {
        id: 'item-' + Date.now() + '-' + Math.random().toString(36).substring(2, 5),
        produtoId: product.id,
        codigoPdv: product.codigoPdv,
        nomeProduto: product.nome,
        precoUnitario: getProductChannelPrice(product, activeDraftChannel),
        quantidade: 1,
        ingredientesRemovidos: [],
        complementosSelecionados: [],
        observacao: '',
        alertaEsquecimento: product.alertaEsquecimento,
        iconeEsquecimento: product.iconeEsquecimento,
      };
      updateActiveDraft((draft) => ({
        ...draft,
        itens: [...draft.itens, newItem],
      }));
      return;
    }

    setCustomizingProduct(product);
    setRemovedDefaultIngs([]);
    setSelectedComplements([]);
    setItemNotes('');
    setItemQuantity(1);
    setMissingComplementGroupIds([]);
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

  const handleToggleDefaultIngredient = (ingName: string) => {
    setRemovedDefaultIngs((prev) =>
      prev.includes(ingName) ? prev.filter((i) => i !== ingName) : [...prev, ingName]
    );
  };

  const handleToggleSecondHalfIngredient = (ingName: string) => {
    setSecondHalfRemovedIngs((prev) =>
      prev.includes(ingName) ? prev.filter((i) => i !== ingName) : [...prev, ingName]
    );
  };

  const handleSelectComplement = (
    grupoId: string,
    grupoNome: string,
    ing: { id: string; nome: string; precoAdicional: number },
    max: number
  ) => {
    setMissingComplementGroupIds((prev) => prev.filter((id) => id !== grupoId));
    const existing = selectedComplements.filter((c) => c.grupoId === grupoId);
    const isAlreadySelected = existing.some((c) => c.ingredienteId === ing.id);

    if (isAlreadySelected) {
      setSelectedComplements((prev) =>
        prev.filter((c) => !(c.grupoId === grupoId && c.ingredienteId === ing.id))
      );
    } else {
      if (existing.length >= max && max > 0) {
        if (max === 1) {
          setSelectedComplements((prev) => [
            ...prev.filter((c) => c.grupoId !== grupoId),
            {
              grupoId,
              grupoNome,
              ingredienteId: ing.id,
              ingredienteNome: ing.nome,
              preco: ing.precoAdicional,
            },
          ]);
        }
        return;
      }
      setSelectedComplements((prev) => [
        ...prev,
        {
          grupoId,
          grupoNome,
          ingredienteId: ing.id,
          ingredienteNome: ing.nome,
          preco: ing.precoAdicional,
        },
      ]);
    }
  };

  const handleAddCustomizedItemToDraft = () => {
    if (!customizingProduct || !activeDraftId) return;
    setMeiaMeiaError(null);

    if (isMeiaMeiaMode && !secondHalfProduct) {
      setMeiaMeiaError('Selecione o 2º sabor da Pizza Meio a Meio antes de adicionar.');
      return;
    }

    const chosenGroupSubItems: SelectedComboSubItem[] = [];
    let extraComboChoicesPrice = 0;
    if (customizingProduct.isCombo && customizingProduct.comboGrupos && customizingProduct.comboGrupos.length > 0) {
      for (const grp of customizingProduct.comboGrupos) {
        if (!grp.ativo) continue;
        const activeOpts = (grp.opcoes || []).filter((o) => o.ativo);
        if (activeOpts.length === 0) continue;

        const grpMap = comboChoiceSelections[grp.id] || {};
        const selectedCount = Object.values(grpMap).reduce((a: number, b: any) => a + Number(b || 0), 0);
        const minReq = grp.obrigatorio ? Math.max(1, grp.minimo || 1) : (grp.minimo || 0);

        if (selectedCount < minReq) {
          setMeiaMeiaError(`Selecione pelo menos ${minReq} opção(ões) na etapa "${grp.nome}".`);
          return;
        }

        for (const opt of activeOpts) {
          const qty = grpMap[opt.id] || 0;
          if (qty > 0) {
            extraComboChoicesPrice += (opt.precoAdicional || 0) * qty;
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

    const productGroupIds = customizingProduct.gruposComplementosIds || [];
    const missingIds: string[] = [];
    for (const gId of productGroupIds) {
      const group = complementGroups.find((g) => g.id === gId && g.ativo);
      if (group && group.obrigatorio) {
        const selectedInGroup = selectedComplements.filter((c) => c.grupoId === group.id);
        const minReq = group.minimo && group.minimo > 0 ? group.minimo : 1;
        if (selectedInGroup.length < minReq) {
          missingIds.push(group.id);
        }
      }
    }

    if (missingIds.length > 0) {
      setMissingComplementGroupIds(missingIds);
      return;
    }
    setMissingComplementGroupIds([]);

    const baseUnitPrice = isMeiaMeiaMode && secondHalfProduct
      ? calculatedMeiaMeiaUnitPrice
      : getProductChannelPrice(customizingProduct, activeDraftChannel);
    const unitPrice = baseUnitPrice + extraComboChoicesPrice;

    const itemName = isMeiaMeiaMode && secondHalfProduct
      ? formatMeiaMeiaItemName(customizingProduct.nome, secondHalfProduct.nome)
      : customizingProduct.nome;

    const allComboSubItems = [...comboSubItemsState, ...chosenGroupSubItems];

    const newItem: OrderItem = {
      id: 'item-' + Date.now() + '-' + Math.random().toString(36).substring(2, 5),
      produtoId: customizingProduct.id,
      codigoPdv: customizingProduct.codigoPdv,
      nomeProduto: itemName,
      precoUnitario: unitPrice,
      quantidade: itemQuantity,
      ingredientesRemovidos: removedDefaultIngs,
      complementosSelecionados: selectedComplements,
      observacao: itemNotes.trim(),
      isCombo: Boolean(customizingProduct.isCombo && allComboSubItems.length > 0),
      comboSubItens: customizingProduct.isCombo && allComboSubItems.length > 0 ? allComboSubItems : undefined,
      isMeiaMeia: isMeiaMeiaMode && Boolean(secondHalfProduct),
      meia1: isMeiaMeiaMode && secondHalfProduct
        ? {
            produtoId: customizingProduct.id,
            nome: customizingProduct.nome,
            precoOriginal: getProductChannelPrice(customizingProduct, activeDraftChannel),
            ingredientesRemovidos: removedDefaultIngs,
          }
        : undefined,
      meia2: isMeiaMeiaMode && secondHalfProduct
        ? {
            produtoId: secondHalfProduct.id,
            nome: secondHalfProduct.nome,
            precoOriginal: getProductChannelPrice(secondHalfProduct, activeDraftChannel),
            ingredientesRemovidos: secondHalfRemovedIngs,
          }
        : undefined,
      tipoCalculoMeia: isMeiaMeiaMode && secondHalfProduct
        ? (settings.regraCalculoMeiaMeia ?? 'maior_valor')
        : undefined,
      alertaEsquecimento: customizingProduct.alertaEsquecimento,
      iconeEsquecimento: customizingProduct.iconeEsquecimento,
    };

    updateActiveDraft((draft) => ({
      ...draft,
      itens: [...draft.itens, newItem],
    }));

    setCustomizingProduct(null);
  };

  const handleUpdateDraftItemQty = (itemId: string, delta: number) => {
    updateActiveDraft((draft) => ({
      ...draft,
      itens: draft.itens
        .map((item) => {
          if (item.id === itemId) {
            const newQty = item.quantidade + delta;
            return newQty > 0 ? { ...item, quantidade: newQty } : null;
          }
          return item;
        })
        .filter(Boolean) as OrderItem[],
    }));
  };

  const handleRemoveDraftItem = (itemId: string) => {
    updateActiveDraft((draft) => ({
      ...draft,
      itens: draft.itens.filter((item) => item.id !== itemId),
    }));
  };

  const handleConcludeDraftOrder = () => {
    if (!activeDraft) return;
    if (activeDraft.itens.length === 0) return;

    if (!activeDraft.metodoPagamento || !activeDraft.statusPagamento) {
      setPaymentError(true);
      return;
    }
    setPaymentError(false);

    let formattedAgendadoPara: string | undefined = undefined;
    if (activeDraft.isAgendado && activeDraft.agendadoData && activeDraft.agendadoHora) {
      const parts = activeDraft.agendadoData.split('-');
      if (parts.length === 3) {
        formattedAgendadoPara = `${parts[2]}/${parts[1]}/${parts[0]} às ${activeDraft.agendadoHora}`;
      } else {
        formattedAgendadoPara = `${activeDraft.agendadoData} às ${activeDraft.agendadoHora}`;
      }
    }

    const namePart = activeDraft.clienteNome.trim();
    const phonePart = activeDraft.clienteWhatsapp.trim();
    const finalClient = namePart || phonePart || `Cliente #${activeDraft.draftNumber}`;

    const deliveryRadiusInfo =
      activeDraft.tipoPedido === 'delivery'
        ? getDeliveryRadiusInfo(
            '',
            activeDraft.endereco.rua || '',
            activeDraft.endereco.numero || '',
            activeDraft.endereco.bairro || '',
            '',
            activeDraft.endereco.cep || '',
            settings.deliveryTiers || [],
            settings.enderecoLoja || '',
            null,
            {
              modoZonas: settings.deliveryModoZonas || 'aros',
              hexagons: settings.deliveryHexagons || [],
            }
          )
        : null;

    const deliveryFee =
      activeDraft.tipoPedido === 'delivery'
        ? deliveryRadiusInfo && !deliveryRadiusInfo.isOutOfZone
          ? deliveryRadiusInfo.fee
          : Number(settings.deliveryTaxaFixa ?? 5)
        : 0;

    const itensTotal = activeDraft.itens.reduce((acc, item) => {
      const compSum = item.complementosSelecionados.reduce((s, c) => s + c.preco, 0);
      const comboSubCompSum = (item.comboSubItens || []).reduce((subSum, sub) => {
        const sc = (sub.complementosSelecionados || []).reduce((s, c) => s + c.preco, 0);
        return subSum + sc * (sub.quantidade || 1);
      }, 0);
      return acc + (item.precoUnitario + compSum + comboSubCompSum) * item.quantidade;
    }, 0);

    const bagComplements = activeDraft.complementosPedido || [];
    const bagComplementsTotal = bagComplements.reduce((s, c) => s + c.preco, 0);
    const grandTotal = itensTotal + bagComplementsTotal + deliveryFee;

    let formaDetalhe = activeDraft.metodoPagamento as string;
    if (activeDraft.metodoPagamento === 'Dinheiro') {
      formaDetalhe = activeDraft.trocoPara
        ? `Dinheiro (Troco para R$ ${activeDraft.trocoPara})`
        : 'Dinheiro';
    } else if (activeDraft.metodoPagamento === 'Caixa') {
      formaDetalhe = 'Pagar no Caixa';
    }

    const isPending = activeDraft.statusPagamento === 'Pendente';
    const initialStatus: OrderStatus = isPending ? 'Aguardando Pagamento' : 'Preparando';

    const created = createOrder(
      finalClient,
      phonePart,
      activeDraft.itens,
      grandTotal,
      activeDraft.metodoPagamento === 'PIX' ? 'PIX' : 'Caixa',
      {
        formaPagamentoDetalhe: formaDetalhe,
        pagamentoPendente: isPending,
        status: initialStatus,
        tipoPedido: activeDraft.tipoPedido,
        isAgendado: activeDraft.isAgendado,
        agendadoPara: formattedAgendadoPara,
        complementosPedido: bagComplements,
        enderecoEntrega:
          activeDraft.tipoPedido === 'delivery'
            ? {
                rua: activeDraft.endereco.rua || 'Endereço informado',
                numero: activeDraft.endereco.numero || 'S/N',
                bairro: activeDraft.endereco.bairro || 'Centro',
                cep: activeDraft.endereco.cep || undefined,
                complemento: activeDraft.endereco.complemento,
                taxaEntrega: deliveryFee,
              }
            : undefined,
        trocoPara: activeDraft.trocoPara || undefined,
      }
    );

    playCallSound?.();

    if (settings.imprimirAoCriar) {
      printOrderReceipt(created, settings, 'pedidos');
    }

    handleRemoveDraft(activeDraft.id);
    setActiveTab('ativo');
    setSelectedOrderId(created.id);
  };

  // History Filters
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatus, setHistoryStatus] = useState<string>('todos');
  const [historyMethod, setHistoryMethod] = useState<string>('todos');
  const [onlyCurrentShift, setOnlyCurrentShift] = useState<boolean>(true);
  const [expandedHistoryOrderIds, setExpandedHistoryOrderIds] = useState<string[]>([]);

  const toggleExpandHistoryOrder = (orderId: string) => {
    setExpandedHistoryOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  };

  const isInShift = (o: Order) => {
    if (!onlyCurrentShift) return true;
    if (settings.turno?.ativo) {
      return isOrderInCurrentShift(o.dataCriacao, settings);
    } else {
      const orderDate = parseOrderDate(o.dataCriacao);
      const today = new Date();
      return (
        orderDate.getFullYear() === today.getFullYear() &&
        orderDate.getMonth() === today.getMonth() &&
        orderDate.getDate() === today.getDate()
      );
    }
  };

  const prepMinutes = settings.tempoPreparoMinutos ?? 30;

  const operationalPdvOrders = useMemo(() => {
    return orders
      .filter((o) => !isOrderOlderThan48Hours(o))
      .map((o) => normalizeForgottenOrderAfter24h(o).order);
  }, [orders]);

  const newOrders = operationalPdvOrders.filter((o) => {
    if (isOrderOlderThan24Hours(o)) return false;
    if (o.status !== 'Aguardando Pagamento' && o.status !== 'Pago') return false;
    if (!isInShift(o)) return false;
    if (o.isAgendado || Boolean(o.agendadoPara)) {
      return isScheduledOrderDueForPrep(o, prepMinutes);
    }
    return true;
  });

  const activeOrders = operationalPdvOrders.filter(
    (o) =>
      !isOrderOlderThan24Hours(o) &&
      (o.status === 'Preparando' ||
        o.status === 'Pronto' ||
        o.status === 'Saiu para Entrega' ||
        Boolean(o.saiuParaEntrega)) &&
      o.status !== 'Entregue' &&
      o.status !== 'Cancelado' &&
      isInShift(o)
  );

  const ordersRequiringInteraction = useMemo(() => {
    return operationalPdvOrders.filter((ord) => {
      if (isOrderOlderThan24Hours(ord)) return false;
      const hasUnread =
        (ord.chatMessages || []).some((m) => m.sender === 'cliente' && !m.read) ||
        (ord.mensagensChat || []).some((m) => m.remetente === 'cliente' && !m.lida);
      const hasPendingCancel =
        ord.cancellationRequest?.status === 'pendente' ||
        ord.solicitacaoCancelamento?.status === 'pendente';
      const hasUnseenTroca = Boolean(ord.trocaFormaPagamento && !ord.trocaFormaPagamento.visualizado);
      return hasUnread || hasPendingCancel || hasUnseenTroca;
    });
  }, [operationalPdvOrders]);

  const ordersWithChatHistory = useMemo(() => {
    return operationalPdvOrders.filter((ord) => {
      const hasChat =
        (ord.chatMessages && ord.chatMessages.length > 0) ||
        (ord.mensagensChat && ord.mensagensChat.length > 0);
      const hasCancel =
        Boolean(ord.cancellationRequest) || Boolean(ord.solicitacaoCancelamento);
      const hasTroca = Boolean(ord.trocaFormaPagamento);
      return hasChat || hasCancel || hasTroca;
    });
  }, [operationalPdvOrders]);

  const unreadChatCount = useMemo(() => {
    return operationalPdvOrders.reduce((sum, ord) => {
      if (isOrderOlderThan24Hours(ord)) return sum;
      const unreadEn = (ord.chatMessages || []).filter((m) => m.sender === 'cliente' && !m.read).length;
      const unreadPt = (ord.mensagensChat || []).filter((m) => m.remetente === 'cliente' && !m.lida).length;
      return sum + Math.max(unreadEn, unreadPt);
    }, 0);
  }, [operationalPdvOrders]);

  const pendingCancellationOrders = useMemo(() => {
    return operationalPdvOrders.filter(
      (ord) =>
        !isOrderOlderThan24Hours(ord) &&
        (ord.cancellationRequest?.status === 'pendente' ||
          ord.solicitacaoCancelamento?.status === 'pendente')
    );
  }, [operationalPdvOrders]);

  const pendingPaymentChangeOrders = useMemo(() => {
    return operationalPdvOrders.filter(
      (ord) =>
        !isOrderOlderThan24Hours(ord) &&
        ord.status !== 'Cancelado' &&
        ord.trocaFormaPagamento &&
        !ord.trocaFormaPagamento.visualizado
    );
  }, [operationalPdvOrders]);

  const handleSelectOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    markOrderChatMessagesAsRead(orderId);
  };

  const navigateToOrderInPdv = (order: Order, openChatImmediately: boolean = false) => {
    if (order.status === 'Cancelado' || order.status === 'Entregue') {
      setActiveTab('historico');
      setHistoryStatus('todos');
      setOnlyCurrentShift(false);
      setHistorySearch(order.senha);
    } else if (order.isAgendado || Boolean(order.agendadoPara)) {
      if (
        order.status === 'Preparando' ||
        order.status === 'Pronto' ||
        order.status === 'Saiu para Entrega' ||
        Boolean(order.saiuParaEntrega)
      ) {
        setActiveTab('ativo');
      } else {
        setActiveTab('agendados');
      }
    } else if (
      order.status === 'Preparando' ||
      order.status === 'Pronto' ||
      order.status === 'Saiu para Entrega' ||
      Boolean(order.saiuParaEntrega)
    ) {
      setActiveTab('ativo');
    } else {
      setActiveTab('novo');
    }

    setSelectedOrderId(order.id);
    markOrderChatMessagesAsRead(order.id);

    if (openChatImmediately) {
      handleOpenPdvChat(order);
    }
  };

  const handleMessagesAlertClick = () => {
    if (pendingPaymentChangeOrders.length > 0) {
      navigateToOrderInPdv(pendingPaymentChangeOrders[0], false);
    } else if (ordersRequiringInteraction.length === 1) {
      navigateToOrderInPdv(ordersRequiringInteraction[0], true);
    } else {
      setShowCentralMessagesModal(true);
    }
  };

  const getActiveOrderCategory = (ord: Order) => {
    if (ord.status === 'Preparando') {
      return {
        priority: 1,
        badge: 'Preparando',
        badgeClass: 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold',
      };
    }
    if (ord.status === 'Saiu para Entrega' || ord.saiuParaEntrega) {
      return {
        priority: 5,
        badge: 'Em Rota',
        badgeClass: 'bg-blue-500/20 text-blue-300 border border-blue-500/40 font-bold',
      };
    }
    if (ord.status === 'Pronto') {
      if (ord.tipoPedido === 'retirada' || ord.tipoPedido === 'balcao' || ord.noPainel) {
        return {
          priority: 4,
          badge: 'Pronto Retirada',
          badgeClass: 'bg-purple-500/20 text-purple-300 border border-purple-500/40 font-bold',
        };
      }
      if (ord.prontoCozinha) {
        return {
          priority: 3,
          badge: 'Pronto Cozinha',
          badgeClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold',
        };
      }
      return {
        priority: 2,
        badge: 'Pronto',
        badgeClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold',
      };
    }
    return {
      priority: 6,
      badge: ord.status,
      badgeClass: 'bg-stone-800 text-stone-300',
    };
  };

  const sortedActiveOrders = [...activeOrders].sort((a, b) => {
    const catA = getActiveOrderCategory(a);
    const catB = getActiveOrderCategory(b);
    if (catA.priority !== catB.priority) {
      return catA.priority - catB.priority;
    }
    return a.id.localeCompare(b.id);
  });

  const filteredActiveOrders = useMemo(() => {
    if (activeFilterChip === 'todos') return sortedActiveOrders;
    if (activeFilterChip === 'preparando') return sortedActiveOrders.filter((o) => o.status === 'Preparando');
    if (activeFilterChip === 'pronto') return sortedActiveOrders.filter((o) => o.status === 'Pronto' && !o.saiuParaEntrega);
    if (activeFilterChip === 'rota') return sortedActiveOrders.filter((o) => o.status === 'Saiu para Entrega' || Boolean(o.saiuParaEntrega));
    return sortedActiveOrders;
  }, [sortedActiveOrders, activeFilterChip]);

  const scheduledOrders = operationalPdvOrders.filter(
    (o) =>
      !isOrderOlderThan24Hours(o) &&
      (o.isAgendado || Boolean(o.agendadoPara)) &&
      o.status !== 'Entregue' &&
      o.status !== 'Cancelado'
  );

  const historyOrders = operationalPdvOrders.filter(
    (o) =>
      (o.status === 'Entregue' || o.status === 'Cancelado') &&
      (isInShift(o) || (o.status === 'Entregue' && isOrderOlderThan24Hours(o)))
  );

  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setTick((t) => t + 1);
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  const [notifiedOrderIds, setNotifiedOrderIds] = useState<Set<string>>(() => new Set(orders.map((o) => o.id)));

  useEffect(() => {
    const unnotified = newOrders.find((o) => !notifiedOrderIds.has(o.id));
    if (unnotified) {
      setNotifiedOrderIds((prev) => new Set([...prev, unnotified.id]));
      if (autoAccept) {
        updateOrderStatus(unnotified.id, 'Preparando');
        const isAutoPrintPDV = settings.impressoras?.pedidos?.imprimirAutoPdv ?? settings.imprimirAutoPdv ?? true;
        if (isAutoPrintPDV) {
          printOrderReceipt(unnotified, settings, 'pedidos');
        }
      } else {
        setNewOrderPopup(unnotified);
      }
    }
  }, [newOrders, notifiedOrderIds, autoAccept, updateOrderStatus, settings]);

  const newOrdersCount = newOrders.length;
  const hasUnconfirmedPixInNew = useMemo(() => {
    return newOrders.some(
      (o) =>
        o.pagamentoPendente &&
        (o.metodoPagamento === 'PIX' ||
          (o.formaPagamentoDetalhe && o.formaPagamentoDetalhe.toUpperCase().includes('PIX')))
    );
  }, [newOrders]);
  const hasPendingPaymentChange = pendingPaymentChangeOrders.length > 0;

  useEffect(() => {
    if (!soundAlertEnabled || (newOrdersCount === 0 && !hasPendingPaymentChange)) return;
    const triggerAlert = () => {
      if ((hasUnconfirmedPixInNew && pixSoundAlertEnabled) || hasPendingPaymentChange) {
        playPixAlertSound();
      } else {
        playCallSound();
      }
    };
    triggerAlert();
    const intervalTime = (hasUnconfirmedPixInNew && pixSoundAlertEnabled) || hasPendingPaymentChange ? 3500 : 2500;
    const soundInterval = setInterval(triggerAlert, intervalTime);
    return () => clearInterval(soundInterval);
  }, [soundAlertEnabled, pixSoundAlertEnabled, newOrdersCount, hasUnconfirmedPixInNew, hasPendingPaymentChange, playCallSound, playPixAlertSound]);

  // Auto-switch to 'ativo' on initial mount if there are no new orders waiting
  const hasAutoSelectedInitialTabRef = useRef<boolean>(false);
  useEffect(() => {
    if (!hasAutoSelectedInitialTabRef.current) {
      hasAutoSelectedInitialTabRef.current = true;
      if (newOrders.length === 0 && sortedActiveOrders.length > 0) {
        setActiveTab('ativo');
      }
    }
  }, [newOrders.length, sortedActiveOrders.length]);

  const handleAcceptOrder = (orderId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const remainingNewCount = newOrders.filter((o) => o.id !== orderId).length;
    const shouldFollowToAtivo = remainingNewCount === 0;

    updateOrderStatus(orderId, 'Preparando');
    const ordToPrint = orders.find((o) => o.id === orderId);
    if (ordToPrint?.origem === 'ifood') {
      confirmIfoodOrderAction(orderId);
    }
    const isAutoPrintPDV = settings.impressoras?.pedidos?.imprimirAutoPdv ?? settings.imprimirAutoPdv ?? true;
    if (isAutoPrintPDV && ordToPrint) {
      printOrderReceipt(ordToPrint, settings, 'pedidos');
    }
    if (newOrderPopup?.id === orderId) {
      setNewOrderPopup(null);
    }
    if (shouldFollowToAtivo && activeTab === 'novo') {
      setActiveTab('ativo');
    }
  };

  const handleOpenRefuseModal = (order: Order, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setRefuseModalOrder(order);
    setRefuseReason('');
  };

  const handleConfirmRefusal = () => {
    if (!refuseModalOrder) return;
    const finalReason = refuseReason.trim() || 'Recusado pelo estabelecimento';
    if (refuseModalOrder.origem === 'ifood') {
      cancelIfoodOrderAction(refuseModalOrder.id, finalReason);
    }
    updateOrderStatus(refuseModalOrder.id, 'Cancelado', { motivoCancelamento: finalReason });
    if (newOrderPopup?.id === refuseModalOrder.id) {
      setNewOrderPopup(null);
    }
    setRefuseModalOrder(null);
    setRefuseReason('');
    if (selectedOrderId === refuseModalOrder.id) {
      setSelectedOrderId(null);
    }
  };

  const selectedOrder = useMemo(() => {
    if (!selectedOrderId) return null;
    return orders.find((o) => o.id === selectedOrderId) || null;
  }, [selectedOrderId, orders]);

  useEffect(() => {
    if (selectedOrderId) {
      const ord = orders.find((o) => o.id === selectedOrderId);
      if (ord) {
        const hasUnread =
          (ord.chatMessages || []).some((m) => m.sender === 'cliente' && !m.read) ||
          (ord.mensagensChat || []).some((m) => m.remetente === 'cliente' && !m.lida);
        if (hasUnread) {
          markOrderChatMessagesAsRead(selectedOrderId);
        }
      }
    }
  }, [selectedOrderId, orders, markOrderChatMessagesAsRead]);

  const filteredHistory = historyOrders.filter((ord) => {
    if (historySearch) {
      const q = historySearch.toLowerCase();
      const matchSenha = ord.senha.toLowerCase().includes(q);
      const matchCliente = ord.cliente.toLowerCase().includes(q);
      const matchPhone = (ord.whatsapp || '').includes(q);
      const matchId = ord.id.toLowerCase().includes(q);
      if (!matchSenha && !matchCliente && !matchPhone && !matchId) return false;
    }
    if (historyStatus !== 'todos') {
      if (historyStatus === 'concluido' && ord.status !== 'Entregue') return false;
      if (historyStatus === 'cancelado' && ord.status !== 'Cancelado') return false;
    }
    if (historyMethod !== 'todos') {
      if (historyMethod === 'delivery' && ord.tipoPedido !== 'delivery') return false;
      if (historyMethod === 'retirada' && ord.tipoPedido !== 'retirada') return false;
      if (historyMethod === 'balcao' && ord.tipoPedido !== 'balcao') return false;
    }
    return true;
  });

  const historyTotalRevenue = filteredHistory.reduce(
    (acc, ord) => (ord.status === 'Entregue' ? acc + ord.total : acc),
    0
  );

  const totalAlertsCount = unreadChatCount + pendingCancellationOrders.length + pendingPaymentChangeOrders.length;

  return (
    <div className="flex flex-col h-[100dvh] w-full bg-[#121214] text-stone-100 font-sans overflow-hidden select-none">
      {/* COMPACT MOBILE TOP STATUS BAR */}
      <header className="px-3.5 py-2.5 bg-[#18181B] border-b border-stone-800/90 flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToAdmin}
            className="w-9 h-9 rounded-xl bg-stone-800/90 hover:bg-stone-700 text-stone-300 flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer border border-stone-700/70"
            title="Voltar ao Painel"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Smartphone size={14} className="text-[#D94B2B] shrink-0" />
              <h1 className="text-sm font-extrabold text-white truncate tracking-tight">
                {settings.nomeLoja || 'Mobile PDV'}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => setShowShiftPauseModal(true)}
              className="flex items-center gap-1.5 text-[10px] text-stone-400 font-semibold cursor-pointer text-left hover:underline"
              title="Clique para gerenciar a pausa do turno"
            >
              {pauseRemaining.isPaused ? (
                <>
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                  <span className="text-amber-400 font-extrabold">
                    ⏸️ Pausado ({pauseRemaining.isIndefinite ? 'Indefinido' : pauseRemaining.formattedRemaining})
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>PDV Celular</span>
                  {shiftStatus.mode === 'especial' && (
                    <span className="text-amber-400 font-bold">• ⭐ Turno Especial</span>
                  )}
                </>
              )}
            </button>
          </div>
        </div>

        {/* Quick Top Right Actions: Shift Pause, Chat Alerts, Sound, iFood, Settings */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Shift Pause Trigger Button */}
          <button
            type="button"
            onClick={() => setShowShiftPauseModal(true)}
            className={`h-9 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-bold transition-all active:scale-95 cursor-pointer ${
              pauseRemaining.isPaused
                ? 'bg-amber-500/20 border-amber-500 text-amber-300 animate-pulse'
                : 'bg-stone-800/90 border-stone-700/70 text-stone-300 hover:text-white'
            }`}
            title={pauseRemaining.isPaused ? 'Turno Pausado - Clique para gerenciar' : 'Pausar Turno'}
          >
            <Pause size={14} className={pauseRemaining.isPaused ? 'fill-amber-400 text-amber-400' : ''} />
            <span className="font-extrabold text-[11px]">
              {pauseRemaining.isPaused
                ? (pauseRemaining.isIndefinite ? 'Pausado' : pauseRemaining.formattedRemaining)
                : 'Pausar'}
            </span>
          </button>

          {settings.ifood?.ativo && (
            <button
              type="button"
              onClick={handleSyncIfoodNow}
              disabled={syncingIfoodNow}
              className="h-9 px-2.5 rounded-xl bg-[#EA1D2C]/20 border border-[#EA1D2C]/50 text-red-300 flex items-center gap-1 text-[11px] font-black active:scale-95 transition-all cursor-pointer"
              title="Sincronizar iFood"
            >
              {syncingIfoodNow ? <Loader2 size={13} className="animate-spin" /> : <span>iF</span>}
            </button>
          )}

          {/* Central Messages / Alerts Button */}
          <button
            type="button"
            onClick={handleMessagesAlertClick}
            className={`relative h-9 px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-bold border transition-all active:scale-95 cursor-pointer ${
              totalAlertsCount > 0
                ? 'bg-amber-500 text-stone-950 border-amber-400 animate-pulse shadow-md'
                : 'bg-stone-800/90 text-stone-300 border-stone-700/70'
            }`}
            title="Central de Mensagens e Alertas"
          >
            <MessageCircle size={16} />
            {totalAlertsCount > 0 && (
              <span className="font-black text-[11px]">{totalAlertsCount}</span>
            )}
          </button>

          {/* Sound Quick Toggle */}
          <button
            type="button"
            onClick={() => setSoundAlertEnabled(!soundAlertEnabled)}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-all active:scale-95 cursor-pointer ${
              soundAlertEnabled
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                : 'bg-stone-800/90 border-stone-700/70 text-stone-500'
            }`}
            title={soundAlertEnabled ? 'Som Ativado' : 'Som Silenciado'}
          >
            {soundAlertEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>

          {/* Operational Settings Drawer Trigger */}
          <button
            type="button"
            onClick={() => setShowSettingsSheet(true)}
            className="w-9 h-9 rounded-xl bg-stone-800/90 border border-stone-700/70 text-stone-300 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            title="Ajustes Rápidos do PDV Mobile"
          >
            <SlidersHorizontal size={16} />
          </button>
        </div>
      </header>

      {/* SHIFT PAUSED BANNER (PROMINENT NOTIFICATION & DIRECT ACTIONS) */}
      {pauseRemaining.isPaused && (
        <div className="w-full px-3.5 py-2.5 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-stone-950 font-bold text-xs flex items-center justify-between gap-2 shadow-md shrink-0 z-10 border-b border-amber-600/30">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 leading-tight">
                <span className="font-black uppercase tracking-wider text-[11px]">⏸️ Turno Pausado</span>
                <span className="bg-stone-950 text-amber-300 text-[10px] px-1.5 py-0.5 rounded font-extrabold shrink-0">
                  {pauseRemaining.isIndefinite ? 'Até despausar' : `Restam ${pauseRemaining.formattedRemaining}`}
                </span>
              </div>
              {settings.turno?.pausaAtual?.motivo && (
                <p className="text-[10px] text-stone-900 truncate font-medium">
                  Motivo: {settings.turno.pausaAtual.motivo}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => unpauseShift(currentUser?.nome || currentUser?.username || 'Operador Mobile')}
              className="px-2.5 py-1 bg-stone-950 hover:bg-stone-900 active:scale-95 text-amber-400 text-[10px] font-black rounded-lg transition-all shadow-sm cursor-pointer"
            >
              Despausar
            </button>
            <button
              type="button"
              onClick={() => setShowShiftPauseModal(true)}
              className="px-2 py-1 bg-amber-600/30 hover:bg-amber-600/40 active:scale-95 text-stone-950 text-[10px] font-bold rounded-lg border border-amber-600/50 cursor-pointer"
            >
              Ajustar
            </button>
          </div>
        </div>
      )}

      {/* INTERACTION ALERT BANNER IF ANY UNSEEN PAYMENT CHANGE OR CANCELLATION */}
      {totalAlertsCount > 0 && (
        <button
          type="button"
          onClick={handleMessagesAlertClick}
          className="w-full px-3.5 py-2 bg-amber-500 text-stone-950 font-extrabold text-xs flex items-center justify-between gap-2 shadow-md shrink-0 z-10 cursor-pointer"
        >
          <div className="flex items-center gap-2 truncate">
            <AlertCircle size={15} className="shrink-0" />
            <span className="truncate">
              {pendingPaymentChangeOrders.length > 0
                ? `🔄 ${pendingPaymentChangeOrders.length} troca(s) de forma de pagamento solicitada(s)!`
                : pendingCancellationOrders.length > 0
                ? `⚠️ ${pendingCancellationOrders.length} solicitação(ões) de cancelamento!`
                : `💬 ${unreadChatCount} nova(s) mensagem(ns) de cliente no chat!`}
            </span>
          </div>
          <span className="px-2 py-0.5 bg-stone-950 text-amber-400 text-[10px] font-black rounded-lg shrink-0 uppercase">
            Ver Agora
          </span>
        </button>
      )}

      {/* MAIN VIEWPORT CONTENT */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden relative bg-[#121214]">
        {/* TAB 1: NOVOS PEDIDOS (Pending Acceptance) */}
        {activeTab === 'novo' && (
          <div className="p-3.5 space-y-3 pb-24 max-w-lg mx-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Bell size={16} className="text-amber-400" />
                  <span>Novos Pedidos na Fila</span>
                </h2>
                <p className="text-[11px] text-stone-400">
                  Aceite ou recuse rapidamente com 1 toque
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 font-black text-xs">
                {newOrders.length} {newOrders.length === 1 ? 'novo' : 'novos'}
              </span>
            </div>

            {newOrders.length === 0 ? (
              <div className="py-16 px-6 text-center bg-[#18181B] rounded-2xl border border-stone-800/80 space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-stone-800/80 text-stone-500 flex items-center justify-center mx-auto">
                  <Bell size={26} />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-stone-300">Nenhum pedido aguardando aceite</p>
                  <p className="text-xs text-stone-500">
                    Novos pedidos do Delivery, Totem ou iFood aparecerão aqui instantaneamente com alerta sonoro.
                  </p>
                </div>
                <div className="pt-2 flex flex-wrap justify-center gap-2">
                  {sortedActiveOrders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('ativo')}
                      className="px-4 py-2.5 rounded-xl bg-[#D94B2B] text-white text-xs font-extrabold cursor-pointer active:scale-95 transition-all"
                    >
                      Ver {sortedActiveOrders.length} Pedido(s) Ativo(s)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!activeDraftId) handleCreateNewDraft();
                      else setActiveTab('lancar');
                    }}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                  >
                    <Plus size={15} />
                    <span>Lançar Pedido Manual</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {newOrders.map((ord) => {
                  const delay = getOrderDelayMinutes(ord, prepMinutes);
                  const isPendingPix =
                    ord.pagamentoPendente &&
                    (ord.metodoPagamento === 'PIX' ||
                      (ord.formaPagamentoDetalhe && ord.formaPagamentoDetalhe.toUpperCase().includes('PIX')));

                  return (
                    <div
                      key={ord.id}
                      onClick={() => handleSelectOrder(ord.id)}
                      className="bg-[#18181B] rounded-2xl border-2 border-amber-500/70 p-4 space-y-3 shadow-lg active:scale-[0.99] transition-all cursor-pointer"
                    >
                      {/* Top Row: Senha, Channel, Price */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xl font-black text-amber-400 tracking-tight">
                            {ord.senha}
                          </span>
                          <span className="px-2 py-0.5 text-[10px] font-extrabold rounded-lg bg-stone-800 text-stone-200 uppercase border border-stone-700">
                            {ord.tipoPedido === 'delivery'
                              ? '🛵 Delivery'
                              : ord.tipoPedido === 'retirada'
                              ? '🏪 Retirada'
                              : '🍽️ Balcão'}
                          </span>
                          {ord.origem === 'ifood' && (
                            <span className="px-2 py-0.5 bg-[#EA1D2C] text-white text-[10px] font-black rounded-lg uppercase">
                              iFood {ord.ifoodDisplayId ? `#${ord.ifoodDisplayId}` : ''}
                            </span>
                          )}
                          {isPendingPix && (
                            <span className="px-2 py-0.5 bg-amber-500 text-stone-950 text-[10px] font-black rounded-lg animate-pulse uppercase">
                              PIX Pendente
                            </span>
                          )}
                          {delay > 0 && (
                            <span className="px-2 py-0.5 bg-red-600 text-white text-[10px] font-black rounded-lg animate-pulse">
                              +{delay} min
                            </span>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-lg font-black text-emerald-400 font-mono block leading-none">
                            R$ {ord.total.toFixed(2)}
                          </span>
                          <span className="text-[10px] text-stone-400 font-medium">
                            {ord.dataCriacao}
                          </span>
                        </div>
                      </div>

                      {/* Customer & Address Summary */}
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-white flex items-center justify-between">
                          <span>👤 {ord.cliente}</span>
                          {ord.whatsapp && (
                            <span className="text-[11px] text-stone-400 font-mono">{ord.whatsapp}</span>
                          )}
                        </div>
                        {ord.tipoPedido === 'delivery' && ord.enderecoEntrega && (
                          <div className="text-[11px] text-stone-300 flex items-start gap-1">
                            <MapPin size={13} className="text-[#D94B2B] shrink-0 mt-0.5" />
                            <span className="line-clamp-1">
                              {ord.enderecoEntrega.rua}, {ord.enderecoEntrega.numero} - {ord.enderecoEntrega.bairro}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Items Preview Box */}
                      <div className="bg-stone-900/90 rounded-xl p-2.5 border border-stone-800 space-y-1">
                        {ord.itens.slice(0, 3).map((it, idx) => {
                          const compUnit = getOrderItemComplementsUnitPrice(it);
                          const itemTotal = getOrderItemTotal(it);
                          return (
                            <div key={idx} className="text-xs text-stone-200 space-y-0.5">
                              <div className="flex justify-between gap-2">
                                <span className="font-semibold truncate">
                                  <strong className="text-amber-400">{it.quantidade}x</strong> {it.nomeProduto}
                                  {compUnit > 0 && (
                                    <span className="text-[10px] text-emerald-400 font-normal ml-1">(+adic.)</span>
                                  )}
                                </span>
                                <span className="text-stone-300 font-mono text-[11px] shrink-0">
                                  R$ {itemTotal.toFixed(2).replace('.', ',')}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                        {ord.itens.length > 3 && (
                          <div className="text-[11px] text-amber-400 font-bold pt-0.5">
                            + {ord.itens.length - 3} outro(s) item(ns)... Toque para ver tudo
                          </div>
                        )}
                      </div>

                      {/* Payment Status Pill */}
                      <div className="flex items-center justify-between text-[11px] pt-0.5">
                        {isOrderFullyPaid(ord) ? (
                          <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-lg font-extrabold">
                            ✓ PAGO: {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg font-extrabold">
                            ⚠️ COBRAR: {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                          </span>
                        )}
                        <span className="text-stone-400 font-semibold flex items-center gap-0.5">
                          <span>Detalhes</span>
                          <ChevronRight size={14} />
                        </span>
                      </div>

                      {/* Direct 1-Tap Action Buttons on Card */}
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-stone-800">
                        <button
                          type="button"
                          onClick={(e) => handleOpenRefuseModal(ord, e)}
                          className="py-3 px-2 rounded-xl bg-red-950/80 hover:bg-red-900 border border-red-800/70 text-red-300 font-extrabold text-xs uppercase tracking-wider active:scale-95 transition-all cursor-pointer"
                        >
                          Recusar
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAcceptOrder(ord.id, e);
                          }}
                          className="col-span-2 py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-black text-xs uppercase tracking-wider shadow-md flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                        >
                          <CheckCircle2 size={16} />
                          <span>Aceitar e Preparar</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PEDIDOS ATIVOS (Preparing, Ready, Out for Delivery) */}
        {activeTab === 'ativo' && (
          <div className="p-3.5 space-y-3 pb-24 max-w-lg mx-auto">
            {/* Horizontal Quick Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {[
                { id: 'todos', label: 'Todos', count: sortedActiveOrders.length },
                {
                  id: 'preparando',
                  label: '🔥 Preparando',
                  count: sortedActiveOrders.filter((o) => o.status === 'Preparando').length,
                },
                {
                  id: 'pronto',
                  label: '✅ Prontos',
                  count: sortedActiveOrders.filter((o) => o.status === 'Pronto' && !o.saiuParaEntrega).length,
                },
                {
                  id: 'rota',
                  label: '🛵 Em Rota',
                  count: sortedActiveOrders.filter((o) => o.status === 'Saiu para Entrega' || Boolean(o.saiuParaEntrega)).length,
                },
              ].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setActiveFilterChip(chip.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 border ${
                    activeFilterChip === chip.id
                      ? 'bg-[#D94B2B] text-white border-[#D94B2B] shadow-sm'
                      : 'bg-[#18181B] text-stone-400 border-stone-800 hover:text-stone-200'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      activeFilterChip === chip.id ? 'bg-black/30 text-white' : 'bg-stone-800 text-stone-400'
                    }`}
                  >
                    {chip.count}
                  </span>
                </button>
              ))}
            </div>

            {filteredActiveOrders.length === 0 ? (
              <div className="py-16 px-6 text-center bg-[#18181B] rounded-2xl border border-stone-800/80 space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-stone-800/80 text-stone-500 flex items-center justify-center mx-auto">
                  <ShoppingBag size={26} />
                </div>
                <p className="text-sm font-bold text-stone-300">Nenhum pedido ativo neste filtro</p>
                <p className="text-xs text-stone-500">
                  Os pedidos em preparo na cozinha, prontos para retirada ou em rota de entrega aparecem aqui.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredActiveOrders.map((ord) => {
                  const category = getActiveOrderCategory(ord);
                  const delay = getOrderDelayMinutes(ord, prepMinutes);
                  const unreadMessages = Math.max(
                    (ord.chatMessages || []).filter((m) => m.sender === 'cliente' && !m.read).length,
                    (ord.mensagensChat || []).filter((m) => m.remetente === 'cliente' && !m.lida).length
                  );
                  const hasPendingCancel =
                    ord.cancellationRequest?.status === 'pendente' ||
                    ord.solicitacaoCancelamento?.status === 'pendente';

                  return (
                    <div
                      key={ord.id}
                      onClick={() => handleSelectOrder(ord.id)}
                      className="bg-[#18181B] rounded-2xl border border-stone-800 hover:border-stone-700 p-4 space-y-3 shadow-md active:scale-[0.99] transition-all cursor-pointer"
                    >
                      {/* Top Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-lg font-black text-white">{ord.senha}</span>
                          <span className={`px-2 py-0.5 text-[10px] uppercase rounded-lg ${category.badgeClass}`}>
                            {category.badge}
                          </span>
                          <span className="px-2 py-0.5 text-[10px] font-bold rounded-lg bg-stone-800 text-stone-300 uppercase">
                            {ord.tipoPedido === 'delivery'
                              ? '🛵 Delivery'
                              : ord.tipoPedido === 'retirada'
                              ? '🏪 Retirada'
                              : '🍽️ Balcão'}
                          </span>
                          {ord.origem === 'ifood' && (
                            <span className="px-1.5 py-0.5 bg-[#EA1D2C] text-white text-[9px] font-black rounded uppercase">
                              iFood
                            </span>
                          )}
                          {delay > 0 && (
                            <span className="px-1.5 py-0.5 bg-red-600 text-white text-[9px] font-black rounded animate-pulse">
                              +{delay} min
                            </span>
                          )}
                        </div>
                        <span className="text-base font-black text-white font-mono shrink-0">
                          R$ {ord.total.toFixed(2)}
                        </span>
                      </div>

                      {/* Customer & Badges */}
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-stone-200 truncate">👤 {ord.cliente}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {unreadMessages > 0 && (
                            <span className="px-2 py-0.5 bg-blue-600 text-white text-[10px] font-black rounded-full flex items-center gap-1 animate-bounce">
                              <MessageCircle size={11} /> {unreadMessages}
                            </span>
                          )}
                          {hasPendingCancel && (
                            <span className="px-2 py-0.5 bg-red-600 text-white text-[10px] font-black rounded-full animate-pulse">
                              Cancelar?
                            </span>
                          )}
                          {ord.trocaFormaPagamento && !ord.trocaFormaPagamento.visualizado && (
                            <span className="px-2 py-0.5 bg-orange-500 text-white text-[10px] font-black rounded-full animate-pulse">
                              🔄 Troca Pgto
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Compact Items Line */}
                      <div className="text-[11px] text-stone-400 bg-stone-900/80 px-3 py-2 rounded-xl border border-stone-800/80 line-clamp-2">
                        {ord.itens.map((it) => `${it.quantidade}x ${it.nomeProduto}`).join(' • ')}
                      </div>

                      {/* Payment Status & Quick Primary Action Button */}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-800/80">
                        <div className="min-w-0">
                          {isOrderFullyPaid(ord) ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-400">
                              <CheckCircle2 size={12} />
                              <span className="truncate">Pago ({ord.formaPagamentoDetalhe || ord.metodoPagamento})</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCashierPaymentModal(ord, false);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-extrabold flex items-center gap-1 active:scale-95 cursor-pointer"
                            >
                              <Banknote size={12} />
                              <span>Cobrar R$ {ord.total.toFixed(2)}</span>
                            </button>
                          )}
                        </div>

                        {/* One-Tap Next Status Progression */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              printOrderReceipt(ord, settings, 'pedidos', true);
                            }}
                            className="p-2 rounded-xl bg-stone-800 text-stone-300 hover:text-white border border-stone-700 active:scale-95 cursor-pointer"
                            title="Imprimir"
                          >
                            <Printer size={15} />
                          </button>

                          {ord.status === 'Preparando' ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateOrderStatus(ord.id, 'Pronto');
                                if (ord.tipoPedido === 'retirada' || ord.tipoPedido === 'balcao') {
                                  sendOrderToPanel(ord.id);
                                }
                              }}
                              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                            >
                              <CheckCircle2 size={14} />
                              <span>Pronto</span>
                            </button>
                          ) : ord.tipoPedido === 'delivery' && !ord.saiuParaEntrega && ord.status !== 'Saiu para Entrega' ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                markOutForDelivery(ord.id);
                              }}
                              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                            >
                              <Bike size={14} />
                              <span>Despachar</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!isOrderFullyPaid(ord)) {
                                  openCashierPaymentModal(ord, true);
                                } else {
                                  updateOrderStatus(ord.id, 'Entregue');
                                }
                              }}
                              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
                            >
                              <Check size={14} />
                              <span>Concluir</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: LANÇAR PEDIDO MANUAL (Mobile POS Builder) */}
        {activeTab === 'lancar' && (
          <div className="flex flex-col h-full max-w-lg mx-auto">
            {/* Top Draft Selector Bar + Step Switcher ('Cardápio' vs 'Cliente & Sacola') */}
            <div className="p-3 bg-[#18181B] border-b border-stone-800 space-y-2.5 shrink-0">
              {/* Draft switcher pills */}
              <div className="flex items-center justify-between gap-2 overflow-x-auto scrollbar-none">
                <div className="flex items-center gap-1.5">
                  {drafts.map((d) => {
                    const isAct = d.id === activeDraftId;
                    const count = d.itens.reduce((s, i) => s + i.quantidade, 0);
                    return (
                      <div
                        key={d.id}
                        onClick={() => setActiveDraftId(d.id)}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer border transition-all ${
                          isAct
                            ? 'bg-amber-500 text-stone-950 border-amber-400'
                            : 'bg-stone-800 text-stone-300 border-stone-700'
                        }`}
                      >
                        <span className="truncate max-w-[90px]">
                          {d.clienteNome.trim() || `#${d.draftNumber}`}
                        </span>
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${isAct ? 'bg-stone-950 text-amber-400' : 'bg-stone-700 text-stone-300'}`}>
                          {count}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleRemoveDraft(d.id, e)}
                          className="p-0.5 hover:opacity-75"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={handleCreateNewDraft}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-1 shrink-0 active:scale-95 cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Novo Rascunho</span>
                </button>
              </div>

              {/* Segmented Toggle: 1. Cardápio | 2. Sacola & Pagamento */}
              {activeDraft && (
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-stone-900 rounded-xl border border-stone-800">
                  <button
                    type="button"
                    onClick={() => setMobileDraftStep('cardapio')}
                    className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      mobileDraftStep === 'cardapio'
                        ? 'bg-[#D94B2B] text-white shadow-xs'
                        : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    <Store size={14} />
                    <span>1. Cardápio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileDraftStep('sacola')}
                    className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      mobileDraftStep === 'sacola'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    <ShoppingBag size={14} />
                    <span>
                      2. Sacola ({activeDraft.itens.reduce((s, i) => s + i.quantidade, 0)})
                    </span>
                  </button>
                </div>
              )}
            </div>

            {!activeDraft ? (
              <div className="p-8 text-center space-y-4 my-auto">
                <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
                  <Plus size={32} />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-white">Novo Atendimento Rápido</h3>
                  <p className="text-xs text-stone-400 max-w-xs mx-auto">
                    Lance pedidos de Balcão, Retirada ou Delivery diretamente pelo celular.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCreateNewDraft}
                  className="px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider shadow-lg active:scale-95 transition-all cursor-pointer inline-flex items-center gap-2"
                >
                  <Plus size={18} />
                  <span>Iniciar Novo Pedido</span>
                </button>
              </div>
            ) : mobileDraftStep === 'cardapio' ? (
              /* MOBILE POS STEP 1: INTERACTIVE MENU */
              <div className="flex-1 flex flex-col overflow-hidden">
                <div className="p-3 bg-[#18181B]/60 border-b border-stone-800/80 space-y-2 shrink-0">
                  {/* Search Input */}
                  <div className="relative">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                    <input
                      type="text"
                      placeholder="Buscar produto ou código PDV..."
                      value={menuSearchTerm}
                      onChange={(e) => setMenuSearchTerm(e.target.value)}
                      className="w-full pl-9 pr-8 py-2 text-xs bg-stone-900 border border-stone-700/80 rounded-xl text-white placeholder-stone-500 focus:outline-none focus:border-amber-500"
                    />
                    {menuSearchTerm && (
                      <button
                        type="button"
                        onClick={() => setMenuSearchTerm('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {/* Category Horizontal Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                    <button
                      type="button"
                      onClick={() => setMenuCategoryId('all')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        menuCategoryId === 'all'
                          ? 'bg-amber-500 text-stone-950'
                          : 'bg-stone-800 text-stone-300 border border-stone-700'
                      }`}
                    >
                      Todos
                    </button>
                    {categories
                      .filter((c) => c.ativa)
                      .map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setMenuCategoryId(cat.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                            menuCategoryId === cat.id
                              ? 'bg-amber-500 text-stone-950'
                              : 'bg-stone-800 text-stone-300 border border-stone-700'
                          }`}
                        >
                          {cat.nome}
                        </button>
                      ))}
                  </div>
                </div>

                {/* Product List for Mobile Touch */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2 pb-32">
                  {(() => {
                    const activeProds = pdvProducts.filter((p) => {
                      if (!isProductActiveInChannel(p, activeDraftChannel)) return false;
                      if (menuCategoryId !== 'all' && p.categoriaId !== menuCategoryId) return false;
                      if (menuSearchTerm.trim() !== '') {
                        const term = menuSearchTerm.toLowerCase();
                        return (
                          p.nome.toLowerCase().includes(term) ||
                          p.descricao.toLowerCase().includes(term) ||
                          Boolean(p.codigoPdv && p.codigoPdv.toLowerCase().includes(term))
                        );
                      }
                      return true;
                    });

                    if (activeProds.length === 0) {
                      return (
                        <div className="py-12 text-center text-stone-500 text-xs">
                          Nenhum produto encontrado.
                        </div>
                      );
                    }

                    return activeProds.map((prod) => {
                      const inCartQty = activeDraft.itens
                        .filter((i) => i.produtoId === prod.id)
                        .reduce((s, i) => s + i.quantidade, 0);

                      return (
                        <div
                          key={prod.id}
                          onClick={() => handleOpenProductCustomization(prod)}
                          className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 active:scale-[0.98] cursor-pointer ${
                            inCartQty > 0
                              ? 'bg-amber-500/10 border-amber-500/60'
                              : 'bg-[#18181B] border-stone-800'
                          }`}
                        >
                          {prod.imagem && (
                            <img
                              src={prod.imagem}
                              alt={prod.nome}
                              className="w-14 h-14 rounded-xl object-cover shrink-0 bg-stone-800"
                            />
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {prod.codigoPdv && (
                                <span className="px-1.5 py-0.2 rounded bg-stone-800 text-stone-400 font-mono text-[10px] font-bold">
                                  #{prod.codigoPdv}
                                </span>
                              )}
                              <h4 className="font-extrabold text-white text-xs truncate">{prod.nome}</h4>
                              {prod.isCombo && (
                                <span className="px-1.5 py-0.2 rounded-full bg-violet-500/20 text-violet-300 text-[9px] font-bold border border-violet-500/30">
                                  Combo
                                </span>
                              )}
                            </div>
                            {prod.descricao && (
                              <p className="text-[11px] text-stone-400 line-clamp-1 mt-0.5">{prod.descricao}</p>
                            )}
                            <div className="text-xs font-black text-amber-400 mt-1">
                              {formatProductDisplayPrice(prod, ingredients, complementGroups, activeDraftChannel, products)}
                            </div>
                          </div>

                          <div className="shrink-0 flex items-center gap-2">
                            {inCartQty > 0 && (
                              <span className="w-6 h-6 rounded-full bg-amber-500 text-stone-950 font-black text-xs flex items-center justify-center">
                                {inCartQty}
                              </span>
                            )}
                            <div className="w-9 h-9 rounded-xl bg-stone-800 text-amber-400 flex items-center justify-center border border-stone-700">
                              <Plus size={18} />
                            </div>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>

                {/* Sticky Bottom Floating Cart Summary Bar */}
                {activeDraft.itens.length > 0 && (
                  <div className="fixed bottom-16 left-0 right-0 p-3 z-20 pointer-events-none max-w-lg mx-auto">
                    <button
                      type="button"
                      onClick={() => setMobileDraftStep('sacola')}
                      className="pointer-events-auto w-full py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xl flex items-center justify-between font-extrabold text-xs uppercase tracking-wider active:scale-98 transition-all cursor-pointer border border-emerald-400/40"
                    >
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-lg bg-black/25 font-black">
                          {activeDraft.itens.reduce((s, i) => s + i.quantidade, 0)} itens
                        </span>
                        <span>Avançar para Sacola / Pagamento</span>
                      </div>
                      <span className="text-sm font-black font-mono">
                        R${' '}
                        {activeDraft.itens
                          .reduce((acc, item) => {
                            const compSum = item.complementosSelecionados.reduce((s, c) => s + c.preco, 0);
                            return acc + (item.precoUnitario + compSum) * item.quantidade;
                          }, 0)
                          .toFixed(2)}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* MOBILE POS STEP 2: SACOLA, CLIENTE, ENDEREÇO & PAGAMENTO */
              <div className="flex-1 overflow-y-auto p-3.5 space-y-4 pb-28">
                {/* 1. Order Type */}
                <div className="bg-[#18181B] p-3 rounded-2xl border border-stone-800 space-y-2">
                  <label className="block text-[10px] font-bold text-stone-400 uppercase tracking-wider">
                    Modalidade do Pedido
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['balcao', 'retirada', 'delivery'] as const).map((tipo) => (
                      <button
                        key={tipo}
                        type="button"
                        onClick={() => updateActiveDraft((d) => ({ ...d, tipoPedido: tipo }))}
                        className={`py-2.5 px-2 rounded-xl text-xs font-extrabold capitalize transition-all cursor-pointer ${
                          activeDraft.tipoPedido === tipo
                            ? 'bg-amber-500 text-stone-950 shadow-xs'
                            : 'bg-stone-900 text-stone-400 border border-stone-800'
                        }`}
                      >
                        {tipo === 'balcao' && '🍽️ Balcão'}
                        {tipo === 'retirada' && '🏪 Retirada'}
                        {tipo === 'delivery' && '🛵 Delivery'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Customer Identification */}
                <div className="bg-[#18181B] p-3.5 rounded-2xl border border-stone-800 space-y-3">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
                    Identificação do Cliente
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      placeholder="Nome do Cliente (Opcional)"
                      value={activeDraft.clienteNome}
                      onChange={(e) => {
                        updateActiveDraft((d) => ({ ...d, clienteNome: e.target.value }));
                        if (searchedTerm) setSearchedTerm(null);
                      }}
                      className="w-full px-3 py-2.5 text-xs bg-stone-900 border border-stone-700 rounded-xl text-white placeholder-stone-500"
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="tel"
                        placeholder="WhatsApp (11) 99999-8888"
                        value={activeDraft.clienteWhatsapp}
                        onChange={(e) => {
                          const formatted = formatPhone(e.target.value);
                          updateActiveDraft((d) => ({ ...d, clienteWhatsapp: formatted }));
                          if (searchedTerm) setSearchedTerm(null);
                        }}
                        className="flex-1 px-3 py-2.5 text-xs bg-stone-900 border border-stone-700 rounded-xl text-white placeholder-stone-500"
                      />
                      <button
                        type="button"
                        onClick={handleTriggerCustomerSearch}
                        className="px-3 py-2.5 bg-amber-500 text-stone-950 font-bold rounded-xl text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Search size={14} />
                        <span>Buscar</span>
                      </button>
                    </div>
                  </div>

                  {customerHistory.items.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-bold text-amber-300 uppercase">
                        <span>Histórico Encontrado</span>
                        <button
                          type="button"
                          onClick={() => setSearchedTerm(null)}
                          className="underline text-stone-400"
                        >
                          Fechar
                        </button>
                      </div>
                      {customerHistory.items.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-2 rounded-lg bg-stone-900 border border-stone-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">{item.name}</div>
                            {item.rua && (
                              <div className="text-[10px] text-stone-400 truncate">
                                {item.rua}, {item.numero} - {item.bairro}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleUseCustomerHistory(item)}
                            className="px-2.5 py-1 bg-amber-500 text-stone-950 font-bold text-[11px] rounded-lg shrink-0 cursor-pointer"
                          >
                            Usar
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. Delivery Address if Delivery */}
                {activeDraft.tipoPedido === 'delivery' && (
                  <div className="bg-[#18181B] p-3.5 rounded-2xl border border-stone-800 space-y-2.5">
                    <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1">
                      <MapPin size={12} /> Endereço de Entrega
                    </span>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="CEP (Opcional)"
                        value={activeDraft.endereco.cep || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateActiveDraft((d) => ({
                            ...d,
                            endereco: { ...d.endereco, cep: val },
                          }));
                          if (val.replace(/\D/g, '').length === 8) {
                            handleSearchCep(val);
                          }
                        }}
                        className="flex-1 px-3 py-2 text-xs bg-stone-900 border border-stone-700 rounded-xl text-white"
                      />
                      <button
                        type="button"
                        disabled={isSearchingCep}
                        onClick={() => handleSearchCep(activeDraft.endereco.cep || '')}
                        className="px-3 py-2 bg-stone-800 text-stone-200 text-xs font-bold rounded-xl border border-stone-700 cursor-pointer"
                      >
                        {isSearchingCep ? <Loader2 size={14} className="animate-spin" /> : 'Buscar CEP'}
                      </button>
                    </div>
                    {cepStatusMessage && (
                      <p className="text-[10px] text-amber-400 font-semibold">{cepStatusMessage}</p>
                    )}
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="Rua / Logradouro"
                        value={activeDraft.endereco.rua}
                        onChange={(e) =>
                          updateActiveDraft((d) => ({
                            ...d,
                            endereco: { ...d.endereco, rua: e.target.value },
                          }))
                        }
                        className="col-span-2 px-3 py-2 text-xs bg-stone-900 border border-stone-700 rounded-xl text-white"
                      />
                      <input
                        type="text"
                        placeholder="Nº"
                        value={activeDraft.endereco.numero}
                        onChange={(e) =>
                          updateActiveDraft((d) => ({
                            ...d,
                            endereco: { ...d.endereco, numero: e.target.value },
                          }))
                        }
                        className="px-3 py-2 text-xs bg-stone-900 border border-stone-700 rounded-xl text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Bairro"
                        value={activeDraft.endereco.bairro}
                        onChange={(e) =>
                          updateActiveDraft((d) => ({
                            ...d,
                            endereco: { ...d.endereco, bairro: e.target.value },
                          }))
                        }
                        className="px-3 py-2 text-xs bg-stone-900 border border-stone-700 rounded-xl text-white"
                      />
                      <input
                        type="text"
                        placeholder="Complemento"
                        value={activeDraft.endereco.complemento}
                        onChange={(e) =>
                          updateActiveDraft((d) => ({
                            ...d,
                            endereco: { ...d.endereco, complemento: e.target.value },
                          }))
                        }
                        className="px-3 py-2 text-xs bg-stone-900 border border-stone-700 rounded-xl text-white"
                      />
                    </div>
                  </div>
                )}

                {/* 4. Cart Items List */}
                <div className="bg-[#18181B] p-3.5 rounded-2xl border border-stone-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">
                      Itens na Sacola ({activeDraft.itens.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setMobileDraftStep('cardapio')}
                      className="text-xs font-bold text-amber-400 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={13} /> Adicionar mais
                    </button>
                  </div>

                  {activeDraft.itens.length === 0 ? (
                    <div className="py-6 text-center text-stone-500 text-xs">
                      Sacola vazia. Volte ao cardápio para adicionar itens.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {activeDraft.itens.map((item) => {
                        const compSum = item.complementosSelecionados.reduce((s, c) => s + c.preco, 0);
                        const itemTotal = (item.precoUnitario + compSum) * item.quantidade;
                        return (
                          <div
                            key={item.id}
                            className="p-2.5 rounded-xl bg-stone-900 border border-stone-800 space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-white block">{item.nomeProduto}</span>
                                {item.complementosSelecionados.length > 0 && (
                                  <span className="text-[10px] text-stone-400 block">
                                    + {item.complementosSelecionados.map((c) => c.ingredienteNome).join(', ')}
                                  </span>
                                )}
                                {item.ingredientesRemovidos.length > 0 && (
                                  <span className="text-[10px] text-red-400 block">
                                    Sem: {item.ingredientesRemovidos.join(', ')}
                                  </span>
                                )}
                              </div>
                              <span className="text-xs font-black text-amber-400 font-mono shrink-0">
                                R$ {itemTotal.toFixed(2)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between pt-1 border-t border-stone-800">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateDraftItemQty(item.id, -1)}
                                  className="w-7 h-7 rounded-lg bg-stone-800 text-white font-bold flex items-center justify-center cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="text-xs font-bold text-white w-5 text-center">{item.quantidade}</span>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateDraftItemQty(item.id, 1)}
                                  className="w-7 h-7 rounded-lg bg-stone-800 text-white font-bold flex items-center justify-center cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveDraftItem(item.id)}
                                className="text-[11px] text-red-400 font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 size={12} /> Remover
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 5. Payment & Status */}
                <div
                  className={`p-3.5 rounded-2xl border space-y-3 ${
                    paymentError && (!activeDraft.metodoPagamento || !activeDraft.statusPagamento)
                      ? 'bg-red-950/30 border-red-500'
                      : 'bg-[#18181B] border-stone-800'
                  }`}
                >
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">
                    Pagamento & Status
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={activeDraft.metodoPagamento || ''}
                      onChange={(e) => {
                        updateActiveDraft((d) => ({ ...d, metodoPagamento: e.target.value as any }));
                        setPaymentError(false);
                      }}
                      className="w-full px-3 py-2.5 text-xs font-bold bg-stone-900 border border-stone-700 rounded-xl text-white"
                    >
                      <option value="">Forma de Pgto...</option>
                      <option value="Caixa">Pagar no Caixa</option>
                      <option value="PIX">PIX</option>
                      <option value="Dinheiro">Dinheiro</option>
                      <option value="Cartão de Crédito">Cartão de Crédito</option>
                      <option value="Cartão de Débito">Cartão de Débito</option>
                    </select>

                    <div className="grid grid-cols-2 gap-1 bg-stone-900 p-1 rounded-xl border border-stone-700">
                      <button
                        type="button"
                        onClick={() => {
                          updateActiveDraft((d) => ({ ...d, statusPagamento: 'Pendente' }));
                          setPaymentError(false);
                        }}
                        className={`py-1.5 text-[11px] font-extrabold rounded-lg cursor-pointer ${
                          activeDraft.statusPagamento === 'Pendente'
                            ? 'bg-amber-500 text-stone-950'
                            : 'text-stone-400'
                        }`}
                      >
                        Pendente
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateActiveDraft((d) => ({ ...d, statusPagamento: 'Pago' }));
                          setPaymentError(false);
                        }}
                        className={`py-1.5 text-[11px] font-extrabold rounded-lg cursor-pointer ${
                          activeDraft.statusPagamento === 'Pago'
                            ? 'bg-emerald-600 text-white'
                            : 'text-stone-400'
                        }`}
                      >
                        ✓ Pago
                      </button>
                    </div>
                  </div>

                  {activeDraft.metodoPagamento === 'Dinheiro' && (
                    <input
                      type="text"
                      placeholder="Troco para quanto? Ex: 50,00"
                      value={activeDraft.trocoPara}
                      onChange={(e) => updateActiveDraft((d) => ({ ...d, trocoPara: e.target.value }))}
                      className="w-full px-3 py-2 text-xs bg-stone-900 border border-stone-700 rounded-xl text-white"
                    />
                  )}
                </div>

                {/* Conclude Order Button */}
                <button
                  type="button"
                  onClick={handleConcludeDraftOrder}
                  className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm uppercase tracking-wider shadow-xl flex items-center justify-center gap-2 active:scale-98 transition-all cursor-pointer"
                >
                  <CheckCircle2 size={18} />
                  <span>Concluir e Enviar Pedido</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: PEDIDOS AGENDADOS */}
        {activeTab === 'agendados' && (
          <div className="p-3.5 space-y-3 pb-24 max-w-lg mx-auto">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Calendar size={16} className="text-purple-400" />
                  <span>Pedidos Agendados</span>
                </h2>
                <p className="text-[11px] text-stone-400">
                  Entram em produção automaticamente no horário de preparo
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-purple-500/20 border border-purple-500/40 text-purple-300 font-black text-xs">
                {scheduledOrders.length}
              </span>
            </div>

            {scheduledOrders.length === 0 ? (
              <div className="py-16 px-6 text-center bg-[#18181B] rounded-2xl border border-stone-800/80 space-y-2">
                <Calendar size={28} className="text-stone-500 mx-auto" />
                <p className="text-sm font-bold text-stone-300">Nenhum pedido agendado</p>
              </div>
            ) : (
              <div className="space-y-3">
                {scheduledOrders.map((ord) => {
                  const isDue = isScheduledOrderDueForPrep(ord, prepMinutes);
                  return (
                    <div
                      key={ord.id}
                      onClick={() => handleSelectOrder(ord.id)}
                      className="bg-[#18181B] rounded-2xl border border-purple-500/40 p-4 space-y-2.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-lg font-black text-white">{ord.senha}</span>
                        <span className="px-2.5 py-1 rounded-lg bg-purple-500/20 text-purple-300 text-xs font-extrabold">
                          📅 {ord.agendadoPara || 'Agendado'}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-stone-200">👤 {ord.cliente}</div>
                      <div className="flex items-center justify-between pt-2 border-t border-stone-800">
                        <span className="text-sm font-black text-emerald-400 font-mono">
                          R$ {ord.total.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleAcceptOrder(ord.id, e)}
                          className={`px-3.5 py-2 rounded-xl font-extrabold text-xs cursor-pointer ${
                            isDue
                              ? 'bg-amber-500 text-stone-950 animate-pulse'
                              : 'bg-purple-600 text-white'
                          }`}
                        >
                          Iniciar Preparo Agora
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: HISTÓRICO DE PEDIDOS (Mobile Cards with Expandable Summary) */}
        {activeTab === 'historico' && (
          <div className="p-3.5 space-y-3 pb-24 max-w-lg mx-auto">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                <History size={16} className="text-stone-400" />
                <span>Histórico do PDV</span>
              </h2>
              <button
                type="button"
                onClick={() => setOnlyCurrentShift(!onlyCurrentShift)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer ${
                  onlyCurrentShift
                    ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                    : 'bg-stone-800 border-stone-700 text-stone-300'
                }`}
              >
                {onlyCurrentShift ? 'Turno Atual' : 'Todos (48h)'}
              </button>
            </div>

            {/* Search & Status Filter */}
            <div className="bg-[#18181B] p-3 rounded-2xl border border-stone-800 space-y-2">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  placeholder="Buscar senha, cliente ou celular..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-stone-900 border border-stone-700 rounded-xl text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={historyStatus}
                  onChange={(e) => setHistoryStatus(e.target.value)}
                  className="bg-stone-900 border border-stone-700 rounded-xl p-2 text-xs text-stone-200"
                >
                  <option value="todos">Status: Todos</option>
                  <option value="concluido">Concluídos</option>
                  <option value="cancelado">Cancelados</option>
                </select>
                <select
                  value={historyMethod}
                  onChange={(e) => setHistoryMethod(e.target.value)}
                  className="bg-stone-900 border border-stone-700 rounded-xl p-2 text-xs text-stone-200"
                >
                  <option value="todos">Entrega: Todas</option>
                  <option value="delivery">Delivery</option>
                  <option value="retirada">Retirada</option>
                  <option value="balcao">Balcão</option>
                </select>
              </div>
            </div>

            {/* Revenue & Count Summary Card */}
            <div className="bg-[#18181B] px-4 py-3 rounded-2xl border border-stone-800 flex items-center justify-between text-xs">
              <span className="text-stone-400">
                Pedidos: <strong className="text-white">{filteredHistory.length}</strong>
              </span>
              <span className="text-stone-400">
                Total Vendas: <strong className="text-emerald-400 text-sm font-mono">R$ {historyTotalRevenue.toFixed(2)}</strong>
              </span>
            </div>

            {/* Mobile History Cards */}
            <div className="space-y-2.5">
              {filteredHistory.length === 0 ? (
                <div className="py-12 text-center text-stone-500 text-xs">
                  Nenhum pedido encontrado no histórico.
                </div>
              ) : (
                filteredHistory.map((ord) => {
                  const isExpanded = expandedHistoryOrderIds.includes(ord.id);
                  return (
                    <div
                      key={ord.id}
                      className="bg-[#18181B] rounded-2xl border border-stone-800 overflow-hidden"
                    >
                      <div
                        onClick={() => toggleExpandHistoryOrder(ord.id)}
                        className="p-3.5 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-sm text-white">{ord.senha}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                ord.status === 'Entregue'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-red-500/20 text-red-300'
                              }`}
                            >
                              {ord.status === 'Entregue' ? 'Concluído' : ord.status}
                            </span>
                            <span className="text-[10px] text-stone-400">{ord.dataCriacao}</span>
                          </div>
                          <div className="text-xs font-semibold text-stone-300 truncate">
                            {ord.cliente} • {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-black text-sm text-white">
                            R$ {ord.total.toFixed(2)}
                          </span>
                          {isExpanded ? <ChevronUp size={16} className="text-amber-400" /> : <ChevronDown size={16} className="text-stone-500" />}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="px-3.5 pb-3.5 pt-2 border-t border-stone-800 bg-stone-900/60 space-y-2.5 text-xs">
                          <div className="space-y-1">
                            {ord.itens.map((it, idx) => {
                              const compUnit = getOrderItemComplementsUnitPrice(it);
                              const itemTotal = getOrderItemTotal(it);
                              const qty = Number(it.quantidade) || 1;
                              return (
                                <div key={idx} className="space-y-0.5">
                                  <div className="flex justify-between text-stone-200 font-semibold">
                                    <span>{qty}x {it.nomeProduto}</span>
                                    <span className="font-mono">R$ {itemTotal.toFixed(2).replace('.', ',')}</span>
                                  </div>
                                  {compUnit > 0 && (
                                    <div className="pl-2 text-[10px] text-stone-400 flex justify-between">
                                      <span>Valor base ({qty}x R$ {Number(it.precoUnitario || 0).toFixed(2).replace('.', ',')})</span>
                                      <span className="font-mono">R$ {(Number(it.precoUnitario || 0) * qty).toFixed(2).replace('.', ',')}</span>
                                    </div>
                                  )}
                                  {it.complementosSelecionados && it.complementosSelecionados.length > 0 && (
                                    <div className="pl-2 space-y-0.5">
                                      {it.complementosSelecionados.map((c, cIdx) => {
                                        const cp = Number(c.preco || 0);
                                        return (
                                          <div key={cIdx} className="flex justify-between text-[10px] text-stone-400">
                                            <span>+ {c.ingredienteNome}</span>
                                            <span className="font-mono">
                                              {cp > 0 ? `+ R$ ${(cp * qty).toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                            {ord.complementosPedido && ord.complementosPedido.length > 0 && (
                              <div className="pt-1 border-t border-dashed border-stone-800">
                                <span className="text-[10px] font-bold text-amber-400 block mb-0.5">
                                  🛍️ Itens da Sacola:
                                </span>
                                {ord.complementosPedido.map((c, cIdx) => {
                                  const qty = Number(c.quantidade) || 1;
                                  const price = Number(c.preco) || 0;
                                  return (
                                    <div key={cIdx} className="flex justify-between text-[11px] text-stone-400">
                                      <span>+ {qty > 1 ? `${qty}x ` : ''}{c.ingredienteNome || c.nome}</span>
                                      <span className="font-mono text-stone-300">
                                        {price > 0 ? `R$ ${(price * qty).toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-800">
                            <button
                              type="button"
                              onClick={() => printOrderReceipt(ord, settings, 'pedidos', true)}
                              className="px-3 py-1.5 rounded-xl bg-stone-800 text-stone-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                              <Printer size={13} /> Reimprimir
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenPdvChat(ord)}
                              className="px-3 py-1.5 rounded-xl bg-blue-600/20 text-blue-300 border border-blue-500/30 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                              <MessageCircle size={13} /> Chat
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>

      {/* FULL-HEIGHT ORDER DETAILS BOTTOM SHEET DRAWER WHEN AN ORDER IS TAPPED */}
      {selectedOrder && (
        <div
          onClick={() => setSelectedOrderId(null)}
          className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs flex flex-col justify-end animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#18181B] border-t border-stone-700 rounded-t-3xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Sheet Header */}
            <div className="p-4 border-b border-stone-800 flex items-center justify-between bg-stone-900/90 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl font-black text-amber-400">{selectedOrder.senha}</span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-extrabold text-sm text-white">{selectedOrder.cliente}</span>
                    {selectedOrder.origem === 'ifood' && (
                      <span className="px-1.5 py-0.2 bg-[#EA1D2C] text-white text-[10px] font-black rounded uppercase">
                        iFood
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-stone-400">
                    {selectedOrder.tipoPedido === 'delivery'
                      ? '🛵 Entrega Delivery'
                      : selectedOrder.tipoPedido === 'retirada'
                      ? '🏪 Retirada no Balcão'
                      : '🍽️ Consumo no Local'}{' '}
                    • {selectedOrder.dataCriacao}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderId(null)}
                className="w-9 h-9 rounded-xl bg-stone-800 text-stone-300 flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Order Details */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Cancellation Request Alert inside Sheet */}
              {selectedOrder.cancellationRequest && selectedOrder.cancellationRequest.status === 'pendente' && (
                <div className="p-3.5 rounded-2xl bg-red-950/80 border border-red-500/60 text-red-200 space-y-2">
                  <div className="font-extrabold text-xs flex items-center gap-1.5 text-red-300">
                    <AlertTriangle size={15} />
                    <span>Cliente Solicitou Cancelamento</span>
                  </div>
                  <p className="text-xs italic">"{selectedOrder.cancellationRequest.motivo}"</p>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => respondOrderCancellation(selectedOrder.id, false, 'Recusado: pedido já em preparo')}
                      className="py-2 rounded-xl bg-stone-800 text-stone-200 font-bold text-xs cursor-pointer"
                    >
                      Recusar
                    </button>
                    <button
                      type="button"
                      onClick={() => respondOrderCancellation(selectedOrder.id, true, 'Cancelamento aprovado')}
                      className="py-2 rounded-xl bg-red-600 text-white font-bold text-xs cursor-pointer"
                    >
                      Aprovar Cancelamento
                    </button>
                  </div>
                </div>
              )}

              {/* Payment Change Alert inside Sheet */}
              {selectedOrder.trocaFormaPagamento && (
                <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/50 text-amber-200 space-y-2">
                  <div className="font-extrabold text-xs flex items-center justify-between">
                    <span>🔄 Cliente Trocou a Forma de Pagamento</span>
                    {!selectedOrder.trocaFormaPagamento.visualizado && (
                      <span className="px-2 py-0.5 bg-red-600 text-white text-[9px] font-black rounded-full uppercase">
                        Novo
                      </span>
                    )}
                  </div>
                  <p className="text-xs">
                    De <span className="line-through text-stone-400">{selectedOrder.trocaFormaPagamento.formaAntiga}</span> para{' '}
                    <strong className="text-white underline">{selectedOrder.trocaFormaPagamento.novaForma}</strong>
                    {selectedOrder.trocaFormaPagamento.novoTroco ? ` (Troco p/ R$ ${selectedOrder.trocaFormaPagamento.novoTroco})` : ''}
                  </p>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        printOrderReceipt(selectedOrder, settings, 'pedidos', true);
                        dismissTrocaFormaPagamento(selectedOrder.id);
                      }}
                      className="flex-1 py-2 rounded-xl bg-amber-500 text-stone-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer size={14} /> Reimprimir
                    </button>
                    {!selectedOrder.trocaFormaPagamento.visualizado && (
                      <button
                        type="button"
                        onClick={() => dismissTrocaFormaPagamento(selectedOrder.id)}
                        className="px-3 py-2 rounded-xl bg-stone-800 text-stone-200 font-bold text-xs cursor-pointer"
                      >
                        Ciente
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Customer & Address Card */}
              <div className="p-3.5 rounded-2xl bg-stone-900 border border-stone-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-stone-400 uppercase text-[10px]">Cliente & Entrega</span>
                  {selectedOrder.whatsapp && (
                    <a
                      href={`https://wa.me/55${selectedOrder.whatsapp.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-400 font-bold flex items-center gap-1"
                    >
                      <Phone size={12} /> {selectedOrder.whatsapp}
                    </a>
                  )}
                </div>
                {selectedOrder.enderecoEntrega && (
                  <div className="text-stone-200 flex items-start gap-1.5 pt-1">
                    <MapPin size={14} className="text-[#D94B2B] shrink-0 mt-0.5" />
                    <span>
                      {selectedOrder.enderecoEntrega.rua}, {selectedOrder.enderecoEntrega.numero} - {selectedOrder.enderecoEntrega.bairro}
                      {selectedOrder.enderecoEntrega.complemento ? ` (${selectedOrder.enderecoEntrega.complemento})` : ''}
                    </span>
                  </div>
                )}
              </div>

              {/* Payment Status Box */}
              <div className="p-3.5 rounded-2xl bg-stone-900 border border-stone-800 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-stone-400 uppercase block">Forma de Pagamento</span>
                  <span className="font-extrabold text-white text-sm">
                    {selectedOrder.formaPagamentoDetalhe || selectedOrder.metodoPagamento}
                  </span>
                  <div className="mt-0.5">
                    {isOrderFullyPaid(selectedOrder) ? (
                      <span className="text-[11px] font-bold text-emerald-400">✓ Pagamento Confirmado</span>
                    ) : (
                      <span className="text-[11px] font-bold text-amber-400">⚠️ Pagamento Pendente (A Cobrar)</span>
                    )}
                  </div>
                </div>
                {!isOrderFullyPaid(selectedOrder) && selectedOrder.status !== 'Entregue' && selectedOrder.status !== 'Cancelado' && (
                  <button
                    type="button"
                    onClick={() => openCashierPaymentModal(selectedOrder, false)}
                    className="px-3.5 py-2.5 rounded-xl bg-emerald-600 text-white font-extrabold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Banknote size={15} />
                    <span>Receber Caixa</span>
                  </button>
                )}
              </div>

              {/* Items List */}
              <div className="rounded-2xl bg-stone-900 border border-stone-800 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-stone-800 flex justify-between text-xs font-extrabold text-stone-300">
                  <span>Itens do Pedido ({selectedOrder.itens.length})</span>
                  <span className="text-emerald-400 font-mono">Total: R$ {selectedOrder.total.toFixed(2)}</span>
                </div>
                <div className="divide-y divide-stone-800 p-3.5 space-y-2.5">
                  {selectedOrder.itens.map((item, idx) => {
                    const compUnit = getOrderItemComplementsUnitPrice(item);
                    const itemTotal = getOrderItemTotal(item);
                    const qty = Number(item.quantidade) || 1;
                    const baseUnit = Number(item.precoUnitario || 0);

                    return (
                      <div key={idx} className="pt-2 first:pt-0 text-xs space-y-1">
                        <div className="flex justify-between font-bold text-white">
                          <span>
                            <strong className="text-amber-400">{qty}x</strong> {item.nomeProduto}
                          </span>
                          <span className="font-mono shrink-0 ml-2">
                            R$ {itemTotal.toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                        {compUnit > 0 && (
                          <div className="pl-3 flex justify-between text-[11px] text-stone-400">
                            <span>Valor base ({qty}x R$ {baseUnit.toFixed(2).replace('.', ',')})</span>
                            <span className="font-mono">R$ {(baseUnit * qty).toFixed(2).replace('.', ',')}</span>
                          </div>
                        )}
                        {item.isCombo && item.comboSubItens && item.comboSubItens.length > 0 && (
                          <div className="pl-3 space-y-1 text-[11px] text-violet-300">
                            {item.comboSubItens.map((sub, sIdx) => (
                              <div key={sIdx}>
                                <div>• {sub.quantidade}x {sub.nomeProduto}</div>
                                {sub.complementosSelecionados && sub.complementosSelecionados.length > 0 && (
                                  <div className="pl-3 text-emerald-400 space-y-0.5">
                                    {sub.complementosSelecionados.map((c, cIdx) => {
                                      const cp = Number(c.preco || 0);
                                      return (
                                        <div key={cIdx} className="flex justify-between">
                                          <span>+ {c.ingredienteNome}</span>
                                          <span className="font-mono">
                                            {cp > 0 ? `+ R$ ${cp.toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        {item.ingredientesRemovidos && item.ingredientesRemovidos.length > 0 && (
                          <div className="pl-3 text-[11px] text-red-400">
                            Sem: {item.ingredientesRemovidos.join(', ')}
                          </div>
                        )}
                        {item.complementosSelecionados && item.complementosSelecionados.length > 0 && (
                          <div className="pl-3 space-y-0.5 text-[11px] text-stone-300">
                            {item.complementosSelecionados.map((c, cIdx) => {
                              const cp = Number(c.preco || 0);
                              const totalComp = cp * qty;
                              return (
                                <div key={cIdx} className="flex justify-between items-center">
                                  <span>
                                    + {c.ingredienteNome}
                                    {c.grupoNome && (
                                      <span className="text-[10px] text-stone-500"> ({c.grupoNome})</span>
                                    )}
                                  </span>
                                  <span className="font-mono text-emerald-400 shrink-0 ml-2">
                                    {cp > 0 ? `+ R$ ${totalComp.toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {item.observacao && (
                          <div className="pl-3 text-[11px] italic text-amber-300">Obs: {item.observacao}</div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {selectedOrder.complementosPedido && selectedOrder.complementosPedido.length > 0 && (
                  <div className="p-3 bg-stone-900/90 border border-stone-800 rounded-xl space-y-1.5 mt-2">
                    <span className="text-[11px] font-bold text-amber-400 block uppercase tracking-wide">
                      🛍️ Itens Adicionais de Sacola / Checkout:
                    </span>
                    <div className="space-y-1">
                      {selectedOrder.complementosPedido.map((c, cIdx) => {
                        const qty = Number(c.quantidade) || 1;
                        const price = Number(c.preco) || 0;
                        return (
                          <div key={cIdx} className="flex justify-between items-center text-xs text-stone-300">
                            <span>
                              + {qty > 1 ? `${qty}x ` : ''}{c.ingredienteNome || c.nome}
                              {c.grupoNome && <span className="text-[10px] text-stone-500 font-normal"> ({c.grupoNome})</span>}
                            </span>
                            <span className="font-mono text-stone-400">
                              {price > 0 ? `R$ ${(price * qty).toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Quick Operational Utilities Grid */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => printOrderReceipt(selectedOrder, settings, 'pedidos', true)}
                  className="py-2.5 px-2 rounded-xl bg-stone-800 text-stone-200 font-bold text-xs flex flex-col items-center gap-1 border border-stone-700 cursor-pointer"
                >
                  <Printer size={16} className="text-amber-400" />
                  <span>Imprimir Caixa</span>
                </button>
                <button
                  type="button"
                  onClick={() => printOrderReceipt(selectedOrder, settings, 'cozinha', true)}
                  className="py-2.5 px-2 rounded-xl bg-stone-800 text-stone-200 font-bold text-xs flex flex-col items-center gap-1 border border-stone-700 cursor-pointer"
                >
                  <Printer size={16} className="text-orange-400" />
                  <span>Via Cozinha</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenPdvChat(selectedOrder)}
                  className="py-2.5 px-2 rounded-xl bg-stone-800 text-stone-200 font-bold text-xs flex flex-col items-center gap-1 border border-stone-700 cursor-pointer"
                >
                  <MessageCircle size={16} className="text-blue-400" />
                  <span>Chat Cliente</span>
                </button>
              </div>
            </div>

            {/* Sticky Bottom Primary Action inside Sheet */}
            <div className="p-3.5 bg-stone-900 border-t border-stone-800 flex items-center gap-2 shrink-0">
              {selectedOrder.status === 'Aguardando Pagamento' || selectedOrder.status === 'Pago' ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleOpenRefuseModal(selectedOrder)}
                    className="py-3.5 px-4 rounded-xl bg-red-950 text-red-300 border border-red-800 font-extrabold text-xs uppercase cursor-pointer"
                  >
                    Recusar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleAcceptOrder(selectedOrder.id);
                      setSelectedOrderId(null);
                    }}
                    className="flex-1 py-3.5 px-4 rounded-xl bg-amber-500 text-stone-950 font-black text-xs uppercase tracking-wider cursor-pointer"
                  >
                    Aceitar Pedido
                  </button>
                </>
              ) : selectedOrder.status === 'Preparando' ? (
                <>
                  <button
                    type="button"
                    onClick={() => sendOrderToPanel(selectedOrder.id)}
                    className="py-3.5 px-3 rounded-xl bg-indigo-600 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Megaphone size={15} /> Painel TV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateOrderStatus(selectedOrder.id, 'Pronto');
                      if (selectedOrder.tipoPedido === 'retirada' || selectedOrder.tipoPedido === 'balcao') {
                        sendOrderToPanel(selectedOrder.id);
                      }
                      setSelectedOrderId(null);
                    }}
                    className="flex-1 py-3.5 px-4 rounded-xl bg-emerald-600 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 size={16} /> Marcar Pronto
                  </button>
                </>
              ) : selectedOrder.status === 'Pronto' || selectedOrder.status === 'Saiu para Entrega' ? (
                <>
                  {selectedOrder.tipoPedido === 'delivery' && !selectedOrder.saiuParaEntrega && selectedOrder.status !== 'Saiu para Entrega' && (
                    <button
                      type="button"
                      onClick={() => {
                        markOutForDelivery(selectedOrder.id);
                        setSelectedOrderId(null);
                      }}
                      className="flex-1 py-3.5 px-4 rounded-xl bg-blue-600 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Bike size={16} /> Saiu p/ Entrega
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!isOrderFullyPaid(selectedOrder)) {
                        openCashierPaymentModal(selectedOrder, true);
                      } else {
                        updateOrderStatus(selectedOrder.id, 'Entregue');
                        setSelectedOrderId(null);
                      }
                    }}
                    className="flex-1 py-3.5 px-4 rounded-xl bg-emerald-600 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 size={16} /> Concluir / Entregue
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setSelectedOrderId(null)}
                  className="w-full py-3 rounded-xl bg-stone-800 text-stone-300 font-bold text-xs cursor-pointer"
                >
                  Fechar Detalhes
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MOBILE SETTINGS QUICK SHEET */}
      {showSettingsSheet && (
        <div
          onClick={() => setShowSettingsSheet(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex flex-col justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#18181B] border-t border-stone-700 rounded-t-3xl p-5 space-y-4 max-w-lg w-full mx-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <SlidersHorizontal size={16} className="text-amber-400" />
                <span>Ajustes Operacionais • Mobile PDV</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsSheet(false)}
                className="p-1.5 rounded-xl bg-stone-800 text-stone-400"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-3.5 rounded-2xl bg-stone-900 border border-stone-800 flex items-center justify-between">
                <div>
                  <span className="font-bold text-white block">Aceitar Pedidos Automaticamente</span>
                  <span className="text-[11px] text-stone-400">Move novos pedidos direto para preparo e imprime</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAutoAccept(!autoAccept)}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                    autoAccept ? 'bg-emerald-500 justify-end' : 'bg-stone-700 justify-start'
                  }`}
                >
                  <div className="w-4 h-4 bg-white rounded-full shadow-md" />
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-stone-900 border border-stone-800 flex items-center justify-between">
                <div>
                  <span className="font-bold text-white block">Alerta Sonoro Geral</span>
                  <span className="text-[11px] text-stone-400">Toque contínuo enquanto houver novo pedido</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSoundAlertEnabled(!soundAlertEnabled)}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                    soundAlertEnabled ? 'bg-emerald-500 justify-end' : 'bg-stone-700 justify-start'
                  }`}
                >
                  <div className="w-4 h-4 bg-white rounded-full shadow-md" />
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-stone-900 border border-stone-800 flex items-center justify-between">
                <div>
                  <span className="font-bold text-white block">Toque Diferenciado PIX Pendente (2s)</span>
                  <span className="text-[11px] text-stone-400">Alerta sonoro exclusivo para PIX aguardando</span>
                </div>
                <button
                  type="button"
                  onClick={togglePixSoundAlert}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                    pixSoundAlertEnabled ? 'bg-amber-500 justify-end' : 'bg-stone-700 justify-start'
                  }`}
                >
                  <div className="w-4 h-4 bg-white rounded-full shadow-md" />
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-stone-900 border border-stone-800 flex items-center justify-between">
                <div>
                  <span className="font-bold text-white block">Modo do Cardápio Manual</span>
                  <span className="text-[11px] text-stone-400">
                    Atual: {pdvMenuMode === 'especial' ? '⭐ Cardápio Especial' : '📖 Cardápio Completo'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPdvMenuMode(pdvMenuMode === 'especial' ? 'completo' : 'especial')}
                  className="px-3 py-1.5 rounded-xl bg-stone-800 text-amber-400 font-bold border border-stone-700 cursor-pointer"
                >
                  Alternar
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-stone-900 border border-stone-800 flex items-center justify-between">
                <div>
                  <span className="font-bold text-white block">Pausa Operacional do Turno</span>
                  <span className="text-[11px] text-stone-400">
                    Status:{' '}
                    {pauseRemaining.isPaused ? (
                      <span className="text-amber-400 font-bold">
                        ⏸️ Pausado ({pauseRemaining.isIndefinite ? 'Até despausar' : `Restam ${pauseRemaining.formattedRemaining}`})
                      </span>
                    ) : (
                      <span className="text-emerald-400 font-bold">🟢 Turno em Andamento</span>
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsSheet(false);
                    setShowShiftPauseModal(true);
                  }}
                  className={`px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                    pauseRemaining.isPaused
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                      : 'bg-stone-800 text-stone-200 border-stone-700'
                  }`}
                >
                  {pauseRemaining.isPaused ? 'Gerenciar' : 'Pausar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRODUCT CUSTOMIZATION MODAL FOR MOBILE POS DRAFT */}
      {customizingProduct && (
        <div
          onClick={() => setCustomizingProduct(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex flex-col justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white text-stone-900 rounded-t-3xl max-h-[88dvh] flex flex-col overflow-hidden shadow-2xl max-w-lg w-full mx-auto"
          >
            <div className="p-4 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <div>
                <h3 className="font-extrabold text-stone-900 text-sm">{customizingProduct.nome}</h3>
                <span className="text-xs text-amber-600 font-bold">
                  R$ {(isMeiaMeiaMode && secondHalfProduct ? calculatedMeiaMeiaUnitPrice : getProductChannelPrice(customizingProduct, activeDraftChannel)).toFixed(2)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingProduct(null)}
                className="p-1.5 rounded-xl text-stone-500 hover:bg-stone-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4 flex-1">
              {customizingProduct.permiteMeiaMeia && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMeiaMeiaMode(false);
                        setMeiaMeiaError(null);
                      }}
                      className={`p-2 rounded-lg text-xs font-bold border cursor-pointer ${
                        !isMeiaMeiaMode ? 'bg-amber-600 text-white border-amber-700' : 'bg-white text-stone-700 border-stone-200'
                      }`}
                    >
                      Inteira (1 Sabor)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMeiaMeiaMode(true);
                        setMeiaMeiaError(null);
                      }}
                      className={`p-2 rounded-lg text-xs font-bold border cursor-pointer ${
                        isMeiaMeiaMode ? 'bg-amber-600 text-white border-amber-700' : 'bg-white text-stone-700 border-stone-200'
                      }`}
                    >
                      ½ + ½ Meio a Meio
                    </button>
                  </div>

                  {isMeiaMeiaMode && (
                    <div className="space-y-2 pt-2 border-t border-amber-200">
                      <input
                        type="text"
                        placeholder="Buscar 2º sabor..."
                        value={secondHalfSearch}
                        onChange={(e) => setSecondHalfSearch(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                      />
                      <div className="max-h-36 overflow-y-auto space-y-1">
                        {eligibleSecondHalves.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSecondHalfProduct(p);
                              setSecondHalfRemovedIngs([]);
                              setMeiaMeiaError(null);
                            }}
                            className={`w-full p-2 rounded-lg text-xs font-medium border flex items-center justify-between cursor-pointer ${
                              secondHalfProduct?.id === p.id
                                ? 'bg-amber-600 text-white border-amber-700'
                                : 'bg-white text-stone-800 border-stone-200'
                            }`}
                          >
                            <span className="truncate">{p.nome}</span>
                            <span className="font-bold">R$ {getProductChannelPrice(p, activeDraftChannel).toFixed(2)}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {meiaMeiaError && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs font-bold rounded-xl">
                  {meiaMeiaError}
                </div>
              )}

              {customizingProduct.isCombo && customizingProduct.comboGrupos && customizingProduct.comboGrupos.length > 0 && (
                <ComboChoicesStepper
                  comboGrupos={customizingProduct.comboGrupos}
                  products={products}
                  selections={comboChoiceSelections}
                  onChangeSelections={setComboChoiceSelections}
                />
              )}

              {customizingProduct.ingredientesPadraoIds && customizingProduct.ingredientesPadraoIds.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-stone-700 uppercase block">Remover Ingredientes?</span>
                  <div className="flex flex-wrap gap-1.5">
                    {customizingProduct.ingredientesPadraoIds.map((ingId) => {
                      const ing = ingredients.find((i) => i.id === ingId);
                      if (!ing) return null;
                      const isRemoved = removedDefaultIngs.includes(ing.nome);
                      return (
                        <button
                          key={ing.id}
                          type="button"
                          onClick={() => handleToggleDefaultIngredient(ing.nome)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                            isRemoved
                              ? 'bg-red-50 text-red-700 border-red-300 line-through'
                              : 'bg-stone-100 text-stone-700 border-stone-200'
                          }`}
                        >
                          {ing.nome}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {customizingProduct.gruposComplementosIds &&
                customizingProduct.gruposComplementosIds.map((groupId) => {
                  const group = complementGroups.find((g) => g.id === groupId && g.ativo && g.ativoBalcao !== false);
                  if (!group) return null;
                  const groupIngs = ingredients.filter((i) => i.ativo && i.grupoId === group.id);
                  if (groupIngs.length === 0) return null;
                  const isMissing = missingComplementGroupIds.includes(group.id);
                  const selectedInGroup = selectedComplements.filter((c) => c.grupoId === group.id);

                  return (
                    <div
                      key={group.id}
                      className={`space-y-2 p-3 rounded-xl border ${
                        isMissing ? 'bg-red-50 border-red-500' : 'bg-stone-50 border-stone-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold uppercase text-stone-900">{group.nome}</span>
                        <span className="text-[10px] font-bold text-stone-500">
                          {group.obrigatorio ? 'Obrigatório' : 'Opcional'} (Máx: {group.maximo || 1})
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {groupIngs.map((ing) => {
                          const isSelected = selectedInGroup.some((c) => c.ingredienteId === ing.id);
                          return (
                            <div
                              key={ing.id}
                              onClick={() => handleSelectComplement(group.id, group.nome, ing, group.maximo || 1)}
                              className={`p-2.5 rounded-lg border text-xs flex items-center justify-between cursor-pointer ${
                                isSelected
                                  ? 'bg-amber-500 text-stone-950 font-bold border-amber-400'
                                  : 'bg-white text-stone-700 border-stone-200'
                              }`}
                            >
                              <span>{ing.nome}</span>
                              {ing.precoAdicional > 0 && <span className="font-extrabold">+R$ {ing.precoAdicional.toFixed(2)}</span>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Observações do Item</label>
                <input
                  type="text"
                  placeholder="Ex: Sem cebola, bem passado..."
                  value={itemNotes}
                  onChange={(e) => setItemNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-bold text-stone-700">Quantidade:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setItemQuantity((q) => Math.max(1, q - 1))}
                    className="w-9 h-9 rounded-xl bg-stone-200 text-stone-800 font-extrabold"
                  >
                    -
                  </button>
                  <span className="w-8 text-center font-extrabold text-sm">{itemQuantity}</span>
                  <button
                    type="button"
                    onClick={() => setItemQuantity((q) => q + 1)}
                    className="w-9 h-9 rounded-xl bg-stone-200 text-stone-800 font-extrabold"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-stone-200 bg-stone-50">
              <button
                type="button"
                onClick={handleAddCustomizedItemToDraft}
                className="w-full py-3.5 bg-amber-500 text-stone-950 font-black text-xs uppercase tracking-wider rounded-xl shadow-md cursor-pointer"
              >
                Adicionar à Sacola
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CASHIER PAYMENT MODAL */}
      {paymentModalOrder && (
        <div
          onClick={() => setPaymentModalOrder(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white text-stone-900 rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 space-y-4 max-h-[90dvh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-stone-900">
                Receber Pagamento • #{paymentModalOrder.senha}
              </h3>
              <button
                type="button"
                onClick={() => setPaymentModalOrder(null)}
                className="p-1.5 rounded-xl bg-stone-100 text-stone-500"
              >
                <X size={18} />
              </button>
            </div>

            <div className="text-center py-2 bg-stone-900 text-white rounded-xl font-black text-xl">
              R$ {paymentModalOrder.total.toFixed(2).replace('.', ',')}
            </div>

            {paymentSuccessMsg ? (
              <div className="p-6 bg-emerald-50 rounded-xl border border-emerald-200 text-center space-y-2">
                <CheckCircle2 size={36} className="text-emerald-600 mx-auto" />
                <p className="font-bold text-emerald-900 text-sm">Pagamento Confirmado!</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'Dinheiro', label: 'Dinheiro', icon: <Banknote size={18} className="text-emerald-700" /> },
                    { id: 'PIX (Caixa)', label: 'PIX QR Code', icon: <QrCode size={18} className="text-emerald-700" /> },
                    { id: 'Cartão de Crédito', label: 'C. Crédito', icon: <CreditCard size={18} className="text-blue-700" /> },
                    { id: 'Cartão de Débito', label: 'C. Débito', icon: <CreditCard size={18} className="text-purple-700" /> },
                    { id: 'Pagamento PIX Transferência', label: 'PIX Transf.', icon: <Building2 size={18} className="text-emerald-700" /> },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectPaymentMethod(m.id)}
                      className={`p-3 rounded-xl border font-bold text-xs flex flex-col items-center gap-1 cursor-pointer ${
                        selectedCashierMethod === m.id
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/30'
                          : 'border-stone-200 bg-white text-stone-700'
                      }`}
                    >
                      {m.icon}
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>

                {selectedCashierMethod === 'Dinheiro' && (
                  <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-2">
                    <label className="text-xs font-bold text-stone-700 block">Troco para quanto?</label>
                    <input
                      type="text"
                      placeholder="Ex: 50,00"
                      value={cashierTroco}
                      onChange={(e) => setCashierTroco(e.target.value)}
                      className="w-full bg-white border border-stone-300 rounded-xl p-2.5 text-xs font-bold"
                    />
                  </div>
                )}

                {selectedCashierMethod === 'PIX (Caixa)' && (
                  <div className="p-4 bg-stone-900 text-white rounded-xl space-y-3 text-center">
                    {cashierPixLoading ? (
                      <div className="py-6 flex flex-col items-center gap-2">
                        <Loader2 size={24} className="animate-spin text-emerald-400" />
                        <span className="text-xs">Gerando QR Code PIX...</span>
                      </div>
                    ) : (
                      <>
                        {(cashierPixQrBase64 || cashierPixQrUrl) && (
                          <div className="bg-white p-3 rounded-xl w-44 h-44 mx-auto">
                            <img
                              src={cashierPixQrBase64 || cashierPixQrUrl}
                              alt="QR PIX"
                              className="w-full h-full object-contain"
                            />
                          </div>
                        )}
                        {cashierPixCopiaCola && (
                          <div className="space-y-2">
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(cashierPixCopiaCola);
                                setCopiedCashierPix(true);
                                setTimeout(() => setCopiedCashierPix(false), 2000);
                              }}
                              className="w-full py-2 px-3 bg-stone-800 text-emerald-400 font-bold text-xs rounded-lg border border-stone-700 flex items-center justify-center gap-1.5"
                            >
                              <Copy size={14} />
                              <span>{copiedCashierPix ? 'Copiado!' : 'Copiar PIX Copia e Cola'}</span>
                            </button>
                            <div className="flex gap-1.5">
                              <input
                                type="tel"
                                placeholder="WhatsApp cliente"
                                value={cashierWaPhone}
                                onChange={(e) => setCashierWaPhone(e.target.value)}
                                className="flex-1 bg-stone-800 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                              />
                              <button
                                type="button"
                                disabled={sendingWa || !cashierWaPhone.trim()}
                                onClick={handleSendPixWhatsApp}
                                className="px-3 py-1.5 bg-emerald-600 text-white font-bold text-xs rounded-lg"
                              >
                                Enviar
                              </button>
                            </div>
                            {waSuccessMsg && <p className="text-[11px] text-emerald-400">{waSuccessMsg}</p>}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  disabled={!selectedCashierMethod}
                  onClick={handleConfirmCashierPayment}
                  className="w-full py-3.5 bg-emerald-600 disabled:bg-stone-300 text-white font-black text-xs uppercase tracking-wider rounded-xl cursor-pointer"
                >
                  Confirmar Recebimento
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* REFUSE / CANCEL ORDER MODAL */}
      {refuseModalOrder && (
        <div
          onClick={() => setRefuseModalOrder(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#18181B] border border-stone-700 rounded-2xl max-w-sm w-full p-5 space-y-4 text-white"
          >
            <h3 className="font-extrabold text-base text-red-400">
              Recusar / Cancelar Pedido {refuseModalOrder.senha}
            </h3>
            <textarea
              rows={3}
              placeholder="Informe o motivo do cancelamento..."
              value={refuseReason}
              onChange={(e) => setRefuseReason(e.target.value)}
              className="w-full p-3 rounded-xl bg-stone-900 border border-stone-700 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRefuseModalOrder(null)}
                className="py-2.5 rounded-xl bg-stone-800 text-stone-300 font-bold text-xs"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmRefusal}
                className="py-2.5 rounded-xl bg-red-600 text-white font-extrabold text-xs"
              >
                Confirmar Recusa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CENTRAL MESSAGES & INTERACTIONS MODAL */}
      {showCentralMessagesModal && (
        <div
          onClick={() => setShowCentralMessagesModal(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex flex-col justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#18181B] border-t border-stone-700 rounded-t-3xl max-h-[85dvh] flex flex-col overflow-hidden max-w-lg w-full mx-auto"
          >
            <div className="p-4 border-b border-stone-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageCircle size={18} className="text-blue-400" />
                <h3 className="font-extrabold text-sm text-white">Central de Mensagens & Alertas</h3>
              </div>
              <div className="flex items-center gap-2">
                {unreadChatCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAllOrdersChatMessagesAsRead()}
                    className="px-2.5 py-1 bg-stone-800 text-emerald-400 text-[11px] font-bold rounded-lg"
                  >
                    Ler Todas
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowCentralMessagesModal(false)}
                  className="p-1.5 rounded-xl bg-stone-800 text-stone-400"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="p-2.5 bg-stone-900 border-b border-stone-800 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCentralMessagesFilter('pendentes')}
                className={`py-1.5 text-xs font-bold rounded-xl ${
                  centralMessagesFilter === 'pendentes' ? 'bg-amber-500 text-stone-950' : 'bg-stone-800 text-stone-400'
                }`}
              >
                Pendentes ({ordersRequiringInteraction.length})
              </button>
              <button
                type="button"
                onClick={() => setCentralMessagesFilter('todas')}
                className={`py-1.5 text-xs font-bold rounded-xl ${
                  centralMessagesFilter === 'todas' ? 'bg-amber-500 text-stone-950' : 'bg-stone-800 text-stone-400'
                }`}
              >
                Todas ({ordersWithChatHistory.length})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {(centralMessagesFilter === 'pendentes' ? ordersRequiringInteraction : ordersWithChatHistory).map((ord) => (
                <div
                  key={ord.id}
                  onClick={() => {
                    setShowCentralMessagesModal(false);
                    navigateToOrderInPdv(ord, true);
                  }}
                  className="p-3.5 rounded-2xl bg-stone-900 border border-stone-800 space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-black text-sm text-amber-400">
                      #{ord.senha} • {ord.cliente}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-stone-800 text-stone-300 font-bold">
                      {ord.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-stone-400">
                    <span>Toque para abrir o chat ou pedido</span>
                    <ChevronRight size={14} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CHAT COM O CLIENTE MODAL */}
      {pdvChatOrder && (() => {
        const currentOrderInList = orders.find((o) => o.id === pdvChatOrder.id) || pdvChatOrder;
        const chatList = currentOrderInList.chatMessages || [];
        return (
          <div className="fixed inset-0 z-50 bg-black/80 flex flex-col justify-end">
            <div className="bg-[#18181B] rounded-t-3xl h-[85dvh] flex flex-col overflow-hidden max-w-lg w-full mx-auto border-t border-stone-700">
              <div className="p-4 bg-stone-900 border-b border-stone-800 flex items-center justify-between">
                <div>
                  <span className="font-extrabold text-sm text-white">
                    Chat • {currentOrderInList.cliente} ({currentOrderInList.senha})
                  </span>
                  <span className="block text-[11px] text-stone-400">
                    {currentOrderInList.whatsapp || 'Chat em tempo real'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPdvChatOrder(null)}
                  className="p-2 rounded-xl bg-stone-800 text-stone-300"
                >
                  <X size={18} />
                </button>
              </div>

              <div ref={pdvChatScrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#121214]">
                {chatList.length === 0 ? (
                  <p className="text-center text-stone-500 text-xs py-12">Nenhuma mensagem ainda.</p>
                ) : (
                  chatList.map((msg) => {
                    const isOperator = msg.sender === 'operador';
                    return (
                      <div key={msg.id} className={`flex flex-col ${isOperator ? 'items-end' : 'items-start'}`}>
                        <span className="text-[10px] text-stone-500 mb-0.5">
                          {isOperator ? 'Você (PDV)' : currentOrderInList.cliente} • {msg.timestamp}
                        </span>
                        <div
                          className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs ${
                            isOperator
                              ? 'bg-amber-500 text-stone-950 font-semibold'
                              : 'bg-stone-800 text-stone-100'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleSendPdvChat} className="p-3 bg-stone-900 border-t border-stone-800 flex gap-2">
                <input
                  type="text"
                  placeholder="Mensagem para o cliente..."
                  value={pdvChatInput}
                  onChange={(e) => setPdvChatInput(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 text-xs bg-stone-800 border border-stone-700 rounded-xl text-white"
                />
                <button
                  type="submit"
                  disabled={!pdvChatInput.trim()}
                  className="px-4 py-2.5 bg-amber-500 text-stone-950 font-extrabold text-xs rounded-xl"
                >
                  <Send size={15} />
                </button>
              </form>
            </div>
          </div>
        );
      })()}

      {/* NEW INCOMING ORDER POPUP MODAL */}
      {newOrderPopup && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-amber-400 text-stone-950 p-6 rounded-3xl max-w-sm w-full shadow-2xl text-center space-y-4 border-4 border-amber-300">
            <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto text-2xl font-black shadow-md">
              {newOrderPopup.senha.replace('#', '')}
            </div>
            <div>
              <h2 className="text-xl font-black">Novo Pedido Recebido!</h2>
              <p className="text-xs font-bold text-stone-800 mt-0.5">
                {newOrderPopup.cliente} • R$ {newOrderPopup.total.toFixed(2)}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleAcceptOrder(newOrderPopup.id)}
                className="py-3 bg-stone-950 text-amber-400 font-black rounded-xl text-xs"
              >
                Aceitar
              </button>
              <button
                type="button"
                onClick={() => {
                  handleOpenRefuseModal(newOrderPopup);
                  setNewOrderPopup(null);
                }}
                className="py-3 bg-red-600 text-white font-black rounded-xl text-xs"
              >
                Recusar
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedOrderId(newOrderPopup.id);
                  setNewOrderPopup(null);
                }}
                className="py-3 bg-white text-stone-950 font-black rounded-xl text-xs"
              >
                Ver
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FIXED THUMB-ZONE BOTTOM NAVIGATION BAR (5 TABS) */}
      <nav className="fixed bottom-0 left-0 right-0 bg-[#18181B]/95 backdrop-blur-md border-t border-stone-800 px-2 py-1.5 z-30">
        <div className="max-w-lg mx-auto grid grid-cols-5 gap-1">
          {/* 1. Novos */}
          <button
            type="button"
            onClick={() => setActiveTab('novo')}
            className={`relative py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'novo'
                ? 'bg-amber-500/15 text-amber-400 font-extrabold'
                : 'text-stone-400 hover:text-stone-200 font-medium'
            }`}
          >
            <Bell size={18} />
            <span className="text-[10px] leading-none">Novos</span>
            {newOrders.length > 0 && (
              <span className="absolute top-1 right-2.5 px-1.5 py-0.2 bg-amber-500 text-stone-950 text-[9px] font-black rounded-full">
                {newOrders.length}
              </span>
            )}
          </button>

          {/* 2. Ativos */}
          <button
            type="button"
            onClick={() => setActiveTab('ativo')}
            className={`relative py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'ativo'
                ? 'bg-[#D94B2B]/20 text-[#D94B2B] font-extrabold'
                : 'text-stone-400 hover:text-stone-200 font-medium'
            }`}
          >
            <ShoppingBag size={18} />
            <span className="text-[10px] leading-none">Ativos</span>
            {sortedActiveOrders.length > 0 && (
              <span className="absolute top-1 right-2.5 px-1.5 py-0.2 bg-[#D94B2B] text-white text-[9px] font-black rounded-full">
                {sortedActiveOrders.length}
              </span>
            )}
          </button>

          {/* 3. Center CTA: Lançar Pedido Manual */}
          <button
            type="button"
            onClick={() => {
              if (!activeDraftId && drafts.length === 0) {
                handleCreateNewDraft();
              } else {
                if (!activeDraftId && drafts.length > 0) {
                  setActiveDraftId(drafts[drafts.length - 1].id);
                }
                setActiveTab('lancar');
              }
            }}
            className={`relative py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'lancar'
                ? 'bg-emerald-600 text-white font-extrabold shadow-md'
                : 'bg-emerald-500/15 text-emerald-400 font-bold border border-emerald-500/30'
            }`}
          >
            <Plus size={18} />
            <span className="text-[10px] leading-none">Lançar</span>
            {drafts.length > 0 && (
              <span className="absolute top-1 right-2 px-1.5 py-0.2 bg-amber-400 text-stone-950 text-[9px] font-black rounded-full">
                {drafts.length}
              </span>
            )}
          </button>

          {/* 4. Agendados */}
          <button
            type="button"
            onClick={() => setActiveTab('agendados')}
            className={`relative py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'agendados'
                ? 'bg-purple-500/20 text-purple-400 font-extrabold'
                : 'text-stone-400 hover:text-stone-200 font-medium'
            }`}
          >
            <Calendar size={18} />
            <span className="text-[10px] leading-none">Agenda</span>
            {scheduledOrders.length > 0 && (
              <span className="absolute top-1 right-2.5 px-1.5 py-0.2 bg-purple-500 text-white text-[9px] font-black rounded-full">
                {scheduledOrders.length}
              </span>
            )}
          </button>

          {/* 5. Histórico */}
          <button
            type="button"
            onClick={() => setActiveTab('historico')}
            className={`relative py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
              activeTab === 'historico'
                ? 'bg-stone-700/60 text-white font-extrabold'
                : 'text-stone-400 hover:text-stone-200 font-medium'
            }`}
          >
            <History size={18} />
            <span className="text-[10px] leading-none">Histórico</span>
          </button>
        </div>
      </nav>

      {/* Modal de Pausa do Turno */}
      <ShiftPauseModal
        isOpen={showShiftPauseModal}
        onClose={() => setShowShiftPauseModal(false)}
        currentPause={settings.turno?.pausaAtual}
        onApplyPause={(duration, motivo) => {
          pauseShift(duration, motivo, currentUser?.nome || currentUser?.username || 'Operador Mobile');
        }}
        onUnpause={() => {
          unpauseShift(currentUser?.nome || currentUser?.username || 'Operador Mobile');
        }}
        operatorName={currentUser?.nome || currentUser?.username || 'Operador Mobile'}
        hasManagersWithAlert={(users || []).some((u) => u.ativo && u.whatsapp && u.alertasGerente?.pausaTurno)}
      />
    </div>
  );
};
