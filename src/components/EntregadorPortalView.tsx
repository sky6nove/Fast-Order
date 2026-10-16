import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useStore } from '../context/StoreContext';
import { Order, OrderStatus } from '../types';
import { getOrderAttentionItems, AttentionItemInfo } from '../utils/alertIcons';
import { getOrderCodigoLocalizador, formatOrderNumber } from '../utils/orderUtils';
import { orderRequiresCardMachine, getOrderTrocoInfo } from '../utils/paymentAlerts';
import { getGoogleMapsUrl, getWazeUrl, extractStoreCityAndState } from '../utils/addressUtils';
import { isOrderInCurrentShift } from './OrdersView';
import jsQR from 'jsqr';
import {
  Bike,
  Camera,
  Search,
  Check,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  MapPin,
  User,
  X,
  CheckCircle2,
  Package,
  PlusCircle,
  ShieldAlert,
  Eye,
  EyeOff,
  Clock,
  DollarSign,
  KeyRound,
  Sparkles,
  QrCode,
  CheckCircle,
  HelpCircle,
  Phone,
  ArrowLeft,
  Navigation,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Banknote,
  Coins,
  RefreshCw,
} from 'lucide-react';

function playBeepSound() {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch (e) {
    // Audio might fail if no user gesture yet, which is safe to ignore
  }
}

