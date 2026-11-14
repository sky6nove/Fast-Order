import React, { useState, useEffect, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { Order, OrderStatus, PaymentMethod, Product, Category, OrderItem, SelectedComplement, SelectedComboSubItem, ComplementGroup, Ingredient, ProductChannel } from '../types';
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
import {
  getAvailableProductsForCurrentShift,
  getCurrentShiftStatus,
  getPauseRemainingFormatted,
  formatPauseDurationLabel,
} from '../utils/shiftUtils';
import { ShiftPauseModal } from './ShiftPauseModal';
import { calculateMeiaMeiaPrice, formatMeiaMeiaItemName, getEligibleHalfProducts } from '../utils/pizzaMeiaMeia';
import { getDeliveryRadiusInfo } from '../utils/addressUtils';
import { formatProductDisplayPrice, getProductChannelPrice, isProductActiveInChannel } from '../utils/productPriceUtils';
import { ComboChoicesStepper } from './ComboChoicesStepper';
import {
  Store,
  Bell,
  Clock,
  Calendar,
  CheckCircle2,
  Bike,
  Pause,
  Play,
  Plus,
  Minus,
  Search,
  Filter,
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
  Sparkles,
  ExternalLink,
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
  Tag,
  Loader2,
  Copy,
  MessageSquare,
  MessageCircle,
  Building2,
  Send,
  RotateCcw,
  Layers,
} from 'lucide-react';

interface PdvPanelViewProps {
  onBackToAdmin: () => void;
}

export interface DraftOrder {
  id: string;
  draftNumber: number;
  clienteNome: string;
  clienteWhatsapp: string;
  tipoPedido: 'balcao' | 'retirada' | 'delivery';
  isAgendado?: boolean;
  agendadoData?: string;
  agendadoHora?: string;
  endereco: {
    cep?: string;
    rua: string;
    numero: string;
    bairro: string;
    cidade?: string;
    complemento: string;
    pontoReferencia: string;
  };
  itens: OrderItem[];
  complementosPedido?: SelectedComplement[];
  metodoPagamento: '' | 'Caixa' | 'PIX' | 'Dinheiro' | 'Cartão de Crédito' | 'Cartão de Débito';
  statusPagamento: '' | 'Pago' | 'Pendente';
  trocoPara: string;
  observacoes: string;
}

export const PdvPanelView: React.FC<PdvPanelViewProps> = ({ onBackToAdmin }) => {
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
    allowPrepPayOnDelivery,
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

  const [activeTab, setActiveTab] = useState<'novo' | 'ativo' | 'agendados' | 'historico'>('novo');
  const [autoAccept, setAutoAccept] = useState<boolean>(false);
  const [soundAlertEnabled, setSoundAlertEnabled] = useState<boolean>(true);
  const [pixSoundAlertEnabled, setPixSoundAlertEnabled] = useState<boolean>(() => {
    return settings.alertaSonoroPixPendente ?? true;
  });

  // Shift Pause Modal State (User Request: 15m, 30m, 1h, 12h, 24h, ate despausar)
  const [showShiftPauseModal, setShowShiftPauseModal] = useState<boolean>(false);
  const [nowTimeTick, setNowTimeTick] = useState<Date>(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowTimeTick(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const pauseRemaining = useMemo(() => {
    if (!settings.turno?.pausaAtual?.ativo) return null;
    return getPauseRemainingFormatted(settings.turno.pausaAtual, nowTimeTick);
  }, [settings.turno?.pausaAtual, nowTimeTick]);

  // Central Messages & Customer Interactions Modal State (User Request)
  const [showCentralMessagesModal, setShowCentralMessagesModal] = useState<boolean>(false);
  const [centralMessagesFilter, setCentralMessagesFilter] = useState<'pendentes' | 'todas'>('pendentes');

  // Chat modal state in PDV
  const [pdvChatOrder, setPdvChatOrder] = useState<Order | null>(null);
  const [pdvChatInput, setPdvChatInput] = useState<string>('');
  const pdvChatScrollRef = React.useRef<HTMLDivElement>(null);
  const followingOrderIdRef = React.useRef<string | null>(null);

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
    sendOrderChatMessage(pdvChatOrder.id, pdvChatInput.trim(), 'operador', 'Operador PDV');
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
  const [pdvViewMode, setPdvViewMode] = useState<'grid' | 'compact'>(() => {
    return (localStorage.getItem('pdv_view_mode') as 'grid' | 'compact') || 'grid';
  });

  const handleSetPdvViewMode = (mode: 'grid' | 'compact') => {
    setPdvViewMode(mode);
    localStorage.setItem('pdv_view_mode', mode);
  };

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

  // Selected Order in PDV view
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

  // iFood Quick Sync State in PDV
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
        setWaSuccessMsg('WhatsApp Web aberto! (Chave PIX copiada para a área de transferência)');
      } else {
        setWaSuccessMsg('Enviado via WhatsApp!');
      }
    } catch (err) {
      console.error('Erro ao enviar WhatsApp:', err);
      let clean = cashierWaPhone.replace(/\D/g, '');
      if (clean.length === 10 || clean.length === 11) clean = `55${clean}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(msgChave).catch(() => {});
      }
      window.open(`https://wa.me/${clean}?text=${encodeURIComponent(combinedMessage)}`, '_blank');
      setWaSuccessMsg('WhatsApp Web aberto! (Chave PIX copiada)');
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
  };

  const handleToggleDraftBagComplement = (group: ComplementGroup, ing: Ingredient) => {
    if (!activeDraftId) return;
    updateActiveDraft((draft) => {
      const currentList = draft.complementosPedido || [];
      const isSelected = currentList.some(
        (c) => c.grupoId === group.id && c.ingredienteId === ing.id
      );

      let updatedList: SelectedComplement[] = [];
      if (isSelected) {
        if (group.maximo === 1 && (group.obrigatorio || group.minimo >= 1)) {
          return draft;
        }
        updatedList = currentList.filter(
          (c) => !(c.grupoId === group.id && c.ingredienteId === ing.id)
        );
      } else {
        const inGroup = currentList.filter((c) => c.grupoId === group.id);
        if (group.maximo === 1) {
          updatedList = [
            ...currentList.filter((c) => c.grupoId !== group.id),
            {
              grupoId: group.id,
              grupoNome: group.nome,
              ingredienteId: ing.id,
              ingredienteNome: ing.nome,
              preco: ing.precoAdicional,
            },
          ];
        } else {
          if (inGroup.length < group.maximo) {
            updatedList = [
              ...currentList,
              {
                grupoId: group.id,
                grupoNome: group.nome,
                ingredienteId: ing.id,
                ingredienteNome: ing.nome,
                preco: ing.precoAdicional,
              },
            ];
          } else {
            updatedList = currentList;
          }
        }
      }

      return {
        ...draft,
        complementosPedido: updatedList,
      };
    });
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
    } catch (err) {
      setCepStatusMessage('Erro ao consultar CEP.');
    } finally {
      setIsSearchingCep(false);
    }
  };

  // Customer History Lookup (by Phone or by Name if Phone is empty)
  const activePhoneClean = activeDraft?.clienteWhatsapp ? activeDraft.clienteWhatsapp.replace(/\D/g, '') : '';
  const activeNameClean = activeDraft?.clienteNome ? activeDraft.clienteNome.trim() : '';

  const handleTriggerCustomerSearch = () => {
    if (activePhoneClean.length >= 4) {
      setDismissedHistoryKey('');
      setSearchedTerm({ type: 'phone', query: activePhoneClean });
      return;
    }

    // Phone field is empty or < 4 digits. Check if search by name is enabled
    const allowSearchByName = settings.pdvBuscarClientePorNomeEmBranco ?? true;
    if (!allowSearchByName) {
      alert('A busca de cliente por nome está desativada nas Configurações.');
      return;
    }

    if (activeNameClean.length >= 2) {
      setDismissedHistoryKey('');
      setSearchedTerm({ type: 'name', query: activeNameClean.toLowerCase() });
      return;
    }

    alert('Digite o telefone ou o nome do cliente para realizar a busca.');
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
    if (!activeDraftId) return;

    const hasComplements =
      (product.isCombo && ((product.comboItens && product.comboItens.length > 0) || (product.comboGrupos && product.comboGrupos.length > 0))) ||
      (product.gruposComplementosIds && product.gruposComplementosIds.length > 0) ||
      (product.ingredientesPadraoIds && product.ingredientesPadraoIds.length > 0) ||
      product.permiteMeiaMeia;

    const allowsOneClick = settings.pdvAdicionarSemVariacaoUmClique ?? false;

    if (!hasComplements && allowsOneClick) {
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

  const handleToggleComboSubItemDefaultIngredient = (comboItemId: string, ingName: string) => {
    setComboSubItemsState((prev) =>
      prev.map((sub) => {
        if (sub.comboItemId !== comboItemId) return sub;
        const exists = sub.ingredientesRemovidos.includes(ingName);
        return {
          ...sub,
          ingredientesRemovidos: exists
            ? sub.ingredientesRemovidos.filter((i) => i !== ingName)
            : [...sub.ingredientesRemovidos, ingName],
        };
      })
    );
  };

  const handleSelectComboSubItemComplement = (
    comboItemId: string,
    grupoId: string,
    grupoNome: string,
    ing: { id: string; nome: string; precoAdicional: number },
    max: number
  ) => {
    setMeiaMeiaError(null);
    setComboSubItemsState((prev) =>
      prev.map((sub) => {
        if (sub.comboItemId !== comboItemId) return sub;
        const existing = sub.complementosSelecionados.filter((c) => c.grupoId === grupoId);
        const isAlreadySelected = existing.some((c) => c.ingredienteId === ing.id);

        let updated = sub.complementosSelecionados;
        if (isAlreadySelected) {
          updated = sub.complementosSelecionados.filter(
            (c) => !(c.grupoId === grupoId && c.ingredienteId === ing.id)
          );
        } else {
          if (existing.length >= max && max > 0) {
            if (max === 1) {
              updated = [
                ...sub.complementosSelecionados.filter((c) => c.grupoId !== grupoId),
                {
                  grupoId,
                  grupoNome,
                  ingredienteId: ing.id,
                  ingredienteNome: ing.nome,
                  preco: ing.precoAdicional,
                },
              ];
            }
          } else {
            updated = [
              ...sub.complementosSelecionados,
              {
                grupoId,
                grupoNome,
                ingredienteId: ing.id,
                ingredienteNome: ing.nome,
                preco: ing.precoAdicional,
              },
            ];
          }
        }
        return {
          ...sub,
          complementosSelecionados: updated,
        };
      })
    );
  };

  const handleToggleComboSubDefaultIng = handleToggleComboSubItemDefaultIngredient;
  const handleSelectComboSubComplement = handleSelectComboSubItemComplement;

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
      setMeiaMeiaError('Por favor, selecione o 2º sabor da Pizza Meio a Meio antes de adicionar.');
      return;
    }

    // Validate required ComboChoiceGroups (Etapas de Montar Combo no estilo complementos)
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
          setMeiaMeiaError(`Por favor, selecione pelo menos ${minReq} opção(ões) na etapa "${grp.nome}".`);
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
          const group = complementGroups.find((g) => g.id === gId && g.ativo);
          if (group && (group.obrigatorio || group.minimo > 0)) {
            const minReq = group.minimo && group.minimo > 0 ? group.minimo : 1;
            const selectedInGroup = (subState?.complementosSelecionados || []).filter((c) => c.grupoId === group.id);
            if (selectedInGroup.length < minReq) {
              setMeiaMeiaError(`Por favor, selecione pelo menos ${minReq} opção(ões) em "${group.nome}" para o item "${subProd.nome}".`);
              return;
            }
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
      alert('Por favor, preencha os complementos obrigatórios destacados em vermelho.');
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

    if (activeDraft.itens.length === 0) {
      alert('Adicione pelo menos 1 item ao pedido no cardápio ao lado.');
      return;
    }

    if (!activeDraft.metodoPagamento || !activeDraft.statusPagamento) {
      setPaymentError(true);
      alert('Por favor, selecione a Forma de Pagamento e o Status do Pagamento antes de finalizar o pedido.');
      return;
    }
    setPaymentError(false);

    if (activeDraft.isAgendado) {
      if (!activeDraft.agendadoData || !activeDraft.agendadoHora) {
        alert('Por favor, informe a data e o horário para agendar o pedido.');
        return;
      }
    }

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
            activeDraft.endereco.cidade || '',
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

    // Remove finished draft and navigate to Active tab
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

  // Helper for filtering by shift or today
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

  // Orders older than 48h are archived and available exclusively in Desempenho -> Histórico de Pedidos.
  // Forgotten orders between 24h and 48h are automatically normalized to 'Entregue' (Concluídos) with chosen payment method.
  const operationalPdvOrders = useMemo(() => {
    return orders
      .filter((o) => !isOrderOlderThan48Hours(o))
      .map((o) => normalizeForgottenOrderAfter24h(o).order);
  }, [orders]);

  // Filter orders by tab
  // 1. New Orders: Pending acceptance ('Aguardando Pagamento' or 'Pago')
  // Scheduled orders ONLY enter 'newOrders' when prep time arrives (now >= scheduledTime - prepMinutes)
  const newOrders = operationalPdvOrders.filter((o) => {
    if (isOrderOlderThan24Hours(o)) return false;
    if (o.status !== 'Aguardando Pagamento' && o.status !== 'Pago') return false;
    if (!isInShift(o)) return false;
    if (o.isAgendado || Boolean(o.agendadoPara)) {
      return isScheduledOrderDueForPrep(o, prepMinutes);
    }
    return true;
  });

  // 2. Active Orders: Only accepted orders currently in preparation, ready, or out for delivery ('Preparando', 'Pronto' or 'Saiu para Entrega')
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

  // Orders requiring interaction (unread customer messages or pending cancellation requests)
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

  // All orders with chat messages, cancellation history, or payment change history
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

  // Unread chat messages from customers & pending cancellation requests across orders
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
    setActiveDraftId(null);
    markOrderChatMessagesAsRead(order.id);

    if (openChatImmediately) {
      handleOpenPdvChat(order);
    }
  };

  const handleMessagesAlertClick = () => {
    if (pendingPaymentChangeOrders.length > 0) {
      navigateToOrderInPdv(pendingPaymentChangeOrders[0], false);
    } else if (ordersRequiringInteraction.length === 1) {
      const targetOrder = ordersRequiringInteraction[0];
      navigateToOrderInPdv(targetOrder, true);
    } else {
      setShowCentralMessagesModal(true);
    }
  };

  // Active order category and badge helper for sorting & display
  // Order of categories:
  // 1. Preparando
  // 2. Pronto
  // 3. Pronto Cozinha
  // 4. Prontos TOTEM/RETIRADA
  // 5. Saiu para Entrega
  const getActiveOrderCategory = (ord: Order) => {
    if (ord.status === 'Preparando') {
      return {
        priority: 1,
        badge: 'Preparando',
        badgeClass: 'bg-amber-100 text-amber-800 border border-amber-200 font-semibold'
      };
    }
    if (ord.status === 'Saiu para Entrega' || ord.saiuParaEntrega) {
      return {
        priority: 5,
        badge: 'Saiu para Entrega',
        badgeClass: 'bg-blue-100 text-blue-900 border border-blue-300 font-bold'
      };
    }
    if (ord.status === 'Pronto') {
      if (ord.tipoPedido === 'retirada' || ord.tipoPedido === 'balcao' || ord.noPainel) {
        return {
          priority: 4,
          badge: 'Prontos TOTEM/RETIRADA',
          badgeClass: 'bg-purple-100 text-purple-800 border border-purple-200 font-bold'
        };
      }
      if (ord.prontoCozinha) {
        return {
          priority: 3,
          badge: 'Pronto Cozinha',
          badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold'
        };
      }
      return {
        priority: 2,
        badge: 'Pronto',
        badgeClass: 'bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold'
      };
    }
    return {
      priority: 6,
      badge: ord.status,
      badgeClass: 'bg-stone-100 text-stone-700'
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

  // 3. Scheduled Orders: Orders with isAgendado or agendadoPara that are not completed/cancelled
  const scheduledOrders = operationalPdvOrders.filter(
    (o) =>
      !isOrderOlderThan24Hours(o) &&
      (o.isAgendado || Boolean(o.agendadoPara)) &&
      o.status !== 'Entregue' &&
      o.status !== 'Cancelado'
  );

  // 4. History Orders: Delivered or Canceled orders ('Entregue' or 'Cancelado') under 48h
  const historyOrders = operationalPdvOrders.filter(
    (o) =>
      (o.status === 'Entregue' || o.status === 'Cancelado') &&
      (isInShift(o) || (o.status === 'Entregue' && isOrderOlderThan24Hours(o)))
  );

  // Periodic timer to re-evaluate scheduled orders entering prep time
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setTick((t) => t + 1);
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // Keep track of order IDs that have already popped up / notified
  const [notifiedOrderIds, setNotifiedOrderIds] = useState<Set<string>>(() => new Set(orders.map((o) => o.id)));

  useEffect(() => {
    // Check if there are unnotified orders in newOrders (scheduled orders enter newOrders only when prep time arrives)
    const unnotified = newOrders.find((o) => !notifiedOrderIds.has(o.id));

    if (unnotified) {
      setNotifiedOrderIds((prev) => new Set([...prev, unnotified.id]));

      if (autoAccept) {
        // Auto-accept if enabled
        updateOrderStatus(unnotified.id, 'Preparando');
        const isAutoPrintPDV = settings.impressoras?.pedidos?.imprimirAutoPdv ?? settings.imprimirAutoPdv ?? true;
        if (isAutoPrintPDV) {
          printOrderReceipt(unnotified, settings, 'pedidos');
        }
      } else {
        // Show popup modal for operator
        setNewOrderPopup(unnotified);
      }
    }
  }, [newOrders, notifiedOrderIds, autoAccept, updateOrderStatus, settings]);

  // Repeat sound signal continuously while there are unaccepted new orders or pending payment change alerts
  // - If there are pending unconfirmed PIX orders or payment changes: plays the distinct 2-second alert sound
  // - Otherwise: plays the standard playCallSound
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

    // PIX / Payment change sound alert lasts 2 seconds, interval 3.5s; standard alert interval 2.5s
    const intervalTime = (hasUnconfirmedPixInNew && pixSoundAlertEnabled) || hasPendingPaymentChange ? 3500 : 2500;
    const soundInterval = setInterval(triggerAlert, intervalTime);

    return () => clearInterval(soundInterval);
  }, [soundAlertEnabled, pixSoundAlertEnabled, newOrdersCount, hasUnconfirmedPixInNew, hasPendingPaymentChange, playCallSound, playPixAlertSound]);

  // Auto-switch to 'ativo' on initial mount if there are no new orders waiting but active orders exist
  const hasAutoSelectedInitialTabRef = React.useRef<boolean>(false);
  useEffect(() => {
    if (!hasAutoSelectedInitialTabRef.current) {
      hasAutoSelectedInitialTabRef.current = true;
      if (newOrders.length === 0 && sortedActiveOrders.length > 0) {
        setActiveTab('ativo');
        setSelectedOrderId(sortedActiveOrders[0].id);
      }
    }
  }, [newOrders.length, sortedActiveOrders]);

  // Set default selected order when tab changes
  useEffect(() => {
    if (activeTab === 'novo') {
      if (newOrders.length > 0) {
        if (!selectedOrderId || !newOrders.some((o) => o.id === selectedOrderId)) {
          setSelectedOrderId(newOrders[0].id);
        }
      } else {
        setSelectedOrderId(null);
      }
    } else if (activeTab === 'ativo') {
      // Se estamos seguindo um pedido recém-aceito para os ativos
      if (followingOrderIdRef.current) {
        setSelectedOrderId(followingOrderIdRef.current);
        if (sortedActiveOrders.some((o) => o.id === followingOrderIdRef.current)) {
          followingOrderIdRef.current = null;
        }
        return;
      }
      if (sortedActiveOrders.length > 0) {
        if (!selectedOrderId || !sortedActiveOrders.some((o) => o.id === selectedOrderId)) {
          setSelectedOrderId(sortedActiveOrders[0].id);
        }
      } else {
        if (!selectedOrderId || !orders.some((o) => o.id === selectedOrderId)) {
          setSelectedOrderId(null);
        }
      }
    } else if (activeTab === 'agendados') {
      if (scheduledOrders.length > 0) {
        if (!selectedOrderId || !scheduledOrders.some((o) => o.id === selectedOrderId)) {
          setSelectedOrderId(scheduledOrders[0].id);
        }
      } else {
        setSelectedOrderId(null);
      }
    }
  }, [activeTab, newOrders, sortedActiveOrders, scheduledOrders, selectedOrderId, orders]);

  // Handler for accepting order
  const handleAcceptOrder = (orderId: string) => {
    // Se não restarem outros pedidos na aba "Novos", seguir o pedido aceito para a aba "Ativos"
    const remainingNewCount = newOrders.filter((o) => o.id !== orderId).length;
    const shouldFollowToAtivo = remainingNewCount === 0;

    updateOrderStatus(orderId, 'Preparando');
    const ordToPrint = orders.find((o) => o.id === orderId);
    if (ordToPrint?.origem === 'ifood') {
      confirmIfoodOrderAction(orderId);
    }
    const isAutoPrintPDV = settings.impressoras?.pedidos?.imprimirAutoPdv ?? settings.imprimirAutoPdv ?? true;
    if (isAutoPrintPDV) {
      if (ordToPrint) {
        printOrderReceipt(ordToPrint, settings, 'pedidos');
      }
    }
    if (newOrderPopup?.id === orderId) {
      setNewOrderPopup(null);
    }

    // Seguir o pedido para a aba 'ativo' com ele aberto
    if (shouldFollowToAtivo) {
      followingOrderIdRef.current = orderId;
      setActiveTab('ativo');
      setSelectedOrderId(orderId);
    }
  };

  // Handler for opening refuse modal
  const handleOpenRefuseModal = (order: Order) => {
    setRefuseModalOrder(order);
    setRefuseReason('');
  };

  // Handler for confirming refusal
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
  };



  // Currently viewed order details
  const selectedOrder =
    activeTab === 'novo'
      ? newOrders.find((o) => o.id === selectedOrderId)
      : activeTab === 'ativo'
      ? sortedActiveOrders.find((o) => o.id === selectedOrderId) || orders.find((o) => o.id === selectedOrderId)
      : activeTab === 'agendados'
      ? scheduledOrders.find((o) => o.id === selectedOrderId)
      : orders.find((o) => o.id === selectedOrderId);

  // Automatically mark unread messages as read when an order is currently viewed in PDV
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

  // History filtering
  const filteredHistory = historyOrders.filter((ord) => {
    // Search match
    if (historySearch) {
      const q = historySearch.toLowerCase();
      const matchSenha = ord.senha.toLowerCase().includes(q);
      const matchCliente = ord.cliente.toLowerCase().includes(q);
      const matchPhone = (ord.whatsapp || '').includes(q);
      const matchId = ord.id.toLowerCase().includes(q);
      if (!matchSenha && !matchCliente && !matchPhone && !matchId) return false;
    }
    // Status match
    if (historyStatus !== 'todos') {
      if (historyStatus === 'concluido' && ord.status !== 'Entregue') return false;
      if (historyStatus === 'cancelado' && ord.status !== 'Cancelado') return false;
    }
    // Method match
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

  return (
    <div className="flex h-screen bg-[#F4F4F5] font-sans text-stone-900 overflow-hidden select-none">
      {/* LEFT NAVIGATION BAR (Dark Sidebar) */}
      <aside className="w-64 bg-[#1F1F23] text-stone-200 flex flex-col h-full border-r border-stone-800 shrink-0">
        {/* Store Brand Header */}
        <div className="p-4 border-b border-stone-800">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
              <Store size={18} className="text-[#D94B2B]" />
              {settings.nomeLoja || 'Hora do Lanche'}
            </h1>
          </div>

          <div className="mt-3 flex items-center justify-between bg-stone-800/80 p-2 rounded-lg text-xs">
            <span className="text-stone-300 font-medium">Aceitar automaticamente</span>
            <button
              onClick={() => setAutoAccept(!autoAccept)}
              className={`w-9 h-5 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
                autoAccept ? 'bg-emerald-500 justify-end' : 'bg-stone-600 justify-start'
              }`}
            >
              <div className="w-3.5 h-3.5 bg-white rounded-full shadow-md" />
            </button>
          </div>

          {/* Shift Pause Status Button */}
          {settings.turno?.pausaAtual?.ativo ? (
            <button
              type="button"
              onClick={() => setShowShiftPauseModal(true)}
              className="mt-2.5 w-full p-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500 text-amber-300 flex items-center justify-between transition-all cursor-pointer shadow-sm animate-pulse"
              title="Turno atualmente pausado. Clique para alterar ou despausar."
            >
              <div className="flex items-center gap-2 min-w-0">
                <Pause size={16} className="text-amber-400 shrink-0" />
                <div className="text-left leading-tight truncate">
                  <span className="text-[11px] font-black uppercase tracking-wider block text-amber-300">
                    Turno Pausado
                  </span>
                  <span className="text-[10px] text-amber-200/90 font-mono">
                    {pauseRemaining?.label || 'Pausado'}
                  </span>
                </div>
              </div>
              <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500 text-stone-950 uppercase shrink-0">
                Pausado
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowShiftPauseModal(true)}
              className="mt-2.5 w-full p-2 rounded-xl bg-stone-800/80 hover:bg-stone-800 border border-stone-700/80 text-stone-300 hover:text-white flex items-center justify-between transition-all cursor-pointer"
              title="Pausar recebimento de pedidos no turno"
            >
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-xs font-semibold">Turno em Atendimento</span>
              </div>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-stone-700 text-stone-300 flex items-center gap-1">
                <Pause size={10} /> Pausar
              </span>
            </button>
          )}
        </div>

        {/* Tab Navigation */}
        <nav className="flex-1 p-3 space-y-2">
          {/* Novo Tab */}
          <button
            onClick={() => {
              setActiveTab('novo');
              setSelectedOrderId(newOrders.length > 0 ? newOrders[0].id : null);
            }}
            className={`w-full flex items-center justify-between p-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'novo'
                ? 'bg-amber-500 text-stone-950 shadow-md'
                : 'text-stone-300 hover:bg-stone-800/60'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Bell size={18} />
              <span>Novo</span>
            </div>
            {newOrders.length > 0 && (
              <span
                className={`px-2 py-0.5 text-xs font-bold rounded-full ${
                  activeTab === 'novo' ? 'bg-stone-950 text-amber-400' : 'bg-amber-500 text-stone-950'
                }`}
              >
                {newOrders.length}
              </span>
            )}
          </button>

          {/* Ativo Tab */}
          <button
            onClick={() => {
              setActiveTab('ativo');
              setSelectedOrderId(sortedActiveOrders.length > 0 ? sortedActiveOrders[0].id : null);
            }}
            className={`w-full flex items-center justify-between p-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'ativo'
                ? 'bg-[#D94B2B] text-white shadow-md'
                : 'text-stone-300 hover:bg-stone-800/60'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <ShoppingBag size={18} />
              <span>Ativo</span>
            </div>
            {sortedActiveOrders.length > 0 && (
              <span
                className={`px-2 py-0.5 text-xs font-bold rounded-full ${
                  activeTab === 'ativo' ? 'bg-white text-[#D94B2B]' : 'bg-[#D94B2B] text-white'
                }`}
              >
                {sortedActiveOrders.length}
              </span>
            )}
          </button>

          {/* Agendados Tab */}
          <button
            onClick={() => {
              setActiveTab('agendados');
              setSelectedOrderId(scheduledOrders.length > 0 ? scheduledOrders[0].id : null);
            }}
            className={`w-full flex items-center justify-between p-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'agendados'
                ? 'bg-purple-600 text-white shadow-md'
                : 'text-stone-300 hover:bg-stone-800/60'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Calendar size={18} />
              <span>Agendados</span>
            </div>
            {scheduledOrders.length > 0 && (
              <span
                className={`px-2 py-0.5 text-xs font-bold rounded-full ${
                  activeTab === 'agendados' ? 'bg-white text-purple-700' : 'bg-purple-600 text-white'
                }`}
              >
                {scheduledOrders.length}
              </span>
            )}
          </button>

          {/* Histórico Tab */}
          <button
            onClick={() => setActiveTab('historico')}
            className={`w-full flex items-center justify-between p-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'historico'
                ? 'bg-stone-700 text-white shadow-md'
                : 'text-stone-300 hover:bg-stone-800/60'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <History size={18} />
              <span>Histórico</span>
            </div>
          </button>

          {/* CHAT / MENSAGENS DOS CLIENTES - Alerta Interativo e Acesso Central no PDV (User Request) */}
          {(unreadChatCount > 0 || pendingCancellationOrders.length > 0 || pendingPaymentChangeOrders.length > 0 || ordersRequiringInteraction.length > 0) ? (
            <button
              type="button"
              onClick={handleMessagesAlertClick}
              className="w-full p-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/50 text-amber-300 space-y-1.5 transition-all text-left cursor-pointer group shadow-sm active:scale-[0.99] animate-pulse"
              title="Clique para abrir o pedido ou visualizar a central de mensagens"
            >
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-amber-300 group-hover:text-amber-200">
                  <MessageCircle size={15} className="text-amber-400 shrink-0" />
                  <span>Mensagens / Alertas</span>
                </span>
                <span className="px-2 py-0.5 bg-amber-500 text-stone-950 text-[10px] font-black rounded-full shadow-xs">
                  {unreadChatCount + pendingCancellationOrders.length + pendingPaymentChangeOrders.length}
                </span>
              </div>
              <div className="text-[11px] text-stone-300 leading-tight space-y-0.5">
                {pendingPaymentChangeOrders.length > 0 && (
                  <div className="text-amber-400 font-bold">🔄 {pendingPaymentChangeOrders.length} troca{pendingPaymentChangeOrders.length > 1 ? 's' : ''} de pagamento!</div>
                )}
                {unreadChatCount > 0 && (
                  <div>💬 {unreadChatCount} nova{unreadChatCount > 1 ? 's' : ''} mensage{unreadChatCount > 1 ? 'ns' : 'm'} de cliente</div>
                )}
                {pendingCancellationOrders.length > 0 && (
                  <div className="text-red-400 font-semibold">⚠️ {pendingCancellationOrders.length} cancelamento{pendingCancellationOrders.length > 1 ? 's' : ''} pendente{pendingCancellationOrders.length > 1 ? 's' : ''}!</div>
                )}
              </div>
              <div className="text-[10px] text-amber-400 font-semibold flex items-center justify-between pt-1 border-t border-amber-500/20">
                <span>{ordersRequiringInteraction.length === 1 ? '👉 Abrir pedido pendente' : '📋 Ver central de mensagens'}</span>
                <ChevronRight size={12} />
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowCentralMessagesModal(true)}
              className="w-full p-2.5 rounded-xl bg-stone-800/40 hover:bg-stone-800/80 border border-stone-700/50 text-stone-400 hover:text-stone-200 transition-all text-left cursor-pointer flex items-center justify-between text-xs font-semibold"
              title="Abrir Central de Mensagens dos Pedidos"
            >
              <span className="flex items-center gap-2">
                <MessageCircle size={15} className="text-stone-400" />
                <span>Central de Mensagens</span>
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-stone-700 text-stone-300 font-bold">
                {ordersWithChatHistory.length}
              </span>
            </button>
          )}

          {/* iFood Marketplace Quick Sync Widget */}
          {settings.ifood?.ativo && (
            <div className="p-2.5 rounded-xl bg-stone-800/60 border border-stone-700/80 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-bold text-stone-200">
                  <span className="w-4 h-4 rounded bg-[#EA1D2C] text-white flex items-center justify-center font-black text-[9px] shadow-2xs">
                    iF
                  </span>
                  <span>iFood Pedidos</span>
                </span>
                <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Ativo</span>
                </span>
              </div>
              <button
                type="button"
                onClick={handleSyncIfoodNow}
                disabled={syncingIfoodNow}
                className="w-full py-1.5 px-2 bg-stone-700/90 hover:bg-stone-600 disabled:opacity-50 text-stone-200 hover:text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                title="Buscar novos pedidos pendentes no iFood agora"
              >
                {syncingIfoodNow ? <Loader2 size={12} className="animate-spin text-amber-400" /> : <RotateCcw size={12} className="text-amber-400" />}
                <span>{syncingIfoodNow ? 'Sincronizando...' : 'Sincronizar Agora'}</span>
              </button>
            </div>
          )}

          <div className="pt-4 pb-2">
            <div className="h-px bg-stone-800 my-2" />
          </div>

          {/* "+ Novo Pedido Manual" Button */}
          <button
            onClick={handleCreateNewDraft}
            className="w-full flex items-center justify-center gap-2 p-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-lg transition-all text-xs uppercase tracking-wider cursor-pointer border border-emerald-400/30 active:scale-[0.98]"
          >
            <Plus size={16} />
            <span>Novo Pedido Manual</span>
          </button>

          {/* DRAFTS LIST (RASCUNHOS EM ATENDIMENTO) */}
          {drafts.length > 0 && (
            <div className="pt-2 space-y-1.5">
              <div className="flex items-center justify-between px-1 text-[10px] font-bold text-stone-400 uppercase tracking-wider">
                <span>Rascunhos ({drafts.length})</span>
                <span className="text-emerald-400">Em Atendimento</span>
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5 custom-scrollbar">
                {drafts.map((draft) => {
                  const isActive = activeDraftId === draft.id;
                  const totalItens = draft.itens.reduce((acc, i) => acc + i.quantidade, 0);
                  const subTotal = draft.itens.reduce((acc, item) => {
                    const compSum = item.complementosSelecionados.reduce((s, c) => s + c.preco, 0);
                    return acc + (item.precoUnitario + compSum) * item.quantidade;
                  }, 0);
                  const title =
                    draft.clienteNome.trim() ||
                    draft.clienteWhatsapp.trim() ||
                    `Cliente #${draft.draftNumber}`;

                  return (
                    <div
                      key={draft.id}
                      onClick={() => setActiveDraftId(draft.id)}
                      className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 text-xs relative ${
                        isActive
                          ? 'bg-amber-500 text-stone-950 font-extrabold border-amber-400 shadow-sm'
                          : 'bg-stone-800/80 hover:bg-stone-800 text-stone-200 border-stone-700/80'
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <span className="truncate font-extrabold">{title}</span>
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase shrink-0 ${
                              isActive ? 'bg-stone-950 text-white' : 'bg-stone-700 text-stone-300'
                            }`}
                          >
                            {draft.tipoPedido}
                          </span>
                        </div>
                        <div
                          className={`text-[10px] font-medium flex items-center justify-between ${
                            isActive ? 'text-stone-900' : 'text-stone-400'
                          }`}
                        >
                          <span>
                            {totalItens} {totalItens === 1 ? 'item' : 'itens'}
                          </span>
                          <span className="font-bold">R$ {subTotal.toFixed(2)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleRemoveDraft(draft.id, e)}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                          isActive
                            ? 'hover:bg-amber-600 text-stone-900'
                            : 'hover:bg-red-950 text-stone-400 hover:text-red-400'
                        }`}
                        title="Descartar rascunho"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </nav>

        {/* Sidebar Footer Controls */}
        <div className="p-3 border-t border-stone-800 space-y-2 text-xs">
          {/* Main Sound Alert Toggle */}
          <button
            onClick={() => setSoundAlertEnabled(!soundAlertEnabled)}
            className="w-full flex items-center justify-between px-3 py-2 bg-stone-800/60 hover:bg-stone-800 text-stone-300 rounded-lg transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {soundAlertEnabled ? <Volume2 size={15} className="text-emerald-400" /> : <VolumeX size={15} className="text-stone-500" />}
              <span>Alerta Sonoro Geral</span>
            </span>
            <span className="text-[10px] uppercase font-bold text-stone-400">
              {soundAlertEnabled ? 'Ativo' : 'Muto'}
            </span>
          </button>

          {/* PIX Unconfirmed Sound Alert Toggle (User Request) */}
          <button
            onClick={togglePixSoundAlert}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-colors cursor-pointer border ${
              pixSoundAlertEnabled
                ? 'bg-amber-950/40 hover:bg-amber-950/60 border-amber-800/60 text-amber-300'
                : 'bg-stone-800/40 hover:bg-stone-800 border-stone-700/50 text-stone-400'
            }`}
            title="Ativar ou desativar o toque diferenciado de 2 segundos para pedidos PIX pendentes"
          >
            <span className="flex items-center gap-2 text-[11px]">
              <QrCode size={14} className={pixSoundAlertEnabled ? 'text-amber-400' : 'text-stone-500'} />
              <span>Som PIX Pendente</span>
            </span>
            <span className={`text-[10px] uppercase font-bold ${pixSoundAlertEnabled ? 'text-amber-400' : 'text-stone-500'}`}>
              {pixSoundAlertEnabled ? 'Ativo (2s)' : 'Desativado'}
            </span>
          </button>

          <button
            onClick={onBackToAdmin}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 hover:text-white rounded-lg transition-colors cursor-pointer font-semibold"
          >
            <ArrowLeft size={14} />
            <span>Sair do PDV</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 flex flex-col h-full overflow-hidden bg-[#F4F4F5] relative">
        {/* SHIFT PAUSED BANNER IN MAIN AREA (User Request) */}
        {settings.turno?.pausaAtual?.ativo && (
          <div className="bg-amber-500 text-stone-950 px-4 py-2.5 shadow-md flex flex-wrap items-center justify-between gap-3 shrink-0 border-b-2 border-amber-600 animate-in fade-in duration-150 z-20">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-stone-950 text-amber-400 flex items-center justify-center shrink-0 font-bold shadow-2xs">
                <Pause size={18} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black uppercase tracking-wider bg-stone-950 text-amber-300 px-2 py-0.5 rounded shadow-2xs">
                    TURNO PAUSADO
                  </span>
                  <span className="text-xs font-extrabold text-stone-950">
                    {formatPauseDurationLabel(settings.turno.pausaAtual.tipoDuracao)}
                  </span>
                  <span className="text-xs font-mono font-black bg-stone-950/10 px-2 py-0.5 rounded border border-amber-700/30">
                    ⏳ {pauseRemaining?.label}
                  </span>
                </div>
                {settings.turno.pausaAtual.motivo && (
                  <div className="text-[11px] font-semibold text-stone-950/90 mt-0.5">
                    Motivo: "{settings.turno.pausaAtual.motivo}"
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => unpauseShift(currentUser?.nome || 'Operador')}
                className="py-1.5 px-3.5 bg-stone-950 hover:bg-black text-white font-extrabold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-sm uppercase tracking-wider active:scale-95"
              >
                <Play size={13} className="fill-white" />
                <span>Despausar Turno Agora</span>
              </button>
              <button
                type="button"
                onClick={() => setShowShiftPauseModal(true)}
                className="py-1.5 px-3 bg-amber-600/30 hover:bg-amber-600/50 text-stone-950 font-bold text-xs rounded-xl transition-all cursor-pointer border border-stone-950/20 active:scale-95"
              >
                Alterar Tempo
              </button>
            </div>
          </div>
        )}

        {/* DRAFT MANUAL ORDER WORKSPACE (INTEGRATED 2-COLUMN LAYOUT) */}
        {activeDraftId !== null && activeDraft ? (
          <div className="flex flex-1 h-full overflow-hidden animate-in fade-in duration-150">
            {/* LEFT COLUMN: WHITE BACKGROUND - Customer Data, Items, Payment & Conclude */}
            <div className="w-1/2 lg:w-5/12 bg-white flex flex-col h-full border-r border-stone-200 shadow-xs shrink-0 overflow-hidden">
              {/* Draft Header */}
              <div className="p-3.5 border-b border-stone-200 bg-stone-50/90 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
                  <h2 className="text-xs font-extrabold text-stone-900 uppercase tracking-wider">
                    Atendimento Manual • Rascunho #{activeDraft.draftNumber}
                  </h2>
                </div>
                <button
                  onClick={() => setActiveDraftId(null)}
                  className="px-2.5 py-1 text-xs font-semibold text-stone-600 hover:text-stone-900 bg-stone-200/80 hover:bg-stone-300 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                  title="Minimizar e voltar ao painel"
                >
                  <X size={14} />
                  <span>Ocultar</span>
                </button>
              </div>

              {/* Draft Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
                {/* 1. Tipo de Atendimento */}
                <div>
                  <label className="block text-[10px] font-bold text-stone-500 uppercase tracking-wider mb-1.5">
                    Tipo de Atendimento
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-stone-100 rounded-xl border border-stone-200">
                    {(['balcao', 'retirada', 'delivery'] as const).map((tipo) => (
                      <button
                        key={tipo}
                        type="button"
                        onClick={() => {
                          const targetChannel: ProductChannel = tipo === 'delivery' ? 'delivery' : 'balcao';
                          updateActiveDraft((d) => ({
                            ...d,
                            tipoPedido: tipo,
                            itens: d.itens.map((it) => {
                              const p1 = products.find((p) => p.id === it.produtoId);
                              if (!p1) return it;
                              if (it.isMeiaMeia && it.meia1 && it.meia2) {
                                const prod1 = products.find((p) => p.id === it.meia1?.produtoId) || p1;
                                const prod2 = products.find((p) => p.id === it.meia2?.produtoId);
                                if (prod2) {
                                  const price1 = getProductChannelPrice(prod1, targetChannel);
                                  const price2 = getProductChannelPrice(prod2, targetChannel);
                                  const newUnitPrice = calculateMeiaMeiaPrice(
                                    price1,
                                    price2,
                                    it.tipoCalculoMeia ?? settings.regraCalculoMeiaMeia ?? 'maior_valor'
                                  );
                                  return {
                                    ...it,
                                    precoUnitario: newUnitPrice,
                                    meia1: { ...it.meia1, precoOriginal: price1 },
                                    meia2: { ...it.meia2, precoOriginal: price2 },
                                  };
                                }
                              }
                              return {
                                ...it,
                                precoUnitario: getProductChannelPrice(p1, targetChannel),
                              };
                            }),
                          }));
                        }}
                        className={`py-1.5 px-2 rounded-lg text-xs font-extrabold transition-all cursor-pointer capitalize flex items-center justify-center gap-1 ${
                          activeDraft.tipoPedido === tipo
                            ? 'bg-amber-500 text-stone-950 shadow-xs'
                            : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/60'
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
                <div className="bg-stone-50 p-3 rounded-xl border border-stone-200 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider mb-1">
                        Cliente <span className="text-stone-400 font-normal">(Opcional)</span>
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: João Silva"
                        value={activeDraft.clienteNome}
                        onChange={(e) => {
                          updateActiveDraft((d) => ({ ...d, clienteNome: e.target.value }));
                          if (searchedTerm) setSearchedTerm(null);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider mb-1">
                        Telefone <span className="text-stone-400 font-normal">(Opcional)</span>
                      </label>
                      <div className="flex gap-1">
                        <input
                          type="text"
                          placeholder="(11) 99999-8888"
                          value={activeDraft.clienteWhatsapp}
                          onChange={(e) => {
                            const formatted = formatPhone(e.target.value);
                            updateActiveDraft((d) => ({ ...d, clienteWhatsapp: formatted }));
                            if (searchedTerm) setSearchedTerm(null);
                          }}
                          className="w-full px-2 py-1.5 text-xs font-medium bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        <button
                          type="button"
                          title="Buscar cliente no histórico (por telefone ou nome)"
                          onClick={handleTriggerCustomerSearch}
                          className="px-2 py-1.5 bg-stone-900 hover:bg-amber-500 text-white hover:text-stone-950 rounded-lg transition-all flex items-center justify-center cursor-pointer shrink-0 shadow-2xs"
                        >
                          <Search size={13} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Customer History Suggestion Box */}
                  {customerHistory.items.length > 0 && (
                    <div className="bg-amber-100/90 border border-amber-300 rounded-xl p-2.5 space-y-2 text-xs shadow-2xs animate-in fade-in duration-150">
                      <div className="flex items-center justify-between text-amber-950 font-extrabold text-[10px] uppercase tracking-wider">
                        <span className="flex items-center gap-1">
                          <User size={12} className="text-amber-800 shrink-0" />
                          Cliente encontrado no histórico ({customerHistory.items.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (searchedTerm) {
                              setDismissedHistoryKey(`${searchedTerm.type}:${searchedTerm.query}`);
                            }
                            setSearchedTerm(null);
                          }}
                          className="text-[10px] text-stone-500 hover:text-stone-900 underline cursor-pointer"
                        >
                          Fechar
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {customerHistory.items.map((item, idx) => (
                          <div
                            key={idx}
                            className="bg-white p-2 rounded-lg border border-amber-200/90 flex items-center justify-between gap-2 shadow-2xs"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-stone-900 text-xs truncate">
                                  {item.name}
                                </span>
                                {item.phone && (
                                  <span className="text-[10px] text-stone-500 font-mono bg-stone-100 px-1 py-0.2 rounded">
                                    {formatPhone(item.phone)}
                                  </span>
                                )}
                              </div>
                              {item.rua ? (
                                <span className="block text-[11px] text-stone-600 truncate">
                                  📍 {item.rua}, {item.numero || 'S/N'}{item.bairro ? ` - ${item.bairro}` : ''}{item.complemento ? ` (${item.complemento})` : ''}
                                </span>
                              ) : (
                                <span className="block text-[10px] text-stone-400 italic">
                                  Sem endereço cadastrado
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleUseCustomerHistory(item)}
                              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold text-[11px] rounded-md transition-all shrink-0 cursor-pointer shadow-2xs"
                            >
                              Usar
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Feedback when search clicked but no results found */}
                  {searchedTerm && customerHistory.items.length === 0 && (
                    <div className="p-2 bg-stone-100/90 border border-stone-200 rounded-lg text-[11px] text-stone-600 font-medium text-center">
                      {searchedTerm.type === 'phone'
                        ? 'Nenhum histórico encontrado para o telefone informado.'
                        : 'Nenhum histórico encontrado para o nome informado.'}
                    </div>
                  )}
                </div>

                {/* Address if Delivery */}
                {activeDraft.tipoPedido === 'delivery' && (
                  <div className="bg-amber-50/60 p-3 rounded-xl border border-amber-200/80 space-y-2.5">
                    <span className="text-[10px] font-extrabold text-amber-900 uppercase tracking-wider flex items-center gap-1">
                      <MapPin size={12} />
                      Endereço de Entrega
                    </span>

                    {/* CEP (Opcional) com busca de endereço */}
                    <div>
                      <label className="block text-[10px] font-bold text-amber-950 uppercase tracking-wider mb-1">
                        CEP <span className="text-stone-400 font-normal">(Opcional)</span>
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          placeholder="Ex: 01001-000"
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
                          className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        <button
                          type="button"
                          disabled={isSearchingCep}
                          onClick={() => handleSearchCep(activeDraft.endereco.cep || '')}
                          className="px-3 py-1.5 bg-stone-900 hover:bg-amber-500 text-white hover:text-stone-950 text-xs font-bold rounded-lg transition-all flex items-center gap-1 disabled:opacity-50 cursor-pointer shrink-0 shadow-2xs"
                        >
                          {isSearchingCep ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
                          <span>Buscar CEP</span>
                        </button>
                      </div>
                      {cepStatusMessage && (
                        <span className={`block text-[10px] font-semibold mt-1 ${cepStatusMessage.includes('encontrado') || cepStatusMessage.includes('Erro') || cepStatusMessage.includes('deve') ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {cepStatusMessage}
                        </span>
                      )}
                    </div>

                    {/* Rua e Número */}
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
                        className="col-span-2 px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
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
                        className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    {/* Bairro e Complemento */}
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
                        className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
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
                        className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    {/* Delivery Distance & Fee calculated info for operator */}
                    {(() => {
                      const deliveryRadiusInfo = getDeliveryRadiusInfo(
                        '',
                        activeDraft.endereco.rua || '',
                        activeDraft.endereco.numero || '',
                        activeDraft.endereco.bairro || '',
                        activeDraft.endereco.cidade || '',
                        activeDraft.endereco.cep || '',
                        settings.deliveryTiers || [],
                        settings.enderecoLoja || '',
                        null,
                        {
                          modoZonas: settings.deliveryModoZonas || 'aros',
                          hexagons: settings.deliveryHexagons || [],
                        }
                      );
                      return (
                        <div className={`p-2.5 rounded-xl border text-[11px] space-y-1.5 shadow-2xs ${deliveryRadiusInfo.isOutOfZone ? 'bg-rose-50 border-rose-300 text-rose-800' : 'bg-emerald-50/90 border-emerald-300 text-emerald-950'}`}>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold">⭕ Anel de Cobertura:</span>
                              <span className={`px-2 py-0.5 rounded-md font-black text-xs ${deliveryRadiusInfo.isOutOfZone ? 'bg-rose-200 text-rose-900 border border-rose-300' : 'bg-amber-200 text-amber-950 border border-amber-300'}`}>
                                Anel de {deliveryRadiusInfo.anelKm} km
                              </span>
                            </div>
                            <div>
                              <span className="font-bold">Frete: </span>
                              <span className={`font-black text-xs ${deliveryRadiusInfo.isOutOfZone ? 'text-rose-700' : 'text-emerald-700'}`}>
                                R$ {deliveryRadiusInfo.fee.toFixed(2)}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-stone-600 border-t border-stone-200/60 pt-1">
                            <span>
                              Distância calculada: <strong>{deliveryRadiusInfo.distanceKm} km</strong>
                            </span>
                            <span>
                              Tempo estimado: <strong>{deliveryRadiusInfo.tempoMin} min</strong>
                            </span>
                            {deliveryRadiusInfo.isOutOfZone && (
                              <span className="font-black text-rose-600 bg-rose-100 px-1.5 py-0.5 rounded">
                                Fora do raio máximo ({deliveryRadiusInfo.maxTierKm} km)
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* 2.5 Agendamento de Pedido (Dia e Hora) */}
                <div className="bg-purple-50/80 border border-purple-200/90 p-3 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="isAgendadoCheckbox" className="text-xs font-extrabold text-purple-950 uppercase tracking-wider flex items-center gap-1.5 cursor-pointer">
                      <Calendar size={14} className="text-purple-700" />
                      <span>Agendar Pedido (Dia e Hora)</span>
                    </label>
                    <input
                      type="checkbox"
                      id="isAgendadoCheckbox"
                      checked={Boolean(activeDraft.isAgendado)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const todayStr = new Date().toISOString().slice(0, 10);
                        updateActiveDraft((d) => ({
                          ...d,
                          isAgendado: checked,
                          agendadoData: checked ? (d.agendadoData || todayStr) : '',
                          agendadoHora: checked ? (d.agendadoHora || '19:00') : '',
                        }));
                      }}
                      className="w-4 h-4 accent-purple-600 rounded cursor-pointer"
                    />
                  </div>

                  {activeDraft.isAgendado && (
                    <div className="pt-2 border-t border-purple-200/80 grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-purple-900 uppercase tracking-wider mb-1">
                          Data do Agendamento
                        </label>
                        <input
                          type="date"
                          value={activeDraft.agendadoData || new Date().toISOString().slice(0, 10)}
                          onChange={(e) =>
                            updateActiveDraft((d) => ({
                              ...d,
                              agendadoData: e.target.value,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-purple-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer text-stone-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-purple-900 uppercase tracking-wider mb-1">
                          Horário Agendado
                        </label>
                        <input
                          type="time"
                          value={activeDraft.agendadoHora || '19:00'}
                          onChange={(e) =>
                            updateActiveDraft((d) => ({
                              ...d,
                              agendadoHora: e.target.value,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-purple-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer text-stone-900"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Items List */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-extrabold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                      <ShoppingBag size={14} className="text-amber-600" />
                      Itens do Pedido ({activeDraft.itens.length})
                    </span>
                    {activeDraft.itens.length > 0 && (
                      <span className="text-[11px] font-bold text-stone-500">
                        Subtotal: R${' '}
                        {activeDraft.itens
                          .reduce((acc, item) => {
                            const compSum = item.complementosSelecionados.reduce((s, c) => s + c.preco, 0);
                            const comboSubCompSum = (item.comboSubItens || []).reduce((subSum, sub) => {
                              const sc = (sub.complementosSelecionados || []).reduce((s, c) => s + c.preco, 0);
                              return subSum + sc * (sub.quantidade || 1);
                            }, 0);
                            return acc + (item.precoUnitario + compSum + comboSubCompSum) * item.quantidade;
                          }, 0)
                          .toFixed(2)}
                      </span>
                    )}
                  </div>

                  {activeDraft.itens.length === 0 ? (
                    <div className="p-6 rounded-xl border border-dashed border-stone-300 bg-stone-50 text-center text-stone-400 text-xs">
                      Nenhum item adicionado a este rascunho.
                      <br />
                      <span className="font-semibold text-stone-600">
                        Clique nos produtos do cardápio ao lado →
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {activeDraft.itens.map((item) => {
                        const itemCompsTotal = item.complementosSelecionados.reduce((s, c) => s + c.preco, 0);
                        const comboSubCompTotal = (item.comboSubItens || []).reduce((subSum, sub) => {
                          const sc = (sub.complementosSelecionados || []).reduce((s, c) => s + c.preco, 0);
                          return subSum + sc * (sub.quantidade || 1);
                        }, 0);
                        const itemTotal = (item.precoUnitario + itemCompsTotal + comboSubCompTotal) * item.quantidade;

                        return (
                          <div
                            key={item.id}
                            className="p-2.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100/80 transition-colors space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1 flex-wrap">
                                  {item.isMeiaMeia && <span className="text-xs">🍕</span>}
                                  <span className="font-extrabold text-stone-900 text-xs block truncate">
                                    {item.nomeProduto}
                                  </span>
                                  {item.isCombo && (
                                    <span className="text-[9px] font-bold bg-violet-100 text-violet-900 px-1.5 py-0.2 rounded-full border border-violet-200 flex items-center gap-0.5">
                                      <Layers size={9} /> Combo
                                    </span>
                                  )}
                                </div>

                                {item.isCombo && item.comboSubItens && item.comboSubItens.length > 0 && (
                                  <div className="mt-1 space-y-1 bg-violet-50/70 p-1.5 rounded-lg border border-violet-200/80 text-[10px]">
                                    {item.comboSubItens.map((sub, sIdx) => (
                                      <div key={sIdx} className="text-stone-800">
                                        <strong>• {sub.quantidade}x {sub.nomeProduto}</strong>
                                        {sub.ingredientesRemovidos && sub.ingredientesRemovidos.length > 0 && (
                                          <span className="text-red-600 block pl-3">
                                            Sem: {sub.ingredientesRemovidos.join(', ')}
                                          </span>
                                        )}
                                        {sub.complementosSelecionados && sub.complementosSelecionados.length > 0 && (
                                          <span className="text-emerald-700 block pl-3">
                                            + {sub.complementosSelecionados.map((c) => `${c.ingredienteNome}${c.preco > 0 ? ` (+R$${c.preco.toFixed(2)})` : ''}`).join(', ')}
                                          </span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {item.isMeiaMeia && item.meia1 && item.meia2 && (
                                  <div className="mt-1 space-y-0.5 bg-amber-50/70 p-1.5 rounded-lg border border-amber-200/80 text-[10px]">
                                    <div className="text-stone-800">
                                      <strong>½ 1:</strong> {item.meia1.nome} (R$ {item.meia1.precoOriginal.toFixed(2)})
                                      {item.meia1.ingredientesRemovidos && item.meia1.ingredientesRemovidos.length > 0 && (
                                        <span className="text-red-600 block pl-3">
                                          Sem: {item.meia1.ingredientesRemovidos.join(', ')}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-stone-800">
                                      <strong>½ 2:</strong> {item.meia2.nome} (R$ {item.meia2.precoOriginal.toFixed(2)})
                                      {item.meia2.ingredientesRemovidos && item.meia2.ingredientesRemovidos.length > 0 && (
                                        <span className="text-red-600 block pl-3">
                                          Sem: {item.meia2.ingredientesRemovidos.join(', ')}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {item.complementosSelecionados.length > 0 && (
                                  <div className="text-[10px] text-stone-600 space-y-0.5 mt-0.5">
                                    {item.complementosSelecionados.map((c, idx) => (
                                      <div key={idx} className="flex justify-between">
                                        <span>+ {c.ingredienteNome}</span>
                                        {c.preco > 0 && <span>+R$ {c.preco.toFixed(2)}</span>}
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {!item.isMeiaMeia && item.ingredientesRemovidos.length > 0 && (
                                  <div className="text-[10px] text-red-600 font-semibold mt-0.5">
                                    Sem: {item.ingredientesRemovidos.join(', ')}
                                  </div>
                                )}
                                {item.observacao && (
                                  <div className="text-[10px] text-stone-500 italic mt-0.5">
                                    Obs: "{item.observacao}"
                                  </div>
                                )}
                              </div>

                              <div className="text-right shrink-0">
                                <span className="font-extrabold text-stone-900 text-xs block">
                                  R$ {itemTotal.toFixed(2)}
                                </span>
                                <span className="text-[10px] text-stone-400">
                                  (R$ {(item.precoUnitario + itemCompsTotal).toFixed(2)} un)
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between pt-1 border-t border-stone-200/60 text-xs">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateDraftItemQty(item.id, -1)}
                                  className="w-6 h-6 rounded bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold flex items-center justify-center cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="w-7 text-center font-bold text-stone-900">
                                  {item.quantidade}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateDraftItemQty(item.id, 1)}
                                  className="w-6 h-6 rounded bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold flex items-center justify-center cursor-pointer"
                                >
                                  +
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleRemoveDraftItem(item.id)}
                                className="text-red-600 hover:text-red-800 p-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 size={13} />
                                Remover
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 4. Payment & Status */}
                <div className={`p-3 rounded-xl border transition-all ${
                  paymentError && (!activeDraft.metodoPagamento || !activeDraft.statusPagamento)
                    ? 'border-red-500 ring-2 ring-red-500 bg-red-50/40 shadow-sm'
                    : 'bg-stone-50 border-stone-200'
                } space-y-3`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Banknote size={14} className="text-emerald-600" />
                      Pagamento & Cobrança
                    </span>
                    {(!activeDraft.metodoPagamento || !activeDraft.statusPagamento) && (
                      <span className="text-[10px] font-extrabold text-amber-700 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded animate-pulse">
                        Atenção: Selecione as opções
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider mb-1">
                        Forma de Pagamento
                      </label>
                      <select
                        value={activeDraft.metodoPagamento || ''}
                        onChange={(e) => {
                          const val = e.target.value as any;
                          updateActiveDraft((d) => ({
                            ...d,
                            metodoPagamento: val,
                          }));
                          if (val && activeDraft.statusPagamento) setPaymentError(false);
                        }}
                        className={`w-full px-2.5 py-1.5 text-xs font-semibold bg-white border rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                          paymentError && !activeDraft.metodoPagamento
                            ? 'border-red-500 ring-2 ring-red-500 bg-red-50 text-red-900 animate-pulse'
                            : !activeDraft.metodoPagamento
                            ? 'border-amber-400 text-stone-500 italic bg-amber-50/40'
                            : 'border-stone-300 text-stone-900'
                        }`}
                      >
                        <option value="" disabled hidden>
                          -- Selecione --
                        </option>
                        <option value="Caixa">Pagar no Caixa / Balcão</option>
                        <option value="PIX">PIX</option>
                        <option value="Dinheiro">Dinheiro</option>
                        <option value="Cartão de Crédito">Cartão de Crédito</option>
                        <option value="Cartão de Débito">Cartão de Débito</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-stone-600 uppercase tracking-wider mb-1">
                        Status do Pagamento
                      </label>
                      <div
                        className={`grid grid-cols-2 gap-1 p-0.5 rounded-lg border ${
                          paymentError && !activeDraft.statusPagamento
                            ? 'bg-red-50 border-red-500 ring-2 ring-red-500 animate-pulse'
                            : !activeDraft.statusPagamento
                            ? 'bg-amber-50/50 border-amber-300'
                            : 'bg-stone-200/80 border-transparent'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            updateActiveDraft((d) => ({ ...d, statusPagamento: 'Pendente' }));
                            if (activeDraft.metodoPagamento) setPaymentError(false);
                          }}
                          className={`py-1 text-[10px] font-extrabold rounded cursor-pointer transition-all ${
                            activeDraft.statusPagamento === 'Pendente'
                              ? 'bg-amber-500 text-stone-950 shadow-xs'
                              : 'text-stone-600 hover:text-stone-900 bg-white/60'
                          }`}
                        >
                          Pendente
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateActiveDraft((d) => ({ ...d, statusPagamento: 'Pago' }));
                            if (activeDraft.metodoPagamento) setPaymentError(false);
                          }}
                          className={`py-1 text-[10px] font-extrabold rounded cursor-pointer transition-all ${
                            activeDraft.statusPagamento === 'Pago'
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'text-stone-600 hover:text-stone-900 bg-white/60'
                          }`}
                        >
                          ✓ Pago
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Troco calculator if Dinheiro */}
                  {activeDraft.metodoPagamento === 'Dinheiro' && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg space-y-1.5">
                      <label className="block text-[10px] font-bold text-amber-900 uppercase tracking-wider">
                        Troco para Quanto? (R$)
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: 50.00"
                        value={activeDraft.trocoPara}
                        onChange={(e) =>
                          updateActiveDraft((d) => ({ ...d, trocoPara: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-amber-300 rounded-lg"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Draft Footer Total & Conclude */}
              <div className="p-3 border-t border-stone-200 bg-stone-50 shrink-0 space-y-2">
                {(() => {
                  const deliveryRadiusInfo =
                    activeDraft.tipoPedido === 'delivery'
                      ? getDeliveryRadiusInfo(
                          '',
                          activeDraft.endereco.rua || '',
                          activeDraft.endereco.numero || '',
                          activeDraft.endereco.bairro || '',
                          activeDraft.endereco.cidade || '',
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
                  const itensSubtotal = activeDraft.itens.reduce((acc, item) => {
                    const compSum = item.complementosSelecionados.reduce((s, c) => s + c.preco, 0);
                    const comboSubCompSum = (item.comboSubItens || []).reduce((subSum, sub) => {
                      const sc = (sub.complementosSelecionados || []).reduce((s, c) => s + c.preco, 0);
                      return subSum + sc * (sub.quantidade || 1);
                    }, 0);
                    return acc + (item.precoUnitario + compSum + comboSubCompSum) * item.quantidade;
                  }, 0);
                  const totalVal = itensSubtotal + deliveryFee;

                  return (
                    <>
                      {activeDraft.tipoPedido === 'delivery' && (
                        <div className="space-y-1 px-1 pb-1 border-b border-stone-200 text-xs text-stone-600">
                          <div className="flex justify-between">
                            <span>Subtotal produtos:</span>
                            <span>R$ {itensSubtotal.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between font-bold text-emerald-800">
                            <span>Taxa de Entrega ({deliveryRadiusInfo ? `${deliveryRadiusInfo.distanceKm} km` : 'Fixa'}):</span>
                            <span>R$ {deliveryFee.toFixed(2)}</span>
                          </div>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-xs font-extrabold text-stone-900 px-1 pt-1">
                        <span>TOTAL DO PEDIDO:</span>
                        <span className="text-base text-emerald-700 font-extrabold">
                          R$ {totalVal.toFixed(2)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={handleConcludeDraftOrder}
                        className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                      >
                        <CheckCircle2 size={18} />
                        <span>Concluir e Enviar Pedido</span>
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* RIGHT COLUMN: SLIGHTLY DARKER GRAY BACKGROUND - Interactive Cardápio */}
            <div className="flex-1 bg-[#F5F5F4] flex flex-col h-full overflow-hidden p-4 space-y-3">
              {/* Special Shift Active Banner / Menu Mode Selector */}
              {shiftStatus.mode === 'especial' ? (
                <div className="bg-amber-500/15 border border-amber-300/80 rounded-2xl p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">⭐</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <strong className="font-extrabold text-xs text-amber-950">Turno Especial</strong>
                        <span className="bg-amber-500 text-stone-950 px-2 py-0.5 rounded-md font-extrabold text-[10px] uppercase tracking-wider">
                          CARDÁPIO ESPECIAL
                        </span>
                      </div>
                      <span className="text-[11px] text-stone-600 font-medium block mt-0.5">
                        {pdvMenuMode === 'especial'
                          ? 'Exibindo produtos do Turno Especial'
                          : 'Exibindo Cardápio Completo da Loja'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPdvMenuMode(pdvMenuMode === 'especial' ? 'completo' : 'especial')}
                    className="px-3.5 py-1.5 bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                  >
                    {pdvMenuMode === 'especial' ? (
                      <>
                        <Store size={14} className="text-amber-400" />
                        <span>Alternar para Cardápio Completo</span>
                      </>
                    ) : (
                      <>
                        <span>⭐ Alternar para Cardápio Especial</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between bg-white px-3 py-2 border border-stone-200 rounded-xl shadow-2xs">
                  <span className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                    <Store size={14} className="text-amber-600" />
                    <span>Modo de Cardápio:</span>
                    <span className="text-stone-900 font-extrabold">
                      {pdvMenuMode === 'especial' ? '⭐ Cardápio Especial' : '📖 Cardápio Completo'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPdvMenuMode(pdvMenuMode === 'especial' ? 'completo' : 'especial')}
                    className="px-2.5 py-1 text-xs font-bold bg-amber-500/20 text-amber-900 hover:bg-amber-500 hover:text-stone-950 border border-amber-300 rounded-lg transition-all cursor-pointer"
                  >
                    {pdvMenuMode === 'especial' ? 'Alternar para Cardápio Completo' : 'Alternar para Cardápio Especial'}
                  </button>
                </div>
              )}

              {/* Search & Category Filter Header */}
              <div className="space-y-2 shrink-0">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold text-stone-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Store size={15} className="text-amber-600" />
                    Cardápio do Estabelecimento ({pdvMenuMode === 'especial' ? 'Especial' : 'Completo'})
                  </h3>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 bg-stone-200/80 p-0.5 rounded-xl">
                      <button
                        type="button"
                        onClick={() => handleSetPdvViewMode('grid')}
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                          pdvViewMode === 'grid' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        Grade
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetPdvViewMode('compact')}
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                          pdvViewMode === 'compact' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        Compacto
                      </button>
                    </div>
                  </div>
                </div>

                {/* Search Bar */}
                <div className="relative">
                  <Search size={15} className="absolute left-3 top-2.5 text-stone-400" />
                  <input
                    type="text"
                    placeholder="Buscar produto por nome..."
                    value={menuSearchTerm}
                    onChange={(e) => setMenuSearchTerm(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-2xs"
                  />
                </div>

                {/* Category Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  <button
                    type="button"
                    onClick={() => setMenuCategoryId('all')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                      menuCategoryId === 'all'
                        ? 'bg-amber-500 text-stone-950 shadow-2xs'
                        : 'bg-white text-stone-600 hover:bg-stone-200 border border-stone-200'
                    }`}
                  >
                    Todos ({pdvProducts.filter((p) => p.ativo).length})
                  </button>
                  {categories
                    .filter((c) => c.ativa)
                    .map((cat) => {
                      const catProdCount = pdvProducts.filter((p) => p.ativo && p.categoriaId === cat.id).length;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setMenuCategoryId(cat.id)}
                          className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                            menuCategoryId === cat.id
                              ? 'bg-amber-500 text-stone-950 shadow-2xs'
                              : 'bg-white text-stone-600 hover:bg-stone-200 border border-stone-200'
                          }`}
                        >
                          {cat.nome} ({catProdCount})
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Products Grid */}
              <div className="flex-1 overflow-y-auto pr-1 custom-scrollbar">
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
                      <div className="p-12 text-center text-stone-400 text-xs">
                        Nenhum produto encontrado no cardápio.
                      </div>
                    );
                  }

                  const catsToDisplay = menuCategoryId === 'all'
                    ? categories.filter((c) => c.ativa && activeProds.some((p) => p.categoriaId === c.id))
                    : categories.filter((c) => c.id === menuCategoryId);

                  const uncategorizedProds = activeProds.filter((p) => !categories.some((c) => c.id === p.categoriaId));

                  return (
                    <div className="space-y-6 pb-4">
                      {catsToDisplay.map((cat) => {
                        const catProds = activeProds.filter((p) => p.categoriaId === cat.id);
                        if (catProds.length === 0) return null;
                        return (
                          <div key={cat.id} className="space-y-2.5">
                            <div className="flex items-center gap-2 border-b border-stone-200 pb-1.5">
                              <h4 className="font-extrabold text-stone-800 text-xs uppercase tracking-wider">
                                {cat.nome}
                              </h4>
                              <span className="text-[10px] font-extrabold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-full border border-amber-200">
                                {catProds.length} {catProds.length === 1 ? 'item' : 'itens'}
                              </span>
                            </div>

                            <div className={pdvViewMode === 'compact' ? "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2" : "grid grid-cols-2 lg:grid-cols-3 gap-3"}>
                              {catProds.map((prod) => (
                                <div
                                  key={prod.id}
                                  onClick={() => handleOpenProductCustomization(prod)}
                                  className={`bg-white rounded-2xl border border-stone-200/90 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between group cursor-pointer hover:border-amber-400/80 ${
                                    pdvViewMode === 'compact' ? 'p-2.5 space-y-1' : 'p-3 space-y-2'
                                  }`}
                                >
                                  <div className="space-y-1.5">
                                    {pdvViewMode === 'grid' && (
                                      prod.imagem ? (
                                        <img
                                          src={prod.imagem}
                                          alt={prod.nome}
                                          className="w-full h-24 object-cover rounded-xl"
                                        />
                                      ) : (
                                        <div className="w-full h-20 bg-stone-100 rounded-xl flex items-center justify-center text-stone-300">
                                          <ShoppingBag size={24} />
                                        </div>
                                      )
                                    )}
                                    <div className="flex items-start justify-between gap-1">
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1 flex-wrap">
                                          <h4 className="font-extrabold text-stone-900 text-xs line-clamp-1">
                                            {prod.nome}
                                          </h4>
                                          {prod.isCombo && (
                                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-violet-100 text-violet-900 font-bold text-[9px] border border-violet-200">
                                              <Layers size={9} /> Combo
                                            </span>
                                          )}
                                        </div>
                                        {prod.codigoPdv && (
                                          <span className="inline-block px-1 py-0.2 rounded bg-stone-100 text-stone-500 font-mono text-[9px] font-bold border border-stone-200 mt-0.5">
                                            #{prod.codigoPdv}
                                          </span>
                                        )}
                                      </div>
                                      <span className="font-extrabold text-amber-600 text-xs shrink-0">
                                        {formatProductDisplayPrice(prod, ingredients, complementGroups, activeDraftChannel, products)}
                                      </span>
                                    </div>
                                    {pdvViewMode === 'grid' && prod.descricao && (
                                      <p className="text-[10px] text-stone-500 line-clamp-2">
                                        {prod.descricao}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}

                      {uncategorizedProds.length > 0 && (
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-2 border-b border-stone-200 pb-1.5">
                            <h4 className="font-extrabold text-stone-800 text-xs uppercase tracking-wider">
                              Outros / Sem Categoria
                            </h4>
                            <span className="text-[10px] font-extrabold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-full border border-amber-200">
                              {uncategorizedProds.length} {uncategorizedProds.length === 1 ? 'item' : 'itens'}
                            </span>
                          </div>

                          <div className={pdvViewMode === 'compact' ? "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2" : "grid grid-cols-2 lg:grid-cols-3 gap-3"}>
                            {uncategorizedProds.map((prod) => (
                              <div
                                key={prod.id}
                                onClick={() => handleOpenProductCustomization(prod)}
                                className={`bg-white rounded-2xl border border-stone-200/90 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between group cursor-pointer hover:border-amber-400/80 ${
                                  pdvViewMode === 'compact' ? 'p-2.5 space-y-1' : 'p-3 space-y-2'
                                }`}
                              >
                                <div className="space-y-1.5">
                                  {pdvViewMode === 'grid' && (
                                    prod.imagem ? (
                                      <img
                                        src={prod.imagem}
                                        alt={prod.nome}
                                        className="w-full h-24 object-cover rounded-xl"
                                      />
                                    ) : (
                                      <div className="w-full h-20 bg-stone-100 rounded-xl flex items-center justify-center text-stone-300">
                                        <ShoppingBag size={24} />
                                      </div>
                                    )
                                  )}
                                  <div className="flex items-start justify-between gap-1">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1 flex-wrap">
                                        <h4 className="font-extrabold text-stone-900 text-xs line-clamp-1">
                                          {prod.nome}
                                        </h4>
                                        {prod.isCombo && (
                                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-violet-100 text-violet-900 font-bold text-[9px] border border-violet-200">
                                            <Layers size={9} /> Combo
                                          </span>
                                        )}
                                      </div>
                                      {prod.codigoPdv && (
                                        <span className="inline-block px-1 py-0.2 rounded bg-stone-100 text-stone-500 font-mono text-[9px] font-bold border border-stone-200 mt-0.5">
                                          #{prod.codigoPdv}
                                        </span>
                                      )}
                                    </div>
                                    <span className="font-extrabold text-amber-600 text-xs shrink-0">
                                      {formatProductDisplayPrice(prod, ingredients, complementGroups, activeDraftChannel, products)}
                                    </span>
                                  </div>
                                  {pdvViewMode === 'grid' && prod.descricao && (
                                    <p className="text-[10px] text-stone-500 line-clamp-2">
                                      {prod.descricao}
                                    </p>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        ) : (
          /* REGULAR PDV TABS (NOVO / ATIVO / HISTORICO) */
          <>
          {(activeTab === 'novo' || activeTab === 'ativo' || activeTab === 'agendados') && (
          <div className="flex flex-1 h-full overflow-hidden">
            {/* Left Column: Order Cards List */}
            <div className="w-80 bg-white border-r border-stone-200 flex flex-col h-full shrink-0">
              {/* List Header */}
              <div className="p-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-50/80">
                <span className="text-xs font-bold text-stone-700 uppercase tracking-wider">
                  {activeTab === 'novo'
                    ? `Novos Pedidos (${newOrders.length})`
                    : activeTab === 'ativo'
                    ? `Pedidos Ativos (${sortedActiveOrders.length})`
                    : `Pedidos Agendados (${scheduledOrders.length})`}
                </span>
                <span className="text-[11px] text-stone-500 font-medium">Painel PDV</span>
              </div>

              {/* List Body */}
              <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {activeTab === 'novo' ? (
                  newOrders.length === 0 ? (
                    <div className="p-8 text-center text-stone-400 text-xs">
                      Nenhum novo pedido no momento.
                    </div>
                  ) : (
                    newOrders.map((ord) => {
                      const isSelected = selectedOrderId === ord.id;
                      const delay = getOrderDelayMinutes(ord, prepMinutes);
                      const unreadMessages = Math.max(
                        (ord.chatMessages || []).filter((m) => m.sender === 'cliente' && !m.read).length,
                        (ord.mensagensChat || []).filter((m) => m.remetente === 'cliente' && !m.lida).length
                      );
                      const hasPendingCancel =
                        ord.cancellationRequest?.status === 'pendente' ||
                        ord.solicitacaoCancelamento?.status === 'pendente';
                      const isPendingPix = ord.pagamentoPendente && (ord.metodoPagamento === 'PIX' || (ord.formaPagamentoDetalhe && ord.formaPagamentoDetalhe.toUpperCase().includes('PIX')));

                      return (
                        <div
                          key={ord.id}
                          onClick={() => handleSelectOrder(ord.id)}
                          className={`p-3.5 rounded-xl border transition-all cursor-pointer relative ${
                            isSelected
                              ? 'border-amber-500 bg-amber-50/60 shadow-sm ring-1 ring-amber-500'
                              : 'border-stone-200 bg-white hover:border-amber-300'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-base font-extrabold text-stone-900 flex items-center gap-1.5">
                              {ord.senha}
                              {ord.origem === 'ifood' && (
                                <span className="px-1.5 py-0.5 bg-[#EA1D2C] text-white text-[9px] font-black rounded-md flex items-center gap-0.5 shadow-2xs tracking-wider uppercase">
                                  iFood {ord.ifoodDisplayId ? `#${ord.ifoodDisplayId}` : ''}
                                </span>
                              )}
                              {isPendingPix && (
                                <span className="px-1.5 py-0.5 bg-amber-500 text-stone-950 text-[9px] font-black rounded-md animate-pulse uppercase">
                                  PIX Aguardando
                                </span>
                              )}
                            </span>
                            <div className="flex items-center gap-1">
                              {unreadMessages > 0 && (
                                <span className="px-1.5 py-0.5 text-[9px] font-black rounded bg-blue-600 text-white flex items-center gap-0.5 shadow-2xs animate-bounce" title={`${unreadMessages} nova(s) mensagem(ns) no chat`}>
                                  <MessageCircle size={10} /> {unreadMessages}
                                </span>
                              )}
                              {hasPendingCancel && (
                                <span className="px-1.5 py-0.5 text-[9px] font-black rounded bg-red-600 text-white uppercase flex items-center gap-0.5 shadow-2xs animate-pulse" title="Cliente solicitou cancelamento!">
                                  <AlertTriangle size={10} /> Cancelar?
                                </span>
                              )}
                              {delay > 0 && (
                                <span className="px-1.5 py-0.5 text-[9px] font-extrabold rounded bg-red-600 text-white uppercase flex items-center gap-1 shadow-2xs animate-pulse">
                                  <Clock size={9} /> +{delay} min
                                </span>
                              )}
                              <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-stone-100 text-stone-700 uppercase">
                                {ord.tipoPedido === 'delivery' ? '🛵 Delivery' : ord.tipoPedido === 'retirada' ? '🏪 Retirada' : '🍽️ Balcão'}
                              </span>
                            </div>
                          </div>

                          <div className="text-xs font-semibold text-stone-800 truncate mb-1">
                            {ord.cliente}
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-stone-500">
                            <div className="flex items-center gap-1.5 overflow-hidden">
                              <span className="shrink-0">{ord.itens.length} {ord.itens.length === 1 ? 'item' : 'itens'}</span>
                              {isOrderFullyPaid(ord) ? (
                                <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 text-[9px] font-extrabold rounded truncate max-w-[130px]" title={`Pago via ${ord.formaPagamentoDetalhe || ord.metodoPagamento}`}>
                                  ✓ PAGO: {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[9px] font-extrabold rounded truncate max-w-[130px]" title={`Pendente (${ord.formaPagamentoDetalhe || ord.metodoPagamento})`}>
                                  ⚠️ PGTO: {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                                </span>
                              )}
                              {ord.trocaFormaPagamento && !ord.trocaFormaPagamento.visualizado && (
                                <span className="px-1.5 py-0.5 bg-orange-500 text-white text-[8px] font-black rounded uppercase tracking-wider animate-pulse shrink-0" title="Cliente solicitou troca de pagamento">
                                  🔄 Troca
                                </span>
                              )}
                            </div>
                            <span className="font-bold text-stone-900 shrink-0">R$ {ord.total.toFixed(2)}</span>
                          </div>
                        </div>
                      );
                    })
                  )
                ) : activeTab === 'ativo' ? (
                  sortedActiveOrders.length === 0 ? (
                    <div className="p-8 text-center text-stone-400 text-xs">
                      Nenhum pedido ativo em preparo ou entrega.
                    </div>
                  ) : (
                    sortedActiveOrders.map((ord) => {
                      const isSelected = selectedOrderId === ord.id;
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
                          className={`p-3.5 rounded-xl border transition-all cursor-pointer relative ${
                            isSelected
                              ? 'border-[#D94B2B] bg-orange-50/60 shadow-sm ring-1 ring-[#D94B2B]'
                              : 'border-stone-200 bg-white hover:border-orange-300'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-base font-extrabold text-stone-900 flex items-center gap-1.5">
                              {ord.senha}
                              {ord.origem === 'ifood' && (
                                <span className="px-1.5 py-0.5 bg-[#EA1D2C] text-white text-[9px] font-black rounded-md flex items-center gap-0.5 shadow-2xs tracking-wider uppercase">
                                  iFood {ord.ifoodDisplayId ? `#${ord.ifoodDisplayId}` : ''}
                                </span>
                              )}
                            </span>
                            <div className="flex items-center gap-1">
                              {unreadMessages > 0 && (
                                <span className="px-1.5 py-0.5 text-[9px] font-black rounded bg-blue-600 text-white flex items-center gap-0.5 shadow-2xs animate-bounce" title={`${unreadMessages} nova(s) mensagem(ns) no chat`}>
                                  <MessageCircle size={10} /> {unreadMessages}
                                </span>
                              )}
                              {hasPendingCancel && (
                                <span className="px-1.5 py-0.5 text-[9px] font-black rounded bg-red-600 text-white uppercase flex items-center gap-0.5 shadow-2xs animate-pulse" title="Cliente solicitou cancelamento!">
                                  <AlertTriangle size={10} /> Cancelar?
                                </span>
                              )}
                              {delay > 0 && (
                                <span className="px-1.5 py-0.5 text-[9px] font-extrabold rounded bg-red-600 text-white uppercase flex items-center gap-1 shadow-2xs animate-pulse">
                                  <Clock size={9} /> +{delay} min
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 text-[10px] uppercase font-bold rounded ${category.badgeClass}`}
                              >
                                {category.badge}
                              </span>
                            </div>
                          </div>

                          <div className="text-xs font-semibold text-stone-800 truncate mb-1">
                            {ord.cliente}
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-stone-500">
                            <div className="flex items-center gap-1.5 overflow-hidden">
                              <span className="shrink-0">{ord.tipoPedido === 'delivery' ? '🛵 Delivery' : ord.tipoPedido === 'retirada' ? '🏪 Retirada' : '🍽️ Balcão'}</span>
                              {isOrderFullyPaid(ord) ? (
                                <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 text-[9px] font-extrabold rounded truncate max-w-[130px]" title={`Pago via ${ord.formaPagamentoDetalhe || ord.metodoPagamento}`}>
                                  ✓ PAGO: {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[9px] font-extrabold rounded truncate max-w-[130px]" title={`Pendente (${ord.formaPagamentoDetalhe || ord.metodoPagamento})`}>
                                  ⚠️ PGTO: {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                                </span>
                              )}
                              {ord.trocaFormaPagamento && !ord.trocaFormaPagamento.visualizado && (
                                <span className="px-1.5 py-0.5 bg-orange-500 text-white text-[8px] font-black rounded uppercase tracking-wider animate-pulse shrink-0" title="Cliente solicitou troca de pagamento">
                                  🔄 Troca
                                </span>
                              )}
                            </div>
                            <span className="font-bold text-stone-900 shrink-0">R$ {ord.total.toFixed(2)}</span>
                          </div>
                        </div>
                      );
                    })
                  )
                ) : (
                  scheduledOrders.length === 0 ? (
                    <div className="p-8 text-center text-stone-400 text-xs">
                      Nenhum pedido agendado no momento.
                    </div>
                  ) : (
                    scheduledOrders.map((ord) => {
                      const isSelected = selectedOrderId === ord.id;
                      const delay = getOrderDelayMinutes(ord, prepMinutes);
                      const isDueForPrep = isScheduledOrderDueForPrep(ord, prepMinutes);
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
                          className={`p-3.5 rounded-xl border transition-all cursor-pointer relative ${
                            isSelected
                              ? 'border-purple-500 bg-purple-50/60 shadow-sm ring-1 ring-purple-500'
                              : 'border-stone-200 bg-white hover:border-purple-300'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-base font-extrabold text-stone-900 flex items-center gap-1.5">
                              {ord.senha}
                              {ord.origem === 'ifood' && (
                                <span className="px-1.5 py-0.5 bg-[#EA1D2C] text-white text-[9px] font-black rounded-md flex items-center gap-0.5 shadow-2xs tracking-wider uppercase">
                                  iFood {ord.ifoodDisplayId ? `#${ord.ifoodDisplayId}` : ''}
                                </span>
                              )}
                            </span>
                            <div className="flex items-center gap-1">
                              {unreadMessages > 0 && (
                                <span className="px-1.5 py-0.5 text-[9px] font-black rounded bg-blue-600 text-white flex items-center gap-0.5 shadow-2xs animate-bounce" title={`${unreadMessages} nova(s) mensagem(ns) no chat`}>
                                  <MessageCircle size={10} /> {unreadMessages}
                                </span>
                              )}
                              {hasPendingCancel && (
                                <span className="px-1.5 py-0.5 text-[9px] font-black rounded bg-red-600 text-white uppercase flex items-center gap-0.5 shadow-2xs animate-pulse" title="Cliente solicitou cancelamento!">
                                  <AlertTriangle size={10} /> Cancelar?
                                </span>
                              )}
                              {delay > 0 && (
                                <span className="px-1.5 py-0.5 text-[9px] font-extrabold rounded bg-red-600 text-white uppercase flex items-center gap-1 shadow-2xs animate-pulse">
                                  <Clock size={9} /> +{delay} min
                                </span>
                              )}
                              {isDueForPrep ? (
                                <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-500 text-white uppercase flex items-center gap-1 shadow-2xs animate-pulse">
                                  ⏰ Preparar!
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-purple-100 text-purple-800 uppercase flex items-center gap-1 border border-purple-200">
                                  📅 Agendado
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="text-xs font-semibold text-stone-800 truncate mb-1">
                            {ord.cliente}
                          </div>

                          <div className={`p-1.5 rounded-lg text-[11px] font-bold mb-1.5 flex items-center gap-1 ${
                            isDueForPrep ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-purple-100/70 text-purple-900'
                          }`}>
                            <Calendar size={12} className={`shrink-0 ${isDueForPrep ? 'text-amber-700' : 'text-purple-700'}`} />
                            <span className="truncate">{ord.agendadoPara || 'Agendado'}</span>
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-stone-500">
                            <div className="flex items-center gap-1.5 overflow-hidden">
                              <span className="shrink-0">{ord.tipoPedido === 'delivery' ? '🛵 Delivery' : ord.tipoPedido === 'retirada' ? '🏪 Retirada' : '🍽️ Balcão'}</span>
                              {isOrderFullyPaid(ord) ? (
                                <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 text-[9px] font-extrabold rounded truncate max-w-[120px]" title={`Pago via ${ord.formaPagamentoDetalhe || ord.metodoPagamento}`}>
                                  ✓ PAGO
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[9px] font-extrabold rounded truncate max-w-[120px]" title={`Pendente (${ord.formaPagamentoDetalhe || ord.metodoPagamento})`}>
                                  ⚠️ PGTO
                                </span>
                              )}
                              {ord.trocaFormaPagamento && !ord.trocaFormaPagamento.visualizado && (
                                <span className="px-1.5 py-0.5 bg-orange-500 text-white text-[8px] font-black rounded uppercase tracking-wider animate-pulse shrink-0" title="Cliente solicitou troca de pagamento">
                                  🔄 Troca
                                </span>
                              )}
                            </div>
                            <span className="font-bold text-stone-900 shrink-0">R$ {ord.total.toFixed(2)}</span>
                          </div>
                        </div>
                      );
                    })
                  )
                )}
              </div>
            </div>

            {/* Right Column: Order Detail & Action Panel */}
            <div className="flex-1 flex flex-col h-full bg-[#F8F8F9] overflow-y-auto p-6">
              {selectedOrder ? (
                <div className="max-w-4xl w-full mx-auto space-y-6">
                  {/* Cancellation Request Alert Banner (User Request) */}
                  {selectedOrder.cancellationRequest && (
                    <div
                      className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md ${
                        selectedOrder.cancellationRequest.status === 'pendente'
                          ? 'bg-red-50 border-red-300 text-red-950 animate-pulse'
                          : selectedOrder.cancellationRequest.status === 'aprovado'
                          ? 'bg-stone-100 border-stone-300 text-stone-700'
                          : 'bg-amber-50 border-amber-300 text-amber-900'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle
                          size={20}
                          className={
                            selectedOrder.cancellationRequest.status === 'pendente'
                              ? 'text-red-600 shrink-0 mt-0.5'
                              : 'text-stone-500 shrink-0 mt-0.5'
                          }
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-sm">
                              {selectedOrder.cancellationRequest.status === 'pendente'
                                ? '🚨 Solicitação de Cancelamento do Cliente'
                                : selectedOrder.cancellationRequest.status === 'aprovado'
                                ? 'Cancelamento Aprovado'
                                : 'Cancelamento Recusado'}
                            </span>
                            <span className="text-[10px] uppercase font-bold px-1.5 py-0.2 rounded bg-white/80">
                              Status: {selectedOrder.cancellationRequest.status}
                            </span>
                          </div>
                          <p className="text-xs mt-1">
                            <strong>Motivo informado:</strong> "{selectedOrder.cancellationRequest.motivo}"
                          </p>
                          <span className="text-[10px] opacity-75">
                            Solicitado em: {selectedOrder.cancellationRequest.data}
                          </span>
                        </div>
                      </div>

                      {selectedOrder.cancellationRequest.status === 'pendente' && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => respondOrderCancellation(selectedOrder.id, false, 'Cancelamento recusado: pedido já em produção')}
                            className="px-3 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                          >
                            Recusar Cancelamento
                          </button>
                          <button
                            type="button"
                            onClick={() => respondOrderCancellation(selectedOrder.id, true, 'Cancelamento aprovado pelo PDV')}
                            className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-sm transition-colors cursor-pointer"
                          >
                            Aprovar Cancelamento
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenPdvChat(selectedOrder)}
                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl flex items-center gap-1 transition-colors cursor-pointer shadow-sm"
                          >
                            <MessageCircle size={14} />
                            <span>Abrir Chat</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Delay Alert Banner */}
                  {selectedOrder && getOrderDelayMinutes(selectedOrder, prepMinutes) > 0 && (
                    <div className="bg-red-600 text-white p-3.5 rounded-2xl flex items-center justify-between gap-3 shadow-md animate-pulse">
                      <div className="flex items-center gap-2.5 font-extrabold text-xs">
                        <Clock size={18} />
                        <span>MOSTRADOR DE ATRASO: Pedido atrasado em {getOrderDelayMinutes(selectedOrder, prepMinutes)} min (Tempo padrão de preparo: {prepMinutes} min)</span>
                      </div>
                      <span className="px-2 py-0.5 bg-white/20 rounded text-[10px] uppercase font-black tracking-wider">
                        ⚠️ Em Atraso
                      </span>
                    </div>
                  )}

                  {/* Scheduled Order Banner */}
                  {(selectedOrder.isAgendado || selectedOrder.agendadoPara) && (
                    <div className="bg-purple-100 border border-purple-300 p-3.5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-purple-950 font-semibold text-xs shadow-2xs">
                      <div className="flex items-center gap-2.5">
                        <span className="bg-purple-200/90 p-2 rounded-xl text-xl">📅</span>
                        <div>
                          <strong className="font-extrabold text-sm text-purple-950 block">Pedido Agendado</strong>
                          <span className="text-purple-900 font-medium text-xs">
                            Agendado para: <strong className="font-bold text-purple-950">{selectedOrder.agendadoPara || 'Horário definido'}</strong>
                          </span>
                        </div>
                      </div>
                      {selectedOrder.status !== 'Entregue' && selectedOrder.status !== 'Cancelado' && selectedOrder.status !== 'Preparando' && (
                        <button
                          onClick={() => handleAcceptOrder(selectedOrder.id)}
                          className="px-3.5 py-2 bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer shrink-0"
                        >
                          Mover para Produção / Preparo
                        </button>
                      )}
                    </div>
                  )}

                  {/* Top Header & Status Stepper (as shown in reference images) */}
                  <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs">
                    <div className="flex items-center justify-between mb-6">
                      <div className="flex items-center gap-3">
                        <span className="text-3xl font-extrabold text-stone-900 tracking-tight">
                          {selectedOrder.senha}
                        </span>
                        {selectedOrder.origem === 'ifood' && (
                          <span className="px-2.5 py-1 bg-[#EA1D2C] text-white text-xs font-black rounded-lg flex items-center gap-1 shadow-2xs tracking-wide uppercase">
                            iFood {selectedOrder.ifoodDisplayId ? `#${selectedOrder.ifoodDisplayId}` : ''}
                          </span>
                        )}
                        <span className="px-3 py-1 bg-stone-100 text-stone-800 text-xs font-bold rounded-full uppercase">
                          {selectedOrder.tipoPedido === 'delivery' ? '🛵 Entrega' : selectedOrder.tipoPedido === 'retirada' ? '🏪 Retirada Balcão' : '🍽️ Local'}
                        </span>
                        {isOrderFullyPaid(selectedOrder) ? (
                          <span className="px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-full flex items-center gap-1 border border-emerald-300">
                            <CheckCircle2 size={13} />
                            PEDIDO PAGO ({selectedOrder.formaPagamentoDetalhe || selectedOrder.metodoPagamento})
                          </span>
                        ) : (
                          <span className="px-3 py-1 bg-amber-100 text-amber-800 text-xs font-bold rounded-full flex items-center gap-1 border border-amber-300">
                            <AlertCircle size={13} />
                            Pendente Pagamento ({selectedOrder.formaPagamentoDetalhe || selectedOrder.metodoPagamento})
                          </span>
                        )}
                        {(selectedOrder.status === 'Saiu para Entrega' || selectedOrder.saiuParaEntrega) && (
                          <span className="px-3 py-1 bg-blue-100 text-blue-900 text-xs font-bold rounded-full flex items-center gap-1 border border-blue-300 animate-pulse">
                            <Bike size={14} />
                            SAIU PARA ENTREGA
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => printOrderReceipt(selectedOrder, settings, 'pedidos', true)}
                          className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors border border-stone-300 cursor-pointer shadow-2xs"
                          title="Imprimir Via Pedidos / Caixa"
                        >
                          <Printer size={16} />
                          <span>Imprimir Pedido</span>
                        </button>
                        <button
                          onClick={() => printOrderReceipt(selectedOrder, settings, 'cozinha', true)}
                          className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors border border-stone-300 cursor-pointer shadow-2xs"
                          title="Imprimir Via Cozinha"
                        >
                          <Printer size={16} />
                          <span>Imprimir Cozinha</span>
                        </button>
                      </div>
                    </div>

                    {/* Banner e Ações Exclusivas do iFood */}
                    {selectedOrder.origem === 'ifood' && (
                      <div className="mb-5 p-4 rounded-2xl bg-red-50/80 border border-red-200 text-stone-900 shadow-2xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start sm:items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-[#EA1D2C] text-white flex items-center justify-center font-black text-sm shrink-0 shadow-xs">
                              iF
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-sm text-stone-900">
                                  Integração Oficial iFood
                                </span>
                                <span className="px-2 py-0.5 bg-red-100 text-red-800 text-[11px] font-bold rounded-md border border-red-300">
                                  Pedido #{selectedOrder.ifoodDisplayId || selectedOrder.senha}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600 mt-0.5">
                                <span>Localizador do Entregador: <strong className="font-mono text-stone-950 font-bold bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">{selectedOrder.codigoLocalizador}</strong></span>
                                <span>•</span>
                                <span>Status no iFood: <strong className="text-red-700 font-bold uppercase">{selectedOrder.ifoodStatus || selectedOrder.status}</strong></span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-red-200 shrink-0">
                            {selectedOrder.status !== 'Preparando' && selectedOrder.status !== 'Pronto' && selectedOrder.status !== 'Saiu para Entrega' && selectedOrder.status !== 'Entregue' && selectedOrder.status !== 'Cancelado' && (
                              <button
                                type="button"
                                onClick={() => handleAcceptOrder(selectedOrder.id)}
                                className="px-3.5 py-2 bg-[#EA1D2C] hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                <CheckCircle2 size={15} />
                                <span>Confirmar no iFood</span>
                              </button>
                            )}
                            {(selectedOrder.status === 'Preparando' || selectedOrder.status === 'Pronto') && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await dispatchIfoodOrderAction(selectedOrder.id);
                                  markOutForDelivery(selectedOrder.id);
                                }}
                                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                              >
                                <Bike size={15} />
                                <span>Despachar no iFood</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Alerta de solicitação de troca de forma de pagamento pelo cliente */}
                    {selectedOrder.trocaFormaPagamento && (
                      <div className={`mb-5 p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                        !selectedOrder.trocaFormaPagamento.visualizado
                          ? 'bg-amber-50 border-amber-400 text-amber-950 shadow-xs ring-2 ring-amber-400/40'
                          : 'bg-stone-100 border-stone-300 text-stone-800'
                      }`}>
                        <div className="flex items-start gap-3">
                          <div className={`p-2 rounded-xl text-white shrink-0 mt-0.5 ${
                            !selectedOrder.trocaFormaPagamento.visualizado ? 'bg-amber-600 animate-bounce' : 'bg-stone-600'
                          }`}>
                            <RefreshCw size={18} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-sm text-stone-900">
                                🔄 O CLIENTE ALTEROU A FORMA DE PAGAMENTO
                              </span>
                              {!selectedOrder.trocaFormaPagamento.visualizado && (
                                <span className="bg-red-600 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded-full animate-pulse">
                                  Novo Aviso
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-stone-800 mt-1 space-y-0.5">
                              <p>
                                Solicitado pelo acompanhamento às <strong>{selectedOrder.trocaFormaPagamento.dataHora}</strong>.
                              </p>
                              <p className="font-semibold">
                                De: <span className="line-through text-stone-500">{selectedOrder.trocaFormaPagamento.formaAntiga}</span>
                                {' ➔ '}
                                Para: <strong className="text-stone-950 underline">{selectedOrder.trocaFormaPagamento.novaForma}</strong>
                                {selectedOrder.trocaFormaPagamento.novoTroco ? ` (Troco para R$ ${selectedOrder.trocaFormaPagamento.novoTroco})` : ''}
                              </p>
                              <p className="font-black text-amber-900 text-xs mt-1">
                                ⚠️ ATENÇÃO: PAGAMENTO PENDENTE DE RECEBIMENTO. Cobrar R$ {selectedOrder.total.toFixed(2).replace('.', ',')} na entrega ou balcão!
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              printOrderReceipt(selectedOrder, settings, 'pedidos', true);
                              if (!selectedOrder.trocaFormaPagamento?.visualizado) {
                                dismissTrocaFormaPagamento(selectedOrder.id);
                              }
                            }}
                            className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-amber-400 font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                            title="Reimprimir comanda do pedido com a nova forma de pagamento"
                          >
                            <Printer size={15} />
                            <span>Imprimir Novamente</span>
                          </button>
                          {!selectedOrder.trocaFormaPagamento.visualizado && (
                            <button
                              type="button"
                              onClick={() => dismissTrocaFormaPagamento(selectedOrder.id)}
                              className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                            >
                              Ciente (Sem Imprimir)
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Timeline Stepper */}
                    <div className="border-t border-stone-100 pt-5">
                      <div className="relative flex items-center justify-between max-w-2xl mx-auto px-4">
                        <div className="absolute left-8 right-8 top-1/2 -translate-y-1/2 h-1 bg-stone-200 -z-0" />
                        <div
                          className="absolute left-8 top-1/2 -translate-y-1/2 h-1 bg-amber-500 transition-all duration-300 -z-0"
                          style={{
                            width:
                              selectedOrder.status === 'Aguardando Pagamento' || selectedOrder.status === 'Pago'
                                ? '0%'
                                : selectedOrder.status === 'Preparando'
                                ? '33%'
                                : selectedOrder.status === 'Pronto' || selectedOrder.status === 'Saiu para Entrega'
                                ? '66%'
                                : '100%',
                          }}
                        />

                        {/* Step 1: Received */}
                        <div className="flex flex-col items-center z-10">
                          <div className="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center font-bold text-xs shadow-sm">
                            ✓
                          </div>
                          <span className="text-[11px] font-semibold text-stone-700 mt-1">Pedido recebido</span>
                          <span className="text-[10px] text-stone-400">{selectedOrder.dataCriacao}</span>
                        </div>

                        {/* Step 2: Preparing */}
                        <div className="flex flex-col items-center z-10">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shadow-sm ${
                              selectedOrder.status !== 'Aguardando Pagamento' && selectedOrder.status !== 'Pago'
                                ? 'bg-amber-500 text-white'
                                : 'bg-stone-200 text-stone-500'
                            }`}
                          >
                            2
                          </div>
                          <span className="text-[11px] font-semibold text-stone-700 mt-1">Em preparo</span>
                        </div>

                        {/* Step 3: Ready / Out */}
                        <div className="flex flex-col items-center z-10">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shadow-sm ${
                              selectedOrder.status === 'Pronto' ||
                              selectedOrder.status === 'Saiu para Entrega' ||
                              selectedOrder.status === 'Entregue'
                                ? 'bg-amber-500 text-white'
                                : 'bg-stone-200 text-stone-500'
                            }`}
                          >
                            3
                          </div>
                          <span className="text-[11px] font-semibold text-stone-700 mt-1">
                            {selectedOrder.status === 'Saiu para Entrega' || selectedOrder.saiuParaEntrega
                              ? 'Saiu para Entrega'
                              : selectedOrder.tipoPedido === 'retirada' || selectedOrder.tipoPedido === 'balcao' || selectedOrder.noPainel
                              ? 'Prontos TOTEM/RETIRADA'
                              : selectedOrder.prontoCozinha
                              ? 'Pronto Cozinha'
                              : 'Pronto'}
                          </span>
                        </div>

                        {/* Step 4: Finished */}
                        <div className="flex flex-col items-center z-10">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shadow-sm ${
                              selectedOrder.status === 'Entregue'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-stone-200 text-stone-500'
                            }`}
                          >
                            4
                          </div>
                          <span className="text-[11px] font-semibold text-stone-700 mt-1">Entregue / Concluído</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Customer & Delivery / Payment Box */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Customer Info */}
                    <div className="bg-white p-4 rounded-xl border border-stone-200 space-y-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                        <User size={14} />
                        <span>Dados do Cliente</span>
                      </div>
                      <div className="text-sm font-bold text-stone-900">{selectedOrder.cliente}</div>
                      {selectedOrder.whatsapp && (
                        <div className="text-xs text-stone-600 flex items-center gap-1.5">
                          <Phone size={13} className="text-emerald-600" />
                          <span>WhatsApp: {selectedOrder.whatsapp}</span>
                        </div>
                      )}
                    </div>

                    {/* Delivery / Payment Method */}
                    <div className="bg-white p-4 rounded-xl border border-stone-200 space-y-2.5">
                      <div className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Banknote size={14} />
                          <span>Pagamento & Entrega</span>
                        </div>
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-stone-100 text-stone-700">
                          {selectedOrder.tipoPedido === 'delivery' ? '🛵 Delivery' : selectedOrder.tipoPedido === 'retirada' ? '🏪 Retirada' : '🍽️ Balcão'}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-stone-500 font-semibold">Forma Escolhida:</span>
                          <span className="font-extrabold text-stone-900 bg-white px-2 py-0.5 rounded border border-stone-200">
                            {selectedOrder.formaPagamentoDetalhe || selectedOrder.metodoPagamento}
                          </span>
                        </div>

                        {!isOrderFullyPaid(selectedOrder) ? (
                          <div className="flex items-center justify-between pt-1 border-t border-stone-200/60">
                            <span className="text-[11px] font-extrabold text-amber-700 flex items-center gap-1">
                              <AlertCircle size={13} />
                              PGTO PENDENTE (A COBRAR)
                            </span>
                            {selectedOrder.status !== 'Entregue' && selectedOrder.status !== 'Cancelado' && (
                              <button
                                onClick={() => openCashierPaymentModal(selectedOrder, false)}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] rounded shadow-2xs transition-colors cursor-pointer flex items-center gap-1"
                                title="Marcar como pago no caixa"
                              >
                                <Banknote size={11} />
                                <span>Marcar como Pago</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center justify-between pt-1 border-t border-stone-200/60 text-emerald-800 font-extrabold text-[11px]">
                            <span className="flex items-center gap-1">
                              <CheckCircle2 size={13} className="text-emerald-600" />
                              PAGO VIA {selectedOrder.formaPagamentoDetalhe || selectedOrder.metodoPagamento}
                            </span>
                            <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded font-black uppercase">
                              ✓ CONFIRMADO
                            </span>
                          </div>
                        )}
                      </div>

                      {selectedOrder.enderecoEntrega && (
                        <div className="text-xs text-stone-600 flex items-start gap-1.5 pt-1">
                          <MapPin size={13} className="text-[#D94B2B] shrink-0 mt-0.5" />
                          <span>
                            {selectedOrder.enderecoEntrega.rua}, {selectedOrder.enderecoEntrega.numero} - {selectedOrder.enderecoEntrega.bairro}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Order Items List */}
                  <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
                    <div className="p-4 border-b border-stone-100 font-bold text-sm text-stone-800 flex justify-between">
                      <span>Itens do Pedido</span>
                      <span>Total: R$ {selectedOrder.total.toFixed(2)}</span>
                    </div>

                    <div className="divide-y divide-stone-100 p-4 space-y-3">
                      {selectedOrder.itens.map((item, idx) => {
                        const compUnit = getOrderItemComplementsUnitPrice(item);
                        const itemTotal = getOrderItemTotal(item);
                        const qty = Number(item.quantidade) || 1;
                        const baseUnit = Number(item.precoUnitario || 0);

                        return (
                          <div key={idx} className="pt-2.5 first:pt-0 space-y-1">
                            <div className="flex justify-between items-start font-bold text-sm text-stone-900">
                              <span className="flex items-center gap-1.5 flex-wrap">
                                <span>{qty}x {item.nomeProduto}</span>
                                {item.isCombo && (
                                  <span className="text-[10px] font-bold bg-violet-100 text-violet-900 px-1.5 py-0.2 rounded-full border border-violet-200 flex items-center gap-0.5">
                                    <Layers size={10} /> Combo
                                  </span>
                                )}
                              </span>
                              <span className="font-mono shrink-0 ml-2">
                                R$ {itemTotal.toFixed(2).replace('.', ',')}
                              </span>
                            </div>

                            {compUnit > 0 && (
                              <div className="flex justify-between text-xs text-stone-500 pl-3">
                                <span>Valor base ({qty}x R$ {baseUnit.toFixed(2).replace('.', ',')})</span>
                                <span className="font-mono">R$ {(baseUnit * qty).toFixed(2).replace('.', ',')}</span>
                              </div>
                            )}

                            {/* Combo Sub-Items */}
                            {item.isCombo && item.comboSubItens && item.comboSubItens.length > 0 && (
                              <div className="mt-1 ml-3 p-2 bg-violet-50/70 rounded-lg border border-violet-200/80 space-y-1 text-xs">
                                {item.comboSubItens.map((sub, sIdx) => (
                                  <div key={sIdx} className="text-stone-800">
                                    <strong>• {sub.quantidade}x {sub.nomeProduto}</strong>
                                    {sub.ingredientesRemovidos && sub.ingredientesRemovidos.length > 0 && (
                                      <span className="text-red-600 block pl-3">
                                        Sem: {sub.ingredientesRemovidos.join(', ')}
                                      </span>
                                    )}
                                    {sub.complementosSelecionados && sub.complementosSelecionados.length > 0 && (
                                      <div className="text-emerald-700 pl-3 space-y-0.5">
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

                            {/* Removed Ingredients */}
                            {item.ingredientesRemovidos && item.ingredientesRemovidos.length > 0 && (
                              <div className="text-xs text-red-600 mt-0.5 pl-3">
                                • Sem: {item.ingredientesRemovidos.join(', ')}
                              </div>
                            )}

                            {/* Complements */}
                            {item.complementosSelecionados && item.complementosSelecionados.length > 0 && (
                              <div className="text-xs text-stone-600 mt-0.5 pl-3 space-y-0.5">
                                {item.complementosSelecionados.map((comp, cIdx) => {
                                  const cp = Number(comp.preco || 0);
                                  const totalComp = cp * qty;
                                  return (
                                    <div key={cIdx} className="flex justify-between items-center">
                                      <span>
                                        + {comp.ingredienteNome}
                                        {qty > 1 && cp > 0 && (
                                          <span className="text-[11px] text-stone-400"> ({qty}x R$ {cp.toFixed(2).replace('.', ',')})</span>
                                        )}
                                        {comp.grupoNome && (
                                          <span className="text-[11px] text-stone-400"> ({comp.grupoNome})</span>
                                        )}
                                      </span>
                                      <span className="font-mono font-medium text-stone-700 shrink-0 ml-2">
                                        {cp > 0 ? `+ R$ ${totalComp.toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Item Note */}
                            {item.observacao && (
                              <div className="text-xs italic text-amber-700 bg-amber-50 p-1.5 rounded mt-1 pl-3">
                                Obs: {item.observacao}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Sacola / Complementos do Pedido */}
                      {selectedOrder.complementosPedido && selectedOrder.complementosPedido.length > 0 && (
                        <div className="pt-3 space-y-1">
                          <div className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                            🛍️ Complementos da Sacola / Final do Pedido
                          </div>
                          <div className="pl-2 space-y-0.5 text-xs text-stone-700">
                            {selectedOrder.complementosPedido.map((c, cIdx) => {
                              const q = Number(c.quantidade) || 1;
                              const p = Number(c.preco) || 0;
                              return (
                                <div key={cIdx} className="flex justify-between items-center">
                                  <span>
                                    + {q > 1 ? `${q}x ` : ''}{c.ingredienteNome || c.nome}
                                    {c.grupoNome && <span className="text-[11px] text-stone-400"> ({c.grupoNome})</span>}
                                  </span>
                                  <span className="font-mono font-medium text-stone-800">
                                    {p > 0 ? `R$ ${(p * q).toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Taxa de Entrega */}
                      {selectedOrder.enderecoEntrega && Number(selectedOrder.enderecoEntrega.taxaEntrega || 0) > 0 && (
                        <div className="pt-2.5 flex justify-between items-center text-xs font-semibold text-stone-700">
                          <span>🛵 Taxa de Entrega</span>
                          <span className="font-mono">
                            R$ {Number(selectedOrder.enderecoEntrega.taxaEntrega).toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Operator Action Bar */}
                  <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-md flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => printOrderReceipt(selectedOrder, settings, 'pedidos', true)}
                        className="px-4 py-2.5 bg-stone-800 hover:bg-stone-900 text-white font-bold rounded-xl text-xs flex items-center gap-2 transition-colors cursor-pointer shadow-sm"
                        title="Imprimir comprovante manualmente"
                      >
                        <Printer size={16} />
                        <span>Imprimir</span>
                      </button>

                      {/* Botão de Chat com o Cliente (User Request) */}
                      <button
                        onClick={() => handleOpenPdvChat(selectedOrder)}
                        className={`px-4 py-2.5 font-bold rounded-xl text-xs flex items-center gap-2 transition-colors cursor-pointer shadow-sm ${
                          (selectedOrder.chatMessages || []).filter((m) => m.sender === 'cliente' && !m.read).length > 0
                            ? 'bg-blue-600 hover:bg-blue-500 text-white animate-pulse'
                            : 'bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300'
                        }`}
                        title="Abrir canal de mensagens em tempo real com o cliente"
                      >
                        <MessageCircle size={16} className={
                          (selectedOrder.chatMessages || []).filter((m) => m.sender === 'cliente' && !m.read).length > 0
                            ? 'text-white'
                            : 'text-blue-600'
                        } />
                        <span>Chat com Cliente</span>
                        {(selectedOrder.chatMessages || []).filter((m) => m.sender === 'cliente' && !m.read).length > 0 && (
                          <span className="px-1.5 py-0.5 bg-white text-blue-700 text-[10px] font-black rounded-full">
                            {(selectedOrder.chatMessages || []).filter((m) => m.sender === 'cliente' && !m.read).length}
                          </span>
                        )}
                      </button>

                      <button
                        onClick={() => sendOrderToPanel(selectedOrder.id)}
                        className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs flex items-center gap-2 transition-colors cursor-pointer shadow-sm"
                      >
                        <Megaphone size={16} />
                        <span>Chamar no Painel TV</span>
                      </button>

                      {selectedOrder.tipoPedido === 'delivery' && (
                        !selectedOrder.saiuParaEntrega && selectedOrder.status !== 'Saiu para Entrega' ? (
                          <button
                            onClick={() => markOutForDelivery(selectedOrder.id)}
                            className="px-4 py-2.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl text-xs flex items-center gap-2 transition-colors cursor-pointer shadow-sm"
                          >
                            <Bike size={16} />
                            <span>Saiu para Entrega</span>
                          </button>
                        ) : (
                          <div className="px-3.5 py-2 bg-blue-50 text-blue-900 border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1.5">
                            <Bike size={16} className="text-blue-700" />
                            <span>Em Rota de Entrega</span>
                          </div>
                        )
                      )}

                      {!isOrderFullyPaid(selectedOrder) && selectedOrder.status !== 'Entregue' && selectedOrder.status !== 'Cancelado' && (
                        <button
                          onClick={() => openCashierPaymentModal(selectedOrder, false)}
                          className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs flex items-center gap-2 transition-colors cursor-pointer shadow-sm uppercase tracking-wider"
                          title="Marcar recebimento do pagamento no caixa"
                        >
                          <Banknote size={16} />
                          <span>Marcar como Pago</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {selectedOrder.status === 'Aguardando Pagamento' || selectedOrder.status === 'Pago' ? (
                        <>
                          <button
                            onClick={() => handleOpenRefuseModal(selectedOrder)}
                            className="px-4 py-2.5 bg-red-100 hover:bg-red-200 text-red-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                          >
                            Recusar / Cancelar
                          </button>
                          <button
                            onClick={() => handleAcceptOrder(selectedOrder.id)}
                            className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold rounded-xl text-xs transition-colors cursor-pointer shadow-md uppercase tracking-wider"
                          >
                            Aceitar Pedido
                          </button>
                        </>
                      ) : selectedOrder.status === 'Preparando' ? (
                        <>
                          <button
                            onClick={() => {
                              updateOrderStatus(selectedOrder.id, 'Pronto');
                              if (selectedOrder.tipoPedido === 'retirada' || selectedOrder.tipoPedido === 'balcao') {
                                sendOrderToPanel(selectedOrder.id);
                              }
                            }}
                            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold rounded-xl text-xs transition-colors cursor-pointer shadow-md uppercase tracking-wider flex items-center gap-2"
                          >
                            <CheckCircle2 size={16} />
                            <span>Marcar como Pronto</span>
                          </button>
                        </>
                      ) : selectedOrder.status === 'Pronto' || selectedOrder.status === 'Saiu para Entrega' ? (
                        !isOrderFullyPaid(selectedOrder) ? (
                          <button
                            onClick={() => openCashierPaymentModal(selectedOrder, true)}
                            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold rounded-xl text-xs transition-colors cursor-pointer shadow-md uppercase tracking-wider flex items-center gap-2"
                          >
                            <CheckCircle2 size={16} />
                            <span>Entregue (Confirmar Pagamento)</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => updateOrderStatus(selectedOrder.id, 'Entregue')}
                            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold rounded-xl text-xs transition-colors cursor-pointer shadow-md uppercase tracking-wider flex items-center gap-2"
                          >
                            <CheckCircle2 size={16} />
                            <span>Entregue (Pedido Pago)</span>
                          </button>
                        )
                      ) : (
                        <span className="px-4 py-2 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-xl flex items-center gap-1.5">
                          <CheckCircle2 size={16} />
                          <span>Pedido Concluído (Pago)</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-stone-400 space-y-2">
                  <ShoppingBag size={48} className="text-stone-300" />
                  <p className="text-sm">Selecione um pedido na lista ao lado para ver os detalhes.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: HISTÓRICO (Matching Image 3) */}
        {activeTab === 'historico' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-5 max-w-7xl w-full mx-auto">
            {/* Top Bar / Actions */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-bold text-stone-900">Histórico de Pedidos</h2>
                <button
                  onClick={() => setOnlyCurrentShift(!onlyCurrentShift)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                    onlyCurrentShift
                      ? 'bg-amber-100 border-amber-300 text-amber-900 shadow-2xs'
                      : 'bg-stone-100 border-stone-300 text-stone-700 hover:bg-stone-200'
                  }`}
                  title="Alternar entre ver somente pedidos do turno atual ou histórico completo"
                >
                  <Clock size={14} className={onlyCurrentShift ? 'text-amber-700' : 'text-stone-500'} />
                  <span>{onlyCurrentShift ? 'Apenas Turno Ativo' : 'Exibindo Todos os Pedidos'}</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={onBackToAdmin}
                  className="p-2 text-stone-500 hover:text-stone-900 transition-colors cursor-pointer"
                  title="Fechar"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Filters Bar */}
            <div className="bg-white p-4 rounded-2xl border border-stone-200 space-y-3 shadow-xs">
              {/* Search Bar */}
              <div className="relative">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  placeholder="ID, nº do pedido, 4 dígitos celular, nome do cliente"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-stone-100 border border-stone-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Filter Controls Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Status Filter */}
                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">Status do pedido</label>
                  <select
                    value={historyStatus}
                    onChange={(e) => setHistoryStatus(e.target.value)}
                    className="w-full bg-stone-100 border border-stone-200 rounded-xl p-2 text-xs font-medium focus:outline-none"
                  >
                    <option value="todos">Todos os pedidos</option>
                    <option value="concluido">Concluído</option>
                    <option value="cancelado">Cancelado</option>
                  </select>
                </div>

                {/* Method Filter */}
                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">Método de entrega</label>
                  <select
                    value={historyMethod}
                    onChange={(e) => setHistoryMethod(e.target.value)}
                    className="w-full bg-stone-100 border border-stone-200 rounded-xl p-2 text-xs font-medium focus:outline-none"
                  >
                    <option value="todos">Tudo</option>
                    <option value="delivery">Delivery</option>
                    <option value="retirada">Retirada</option>
                    <option value="balcao">Balcão</option>
                  </select>
                </div>

                {/* Clear Filter */}
                <div className="flex items-end">
                  <button
                    onClick={() => {
                      setHistorySearch('');
                      setHistoryStatus('todos');
                      setHistoryMethod('todos');
                    }}
                    className="w-full py-2 px-3 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={14} />
                    <span>Limpar Filtros</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Summary Banner Line */}
            <div className="bg-stone-100 p-3.5 rounded-xl border border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-stone-700">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-stone-900">
                  {onlyCurrentShift ? 'Total do Turno Ativo (PDV)' : 'Total de Todos os Pedidos'}
                </span>
                {onlyCurrentShift && settings.turno?.ativo && (
                  <span className="text-[11px] text-stone-600 bg-stone-200/80 px-2 py-0.5 rounded font-mono font-semibold">
                    Turno: {settings.turno.horarioInicio} - {settings.turno.horarioFim}
                  </span>
                )}
                <span className="text-[11px] text-amber-800 bg-amber-100/80 border border-amber-300 px-2 py-0.5 rounded-md font-semibold flex items-center gap-1">
                  💡 Clique em qualquer pedido para descolapsar o resumo
                </span>
              </div>
              <div className="flex items-center gap-6">
                <span>Pedidos <strong className="text-stone-900">{filteredHistory.length}</strong></span>
                <span>Vendas <strong className="text-emerald-700 text-sm font-bold">R$ {historyTotalRevenue.toFixed(2)}</strong></span>
              </div>
            </div>

            {/* Historical Orders Table */}
            <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 border-b border-stone-200 font-bold text-stone-600 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-3 w-10 text-center"></th>
                      <th className="py-3 px-4">Nº de retirada</th>
                      <th className="py-3 px-4">Horário do pedido</th>
                      <th className="py-3 px-4">Cliente</th>
                      <th className="py-3 px-4">Vendas</th>
                      <th className="py-3 px-4">Status do pedido</th>
                      <th className="py-3 px-4">Método</th>
                      <th className="py-3 px-4">Pagamento</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 font-medium text-stone-800">
                    {filteredHistory.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-8 text-stone-400">
                          Nenhum pedido encontrado no histórico.
                        </td>
                      </tr>
                    ) : (
                      filteredHistory.map((ord) => {
                        const isExpanded = expandedHistoryOrderIds.includes(ord.id);
                        const assignedDriver = ord.deliveryDriverId
                          ? (settings.deliveryDrivers || []).find((d) => d.id === ord.deliveryDriverId)
                          : null;
                        const subtotalItens = ord.itens.reduce(
                          (acc, it) => acc + getOrderItemTotal(it),
                          0
                        );

                        return (
                          <React.Fragment key={ord.id}>
                            <tr
                              onClick={() => toggleExpandHistoryOrder(ord.id)}
                              className={`transition-colors cursor-pointer select-none group ${
                                isExpanded
                                  ? 'bg-amber-50/70 border-l-4 border-l-amber-500 font-medium'
                                  : 'hover:bg-stone-50/90'
                              }`}
                              title={isExpanded ? 'Clique para recolher o resumo do pedido' : 'Clique para descolapsar o resumo do pedido'}
                            >
                              <td className="py-3.5 px-3 text-center">
                                <div
                                  className={`w-7 h-7 mx-auto rounded-lg flex items-center justify-center transition-all ${
                                    isExpanded
                                      ? 'bg-amber-500 text-stone-950 shadow-xs'
                                      : 'bg-stone-100 text-stone-400 group-hover:text-stone-700 group-hover:bg-stone-200'
                                  }`}
                                >
                                  {isExpanded ? (
                                    <ChevronUp size={15} className="transition-transform" />
                                  ) : (
                                    <ChevronDown size={15} className="transition-transform" />
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-extrabold text-stone-900">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span>{ord.senha}</span>
                                  {ord.tagComplemento && (
                                    <span className="px-1.5 py-0.2 bg-red-100 text-red-800 text-[9px] font-black rounded border border-red-300">
                                      [COMPLEMENTO]
                                    </span>
                                  )}
                                  {ord.origem === 'ifood' && (
                                    <span className="px-1.5 py-0.2 bg-[#EA1D2C] text-white text-[9px] font-black rounded uppercase">
                                      iFood
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-stone-600">{ord.dataCriacao}</td>
                              <td className="py-3.5 px-4 font-semibold text-stone-900">{ord.cliente}</td>
                              <td className="py-3.5 px-4 font-bold text-stone-900">R$ {ord.total.toFixed(2)}</td>
                              <td className="py-3.5 px-4">
                                <div className="flex flex-col gap-1">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase w-fit ${
                                      ord.status === 'Entregue'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-red-100 text-red-800'
                                    }`}
                                  >
                                    • {ord.status === 'Entregue' ? 'Concluído' : ord.status}
                                  </span>
                                  {ord.status === 'Cancelado' && ord.motivoCancelamento && (
                                    <span
                                      className="text-[11px] text-red-700 font-medium italic max-w-xs truncate"
                                      title={ord.motivoCancelamento}
                                    >
                                      Motivo: {ord.motivoCancelamento}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 uppercase text-[11px] text-stone-600">
                                {ord.tipoPedido === 'delivery' ? '🛵 Delivery' : ord.tipoPedido === 'retirada' ? '🏪 Retirada' : '🍽️ Balcão'}
                              </td>
                              <td className="py-3.5 px-4 text-stone-600">
                                {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                              </td>
                            </tr>

                            {/* Descolapsado / Resumo do Pedido Expandido */}
                            {isExpanded && (
                              <tr key={`${ord.id}-summary`} className="bg-stone-50/70 border-b-2 border-stone-200">
                                <td colSpan={8} className="p-3 sm:p-5">
                                  <div className="bg-white rounded-2xl border border-stone-200 shadow-sm p-4 sm:p-5 space-y-4 animate-in fade-in duration-150">
                                    {/* Resumo Header & Ações */}
                                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-100">
                                      <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-stone-900 text-white flex items-center justify-center font-black text-sm shadow-xs">
                                          {ord.senha.replace('#', '')}
                                        </div>
                                        <div>
                                          <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-base font-extrabold text-stone-900">
                                              Resumo do Pedido {ord.senha}
                                            </span>
                                            {ord.origem === 'ifood' && (
                                              <span className="px-2 py-0.5 bg-[#EA1D2C] text-white text-[10px] font-black rounded uppercase">
                                                iFood {ord.ifoodDisplayId ? `#${ord.ifoodDisplayId}` : ''}
                                              </span>
                                            )}
                                            <span className="px-2.5 py-0.5 bg-stone-100 text-stone-800 text-[10px] font-bold rounded-full uppercase">
                                              {ord.tipoPedido === 'delivery' ? '🛵 Entrega' : ord.tipoPedido === 'retirada' ? '🏪 Retirada Balcão' : '🍽️ Consumo Local'}
                                            </span>
                                            {ord.tagComplemento && (
                                              <span className="px-2 py-0.5 bg-red-100 text-red-800 text-[10px] font-black rounded border border-red-300">
                                                [COMPLEMENTO]
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-xs text-stone-500 mt-0.5 flex items-center gap-2 flex-wrap">
                                            <span>Realizado em: <strong className="text-stone-700">{ord.dataCriacao}</strong></span>
                                            {ord.dataAtualizacao && (
                                              <>
                                                <span>•</span>
                                                <span>Concluído/Atualizado: <strong className="text-stone-700">{ord.dataAtualizacao}</strong></span>
                                              </>
                                            )}
                                            {ord.codigoLocalizador && (
                                              <>
                                                <span>•</span>
                                                <span>Localizador: <strong className="font-mono text-stone-900 bg-amber-100 px-1.5 py-0.2 rounded border border-amber-300">{ord.codigoLocalizador}</strong></span>
                                              </>
                                            )}
                                          </div>
                                        </div>
                                      </div>

                                      {/* Quick Actions */}
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            printOrderReceipt(ord, settings, 'pedidos', true);
                                          }}
                                          className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors border border-stone-300 cursor-pointer shadow-2xs"
                                          title="Reimprimir Via do Caixa / Pedido"
                                        >
                                          <Printer size={14} />
                                          <span>Imprimir Pedido</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            printOrderReceipt(ord, settings, 'cozinha', true);
                                          }}
                                          className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors border border-stone-300 cursor-pointer shadow-2xs"
                                          title="Reimprimir Via da Cozinha"
                                        >
                                          <Printer size={14} />
                                          <span>Imprimir Cozinha</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleOpenPdvChat(ord);
                                          }}
                                          className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors border border-blue-200 cursor-pointer shadow-2xs"
                                          title="Ver histórico de mensagens e chat com o cliente"
                                        >
                                          <MessageCircle size={14} />
                                          <span>Chat / Mensagens</span>
                                          {(ord.chatMessages || []).length > 0 && (
                                            <span className="px-1.5 py-0.2 bg-blue-600 text-white text-[10px] font-bold rounded-full">
                                              {(ord.chatMessages || []).length}
                                            </span>
                                          )}
                                        </button>
                                      </div>
                                    </div>

                                    {/* 3 Info Columns: Cliente, Entrega/Local, Pagamento */}
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                                      {/* Coluna 1: Dados do Cliente */}
                                      <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5 text-xs">
                                        <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                                          <User size={13} />
                                          <span>Cliente & Contato</span>
                                        </div>
                                        <div className="font-extrabold text-stone-900 text-sm">{ord.cliente}</div>
                                        {ord.whatsapp && (
                                          <div className="text-stone-600 flex items-center gap-1.5">
                                            <Phone size={12} className="text-emerald-600 shrink-0" />
                                            <span>WhatsApp: <strong>{ord.whatsapp}</strong></span>
                                          </div>
                                        )}
                                        {ord.origem && (
                                          <div className="text-stone-500 text-[11px]">
                                            Canal de Origem: <span className="font-semibold uppercase text-stone-700">{ord.origem}</span>
                                          </div>
                                        )}
                                      </div>

                                      {/* Coluna 2: Modalidade & Endereço */}
                                      <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5 text-xs">
                                        <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center justify-between">
                                          <div className="flex items-center gap-1.5">
                                            <MapPin size={13} />
                                            <span>Modalidade de Entrega</span>
                                          </div>
                                          <span className="text-[10px] font-extrabold px-1.5 py-0.2 rounded bg-stone-200 text-stone-800">
                                            {ord.tipoPedido === 'delivery' ? '🛵 Delivery' : ord.tipoPedido === 'retirada' ? '🏪 Retirada' : '🍽️ Balcão'}
                                          </span>
                                        </div>

                                        {ord.tipoPedido === 'delivery' && ord.enderecoEntrega ? (
                                          <div className="text-stone-700 text-[11px] space-y-0.5 leading-snug">
                                            <p className="font-semibold text-stone-900">
                                              {ord.enderecoEntrega.rua}, {ord.enderecoEntrega.numero}
                                              {ord.enderecoEntrega.complemento ? ` (${ord.enderecoEntrega.complemento})` : ''}
                                            </p>
                                            <p className="text-stone-600">Bairro: {ord.enderecoEntrega.bairro}</p>
                                            {ord.enderecoEntrega.referencia && (
                                              <p className="italic text-stone-500">Ref: {ord.enderecoEntrega.referencia}</p>
                                            )}
                                            {assignedDriver && (
                                              <div className="mt-1.5 pt-1.5 border-t border-stone-200 flex items-center gap-1.5 text-stone-800 font-semibold">
                                                <Bike size={13} className="text-blue-600" />
                                                <span>Entregador: <strong>{assignedDriver.nome}</strong></span>
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          <div className="text-stone-600 text-[11px] space-y-1">
                                            <p className="font-semibold text-stone-800">Retirada no estabelecimento</p>
                                            <p className="text-stone-500 text-[11px]">Balcão / balcão rápido sem necessidade de frete.</p>
                                          </div>
                                        )}
                                      </div>

                                      {/* Coluna 3: Pagamento & Status Financeiro */}
                                      <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5 text-xs">
                                        <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 flex items-center justify-between">
                                          <div className="flex items-center gap-1.5">
                                            <Banknote size={13} />
                                            <span>Pagamento & Cobrança</span>
                                          </div>
                                          <span
                                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                              ord.status === 'Entregue'
                                                ? 'bg-emerald-100 text-emerald-800'
                                                : 'bg-red-100 text-red-800'
                                            }`}
                                          >
                                            {ord.status === 'Entregue' ? 'Concluído' : ord.status}
                                          </span>
                                        </div>

                                        <div className="flex items-center justify-between">
                                          <span className="text-stone-500 font-medium">Forma:</span>
                                          <span className="font-extrabold text-stone-900 bg-white px-2 py-0.5 rounded border border-stone-200">
                                            {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                                          </span>
                                        </div>

                                        {ord.trocoPara && (
                                          <div className="flex items-center justify-between text-stone-600">
                                            <span>Troco para:</span>
                                            <span className="font-bold text-stone-900">R$ {ord.trocoPara}</span>
                                          </div>
                                        )}

                                        <div className="pt-1 border-t border-stone-200 flex items-center justify-between text-[11px]">
                                          <span className="text-stone-500">Situação:</span>
                                          <span className={`font-bold flex items-center gap-1 ${
                                            isOrderFullyPaid(ord) ? 'text-emerald-700' : 'text-amber-700'
                                          }`}>
                                            {isOrderFullyPaid(ord) ? (
                                              <>
                                                <CheckCircle2 size={12} className="text-emerald-600" />
                                                <span>Pago / Confirmado</span>
                                              </>
                                            ) : (
                                              <>
                                                <AlertCircle size={12} className="text-amber-600" />
                                                <span>Aguardando Pagamento</span>
                                              </>
                                            )}
                                          </span>
                                        </div>

                                        {ord.status === 'Cancelado' && ord.motivoCancelamento && (
                                          <div className="text-[11px] text-red-800 bg-red-100/80 p-1.5 rounded border border-red-300 font-medium">
                                            <strong>Motivo Cancelamento:</strong> {ord.motivoCancelamento}
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    {/* Itens do Pedido no Resumo */}
                                    <div className="rounded-xl border border-stone-200 overflow-hidden">
                                      <div className="bg-stone-50 px-4 py-2.5 border-b border-stone-200 font-bold text-xs text-stone-700 flex items-center justify-between">
                                        <span className="flex items-center gap-1.5">
                                          <FileText size={14} className="text-stone-500" />
                                          <span>Itens do Pedido ({ord.itens.length})</span>
                                        </span>
                                        <span>Valor</span>
                                      </div>

                                      <div className="divide-y divide-stone-100 p-3 sm:p-4 space-y-2.5">
                                        {ord.itens.map((item, idx) => {
                                          const compUnit = getOrderItemComplementsUnitPrice(item);
                                          const itemTotal = getOrderItemTotal(item);
                                          const qty = Number(item.quantidade) || 1;
                                          const baseUnit = Number(item.precoUnitario || 0);

                                          return (
                                            <div key={idx} className="pt-2 first:pt-0 space-y-0.5">
                                              <div className="flex justify-between items-start font-bold text-xs text-stone-900">
                                                <span className="flex items-center gap-1.5 flex-wrap">
                                                  <span>{qty}x {item.nomeProduto}</span>
                                                  {item.isCombo && (
                                                    <span className="text-[9px] font-bold bg-violet-100 text-violet-900 px-1.5 py-0.2 rounded-full border border-violet-200 flex items-center gap-0.5">
                                                      <Layers size={9} /> Combo
                                                    </span>
                                                  )}
                                                </span>
                                                <span className="font-mono text-stone-900 shrink-0 ml-2">
                                                  R$ {itemTotal.toFixed(2).replace('.', ',')}
                                                </span>
                                              </div>

                                              {compUnit > 0 && (
                                                <div className="flex justify-between text-[11px] text-stone-500 pl-3">
                                                  <span>Valor base ({qty}x R$ {baseUnit.toFixed(2).replace('.', ',')})</span>
                                                  <span className="font-mono">R$ {(baseUnit * qty).toFixed(2).replace('.', ',')}</span>
                                                </div>
                                              )}

                                              {/* Combo Sub-Items */}
                                              {item.isCombo && item.comboSubItens && item.comboSubItens.length > 0 && (
                                                <div className="mt-1 ml-3 p-2 bg-violet-50/70 rounded-lg border border-violet-200/80 space-y-1 text-[11px]">
                                                  {item.comboSubItens.map((sub, sIdx) => (
                                                    <div key={sIdx} className="text-stone-800">
                                                      <strong>• {sub.quantidade}x {sub.nomeProduto}</strong>
                                                      {sub.ingredientesRemovidos && sub.ingredientesRemovidos.length > 0 && (
                                                        <span className="text-red-600 block pl-3">
                                                          Sem: {sub.ingredientesRemovidos.join(', ')}
                                                        </span>
                                                      )}
                                                      {sub.complementosSelecionados && sub.complementosSelecionados.length > 0 && (
                                                        <div className="text-emerald-700 pl-3 space-y-0.5">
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

                                              {/* Removed Ingredients */}
                                              {item.ingredientesRemovidos && item.ingredientesRemovidos.length > 0 && (
                                                <div className="text-[11px] text-red-600 mt-0.5 pl-3">
                                                  • Sem: {item.ingredientesRemovidos.join(', ')}
                                                </div>
                                              )}

                                              {/* Selected Complements */}
                                              {item.complementosSelecionados && item.complementosSelecionados.length > 0 && (
                                                <div className="text-[11px] text-stone-600 mt-0.5 pl-3 space-y-0.5">
                                                  {item.complementosSelecionados.map((comp, cIdx) => {
                                                    const cp = Number(comp.preco || 0);
                                                    const totalComp = cp * qty;
                                                    return (
                                                      <div key={cIdx} className="flex justify-between items-center">
                                                        <span>
                                                          + {comp.ingredienteNome}
                                                          {comp.grupoNome && (
                                                            <span className="text-[10px] text-stone-400"> ({comp.grupoNome})</span>
                                                          )}
                                                        </span>
                                                        <span className="font-mono text-stone-700 shrink-0 ml-2">
                                                          {cp > 0 ? `+ R$ ${totalComp.toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
                                                        </span>
                                                      </div>
                                                    );
                                                  })}
                                                </div>
                                              )}

                                              {/* Item Observation */}
                                              {item.observacao && (
                                                <div className="text-[11px] italic text-amber-800 bg-amber-50 p-1.5 rounded mt-1 pl-3 border border-amber-200/60">
                                                  Obs: {item.observacao}
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })}

                                        {/* Sacola / Complementos de Pedido */}
                                        {ord.complementosPedido && ord.complementosPedido.length > 0 && (
                                          <div className="pt-2">
                                            <div className="text-[11px] font-bold text-amber-900 mb-1 flex items-center gap-1">
                                              <span>🛍️ Itens Adicionais de Sacola:</span>
                                            </div>
                                            <div className="pl-3 space-y-0.5 text-[11px] text-stone-600">
                                              {ord.complementosPedido.map((c, cIdx) => {
                                                const qty = Number(c.quantidade) || 1;
                                                const price = Number(c.preco) || 0;
                                                const total = price * qty;
                                                return (
                                                  <div key={cIdx} className="flex justify-between items-center">
                                                    <span>
                                                      + {qty > 1 ? `${qty}x ` : ''}{c.ingredienteNome || c.nome || 'Complemento'}
                                                      {c.grupoNome && <span className="text-[10px] text-stone-400 font-normal"> ({c.grupoNome})</span>}
                                                    </span>
                                                    <span className="font-mono text-stone-700">
                                                      {price > 0 ? `R$ ${total.toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
                                                    </span>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    {/* Informações de Complemento de Rota se houver */}
                                    {ord.complementoInfo && (
                                      <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900 space-y-1">
                                        <div className="font-extrabold flex items-center gap-1.5">
                                          <span>🔁 Reabertura para Complemento de Entrega</span>
                                        </div>
                                        <p><strong>Motivo:</strong> {ord.complementoInfo.motivo}</p>
                                        {ord.complementoInfo.relato && (
                                          <p><strong>Relato:</strong> {ord.complementoInfo.relato}</p>
                                        )}
                                        {ord.complementoInfo.entregadorAnteriorNome && (
                                          <p><strong>Entregador Anterior:</strong> {ord.complementoInfo.entregadorAnteriorNome}</p>
                                        )}
                                      </div>
                                    )}

                                    {/* Resumo Financeiro / Fechamento */}
                                    <div className="bg-stone-50 p-3.5 rounded-xl border border-stone-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                                      <div className="space-y-0.5 text-stone-600">
                                        <div>
                                          Subtotal dos itens: <strong className="text-stone-800">R$ {subtotalItens.toFixed(2)}</strong>
                                        </div>
                                        {ord.enderecoEntrega && ord.enderecoEntrega.taxaEntrega > 0 && (
                                          <div>
                                            Taxa de entrega: <strong className="text-stone-800">R$ {ord.enderecoEntrega.taxaEntrega.toFixed(2)}</strong>
                                          </div>
                                        )}
                                      </div>

                                      <div className="sm:text-right w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-200">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                                          Total do Pedido
                                        </div>
                                        <div className="text-2xl font-black text-emerald-700 font-mono">
                                          R$ {ord.total.toFixed(2)}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
        </>
        )}

        {/* PROMINENT PAYMENT CHANGE ALERT MODAL WITH REPRINT PROMPT (User Request) */}
        {pendingPaymentChangeOrders.length > 0 && (() => {
          const trocaOrder = pendingPaymentChangeOrders[0];
          const info = trocaOrder.trocaFormaPagamento!;

          return (
            <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
              <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border-4 border-amber-500 overflow-hidden animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="bg-amber-500 text-stone-950 p-5 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-stone-950 text-amber-400 flex items-center justify-center shadow-md shrink-0">
                      <RefreshCw size={24} className="animate-spin" />
                    </div>
                    <div>
                      <span className="inline-block px-2 py-0.5 bg-red-600 text-white text-[10px] font-black uppercase rounded-full tracking-wider mb-0.5">
                        Alerta de Troca de Pagamento
                      </span>
                      <h2 className="text-xl font-black tracking-tight text-stone-950 leading-tight">
                        Pedido {trocaOrder.senha} • {trocaOrder.cliente}
                      </h2>
                    </div>
                  </div>
                  {pendingPaymentChangeOrders.length > 1 && (
                    <span className="px-2.5 py-1 bg-stone-950 text-amber-400 text-xs font-black rounded-full">
                      1 de {pendingPaymentChangeOrders.length}
                    </span>
                  )}
                </div>

                {/* Body */}
                <div className="p-6 space-y-4">
                  <p className="text-xs font-semibold text-stone-600">
                    O cliente solicitou a troca da forma de pagamento através da página de acompanhamento às <strong>{info.dataHora}</strong>:
                  </p>

                  <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs border-b border-amber-200 pb-2">
                      <span className="text-stone-500 font-bold uppercase">Forma Anterior:</span>
                      <span className="font-bold text-stone-500 line-through">{info.formaAntiga}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-amber-950 font-extrabold uppercase">Nova Forma:</span>
                      <span className="font-black text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-300">
                        {info.novaForma}
                      </span>
                    </div>
                    {info.novoTroco && (
                      <div className="flex items-center justify-between text-xs pt-1 border-t border-amber-200/70">
                        <span className="text-amber-900 font-bold">Troco Solicitado:</span>
                        <span className="font-black text-amber-950">Troco para R$ {info.novoTroco}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-amber-200">
                      <span className="text-stone-700 font-bold">Valor Total a Cobrar:</span>
                      <span className="text-base font-black text-stone-950">
                        R$ {trocaOrder.total.toFixed(2).replace('.', ',')}
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 bg-stone-100 rounded-2xl border border-stone-200 text-center space-y-1">
                    <p className="text-sm font-extrabold text-stone-900 flex items-center justify-center gap-1.5">
                      <Printer size={16} className="text-[#D94B2B]" />
                      <span>É necessário realizar a impressão novamente?</span>
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Imprima a via atualizada para que o entregador ou caixa veja a nova forma de pagamento.
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        printOrderReceipt(trocaOrder, settings, 'pedidos', true);
                        dismissTrocaFormaPagamento(trocaOrder.id);
                        navigateToOrderInPdv(trocaOrder, false);
                      }}
                      className="py-3 px-4 bg-stone-950 hover:bg-stone-800 text-amber-400 font-extrabold rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer active:scale-98"
                    >
                      <Printer size={16} />
                      <span>Sim, Imprimir Novamente</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        dismissTrocaFormaPagamento(trocaOrder.id);
                        navigateToOrderInPdv(trocaOrder, false);
                      }}
                      className="py-3 px-4 bg-amber-500 hover:bg-amber-600 text-stone-950 font-extrabold rounded-xl text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer active:scale-98"
                    >
                      <Check size={16} />
                      <span>Não, Apenas Ciente</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* PROMINENT NEW ORDER POPUP MODAL (Yellow for Regular, Purple for Scheduled) */}
        {newOrderPopup && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
            {newOrderPopup.isAgendado || newOrderPopup.agendadoPara ? (
              /* SCHEDULED ORDER POPUP MODAL (Purple Theme matching image 2) */
              <div className="bg-purple-600 text-white p-8 rounded-3xl max-w-md w-full shadow-2xl relative text-center border-4 border-purple-400">
                <button
                  onClick={() => setNewOrderPopup(null)}
                  className="absolute right-5 top-5 font-bold text-white hover:opacity-75 transition-opacity text-lg cursor-pointer"
                >
                  ✕
                </button>

                <div className="w-16 h-16 bg-white text-purple-950 font-black rounded-full flex items-center justify-center mx-auto mb-4 text-3xl shadow-md">
                  {newOrderPopup.senha.replace('#', '')}
                </div>

                <h2 className="text-2xl font-extrabold tracking-tight mb-1">Novo pedido agendado!</h2>
                <p className="text-xs font-semibold text-purple-100 mb-2">
                  Cliente: {newOrderPopup.cliente} • R$ {newOrderPopup.total.toFixed(2)}
                </p>

                <div className="my-3 px-3 py-1.5 bg-purple-800/80 rounded-xl text-xs font-bold text-purple-100 inline-flex items-center gap-1.5 border border-purple-400/50 shadow-2xs">
                  <Calendar size={14} className="text-purple-200" />
                  <span>Agendado para: <strong>{newOrderPopup.agendadoPara || 'Horário definido'}</strong></span>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-4">
                  <button
                    onClick={() => handleAcceptOrder(newOrderPopup.id)}
                    className="py-3 px-2 bg-stone-950 hover:bg-stone-900 text-purple-300 font-extrabold rounded-xl text-xs sm:text-sm transition-transform active:scale-95 cursor-pointer shadow-lg"
                  >
                    Aceitar
                  </button>
                  <button
                    onClick={() => {
                      handleOpenRefuseModal(newOrderPopup);
                      setNewOrderPopup(null);
                    }}
                    className="py-3 px-2 bg-red-600 hover:bg-red-700 text-white font-extrabold rounded-xl text-xs sm:text-sm transition-transform active:scale-95 cursor-pointer shadow-md"
                  >
                    Recusar
                  </button>
                  <button
                    onClick={() => {
                      setSelectedOrderId(newOrderPopup.id);
                      setActiveTab('novo');
                      setNewOrderPopup(null);
                    }}
                    className="py-3 px-2 bg-white hover:bg-purple-50 text-purple-950 font-extrabold rounded-xl text-xs sm:text-sm transition-transform active:scale-95 cursor-pointer shadow-md"
                  >
                    Detalhes
                  </button>
                </div>
              </div>
            ) : (
              /* REGULAR NEW ORDER POPUP MODAL (Yellow Theme matching image 1) */
              <div className="bg-amber-400 text-stone-950 p-8 rounded-3xl max-w-md w-full shadow-2xl relative text-center border-4 border-amber-300">
                <button
                  onClick={() => setNewOrderPopup(null)}
                  className="absolute right-5 top-5 font-bold text-stone-950 hover:opacity-75 transition-opacity text-lg cursor-pointer"
                >
                  ✕
                </button>

                <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4 text-3xl font-extrabold shadow-md">
                  {newOrderPopup.senha.replace('#', '')}
                </div>

                <h2 className="text-2xl font-extrabold tracking-tight mb-2">Novo pedido</h2>
                <p className="text-xs font-semibold text-stone-800 mb-6">
                  Cliente: {newOrderPopup.cliente} • R$ {newOrderPopup.total.toFixed(2)}
                </p>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => handleAcceptOrder(newOrderPopup.id)}
                    className="py-3 px-2 bg-stone-950 hover:bg-stone-800 text-amber-400 font-extrabold rounded-xl text-xs sm:text-sm transition-transform active:scale-95 cursor-pointer shadow-lg"
                  >
                    Aceitar
                  </button>
                  <button
                    onClick={() => {
                      handleOpenRefuseModal(newOrderPopup);
                      setNewOrderPopup(null);
                    }}
                    className="py-3 px-2 bg-red-600 hover:bg-red-700 text-white font-extrabold rounded-xl text-xs sm:text-sm transition-transform active:scale-95 cursor-pointer shadow-md"
                  >
                    Recusar
                  </button>
                  <button
                    onClick={() => {
                      setSelectedOrderId(newOrderPopup.id);
                      setActiveTab('novo');
                      setNewOrderPopup(null);
                    }}
                    className="py-3 px-2 bg-white hover:bg-stone-100 text-stone-950 font-extrabold rounded-xl text-xs sm:text-sm transition-transform active:scale-95 cursor-pointer shadow-md"
                  >
                    Detalhes
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* REFUSAL / CANCELLATION REASON MODAL */}
        {refuseModalOrder && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 relative space-y-4">
              <button
                onClick={() => setRefuseModalOrder(null)}
                className="absolute top-4 right-4 text-stone-400 hover:text-stone-700 p-1 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="flex items-center gap-3 border-b border-stone-100 pb-3">
                <div className="w-10 h-10 rounded-full bg-red-100 text-red-700 flex items-center justify-center font-bold shrink-0">
                  <AlertCircle size={20} />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-stone-900">
                    Recusar Pedido {refuseModalOrder.senha}
                  </h3>
                  <p className="text-xs text-stone-500 font-medium">
                    Cliente: <strong className="text-stone-800">{refuseModalOrder.cliente}</strong>
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-stone-700">
                  Motivo da recusa <span className="text-stone-400 font-normal">(até 100 caracteres)</span>:
                </label>

                {/* Quick Suggestion Chips */}
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {[
                    'Ingredientes esgotados',
                    'Fora da área de entrega',
                    'Estabelecimento fechado',
                    'Loja sobrecarregada',
                    'Pedido duplicado',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setRefuseReason(chip.slice(0, 100))}
                      className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-semibold rounded-lg transition-colors border border-stone-200 cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <textarea
                    rows={3}
                    maxLength={100}
                    value={refuseReason}
                    onChange={(e) => setRefuseReason(e.target.value.slice(0, 100))}
                    placeholder="Digite brevemente o motivo da recusa..."
                    className="w-full bg-stone-50 border border-stone-300 rounded-xl p-3 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-red-500 resize-none font-medium"
                  />
                  <div className="text-[10px] text-stone-400 font-semibold text-right mt-0.5">
                    {refuseReason.length}/100
                  </div>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRefuseModalOrder(null)}
                  className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRefusal}
                  className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-extrabold rounded-xl text-xs transition-colors shadow-md cursor-pointer uppercase tracking-wider"
                >
                  Confirmar Recusa
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Cashier Payment Processing Modal */}
        {paymentModalOrder && (
          <div
            onClick={() => {
              setPaymentModalOrder(null);
              setSelectedCashierMethod(null);
              setCashierPixQrBase64('');
              setCashierPixCopiaCola('');
              setCashierPixQrUrl('');
            }}
            className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 cursor-pointer"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#FDFCFB] rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 relative space-y-6 cursor-default"
            >
              <button
                onClick={() => {
                  setPaymentModalOrder(null);
                  setSelectedCashierMethod(null);
                  setCashierPixQrBase64('');
                  setCashierPixCopiaCola('');
                  setCashierPixQrUrl('');
                }}
                className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 p-1 rounded-lg"
              >
                <X size={18} />
              </button>

              {/* Modal Header */}
              <div className="text-center space-y-1">
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto mb-2 border border-emerald-200">
                  <Banknote size={24} />
                </div>
                <h2 className="text-xl font-serif font-bold text-stone-900">Receber Pagamento no Caixa</h2>
                <p className="text-xs text-stone-500 font-medium">
                  Pedido <span className="font-serif font-bold text-[#D94B2B]">#{paymentModalOrder.senha}</span> •
                  Cliente: <span className="font-semibold text-stone-800">{paymentModalOrder.cliente}</span>
                </p>
                <div className="py-2">
                  <span className="inline-block px-4 py-1.5 bg-stone-900 text-white font-serif font-bold text-xl rounded-xl">
                    R$ {paymentModalOrder.total.toFixed(2).replace('.', ',')}
                  </span>
                </div>
              </div>

              {/* Aviso especial se o pedido foi feito via PIX Transferência */}
              {(paymentModalOrder.formaPagamentoDetalhe === 'Pagamento PIX Transferência' || Boolean(paymentModalOrder.pixTransferenciaInfo)) && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-950 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                    <Building2 size={16} className="text-emerald-700 shrink-0" />
                    <span>Pedido via Pagamento PIX Transferência (Aprovação Manual)</span>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-snug">
                    O cliente optou por transferir diretamente na conta da loja. Confira o extrato bancário ou comprovante e confirme o recebimento.
                  </p>
                  <div className="bg-white p-2.5 rounded-lg border border-emerald-200 text-[11px] space-y-1 text-stone-800">
                    <div>Chave PIX: <strong className="font-mono">{paymentModalOrder.pixTransferenciaInfo?.chave || settings.pixTransferenciaChave || 'Chave da Loja'}</strong></div>
                    <div>Favorecido: <strong>{paymentModalOrder.pixTransferenciaInfo?.nome || settings.pixTransferenciaNome || settings.nomeLoja}</strong></div>
                    <div>Banco: <strong>{paymentModalOrder.pixTransferenciaInfo?.banco || settings.pixTransferenciaBanco || 'Banco cadastrado'}</strong></div>
                  </div>
                </div>
              )}

              {paymentSuccessMsg ? (
                <div className="p-6 bg-emerald-50 rounded-xl border border-emerald-200 text-center space-y-2">
                  <CheckCircle2 size={36} className="text-emerald-600 mx-auto" />
                  <p className="font-serif font-bold text-emerald-900 text-base">
                    Pagamento Confirmado com Sucesso!
                  </p>
                  <p className="text-xs text-emerald-700">O pedido agora foi atualizado para status 'Pago'.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider text-center">
                    Selecione a Forma de Pagamento Recebida:
                  </label>

                  {/* Grid of enabled cashier payment methods */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {(paymentModalOrder.formaPagamentoDetalhe === 'Pagamento PIX Transferência' || Boolean(paymentModalOrder.pixTransferenciaInfo) || settings.deliveryAceitaPixTransferencia !== false) && (
                      <button
                        type="button"
                        onClick={() => handleSelectPaymentMethod('Pagamento PIX Transferência')}
                        className={`p-3.5 rounded-xl border font-semibold text-xs transition-all flex flex-col items-center gap-1.5 col-span-2 sm:col-span-1 ${
                          selectedCashierMethod === 'Pagamento PIX Transferência'
                            ? 'border-emerald-700 bg-emerald-100 text-emerald-950 ring-2 ring-emerald-600/30'
                            : 'border-stone-200 bg-white text-stone-800 hover:bg-[#FAF8F5]'
                        }`}
                      >
                        <Building2 size={20} className="text-emerald-700" />
                        <span>PIX Transferência</span>
                      </button>
                    )}

                    {(settings.caixaAceitaDinheiro ?? true) && (
                      <button
                        type="button"
                        onClick={() => handleSelectPaymentMethod('Dinheiro')}
                        className={`p-3.5 rounded-xl border font-semibold text-xs transition-all flex flex-col items-center gap-1.5 ${
                          selectedCashierMethod === 'Dinheiro'
                            ? 'border-emerald-700 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-600/30'
                            : 'border-stone-200 bg-white text-stone-800 hover:bg-[#FAF8F5]'
                        }`}
                      >
                        <Banknote size={20} className="text-emerald-700" />
                        <span>Dinheiro</span>
                      </button>
                    )}

                    {(settings.caixaAceitaPix ?? true) && (
                      <button
                        type="button"
                        onClick={() => handleSelectPaymentMethod('PIX (Caixa)')}
                        className={`p-3.5 rounded-xl border font-semibold text-xs transition-all flex flex-col items-center gap-1.5 ${
                          selectedCashierMethod === 'PIX (Caixa)'
                            ? 'border-emerald-700 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-600/30'
                            : 'border-stone-200 bg-white text-stone-800 hover:bg-[#FAF8F5]'
                        }`}
                      >
                        <QrCode size={20} className="text-emerald-700" />
                        <span>PIX (Caixa)</span>
                      </button>
                    )}

                    {(settings.caixaAceitaCredito ?? true) && (
                      <button
                        type="button"
                        onClick={() => handleSelectPaymentMethod('Cartão de Crédito')}
                        className={`p-3.5 rounded-xl border font-semibold text-xs transition-all flex flex-col items-center gap-1.5 ${
                          selectedCashierMethod === 'Cartão de Crédito'
                            ? 'border-blue-700 bg-blue-50 text-blue-900 ring-2 ring-blue-600/30'
                            : 'border-stone-200 bg-white text-stone-800 hover:bg-[#FAF8F5]'
                        }`}
                      >
                        <CreditCard size={20} className="text-blue-700" />
                        <span>C. Crédito</span>
                      </button>
                    )}

                    {(settings.caixaAceitaDebito ?? true) && (
                      <button
                        type="button"
                        onClick={() => handleSelectPaymentMethod('Cartão de Débito')}
                        className={`p-3.5 rounded-xl border font-semibold text-xs transition-all flex flex-col items-center gap-1.5 ${
                          selectedCashierMethod === 'Cartão de Débito'
                            ? 'border-purple-700 bg-purple-50 text-purple-900 ring-2 ring-purple-600/30'
                            : 'border-stone-200 bg-white text-stone-800 hover:bg-[#FAF8F5]'
                        }`}
                      >
                        <CreditCard size={20} className="text-purple-700" />
                        <span>C. Débito</span>
                      </button>
                    )}
                  </div>

                  {/* Cash Change Calculation when Dinheiro is selected */}
                  {selectedCashierMethod === 'Dinheiro' && (
                    <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-2.5">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-bold text-stone-700">Troco para quanto? (opcional)</label>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => setCashierTroco(paymentModalOrder.total.toFixed(2))}
                              className="px-2 py-0.5 bg-stone-200 hover:bg-stone-300 text-stone-700 text-[10px] font-bold rounded cursor-pointer transition-colors"
                            >
                              Exato
                            </button>
                            <button
                              type="button"
                              onClick={() => setCashierTroco('50')}
                              className="px-2 py-0.5 bg-stone-200 hover:bg-stone-300 text-stone-700 text-[10px] font-bold rounded cursor-pointer transition-colors"
                            >
                              R$ 50
                            </button>
                            <button
                              type="button"
                              onClick={() => setCashierTroco('100')}
                              className="px-2 py-0.5 bg-stone-200 hover:bg-stone-300 text-stone-700 text-[10px] font-bold rounded cursor-pointer transition-colors"
                            >
                              R$ 100
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          placeholder="Ex: 50 ou 50,00"
                          value={cashierTroco}
                          onChange={(e) => setCashierTroco(e.target.value)}
                          className="w-full bg-white border border-stone-300 rounded-xl p-2.5 text-xs font-semibold text-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>

                      {/* Calculated Change Display */}
                      {(() => {
                        if (!cashierTroco.trim()) return null;
                        const valNum = parseFloat(cashierTroco.replace(',', '.'));
                        if (isNaN(valNum)) return null;

                        const troco = valNum - paymentModalOrder.total;
                        if (troco > 0) {
                          return (
                            <div className="bg-emerald-50 border-2 border-emerald-400/80 rounded-xl p-3 text-emerald-900 flex items-center justify-between shadow-xs">
                              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                                <Banknote size={16} className="text-emerald-600" />
                                Troco a entregar:
                              </span>
                              <strong className="text-lg font-black text-emerald-700 font-serif">
                                R$ {troco.toFixed(2).replace('.', ',')}
                              </strong>
                            </div>
                          );
                        } else if (troco === 0) {
                          return (
                            <div className="bg-stone-100 border border-stone-200 rounded-xl p-2.5 text-xs text-stone-700 text-center font-bold">
                              ✓ Pagamento exato (sem troco)
                            </div>
                          );
                        } else {
                          return (
                            <div className="bg-amber-50 border border-amber-300 rounded-xl p-2.5 text-xs text-amber-800 text-center font-bold flex items-center justify-between">
                              <span>Valor recebido menor que o total</span>
                              <span className="text-amber-900 font-extrabold">Faltam R$ {Math.abs(troco).toFixed(2).replace('.', ',')}</span>
                            </div>
                          );
                        }
                      })()}
                    </div>
                  )}

                  {/* PIX QR Code display when PIX (Caixa) is selected */}
                  {selectedCashierMethod === 'PIX (Caixa)' && (
                    <div className="p-4 bg-stone-900 text-white rounded-xl space-y-4">
                      <p className="text-xs font-semibold text-stone-300 text-center">
                        QR Code PIX na tela do Caixa para o cliente escanear:
                      </p>

                      {cashierPixLoading ? (
                        <div className="flex flex-col items-center justify-center py-6 text-stone-400 gap-2">
                          <Loader2 size={24} className="animate-spin text-emerald-400" />
                          <span className="text-xs">Gerando QR Code PIX...</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-center bg-white p-3 rounded-xl w-48 h-48 mx-auto border border-stone-700 shadow-md">
                            {cashierPixQrBase64 ? (
                              <img
                                src={cashierPixQrBase64}
                                alt="QR Code PIX Caixa"
                                className="w-full h-full object-contain"
                              />
                            ) : cashierPixQrUrl ? (
                              <img
                                src={cashierPixQrUrl}
                                alt="QR Code PIX Caixa"
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <div className="flex items-center justify-center text-stone-400 text-xs text-center p-2">
                                Aguardando dados do PIX...
                              </div>
                            )}
                          </div>

                          {cashierPixCopiaCola && (
                            <div className="space-y-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(cashierPixCopiaCola);
                                  setCopiedCashierPix(true);
                                  setTimeout(() => setCopiedCashierPix(false), 2000);
                                }}
                                className="w-full py-2 px-3 bg-stone-800 hover:bg-stone-700 text-emerald-400 font-semibold text-xs rounded-lg border border-stone-700 flex items-center justify-center gap-2 transition-all shadow-2xs"
                              >
                                <Copy size={14} />
                                {copiedCashierPix ? 'Código PIX Copiado!' : 'Copiar Código PIX (Copia e Cola)'}
                              </button>

                              <div className="p-3 bg-stone-950 rounded-lg border border-stone-800 space-y-2 text-left">
                                <label className="block text-[11px] font-semibold text-stone-400 flex items-center gap-1">
                                  <MessageSquare size={13} className="text-emerald-500" /> Enviar Copia e Cola via
                                  WhatsApp
                                </label>

                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    placeholder="WhatsApp ex: 11999998888"
                                    value={cashierWaPhone}
                                    onChange={(e) => setCashierWaPhone(e.target.value)}
                                    className="flex-1 bg-stone-900 border border-stone-700 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-stone-500 focus:outline-none focus:border-emerald-500 font-mono"
                                  />
                                  <button
                                    type="button"
                                    disabled={sendingWa || !cashierWaPhone.trim()}
                                    onClick={handleSendPixWhatsApp}
                                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-all shrink-0"
                                  >
                                    {sendingWa ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                                    <span>Enviar</span>
                                  </button>
                                </div>

                                {waSuccessMsg && (
                                  <p className="text-[11px] font-semibold text-emerald-400 text-center pt-1 animate-fade-in">
                                    ✓ {waSuccessMsg}
                                  </p>
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* PIX Transferência Info Box */}
                  {selectedCashierMethod === 'Pagamento PIX Transferência' && (
                    <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-300 space-y-2 text-xs text-emerald-950">
                      <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                        <Building2 size={16} className="text-emerald-700" />
                        <span>Conferência da Transferência PIX</span>
                      </div>
                      <p className="text-[11px] text-emerald-800 leading-snug">
                        Certifique-se de que a transferência no valor de <strong>R$ {paymentModalOrder.total.toFixed(2).replace('.', ',')}</strong> foi recebida na conta da loja antes de aprovar.
                      </p>
                      <div className="bg-white p-2.5 rounded-lg border border-emerald-200 text-[11px] space-y-1 text-stone-800 font-medium">
                        <div>Chave PIX: <span className="font-mono font-bold text-stone-900">{paymentModalOrder.pixTransferenciaInfo?.chave || settings.pixTransferenciaChave || 'Chave da loja'}</span></div>
                        <div>Favorecido: <strong className="text-stone-900">{paymentModalOrder.pixTransferenciaInfo?.nome || settings.pixTransferenciaNome || settings.nomeLoja}</strong></div>
                        <div>Banco: <strong className="text-stone-900">{paymentModalOrder.pixTransferenciaInfo?.banco || settings.pixTransferenciaBanco || 'Banco cadastrado'}</strong></div>
                      </div>
                      <p className="text-[10px] text-emerald-700 font-semibold pt-0.5">
                        ✓ Clique abaixo para marcar o pedido como PAGO manualmente e liberar a entrega/coleta.
                      </p>
                    </div>
                  )}

                  {/* Confirm Payment Action Button */}
                  <button
                    type="button"
                    disabled={!selectedCashierMethod}
                    onClick={handleConfirmCashierPayment}
                    className={`w-full py-3 font-semibold text-xs rounded-xl shadow-xs transition-all uppercase tracking-wider flex items-center justify-center gap-2 ${
                      selectedCashierMethod
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer'
                        : 'bg-stone-200 text-stone-400 cursor-not-allowed'
                    }`}
                  >
                    <Check size={16} /> Confirmar Recebimento ({selectedCashierMethod || 'Selecione a forma'})
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PRODUCT COMPLEMENTS CUSTOMIZATION MODAL FOR DRAFT */}
        {customizingProduct && (
          <div
            onClick={() => setCustomizingProduct(null)}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 cursor-pointer"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-200 animate-in zoom-in-95 duration-150 flex flex-col max-h-[85vh] cursor-default"
            >
              {/* Header */}
              <div className="p-4 border-b border-stone-200 flex items-center justify-between bg-stone-50">
                <div>
                  <h3 className="font-extrabold text-stone-900 text-sm">
                    Opções: {customizingProduct.nome}
                  </h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xs text-amber-600 font-bold">
                      R$ {(isMeiaMeiaMode && secondHalfProduct ? calculatedMeiaMeiaUnitPrice : getProductChannelPrice(customizingProduct, activeDraftChannel)).toFixed(2)}
                    </span>
                    {isMeiaMeiaMode && secondHalfProduct && (
                      <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full border border-amber-200">
                        {settings.regraCalculoMeiaMeia === 'media' ? 'Média' : 'Maior Valor'}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => setCustomizingProduct(null)}
                  className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-200 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
                {/* Meia a Meia Mode Selector for PDV */}
                {customizingProduct.permiteMeiaMeia && (
                  <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-900 uppercase tracking-wider flex items-center gap-1">
                        <span>🍕</span> Formato da Pizza
                      </span>
                      <span className="text-[10px] font-bold text-amber-800 bg-amber-200/80 px-2 py-0.5 rounded-full">
                        Meio a Meio
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setIsMeiaMeiaMode(false);
                          setMeiaMeiaError(null);
                        }}
                        className={`p-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          !isMeiaMeiaMode
                            ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                            : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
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
                        className={`p-2 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          isMeiaMeiaMode
                            ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                            : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                        }`}
                      >
                        ½ + ½ Meio a Meio
                      </button>
                    </div>

                    {isMeiaMeiaMode && (
                      <div className="space-y-2 pt-2 border-t border-amber-200">
                        {/* 1st Half */}
                        <div className="bg-white p-2 rounded-lg border border-amber-300 text-xs flex justify-between items-center">
                          <span><strong>1ª Metade:</strong> {customizingProduct.nome}</span>
                          <span className="text-stone-500 font-bold">R$ {getProductChannelPrice(customizingProduct, activeDraftChannel).toFixed(2)}</span>
                        </div>

                        {/* 2nd Half Selection */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between items-center text-xs font-bold">
                            <span className="text-stone-800">
                              2ª Metade:{' '}
                              {secondHalfProduct ? (
                                <strong className="text-amber-800">{secondHalfProduct.nome}</strong>
                              ) : (
                                <span className="text-red-600">* Escolha o sabor</span>
                              )}
                            </span>
                            {secondHalfProduct && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSecondHalfProduct(null);
                                  setSecondHalfRemovedIngs([]);
                                }}
                                className="text-[10px] text-red-600 font-bold hover:underline"
                              >
                                Trocar
                              </button>
                            )}
                          </div>

                          <input
                            type="text"
                            placeholder="Buscar sabor 2ª metade..."
                            value={secondHalfSearch}
                            onChange={(e) => setSecondHalfSearch(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                          />

                          <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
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
                                  className={`w-full p-2 rounded-lg text-xs font-medium border flex items-center justify-between transition-all cursor-pointer ${
                                    isSelected
                                      ? 'bg-amber-600 text-white border-amber-700'
                                      : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                                  }`}
                                >
                                  <span className="truncate">{p.nome}</span>
                                  <span className="font-bold shrink-0 ml-2">R$ {getProductChannelPrice(p, activeDraftChannel).toFixed(2)}</span>
                                </button>
                              );
                            })}
                          </div>

                          {/* 2nd half ingredients removal */}
                          {secondHalfProduct && secondHalfProduct.ingredientesPadraoIds && secondHalfProduct.ingredientesPadraoIds.length > 0 && (
                            <div className="pt-2 border-t border-amber-200 space-y-1">
                              <span className="text-[11px] font-bold text-stone-700 block">
                                Remover da 2ª Metade ({secondHalfProduct.nome}):
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {secondHalfProduct.ingredientesPadraoIds.map((ingId) => {
                                  const ing = ingredients.find((i) => i.id === ingId);
                                  if (!ing) return null;
                                  const isRemoved = secondHalfRemovedIngs.includes(ing.nome);

                                  return (
                                    <button
                                      key={ing.id}
                                      type="button"
                                      onClick={() => handleToggleSecondHalfIngredient(ing.nome)}
                                      className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                                        isRemoved
                                          ? 'bg-red-50 text-red-700 border-red-300 line-through'
                                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                                      }`}
                                    >
                                      {ing.nome} {isRemoved && '(Removido)'}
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
                  <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs font-bold rounded-xl flex items-center gap-1.5">
                    <AlertCircle size={14} className="shrink-0" />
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
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between border-b border-stone-200 pb-1.5">
                      <span className="text-xs font-extrabold text-violet-950 uppercase tracking-wider flex items-center gap-1.5">
                        <Layers size={14} className="text-violet-700" />
                        Itens Inclusos no Combo
                      </span>
                      <span className="text-[10px] font-bold bg-violet-100 text-violet-900 px-2 py-0.5 rounded-full border border-violet-200">
                        {customizingProduct.comboItens.reduce((acc, ci) => acc + (ci.quantidade || 1), 0)} itens
                      </span>
                    </div>

                    {customizingProduct.comboItens.map((ci) => {
                      const subProd = products.find((p) => p.id === ci.produtoId);
                      if (!subProd) return null;

                      const subState = comboSubItemsState[ci.id] || {
                        removedDefaultIngs: [],
                        selectedComplements: [],
                      };

                      const hasRemovableIngs =
                        subProd.ingredientesPadraoIds && subProd.ingredientesPadraoIds.length > 0;
                      const subGroups = (subProd.gruposComplementosIds || [])
                        .map((gId) => complementGroups.find((g) => g.id === gId && g.ativo))
                        .filter(Boolean) as ComplementGroup[];

                      return (
                        <div
                          key={ci.id}
                          className="p-3 bg-violet-50/50 border border-violet-200 rounded-xl space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-stone-900 text-xs">
                              {ci.quantidade}x {subProd.nome}
                            </span>
                            <span className="text-[9px] font-bold uppercase tracking-wider bg-white text-violet-800 px-1.5 py-0.5 rounded-md border border-violet-200">
                              Item do Combo
                            </span>
                          </div>

                          {/* Sub-product removable ingredients */}
                          {hasRemovableIngs && (
                            <div className="space-y-1 pt-1.5 border-t border-violet-200/60">
                              <span className="text-[10px] font-bold text-stone-700 block">
                                Remover ingredientes de {subProd.nome}:
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {subProd.ingredientesPadraoIds.map((ingId) => {
                                  const ing = ingredients.find((i) => i.id === ingId);
                                  if (!ing) return null;
                                  const isRemoved = subState.removedDefaultIngs.includes(ing.nome);

                                  return (
                                    <button
                                      key={ing.id}
                                      type="button"
                                      onClick={() => handleToggleComboSubDefaultIng(ci.id, ing.nome)}
                                      className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition-all cursor-pointer ${
                                        isRemoved
                                          ? 'bg-red-50 text-red-700 border-red-300 line-through'
                                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                                      }`}
                                    >
                                      {ing.nome} {isRemoved && '(Removido)'}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Sub-product complement groups */}
                          {subGroups.map((group) => {
                            const groupIngs = ingredients.filter((i) => i.ativo && i.grupoId === group.id);
                            if (groupIngs.length === 0) return null;

                            const selectedInGroup = subState.selectedComplements.filter(
                              (c) => c.grupoId === group.id
                            );
                            const isMissing = missingComplementGroupIds.includes(`${ci.id}_${group.id}`);

                            return (
                              <div
                                key={group.id}
                                className={`space-y-1.5 p-2 rounded-lg border transition-all ${
                                  isMissing
                                    ? 'bg-red-50/80 border-red-500 ring-1 ring-red-500'
                                    : 'bg-white border-violet-200/80'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-[11px] font-extrabold text-stone-900">
                                    {group.nome}
                                  </span>
                                  <span
                                    className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                                      group.obrigatorio
                                        ? isMissing
                                          ? 'bg-red-600 text-white'
                                          : 'bg-amber-100 text-amber-900'
                                        : 'bg-stone-100 text-stone-600'
                                    }`}
                                  >
                                    {group.obrigatorio ? 'Obrigatório' : 'Opcional'} (Máx: {group.maximo || 1})
                                  </span>
                                </div>

                                <div className="space-y-1">
                                  {groupIngs.map((ing) => {
                                    const isSelected = selectedInGroup.some((c) => c.ingredienteId === ing.id);

                                    return (
                                      <div
                                        key={ing.id}
                                        onClick={() =>
                                          handleSelectComboSubComplement(
                                            ci.id,
                                            group.id,
                                            group.nome,
                                            ing,
                                            group.maximo || 1
                                          )
                                        }
                                        className={`p-1.5 rounded-lg border text-xs flex items-center justify-between cursor-pointer transition-all ${
                                          isSelected
                                            ? 'bg-amber-500 text-stone-950 font-bold border-amber-400'
                                            : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-amber-300'
                                        }`}
                                      >
                                        <span>{ing.nome}</span>
                                        {ing.precoAdicional > 0 && (
                                          <span className="font-extrabold">
                                            +R$ {ing.precoAdicional.toFixed(2)}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Default Removable Ingredients */}
                {customizingProduct.ingredientesPadraoIds && customizingProduct.ingredientesPadraoIds.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-stone-700 uppercase tracking-wider block">
                      {isMeiaMeiaMode ? `Remover da 1ª Metade (${customizingProduct.nome}):` : 'Remover Ingredientes?'}
                    </span>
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
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                              isRemoved
                                ? 'bg-red-50 text-red-700 border-red-300 line-through'
                                : 'bg-stone-100 text-stone-700 border-stone-200 hover:border-stone-300'
                            }`}
                          >
                            {ing.nome} {isRemoved && '(Removido)'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Complement Groups */}
                {customizingProduct.gruposComplementosIds &&
                  customizingProduct.gruposComplementosIds.map((groupId) => {
                    const group = complementGroups.find((g) => g.id === groupId && g.ativo && g.ativoBalcao !== false);
                    if (!group) return null;

                    const groupIngs = ingredients.filter((i) => i.ativo && i.grupoId === group.id);
                    if (groupIngs.length === 0) return null;

                    const isMissing = missingComplementGroupIds.includes(group.id);
                    const selectedInGroup = selectedComplements.filter((c) => c.grupoId === group.id);

                    return (
                      <div key={group.id} className={`space-y-2 p-3 rounded-xl border transition-all ${
                        isMissing
                          ? 'bg-red-50/70 border-red-500 ring-2 ring-red-500 animate-pulse'
                          : 'bg-stone-50 border-stone-200'
                      }`}>
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-extrabold uppercase tracking-wider ${isMissing ? 'text-red-900' : 'text-stone-900'}`}>
                            {group.nome}
                          </span>
                          <span className={`text-[10px] font-bold ${isMissing ? 'text-red-700 bg-red-100 px-2 py-0.5 rounded-full' : 'text-stone-500'}`}>
                            {group.obrigatorio ? (isMissing ? '⚠️ Obrigatório' : '(Obrigatório)') : '(Opcional)'}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          {groupIngs.map((ing) => {
                            const isSelected = selectedInGroup.some((c) => c.ingredienteId === ing.id);

                            return (
                              <div
                                key={ing.id}
                                onClick={() =>
                                  handleSelectComplement(group.id, group.nome, ing, group.maximo || 1)
                                }
                                className={`p-2 rounded-lg border text-xs flex items-center justify-between cursor-pointer transition-all ${
                                  isSelected
                                    ? 'bg-amber-500 text-stone-950 font-bold border-amber-400'
                                    : 'bg-white text-stone-700 border-stone-200 hover:border-amber-300'
                                }`}
                              >
                                <span>{ing.nome}</span>
                                {ing.precoAdicional > 0 && (
                                  <span className="font-extrabold">
                                    +R$ {ing.precoAdicional.toFixed(2)}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                {/* Observations Input */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">
                    Observações do Item
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Caprichar no molho..."
                    value={itemNotes}
                    onChange={(e) => setItemNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl"
                  />
                </div>

                {/* Quantity Controls */}
                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs font-bold text-stone-700">Quantidade:</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setItemQuantity((q) => Math.max(1, q - 1))}
                      className="w-8 h-8 rounded-xl bg-stone-200 text-stone-800 font-extrabold flex items-center justify-center cursor-pointer"
                    >
                      -
                    </button>
                    <span className="w-8 text-center font-extrabold text-sm text-stone-900">
                      {itemQuantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setItemQuantity((q) => q + 1)}
                      className="w-8 h-8 rounded-xl bg-stone-200 text-stone-800 font-extrabold flex items-center justify-center cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Footer Add Button */}
              <div className="p-4 border-t border-stone-200 bg-stone-50">
                <button
                  type="button"
                  onClick={handleAddCustomizedItemToDraft}
                  className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-stone-950 font-extrabold text-xs uppercase tracking-wider rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Adicionar</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL CENTRAL DE MENSAGENS E INTERAÇÕES (User Request) */}
        {showCentralMessagesModal && (
          <div
            onClick={() => setShowCentralMessagesModal(false)}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 cursor-pointer"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden cursor-default animate-in fade-in zoom-in-95 duration-150"
            >
              {/* Header */}
              <div className="p-4 bg-stone-900 text-white flex items-center justify-between border-b border-stone-800 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold">
                    <MessageCircle size={18} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-extrabold text-sm">Central de Mensagens & Interações</h3>
                      {ordersRequiringInteraction.length > 0 && (
                        <span className="px-2 py-0.5 bg-amber-500 text-stone-950 font-black text-[10px] rounded-full animate-pulse">
                          {ordersRequiringInteraction.length} pendente{ordersRequiringInteraction.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-stone-400">
                      Pedidos com mensagens não lidas ou solicitações de cancelamento
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {unreadChatCount > 0 && (
                    <button
                      type="button"
                      onClick={() => markAllOrdersChatMessagesAsRead()}
                      className="px-2.5 py-1.5 bg-stone-800 hover:bg-stone-700 text-emerald-400 hover:text-emerald-300 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors border border-stone-700 cursor-pointer"
                      title="Marcar todas as mensagens de todos os pedidos como lidas"
                    >
                      <Check size={14} />
                      <span className="hidden sm:inline">Marcar Todas como Lidas</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowCentralMessagesModal(false)}
                    className="p-1.5 rounded-xl text-stone-400 hover:text-white hover:bg-stone-800 transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Filter Tabs */}
              <div className="p-2.5 bg-stone-100 border-b border-stone-200 flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCentralMessagesFilter('pendentes')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    centralMessagesFilter === 'pendentes'
                      ? 'bg-amber-500 text-stone-950 shadow-xs'
                      : 'bg-white text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  <AlertCircle size={13} />
                  <span>Pendentes de Interação ({ordersRequiringInteraction.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCentralMessagesFilter('todas')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    centralMessagesFilter === 'todas'
                      ? 'bg-stone-900 text-white shadow-xs'
                      : 'bg-white text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  <History size={13} />
                  <span>Todos os Pedidos com Chat ({ordersWithChatHistory.length})</span>
                </button>
              </div>

              {/* Body: List of orders */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-stone-50 custom-scrollbar">
                {(() => {
                  const displayList = centralMessagesFilter === 'pendentes'
                    ? ordersRequiringInteraction
                    : ordersWithChatHistory;

                  if (displayList.length === 0) {
                    return (
                      <div className="py-12 text-center text-stone-400 text-xs">
                        <MessageCircle size={36} className="mx-auto mb-2 text-stone-300" />
                        <p className="font-bold text-stone-600 text-sm">Nenhum pedido encontrado nesta lista.</p>
                        <p className="text-[11px] text-stone-400 mt-1">
                          {centralMessagesFilter === 'pendentes'
                            ? 'Nenhum pedido com mensagens não lidas ou cancelamento pendente no momento!'
                            : 'Nenhum pedido possui histórico de mensagens no chat.'}
                        </p>
                      </div>
                    );
                  }

                  return displayList.map((ord) => {
                    const unread = Math.max(
                      (ord.chatMessages || []).filter((m) => m.sender === 'cliente' && !m.read).length,
                      (ord.mensagensChat || []).filter((m) => m.remetente === 'cliente' && !m.lida).length
                    );
                    const isPendingCancel =
                      ord.cancellationRequest?.status === 'pendente' ||
                      ord.solicitacaoCancelamento?.status === 'pendente';
                    const lastMsg = (ord.chatMessages && ord.chatMessages.length > 0)
                      ? ord.chatMessages[ord.chatMessages.length - 1]
                      : ord.mensagensChat && ord.mensagensChat.length > 0
                      ? {
                          text: ord.mensagensChat[ord.mensagensChat.length - 1].texto,
                          timestamp: ord.mensagensChat[ord.mensagensChat.length - 1].dataHora,
                          sender: ord.mensagensChat[ord.mensagensChat.length - 1].remetente,
                        }
                      : null;

                    return (
                      <div
                        key={ord.id}
                        className="bg-white p-3.5 rounded-xl border border-stone-200 hover:border-amber-400/80 shadow-2xs transition-all space-y-2.5"
                      >
                        {/* Top row: Senha, status, tipo, badges */}
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-stone-900 bg-stone-100 px-2 py-0.5 rounded-md border border-stone-200">
                              #{ord.senha}
                            </span>
                            <span className="font-extrabold text-xs text-stone-800">
                              {ord.cliente}
                            </span>
                            {ord.whatsapp && (
                              <span className="text-[11px] text-stone-500 font-mono">
                                ({ord.whatsapp})
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {unread > 0 && (
                              <span className="px-2 py-0.5 bg-blue-600 text-white font-black text-[10px] rounded-full flex items-center gap-1 shadow-2xs animate-pulse">
                                <MessageCircle size={11} /> {unread} nova{unread > 1 ? 's' : ''}
                              </span>
                            )}
                            {isPendingCancel && (
                              <span className="px-2 py-0.5 bg-red-600 text-white font-black text-[10px] rounded-full flex items-center gap-1 shadow-2xs animate-pulse uppercase">
                                <AlertTriangle size={11} /> Cancelamento Pendente
                              </span>
                            )}
                            <span className="px-2 py-0.5 bg-stone-100 text-stone-700 font-bold text-[10px] rounded uppercase">
                              {ord.tipoPedido === 'delivery' ? '🛵 Delivery' : ord.tipoPedido === 'retirada' ? '🏪 Retirada' : '🍽️ Balcão'}
                            </span>
                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                              ord.status === 'Cancelado'
                                ? 'bg-red-100 text-red-700'
                                : ord.status === 'Entregue'
                                ? 'bg-emerald-100 text-emerald-800'
                                : ord.status === 'Preparando'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-stone-100 text-stone-700'
                            }`}>
                              {ord.status}
                            </span>
                          </div>
                        </div>

                        {/* Cancellation Request Box if present */}
                        {(ord.cancellationRequest || ord.solicitacaoCancelamento) && (
                          <div className={`p-2.5 rounded-lg text-xs border ${
                            isPendingCancel
                              ? 'bg-red-50 border-red-200 text-red-900'
                              : 'bg-stone-50 border-stone-200 text-stone-700'
                          }`}>
                            <div className="flex items-center justify-between font-bold text-[11px] mb-1">
                              <span className="flex items-center gap-1">
                                <AlertCircle size={13} className={isPendingCancel ? 'text-red-600' : 'text-stone-500'} />
                                <span>Solicitação de Cancelamento ({ord.cancellationRequest?.status || ord.solicitacaoCancelamento?.status})</span>
                              </span>
                              <span className="text-[10px] opacity-75">
                                {ord.cancellationRequest?.data || ord.solicitacaoCancelamento?.dataHora}
                              </span>
                            </div>
                            <p className="italic text-[11px]">
                              "{ord.cancellationRequest?.motivo || ord.solicitacaoCancelamento?.motivo}"
                            </p>
                          </div>
                        )}

                        {/* Last message preview */}
                        {lastMsg && (
                          <div className="p-2 rounded-lg bg-stone-50 border border-stone-200/80 text-xs flex items-center justify-between gap-2">
                            <div className="truncate flex items-center gap-1.5 text-stone-700 text-[11px]">
                              <span className="font-bold text-stone-900 shrink-0">
                                {lastMsg.sender === 'operador' ? 'Você (PDV):' : `${ord.cliente}:`}
                              </span>
                              <span className="truncate italic">"{lastMsg.text}"</span>
                            </div>
                            <span className="text-[10px] text-stone-400 shrink-0">{lastMsg.timestamp}</span>
                          </div>
                        )}

                        {/* Actions row */}
                        <div className="flex items-center justify-between pt-1 border-t border-stone-100">
                          <span className="text-xs font-bold text-stone-500">
                            Total: <strong className="text-stone-900">R$ {ord.total.toFixed(2)}</strong>
                          </span>

                          <div className="flex items-center gap-2">
                            {unread > 0 && (
                              <button
                                type="button"
                                onClick={() => markOrderChatMessagesAsRead(ord.id)}
                                className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-lg transition-colors cursor-pointer"
                                title="Marcar mensagens deste pedido como lidas"
                              >
                                ✓ Marcar Lido
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setShowCentralMessagesModal(false);
                                navigateToOrderInPdv(ord, false);
                              }}
                              className="px-3 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold text-xs rounded-lg transition-colors cursor-pointer"
                            >
                              Ver Pedido no PDV
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setShowCentralMessagesModal(false);
                                navigateToOrderInPdv(ord, true);
                              }}
                              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                            >
                              <MessageCircle size={13} />
                              <span>Abrir Chat</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        )}

        {/* PDV CHAT COM O CLIENTE MODAL (User Request) */}
        {pdvChatOrder && (() => {
          const currentOrderInList = orders.find((o) => o.id === pdvChatOrder.id) || pdvChatOrder;
          const chatList = currentOrderInList.chatMessages || [];

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
              <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="p-4 bg-stone-900 text-white flex items-center justify-between border-b border-stone-800">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-black text-sm">
                      <MessageCircle size={20} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-base">Chat com {currentOrderInList.cliente}</span>
                        <span className="px-2 py-0.5 bg-amber-500 text-stone-950 text-[10px] font-black rounded-md">
                          #{currentOrderInList.senha}
                        </span>
                      </div>
                      <span className="text-xs text-stone-400">
                        {currentOrderInList.whatsapp ? `WhatsApp: ${currentOrderInList.whatsapp}` : 'Canal direto do pedido'}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => setPdvChatOrder(null)}
                    className="p-2 text-stone-400 hover:text-white hover:bg-stone-800 rounded-xl transition-colors cursor-pointer"
                  >
                    <X size={20} />
                  </button>
                </div>

                {/* Cancellation Alert Header if pending */}
                {currentOrderInList.cancellationRequest && currentOrderInList.cancellationRequest.status === 'pendente' && (
                  <div className="p-3 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3 text-red-900">
                    <div className="text-xs">
                      <span className="font-bold flex items-center gap-1 text-red-700">
                        <AlertTriangle size={14} /> Solicitação de cancelamento ativa:
                      </span>
                      <p className="italic text-red-800 font-medium">"{currentOrderInList.cancellationRequest.motivo}"</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          respondOrderCancellation(currentOrderInList.id, false, 'Cancelamento recusado pelo PDV');
                        }}
                        className="px-2.5 py-1 bg-stone-200 hover:bg-stone-300 text-stone-800 text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                      >
                        Recusar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          respondOrderCancellation(currentOrderInList.id, true, 'Cancelamento aprovado pelo PDV');
                        }}
                        className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer"
                      >
                        Aprovar
                      </button>
                    </div>
                  </div>
                )}

                {/* Messages List */}
                <div
                  ref={pdvChatScrollRef}
                  className="flex-1 overflow-y-auto p-4 space-y-3 bg-stone-50 min-h-[300px] max-h-[420px]"
                >
                  {chatList.length === 0 ? (
                    <div className="py-12 text-center text-stone-400 text-xs">
                      <MessageCircle size={36} className="mx-auto mb-2 text-stone-300" />
                      <p className="font-semibold text-stone-600">Nenhuma mensagem trocada ainda.</p>
                      <p className="text-[11px] mt-1">
                        Use o campo abaixo para enviar uma mensagem em tempo real para o cliente.
                      </p>
                    </div>
                  ) : (
                    chatList.map((msg) => {
                      const isOperator = msg.sender === 'operador';
                      const isSystem = msg.sender === 'sistema';

                      if (isSystem) {
                        return (
                          <div key={msg.id} className="flex justify-center my-2">
                            <span className="px-3 py-1 bg-stone-200/80 text-stone-700 text-[11px] font-medium rounded-full text-center max-w-[85%]">
                              📢 {msg.text}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isOperator ? 'items-end' : 'items-start'}`}
                        >
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="text-[10px] font-bold text-stone-500">
                              {isOperator ? 'Você (PDV)' : currentOrderInList.cliente}
                            </span>
                            <span className="text-[9px] text-stone-400">{msg.timestamp}</span>
                          </div>
                          <div
                            className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs shadow-2xs leading-relaxed ${
                              isOperator
                                ? 'bg-amber-500 text-stone-950 font-medium rounded-br-xs'
                                : 'bg-white text-stone-800 border border-stone-200 rounded-bl-xs'
                            }`}
                          >
                            {msg.text}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Quick responses */}
                <div className="px-3 py-2 bg-stone-100/90 border-t border-stone-200 flex items-center gap-1.5 overflow-x-auto text-[11px]">
                  <span className="text-stone-500 font-bold shrink-0 text-[10px] uppercase">Respostas Rápidas:</span>
                  <button
                    type="button"
                    onClick={() => {
                      sendOrderChatMessage(
                        currentOrderInList.id,
                        'Olá! Seu pedido já está sendo preparado com muito capricho! 🧑‍🍳',
                        'operador',
                        'Operador PDV'
                      );
                    }}
                    className="px-2.5 py-1 bg-white hover:bg-stone-200 text-stone-700 font-medium rounded-lg border border-stone-200 shrink-0 cursor-pointer"
                  >
                    🧑‍🍳 Em preparo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sendOrderChatMessage(
                        currentOrderInList.id,
                        'Seu pagamento via PIX foi confirmado com sucesso! Obrigado.',
                        'operador',
                        'Operador PDV'
                      );
                    }}
                    className="px-2.5 py-1 bg-white hover:bg-stone-200 text-stone-700 font-medium rounded-lg border border-stone-200 shrink-0 cursor-pointer"
                  >
                    ✅ PIX Confirmado
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sendOrderChatMessage(
                        currentOrderInList.id,
                        'Olá! O entregador já saiu com o seu pedido! 🛵',
                        'operador',
                        'Operador PDV'
                      );
                    }}
                    className="px-2.5 py-1 bg-white hover:bg-stone-200 text-stone-700 font-medium rounded-lg border border-stone-200 shrink-0 cursor-pointer"
                  >
                    🛵 Saiu para entrega
                  </button>
                </div>

                {/* Input Footer */}
                <form onSubmit={handleSendPdvChat} className="p-3 bg-white border-t border-stone-200 flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Digite uma mensagem para o cliente..."
                    value={pdvChatInput}
                    onChange={(e) => setPdvChatInput(e.target.value)}
                    className="flex-1 px-3.5 py-2 text-xs border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={!pdvChatInput.trim()}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-stone-950 font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Enviar</span>
                    <Send size={14} />
                  </button>
                </form>
              </div>
            </div>
          );
        })()}
      </main>

      {/* Modal de Pausa do Turno */}
      <ShiftPauseModal
        isOpen={showShiftPauseModal}
        onClose={() => setShowShiftPauseModal(false)}
        currentPause={settings.turno?.pausaAtual}
        onApplyPause={(duration, motivo) => {
          pauseShift(duration, motivo, currentUser?.nome || currentUser?.username || 'Operador PDV');
        }}
        onUnpause={() => {
          unpauseShift(currentUser?.nome || currentUser?.username || 'Operador PDV');
        }}
        operatorName={currentUser?.nome || currentUser?.username || 'Operador PDV'}
        hasManagersWithAlert={(users || []).some((u) => u.ativo && u.whatsapp && u.alertasGerente?.pausaTurno)}
      />
    </div>
  );
};

