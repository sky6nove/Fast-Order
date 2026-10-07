import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { 
  CheckCircle2, 
  Clock, 
  ChefHat, 
  Bike, 
  Package, 
  XCircle, 
  ShoppingBag, 
  MapPin, 
  Phone, 
  Store, 
  ArrowRight,
  AlertCircle,
  QrCode,
  Copy,
  Check,
  CreditCard,
  Banknote,
  MessageCircle,
  Send,
  RefreshCw,
  X,
  AlertTriangle,
  Building2,
  Loader2
} from 'lucide-react';
import { Order, PaymentMethod } from '../types';
import { formatOrderNumber } from '../utils/orderUtils';

interface CustomerTrackingViewProps {
  token: string;
}

export const CustomerTrackingView: React.FC<CustomerTrackingViewProps> = ({ token }) => {
  const { 
    orders, 
    settings, 
    confirmPayment, 
    updateOrderPaymentMethod, 
    sendOrderChatMessage, 
    requestOrderCancellation,
    cancelOrderByCustomerDirectly,
    playCallSound,
    syncOrderDirectly
  } = useStore();

  const [remoteOrder, setRemoteOrder] = useState<Order | null>(null);
  const [isSearchingBackend, setIsSearchingBackend] = useState(true);
  const [backendNotFound, setBackendNotFound] = useState(false);

  const cleanToken = useMemo(() => (token || '').replace(/^#/, '').trim(), [token]);

  // Sempre valida o pedido diretamente no servidor (/api/orders/track/:token) para garantir que não venha de cache/memória antiga do navegador
  useEffect(() => {
    let isMounted = true;
    if (!token) {
      setIsSearchingBackend(false);
      setBackendNotFound(true);
      return;
    }

    const fetchLatestOrder = (showLoader: boolean) => {
      if (showLoader) setIsSearchingBackend(true);
      fetch(`/api/orders/track/${encodeURIComponent(token)}`)
        .then((res) => {
          if (res.status === 404) {
            if (isMounted) {
              setRemoteOrder(null);
              setBackendNotFound(true);
            }
            return null;
          }
          return res.ok ? res.json() : null;
        })
        .then((data) => {
          if (!isMounted || !data) return;
          if (data.success && data.order) {
            setBackendNotFound(false);
            setRemoteOrder(data.order);
            syncOrderDirectly(data.order);
          }
        })
        .catch((err) => {
          console.warn('Erro ao consultar pedido no backend:', err);
        })
        .finally(() => {
          if (isMounted && showLoader) {
            setIsSearchingBackend(false);
          }
        });
    };

    fetchLatestOrder(true);
    const pollInterval = setInterval(() => fetchLatestOrder(false), 4000);

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
    };
  }, [token, syncOrderDirectly]);

  const order = useMemo(() => {
    if (!token || backendNotFound) return null;
    if (remoteOrder) {
      const liveMatch = orders.find((o) => o && o.id === remoteOrder.id);
      return liveMatch || remoteOrder;
    }
    const found = orders.find((o) => {
      if (!o) return false;
      if (o.trackingToken && o.trackingToken === token) return true;
      if (o.id && o.id === token) return true;
      if (o.codigoLocalizador && o.codigoLocalizador.toUpperCase() === token.toUpperCase()) return true;
      return false;
    });
    return found || null;
  }, [orders, token, remoteOrder, backendNotFound]);

  // States for PIX Modal & Payment Switch
  const [showPixModal, setShowPixModal] = useState(false);
  const [pixQrCodeBase64, setPixQrCodeBase64] = useState<string>('');
  const [pixCopyPaste, setPixCopyPaste] = useState<string>('');
  const [pixPaymentId, setPixPaymentId] = useState<string>('');
  const [pixLoading, setPixLoading] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);

  // States for Change Payment Modal
  const [showChangePaymentModal, setShowChangePaymentModal] = useState(false);
  const [newPaymentMethod, setNewPaymentMethod] = useState<'PIX' | 'PixTransferencia' | 'Dinheiro' | 'CartaoCredito' | 'CartaoDebito'>('Dinheiro');
  const [newTrocoPara, setNewTrocoPara] = useState<string>('');
  const [copiedPixTransferChave, setCopiedPixTransferChave] = useState(false);

  // States for Cancellation Request & Chat Modal
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelMotivo, setCancelMotivo] = useState('');
  const [showChatModal, setShowChatModal] = useState(false);
  const [chatInputText, setChatInputText] = useState('');

  const chatMessagesEndRef = useRef<HTMLDivElement>(null);

  const isOrderCancelled = Boolean(
    order?.status === 'Cancelado' ||
    order?.solicitacaoCancelamento?.status === 'aceito' ||
    order?.cancellationRequest?.status === 'aprovado'
  );

  useEffect(() => {
    if (isOrderCancelled) {
      setShowPixModal(false);
      setShowChangePaymentModal(false);
    }
  }, [isOrderCancelled]);

  useEffect(() => {
    if (showChatModal) {
      chatMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [order?.mensagensChat?.length, showChatModal]);

  const handleOpenPixModal = async () => {
    if (!order || isOrderCancelled) return;
    setShowPixModal(true);

    // If order already has a generated real PIX, use it immediately!
    if (order.pixCopiaECola) {
      setPixCopyPaste(order.pixCopiaECola);
      if (order.pixPaymentId) setPixPaymentId(order.pixPaymentId);
      if (order.pixQrCodeBase64) {
        setPixQrCodeBase64(order.pixQrCodeBase64);
      }
      setPixLoading(false);
      return;
    }

    setPixLoading(true);
    setPixPaymentId('');
    setPixQrCodeBase64('');
    setPixCopyPaste('');

    const tokenMp = settings.mercadoPagoToken?.trim() || '';
    try {
      const response = await fetch('/api/mercadopago/create-pix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: tokenMp,
          accessToken: tokenMp,
          amount: order.total,
          description: `Pedido #${order.senha.replace(/^#/, '')} - ${settings.nomeLoja || 'FastOrder'}`,
          payerName: order.cliente || 'Cliente',
          payerEmail: 'cliente@fastorder.com',
          orderId: order.id,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const code = data.copyPaste || data.qrCode || '';
        const payId = String(data.id || data.paymentId || '');
        if (code) {
          setPixPaymentId(payId);
          setPixCopyPaste(code);
          let qrB64 = data.qrCodeBase64 || '';
          if (qrB64.startsWith('data:image/')) {
            setPixQrCodeBase64(qrB64);
          } else if (qrB64) {
            setPixQrCodeBase64(`data:image/png;base64,${qrB64}`);
          }
          const updatedOrder: Order = {
            ...order,
            pixCopiaECola: code,
            pixQrCodeBase64: qrB64 ? (qrB64.startsWith('data:image/') ? qrB64 : `data:image/png;base64,${qrB64}`) : undefined,
            pixPaymentId: payId || undefined,
          };
          syncOrderDirectly(updatedOrder);
          fetch('/api/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order: updatedOrder }),
          }).catch(() => {});
          setPixLoading(false);
          return;
        }
      }
    } catch (err) {
      console.warn('Erro ao gerar PIX online:', err);
    }

    const mockPix = `00020126580014BR.GOV.BCB.PIX0136fastorder-delivery-${Date.now()}520400005303986540${order.total
      .toFixed(2)
      .replace('.', '')}5802BR5915${(settings.nomeLoja || 'FastOrder').slice(0, 15)}6009SAO PAULO62070503***6304`;
    setPixCopyPaste(mockPix);
    setPixLoading(false);
  };

  const handleCopyPix = () => {
    if (!pixCopyPaste) return;
    navigator.clipboard.writeText(pixCopyPaste).then(() => {
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 3000);
    });
  };

  const handleCopyPixTransferChave = (chave: string) => {
    if (!chave) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(chave).catch(() => {});
    }
    setCopiedPixTransferChave(true);
    setTimeout(() => setCopiedPixTransferChave(false), 2500);
  };

  const handleSendWhatsAppProof = () => {
    if (!order) return;
    const rawNumber = settings.whatsappNotificationNumber || settings.telefoneLoja || '';
    const cleanNumber = rawNumber.replace(/\D/g, '');
    let msg = `*COMPROVANTE DE PAGAMENTO PIX TRANSFERÊNCIA*\n\n`;
    msg += `*Pedido:* ${formatOrderNumber(order.senha)}\n`;
    msg += `*Cliente:* ${order.cliente}\n`;
    msg += `*Valor:* R$ ${order.total.toFixed(2).replace('.', ',')}\n\n`;
    msg += `Olá, realizei a transferência PIX para a conta da loja e estou enviando o comprovante em anexo para conferência manual e liberação do meu pedido!\n\n`;
    msg += `Acompanhar pedido: ${window.location.href}`;
    const encoded = encodeURIComponent(msg);
    const targetUrl = cleanNumber.length >= 10
      ? `https://wa.me/55${cleanNumber.startsWith('55') ? cleanNumber.slice(2) : cleanNumber}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
    window.open(targetUrl, '_blank');
  };

  useEffect(() => {
    if (!showPixModal || !order || order.status !== 'Aguardando Pagamento') return;

    const tokenMp = settings.mercadoPagoToken?.trim() || '';
    if (!pixPaymentId || pixPaymentId.startsWith('pix-')) return;

    const interval = setInterval(async () => {
      try {
        const response = await fetch('/api/pix/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: tokenMp, paymentId: pixPaymentId }),
        });
        if (response.ok) {
          const data = await response.json();
          if (data && data.status === 'approved') {
            confirmPayment(order.id, 'PIX Online Aprovado');
            playCallSound?.();
            setShowPixModal(false);
            clearInterval(interval);
          }
        }
      } catch (err) {
        console.warn('Erro ao consultar status do PIX:', err);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [showPixModal, order, pixPaymentId, settings.mercadoPagoToken, confirmPayment, playCallSound]);

  const handleConfirmChangePayment = () => {
    if (!order) return;

    // Se o pedido já estiver concluído ou pago, impede alteração direta sem falar com atendente
    const jaEstaPago = !order.pagamentoPendente && order.status !== 'Aguardando Pagamento';
    if (jaEstaPago) {
      alert('Este pedido já consta como pago no sistema. Para qualquer alteração, por favor envie uma mensagem pelo chat.');
      setShowChangePaymentModal(false);
      return;
    }

    let novaFormaDetalhe = '';
    let novoMetodo: PaymentMethod = 'Caixa';
    // CRÍTICO: Toda troca solicitada pelo cliente no acompanhamento continua estritamente PENDENTE até o recebimento
    const isPendente = true;
    let novoTroco: string | undefined = undefined;

    if (newPaymentMethod === 'PIX') {
      novoMetodo = 'PIX';
      novaFormaDetalhe = 'PIX Online (Aguardando Pagamento)';
    } else if (newPaymentMethod === 'PixTransferencia') {
      novoMetodo = 'PIX';
      novaFormaDetalhe = 'Pagamento PIX Transferência';
    } else if (newPaymentMethod === 'Dinheiro') {
      novoMetodo = 'Caixa';
      novoTroco = newTrocoPara.trim() ? newTrocoPara.trim() : undefined;
      novaFormaDetalhe = novoTroco
        ? `Dinheiro (Troco para R$ ${novoTroco}) - A Cobrar`
        : 'Dinheiro (A Cobrar na Entrega/Balcão)';
    } else if (newPaymentMethod === 'CartaoCredito') {
      novoMetodo = 'Caixa';
      novaFormaDetalhe = 'Cartão de Crédito (Maquininha na Entrega/Balcão)';
    } else if (newPaymentMethod === 'CartaoDebito') {
      novoMetodo = 'Caixa';
      novaFormaDetalhe = 'Cartão de Débito (Maquininha na Entrega/Balcão)';
    }

    // Se trocou para PIX Online ou PIX Transferência, status é 'Aguardando Pagamento'. Se trocou para Dinheiro/Cartão na entrega, libera como 'Pago' com isPendente=true
    let novoStatus = order.status;
    if (newPaymentMethod === 'PIX' || newPaymentMethod === 'PixTransferencia') {
      novoStatus = 'Aguardando Pagamento';
    } else if (order.status === 'Aguardando Pagamento') {
      novoStatus = 'Pago';
    }

    const trocaInfo = {
      formaAntiga: order.formaPagamentoDetalhe || order.metodoPagamento,
      novaForma: novaFormaDetalhe,
      novoTroco,
      dataHora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      visualizado: false,
    };

    updateOrderPaymentMethod(
      order.id,
      novoMetodo,
      novaFormaDetalhe,
      novoTroco,
      novoStatus,
      isPendente,
      undefined,
      trocaInfo
    );

    setShowChangePaymentModal(false);

    if (newPaymentMethod === 'PIX') {
      setTimeout(() => {
        handleOpenPixModal();
      }, 300);
    }
  };

  const isOnlinePaymentConfirmed = Boolean(
    order?.formaPagamentoDetalhe?.toLowerCase().includes('aprovado') ||
    (order as any)?.pagamentoOnlineConfirmado
  );

  const isNotAcceptedByOperator = Boolean(
    order &&
    order.status !== 'Preparando' &&
    order.status !== 'Pronto' &&
    order.status !== 'Saiu para Entrega' &&
    order.status !== 'Entregue' &&
    order.status !== 'Cancelado'
  );

  const isScheduled = Boolean(order?.isAgendado || order?.agendadoPara);
  const isWaitingPayment = order?.status === 'Aguardando Pagamento' || order?.pagamentoPendente === true;

  const isDirectCancellationEligible = Boolean(
    order &&
    !isOrderCancelled &&
    isNotAcceptedByOperator &&
    !isOnlinePaymentConfirmed &&
    (isScheduled || isWaitingPayment)
  );

  const handleConfirmCancelRequest = () => {
    if (!order || !cancelMotivo.trim()) return;

    if (isDirectCancellationEligible) {
      if (cancelOrderByCustomerDirectly) {
        cancelOrderByCustomerDirectly(order.id, cancelMotivo.trim());
      } else {
        requestOrderCancellation(order.id, cancelMotivo.trim(), true);
      }
      setShowCancelModal(false);
      setShowPixModal(false);
      setShowChangePaymentModal(false);
      setCancelMotivo('');
    } else {
      requestOrderCancellation(order.id, cancelMotivo.trim());
      setShowCancelModal(false);
      setShowChatModal(true);
      setCancelMotivo('');
    }
  };

  const handleSendChatMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!order || !chatInputText.trim()) return;

    sendOrderChatMessage(order.id, chatInputText.trim(), 'cliente', order.cliente);
    setChatInputText('');
  };

  const getStatusStep = (orderItem?: Order | null) => {
    if (!orderItem) return 0;
    if (orderItem.status === 'Cancelado') return -1;
    if (orderItem.status === 'Entregue') return 4;
    if (orderItem.status === 'Aguardando Pagamento' || orderItem.status === 'Pago') return 1;

    // Para pedidos de delivery:
    // Se está em Preparando OU se está Pronto mas ainda NÃO saiu para entrega (saiuParaEntrega=false e status!='Saiu para Entrega'),
    // no acompanhamento do cliente deve se manter "Em preparo" (passo 2).
    // Somente quando saiuParaEntrega for true (ou status='Saiu para Entrega') é que avança para o passo 3 ("Saiu p/ Entrega").
    if (orderItem.tipoPedido === 'delivery') {
      if (orderItem.saiuParaEntrega) {
        return 3; // Saiu p/ Entrega
      }
      return 2; // Mantém "Em Preparo" para o cliente
    }

    // Para pedidos de balcão / retirada:
    if (orderItem.status === 'Pronto') return 3;
    if (orderItem.status === 'Preparando') return 2;
    return 1;
  };

  const currentStep = order ? getStatusStep(order) : 0;

  const isPixTransferencia = Boolean(
    order?.formaPagamentoDetalhe?.toLowerCase().includes('transferência') ||
    order?.formaPagamentoDetalhe?.toLowerCase().includes('transferencia') ||
    order?.formaPagamentoDetalhe === 'Pagamento PIX Transferência' ||
    Boolean(order?.pixTransferenciaInfo)
  );

  const isPixOnlineOrder = Boolean(
    !isPixTransferencia && (
      order?.metodoPagamento === 'PIX' ||
      (order?.formaPagamentoDetalhe && /pix/i.test(order.formaPagamentoDetalhe))
    )
  );

  const isPixOrder = isPixOnlineOrder || isPixTransferencia;

  const isPixTransferenciaPending =
    !isOrderCancelled &&
    isPixTransferencia &&
    (order?.status === 'Aguardando Pagamento' || order?.pagamentoPendente === true);

  const isPixPending =
    !isOrderCancelled &&
    isPixOnlineOrder &&
    (order?.status === 'Aguardando Pagamento' || order?.pagamentoPendente === true);

  const isDeliveryPayPending =
    !isOrderCancelled &&
    !isPixOnlineOrder &&
    !isPixTransferencia &&
    Boolean(order?.pagamentoPendente);

  const displayPaymentDetail = useMemo(() => {
    if (!order) return '';
    const raw = order.formaPagamentoDetalhe || order.metodoPagamento || '';
    if (isOrderCancelled) {
      const clean = raw.replace(/\(?\s*Aguardando Pagamento\s*\)?/gi, '').replace(/⏳/g, '').trim();
      return clean ? `${clean} (Cancelado)` : 'PIX Online (Cancelado)';
    }
    return raw;
  }, [order?.formaPagamentoDetalhe, order?.metodoPagamento, isOrderCancelled]);

  const unreadOperatorMessages = (order?.mensagensChat || []).filter((m) => m.remetente === 'operador' && !m.lida).length;

  return (
    <div className="min-h-screen bg-[#F8F7F5] text-stone-900 flex flex-col font-sans antialiased">
      {/* Header Banner */}
      <div className="relative bg-stone-900 text-white py-8 px-4 shadow-md overflow-hidden">
        {settings.bannerUrl && (
          <div className="absolute inset-0 z-0">
            <img 
              src={settings.bannerUrl} 
              alt={settings.nomeLoja} 
              className="w-full h-full object-cover opacity-25 filter blur-xs"
            />
          </div>
        )}
        <div className="relative z-10 max-w-2xl mx-auto flex items-center gap-4">
          {settings.logoUrl ? (
            <img src={settings.logoUrl} alt={settings.nomeLoja} className="w-14 h-14 rounded-full object-cover border-2 border-white/20 shadow-lg bg-white" />
          ) : (
            <div className="w-14 h-14 rounded-full bg-[#D94B2B] text-white flex items-center justify-center font-serif font-bold text-xl shadow-lg">
              {settings.nomeLoja.charAt(0)}
            </div>
          )}
          <div>
            <h1 className="text-xl font-serif font-bold tracking-tight text-white">{settings.nomeLoja}</h1>
            <p className="text-xs text-stone-300 flex items-center gap-1.5 mt-0.5">
              <Store size={13} className="text-[#D94B2B]" />
              <span>Acompanhamento em Tempo Real</span>
            </p>
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="flex-1 max-w-2xl w-full mx-auto p-4 sm:p-6 -mt-4 z-20 space-y-6">
        {!order ? (
          isSearchingBackend ? (
            <div className="bg-white rounded-2xl p-10 shadow-sm border border-stone-200 text-center space-y-4">
              <div className="w-14 h-14 bg-stone-100 text-[#D94B2B] rounded-full flex items-center justify-center mx-auto">
                <Loader2 size={28} className="animate-spin" />
              </div>
              <h2 className="text-base font-serif font-bold text-stone-900">Localizando seu pedido...</h2>
              <p className="text-xs text-stone-500 max-w-xs mx-auto">
                Consultando o status em tempo real. Só um instante...
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-8 shadow-sm border border-stone-200 text-center space-y-4">
              <div className="w-16 h-16 bg-amber-500/10 text-amber-600 rounded-full flex items-center justify-center mx-auto border border-amber-500/20">
                <AlertCircle size={32} />
              </div>
              <h2 className="text-lg font-serif font-bold text-stone-900">Pedido não encontrado</h2>
              <p className="text-xs text-stone-600 max-w-sm mx-auto leading-relaxed">
                O link de acompanhamento pode ter expirado ou o código do pedido é inválido. Verifique o link enviado no seu WhatsApp.
              </p>
              <a 
                href={window.location.origin}
                className="inline-flex items-center gap-2 bg-[#D94B2B] hover:bg-[#b83b1e] text-white px-5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md"
              >
                <span>Voltar ao Início</span>
                <ArrowRight size={14} />
              </a>
            </div>
          )
        ) : (
          <>
            {/* Status Card */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-200 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
                <div>
                  <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">Número do Pedido</span>
                  <h2 className="text-2xl font-serif font-bold text-stone-900">{formatOrderNumber(order.senha)}</h2>
                </div>
                <div className="text-right">
                  <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block">Status Atual</span>
                  {(() => {
                    // Para o cliente de delivery, enquanto não sair para entrega, mantém exibindo "Em preparo"
                    const isDeliveryNotOutYet = order.tipoPedido === 'delivery' && !order.saiuParaEntrega && order.status !== 'Saiu para Entrega' && (order.status === 'Pronto' || order.status === 'Preparando');
                    const isDelivering = order.tipoPedido === 'delivery' && (order.saiuParaEntrega || order.status === 'Saiu para Entrega');
                    const displayBadgeStatus = isOrderCancelled
                      ? 'Cancelado'
                      : isDeliveryNotOutYet
                      ? 'Em Preparo'
                      : isDelivering
                      ? 'Saiu para Entrega'
                      : (order.status === 'Aguardando Pagamento' && isPixTransferencia)
                      ? 'Aguardando Transferência'
                      : (order.status === 'Aguardando Pagamento' && !isPixOrder)
                      ? 'Recebido'
                      : order.status;

                    return (
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold mt-1 ${
                        isOrderCancelled ? 'bg-red-50 text-red-700 border border-red-200' :
                        order.status === 'Entregue' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        (order.status === 'Aguardando Pagamento' && isPixTransferencia) ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' :
                        (order.status === 'Aguardando Pagamento' && isPixOnlineOrder) ? 'bg-amber-50 text-amber-800 border border-amber-300' :
                        (order.status === 'Aguardando Pagamento' && !isPixOrder) || order.status === 'Pago' ? 'bg-emerald-50 text-emerald-800 border border-emerald-300' :
                        isDelivering || order.status === 'Pronto' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                        'bg-stone-100 text-stone-700 border border-stone-200'
                      }`}>
                        {isOrderCancelled && <XCircle size={13} />}
                        {!isOrderCancelled && order.status === 'Entregue' && <CheckCircle2 size={13} />}
                        {!isOrderCancelled && order.status === 'Aguardando Pagamento' && isPixTransferencia && <Building2 size={13} className="text-emerald-700" />}
                        {!isOrderCancelled && order.status === 'Aguardando Pagamento' && isPixOnlineOrder && <Clock size={13} className="text-amber-600" />}
                        {!isOrderCancelled && ((order.status === 'Aguardando Pagamento' && !isPixOrder) || order.status === 'Pago') && <CheckCircle2 size={13} className="text-emerald-600" />}
                        {!isOrderCancelled && order.status === 'Pronto' && !isDeliveryNotOutYet && <ChefHat size={13} />}
                        {!isOrderCancelled && isDelivering && <Bike size={13} />}
                        {!isOrderCancelled && (order.status === 'Preparando' || isDeliveryNotOutYet) && <Clock size={13} />}
                        <span>{displayBadgeStatus}</span>
                      </span>
                    );
                  })()}
                </div>
              </div>

              {/* Status Notice for PIX Transferência Manual */}
              {isPixTransferencia && !isOrderCancelled && (
                isPixTransferenciaPending ? (
                  <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 text-emerald-950 text-xs space-y-3 shadow-2xs">
                    <div className="flex items-start gap-2.5">
                      <div className="p-2 bg-emerald-600 text-white rounded-xl shrink-0 mt-0.5 shadow-2xs">
                        <Building2 size={18} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between flex-wrap gap-1">
                          <span className="font-bold block text-sm text-emerald-950">
                            Dados para Transferência PIX
                          </span>
                          <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full border border-amber-300">
                            Aguardando Aprovação Manual
                          </span>
                        </div>
                        <span className="text-[11px] text-emerald-900 block mt-1">
                          Efetue a transferência no aplicativo do seu banco com os dados abaixo. O operador da loja conferirá o comprovante e marcará seu pedido como pago no sistema.
                        </span>
                      </div>
                    </div>

                    <div className="bg-white p-3.5 rounded-xl border border-emerald-200 space-y-2.5 text-xs">
                      <div className="flex justify-between items-center pb-2 border-b border-stone-100">
                        <span className="text-stone-500 font-medium">Valor exato da transferência:</span>
                        <span className="text-base font-extrabold text-emerald-800 font-mono">
                          R$ {order.total.toFixed(2).replace('.', ',')}
                        </span>
                      </div>

                      {/* Chave PIX */}
                      <div className="space-y-1">
                        <span className="text-[11px] font-bold text-stone-600 block uppercase tracking-wider">
                          Chave PIX da Loja:
                        </span>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-stone-50 p-2.5 rounded-lg border border-stone-200 font-mono text-xs font-bold text-stone-900 break-all select-all">
                            {order.pixTransferenciaInfo?.chave || settings.pixTransferenciaChave || 'Consulte a loja'}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyPixTransferChave(order.pixTransferenciaInfo?.chave || settings.pixTransferenciaChave || '')}
                            className={`px-3 py-2.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all shadow-2xs shrink-0 cursor-pointer ${
                              copiedPixTransferChave
                                ? 'bg-emerald-600 text-white'
                                : 'bg-stone-900 hover:bg-stone-800 text-white'
                            }`}
                          >
                            {copiedPixTransferChave ? <Check size={14} /> : <Copy size={14} />}
                            <span>{copiedPixTransferChave ? 'Copiado!' : 'Copiar Chave'}</span>
                          </button>
                        </div>
                      </div>

                      {/* Favorecido e Banco */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-stone-100 text-[11px]">
                        <div>
                          <span className="text-stone-500 block font-medium">Nome do Favorecido:</span>
                          <strong className="text-stone-900 font-bold block">
                            {order.pixTransferenciaInfo?.nome || settings.pixTransferenciaNome || settings.nomeLoja}
                          </strong>
                        </div>
                        <div>
                          <span className="text-stone-500 block font-medium">Banco / Instituição:</span>
                          <strong className="text-stone-900 font-bold block">
                            {order.pixTransferenciaInfo?.banco || settings.pixTransferenciaBanco || 'Informado pela loja'}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-950 text-xs flex items-start gap-2">
                      <AlertCircle size={15} className="text-amber-700 shrink-0 mt-0.5" />
                      <div className="text-[11px] leading-snug">
                        Após realizar o PIX no app do seu banco, envie o comprovante para o WhatsApp da loja para que o operador faça a conferência e libere o pedido.
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-emerald-200">
                      <button
                        type="button"
                        onClick={handleSendWhatsAppProof}
                        className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageCircle size={15} />
                        <span>Enviar Comprovante pelo WhatsApp</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowChangePaymentModal(true)}
                        className="px-3.5 py-2 bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 font-bold text-xs rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw size={14} />
                        <span>Trocar Forma de Pagamento</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3.5 text-emerald-950 text-xs flex items-start gap-2.5">
                    <CheckCircle2 size={18} className="text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block text-sm text-emerald-950">
                        Transferência PIX Confirmada pelo Operador!
                      </span>
                      <span className="text-[11px] text-emerald-800 block mt-0.5">
                        O operador da loja conferiu o comprovante de R$ {order.total.toFixed(2).replace('.', ',')} e marcou seu pedido como pago.
                      </span>
                    </div>
                  </div>
                )
              )}

              {/* Status Notice for Waiting Payment (strictly hidden if cancelled) */}
              {isPixPending && !isOrderCancelled && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 text-amber-950 text-xs space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <Clock size={18} className="text-amber-700 shrink-0 mt-0.5 animate-pulse" />
                    <div className="flex-1">
                      <span className="font-bold block text-sm text-amber-900">Aguardando Pagamento do PIX</span>
                      <span className="text-[11px] text-amber-800 block mt-0.5">
                        Seu pedido só entrará em produção na cozinha após a confirmação do pagamento.
                      </span>
                    </div>
                  </div>

                  {/* Action Buttons for Waiting Payment */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-amber-200">
                    <button
                      type="button"
                      onClick={handleOpenPixModal}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <QrCode size={15} />
                      <span>Pagar Online via PIX</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowChangePaymentModal(true)}
                      className="px-3.5 py-2 bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 font-bold text-xs rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw size={14} />
                      <span>Trocar Forma de Pagamento</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Status Notice for Payment on Delivery (Cash / Card) */}
              {isDeliveryPayPending && !isOrderCancelled && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-blue-950 text-xs space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <div className="p-2 bg-blue-600 text-white rounded-lg shrink-0 mt-0.5 shadow-2xs">
                      {order.formaPagamentoDetalhe?.toLowerCase().includes('dinheiro') ? (
                        <Banknote size={16} />
                      ) : (
                        <CreditCard size={16} />
                      )}
                    </div>
                    <div className="flex-1">
                      <span className="font-bold block text-sm text-blue-950">
                        Pagamento na Entrega ({order.formaPagamentoDetalhe || order.metodoPagamento})
                      </span>
                      <span className="text-[11px] text-blue-800 block mt-0.5">
                        O valor de <strong>R$ {order.total.toFixed(2).replace('.', ',')}</strong> será pago diretamente ao entregador no momento da entrega.
                        {order.trocoPara && (
                          <span className="block font-bold text-emerald-800 mt-0.5">
                            💵 Troco solicitado para R$ {order.trocoPara}
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-blue-100">
                    <button
                      type="button"
                      onClick={() => setShowChangePaymentModal(true)}
                      className="px-3 py-1.5 bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 font-bold text-xs rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw size={13} />
                      <span>Trocar Forma de Pagamento</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Cancellation status warning if requested and pending operator */}
              {order.solicitacaoCancelamento && order.solicitacaoCancelamento.status === 'pendente' && !isOrderCancelled && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2.5">
                  <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <span className="font-bold block">Solicitação de Cancelamento Enviada</span>
                    <span className="text-[11px] text-amber-800">
                      Motivo: "{order.solicitacaoCancelamento.motivo}". O operador do PDV está analisando no chat.
                    </span>
                  </div>
                </div>
              )}

              {isOrderCancelled ? (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-5 text-center text-red-900 space-y-2">
                  <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto shadow-xs">
                    <XCircle size={26} />
                  </div>
                  <h3 className="font-serif font-bold text-base text-red-900">Pedido Cancelado</h3>
                  <p className="text-xs text-red-800">
                    Este pedido foi cancelado e não entrará em produção. Nenhuma cobrança foi efetuada.
                  </p>
                  {order.motivoCancelamento && (
                    <div className="bg-white/80 border border-red-200 rounded-xl p-2.5 text-xs text-stone-700 max-w-md mx-auto">
                      <span className="font-semibold text-stone-600">Motivo:</span> {order.motivoCancelamento}
                    </div>
                  )}
                  {order.isAgendado && order.agendadoPara && (
                    <p className="text-[11px] text-stone-500">
                      Horário agendado: {order.agendadoPara}
                    </p>
                  )}
                </div>
              ) : (
                /* Timeline Progress */
                <div className="py-2">
                  <div className="grid grid-cols-4 gap-2 relative">
                    <div className="absolute top-4 left-6 right-6 h-1 bg-stone-200 z-0">
                      <div 
                        className="h-full bg-emerald-500 transition-all duration-500" 
                        style={{ width: `${Math.max(0, (currentStep - 1) / 3 * 100)}%` }}
                      ></div>
                    </div>

                    {/* Step 1 */}
                    <div className="relative z-10 flex flex-col items-center text-center">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shadow-xs transition-colors ${
                        currentStep >= 1 ? 'bg-emerald-600 text-white ring-4 ring-emerald-100' : 'bg-stone-200 text-stone-500'
                      }`}>
                        <CheckCircle2 size={16} />
                      </div>
                      <span className="text-[11px] font-semibold text-stone-700 mt-2">Recebido</span>
                    </div>

                    {/* Step 2 */}
                    <div className="relative z-10 flex flex-col items-center text-center">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shadow-xs transition-colors ${
                        currentStep >= 2 ? 'bg-emerald-600 text-white ring-4 ring-emerald-100' : 'bg-stone-200 text-stone-500'
                      }`}>
                        <ChefHat size={16} />
                      </div>
                      <span className="text-[11px] font-semibold text-stone-700 mt-2">Em Preparo</span>
                    </div>

                    {/* Step 3 */}
                    <div className="relative z-10 flex flex-col items-center text-center">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shadow-xs transition-colors ${
                        currentStep >= 3 ? 'bg-emerald-600 text-white ring-4 ring-emerald-100' : 'bg-stone-200 text-stone-500'
                      }`}>
                        {order.tipoPedido === 'delivery' ? <Bike size={16} /> : <Package size={16} />}
                      </div>
                      <span className="text-[11px] font-semibold text-stone-700 mt-2">
                        {order.tipoPedido === 'delivery' ? 'Saiu p/ Entrega' : 'Pronto'}
                      </span>
                    </div>

                    {/* Step 4 */}
                    <div className="relative z-10 flex flex-col items-center text-center">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shadow-xs transition-colors ${
                        currentStep >= 4 ? 'bg-emerald-600 text-white ring-4 ring-emerald-100' : 'bg-stone-200 text-stone-500'
                      }`}>
                        <CheckCircle2 size={16} />
                      </div>
                      <span className="text-[11px] font-semibold text-stone-700 mt-2">Concluído</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-stone-50 rounded-xl p-3.5 text-xs text-stone-600 space-y-1.5 border border-stone-200/60">
                <div className="flex justify-between">
                  <span className="font-semibold text-stone-500">Cliente:</span>
                  <span className="font-bold text-stone-800">{order.cliente}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-stone-500">Tipo de Pedido:</span>
                  <span className="font-medium capitalize">{order.tipoPedido === 'delivery' ? 'Entrega em Casa' : order.tipoPedido === 'retirada' ? 'Retirada na Loja' : 'Consumo no Balcão'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-stone-500">Horário:</span>
                  <span>{order.dataCriacao}</span>
                </div>
              </div>

              {/* Action Buttons: Chat com Operador & Cancelamento */}
              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowChatModal(true)}
                  className="flex-1 py-2.5 px-3 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-2 relative shadow-xs cursor-pointer"
                >
                  <MessageCircle size={16} className="text-emerald-400" />
                  <span>Falar com o PDV (Chat)</span>
                  {unreadOperatorMessages > 0 && (
                    <span className="bg-emerald-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full animate-bounce">
                      {unreadOperatorMessages} nova(s)
                    </span>
                  )}
                </button>

                {!isOrderCancelled && order.status !== 'Entregue' && (
                  <button
                    type="button"
                    onClick={() => setShowCancelModal(true)}
                    className="py-2.5 px-3 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <XCircle size={15} />
                    <span>{isDirectCancellationEligible ? 'Cancelar Pedido' : 'Solicitar Cancelamento'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Items Summary Card */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-stone-200 space-y-4">
              <h3 className="text-xs font-serif font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
                <ShoppingBag size={15} className="text-[#D94B2B]" />
                <span>Itens do Pedido</span>
              </h3>

              <div className="divide-y divide-stone-100">
                {order.itens.map((item, idx) => {
                  const compSum = item.complementosSelecionados
                    ? item.complementosSelecionados.reduce((s, c) => s + c.preco, 0)
                    : 0;
                  const comboSubCompSum = (item.comboSubItens || []).reduce((subSum, sub) => {
                    const sc = (sub.complementosSelecionados || []).reduce((s, c) => s + c.preco, 0);
                    return subSum + sc * (sub.quantidade || 1);
                  }, 0);
                  const itemTotal = (item.precoUnitario + compSum + comboSubCompSum) * item.quantidade;

                  return (
                    <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex justify-between items-start text-xs font-semibold text-stone-900">
                        <span>
                          {item.quantidade}x {item.nomeProduto}
                          {item.isCombo && (
                            <span className="ml-1.5 text-[10px] font-bold bg-violet-100 text-violet-900 px-1.5 py-0.5 rounded-full border border-violet-200">
                              Combo
                            </span>
                          )}
                        </span>
                        <span>R$ {itemTotal.toFixed(2).replace('.', ',')}</span>
                      </div>
                      {item.isCombo && item.comboSubItens && item.comboSubItens.length > 0 && (
                        <div className="p-2 bg-violet-50/70 rounded-lg border border-violet-200/80 space-y-1 text-[11px]">
                          {item.comboSubItens.map((sub, sIdx) => (
                            <div key={sIdx} className="text-stone-800">
                              <strong>• {sub.quantidade}x {sub.nomeProduto}</strong>
                              {sub.ingredientesRemovidos && sub.ingredientesRemovidos.length > 0 && (
                                <p className="text-red-600 pl-3">Sem: {sub.ingredientesRemovidos.join(', ')}</p>
                              )}
                              {sub.complementosSelecionados && sub.complementosSelecionados.length > 0 && (
                                <p className="text-emerald-700 pl-3">
                                  + {sub.complementosSelecionados.map((c) => `${c.ingredienteNome}${c.preco > 0 ? ` (+R$ ${c.preco.toFixed(2).replace('.', ',')})` : ''}`).join(', ')}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {item.observacao && (
                        <p className="text-[11px] text-stone-500 italic">Obs: {item.observacao}</p>
                      )}
                      {item.complementosSelecionados && item.complementosSelecionados.length > 0 && (
                        <div className="pl-3 text-[11px] text-stone-500 space-y-0.5">
                          {item.complementosSelecionados.map((c, cIdx) => (
                            <div key={cIdx} className="flex justify-between">
                              <span>+ {c.ingredienteNome}</span>
                              {c.preco > 0 && <span>+ R$ {c.preco.toFixed(2).replace('.', ',')}</span>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {order.complementosPedido && order.complementosPedido.length > 0 && (
                <div className="border-t border-stone-100 pt-3 space-y-1">
                  <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block">Adicionais da Sacola</span>
                  {order.complementosPedido.map((cp, cpIdx) => (
                    <div key={cpIdx} className="flex justify-between text-xs text-stone-600">
                      <span>• {cp.ingredienteNome}</span>
                      <span>R$ {cp.preco.toFixed(2).replace('.', ',')}</span>
                    </div>
                  ))}
                </div>
              )}

              {order.enderecoEntrega && (
                <div className="border-t border-stone-100 pt-3 space-y-1 text-xs text-stone-600">
                  <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block flex items-center gap-1">
                    <MapPin size={13} className="text-[#D94B2B]" />
                    <span>Endereço de Entrega</span>
                  </span>
                  <p className="font-medium text-stone-800">
                    {order.enderecoEntrega.rua}, {order.enderecoEntrega.numero} - {order.enderecoEntrega.bairro}
                    {order.enderecoEntrega.cidade ? `, ${order.enderecoEntrega.cidade}` : ''}
                    {order.enderecoEntrega.complemento ? ` (${order.enderecoEntrega.complemento})` : ''}
                  </p>
                  <p className="text-[11px] text-stone-500">Taxa de Entrega: R$ {order.enderecoEntrega.taxaEntrega.toFixed(2).replace('.', ',')}</p>
                </div>
              )}

              <div className="border-t border-stone-200 pt-4 space-y-2">
                <div className="flex justify-between text-xs text-stone-600 items-center">
                  <span>Forma de Pagamento:</span>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{displayPaymentDetail}</span>
                    {!isOrderCancelled && order.status !== 'Entregue' && (order.pagamentoPendente || order.status === 'Aguardando Pagamento') && (
                      <button
                        type="button"
                        onClick={() => setShowChangePaymentModal(true)}
                        className="text-[11px] text-[#D94B2B] hover:underline font-bold cursor-pointer"
                      >
                        (Trocar)
                      </button>
                    )}
                  </div>
                </div>

                {/* Status explícito do pagamento */}
                {!isOrderCancelled && (
                  <div className="flex justify-between text-xs items-center">
                    <span className="text-stone-500">Status do Pagamento:</span>
                    {order.pagamentoPendente || order.status === 'Aguardando Pagamento' ? (
                      <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded border border-amber-200 flex items-center gap-1">
                        <Clock size={11} />
                        Pendente (A Cobrar R$ {order.total.toFixed(2).replace('.', ',')})
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                        <CheckCircle2 size={11} />
                        Pago e Confirmado
                      </span>
                    )}
                  </div>
                )}

                {order.trocaFormaPagamento && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex items-start gap-1.5">
                    <RefreshCw size={13} className="text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">Forma alterada pelo cliente:</span>{' '}
                      <span>{order.trocaFormaPagamento.novaForma} às {order.trocaFormaPagamento.dataHora}</span>
                    </div>
                  </div>
                )}
                {isOrderCancelled && (
                  <div className="flex justify-between text-xs text-red-700 bg-red-50 p-2.5 rounded-xl border border-red-200 font-semibold items-center">
                    <span>Status do Pagamento:</span>
                    <span className="font-bold">Cancelado (Sem cobrança)</span>
                  </div>
                )}
                {order.trocoPara && (
                  <div className="flex justify-between text-xs text-stone-600">
                    <span>Troco para:</span>
                    <span className="font-semibold text-stone-800">R$ {order.trocoPara}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-sm font-bold text-stone-900 pt-1 border-t border-stone-100">
                  <span>Valor Total:</span>
                  <span className="text-base text-[#D94B2B]">R$ {order.total.toFixed(2).replace('.', ',')}</span>
                </div>
              </div>
            </div>

            {/* Footer Support Info */}
            <div className="text-center pb-8 space-y-2">
              <p className="text-xs text-stone-500">Em caso de dúvidas sobre o seu pedido, fale conosco pelo chat acima ou telefone.</p>
              {settings.telefoneLoja && (
                <p className="text-xs font-bold text-stone-700 flex items-center justify-center gap-1.5">
                  <Phone size={13} className="text-[#D94B2B]" />
                  <span>{settings.telefoneLoja}</span>
                </p>
              )}
            </div>
          </>
        )}
      </div>

      {/* MODAL 1: PAGAR ON-LINE VIA PIX */}
      {showPixModal && order && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl border border-stone-200 flex flex-col max-h-[90vh]">
            <div className="p-4 bg-emerald-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode size={18} />
                <h3 className="font-serif font-bold text-base">Pagar via PIX Online</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPixModal(false)}
                className="p-1 hover:bg-emerald-700 rounded-full transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-center">
              <p className="text-xs text-stone-600">
                Pague o valor de <strong className="text-stone-900 text-sm">R$ {order.total.toFixed(2).replace('.', ',')}</strong> usando o QR Code ou a chave Copia e Cola.
              </p>

              {pixLoading ? (
                <div className="py-8 flex flex-col items-center justify-center gap-3">
                  <RefreshCw className="animate-spin text-emerald-600" size={32} />
                  <p className="text-xs font-semibold text-stone-600">Gerando código PIX...</p>
                </div>
              ) : (
                <>
                  {pixQrCodeBase64 ? (
                    <div className="bg-stone-50 p-4 rounded-2xl border border-stone-200 inline-block shadow-inner mx-auto">
                      <img
                        src={pixQrCodeBase64}
                        alt="QR Code PIX"
                        className="w-48 h-48 mx-auto object-contain rounded-lg"
                      />
                    </div>
                  ) : pixCopyPaste ? (
                    <div className="bg-white p-3 rounded-2xl border border-stone-200 inline-block shadow-xs mx-auto">
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?data=${encodeURIComponent(pixCopyPaste)}&size=240x240`}
                        alt="QR Code PIX"
                        className="w-48 h-48 mx-auto object-contain rounded-lg"
                      />
                    </div>
                  ) : (
                    <div className="bg-stone-100 p-6 rounded-2xl border border-stone-200 text-center">
                      <QrCode size={64} className="mx-auto text-stone-400 mb-2" />
                      <span className="text-xs text-stone-500">Utilize a chave Copia e Cola abaixo:</span>
                    </div>
                  )}

                  {pixCopyPaste && (
                    <div className="space-y-2 text-left">
                      <label className="text-[11px] font-bold text-stone-600 uppercase tracking-wider block">Código Copia e Cola:</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={pixCopyPaste}
                          className="w-full text-xs font-mono bg-stone-100 border border-stone-300 rounded-xl p-2.5 text-stone-700 truncate select-all"
                        />
                        <button
                          type="button"
                          onClick={handleCopyPix}
                          className={`p-2.5 rounded-xl font-bold text-xs flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                            copiedPix
                              ? 'bg-emerald-600 text-white'
                              : 'bg-stone-800 hover:bg-stone-900 text-white'
                          }`}
                        >
                          {copiedPix ? <Check size={16} /> : <Copy size={16} />}
                          <span>{copiedPix ? 'Copiado!' : 'Copiar'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 text-left flex items-start gap-2">
                    <Clock size={15} className="shrink-0 mt-0.5 text-amber-600 animate-spin" />
                    <span>Conferência automática a cada 3 segundos. Assim que você pagar, o pedido entrará automaticamente em preparo!</span>
                  </div>
                </>
              )}
            </div>

            <div className="p-4 bg-stone-50 border-t border-stone-200">
              <button
                type="button"
                onClick={() => setShowPixModal(false)}
                className="w-full py-2.5 bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: TROCAR FORMA DE PAGAMENTO */}
      {showChangePaymentModal && order && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-stone-200 flex flex-col">
            <div className="p-4 bg-stone-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RefreshCw size={18} className="text-amber-400" />
                <h3 className="font-serif font-bold text-base">Trocar Forma de Pagamento</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowChangePaymentModal(false)}
                className="p-1 hover:bg-stone-800 rounded-full transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 flex items-start gap-2">
                <AlertTriangle size={15} className="text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="font-bold block">Atenção ao pagamento:</span>
                  <span className="text-[11px] text-amber-800 block leading-tight">
                    Ao escolher <strong>Dinheiro</strong> ou <strong>Cartão (Maquininha)</strong>, o status permanecerá <strong>PENDENTE</strong> e o pagamento será cobrado presencialmente na entrega ou balcão.
                  </span>
                </div>
              </div>

              <p className="text-xs text-stone-600">
                Selecione como deseja pagar o seu pedido de <strong>R$ {order.total.toFixed(2).replace('.', ',')}</strong>:
              </p>

              <div className="space-y-2">
                <label 
                  onClick={() => setNewPaymentMethod('PIX')}
                  className={`flex items-center justify-between p-3.5 rounded-2xl border cursor-pointer transition-all ${
                    newPaymentMethod === 'PIX'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold'
                      : 'border-stone-200 hover:bg-stone-50 text-stone-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <QrCode size={18} className="text-emerald-600" />
                    <div>
                      <span className="text-xs block">PIX Online</span>
                      <span className="text-[10px] text-stone-500 font-normal">Aprovação imediata via QR Code</span>
                    </div>
                  </div>
                  <input
                    type="radio"
                    name="newPayment"
                    checked={newPaymentMethod === 'PIX'}
                    onChange={() => setNewPaymentMethod('PIX')}
                    className="accent-emerald-600"
                  />
                </label>

                {(settings.deliveryAceitaPixTransferencia !== false) && (
                  <label 
                    onClick={() => setNewPaymentMethod('PixTransferencia')}
                    className={`flex items-center justify-between p-3.5 rounded-2xl border cursor-pointer transition-all ${
                      newPaymentMethod === 'PixTransferencia'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold'
                        : 'border-stone-200 hover:bg-stone-50 text-stone-700'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Building2 size={18} className="text-emerald-700" />
                      <div>
                        <span className="text-xs block">Pagamento PIX Transferência</span>
                        <span className="text-[10px] text-stone-500 font-normal">Chave, nome e banco para transferência com confirmação do operador</span>
                      </div>
                    </div>
                    <input
                      type="radio"
                      name="newPayment"
                      checked={newPaymentMethod === 'PixTransferencia'}
                      onChange={() => setNewPaymentMethod('PixTransferencia')}
                      className="accent-emerald-600"
                    />
                  </label>
                )}

                <label 
                  onClick={() => setNewPaymentMethod('Dinheiro')}
                  className={`flex items-center justify-between p-3.5 rounded-2xl border cursor-pointer transition-all ${
                    newPaymentMethod === 'Dinheiro'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold'
                      : 'border-stone-200 hover:bg-stone-50 text-stone-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Banknote size={18} className="text-amber-600" />
                    <div>
                      <span className="text-xs block">Dinheiro (Pagar na Entrega/Retirada)</span>
                      <span className="text-[10px] text-stone-500 font-normal">Pague em espécie quando receber</span>
                    </div>
                  </div>
                  <input
                    type="radio"
                    name="newPayment"
                    checked={newPaymentMethod === 'Dinheiro'}
                    onChange={() => setNewPaymentMethod('Dinheiro')}
                    className="accent-emerald-600"
                  />
                </label>

                {newPaymentMethod === 'Dinheiro' && (
                  <div className="pl-9 pr-2 py-1">
                    <label className="text-[11px] font-semibold text-stone-600 block mb-1">
                      Precisa de troco para quanto? (opcional)
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: 50,00 ou 100,00"
                      value={newTrocoPara}
                      onChange={(e) => setNewTrocoPara(e.target.value)}
                      className="w-full text-xs bg-stone-100 border border-stone-300 rounded-xl p-2.5 text-stone-800"
                    />
                  </div>
                )}

                <label 
                  onClick={() => setNewPaymentMethod('CartaoCredito')}
                  className={`flex items-center justify-between p-3.5 rounded-2xl border cursor-pointer transition-all ${
                    newPaymentMethod === 'CartaoCredito'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold'
                      : 'border-stone-200 hover:bg-stone-50 text-stone-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <CreditCard size={18} className="text-blue-600" />
                    <div>
                      <span className="text-xs block">Cartão de Crédito (Maquininha)</span>
                      <span className="text-[10px] text-stone-500 font-normal">Levamos a maquininha até você</span>
                    </div>
                  </div>
                  <input
                    type="radio"
                    name="newPayment"
                    checked={newPaymentMethod === 'CartaoCredito'}
                    onChange={() => setNewPaymentMethod('CartaoCredito')}
                    className="accent-emerald-600"
                  />
                </label>

                <label 
                  onClick={() => setNewPaymentMethod('CartaoDebito')}
                  className={`flex items-center justify-between p-3.5 rounded-2xl border cursor-pointer transition-all ${
                    newPaymentMethod === 'CartaoDebito'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold'
                      : 'border-stone-200 hover:bg-stone-50 text-stone-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <CreditCard size={18} className="text-cyan-600" />
                    <div>
                      <span className="text-xs block">Cartão de Débito (Maquininha)</span>
                      <span className="text-[10px] text-stone-500 font-normal">Pagar na maquininha</span>
                    </div>
                  </div>
                  <input
                    type="radio"
                    name="newPayment"
                    checked={newPaymentMethod === 'CartaoDebito'}
                    onChange={() => setNewPaymentMethod('CartaoDebito')}
                    className="accent-emerald-600"
                  />
                </label>
              </div>
            </div>

            <div className="p-4 bg-stone-50 border-t border-stone-200 flex gap-2">
              <button
                type="button"
                onClick={() => setShowChangePaymentModal(false)}
                className="flex-1 py-2.5 bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmChangePayment}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Confirmar Troca
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: SOLICITAR CANCELAMENTO COM MOTIVO */}
      {showCancelModal && order && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-stone-200 flex flex-col">
            <div className="p-4 bg-red-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle size={18} />
                <h3 className="font-serif font-bold text-base">
                  {isDirectCancellationEligible ? 'Cancelar Pedido' : 'Solicitar Cancelamento'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="p-1 hover:bg-red-700 rounded-full transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {isDirectCancellationEligible ? (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-950 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-amber-900">
                    <CheckCircle2 size={15} className="text-amber-700 shrink-0" />
                    <span>Cancelamento Direto Disponível</span>
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Como o seu pedido está agendado / ainda não foi aceito pelo operador e o pagamento online não foi confirmado, você pode cancelar o pedido diretamente sem precisar de aprovação da loja.
                  </p>
                </div>
              ) : (
                <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-900">
                  Ao solicitar o cancelamento, seu pedido será enviado com o motivo para o operador do PDV e um <strong>chat direto</strong> será aberto para resolução.
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-700 block">
                  Qual o motivo do cancelamento? <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={cancelMotivo}
                  onChange={(e) => setCancelMotivo(e.target.value)}
                  placeholder="Ex: Demora no preparo, pedi o item errado, precisei sair de casa..."
                  className="w-full text-xs p-3 border border-stone-300 rounded-xl focus:ring-2 focus:ring-red-500 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="p-4 bg-stone-50 border-t border-stone-200 flex gap-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="flex-1 py-2.5 bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={!cancelMotivo.trim()}
                onClick={handleConfirmCancelRequest}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                {isDirectCancellationEligible ? 'Confirmar Cancelamento Agora' : 'Enviar e Abrir Chat'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: CHAT COM OPERADOR DO PDV */}
      {showChatModal && order && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-4 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-lg h-[80vh] overflow-hidden shadow-2xl border border-stone-200 flex flex-col">
            {/* Chat Header */}
            <div className="p-3.5 bg-stone-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center text-white">
                  <MessageCircle size={18} />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-sm leading-tight">Atendimento PDV • Pedido {formatOrderNumber(order.senha)}</h3>
                  <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-sans">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span> Operador Online
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowChatModal(false)}
                className="p-1 hover:bg-stone-800 rounded-full transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Chat Body Messages */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-[#F4F4F5]">
              {(!order.mensagensChat || order.mensagensChat.length === 0) ? (
                <div className="p-4 text-center text-stone-500 text-xs my-auto">
                  <MessageCircle size={32} className="mx-auto text-stone-300 mb-2" />
                  <p className="font-semibold text-stone-700">Canal direto com o Caixa / PDV</p>
                  <p className="text-[11px] mt-1">Envie uma mensagem abaixo para falar com o atendente da loja.</p>
                </div>
              ) : (
                order.mensagensChat.map((msg) => {
                  const isMe = msg.remetente === 'cliente';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-1.5 mb-0.5 px-1">
                        <span className="text-[10px] font-bold text-stone-500">
                          {isMe ? 'Você' : msg.nomeRemetente}
                        </span>
                        <span className="text-[9px] text-stone-400">{msg.dataHora}</span>
                      </div>
                      <div
                        className={`p-3 rounded-2xl max-w-[82%] text-xs shadow-2xs whitespace-pre-wrap ${
                          isMe
                            ? 'bg-emerald-600 text-white rounded-tr-none'
                            : 'bg-white text-stone-900 border border-stone-200 rounded-tl-none'
                        }`}
                      >
                        {msg.texto}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatMessagesEndRef} />
            </div>

            {/* Chat Input Footer */}
            <form onSubmit={handleSendChatMessage} className="p-3 bg-white border-t border-stone-200 flex items-center gap-2 shrink-0">
              <input
                type="text"
                value={chatInputText}
                onChange={(e) => setChatInputText(e.target.value)}
                placeholder="Digite sua mensagem para a loja..."
                className="flex-1 text-xs bg-stone-100 border border-stone-200 rounded-xl px-3.5 py-2.5 focus:outline-hidden focus:ring-2 focus:ring-emerald-500 text-stone-900"
              />
              <button
                type="submit"
                disabled={!chatInputText.trim()}
                className="p-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl transition-colors shrink-0 shadow-xs cursor-pointer"
              >
                <Send size={16} />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