export const EntregadorPortalView: React.FC<{ onBackToAdmin?: () => void }> = ({ onBackToAdmin }) => {
  const {
    orders,
    products,
    settings,
    assignOrderDriver,
    updateOrderRouteOrder,
    confirmOrderDelivery,
    updateOrderStatus,
    markOutForDelivery,
    dispatchIfoodOrderAction,
    updateDriverLocation,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'itinerario' | 'historico'>('itinerario');
  const [searchTerm, setSearchTerm] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [isManualInputModalOpen, setIsManualInputModalOpen] = useState(false);
  const [manualCodeInput, setManualCodeInput] = useState('');
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string>('all');
  const [isLockedByToken, setIsLockedByToken] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  // Fallback de cidade e estado da loja caso o endereço do pedido não tenha cidade definida
  const storeCityFallback = React.useMemo(() => {
    return extractStoreCityAndState(settings.enderecoLoja).fullCityState;
  }, [settings.enderecoLoja]);

  // Alerta de conferência para Produto Passível de Esquecimento ao agregar ao itinerário
  const [pendingAttentionOrder, setPendingAttentionOrder] = useState<{
    order: Order;
    attentionItems: AttentionItemInfo[];
  } | null>(null);

  // Rastreamento dos pedidos concluídos na rota ativa atual
  // Regra: "a rota (itinerário) fica na tela até cocluir a rota ao apertar concluir o pedido vai para o ultimo da lista conluiu todos vai para o historico do turno do entregador"
  const [routeCompletedOrderIds, setRouteCompletedOrderIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem(`driver_route_completed_${selectedDriverId}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Carrega os pedidos concluídos da rota sempre que o entregador selecionado mudar
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(`driver_route_completed_${selectedDriverId}`);
      setRouteCompletedOrderIds(saved ? JSON.parse(saved) : []);
    } catch {
      setRouteCompletedOrderIds([]);
    }
  }, [selectedDriverId]);

  const saveRouteCompletedIds = useCallback(
    (updater: (prev: string[]) => string[]) => {
      setRouteCompletedOrderIds((prev) => {
        const next = updater(prev);
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem(`driver_route_completed_${selectedDriverId}`, JSON.stringify(next));
          } catch {}
        }
        return next;
      });
    },
    [selectedDriverId]
  );

  // Controle de colapso/expansão de detalhes de cada pedido
  const [expandedOrderIds, setExpandedOrderIds] = useState<Set<string>>(new Set());
  const toggleOrderExpand = (orderId: string) => {
    setExpandedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  // Transmissão periódica da localização GPS do entregador para o mapa da central
  useEffect(() => {
    if (!selectedDriverId || selectedDriverId === 'all') return;
    if (typeof window === 'undefined' || !navigator.geolocation) return;

    let watchId: number | null = null;
    try {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (pos && pos.coords) {
            updateDriverLocation(selectedDriverId, {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              timestamp: Date.now(),
              velocidade: pos.coords.speed ?? undefined,
            });
          }
        },
        (err) => {
          console.debug('GPS watchPosition info/perm:', err.message);
        },
        { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 }
      );
    } catch {
      // Ignorar erro se permissão negada
    }

    return () => {
      if (watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [selectedDriverId, updateDriverLocation]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const drivers = settings.deliveryDrivers || [];

  // Auto-detect driverToken from URL search params or hash on load
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      let dToken = url.searchParams.get('driverToken') || url.searchParams.get('driver') || url.searchParams.get('d');
      if (!dToken && window.location.hash) {
        const hashStr = window.location.hash.replace(/^#\/?/, '');
        const [, queryPart] = hashStr.split('?');
        if (queryPart) {
          const p = new URLSearchParams(queryPart);
          dToken = p.get('driverToken') || p.get('driver') || p.get('d');
        }
      }
      if (dToken && drivers.length > 0) {
        const found = drivers.find((d) => d.token === dToken);
        if (found) {
          setSelectedDriverId(found.id);
          setIsLockedByToken(true);
          return;
        }
      }
      if (!dToken && drivers.length === 1 && selectedDriverId === 'all') {
        setSelectedDriverId(drivers[0].id);
      }
    } catch (e) {
      console.warn('Erro ao detectar driverToken:', e);
    }
  }, [drivers, selectedDriverId]);

  const activeDriver = drivers.find((d) => d.id === selectedDriverId);

  // Clear feedback message automatically after 5 seconds
  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = setTimeout(() => {
      setFeedbackMessage(null);
    }, 5000);
    return () => clearTimeout(timer);
  }, [feedbackMessage]);

  // All valid delivery orders
  const allDeliveryOrders = orders.filter((ord) => ord.tipoPedido === 'delivery' && ord.status !== 'Cancelado');

  // Active delivery orders (not yet delivered)
  const activeDeliveryOrders = allDeliveryOrders.filter((ord) => ord.status !== 'Entregue');

  // Filter based on search term or scanned result for the Itinerario tab
  const filteredActiveOrders = activeDeliveryOrders.filter((ord) => {
    const locCode = getOrderCodigoLocalizador(ord).toLowerCase();
    const ordId = ord.id.toLowerCase();
    const ordSenha = ord.senha.toLowerCase();
    const tracking = (ord.trackingToken || '').toLowerCase();

    if (scanResult) {
      const cleanScan = scanResult.toLowerCase().replace(/[^a-z0-9]/g, '');
      const matchScan =
        locCode.includes(cleanScan) ||
        ordSenha.replace(/[^a-z0-9]/g, '').includes(cleanScan) ||
        ordId.includes(cleanScan) ||
        tracking.includes(cleanScan);
      if (!matchScan) return false;
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      const matchLoc = locCode.includes(q);
      const matchSenha = ordSenha.includes(q);
      const matchCliente = ord.cliente.toLowerCase().includes(q);
      const matchRua = ord.enderecoEntrega?.rua.toLowerCase().includes(q) || false;
      const matchBairro = ord.enderecoEntrega?.bairro.toLowerCase().includes(q) || false;
      if (!matchLoc && !matchSenha && !matchCliente && !matchRua && !matchBairro) return false;
    }

    if (selectedDriverId !== 'all') {
      // Se o pedido está atribuído a este entregador, ele visualiza
      if (ord.deliveryDriverId === selectedDriverId) return true;

      // Se o pedido está atribuído a outro entregador, nunca visualiza
      if (ord.deliveryDriverId && ord.deliveryDriverId !== selectedDriverId) return false;

      // Se o pedido NÃO está atribuído a nenhum entregador (disponível para auto-coleta):
      // Regra rígida: só visualiza se o entregador tiver permissão de ver prontos
      if (!activeDriver?.permissaoVerProntos) return false;
      if (ord.status !== 'Pronto' && !ord.saiuParaEntrega) return false;
    }
    return true;
  });

  // Pedidos pendentes do entregador selecionado (em sua rota de entrega)
  const myPendingOrders = filteredActiveOrders
    .filter((ord) => (selectedDriverId !== 'all' ? ord.deliveryDriverId === selectedDriverId : true))
    .sort((a, b) => {
      const rA = a.deliveryRouteOrder ?? 999;
      const rB = b.deliveryRouteOrder ?? 999;
      if (rA !== rB) return rA - rB;
      return a.id.localeCompare(b.id);
    });

  // Pedidos não atribuídos ou abertos para coleta (somente exibidos se o entregador tiver permissão de ver prontos)
  const otherActiveOrders = React.useMemo(() => {
    // Se o entregador NÃO tem permissão de ver prontos, ele NUNCA pode ver pedidos disponíveis (agrega somente via QR code ou digitando)
    if (!activeDriver?.permissaoVerProntos) return [];
    if (selectedDriverId === 'all') return [];
    return filteredActiveOrders.filter((ord) => !ord.deliveryDriverId);
  }, [activeDriver, selectedDriverId, filteredActiveOrders]);

  // Pedidos entregues nesta rota ativa (que vão para o ÚLTIMO da lista até concluir toda a rota)
  // Regra: "a rota (itinerário) fica na tela até cocluir a rota ao apertar concluir o pedido vai para o ultimo da lista conluiu todos vai para o historico do turno do entregador"
  const myCompletedInRoute = routeCompletedOrderIds
    .map((id) => allDeliveryOrders.find((o) => o.id === id && o.status === 'Entregue'))
    .filter((o): o is Order => !!o && (selectedDriverId === 'all' || o.deliveryDriverId === selectedDriverId));

  // Configuração da taxa pelo operador:
  // Regra: "taxa é configurada pelo operador se deve aparecer ou não quando o entregador esta entregando se sim normal se não somente aparece quando concluída a rota mostra no histórico"
  const showTaxaDuringDelivery =
    activeDriver?.exibirTaxaDuranteEntrega !== undefined
      ? activeDriver.exibirTaxaDuranteEntrega
      : settings.deliveryExibirTaxaDuranteEntrega !== false;

  // Mapeamento de ROTA FIXA:
  // Regra: "nos itinerários deixe numero da rota fixa concluiu a rota 1 mova como concluido entra a 2 proxima mas mantem numero 2 etc..."
  // Criamos uma lista consolidada estável dos pedidos da rota atual (pedidos pendentes do motorista + pedidos que ele concluiu nesta rota)
  // ordenados pela sequência original para preservar o número fixo de cada parada (Rota 1, Rota 2, Rota 3...)
  const routeFixedNumberMap = React.useMemo(() => {
    const map = new Map<string, number>();
    if (selectedDriverId === 'all') {
      filteredActiveOrders.forEach((o, i) => {
        map.set(o.id, o.deliveryRouteOrder ?? i + 1);
      });
      return map;
    }

    // Para o entregador selecionado, combinamos os pedidos pendentes com os concluídos nesta rota
    const combined = [...myPendingOrders, ...myCompletedInRoute];
    combined.sort((a, b) => {
      const rA = a.deliveryRouteOrder ?? 999;
      const rB = b.deliveryRouteOrder ?? 999;
      if (rA !== rB) return rA - rB;
      return a.id.localeCompare(b.id);
    });

    combined.forEach((ord, idx) => {
      const fixedNum = ord.deliveryRouteOrder ? ord.deliveryRouteOrder : idx + 1;
      map.set(ord.id, fixedNum);
    });
    return map;
  }, [selectedDriverId, myPendingOrders, myCompletedInRoute, filteredActiveOrders]);

  // Itinerário Completo da Rota:
  // 1. Pedidos pendentes da rota do entregador (ordenados pela sequência da rota)
  // 2. Pedidos disponíveis para auto-coleta (se houver)
  // 3. Pedidos concluídos nesta rota NO FINAL/ÚLTIMO DA LISTA
  const sortedActiveOrders = selectedDriverId !== 'all'
    ? [...myPendingOrders, ...otherActiveOrders, ...myCompletedInRoute]
    : [
        ...filteredActiveOrders.sort((a, b) => (a.deliveryRouteOrder ?? 999) - (b.deliveryRouteOrder ?? 999)),
        ...myCompletedInRoute,
      ];

  // Alerta de Forma de Pagamento no Itinerário (Configuração: deliveryAlertaFormaPagamentoItinerario)
  // Regra: "ligar alerta de forma de pagamento para não esquecer a maquininha de cartão se caso pedido não estiver pago uma vez por itinerário,
  // quando tiver que levar troco alertar entregador sobre troco em todos pedidos com troco maquininha somente a primeira vez mostre um icone para esse alerta de maquininha ou para troco junto com a mensagem."
  const isPaymentAlertActive = settings.deliveryAlertaFormaPagamentoItinerario !== false;

  // Identifica o primeiro pedido do itinerário que necessita de maquininha de cartão (regra: 1 vez por itinerário)
  const firstCardOrderId = React.useMemo(() => {
    if (!isPaymentAlertActive) return null;
    const firstPending = myPendingOrders.find((o) => orderRequiresCardMachine(o));
    if (firstPending) return firstPending.id;
    const firstActive = sortedActiveOrders.find((o) => o.status !== 'Entregue' && orderRequiresCardMachine(o));
    return firstActive ? firstActive.id : null;
  }, [isPaymentAlertActive, myPendingOrders, sortedActiveOrders]);

  const hasCardMachineInRoute = Boolean(firstCardOrderId);

  // Pedidos que necessitam de troco no itinerário ativo
  const trocoOrdersInRoute = React.useMemo(() => {
    if (!isPaymentAlertActive) return [];
    return myPendingOrders.filter((o) => o.status !== 'Entregue' && getOrderTrocoInfo(o).hasTroco);
  }, [isPaymentAlertActive, myPendingOrders]);

  // Shift completed orders (Histórico do Turno Ativo)
  // Regra: mostram as entregas concluídas do turno ativo. O histórico fica ativo até o pagamento for concluído.
  const completedShiftOrders = allDeliveryOrders.filter((ord) => {
    if (ord.status !== 'Entregue') return false;
    // Filtrar por entregador ativo
    if (selectedDriverId !== 'all' && ord.deliveryDriverId !== selectedDriverId) return false;
    // Mantém entregas ainda não pagas ao entregador ou concluídas na rota atual ou do turno ativo
    if (!ord.deliveryPaidToDriver || routeCompletedOrderIds.includes(ord.id)) return true;
    if (!isOrderInCurrentShift(ord.dataCriacao, settings)) return false;
    return true;
  });

  // Entregas ativas no histórico (aguardando pagamento/acerto financeiro com o caixa)
  const activeUnpaidShiftOrders = completedShiftOrders.filter((ord) => !ord.deliveryPaidToDriver);
  // Entregas já pagas/acertadas do turno
  const settledShiftOrders = completedShiftOrders.filter((ord) => !!ord.deliveryPaidToDriver);

  // Totais financeiros do turno para o entregador
  const totalReceberPendente = activeUnpaidShiftOrders.reduce((sum, ord) => {
    return sum + (ord.enderecoEntrega?.taxaEntrega || 0);
  }, 0);

  const totalJaRecebidoTurno = settledShiftOrders.reduce((sum, ord) => {
    return sum + (ord.enderecoEntrega?.taxaEntrega || 0);
  }, 0);

  // Marca o pedido como saiu para entrega
  const handleMarkOutForDelivery = (orderId: string) => {
    const ord = allDeliveryOrders.find((o) => o.id === orderId);
    const extra: Partial<Order> = { saiuParaEntrega: true };
    if (selectedDriverId !== 'all' && (!ord?.deliveryDriverId || ord.deliveryDriverId !== selectedDriverId)) {
      extra.deliveryDriverId = selectedDriverId;
    }
    updateOrderStatus(orderId, 'Saiu para Entrega' as OrderStatus, extra);
    playBeepSound();
    if (ord?.origem === 'ifood') {
      dispatchIfoodOrderAction(orderId);
    }
    setFeedbackMessage({
      type: 'info',
      text: `🛵 Pedido ${formatOrderNumber(ord?.senha || '')} marcado como "Saiu para Entrega"! Você já pode iniciar o trajeto.`,
    });
  };

  // Marca todos os pendentes da rota como saiu para entrega
  const handleMarkAllOutForDelivery = () => {
    myPendingOrders.forEach((o) => {
      if (o.status !== 'Saiu para Entrega' && !o.saiuParaEntrega) {
        const extra: Partial<Order> = { saiuParaEntrega: true };
        if (selectedDriverId !== 'all' && !o.deliveryDriverId) {
          extra.deliveryDriverId = selectedDriverId;
        }
        updateOrderStatus(o.id, 'Saiu para Entrega' as OrderStatus, extra);
        if (o.origem === 'ifood') {
          dispatchIfoodOrderAction(o.id);
        }
      }
    });
    playBeepSound();
    setFeedbackMessage({
      type: 'info',
      text: `🛵 Todos os pedidos da sua rota foram marcados como "Saiu para Entrega"!`,
    });
  };

  // Confirma a entrega do pedido
  // Regra: "ao apertar concluir o pedido vai para o ultimo da lista conluiu todos vai para o historico do turno do entregador"
  const handleConfirmDelivery = (orderId: string) => {
    const justCompleted = allDeliveryOrders.find((o) => o.id === orderId);
    // Adiciona o pedido à lista de concluídos da rota para que ele vá para o ÚLTIMO da lista no itinerário
    saveRouteCompletedIds((prev) => (prev.includes(orderId) ? prev : [...prev, orderId]));
    const extra: Partial<Order> = { saiuParaEntrega: true };
    if (selectedDriverId !== 'all' && (!justCompleted?.deliveryDriverId || justCompleted.deliveryDriverId !== selectedDriverId)) {
      extra.deliveryDriverId = selectedDriverId;
    }
    updateOrderStatus(orderId, 'Entregue', extra);
    playBeepSound();

    const remainingPending = myPendingOrders.filter((o) => o.id !== orderId);

    if (remainingPending.length > 0) {
      // Ainda há pedidos na rota! A rota permanece na tela e o pedido vai para o último da lista
      setFeedbackMessage({
        type: 'success',
        text: `✅ Pedido ${formatOrderNumber(justCompleted?.senha || '')} concluído! Movido para o final da lista da rota. Próximo pedido ativo no topo.`,
      });
    } else {
      // Concluiu todos os pedidos da rota!
      // Solicitado: ao concluir o itinerário, não mudar a página, permanecer na tela do itinerário
      setFeedbackMessage({
        type: 'success',
        text: `🎉 Toda a rota foi concluída com sucesso! Todas as entregas deste itinerário foram finalizadas.`,
      });
      // Mantém na tela do itinerário (não altera para 'historico')
    }
  };

  // Executa a agregação definitiva do pedido ao itinerário do entregador ativo
  const executeAggregateOrder = useCallback((targetOrder: Order) => {
    const targetDriverId = activeDriver?.id || (drivers.length === 1 ? drivers[0].id : undefined);
    if (!targetDriverId) return;
    if (selectedDriverId === 'all') {
      setSelectedDriverId(targetDriverId);
    }
    const locCode = getOrderCodigoLocalizador(targetOrder);

    // Se o itinerário anterior estava 100% concluído, inicia uma nova rota limpa
    if (myPendingOrders.length === 0 && routeCompletedOrderIds.length > 0) {
      saveRouteCompletedIds(() => []);
    }

    // Define ordem na rota do entregador
    const myOrders = allDeliveryOrders.filter(
      (o) => o.deliveryDriverId === targetDriverId && o.status !== 'Entregue' && o.status !== 'Cancelado' && o.id !== targetOrder.id
    );
    const nextStatus: OrderStatus =
      targetOrder.status === 'Saiu para Entrega' ? 'Saiu para Entrega' : 'Pronto';

    // Atualiza status, entregador e ordem na rota de forma atômica em uma única chamada
    updateOrderStatus(targetOrder.id, nextStatus, {
      prontoCozinha: true,
      deliveryDriverId: targetDriverId,
      deliveryRouteOrder: myOrders.length + 1,
    });

    playBeepSound();
    setActiveTab('itinerario');
    setScanResult(null); // Mantém toda a rota visível

    // Lembrete de pagamento ao agregar (se ativo)
    let paymentTips = '';
    if (settings.deliveryAlertaFormaPagamentoItinerario !== false) {
      if (orderRequiresCardMachine(targetOrder)) {
        const alreadyHadCard = myOrders.some((o) => orderRequiresCardMachine(o));
        if (!alreadyHadCard) {
          paymentTips += ' 💳 Lembrete: Levar a Maquininha de Cartão!';
        }
      }
      const troco = getOrderTrocoInfo(targetOrder);
      if (troco.hasTroco) {
        paymentTips += ` 💵 Atenção: Levar troco para R$ ${troco.trocoParaText}!`;
      }
    }

    setFeedbackMessage({
      type: 'success',
      text: `✅ Pedido ${formatOrderNumber(targetOrder.senha)} (Localizador: ${locCode}) agregado com sucesso! Status avançado para PRONTO.${paymentTips}`,
    });
  }, [activeDriver, allDeliveryOrders, assignOrderDriver, updateOrderStatus, updateOrderRouteOrder, settings.deliveryAlertaFormaPagamentoItinerario]);

  // Inicia agregação verificando se há produtos marcados como "Produto Passível de Esquecimento"
  const handleRequestAggregate = useCallback((targetOrder: Order, isFromCode = false) => {
    if (!activeDriver) {
      setFeedbackMessage({
        type: 'error',
        text: 'Selecione seu nome de entregador no topo do portal antes de agregar o pedido ao seu itinerário.',
      });
      return;
    }

    // Regra: "quando o entregador que não tem permissão para ver pedidos pronto mostro abaixo os outros pedidos disponiveis e ao clicar agregou isso não pode acontecer ele não pode ver somente agrega via qr code ou digitando"
    if (!activeDriver.permissaoVerProntos && !isFromCode) {
      setFeedbackMessage({
        type: 'error',
        text: 'Você não tem permissão para selecionar pedidos da lista visual. Para agregar ao seu itinerário, escaneie o QR Code ou digite o código/número.',
      });
      return;
    }

    // Regra: "quando o entregador agrega um pedido ao seu itinerário e estiver produtos marcados 'Produto Passível de Esquecimento' alerta e clica em ok coletado."
    const attentionItems = getOrderAttentionItems(targetOrder, products);
    if (attentionItems.length > 0) {
      playBeepSound();
      setPendingAttentionOrder({
        order: targetOrder,
        attentionItems,
      });
      return;
    }

    // Sem itens passíveis de esquecimento, agrega imediatamente
    executeAggregateOrder(targetOrder);
  }, [activeDriver, products, executeAggregateOrder]);

  // Action to locate an order by locator code or order number and aggregate it to the driver
  const handleLocateCode = useCallback((rawCode: string) => {
    const clean = rawCode.trim().replace(/[^a-zA-Z0-9]/g, '');
    if (!clean) return;

    // Search in ALL delivery orders from the system
    const targetOrder = allDeliveryOrders.find((ord) => {
      const loc = getOrderCodigoLocalizador(ord);
      const ifoodDisp = (ord.ifoodDisplayId || '').replace(/[^a-zA-Z0-9]/g, '');
      const ifoodId = (ord.ifoodOrderId || '').replace(/[^a-zA-Z0-9]/g, '');
      return (
        loc === clean ||
        loc === clean.padStart(8, '0') ||
        ord.senha.replace(/[^a-zA-Z0-9]/g, '') === clean ||
        ord.id.toLowerCase() === clean.toLowerCase() ||
        (ifoodDisp && ifoodDisp.toLowerCase() === clean.toLowerCase()) ||
        (ifoodId && ifoodId.toLowerCase() === clean.toLowerCase())
      );
    });

    if (!targetOrder) {
      setFeedbackMessage({
        type: 'error',
        text: `Nenhum pedido de delivery encontrado com o código "${rawCode}". Verifique se o código de 8 dígitos foi digitado corretamente.`,
      });
      return;
    }

    const locCode = getOrderCodigoLocalizador(targetOrder);

    // Caso 1: Pedido cancelado
    if (targetOrder.status === 'Cancelado') {
      setFeedbackMessage({
        type: 'error',
        text: `O Pedido ${formatOrderNumber(targetOrder.senha)} foi cancelado pelo estabelecimento.`,
      });
      return;
    }

    // Caso 2: Pedido já entregue
    if (targetOrder.status === 'Entregue') {
      if (activeDriver && targetOrder.deliveryDriverId === activeDriver.id) {
        playBeepSound();
        setFeedbackMessage({
          type: 'info',
          text: `Pedido ${formatOrderNumber(targetOrder.senha)} já foi entregue por você neste turno!`,
        });
      } else {
        setFeedbackMessage({
          type: 'info',
          text: `O Pedido ${formatOrderNumber(targetOrder.senha)} (Localizador: ${locCode}) já foi finalizado e entregue.`,
        });
      }
      return;
    }

    // Caso 3: Pedido JÁ AGREGADO A OUTRO ENTREGADOR
    // Regra: após agregado outro entregador não pode agregar o mesmo pedido, somente o operador da area do entregador pode liberar
    if (targetOrder.deliveryDriverId && activeDriver && targetOrder.deliveryDriverId !== activeDriver.id) {
      const outroEntregador = drivers.find((d) => d.id === targetOrder.deliveryDriverId);
      const nomeOutro = outroEntregador ? outroEntregador.nome : 'outro entregador';
      setFeedbackMessage({
        type: 'error',
        text: `⛔ Bloqueado: O Pedido ${formatOrderNumber(targetOrder.senha)} (Localizador: ${locCode}) já foi agregado pelo entregador "${nomeOutro}". Outro entregador não pode agregar o mesmo pedido! Somente o operador na Área do Entregador pode liberar este pedido para coleta novamente.`,
      });
      return;
    }

    // Caso 4: Pedido já está no itinerário do próprio entregador
    if (activeDriver && targetOrder.deliveryDriverId === activeDriver.id) {
      // Regra: se o entregador escanear o pedido, o status do pedido avança e altera para Pronto
      if (targetOrder.status !== 'Pronto' && targetOrder.status !== 'Saiu para Entrega') {
        updateOrderStatus(targetOrder.id, 'Pronto', { prontoCozinha: true });
      }
      playBeepSound();
      setActiveTab('itinerario');
      setScanResult(null); // Mantém toda a rota visível
      setFeedbackMessage({
        type: 'info',
        text: `Pedido ${formatOrderNumber(targetOrder.senha)} conferido no seu itinerário! Status garantido como PRONTO.`,
      });
      return;
    }

    // Caso 5: Pedido DISPONÍVEL para coleta (sem entregador vinculado)
    // Regra: "quando o entregador agrega um pedido ao seu itinerário e estiver produtos marcados 'Produto Passível de Esquecimento' alerta e clica em ok coletado."
    if (!targetOrder.deliveryDriverId) {
      handleRequestAggregate(targetOrder, true);
      return;
    }
  }, [allDeliveryOrders, activeDriver, drivers, updateOrderStatus, handleRequestAggregate]);

  // Real-time camera scanner via jsQR
  const stopCamera = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setIsCameraScannerOpen(false);
  }, []);

  const scanVideoFrame = useCallback(() => {
    if (!videoRef.current || videoRef.current.readyState < 2) {
      animationFrameRef.current = requestAnimationFrame(scanVideoFrame);
      return;
    }

    const video = videoRef.current;
    if (!canvasRef.current) {
      canvasRef.current = document.createElement('canvas');
    }
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    if (ctx && video.videoWidth > 0 && video.videoHeight > 0) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const qrCode = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert',
      });

      if (qrCode && qrCode.data) {
        const scannedText = qrCode.data.trim();
        // Extracted locator code: could be pure 8 digits or formatted string
        const match8 = scannedText.match(/\b\d{8}\b/);
        const resolvedCode = match8 ? match8[0] : scannedText;

        stopCamera();
        handleLocateCode(resolvedCode);
        return;
      }
    }

    animationFrameRef.current = requestAnimationFrame(scanVideoFrame);
  }, [handleLocateCode, stopCamera]);

  const startCamera = async () => {
    setCameraError(null);
    setIsCameraScannerOpen(true);
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
        });
        mediaStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute('playsinline', 'true');
          await videoRef.current.play();
        }
        animationFrameRef.current = requestAnimationFrame(scanVideoFrame);
      } else {
        setCameraError('Câmera não suportada neste navegador ou ambiente.');
      }
    } catch (e: any) {
      console.error(e);
      setCameraError('Permissão de câmera negada ou erro ao iniciar a câmera.');
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleMoveOrder = (orderId: string, direction: 'up' | 'down') => {
    const list = selectedDriverId !== 'all' ? myPendingOrders : sortedActiveOrders.filter((o) => o.status !== 'Entregue');
    const currentIndex = list.findIndex((o) => o.id === orderId);
    if (currentIndex === -1) return;
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= list.length) return;

    const currentOrd = list[currentIndex];
    const targetOrd = list[targetIndex];

    const currentRoute = currentOrd.deliveryRouteOrder ?? currentIndex + 1;
    const targetRoute = targetOrd.deliveryRouteOrder ?? targetIndex + 1;

    updateOrderRouteOrder(currentOrd.id, targetRoute);
    updateOrderRouteOrder(targetOrd.id, currentRoute);
  };

  return (
    <div className="min-h-screen bg-[#FDFCFB] text-stone-900 select-none flex flex-col">
      {/* Top Bar */}
      <header className="bg-stone-900 text-white px-4 md:px-6 py-3.5 flex items-center justify-between sticky top-0 z-40 shadow-md">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#D94B2B] flex items-center justify-center text-white shadow-sm shrink-0">
            <Bike size={19} />
          </div>
          <div className="leading-tight">
            <h1 className="text-sm md:text-base font-serif font-bold tracking-tight text-white flex items-center gap-2">
              <span>{activeDriver ? activeDriver.nome : (settings.nomeLoja || 'Portal do Entregador')}</span>
              {activeDriver && (
                <span className="text-[10px] font-sans font-bold bg-stone-800 text-stone-300 px-2 py-0.5 rounded-full border border-stone-700">
                  Entregador
                </span>
              )}
            </h1>
            <p className="text-[10px] md:text-[11px] text-stone-400">
              {activeTab === 'itinerario' ? 'Itinerário de Entregas da Rota' : 'Histórico de Entregas do Turno'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Botão no topo: "Histórico do Turno" quando no itinerário, ou "Voltar ao Itinerário" quando no histórico */}
          {activeTab === 'itinerario' ? (
            <button
              onClick={() => setActiveTab('historico')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 rounded-xl text-xs font-bold transition-all border border-stone-700 cursor-pointer shadow-xs active:scale-95"
              title="Acessar Histórico de Entregas do Turno"
            >
              <Clock size={14} className="text-amber-400 shrink-0" />
              <span className="hidden sm:inline">Histórico do Turno</span>
              <span className="sm:hidden">Histórico</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                completedShiftOrders.length > 0 ? 'bg-amber-400 text-stone-950' : 'bg-stone-700 text-stone-300'
              }`}>
                {completedShiftOrders.length}
              </span>
              {activeUnpaidShiftOrders.length > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" title="Entregas ativas aguardando acerto" />
              )}
            </button>
          ) : (
            <button
              onClick={() => setActiveTab('itinerario')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D94B2B] hover:bg-[#b83b1e] text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95"
              title="Voltar ao Itinerário de Entregas"
            >
              <ArrowLeft size={14} className="shrink-0" />
              <span>Voltar ao Itinerário</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-white text-stone-950">
                {myPendingOrders.length}
              </span>
            </button>
          )}

          {/* Opção discreta de voltar ao admin no desktop, se disponível */}
          {onBackToAdmin && (
            <button
              onClick={onBackToAdmin}
              className="hidden md:inline-flex px-2.5 py-1.5 bg-stone-800/80 hover:bg-stone-800 text-stone-400 hover:text-stone-200 rounded-lg text-[11px] font-medium transition-colors cursor-pointer border border-stone-700/60"
              title="Voltar ao Painel Admin da Loja"
            >
              Sair
            </button>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-3.5 md:p-6 space-y-4">
        {/* Banner apenas se NÃO houver entregador identificado */}
        {!activeDriver && (
          <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl space-y-2 shadow-2xs">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
              <ShieldAlert size={17} className="text-amber-600 shrink-0" />
              <span>Identificação do Entregador Necessária</span>
            </div>
            <p className="text-xs text-amber-800 leading-relaxed">
              Para visualizar seu itinerário e histórico de entregas do turno, selecione seu nome de entregador abaixo ou utilize seu link de WhatsApp.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <select
                value={selectedDriverId}
                onChange={(e) => setSelectedDriverId(e.target.value)}
                className="px-3.5 py-2 text-xs rounded-xl border border-amber-300 bg-white font-bold text-stone-900 focus:outline-hidden"
              >
                <option value="all">-- Selecione seu nome de entregador --</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>{d.nome}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Global Feedback Banner */}
        {feedbackMessage && (
          <div
            className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-between shadow-xs transition-all ${
              feedbackMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : feedbackMessage.type === 'info'
                ? 'bg-blue-50 border-blue-300 text-blue-900'
                : 'bg-red-50 border-red-300 text-red-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackMessage.type === 'success' && <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />}
              {feedbackMessage.type === 'info' && <Sparkles size={16} className="text-blue-600 shrink-0" />}
              {feedbackMessage.type === 'error' && <AlertTriangle size={16} className="text-red-600 shrink-0" />}
              <span>{feedbackMessage.text}</span>
            </div>
            <button onClick={() => setFeedbackMessage(null)} className="p-1 hover:opacity-75 cursor-pointer">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Barra de Ações Rápida para Celular: Ler QR Code, Localizador e Lupa Colapsada */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white p-3 rounded-2xl border border-stone-200 shadow-2xs">
          <div className="flex items-center gap-2">
            {/* Botão Câmera Ler QR Code */}
            <button
              onClick={startCamera}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95 shrink-0"
              title="Apontar a câmera para o QR Code do ticket de entrega"
            >
              <Camera size={15} className="text-amber-400 shrink-0" />
              <span>Ler QR Code</span>
            </button>

            {/* Botão Digitar Localizador */}
            <button
              onClick={() => {
                setManualCodeInput('');
                setIsManualInputModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition-colors border border-stone-300 cursor-pointer active:scale-95 shrink-0"
              title="Digitar código localizador de 8 dígitos impresso no ticket"
            >
              <KeyRound size={15} className="text-amber-600 shrink-0" />
              <span>Localizador</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Lupa colapsada para busca */}
            {isSearchExpanded ? (
              <div className="relative flex items-center animate-in fade-in duration-150">
                <input
                  type="text"
                  autoFocus
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Localizador, pedido, cliente..."
                  className="pl-8 pr-7 py-1.5 text-xs rounded-xl border border-stone-300 bg-stone-50 focus:bg-white text-stone-900 w-44 sm:w-60 focus:outline-hidden focus:border-[#D94B2B]"
                />
                <Search size={14} className="absolute left-2.5 text-stone-400 pointer-events-none" />
                <button
                  onClick={() => {
                    setSearchTerm('');
                    setIsSearchExpanded(false);
                  }}
                  className="absolute right-2 text-stone-400 hover:text-stone-700 p-0.5 cursor-pointer"
                  title="Fechar busca"
                >
                  <X size={13} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setIsSearchExpanded(true)}
                className={`p-2 rounded-xl border transition-all cursor-pointer ${
                  searchTerm
                    ? 'bg-amber-100 border-amber-300 text-amber-900'
                    : 'bg-stone-100 hover:bg-stone-200 text-stone-700 border-stone-300'
                }`}
                title="Pesquisar pedidos por localizador, cliente ou rua"
              >
                <Search size={15} />
              </button>
            )}

            {/* Filtro ativo de escaneamento se houver */}
            {scanResult && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-100 text-amber-950 text-[11px] font-bold border border-amber-300">
                <span>Cód: {scanResult}</span>
                <button onClick={() => setScanResult(null)} className="hover:opacity-75 cursor-pointer">
                  <X size={12} />
                </button>
              </div>
            )}

            {/* Troca de entregador se não estiver travado por token */}
            {!isLockedByToken && drivers.length > 1 && (
              <select
                value={selectedDriverId}
                onChange={(e) => setSelectedDriverId(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-xl border border-stone-200 bg-stone-50 text-stone-700 focus:outline-hidden text-[11px]"
                title="Trocar entregador selecionado"
              >
                <option value="all">Todos</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>{d.nome}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Tab 1: ITINERÁRIO & COLETAS */}
        {activeTab === 'itinerario' && (
          <div className="space-y-4">

            {/* Orders List Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-stone-800 flex items-center gap-2">
                  <Package size={16} className="text-[#D94B2B]" />
                  <span>Itinerário de Entregas ({sortedActiveOrders.length})</span>
                </h2>
                {activeDriver && myCompletedInRoute.length > 0 && (
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    {myCompletedInRoute.length} de {myPendingOrders.length + myCompletedInRoute.length} concluídas
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs">
                {activeDriver && myPendingOrders.length > 1 && myPendingOrders.some((o) => !o.saiuParaEntrega && o.status !== 'Saiu para Entrega') && (
                  <button
                    onClick={handleMarkAllOutForDelivery}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-xl font-bold transition-colors border border-blue-200 cursor-pointer shadow-2xs"
                    title="Marcar todos os pedidos pendentes da rota como 'Saiu para Entrega'"
                  >
                    <Bike size={13} />
                    <span>Sair com Toda a Rota</span>
                  </button>
                )}
                <span className="text-[11px] text-stone-400">Ordene a rota com ↑↓</span>
              </div>
            </div>

            {!activeDriver ? (
              <div className="bg-white p-12 rounded-2xl border border-stone-200 text-center">
                <User size={44} className="mx-auto text-stone-300 mb-3" />
                <p className="text-sm font-semibold text-stone-700">Selecione seu nome de entregador acima para ver seu itinerário</p>
                <p className="text-xs text-stone-400 mt-1">Cada entregador possui seu link exclusivo com acesso direto às suas rotas.</p>
              </div>
            ) : sortedActiveOrders.length === 0 ? (
              <div className="bg-white p-12 rounded-2xl border border-stone-200 text-center space-y-2">
                <Bike size={44} className="mx-auto text-stone-300 mb-2" />
                <p className="text-sm font-semibold text-stone-700">Nenhum pedido na sua rota de entregas no momento</p>
                <p className="text-xs text-stone-400 max-w-md mx-auto">
                  Escaneie o QR Code do ticket ou digite o código localizador de 8 dígitos para agregar um pedido e iniciar sua rota.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Banner de Itinerário Concluído (permanece na tela de itinerário) */}
                {myPendingOrders.length === 0 && myCompletedInRoute.length > 0 && (
                  <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-emerald-600 text-white rounded-xl shadow-xs shrink-0">
                        <CheckCircle2 size={20} />
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-emerald-950">Itinerário Concluído com Sucesso!</h4>
                        <p className="text-[11px] sm:text-xs text-emerald-800 mt-0.5">
                          Todas as {myCompletedInRoute.length} {myCompletedInRoute.length === 1 ? 'entrega deste itinerário foi finalizada' : 'entregas deste itinerário foram finalizadas'}.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => setRouteCompletedOrderIds([])}
                        className="px-3 py-1.5 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        title="Limpar pedidos concluídos para iniciar uma nova rota"
                      >
                        Nova Rota / Limpar
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('historico')}
                        className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        title="Ver histórico e fechamento financeiro do turno"
                      >
                        Ver Histórico
                      </button>
                    </div>
                  </div>
                )}

                {/* Banner de Conferência de Saída da Rota (se alerta ligado e houver maquininha ou troco) */}
                {isPaymentAlertActive && activeDriver && (hasCardMachineInRoute || trocoOrdersInRoute.length > 0) && (
                  <div className="bg-gradient-to-r from-amber-50 to-orange-50/90 border border-amber-300/80 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-amber-500 text-white rounded-xl shrink-0 shadow-2xs">
                        <AlertTriangle size={18} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-amber-950 uppercase tracking-wide">
                            Conferência de Saída da Rota
                          </span>
                          <span className="text-[10px] bg-amber-200/90 text-amber-950 font-bold px-1.5 py-0.2 rounded">
                            Antes de Sair
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-900 mt-0.5">
                          Verifique os itens financeiros antes de iniciar as entregas do itinerário:
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {hasCardMachineInRoute && (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold shadow-2xs">
                          <CreditCard size={14} className="text-blue-100" />
                          <span>Levar Maquininha</span>
                          <span className="text-[10px] bg-blue-800/80 px-1 py-0.2 rounded text-blue-100 font-medium">
                            1x no Itinerário
                          </span>
                        </div>
                      )}
                      {trocoOrdersInRoute.length > 0 && (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-2xs">
                          <Banknote size={14} className="text-emerald-100" />
                          <span>Levar Troco ({trocoOrdersInRoute.length} {trocoOrdersInRoute.length === 1 ? 'pedido' : 'pedidos'})</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {sortedActiveOrders.map((order, idx) => {
                  const attentionItems = getOrderAttentionItems(order, products);
                  const assignedDriver = drivers.find((d) => d.id === order.deliveryDriverId);
                  const isMyOrder = selectedDriverId === 'all' ? Boolean(order.deliveryDriverId || !activeDriver) : order.deliveryDriverId === selectedDriverId;
                  const isUnassigned = !order.deliveryDriverId;
                  const locCode = getOrderCodigoLocalizador(order);
                  const fixedNum = routeFixedNumberMap.get(order.id) || (idx + 1);

                  // Verifica se é pedido concluído que foi para o final da lista até o fim da rota
                  const isDeliveredInRoute = order.status === 'Entregue';
                  // Posição entre os pendentes da rota do entregador ativo
                  const myPendingIdx = isMyOrder && !isDeliveredInRoute
                    ? myPendingOrders.findIndex((o) => o.id === order.id)
                    : -1;
                  // É o primeiro pedido da rota pendente?
                  const isFirstInRoute = myPendingIdx === 0;

                  const isExpanded = expandedOrderIds.has(order.id);

                  // Informações e alertas de pagamento
                  const trocoInfo = getOrderTrocoInfo(order);
                  const isCardMachineOrder = isPaymentAlertActive && !isDeliveredInRoute && order.id === firstCardOrderId;
                  const isTrocoOrder = isPaymentAlertActive && !isDeliveredInRoute && trocoInfo.hasTroco;

                  return (
                    <div
                      key={order.id}
                      className={`bg-white rounded-xl border transition-all p-3.5 sm:p-4 flex flex-col gap-2.5 ${
                        isDeliveredInRoute
                          ? 'border-emerald-200 bg-emerald-50/20 opacity-85'
                          : isFirstInRoute
                          ? 'border-blue-400 shadow-sm bg-blue-50/15 ring-2 ring-blue-400/20'
                          : isMyOrder
                          ? 'border-stone-300 shadow-2xs bg-white'
                          : 'border-stone-200 shadow-2xs hover:border-stone-300'
                      }`}
                    >
                      {/* Top Bar: Rota, Pedido, Localizador e Botões de Atividade */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        {/* Identificadores: ROTA, PEDIDO, LOCALIZADOR */}
                        <div className="flex items-center flex-wrap gap-1.5">
                          {/* Route Sequence Badge com número fixo da rota */}
                          {isDeliveredInRoute ? (
                            <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-900 border border-emerald-300 px-2 py-0.5 rounded-lg text-xs font-black shrink-0">
                              <span>ROTA #{fixedNum}</span>
                              <span className="text-[9px] font-black uppercase tracking-wider bg-emerald-200/90 text-emerald-900 px-1 py-0.2 rounded">
                                Concluído
                              </span>
                            </span>
                          ) : isFirstInRoute ? (
                            <span className="inline-flex items-center gap-1 bg-blue-600 text-white px-2 py-0.5 rounded-lg text-xs font-black shadow-xs shrink-0">
                              <span>ROTA #{fixedNum}</span>
                              <span className="text-[9px] font-bold uppercase tracking-wider bg-blue-800/80 px-1.5 py-0.2 rounded text-blue-100">
                                {order.saiuParaEntrega || order.status === 'Saiu para Entrega' ? 'Na Rua' : 'Próxima'}
                              </span>
                            </span>
                          ) : myPendingIdx > 0 ? (
                            <div className="inline-flex items-center gap-1 bg-stone-100 border border-stone-200 px-2 py-0.5 rounded-lg text-xs font-bold text-stone-800 shrink-0">
                              <span>ROTA #{fixedNum}</span>
                              <div className="inline-flex items-center gap-0.5 ml-1">
                                <button
                                  onClick={() => handleMoveOrder(order.id, 'up')}
                                  disabled={myPendingIdx === 0}
                                  className="p-0.5 hover:bg-stone-200 rounded text-stone-700 disabled:opacity-20 cursor-pointer"
                                  title="Mover para cima na rota"
                                >
                                  <ArrowUp size={11} />
                                </button>
                                <button
                                  onClick={() => handleMoveOrder(order.id, 'down')}
                                  disabled={myPendingIdx === myPendingOrders.length - 1}
                                  className="p-0.5 hover:bg-stone-200 rounded text-stone-700 disabled:opacity-20 cursor-pointer"
                                  title="Mover para baixo na rota"
                                >
                                  <ArrowDown size={11} />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 bg-stone-100 border border-stone-200 px-2 py-0.5 rounded-lg text-xs font-bold text-stone-600 shrink-0">
                              <Package size={12} className="text-stone-500" />
                              <span>COLETA</span>
                            </span>
                          )}

                          {/* Pedido #senha */}
                          <span className="px-2 py-0.5 rounded-md bg-stone-900 text-white font-serif font-bold text-xs">
                            Pedido {formatOrderNumber(order.senha)}
                          </span>

                          {order.origem === 'ifood' && (
                            <span className="px-2 py-0.5 bg-[#EA1D2C] text-white text-[11px] font-black rounded-md flex items-center gap-1 shadow-xs tracking-wider uppercase">
                              iFood {order.ifoodDisplayId ? `#${order.ifoodDisplayId}` : ''}
                            </span>
                          )}

                          {/* Código Localizador */}
                          <span
                            className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-950 border border-amber-300 font-mono font-bold text-xs flex items-center gap-1"
                            title="Código localizador de 8 dígitos impresso no ticket"
                          >
                            <KeyRound size={11} className="text-amber-700" />
                            <span>Localizador: {locCode}</span>
                          </span>

                          {/* Tag de Complemento */}
                          {order.isComplemento && (
                            <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-900 border border-purple-300 font-bold text-[11px] flex items-center gap-1 shadow-2xs">
                              <RefreshCw size={11} className="text-purple-700 animate-spin-slow" />
                              <span>COMPLEMENTO ({order.complementoInfo?.motivo || 'Reentrega'})</span>
                            </span>
                          )}
                        </div>

                        {/* Botões de Atividade (Diminuídos) */}
                        <div className="flex items-center flex-wrap gap-1.5 shrink-0">
                          {/* Coletar Pedido (se não atribuído) */}
                          {isUnassigned && activeDriver && activeDriver.permissaoVerProntos && (
                            <button
                              onClick={() => {
                                handleRequestAggregate(order);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                              title="Coletar Pedido"
                            >
                              <PlusCircle size={11} />
                              <span>Coletar</span>
                            </button>
                          )}

                          {/* Mapa e Navegação */}
                          {order.enderecoEntrega && (
                            <>
                              <a
                                href={getGoogleMapsUrl(order.enderecoEntrega, settings.enderecoLoja)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-[11px] font-bold transition-colors border border-stone-300 cursor-pointer shadow-2xs"
                                title="Abrir no Google Maps (Endereço Completo)"
                              >
                                <MapPin size={11} className="text-red-500 shrink-0" />
                                <span>Mapa</span>
                              </a>

                              <a
                                href={getWazeUrl(order.enderecoEntrega, settings.enderecoLoja)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 bg-sky-50 hover:bg-sky-100 text-sky-700 rounded-lg text-[11px] font-bold transition-colors border border-sky-300 cursor-pointer shadow-2xs"
                                title="Navegar no Waze"
                              >
                                <Navigation size={11} className="text-sky-500 shrink-0" />
                                <span>Waze</span>
                              </a>
                            </>
                          )}

                          {/* WhatsApp */}
                          {order.whatsapp && (
                            <a
                              href={`https://wa.me/55${order.whatsapp.replace(/\D/g, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg text-[11px] font-bold transition-colors border border-emerald-300 cursor-pointer"
                              title="Conversar no WhatsApp"
                            >
                              <MessageSquare size={11} className="text-emerald-600" />
                              <span>WhatsApp</span>
                            </a>
                          )}

                          {/* Concluído na rota */}
                          {isDeliveredInRoute && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-50 text-emerald-800 rounded-lg text-[11px] font-bold border border-emerald-200">
                              <CheckCircle2 size={12} className="text-emerald-600" />
                              <span>Entregue</span>
                            </span>
                          )}

                          {/* Botões de ação da entrega (Sair p/ Entrega e Concluir) */}
                          {(isMyOrder || selectedDriverId === 'all') && !isDeliveredInRoute && (
                            <>
                              {!order.saiuParaEntrega && order.status !== 'Saiu para Entrega' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleMarkOutForDelivery(order.id)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold shadow-xs cursor-pointer ${
                                      isFirstInRoute
                                        ? 'bg-blue-600 hover:bg-blue-700 text-white animate-pulse'
                                        : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200'
                                    }`}
                                    title="Marcar que saiu para entrega"
                                  >
                                    <Bike size={12} />
                                    <span>Sair p/ Entrega</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmDelivery(order.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold shadow-xs cursor-pointer"
                                    title="Confirmar entrega ao cliente"
                                  >
                                    <CheckCircle2 size={12} />
                                    <span>Concluir</span>
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDelivery(order.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold shadow-xs cursor-pointer"
                                  title="Confirmar entrega ao cliente"
                                >
                                  <CheckCircle2 size={12} />
                                  <span>Concluir</span>
                                </button>
                              )}
                            </>
                          )}

                          {/* Botão de colapsar/expandir detalhes extras */}
                          <button
                            onClick={() => toggleOrderExpand(order.id)}
                            className="inline-flex items-center gap-0.5 px-1.5 py-1 text-[11px] font-medium text-stone-500 hover:text-stone-800 rounded-lg hover:bg-stone-100 transition-colors cursor-pointer"
                            title={isExpanded ? 'Ocultar detalhes adicionais' : 'Ver mais detalhes'}
                          >
                            <span>{isExpanded ? 'Menos' : 'Detalhes'}</span>
                            {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                          </button>
                        </div>
                      </div>

                      {/* Nome do Cliente e Endereço */}
                      <div className="pt-1 border-t border-stone-100">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
                          <User size={13} className="text-stone-400 shrink-0" />
                          <span>{order.cliente}</span>
                          {order.whatsapp && (
                            <span className="text-[11px] text-stone-400 font-normal">({order.whatsapp})</span>
                          )}
                        </div>

                        {order.enderecoEntrega ? (
                          <div className="text-xs text-stone-600 flex items-start gap-1.5 mt-0.5 leading-snug">
                            <MapPin size={13} className="text-[#D94B2B] shrink-0 mt-0.5" />
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-stone-800">
                                {order.enderecoEntrega.rua}, Nº {order.enderecoEntrega.numero} - {order.enderecoEntrega.bairro}
                                <span className="text-amber-900 font-semibold">
                                  {order.enderecoEntrega.cidade
                                    ? `, ${order.enderecoEntrega.cidade}`
                                    : storeCityFallback
                                    ? `, ${storeCityFallback}`
                                    : ''}
                                </span>
                                {order.enderecoEntrega.complemento && (
                                  <span className="text-stone-500 font-normal"> ({order.enderecoEntrega.complemento})</span>
                                )}
                              </p>
                              {(order.enderecoEntrega.referencia || order.enderecoEntrega.cep) && (
                                <p className="text-[11px] text-stone-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                                  {order.enderecoEntrega.referencia && (
                                    <span className="text-amber-800 font-medium">📍 Ref: {order.enderecoEntrega.referencia}</span>
                                  )}
                                  {order.enderecoEntrega.cep && (
                                    <span className="text-stone-400">CEP: {order.enderecoEntrega.cep}</span>
                                  )}
                                </p>
                              )}
                            </div>
                          </div>
                        ) : (
                          <p className="text-[11px] text-stone-400 italic mt-0.5">Sem endereço cadastrado</p>
                        )}
                      </div>

                      {/* Alertas de Forma de Pagamento no Itinerário (Maquininha 1x por itinerário / Troco em todos os pedidos com troco) */}
                      {(isCardMachineOrder || isTrocoOrder) && (
                        <div className="space-y-1.5 pt-0.5">
                          {/* Alerta de Maquininha (somente a primeira vez por itinerário) */}
                          {isCardMachineOrder && (
                            <div className="flex items-center gap-2.5 p-2 px-3 rounded-xl bg-blue-50 border border-blue-200/90 text-blue-900 text-xs font-bold shadow-2xs">
                              <div className="p-1.5 bg-blue-600 text-white rounded-lg shrink-0 flex items-center justify-center shadow-xs">
                                <CreditCard size={15} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-black text-blue-950 block leading-tight text-xs uppercase tracking-wide">
                                    Não Esquecer a Maquininha de Cartão
                                  </span>
                                </div>
                                <span className="text-[11px] font-medium text-blue-800 block truncate">
                                  Cobrar no cartão na entrega ({order.formaPagamentoDetalhe || 'Cartão'}) • R$ {order.total.toFixed(2).replace('.', ',')}
                                </span>
                              </div>
                              <span className="text-[10px] bg-blue-200/90 text-blue-950 font-bold px-1.5 py-0.5 rounded shrink-0">
                                1x no Itinerário
                              </span>
                            </div>
                          )}

                          {/* Alerta de Troco (em todos os pedidos com troco) */}
                          {isTrocoOrder && (
                            <div className="flex items-center gap-2.5 p-2 px-3 rounded-xl bg-emerald-50 border border-emerald-200/90 text-emerald-900 text-xs font-bold shadow-2xs">
                              <div className="p-1.5 bg-emerald-600 text-white rounded-lg shrink-0 flex items-center justify-center shadow-xs">
                                <Banknote size={15} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <span className="font-black text-emerald-950 block leading-tight text-xs uppercase tracking-wide">
                                  Levar Troco do Cliente
                                </span>
                                <span className="text-[11px] font-medium text-emerald-800 block truncate">
                                  Troco para R$ {trocoInfo.trocoParaText}
                                  {trocoInfo.valorTrocoCalculado !== undefined && (
                                    <strong className="ml-1 text-emerald-950">
                                      • Devolver R$ {trocoInfo.valorTrocoCalculado.toFixed(2).replace('.', ',')}
                                    </strong>
                                  )}
                                </span>
                              </div>
                              <span className="text-[10px] bg-emerald-200/90 text-emerald-950 font-bold px-1.5 py-0.5 rounded shrink-0">
                                Levar Troco
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Detalhes Colapsáveis (Itens, Anti-esquecimento, Cobrança, Taxa, Data/Hora) */}
                      {isExpanded && (
                        <div className="pt-2 border-t border-dashed border-stone-200 text-xs space-y-2 bg-stone-50/50 -mx-3.5 -mb-3.5 sm:-mx-4 sm:-mb-4 p-3.5 sm:p-4 rounded-b-xl">
                          {/* Anti-esquecimento alert */}
                          {attentionItems.length > 0 && !isDeliveredInRoute && (
                            <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800">
                                <AlertTriangle size={13} className="text-amber-600 shrink-0" />
                                <span>⚠️ Conferir itens antes de sair:</span>
                              </div>
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {attentionItems.map((ai, i) => (
                                  <span
                                    key={i}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-amber-200 text-[10px] font-bold text-amber-900"
                                  >
                                    <span>{ai.item.quantidade}x</span>
                                    <span>{ai.item.nomeProduto || (ai.item as any).nome || 'Item'}</span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Itens do Pedido */}
                          {order.itens && order.itens.length > 0 && (
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                                Itens do Pedido:
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {order.itens.map((it, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-stone-200 text-[10px] text-stone-700"
                                  >
                                    <span className="font-bold">{it.quantidade}x</span>
                                    <span>{it.nomeProduto}</span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Taxa do Entregador & Cobrança & Horário */}
                          <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
                            {/* Taxa da Corrida: visível se configurada pelo operador ou se já entregue */}
                            {(showTaxaDuringDelivery || isDeliveredInRoute) && (
                              <span className="font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 text-[11px]">
                                Taxa da Corrida:{' '}
                                {order.isComplemento && (order.enderecoEntrega?.taxaEntrega || 0) === 0
                                  ? 'R$ 0,00 (Complemento)'
                                  : `R$ ${(order.enderecoEntrega?.taxaEntrega || 0).toFixed(2).replace('.', ',')}${
                                      order.isComplemento ? ' (Complemento)' : ''
                                    }`}
                              </span>
                            )}

                            <span className="text-stone-600 text-[11px]">
                              Cobrança: <strong>{order.formaPagamentoDetalhe || order.metodoPagamento}</strong>
                              {order.pagamentoPendente && (
                                <span className="text-amber-700 font-bold ml-1 bg-amber-50 px-1 py-0.5 rounded border border-amber-200 text-[10px]">
                                  Receber na entrega
                                </span>
                              )}
                              {trocoInfo.hasTroco && (
                                <span className="text-emerald-800 font-bold ml-1 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 text-[10px] inline-flex items-center gap-1">
                                  <Banknote size={10} />
                                  Troco p/ R$ {trocoInfo.trocoParaText}
                                </span>
                              )}
                            </span>

                            <span className="text-[10px] text-stone-400 flex items-center gap-1 ml-auto">
                              <Clock size={10} className="text-stone-400" />
                              <span>{order.dataCriacao}</span>
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: HISTÓRICO DO TURNO ATIVO */}
        {activeTab === 'historico' && (
          <div className="space-y-5">
            {/* Shift Financial Summary Header Card */}
            <div className="bg-white rounded-2xl border border-stone-200/90 p-5 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#D94B2B]/10 text-[#D94B2B] flex items-center justify-center font-bold">
                    <Clock size={18} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-stone-900">Histórico de Entregas do Turno Ativo</h2>
                    <p className="text-[11px] text-stone-500">
                      Entregas realizadas permanecem ativas até a conclusão do acerto financeiro com o caixa.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-300 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    <span>Turno em Andamento</span>
                  </span>
                </div>
              </div>

              {/* Metric Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-stone-50 p-4 rounded-xl border border-stone-200/80">
                  <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Total Entregue no Turno</span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black font-serif text-stone-900">{completedShiftOrders.length}</span>
                    <span className="text-xs text-stone-500 font-medium">entregas</span>
                  </div>
                </div>

                <div className="bg-emerald-50/60 p-4 rounded-xl border border-emerald-200">
                  <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">
                    A Receber (Pendente de Acerto)
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black font-serif text-emerald-900">
                      R$ {totalReceberPendente.toFixed(2).replace('.', ',')}
                    </span>
                    <span className="text-xs font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md">
                      {activeUnpaidShiftOrders.length} pendente(s)
                    </span>
                  </div>
                </div>

                <div className="bg-stone-50 p-4 rounded-xl border border-stone-200/80">
                  <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Já Acertado / Pago</span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black font-serif text-stone-800">
                      R$ {totalJaRecebidoTurno.toFixed(2).replace('.', ',')}
                    </span>
                    <span className="text-xs text-stone-500 font-medium">({settledShiftOrders.length} entregas)</span>
                  </div>
                </div>
              </div>

              {/* Status Note */}
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
                <HelpCircle size={16} className="text-amber-600 shrink-0" />
                <span>
                  <strong>Importante para o entregador:</strong> O seu histórico permanece visível e ativo nesta tela com a soma dos seus valores a receber até que o caixa da loja faça o fechamento e marque as suas entregas como pagas.
                </span>
              </div>
            </div>

            {/* List of Active (Unpaid) Deliveries */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-2">
                  <Clock size={14} className="text-amber-600" />
                  <span>Entregas Ativas do Turno (Aguardando Acerto Financeiro) ({activeUnpaidShiftOrders.length})</span>
                </h3>
              </div>

              {activeUnpaidShiftOrders.length === 0 ? (
                <div className="bg-white p-8 rounded-2xl border border-stone-200 text-center space-y-1">
                  <CheckCircle2 size={36} className="mx-auto text-emerald-500 mb-1" />
                  <p className="text-xs font-bold text-stone-700">Nenhuma entrega com acerto pendente neste turno</p>
                  <p className="text-[11px] text-stone-400">
                    Ao confirmar a entrega de pedidos no itinerário, eles aparecerão aqui com a taxa calculada para conferência.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeUnpaidShiftOrders.map((order) => {
                    const locCode = getOrderCodigoLocalizador(order);
                    const taxa = order.enderecoEntrega?.taxaEntrega || 0;

                    return (
                      <div
                        key={order.id}
                        className="bg-white rounded-2xl border border-stone-200 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-stone-300 transition-all"
                      >
                        <div className="space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-lg bg-stone-900 text-white font-serif font-bold text-xs">
                              Pedido {formatOrderNumber(order.senha)}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-950 font-mono font-bold text-xs border border-amber-300 flex items-center gap-1">
                              <KeyRound size={11} className="text-amber-700" />
                              <span>Localizador: {locCode}</span>
                            </span>
                            {order.isComplemento && (
                              <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-purple-100 text-purple-900 border border-purple-300">
                                Complemento ({order.complementoInfo?.motivo || 'Reentrega'})
                              </span>
                            )}
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              🟡 Aguardando Pagamento do Caixa
                            </span>
                            <span className="text-[11px] text-stone-400">{order.dataCriacao}</span>
                          </div>

                          <div className="text-xs text-stone-800 font-semibold flex items-center gap-1 pt-0.5">
                            <User size={13} className="text-stone-400" />
                            <span>{order.cliente}</span>
                            {order.enderecoEntrega && (
                              <span className="text-stone-500 font-normal">
                                • {order.enderecoEntrega.rua}, {order.enderecoEntrega.numero} ({order.enderecoEntrega.bairro}
                                {order.enderecoEntrega.cidade
                                  ? `, ${order.enderecoEntrega.cidade}`
                                  : storeCityFallback
                                  ? `, ${storeCityFallback}`
                                  : ''})
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-stone-500 pt-0.5">
                            Cobrado do cliente: <strong>{order.formaPagamentoDetalhe || order.metodoPagamento}</strong>
                            {order.trocoPara && ` (Troco p/ R$ ${order.trocoPara})`}
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-end justify-between sm:justify-center border-t sm:border-t-0 pt-2 sm:pt-0 border-stone-100 shrink-0">
                          <span className="text-[10px] uppercase font-bold text-stone-400">Taxa a Receber</span>
                          <span className="text-base font-black font-serif text-emerald-700">
                            R$ {taxa.toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* List of Already Settled Deliveries (If any) */}
            {settledShiftOrders.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-2">
                    <CheckCircle size={14} className="text-emerald-600" />
                    <span>Entregas Já Pagas / Acerto Concluído neste Turno ({settledShiftOrders.length})</span>
                  </h3>
                </div>

                <div className="space-y-2 opacity-85">
                  {settledShiftOrders.map((order) => {
                    const locCode = getOrderCodigoLocalizador(order);
                    const taxa = order.enderecoEntrega?.taxaEntrega || 0;

                    return (
                      <div
                        key={order.id}
                        className="bg-stone-50 rounded-2xl border border-stone-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-stone-900">Pedido {formatOrderNumber(order.senha)}</span>
                            <span className="font-mono text-stone-600 bg-stone-200 px-2 py-0.5 rounded text-[11px]">
                              Localizador: {locCode}
                            </span>
                            {order.isComplemento && (
                              <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-purple-100 text-purple-900 border border-purple-300">
                                Complemento ({order.complementoInfo?.motivo || 'Reentrega'})
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              ✓ Acerto Concluído pelo Caixa
                            </span>
                          </div>
                          <div className="text-stone-600">
                            {order.cliente} • {order.enderecoEntrega?.rua}, {order.enderecoEntrega?.numero}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 font-bold text-stone-700">
                          <span>Taxa:</span>
                          <span className="text-emerald-800">
                            R$ {taxa.toFixed(2).replace('.', ',')}
                            {order.isComplemento && taxa === 0 && (
                              <span className="text-[10px] text-stone-500 font-normal ml-1">(Sem taxa)</span>
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Manual Code Input Modal (Digitar Código Localizador de 8 dígitos) */}
      {isManualInputModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
                <KeyRound size={18} className="text-amber-600" />
                <span>Digitar Código Localizador</span>
              </h3>
              <button
                onClick={() => setIsManualInputModalOpen(false)}
                className="p-1.5 bg-stone-100 hover:bg-stone-200 rounded-xl text-stone-700 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              Digite o <strong>código localizador de 8 dígitos</strong> impresso logo abaixo do número do pedido no ticket:
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setIsManualInputModalOpen(false);
                handleLocateCode(manualCodeInput);
              }}
              className="space-y-4"
            >
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  autoFocus
                  value={manualCodeInput}
                  onChange={(e) => setManualCodeInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="Ex: 84920153"
                  className="w-full text-center tracking-[4px] font-mono font-bold text-xl py-3 px-4 rounded-xl border-2 border-stone-300 focus:border-[#D94B2B] focus:outline-hidden bg-stone-50 focus:bg-white text-stone-900"
                />
                <span className="block text-[10px] text-stone-400 text-center mt-1">8 dígitos numéricos</span>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsManualInputModalOpen(false)}
                  className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={manualCodeInput.trim().length === 0}
                  className="flex-1 py-2.5 bg-[#D94B2B] hover:bg-[#b83b1e] text-white rounded-xl text-xs font-bold transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  Localizar Pedido
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Camera QR Scanner Modal with jsQR Detection */}
      {isCameraScannerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
                <Camera size={20} className="text-[#D94B2B]" />
                <span>Escanear QR Code do Ticket</span>
              </h3>
              <button onClick={stopCamera} className="p-1.5 bg-stone-100 hover:bg-stone-200 rounded-xl text-stone-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-stone-600">
              Aponte a câmera para o QR Code do ticket de entrega para ler o código localizador automaticamente:
            </p>

            <div className="relative w-full h-64 bg-black rounded-xl overflow-hidden flex items-center justify-center border border-stone-300">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-0 border-2 border-dashed border-amber-400/80 m-8 rounded-xl pointer-events-none flex items-center justify-center">
                <div className="bg-black/70 text-amber-300 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5">
                  <QrCode size={14} />
                  <span>Enquadre o QR Code aqui</span>
                </div>
              </div>
            </div>

            {cameraError && (
              <p className="text-xs text-red-600 bg-red-50 p-3 rounded-xl border border-red-200">{cameraError}</p>
            )}

            {/* Alternativa para digitar o código manualmente */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setManualCodeInput('');
                  setIsManualInputModalOpen(true);
                }}
                className="w-full py-3 px-4 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 border border-stone-300 cursor-pointer"
              >
                <KeyRound size={16} className="text-[#D94B2B]" />
                <span>Digitar Código Localizador (8 Dígitos)</span>
              </button>
            </div>

            <div className="flex justify-end pt-2 border-t border-stone-100">
              <button
                onClick={stopCamera}
                className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Fechar Câmera
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL ALERTA: PRODUTO PASSÍVEL DE ESQUECIMENTO AO AGREGAR AO ITINERÁRIO */}
      {/* ========================================================================= */}
      {pendingAttentionOrder && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border-2 border-amber-400 space-y-4 animate-in fade-in zoom-in-95">
            {/* Cabeçalho do Alerta */}
            <div className="flex items-start gap-3.5 pb-2 border-b border-amber-100">
              <div className="p-3 bg-amber-100 text-amber-700 rounded-2xl shrink-0 flex items-center justify-center shadow-xs">
                <AlertTriangle size={28} className="text-amber-600 animate-pulse" />
              </div>
              <div className="space-y-0.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md inline-block">
                  Conferência Obrigatória de Coleta
                </span>
                <h3 className="text-base font-black text-stone-900 leading-tight">
                  Produto Passível de Esquecimento!
                </h3>
                <p className="text-xs text-stone-600 font-medium">
                  Pedido <strong className="text-stone-900 font-bold">{formatOrderNumber(pendingAttentionOrder.order.senha)}</strong> • Localizador:{' '}
                  <strong className="font-mono text-amber-900 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                    {getOrderCodigoLocalizador(pendingAttentionOrder.order)}
                  </strong>
                </p>
              </div>
            </div>

            {/* Mensagem de Instrução */}
            <div className="p-3 bg-amber-50/90 rounded-2xl border border-amber-200 text-xs text-amber-950 space-y-1">
              <p className="font-bold flex items-center gap-1.5 text-amber-900">
                <span>⚠️</span>
                <span>Atenção antes de colocar na bag:</span>
              </p>
              <p className="text-amber-900/90 leading-relaxed text-[11.5px]">
                Este pedido contém itens de atenção especial que costumam ser esquecidos (bebidas da geladeira, sobremesas, acompanhamentos ou talheres). Por favor, verifique se coletou todos os itens abaixo antes de prosseguir:
              </p>
            </div>

            {/* Lista com destaque dos Itens Passíveis de Esquecimento */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {pendingAttentionOrder.attentionItems.map((att, idx) => {
                const catalogProd = products.find((p) => p.id === att.item.produtoId);
                const itemName = att.item.nomeProduto || (att.item as any).nome || catalogProd?.nome || 'Item do Pedido';
                const complementos = att.item.complementosSelecionados || [];
                return (
                  <div
                    key={`${att.item.produtoId}-${idx}`}
                    className="p-3 rounded-2xl bg-amber-50/60 border border-amber-300 flex items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-3xl shrink-0" role="img" aria-label={att.config.label}>
                        {att.config.emoji}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-black text-amber-950 bg-amber-200/90 px-1.5 py-0.5 rounded-md shrink-0">
                            {att.item.quantidade}x
                          </span>
                          <span className="text-sm font-black text-stone-900 break-words">
                            {itemName}
                          </span>
                        </div>
                        {complementos.length > 0 && (
                          <p className="text-[11px] text-stone-600 font-medium break-words mt-0.5">
                            + {complementos.map((c) => c.ingredienteNome).join(', ')}
                          </p>
                        )}
                        {att.item.observacao && (
                          <p className="text-[10px] text-stone-500 italic break-words mt-0.5">
                            Obs: {att.item.observacao}
                          </p>
                        )}
                        <span className="text-[10.5px] text-amber-800 font-bold block mt-0.5">
                          {att.config.label}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs font-black text-amber-900 bg-white border border-amber-300 px-2.5 py-1 rounded-xl shrink-0 shadow-2xs">
                      Conferir
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Botões de Ação */}
            <div className="pt-2 space-y-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => {
                  const targetOrd = pendingAttentionOrder.order;
                  setPendingAttentionOrder(null);
                  executeAggregateOrder(targetOrd);
                }}
                className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white rounded-2xl text-sm font-black shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <CheckCircle2 size={18} />
                <span>OK, Coletado</span>
              </button>

              <button
                type="button"
                onClick={() => setPendingAttentionOrder(null)}
                className="w-full py-2 px-3 text-xs text-stone-500 hover:text-stone-700 font-bold hover:bg-stone-100 rounded-xl transition-colors cursor-pointer text-center"
              >
                Voltar e conferir na cozinha
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
