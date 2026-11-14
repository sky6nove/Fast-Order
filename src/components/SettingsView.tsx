import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import {
  Store,
  CreditCard,
  MessageSquare,
  Save,
  Check,
  ChefHat,
  Banknote,
  QrCode,
  Clock,
  Calendar,
  Printer,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  Share2,
  Upload,
  Image as ImageIcon,
  Trash2,
  Link as LinkIcon,
  Sparkles,
  Eye,
  RefreshCw,
  Plus,
  Edit2,
  Coffee,
  PauseCircle,
  X,
  AlertCircle,
  MapPin,
  Truck,
  Navigation,
  Settings2,
  RotateCcw,
  Sliders,
  Search,
  Compass,
  Database,
  Download,
  AlertTriangle,
  FileJson,
  KeyRound,
  Lock,
  ShieldCheck,
  Monitor,
  Bell,
  Bike,
  Copy,
  ExternalLink,
  Loader2,
  CheckCircle2,
  Send,
  Building2,
  ShoppingBag,
  Volume2,
  Megaphone,
  Star,
} from 'lucide-react';
import {
  TotemPrinterSettings,
  PedidosPrinterSettings,
  CozinhaPrinterSettings,
  ShiftItem,
  ScheduledPause,
  DeliveryRadiusTier,
  OrderSoundAlertType,
  DestaquesModo,
} from '../types';
import { DEFAULT_DELIVERY_TIERS } from '../data/initialData';
import { generateSecureToken, getOperationalUrl, OperationalModule } from '../utils/securityTokens';
import { ORDER_SOUND_ALERT_OPTIONS } from '../utils/soundAlerts';
import { getActiveTenantSlug } from '../utils/tenantClient';

