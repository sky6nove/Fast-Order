import React, { useState, useMemo } from 'react';
import { useStore } from '../context/StoreContext';
import { DeliveryDriver, Order, MotivoComplemento } from '../types';
import { getOperationalUrl } from '../utils/securityTokens';
import { getOrderCodigoLocalizador, isOrderFullyPaid, formatOrderNumber, getOrderTimestamp, getOrderItemTotal } from '../utils/orderUtils';
import { getGoogleMapsUrl } from '../utils/addressUtils';
import { printOrderReceipt } from '../utils/printer';
import {
  Bike,
  Plus,
  Copy,
  Check,
  MessageSquare,
  Trash2,
  Edit2,
  Shield,
  Phone,
  User,
  ExternalLink,
  RefreshCw,
  DollarSign,
  CheckCircle2,
  Eye,
  EyeOff,
  Package,
  Search,
  KeyRound,
  Unlock,
  MapPin,
  Clock,
  AlertCircle,
  X,
  UserCheck,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Navigation,
  Printer,
  Truck,
  Loader2,
  Send,
} from 'lucide-react';
import { PedidosNoMapaView } from './PedidosNoMapaView';

export const EntregadoresView: React.FC = () => {
  const {
    settings,
    updateSettings,
    orders,
    markDriverDeliveriesPaid,
    assignOrderDriver,
    abrirComplementoEntrega,
    markOutForDelivery,
    confirmOrderDelivery,
    dispatchIfoodOrderAction,
  } = useStore();
  const drivers = settings.deliveryDrivers || [];

  // Tabs: 'entregadores' | 'pedidos_delivery' | 'pedidos_mapa'
  const [activeTab, setActiveTab] = useState<'entregadores' | 'pedidos_delivery' | 'pedidos_mapa'>('entregadores');

  // Interactive Route and Order Collapses (Solicitado: "ao clicar no entregador descolapse a rota que ele esta fazendo no momento e ao clicar em um pedido descolapse o pedido tudo na mesma tela")
  const [expandedDriverId, setExpandedDriverId] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [sendingWaDriverId, setSendingWaDriverId] = useState<string | null>(null);
  const [driverRouteTab, setDriverRouteTab] = useState<Record<string, 'todas' | 'ativas' | 'concluidas'>>({});

  const toggleExpandDriver = (driverId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setExpandedDriverId((prev) => {
      if (prev === driverId) {
        setExpandedOrderId(null);
        return null;
      }
      setExpandedOrderId(null);
      return driverId;
    });
  };

  const toggleExpandOrder = (orderId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setExpandedOrderId((prev) => (prev === orderId ? null : orderId));
  };

  // Modals for drivers
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState<DeliveryDriver | null>(null);
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [permissaoVerProntos, setPermissaoVerProntos] = useState(false);
  const [exibirTaxaDuranteEntrega, setExibirTaxaDuranteEntrega] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Settlement modal state
  const [settlementDriver, setSettlementDriver] = useState<DeliveryDriver | null>(null);

  // Delivery orders tab state
  const [deliverySearchQuery, setDeliverySearchQuery] = useState('');
  const [deliveryFilterStatus, setDeliveryFilterStatus] = useState<'all' | 'vinculados' | 'disponiveis' | 'entregues'>('all');
  const [deliveryDriverFilter, setDeliveryDriverFilter] = useState<string>('all');
  // Filtro de Tempo (Solicitado: max 72h em aberto, e 24h por padrão)
  const [deliveryTimeWindow, setDeliveryTimeWindow] = useState<'24h' | '72h_abertos' | '72h_todos'>('24h');
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  // Complement Modal State (Solicitado: operador abrir para complemento após rota concluída)
  const [complementModalOrder, setComplementModalOrder] = useState<Order | null>(null);
  const [complementMotivo, setComplementMotivo] = useState<MotivoComplemento>('Erro da Cozinha');
  const [complementRelato, setComplementRelato] = useState('');
  const [complementPagarEntrega, setComplementPagarEntrega] = useState<boolean>(true);
  const [complementNovaTaxa, setComplementNovaTaxa] = useState<string>('0.00');
  const [complementDriverId, setComplementDriverId] = useState<string>('');
  const [complementModo, setComplementModo] = useState<'novo_pedido' | 'reabrir_pedido'>('novo_pedido');

  const handleOpenComplementModal = (order: Order) => {
    setComplementModalOrder(order);
    setComplementMotivo('Erro da Cozinha');
    setComplementRelato('');
    const origTaxa = order.enderecoEntrega?.taxaEntrega || 0;
    setComplementNovaTaxa(origTaxa > 0 ? origTaxa.toFixed(2) : '5.00');
    setComplementPagarEntrega(true);
    setComplementDriverId('');
    setComplementModo('novo_pedido');
  };

  const handleConfirmComplement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!complementModalOrder) return;

    const taxaNum = parseFloat(complementNovaTaxa.replace(',', '.')) || 0;

    const res = abrirComplementoEntrega(complementModalOrder.id, {
      motivo: complementMotivo,
      relato: complementRelato.trim() || `Complemento por ${complementMotivo}`,
      pagarEntrega: complementPagarEntrega,
      novaTaxaEntrega: complementPagarEntrega ? taxaNum : 0,
      entregadorId: complementDriverId || undefined,
      modo: complementModo,
    });

    if (res) {
      const assigned = drivers.find((d) => d.id === complementDriverId);
      const taxaTxt = complementPagarEntrega
        ? `R$ ${taxaNum.toFixed(2).replace('.', ',')}`
        : 'R$ 0,00 (Sem taxa / Cortesia)';
      showToast(
        'success',
        `Pedido de Complemento ${res.senha} aberto para entrega com tag [COMPLEMENTO]! Motivo: ${complementMotivo}. Taxa: ${taxaTxt}${
          assigned ? ` • Entregador: ${assigned.nome}` : ' • Disponível para Coleta'
        }.`
      );
    }
    setComplementModalOrder(null);
  };

  const showToast = (type: 'success' | 'info' | 'error', text: string) => {
    setToastMessage({ type, text });
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  const globalEntregadorUrl = getOperationalUrl(
    'entregador',
    settings.entregadoresToken || 'ent_5b8c3a1f4e2d7f9a0c6b3e1f4d8'
  );

  const MS_24H = 24 * 60 * 60 * 1000;
  const MS_72H = 72 * 60 * 60 * 1000;

  // Base pool: pedidos delivery com no máximo 72 horas de vida (solicitado: limite máx 72 horas)
  const base72hDeliveryOrders = useMemo(() => {
    const now = Date.now();
    return orders.filter((o) => {
      if (o.tipoPedido !== 'delivery') return false;
      const orderTs = getOrderTimestamp(o);
      const ageMs = now - orderTs;
      return ageMs <= MS_72H;
    });
  }, [orders]);

  // Contadores para as abas de tempo (24h padrão, abertos até 72h, todos até 72h)
  const timeCounts = useMemo(() => {
    const now = Date.now();
    let count24h = 0;
    let count72hOpen = 0;
    let count72hAll = base72hDeliveryOrders.length;

    base72hDeliveryOrders.forEach((o) => {
      const ageMs = now - getOrderTimestamp(o);
      if (ageMs <= MS_24H) count24h++;
      const isOpen = o.status !== 'Entregue' && o.status !== 'Cancelado';
      if (isOpen || ageMs <= MS_24H) count72hOpen++;
    });

    return { count24h, count72hOpen, count72hAll };
  }, [base72hDeliveryOrders]);

  // Delivery orders list respeitando o filtro de tempo ativo (por padrão: 24 horas)
  const allDeliveryOrders = useMemo(() => {
    const now = Date.now();
    return base72hDeliveryOrders.filter((o) => {
      const orderTs = getOrderTimestamp(o);
      const ageMs = now - orderTs;

      if (deliveryTimeWindow === '24h') {
        // Padrão: todos das últimas 24 horas (entregues, abertos, etc.)
        return ageMs <= MS_24H;
      } else if (deliveryTimeWindow === '72h_abertos') {
        // Pedidos em aberto de até 72 horas (mais os das últimas 24h)
        const isOpen = o.status !== 'Entregue' && o.status !== 'Cancelado';
        return isOpen || ageMs <= MS_24H;
      } else {
        // Todos de até 72 horas (limite máximo)
        return ageMs <= MS_72H;
      }
    });
  }, [base72hDeliveryOrders, deliveryTimeWindow]);

  // Counts for tabs & badges
  const activeDeliveryOrdersCount = useMemo(() => {
    return allDeliveryOrders.filter((o) => o.status !== 'Cancelado' && o.status !== 'Entregue').length;
  }, [allDeliveryOrders]);

  const vinculadosCount = useMemo(() => {
    return allDeliveryOrders.filter((o) => o.deliveryDriverId && o.status !== 'Cancelado' && o.status !== 'Entregue').length;
  }, [allDeliveryOrders]);

  const disponiveisCount = useMemo(() => {
    return allDeliveryOrders.filter((o) => !o.deliveryDriverId && o.status !== 'Cancelado' && o.status !== 'Entregue').length;
  }, [allDeliveryOrders]);

  const entreguesCount = useMemo(() => {
    return allDeliveryOrders.filter((o) => o.status === 'Entregue').length;
  }, [allDeliveryOrders]);

  // Filtered delivery orders for operator view
  const filteredDeliveryOrders = useMemo(() => {
    return allDeliveryOrders.filter((ord) => {
      // Status category filter
      if (deliveryFilterStatus === 'vinculados') {
        if (!ord.deliveryDriverId || ord.status === 'Entregue' || ord.status === 'Cancelado') return false;
      } else if (deliveryFilterStatus === 'disponiveis') {
        if (ord.deliveryDriverId || ord.status === 'Entregue' || ord.status === 'Cancelado') return false;
      } else if (deliveryFilterStatus === 'entregues') {
        if (ord.status !== 'Entregue') return false;
      }

      // Specific Driver filter
      if (deliveryDriverFilter !== 'all') {
        if (deliveryDriverFilter === 'unassigned') {
          if (ord.deliveryDriverId) return false;
        } else if (ord.deliveryDriverId !== deliveryDriverFilter) {
          return false;
        }
      }

      // Search text query (locator code, senha, client, driver, street, phone)
      if (deliverySearchQuery.trim()) {
        const q = deliverySearchQuery.toLowerCase().trim();
        const loc = getOrderCodigoLocalizador(ord).toLowerCase();
        const senha = (ord.senha || '').toLowerCase();
        const cliente = (ord.cliente || '').toLowerCase();
        const telefoneCli = (ord.telefone || '').replace(/\D/g, '');
        const rua = (ord.enderecoEntrega?.rua || '').toLowerCase();
        const bairro = (ord.enderecoEntrega?.bairro || '').toLowerCase();
        const driver = drivers.find((d) => d.id === ord.deliveryDriverId);
        const driverName = (driver?.nome || '').toLowerCase();

        const matchLoc = loc.includes(q.replace(/\D/g, '')) || loc.includes(q);
        const matchSenha = senha.includes(q);
        const matchCliente = cliente.includes(q);
        const matchTelefone = telefoneCli.includes(q.replace(/\D/g, ''));
        const matchEndereco = rua.includes(q) || bairro.includes(q);
        const matchDriver = driverName.includes(q);

        if (!matchLoc && !matchSenha && !matchCliente && !matchTelefone && !matchEndereco && !matchDriver) {
          return false;
        }
      }

      return true;
    });
  }, [allDeliveryOrders, deliveryFilterStatus, deliveryDriverFilter, deliverySearchQuery, drivers]);

  // Operator Action: Release order so it is available for collection again
  const handleReleaseOrder = (order: Order) => {
    const loc = getOrderCodigoLocalizador(order);
    const prevDriver = drivers.find((d) => d.id === order.deliveryDriverId);
    assignOrderDriver(order.id, undefined);
    showToast(
      'success',
      `Pedido ${formatOrderNumber(order.senha)} (Localizador: ${loc}) liberado com sucesso! O vínculo com ${prevDriver?.nome || 'o entregador'} foi removido e o pedido está disponível para coleta novamente.`
    );
  };

  // Operator Action: Assign order manually to driver
  const handleAssignToDriver = (orderId: string, driverId: string) => {
    assignOrderDriver(orderId, driverId);
    const assignedDriver = drivers.find((d) => d.id === driverId);
    showToast('success', `Pedido vinculado com sucesso ao entregador ${assignedDriver?.nome || 'selecionado'}.`);
  };

  const handleOpenAddModal = () => {
    setEditingDriver(null);
    setNome('');
    setTelefone('');
    setPermissaoVerProntos(false);
    setExibirTaxaDuranteEntrega(true);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (driver: DeliveryDriver) => {
    setEditingDriver(driver);
    setNome(driver.nome);
    setTelefone(driver.telefone);
    setPermissaoVerProntos(!!driver.permissaoVerProntos);
    setExibirTaxaDuranteEntrega(driver.exibirTaxaDuranteEntrega !== false);
    setIsModalOpen(true);
  };

  const handleSaveDriver = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;

    const currentDrivers = settings.deliveryDrivers || [];

    if (editingDriver) {
      const updated = currentDrivers.map((d) =>
        d.id === editingDriver.id
          ? {
              ...d,
              nome: nome.trim(),
              telefone: telefone.trim(),
              permissaoVerProntos,
              exibirTaxaDuranteEntrega,
            }
          : d
      );
      updateSettings({ deliveryDrivers: updated });
      showToast('success', `Entregador "${nome.trim()}" atualizado com sucesso.`);
    } else {
      const newDriver: DeliveryDriver = {
        id: `drv-${Date.now()}`,
        nome: nome.trim(),
        telefone: telefone.trim(),
        token: `drv_${Math.random().toString(36).substring(2, 12)}`,
        ativo: true,
        permissaoVerProntos,
        exibirTaxaDuranteEntrega,
      };
      updateSettings({ deliveryDrivers: [...currentDrivers, newDriver] });
      showToast('success', `Entregador "${nome.trim()}" cadastrado com sucesso.`);
    }

    setIsModalOpen(false);
  };

  const handleDeleteDriver = (id: string) => {
    const drv = (settings.deliveryDrivers || []).find((d) => d.id === id);
    if (window.confirm(`Tem certeza que deseja excluir o entregador "${drv?.nome || ''}"?`)) {
      const updated = (settings.deliveryDrivers || []).filter((d) => d.id !== id);
      updateSettings({ deliveryDrivers: updated });
      showToast('info', `Entregador excluído.`);
    }
  };

  const handleToggleActive = (driver: DeliveryDriver) => {
    const updated = (settings.deliveryDrivers || []).map((d) =>
      d.id === driver.id ? { ...d, ativo: !d.ativo } : d
    );
    updateSettings({ deliveryDrivers: updated });
  };

  const handleTogglePermissaoProntos = (driver: DeliveryDriver) => {
    const updated = (settings.deliveryDrivers || []).map((d) =>
      d.id === driver.id ? { ...d, permissaoVerProntos: !d.permissaoVerProntos } : d
    );
    updateSettings({ deliveryDrivers: updated });
  };

  const handleCopyLink = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSendDirectWhatsApp = async (driver: DeliveryDriver) => {
    const link = `${globalEntregadorUrl}&driverToken=${driver.token}`;
    const cleanPhone = driver.telefone.replace(/\D/g, '');
    const rawMessage = `Olá ${driver.nome}! 🛵💨\nAqui está o seu link particular de acesso direto e exclusivo (sem senha) para coletar e realizar entregas na ${settings.nomeLoja || 'Loja'}:\n\n${link}\n\nAbra este link no celular para gerenciar seu itinerário e ver suas entregas em tempo real!`;

    // Se o entregador não tem telefone válido cadastrado
    if (!cleanPhone) {
      showToast('error', `O entregador ${driver.nome} não possui número de WhatsApp cadastrado.`);
      return;
    }

    try {
      setSendingWaDriverId(driver.id);

      // Dispara o envio exclusivamente direto via API do servidor (sem abrir webwhatsapp externo)
      const sendRes = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          message: rawMessage,
        }),
      });

      const sendData = await sendRes.json();

      if (sendData.success && sendData.method === 'baileys') {
        showToast('success', `Link particular enviado com sucesso diretamente para o WhatsApp de ${driver.nome}!`);
      } else if (sendData.method === 'wame') {
        // Conexão direta não está ativa no servidor
        showToast(
          'error',
          'Conexão Direta WhatsApp (QR Code) não está conectada no servidor. Conecte em Configurações para enviar diretamente.'
        );
      } else {
        showToast(
          'error',
          sendData.error || 'Falha ao enviar mensagem diretamente pelo WhatsApp. Verifique a conexão no servidor.'
        );
      }
    } catch (err: any) {
      console.error('Erro ao enviar mensagem via WhatsApp direto:', err);
      showToast('error', `Erro na comunicação com o servidor: ${err?.message || 'Falha de conexão'}`);
    } finally {
      setSendingWaDriverId(null);
    }
  };

  const handleRegenerateGlobalToken = () => {
    const newToken = `ent_${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
    updateSettings({ entregadoresToken: newToken });
    showToast('info', 'Token global regenerado.');
  };

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-6 select-none">
      {/* Toast Feedback Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 animate-in fade-in slide-in-from-top-4 duration-200">
          <div
            className={`flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-xl border text-xs font-bold ${
              toastMessage.type === 'success'
                ? 'bg-emerald-950 text-emerald-100 border-emerald-700'
                : toastMessage.type === 'error'
                ? 'bg-red-950 text-red-100 border-red-700'
                : 'bg-stone-900 text-stone-100 border-stone-700'
            }`}
          >
            {toastMessage.type === 'success' ? (
              <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle size={18} className="text-amber-400 shrink-0" />
            )}
            <span className="max-w-md leading-relaxed">{toastMessage.text}</span>
            <button
              onClick={() => setToastMessage(null)}
              className="ml-2 p-1 hover:bg-white/10 rounded-lg text-stone-400 hover:text-white cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-stone-200/80 shadow-2xs">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-bold mb-2 border border-amber-200">
            <Bike size={14} />
            <span>Módulo Operacional de Entregas & Expedição</span>
          </div>
          <h1 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">Área do Entregador</h1>
          <p className="text-xs text-stone-500 mt-1 max-w-2xl leading-relaxed">
            Gerencie entregadores cadastrados, controle pedidos delivery por código localizador de 8 dígitos e libere pedidos para coleta novamente caso necessário.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <a
            href={globalEntregadorUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition-all border border-stone-300"
          >
            <ExternalLink size={15} />
            <span>Abrir Portal Geral</span>
          </a>
          <button
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#D94B2B] hover:bg-[#b83b1e] text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
          >
            <Plus size={16} />
            <span>Novo Entregador</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs (Solicitada: "criar abas pedidos delivery") */}
      <div className="flex items-center gap-2 p-1.5 bg-stone-200/80 rounded-2xl w-fit border border-stone-300/80 shadow-2xs">
        <button
          onClick={() => setActiveTab('entregadores')}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'entregadores'
              ? 'bg-white text-stone-900 shadow-xs border border-stone-200'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <User size={15} className={activeTab === 'entregadores' ? 'text-[#D94B2B]' : 'text-stone-400'} />
          <span>Entregadores Cadastrados</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              activeTab === 'entregadores' ? 'bg-[#D94B2B]/10 text-[#D94B2B]' : 'bg-stone-300/60 text-stone-700'
            }`}
          >
            {drivers.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('pedidos_delivery')}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'pedidos_delivery'
              ? 'bg-white text-stone-900 shadow-xs border border-stone-200'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Package size={15} className={activeTab === 'pedidos_delivery' ? 'text-[#D94B2B]' : 'text-stone-400'} />
          <span>Pedidos Delivery</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              activeTab === 'pedidos_delivery' ? 'bg-[#D94B2B]/10 text-[#D94B2B]' : 'bg-stone-300/60 text-stone-700'
            }`}
          >
            {activeDeliveryOrdersCount}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('pedidos_mapa')}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'pedidos_mapa'
              ? 'bg-white text-stone-900 shadow-xs border border-stone-200'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <MapPin size={15} className={activeTab === 'pedidos_mapa' ? 'text-[#D94B2B]' : 'text-stone-400'} />
          <span>Pedidos no Mapa</span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              activeTab === 'pedidos_mapa' ? 'bg-[#D94B2B]/10 text-[#D94B2B]' : 'bg-stone-300/60 text-stone-700'
            }`}
          >
            {activeDeliveryOrdersCount}
          </span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* ABA 1: ENTREGADORES CADASTRADOS */}
      {/* ========================================================================= */}
      {activeTab === 'entregadores' && (
        <div className="space-y-6">
          {/* Global Portal Link Card */}
          <div className="bg-stone-900 text-stone-100 p-6 rounded-2xl shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30">
                  <Shield size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Link Seguro Global do Portal de Entregadores</h3>
                  <p className="text-xs text-stone-400">Pode ser usado por qualquer entregador com autenticação por token pessoal.</p>
                </div>
              </div>
              <button
                onClick={handleRegenerateGlobalToken}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-300 rounded-lg text-xs font-semibold transition-colors border border-stone-700 cursor-pointer"
                title="Gerar novo token de segurança"
              >
                <RefreshCw size={13} />
                <span>Regenerar Token</span>
              </button>
            </div>
            <div className="flex items-center gap-2 bg-stone-950 p-3 rounded-xl border border-stone-800">
              <input
                type="text"
                readOnly
                value={globalEntregadorUrl}
                className="w-full bg-transparent text-xs font-mono text-amber-300 outline-none select-all"
              />
              <button
                onClick={() => handleCopyLink(globalEntregadorUrl, 'global')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold transition-colors shrink-0 cursor-pointer"
              >
                {copiedKey === 'global' ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedKey === 'global' ? 'Copiado!' : 'Copiar'}</span>
              </button>
            </div>
          </div>

          {/* Drivers List */}
          <div className="bg-white rounded-2xl border border-stone-200/80 shadow-2xs overflow-hidden">
            <div className="p-5 border-b border-stone-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                <User size={16} className="text-[#D94B2B]" />
                <span>Entregadores Cadastrados com Link Próprio ({drivers.length})</span>
              </h2>
            </div>

            {drivers.length === 0 ? (
              <div className="p-12 text-center">
                <Bike size={40} className="mx-auto text-stone-300 mb-3" />
                <p className="text-sm font-semibold text-stone-700">Nenhum entregador cadastrado</p>
                <p className="text-xs text-stone-400 mt-1 mb-4">Cadastre o primeiro entregador para gerar links diretos e exclusivos para o WhatsApp.</p>
                <button
                  onClick={handleOpenAddModal}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-stone-800 transition-colors cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Cadastrar Entregador</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-stone-200">
                {drivers.map((driver) => {
                  const driverLink = `${globalEntregadorUrl}&driverToken=${driver.token}`;
                  const isDriverExpanded = expandedDriverId === driver.id;

                  // Rota em andamento no momento (pedidos delivery vinculados a este entregador que estão ativos)
                  const activeRouteOrders = orders
                    .filter(
                      (o) =>
                        o.tipoPedido === 'delivery' &&
                        o.deliveryDriverId === driver.id &&
                        o.status !== 'Cancelado' &&
                        o.status !== 'Entregue'
                    )
                    .sort((a, b) => (a.deliveryRouteOrder ?? 999) - (b.deliveryRouteOrder ?? 999));

                  // Entregas já concluídas deste entregador
                  const completedRouteOrders = orders
                    .filter(
                      (o) =>
                        o.tipoPedido === 'delivery' &&
                        o.deliveryDriverId === driver.id &&
                        o.status === 'Entregue'
                    )
                    .sort((a, b) => (b.dataAtualizacao || b.dataCriacao || '').localeCompare(a.dataAtualizacao || a.dataCriacao || ''));

                  const emTransitoCount = activeRouteOrders.filter(
                    (o) => o.status === 'Saiu para Entrega' || Boolean(o.saiuParaEntrega)
                  ).length;

                  const totalParadasGeral = activeRouteOrders.length + completedRouteOrders.length;
                  const totalValorRotaAtiva = activeRouteOrders.reduce((acc, o) => acc + o.total, 0);
                  const totalValorConcluidas = completedRouteOrders.reduce((acc, o) => acc + o.total, 0);
                  const totalValorGeral = totalValorRotaAtiva + totalValorConcluidas;

                  const totalTaxasRotaAtiva = activeRouteOrders.reduce(
                    (acc, o) => acc + (o.enderecoEntrega?.taxaEntrega || 0),
                    0
                  );
                  const totalTaxasConcluidas = completedRouteOrders.reduce(
                    (acc, o) => acc + (o.enderecoEntrega?.taxaEntrega || 0),
                    0
                  );
                  const totalTaxasGeral = totalTaxasRotaAtiva + totalTaxasConcluidas;

                  const pendingEarnings = completedRouteOrders
                    .filter((o) => !o.deliveryPaidToDriver)
                    .reduce((acc, o) => acc + (o.enderecoEntrega?.taxaEntrega || 0), 0);

                  const currentTab = driverRouteTab[driver.id] || 'todas';

                  // Helper interno para renderizar o card de cada pedido (ativo ou concluído) descolapsável
                  const renderDriverOrderItem = (ord: Order, idx: number, isConcluida: boolean) => {
                    const isOrderExpanded = expandedOrderId === ord.id;
                    const locCode = getOrderCodigoLocalizador(ord);
                    const isOut = ord.status === 'Saiu para Entrega' || Boolean(ord.saiuParaEntrega);
                    const isPaid = isOrderFullyPaid(ord);

                    return (
                      <div
                        key={ord.id}
                        className={`bg-white rounded-2xl border transition-all overflow-hidden ${
                          isOrderExpanded
                            ? isConcluida
                              ? 'border-emerald-400 shadow-md ring-2 ring-emerald-400/25'
                              : 'border-amber-400 shadow-md ring-2 ring-amber-400/25'
                            : isConcluida
                            ? 'border-stone-200 hover:border-emerald-300 shadow-2xs'
                            : 'border-stone-200 hover:border-amber-300 shadow-2xs'
                        }`}
                      >
                        {/* Linha do Pedido (Clicável para descolapsar o pedido) */}
                        <div
                          onClick={() => toggleExpandOrder(ord.id)}
                          className={`p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer select-none transition-colors ${
                            isOrderExpanded
                              ? isConcluida
                                ? 'bg-emerald-50/40'
                                : 'bg-amber-50/40'
                              : 'hover:bg-stone-50/70'
                          }`}
                        >
                          <div className="flex items-start md:items-center gap-3">
                            <div
                              className={`w-8 h-8 rounded-xl font-extrabold text-xs flex items-center justify-center shrink-0 shadow-2xs ${
                                isConcluida ? 'bg-emerald-600 text-white' : 'bg-stone-900 text-white'
                              }`}
                            >
                              #{idx + 1}
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-extrabold text-stone-900">
                                  Pedido {formatOrderNumber(ord.senha)}
                                </span>
                                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-black bg-stone-100 text-stone-800 px-2 py-0.5 rounded-md border border-stone-300">
                                  <KeyRound size={11} className={isConcluida ? 'text-emerald-600' : 'text-amber-600'} />
                                  Cód: {locCode}
                                </span>

                                {isConcluida ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300">
                                      <CheckCircle2 size={12} className="text-emerald-700" />
                                      <span>Entrega Concluída</span>
                                    </span>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleOpenComplementModal(ord);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-purple-600 hover:bg-purple-700 text-white shadow-2xs transition-colors cursor-pointer"
                                      title="Abrir complemento / reentrega para este pedido entregue"
                                    >
                                      <RefreshCw size={10} />
                                      <span>Complemento</span>
                                    </button>
                                  </div>
                                ) : isOut ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-900 border border-blue-300 animate-pulse">
                                      <Bike size={12} /> Saiu p/ Entrega
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        confirmOrderDelivery(ord.id);
                                        showToast('success', `Entrega do Pedido ${formatOrderNumber(ord.senha)} concluída!`);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xs transition-colors cursor-pointer"
                                      title="Confirmar entrega concluída"
                                    >
                                      <CheckCircle2 size={11} />
                                      <span>Concluir</span>
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1.5">
                                    {ord.status === 'Pronto' ? (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                                        <CheckCircle2 size={12} /> Pronto Coleta
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                        <Clock size={12} /> Em Preparo
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        markOutForDelivery(ord.id);
                                        if (ord.origem === 'ifood') {
                                          dispatchIfoodOrderAction(ord.id);
                                        }
                                        showToast('info', `Pedido ${formatOrderNumber(ord.senha)} marcado como Saiu para Entrega!`);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-2xs transition-colors cursor-pointer"
                                      title="Marcar que saiu para entrega"
                                    >
                                      <Bike size={11} />
                                      <span>Saiu p/ Entrega</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        confirmOrderDelivery(ord.id);
                                        showToast('success', `Entrega do Pedido ${formatOrderNumber(ord.senha)} concluída!`);
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xs transition-colors cursor-pointer"
                                      title="Confirmar entrega concluída"
                                    >
                                      <CheckCircle2 size={11} />
                                      <span>Concluir</span>
                                    </button>
                                  </div>
                                )}

                                {ord.isComplemento && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-purple-100 text-purple-900 border border-purple-300">
                                    <RefreshCw size={10} className="text-purple-700" />
                                    <span>COMPLEMENTO ({ord.complementoInfo?.motivo || 'Reentrega'})</span>
                                  </span>
                                )}

                                {/* Status da Taxa do Entregador */}
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                    ord.deliveryPaidToDriver
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  Taxa: R$ {(ord.enderecoEntrega?.taxaEntrega || 0).toFixed(2)}{' '}
                                  {isConcluida && (ord.deliveryPaidToDriver ? '(Acerto Pago ✓)' : '(Acerto Pendente)')}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600 mt-1">
                                <span className="font-bold text-stone-900">{ord.cliente}</span>
                                {ord.whatsapp && (
                                  <span className="text-stone-500 flex items-center gap-1">
                                    <Phone size={11} /> {ord.whatsapp}
                                  </span>
                                )}
                                <span className="text-stone-500 flex items-center gap-1">
                                  <MapPin size={11} className="text-red-500 shrink-0" />
                                  {ord.enderecoEntrega?.rua}, {ord.enderecoEntrega?.numero} - {ord.enderecoEntrega?.bairro}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-stone-100">
                            <div className="text-right">
                              <span className="text-xs font-black text-stone-900 block">
                                R$ {ord.total.toFixed(2)}
                              </span>
                              {isPaid ? (
                                <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 inline-block">
                                  ✓ PAGO ({ord.formaPagamentoDetalhe || ord.metodoPagamento})
                                </span>
                              ) : (
                                <span className="text-[10px] font-extrabold text-amber-900 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-300 inline-block">
                                  ⚠️ COBRAR ({ord.formaPagamentoDetalhe || ord.metodoPagamento})
                                </span>
                              )}
                            </div>

                            <div
                              className={`p-2 rounded-xl transition-all ${
                                isOrderExpanded
                                  ? isConcluida
                                    ? 'bg-emerald-600 text-white rotate-180'
                                    : 'bg-amber-500 text-stone-950 rotate-180'
                                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                              }`}
                              title={isOrderExpanded ? 'Recolher detalhes do pedido' : 'Descolapsar detalhes do pedido'}
                            >
                              <ChevronDown size={16} />
                            </div>
                          </div>
                        </div>

                        {/* Detalhes do Pedido Descolapsado na Mesma Tela */}
                        {isOrderExpanded && (
                          <div
                            className={`p-5 border-t space-y-4 animate-in fade-in duration-150 ${
                              isConcluida ? 'border-emerald-200 bg-emerald-50/20' : 'border-amber-200 bg-stone-50/60'
                            }`}
                          >
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                              {/* Coluna 1: Itens do Pedido */}
                              <div className="bg-white p-4 rounded-xl border border-stone-200 space-y-3 shadow-2xs">
                                <h6 className="text-xs font-extrabold text-stone-900 uppercase tracking-wider flex items-center gap-1.5 border-b border-stone-100 pb-2">
                                  <Package size={14} className="text-[#D94B2B]" />
                                  <span>Itens do Pedido ({ord.itens.reduce((acc, i) => acc + i.quantidade, 0)})</span>
                                </h6>
                                <div className="divide-y divide-stone-100 max-h-64 overflow-y-auto space-y-2 pr-1">
                                  {ord.itens.map((item, iIdx) => (
                                    <div key={item.id || iIdx} className="pt-2 first:pt-0 text-xs">
                                      <div className="flex items-start justify-between gap-2">
                                        <span className="font-bold text-stone-900">
                                          {item.quantidade}x {item.nomeProduto}
                                        </span>
                                        <span className="font-semibold text-stone-700 shrink-0">
                                          R$ {getOrderItemTotal(item).toFixed(2).replace('.', ',')}
                                        </span>
                                      </div>
                                      {item.isMeiaMeia && item.meia1 && item.meia2 && (
                                        <div className="text-[11px] text-stone-500 pl-3 border-l-2 border-amber-400 mt-1 space-y-0.5">
                                          <p>½ {item.meia1.nome}</p>
                                          <p>½ {item.meia2.nome}</p>
                                        </div>
                                      )}
                                      {item.ingredientesRemovidos && item.ingredientesRemovidos.length > 0 && (
                                        <p className="text-[10px] text-red-600 font-semibold mt-0.5">
                                          ✕ Sem: {item.ingredientesRemovidos.join(', ')}
                                        </p>
                                      )}
                                      {item.complementosSelecionados && item.complementosSelecionados.length > 0 && (
                                        <div className="text-[10px] text-emerald-700 font-medium mt-0.5">
                                          {item.complementosSelecionados.map((comp, cIdx) => (
                                            <span key={cIdx} className="inline-block mr-2">
                                              + {comp.ingredienteNome} {comp.preco > 0 ? `(R$ ${comp.preco.toFixed(2)})` : ''}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                      {item.observacao && (
                                        <p className="text-[10px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded mt-1 italic">
                                          Obs: {item.observacao}
                                        </p>
                                      )}
                                    </div>
                                  ))}
                                </div>

                                {/* Complementos de Pedido / Sacola */}
                                {ord.complementosPedido && ord.complementosPedido.length > 0 && (
                                  <div className="border-t border-stone-100 pt-2">
                                    <span className="text-[10px] uppercase font-bold text-stone-400 block mb-1">
                                      Adicionais de Sacola
                                    </span>
                                    {ord.complementosPedido.map((comp, cpIdx) => (
                                      <div key={cpIdx} className="text-xs text-stone-700 flex justify-between">
                                        <span>+ {comp.ingredienteNome}</span>
                                        <span>R$ {comp.preco.toFixed(2)}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {/* Coluna 2: Endereço & Navegação */}
                              <div className="bg-white p-4 rounded-xl border border-stone-200 space-y-3 shadow-2xs">
                                <h6 className="text-xs font-extrabold text-stone-900 uppercase tracking-wider flex items-center gap-1.5 border-b border-stone-100 pb-2">
                                  <MapPin size={14} className="text-red-600" />
                                  <span>Destino & Entrega</span>
                                </h6>
                                <div className="space-y-1.5 text-xs text-stone-800">
                                  <p className="font-extrabold text-stone-900 text-sm">
                                    {ord.enderecoEntrega?.rua}, {ord.enderecoEntrega?.numero}
                                  </p>
                                  {ord.enderecoEntrega?.complemento && (
                                    <p className="text-stone-600">
                                      <strong>Compl:</strong> {ord.enderecoEntrega.complemento}
                                    </p>
                                  )}
                                  <p className="text-stone-600">
                                    <strong>Bairro:</strong> {ord.enderecoEntrega?.bairro}
                                  </p>
                                  {ord.enderecoEntrega?.cidade && (
                                    <p className="text-stone-600">
                                      <strong>Cidade:</strong> {ord.enderecoEntrega.cidade}
                                    </p>
                                  )}
                                  {ord.enderecoEntrega?.cep && (
                                    <p className="text-stone-500 text-[11px]">
                                      CEP: {ord.enderecoEntrega.cep}
                                    </p>
                                  )}
                                </div>

                                <div className="pt-2 flex flex-col gap-2">
                                  {ord.enderecoEntrega?.rua && (
                                    <a
                                      href={getGoogleMapsUrl(ord.enderecoEntrega, settings.enderecoLoja)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs"
                                      title="Abrir no Google Maps (Endereço Completo)"
                                    >
                                      <Navigation size={13} />
                                      <span>Abrir no Google Maps</span>
                                    </a>
                                  )}
                                  {ord.whatsapp && (
                                    <a
                                      href={`https://api.whatsapp.com/send?phone=55${ord.whatsapp.replace(/\D/g, '')}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs"
                                    >
                                      <MessageSquare size={13} />
                                      <span>WhatsApp do Cliente</span>
                                    </a>
                                  )}
                                </div>
                              </div>

                              {/* Coluna 3: Cobrança & Valores */}
                              <div className="bg-white p-4 rounded-xl border border-stone-200 space-y-3 shadow-2xs">
                                <h6 className="text-xs font-extrabold text-stone-900 uppercase tracking-wider flex items-center gap-1.5 border-b border-stone-100 pb-2">
                                  <DollarSign size={14} className="text-emerald-600" />
                                  <span>Valores & Pagamento</span>
                                </h6>
                                <div className="space-y-2 text-xs">
                                  <div className="flex justify-between text-stone-600">
                                    <span>Forma de Pagamento:</span>
                                    <strong className="text-stone-900">
                                      {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                                    </strong>
                                  </div>
                                  <div className="flex justify-between text-stone-600">
                                    <span>Taxa de Entrega:</span>
                                    <strong className="text-stone-900">
                                      R$ {(ord.enderecoEntrega?.taxaEntrega || 0).toFixed(2)}
                                    </strong>
                                  </div>
                                  <div className="flex justify-between text-stone-900 font-extrabold text-sm border-t border-stone-100 pt-1.5">
                                    <span>Total do Pedido:</span>
                                    <span className="text-[#D94B2B]">R$ {ord.total.toFixed(2)}</span>
                                  </div>

                                  {ord.trocoPara && (
                                    <div className="p-2 bg-amber-50 rounded-lg border border-amber-200 text-amber-900 text-[11px] font-bold">
                                      💵 Levar troco para: R$ {ord.trocoPara}
                                    </div>
                                  )}

                                  <div className="pt-2">
                                    {isConcluida ? (
                                      <div className="p-2.5 bg-emerald-50 text-emerald-900 rounded-xl border border-emerald-200 text-xs font-bold flex items-center gap-2">
                                        <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                                        <div>
                                          <span>Entrega concluída com sucesso!</span>
                                          <div className="text-[11px] font-semibold text-emerald-800 mt-0.5">
                                            {ord.deliveryPaidToDriver
                                              ? '✓ Taxa já repassada/paga ao entregador'
                                              : '⚠️ Taxa pendente de fechamento com entregador'}
                                          </div>
                                        </div>
                                      </div>
                                    ) : isPaid ? (
                                      <div className="p-2.5 bg-emerald-50 text-emerald-900 rounded-xl border border-emerald-200 text-xs font-bold flex items-center gap-2">
                                        <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                                        <span>Pedido já pago pelo cliente. Apenas entregar!</span>
                                      </div>
                                    ) : (
                                      <div className="p-2.5 bg-amber-50 text-amber-950 rounded-xl border border-amber-300 text-xs font-extrabold flex items-center gap-2">
                                        <AlertCircle size={16} className="text-amber-600 shrink-0" />
                                        <span>
                                          COBRAR R$ {ord.total.toFixed(2)} na entrega via {ord.formaPagamentoDetalhe || ord.metodoPagamento}!
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Observações Gerais do Pedido */}
                            {ord.motivoCancelamento && (
                              <div className="p-3 bg-red-50 text-red-900 rounded-xl text-xs border border-red-200">
                                <strong>Aviso:</strong> {ord.motivoCancelamento}
                              </div>
                            )}

                            {/* Ações Operacionais para o Pedido Descolapsado */}
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-200">
                              <div className="flex items-center gap-2 text-[11px] text-stone-500">
                                <Clock size={12} />
                                <span>Criado às: {ord.dataCriacao}</span>
                                {ord.dataAtualizacao && <span>• Concluído/Atualizado às: {ord.dataAtualizacao}</span>}
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    printOrderReceipt(ord, settings, 'pedidos');
                                    showToast('info', `Imprimindo comprovante do Pedido ${formatOrderNumber(ord.senha)}...`);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition-colors border border-stone-300 cursor-pointer"
                                  title="Imprimir comanda / ticket de entrega"
                                >
                                  <Printer size={13} />
                                  <span>Imprimir Ticket</span>
                                </button>

                                {!isConcluida && (
                                  <>
                                    {!isOut && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          markOutForDelivery(ord.id);
                                          if (ord.origem === 'ifood') {
                                            dispatchIfoodOrderAction(ord.id);
                                          }
                                          showToast('info', `Pedido ${formatOrderNumber(ord.senha)} marcado como Saiu para Entrega!`);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                                        title="Marcar que saiu para entrega"
                                      >
                                        <Bike size={13} />
                                        <span>Saiu p/ Entrega</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        confirmOrderDelivery(ord.id);
                                        showToast('success', `Entrega do Pedido ${formatOrderNumber(ord.senha)} concluída!`);
                                      }}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                                      title="Confirmar entrega concluída"
                                    >
                                      <CheckCircle2 size={13} />
                                      <span>Concluir Entrega</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleReleaseOrder(ord);
                                      }}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                                      title="Desvincular e deixar disponível para coleta novamente"
                                    >
                                      <Unlock size={13} />
                                      <span>Liberar p/ Coleta Novamente</span>
                                    </button>
                                  </>
                                )}

                                <button
                                  type="button"
                                  onClick={(e) => toggleExpandOrder(ord.id, e)}
                                  className="px-3 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  Recolher Pedido
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  };

                  return (
                    <div key={driver.id} className={`transition-all ${isDriverExpanded ? 'bg-amber-50/20' : ''}`}>
                      {/* Driver Row Header - Clicável para descolapsar a rota */}
                      <div
                        onClick={() => toggleExpandDriver(driver.id)}
                        className={`p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors cursor-pointer select-none ${
                          isDriverExpanded ? 'bg-amber-50/50 border-b border-amber-200/80' : 'hover:bg-stone-50/70'
                        }`}
                      >
                        <div className="flex items-start gap-3.5">
                          <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center font-bold text-sm shrink-0 shadow-2xs ${
                              driver.ativo
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-stone-100 text-stone-400 border border-stone-200'
                            }`}
                          >
                            {driver.nome.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-bold text-stone-900">{driver.nome}</h4>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  driver.ativo ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'
                                }`}
                              >
                                {driver.ativo ? 'Ativo' : 'Inativo'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                                  driver.permissaoVerProntos
                                    ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                    : 'bg-stone-100 text-stone-500 border border-stone-200'
                                }`}
                              >
                                {driver.permissaoVerProntos ? <Eye size={11} /> : <EyeOff size={11} />}
                                <span>{driver.permissaoVerProntos ? 'Vê Prontos Coleta' : 'Bloqueado p/ Prontos'}</span>
                              </span>

                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                                  driver.exibirTaxaDuranteEntrega !== false
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : 'bg-stone-100 text-stone-600 border border-stone-200'
                                }`}
                                title={driver.exibirTaxaDuranteEntrega !== false ? 'Taxa da corrida visível durante a rota' : 'Taxa oculta na rota (só visível no histórico após concluir)'}
                              >
                                <DollarSign size={10} />
                                <span>{driver.exibirTaxaDuranteEntrega !== false ? 'Taxa Visível' : 'Taxa Oculta na Rota'}</span>
                              </span>

                              {/* Badge da Rota em Andamento */}
                              {activeRouteOrders.length > 0 && (
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black flex items-center gap-1 border shadow-2xs ${
                                    emTransitoCount > 0
                                      ? 'bg-blue-600 text-white border-blue-700 animate-pulse'
                                      : 'bg-amber-500 text-stone-950 border-amber-600'
                                  }`}
                                >
                                  <Bike size={12} />
                                  <span>
                                    {emTransitoCount > 0 ? 'Em Rota na Rua' : 'Rota Agregada'}: {activeRouteOrders.length}{' '}
                                    {activeRouteOrders.length === 1 ? 'pedido' : 'pedidos'}
                                  </span>
                                </span>
                              )}

                              {/* Badge de Entregas Concluídas */}
                              {completedRouteOrders.length > 0 && (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 flex items-center gap-1">
                                  <CheckCircle2 size={11} className="text-emerald-700" />
                                  <span>{completedRouteOrders.length} concluídas</span>
                                </span>
                              )}

                              {totalParadasGeral === 0 && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-stone-100 text-stone-500 border border-stone-200">
                                  Sem entregas no momento
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-stone-500 flex flex-wrap items-center gap-1.5 mt-1">
                              <Phone size={12} className="text-stone-400" />
                              <span>{driver.telefone || 'Sem telefone'}</span>
                              <span className="text-stone-300">•</span>
                              <span className="text-stone-600 font-semibold">{completedRouteOrders.length} entregas concluídas</span>
                              {pendingEarnings > 0 && (
                                <span className="text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 ml-1">
                                  Acerto Pendente: R$ {pendingEarnings.toFixed(2)}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {/* Botão de Descolapsar / Recolher Rota e Concluídas */}
                          <button
                            type="button"
                            onClick={(e) => toggleExpandDriver(driver.id, e)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border shadow-2xs cursor-pointer ${
                              isDriverExpanded
                                ? 'bg-stone-900 text-white border-stone-800'
                                : totalParadasGeral > 0
                                ? 'bg-amber-500 hover:bg-amber-400 text-stone-950 border-amber-400 font-extrabold shadow-sm'
                                : 'bg-stone-100 hover:bg-stone-200 text-stone-800 border-stone-300'
                            }`}
                            title={isDriverExpanded ? 'Recolher rota e entregas' : 'Ver rota ativa e concluídas do entregador'}
                          >
                            <Navigation size={14} className={isDriverExpanded ? 'text-amber-400' : 'text-stone-700'} />
                            <span>{isDriverExpanded ? 'Recolher Rota' : `Ver Rota & Concluídas (${totalParadasGeral})`}</span>
                            {isDriverExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSettlementDriver(driver);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                            title="Ver acerto e fechamento de pagamentos"
                          >
                            <DollarSign size={14} />
                            <span>Fechamento ({completedRouteOrders.length})</span>
                          </button>
                          <button
                            type="button"
                            disabled={sendingWaDriverId === driver.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSendDirectWhatsApp(driver);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                            title="Enviar link particular direto para o WhatsApp do entregador via servidor (sem abrir WhatsApp Web)"
                          >
                            {sendingWaDriverId === driver.id ? (
                              <>
                                <Loader2 size={14} className="animate-spin" />
                                <span>Enviando...</span>
                              </>
                            ) : (
                              <>
                                <Send size={14} />
                                <span>Envio Direto</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyLink(driverLink, driver.id);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition-colors border border-stone-300 cursor-pointer"
                            title="Copiar link próprio do entregador"
                          >
                            {copiedKey === driver.id ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                            <span>{copiedKey === driver.id ? 'Copiado!' : 'Copiar Link'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTogglePermissaoProntos(driver);
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors border cursor-pointer ${
                              driver.permissaoVerProntos
                                ? 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200'
                                : 'bg-stone-100 hover:bg-stone-200 text-stone-600 border-stone-300'
                            }`}
                            title={
                              driver.permissaoVerProntos
                                ? 'Clique para revogar permissão de ver pedidos prontos'
                                : 'Clique para conceder permissão de ver pedidos prontos para coleta'
                            }
                          >
                            {driver.permissaoVerProntos ? <Eye size={14} className="text-blue-600" /> : <EyeOff size={14} className="text-stone-400" />}
                            <span>{driver.permissaoVerProntos ? 'Vê Prontos' : 'Bloq. Prontos'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleActive(driver);
                            }}
                            className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors border cursor-pointer ${
                              driver.ativo
                                ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {driver.ativo ? 'Desativar' : 'Ativar'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenEditModal(driver);
                            }}
                            className="p-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl transition-colors cursor-pointer"
                            title="Editar Entregador"
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteDriver(driver.id);
                            }}
                            className="p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors cursor-pointer"
                            title="Excluir Entregador"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      {/* ROTA E ENTREGAS DESCOLAPSADAS NA MESMA TELA */}
                      {isDriverExpanded && (
                        <div className="bg-stone-100/70 p-5 md:p-6 border-b border-stone-200 space-y-4 animate-in fade-in duration-150">
                          {/* Topo informativo da rota com filtros de visualização */}
                          <div className="flex flex-col gap-4 bg-white p-4 md:p-5 rounded-2xl border border-stone-200 shadow-2xs">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                              <div className="flex items-center gap-3">
                                <div className="w-11 h-11 rounded-2xl bg-amber-500/10 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                                  <Navigation size={22} />
                                </div>
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h4 className="text-base font-extrabold text-stone-900">
                                      Itinerário & Entregas • {driver.nome}
                                    </h4>
                                    {activeRouteOrders.length > 0 && (
                                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-blue-100 text-blue-900 border border-blue-200 uppercase tracking-wider">
                                        {emTransitoCount > 0 ? `${emTransitoCount} na rua` : 'Agregada / Coleta'}
                                      </span>
                                    )}
                                    {completedRouteOrders.length > 0 && (
                                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-200">
                                        {completedRouteOrders.length} concluídas
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-stone-500 mt-0.5">
                                    Clique em qualquer pedido abaixo para descolapsar todos os detalhes na mesma tela.
                                  </p>
                                </div>
                              </div>

                              {/* Filtros / Sub-abas: Todas, Em Andamento, Concluídas */}
                              <div className="flex items-center gap-1.5 p-1 bg-stone-100 rounded-xl border border-stone-200 shrink-0 self-start lg:self-auto">
                                <button
                                  type="button"
                                  onClick={() => setDriverRouteTab((prev) => ({ ...prev, [driver.id]: 'todas' }))}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    currentTab === 'todas'
                                      ? 'bg-white text-stone-900 shadow-2xs border border-stone-200'
                                      : 'text-stone-600 hover:text-stone-900'
                                  }`}
                                >
                                  Todas ({totalParadasGeral})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDriverRouteTab((prev) => ({ ...prev, [driver.id]: 'ativas' }))}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                                    currentTab === 'ativas'
                                      ? 'bg-amber-500 text-stone-950 shadow-2xs font-extrabold'
                                      : 'text-stone-600 hover:text-stone-900'
                                  }`}
                                >
                                  <Bike size={12} />
                                  <span>Em Andamento ({activeRouteOrders.length})</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDriverRouteTab((prev) => ({ ...prev, [driver.id]: 'concluidas' }))}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                                    currentTab === 'concluidas'
                                      ? 'bg-emerald-600 text-white shadow-2xs'
                                      : 'text-stone-600 hover:text-stone-900'
                                  }`}
                                >
                                  <CheckCircle2 size={12} />
                                  <span>Concluídas ({completedRouteOrders.length})</span>
                                </button>
                              </div>
                            </div>

                            {/* Resumo consolidado financeiro e operacional da rota */}
                            {totalParadasGeral > 0 && (
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-stone-100 text-xs">
                                <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                                  <span className="text-[10px] uppercase font-bold text-stone-400 block">Total Entregas</span>
                                  <strong className="text-stone-900 font-extrabold text-sm">{totalParadasGeral}</strong>
                                  <span className="text-[10px] text-stone-500 block">
                                    {activeRouteOrders.length} ativas • {completedRouteOrders.length} entregues
                                  </span>
                                </div>
                                <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                                  <span className="text-[10px] uppercase font-bold text-stone-400 block">Em Trânsito / Rua</span>
                                  <strong className="text-blue-700 font-extrabold text-sm">{emTransitoCount} pedidos</strong>
                                  <span className="text-[10px] text-stone-500 block">
                                    {activeRouteOrders.length - emTransitoCount} prontos na loja
                                  </span>
                                </div>
                                <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                                  <span className="text-[10px] uppercase font-bold text-stone-400 block">Total em Vendas</span>
                                  <strong className="text-stone-900 font-extrabold text-sm">R$ {totalValorGeral.toFixed(2)}</strong>
                                  <span className="text-[10px] text-stone-500 block">
                                    R$ {totalValorConcluidas.toFixed(2)} já entregues
                                  </span>
                                </div>
                                <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200">
                                  <span className="text-[10px] uppercase font-bold text-stone-400 block">Taxas Entregador</span>
                                  <strong className="text-emerald-700 font-extrabold text-sm">R$ {totalTaxasGeral.toFixed(2)}</strong>
                                  <span className="text-[10px] text-amber-700 font-bold block">
                                    {pendingEarnings > 0 ? `Pendente: R$ ${pendingEarnings.toFixed(2)}` : 'Tudo acertado ✓'}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Se não houver nenhum pedido (nem ativo nem concluído) */}
                          {totalParadasGeral === 0 ? (
                            <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-2 shadow-2xs">
                              <Bike size={36} className="mx-auto text-stone-300" />
                              <h5 className="text-xs font-bold text-stone-700">Nenhum pedido delivery para este entregador</h5>
                              <p className="text-[11px] text-stone-400 max-w-md mx-auto">
                                O entregador não possui pedidos agregados nem entregas concluídas neste turno. Ele pode agregar escaneando o código localizador de 8 dígitos no portal, ou o operador pode vincular pedidos na aba &quot;Pedidos Delivery&quot;.
                              </p>
                              <button
                                type="button"
                                onClick={() => setActiveTab('pedidos_delivery')}
                                className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                              >
                                <Package size={13} />
                                <span>Ver Pedidos Delivery Disponíveis</span>
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-5">
                              {/* SEÇÃO 1: PEDIDOS NA ROTA EM ANDAMENTO */}
                              {(currentTab === 'todas' || currentTab === 'ativas') && (
                                <div className="space-y-3">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                      <div className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                                      <h5 className="text-xs font-extrabold uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
                                        <Bike size={14} className="text-amber-600" />
                                        <span>Pedidos na Rota em Andamento ({activeRouteOrders.length})</span>
                                      </h5>
                                    </div>
                                    <span className="text-[11px] text-stone-500 font-medium">
                                      {activeRouteOrders.length === 0 ? 'Nenhum pedido em rota' : 'Clique no pedido para descolapsar'}
                                    </span>
                                  </div>

                                  {activeRouteOrders.length === 0 ? (
                                    <div className="bg-white rounded-xl border border-stone-200 p-5 text-center text-xs text-stone-500">
                                      Nenhum pedido ativo na rota no momento. Todas as entregas já foram concluídas ou aguardam nova vinculação.
                                    </div>
                                  ) : (
                                    <div className="space-y-3">
                                      {activeRouteOrders.map((ord, idx) => renderDriverOrderItem(ord, idx, false))}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* SEÇÃO 2: ENTREGAS CONCLUÍDAS DO ENTREGADOR */}
                              {(currentTab === 'todas' || currentTab === 'concluidas') && (
                                <div className="space-y-3 pt-2">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                      <CheckCircle2 size={15} className="text-emerald-600" />
                                      <h5 className="text-xs font-extrabold uppercase tracking-wider text-stone-800">
                                        Entregas Concluídas ({completedRouteOrders.length})
                                      </h5>
                                    </div>
                                    <span className="text-[11px] text-stone-500 font-medium">
                                      {completedRouteOrders.length === 0 ? 'Nenhuma entrega concluída ainda' : 'Clique no pedido para descolapsar'}
                                    </span>
                                  </div>

                                  {completedRouteOrders.length === 0 ? (
                                    <div className="bg-white rounded-xl border border-stone-200 p-5 text-center text-xs text-stone-500">
                                      Ainda não há entregas concluídas para este entregador neste turno.
                                    </div>
                                  ) : (
                                    <div className="space-y-3">
                                      {completedRouteOrders.map((ord, idx) => renderDriverOrderItem(ord, idx, true))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 2: PEDIDOS DELIVERY (SOLICITADA EXPLICITAMENTE: "criar abas pedidos delivery") */}
      {/* ========================================================================= */}
      {activeTab === 'pedidos_delivery' && (
        <div className="space-y-6">
          {/* Search Bar & Filters */}
          <div className="bg-white p-5 rounded-2xl border border-stone-200/80 shadow-2xs space-y-3">
            {/* Search input */}
            <div className="relative w-full">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={deliverySearchQuery}
                onChange={(e) => setDeliverySearchQuery(e.target.value)}
                placeholder="Localizar por Código Localizador (8 dígitos), Pedido #, Cliente, Rua ou Entregador..."
                className="w-full pl-10 pr-4 py-2.5 text-xs rounded-xl border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] bg-stone-50 focus:bg-white text-stone-900"
              />
              {deliverySearchQuery && (
                <button
                  onClick={() => setDeliverySearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Time Window Filter (Solicitado: max 72h em aberto, e 24h por padrão) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 pb-2 border-b border-stone-100">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[11px] font-bold text-stone-500 flex items-center gap-1">
                  <Clock size={13} className="text-stone-400" />
                  <span>Janela de Tempo:</span>
                </span>
                <button
                  onClick={() => setDeliveryTimeWindow('24h')}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    deliveryTimeWindow === '24h'
                      ? 'bg-amber-500 text-stone-950 shadow-xs font-black'
                      : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                  }`}
                  title="Exibir pedidos das últimas 24 horas (padrão)"
                >
                  <span>⏱️ Últimas 24h (Padrão)</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${deliveryTimeWindow === '24h' ? 'bg-black/15 text-stone-950' : 'bg-stone-200 text-stone-700'}`}>
                    {timeCounts.count24h}
                  </span>
                </button>

                <button
                  onClick={() => setDeliveryTimeWindow('72h_abertos')}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    deliveryTimeWindow === '72h_abertos'
                      ? 'bg-[#D94B2B] text-white shadow-xs font-black'
                      : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                  }`}
                  title="Exibir pedidos das últimas 24h e todos os pedidos em aberto de até 72 horas"
                >
                  <span>⚠️ Abertos (Até 72h)</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${deliveryTimeWindow === '72h_abertos' ? 'bg-white/20 text-white' : 'bg-stone-200 text-stone-700'}`}>
                    {timeCounts.count72hOpen}
                  </span>
                </button>

                <button
                  onClick={() => setDeliveryTimeWindow('72h_todos')}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    deliveryTimeWindow === '72h_todos'
                      ? 'bg-stone-800 text-white shadow-xs font-black'
                      : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                  }`}
                  title="Exibir todos os pedidos delivery dentro do limite máximo de 72 horas"
                >
                  <span>Histórico Geral 72h</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${deliveryTimeWindow === '72h_todos' ? 'bg-white/20 text-white' : 'bg-stone-200 text-stone-700'}`}>
                    {timeCounts.count72hAll}
                  </span>
                </button>
              </div>

              <div className="text-[11px] text-stone-400 font-medium">
                Padrão: <strong>24h</strong> • Máximo: <strong>72h</strong>
              </div>
            </div>

            {/* Row of filters: Status & Entregador */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {/* Status Filters */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  onClick={() => setDeliveryFilterStatus('all')}
                  className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer ${
                    deliveryFilterStatus === 'all'
                      ? 'bg-stone-900 text-white'
                      : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                  }`}
                >
                  Todos ({allDeliveryOrders.length})
                </button>

                <button
                  onClick={() => setDeliveryFilterStatus('vinculados')}
                  className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    deliveryFilterStatus === 'vinculados'
                      ? 'bg-blue-700 text-white'
                      : 'bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200'
                  }`}
                >
                  <span>Vinculados</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/20">
                    {vinculadosCount}
                  </span>
                </button>

                <button
                  onClick={() => setDeliveryFilterStatus('disponiveis')}
                  className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    deliveryFilterStatus === 'disponiveis'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  <span>Disponíveis Coleta</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/20">
                    {disponiveisCount}
                  </span>
                </button>

                <button
                  onClick={() => setDeliveryFilterStatus('entregues')}
                  className={`px-3 py-2 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    deliveryFilterStatus === 'entregues'
                      ? 'bg-stone-700 text-white'
                      : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
                  }`}
                >
                  <span>Entregues</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-stone-200 text-stone-700">
                    {entreguesCount}
                  </span>
                </button>
              </div>

              {/* Filtro por Entregador */}
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-stone-600 flex items-center gap-1.5 whitespace-nowrap">
                  <Bike size={14} className="text-stone-500" />
                  <span>Entregador:</span>
                </label>
                <select
                  value={deliveryDriverFilter}
                  onChange={(e) => setDeliveryDriverFilter(e.target.value)}
                  className="text-xs font-bold bg-stone-50 hover:bg-stone-100 border border-stone-300 rounded-xl px-3 py-2 text-stone-800 focus:outline-hidden focus:border-[#D94B2B] cursor-pointer"
                >
                  <option value="all">Todos os Entregadores</option>
                  <option value="unassigned">Sem Entregador (Disponíveis)</option>
                  {drivers.map((drv) => {
                    const count = allDeliveryOrders.filter((o) => o.deliveryDriverId === drv.id).length;
                    return (
                      <option key={drv.id} value={drv.id}>
                        {drv.nome} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>

          {/* Delivery Orders List */}
          <div className="space-y-3">
            {filteredDeliveryOrders.length === 0 ? (
              <div className="p-12 text-center bg-white rounded-2xl border border-stone-200/80 shadow-2xs">
                <Package size={40} className="mx-auto text-stone-300 mb-3" />
                <p className="text-sm font-semibold text-stone-700">Nenhum pedido delivery encontrado</p>
                <p className="text-xs text-stone-400 mt-1">
                  {deliverySearchQuery
                    ? `Nenhum resultado corresponde à busca "${deliverySearchQuery}".`
                    : 'Não há pedidos no filtro selecionado no momento.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {filteredDeliveryOrders.map((order) => {
                  const loc = getOrderCodigoLocalizador(order);
                  const isAssigned = !!order.deliveryDriverId;
                  const assignedDriver = drivers.find((d) => d.id === order.deliveryDriverId);
                  const isDelivered = order.status === 'Entregue';

                  return (
                    <div
                      key={order.id}
                      className={`p-5 bg-white rounded-2xl border transition-all shadow-2xs space-y-4 ${
                        isAssigned && !isDelivered
                          ? 'border-blue-200 hover:border-blue-300'
                          : !isAssigned && !isDelivered
                          ? 'border-emerald-200 hover:border-emerald-300'
                          : 'border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      {/* Top Row: Senha, Localizador, Status, Horário */}
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
                        <div className="flex items-center gap-3">
                          <span className="font-serif font-black text-2xl text-[#D94B2B]">
                            {formatOrderNumber(order.senha)}
                          </span>

                          {/* Código Localizador de 8 dígitos destacado */}
                          <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-950 rounded-xl border border-amber-300">
                            <KeyRound size={13} className="text-amber-700 shrink-0" />
                            <span className="text-[11px] font-semibold text-amber-800">Localizador:</span>
                            <span className="font-mono font-bold text-xs tracking-wider">{loc}</span>
                            <button
                              onClick={() => handleCopyLink(loc, `loc-${order.id}`)}
                              className="ml-1 p-0.5 text-amber-700 hover:text-amber-900 cursor-pointer"
                              title="Copiar código localizador"
                            >
                              {copiedKey === `loc-${order.id}` ? (
                                <Check size={13} className="text-emerald-600" />
                              ) : (
                                <Copy size={13} />
                              )}
                            </button>
                          </div>

                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                              order.status === 'Entregue'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : order.status === 'Saiu para Entrega'
                                ? 'bg-blue-100 text-blue-800 border-blue-300'
                                : order.status === 'Pronto'
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : 'bg-stone-100 text-stone-700 border-stone-300'
                            }`}
                          >
                            {order.status}
                          </span>

                          {/* Tag de Complemento Destacada */}
                          {order.isComplemento && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black bg-purple-100 text-purple-900 border border-purple-300 shadow-2xs">
                              <RefreshCw size={11} className="text-purple-700 animate-spin-slow" />
                              <span>COMPLEMENTO</span>
                              {order.complementoInfo?.motivo && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-200 text-purple-950 font-bold">
                                  {order.complementoInfo.motivo}
                                </span>
                              )}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 text-xs text-stone-500">
                          <span className="flex items-center gap-1">
                            <Clock size={13} /> {order.dataCriacao || 'Hoje'}
                          </span>
                          <span className="font-bold text-stone-900">
                            Total: R$ {order.total.toFixed(2).replace('.', ',')}
                          </span>
                        </div>
                      </div>

                      {/* Banner Explicativo do Complemento */}
                      {order.isComplemento && (
                        <div className="p-3 bg-purple-50/80 rounded-xl border border-purple-200 text-xs text-purple-950 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold flex items-center gap-1.5 text-purple-950">
                              <AlertCircle size={13} className="text-purple-700 shrink-0" />
                              <span>Motivo: <strong>{order.complementoInfo?.motivo}</strong></span>
                              {order.complementoInfo?.pedidoOrigemSenha && (
                                <span className="text-purple-700 font-normal">
                                  (Origem: Pedido {formatOrderNumber(order.complementoInfo.pedidoOrigemSenha)})
                                </span>
                              )}
                            </span>
                            <span className="font-bold px-2 py-0.5 rounded-md text-[11px] bg-purple-100 text-purple-900 border border-purple-300">
                              {order.complementoInfo?.pagarEntrega
                                ? `Taxa Entrega: R$ ${(order.enderecoEntrega?.taxaEntrega || 0).toFixed(2).replace('.', ',')}`
                                : 'Taxa Entrega: R$ 0,00 (Cortesia / Sem custo)'}
                            </span>
                          </div>
                          {order.complementoInfo?.relato && (
                            <p className="text-purple-900 text-[11px] italic font-medium pl-1 border-l-2 border-purple-400">
                              &ldquo;{order.complementoInfo.relato}&rdquo;
                            </p>
                          )}
                        </div>
                      )}

                      {/* Middle Row: Client, Address, Items */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="space-y-1">
                          <div className="font-bold text-stone-900 flex items-center gap-2">
                            <span>{order.cliente || 'Cliente'}</span>
                            {order.telefone && (
                              <a
                                href={`https://api.whatsapp.com/send?phone=55${order.telefone.replace(/\D/g, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-emerald-700 hover:underline inline-flex items-center gap-1 font-normal text-[11px]"
                              >
                                <Phone size={11} />
                                <span>{order.telefone}</span>
                              </a>
                            )}
                          </div>
                          <div className="text-stone-600 flex items-start gap-1.5">
                            <MapPin size={13} className="text-stone-400 shrink-0 mt-0.5" />
                            <span>
                              {order.enderecoEntrega
                                ? `${order.enderecoEntrega.rua}, ${order.enderecoEntrega.numero}${
                                    order.enderecoEntrega.complemento ? ` (${order.enderecoEntrega.complemento})` : ''
                                  } - ${order.enderecoEntrega.bairro}`
                                : 'Endereço não informado'}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1 md:text-right">
                          <div className="text-stone-600">
                            <span className="font-semibold text-stone-700">Taxa de Entrega: </span>
                            {order.isComplemento && (order.enderecoEntrega?.taxaEntrega || 0) === 0 ? (
                              <span className="font-bold text-stone-700 bg-stone-100 px-2 py-0.5 rounded-md border border-stone-200">
                                R$ 0,00 (Taxa 0,00)
                              </span>
                            ) : (
                              <span className="font-bold text-emerald-800">
                                R$ {(order.enderecoEntrega?.taxaEntrega || 0).toFixed(2).replace('.', ',')}
                                {order.isComplemento && ' (Taxa Complemento)'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-stone-500 truncate max-w-md md:ml-auto">
                            Itens: {order.itens.map((it) => `${it.quantidade}x ${it.nomeProduto || (it as any).nome || 'Item'}`).join(', ')}
                          </div>
                        </div>
                      </div>

                      {/* Bottom Row: Driver Status & Operator Actions */}
                      <div className="pt-3 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          {isDelivered ? (
                            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-bold">
                              <CheckCircle2 size={14} className="text-emerald-600" />
                              <span>
                                Entregue por: <strong>{assignedDriver?.nome || 'Entregador'}</strong>
                              </span>
                              <span className="text-[10px] text-stone-400">•</span>
                              <span className="text-[10px] font-semibold text-stone-600">
                                {order.deliveryPaidToDriver ? '✓ Acerto Pago' : '🟡 Aguardando Acerto'}
                              </span>
                            </div>
                          ) : isAssigned ? (
                            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-blue-50 text-blue-900 border border-blue-200 text-xs font-bold">
                              <Bike size={14} className="text-blue-600" />
                              <span>
                                Vinculado ao Entregador: <strong>{assignedDriver?.nome || 'Não identificado'}</strong>
                              </span>
                              {assignedDriver?.telefone && (
                                <span className="text-[11px] text-blue-700 font-normal">
                                  ({assignedDriver.telefone})
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-bold">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                              <span>Disponível para Coleta (Nenhum entregador vinculado)</span>
                            </div>
                          )}
                        </div>

                        {/* Operador: Ações de Liberação, Atribuição e Abertura de Complemento */}
                        <div className="flex flex-wrap items-center gap-2">
                          {isDelivered && (
                            <div className="flex flex-wrap items-center gap-2">
                              {order.statusComplemento === 'complemento_aberto' && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-purple-50 text-purple-900 border border-purple-200 text-xs font-bold">
                                  <CheckCircle2 size={13} className="text-purple-600" />
                                  <span>Complemento Gerado: {order.complementoFilhoSenha || 'Em andamento'}</span>
                                </span>
                              )}
                              <button
                                onClick={() => handleOpenComplementModal(order)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                                title="Abrir rota de complemento/reentrega para este pedido entregue"
                              >
                                <RefreshCw size={13} />
                                <span>Abrir p/ Complemento</span>
                              </button>
                            </div>
                          )}

                          {!isDelivered && (
                            <>
                              {isAssigned ? (
                                <button
                                  onClick={() => handleReleaseOrder(order)}
                                  className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                                  title="Desvincular entregador e deixar disponível para coleta novamente por qualquer motoboy"
                                >
                                  <Unlock size={14} />
                                  <span>Liberar para Coleta Novamente</span>
                                </button>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] text-stone-500 font-medium">Ou atribuir a:</span>
                                  <select
                                    onChange={(e) => {
                                      if (e.target.value) {
                                        handleAssignToDriver(order.id, e.target.value);
                                      }
                                    }}
                                    defaultValue=""
                                    className="text-xs font-bold py-1.5 px-2.5 rounded-xl border border-stone-300 bg-stone-50 text-stone-800 cursor-pointer focus:outline-hidden"
                                  >
                                    <option value="" disabled>
                                      Selecionar entregador...
                                    </option>
                                    {drivers
                                      .filter((d) => d.ativo)
                                      .map((d) => (
                                        <option key={d.id} value={d.id}>
                                          {d.nome}
                                        </option>
                                      ))}
                                  </select>
                                </div>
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
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL FECHAMENTO / ACERTO FINANCEIRO */}
      {/* ========================================================================= */}
      {settlementDriver && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-stone-200 space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-stone-200">
              <div>
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-bold mb-1 border border-amber-200">
                  <Bike size={13} />
                  <span>Fechamento Financeiro</span>
                </div>
                <h3 className="text-lg font-serif font-bold text-stone-900">
                  Acerto de Entregas: {settlementDriver.nome}
                </h3>
                <p className="text-xs text-stone-500">Telefone: {settlementDriver.telefone || 'Não informado'}</p>
              </div>
              <button
                onClick={() => setSettlementDriver(null)}
                className="p-2 bg-stone-100 hover:bg-stone-200 rounded-xl text-stone-700 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {(() => {
              const driverOrders = orders.filter(
                (o) => o.tipoPedido === 'delivery' && o.deliveryDriverId === settlementDriver.id && o.status === 'Entregue'
              );
              const totalEarnings = driverOrders.reduce(
                (acc, o) => acc + (o.enderecoEntrega?.taxaEntrega || 0),
                0
              );
              const pendingOrders = driverOrders.filter((o) => !o.deliveryPaidToDriver);
              const pendingEarnings = pendingOrders.reduce(
                (acc, o) => acc + (o.enderecoEntrega?.taxaEntrega || 0),
                0
              );

              return (
                <div className="space-y-6">
                  {/* Summary Cards */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-stone-50 p-4 rounded-xl border border-stone-200">
                      <span className="text-xs text-stone-500 block font-semibold">Total de Entregas Realizadas</span>
                      <span className="text-2xl font-bold text-stone-900 mt-1 block">{driverOrders.length}</span>
                    </div>
                    <div className="bg-amber-50 p-4 rounded-xl border border-amber-200">
                      <span className="text-xs text-amber-800 block font-semibold">Valor Pendente de Acerto</span>
                      <span className="text-2xl font-bold text-amber-900 mt-1 block">
                        R$ {pendingEarnings.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Orders List */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      Histórico de Entregas Concluídas
                    </h4>
                    {driverOrders.length === 0 ? (
                      <div className="p-8 text-center bg-stone-50 rounded-xl border border-stone-200 text-stone-500 text-xs">
                        Nenhuma entrega concluída por este entregador ainda.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                        {driverOrders.map((ord) => (
                          <div
                            key={ord.id}
                            className="p-3 bg-stone-50 rounded-xl border border-stone-200 flex items-center justify-between text-xs"
                          >
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-stone-900">Pedido {formatOrderNumber(ord.senha)}</span>
                                <span className="text-stone-500">{ord.cliente}</span>
                                {ord.isComplemento && (
                                  <span className="px-2 py-0.5 rounded-md font-bold text-[10px] bg-purple-100 text-purple-900 border border-purple-300">
                                    Complemento ({ord.complementoInfo?.motivo || 'Reentrega'})
                                  </span>
                                )}
                                <span
                                  className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                                    ord.deliveryPaidToDriver
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {ord.deliveryPaidToDriver ? 'Pago' : 'Pendente'}
                                </span>
                              </div>
                              <p className="text-stone-400 mt-0.5">
                                {ord.enderecoEntrega
                                  ? `${ord.enderecoEntrega.rua}, ${ord.enderecoEntrega.numero} - ${ord.enderecoEntrega.bairro}`
                                  : 'Retirada'}
                              </p>
                            </div>
                            <div className="text-right font-bold text-stone-900">
                              R$ {(ord.enderecoEntrega?.taxaEntrega || 0).toFixed(2).replace('.', ',')}
                              {ord.isComplemento && (ord.enderecoEntrega?.taxaEntrega || 0) === 0 && (
                                <span className="block text-[10px] text-stone-500 font-normal">0,00 (Sem taxa)</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-between pt-4 border-t border-stone-200">
                    <span className="text-xs text-stone-500">
                      Total Acumulado Histórico: <strong>R$ {totalEarnings.toFixed(2)}</strong>
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setSettlementDriver(null)}
                        className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                      >
                        Fechar
                      </button>
                      {pendingEarnings > 0 && (
                        <button
                          onClick={() => {
                            markDriverDeliveriesPaid(settlementDriver.id);
                            showToast(
                              'success',
                              `Acerto realizado com sucesso para ${settlementDriver.nome}! R$ ${pendingEarnings.toFixed(
                                2
                              )} marcados como pagos.`
                            );
                            setSettlementDriver(null);
                          }}
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors shadow-md cursor-pointer"
                        >
                          <CheckCircle2 size={16} />
                          <span>Realizar Acerto (Pagar R$ {pendingEarnings.toFixed(2)})</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 3: PEDIDOS NO MAPA (SOLICITADO: "criar aba 'pedidos no mapa'") */}
      {/* ========================================================================= */}
      {activeTab === 'pedidos_mapa' && (
        <PedidosNoMapaView />
      )}

      {/* ========================================================================= */}
      {/* MODAL ABERTURA DE COMPLEMENTO / REENTREGA (SOLICITADO EXPLICITAMENTE) */}
      {/* ========================================================================= */}
      {complementModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-stone-200 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-stone-200">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center border border-purple-200 shrink-0">
                  <RefreshCw size={20} className="animate-spin-slow" />
                </div>
                <div>
                  <h3 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
                    <span>Abrir Complemento / Reentrega</span>
                    <span className="text-xs px-2 py-0.5 rounded-md bg-stone-900 text-white font-mono font-normal">
                      {formatOrderNumber(complementModalOrder.senha)}
                    </span>
                  </h3>
                  <p className="text-xs text-stone-500">
                    Cliente: <strong>{complementModalOrder.cliente}</strong> • Total original: R$ {complementModalOrder.total.toFixed(2).replace('.', ',')}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setComplementModalOrder(null)}
                className="p-2 bg-stone-100 hover:bg-stone-200 rounded-xl text-stone-700 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Resumo da Entrega Original */}
            <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-1.5">
              <div className="text-stone-700 flex items-start gap-1.5">
                <MapPin size={13} className="text-[#D94B2B] shrink-0 mt-0.5" />
                <span>
                  <strong>Endereço de Entrega:</strong> {complementModalOrder.enderecoEntrega
                    ? `${complementModalOrder.enderecoEntrega.rua}, ${complementModalOrder.enderecoEntrega.numero}${
                        complementModalOrder.enderecoEntrega.complemento ? ` (${complementModalOrder.enderecoEntrega.complemento})` : ''
                      } - ${complementModalOrder.enderecoEntrega.bairro}`
                    : 'Endereço não informado'}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between text-stone-500 pt-1 border-t border-stone-200/60">
                <span>
                  Entregador 1ª rota:{' '}
                  <strong className="text-stone-800">
                    {drivers.find((d) => d.id === complementModalOrder.deliveryDriverId)?.nome || 'Não vinculado'}
                  </strong>
                </span>
                <span>
                  Taxa 1ª entrega:{' '}
                  <strong className="text-stone-800">
                    R$ {(complementModalOrder.enderecoEntrega?.taxaEntrega || 0).toFixed(2).replace('.', ',')}
                  </strong>
                </span>
              </div>
            </div>

            <form onSubmit={handleConfirmComplement} className="space-y-4">
              {/* 1. Motivo do Complemento (Solicitado: erro da cozinha, erro do entregador, erro no atendimento, outro) */}
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-2">
                  1. Motivo do Complemento / Erro <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'Erro da Cozinha', label: 'Erro da Cozinha', desc: 'Faltou item, preparo incorreto' },
                      { id: 'Erro do Entregador', label: 'Erro do Entregador', desc: 'Item esquecido na bag, avaria' },
                      { id: 'Erro no Atendimento', label: 'Erro no Atendimento', desc: 'Anotação ou endereço trocado' },
                      { id: 'Outro', label: 'Outro', desc: 'Outro motivo ou cortesia' },
                    ] as const
                  ).map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => setComplementMotivo(m.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        complementMotivo === m.id
                          ? 'border-purple-600 bg-purple-50 text-purple-950 font-bold ring-2 ring-purple-500/20'
                          : 'border-stone-200 bg-white hover:bg-stone-50 text-stone-700'
                      }`}
                    >
                      <div className="text-xs font-bold">{m.label}</div>
                      <div className="text-[10px] text-stone-500 font-normal mt-0.5">{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Breve Relato (Solicitado: outro breve relato) */}
              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                  2. Breve Relato do Ocorrido <span className="text-stone-400 font-normal">(O que levar no complemento?)</span>
                </label>
                <textarea
                  value={complementRelato}
                  onChange={(e) => setComplementRelato(e.target.value)}
                  placeholder="Ex: Levar 1 Refrigerante Coca-Cola 2L esquecido e 1 sachê de maionese temperada..."
                  rows={2}
                  className="w-full text-xs p-3 rounded-xl border border-stone-300 focus:outline-hidden focus:border-purple-600 bg-stone-50 focus:bg-white text-stone-900"
                />
              </div>

              {/* 3. Pagar pela Entrega do Complemento? (Solicitado: pagar pela entrega sim ou não se sim nova taxa de entrega para o entregador que esta realizando o complemento se não entra no relatorio 0,00) */}
              <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-3">
                <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider">
                  3. Pagar pela entrega deste complemento? <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setComplementPagarEntrega(true)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      complementPagarEntrega
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/20'
                        : 'border-stone-200 bg-white hover:bg-stone-100 text-stone-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Sim, pagar entrega</span>
                      <CheckCircle2 size={15} className={complementPagarEntrega ? 'text-emerald-600' : 'text-stone-300'} />
                    </div>
                    <p className="text-[10px] text-stone-500 mt-1">
                      Gera nova taxa creditada para o entregador deste complemento.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setComplementPagarEntrega(false)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      !complementPagarEntrega
                        ? 'border-amber-600 bg-amber-50 text-amber-950 ring-2 ring-amber-500/20'
                        : 'border-stone-200 bg-white hover:bg-stone-100 text-stone-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Não (Taxa R$ 0,00)</span>
                      <CheckCircle2 size={15} className={!complementPagarEntrega ? 'text-amber-600' : 'text-stone-300'} />
                    </div>
                    <p className="text-[10px] text-stone-500 mt-1">
                      Entra no relatório e fechamento do entregador como R$ 0,00.
                    </p>
                  </button>
                </div>

                {complementPagarEntrega ? (
                  <div className="pt-2 flex items-center gap-3">
                    <label className="text-xs font-bold text-stone-700 whitespace-nowrap">
                      Nova Taxa de Entrega (R$):
                    </label>
                    <div className="relative w-36">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 text-xs font-bold">R$</span>
                      <input
                        type="text"
                        value={complementNovaTaxa}
                        onChange={(e) => setComplementNovaTaxa(e.target.value)}
                        placeholder="0,00"
                        className="w-full pl-9 pr-3 py-2 text-xs font-bold rounded-xl border border-stone-300 bg-white text-emerald-800 focus:outline-hidden focus:border-emerald-600"
                      />
                    </div>
                    <span className="text-[11px] text-stone-500">
                      Creditado no acerto do entregador que realizar este complemento.
                    </span>
                  </div>
                ) : (
                  <div className="p-2.5 bg-amber-100/60 rounded-lg text-amber-900 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle size={14} className="text-amber-700 shrink-0" />
                    <span>
                      Taxa de Entrega: <strong>R$ 0,00</strong>. Consta no relatório e acerto financeiro com valor <strong>0,00</strong>.
                    </span>
                  </div>
                )}
              </div>

              {/* 4. Atribuir Entregador do Complemento */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                    4. Atribuir Entregador
                  </label>
                  <select
                    value={complementDriverId}
                    onChange={(e) => setComplementDriverId(e.target.value)}
                    className="w-full text-xs font-bold bg-stone-50 border border-stone-300 rounded-xl px-3 py-2.5 text-stone-800 focus:outline-hidden focus:border-purple-600 cursor-pointer"
                  >
                    <option value="">Deixar Disponível para Coleta (Qualquer motoboy)</option>
                    {drivers
                      .filter((d) => d.ativo)
                      .map((drv) => (
                        <option key={drv.id} value={drv.id}>
                          {drv.nome}{' '}
                          {drv.id === complementModalOrder.deliveryDriverId
                            ? '(Mesmo entregador da 1ª rota)'
                            : ''}
                        </option>
                      ))}
                  </select>
                </div>

                {/* 5. Modo de Reabertura */}
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider mb-1.5">
                    5. Modo de Operação
                  </label>
                  <select
                    value={complementModo}
                    onChange={(e) => setComplementModo(e.target.value as any)}
                    className="w-full text-xs font-bold bg-stone-50 border border-stone-300 rounded-xl px-3 py-2.5 text-stone-800 focus:outline-hidden focus:border-purple-600 cursor-pointer"
                  >
                    <option value="novo_pedido">
                      Criar Pedido de Complemento ({complementModalOrder.senha}-C) [Recomendado]
                    </option>
                    <option value="reabrir_pedido">
                      Reabrir Este Pedido ({complementModalOrder.senha})
                    </option>
                  </select>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setComplementModalOrder(null)}
                  className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
                >
                  <RefreshCw size={15} />
                  <span>Confirmar Abertura de Complemento</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL CADASTRAR / EDITAR ENTREGADOR */}
      {/* ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 animate-in fade-in zoom-in-95 duration-200">
            <h3 className="text-lg font-serif font-bold text-stone-900 mb-1">
              {editingDriver ? 'Editar Entregador' : 'Cadastrar Novo Entregador'}
            </h3>
            <p className="text-xs text-stone-500 mb-5">
              Insira o nome e número de WhatsApp do entregador para gerar o link de coleta próprio.
            </p>

            <form onSubmit={handleSaveDriver} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Carlos Silva"
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] text-stone-900 bg-stone-50 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Número do WhatsApp (com DDD)</label>
                <input
                  type="text"
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                  placeholder="Ex: 11999887766"
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-stone-300 focus:outline-hidden focus:border-[#D94B2B] text-stone-900 bg-stone-50 focus:bg-white"
                />
              </div>

              {/* Permissão para ver pedidos prontos na área do entregador */}
              <div className="p-3.5 bg-amber-50/60 rounded-xl border border-amber-200/80 space-y-1.5">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={permissaoVerProntos}
                    onChange={(e) => setPermissaoVerProntos(e.target.checked)}
                    className="mt-0.5 w-4 h-4 text-emerald-600 rounded border-stone-300 focus:ring-emerald-500 cursor-pointer"
                  />
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <Eye size={14} className="text-emerald-700" />
                      Permissão para Ver Pedidos Prontos para Coleta
                    </span>
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      Quando ativado, os pedidos com status <strong>Pronto</strong> aparecem na lista do portal deste entregador para auto-coleta. Quando desativado, o entregador só agrega pedidos ao escanear ou digitar o código localizador de 8 dígitos impresso no ticket.
                    </p>
                  </div>
                </label>
              </div>

              {/* Configuração da exibição da taxa durante a entrega */}
              <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exibirTaxaDuranteEntrega}
                    onChange={(e) => setExibirTaxaDuranteEntrega(e.target.checked)}
                    className="mt-0.5 w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B] cursor-pointer"
                  />
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <DollarSign size={14} className="text-emerald-700" />
                      Exibir Taxa da Corrida Durante a Entrega
                    </span>
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      Quando ativado, a taxa da corrida aparece normalmente no card do pedido durante o trajeto. Quando desativado, o valor da taxa fica oculto na rota ativa e <strong>só aparece no Histórico do Turno</strong> após a rota ser concluída.
                    </p>
                  </div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#D94B2B] hover:bg-[#b83b1e] text-white rounded-xl text-xs font-bold transition-colors shadow-md cursor-pointer"
                >
                  {editingDriver ? 'Salvar Alterações' : 'Cadastrar Entregador'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
