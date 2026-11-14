import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { Order, OrderStatus, StoreSettings, PaymentMethod } from '../types';
import {
  isScheduledOrderDueForPrep,
  getOrderDelayMinutes,
  isOrderFullyPaid,
  getOrderCodigoLocalizador,
  isOrderOlderThan24Hours,
  isOrderOlderThan48Hours,
  normalizeForgottenOrderAfter24h,
  getOrderItemComplementsUnitPrice,
  getOrderItemTotal,
} from '../utils/orderUtils';
import { printOrderReceipt } from '../utils/printer';
import { formatDeliveryAddress, getGoogleMapsAddressQuery, getGoogleMapsUrl, extractStoreCityAndState } from '../utils/addressUtils';
import {
  Eye,
  Edit3,
  Phone,
  MapPin,
  Navigation,
  QrCode,
  Store,
  Trash2,
  X,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Banknote,
  CreditCard,
  DollarSign,
  Loader2,
  Check,
  Copy,
  MessageSquare,
  Send,
  LayoutGrid,
  List,
  Clock,
  ArrowRight,
  Play,
  ChefHat,
  Package,
  Calendar,
  AlertCircle,
  Filter,
  Printer,
  BellRing,
  Truck,
  SlidersHorizontal,
  Layers,
  RefreshCw,
  Building2,
} from 'lucide-react';