const SAMPLE_LOGOS = [
  { label: 'Hambúrguer', url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=300&auto=format&fit=crop&q=80' },
  { label: 'Pizza', url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=300&auto=format&fit=crop&q=80' },
  { label: 'Cafeteria', url: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=300&auto=format&fit=crop&q=80' },
  { label: 'Açaí', url: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?w=300&auto=format&fit=crop&q=80' },
];

const SAMPLE_BANNERS = [
  { label: 'Hamburgueria Artisan', url: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80' },
  { label: 'Pizzaria Forno a Lenha', url: 'https://images.unsplash.com/photo-1590947132387-155cc02f3212?w=1200&auto=format&fit=crop&q=80' },
  { label: 'Restaurante / Buffet', url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1200&auto=format&fit=crop&q=80' },
  { label: 'Açaí e Sobremesas', url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=1200&auto=format&fit=crop&q=80' },
];

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    resetTicketCounter,
    products,
    clearOrders,
    clearAllProducts,
    clearDatabaseKeepMenu,
    resetEntireDatabase,
    exportDatabaseBackup,
    importDatabaseBackup,
    setActiveTab,
    testIfoodConnection,
    syncIfoodOrders,
    simulateIfoodOrder,
    playCallSound,
  } = useStore();

  const [nomeLoja, setNomeLoja] = useState(settings.nomeLoja);
  const [enderecoLoja, setEnderecoLoja] = useState(settings.enderecoLoja || 'Av. Ana Costa, 123 - Gonzaga, Santos - SP');
  const [telefoneLoja, setTelefoneLoja] = useState(settings.telefoneLoja || '');
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl || '');
  const [bannerUrl, setBannerUrl] = useState(settings.bannerUrl || '');
  const [destaquesModo, setDestaquesModo] = useState<DestaquesModo>(settings.destaquesModo || 'somente_selecionados');
  const [destaquesQtdSelecionados, setDestaquesQtdSelecionados] = useState<number>(settings.destaquesQtdSelecionados ?? 6);
  const [destaquesQtdFallback, setDestaquesQtdFallback] = useState<number>(settings.destaquesQtdFallback ?? 4);
  const [mercadoPagoToken, setMercadoPagoToken] = useState(settings.mercadoPagoToken);
  const [whatsappAtivo, setWhatsappAtivo] = useState(settings.whatsappAtivo);
  const [whatsappMsgNovoPedido, setWhatsappMsgNovoPedido] = useState(settings.whatsappMsgNovoPedido ?? true);
  const [whatsappMsgPreparo, setWhatsappMsgPreparo] = useState(settings.whatsappMsgPreparo ?? true);
  const [whatsappMsgSaiuEntrega, setWhatsappMsgSaiuEntrega] = useState(settings.whatsappMsgSaiuEntrega ?? true);
  const [whatsappMsgPronto, setWhatsappMsgPronto] = useState(settings.whatsappMsgPronto ?? true);
  const [whatsappMsgConcluido, setWhatsappMsgConcluido] = useState(settings.whatsappMsgConcluido ?? true);
  const [whatsappMsgCancelado, setWhatsappMsgCancelado] = useState(settings.whatsappMsgCancelado ?? true);
  const [whatsappTextoNovoPedido, setWhatsappTextoNovoPedido] = useState(settings.whatsappTextoNovoPedido ?? 'Olá {cliente}! Seu pedido *#{senha}* foi recebido com sucesso em *{loja}*! 🚀\nTotal: R$ {total}\n\nAcompanhe seu pedido em tempo real pelo link:\n{link}');
  const [whatsappTextoPreparo, setWhatsappTextoPreparo] = useState(settings.whatsappTextoPreparo ?? 'Olá {cliente}! Seu pedido *#{senha}* já está *sendo preparado* com todo capricho em *{loja}*! 👨‍🍳🔥\n\nAcompanhe em tempo real:\n{link}');
  const [whatsappTextoSaiuEntrega, setWhatsappTextoSaiuEntrega] = useState(settings.whatsappTextoSaiuEntrega ?? 'Oba, {cliente}! Seu pedido *#{senha}* *saiu para entrega*! 🛵💨\nO entregador está a caminho do seu endereço.\n\nAcompanhe em tempo real:\n{link}');
  const [whatsappTextoPronto, setWhatsappTextoPronto] = useState(settings.whatsappTextoPronto ?? 'Olá {cliente}! Seu pedido *#{senha}* já está *pronto para retirada* no balcão! 🎉\n\nAcompanhe em tempo real:\n{link}');
  const [whatsappTextoConcluido, setWhatsappTextoConcluido] = useState(settings.whatsappTextoConcluido ?? 'Olá {cliente}! Seu pedido *#{senha}* foi *concluído* com sucesso. Agradecemos muito a preferência e esperamos vê-lo em breve! ⭐');
  const [whatsappTextoCancelado, setWhatsappTextoCancelado] = useState(settings.whatsappTextoCancelado ?? 'Olá {cliente}, informamos que o seu pedido *#{senha}* foi *cancelado*. Em caso de dúvidas, entre em contato conosco.');
  const [evolutionApiUrl, setEvolutionApiUrl] = useState(settings.evolutionApiUrl);
  const [evolutionApiKey, setEvolutionApiKey] = useState(settings.evolutionApiKey);
  const [evolutionInstance, setEvolutionInstance] = useState(settings.evolutionInstance);

  const [waSessionStatus, setWaSessionStatus] = useState<string>('disconnected');
  const [waSessionQr, setWaSessionQr] = useState<string>('');
  const [waSessionError, setWaSessionError] = useState<string>('');
  const [waLoadingConnect, setWaLoadingConnect] = useState<boolean>(false);
  const [waTestPhone, setWaTestPhone] = useState<string>('');
  const [waTestLoading, setWaTestLoading] = useState<boolean>(false);
  const [waTestResult, setWaTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const handleSendTestWa = async () => {
    if (!waTestPhone.trim()) {
      setWaTestResult({ success: false, message: 'Por favor, informe o número do WhatsApp para teste.' });
      return;
    }
    setWaTestLoading(true);
    setWaTestResult(null);
    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: waTestPhone,
          message: 'Olá! Esta é uma mensagem de teste enviada pelo sistema para verificar a conexão do WhatsApp. ✅',
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setWaTestResult({ success: true, message: 'Mensagem de teste enviada com sucesso!' });
      } else {
        setWaTestResult({ success: false, message: data.error || 'Erro ao enviar mensagem de teste.' });
      }
    } catch (e: any) {
      setWaTestResult({ success: false, message: e?.message || 'Erro de conexão ao enviar teste.' });
    } finally {
      setWaTestLoading(false);
    }
  };

  // Synchronize store address with delivery map (Aros & Raios)
  const [isGeocodingStoreAddress, setIsGeocodingStoreAddress] = useState(false);
  const [geocodeFeedback, setGeocodeFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleSyncAddressWithMap = async () => {
    if (!enderecoLoja.trim()) {
      setGeocodeFeedback({ type: 'error', message: 'Por favor, digite o endereço da loja.' });
      return;
    }
    setIsGeocodingStoreAddress(true);
    setGeocodeFeedback(null);
    try {
      const res = await fetch('/api/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: enderecoLoja.trim() }),
      });
      const data = await res.json();
      if (data && data.success && typeof data.lat === 'number' && typeof data.lon === 'number') {
        updateSettings({
          enderecoLoja: enderecoLoja.trim(),
          lojaLat: data.lat,
          lojaLon: data.lon,
        });
        setGeocodeFeedback({
          type: 'success',
          message: `Coordenadas localizadas: (${data.lat.toFixed(5)}, ${data.lon.toFixed(5)}) e centralizadas no radar de Aros e Raios!`,
        });
      } else {
        setGeocodeFeedback({
          type: 'error',
          message: 'Endereço não localizado com precisão pelo mapa. Tente incluir Rua, Número, Bairro, Cidade e Estado.',
        });
      }
    } catch {
      setGeocodeFeedback({
        type: 'error',
        message: 'Erro ao conectar ao motor de mapa.',
      });
    } finally {
      setIsGeocodingStoreAddress(false);
      setTimeout(() => setGeocodeFeedback(null), 6000);
    }
  };

  useEffect(() => {
    let timer: any = null;
    const checkWaStatus = async () => {
      try {
        const res = await fetch('/api/whatsapp/session/status');
        const data = await res.json();
        setWaSessionStatus(data.status);
        if (data.qrCode) setWaSessionQr(data.qrCode);
        if (data.error) setWaSessionError(data.error);
      } catch (e) {}
    };
    checkWaStatus();
    timer = setInterval(checkWaStatus, 3000);
    return () => clearInterval(timer);
  }, []);

  const handleConnectWa = async () => {
    setWaLoadingConnect(true);
    try {
      await fetch('/api/whatsapp/session/connect', { method: 'POST' });
      const res = await fetch('/api/whatsapp/session/status');
      const data = await res.json();
      setWaSessionStatus(data.status);
      if (data.qrCode) setWaSessionQr(data.qrCode);
    } catch (e) {
      console.error(e);
    } finally {
      setWaLoadingConnect(false);
    }
  };

  const handleDisconnectWa = async () => {
    try {
      await fetch('/api/whatsapp/session/disconnect', { method: 'POST' });
      setWaSessionStatus('disconnected');
      setWaSessionQr('');
    } catch (e) {
      console.error(e);
    }
  };

  // iFood Integration State
  const [ifoodAtivo, setIfoodAtivo] = useState(settings.ifood?.ativo ?? false);
  const [ifoodAmbiente, setIfoodAmbiente] = useState<'sandbox' | 'production'>(settings.ifood?.ambiente ?? 'production');
  const [ifoodClientId, setIfoodClientId] = useState(settings.ifood?.clientId || '');
  const [ifoodClientSecret, setIfoodClientSecret] = useState(settings.ifood?.clientSecret || '');
  const [ifoodMerchantId, setIfoodMerchantId] = useState(settings.ifood?.merchantId || '');
  const [ifoodAutoConfirmar, setIfoodAutoConfirmar] = useState(settings.ifood?.autoConfirmarPedidos ?? false);
  const [ifoodStatusConexao, setIfoodStatusConexao] = useState<'conectado' | 'desconectado' | 'erro' | 'pendente'>(
    settings.ifood?.statusConexao || 'desconectado'
  );
  const [ifoodMerchantNome, setIfoodMerchantNome] = useState(settings.ifood?.merchantNome || '');
  const [showIfoodSecret, setShowIfoodSecret] = useState(false);
  const [testingIfood, setTestingIfood] = useState(false);
  const [ifoodTestResult, setIfoodTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [syncingIfood, setSyncingIfood] = useState(false);
  const [ifoodSyncResult, setIfoodSyncResult] = useState<{ success: boolean; message: string } | null>(null);
  const [simulatingIfood, setSimulatingIfood] = useState(false);
  const [simulateResult, setSimulateResult] = useState<{ success: boolean; message: string } | null>(null);
  const [ifoodModoIntegracao, setIfoodModoIntegracao] = useState<'extensao' | 'api'>('extensao');
  const [copiedExtensionUrl, setCopiedExtensionUrl] = useState(false);
  const [copiedExtensionSlug, setCopiedExtensionSlug] = useState(false);

  const handleTestIfood = async () => {
    setTestingIfood(true);
    setIfoodTestResult(null);
    try {
      const res = await testIfoodConnection({
        ativo: ifoodAtivo,
        ambiente: ifoodAmbiente,
        clientId: ifoodClientId.trim(),
        clientSecret: ifoodClientSecret.trim(),
        merchantId: ifoodMerchantId.trim(),
      });
      setIfoodTestResult(res);
      if (res.success) {
        setIfoodStatusConexao('conectado');
        if (res.merchantNome) setIfoodMerchantNome(res.merchantNome);
        if (res.merchantId && (!ifoodMerchantId || !ifoodMerchantId.trim())) {
          setIfoodMerchantId(res.merchantId);
        }
      } else {
        setIfoodStatusConexao('erro');
      }
    } catch (e: any) {
      setIfoodTestResult({ success: false, message: e?.message || 'Falha ao testar conexão' });
      setIfoodStatusConexao('erro');
    } finally {
      setTestingIfood(false);
    }
  };

  const handleSyncIfood = async () => {
    setSyncingIfood(true);
    setIfoodSyncResult(null);
    try {
      const res = await syncIfoodOrders();
      if (res.success) {
        const count = res.newOrdersCount || 0;
        setIfoodSyncResult({
          success: true,
          message: count > 0 ? `Sincronização concluída! ${count} novo(s) pedido(s) importado(s).` : 'Nenhum novo pedido pendente no iFood no momento.',
        });
      } else {
        setIfoodSyncResult({ success: false, message: res.message || 'Erro ao sincronizar' });
      }
    } catch (e: any) {
      setIfoodSyncResult({ success: false, message: e?.message || 'Erro ao sincronizar' });
    } finally {
      setSyncingIfood(false);
    }
  };

  const handleSimulateIfood = async () => {
    setSimulatingIfood(true);
    setSimulateResult(null);
    try {
      const res = await simulateIfoodOrder();
      if (res.success && res.order) {
        setSimulateResult({
          success: true,
          message: `Pedido de teste iFood ${res.order.senha} gerado com sucesso! Código Localizador: ${res.order.codigoLocalizador}. Verifique no PDV e na Área do Entregador.`,
        });
      } else {
        setSimulateResult({ success: false, message: res.message || 'Erro ao gerar simulação' });
      }
    } catch (e: any) {
      setSimulateResult({ success: false, message: e?.message || 'Erro ao gerar simulação' });
    } finally {
      setSimulatingIfood(false);
    }
  };

  const [permitirPreparoAntesPagamento, setPermitirPreparoAntesPagamento] = useState(
    settings.permitirPreparoAntesPagamento ?? true
  );
  const [tempoPreparoMinutos, setTempoPreparoMinutos] = useState<number>(
    settings.tempoPreparoMinutos ?? 30
  );
  const [pedidoMinimo, setPedidoMinimo] = useState<number>(
    settings.pedidoMinimo ?? 20
  );
  const [caixaAceitaPix, setCaixaAceitaPix] = useState(settings.caixaAceitaPix ?? true);
  const [caixaAceitaDinheiro, setCaixaAceitaDinheiro] = useState(settings.caixaAceitaDinheiro ?? true);
  const [caixaAceitaCredito, setCaixaAceitaCredito] = useState(settings.caixaAceitaCredito ?? true);
  const [caixaAceitaDebito, setCaixaAceitaDebito] = useState(settings.caixaAceitaDebito ?? true);

  const [totemAceitaPix, setTotemAceitaPix] = useState(settings.totemAceitaPix ?? true);
  const [totemAceitaPagarNoCaixa, setTotemAceitaPagarNoCaixa] = useState(settings.totemAceitaPagarNoCaixa ?? true);
  const [totemTempoInatividadeMinutos, setTotemTempoInatividadeMinutos] = useState<number>(
    settings.totemTempoInatividadeMinutos ?? 4
  );

  // Operational Security Tokens (Totem, Cozinha, Painel, Delivery)
  const [totemToken, setTotemToken] = useState(settings.totemToken || 'ttm_8f93a7c2b5e1d4a0f6b3c9e2d5a8');
  const [cozinhaToken, setCozinhaToken] = useState(settings.cozinhaToken || 'kds_7e1b4c9a2f6d8b0c5e3f1a7b9c2');
  const [painelToken, setPainelToken] = useState(settings.painelToken || 'pnl_3a9f2b8c7d1e5a0f4b6c9d2e5a7');
  const [deliveryToken, setDeliveryToken] = useState(settings.deliveryToken || 'dlv_6b4c8e2a0f1d9e5b7c3a1f4e5b8');
  const [copiedLinkKey, setCopiedLinkKey] = useState<string | null>(null);

  // Delivery Settings State
  const [deliveryAceitaPix, setDeliveryAceitaPix] = useState(settings.deliveryAceitaPix ?? true);
  const [deliveryAceitaPixTransferencia, setDeliveryAceitaPixTransferencia] = useState(settings.deliveryAceitaPixTransferencia ?? true);
  const [pixTransferenciaChave, setPixTransferenciaChave] = useState(settings.pixTransferenciaChave || '');
  const [pixTransferenciaNome, setPixTransferenciaNome] = useState(settings.pixTransferenciaNome || '');
  const [pixTransferenciaBanco, setPixTransferenciaBanco] = useState(settings.pixTransferenciaBanco || '');
  const [deliveryAceitaDinheiro, setDeliveryAceitaDinheiro] = useState(settings.deliveryAceitaDinheiro ?? true);
  const [deliveryAceitaCredito, setDeliveryAceitaCredito] = useState(settings.deliveryAceitaCredito ?? true);
  const [deliveryAceitaDebito, setDeliveryAceitaDebito] = useState(settings.deliveryAceitaDebito ?? true);
  const [deliveryAlertaFormaPagamentoItinerario, setDeliveryAlertaFormaPagamentoItinerario] = useState(
    settings.deliveryAlertaFormaPagamentoItinerario ?? true
  );

  const [deliveryModoRetiradaAtivo, setDeliveryModoRetiradaAtivo] = useState(
    settings.deliveryModoRetiradaAtivo ?? true
  );
  const [autoPreencherEndereco, setAutoPreencherEndereco] = useState(
    settings.autoPreencherEndereco ?? true
  );
  const [pdvAdicionarSemVariacaoUmClique, setPdvAdicionarSemVariacaoUmClique] = useState(
    settings.pdvAdicionarSemVariacaoUmClique ?? false
  );
  const [pdvBuscarClientePorNomeEmBranco, setPdvBuscarClientePorNomeEmBranco] = useState(
    settings.pdvBuscarClientePorNomeEmBranco ?? true
  );
  const [regraCalculoMeiaMeia, setRegraCalculoMeiaMeia] = useState<'maior_valor' | 'media'>(
    settings.regraCalculoMeiaMeia ?? 'maior_valor'
  );
  const [deliveryTaxaFixa, setDeliveryTaxaFixa] = useState(settings.deliveryTaxaFixa ?? 5.0);
  const [deliveryTempoEstimado, setDeliveryTempoEstimado] = useState(
    settings.deliveryTempoEstimado ?? '30-45 min'
  );
  const [deliveryAceitaAgendamento, setDeliveryAceitaAgendamento] = useState(
    settings.deliveryAceitaAgendamento ?? true
  );
  const [deliveryMinutosAposAberto, setDeliveryMinutosAposAberto] = useState(
    settings.deliveryMinutosAposAberto ?? 30
  );
  const [deliveryMinutosAntesFechar, setDeliveryMinutosAntesFechar] = useState(
    settings.deliveryMinutosAntesFechar ?? 30
  );
  const [deliveryTiers, setDeliveryTiers] = useState<DeliveryRadiusTier[]>(
    settings.deliveryTiers && settings.deliveryTiers.length > 0
      ? settings.deliveryTiers
      : DEFAULT_DELIVERY_TIERS
  );
  const [isDeliveryConfigModalOpen, setIsDeliveryConfigModalOpen] = useState(false);
  const [tierFilterQuery, setTierFilterQuery] = useState('');

  // Printer Settings State
  const [totemModo, setTotemModo] = useState<TotemPrinterSettings['modo']>(
    settings.impressoras?.totem?.modo ?? 'botao'
  );
  const [totemImpressora, setTotemImpressora] = useState(
    settings.impressoras?.totem?.impressora ?? 'Impressora Térmica Totem (80mm)'
  );

  const [pedidosModo, setPedidosModo] = useState<PedidosPrinterSettings['modo']>(
    settings.impressoras?.pedidos?.modo ?? 'botao'
  );
  const [pedidosImpressora, setPedidosImpressora] = useState(
    settings.impressoras?.pedidos?.impressora ?? 'Impressora Caixa / Pedidos (80mm)'
  );
  const [pedidosImprimirAutoPdv, setPedidosImprimirAutoPdv] = useState<boolean>(
    settings.impressoras?.pedidos?.imprimirAutoPdv ?? settings.imprimirAutoPdv ?? true
  );

  const [cozinhaModo, setCozinhaModo] = useState<CozinhaPrinterSettings['modo']>(
    settings.impressoras?.cozinha?.modo ?? 'automatica'
  );
  const [cozinhaImpressora, setCozinhaImpressora] = useState(
    settings.impressoras?.cozinha?.impressora ?? 'Impressora Cozinha (80mm)'
  );
  const [cozinhaOcultarValores, setCozinhaOcultarValores] = useState<boolean>(
    settings.impressoras?.cozinha?.ocultarValores ?? false
  );
  const [cozinhaAlertaSonoro, setCozinhaAlertaSonoro] = useState<boolean>(
    settings.alertaSonoroCozinha ?? settings.impressoras?.cozinha?.alertaSonoro ?? true
  );
  const [tipoAlertaSonoro, setTipoAlertaSonoro] = useState<OrderSoundAlertType>(
    settings.tipoAlertaSonoro ?? 'chime_classico'
  );
  const [previewingSoundId, setPreviewingSoundId] = useState<OrderSoundAlertType | null>(null);

  const handlePreviewSound = (soundId: OrderSoundAlertType) => {
    setPreviewingSoundId(soundId);
    playCallSound(soundId);
    const duration = soundId === 'telefone_antigo' ? 2250 : 1300;
    setTimeout(() => {
      setPreviewingSoundId((prev) => (prev === soundId ? null : prev));
    }, duration);
  };

  // Turno Settings State
  const [turnoAtivo, setTurnoAtivo] = useState(settings.turno?.ativo ?? true);
  const [horarioInicio, setHorarioInicio] = useState(settings.turno?.horarioInicio ?? '18:30');
  const [horarioFim, setHorarioFim] = useState(settings.turno?.horarioFim ?? '00:30');
  const [diasSemana, setDiasSemana] = useState(
    settings.turno?.diasSemana ?? {
      domingo: true,
      segunda: true,
      terca: true,
      quarta: true,
      quinta: true,
      sexta: true,
      sabado: true,
    }
  );

  // Múltiplos Turnos State
  const [turnos, setTurnos] = useState<ShiftItem[]>(() => {
    if (settings.turno?.turnos && settings.turno.turnos.length > 0) {
      return settings.turno.turnos;
    }
    return [
      {
        id: 'turno-1',
        nome: 'Turno Principal (Noturno)',
        ativo: settings.turno?.ativo ?? true,
        horarioInicio: settings.turno?.horarioInicio ?? '18:30',
        horarioFim: settings.turno?.horarioFim ?? '00:30',
        diasSemana: settings.turno?.diasSemana ?? {
          domingo: true,
          segunda: true,
          terca: true,
          quarta: true,
          quinta: true,
          sexta: true,
          sabado: true,
        },
      },
      {
        id: 'turno-2',
        nome: 'Turno Almoço (Segunda a Sexta)',
        ativo: false,
        horarioInicio: '11:30',
        horarioFim: '15:00',
        diasSemana: {
          domingo: false,
          segunda: true,
          terca: true,
          quarta: true,
          quinta: true,
          sexta: true,
          sabado: false,
        },
      },
    ];
  });

  // Modal State para Turno
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<ShiftItem | null>(null);
  const [shiftNome, setShiftNome] = useState('');
  const [shiftTipo, setShiftTipo] = useState<'normal' | 'especial'>('normal');
  const [shiftHorarioInicio, setShiftHorarioInicio] = useState('18:00');
  const [shiftHorarioFim, setShiftHorarioFim] = useState('23:00');
  const [shiftAtivo, setShiftAtivo] = useState(true);
  const [shiftProdutosIds, setShiftProdutosIds] = useState<string[]>([]);
  const [shiftDiasSemana, setShiftDiasSemana] = useState({
    domingo: true,
    segunda: true,
    terca: true,
    quarta: true,
    quinta: true,
    sexta: true,
    sabado: true,
  });

  // Pausas Programadas State
  const [pausasProgramadas, setPausasProgramadas] = useState<ScheduledPause[]>(() => {
    if (settings.turno?.pausasProgramadas && settings.turno.pausasProgramadas.length > 0) {
      return settings.turno.pausasProgramadas;
    }
    return [
      {
        id: 'pausa-1',
        titulo: 'Pausa Almoço da Equipe',
        tipo: 'intervalo_horario',
        recorrente: true,
        diaSemana: 'todos',
        horarioInicio: '15:00',
        horarioFim: '17:00',
        ativo: false,
      },
    ];
  });

  // Modal State para Pausa Programada
  const [isPauseModalOpen, setIsPauseModalOpen] = useState(false);
  const [editingPause, setEditingPause] = useState<ScheduledPause | null>(null);
  const [pauseTitulo, setPauseTitulo] = useState('');
  const [pauseTipo, setPauseTipo] = useState<'dia_inteiro' | 'intervalo_horario'>('intervalo_horario');
  const [pauseRecorrente, setPauseRecorrente] = useState(true);
  const [pauseDiaSemana, setPauseDiaSemana] = useState<
    'todos' | 'domingo' | 'segunda' | 'terca' | 'quarta' | 'quinta' | 'sexta' | 'sabado'
  >('todos');
  const [pauseDataEspecifica, setPauseDataEspecifica] = useState('');
  const [pauseHorarioInicio, setPauseHorarioInicio] = useState('15:00');
  const [pauseHorarioFim, setPauseHorarioFim] = useState('17:00');
  const [pauseAtivo, setPauseAtivo] = useState(true);

  // Turno Handlers
  const handleOpenShiftModal = (shift?: ShiftItem) => {
    if (shift) {
      setEditingShift(shift);
      setShiftNome(shift.nome);
      setShiftTipo(shift.tipo || 'normal');
      setShiftHorarioInicio(shift.horarioInicio);
      setShiftHorarioFim(shift.horarioFim);
      setShiftAtivo(shift.ativo);
      setShiftDiasSemana(shift.diasSemana);
      setShiftProdutosIds(shift.produtosIds || []);
    } else {
      setEditingShift(null);
      setShiftNome('');
      setShiftTipo('normal');
      setShiftHorarioInicio('11:30');
      setShiftHorarioFim('15:00');
      setShiftAtivo(true);
      setShiftDiasSemana({
        domingo: true,
        segunda: true,
        terca: true,
        quarta: true,
        quinta: true,
        sexta: true,
        sabado: true,
      });
      setShiftProdutosIds([]);
    }
    setIsShiftModalOpen(true);
  };

  const handleSaveShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftNome.trim()) {
      alert('Por favor, informe o nome do turno.');
      return;
    }

    if (shiftTipo === 'especial' && shiftProdutosIds.length === 0) {
      if (!confirm('Atenção: Nenhum produto foi selecionado para este Turno Especial. Deseja salvar mesmo assim?')) {
        return;
      }
    }

    if (editingShift) {
      setTurnos((prev) =>
        prev.map((t) =>
          t.id === editingShift.id
            ? {
                ...t,
                nome: shiftNome,
                tipo: shiftTipo,
                horarioInicio: shiftHorarioInicio,
                horarioFim: shiftHorarioFim,
                ativo: shiftAtivo,
                diasSemana: shiftDiasSemana,
                produtosIds: shiftProdutosIds,
              }
            : t
        )
      );
    } else {
      const newShift: ShiftItem = {
        id: 'shift-' + Date.now(),
        nome: shiftNome,
        tipo: shiftTipo,
        horarioInicio: shiftHorarioInicio,
        horarioFim: shiftHorarioFim,
        ativo: shiftAtivo,
        diasSemana: shiftDiasSemana,
        produtosIds: shiftProdutosIds,
      };
      setTurnos((prev) => [...prev, newShift]);
    }

    setIsShiftModalOpen(false);
  };

  const handleDeleteShift = (id: string) => {
    if (turnos.length <= 1) {
      alert('Você precisa ter pelo menos um turno configurado.');
      return;
    }
    if (confirm('Deseja excluir este turno de trabalho?')) {
      setTurnos((prev) => prev.filter((t) => t.id !== id));
    }
  };

  const handleToggleShiftAtivo = (id: string) => {
    setTurnos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ativo: !t.ativo } : t))
    );
  };

  // Pausa Programada Handlers
  const handleOpenPauseModal = (pause?: ScheduledPause) => {
    if (pause) {
      setEditingPause(pause);
      setPauseTitulo(pause.titulo);
      setPauseTipo(pause.tipo);
      setPauseRecorrente(pause.recorrente);
      setPauseDiaSemana(pause.diaSemana || 'todos');
      setPauseDataEspecifica(pause.dataEspecifica || '');
      setPauseHorarioInicio(pause.horarioInicio || '15:00');
      setPauseHorarioFim(pause.horarioFim || '17:00');
      setPauseAtivo(pause.ativo);
    } else {
      setEditingPause(null);
      setPauseTitulo('');
      setPauseTipo('intervalo_horario');
      setPauseRecorrente(true);
      setPauseDiaSemana('todos');
      setPauseDataEspecifica('');
      setPauseHorarioInicio('15:00');
      setPauseHorarioFim('17:00');
      setPauseAtivo(true);
    }
    setIsPauseModalOpen(true);
  };

  const handleSavePause = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pauseTitulo.trim()) {
      alert('Por favor, informe um título ou motivo para a pausa.');
      return;
    }

    if (editingPause) {
      setPausasProgramadas((prev) =>
        prev.map((p) =>
          p.id === editingPause.id
            ? {
                ...p,
                titulo: pauseTitulo,
                tipo: pauseTipo,
                recorrente: pauseRecorrente,
                diaSemana: pauseDiaSemana,
                dataEspecifica: pauseDataEspecifica,
                horarioInicio: pauseHorarioInicio,
                horarioFim: pauseHorarioFim,
                ativo: pauseAtivo,
              }
            : p
        )
      );
    } else {
      const newPause: ScheduledPause = {
        id: 'pause-' + Date.now(),
        titulo: pauseTitulo,
        tipo: pauseTipo,
        recorrente: pauseRecorrente,
        diaSemana: pauseDiaSemana,
        dataEspecifica: pauseDataEspecifica,
        horarioInicio: pauseHorarioInicio,
        horarioFim: pauseHorarioFim,
        ativo: pauseAtivo,
      };
      setPausasProgramadas((prev) => [...prev, newPause]);
    }
    setIsPauseModalOpen(false);
  };

  const handleDeletePause = (id: string) => {
    if (confirm('Deseja excluir esta pausa programada?')) {
      setPausasProgramadas((prev) => prev.filter((p) => p.id !== id));
    }
  };

  const handleTogglePauseAtiva = (id: string) => {
    setPausasProgramadas((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ativo: !p.ativo } : p))
    );
  };

  // Accordion Collapse state (all collapsed by default)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    links_seguros: false,
    loja: false,
    marketing: false,
    entrega: false,
    caixa_cozinha: false,
    impressoras: false,
    turno: false,
    integracoes: false,
    banco_dados: false,
  });

  const toggleSection = (sectionKey: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey],
    }));
  };

  const expandAll = () => {
    setOpenSections({
      links_seguros: true,
      loja: true,
      marketing: true,
      entrega: true,
      caixa_cozinha: true,
      impressoras: true,
      turno: true,
      integracoes: true,
      banco_dados: true,
    });
  };

  const collapseAll = () => {
    setOpenSections({
      links_seguros: false,
      loja: false,
      marketing: false,
      entrega: false,
      caixa_cozinha: false,
      impressoras: false,
      turno: false,
      integracoes: false,
      banco_dados: false,
    });
  };

  const handleCopyOperationalLink = (moduleKey: OperationalModule, token: string) => {
    const url = getOperationalUrl(moduleKey, token);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(url);
    }
    setCopiedLinkKey(moduleKey);
    setTimeout(() => setCopiedLinkKey(null), 2500);
  };

  const handleRegenerateOperationalToken = (moduleKey: OperationalModule) => {
    const prefixMap: Record<OperationalModule, 'ttm' | 'kds' | 'pnl' | 'dlv' | 'ent'> = {
      totem: 'ttm',
      cozinha: 'kds',
      painel: 'pnl',
      delivery: 'dlv',
      entregador: 'ent',
    };
    const labelMap: Record<OperationalModule, string> = {
      totem: 'Totem de Autoatendimento',
      cozinha: 'Display da Cozinha (KDS)',
      painel: 'Painel de Chamada de Senhas',
      delivery: 'Cardápio Delivery para Clientes',
      entregador: 'Área do Entregador',
    };

    if (
      confirm(
        `Atenção: Ao regerar o token do ${labelMap[moduleKey]}, o link anterior deste terminal deixará de funcionar imediatamente para garantir a segurança. Deseja gerar uma nova chave complexa agora?`
      )
    ) {
      const newToken = generateSecureToken(prefixMap[moduleKey]);
      if (moduleKey === 'totem') setTotemToken(newToken);
      if (moduleKey === 'cozinha') setCozinhaToken(newToken);
      if (moduleKey === 'painel') setPainelToken(newToken);
      if (moduleKey === 'delivery') setDeliveryToken(newToken);

      const tokenKey = moduleKey === 'entregador' ? 'entregadoresToken' : `${moduleKey}Token`;
      updateSettings({
        [tokenKey]: newToken,
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2000);
    }
  };

  const handleOpenOperationalTab = (moduleKey: OperationalModule, token: string) => {
    const url = getOperationalUrl(moduleKey, token);
    if (typeof window !== 'undefined') {
      window.open(url, '_blank');
    }
  };

  const [savedSuccess, setSavedSuccess] = useState(false);

  // Sync settings when loaded or changed externally
  useEffect(() => {
    if (settings.logoUrl !== undefined) setLogoUrl(settings.logoUrl);
    if (settings.bannerUrl !== undefined) setBannerUrl(settings.bannerUrl);
    if (settings.nomeLoja !== undefined) setNomeLoja(settings.nomeLoja);
    if (settings.enderecoLoja !== undefined) setEnderecoLoja(settings.enderecoLoja);
    if (settings.telefoneLoja !== undefined) setTelefoneLoja(settings.telefoneLoja);
    if (settings.mercadoPagoToken !== undefined) setMercadoPagoToken(settings.mercadoPagoToken);
    if (settings.whatsappAtivo !== undefined) setWhatsappAtivo(settings.whatsappAtivo);
    if (settings.whatsappMsgNovoPedido !== undefined) setWhatsappMsgNovoPedido(settings.whatsappMsgNovoPedido);
    if (settings.whatsappMsgPreparo !== undefined) setWhatsappMsgPreparo(settings.whatsappMsgPreparo);
    if (settings.whatsappMsgSaiuEntrega !== undefined) setWhatsappMsgSaiuEntrega(settings.whatsappMsgSaiuEntrega);
    if (settings.whatsappMsgPronto !== undefined) setWhatsappMsgPronto(settings.whatsappMsgPronto);
    if (settings.whatsappMsgConcluido !== undefined) setWhatsappMsgConcluido(settings.whatsappMsgConcluido);
    if (settings.whatsappMsgCancelado !== undefined) setWhatsappMsgCancelado(settings.whatsappMsgCancelado);
    if (settings.whatsappTextoNovoPedido !== undefined) setWhatsappTextoNovoPedido(settings.whatsappTextoNovoPedido);
    if (settings.whatsappTextoPreparo !== undefined) setWhatsappTextoPreparo(settings.whatsappTextoPreparo);
    if (settings.whatsappTextoSaiuEntrega !== undefined) setWhatsappTextoSaiuEntrega(settings.whatsappTextoSaiuEntrega);
    if (settings.whatsappTextoPronto !== undefined) setWhatsappTextoPronto(settings.whatsappTextoPronto);
    if (settings.whatsappTextoConcluido !== undefined) setWhatsappTextoConcluido(settings.whatsappTextoConcluido);
    if (settings.whatsappTextoCancelado !== undefined) setWhatsappTextoCancelado(settings.whatsappTextoCancelado);
    if (settings.evolutionApiUrl !== undefined) setEvolutionApiUrl(settings.evolutionApiUrl);
    if (settings.evolutionApiKey !== undefined) setEvolutionApiKey(settings.evolutionApiKey);
    if (settings.evolutionInstance !== undefined) setEvolutionInstance(settings.evolutionInstance);

    if (settings.permitirPreparoAntesPagamento !== undefined) setPermitirPreparoAntesPagamento(settings.permitirPreparoAntesPagamento);
    if (settings.tempoPreparoMinutos !== undefined) setTempoPreparoMinutos(settings.tempoPreparoMinutos);
    if (settings.pedidoMinimo !== undefined) setPedidoMinimo(settings.pedidoMinimo);
    if (settings.caixaAceitaPix !== undefined) setCaixaAceitaPix(settings.caixaAceitaPix);
    if (settings.caixaAceitaDinheiro !== undefined) setCaixaAceitaDinheiro(settings.caixaAceitaDinheiro);
    if (settings.caixaAceitaCredito !== undefined) setCaixaAceitaCredito(settings.caixaAceitaCredito);
    if (settings.caixaAceitaDebito !== undefined) setCaixaAceitaDebito(settings.caixaAceitaDebito);

    if (settings.totemAceitaPix !== undefined) setTotemAceitaPix(settings.totemAceitaPix);
    if (settings.totemAceitaPagarNoCaixa !== undefined) setTotemAceitaPagarNoCaixa(settings.totemAceitaPagarNoCaixa);
    if (settings.totemTempoInatividadeMinutos !== undefined) setTotemTempoInatividadeMinutos(settings.totemTempoInatividadeMinutos);

    if (settings.totemToken !== undefined) setTotemToken(settings.totemToken);
    if (settings.cozinhaToken !== undefined) setCozinhaToken(settings.cozinhaToken);
    if (settings.painelToken !== undefined) setPainelToken(settings.painelToken);
    if (settings.deliveryToken !== undefined) setDeliveryToken(settings.deliveryToken);

    if (settings.deliveryAceitaPix !== undefined) setDeliveryAceitaPix(settings.deliveryAceitaPix);
    if (settings.deliveryAceitaPixTransferencia !== undefined) setDeliveryAceitaPixTransferencia(settings.deliveryAceitaPixTransferencia);
    if (settings.pixTransferenciaChave !== undefined) setPixTransferenciaChave(settings.pixTransferenciaChave);
    if (settings.pixTransferenciaNome !== undefined) setPixTransferenciaNome(settings.pixTransferenciaNome);
    if (settings.pixTransferenciaBanco !== undefined) setPixTransferenciaBanco(settings.pixTransferenciaBanco);
    if (settings.deliveryAceitaDinheiro !== undefined) setDeliveryAceitaDinheiro(settings.deliveryAceitaDinheiro);
    if (settings.deliveryAceitaCredito !== undefined) setDeliveryAceitaCredito(settings.deliveryAceitaCredito);
    if (settings.deliveryAceitaDebito !== undefined) setDeliveryAceitaDebito(settings.deliveryAceitaDebito);
    if (settings.deliveryAlertaFormaPagamentoItinerario !== undefined) setDeliveryAlertaFormaPagamentoItinerario(settings.deliveryAlertaFormaPagamentoItinerario);
    if (settings.deliveryModoRetiradaAtivo !== undefined) setDeliveryModoRetiradaAtivo(settings.deliveryModoRetiradaAtivo);
    if (settings.autoPreencherEndereco !== undefined) setAutoPreencherEndereco(settings.autoPreencherEndereco);
    if (settings.pdvAdicionarSemVariacaoUmClique !== undefined) setPdvAdicionarSemVariacaoUmClique(settings.pdvAdicionarSemVariacaoUmClique);
    if (settings.pdvBuscarClientePorNomeEmBranco !== undefined) setPdvBuscarClientePorNomeEmBranco(settings.pdvBuscarClientePorNomeEmBranco);
    if (settings.regraCalculoMeiaMeia !== undefined) setRegraCalculoMeiaMeia(settings.regraCalculoMeiaMeia);
    if (settings.deliveryTaxaFixa !== undefined) setDeliveryTaxaFixa(settings.deliveryTaxaFixa);
    if (settings.deliveryTempoEstimado !== undefined) setDeliveryTempoEstimado(settings.deliveryTempoEstimado);
    if (settings.deliveryAceitaAgendamento !== undefined) setDeliveryAceitaAgendamento(settings.deliveryAceitaAgendamento);
    if (settings.deliveryMinutosAposAberto !== undefined) setDeliveryMinutosAposAberto(settings.deliveryMinutosAposAberto);
    if (settings.deliveryMinutosAntesFechar !== undefined) setDeliveryMinutosAntesFechar(settings.deliveryMinutosAntesFechar);
    if (settings.deliveryTiers !== undefined && settings.deliveryTiers.length > 0) setDeliveryTiers(settings.deliveryTiers);

    if (settings.impressoras?.totem) {
      if (settings.impressoras.totem.modo !== undefined) setTotemModo(settings.impressoras.totem.modo);
      if (settings.impressoras.totem.impressora !== undefined) setTotemImpressora(settings.impressoras.totem.impressora);
    }
    if (settings.impressoras?.pedidos) {
      if (settings.impressoras.pedidos.modo !== undefined) setPedidosModo(settings.impressoras.pedidos.modo);
      if (settings.impressoras.pedidos.impressora !== undefined) setPedidosImpressora(settings.impressoras.pedidos.impressora);
      if (settings.impressoras.pedidos.imprimirAutoPdv !== undefined) setPedidosImprimirAutoPdv(settings.impressoras.pedidos.imprimirAutoPdv);
    }
    if (settings.impressoras?.cozinha) {
      if (settings.impressoras.cozinha.modo !== undefined) setCozinhaModo(settings.impressoras.cozinha.modo);
      if (settings.impressoras.cozinha.impressora !== undefined) setCozinhaImpressora(settings.impressoras.cozinha.impressora);
      if (settings.impressoras.cozinha.ocultarValores !== undefined) setCozinhaOcultarValores(settings.impressoras.cozinha.ocultarValores);
      if (settings.impressoras.cozinha.alertaSonoro !== undefined) setCozinhaAlertaSonoro(settings.impressoras.cozinha.alertaSonoro);
    }
    if (settings.tipoAlertaSonoro !== undefined) {
      setTipoAlertaSonoro(settings.tipoAlertaSonoro);
    }
    if (settings.destaquesModo !== undefined) {
      setDestaquesModo(settings.destaquesModo);
    }
    if (settings.destaquesQtdSelecionados !== undefined) {
      setDestaquesQtdSelecionados(settings.destaquesQtdSelecionados);
    }
    if (settings.destaquesQtdFallback !== undefined) {
      setDestaquesQtdFallback(settings.destaquesQtdFallback);
    }

    if (settings.turno) {
      if (settings.turno.ativo !== undefined) setTurnoAtivo(settings.turno.ativo);
      if (settings.turno.horarioInicio !== undefined) setHorarioInicio(settings.turno.horarioInicio);
      if (settings.turno.horarioFim !== undefined) setHorarioFim(settings.turno.horarioFim);
      if (settings.turno.diasSemana !== undefined) setDiasSemana(settings.turno.diasSemana);
      if (settings.turno.turnos !== undefined && settings.turno.turnos.length > 0) setTurnos(settings.turno.turnos);
      if (settings.turno.pausasProgramadas !== undefined) setPausasProgramadas(settings.turno.pausasProgramadas);
    }
  }, [settings]);

  const compressImage = (file: File, maxWidth: number, maxHeight: number, quality = 0.85): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        const img = new Image();
        img.onload = () => {
          let width = img.width;
          let height = img.height;

          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  };

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        alert('A imagem excede 10MB. Por favor, selecione uma imagem menor.');
        return;
      }
      try {
        const compressed = await compressImage(file, 350, 350, 0.85);
        setLogoUrl(compressed);
      } catch {
        const reader = new FileReader();
        reader.onloadend = () => setLogoUrl(reader.result as string);
        reader.readAsDataURL(file);
      }
    }
  };

  const handleBannerFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        alert('A imagem excede 10MB. Por favor, selecione uma imagem menor.');
        return;
      }
      try {
        const compressed = await compressImage(file, 1200, 450, 0.82);
        setBannerUrl(compressed);
      } catch {
        const reader = new FileReader();
        reader.onloadend = () => setBannerUrl(reader.result as string);
        reader.readAsDataURL(file);
      }
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      nomeLoja,
      enderecoLoja,
      telefoneLoja,
      logoUrl,
      bannerUrl,
      mercadoPagoToken,
      whatsappAtivo,
      whatsappMsgNovoPedido,
      whatsappMsgPreparo,
      whatsappMsgSaiuEntrega,
      whatsappMsgPronto,
      whatsappMsgConcluido,
      whatsappMsgCancelado,
      whatsappTextoNovoPedido,
      whatsappTextoPreparo,
      whatsappTextoSaiuEntrega,
      whatsappTextoPronto,
      whatsappTextoConcluido,
      whatsappTextoCancelado,
      evolutionApiUrl,
      evolutionApiKey,
      evolutionInstance,
      tempoPreparoMinutos: Number(tempoPreparoMinutos) || 30,
      pedidoMinimo: Math.max(0, Number(pedidoMinimo) || 0),
      permitirPreparoAntesPagamento,
      caixaAceitaPix,
      caixaAceitaDinheiro,
      caixaAceitaCredito,
      caixaAceitaDebito,
      totemAceitaPix,
      totemAceitaPagarNoCaixa,
      totemTempoInatividadeMinutos: Number(totemTempoInatividadeMinutos) || 4,
      totemToken,
      cozinhaToken,
      painelToken,
      deliveryToken,
      deliveryAceitaPix,
      deliveryAceitaPixTransferencia,
      pixTransferenciaChave: pixTransferenciaChave.trim(),
      pixTransferenciaNome: pixTransferenciaNome.trim(),
      pixTransferenciaBanco: pixTransferenciaBanco.trim(),
      deliveryAceitaDinheiro,
      deliveryAceitaCredito,
      deliveryAceitaDebito,
      deliveryAlertaFormaPagamentoItinerario,
      deliveryModoRetiradaAtivo,
      autoPreencherEndereco,
      pdvAdicionarSemVariacaoUmClique,
      pdvBuscarClientePorNomeEmBranco,
      regraCalculoMeiaMeia,
      deliveryTaxaFixa: Number(deliveryTaxaFixa) || 0,
      deliveryTempoEstimado,
      deliveryTiers,
      deliveryAceitaAgendamento,
      deliveryMinutosAposAberto: Number(deliveryMinutosAposAberto) || 0,
      deliveryMinutosAntesFechar: Number(deliveryMinutosAntesFechar) || 0,
      alertaSonoroCozinha: cozinhaAlertaSonoro,
      tipoAlertaSonoro,
      destaquesModo,
      destaquesQtdSelecionados: Math.max(0, Number(destaquesQtdSelecionados) || 0),
      destaquesQtdFallback: Math.max(0, Number(destaquesQtdFallback) || 0),
      imprimirAutoPdv: pedidosImprimirAutoPdv,
      impressoras: {
        totem: { modo: totemModo, impressora: totemImpressora },
        pedidos: {
          modo: pedidosModo,
          impressora: pedidosImpressora,
          imprimirAutoPdv: pedidosImprimirAutoPdv,
        },
        cozinha: {
          modo: cozinhaModo,
          impressora: cozinhaImpressora,
          ocultarValores: cozinhaOcultarValores,
          alertaSonoro: cozinhaAlertaSonoro,
        },
      },
      turno: {
        ativo: turnoAtivo,
        horarioInicio: turnos.find((t) => t.ativo)?.horarioInicio || horarioInicio,
        horarioFim: turnos.find((t) => t.ativo)?.horarioFim || horarioFim,
        diasSemana: turnos.find((t) => t.ativo)?.diasSemana || diasSemana,
        turnos,
        pausasProgramadas,
      },
      ifood: {
        ativo: ifoodAtivo,
        ambiente: ifoodAmbiente,
        clientId: ifoodClientId.trim(),
        clientSecret: ifoodClientSecret.trim(),
        merchantId: ifoodMerchantId.trim(),
        autoConfirmarPedidos: ifoodAutoConfirmar,
        statusConexao: ifoodStatusConexao,
        merchantNome: ifoodMerchantNome,
      },
    });

    if (enderecoLoja && enderecoLoja.trim()) {
      fetch('/api/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: enderecoLoja.trim() }),
      })
        .then((r) => r.json())
        .then((geo) => {
          if (geo && geo.success && typeof geo.lat === 'number' && typeof geo.lon === 'number') {
            updateSettings({
              lojaLat: geo.lat,
              lojaLon: geo.lon,
            });
          }
        })
        .catch(() => {});
    }

    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const nextSenhaFormatted = `#${String(settings.contadorSenha).padStart(3, '0')}`;

  return (
    <div className="p-8 space-y-6 max-w-5xl mx-auto pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-serif font-bold text-stone-900 tracking-tight">Configurações</h1>
          <p className="text-stone-500 text-xs font-medium mt-1">
            Ajustes gerais do sistema, pagamentos, impressoras e turnos
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-stone-100 p-1 rounded-lg border border-stone-200">
            <button
              type="button"
              onClick={expandAll}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:text-stone-900 hover:bg-white rounded-md transition-all flex items-center gap-1"
              title="Expandir todas as seções"
            >
              <Maximize2 size={13} />
              <span className="hidden md:inline">Expandir</span>
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:text-stone-900 hover:bg-white rounded-md transition-all flex items-center gap-1"
              title="Recolher todas as seções"
            >
              <Minimize2 size={13} />
              <span className="hidden md:inline">Recolher</span>
            </button>
          </div>

          <button
            onClick={handleSave}
            className="bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold text-xs px-5 py-2.5 rounded-lg transition-all shadow-2xs flex items-center gap-2 uppercase tracking-wider shrink-0"
          >
            {savedSuccess ? <Check size={16} /> : <Save size={16} />}
            {savedSuccess ? 'Salvo!' : 'Salvar Alterações'}
          </button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        {/* Section 0: Links Seguros de Acesso Direto (Sem Senha / Tokens Complexos) */}
        <div className="bg-white rounded-xl border border-stone-200/90 overflow-hidden shadow-2xs transition-all">
          <button
            type="button"
            onClick={() => toggleSection('links_seguros')}
            className="w-full text-left p-5 flex items-center justify-between hover:bg-[#FAF8F5] transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0 shadow-2xs">
                <ShieldCheck size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-serif font-bold text-stone-900">Links Seguros de Acesso Direto (Sem Senha)</h2>
                  <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md border border-emerald-300/60">
                    Tokens Complexos
                  </span>
                </div>
                <p className="text-xs text-stone-500">
                  Totem, Cozinha, Painel de Chamada e Cardápio Delivery protegidos contra ataques com tokens únicos
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md hidden sm:inline-block">
                4 Terminais Operacionais
              </span>
              <div className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-500 bg-white">
                {openSections.links_seguros ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </div>
            </div>
          </button>

          {openSections.links_seguros && (
            <div className="p-6 pt-2 border-t border-stone-100 space-y-6">
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200/80 flex items-start gap-3 text-xs text-stone-700 leading-relaxed">
                <Lock size={18} className="text-stone-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-stone-900 mb-1">
                    Como funciona o Acesso Seguro por Tokens Complexos:
                  </p>
                  <p className="text-stone-600">
                    Os terminais operacionais (Totem de autoatendimento, monitor da Cozinha, smart TV do Painel de Chamada e o Cardápio Delivery para clientes) <strong>não necessitam de usuário e senha</strong>. Eles utilizam links com <strong>tokens criptográficos longos e não-adivinháveis</strong>. Dessa forma, você pode fixar as telas em tablets, smart TVs ou enviar aos clientes no WhatsApp sem expor o sistema a ataques e sem operadores precisarem digitar senhas em locais públicos.
                  </p>
                </div>
              </div>

              {/* Grid of 4 Terminal Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Totem de Autoatendimento */}
                <div className="bg-[#FAF8F5] border border-stone-200 rounded-xl p-4 flex flex-col justify-between space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[#D94B2B]/10 text-[#D94B2B] flex items-center justify-center">
                        <Monitor size={17} />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-stone-900">Totem de Autoatendimento</h4>
                        <p className="text-[11px] text-stone-500">Para tablets e quiosques de atendimento na loja</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/70 border border-emerald-200 px-2 py-0.5 rounded">
                      Ativo
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase text-stone-500 tracking-wider">
                      Link Seguro do Totem
                    </label>
                    <div className="flex items-center gap-1.5 bg-white border border-stone-200 rounded-lg p-1.5 px-2.5">
                      <input
                        type="text"
                        readOnly
                        value={getOperationalUrl('totem', totemToken)}
                        className="w-full text-xs text-stone-600 bg-transparent outline-none select-all font-mono"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200/60">
                    <button
                      type="button"
                      onClick={() => handleRegenerateOperationalToken('totem')}
                      className="text-[11px] font-medium text-stone-500 hover:text-red-600 transition-colors flex items-center gap-1 cursor-pointer"
                      title="Invalidar link atual e gerar novo token"
                    >
                      <RefreshCw size={12} />
                      <span>Regerar Token</span>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyOperationalLink('totem', totemToken)}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-white hover:bg-stone-100 border border-stone-300 rounded-lg text-stone-700 transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                      >
                        {copiedLinkKey === 'totem' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                        <span>{copiedLinkKey === 'totem' ? 'Copiado!' : 'Copiar Link'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenOperationalTab('totem', totemToken)}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-[#D94B2B] hover:bg-[#b83b1e] text-white rounded-lg transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                      >
                        <ExternalLink size={13} />
                        <span>Abrir</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 2. Cozinha KDS */}
                <div className="bg-[#FAF8F5] border border-stone-200 rounded-xl p-4 flex flex-col justify-between space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                        <ChefHat size={17} />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-stone-900">Display da Cozinha (KDS)</h4>
                        <p className="text-[11px] text-stone-500">Para monitores ou smart TVs de preparo</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/70 border border-emerald-200 px-2 py-0.5 rounded">
                      Ativo
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase text-stone-500 tracking-wider">
                      Link Seguro da Cozinha
                    </label>
                    <div className="flex items-center gap-1.5 bg-white border border-stone-200 rounded-lg p-1.5 px-2.5">
                      <input
                        type="text"
                        readOnly
                        value={getOperationalUrl('cozinha', cozinhaToken)}
                        className="w-full text-xs text-stone-600 bg-transparent outline-none select-all font-mono"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200/60">
                    <button
                      type="button"
                      onClick={() => handleRegenerateOperationalToken('cozinha')}
                      className="text-[11px] font-medium text-stone-500 hover:text-red-600 transition-colors flex items-center gap-1 cursor-pointer"
                      title="Invalidar link atual e gerar novo token"
                    >
                      <RefreshCw size={12} />
                      <span>Regerar Token</span>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyOperationalLink('cozinha', cozinhaToken)}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-white hover:bg-stone-100 border border-stone-300 rounded-lg text-stone-700 transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                      >
                        {copiedLinkKey === 'cozinha' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                        <span>{copiedLinkKey === 'cozinha' ? 'Copiado!' : 'Copiar Link'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenOperationalTab('cozinha', cozinhaToken)}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                      >
                        <ExternalLink size={13} />
                        <span>Abrir</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 3. Painel de Chamada de Senhas */}
                <div className="bg-[#FAF8F5] border border-stone-200 rounded-xl p-4 flex flex-col justify-between space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
                        <Bell size={17} />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-stone-900">Painel de Chamada de Senhas</h4>
                        <p className="text-[11px] text-stone-500">Para TV do salão e retirada de pedidos</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/70 border border-emerald-200 px-2 py-0.5 rounded">
                      Ativo
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase text-stone-500 tracking-wider">
                      Link Seguro do Painel
                    </label>
                    <div className="flex items-center gap-1.5 bg-white border border-stone-200 rounded-lg p-1.5 px-2.5">
                      <input
                        type="text"
                        readOnly
                        value={getOperationalUrl('painel', painelToken)}
                        className="w-full text-xs text-stone-600 bg-transparent outline-none select-all font-mono"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200/60">
                    <button
                      type="button"
                      onClick={() => handleRegenerateOperationalToken('painel')}
                      className="text-[11px] font-medium text-stone-500 hover:text-red-600 transition-colors flex items-center gap-1 cursor-pointer"
                      title="Invalidar link atual e gerar novo token"
                    >
                      <RefreshCw size={12} />
                      <span>Regerar Token</span>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyOperationalLink('painel', painelToken)}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-white hover:bg-stone-100 border border-stone-300 rounded-lg text-stone-700 transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                      >
                        {copiedLinkKey === 'painel' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                        <span>{copiedLinkKey === 'painel' ? 'Copiado!' : 'Copiar Link'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenOperationalTab('painel', painelToken)}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                      >
                        <ExternalLink size={13} />
                        <span>Abrir</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 4. Cardápio Delivery para Clientes */}
                <div className="bg-[#FAF8F5] border border-stone-200 rounded-xl p-4 flex flex-col justify-between space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                        <Bike size={17} />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-stone-900">Cardápio Delivery para Clientes</h4>
                        <p className="text-[11px] text-stone-500">Para WhatsApp, Instagram, QR Codes e pedidos online</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/70 border border-emerald-200 px-2 py-0.5 rounded">
                      Ativo
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase text-stone-500 tracking-wider">
                      Link Seguro do Cardápio Delivery
                    </label>
                    <div className="flex items-center gap-1.5 bg-white border border-stone-200 rounded-lg p-1.5 px-2.5">
                      <input
                        type="text"
                        readOnly
                        value={getOperationalUrl('delivery', deliveryToken)}
                        className="w-full text-xs text-stone-600 bg-transparent outline-none select-all font-mono"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200/60">
                    <button
                      type="button"
                      onClick={() => handleRegenerateOperationalToken('delivery')}
                      className="text-[11px] font-medium text-stone-500 hover:text-red-600 transition-colors flex items-center gap-1 cursor-pointer"
                      title="Invalidar link atual e gerar novo token"
                    >
                      <RefreshCw size={12} />
                      <span>Regerar Token</span>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyOperationalLink('delivery', deliveryToken)}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-white hover:bg-stone-100 border border-stone-300 rounded-lg text-stone-700 transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                      >
                        {copiedLinkKey === 'delivery' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                        <span>{copiedLinkKey === 'delivery' ? 'Copiado!' : 'Copiar Link'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenOperationalTab('delivery', deliveryToken)}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                      >
                        <ExternalLink size={13} />
                        <span>Abrir</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Section 1: Dados da Loja */}
        <div className="bg-white rounded-xl border border-stone-200/90 overflow-hidden shadow-2xs transition-all">
          <button
            type="button"
            onClick={() => toggleSection('loja')}
            className="w-full text-left p-5 flex items-center justify-between hover:bg-[#FAF8F5] transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#FAF8F5] text-stone-800 border border-stone-200 flex items-center justify-center shrink-0 shadow-2xs">
                <Store size={19} />
              </div>
              <div>
                <h2 className="text-base font-serif font-bold text-stone-900">Dados da Loja</h2>
                <p className="text-xs text-stone-500">Informações básicas exibidas no totem e contador de senhas</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-stone-500 bg-stone-100 px-2.5 py-1 rounded-md hidden sm:inline-block">
                {nomeLoja || 'Sem nome'}
              </span>
              <div className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-500 bg-white">
                {openSections.loja ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </div>
            </div>
          </button>

          {openSections.loja && (
            <div className="p-6 pt-2 border-t border-stone-100 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                    Nome da Loja
                  </label>
                  <input
                    type="text"
                    value={nomeLoja}
                    onChange={(e) => setNomeLoja(e.target.value)}
                    placeholder="Ex: Hora do Lanche"
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 font-medium text-stone-900 text-sm focus:outline-hidden focus:border-[#D94B2B] bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                    Telefone / WhatsApp da Loja
                  </label>
                  <input
                    type="text"
                    value={telefoneLoja}
                    onChange={(e) => setTelefoneLoja(e.target.value)}
                    placeholder="Ex: (13) 99876-5432"
                    className="w-full px-3.5 py-2 rounded-lg border border-stone-300 font-medium text-stone-900 text-sm focus:outline-hidden focus:border-[#D94B2B] bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Endereço da Loja
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={enderecoLoja}
                    onChange={(e) => setEnderecoLoja(e.target.value)}
                    placeholder="Ex: Av. Ana Costa, 123 - Gonzaga, Santos - SP"
                    className="flex-1 px-3.5 py-2 rounded-lg border border-stone-300 font-medium text-stone-900 text-sm focus:outline-hidden focus:border-[#D94B2B] bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleSyncAddressWithMap}
                    disabled={isGeocodingStoreAddress || !enderecoLoja.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-all cursor-pointer shrink-0 shadow-xs"
                    title="Geocodificar este endereço e centralizar o mapa de Aros e Raios de Entrega"
                  >
                    {isGeocodingStoreAddress ? (
                      <Loader2 size={14} className="animate-spin text-amber-400" />
                    ) : (
                      <Compass size={14} className="text-amber-400" />
                    )}
                    <span>{isGeocodingStoreAddress ? 'Localizando...' : 'Sincronizar com Mapa'}</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-[11px]">
                  <p className="text-stone-500">
                    Define o centro geográfico real para o radar de <strong className="text-stone-700 font-semibold">Aros & Raios de Entrega</strong> e para o Cardápio Delivery.
                  </p>
                  {settings.lojaLat && settings.lojaLon && (
                    <div className="flex items-center gap-2">
                      <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md font-mono text-[10px] font-medium flex items-center gap-1">
                        <CheckCircle2 size={11} className="text-emerald-600" />
                        Radar: {settings.lojaLat.toFixed(4)}, {settings.lojaLon.toFixed(4)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('raios')}
                        className="text-blue-600 hover:text-blue-800 font-semibold underline underline-offset-2 transition-colors cursor-pointer"
                      >
                        Abrir Mapa de Aros
                      </button>
                    </div>
                  )}
                </div>
                {geocodeFeedback && (
                  <div
                    className={`mt-2 p-2.5 rounded-lg text-xs font-medium border flex items-center gap-2 ${
                      geocodeFeedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {geocodeFeedback.type === 'success' ? (
                      <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle size={14} className="text-red-600 shrink-0" />
                    )}
                    <span>{geocodeFeedback.message}</span>
                  </div>
                )}
              </div>

              {/* Logo da Loja Upload */}
              <div className="bg-[#FAF8F5] p-4 rounded-xl border border-stone-200/90 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                      <ImageIcon size={15} className="text-[#D94B2B]" />
                      Logo da Loja
                    </label>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Exibido no cabeçalho do Totem, Delivery e Comprovantes (Recomendado: Quadrado 200x200px)
                    </p>
                  </div>
                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoUrl('')}
                      className="text-red-600 hover:text-red-700 text-xs font-semibold flex items-center gap-1 bg-red-50 hover:bg-red-100 px-2.5 py-1 rounded-lg border border-red-200 transition-colors"
                    >
                      <Trash2 size={13} /> Remover Logo
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  {/* Logo Preview */}
                  <div className="relative shrink-0">
                    {logoUrl ? (
                      <div className="w-20 h-20 rounded-xl overflow-hidden border-2 border-stone-300 shadow-xs bg-white relative group">
                        <img src={logoUrl} alt="Logo da Loja" className="w-full h-full object-cover" />
                      </div>
                    ) : (
                      <div className="w-20 h-20 rounded-xl border-2 border-dashed border-stone-300 bg-stone-100 flex flex-col items-center justify-center text-stone-400">
                        <ImageIcon size={24} />
                        <span className="text-[10px] font-semibold mt-1">Sem Logo</span>
                      </div>
                    )}
                  </div>

                  {/* Upload Controls */}
                  <div className="space-y-2 flex-1 w-full">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 font-bold text-xs px-3.5 py-2 rounded-lg cursor-pointer transition-colors shadow-2xs flex items-center gap-1.5">
                        <Upload size={14} className="text-[#D94B2B]" />
                        <span>Upload do Computador</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-stone-400">
                        <LinkIcon size={13} />
                      </div>
                      <input
                        type="text"
                        placeholder="Ou cole a URL direta da imagem da logo..."
                        value={logoUrl}
                        onChange={(e) => setLogoUrl(e.target.value)}
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs text-stone-800 bg-white focus:outline-none focus:ring-1 focus:ring-[#D94B2B]"
                      />
                    </div>

                    {/* Modelos de exemplo */}
                    <div className="flex items-center gap-1.5 pt-1 overflow-x-auto scrollbar-none">
                      <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider shrink-0">Exemplos:</span>
                      {SAMPLE_LOGOS.map((sample, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setLogoUrl(sample.url)}
                          className="text-[10px] bg-white hover:bg-stone-100 text-stone-700 px-2 py-0.5 rounded border border-stone-200 transition-colors shrink-0"
                        >
                          {sample.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Banner do Cardápio Upload */}
              <div className="bg-[#FAF8F5] p-4 rounded-xl border border-stone-200/90 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-bold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles size={15} className="text-[#D94B2B]" />
                      Banner de Destaque dos Cardápios
                    </label>
                    <p className="text-[11px] text-stone-500 mt-0.5">
                      Imagem de capa exibida no topo do Cardápio Delivery e no Totem de Autoatendimento (Recomendado: 1200x350px)
                    </p>
                  </div>
                  {bannerUrl && (
                    <button
                      type="button"
                      onClick={() => setBannerUrl('')}
                      className="text-red-600 hover:text-red-700 text-xs font-semibold flex items-center gap-1 bg-red-50 hover:bg-red-100 px-2.5 py-1 rounded-lg border border-red-200 transition-colors"
                    >
                      <Trash2 size={13} /> Remover Banner
                    </button>
                  )}
                </div>

                {/* Banner Live Preview Simulation */}
                <div className="relative w-full h-32 sm:h-40 rounded-xl overflow-hidden border border-stone-300 shadow-2xs bg-stone-900 flex items-end p-4 text-white">
                  {bannerUrl ? (
                    <>
                      <img src={bannerUrl} alt="Banner do Cardápio" className="absolute inset-0 w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    </>
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-r from-amber-900 via-stone-900 to-amber-950 flex flex-col items-center justify-center text-amber-200/60 p-4 text-center">
                      <ImageIcon size={32} />
                      <span className="text-xs font-semibold mt-1">Nenhum banner personalizado (Será usado o padrão)</span>
                    </div>
                  )}

                  <div className="relative z-10 flex items-center gap-3">
                    {logoUrl ? (
                      <img src={logoUrl} alt="Logo" className="w-10 h-10 rounded-lg object-cover border border-white/80 shadow-md bg-white shrink-0" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-amber-500 text-stone-900 font-serif font-bold text-sm flex items-center justify-center shadow-md shrink-0">
                        {nomeLoja ? nomeLoja.slice(0, 2).toUpperCase() : 'HL'}
                      </div>
                    )}
                    <div>
                      <h4 className="font-serif font-bold text-sm sm:text-base text-white leading-tight drop-shadow-sm">
                        {nomeLoja || 'Sua Loja'}
                      </h4>
                      <p className="text-[10px] text-stone-200 font-medium drop-shadow-xs">
                        Preview no Cardápio Digital & Totem
                      </p>
                    </div>
                  </div>
                </div>

                {/* Banner Upload Controls */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 font-bold text-xs px-3.5 py-2 rounded-lg cursor-pointer transition-colors shadow-2xs flex items-center gap-1.5">
                      <Upload size={14} className="text-[#D94B2B]" />
                      <span>Upload de Banner do Computador</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleBannerFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-stone-400">
                      <LinkIcon size={13} />
                    </div>
                    <input
                      type="text"
                      placeholder="Ou cole a URL direta da imagem do banner..."
                      value={bannerUrl}
                      onChange={(e) => setBannerUrl(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-stone-300 text-xs text-stone-800 bg-white focus:outline-none focus:ring-1 focus:ring-[#D94B2B]"
                    />
                  </div>

                  {/* Modelos de exemplo do Banner */}
                  <div className="flex items-center gap-1.5 pt-1 overflow-x-auto scrollbar-none">
                    <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider shrink-0">Exemplos:</span>
                    {SAMPLE_BANNERS.map((sample, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setBannerUrl(sample.url)}
                        className="text-[10px] bg-white hover:bg-stone-100 text-stone-700 px-2 py-0.5 rounded border border-stone-200 transition-colors shrink-0"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                  Contador de Pedidos Atual
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    value={settings.contadorSenha}
                    readOnly
                    className="w-32 px-3.5 py-2 rounded-lg border border-stone-200 bg-[#FAF8F5] font-serif font-bold text-stone-900 text-base"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Tem certeza que deseja zerar o contador de pedidos para 1?')) {
                        resetTicketCounter();
                      }
                    }}
                    className="px-4 py-2 rounded-lg border border-stone-300 text-stone-700 font-semibold text-xs hover:bg-stone-100 transition-colors"
                  >
                    Zerar Contador
                  </button>
                </div>
                <p className="text-[11px] text-stone-400 mt-1">O próximo número de pedido será: {nextSenhaFormatted}</p>
              </div>
            </div>
          )}
        </div>

        {/* Section: Marketing & Vitrine de Destaques */}
        <div className="bg-white rounded-xl border border-stone-200/90 overflow-hidden shadow-2xs transition-all">
          <button
            type="button"
            onClick={() => toggleSection('marketing')}
            className="w-full text-left p-5 flex items-center justify-between hover:bg-[#FAF8F5] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center shrink-0 shadow-2xs">
                <Megaphone size={19} />
              </div>
              <div>
                <h2 className="text-base font-serif font-bold text-stone-900">Marketing & Vitrine de Destaques</h2>
                <p className="text-xs text-stone-500">
                  Controle como os produtos em destaque são exibidos no topo do Cardápio Digital (selecionados e fallback)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-rose-800 bg-rose-50 px-2.5 py-1 rounded-md hidden sm:inline-block border border-rose-200">
                {destaquesModo === 'somente_selecionados'
                  ? 'Somente Selecionados'
                  : destaquesModo === 'selecionados_com_fallback'
                    ? 'Selecionados + Fallback'
                    : 'Fallback Sozinho'}
              </span>
              <div className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-500 bg-white">
                {openSections.marketing ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </div>
            </div>
          </button>

          {openSections.marketing && (
            <div className="p-6 pt-4 border-t border-stone-100 space-y-5">
              {/* Info & Count Summary */}
              {(() => {
                const totalSelectedInCatalog = products.filter((p) => p.ativo && p.ativoDelivery !== false && p.destaque).length;
                const totalEligibleInCatalog = products.filter((p) => p.ativo && p.ativoDelivery !== false).length;
                return (
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs text-stone-700">
                      <Star size={16} className="text-amber-500 shrink-0" />
                      <span>
                        Você tem <strong>{totalSelectedInCatalog}</strong> {totalSelectedInCatalog === 1 ? 'produto marcado' : 'produtos marcados'} como <strong>Destaque</strong> no cardápio (de {totalEligibleInCatalog} ativos no Delivery).
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('products')}
                      className="text-xs font-bold text-stone-800 bg-white hover:bg-stone-100 border border-stone-300 px-3 py-1.5 rounded-lg transition-all shrink-0 cursor-pointer"
                    >
                      Gerenciar Produtos →
                    </button>
                  </div>
                );
              })()}

              {/* Mode Selector */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-stone-700 uppercase tracking-wider block">
                  Modo de Exibição dos Destaques
                </label>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Option 1: Somente Selecionados */}
                  <button
                    type="button"
                    onClick={() => setDestaquesModo('somente_selecionados')}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                      destaquesModo === 'somente_selecionados'
                        ? 'bg-rose-50/70 border-rose-500 ring-2 ring-rose-500/20 shadow-xs'
                        : 'bg-white border-stone-200 hover:border-stone-300 hover:bg-stone-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-stone-900">Somente Selecionados</span>
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          destaquesModo === 'somente_selecionados' ? 'border-rose-600 bg-rose-600' : 'border-stone-300'
                        }`}
                      >
                        {destaquesModo === 'somente_selecionados' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      Exibe exclusivamente os produtos marcados como <strong>Destaque</strong> no cadastro. Se nenhum estiver marcado, a seção fica oculta.
                    </p>
                  </button>

                  {/* Option 2: Selecionados + Fallback */}
                  <button
                    type="button"
                    onClick={() => setDestaquesModo('selecionados_com_fallback')}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                      destaquesModo === 'selecionados_com_fallback'
                        ? 'bg-rose-50/70 border-rose-500 ring-2 ring-rose-500/20 shadow-xs'
                        : 'bg-white border-stone-200 hover:border-stone-300 hover:bg-stone-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-stone-900">Selecionados + Fallback</span>
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          destaquesModo === 'selecionados_com_fallback' ? 'border-rose-600 bg-rose-600' : 'border-stone-300'
                        }`}
                      >
                        {destaquesModo === 'selecionados_com_fallback' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      Exibe os produtos marcados como <strong>Destaque</strong> e complementa com itens automáticos do cardápio (<strong>Fallback</strong>).
                    </p>
                  </button>

                  {/* Option 3: Fallback Sozinho */}
                  <button
                    type="button"
                    onClick={() => setDestaquesModo('fallback_sozinho')}
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                      destaquesModo === 'fallback_sozinho'
                        ? 'bg-rose-50/70 border-rose-500 ring-2 ring-rose-500/20 shadow-xs'
                        : 'bg-white border-stone-200 hover:border-stone-300 hover:bg-stone-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-stone-900">Fallback Sozinho</span>
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          destaquesModo === 'fallback_sozinho' ? 'border-rose-600 bg-rose-600' : 'border-stone-300'
                        }`}
                      >
                        {destaquesModo === 'fallback_sozinho' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      Preenche a vitrine de Destaques automaticamente com itens ativos do cardápio, sem depender de seleção manual nos produtos.
                    </p>
                  </button>
                </div>
              </div>

              {/* Quantity Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                {/* Quantidade de Selecionados */}
                <div
                  className={`p-4 rounded-xl border transition-all space-y-2 ${
                    destaquesModo === 'fallback_sozinho'
                      ? 'bg-stone-50/60 border-stone-200 opacity-55'
                      : 'bg-white border-stone-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
                      <Star size={14} className="text-amber-500" />
                      Qtd. de Produtos Selecionados
                    </label>
                    {destaquesModo === 'fallback_sozinho' && (
                      <span className="text-[10px] font-semibold text-stone-500 bg-stone-200/70 px-2 py-0.5 rounded">
                        Não usado neste modo
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={destaquesModo === 'fallback_sozinho'}
                      onClick={() => setDestaquesQtdSelecionados((prev) => Math.max(0, (Number(prev) || 0) - 1))}
                      className="w-9 h-9 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 disabled:opacity-50 font-bold text-stone-700 cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      disabled={destaquesModo === 'fallback_sozinho'}
                      value={destaquesQtdSelecionados}
                      onChange={(e) => setDestaquesQtdSelecionados(Math.max(0, Math.min(50, parseInt(e.target.value, 10) || 0)))}
                      className="w-24 text-center px-3 py-2 bg-white border border-stone-300 rounded-lg text-sm font-mono font-bold text-stone-900 disabled:bg-stone-100"
                    />
                    <button
                      type="button"
                      disabled={destaquesModo === 'fallback_sozinho'}
                      onClick={() => setDestaquesQtdSelecionados((prev) => Math.min(50, (Number(prev) || 0) + 1))}
                      className="w-9 h-9 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 disabled:opacity-50 font-bold text-stone-700 cursor-pointer"
                    >
                      +
                    </button>
                    <span className="text-xs text-stone-500 ml-1">itens</span>
                  </div>
                  <p className="text-[11px] text-stone-500">
                    Limite máximo de produtos marcados manualmente como <strong>Destaque</strong> exibidos na vitrine.
                  </p>
                </div>

                {/* Quantidade de Fallback */}
                <div
                  className={`p-4 rounded-xl border transition-all space-y-2 ${
                    destaquesModo === 'somente_selecionados'
                      ? 'bg-stone-50/60 border-stone-200 opacity-55'
                      : 'bg-white border-stone-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
                      <Sparkles size={14} className="text-rose-600" />
                      Qtd. de Produtos em Fallback
                    </label>
                    {destaquesModo === 'somente_selecionados' && (
                      <span className="text-[10px] font-semibold text-stone-500 bg-stone-200/70 px-2 py-0.5 rounded">
                        Não usado neste modo
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={destaquesModo === 'somente_selecionados'}
                      onClick={() => setDestaquesQtdFallback((prev) => Math.max(0, (Number(prev) || 0) - 1))}
                      className="w-9 h-9 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 disabled:opacity-50 font-bold text-stone-700 cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      disabled={destaquesModo === 'somente_selecionados'}
                      value={destaquesQtdFallback}
                      onChange={(e) => setDestaquesQtdFallback(Math.max(0, Math.min(50, parseInt(e.target.value, 10) || 0)))}
                      className="w-24 text-center px-3 py-2 bg-white border border-stone-300 rounded-lg text-sm font-mono font-bold text-stone-900 disabled:bg-stone-100"
                    />
                    <button
                      type="button"
                      disabled={destaquesModo === 'somente_selecionados'}
                      onClick={() => setDestaquesQtdFallback((prev) => Math.min(50, (Number(prev) || 0) + 1))}
                      className="w-9 h-9 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 disabled:opacity-50 font-bold text-stone-700 cursor-pointer"
                    >
                      +
                    </button>
                    <span className="text-xs text-stone-500 ml-1">itens</span>
                  </div>
                  <p className="text-[11px] text-stone-500">
                    Quantidade de produtos automáticos adicionados pelo sistema (no modo Fallback ou Selecionados + Fallback).
                  </p>
                </div>
              </div>

              {/* Live Result Preview */}
              {(() => {
                const eligible = products.filter((p) => p.ativo && p.ativoDelivery !== false);
                const selectedCount = eligible.filter((p) => Boolean(p.destaque)).length;
                const nonSelectedCount = eligible.length - selectedCount;
                const qSel = Math.max(0, Number(destaquesQtdSelecionados) || 0);
                const qFall = Math.max(0, Number(destaquesQtdFallback) || 0);

                let shownSelected = 0;
                let shownFallback = 0;
                if (destaquesModo === 'somente_selecionados') {
                  shownSelected = Math.min(selectedCount, qSel);
                } else if (destaquesModo === 'fallback_sozinho') {
                  shownFallback = Math.min(eligible.length, qFall);
                } else {
                  shownSelected = Math.min(selectedCount, qSel);
                  const remainingPool = nonSelectedCount + Math.max(0, selectedCount - shownSelected);
                  shownFallback = Math.min(remainingPool, qFall);
                }
                const totalShown = shownSelected + shownFallback;

                return (
                  <div className="p-3.5 rounded-xl bg-rose-50/50 border border-rose-200/80 text-xs text-stone-700 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-stone-900">Resultado atual no Cardápio Digital: </span>
                      {totalShown === 0 ? (
                        <span className="text-stone-600">
                          A vitrine de <strong>Destaques</strong> ficará oculta (0 produtos exibidos).
                        </span>
                      ) : (
                        <span>
                          Serão exibidos <strong>{totalShown}</strong> {totalShown === 1 ? 'produto' : 'produtos'}
                          {destaquesModo === 'selecionados_com_fallback' && (
                            <> ({shownSelected} selecionado(s) + {shownFallback} fallback)</>
                          )}
                          {destaquesModo === 'somente_selecionados' && <> selecionado(s) manualmente</>}
                          {destaquesModo === 'fallback_sozinho' && <> automático(s) via fallback</>}.
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* Section: Configurações de entrega */}
        <div className="bg-white rounded-xl border border-stone-200/90 overflow-hidden shadow-2xs transition-all">
          <button
            type="button"
            onClick={() => toggleSection('entrega')}
            className="w-full text-left p-5 flex items-center justify-between hover:bg-[#FAF8F5] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0 shadow-2xs">
                <Truck size={19} />
              </div>
              <div>
                <h2 className="text-base font-serif font-bold text-stone-900">Configurações de entrega</h2>
                <p className="text-xs text-stone-500">
                  Localização da loja no mapa, áreas de cobertura por raio, tempo estimado e taxa de frete
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-amber-900 bg-amber-100 px-2.5 py-1 rounded-md hidden sm:inline-block border border-amber-200">
                {deliveryTiers.length} Raios Configurados
              </span>
              <div className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-500 bg-white">
                {openSections.entrega ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </div>
            </div>
          </button>

          {openSections.entrega && (
            <div className="p-6 pt-2 border-t border-stone-100 space-y-6">
              {/* Map & Config Button Container */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Store Address info & Config button */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200/90 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                        <MapPin size={15} className="text-[#D94B2B]" />
                        Endereço Central da Loja
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200">
                        Ponto Zero
                      </span>
                    </div>

                    <p className="text-stone-900 font-bold text-sm leading-snug">
                      {enderecoLoja || 'Av. Ana Costa, 123 - Gonzaga, Santos - SP'}
                    </p>

                    <p className="text-[11px] text-stone-500 leading-relaxed">
                      O mapa ao lado centraliza automaticamente o endereço da loja. Clique no botão abaixo para ajustar a tabela de Raio (km), Tempo Estimado (min) e Taxa (R$).
                    </p>

                    <div className="pt-2 flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('raios')}
                        className="w-full py-2.5 px-4 bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                      >
                        <Compass size={15} className="text-amber-400" />
                        <span>Abrir Mapa de Aros & Raios (Perspectiva de Vidro)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsDeliveryConfigModalOpen(true)}
                        className="w-full py-2 px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                      >
                        <Sliders size={15} />
                        <span>Configurar Tabela de Faixas ({deliveryTiers.length} faixas)</span>
                      </button>
                    </div>
                  </div>

                  {/* Summary Stats */}
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/80">
                      <span className="block text-[10px] font-bold text-stone-500 uppercase">Raio Mínimo</span>
                      <span className="font-extrabold text-amber-900 text-sm">
                        {deliveryTiers[0]?.distanciaKm ?? 0.5} km
                      </span>
                    </div>
                    <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/80">
                      <span className="block text-[10px] font-bold text-stone-500 uppercase">Raio Máximo</span>
                      <span className="font-extrabold text-amber-900 text-sm">
                        {deliveryTiers[deliveryTiers.length - 1]?.distanciaKm ?? 15} km
                      </span>
                    </div>
                    <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/80">
                      <span className="block text-[10px] font-bold text-stone-500 uppercase">Taxa Inicial</span>
                      <span className="font-extrabold text-amber-900 text-sm">
                        R$ {(deliveryTiers[0]?.taxa ?? 3.99).toFixed(2).replace('.', ',')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Map Display */}
                <div className="lg:col-span-7 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-stone-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Compass size={15} className="text-amber-700" />
                      Mapa Centralizado na Loja
                    </label>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        enderecoLoja || 'Av. Ana Costa, 123, Santos - SP'
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-amber-800 hover:text-amber-900 flex items-center gap-1 hover:underline"
                    >
                      <Navigation size={12} />
                      <span>Abrir no Google Maps</span>
                    </a>
                  </div>

                  <div className="relative w-full h-64 sm:h-72 rounded-2xl overflow-hidden border border-stone-300 shadow-2xs bg-stone-100">
                    <iframe
                      title="Mapa do Endereço da Loja"
                      width="100%"
                      height="100%"
                      style={{ border: 0 }}
                      loading="lazy"
                      allowFullScreen
                      src={`https://maps.google.com/maps?q=${encodeURIComponent(
                        enderecoLoja || 'Av. Ana Costa, 123, Santos - SP'
                      )}&t=&z=15&ie=UTF8&iwloc=&output=embed`}
                    />
                    <div className="absolute top-3 left-3 bg-stone-900/90 text-white px-3 py-1.5 rounded-xl text-[11px] font-bold shadow-md backdrop-blur-xs flex items-center gap-1.5 border border-amber-500/30">
                      <MapPin size={13} className="text-amber-400" />
                      <span>Loja Centralizada</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Tiers List Preview */}
              <div className="space-y-3 pt-3 border-t border-stone-100">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Truck size={14} className="text-amber-700" />
                      Tabela de Raio, Tempo e Taxa ({deliveryTiers.length} faixas)
                    </h3>
                    <p className="text-[11px] text-stone-500">Valores cobrados com base na distância de entrega em relação à loja</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsDeliveryConfigModalOpen(true)}
                    className="px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Settings2 size={14} />
                    <span>Configurar Tabela</span>
                  </button>
                </div>

                {/* Table Preview */}
                <div className="max-h-56 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50/50 scrollbar-thin">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-100 text-stone-700 font-bold uppercase text-[10px] tracking-wider sticky top-0 z-10 border-b border-stone-200">
                      <tr>
                        <th className="px-4 py-2.5">Raio de Cobertura</th>
                        <th className="px-4 py-2.5">Tempo Estimado</th>
                        <th className="px-4 py-2.5 text-right">Taxa de Frete</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200/70 text-stone-800 font-medium">
                      {deliveryTiers.map((tier, idx) => (
                        <tr key={idx} className="hover:bg-amber-50/50 transition-colors">
                          <td className="px-4 py-2 font-bold text-stone-900">{tier.distanciaKm} km</td>
                          <td className="px-4 py-2">{tier.tempoMin} min</td>
                          <td className="px-4 py-2 text-right font-extrabold text-amber-900">
                            R$ {tier.taxa.toFixed(2).replace('.', ',')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Section 2: Fluxo do Caixa & Preparo na Cozinha */}
        <div className="bg-white rounded-xl border border-stone-200/90 overflow-hidden shadow-2xs transition-all">
          <button
            type="button"
            onClick={() => toggleSection('caixa_cozinha')}
            className="w-full text-left p-5 flex items-center justify-between hover:bg-[#FAF8F5] transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#FAF8F5] text-stone-800 border border-stone-200 flex items-center justify-center shrink-0 shadow-2xs">
                <ChefHat size={19} />
              </div>
              <div>
                <h2 className="text-base font-serif font-bold text-stone-900">Fluxo do Caixa & Preparo na Cozinha</h2>
                <p className="text-xs text-stone-500">
                  Configure pedido mínimo, agilização de preparo e formas de pagamento no Caixa e Totem
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-amber-800 bg-amber-100/80 border border-amber-200 px-2.5 py-1 rounded-md hidden md:inline-block">
                {pedidoMinimo > 0 ? `Pedido Mínimo: R$ ${Number(pedidoMinimo).toFixed(2).replace('.', ',')}` : 'Sem Pedido Mínimo'}
              </span>
              <span className="text-[11px] font-semibold text-stone-500 bg-stone-100 px-2.5 py-1 rounded-md hidden sm:inline-block">
                {permitirPreparoAntesPagamento ? 'Preparo Imediato ON' : 'Preparo Pós-Pagamento'}
              </span>
              <div className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-500 bg-white">
                {openSections.caixa_cozinha ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </div>
            </div>
          </button>

          {openSections.caixa_cozinha && (
            <div className="p-6 pt-2 border-t border-stone-100 space-y-5">
              {/* Toggle: Permitir preparo antes do pagamento */}
              <div className="flex items-center justify-between p-4 bg-[#FAF8F5] rounded-xl border border-stone-200/80">
                <div className="space-y-0.5 pr-4">
                  <span className="block text-xs font-serif font-bold text-stone-900">
                    Permitir preparo na cozinha antes do pagamento (Pagar no Caixa)
                  </span>
                  <span className="block text-[11px] text-stone-500 leading-relaxed">
                    Quando ativado, os pedidos que optam por "Pagar no Caixa" são enviados imediatamente para a tela da cozinha para agilizar a preparação. O pagamento é realizado ao retirar o pedido no caixa.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={permitirPreparoAntesPagamento}
                    onChange={(e) => setPermitirPreparoAntesPagamento(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-stone-900"></div>
                </label>
              </div>

              {/* Tempo Padrão de Preparo */}
              <div className="p-4 bg-amber-50/70 rounded-xl border border-amber-200/90 space-y-2">
                <label className="block text-xs font-serif font-bold text-stone-900 flex items-center gap-2">
                  <Clock size={16} className="text-amber-700" />
                  <span>Tempo Padrão de Preparo (minutos)</span>
                </label>
                <p className="text-[11px] text-stone-600 leading-relaxed">
                  Tempo estimado para o preparo dos pedidos. Usado para calcular o <strong>mostrador de atraso</strong> em pedidos em andamento e para mover <strong>pedidos agendados para a aba Novos Pedidos</strong> no momento exato do preparo.
                </p>
                <div className="flex items-center gap-3 pt-1">
                  <input
                    type="number"
                    min="5"
                    max="180"
                    step="5"
                    value={tempoPreparoMinutos}
                    onChange={(e) => setTempoPreparoMinutos(parseInt(e.target.value) || 30)}
                    className="w-32 px-3 py-1.5 rounded-lg border border-amber-300 font-bold text-stone-900 text-sm focus:outline-none focus:border-amber-600 bg-white"
                  />
                  <span className="text-xs font-bold text-stone-700">minutos</span>
                </div>
              </div>

              {/* Pedido Mínimo */}
              <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200/90 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="block text-xs font-serif font-bold text-stone-900 flex items-center gap-2">
                    <ShoppingBag size={16} className="text-emerald-700" />
                    <span>Pedido Mínimo (R$)</span>
                  </label>
                  <span className="text-[10px] font-bold text-emerald-900 bg-emerald-200/80 px-2 py-0.5 rounded border border-emerald-300">
                    Visível no Cardápio Delivery (Ao lado de Sobre a Loja & Endereço)
                  </span>
                </div>
                <p className="text-[11px] text-stone-600 leading-relaxed">
                  Defina o valor mínimo para realização de pedidos no <strong>Cardápio Delivery</strong>. Esta informação será exibida em destaque no topo do cardápio ao lado do botão <strong>"Sobre a Loja & Endereço"</strong> (informe <strong>0</strong> caso não haja valor mínimo).
                </p>
                <div className="flex items-center gap-3 pt-1 flex-wrap">
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-xs font-bold text-stone-500">R$</span>
                    <input
                      type="number"
                      min="0"
                      step="0.50"
                      value={pedidoMinimo}
                      onChange={(e) => setPedidoMinimo(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="w-36 pl-9 pr-3 py-1.5 rounded-lg border border-emerald-300 font-bold text-stone-900 text-sm focus:outline-none focus:border-emerald-600 bg-white"
                    />
                  </div>
                  <span className="text-xs font-bold text-emerald-800 bg-white px-3 py-1.5 rounded-lg border border-emerald-200 shadow-2xs">
                    {pedidoMinimo > 0
                      ? `Exibição no Delivery: Pedido Mínimo R$ ${Number(pedidoMinimo).toFixed(2).replace('.', ',')}`
                      : 'Exibição no Delivery: Sem Pedido Mínimo'}
                  </span>
                </div>
              </div>

              {/* Regra de Cobrança Pizza Meio a Meio */}
              <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200/90 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-serif font-bold text-stone-900 flex items-center gap-2">
                    <span className="text-base">🍕</span>
                    <span>Regra de Cálculo de Pizza Meio a Meio (2 Sabores)</span>
                  </label>
                  <span className="text-[10px] font-bold text-amber-900 bg-amber-200/80 px-2 py-0.5 rounded border border-amber-300">
                    Totem / Delivery / PDV
                  </span>
                </div>
                <p className="text-[11px] text-stone-600 leading-relaxed">
                  Defina como o sistema deve precificar automaticamente uma pizza com 2 sabores diferentes no Delivery, Totem e PDV:
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <label
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                      regraCalculoMeiaMeia === 'maior_valor'
                        ? 'bg-white border-amber-600 ring-2 ring-amber-500/20 shadow-xs'
                        : 'bg-white/70 border-stone-200 hover:bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="regraCalculoMeiaMeia"
                      value="maior_valor"
                      checked={regraCalculoMeiaMeia === 'maior_valor'}
                      onChange={() => setRegraCalculoMeiaMeia('maior_valor')}
                      className="mt-0.5 text-amber-700 focus:ring-amber-700"
                    />
                    <div>
                      <span className="block text-xs font-bold text-stone-900">Cobrar pelo sabor de MAIOR VALOR</span>
                      <span className="block text-[11px] text-stone-500 mt-0.5">
                        Ex: Calabresa (R$ 40) + Camarão (R$ 60) = <strong>R$ 60,00</strong> (Padrão mais usado por pizzarias)
                      </span>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                      regraCalculoMeiaMeia === 'media'
                        ? 'bg-white border-amber-600 ring-2 ring-amber-500/20 shadow-xs'
                        : 'bg-white/70 border-stone-200 hover:bg-white'
                    }`}
                  >
                    <input
                      type="radio"
                      name="regraCalculoMeiaMeia"
                      value="media"
                      checked={regraCalculoMeiaMeia === 'media'}
                      onChange={() => setRegraCalculoMeiaMeia('media')}
                      className="mt-0.5 text-amber-700 focus:ring-amber-700"
                    />
                    <div>
                      <span className="block text-xs font-bold text-stone-900">Cobrar pela MÉDIA dos 2 valores</span>
                      <span className="block text-[11px] text-stone-500 mt-0.5">
                        Ex: Calabresa (R$ 40) + Camarão (R$ 60) = (40 + 60) / 2 = <strong>R$ 50,00</strong>
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Formas de pagamento aceitas no Caixa */}
              <div className="space-y-2 pt-2">
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                  Formas de Pagamento Aceitas no Caixa
                </label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <label className="flex items-center gap-2.5 p-3 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                    <input
                      type="checkbox"
                      checked={caixaAceitaDinheiro}
                      onChange={(e) => setCaixaAceitaDinheiro(e.target.checked)}
                      className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                      <Banknote size={15} className="text-emerald-700" /> Dinheiro
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                    <input
                      type="checkbox"
                      checked={caixaAceitaPix}
                      onChange={(e) => setCaixaAceitaPix(e.target.checked)}
                      className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                      <QrCode size={15} className="text-emerald-700" /> PIX (Caixa)
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                    <input
                      type="checkbox"
                      checked={caixaAceitaCredito}
                      onChange={(e) => setCaixaAceitaCredito(e.target.checked)}
                      className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                      <CreditCard size={15} className="text-blue-700" /> C. Crédito
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                    <input
                      type="checkbox"
                      checked={caixaAceitaDebito}
                      onChange={(e) => setCaixaAceitaDebito(e.target.checked)}
                      className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                      <CreditCard size={15} className="text-purple-700" /> C. Débito
                    </div>
                  </label>
                </div>
              </div>

              {/* Formas de Pagamento Aceitas no Totem */}
              <div className="space-y-2 pt-4 border-t border-stone-200/80">
                <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                  Formas de Pagamento Aceitas no Totem
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="flex items-center gap-2.5 p-3 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                    <input
                      type="checkbox"
                      checked={totemAceitaPix}
                      onChange={(e) => setTotemAceitaPix(e.target.checked)}
                      className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                      <QrCode size={15} className="text-emerald-700" /> PIX
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                    <input
                      type="checkbox"
                      checked={totemAceitaPagarNoCaixa}
                      onChange={(e) => setTotemAceitaPagarNoCaixa(e.target.checked)}
                      className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                      <Printer size={15} className="text-amber-700" /> Pagar no caixa
                    </div>
                  </label>
                </div>
              </div>

              {/* Tempo de Inatividade e Tela de Descanso do Totem */}
              <div className="space-y-2 pt-4 border-t border-stone-200/80">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                    Tempo de Inatividade do Totem (Tela de Descanso)
                  </label>
                  <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    Auto-reset do Carrinho
                  </span>
                </div>
                <div className="flex items-center gap-3 bg-white p-3.5 rounded-lg border border-stone-200">
                  <Clock size={18} className="text-amber-700 shrink-0" />
                  <div className="flex-1">
                    <span className="block text-xs font-semibold text-stone-800">
                      Minutos sem interação para entrar na tela de descanso
                    </span>
                    <span className="block text-[11px] text-stone-500">
                      Após este tempo sem mexer, a tela alterna para o modo descanso com a Logo e o aviso &quot;Toque na tela para fazer pedido&quot;, zerando o carrinho.
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={totemTempoInatividadeMinutos}
                      onChange={(e) => setTotemTempoInatividadeMinutos(Math.max(1, Number(e.target.value) || 1))}
                      className="w-16 px-2.5 py-1.5 rounded-md border border-stone-300 text-sm font-bold text-stone-900 text-center focus:ring-stone-900 focus:border-stone-900"
                    />
                    <span className="text-xs font-medium text-stone-600">min</span>
                  </div>
                </div>
              </div>

              {/* Formas de Pagamento Aceitas no Delivery */}
              <div className="space-y-2 pt-4 border-t border-stone-200/80">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                    Formas de Pagamento Aceitas no Delivery
                  </label>
                  <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    Cardápio Delivery
                  </span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <label className="flex items-center gap-2.5 p-3 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                    <input
                      type="checkbox"
                      checked={deliveryAceitaPix}
                      onChange={(e) => setDeliveryAceitaPix(e.target.checked)}
                      className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                      <QrCode size={15} className="text-emerald-700" /> PIX Online
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-lg border border-emerald-300 bg-emerald-50/40 cursor-pointer hover:bg-emerald-50 transition-colors">
                    <input
                      type="checkbox"
                      checked={deliveryAceitaPixTransferencia}
                      onChange={(e) => setDeliveryAceitaPixTransferencia(e.target.checked)}
                      className="rounded border-emerald-400 text-emerald-800 focus:ring-emerald-700"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                      <Building2 size={15} className="text-emerald-700" /> PIX Transferência
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                    <input
                      type="checkbox"
                      checked={deliveryAceitaDinheiro}
                      onChange={(e) => setDeliveryAceitaDinheiro(e.target.checked)}
                      className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                      <Banknote size={15} className="text-emerald-700" /> Dinheiro na Entrega
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                    <input
                      type="checkbox"
                      checked={deliveryAceitaCredito}
                      onChange={(e) => setDeliveryAceitaCredito(e.target.checked)}
                      className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                      <CreditCard size={15} className="text-blue-700" /> C. Crédito na Entrega
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                    <input
                      type="checkbox"
                      checked={deliveryAceitaDebito}
                      onChange={(e) => setDeliveryAceitaDebito(e.target.checked)}
                      className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                    />
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800">
                      <CreditCard size={15} className="text-purple-700" /> C. Débito na Entrega
                    </div>
                  </label>
                </div>

                {/* Bloco de Configuração do Pagamento PIX Transferência */}
                {deliveryAceitaPixTransferencia && (
                  <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-3 mt-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shadow-xs">
                          <Building2 size={16} />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
                            Dados Cadastrais para "Pagamento PIX Transferência"
                          </h4>
                          <p className="text-[11px] text-emerald-800">
                            Cadastre a <strong>chave, nome e banco</strong>. O cliente verá esses dados na finalização do pedido, na tela de "Pedido Concluído!" e no "Acompanhamento em Tempo Real". O operador marca como pago manualmente no sistema.
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300 whitespace-nowrap">
                        Aprovação Manual
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                          Chave PIX *
                        </label>
                        <input
                          type="text"
                          value={pixTransferenciaChave}
                          onChange={(e) => setPixTransferenciaChave(e.target.value)}
                          placeholder="Ex: 11999998888, CNPJ, e-mail ou aleatória"
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs font-medium text-stone-900 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-hidden"
                        />
                        <p className="text-[10px] text-stone-500 mt-1">
                          Chave para cópia direta pelo cliente com 1 clique.
                        </p>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                          Nome do Favorecido / Titular *
                        </label>
                        <input
                          type="text"
                          value={pixTransferenciaNome}
                          onChange={(e) => setPixTransferenciaNome(e.target.value)}
                          placeholder="Ex: Pizzaria Bella Italia Ltda"
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs font-medium text-stone-900 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-hidden"
                        />
                        <p className="text-[10px] text-stone-500 mt-1">
                          Nome completo ou razão social da conta recebedora.
                        </p>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-stone-700 uppercase tracking-wider mb-1">
                          Banco / Instituição *
                        </label>
                        <input
                          type="text"
                          value={pixTransferenciaBanco}
                          onChange={(e) => setPixTransferenciaBanco(e.target.value)}
                          placeholder="Ex: Nubank, Banco do Brasil, Inter, Itaú..."
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs font-medium text-stone-900 bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-hidden"
                        />
                        <p className="text-[10px] text-stone-500 mt-1">
                          Nome da instituição financeira onde a chave está registrada.
                        </p>
                      </div>
                    </div>

                    <div className="p-3 bg-white border border-emerald-200/90 rounded-lg text-xs space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-900 block">
                        👁️ Prévia para os clientes (Pedido Concluído e Rastreamento):
                      </span>
                      <div className="flex flex-wrap items-center gap-3 text-stone-700 text-[11px]">
                        <span><strong>Chave PIX:</strong> <code className="bg-stone-100 px-1.5 py-0.5 rounded text-stone-900 font-mono font-bold">{pixTransferenciaChave || 'Não informada'}</code></span>
                        <span>•</span>
                        <span><strong>Favorecido:</strong> {pixTransferenciaNome || 'Não informado'}</span>
                        <span>•</span>
                        <span><strong>Banco:</strong> {pixTransferenciaBanco || 'Não informado'}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Alerta de Forma de Pagamento no Itinerário (Maquininha 1x por itinerário / Troco em todos) */}
                <div className="pt-2">
                  <div className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-stone-200/90 bg-[#FAF8F5] hover:bg-stone-100/70 transition-colors">
                    <div className="space-y-1 pr-2">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-blue-100 text-blue-800 rounded-lg flex items-center justify-center">
                          <CreditCard size={15} />
                        </div>
                        <span className="text-xs font-bold text-stone-900">
                          Ligar Alerta de Forma de Pagamento no Itinerário
                        </span>
                        <span className="text-[10px] text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          Portal do Entregador
                        </span>
                      </div>
                      <p className="text-xs text-stone-600 leading-relaxed">
                        Alerta o entregador para <strong>não esquecer a maquininha de cartão</strong> caso o pedido não esteja pago (avisa <strong>uma vez por itinerário</strong>) e alerta para <strong>levar troco</strong> em <strong>todos os pedidos com troco</strong>, com ícone e mensagem destacada.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
                      <input
                        type="checkbox"
                        checked={deliveryAlertaFormaPagamentoItinerario}
                        onChange={(e) => setDeliveryAlertaFormaPagamentoItinerario(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-stone-900"></div>
                    </label>
                  </div>
                </div>
              </div>

              {/* Opções de Retirada na Loja & Taxa no Delivery */}
              <div className="space-y-4 pt-4 border-t border-stone-200/80 bg-amber-50/40 p-4 rounded-xl border border-amber-200/60">
                <h3 className="text-xs font-bold text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                  Opções do Cardápio Delivery & Retirada
                </h3>

                <div className="flex items-center justify-between p-3 bg-white rounded-lg border border-stone-200/90">
                  <div className="space-y-0.5 pr-4">
                    <span className="block text-xs font-bold text-stone-900">
                      Ativar Modo Retirada na Loja (Takeaway / Balcão)
                    </span>
                    <span className="block text-[11px] text-stone-500 leading-relaxed">
                      Permite que o cliente opte por receber em casa (com frete) ou retirar na loja sem custo adicional ao fazer o pedido no Cardápio Delivery.
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={deliveryModoRetiradaAtivo}
                      onChange={(e) => setDeliveryModoRetiradaAtivo(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                  </label>
                </div>

                <div className="flex items-center justify-between p-3 bg-white rounded-lg border border-stone-200/90">
                  <div className="space-y-0.5 pr-4">
                    <span className="block text-xs font-bold text-stone-900">
                      Preenchimento Automático de Endereço por WhatsApp
                    </span>
                    <span className="block text-[11px] text-stone-500 leading-relaxed">
                      Detecta o histórico de pedidos pelo número de WhatsApp (quando totalmente preenchido com DDD + 8 ou 9 dígitos) e preenche automaticamente o nome, rua, número, bairro e cidade do cliente.
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={autoPreencherEndereco}
                      onChange={(e) => setAutoPreencherEndereco(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                  </label>
                </div>

                <div className="flex items-center justify-between p-3 bg-white rounded-lg border border-stone-200/90">
                  <div className="space-y-0.5 pr-4">
                    <span className="block text-xs font-bold text-stone-900">
                      Adicionar Produtos Sem Variação com 1 Clique no PDV
                    </span>
                    <span className="block text-[11px] text-stone-500 leading-relaxed">
                      Por padrão (desabilitado), ao clicar em um produto no cardápio do PDV abre a tela de detalhes/opções do produto (card) mesmo sem variação. Quando habilitado, produtos sem variação são adicionados diretamente aos itens do pedido com 1 clique.
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={pdvAdicionarSemVariacaoUmClique}
                      onChange={(e) => setPdvAdicionarSemVariacaoUmClique(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                  </label>
                </div>

                <div className="flex items-center justify-between p-3 bg-white rounded-lg border border-stone-200/90">
                  <div className="space-y-0.5 pr-4">
                    <span className="block text-xs font-bold text-stone-900">
                      Permitir Busca de Cliente por Nome no PDV (se Telefone estiver em branco)
                    </span>
                    <span className="block text-[11px] text-stone-500 leading-relaxed">
                      Quando ativado, ao clicar na lupa no PDV com o telefone em branco, o sistema pesquisará o histórico de clientes pelo nome informado.
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={pdvBuscarClientePorNomeEmBranco}
                      onChange={(e) => setPdvBuscarClientePorNomeEmBranco(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                  </label>
                </div>

                {/* Aceita Pedidos Agendados no Delivery */}
                <div className="p-3 bg-white rounded-lg border border-stone-200/90 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5 pr-4">
                      <span className="block text-xs font-bold text-stone-900 flex items-center gap-1.5">
                        📅 Aceitar Pedidos Agendados no Delivery
                      </span>
                      <span className="block text-[11px] text-stone-500 leading-relaxed">
                        Permite que clientes façam agendamento de pedidos. Se a loja estiver fechada, o cliente poderá navegar no cardápio e agendar o pedido para quando a loja abrir.
                      </span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={deliveryAceitaAgendamento}
                        onChange={(e) => setDeliveryAceitaAgendamento(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                    </label>
                  </div>

                  {deliveryAceitaAgendamento && (
                    <div className="pt-2 border-t border-stone-100 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-amber-50/50 p-3 rounded-lg border border-amber-200/60">
                      <div>
                        <label className="block text-[11px] font-bold text-stone-800 mb-1">
                          Minutos após o início do turno para agendamentos
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="5"
                          value={deliveryMinutosAposAberto}
                          onChange={(e) => setDeliveryMinutosAposAberto(parseInt(e.target.value) || 0)}
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-300 font-semibold text-stone-900 text-xs focus:outline-none focus:border-amber-600 bg-white"
                          placeholder="Ex: 30"
                        />
                        <p className="text-[10px] text-stone-500 mt-1">
                          Ex: Se o turno inicia às 18:00 e for 30 min, o primeiro horário agendável será 18:30.
                        </p>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-stone-800 mb-1">
                          Minutos antes do término do turno para agendamentos
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="5"
                          value={deliveryMinutosAntesFechar}
                          onChange={(e) => setDeliveryMinutosAntesFechar(parseInt(e.target.value) || 0)}
                          className="w-full px-3 py-1.5 rounded-lg border border-stone-300 font-semibold text-stone-900 text-xs focus:outline-none focus:border-amber-600 bg-white"
                          placeholder="Ex: 30"
                        />
                        <p className="text-[10px] text-stone-500 mt-1">
                          Ex: Se o turno encerra às 23:00 e for 30 min, o último horário agendável será 22:30.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                      Taxa de Entrega Padrão (R$)
                    </label>
                    <input
                      type="number"
                      step="0.50"
                      min="0"
                      value={deliveryTaxaFixa}
                      onChange={(e) => setDeliveryTaxaFixa(parseFloat(e.target.value) || 0)}
                      className="w-full px-3.5 py-2 rounded-lg border border-stone-300 font-semibold text-stone-900 text-sm focus:outline-none focus:border-amber-600 bg-white"
                      placeholder="Ex: 5.00"
                    />
                    <p className="text-[10px] text-stone-500 mt-1">Cobrado apenas se o cliente escolher "Receber em Casa".</p>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                      Tempo Estimado de Entrega
                    </label>
                    <input
                      type="text"
                      value={deliveryTempoEstimado}
                      onChange={(e) => setDeliveryTempoEstimado(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-stone-300 font-semibold text-stone-900 text-sm focus:outline-none focus:border-amber-600 bg-white"
                      placeholder="Ex: 30-45 min"
                    />
                    <p className="text-[10px] text-stone-500 mt-1">Exibido na página de acompanhamento do pedido do cliente.</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Impressoras & Alerta Sonoro */}
        <div className="bg-white rounded-xl border border-stone-200/90 overflow-hidden shadow-2xs transition-all">
          <button
            type="button"
            onClick={() => toggleSection('impressoras')}
            className="w-full text-left p-5 flex items-center justify-between hover:bg-[#FAF8F5] transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#FAF8F5] text-stone-800 border border-stone-200 flex items-center justify-center shrink-0 shadow-2xs">
                <Printer size={19} />
              </div>
              <div>
                <h2 className="text-base font-serif font-bold text-stone-900">Impressoras & Alerta Sonoro</h2>
                <p className="text-xs text-stone-500">
                  Configure impressoras para Totem, Pedidos e Cozinha, além da campainha sonora
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-amber-800 bg-amber-100/90 border border-amber-300 px-2.5 py-1 rounded-md hidden md:inline-block">
                🔊 Toque: {ORDER_SOUND_ALERT_OPTIONS.find((o) => o.id === tipoAlertaSonoro)?.nome || 'Campainha Suave'}
              </span>
              <span className="text-[11px] font-semibold text-stone-500 bg-stone-100 px-2.5 py-1 rounded-md hidden sm:inline-block">
                Cozinha: {cozinhaModo === 'automatica' ? 'Auto' : cozinhaModo === 'botao' ? 'Botão' : 'Off'}
              </span>
              <div className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-500 bg-white">
                {openSections.impressoras ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </div>
            </div>
          </button>

          {openSections.impressoras && (
            <div className="p-6 pt-2 border-t border-stone-100 space-y-6">
              {/* Toque de Alerta de Novos Pedidos (4 Opções) */}
              <div className="p-4 sm:p-5 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/40 rounded-xl border border-amber-200/90 space-y-3.5 shadow-2xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-800 border border-amber-300/80 flex items-center justify-center shrink-0 shadow-2xs">
                      <Volume2 size={18} className="text-amber-800" />
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-serif font-bold text-stone-900 flex items-center gap-2">
                        <span>Toque de Alerta Sonoro de Novos Pedidos</span>
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 border border-amber-300">
                          4 Opções
                        </span>
                      </h3>
                      <p className="text-[11px] text-stone-600 leading-relaxed">
                        Escolha o efeito sonoro tocado automaticamente ao receber novos pedidos no PDV, Balcão, Cozinha e Painel de TV:
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {ORDER_SOUND_ALERT_OPTIONS.map((opcao) => {
                    const isSelected = tipoAlertaSonoro === opcao.id;
                    const isPreviewing = previewingSoundId === opcao.id;

                    return (
                      <div
                        key={opcao.id}
                        onClick={() => {
                          setTipoAlertaSonoro(opcao.id);
                          handlePreviewSound(opcao.id);
                        }}
                        className={`relative p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? 'bg-white border-amber-500 ring-2 ring-amber-500/30 shadow-sm'
                            : 'bg-white/80 border-stone-200 hover:border-amber-300 hover:bg-white'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xl shrink-0">{opcao.icone}</span>
                              <div className="min-w-0">
                                <span className="block text-xs font-bold text-stone-900 truncate">
                                  {opcao.nome}
                                </span>
                                <span className="block text-[10px] font-medium text-stone-500 truncate">
                                  {opcao.subtitulo}
                                </span>
                              </div>
                            </div>
                            <span
                              className={`text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 uppercase tracking-wider ${
                                isSelected
                                  ? 'bg-amber-100 text-amber-900 border-amber-300 font-extrabold'
                                  : 'bg-stone-100 text-stone-600 border-stone-200'
                              }`}
                            >
                              {isSelected ? '✓ Selecionado' : opcao.tag}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-600 leading-relaxed mb-3">
                            {opcao.descricao}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                          <label className="flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                            <input
                              type="radio"
                              name="tipoAlertaSonoro"
                              value={opcao.id}
                              checked={isSelected}
                              onChange={() => {
                                setTipoAlertaSonoro(opcao.id);
                                handlePreviewSound(opcao.id);
                              }}
                              className="text-amber-600 focus:ring-amber-500 cursor-pointer"
                            />
                            <span className="text-[11px] font-bold">
                              {isSelected ? 'Toque Ativo' : 'Escolher este'}
                            </span>
                          </label>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePreviewSound(opcao.id);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs ${
                              isPreviewing
                                ? 'bg-amber-600 text-white animate-pulse'
                                : 'bg-stone-100 hover:bg-amber-100 text-stone-700 hover:text-amber-900 border border-stone-200 hover:border-amber-300'
                            }`}
                            title="Tocar demonstração do som"
                          >
                            <Volume2 size={13} className={isPreviewing ? 'animate-bounce' : ''} />
                            <span>{isPreviewing ? 'Tocando...' : 'Ouvir Som'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Totem Section */}
              <div className="p-4 bg-[#FAF8F5] rounded-xl border border-stone-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-serif font-bold text-stone-900 flex items-center gap-2">
                    <Printer size={15} className="text-[#D94B2B]" /> Totem
                  </h3>
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                    Modo de Impressão
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      totemModo === 'botao' ? 'border-stone-900 bg-white text-stone-900 ring-1 ring-stone-900' : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                    }`}>
                      <input
                        type="radio"
                        name="totemModo"
                        value="botao"
                        checked={totemModo === 'botao'}
                        onChange={() => setTotemModo('botao')}
                        className="text-stone-900 focus:ring-stone-900"
                      />
                      <span>Usa botão imprimir</span>
                    </label>

                    <label className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      totemModo === 'automatica' ? 'border-stone-900 bg-white text-stone-900 ring-1 ring-stone-900' : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                    }`}>
                      <input
                        type="radio"
                        name="totemModo"
                        value="automatica"
                        checked={totemModo === 'automatica'}
                        onChange={() => setTotemModo('automatica')}
                        className="text-stone-900 focus:ring-stone-900"
                      />
                      <span>Impressão automática</span>
                    </label>

                    <label className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      totemModo === 'desativado' ? 'border-stone-900 bg-white text-stone-900 ring-1 ring-stone-900' : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                    }`}>
                      <input
                        type="radio"
                        name="totemModo"
                        value="desativado"
                        checked={totemModo === 'desativado'}
                        onChange={() => setTotemModo('desativado')}
                        className="text-stone-900 focus:ring-stone-900"
                      />
                      <span>Não utiliza impressora</span>
                    </label>
                  </div>
                </div>

                {totemModo !== 'desativado' && (
                  <div className="pt-2">
                    <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                      Escolha a Impressora (Totem)
                    </label>
                    <select
                      value={totemImpressora}
                      onChange={(e) => setTotemImpressora(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs font-medium bg-white text-stone-900 focus:outline-none focus:border-stone-900"
                    >
                      <option value="Impressora Térmica Totem (80mm)">Impressora Térmica Totem (80mm)</option>
                      <option value="Impressora Térmica Não-Fiscal (58mm)">Impressora Térmica Não-Fiscal (58mm)</option>
                      <option value="Impressora Padrão do Sistema / Navegador">Impressora Padrão do Sistema / Navegador</option>
                      <option value="Impressora de Balcão USB/Rede">Impressora de Balcão USB/Rede</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Pedidos Section */}
              <div className="p-4 bg-[#FAF8F5] rounded-xl border border-stone-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-serif font-bold text-stone-900 flex items-center gap-2">
                    <Printer size={15} className="text-[#D94B2B]" /> Pedidos / Caixa
                  </h3>
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                    Modo de Impressão
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      pedidosModo === 'botao' ? 'border-stone-900 bg-white text-stone-900 ring-1 ring-stone-900' : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                    }`}>
                      <input
                        type="radio"
                        name="pedidosModo"
                        value="botao"
                        checked={pedidosModo === 'botao'}
                        onChange={() => setPedidosModo('botao')}
                        className="text-stone-900 focus:ring-stone-900"
                      />
                      <span>Usa botão imprimir</span>
                    </label>

                    <label className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      pedidosModo === 'automatica' ? 'border-stone-900 bg-white text-stone-900 ring-1 ring-stone-900' : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                    }`}>
                      <input
                        type="radio"
                        name="pedidosModo"
                        value="automatica"
                        checked={pedidosModo === 'automatica'}
                        onChange={() => setPedidosModo('automatica')}
                        className="text-stone-900 focus:ring-stone-900"
                      />
                      <span>Impressão automática para pedidos pagos</span>
                    </label>

                    <label className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      pedidosModo === 'desativado' ? 'border-stone-900 bg-white text-stone-900 ring-1 ring-stone-900' : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                    }`}>
                      <input
                        type="radio"
                        name="pedidosModo"
                        value="desativado"
                        checked={pedidosModo === 'desativado'}
                        onChange={() => setPedidosModo('desativado')}
                        className="text-stone-900 focus:ring-stone-900"
                      />
                      <span>Não utiliza impressora</span>
                    </label>
                  </div>
                </div>

                {pedidosModo !== 'desativado' && (
                  <div className="pt-2 space-y-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                        Escolha a Impressora (Pedidos)
                      </label>
                      <select
                        value={pedidosImpressora}
                        onChange={(e) => setPedidosImpressora(e.target.value)}
                        className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs font-medium bg-white text-stone-900 focus:outline-none focus:border-stone-900"
                      >
                        <option value="Impressora Caixa / Pedidos (80mm)">Impressora Caixa / Pedidos (80mm)</option>
                        <option value="Impressora Térmica Não-Fiscal (58mm)">Impressora Térmica Não-Fiscal (58mm)</option>
                        <option value="Impressora Padrão do Sistema / Navegador">Impressora Padrão do Sistema / Navegador</option>
                        <option value="Impressora de Balcão USB/Rede">Impressora de Balcão USB/Rede</option>
                      </select>
                    </div>

                    <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                      <input
                        type="checkbox"
                        checked={pedidosImprimirAutoPdv}
                        onChange={(e) => setPedidosImprimirAutoPdv(e.target.checked)}
                        className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                      />
                      <div className="flex flex-col">
                        <span className="text-xs font-semibold text-stone-800">
                          Imprimir automático ao aceitar Pedidos em Painel PDV
                        </span>
                        <span className="text-[11px] text-stone-500 font-medium">
                          {pedidosImprimirAutoPdv ? 'Sim (Imprime automaticamente ao aceitar o pedido)' : 'Não (Imprime apenas manualmente ao clicar no botão)'}
                        </span>
                      </div>
                    </label>
                  </div>
                )}
              </div>

              {/* Cozinha Section */}
              <div className="p-4 bg-[#FAF8F5] rounded-xl border border-stone-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-serif font-bold text-stone-900 flex items-center gap-2">
                    <Printer size={15} className="text-[#D94B2B]" /> Cozinha
                  </h3>
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                    Modo de Impressão
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      cozinhaModo === 'botao' ? 'border-stone-900 bg-white text-stone-900 ring-1 ring-stone-900' : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                    }`}>
                      <input
                        type="radio"
                        name="cozinhaModo"
                        value="botao"
                        checked={cozinhaModo === 'botao'}
                        onChange={() => setCozinhaModo('botao')}
                        className="text-stone-900 focus:ring-stone-900"
                      />
                      <span>Usa botão imprimir</span>
                    </label>

                    <label className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      cozinhaModo === 'automatica' ? 'border-stone-900 bg-white text-stone-900 ring-1 ring-stone-900' : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                    }`}>
                      <input
                        type="radio"
                        name="cozinhaModo"
                        value="automatica"
                        checked={cozinhaModo === 'automatica'}
                        onChange={() => setCozinhaModo('automatica')}
                        className="text-stone-900 focus:ring-stone-900"
                      />
                      <span>Impressão automática para pedidos pagos</span>
                    </label>

                    <label className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      cozinhaModo === 'desativado' ? 'border-stone-900 bg-white text-stone-900 ring-1 ring-stone-900' : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                    }`}>
                      <input
                        type="radio"
                        name="cozinhaModo"
                        value="desativado"
                        checked={cozinhaModo === 'desativado'}
                        onChange={() => setCozinhaModo('desativado')}
                        className="text-stone-900 focus:ring-stone-900"
                      />
                      <span>Não utiliza impressora</span>
                    </label>
                  </div>
                </div>

                {cozinhaModo !== 'desativado' && (
                  <div className="pt-2 space-y-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                        Escolha a Impressora (Cozinha)
                      </label>
                      <select
                        value={cozinhaImpressora}
                        onChange={(e) => setCozinhaImpressora(e.target.value)}
                        className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs font-medium bg-white text-stone-900 focus:outline-none focus:border-stone-900"
                      >
                        <option value="Impressora Cozinha (80mm)">Impressora Cozinha (80mm)</option>
                        <option value="Impressora Térmica Não-Fiscal (58mm)">Impressora Térmica Não-Fiscal (58mm)</option>
                        <option value="Impressora Padrão do Sistema / Navegador">Impressora Padrão do Sistema / Navegador</option>
                        <option value="Impressora de Balcão USB/Rede">Impressora de Balcão USB/Rede</option>
                      </select>
                    </div>

                    <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                      <input
                        type="checkbox"
                        checked={cozinhaOcultarValores}
                        onChange={(e) => setCozinhaOcultarValores(e.target.checked)}
                        className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                      />
                      <span className="text-xs font-semibold text-stone-800">
                        Não mostrar valores (somente o pedido)
                      </span>
                    </label>
                  </div>
                )}

                {/* Sound alert setting */}
                <div className="pt-2 border-t border-stone-200/80">
                  <label className="flex items-center justify-between p-2.5 rounded-lg border border-stone-200 bg-white cursor-pointer hover:bg-[#FAF8F5] transition-colors">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={cozinhaAlertaSonoro}
                        onChange={(e) => setCozinhaAlertaSonoro(e.target.checked)}
                        className="rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                      />
                      <span className="text-xs font-semibold text-stone-800">
                        Alerta Sonoro (Campainha) ao receber novos pedidos no Painel da Cozinha
                      </span>
                    </div>
                    {cozinhaAlertaSonoro && (
                      <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200 uppercase tracking-wider">
                        Ativo
                      </span>
                    )}
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Section 4: Configuração de Turno de Trabalho e Pausas */}
        <div className="bg-white rounded-xl border border-stone-200/90 overflow-hidden shadow-2xs transition-all">
          <button
            type="button"
            onClick={() => toggleSection('turno')}
            className="w-full text-left p-5 flex items-center justify-between hover:bg-[#FAF8F5] transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#FAF8F5] text-stone-800 border border-stone-200 flex items-center justify-center shrink-0 shadow-2xs">
                <Clock size={19} />
              </div>
              <div>
                <h2 className="text-base font-serif font-bold text-stone-900">
                  Configuração de Turnos e Pausas de Trabalho
                </h2>
                <p className="text-xs text-stone-500">
                  Cadastre múltiplos turnos de trabalho e programe pausas por dia inteiro ou intervalo de horário
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-stone-500 bg-stone-100 px-2.5 py-1 rounded-md hidden sm:inline-block">
                {turnos.filter((t) => t.ativo).length} Turno(s) Ativo(s)
                {pausasProgramadas.filter((p) => p.ativo).length > 0 &&
                  ` • ${pausasProgramadas.filter((p) => p.ativo).length} Pausa(s)`}
              </span>
              <div className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-500 bg-white">
                {openSections.turno ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </div>
            </div>
          </button>

          {openSections.turno && (
            <div className="p-6 pt-2 border-t border-stone-100 space-y-6">
              {/* Toggle: Ativar Turno Operacional */}
              <div className="flex items-center justify-between p-4 bg-[#FAF8F5] rounded-xl border border-stone-200/80">
                <div className="space-y-0.5 pr-4">
                  <span className="block text-xs font-serif font-bold text-stone-900">
                    Ativar Filtro de Turno Operacional
                  </span>
                  <span className="block text-[11px] text-stone-500 leading-relaxed">
                    Quando ativo, as telas de Pedidos e Cozinha exibem os pedidos do turno atual do estabelecimento.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={turnoAtivo}
                    onChange={(e) => setTurnoAtivo(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-stone-900"></div>
                </label>
              </div>

              {/* Bloco 1: Turnos de Trabalho */}
              <div className="space-y-3 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-stone-100">
                  <div>
                    <h3 className="text-xs font-bold text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Clock size={14} className="text-stone-700" /> Turnos de Trabalho Cadastrados
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      Cadastre dias e horários diferentes para cada período da sua operação (ex: Almoço, Jantar).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenShiftModal()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-stone-900 text-white rounded-lg text-xs font-semibold hover:bg-stone-800 transition-colors shadow-2xs self-start sm:self-auto cursor-pointer"
                  >
                    <Plus size={14} /> Adicionar Turno
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {turnos.map((shift) => (
                    <div
                      key={shift.id}
                      className={`p-4 rounded-xl border transition-all ${
                        shift.ativo
                          ? 'border-stone-300 bg-white shadow-2xs'
                          : 'border-stone-200 bg-stone-50/70 opacity-75'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="text-xs font-bold text-stone-900">{shift.nome}</h4>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                shift.ativo
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : 'bg-stone-200 text-stone-600'
                              }`}
                            >
                              {shift.ativo ? 'Ativo' : 'Inativo'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                shift.tipo === 'especial'
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                  : 'bg-blue-100 text-blue-900 border border-blue-200'
                              }`}
                            >
                              {shift.tipo === 'especial' ? '⭐ Turno Especial' : 'Turno Normal'}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs font-medium text-stone-700 mt-1">
                            <span className="flex items-center gap-1 text-stone-700">
                              <Clock size={13} className="text-stone-500" />
                              {shift.horarioInicio} às {shift.horarioFim}
                            </span>
                            {shift.tipo === 'especial' && (
                              <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                {(shift.produtosIds || []).length} produto(s) vinculado(s)
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <label className="relative inline-flex items-center cursor-pointer mr-1">
                            <input
                              type="checkbox"
                              checked={shift.ativo}
                              onChange={() => handleToggleShiftAtivo(shift.id)}
                              className="sr-only peer"
                            />
                            <div className="w-8 h-4 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-stone-900"></div>
                          </label>
                          <button
                            type="button"
                            onClick={() => handleOpenShiftModal(shift)}
                            className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors cursor-pointer"
                            title="Editar Turno"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteShift(shift.id)}
                            className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                            title="Excluir Turno"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {/* Days of week chips */}
                      <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-stone-100">
                        {[
                          { key: 'segunda', label: 'Seg' },
                          { key: 'terca', label: 'Ter' },
                          { key: 'quarta', label: 'Qua' },
                          { key: 'quinta', label: 'Qui' },
                          { key: 'sexta', label: 'Sex' },
                          { key: 'sabado', label: 'Sáb' },
                          { key: 'domingo', label: 'Dom' },
                        ].map(({ key, label }) => {
                          const isDayActive = shift.diasSemana[key as keyof typeof shift.diasSemana];
                          return (
                            <span
                              key={key}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                isDayActive
                                  ? 'bg-stone-900 text-white'
                                  : 'bg-stone-100 text-stone-400 line-through'
                              }`}
                            >
                              {label}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bloco 2: Pausas Programadas */}
              <div className="space-y-3 pt-4 border-t border-stone-200/80">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-stone-100">
                  <div>
                    <h3 className="text-xs font-bold text-stone-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Coffee size={14} className="text-amber-700" /> Pausas Programadas & Intervalos
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      Programe folgas de dia inteiro ou intervalos de horário (ex: almoço da equipe, manutenção).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenPauseModal()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-700 text-white rounded-lg text-xs font-semibold hover:bg-amber-800 transition-colors shadow-2xs self-start sm:self-auto cursor-pointer"
                  >
                    <Plus size={14} /> Adicionar Pausa Programada
                  </button>
                </div>

                {pausasProgramadas.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-stone-300 bg-stone-50/50 text-center text-xs text-stone-500">
                    Nenhuma pausa programada configurada. Clique no botão acima para adicionar uma.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {pausasProgramadas.map((pause) => (
                      <div
                        key={pause.id}
                        className={`p-4 rounded-xl border transition-all ${
                          pause.ativo
                            ? 'border-amber-300/80 bg-amber-50/30 shadow-2xs'
                            : 'border-stone-200 bg-stone-50/70 opacity-75'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-xs font-bold text-stone-900">{pause.titulo}</h4>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  pause.tipo === 'dia_inteiro'
                                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                    : 'bg-purple-100 text-purple-900 border border-purple-300'
                                }`}
                              >
                                {pause.tipo === 'dia_inteiro' ? 'Dia Inteiro' : 'Intervalo de Horário'}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap text-xs font-medium text-stone-700 mt-2">
                              {pause.tipo === 'intervalo_horario' && (
                                <span className="flex items-center gap-1 text-purple-800 font-semibold bg-purple-50 px-2 py-0.5 rounded border border-purple-200 text-[11px]">
                                  <Clock size={12} />
                                  {pause.horarioInicio} às {pause.horarioFim}
                                </span>
                              )}
                              <span className="text-[11px] text-stone-600">
                                {pause.recorrente ? (
                                  pause.diaSemana === 'todos' ? (
                                    'Todos os dias'
                                  ) : (
                                    `Toda ${pause.diaSemana}`
                                  )
                                ) : (
                                  `Data: ${pause.dataEspecifica}`
                                )}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <label className="relative inline-flex items-center cursor-pointer mr-1">
                              <input
                                type="checkbox"
                                checked={pause.ativo}
                                onChange={() => handleTogglePauseAtiva(pause.id)}
                                className="sr-only peer"
                              />
                              <div className="w-8 h-4 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-amber-600"></div>
                            </label>
                            <button
                              type="button"
                              onClick={() => handleOpenPauseModal(pause)}
                              className="p-1.5 text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors cursor-pointer"
                              title="Editar Pausa"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePause(pause.id)}
                              className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              title="Excluir Pausa"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-3 bg-stone-100 rounded-lg text-[11px] text-stone-600 border border-stone-200/80 leading-relaxed">
                💡 <strong>Dica de Virada de Dia e Pausas:</strong> Se o seu turno atravessa a meia-noite (ex: 18:30 às 00:30), o sistema mantém a visibilidade dos pedidos concluídos até a abertura do próximo turno. As pausas programadas ativas indicam intervalos operacionais.
              </div>
            </div>
          )}
        </div>

        {/* Section 5: Integrações (Mercado Pago & Conexão Direta WhatsApp) */}
        <div className="bg-white rounded-xl border border-stone-200/90 overflow-hidden shadow-2xs transition-all">
          <button
            type="button"
            onClick={() => toggleSection('integracoes')}
            className="w-full text-left p-5 flex items-center justify-between hover:bg-[#FAF8F5] transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#FAF8F5] text-stone-800 border border-stone-200 flex items-center justify-center shrink-0 shadow-2xs">
                <Share2 size={19} />
              </div>
              <div>
                <h2 className="text-base font-serif font-bold text-stone-900">Integrações</h2>
                <p className="text-xs text-stone-500">Configure o Mercado Pago e notificações via WhatsApp (Conexão Direta QR Code)</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-stone-500 bg-stone-100 px-2.5 py-1 rounded-md hidden sm:inline-block">
                {mercadoPagoToken ? 'Mercado Pago OK' : 'Sem Token'} • {ifoodAtivo ? (ifoodStatusConexao === 'conectado' ? 'iFood Conectado' : 'iFood ON') : 'iFood OFF'} • {waSessionStatus === 'connected' ? 'WhatsApp Conectado' : (whatsappAtivo ? 'WhatsApp ON' : 'WhatsApp OFF')}
              </span>
              <div className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-500 bg-white">
                {openSections.integracoes ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </div>
            </div>
          </button>

          {openSections.integracoes && (
            <div className="p-6 pt-2 border-t border-stone-100 space-y-6">
              {/* Sub-section: Mercado Pago */}
              <div className="p-4 bg-[#FAF8F5] rounded-xl border border-stone-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-serif font-bold text-stone-900 flex items-center gap-2">
                    <CreditCard size={16} className="text-[#D94B2B]" /> Mercado Pago (Pagamento PIX)
                  </h3>
                  <span className="text-[10px] font-semibold text-stone-600 bg-stone-200/70 px-2 py-0.5 rounded">
                    {mercadoPagoToken ? 'Token Configurado' : 'Pendente'}
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                      Access Token
                    </label>
                    <input
                      type="password"
                      value={mercadoPagoToken}
                      onChange={(e) => setMercadoPagoToken(e.target.value)}
                      placeholder="APP_USR-..."
                      className="w-full px-3.5 py-2 rounded-lg border border-stone-300 font-medium text-stone-900 text-sm focus:outline-hidden focus:border-[#D94B2B] bg-white"
                    />
                    <p className="text-[11px] text-stone-400 mt-1">
                      Obtenha em: Mercado Pago → Suas integrações → Credenciais
                    </p>
                  </div>

                  <div className="p-3 bg-white border border-stone-200/80 rounded-lg text-xs text-stone-600 font-medium leading-relaxed">
                    <strong>Nota:</strong> A geração real do QR Code PIX via Mercado Pago pode requerer backend com credenciais oficiais. A simulação interativa de pagamentos PIX e caixa está 100% ativa no aplicativo!
                  </div>
                </div>
              </div>

              {/* Sub-section: WhatsApp (Conexão Direta QR Code) */}
              <div className="p-4 bg-[#FAF8F5] rounded-xl border border-stone-200/80 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-serif font-bold text-stone-900 flex items-center gap-2">
                    <MessageSquare size={16} className="text-[#D94B2B]" /> Notificações WhatsApp (Conexão Direta QR Code)
                  </h3>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                    waSessionStatus === 'connected'
                      ? 'text-emerald-700 bg-emerald-100'
                      : whatsappAtivo
                      ? 'text-stone-600 bg-stone-200/70'
                      : 'text-stone-400 bg-stone-100'
                  }`}>
                    {waSessionStatus === 'connected' ? 'Conectado ✓' : (whatsappAtivo ? 'Ativado' : 'Desativado')}
                  </span>
                </div>

                <div className="space-y-4">
                  {/* Toggle: Ativar Notificações */}
                  <div className="flex items-center justify-between p-3.5 bg-white rounded-lg border border-stone-200/80">
                    <div>
                      <span className="block text-xs font-serif font-bold text-stone-900">Ativar Notificações WhatsApp</span>
                      <span className="block text-[11px] text-stone-500">
                        Cliente receberá mensagem no WhatsApp a cada atualização de status do pedido
                      </span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={whatsappAtivo}
                        onChange={(e) => setWhatsappAtivo(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-stone-900"></div>
                    </label>
                  </div>

                  {/* WhatsApp Direct QR Code Pairing Card */}
                  <div className="p-4 bg-stone-900 text-white rounded-xl space-y-4 border border-stone-800 shadow-sm">
                    <div className="flex items-center justify-between border-b border-stone-800 pb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                          <QrCode size={18} />
                        </div>
                        <div>
                          <h3 className="text-xs font-serif font-bold text-white">Conexão Direta WhatsApp (QR Code)</h3>
                          <p className="text-[11px] text-stone-400">Escaneie com seu celular para envio direto, sem APIs externas</p>
                        </div>
                      </div>

                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        waSessionStatus === 'connected'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : waSessionStatus === 'qr_ready'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-stone-800 text-stone-400 border border-stone-700'
                      }`}>
                        {waSessionStatus === 'connected' ? 'Conectado ✓' : waSessionStatus === 'qr_ready' ? 'Aguardando Leitura' : 'Desconectado'}
                      </span>
                    </div>

                    {waSessionStatus === 'connected' ? (
                      <div className="space-y-4 text-center py-2">
                        <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
                          <CheckCircle2 size={24} />
                        </div>
                        <p className="text-xs text-stone-300 font-medium">WhatsApp conectado e pronto para envio automático de mensagens!</p>

                        {/* Test Message Section */}
                        <div className="bg-stone-800/80 p-3 rounded-xl border border-stone-700 text-left space-y-2.5">
                          <label className="block text-[11px] font-semibold text-stone-300 uppercase tracking-wider">
                            Testar Envio de Mensagem
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={waTestPhone}
                              onChange={(e) => setWaTestPhone(e.target.value)}
                              placeholder="DDD + Número (ex: 13999998888)"
                              className="flex-1 px-3 py-2 bg-stone-900 border border-stone-700 rounded-lg text-xs text-white placeholder-stone-500 focus:outline-hidden focus:border-emerald-500"
                            />
                            <button
                              type="button"
                              disabled={waTestLoading}
                              onClick={handleSendTestWa}
                              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                            >
                              {waTestLoading ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                              <span>Enviar Teste</span>
                            </button>
                          </div>
                          {waTestResult && (
                            <p className={`text-[11px] p-2 rounded border ${waTestResult.success ? 'bg-emerald-950/50 border-emerald-500/30 text-emerald-300' : 'bg-red-950/50 border-red-500/30 text-red-300'}`}>
                              {waTestResult.message}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={handleDisconnectWa}
                          className="px-4 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 font-semibold text-xs rounded-lg border border-red-500/30 transition-all cursor-pointer"
                        >
                          Desconectar WhatsApp
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {waSessionStatus === 'qr_ready' && waSessionQr ? (
                          <div className="space-y-3 text-center">
                            <div className="bg-white p-3 rounded-xl w-48 h-48 mx-auto border border-stone-700 shadow-md flex items-center justify-center">
                              <img src={waSessionQr} alt="QR Code WhatsApp" className="w-full h-full object-contain" />
                            </div>
                            <p className="text-[11px] text-stone-300">
                              Abra o WhatsApp no celular &gt; Menu / Configurações &gt; <strong>Aparelhos Conectados</strong> &gt; <strong>Conectar um Aparelho</strong> e escaneie o QR Code acima.
                            </p>
                            <button
                              type="button"
                              onClick={handleConnectWa}
                              className="px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs rounded-lg border border-stone-700 cursor-pointer"
                            >
                              Atualizar QR Code
                            </button>
                          </div>
                        ) : (
                          <div className="text-center py-4 space-y-3">
                            <p className="text-xs text-stone-300 font-medium">
                              Conecte sua conta do WhatsApp diretamente escaneando o QR Code abaixo com seu celular.
                            </p>
                            {waSessionError && (
                              <p className="text-[11px] text-red-400 bg-red-950/40 p-2 rounded border border-red-500/30">
                                Erro: {waSessionError}
                              </p>
                            )}
                            <div className="flex gap-2 justify-center pt-1">
                              <button
                                type="button"
                                disabled={waLoadingConnect}
                                onClick={handleConnectWa}
                                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                              >
                                {waLoadingConnect ? <Loader2 size={16} className="animate-spin" /> : <QrCode size={16} />}
                                <span>Gerar QR Code de Conexão</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleDisconnectWa}
                                className="px-3 py-2.5 bg-stone-800 hover:bg-stone-700 text-stone-300 font-semibold text-xs rounded-xl transition-all cursor-pointer"
                                title="Limpar e reiniciar sessão"
                              >
                                Limpar Sessão
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* WhatsApp Automated Message Checkboxes */}
                  <div className="bg-stone-50 p-4 rounded-xl border border-stone-200 space-y-3 mt-4">
                    <h4 className="text-xs font-serif font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
                      <CheckCircle2 size={15} className="text-[#D94B2B]" />
                      <span>Mensagens Automáticas Enviadas ao Cliente (WhatsApp)</span>
                    </h4>
                    <p className="text-[11px] text-stone-600">
                      Selecione quais mensagens automáticas com link dinâmico de acompanhamento devem ser disparadas para o WhatsApp do cliente:
                    </p>

                    <div className="space-y-3 pt-1">
                      {/* 1. Novo Pedido */}
                      <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-2xs space-y-2">
                        <label className="flex items-center gap-2.5 text-xs font-bold text-stone-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={whatsappMsgNovoPedido}
                            onChange={(e) => setWhatsappMsgNovoPedido(e.target.checked)}
                            className="w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B]"
                          />
                          <span>🚀 Confirmação de Novo Pedido</span>
                        </label>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[11px] font-medium text-stone-600">Mensagem Padrão (Personalizável):</span>
                            <span className="text-[10px] text-stone-400">Variáveis: {'{cliente}, {senha}, {loja}, {total}, {link}'}</span>
                          </div>
                          <textarea
                            rows={3}
                            value={whatsappTextoNovoPedido}
                            onChange={(e) => setWhatsappTextoNovoPedido(e.target.value)}
                            disabled={!whatsappMsgNovoPedido}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 text-stone-900 bg-stone-50 focus:bg-white focus:outline-hidden focus:border-[#D94B2B] disabled:opacity-50"
                          />
                        </div>
                      </div>

                      {/* 2. Preparo */}
                      <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-2xs space-y-2">
                        <label className="flex items-center gap-2.5 text-xs font-bold text-stone-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={whatsappMsgPreparo}
                            onChange={(e) => setWhatsappMsgPreparo(e.target.checked)}
                            className="w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B]"
                          />
                          <span>👨‍🍳 Pedido em Preparo</span>
                        </label>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[11px] font-medium text-stone-600">Mensagem Padrão (Personalizável):</span>
                            <span className="text-[10px] text-stone-400">Variáveis: {'{cliente}, {senha}, {loja}, {link}'}</span>
                          </div>
                          <textarea
                            rows={3}
                            value={whatsappTextoPreparo}
                            onChange={(e) => setWhatsappTextoPreparo(e.target.value)}
                            disabled={!whatsappMsgPreparo}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 text-stone-900 bg-stone-50 focus:bg-white focus:outline-hidden focus:border-[#D94B2B] disabled:opacity-50"
                          />
                        </div>
                      </div>

                      {/* 3. Saiu para Entrega */}
                      <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-2xs space-y-2">
                        <label className="flex items-center gap-2.5 text-xs font-bold text-stone-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={whatsappMsgSaiuEntrega}
                            onChange={(e) => setWhatsappMsgSaiuEntrega(e.target.checked)}
                            className="w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B]"
                          />
                          <span>🛵 Pedido Saiu para Entrega</span>
                        </label>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[11px] font-medium text-stone-600">Mensagem Padrão (Personalizável):</span>
                            <span className="text-[10px] text-stone-400">Variáveis: {'{cliente}, {senha}, {loja}, {link}'}</span>
                          </div>
                          <textarea
                            rows={3}
                            value={whatsappTextoSaiuEntrega}
                            onChange={(e) => setWhatsappTextoSaiuEntrega(e.target.value)}
                            disabled={!whatsappMsgSaiuEntrega}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 text-stone-900 bg-stone-50 focus:bg-white focus:outline-hidden focus:border-[#D94B2B] disabled:opacity-50"
                          />
                        </div>
                      </div>

                      {/* 4. Pronto para Retirada */}
                      <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-2xs space-y-2">
                        <label className="flex items-center gap-2.5 text-xs font-bold text-stone-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={whatsappMsgPronto}
                            onChange={(e) => setWhatsappMsgPronto(e.target.checked)}
                            className="w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B]"
                          />
                          <span>🎉 Pedido Pronto para Retirada</span>
                        </label>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[11px] font-medium text-stone-600">Mensagem Padrão (Personalizável):</span>
                            <span className="text-[10px] text-stone-400">Variáveis: {'{cliente}, {senha}, {loja}, {link}'}</span>
                          </div>
                          <textarea
                            rows={3}
                            value={whatsappTextoPronto}
                            onChange={(e) => setWhatsappTextoPronto(e.target.value)}
                            disabled={!whatsappMsgPronto}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 text-stone-900 bg-stone-50 focus:bg-white focus:outline-hidden focus:border-[#D94B2B] disabled:opacity-50"
                          />
                        </div>
                      </div>

                      {/* 5. Concluído */}
                      <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-2xs space-y-2">
                        <label className="flex items-center gap-2.5 text-xs font-bold text-stone-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={whatsappMsgConcluido}
                            onChange={(e) => setWhatsappMsgConcluido(e.target.checked)}
                            className="w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B]"
                          />
                          <span>⭐ Pedido Concluído (Entregue)</span>
                        </label>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[11px] font-medium text-stone-600">Mensagem Padrão (Personalizável):</span>
                            <span className="text-[10px] text-stone-400">Variáveis: {'{cliente}, {senha}, {loja}, {link}'}</span>
                          </div>
                          <textarea
                            rows={3}
                            value={whatsappTextoConcluido}
                            onChange={(e) => setWhatsappTextoConcluido(e.target.value)}
                            disabled={!whatsappMsgConcluido}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 text-stone-900 bg-stone-50 focus:bg-white focus:outline-hidden focus:border-[#D94B2B] disabled:opacity-50"
                          />
                        </div>
                      </div>

                      {/* 6. Cancelado */}
                      <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-2xs space-y-2">
                        <label className="flex items-center gap-2.5 text-xs font-bold text-stone-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={whatsappMsgCancelado}
                            onChange={(e) => setWhatsappMsgCancelado(e.target.checked)}
                            className="w-4 h-4 text-[#D94B2B] rounded border-stone-300 focus:ring-[#D94B2B]"
                          />
                          <span>❌ Pedido Cancelado</span>
                        </label>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[11px] font-medium text-stone-600">Mensagem Padrão (Personalizável):</span>
                            <span className="text-[10px] text-stone-400">Variáveis: {'{cliente}, {senha}, {loja}'}</span>
                          </div>
                          <textarea
                            rows={3}
                            value={whatsappTextoCancelado}
                            onChange={(e) => setWhatsappTextoCancelado(e.target.value)}
                            disabled={!whatsappMsgCancelado}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 text-stone-900 bg-stone-50 focus:bg-white focus:outline-hidden focus:border-[#D94B2B] disabled:opacity-50"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 bg-white border border-stone-200/80 rounded-lg text-xs text-stone-600 font-medium leading-relaxed">
                    <strong>Nota:</strong> Notificações automáticas sincronizadas via Conexão Direta! Quando um pedido é atualizado ou finalizado, o WhatsApp do cliente recebe a notificação instantaneamente.
                  </div>
                </div>
              </div>

              {/* Sub-section: Integração Marketplace iFood */}
              <div className="p-4 bg-[#FAF8F5] rounded-xl border border-stone-200/80 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#EA1D2C] text-white flex items-center justify-center font-black text-sm shadow-xs tracking-tighter">
                      iF
                    </div>
                    <div>
                      <h3 className="text-xs font-serif font-bold text-stone-900 flex items-center gap-2">
                        Marketplace iFood (Integração Oficial de Pedidos)
                      </h3>
                      <p className="text-[11px] text-stone-500">Receba pedidos automaticamente no PDV e envie para a Área do Entregador com localizador</p>
                    </div>
                  </div>

                  <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                    ifoodStatusConexao === 'conectado'
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : ifoodAtivo
                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                      : 'bg-stone-200/70 text-stone-500'
                  }`}>
                    {ifoodStatusConexao === 'conectado' ? 'Conectado ✓' : ifoodAtivo ? 'Ativo (Pendente Teste)' : 'Desativado'}
                  </span>
                </div>

                <div className="space-y-4">
                  {/* Seletor de Modo: Extensão vs API Oficial */}
                  <div className="flex p-1 bg-stone-200/80 rounded-xl gap-1">
                    <button
                      type="button"
                      onClick={() => setIfoodModoIntegracao('extensao')}
                      className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                        ifoodModoIntegracao === 'extensao'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/50'
                      }`}
                    >
                      <span>⚡</span>
                      <span>Extensão Chrome (Gestor de Pedidos)</span>
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-full font-extrabold uppercase">
                        Sem API
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIfoodModoIntegracao('api')}
                      className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                        ifoodModoIntegracao === 'api'
                          ? 'bg-white text-stone-900 shadow-xs'
                          : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/50'
                      }`}
                    >
                      <span>🔑</span>
                      <span>API Oficial (iFood Developer)</span>
                    </button>
                  </div>

                  {/* ABA 1: EXTENSÃO DO CHROME (GESTOR DE PEDIDOS WEB) */}
                  {ifoodModoIntegracao === 'extensao' && (
                    <div className="space-y-4 bg-white p-4.5 rounded-xl border border-stone-200 shadow-2xs">
                      {/* Banner de Status da Extensão */}
                      <div className={`p-3.5 rounded-xl border flex items-center justify-between ${
                        settings.ifoodExtension?.connected || settings.ifoodExtension?.lastSyncAt
                          ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                          : 'bg-stone-50 border-stone-200 text-stone-800'
                      }`}>
                        <div className="flex items-center gap-3">
                          <div className={`w-3 h-3 rounded-full shrink-0 ${
                            settings.ifoodExtension?.connected || settings.ifoodExtension?.lastSyncAt
                              ? 'bg-emerald-500 animate-pulse ring-4 ring-emerald-200'
                              : 'bg-stone-400'
                          }`} />
                          <div>
                            <h4 className="text-xs font-bold font-serif">
                              {settings.ifoodExtension?.connected || settings.ifoodExtension?.lastSyncAt
                                ? 'Extensão Ativa & Sincronizando Pedidos'
                                : 'Extensão Pronta para Conexão'}
                            </h4>
                            <p className="text-[11px] text-stone-500 mt-0.5">
                              {settings.ifoodExtension?.lastSyncAt
                                ? `Total capturado: ${settings.ifoodExtension.totalCaptured || 0} pedido(s) • Último pedido: #${settings.ifoodExtension.lastDisplayId || '---'} às ${new Date(settings.ifoodExtension.lastSyncAt).toLocaleTimeString()}`
                                : 'Abra o Gestor do iFood no Chrome com a extensão instalada para sincronizar automaticamente.'}
                            </p>
                          </div>
                        </div>

                        <a
                          href="/Fast-Order-Extension.zip"
                          download="Fast-Order-Extension.zip"
                          className="px-3 py-1.5 bg-[#EA1D2C] hover:bg-red-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all shrink-0"
                        >
                          <Download size={13} />
                          <span>Baixar Extensão (.zip)</span>
                        </a>
                      </div>

                      {/* Passo a Passo de Instalação no Chrome */}
                      <div className="p-4 bg-stone-50 border border-stone-200/90 rounded-xl space-y-3">
                        <h4 className="text-xs font-serif font-bold text-stone-900 flex items-center gap-2">
                          <span>🚀</span>
                          <span>Como instalar e usar no seu Google Chrome em 3 minutos:</span>
                        </h4>

                        <div className="space-y-2.5 text-xs text-stone-700">
                          <div className="flex items-start gap-2.5">
                            <span className="w-5 h-5 rounded-full bg-stone-900 text-white flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5">1</span>
                            <div>
                              <strong>Baixe o pacote da extensão:</strong> Clique no botão vermelho acima para baixar o arquivo <code>Fast-Order-Extension.zip</code> e extraia a pasta no seu computador (ou use a pasta <code>ifood-extension</code> do projeto).
                            </div>
                          </div>

                          <div className="flex items-start gap-2.5">
                            <span className="w-5 h-5 rounded-full bg-stone-900 text-white flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5">2</span>
                            <div>
                              <strong>Instale no Google Chrome:</strong> No Chrome, abra a barra de endereço e acesse <code>chrome://extensions/</code>. No canto superior direito, ative a chave <strong>"Modo do desenvolvedor"</strong>. Em seguida, clique em <strong>"Carregar sem compactação"</strong> e selecione a pasta <code>ifood-extension</code>.
                            </div>
                          </div>

                          <div className="flex items-start gap-2.5">
                            <span className="w-5 h-5 rounded-full bg-stone-900 text-white flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5">3</span>
                            <div className="space-y-2.5 w-full">
                              <div>
                                <strong>Configure o endereço na extensão:</strong> Abra o ícone do Fast-Order na barra de extensões do Chrome e cole o link da sua loja ou o identificador abaixo:
                              </div>

                              {/* URL da Loja */}
                              <div className="space-y-1">
                                <label className="text-[10px] uppercase font-bold text-stone-500 tracking-wider">
                                  Link da sua Loja (Servidor + Loja)
                                </label>
                                <div className="flex items-center gap-2 max-w-lg">
                                  <input
                                    type="text"
                                    readOnly
                                    value={
                                      typeof window !== 'undefined'
                                        ? `${window.location.origin}${getActiveTenantSlug() !== 'default' ? `/${getActiveTenantSlug()}` : ''}`
                                        : 'https://fastorder.vendabella.uk/horadolanche'
                                    }
                                    className="w-full px-3 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-mono text-stone-800 select-all"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                        const urlToCopy = typeof window !== 'undefined'
                                          ? `${window.location.origin}${getActiveTenantSlug() !== 'default' ? `/${getActiveTenantSlug()}` : ''}`
                                          : 'https://fastorder.vendabella.uk/horadolanche';
                                        navigator.clipboard.writeText(urlToCopy);
                                        setCopiedExtensionUrl(true);
                                        setTimeout(() => setCopiedExtensionUrl(false), 2500);
                                      }
                                    }}
                                    className="px-3 py-1.5 bg-stone-800 hover:bg-stone-700 text-white text-xs font-bold rounded-lg shrink-0 flex items-center gap-1 cursor-pointer transition-all"
                                  >
                                    {copiedExtensionUrl ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                                    <span>{copiedExtensionUrl ? 'Copiado!' : 'Copiar Link'}</span>
                                  </button>
                                </div>
                              </div>

                              {/* Identificador / Tenant Slug */}
                              <div className="space-y-1">
                                <label className="text-[10px] uppercase font-bold text-stone-500 tracking-wider">
                                  Identificador da Loja (Tenant Slug)
                                </label>
                                <div className="flex items-center gap-2 max-w-xs">
                                  <input
                                    type="text"
                                    readOnly
                                    value={getActiveTenantSlug()}
                                    className="w-full px-3 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-mono font-bold text-stone-800 select-all"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                        navigator.clipboard.writeText(getActiveTenantSlug());
                                        setCopiedExtensionSlug(true);
                                        setTimeout(() => setCopiedExtensionSlug(false), 2500);
                                      }
                                    }}
                                    className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-300 text-xs font-bold rounded-lg shrink-0 flex items-center gap-1 cursor-pointer transition-all"
                                  >
                                    {copiedExtensionSlug ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                                    <span>{copiedExtensionSlug ? 'Copiado!' : 'Copiar Slug'}</span>
                                  </button>
                                </div>
                                <p className="text-[11px] text-stone-500">
                                  💡 Ao colar o link completo na extensão, o Fast-Order direciona os pedidos diretamente para <strong>{settings.nomeLoja || getActiveTenantSlug()}</strong>.
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-start gap-2.5">
                            <span className="w-5 h-5 rounded-full bg-stone-900 text-white flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5">4</span>
                            <div>
                              <strong>Abra o Gestor de Pedidos do iFood:</strong> Acesse{' '}
                              <a
                                href="https://gestordepedidos.ifood.com.br"
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#EA1D2C] underline font-bold inline-flex items-center gap-0.5"
                              >
                                gestordepedidos.ifood.com.br <ExternalLink size={11} />
                              </a>{' '}
                              e faça login normalmente. No canto da tela do iFood aparecerá o selo verde 🟢 <strong>Fast-Order Conectado</strong>!
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Botão de Teste Rápido */}
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs text-stone-500">
                          Deseja testar se os pedidos do iFood aparecem no seu PDV, Cozinha e Entregador?
                        </span>
                        <button
                          type="button"
                          disabled={simulatingIfood}
                          onClick={handleSimulateIfood}
                          className="px-4 py-2 bg-[#EA1D2C] hover:bg-red-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-xs shrink-0"
                        >
                          {simulatingIfood ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                          <span>Simular Pedido de Teste iFood</span>
                        </button>
                      </div>

                      {simulateResult && (
                        <div className={`p-3 rounded-lg border text-xs font-medium ${
                          simulateResult.success
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-red-50 border-red-200 text-red-800'
                        }`}>
                          <div className="flex items-center gap-2">
                            <Sparkles size={16} className="text-amber-600" />
                            <span>{simulateResult.message}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ABA 2: API OFICIAL IFOOD DEVELOPER */}
                  {ifoodModoIntegracao === 'api' && (
                    <div className="space-y-4">
                      {/* Toggle: Ativar Integração iFood */}
                      <div className="flex items-center justify-between p-3.5 bg-white rounded-lg border border-stone-200/80">
                        <div>
                          <span className="block text-xs font-serif font-bold text-stone-900">Ativar Integração com API Oficial</span>
                          <span className="block text-[11px] text-stone-500">
                            Habilita o polling contínuo em segundo plano usando chaves de API do Portal iFood Developer
                          </span>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={ifoodAtivo}
                            onChange={(e) => setIfoodAtivo(e.target.checked)}
                            className="sr-only peer"
                          />
                          <div className="w-10 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#EA1D2C]"></div>
                        </label>
                      </div>

                      {ifoodAtivo && (
                        <div className="space-y-4 bg-white p-4 rounded-xl border border-stone-200 shadow-2xs">
                          {/* Ambiente */}
                          <div>
                            <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                              Ambiente de Operação
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => setIfoodAmbiente('production')}
                                className={`px-3 py-2 text-xs font-bold rounded-lg border transition-all cursor-pointer text-center ${
                                  ifoodAmbiente === 'production'
                                    ? 'bg-red-50 border-[#EA1D2C] text-[#EA1D2C]'
                                    : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                                }`}
                              >
                                Produção (Loja Real)
                              </button>
                              <button
                                type="button"
                                onClick={() => setIfoodAmbiente('sandbox')}
                                className={`px-3 py-2 text-xs font-bold rounded-lg border transition-all cursor-pointer text-center ${
                                  ifoodAmbiente === 'sandbox'
                                    ? 'bg-red-50 border-[#EA1D2C] text-[#EA1D2C]'
                                    : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                                }`}
                              >
                                Sandbox (Ambiente de Testes)
                              </button>
                            </div>
                          </div>

                          {/* Client ID */}
                          <div>
                            <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                              Client ID (iFood Developer)
                            </label>
                            <input
                              type="text"
                              value={ifoodClientId}
                              onChange={(e) => setIfoodClientId(e.target.value)}
                              placeholder="ex: 12345678-abcd-1234-abcd-1234567890ab"
                              className="w-full px-3.5 py-2 rounded-lg border border-stone-300 font-mono text-stone-900 text-xs focus:outline-hidden focus:border-[#EA1D2C] bg-stone-50 focus:bg-white"
                            />
                          </div>

                          {/* Client Secret */}
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                                Client Secret (Chave Secreta)
                              </label>
                              <button
                                type="button"
                                onClick={() => setShowIfoodSecret(!showIfoodSecret)}
                                className="text-[10px] font-semibold text-stone-500 hover:text-stone-800 flex items-center gap-1 cursor-pointer"
                              >
                                <Eye size={12} />
                                <span>{showIfoodSecret ? 'Ocultar' : 'Visualizar'}</span>
                              </button>
                            </div>
                            <input
                              type={showIfoodSecret ? 'text' : 'password'}
                              value={ifoodClientSecret}
                              onChange={(e) => setIfoodClientSecret(e.target.value)}
                              placeholder="Chave secreta gerada no Portal iFood Developer"
                              className="w-full px-3.5 py-2 rounded-lg border border-stone-300 font-mono text-stone-900 text-xs focus:outline-hidden focus:border-[#EA1D2C] bg-stone-50 focus:bg-white"
                            />
                          </div>

                          {/* Merchant ID */}
                          <div>
                            <label className="block text-[11px] font-semibold text-stone-600 uppercase tracking-wider mb-1">
                              Merchant ID (ID da Loja no iFood)
                            </label>
                            <input
                              type="text"
                              value={ifoodMerchantId}
                              onChange={(e) => setIfoodMerchantId(e.target.value)}
                              placeholder="UUID da Loja (ex: 8a4c1234-5678-90ab-cdef-1234567890ab)"
                              className="w-full px-3.5 py-2 rounded-lg border border-stone-300 font-mono text-stone-900 text-xs focus:outline-hidden focus:border-[#EA1D2C] bg-stone-50 focus:bg-white"
                            />
                            <p className="text-[10px] text-stone-400 mt-1">
                              Encontrado na URL ou nas configurações da loja no Portal do Parceiro iFood (formato UUID). Se deixado em branco, o sistema sincroniza automaticamente todas as lojas vinculadas à sua conta.
                            </p>
                          </div>

                          {/* Auto-Confirmar Pedidos */}
                          <div className="flex items-center justify-between p-3 bg-stone-50 rounded-lg border border-stone-200">
                            <div>
                              <span className="block text-xs font-bold text-stone-900">Auto-Confirmar Pedidos ao Chegar</span>
                              <span className="block text-[10px] text-stone-500">
                                Quando ligado, pedidos do iFood entram imediatamente em "Preparando" e notificam a cozinha automaticamente.
                              </span>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer shrink-0">
                              <input
                                type="checkbox"
                                checked={ifoodAutoConfirmar}
                                onChange={(e) => setIfoodAutoConfirmar(e.target.checked)}
                                className="sr-only peer"
                              />
                              <div className="w-9 h-4.5 bg-stone-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-emerald-600"></div>
                            </label>
                          </div>

                          {/* Feedback de Teste */}
                          {ifoodTestResult && (
                            <div className={`p-3 rounded-lg border text-xs font-medium ${
                              ifoodTestResult.success
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-red-50 border-red-200 text-red-800'
                            }`}>
                              <div className="flex items-center gap-2">
                                {ifoodTestResult.success ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                                <span>{ifoodTestResult.message}</span>
                              </div>
                              {ifoodMerchantNome && (
                                <p className="text-[11px] font-bold text-emerald-900 mt-1">
                                  Loja identificada: {ifoodMerchantNome}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Feedback de Sincronização */}
                          {ifoodSyncResult && (
                            <div className={`p-3 rounded-lg border text-xs font-medium ${
                              ifoodSyncResult.success
                                ? 'bg-blue-50 border-blue-200 text-blue-800'
                                : 'bg-red-50 border-red-200 text-red-800'
                            }`}>
                              <div className="flex items-center gap-2">
                                {ifoodSyncResult.success ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                                <span>{ifoodSyncResult.message}</span>
                              </div>
                            </div>
                          )}

                          {/* Botoes de Ação */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                            <button
                              type="button"
                              disabled={testingIfood}
                              onClick={handleTestIfood}
                              className="px-3.5 py-2.5 bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                            >
                              {testingIfood ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                              <span>Testar Conexão</span>
                            </button>

                            <button
                              type="button"
                              disabled={syncingIfood}
                              onClick={handleSyncIfood}
                              className="px-3.5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                            >
                              {syncingIfood ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
                              <span>Sincronizar Pedidos</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Section 6: Banco de Dados & Armazenamento */}
        <div className="bg-white rounded-xl border border-stone-200/90 overflow-hidden shadow-2xs transition-all">
          <button
            type="button"
            onClick={() => toggleSection('banco_dados')}
            className="w-full text-left p-5 flex items-center justify-between hover:bg-[#FAF8F5] transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/80 flex items-center justify-center shrink-0 shadow-2xs">
                <Database size={19} />
              </div>
              <div>
                <h2 className="text-base font-serif font-bold text-stone-900">Banco de Dados & Armazenamento</h2>
                <p className="text-xs text-stone-500">Limpar histórico de pedidos, resetar sistema para padrão de fábrica e gerenciar backups</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200 hidden sm:inline-block">
                Gerenciamento de Dados
              </span>
              <div className="w-8 h-8 rounded-lg border border-stone-200 flex items-center justify-center text-stone-500 bg-white">
                {openSections.banco_dados ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </div>
            </div>
          </button>

          {openSections.banco_dados && (
            <div className="p-6 pt-2 border-t border-stone-100 space-y-5">
              {/* Card 1: Limpar Pedidos & Zerar Fila */}
              <div className="p-4 bg-[#FAF8F5] rounded-xl border border-stone-200/80 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-serif font-bold text-stone-900 flex items-center gap-2">
                      <Trash2 size={16} className="text-amber-700" /> Limpar Todos os Pedidos & Reiniciar Contador
                    </h3>
                    <p className="text-xs text-stone-600 leading-relaxed max-w-2xl">
                      Apaga todo o histórico de pedidos (ativos, em preparo, prontos e entregues) de todas as telas (Pedidos, Cozinha, Totem e Desempenho) e reinicia a contagem de números de pedido para <strong>#001</strong>.
                    </p>
                    <p className="text-[11px] text-emerald-700 font-medium">
                      ✓ O cardápio completo (categorias, produtos e adicionais) e as configurações da loja permanecem intactos.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Tem certeza de que deseja limpar todos os pedidos e reiniciar os números de pedido para #001?')) {
                        clearDatabaseKeepMenu();
                        alert('Todos os pedidos foram apagados e o contador de pedidos foi reiniciado para #001 com sucesso!');
                      }
                    }}
                    className="px-4 py-2.5 bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold rounded-lg shadow-2xs transition-colors shrink-0 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={14} />
                    <span>Limpar Pedidos & Zerar Fila</span>
                  </button>
                </div>
              </div>

              {/* Card 1.5: Excluir Todos os Produtos (Zerar Cardápio) */}
              <div className="p-4 bg-orange-50/40 rounded-xl border border-orange-200/80 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-serif font-bold text-orange-950 flex items-center gap-2">
                      <Trash2 size={16} className="text-orange-600" /> Excluir Todos os Produtos (Zerar Cardápio)
                    </h3>
                    <p className="text-xs text-stone-700 leading-relaxed max-w-2xl">
                      Remove completamente todos os produtos cadastrados do cardápio, deixando a lista de produtos vazia. Ideal para quem deseja cadastrar um novo cardápio do zero.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('ATENÇÃO: Deseja excluir TODOS os produtos do cardápio? Esta ação não pode ser desfeita.')) {
                        clearAllProducts();
                        alert('Todos os produtos foram excluídos com sucesso!');
                      }
                    }}
                    className="px-4 py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-lg shadow-2xs transition-colors shrink-0 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={14} />
                    <span>Excluir Todos os Produtos</span>
                  </button>
                </div>
              </div>

              {/* Card 2: Restaurar Banco de Dados Completo (Padrão de Fábrica) */}
              <div className="p-4 bg-red-50/40 rounded-xl border border-red-200/80 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-serif font-bold text-red-950 flex items-center gap-2">
                      <AlertTriangle size={16} className="text-red-600" /> Restaurar Banco de Dados Completo (Padrão de Fábrica)
                    </h3>
                    <p className="text-xs text-stone-700 leading-relaxed max-w-2xl">
                      Restaura todo o sistema para a configuração inicial padrão: recarrega todas as categorias, ingredientes, grupos e produtos padrão com fotos, limpa todos os pedidos e redefine as configurações.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('ATENÇÃO: Deseja restaurar todo o banco de dados para os valores padrão de fábrica? Todas as alterações personalizadas serão redefinidas.')) {
                        resetEntireDatabase();
                        alert('Banco de dados restaurado com sucesso para o padrão de fábrica!');
                        window.location.reload();
                      }
                    }}
                    className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg shadow-2xs transition-colors shrink-0 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={14} />
                    <span>Restaurar Tudo</span>
                  </button>
                </div>
              </div>

              {/* Card 3: Backup & Restauração (Exportar / Importar JSON) */}
              <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-3">
                <div>
                  <h3 className="text-sm font-serif font-bold text-stone-900 flex items-center gap-2">
                    <FileJson size={16} className="text-stone-700" /> Backup e Exportação de Dados (.JSON)
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Faça download de uma cópia de segurança completa de todo o cardápio e configurações, ou importe um arquivo salvo anteriormente.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const json = exportDatabaseBackup();
                      const blob = new Blob([json], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `backup_fastorder_${new Date().toISOString().slice(0, 10)}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="px-4 py-2 bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 text-xs font-bold rounded-lg shadow-2xs transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <Download size={14} />
                    <span>Exportar Backup (.JSON)</span>
                  </button>

                  <label className="px-4 py-2 bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 text-xs font-bold rounded-lg shadow-2xs transition-colors flex items-center gap-2 cursor-pointer">
                    <Upload size={14} />
                    <span>Restaurar de Arquivo Backup (.JSON)</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = (event) => {
                          const content = event.target?.result as string;
                          if (content) {
                            if (window.confirm('Deseja restaurar os dados deste arquivo de backup? As alterações atuais serão substituídas.')) {
                              const success = importDatabaseBackup(content);
                              if (success) {
                                alert('Backup restaurado com sucesso!');
                                window.location.reload();
                              } else {
                                alert('Erro: Arquivo de backup inválido.');
                              }
                            }
                          }
                        };
                        reader.readAsText(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      </form>

      {/* Modal Adicionar / Editar Turno */}
      {isShiftModalOpen && (
        <div className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-stone-200 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
                <Clock size={18} className="text-stone-800" />
                {editingShift ? 'Editar Turno de Trabalho' : 'Novo Turno de Trabalho'}
              </h3>
              <button
                type="button"
                onClick={() => setIsShiftModalOpen(false)}
                className="p-1 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveShift} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Nome do Turno *
                </label>
                <input
                  type="text"
                  value={shiftNome}
                  onChange={(e) => setShiftNome(e.target.value)}
                  placeholder="ex: Turno Almoço, Turno Noturno, Turno Especial Seg/Sex"
                  className="w-full px-3.5 py-2 border border-stone-300 rounded-lg text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900 bg-white"
                  required
                />
              </div>

              {/* Tipo do Turno (Normal vs Especial) */}
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Tipo de Turno
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShiftTipo('normal')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      shiftTipo === 'normal'
                        ? 'border-stone-900 bg-stone-900 text-white shadow-2xs'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <span className="block text-xs font-bold">Turno Normal</span>
                    <span
                      className={`block text-[10px] leading-tight mt-0.5 ${
                        shiftTipo === 'normal' ? 'text-stone-300' : 'text-stone-500'
                      }`}
                    >
                      Exibe o cardápio padrão do estabelecimento.
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShiftTipo('especial')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      shiftTipo === 'especial'
                        ? 'border-amber-600 bg-amber-500 text-white shadow-2xs'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <span className="block text-xs font-bold flex items-center gap-1">
                      ⭐ Turno Especial
                    </span>
                    <span
                      className={`block text-[10px] leading-tight mt-0.5 ${
                        shiftTipo === 'especial' ? 'text-amber-100' : 'text-stone-500'
                      }`}
                    >
                      Exibe SOMENTE os produtos vinculados a este turno.
                    </span>
                  </button>
                </div>
              </div>

              {/* Se for Turno Especial: Seletor de Produtos */}
              {shiftTipo === 'especial' && (
                <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-amber-900">
                      Produtos Ativos neste Turno Especial ({shiftProdutosIds.length} selecionado(s))
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShiftProdutosIds(products.map((p) => p.id))}
                        className="text-[10px] font-bold text-amber-900 hover:underline"
                      >
                        Selecionar Todos
                      </button>
                      <span className="text-amber-300">|</span>
                      <button
                        type="button"
                        onClick={() => setShiftProdutosIds([])}
                        className="text-[10px] font-bold text-stone-500 hover:underline"
                      >
                        Limpar
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] text-amber-800 leading-tight">
                    Apenas os produtos marcados abaixo estarão visíveis no Totem e PDV durante a vigência deste turno especial.
                  </p>

                  <div className="max-h-40 overflow-y-auto space-y-1.5 pt-1 pr-1">
                    {products.map((prod) => {
                      const isSelected = shiftProdutosIds.includes(prod.id);
                      return (
                        <label
                          key={prod.id}
                          className={`flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-white border-amber-400 text-stone-900 shadow-2xs'
                              : 'bg-white/50 border-stone-200 text-stone-600 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {
                                if (isSelected) {
                                  setShiftProdutosIds(shiftProdutosIds.filter((id) => id !== prod.id));
                                } else {
                                  setShiftProdutosIds([...shiftProdutosIds, prod.id]);
                                }
                              }}
                              className="rounded border-amber-400 text-amber-600 focus:ring-amber-500 h-4 w-4"
                            />
                            <span className="font-semibold">{prod.nome}</span>
                          </div>
                          <span className="text-[11px] text-stone-500 font-medium">
                            R$ {prod.preco.toFixed(2).replace('.', ',')}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Informação sobre Colisão de Turnos */}
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 text-[11px] text-stone-600 space-y-1">
                <p className="font-bold text-stone-900 flex items-center gap-1">
                  <AlertCircle size={13} className="text-amber-600" /> Regra de Prioridade em Caso de Sobreposição:
                </p>
                <p className="leading-normal">
                  Se um <strong>Turno Especial</strong> colidir em horário com um <strong>Turno Normal</strong> (ex: Segunda Turno Especial 09:00 - 23:59 e Turno Normal 18:30 - 23:59), durante o período de sobreposição (18:30 às 23:59) o <strong>Turno Normal prevalece</strong> e o Turno Especial é ignorado.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Horário de Início
                  </label>
                  <input
                    type="time"
                    value={shiftHorarioInicio}
                    onChange={(e) => setShiftHorarioInicio(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900 bg-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Horário de Término
                  </label>
                  <input
                    type="time"
                    value={shiftHorarioFim}
                    onChange={(e) => setShiftHorarioFim(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900 bg-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Dias de Funcionamento deste Turno
                </label>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {[
                    { key: 'domingo', label: 'Dom' },
                    { key: 'segunda', label: 'Seg' },
                    { key: 'terca', label: 'Ter' },
                    { key: 'quarta', label: 'Qua' },
                    { key: 'quinta', label: 'Qui' },
                    { key: 'sexta', label: 'Sex' },
                    { key: 'sabado', label: 'Sáb' },
                  ].map(({ key, label }) => {
                    const isChecked = shiftDiasSemana[key as keyof typeof shiftDiasSemana];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          setShiftDiasSemana({
                            ...shiftDiasSemana,
                            [key]: !isChecked,
                          })
                        }
                        className={`py-2 px-1 text-xs font-bold rounded-lg border transition-colors cursor-pointer text-center ${
                          isChecked
                            ? 'bg-stone-900 text-white border-stone-900'
                            : 'bg-stone-50 text-stone-500 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200">
                <span className="text-xs font-semibold text-stone-800">Status do Turno</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shiftAtivo}
                    onChange={(e) => setShiftAtivo(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-stone-900"></div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsShiftModalOpen(false)}
                  className="px-4 py-2 border border-stone-300 rounded-lg text-xs font-semibold text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-stone-900 text-white rounded-lg text-xs font-semibold hover:bg-stone-800 transition-colors shadow-2xs cursor-pointer"
                >
                  Salvar Turno
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Adicionar / Editar Pausa Programada */}
      {isPauseModalOpen && (
        <div className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-stone-200 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
                <Coffee size={18} className="text-amber-700" />
                {editingPause ? 'Editar Pausa Programada' : 'Nova Pausa Programada'}
              </h3>
              <button
                type="button"
                onClick={() => setIsPauseModalOpen(false)}
                className="p-1 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePause} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Título / Motivo da Pausa *
                </label>
                <input
                  type="text"
                  value={pauseTitulo}
                  onChange={(e) => setPauseTitulo(e.target.value)}
                  placeholder="ex: Folga da Segunda, Pausa de Almoço, Manutenção"
                  className="w-full px-3.5 py-2 border border-stone-300 rounded-lg text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900 bg-white"
                  required
                />
              </div>

              {/* Tipo de Pausa */}
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Tipo de Pausa
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPauseTipo('dia_inteiro')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      pauseTipo === 'dia_inteiro'
                        ? 'border-amber-600 bg-amber-50 text-amber-900 ring-1 ring-amber-600'
                        : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    <span className="block text-xs font-bold">Dia Inteiro</span>
                    <span className="block text-[10px] text-stone-500 leading-tight mt-0.5">
                      Pausa todo o expediente no dia
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPauseTipo('intervalo_horario')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      pauseTipo === 'intervalo_horario'
                        ? 'border-purple-600 bg-purple-50 text-purple-900 ring-1 ring-purple-600'
                        : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    <span className="block text-xs font-bold">Intervalo de Horário</span>
                    <span className="block text-[10px] text-stone-500 leading-tight mt-0.5">
                      Pausa ex: 15:00 às 17:00
                    </span>
                  </button>
                </div>
              </div>

              {/* Intervalo de Horário inputs */}
              {pauseTipo === 'intervalo_horario' && (
                <div className="grid grid-cols-2 gap-3 p-3 bg-purple-50/50 rounded-xl border border-purple-200/80">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Horário Início Pausa
                    </label>
                    <input
                      type="time"
                      value={pauseHorarioInicio}
                      onChange={(e) => setPauseHorarioInicio(e.target.value)}
                      className="w-full px-3 py-1.5 border border-stone-300 rounded-lg text-sm text-stone-900 bg-white"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Horário Fim Pausa
                    </label>
                    <input
                      type="time"
                      value={pauseHorarioFim}
                      onChange={(e) => setPauseHorarioFim(e.target.value)}
                      className="w-full px-3 py-1.5 border border-stone-300 rounded-lg text-sm text-stone-900 bg-white"
                      required
                    />
                  </div>
                </div>
              )}

              {/* Frequência */}
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Frequência da Pausa
                </label>
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => setPauseRecorrente(true)}
                    className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      pauseRecorrente
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-50 text-stone-600 border-stone-200'
                    }`}
                  >
                    Recorrente (Semanal)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPauseRecorrente(false)}
                    className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      !pauseRecorrente
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-50 text-stone-600 border-stone-200'
                    }`}
                  >
                    Data Específica
                  </button>
                </div>

                {pauseRecorrente ? (
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      Dia da Semana
                    </label>
                    <select
                      value={pauseDiaSemana}
                      onChange={(e) => setPauseDiaSemana(e.target.value as any)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs font-medium text-stone-900 bg-white"
                    >
                      <option value="todos">Todos os Dias</option>
                      <option value="domingo">Domingo</option>
                      <option value="segunda">Segunda-Feira</option>
                      <option value="terca">Terça-Feira</option>
                      <option value="quarta">Quarta-Feira</option>
                      <option value="quinta">Quinta-Feira</option>
                      <option value="sexta">Sexta-Feira</option>
                      <option value="sabado">Sábado</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      Data Específica da Pausa
                    </label>
                    <input
                      type="date"
                      value={pauseDataEspecifica}
                      onChange={(e) => setPauseDataEspecifica(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs font-medium text-stone-900 bg-white"
                      required
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200">
                <span className="text-xs font-semibold text-stone-800">Status da Pausa</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pauseAtivo}
                    onChange={(e) => setPauseAtivo(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-stone-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsPauseModalOpen(false)}
                  className="px-4 py-2 border border-stone-300 rounded-lg text-xs font-semibold text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-700 text-white rounded-lg text-xs font-semibold hover:bg-amber-800 transition-colors shadow-2xs cursor-pointer"
                >
                  Salvar Pausa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Configuração de Tabela de Entrega (Raio, Tempo, Taxa) */}
      {isDeliveryConfigModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden my-auto">
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-amber-900 via-stone-900 to-amber-950 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Truck size={22} />
                </div>
                <div>
                  <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                    Configuração de Raio, Tempo e Taxa de Entrega
                  </h3>
                  <p className="text-xs text-amber-200/80">
                    Defina o raio de atendimento da loja (km), o tempo estimado (min) e a taxa (R$)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDeliveryConfigModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-stone-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Map Bar Header inside Modal */}
            <div className="p-3.5 bg-amber-50 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 text-xs text-amber-950">
                <MapPin size={16} className="text-[#D94B2B] shrink-0" />
                <span className="font-bold">Loja Centralizada:</span>
                <span className="font-medium text-amber-900 truncate max-w-md">
                  {enderecoLoja || 'Av. Ana Costa, 123 - Gonzaga, Santos - SP'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (confirm('Deseja restaurar a tabela padrão inicial de 30 raios e taxas?')) {
                      setDeliveryTiers([...DEFAULT_DELIVERY_TIERS]);
                    }
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-stone-100 text-stone-700 font-bold text-xs rounded-lg border border-stone-300 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <RotateCcw size={13} className="text-amber-700" />
                  <span>Restaurar Padrão (30 Raios)</span>
                </button>
              </div>
            </div>

            {/* Search & Actions Bar */}
            <div className="p-4 bg-stone-50 border-b border-stone-200 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
              <div className="relative w-full sm:w-72">
                <Search size={15} className="absolute left-3 top-2.5 text-stone-400" />
                <input
                  type="text"
                  value={tierFilterQuery}
                  onChange={(e) => setTierFilterQuery(e.target.value)}
                  placeholder="Filtrar por km ou valor..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-stone-300 text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto">
                <span className="text-xs font-bold text-stone-600">
                  {deliveryTiers.length} faixas cadastradas
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const last = deliveryTiers[deliveryTiers.length - 1];
                    const nextKm = last ? Math.round((last.distanciaKm + 0.5) * 10) / 10 : 1.0;
                    const nextTime = last ? last.tempoMin + 2 : 35;
                    const nextFee = last ? last.taxa + 1.0 : 3.99;
                    setDeliveryTiers((prev) => [
                      ...prev,
                      { distanciaKm: nextKm, tempoMin: nextTime, taxa: nextFee },
                    ]);
                  }}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Adicionar Faixa</span>
                </button>
              </div>
            </div>

            {/* Modal Body: Table of Tiers */}
            <div className="p-4 overflow-y-auto flex-1 space-y-2">
              <div className="rounded-xl border border-stone-200 overflow-hidden bg-white shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-100 text-stone-700 font-extrabold uppercase text-[10px] tracking-wider border-b border-stone-200 sticky top-0 z-10">
                    <tr>
                      <th className="px-3 py-3 w-12 text-center">#</th>
                      <th className="px-4 py-3">Raio (km)</th>
                      <th className="px-4 py-3">Tempo Estimado (min)</th>
                      <th className="px-4 py-3">Taxa de Entrega (R$)</th>
                      <th className="px-3 py-3 w-16 text-center">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 text-stone-900 font-medium">
                    {deliveryTiers
                      .map((tier, originalIdx) => ({ tier, originalIdx }))
                      .filter(({ tier }) => {
                        if (!tierFilterQuery.trim()) return true;
                        const q = tierFilterQuery.toLowerCase();
                        return (
                          tier.distanciaKm.toString().includes(q) ||
                          tier.tempoMin.toString().includes(q) ||
                          tier.taxa.toString().includes(q)
                        );
                      })
                      .map(({ tier, originalIdx }) => (
                        <tr key={originalIdx} className="hover:bg-amber-50/40 transition-colors">
                          <td className="px-3 py-2 text-center text-stone-400 font-bold text-[11px]">
                            {originalIdx + 1}
                          </td>
                          <td className="px-4 py-2">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step="0.1"
                                min="0.1"
                                value={tier.distanciaKm}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0;
                                  setDeliveryTiers((prev) =>
                                    prev.map((t, i) => (i === originalIdx ? { ...t, distanciaKm: val } : t))
                                  );
                                }}
                                className="w-24 px-2.5 py-1.5 rounded-lg border border-stone-300 font-extrabold text-stone-900 text-xs focus:ring-2 focus:ring-amber-500 bg-white"
                              />
                              <span className="text-xs text-stone-500 font-bold">km</span>
                            </div>
                          </td>
                          <td className="px-4 py-2">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step="1"
                                min="1"
                                value={tier.tempoMin}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value) || 0;
                                  setDeliveryTiers((prev) =>
                                    prev.map((t, i) => (i === originalIdx ? { ...t, tempoMin: val } : t))
                                  );
                                }}
                                className="w-24 px-2.5 py-1.5 rounded-lg border border-stone-300 font-bold text-stone-900 text-xs focus:ring-2 focus:ring-amber-500 bg-white"
                              />
                              <span className="text-xs text-stone-500 font-medium">min</span>
                            </div>
                          </td>
                          <td className="px-4 py-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-extrabold text-amber-900">R$</span>
                              <input
                                type="number"
                                step="0.10"
                                min="0"
                                value={tier.taxa}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0;
                                  setDeliveryTiers((prev) =>
                                    prev.map((t, i) => (i === originalIdx ? { ...t, taxa: val } : t))
                                  );
                                }}
                                className="w-28 px-2.5 py-1.5 rounded-lg border border-stone-300 font-black text-amber-950 text-xs focus:ring-2 focus:ring-amber-500 bg-white"
                              />
                            </div>
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setDeliveryTiers((prev) => prev.filter((_, i) => i !== originalIdx));
                              }}
                              className="p-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              title="Remover faixa"
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-stone-50 border-t border-stone-200 flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (confirm('Deseja restaurar a tabela padrão inicial?')) {
                    setDeliveryTiers([...DEFAULT_DELIVERY_TIERS]);
                  }
                }}
                className="px-3.5 py-2 text-stone-600 hover:text-stone-900 text-xs font-bold hover:bg-stone-200/60 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <RotateCcw size={14} />
                <span>Restaurar Padrão</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsDeliveryConfigModalOpen(false)}
                  className="px-4 py-2 border border-stone-300 hover:bg-stone-100 text-stone-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateSettings({
                      ...settings,
                      deliveryTiers,
                    });
                    setIsDeliveryConfigModalOpen(false);
                    alert('Configurações de entrega atualizadas e salvas com sucesso!');
                  }}
                  className="px-5 py-2 bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs rounded-xl shadow-md transition-colors cursor-pointer flex items-center gap-1.5 active:scale-98"
                >
                  <Save size={15} />
                  <span>Salvar Alterações</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

