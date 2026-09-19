import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useStore } from '../context/StoreContext';
import { Order } from '../types';
import { getOrderAttentionItems } from '../utils/alertIcons';
import { getOrderCodigoLocalizador } from '../utils/orderUtils';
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
    settings,
    assignOrderDriver,
    updateOrderRouteOrder,
    confirmOrderDelivery,
    updateOrderStatus,
    markOutForDelivery,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'itinerario' | 'historico'>('itinerario');
  const [searchTerm, setSearchTerm] = useState('');
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [isManualInputModalOpen, setIsManualInputModalOpen] = useState(false);
  const [manualCodeInput, setManualCodeInput] = useState('');
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string>('all');
  const [isLockedByToken, setIsLockedByToken] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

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

  // Salva no localStorage para não perder a rota em caso de reload no celular
  useEffect(() => {
    if (typeof window === 'undefined' || selectedDriverId === 'all') return;
    try {
      localStorage.setItem(`driver_route_completed_${selectedDriverId}`, JSON.stringify(routeCompletedOrderIds));
    } catch {}
  }, [routeCompletedOrderIds, selectedDriverId]);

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
        }
      }
    } catch (e) {
      console.warn('Erro ao detectar driverToken:', e);
    }
  }, [drivers]);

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
      // Só visualiza se o entregador tiver permissão de ver prontos e o status for 'Pronto' (ou saiuParaEntrega)
      if (!activeDriver?.permissaoVerProntos) return false;
      if (ord.status !== 'Pronto' && !ord.saiuParaEntrega) return false;
    }
    return true;
  });

  // Pedidos pendentes do entregador selecionado (em sua rota de entrega)
  const myPendingOrders = filteredActiveOrders
    .filter((ord) => selectedDriverId !== 'all' && ord.deliveryDriverId === selectedDriverId)
    .sort((a, b) => {
      const rA = a.deliveryRouteOrder ?? 999;
      const rB = b.deliveryRouteOrder ?? 999;
      if (rA !== rB) return rA - rB;
      return a.id.localeCompare(b.id);
    });

  // Pedidos não atribuídos ou abertos para coleta (ou de todos se selectedDriverId === 'all')
  const otherActiveOrders = filteredActiveOrders.filter((ord) => {
    if (selectedDriverId === 'all') return true;
    return ord.deliveryDriverId !== selectedDriverId;
  });

  // Pedidos entregues nesta rota ativa (que vão para o ÚLTIMO da lista até concluir toda a rota)
  // Regra: "a rota (itinerário) fica na tela até cocluir a rota ao apertar concluir o pedido vai para o ultimo da lista conluiu todos vai para o historico do turno do entregador"
  const myCompletedInRoute = routeCompletedOrderIds
    .map((id) => allDeliveryOrders.find((o) => o.id === id && o.status === 'Entregue'))
    .filter((o): o is Order => !!o && (selectedDriverId === 'all' || o.deliveryDriverId === selectedDriverId));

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

  // Shift completed orders (Histórico do Turno Ativo)
  // Regra: mostram as entregas concluídas do turno ativo. O histórico fica ativo até o pagamento for concluído.
  const completedShiftOrders = allDeliveryOrders.filter((ord) => {
    if (ord.status !== 'Entregue') return false;
    // Filtrar por entregador ativo
    if (selectedDriverId !== 'all' && ord.deliveryDriverId !== selectedDriverId) return false;
    // Filtrar pelo turno ativo atual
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
    markOutForDelivery(orderId);
    playBeepSound();
    const ord = allDeliveryOrders.find((o) => o.id === orderId);
    setFeedbackMessage({
      type: 'info',
      text: `🛵 Pedido #${ord?.senha || ''} marcado como "Saiu para Entrega"! Você já pode iniciar o trajeto.`,
    });
  };

  // Marca todos os pendentes da rota como saiu para entrega
  const handleMarkAllOutForDelivery = () => {
    myPendingOrders.forEach((o) => {
      if (o.status !== 'Saiu para Entrega' && !o.saiuParaEntrega) {
        markOutForDelivery(o.id);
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
    setRouteCompletedOrderIds((prev) => (prev.includes(orderId) ? prev : [...prev, orderId]));
    confirmOrderDelivery(orderId);
    playBeepSound();

    const remainingPending = myPendingOrders.filter((o) => o.id !== orderId);

    if (remainingPending.length > 0) {
      // Ainda há pedidos na rota! A rota permanece na tela e o pedido vai para o último da lista
      setFeedbackMessage({
        type: 'success',
        text: `✅ Pedido #${justCompleted?.senha || ''} concluído! Movido para o final da lista da rota. Próximo pedido ativo no topo.`,
      });
    } else {
      // Concluiu todos os pedidos da rota!
      // Regra: "concluiu todos vai para o historico do turno do entregador"
      setFeedbackMessage({
        type: 'success',
        text: `🎉 Toda a rota foi concluída com sucesso! Todas as entregas foram enviadas para o Histórico do Turno.`,
      });
      setTimeout(() => {
        setRouteCompletedOrderIds([]);
        setActiveTab('historico');
      }, 900);
    }
  };

  // Action to locate an order by locator code or order number and aggregate it to the driver
  const handleLocateCode = useCallback((rawCode: string) => {
    const clean = rawCode.trim().replace(/[^a-zA-Z0-9]/g, '');
    if (!clean) return;

    // Search in ALL delivery orders from the system
    const targetOrder = allDeliveryOrders.find((ord) => {
      const loc = getOrderCodigoLocalizador(ord);
      return (
        loc === clean ||
        ord.senha.replace(/[^a-zA-Z0-9]/g, '') === clean ||
        ord.id.toLowerCase() === clean.toLowerCase()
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
        text: `O Pedido #${targetOrder.senha} foi cancelado pelo estabelecimento.`,
      });
      return;
    }

    // Caso 2: Pedido já entregue
    if (targetOrder.status === 'Entregue') {
      if (activeDriver && targetOrder.deliveryDriverId === activeDriver.id) {
        playBeepSound();
        setActiveTab('historico');
        setFeedbackMessage({
          type: 'info',
          text: `Pedido #${targetOrder.senha} já foi entregue por você neste turno! Detalhes disponíveis no Histórico do Turno.`,
        });
      } else {
        setFeedbackMessage({
          type: 'info',
          text: `O Pedido #${targetOrder.senha} (Localizador: ${locCode}) já foi finalizado e entregue.`,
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
        text: `⛔ Bloqueado: O Pedido #${targetOrder.senha} (Localizador: ${locCode}) já foi agregado pelo entregador "${nomeOutro}". Outro entregador não pode agregar o mesmo pedido! Somente o operador na Área do Entregador pode liberar este pedido para coleta novamente.`,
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
        text: `Pedido #${targetOrder.senha} conferido no seu itinerário! Status garantido como PRONTO.`,
      });
      return;
    }

    // Caso 5: Pedido DISPONÍVEL para coleta (sem entregador vinculado)
    // Regra: "o entregador que não tem permissão de ver os pedidos prontos, ao scanear ou digitar o código localizador agrega o pedido ao seu portal de entrega, e vincula para ser entregue."
    // Regra: "se caso o entregador escanear o pedido o status do pedido avança e altera para pronto."
    if (!targetOrder.deliveryDriverId) {
      if (!activeDriver) {
        setFeedbackMessage({
          type: 'error',
          text: 'Selecione seu nome de entregador no topo do portal antes de agregar o pedido ao seu itinerário.',
        });
        return;
      }

      // Agrega o pedido ao portal deste entregador e vincula para ser entregue
      assignOrderDriver(targetOrder.id, activeDriver.id);

      // Avança o status do pedido para 'Pronto'
      if (targetOrder.status !== 'Pronto' && targetOrder.status !== 'Saiu para Entrega') {
        updateOrderStatus(targetOrder.id, 'Pronto', { prontoCozinha: true });
      }

      // Define ordem na rota do entregador
      const myOrders = allDeliveryOrders.filter(
        (o) => o.deliveryDriverId === activeDriver.id && o.status !== 'Entregue' && o.status !== 'Cancelado'
      );
      updateOrderRouteOrder(targetOrder.id, myOrders.length + 1);

      playBeepSound();
      setActiveTab('itinerario');
      setScanResult(null); // Mantém toda a rota visível
      setFeedbackMessage({
        type: 'success',
        text: `✅ Pedido #${targetOrder.senha} (Localizador: ${locCode}) agregado com sucesso! Status avançado para PRONTO e vinculado à sua rota.`,
      });
      return;
    }
  }, [allDeliveryOrders, activeDriver, drivers, assignOrderDriver, updateOrderRouteOrder, updateOrderStatus, playBeepSound]);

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
      <header className="bg-stone-900 text-white px-6 py-4 flex items-center justify-between sticky top-0 z-40 shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#D94B2B] flex items-center justify-center text-white shadow-sm">
            <Bike size={20} />
          </div>
          <div>
            <h1 className="text-base font-serif font-bold tracking-tight">
              {activeDriver ? `Portal de Entregas - ${activeDriver.nome}` : `Portal do Entregador - ${settings.nomeLoja || 'FastOrder'}`}
            </h1>
            <p className="text-[11px] text-stone-400">Coleta por Código Localizador • Itinerário • Histórico de Turno</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {onBackToAdmin && (
            <button
              onClick={onBackToAdmin}
              className="px-3.5 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 rounded-lg text-xs font-semibold transition-colors border border-stone-700 cursor-pointer"
            >
              Painel Admin
            </button>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 md:p-6 space-y-6">
        {/* Driver identity banner */}
        {activeDriver && (
          <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0">
                {activeDriver.nome.charAt(0)}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xs font-bold text-emerald-900">Entregador: {activeDriver.nome}</h3>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                    activeDriver.permissaoVerProntos
                      ? 'bg-blue-100 text-blue-800 border border-blue-200'
                      : 'bg-stone-200 text-stone-700 border border-stone-300'
                  }`}>
                    {activeDriver.permissaoVerProntos ? <Eye size={10} /> : <EyeOff size={10} />}
                    <span>{activeDriver.permissaoVerProntos ? 'Auto-coleta Permitida' : 'Apenas Atribuídos'}</span>
                  </span>
                </div>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  {activeDriver.permissaoVerProntos
                    ? 'Você pode escanear ou digitar o código localizador para coletar pedidos prontos da cozinha.'
                    : 'Modo restrito: visualize e entregue pedidos atribuídos pela expedição/caixa.'}
                </p>
              </div>
            </div>
            {!isLockedByToken && (
              <button
                onClick={() => setSelectedDriverId('all')}
                className="text-xs font-semibold text-emerald-800 underline hover:text-emerald-950 cursor-pointer shrink-0"
              >
                Trocar seleção
              </button>
            )}
          </div>
        )}

        {!activeDriver && (
          <div className="bg-amber-50 border border-amber-200 p-5 rounded-2xl space-y-3 shadow-2xs">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
              <ShieldAlert size={18} className="text-amber-600" />
              <span>Identificação do Entregador Necessária</span>
            </div>
            <p className="text-xs text-amber-800 leading-relaxed">
              Para visualizar seu itinerário e histórico de entregas do turno, selecione seu nome de entregador abaixo ou use o link individual do WhatsApp.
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
            className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between shadow-xs transition-all ${
              feedbackMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : feedbackMessage.type === 'info'
                ? 'bg-blue-50 border-blue-300 text-blue-900'
                : 'bg-red-50 border-red-300 text-red-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackMessage.type === 'success' && <CheckCircle2 size={16} className="text-emerald-600" />}
              {feedbackMessage.type === 'info' && <Sparkles size={16} className="text-blue-600" />}
              {feedbackMessage.type === 'error' && <AlertTriangle size={16} className="text-red-600" />}
              <span>{feedbackMessage.text}</span>
            </div>
            <button onClick={() => setFeedbackMessage(null)} className="p-1 hover:opacity-75">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Navigation Tabs (Itinerário & Histórico do Turno) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('itinerario')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'itinerario'
                  ? 'bg-stone-900 text-white shadow-sm'
                  : 'bg-white text-stone-600 hover:bg-stone-100 border border-stone-200'
              }`}
            >
              <Bike size={16} />
              <span>Itinerário de Entregas</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                activeTab === 'itinerario' ? 'bg-amber-500 text-white' : 'bg-stone-200 text-stone-700'
              }`}>
                {sortedActiveOrders.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('historico')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'historico'
                  ? 'bg-[#D94B2B] text-white shadow-sm'
                  : 'bg-white text-stone-600 hover:bg-stone-100 border border-stone-200'
              }`}
            >
              <Clock size={16} />
              <span>Histórico do Turno</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                activeUnpaidShiftOrders.length > 0
                  ? 'bg-emerald-600 text-white'
                  : 'bg-stone-200 text-stone-700'
              }`}>
                {completedShiftOrders.length}
              </span>
              {activeUnpaidShiftOrders.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" title="Entregas ativas aguardando acerto" />
              )}
            </button>
          </div>

          {/* Quick Actions for Driver: Digitar Código ou Scanear */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setManualCodeInput('');
                setIsManualInputModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition-colors border border-stone-300 cursor-pointer"
              title="Digitar código localizador de 8 dígitos impresso no ticket"
            >
              <KeyRound size={15} className="text-amber-600" />
              <span>Digitar Localizador (8 Dígitos)</span>
            </button>

            <button
              onClick={startCamera}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
              title="Apontar a câmera para o QR Code do ticket de entrega"
            >
              <Camera size={15} className="text-amber-400" />
              <span>Escanear QR Code</span>
            </button>
          </div>
        </div>

        {/* Tab 1: ITINERÁRIO & COLETAS */}
        {activeTab === 'itinerario' && (
          <div className="space-y-4">
            {/* Controls Bar */}
            <div className="bg-white p-4 md:p-5 rounded-2xl border border-stone-200/80 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 flex-1">
                {/* Search */}
                <div className="relative flex-1 min-w-[240px]">
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar por código localizador (8 dígitos), pedido, cliente ou rua..."
                    className="w-full pl-10 pr-8 py-2.5 text-xs rounded-xl border border-stone-300 bg-stone-50 focus:bg-white focus:outline-hidden focus:border-[#D94B2B] text-stone-900"
                  />
                  {searchTerm && (
                    <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600">
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Driver Selector: ONLY visible if NOT locked by token */}
                {!isLockedByToken && (
                  <select
                    value={selectedDriverId}
                    onChange={(e) => setSelectedDriverId(e.target.value)}
                    className="px-3.5 py-2.5 text-xs rounded-xl border border-stone-300 bg-stone-50 text-stone-900 focus:outline-hidden focus:border-[#D94B2B]"
                  >
                    <option value="all">Todos os Entregadores (Geral)</option>
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>Entregador: {d.nome}</option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {scanResult && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-900 text-xs font-bold border border-amber-300">
                    <span>Filtro Localizador: {scanResult}</span>
                    <button onClick={() => setScanResult(null)} className="hover:text-amber-950"><X size={13} /></button>
                  </div>
                )}
              </div>
            </div>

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
                {sortedActiveOrders.map((order, idx) => {
                  const attentionItems = getOrderAttentionItems(order);
                  const assignedDriver = drivers.find((d) => d.id === order.deliveryDriverId);
                  const isMyOrder = order.deliveryDriverId === selectedDriverId;
                  const isUnassigned = !order.deliveryDriverId;
                  const locCode = getOrderCodigoLocalizador(order);

                  // Verifica se é pedido concluído que foi para o final da lista até o fim da rota
                  const isDeliveredInRoute = order.status === 'Entregue';
                  // Posição entre os pendentes da rota do entregador ativo
                  const myPendingIdx = isMyOrder && !isDeliveredInRoute
                    ? myPendingOrders.findIndex((o) => o.id === order.id)
                    : -1;
                  // É o primeiro pedido da rota pendente?
                  const isFirstInRoute = myPendingIdx === 0;

                  return (
                    <div
                      key={order.id}
                      className={`bg-white rounded-2xl border transition-all p-5 flex flex-col md:flex-row gap-5 items-start md:items-center justify-between ${
                        isDeliveredInRoute
                          ? 'border-emerald-200 bg-emerald-50/20 opacity-85'
                          : isFirstInRoute
                          ? 'border-blue-400 shadow-md bg-blue-50/15 ring-2 ring-blue-400/20'
                          : isMyOrder
                          ? 'border-stone-300 shadow-2xs bg-white'
                          : 'border-stone-200 shadow-2xs hover:border-stone-300'
                      }`}
                    >
                      {/* Left: Route Order & Order Info */}
                      <div className="flex items-start gap-4 flex-1">
                        {/* Route Sequence Badge */}
                        {isDeliveredInRoute ? (
                          <div className="flex flex-col items-center gap-1 bg-emerald-100/80 p-2.5 rounded-xl border border-emerald-300 shrink-0 text-emerald-900 min-w-[70px]">
                            <CheckCircle2 size={18} className="text-emerald-700" />
                            <span className="text-[9px] font-bold tracking-tight">CONCLUÍDO</span>
                            <span className="text-[9px] text-emerald-700 font-semibold text-center leading-tight">Fim da lista</span>
                          </div>
                        ) : isFirstInRoute ? (
                          <div className="flex flex-col items-center gap-1 bg-blue-600 text-white p-2.5 rounded-xl shadow-xs shrink-0 min-w-[70px]">
                            <span className="text-[9px] font-bold text-blue-100 tracking-wider">ROTA</span>
                            <span className="text-lg font-extrabold text-white leading-none">#1</span>
                            <span className="text-[9px] font-bold uppercase tracking-wider bg-blue-800/80 px-1.5 py-0.5 rounded text-blue-100 mt-0.5">
                              {order.saiuParaEntrega || order.status === 'Saiu para Entrega' ? 'Na Rua' : 'Atual'}
                            </span>
                          </div>
                        ) : myPendingIdx > 0 ? (
                          <div className="flex flex-col items-center gap-1 bg-stone-100 p-2 rounded-xl border border-stone-200 shrink-0 min-w-[70px]">
                            <span className="text-[10px] font-bold text-stone-500">ROTA</span>
                            <span className="text-base font-bold text-stone-900">#{myPendingIdx + 1}</span>
                            <div className="flex flex-col gap-0.5 pt-1 border-t border-stone-200 w-full">
                              <button
                                onClick={() => handleMoveOrder(order.id, 'up')}
                                disabled={myPendingIdx === 0}
                                className="p-1 hover:bg-stone-200 rounded text-stone-700 disabled:opacity-30 cursor-pointer"
                                title="Mover para cima na rota"
                              >
                                <ArrowUp size={13} />
                              </button>
                              <button
                                onClick={() => handleMoveOrder(order.id, 'down')}
                                disabled={myPendingIdx === myPendingOrders.length - 1}
                                className="p-1 hover:bg-stone-200 rounded text-stone-700 disabled:opacity-30 cursor-pointer"
                                title="Mover para baixo na rota"
                              >
                                <ArrowDown size={13} />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-1 bg-stone-100 p-2 rounded-xl border border-stone-200 shrink-0 min-w-[70px]">
                            <Package size={16} className="text-stone-500" />
                            <span className="text-[10px] font-bold text-stone-600">COLETA</span>
                          </div>
                        )}

                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-1 rounded-lg bg-stone-900 text-white font-serif font-bold text-xs">
                              Pedido #{order.senha}
                            </span>

                            {/* CÓDIGO LOCALIZADOR EM DESTAQUE */}
                            <span
                              className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-950 border border-amber-300 font-mono font-bold text-xs flex items-center gap-1"
                              title="Código localizador de 8 dígitos impresso no ticket"
                            >
                              <KeyRound size={12} className="text-amber-700" />
                              <span>Localizador: {locCode}</span>
                            </span>

                            {/* Status do Pedido */}
                            {isDeliveredInRoute ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                                <CheckCircle2 size={12} className="text-emerald-700" />
                                <span>Entregue com Sucesso</span>
                              </span>
                            ) : order.saiuParaEntrega || order.status === 'Saiu para Entrega' ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-900 border border-blue-300 flex items-center gap-1">
                                <Bike size={12} className="text-blue-700" />
                                <span>🛵 Saiu para Entrega</span>
                              </span>
                            ) : (
                              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                order.status === 'Pronto'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : order.status === 'Preparando'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-stone-100 text-stone-700'
                              }`}>
                                {order.status === 'Pronto' ? '✓ Pronto para Entrega' : order.status}
                              </span>
                            )}

                            {assignedDriver && (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                                Atribuído a: {assignedDriver.nome}
                              </span>
                            )}
                            <span className="text-xs text-stone-400">{order.dataCriacao}</span>
                          </div>

                          <div>
                            <h4 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                              <User size={14} className="text-stone-400" />
                              <span>{order.cliente}</span>
                              {order.whatsapp && <span className="text-xs text-stone-500">({order.whatsapp})</span>}
                            </h4>
                            {order.enderecoEntrega ? (
                              <p className="text-xs text-stone-600 flex items-start gap-1.5 mt-1 leading-relaxed">
                                <MapPin size={14} className="text-[#D94B2B] shrink-0 mt-0.5" />
                                <span>
                                  {order.enderecoEntrega.rua}, Nº {order.enderecoEntrega.numero} - {order.enderecoEntrega.bairro}
                                  {order.enderecoEntrega.cidade ? `, ${order.enderecoEntrega.cidade}` : ''}
                                  {order.enderecoEntrega.complemento ? ` (${order.enderecoEntrega.complemento})` : ''}
                                </span>
                              </p>
                            ) : (
                              <p className="text-xs text-stone-500 italic mt-1">Sem endereço cadastrado</p>
                            )}
                          </div>

                          {/* Anti-esquecimento alert */}
                          {attentionItems.length > 0 && !isDeliveredInRoute && (
                            <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                                <AlertTriangle size={14} className="text-amber-600 shrink-0" />
                                <span>⚠️ Conferir itens antes de sair:</span>
                              </div>
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {attentionItems.map((ai, i) => (
                                  <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-amber-200 text-[11px] font-bold text-amber-900">
                                    <span>{ai.item.quantidade}x</span>
                                    <span>{ai.item.nomeProduto}</span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Taxa do Entregador & Pagamento */}
                          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                            <span className="font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                              Taxa da Corrida: R$ {(order.enderecoEntrega?.taxaEntrega || 0).toFixed(2).replace('.', ',')}
                            </span>
                            <span className="text-stone-500">
                              Cobrança: <strong>{order.formaPagamentoDetalhe || order.metodoPagamento}</strong>
                              {order.pagamentoPendente && (
                                <span className="text-amber-700 font-bold ml-1">(Receber na entrega)</span>
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Actions & Sequence (Sair p/ Entrega -> Concluir Entrega) */}
                      <div className="flex flex-col gap-2.5 shrink-0 w-full md:w-auto pt-3 md:pt-0 border-t md:border-t-0 border-stone-100">
                        {isUnassigned && activeDriver && activeDriver.permissaoVerProntos && (
                          <button
                            onClick={() => {
                              assignOrderDriver(order.id, activeDriver.id);
                              if (order.status !== 'Pronto' && order.status !== 'Saiu para Entrega') {
                                updateOrderStatus(order.id, 'Pronto', { prontoCozinha: true });
                              }
                              playBeepSound();
                              setFeedbackMessage({
                                type: 'success',
                                text: `Pedido #${order.senha} atribuído com sucesso a ${activeDriver.nome}! Status avançado para PRONTO.`,
                              });
                            }}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                          >
                            <PlusCircle size={14} />
                            <span>Coletar Pedido</span>
                          </button>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {order.enderecoEntrega && (
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                `${order.enderecoEntrega.rua}, ${order.enderecoEntrega.numero} - ${order.enderecoEntrega.bairro}`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition-colors border border-stone-300 cursor-pointer"
                            >
                              <MapPin size={13} className="text-red-500" />
                              <span>Mapa</span>
                            </a>
                          )}

                          {/* Se for pedido já concluído nesta rota (está no fim da lista até acabar a rota) */}
                          {isDeliveredInRoute && (
                            <div className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 text-emerald-800 rounded-xl text-xs font-bold border border-emerald-200">
                              <CheckCircle2 size={14} className="text-emerald-600" />
                              <span>✓ Entregue nesta Rota</span>
                            </div>
                          )}

                          {/* Se for o PRIMEIRO da rota pendente:
                              Regra: "No seu portal de entregas os pedidos saneados devem ficar com botão sair /p entrega no primeiro da sua rota depois sim o botão concluir entrega." */}
                          {isMyOrder && !isDeliveredInRoute && isFirstInRoute && (
                            <>
                              {!order.saiuParaEntrega && order.status !== 'Saiu para Entrega' ? (
                                <button
                                  onClick={() => handleMarkOutForDelivery(order.id)}
                                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer animate-pulse"
                                  title="Marcar que saiu para realizar esta entrega"
                                >
                                  <Bike size={16} />
                                  <span>Sair p/ Entrega</span>
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleConfirmDelivery(order.id)}
                                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
                                  title="Confirmar entrega do pedido ao cliente"
                                >
                                  <CheckCircle2 size={16} />
                                  <span>Concluir Entrega</span>
                                </button>
                              )}
                            </>
                          )}

                          {/* Se for um pedido pendente subsequente (#2, #3, etc.) na rota */}
                          {isMyOrder && !isDeliveredInRoute && !isFirstInRoute && (
                            <>
                              {order.saiuParaEntrega || order.status === 'Saiu para Entrega' ? (
                                <button
                                  onClick={() => handleConfirmDelivery(order.id)}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer"
                                  title="Confirmar entrega deste pedido"
                                >
                                  <CheckCircle2 size={14} />
                                  <span>Concluir Entrega</span>
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleMarkOutForDelivery(order.id)}
                                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-stone-100 hover:bg-blue-50 text-stone-700 hover:text-blue-700 rounded-xl text-xs font-semibold transition-colors border border-stone-200 cursor-pointer"
                                  title="Marcar este pedido também como saiu para entrega"
                                >
                                  <Bike size={13} />
                                  <span>Sair p/ Entrega</span>
                                </button>
                              )}
                            </>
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
                              Pedido #{order.senha}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-950 font-mono font-bold text-xs border border-amber-300 flex items-center gap-1">
                              <KeyRound size={11} className="text-amber-700" />
                              <span>Localizador: {locCode}</span>
                            </span>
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
                                • {order.enderecoEntrega.rua}, {order.enderecoEntrega.numero} ({order.enderecoEntrega.bairro})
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
                            <span className="font-bold text-stone-900">Pedido #{order.senha}</span>
                            <span className="font-mono text-stone-600 bg-stone-200 px-2 py-0.5 rounded text-[11px]">
                              Localizador: {locCode}
                            </span>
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
                          <span className="text-emerald-800">R$ {taxa.toFixed(2).replace('.', ',')}</span>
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

            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-stone-700">Ou simule a leitura de um pedido de teste:</p>
                <button
                  onClick={() => {
                    stopCamera();
                    setManualCodeInput('');
                    setIsManualInputModalOpen(true);
                  }}
                  className="text-xs text-[#D94B2B] hover:underline font-bold"
                >
                  Digitar 8 dígitos
                </button>
              </div>

              <div className="max-h-40 overflow-y-auto space-y-1.5">
                {allDeliveryOrders
                  .filter((o) => o.status !== 'Cancelado' && o.status !== 'Entregue')
                  .map((o) => {
                    const loc = getOrderCodigoLocalizador(o);
                    const isMine = activeDriver && o.deliveryDriverId === activeDriver.id;
                    const isOther = o.deliveryDriverId && activeDriver && o.deliveryDriverId !== activeDriver.id;
                    const isAvailable = !o.deliveryDriverId;
                    const otherDriver = isOther ? drivers.find((d) => d.id === o.deliveryDriverId) : null;

                    return (
                      <button
                        key={o.id}
                        onClick={() => {
                          stopCamera();
                          handleLocateCode(loc);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          isMine
                            ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                            : isAvailable
                            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-300'
                            : 'bg-stone-50 hover:bg-stone-100 text-stone-700 border-stone-200'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-left truncate">
                          <span>Pedido #{o.senha}</span>
                          <span className="font-mono text-stone-500 font-normal text-[11px]">({loc})</span>
                          {isAvailable && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-emerald-200 text-emerald-900 font-bold shrink-0">
                              🟢 Disponível Coleta
                            </span>
                          )}
                          {isMine && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-amber-200 text-amber-900 font-bold shrink-0">
                              Seu Itinerário
                            </span>
                          )}
                          {isOther && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-sm bg-red-100 text-red-800 font-bold shrink-0">
                              🔒 Com {otherDriver?.nome || 'outro'}
                            </span>
                          )}
                        </div>
                        <span className="text-[#D94B2B] shrink-0 font-bold text-xs ml-2">Ler QR</span>
                      </button>
                    );
                  })}
              </div>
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
    </div>
  );
};
