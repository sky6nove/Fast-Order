import React, { useState, useRef, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { Order } from '../types';
import { getOrderAttentionItems } from '../utils/alertIcons';
import { Bike, Camera, Search, Check, AlertTriangle, ArrowUp, ArrowDown, MapPin, User, X, CheckCircle2, Package, PlusCircle, ShieldAlert } from 'lucide-react';

export const EntregadorPortalView: React.FC<{ onBackToAdmin?: () => void }> = ({ onBackToAdmin }) => {
  const { orders, settings, assignOrderDriver, updateOrderRouteOrder, confirmOrderDelivery } = useStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string>('all');
  const [isLockedByToken, setIsLockedByToken] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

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

  // Filter delivery orders
  const deliveryOrders = orders.filter((ord) => ord.tipoPedido === 'delivery' && ord.status !== 'Cancelado');

  // Filter based on search term or scanned result
  const filteredOrders = deliveryOrders.filter((ord) => {
    if (scanResult) {
      const cleanScan = scanResult.toLowerCase();
      const ordId = ord.id.toLowerCase();
      const ordSenha = ord.senha.toLowerCase();
      const tracking = (ord.trackingToken || '').toLowerCase();
      if (!ordId.includes(cleanScan) && !ordSenha.includes(cleanScan) && !tracking.includes(cleanScan)) {
        return false;
      }
    }
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const matchSenha = ord.senha.toLowerCase().includes(q);
      const matchCliente = ord.cliente.toLowerCase().includes(q);
      const matchRua = ord.enderecoEntrega?.rua.toLowerCase().includes(q) || false;
      if (!matchSenha && !matchCliente && !matchRua) return false;
    }
    if (selectedDriverId !== 'all') {
      // Entregador com link exclusivo ou selecionado: vê apenas as suas entregas atribuídas OU entregas não atribuídas (disponíveis para coleta)
      if (ord.deliveryDriverId && ord.deliveryDriverId !== selectedDriverId) return false;
    }
    return true;
  });

  // Sort by deliveryRouteOrder
  const sortedOrders = [...filteredOrders].sort((a, b) => {
    const rA = a.deliveryRouteOrder ?? 999;
    const rB = b.deliveryRouteOrder ?? 999;
    if (rA !== rB) return rA - rB;
    return a.id.localeCompare(b.id);
  });

  const startCamera = async () => {
    setCameraError(null);
    setIsCameraScannerOpen(true);
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        mediaStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } else {
        setCameraError('Câmera não suportada neste navegador.');
      }
    } catch (e: any) {
      console.error(e);
      setCameraError('Permissão de câmera negada ou erro ao iniciar a câmera.');
    }
  };

  const stopCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setIsCameraScannerOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleSimulateScan = (orderSenha: string) => {
    setScanResult(orderSenha);
    stopCamera();
  };

  const handleMoveOrder = (orderId: string, direction: 'up' | 'down') => {
    const currentIndex = sortedOrders.findIndex((o) => o.id === orderId);
    if (currentIndex === -1) return;
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= sortedOrders.length) return;

    const currentOrd = sortedOrders[currentIndex];
    const targetOrd = sortedOrders[targetIndex];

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
            <p className="text-[11px] text-stone-400">Coleta de Pedidos • Itinerário de Entregas Exclusivo</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {onBackToAdmin && (
            <button
              onClick={onBackToAdmin}
              className="px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 rounded-lg text-xs font-semibold transition-colors border border-stone-700 cursor-pointer"
            >
              Painel Admin
            </button>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 md:p-6 space-y-6">
        {/* If accessed via exclusive link, show secure badge */}
        {activeDriver && (
          <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex items-center justify-between shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center">
                {activeDriver.nome.charAt(0)}
              </div>
              <div>
                <h3 className="text-xs font-bold text-emerald-900">Entregador Exclusivo: {activeDriver.nome}</h3>
                <p className="text-[11px] text-emerald-700">Link seguro autenticado. Você visualiza apenas as suas entregas e pedidos disponíveis para coleta.</p>
              </div>
            </div>
            {!isLockedByToken && (
              <button
                onClick={() => setSelectedDriverId('all')}
                className="text-xs font-semibold text-emerald-800 underline hover:text-emerald-950 cursor-pointer"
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
              Você acessou o portal geral. Para visualizar seu itinerário e coletar pedidos, selecione seu nome abaixo ou utilize o seu <strong>link exclusivo</strong> enviado pelo WhatsApp.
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
                placeholder="Buscar por nº do pedido, cliente ou rua..."
                className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-stone-300 bg-stone-50 focus:bg-white focus:outline-hidden focus:border-[#D94B2B] text-stone-900"
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600">
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Driver Selector: ONLY visible if NOT locked by token and user is operator or selecting */}
            {!isLockedByToken && (
              <select
                value={selectedDriverId}
                onChange={(e) => setSelectedDriverId(e.target.value)}
                className="px-3.5 py-2.5 text-xs rounded-xl border border-stone-300 bg-stone-50 text-stone-900 focus:outline-hidden focus:border-[#D94B2B]"
              >
                <option value="all">Todos os Entregadores (Visão Geral)</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>Entregador: {d.nome}</option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {scanResult && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 text-xs font-bold border border-amber-200">
                <span>Filtro QR: #{scanResult}</span>
                <button onClick={() => setScanResult(null)} className="hover:text-amber-900"><X size={13} /></button>
              </div>
            )}
            <button
              onClick={startCamera}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
            >
              <Camera size={16} className="text-amber-400" />
              <span>Escanear QR Code</span>
            </button>
          </div>
        </div>

        {/* Orders List */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-stone-800 flex items-center gap-2">
              <Package size={16} className="text-[#D94B2B]" />
              <span>Itinerário de Entregas & Coleta ({sortedOrders.length})</span>
            </h2>
            <span className="text-[11px] text-stone-400">Ordene a rota usando as setas ↑↓</span>
          </div>

          {!activeDriver ? (
            <div className="bg-white p-12 rounded-2xl border border-stone-200 text-center">
              <User size={44} className="mx-auto text-stone-300 mb-3" />
              <p className="text-sm font-semibold text-stone-700">Selecione seu nome de entregador acima para ver seu itinerário</p>
              <p className="text-xs text-stone-400 mt-1">Cada entregador possui seu link seguro próprio com acesso restrito às suas entregas.</p>
            </div>
          ) : sortedOrders.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-stone-200 text-center">
              <Bike size={44} className="mx-auto text-stone-300 mb-3" />
              <p className="text-sm font-semibold text-stone-700">Nenhum pedido atribuído ou disponível para coleta</p>
              <p className="text-xs text-stone-400 mt-1">Assim que novos pedidos de delivery forem gerados, você poderá coletá-los aqui.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {sortedOrders.map((order, idx) => {
                const attentionItems = getOrderAttentionItems(order);
                const assignedDriver = drivers.find((d) => d.id === order.deliveryDriverId);
                const isMyOrder = order.deliveryDriverId === selectedDriverId;
                const isUnassigned = !order.deliveryDriverId;

                return (
                  <div
                    key={order.id}
                    className={`bg-white rounded-2xl border transition-all p-5 flex flex-col md:flex-row gap-5 items-start md:items-center justify-between ${
                      isMyOrder ? 'border-emerald-400 shadow-sm bg-emerald-50/10' : 'border-stone-200/90 shadow-2xs hover:border-stone-300'
                    }`}
                  >
                    {/* Left: Route Order & Order Info */}
                    <div className="flex items-start gap-4 flex-1">
                      <div className="flex flex-col items-center gap-1 bg-stone-100 p-2 rounded-xl border border-stone-200 shrink-0">
                        <span className="text-[10px] font-bold text-stone-500">ROTA</span>
                        <span className="text-base font-bold text-stone-900">#{idx + 1}</span>
                        <div className="flex flex-col gap-0.5 pt-1 border-t border-stone-200 w-full">
                          <button
                            onClick={() => handleMoveOrder(order.id, 'up')}
                            disabled={idx === 0}
                            className="p-1 hover:bg-stone-200 rounded text-stone-700 disabled:opacity-30 cursor-pointer"
                            title="Mover para cima na rota"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            onClick={() => handleMoveOrder(order.id, 'down')}
                            disabled={idx === sortedOrders.length - 1}
                            className="p-1 hover:bg-stone-200 rounded text-stone-700 disabled:opacity-30 cursor-pointer"
                            title="Mover para baixo na rota"
                          >
                            <ArrowDown size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-1 rounded-lg bg-stone-900 text-white font-serif font-bold text-xs">
                            Pedido #{order.senha}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${order.status === 'Pronto' ? 'bg-emerald-100 text-emerald-800' : order.status === 'Preparando' ? 'bg-amber-100 text-amber-800' : 'bg-stone-100 text-stone-700'}`}>
                            {order.saiuParaEntrega ? '🛵 Saiu para Entrega' : order.status}
                          </span>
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
                            <p className="text-xs text-stone-500 italic mt-1">Retirada no balcão / Sem endereço de entrega</p>
                          )}
                        </div>

                        {/* ⚠️ Anti-Forgetting Alert Box */}
                        {attentionItems.length > 0 && (
                          <div className="mt-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                              <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                              <span>⚠️ ALERTA DE ESQUECIMENTO: Verifique estes itens antes de sair!</span>
                            </div>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {attentionItems.map((ai, i) => (
                                <span key={i} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-[11px] font-bold text-amber-900 shadow-2xs">
                                  <span>{ai.item.quantidade}x</span>
                                  <span>{ai.item.nomeProduto}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Items summary */}
                        <div className="text-xs text-stone-500 pt-1">
                          <strong>Itens ({order.itens.reduce((acc, i) => acc + i.quantidade, 0)}):</strong>{' '}
                          {order.itens.map((i) => `${i.quantidade}x ${i.nomeProduto}`).join(', ')}
                        </div>
                      </div>
                    </div>

                    {/* Right: Actions & Driver Allocation */}
                    <div className="flex flex-col gap-2.5 shrink-0 w-full md:w-auto pt-3 md:pt-0 border-t md:border-t-0 border-stone-100">
                      {/* Driver assignment / claim button */}
                      {isUnassigned && activeDriver && (
                        <button
                          onClick={() => assignOrderDriver(order.id, activeDriver.id)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                        >
                          <PlusCircle size={14} />
                          <span>Coletar / Aceitar Pedido</span>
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
                            <span>Abrir Mapa</span>
                          </a>
                        )}

                        {order.status !== 'Entregue' && isMyOrder && (
                          <button
                            onClick={() => confirmOrderDelivery(order.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                          >
                            <CheckCircle2 size={14} />
                            <span>Confirmar Entrega</span>
                          </button>
                        )}
                        {order.status === 'Entregue' && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 text-emerald-800 rounded-xl text-xs font-bold border border-emerald-200">
                            <Check size={14} />
                            <span>Entregue com Sucesso</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* Camera QR Scanner Modal */}
      {isCameraScannerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
                <Camera size={20} className="text-[#D94B2B]" />
                <span>Escanear QR Code do Pedido</span>
              </h3>
              <button onClick={stopCamera} className="p-1.5 bg-stone-100 hover:bg-stone-200 rounded-xl text-stone-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="relative w-full h-64 bg-black rounded-xl overflow-hidden flex items-center justify-center border border-stone-300">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-0 border-2 border-dashed border-amber-400/80 m-8 rounded-xl pointer-events-none flex items-center justify-center">
                <span className="bg-black/70 text-amber-300 px-3 py-1 rounded-lg text-xs font-semibold">Aponte para o QR Code impresso</span>
              </div>
            </div>

            {cameraError && (
              <p className="text-xs text-red-600 bg-red-50 p-3 rounded-xl border border-red-200">{cameraError}</p>
            )}

            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold text-stone-700 text-center">Ou selecione um pedido para simulação de leitura:</p>
              <div className="max-h-40 overflow-y-auto space-y-1.5">
                {deliveryOrders.map((o) => (
                  <button
                    key={o.id}
                    onClick={() => handleSimulateScan(o.senha)}
                    className="w-full flex items-center justify-between px-3 py-2 bg-stone-50 hover:bg-stone-100 rounded-xl text-xs font-bold text-stone-800 border border-stone-200 transition-colors cursor-pointer"
                  >
                    <span>Pedido #{o.senha} - {o.cliente}</span>
                    <span className="text-[#D94B2B]">Selecionar</span>
                  </button>
                ))}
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