export function parseOrderDate(dateStr: string): Date {
  if (!dateStr) return new Date();

  const now = new Date();
  const currentYear = now.getFullYear();

  // Match DD/MM/YYYY HH:mm
  let match = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (match) {
    const [, day, month, year, hour, min, sec] = match;
    return new Date(parseInt(year), parseInt(month) - 1, parseInt(day), parseInt(hour), parseInt(min), sec ? parseInt(sec) : 0);
  }

  // Match DD/MM HH:mm
  match = dateStr.match(/^(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (match) {
    const [, day, month, hour, min, sec] = match;
    const m = parseInt(month) - 1;
    let y = currentYear;
    if (now.getMonth() === 0 && m === 11) y = currentYear - 1;
    return new Date(y, m, parseInt(day), parseInt(hour), parseInt(min), sec ? parseInt(sec) : 0);
  }

  // Match YYYY-MM-DD HH:mm
  match = dateStr.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[\sT](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (match) {
    const [, year, month, day, hour, min, sec] = match;
    return new Date(parseInt(year), parseInt(month) - 1, parseInt(day), parseInt(hour), parseInt(min), sec ? parseInt(sec) : 0);
  }

  // Match HH:mm only
  match = dateStr.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (match) {
    const [, hour, min, sec] = match;
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), parseInt(hour), parseInt(min), sec ? parseInt(sec) : 0);
  }

  const dDirect = new Date(dateStr);
  if (!isNaN(dDirect.getTime())) {
    return dDirect;
  }

  return new Date();
}

export function isOrderInCurrentShift(orderDateStr: string, settings: StoreSettings): boolean {
  if (!settings.turno || !settings.turno.ativo) {
    return true; // Se o turno estiver desativado, exibe todos os pedidos
  }

  const allTurnos =
    settings.turno.turnos && settings.turno.turnos.length > 0
      ? settings.turno.turnos.filter((s) => s.ativo)
      : [
          {
            id: 'legacy-shift',
            nome: 'Turno Principal',
            ativo: true,
            horarioInicio: settings.turno.horarioInicio || '18:30',
            horarioFim: settings.turno.horarioFim || '00:30',
            diasSemana: settings.turno.diasSemana || {
              domingo: true,
              segunda: true,
              terca: true,
              quarta: true,
              quinta: true,
              sexta: true,
              sabado: true,
            },
          },
        ];

  if (allTurnos.length === 0) return true;

  const now = new Date();
  const daysMap: Array<keyof StoreSettings['turno']['diasSemana']> = [
    'domingo',
    'segunda',
    'terca',
    'quarta',
    'quinta',
    'sexta',
    'sabado',
  ];

  const shiftOccurrences: { startDate: Date; endDate: Date; shiftName: string }[] = [];

  for (let dayOffset = -3; dayOffset <= 1; dayOffset++) {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    const dayOfWeekIndex = d.getDay();
    const dayKey = daysMap[dayOfWeekIndex];

    allTurnos.forEach((shift) => {
      if (!shift.diasSemana || !shift.diasSemana[dayKey]) return;

      const [startH, startM] = (shift.horarioInicio || '00:00').split(':').map(Number);
      const [endH, endM] = (shift.horarioFim || '23:59').split(':').map(Number);

      const startDate = new Date(d);
      startDate.setHours(startH, startM, 0, 0);

      const endDate = new Date(d);
      endDate.setHours(endH, endM, 0, 0);

      const isOvernight = startH > endH || (startH === endH && startM >= endM);
      if (isOvernight) {
        endDate.setDate(endDate.getDate() + 1);
      }

      shiftOccurrences.push({
        startDate,
        endDate,
        shiftName: shift.nome,
      });
    });
  }

  shiftOccurrences.sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

  if (shiftOccurrences.length === 0) return true;

  let currentShiftIndex = -1;
  for (let i = 0; i < shiftOccurrences.length; i++) {
    if (shiftOccurrences[i].startDate <= now) {
      currentShiftIndex = i;
    } else {
      break;
    }
  }

  if (currentShiftIndex === -1) {
    currentShiftIndex = 0;
  }

  const currentShift = shiftOccurrences[currentShiftIndex];
  const nextShift = shiftOccurrences[currentShiftIndex + 1];

  const windowStart = currentShift.startDate;
  const windowEnd = nextShift ? nextShift.startDate : new Date(now.getTime() + 86400000 * 7);

  const orderDate = parseOrderDate(orderDateStr);
  return orderDate >= windowStart && orderDate < windowEnd;
}

export const OrdersView: React.FC = () => {
  const {
    orders,
    updateOrderStatus,
    sendOrderToPanel,
    confirmPayment,
    allowPrepPayOnDelivery,
    markOutForDelivery,
    updateOrderPaymentMethod,
    dismissTrocaFormaPagamento,
    updateOrderAddress,
    deleteOrder,
    clearDatabaseKeepMenu,
    settings,
    soundEnabled,
    playCallSound,
    playPixAlertSound,
  } = useStore();

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [filterStatus, setFilterStatus] = useState<string>('Todos');
  const [onlyCurrentShift, setOnlyCurrentShift] = useState<boolean>(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const pendingPaymentChangeOrders = React.useMemo(() => {
    return orders.filter(
      (ord) =>
        !isOrderOlderThan24Hours(ord) &&
        ord.status !== 'Cancelado' &&
        ord.trocaFormaPagamento &&
        !ord.trocaFormaPagamento.visualizado
    );
  }, [orders]);

  const unacceptedNewOrders = React.useMemo(() => {
    return orders.filter(
      (ord) =>
        !isOrderOlderThan24Hours(ord) &&
        (ord.status === 'Aguardando Pagamento' || ord.status === 'Pago') &&
        isOrderInCurrentShift(ord.dataCriacao, settings) &&
        (!ord.isAgendado && !ord.agendadoPara ? true : isScheduledOrderDueForPrep(ord, settings.tempoPreparoMinutos ?? 30))
    );
  }, [orders, settings]);

  useEffect(() => {
    if (!soundEnabled) return;
    const hasNew = unacceptedNewOrders.length > 0;
    const hasTroca = pendingPaymentChangeOrders.length > 0;
    if (!hasNew && !hasTroca) return;

    const hasUnconfirmedPix = unacceptedNewOrders.some(
      (o) =>
        o.pagamentoPendente &&
        (o.metodoPagamento === 'PIX' ||
          (o.formaPagamentoDetalhe && o.formaPagamentoDetalhe.toUpperCase().includes('PIX')))
    );

    const triggerSound = () => {
      if ((hasUnconfirmedPix && (settings.alertaSonoroPixPendente ?? true)) || hasTroca) {
        playPixAlertSound();
      } else {
        playCallSound();
      }
    };

    triggerSound();
    const interval = setInterval(triggerSound, (hasUnconfirmedPix && (settings.alertaSonoroPixPendente ?? true)) || hasTroca ? 3500 : 2500);
    return () => clearInterval(interval);
  }, [soundEnabled, unacceptedNewOrders, pendingPaymentChangeOrders.length, settings.alertaSonoroPixPendente, playCallSound, playPixAlertSound]);

  // Address Editing State inside Order Modal
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [editAddrRua, setEditAddrRua] = useState('');
  const [editAddrNumero, setEditAddrNumero] = useState('');
  const [editAddrBairro, setEditAddrBairro] = useState('');
  const [editAddrCidade, setEditAddrCidade] = useState('');
  const [editAddrCep, setEditAddrCep] = useState('');
  const [editAddrComplemento, setEditAddrComplemento] = useState('');

  const startEditingAddress = (ord: Order) => {
    if (ord.enderecoEntrega) {
      setEditAddrRua(ord.enderecoEntrega.rua || '');
      setEditAddrNumero(ord.enderecoEntrega.numero || '');
      setEditAddrBairro(
        ord.enderecoEntrega.bairro === 'Endereço Completo' || ord.enderecoEntrega.bairro === 'Bairro'
          ? ''
          : ord.enderecoEntrega.bairro || ''
      );
      setEditAddrCidade(ord.enderecoEntrega.cidade || extractStoreCityAndState(settings.enderecoLoja).cidade || '');
      setEditAddrCep(ord.enderecoEntrega.cep || '');
      setEditAddrComplemento(ord.enderecoEntrega.complemento || '');
      setIsEditingAddress(true);
    }
  };

  const saveEditedAddress = () => {
    if (!selectedOrder || !selectedOrder.enderecoEntrega) return;
    const updatedAddress = {
      ...selectedOrder.enderecoEntrega,
      rua: editAddrRua.trim(),
      numero: editAddrNumero.trim() || 'S/N',
      bairro: editAddrBairro.trim(),
      cidade: editAddrCidade.trim() || undefined,
      cep: editAddrCep.trim() || undefined,
      complemento: editAddrComplemento.trim() || undefined,
    };
    updateOrderAddress(selectedOrder.id, updatedAddress);
    setSelectedOrder({
      ...selectedOrder,
      enderecoEntrega: updatedAddress,
    });
    setIsEditingAddress(false);
  };

  // Delivery Finish & Payment Modal State
  const [deliveryModalOrder, setDeliveryModalOrder] = useState<Order | null>(null);
  const [delivPaymentMethod, setDelivPaymentMethod] = useState<PaymentMethod>('PIX');
  const [delivPaymentDetail, setDelivPaymentDetail] = useState('');
  const [delivTrocoPara, setDelivTrocoPara] = useState('');
  const [delivConfirmPaid, setDelivConfirmPaid] = useState(true);

  const openDeliveryFinishModal = (ord: Order) => {
    setDeliveryModalOrder(ord);
    setDelivPaymentMethod(ord.metodoPagamento || 'PIX');
    setDelivPaymentDetail(ord.formaPagamentoDetalhe || ord.metodoPagamento || '');
    setDelivTrocoPara(ord.trocoPara || '');
    setDelivConfirmPaid(true);
  };

  const handleConfirmDeliveryFinish = () => {
    if (!deliveryModalOrder) return;

    let finalDetail = delivPaymentDetail.trim();
    if (!finalDetail) {
      if (delivPaymentMethod === 'PIX') finalDetail = 'PIX via Chave / QR';
      else if (delivPaymentMethod === 'Dinheiro')
        finalDetail = delivTrocoPara ? `Dinheiro (Troco para R$ ${delivTrocoPara})` : 'Dinheiro em Espécie';
      else if (delivPaymentMethod === 'Credito') finalDetail = 'Cartão de Crédito na Entrega';
      else if (delivPaymentMethod === 'Debito') finalDetail = 'Cartão de Débito na Entrega';
    }

    updateOrderPaymentMethod(
      deliveryModalOrder.id,
      delivPaymentMethod,
      finalDetail,
      delivTrocoPara,
      'Entregue',
      !delivConfirmPaid,
      true
    );

    if (selectedOrder && selectedOrder.id === deliveryModalOrder.id) {
      setSelectedOrder({
        ...selectedOrder,
        status: 'Entregue',
        pagamentoPendente: !delivConfirmPaid,
        metodoPagamento: delivPaymentMethod,
        formaPagamentoDetalhe: finalDetail,
        trocoPara: delivTrocoPara,
        saiuParaEntrega: true,
      });
    }

    setDeliveryModalOrder(null);
  };

  // Edit Payment Method State
  const [isEditingPayment, setIsEditingPayment] = useState(false);
  const [editMethod, setEditMethod] = useState<PaymentMethod>('PIX');
  const [editDetail, setEditDetail] = useState('');
  const [editTroco, setEditTroco] = useState('');
  const [editIsPaid, setEditIsPaid] = useState(false);

  const handleOpenEditPayment = (ord: Order) => {
    setIsEditingPayment(true);
    setEditMethod(ord.metodoPagamento || 'PIX');
    setEditDetail(ord.formaPagamentoDetalhe || ord.metodoPagamento || '');
    setEditTroco(ord.trocoPara || '');
    const paid = isOrderFullyPaid(ord);
    setEditIsPaid(paid);
  };

  const handleSavePaymentMethod = () => {
    if (!selectedOrder) return;

    let finalDetail = editDetail.trim();
    if (!finalDetail) {
      if (editMethod === 'PIX') finalDetail = 'PIX';
      else if (editMethod === 'Dinheiro')
        finalDetail = editTroco ? `Dinheiro (Troco para R$ ${editTroco})` : 'Dinheiro';
      else if (editMethod === 'Credito') finalDetail = 'Cartão de Crédito';
      else if (editMethod === 'Debito') finalDetail = 'Cartão de Débito';
    }

    let finalStatus: OrderStatus = selectedOrder.status;
    let finalPendente: boolean = selectedOrder.pagamentoPendente ?? false;

    if (editIsPaid) {
      if (selectedOrder.status === 'Aguardando Pagamento') {
        finalStatus = 'Pago';
      }
      finalPendente = false;
      if (
        finalDetail.toLowerCase() === 'pagar no caixa' ||
        finalDetail.toLowerCase() === 'pagar na coleta'
      ) {
        finalDetail = 'Pago no Caixa';
      }
    } else {
      if (selectedOrder.status === 'Pago' && editMethod === 'Dinheiro') {
        finalStatus = 'Aguardando Pagamento';
        finalPendente = true;
      } else {
        finalPendente = true;
      }
    }

    updateOrderPaymentMethod(
      selectedOrder.id,
      editMethod,
      finalDetail,
      editTroco,
      finalStatus,
      finalPendente
    );

    const updatedObj: Order = {
      ...selectedOrder,
      metodoPagamento: editMethod,
      formaPagamentoDetalhe: finalDetail,
      trocoPara: editTroco,
      status: finalStatus,
      pagamentoPendente: finalPendente,
    };

    setSelectedOrder(updatedObj);
    setIsEditingPayment(false);
  };

  // Operational Views mode (Persisted in localStorage)
  const [operationalView, setOperationalView] = useState<'completa' | 'caixa' | 'cozinha' | 'balcao'>(() => {
    try {
      const saved = localStorage.getItem('orders_operational_view');
      return (saved as any) || 'completa';
    } catch {
      return 'completa';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('orders_operational_view', operationalView);
    } catch (e) {
      console.error(e);
    }
  }, [operationalView]);

  // Column & Order card collapse state (Persisted in localStorage)
  const [collapsedColumns, setCollapsedColumns] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('orders_collapsed_columns');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('orders_expanded_cards');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('orders_collapsed_columns', JSON.stringify(collapsedColumns));
    } catch (e) {
      console.error(e);
    }
  }, [collapsedColumns]);

  useEffect(() => {
    try {
      localStorage.setItem('orders_expanded_cards', JSON.stringify(expandedOrders));
    } catch (e) {
      console.error(e);
    }
  }, [expandedOrders]);

  const isColumnCollapsed = (status: string, count: number) => {
    if (collapsedColumns[status] !== undefined) {
      return collapsedColumns[status];
    }
    // Default: collapse automatically if 0 orders
    return count === 0;
  };

  const toggleColumn = (status: string, count: number) => {
    const current = isColumnCollapsed(status, count);
    setCollapsedColumns((prev) => ({
      ...prev,
      [status]: !current,
    }));
  };

  const toggleOrderExpand = (orderId: string) => {
    setExpandedOrders((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  // Cashier Payment Modal State
  const [paymentModalOrder, setPaymentModalOrder] = useState<Order | null>(null);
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

  const openCashierPaymentModal = (ord: Order) => {
    setPaymentModalOrder(ord);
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
        setWaSuccessMsg('WhatsApp Web aberto para envio! (Chave PIX copiada para a área de transferência)');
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

    confirmPayment(paymentModalOrder.id, finalDetail);
    setPaymentSuccessMsg(true);

    // Automatic printing on cashier payment confirmation
    if (settings.impressoras?.pedidos?.modo === 'automatica') {
      printOrderReceipt(paymentModalOrder, settings, 'pedidos');
    }
    if (settings.impressoras?.cozinha?.modo === 'automatica') {
      printOrderReceipt(paymentModalOrder, settings, 'cozinha');
    }

    setTimeout(() => {
      setPaymentSuccessMsg(false);
      setPaymentModalOrder(null);
      setSelectedCashierMethod(null);
      setCashierTroco('');
      setCashierPixQrBase64('');
      setCashierPixCopiaCola('');
      setCashierPixQrUrl('');
    }, 1500);
  };

  const getStatusBadgeClass = (status: OrderStatus) => {
    switch (status) {
      case 'Aguardando Pagamento':
        return 'bg-amber-100 text-amber-900 border-amber-300';
      case 'Pago':
        return 'bg-blue-100 text-blue-900 border-blue-300';
      case 'Preparando':
        return 'bg-orange-100 text-orange-900 border-orange-300';
      case 'Pronto':
        return 'bg-emerald-100 text-emerald-900 border-emerald-300';
      case 'Saiu para Entrega':
        return 'bg-blue-100 text-blue-900 border-blue-300 font-bold';
      case 'Entregue':
        return 'bg-stone-100 text-stone-700 border-stone-300';
      case 'Cancelado':
        return 'bg-rose-100 text-rose-900 border-rose-300';
      default:
        return 'bg-stone-100 text-stone-800 border-stone-300';
    }
  };

  // Group orders by Status categories (Aguardando Preparo and Em Preparo integrated into a single column)
  const categoriesConfig: {
    id: string;
    statuses: OrderStatus[];
    title: string;
    description: string;
    bgHeader: string;
    badgeBg: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'Aguardando Pagamento',
      statuses: ['Aguardando Pagamento'],
      title: 'Aguardando Pagamento',
      description: 'Aguardando cliente no caixa',
      bgHeader: 'bg-amber-500/10 border-amber-300 text-amber-900',
      badgeBg: 'bg-amber-600 text-white',
      icon: <Banknote size={18} className="text-amber-700" />,
    },
    {
      id: 'Preparo',
      statuses: ['Pago', 'Preparando'],
      title: 'Aguardando & Em Preparo',
      description: 'Fila de preparo na cozinha',
      bgHeader: 'bg-orange-500/10 border-orange-300 text-orange-900',
      badgeBg: 'bg-orange-600 text-white',
      icon: <ChefHat size={18} className="text-orange-700" />,
    },
    {
      id: 'Pronto',
      statuses: ['Pronto', 'Saiu para Entrega'],
      title: 'Pronto / Em Rota',
      description: 'Prontos para entrega ou balcão',
      bgHeader: 'bg-emerald-500/10 border-emerald-300 text-emerald-900',
      badgeBg: 'bg-emerald-600 text-white',
      icon: <CheckCircle2 size={18} className="text-emerald-700" />,
    },
    {
      id: 'Entregue',
      statuses: ['Entregue'],
      title: 'Finalizados (Concluídos)',
      description: 'Pedidos concluídos no turno',
      bgHeader: 'bg-stone-200/60 border-stone-300 text-stone-800',
      badgeBg: 'bg-stone-700 text-white',
      icon: <Check size={18} className="text-stone-700" />,
    },
    {
      id: 'Cancelado',
      statuses: ['Cancelado'],
      title: 'Cancelados',
      description: 'Pedidos cancelados',
      bgHeader: 'bg-rose-500/10 border-rose-300 text-rose-900',
      badgeBg: 'bg-rose-600 text-white',
      icon: <X size={18} className="text-rose-700" />,
    },
  ];

  // Operational View Modes configuration
  const operationalViewsConfig = [
    {
      id: 'completa',
      label: 'Visão Completa',
      shortLabel: 'Geral',
      icon: <Layers size={14} />,
      allowedCategoryIds: ['Aguardando Pagamento', 'Preparo', 'Pronto', 'Entregue', 'Cancelado'],
      description: 'Exibe todas as etapas do fluxo operacional',
    },
    {
      id: 'caixa',
      label: 'Visão Caixa & Atendimento',
      shortLabel: 'Caixa / Cobrança',
      icon: <Banknote size={14} />,
      allowedCategoryIds: ['Aguardando Pagamento', 'Pronto', 'Entregue'],
      description: 'Foco no recebimento no caixa e cobrança na entrega',
    },
    {
      id: 'cozinha',
      label: 'Visão Cozinha & Esteira',
      shortLabel: 'Cozinha / Preparo',
      icon: <ChefHat size={14} />,
      allowedCategoryIds: ['Preparo', 'Pronto'],
      description: 'Foco na esteira de produção e fila de preparo',
    },
    {
      id: 'balcao',
      label: 'Visão Expedição & Balcão',
      shortLabel: 'Expedição / Balcão',
      icon: <BellRing size={14} />,
      allowedCategoryIds: ['Pronto', 'Entregue'],
      description: 'Foco na chamada no painel e entrega ao cliente',
    },
  ];

  const activeOpView = operationalViewsConfig.find((v) => v.id === operationalView) || operationalViewsConfig[0];
  const visibleCategories = categoriesConfig.filter((cat) => activeOpView.allowedCategoryIds.includes(cat.id));

  const prepMinutes = settings.tempoPreparoMinutos ?? 30;

  // Periodic tick to re-evaluate 24h auto-completion and 48h archiving in real time
  const [, setLifecycleTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setLifecycleTick((t) => t + 1);
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // Orders older than 48h are archived and available exclusively in Desempenho -> Histórico de Pedidos.
  // Forgotten orders between 24h and 48h are automatically normalized to 'Entregue' (Concluídos) with chosen payment method.
  const operationalOrders = orders
    .filter((o) => !isOrderOlderThan48Hours(o))
    .map((o) => normalizeForgottenOrderAfter24h(o).order);

  // Apply shift, operational view, and status filtering
  const filteredOrders = operationalOrders.filter((o) => {
    if (onlyCurrentShift && settings.turno?.ativo) {
      // Keep orders completed between 24h and 48h visible in Concluídos until the 48h archive threshold
      const isCompletedIn24To48Window = o.status === 'Entregue' && isOrderOlderThan24Hours(o);
      if (!isOrderInCurrentShift(o.dataCriacao, settings) && !isCompletedIn24To48Window) {
        return false;
      }
    }

    // Scheduled orders before prep time should not appear in active queues
    if ((o.isAgendado || Boolean(o.agendadoPara)) && (o.status === 'Aguardando Pagamento' || o.status === 'Pago')) {
      if (!isScheduledOrderDueForPrep(o, prepMinutes)) {
        return false;
      }
    }

    // Filter out orders that don't belong to current operational view
    const belongsToOpView = visibleCategories.some((cat) => cat.statuses.includes(o.status));
    if (!belongsToOpView) return false;

    if (filterStatus === 'Todos') return true;
    const cat = categoriesConfig.find((c) => c.id === filterStatus || c.title === filterStatus);
    if (cat) {
      return cat.statuses.includes(o.status);
    }
    return o.status === filterStatus;
  });

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-full mx-auto flex flex-col h-[calc(100vh-80px)] overflow-hidden">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-xl md:text-2xl font-serif font-bold text-stone-900 tracking-tight flex items-center gap-2">
            Gestão de Pedidos
            <span className="text-xs font-sans font-semibold bg-stone-100 text-stone-700 px-2.5 py-0.5 rounded-full border border-stone-200">
              {filteredOrders.length} {filteredOrders.length === 1 ? 'pedido' : 'pedidos'}
            </span>
          </h1>
          <p className="text-stone-500 text-xs font-medium mt-0.5">
            Quadro operacional em colunas por etapa do pedido
          </p>
        </div>

        {/* View Mode & Turno Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Turno Active Status Badge */}
          {settings.turno?.ativo && (
            <div className="flex items-center gap-2 bg-[#FAF8F5] border border-stone-300 px-2.5 py-1 rounded-xl text-xs font-medium text-stone-800 shadow-2xs">
              <Clock size={14} className="text-amber-700 animate-pulse" />
              <span className="hidden sm:inline">
                Turno: <strong className="font-serif">{settings.turno.horarioInicio}</strong> -{' '}
                <strong className="font-serif">{settings.turno.horarioFim}</strong>
              </span>
              <button
                type="button"
                onClick={() => setOnlyCurrentShift(!onlyCurrentShift)}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all uppercase tracking-wider ${
                  onlyCurrentShift
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-200 text-stone-700 hover:bg-stone-300'
                }`}
              >
                {onlyCurrentShift ? 'Turno ON' : 'Todos'}
              </button>
            </div>
          )}

          {/* View Mode Switcher */}
          <div className="bg-stone-200/70 p-1 rounded-xl flex items-center gap-1 border border-stone-300">
            <button
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'kanban'
                  ? 'bg-white text-stone-900 shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <LayoutGrid size={14} /> Quadro Kanban
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'table'
                  ? 'bg-white text-stone-900 shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <List size={14} /> Tabela
            </button>
          </div>

          {/* Quick Clear Orders Button */}
          {orders.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Deseja limpar todos os pedidos da tela e reiniciar a contagem de senhas para #001?')) {
                  clearDatabaseKeepMenu();
                  alert('Fila de pedidos limpa com sucesso!');
                }
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 transition-colors cursor-pointer"
              title="Limpar todos os pedidos e zerar senhas"
            >
              <Trash2 size={13} />
              <span className="hidden sm:inline">Limpar Pedidos</span>
            </button>
          )}
        </div>
      </div>

      {/* Visões Operacionais Switcher Bar */}
      <div className="bg-stone-100/90 p-1.5 rounded-2xl border border-stone-200/90 flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-2xs">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 w-full md:w-auto">
          <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider px-2 hidden sm:inline-flex items-center gap-1 shrink-0">
            <SlidersHorizontal size={13} className="text-amber-700" /> Visões Operacionais:
          </span>
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
            {operationalViewsConfig.map((opView) => {
              const isActive = operationalView === opView.id;
              return (
                <button
                  key={opView.id}
                  type="button"
                  onClick={() => {
                    setOperationalView(opView.id as any);
                    setFilterStatus('Todos');
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap border ${
                    isActive
                      ? 'bg-stone-900 text-white border-stone-900 shadow-2xs ring-2 ring-stone-900/10'
                      : 'bg-white text-stone-700 border-stone-200/90 hover:bg-stone-50 hover:text-stone-900'
                  }`}
                  title={opView.description}
                >
                  {opView.icon}
                  <span>{opView.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {operationalView !== 'completa' && (
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-300/80 text-amber-900 text-[11px] font-medium shrink-0">
            <span className="truncate max-w-[260px] sm:max-w-none">
              <strong>Modo Focado:</strong> {activeOpView.description}
            </span>
            <button
              type="button"
              onClick={() => setOperationalView('completa')}
              className="text-amber-900 hover:text-black font-bold underline text-[10px] uppercase cursor-pointer"
            >
              Restaurar
            </button>
          </div>
        )}
      </div>

      {/* Quick Status Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0 scrollbar-none border-b border-stone-200/80">
        <button
          onClick={() => setFilterStatus('Todos')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 border ${
            filterStatus === 'Todos'
              ? 'bg-stone-900 text-white border-stone-900 shadow-2xs'
              : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
          }`}
        >
          <span>Todos</span>
          <span
            className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${
              filterStatus === 'Todos' ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-800'
            }`}
          >
            {filteredOrders.length}
          </span>
        </button>

        {visibleCategories.map((cat) => {
          const count = operationalOrders.filter((o) => {
            if (onlyCurrentShift && settings.turno?.ativo) {
              const isCompletedIn24To48Window = o.status === 'Entregue' && isOrderOlderThan24Hours(o);
              if (!isOrderInCurrentShift(o.dataCriacao, settings) && !isCompletedIn24To48Window) return false;
            }
            return cat.statuses.includes(o.status);
          }).length;

          const isActive = filterStatus === cat.id;

          return (
            <button
              key={cat.id}
              onClick={() => setFilterStatus(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 border cursor-pointer ${
                isActive
                  ? 'bg-stone-900 text-white border-stone-900 shadow-2xs'
                  : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
              }`}
            >
              <span>{cat.title}</span>
              <span
                className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${
                  isActive ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-800'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Categorized Status Board (Horizontal Side-by-Side Kanban) */}
      {viewMode === 'kanban' ? (
        <div className="flex gap-4 overflow-x-auto pb-4 items-start flex-1 scrollbar-thin min-w-full">
          {visibleCategories
            .filter((cat) => filterStatus === 'Todos' || filterStatus === cat.id)
            .map((cat) => {
              const catOrders = filteredOrders.filter((o) => cat.statuses.includes(o.status));
              const subtotal = catOrders.reduce((sum, o) => sum + o.total, 0);
              const isCollapsed = isColumnCollapsed(cat.id, catOrders.length);

              return (
                <div
                  key={cat.id}
                  className={`${
                    isCollapsed
                      ? 'w-[54px] shrink-0'
                      : visibleCategories.length <= 3
                      ? 'flex-1 min-w-[280px] lg:min-w-[320px]'
                      : 'w-[300px] md:w-[320px] shrink-0'
                  } bg-white rounded-2xl border border-stone-200/90 shadow-2xs flex flex-col h-full max-h-full overflow-hidden transition-all`}
                >
                  {isCollapsed ? (
                    /* Horizontal Collapsed Column Strip */
                    <button
                      type="button"
                      onClick={() => toggleColumn(cat.id, catOrders.length)}
                      className={`w-full h-full py-3.5 px-1.5 flex flex-col items-center justify-between ${cat.bgHeader} hover:brightness-95 transition-all cursor-pointer select-none group`}
                      title={`${cat.title} (${catOrders.length} ${catOrders.length === 1 ? 'pedido' : 'pedidos'}) - Clique para expandir`}
                    >
                      <div className="flex flex-col items-center gap-2">
                        <div className="p-1 rounded-lg bg-white/90 shadow-2xs text-stone-900">{cat.icon}</div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shadow-2xs ${cat.badgeBg}`}>
                          {catOrders.length}
                        </span>
                      </div>

                      {/* Vertical Title Text */}
                      <div className="flex-1 flex items-center justify-center my-3">
                        <span
                          className="font-serif font-bold text-xs tracking-wider uppercase text-stone-900 whitespace-nowrap"
                          style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                        >
                          {cat.title}
                        </span>
                      </div>

                      <div className="flex flex-col items-center gap-1 pt-2 border-t border-black/5 w-full">
                        {subtotal > 0 && (
                          <span className="font-serif font-bold text-[10px] text-stone-700">
                            R${Math.round(subtotal)}
                          </span>
                        )}
                        <div className="p-1 bg-white/80 rounded shadow-2xs text-stone-800 group-hover:bg-stone-900 group-hover:text-white transition-colors">
                          <ChevronRight size={14} />
                        </div>
                      </div>
                    </button>
                  ) : (
                    /* Fully Expanded Column */
                    <>
                      {/* Column Header */}
                      <div className={`px-4 py-3 border-b flex flex-col gap-1 shrink-0 ${cat.bgHeader}`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="p-1 rounded-lg bg-white/80 shadow-2xs">{cat.icon}</div>
                            <h2 className="font-serif font-bold text-sm tracking-tight text-stone-900">{cat.title}</h2>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold shadow-2xs ${cat.badgeBg}`}>
                              {catOrders.length}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleColumn(cat.id, catOrders.length)}
                              className="text-stone-600 hover:text-stone-900 hover:bg-black/10 p-1 rounded transition-colors cursor-pointer"
                              title="Recolher coluna horizontalmente"
                            >
                              <ChevronLeft size={16} />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-black/5 opacity-80 font-medium">
                          <span>{cat.description}</span>
                          <span className="font-serif font-bold">
                            R$ {subtotal.toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                      </div>

                      {/* Orders Cards Vertical List inside Column */}
                      <div className="p-3 bg-[#FAF8F5]/50 overflow-y-auto space-y-3 flex-1 min-h-[160px]">
                        {catOrders.length === 0 ? (
                          <div className="py-10 text-center text-stone-400 space-y-1">
                            <p className="text-xs font-medium">Nenhum pedido nesta etapa</p>
                          </div>
                        ) : (
                          catOrders.map((ord) => {
                            const isExpanded = expandedOrders[ord.id] === true;
                            const isProntoWaitingPanel = ord.status === 'Pronto' && !ord.noPainel;
                            const cardDelay = getOrderDelayMinutes(ord, prepMinutes);

                            const displaySenha = ord.senha
                              ? ord.senha.startsWith('#')
                                ? ord.senha
                                : `#${ord.senha}`
                              : `#${ord.id.slice(-3)}`;

                            return (
                              <div
                                key={ord.id}
                                className={`rounded-xl border transition-all p-2.5 space-y-2 flex flex-col justify-between ${
                                  isProntoWaitingPanel
                                    ? 'bg-amber-50/90 border-2 border-amber-500 ring-2 ring-amber-400/80 shadow-md animate-pulse'
                                    : 'bg-white border-stone-200/90 shadow-2xs hover:shadow-md'
                                }`}
                              >
                                {isProntoWaitingPanel && (
                                  <div className="bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded flex items-center justify-between shadow-2xs">
                                    <span className="flex items-center gap-1">
                                      <BellRing size={11} className="animate-bounce" /> PRONTO DA COZINHA!
                                    </span>
                                    <span className="text-[9px] uppercase tracking-wider bg-black/20 px-1 rounded">Aguardando Chamada</span>
                                  </div>
                                )}

                                {/* Card Top Header */}
                                <div className="space-y-0.5">
                                  <div className="flex items-start justify-between gap-1">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-baseline gap-1.5 flex-wrap">
                                        <span className="text-base font-serif font-black text-[#D94B2B] tracking-tight shrink-0">
                                          {displaySenha}
                                        </span>
                                        <h3 className="font-bold text-stone-900 text-xs leading-tight truncate">{ord.cliente}</h3>
                                      </div>
                                    </div>
                                    <div className="flex flex-col items-end gap-0.5 shrink-0">
                                      {cardDelay > 0 && (
                                        <span className="text-[9px] font-extrabold text-white bg-red-600 px-1.5 py-0.5 rounded border border-red-700 uppercase flex items-center gap-0.5 animate-pulse shadow-2xs">
                                          <Clock size={9} /> ATRASO (+{cardDelay} min)
                                        </span>
                                      )}
                                      <span className="text-[10px] font-mono text-stone-400 font-medium bg-stone-50 px-1.5 py-0.5 rounded border border-stone-100">
                                        {ord.dataCriacao?.split(' ')[1] || ord.dataCriacao}
                                      </span>
                                      {ord.pagamentoPendente && (
                                        <span className="text-[9px] font-extrabold text-amber-900 bg-amber-100 border border-amber-300 px-1 py-0.2 rounded uppercase animate-pulse">
                                          Pagar na Coleta
                                        </span>
                                      )}
                                      {ord.status === 'Pago' && !ord.pagamentoPendente && (
                                        <span className="text-[9px] font-extrabold text-blue-800 bg-blue-100 px-1 py-0.2 rounded border border-blue-200 uppercase">
                                          Aguardando Preparo
                                        </span>
                                      )}
                                      {ord.status === 'Preparando' && (
                                        <span className="text-[9px] font-extrabold text-orange-900 bg-orange-100 px-1 py-0.2 rounded border border-orange-200 uppercase flex items-center gap-0.5">
                                          <ChefHat size={9} className="animate-bounce" /> Em Preparo
                                        </span>
                                      )}
                                      {ord.status === 'Pronto' && ord.noPainel && (
                                        <span className="text-[9px] font-extrabold text-emerald-800 bg-emerald-100 px-1 py-0.2 rounded border border-emerald-200 uppercase flex items-center gap-0.5">
                                          <CheckCircle2 size={9} /> No Painel
                                        </span>
                                      )}
                                      {ord.saiuParaEntrega && ord.status !== 'Entregue' && (
                                        <span className="text-[9px] font-extrabold text-blue-900 bg-blue-100 border border-blue-300 px-1 py-0.2 rounded uppercase flex items-center gap-0.5">
                                          <Truck size={9} /> Saiu p/ Entrega
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {isExpanded && ord.whatsapp && (
                                    <p className="text-[10px] text-stone-500 flex items-center gap-1 pt-0.5">
                                      <Phone size={10} className="text-stone-400" />
                                      <span>{ord.whatsapp}</span>
                                    </p>
                                  )}

                                  {isExpanded && ord.enderecoEntrega && (
                                    <div className="p-2 bg-amber-50/90 border border-amber-200/90 rounded-lg text-[10px] text-amber-950 space-y-1 mt-1">
                                      <div className="flex items-center justify-between gap-1">
                                        <p className="font-bold text-amber-900 flex items-center gap-1">
                                          <MapPin size={11} className="text-amber-700" /> Endereço de Entrega:
                                        </p>
                                        <a
                                          href={getGoogleMapsUrl(ord.enderecoEntrega, settings.enderecoLoja)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded text-[9px] shadow-2xs transition-all shrink-0 cursor-pointer"
                                          title="Abrir no Google Maps (Endereço Completo)"
                                        >
                                          <Navigation size={9} />
                                          <span>Google Maps</span>
                                        </a>
                                      </div>
                                      <p>{ord.enderecoEntrega.rua}, {ord.enderecoEntrega.numero} - {ord.enderecoEntrega.bairro}</p>
                                      {ord.enderecoEntrega.cidade && <p>Cidade: {ord.enderecoEntrega.cidade}</p>}
                                      {ord.enderecoEntrega.cep && <p>CEP: {ord.enderecoEntrega.cep}</p>}
                                      {ord.enderecoEntrega.complemento && <p>Comp: {ord.enderecoEntrega.complemento}</p>}
                                    </div>
                                  )}
                                </div>

                                {/* Items List (Visible when expanded) */}
                                {isExpanded && (
                                  <div className="py-1.5 border-y border-stone-100 space-y-1.5 text-xs max-h-[190px] overflow-y-auto">
                                    {ord.itens.map((it) => {
                                      const compUnit = getOrderItemComplementsUnitPrice(it);
                                      const itemTotal = getOrderItemTotal(it);
                                      return (
                                        <div key={it.id} className="space-y-0.5">
                                          <div className="flex justify-between text-stone-800 text-[11px] font-semibold">
                                            <span className="line-clamp-1">
                                              {it.quantidade}x {it.nomeProduto}
                                            </span>
                                            <span className="font-mono text-stone-700 shrink-0 ml-1">
                                              R$ {itemTotal.toFixed(2).replace('.', ',')}
                                            </span>
                                          </div>
                                          {compUnit > 0 && (
                                            <div className="pl-2 text-[10px] text-stone-400 flex justify-between">
                                              <span>Base: R$ {Number(it.precoUnitario || 0).toFixed(2).replace('.', ',')}</span>
                                            </div>
                                          )}
                                          {it.complementosSelecionados && it.complementosSelecionados.length > 0 && (
                                            <div className="pl-2 space-y-0.5">
                                              {it.complementosSelecionados.map((c, cIdx) => {
                                                const cp = Number(c.preco || 0);
                                                return (
                                                  <div key={cIdx} className="flex justify-between text-[10px] text-stone-500">
                                                    <span>+ {c.ingredienteNome}</span>
                                                    <span className="font-mono">
                                                      {cp > 0 ? `+R$ ${(cp * (it.quantidade || 1)).toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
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
                                      <div className="pt-1 mt-1 border-t border-dashed border-stone-200">
                                        <span className="text-[10px] font-bold text-amber-900 block mb-0.5">
                                          🛍️ Adicionais de Sacola:
                                        </span>
                                        {ord.complementosPedido.map((c, cIdx) => {
                                          const qty = Number(c.quantidade) || 1;
                                          const price = Number(c.preco) || 0;
                                          return (
                                            <div key={cIdx} className="flex justify-between text-[10px] text-stone-600">
                                              <span>+ {qty > 1 ? `${qty}x ` : ''}{c.ingredienteNome || c.nome}</span>
                                              <span className="font-mono text-stone-500">
                                                {price > 0 ? `R$ ${(price * qty).toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
                                              </span>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Total & Payment Method */}
                                <div className="flex items-center justify-between text-xs pt-0.5">
                                  <div className="flex items-baseline gap-1">
                                    <span className="text-[9px] uppercase font-semibold text-stone-400">Total</span>
                                    <span className="font-serif font-bold text-stone-900 text-xs">
                                      R$ {ord.total.toFixed(2).replace('.', ',')}
                                    </span>
                                  </div>

                                  <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px] font-semibold border border-stone-200">
                                    {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                                  </span>
                                </div>

                                {/* Action Buttons */}
                                <div className="space-y-1 pt-0.5">
                                  {ord.status === 'Aguardando Pagamento' && (
                                    <div className="space-y-1">
                                      <button
                                        onClick={() => openCashierPaymentModal(ord)}
                                        className={`w-full py-1.5 font-bold text-xs rounded-lg shadow-2xs transition-all flex items-center justify-center gap-1.5 uppercase tracking-wider cursor-pointer ${
                                          (ord.formaPagamentoDetalhe === 'Pagamento PIX Transferência' || Boolean(ord.pixTransferenciaInfo))
                                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-500/40'
                                            : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                        }`}
                                      >
                                        {(ord.formaPagamentoDetalhe === 'Pagamento PIX Transferência' || Boolean(ord.pixTransferenciaInfo)) ? (
                                          <>
                                            <Building2 size={13} /> Confirmar PIX Transferência
                                          </>
                                        ) : (
                                          <>
                                            <Banknote size={13} /> Receber no Caixa
                                          </>
                                        )}
                                      </button>
                                      <button
                                        onClick={() => allowPrepPayOnDelivery(ord.id)}
                                        className="w-full py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px] rounded-lg shadow-2xs transition-all flex items-center justify-center gap-1 uppercase tracking-wider cursor-pointer"
                                        title="Enviar para o preparo na cozinha e realizar a cobrança na entrega/coleta"
                                      >
                                        <ChefHat size={12} /> Liberar p/ Preparo (Pagar na Coleta)
                                      </button>
                                    </div>
                                  )}

                                  {ord.status === 'Pago' && (
                                    <button
                                      onClick={() => updateOrderStatus(ord.id, 'Preparando')}
                                      className="w-full py-1.5 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs rounded-lg shadow-2xs transition-all flex items-center justify-center gap-1.5 uppercase tracking-wider cursor-pointer"
                                    >
                                      <ChefHat size={13} /> Iniciar Preparo
                                    </button>
                                  )}

                                  {ord.status === 'Preparando' && (
                                    <button
                                      onClick={() => updateOrderStatus(ord.id, 'Pronto')}
                                      className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-2xs transition-all flex items-center justify-center gap-1.5 uppercase tracking-wider cursor-pointer"
                                    >
                                      <CheckCircle2 size={13} /> Marcar Pronto
                                    </button>
                                  )}

                                  {(ord.status === 'Pronto' || ord.status === 'Saiu para Entrega') && (
                                    <div className="space-y-1">
                                      {ord.tipoPedido === 'delivery' ? (
                                        <>
                                          {!ord.saiuParaEntrega && ord.status !== 'Saiu para Entrega' ? (
                                            <button
                                              onClick={() => markOutForDelivery(ord.id)}
                                              className="w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg shadow-2xs transition-all flex items-center justify-center gap-1.5 uppercase tracking-wider cursor-pointer"
                                            >
                                              <Truck size={14} /> Saiu para Entrega
                                            </button>
                                          ) : (
                                            <button
                                              onClick={() => openDeliveryFinishModal(ord)}
                                              className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-2xs transition-all flex items-center justify-center gap-1.5 uppercase tracking-wider cursor-pointer animate-pulse"
                                            >
                                              <CheckCircle2 size={14} /> Entregue (Confirmar Pagamento)
                                            </button>
                                          )}

                                          {!ord.saiuParaEntrega && ord.status !== 'Saiu para Entrega' && (
                                            <button
                                              onClick={() => openDeliveryFinishModal(ord)}
                                              className="w-full py-1 bg-stone-800 hover:bg-stone-900 text-stone-200 hover:text-white font-semibold text-[10px] rounded-lg transition-all flex items-center justify-center gap-1 uppercase tracking-wider cursor-pointer"
                                            >
                                              <Check size={12} /> Direto Entregue / Finalizar
                                            </button>
                                          )}
                                        </>
                                      ) : (
                                        <>
                                          <button
                                            onClick={() => sendOrderToPanel(ord.id)}
                                            className={`w-full py-1.5 font-bold text-xs rounded-lg shadow-2xs transition-all flex items-center justify-center gap-1.5 uppercase tracking-wider cursor-pointer ${
                                              !ord.noPainel
                                                ? 'bg-amber-500 hover:bg-amber-600 text-white animate-bounce'
                                                : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300'
                                            }`}
                                          >
                                            <BellRing size={13} /> {ord.noPainel ? 'Re-Chamar no Painel' : 'Chamar no Painel'}
                                          </button>

                                          {!isOrderFullyPaid(ord) ? (
                                            <div className="space-y-1 pt-0.5">
                                              <button
                                                onClick={() => openCashierPaymentModal(ord)}
                                                className="w-full py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-lg shadow-2xs transition-all flex items-center justify-center gap-1.5 uppercase tracking-wider cursor-pointer"
                                              >
                                                <Banknote size={13} /> Receber no Caixa
                                              </button>
                                              <button
                                                onClick={() => updateOrderStatus(ord.id, 'Entregue')}
                                                className="w-full py-1 bg-stone-800 hover:bg-stone-900 text-stone-300 hover:text-white font-semibold text-[10px] rounded-lg transition-all flex items-center justify-center gap-1 uppercase tracking-wider cursor-pointer"
                                              >
                                                <Check size={12} /> Entregar (Sem Cobrar)
                                              </button>
                                            </div>
                                          ) : (
                                            <button
                                              onClick={() => updateOrderStatus(ord.id, 'Entregue')}
                                              className="w-full py-1 bg-stone-900 hover:bg-black text-white font-bold text-[11px] rounded-lg shadow-2xs transition-all flex items-center justify-center gap-1.5 uppercase tracking-wider cursor-pointer"
                                            >
                                              <Check size={13} /> Entregar / Concluir
                                            </button>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  )}

                                  {/* Print receipt buttons (Visible when expanded) */}
                                  {isExpanded &&
                                    (settings.impressoras?.pedidos?.modo !== 'desativado' || settings.impressoras?.cozinha?.modo !== 'desativado') && (
                                      <div className="grid grid-cols-2 gap-1 pt-0.5">
                                        {settings.impressoras?.pedidos?.modo !== 'desativado' && (
                                          <button
                                            onClick={() => printOrderReceipt(ord, settings, 'pedidos')}
                                            className="w-full py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-[10px] rounded transition-all flex items-center justify-center gap-0.5 border border-amber-200 cursor-pointer"
                                            title="Imprimir Pedido"
                                          >
                                            <Printer size={11} /> Caixa
                                          </button>
                                        )}
                                        {settings.impressoras?.cozinha?.modo !== 'desativado' && (
                                          <button
                                            onClick={() => printOrderReceipt(ord, settings, 'cozinha')}
                                            className="w-full py-1 bg-orange-50 hover:bg-orange-100 text-orange-900 font-semibold text-[10px] rounded transition-all flex items-center justify-center gap-0.5 border border-orange-200 cursor-pointer"
                                            title="Imprimir Cozinha"
                                          >
                                            <Printer size={11} /> Cozinha
                                          </button>
                                        )}
                                      </div>
                                    )}

                                  {/* Details & Expand Toggle */}
                                  <div className="grid grid-cols-2 gap-1 pt-0.5">
                                    <button
                                      onClick={() => setSelectedOrder(ord)}
                                      className="py-0.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-medium text-[10px] rounded transition-all flex items-center justify-center gap-1 border border-stone-200 cursor-pointer"
                                    >
                                      <Eye size={11} /> Detalhes
                                    </button>

                                    <button
                                      onClick={() => toggleOrderExpand(ord.id)}
                                      className="py-0.5 bg-stone-50 hover:bg-stone-100 text-stone-600 font-medium text-[10px] rounded transition-all flex items-center justify-center gap-1 border border-stone-200 cursor-pointer"
                                    >
                                      {isExpanded ? (
                                        <>
                                          <ChevronUp size={11} /> Menos
                                        </>
                                      ) : (
                                        <>
                                          <ChevronDown size={11} /> Itens ({ord.itens.length})
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
        </div>
      ) : (
        /* Full Table View */
        <div className="bg-white rounded-xl border border-stone-200/90 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200/80 text-[11px] font-semibold text-stone-500 uppercase tracking-widest bg-[#FAF8F5]">
                  <th className="py-3.5 px-6">Nº Pedido</th>
                  <th className="py-3.5 px-6">Cliente</th>
                  <th className="py-3.5 px-6">Itens</th>
                  <th className="py-3.5 px-6">Total</th>
                  <th className="py-3.5 px-6">Pagamento</th>
                  <th className="py-3.5 px-6">Status</th>
                  <th className="py-3.5 px-6">Data</th>
                  <th className="py-3.5 px-6 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-xs">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-stone-400">
                      Nenhum pedido encontrado.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-[#FAF8F5]/60 transition-colors">
                      <td className="py-4 px-6 font-serif font-bold text-[#D94B2B] text-base">{ord.senha}</td>
                      <td className="py-4 px-6">
                        <div className="font-semibold text-stone-900">{ord.cliente}</div>
                        {ord.whatsapp && (
                          <div className="flex items-center gap-1 text-[11px] text-stone-500 mt-0.5">
                            <Phone size={11} className="text-stone-400" />
                            <span>{ord.whatsapp}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-6 text-stone-700 font-medium">
                        {ord.itens.reduce((sum, item) => sum + item.quantidade, 0)} item(s)
                      </td>
                      <td className="py-4 px-6 font-serif font-bold text-stone-900">
                        R$ {ord.total.toFixed(2).replace('.', ',')}
                      </td>
                      <td className="py-4 px-6">
                        <span className="font-semibold text-stone-800">
                          {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                        </span>
                      </td>
                      <td className="py-4 px-6">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-[11px] font-bold border ${getStatusBadgeClass(
                            ord.status
                          )}`}
                        >
                          {ord.status}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-stone-500 font-mono text-[11px]">{ord.dataCriacao}</td>
                      <td className="py-4 px-6 text-right space-x-2">
                        {ord.status === 'Aguardando Pagamento' && (
                          <button
                            onClick={() => openCashierPaymentModal(ord)}
                            className={`px-3 py-1.5 font-bold text-[11px] rounded-lg shadow-2xs transition-colors inline-flex items-center gap-1 ${
                              (ord.formaPagamentoDetalhe === 'Pagamento PIX Transferência' || Boolean(ord.pixTransferenciaInfo))
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                            }`}
                          >
                            {(ord.formaPagamentoDetalhe === 'Pagamento PIX Transferência' || Boolean(ord.pixTransferenciaInfo)) ? (
                              <>
                                <Building2 size={13} /> Confirmar PIX
                              </>
                            ) : (
                              <>
                                <Banknote size={13} /> Receber
                              </>
                            )}
                          </button>
                        )}
                        {settings.impressoras?.pedidos?.modo !== 'desativado' && (
                          <button
                            onClick={() => printOrderReceipt(ord, settings, 'pedidos')}
                            className="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-[11px] rounded-lg border border-amber-200 transition-colors inline-flex items-center gap-1"
                            title="Imprimir Pedido (Caixa)"
                          >
                            <Printer size={13} /> Imp. Pedido
                          </button>
                        )}
                        {settings.impressoras?.cozinha?.modo !== 'desativado' && (
                          <button
                            onClick={() => printOrderReceipt(ord, settings, 'cozinha')}
                            className="px-2.5 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-900 font-semibold text-[11px] rounded-lg border border-orange-200 transition-colors inline-flex items-center gap-1"
                            title="Imprimir P/ Cozinha"
                          >
                            <Printer size={13} /> Imp. P/ Cozinha
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedOrder(ord)}
                          className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-[11px] rounded-lg transition-colors inline-flex items-center gap-1"
                        >
                          <Eye size={13} /> Ver
                        </button>
                        <button
                          onClick={() => deleteOrder(ord.id)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors inline-flex items-center"
                          title="Excluir pedido"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Order Details Modal */}
      {selectedOrder && (
        <div
          onClick={() => {
            setSelectedOrder(null);
            setIsEditingPayment(false);
          }}
          className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FDFCFB] rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-stone-200 relative space-y-6 max-h-[90vh] overflow-y-auto cursor-default"
          >
            <button
              onClick={() => {
                setSelectedOrder(null);
                setIsEditingPayment(false);
              }}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 p-1 rounded-lg"
            >
              <X size={18} />
            </button>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-serif font-black text-3xl text-[#D94B2B]">{selectedOrder.senha}</span>
                <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-950 font-mono font-bold text-xs border border-amber-300">
                  Localizador: {getOrderCodigoLocalizador(selectedOrder)}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${getStatusBadgeClass(
                    selectedOrder.status
                  )}`}
                >
                  {selectedOrder.status}
                </span>
              </div>
              <p className="text-xs text-stone-500">
                Criado em: <span className="font-mono">{selectedOrder.dataCriacao}</span>
              </p>
            </div>

            <div className="p-4 bg-[#FAF8F5] rounded-xl border border-stone-200/80 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-stone-900 uppercase tracking-wider">Dados do Cliente:</p>
                <div className="flex items-center gap-1.5">
                  {selectedOrder.isAgendado && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase bg-purple-100 text-purple-900 border border-purple-300">
                      📅 Agendado ({selectedOrder.agendadoPara || 'Abertura'})
                    </span>
                  )}
                  {selectedOrder.tipoPedido && (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      selectedOrder.tipoPedido === 'delivery' ? 'bg-amber-100 text-amber-900 border border-amber-200' : 'bg-stone-200 text-stone-800'
                    }`}>
                      {selectedOrder.tipoPedido === 'delivery' ? '🛵 Delivery (Entrega)' : '🏪 Retirada / Balcão'}
                    </span>
                  )}
                </div>
              </div>
              <p className="text-sm font-serif font-bold text-stone-800">{selectedOrder.cliente}</p>
              {selectedOrder.whatsapp && (
                <p className="text-xs text-stone-600 flex items-center gap-1.5">
                  <Phone size={13} className="text-stone-400" />
                  <span>{selectedOrder.whatsapp}</span>
                </p>
              )}

              {selectedOrder.enderecoEntrega && (
                <div className="mt-2 p-3 bg-amber-50/90 border border-amber-200/90 rounded-xl text-xs text-amber-950 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-amber-900 flex items-center gap-1.5 text-xs">
                      <MapPin size={14} className="text-amber-700" /> Endereço de Entrega:
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isEditingAddress ? (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditingAddress(selectedOrder)}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-lg text-[10px] shadow-2xs transition-all cursor-pointer"
                            title="Editar Endereço"
                          >
                            <Edit3 size={10} />
                            <span>Editar</span>
                          </button>
                          <a
                            href={getGoogleMapsUrl(selectedOrder.enderecoEntrega, settings.enderecoLoja)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-[10px] shadow-2xs transition-all cursor-pointer"
                            title="Abrir no Google Maps (Endereço Completo)"
                          >
                            <Navigation size={10} />
                            <span>Google Maps</span>
                          </a>
                        </>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={saveEditedAddress}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[10px] shadow-2xs transition-all cursor-pointer"
                          >
                            Salvar
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsEditingAddress(false)}
                            className="px-2 py-1 bg-stone-300 hover:bg-stone-400 text-stone-800 font-bold rounded-lg text-[10px] transition-all cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {!isEditingAddress ? (
                    <>
                      <p className="font-semibold text-stone-900">
                        {selectedOrder.enderecoEntrega.rua}, Nº {selectedOrder.enderecoEntrega.numero} - {selectedOrder.enderecoEntrega.bairro}
                      </p>
                      {selectedOrder.enderecoEntrega.cidade && <p><span className="font-semibold">Cidade:</span> {selectedOrder.enderecoEntrega.cidade}</p>}
                      {selectedOrder.enderecoEntrega.cep && <p><span className="font-semibold">CEP:</span> {selectedOrder.enderecoEntrega.cep}</p>}
                      {selectedOrder.enderecoEntrega.complemento && <p><span className="font-semibold">Complemento:</span> {selectedOrder.enderecoEntrega.complemento}</p>}
                    </>
                  ) : (
                    <div className="space-y-2 pt-1 border-t border-amber-200/80">
                      <div className="grid grid-cols-3 gap-2">
                        <div className="col-span-2">
                          <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Rua / Logradouro</label>
                          <input
                            type="text"
                            value={editAddrRua}
                            onChange={(e) => setEditAddrRua(e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-amber-300 rounded-md text-xs text-stone-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Número</label>
                          <input
                            type="text"
                            value={editAddrNumero}
                            onChange={(e) => setEditAddrNumero(e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-amber-300 rounded-md text-xs text-stone-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Bairro</label>
                          <input
                            type="text"
                            value={editAddrBairro}
                            onChange={(e) => setEditAddrBairro(e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-amber-300 rounded-md text-xs text-stone-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Cidade</label>
                          <input
                            type="text"
                            value={editAddrCidade}
                            onChange={(e) => setEditAddrCidade(e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-amber-300 rounded-md text-xs text-stone-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                            placeholder="Ex: São Vicente, Santos..."
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-amber-900 mb-0.5">CEP</label>
                          <input
                            type="text"
                            value={editAddrCep}
                            onChange={(e) => setEditAddrCep(e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-amber-300 rounded-md text-xs text-stone-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-amber-900 mb-0.5">Complemento</label>
                          <input
                            type="text"
                            value={editAddrComplemento}
                            onChange={(e) => setEditAddrComplemento(e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-amber-300 rounded-md text-xs text-stone-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedOrder.enderecoEntrega.taxaEntrega > 0 && !isEditingAddress && (
                    <p className="font-bold text-amber-900 pt-0.5 border-t border-amber-200/60">
                      Taxa de Entrega: R$ {selectedOrder.enderecoEntrega.taxaEntrega.toFixed(2).replace('.', ',')}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <p className="text-xs font-semibold text-stone-600 uppercase tracking-wider">Itens do Pedido</p>
              <div className="divide-y divide-stone-100 border-y border-stone-100 py-2 space-y-2">
                {selectedOrder.itens.map((item) => {
                  const compUnit = getOrderItemComplementsUnitPrice(item);
                  const itemTotal = getOrderItemTotal(item);
                  const qty = Number(item.quantidade) || 1;
                  const baseUnit = Number(item.precoUnitario || 0);

                  return (
                    <div key={item.id} className="pt-2.5 first:pt-0 space-y-1">
                      <div className="flex justify-between items-start text-xs font-semibold text-stone-900">
                        <span className="flex items-center gap-1.5 flex-wrap">
                          <span>{qty}x {item.nomeProduto}</span>
                          {item.isCombo && (
                            <span className="text-[10px] font-bold bg-violet-100 text-violet-900 px-1.5 py-0.2 rounded-full border border-violet-200 flex items-center gap-0.5">
                              <Layers size={10} /> Combo
                            </span>
                          )}
                        </span>
                        <span className="font-mono font-bold text-stone-900 shrink-0 ml-2">
                          R$ {itemTotal.toFixed(2).replace('.', ',')}
                        </span>
                      </div>

                      {compUnit > 0 && (
                        <div className="flex justify-between text-[11px] text-stone-500 pl-2">
                          <span>Valor base ({qty}x R$ {baseUnit.toFixed(2).replace('.', ',')})</span>
                          <span className="font-mono">R$ {(baseUnit * qty).toFixed(2).replace('.', ',')}</span>
                        </div>
                      )}

                      {item.isCombo && item.comboSubItens && item.comboSubItens.length > 0 && (
                        <div className="p-2 bg-violet-50/70 rounded-lg border border-violet-200/80 space-y-1 text-[11px]">
                          {item.comboSubItens.map((sub, sIdx) => (
                            <div key={sIdx} className="text-stone-800">
                              <strong>• {sub.quantidade}x {sub.nomeProduto}</strong>
                              {sub.ingredientesRemovidos && sub.ingredientesRemovidos.length > 0 && (
                                <p className="text-rose-600 pl-3">Sem: {sub.ingredientesRemovidos.join(', ')}</p>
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

                      {item.ingredientesRemovidos.length > 0 && (
                        <p className="text-[11px] text-rose-600 pl-2">Sem: {item.ingredientesRemovidos.join(', ')}</p>
                      )}

                      {item.complementosSelecionados.length > 0 && (
                        <div className="pl-2 space-y-0.5 pt-0.5">
                          {item.complementosSelecionados.map((c, cIdx) => {
                            const cp = Number(c.preco || 0);
                            const totalComp = cp * qty;
                            return (
                              <div key={cIdx} className="flex justify-between items-center text-[11px] text-stone-600">
                                <span>
                                  + {c.ingredienteNome}
                                  {qty > 1 && cp > 0 && (
                                    <span className="text-[10px] text-stone-400"> ({qty}x R$ {cp.toFixed(2).replace('.', ',')})</span>
                                  )}
                                  {c.grupoNome && (
                                    <span className="text-[10px] text-stone-400"> ({c.grupoNome})</span>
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

                      {item.observacao && (
                        <p className="text-[11px] text-amber-700 italic pl-2">Obs: "{item.observacao}"</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {selectedOrder.complementosPedido && selectedOrder.complementosPedido.length > 0 && (
              <div className="space-y-1.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200/80">
                <h4 className="text-xs font-bold text-amber-950 flex items-center gap-1.5 uppercase tracking-wide">
                  <span>🛍️ Complementos da Sacola / Final do Pedido</span>
                </h4>
                <div className="divide-y divide-amber-200/50">
                  {selectedOrder.complementosPedido.map((c, cIdx) => {
                    const qty = Number(c.quantidade) || 1;
                    const price = Number(c.preco) || 0;
                    return (
                      <div key={cIdx} className="py-1.5 flex justify-between items-center text-xs">
                        <div className="space-y-0.5">
                          <span className="font-semibold text-stone-900">
                            {qty > 1 ? `${qty}x ` : ''}{c.ingredienteNome || c.nome}
                          </span>
                          {c.grupoNome && (
                            <span className="text-[10px] text-stone-500 block">
                              Grupo: {c.grupoNome}
                            </span>
                          )}
                        </div>
                        <span className="font-mono font-medium text-stone-700">
                          {price > 0 ? `R$ ${(price * qty).toFixed(2).replace('.', ',')}` : 'R$ 0,00'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-between items-center text-sm font-serif font-bold text-stone-900 pt-2 border-t border-stone-200">
              <span>Total do Pedido:</span>
              <span className="text-lg">R$ {selectedOrder.total.toFixed(2).replace('.', ',')}</span>
            </div>

            {/* Payment Method Info & Editing */}
            <div className="p-3.5 bg-[#FAF8F5] rounded-xl border border-stone-200/90 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold text-stone-500 uppercase tracking-wider">Forma de Pagamento:</p>
                  <p className="text-xs font-bold text-stone-900">
                    {selectedOrder.formaPagamentoDetalhe || selectedOrder.metodoPagamento || 'A combinar'}
                  </p>
                  {selectedOrder.trocoPara && (
                    <p className="text-[11px] font-semibold text-amber-800">
                      Troco para: R$ {selectedOrder.trocoPara}
                    </p>
                  )}
                  <span
                    className={`inline-block mt-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      isOrderFullyPaid(selectedOrder)
                        ? 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                        : 'bg-amber-100 text-amber-900 border border-amber-200'
                    }`}
                  >
                    {isOrderFullyPaid(selectedOrder)
                      ? 'NÃO COBRAR - PEDIDO PAGO'
                      : `COBRAR DO CLIENTE (${selectedOrder.formaPagamentoDetalhe || selectedOrder.metodoPagamento})`}
                  </span>

                  {selectedOrder.trocaFormaPagamento && (
                    <div className="mt-2 p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-950 flex flex-col gap-2">
                      <div className="flex items-start gap-2">
                        <RefreshCw size={14} className="text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-extrabold block">🔄 Forma alterada pelo cliente às {selectedOrder.trocaFormaPagamento.dataHora}:</span>
                          <span className="text-[11px] block text-stone-700">
                            De: <span className="line-through">{selectedOrder.trocaFormaPagamento.formaAntiga}</span> ➔ Para: <strong>{selectedOrder.trocaFormaPagamento.novaForma}</strong>
                          </span>
                          <span className="text-[11px] font-bold text-amber-900 block mt-0.5">
                            ⚠️ ATENÇÃO: PAGAMENTO PENDENTE DE RECEBIMENTO (R$ {selectedOrder.total.toFixed(2).replace('.', ',')})!
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-amber-200/80">
                        <button
                          type="button"
                          onClick={() => {
                            printOrderReceipt(selectedOrder, settings, 'pedidos', true);
                            if (!selectedOrder.trocaFormaPagamento?.visualizado) {
                              dismissTrocaFormaPagamento(selectedOrder.id);
                            }
                          }}
                          className="px-2.5 py-1 bg-stone-900 hover:bg-stone-800 text-amber-400 font-bold text-[11px] rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Printer size={12} />
                          <span>Imprimir Novamente</span>
                        </button>
                        {!selectedOrder.trocaFormaPagamento.visualizado && (
                          <button
                            type="button"
                            onClick={() => dismissTrocaFormaPagamento(selectedOrder.id)}
                            className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] rounded-lg cursor-pointer transition-colors"
                          >
                            Ciente (Sem Imprimir)
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {!isEditingPayment && (
                  <button
                    onClick={() => handleOpenEditPayment(selectedOrder)}
                    className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg shadow-2xs transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Edit3 size={12} />
                    <span>Alterar Forma de Pagamento</span>
                  </button>
                )}
              </div>

              {/* Inline Editor for Payment Method */}
              {isEditingPayment && (
                <div className="mt-3 pt-3 border-t border-stone-200/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1">
                      <Edit3 size={13} /> Editar Forma de Pagamento
                    </span>
                    <button
                      onClick={() => setIsEditingPayment(false)}
                      className="text-stone-400 hover:text-stone-600 text-xs font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold text-stone-600 uppercase">Selecione o Método:</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {[
                        { key: 'PIX', label: 'PIX' },
                        { key: 'Dinheiro', label: 'Dinheiro' },
                        { key: 'Credito', label: 'Crédito' },
                        { key: 'Debito', label: 'Débito' },
                      ].map((m) => (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => {
                            const methodKey = m.key as any;
                            setEditMethod(methodKey);
                            if (methodKey === 'PIX') {
                              setEditDetail('PIX');
                              setEditTroco('');
                            } else if (methodKey === 'Credito') {
                              setEditDetail('Cartão de Crédito');
                              setEditTroco('');
                            } else if (methodKey === 'Debito') {
                              setEditDetail('Cartão de Débito');
                              setEditTroco('');
                            } else if (methodKey === 'Dinheiro') {
                              setEditDetail(editTroco ? `Dinheiro (Troco para R$ ${editTroco})` : 'Dinheiro');
                            }
                          }}
                          className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all border text-center cursor-pointer ${
                            editMethod === m.key
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {editMethod === 'Dinheiro' && (
                    <div>
                      <label className="block text-[10px] font-bold text-stone-600 uppercase mb-1">
                        Troco para quanto? (R$):
                      </label>
                      <input
                        type="text"
                        value={editTroco}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditTroco(val);
                          setEditDetail(val ? `Dinheiro (Troco para R$ ${val})` : 'Dinheiro');
                        }}
                        placeholder="Ex: 50,00 (deixe em branco se sem troco)"
                        className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium focus:ring-1 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] font-bold text-stone-600 uppercase mb-1">
                      Rótulo na Comanda Impressa:
                    </label>
                    <input
                      type="text"
                      value={editDetail}
                      onChange={(e) => setEditDetail(e.target.value)}
                      placeholder="Ex: Cartão de Crédito na Entrega"
                      className="w-full px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium focus:ring-1 focus:ring-amber-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="editIsPaidCheck"
                      checked={editIsPaid}
                      onChange={(e) => setEditIsPaid(e.target.checked)}
                      className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                    />
                    <label htmlFor="editIsPaidCheck" className="text-xs font-bold text-stone-800 cursor-pointer">
                      Marcar como PAGO (NÃO COBRAR na Entrega)
                    </label>
                  </div>

                  <button
                    onClick={handleSavePaymentMethod}
                    className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-lg shadow-2xs transition-colors flex items-center justify-center gap-1.5 uppercase tracking-wider cursor-pointer"
                  >
                    <Check size={14} /> Salvar Nova Forma de Pagamento
                  </button>
                </div>
              )}
            </div>

            {selectedOrder.status === 'Aguardando Pagamento' && (
              <div className="p-4 bg-amber-50 rounded-xl border border-amber-200/90 space-y-3">
                <div className="flex items-center gap-2 text-amber-900 font-semibold text-xs">
                  <Banknote size={18} className="text-amber-700" />
                  <span>Pedido aguardando pagamento no caixa</span>
                </div>
                <button
                  onClick={() => {
                    const ord = selectedOrder;
                    setSelectedOrder(null);
                    openCashierPaymentModal(ord);
                  }}
                  className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-lg shadow-2xs transition-all flex items-center justify-center gap-2 uppercase tracking-wider"
                >
                  <Banknote size={16} /> Receber Pagamento no Caixa
                </button>
              </div>
            )}

            {(settings.impressoras?.pedidos?.modo !== 'desativado' || settings.impressoras?.cozinha?.modo !== 'desativado') && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {settings.impressoras?.pedidos?.modo !== 'desativado' && (
                  <button
                    onClick={() => printOrderReceipt(selectedOrder, settings, 'pedidos')}
                    className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg shadow-2xs transition-all flex items-center justify-center gap-2 uppercase tracking-wider"
                  >
                    <Printer size={16} /> Imprimir Pedido
                  </button>
                )}
                {settings.impressoras?.cozinha?.modo !== 'desativado' && (
                  <button
                    onClick={() => printOrderReceipt(selectedOrder, settings, 'cozinha')}
                    className="w-full py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs rounded-lg shadow-2xs transition-all flex items-center justify-center gap-2 uppercase tracking-wider"
                  >
                    <Printer size={16} /> Imprimir P/ Cozinha
                  </button>
                )}
              </div>
            )}

            {/* Quick Status Action Buttons */}
            <div className="space-y-2 pt-2">
              <p className="text-[10px] font-semibold text-stone-500 uppercase tracking-widest">
                Mudar Status Rapidamente
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(['Pago', 'Preparando', 'Pronto', 'Saiu para Entrega', 'Entregue', 'Cancelado'] as OrderStatus[]).map((st) => (
                  <button
                    key={st}
                    onClick={() => {
                      const extra: Partial<Order> = {};
                      if (st === 'Saiu para Entrega' || st === 'Entregue') {
                        extra.saiuParaEntrega = true;
                      }
                      if (st === 'Pago') {
                        extra.pagamentoPendente = false;
                        if (
                          selectedOrder.formaPagamentoDetalhe?.toLowerCase() === 'pagar no caixa' ||
                          selectedOrder.formaPagamentoDetalhe?.toLowerCase() === 'pagar na coleta'
                        ) {
                          extra.formaPagamentoDetalhe = 'Pago no Caixa';
                        }
                      }
                      updateOrderStatus(selectedOrder.id, st, extra);
                      setSelectedOrder({ ...selectedOrder, status: st, ...extra });
                    }}
                    disabled={selectedOrder.status === st}
                    className={`py-2 px-3 rounded-lg font-semibold text-xs transition-colors border ${
                      selectedOrder.status === st
                        ? 'bg-stone-900 text-white border-stone-900 cursor-default'
                        : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Prominent Payment Change Alert Modal with Reprint Prompt */}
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
                      setSelectedOrder(trocaOrder);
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
                      setSelectedOrder(trocaOrder);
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
                  O cliente fez o pedido para transferir diretamente na conta da loja. Confira o extrato bancário ou comprovante e clique em <strong>Confirmar Pagamento</strong>.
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
                      Certifique-se de que a transferência no valor de <strong>R$ {paymentModalOrder.total.toFixed(2).replace('.', ',')}</strong> foi efetuada pelo cliente para a conta da loja antes de aprovar.
                    </p>
                    <div className="bg-white p-2.5 rounded-lg border border-emerald-200 text-[11px] space-y-1 text-stone-800 font-medium">
                      <div>Chave PIX: <span className="font-mono font-bold text-stone-900">{paymentModalOrder.pixTransferenciaInfo?.chave || settings.pixTransferenciaChave || 'Chave da loja'}</span></div>
                      <div>Favorecido: <strong className="text-stone-900">{paymentModalOrder.pixTransferenciaInfo?.nome || settings.pixTransferenciaNome || settings.nomeLoja}</strong></div>
                      <div>Banco: <strong className="text-stone-900">{paymentModalOrder.pixTransferenciaInfo?.banco || settings.pixTransferenciaBanco || 'Banco cadastrado'}</strong></div>
                    </div>
                    <p className="text-[10px] text-emerald-700 font-semibold pt-0.5">
                      ✓ Clique abaixo para marcar o pedido como PAGO manualmente e liberar o preparo.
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

      {/* Delivery Finish & Payment Confirmation Modal */}
      {deliveryModalOrder && (
        <div
          onClick={() => setDeliveryModalOrder(null)}
          className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-200 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FDFCFB] rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 relative space-y-5 max-h-[90vh] overflow-y-auto cursor-default"
          >
            <button
              onClick={() => setDeliveryModalOrder(null)}
              className="absolute top-4 right-4 text-stone-400 hover:text-stone-600 p-1 rounded-lg cursor-pointer"
            >
              <X size={18} />
            </button>

            {/* Header */}
            <div className="flex items-center gap-3 border-b border-stone-200/80 pb-4">
              <div className="p-3 bg-emerald-100 text-emerald-800 rounded-xl">
                <Truck size={24} />
              </div>
              <div>
                <h3 className="font-serif font-bold text-lg text-stone-900 leading-tight">
                  Confirmar Entrega do Pedido
                </h3>
                <p className="text-xs text-stone-500 font-medium">
                  Pedido <span className="font-bold text-[#D94B2B]">{deliveryModalOrder.senha}</span> (Localizador: <span className="font-mono font-bold text-amber-800">{getOrderCodigoLocalizador(deliveryModalOrder)}</span>) • {deliveryModalOrder.cliente}
                </p>
              </div>
            </div>

            {/* Address & Info */}
            <div className="p-3 bg-amber-50/80 border border-amber-200/90 rounded-xl space-y-1 text-xs text-amber-950">
              <p className="font-bold text-amber-900 flex items-center gap-1">
                <MapPin size={12} className="text-amber-700" /> Endereço de Entrega:
              </p>
              {deliveryModalOrder.enderecoEntrega ? (
                <p className="font-medium">
                  {deliveryModalOrder.enderecoEntrega.rua}, {deliveryModalOrder.enderecoEntrega.numero} - {deliveryModalOrder.enderecoEntrega.bairro}
                  {deliveryModalOrder.enderecoEntrega.cidade ? `, ${deliveryModalOrder.enderecoEntrega.cidade}` : ''}
                </p>
              ) : (
                <p className="italic text-amber-800">Endereço não informado / Entrega rápida</p>
              )}
            </div>

            {/* Order Total & Current Recorded Payment */}
            <div className="p-3 bg-stone-100 rounded-xl border border-stone-200 flex items-center justify-between text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-stone-500 block">Total do Pedido</span>
                <span className="font-serif font-extrabold text-stone-900 text-base">
                  R$ {deliveryModalOrder.total.toFixed(2).replace('.', ',')}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-stone-500 block">Marcado Originalmente</span>
                <span className="font-bold text-stone-800 bg-white px-2 py-0.5 rounded border border-stone-200">
                  {deliveryModalOrder.formaPagamentoDetalhe || deliveryModalOrder.metodoPagamento || 'A combinar'}
                </span>
              </div>
            </div>

            {/* Confirm or Change Payment Method */}
            <div className="space-y-3 pt-1">
              <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider">
                Confirmar / Ajustar Forma de Pagamento Real:
              </label>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: 'PIX', label: 'PIX (Chave/QR)', desc: 'Pix na entrega' },
                  { key: 'Dinheiro', label: 'Dinheiro', desc: 'Em espécie' },
                  { key: 'Credito', label: 'Cartão Crédito', desc: 'Maquininha' },
                  { key: 'Debito', label: 'Cartão Débito', desc: 'Maquininha' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      const methodKey = m.key as any;
                      setDelivPaymentMethod(methodKey);
                      if (methodKey === 'PIX') {
                        setDelivPaymentDetail('PIX via Chave / QR');
                        setDelivTrocoPara('');
                      } else if (methodKey === 'Credito') {
                        setDelivPaymentDetail('Cartão de Crédito na Entrega');
                        setDelivTrocoPara('');
                      } else if (methodKey === 'Debito') {
                        setDelivPaymentDetail('Cartão de Débito na Entrega');
                        setDelivTrocoPara('');
                      } else if (methodKey === 'Dinheiro') {
                        setDelivPaymentDetail(delivTrocoPara ? `Dinheiro (Troco para R$ ${delivTrocoPara})` : 'Dinheiro em Espécie');
                      }
                    }}
                    className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer flex flex-col justify-between ${
                      delivPaymentMethod === m.key
                        ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                        : 'bg-white text-stone-800 border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <span className="text-xs font-bold">{m.label}</span>
                    <span className={`text-[10px] ${delivPaymentMethod === m.key ? 'text-amber-100' : 'text-stone-400'}`}>
                      {m.desc}
                    </span>
                  </button>
                ))}
              </div>

              {delivPaymentMethod === 'Dinheiro' && (
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-stone-700 uppercase">
                    Troco fornecido para R$:
                  </label>
                  <input
                    type="text"
                    value={delivTrocoPara}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDelivTrocoPara(val);
                      setDelivPaymentDetail(val ? `Dinheiro (Troco para R$ ${val})` : 'Dinheiro em Espécie');
                    }}
                    placeholder="Ex: 50,00"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs font-medium focus:ring-1 focus:ring-amber-500 focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-stone-700 uppercase">
                  Descrição / Observação do Pagamento:
                </label>
                <input
                  type="text"
                  value={delivPaymentDetail}
                  onChange={(e) => setDelivPaymentDetail(e.target.value)}
                  placeholder="Ex: Pagou no PIX chave telefone na entrega"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs font-medium focus:ring-1 focus:ring-amber-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="delivConfirmPaidCheck"
                  checked={delivConfirmPaid}
                  onChange={(e) => setDelivConfirmPaid(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <label htmlFor="delivConfirmPaidCheck" className="text-xs font-bold text-stone-800 cursor-pointer">
                  Confirmar que o valor de R$ {deliveryModalOrder.total.toFixed(2).replace('.', ',')} foi COBRADO
                </label>
              </div>
            </div>

            {/* Buttons */}
            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={handleConfirmDeliveryFinish}
                className="w-full py-3 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 uppercase tracking-wider cursor-pointer"
              >
                <CheckCircle2 size={16} /> Confirmar Pagamento e Concluir Pedido
              </button>
              <button
                type="button"
                onClick={() => setDeliveryModalOrder(null)}
                className="w-full py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-xs rounded-xl transition-all text-center cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
