export type OrderStatus = 'Aguardando Pagamento' | 'Pago' | 'Preparando' | 'Pronto' | 'Saiu para Entrega' | 'Entregue' | 'Cancelado';

export type PaymentMethod = 'PIX' | 'Caixa' | 'Dinheiro' | 'Credito' | 'Debito' | 'Cartao' | (string & {});

export interface Category {
  id: string;
  nome: string;
  imagem: string;
  display_order: number;
  ativa: boolean;
}

export interface Ingredient {
  id: string;
  nome: string;
  removivel: boolean;
  ativo: boolean;
  grupoId?: string; // If null/undefined, it's a standard default removable ingredient
  precoAdicional: number;
  display_order?: number;
}

export interface ComplementGroup {
  id: string;
  nome: string;
  descricao?: string;
  minimo: number;
  maximo: number;
  obrigatorio: boolean;
  ativo: boolean; // Chave geral do grupo
  ativoBalcao?: boolean; // Balcão / Totem / PDV (padrão: true)
  ativoDelivery?: boolean; // Cardápio Delivery (padrão: true)
  ativoMarketplace?: boolean; // Marketplace (iFood) (padrão: true)
  finalPedido?: boolean; // Se true, este grupo é oferecido na sacola / finalização do pedido (ex: Deseja talher? Deseja sachê?)
  display_order?: number;
}

export type ItemAlertaEsquecimentoIcone = 'bebida' | 'talher' | 'sobremesa' | 'molho' | 'gelo' | 'aviso';

export type ProductChannel = 'balcao' | 'delivery' | 'marketplace';

export interface ComboItemConfig {
  id: string; // ID único desta entrada no combo (permite adicionar o mesmo produto mais de uma vez se desejar)
  produtoId: string; // ID do produto já cadastrado vinculado ao combo
  quantidade: number; // Quantidade deste item no combo (ex: 1x, 2x)
  usarComplementos: boolean; // true = usa os grupos de complementos do produto vinculado; false = somente o item principal
  obrigatorio?: boolean;
  tituloPersonalizado?: string;
  permitirRemoverIngredientes?: boolean; // true (padrão) = permite remover ingredientes padrão do item
  gruposComplementosAtivosIds?: string[]; // Se definido, filtra quais grupos de complementos do produto vinculado serão exibidos no combo
}

export interface ComboChoiceOption {
  id: string;
  produtoId: string; // ID do produto cadastrado no cardápio (ou ID do complemento / item criado no combo)
  nome: string;
  descricao?: string;
  imagem?: string;
  precoAdicional: number; // Valor adicional caso o cliente escolha este produto no combo (0 = incluso no valor do combo)
  ativo: boolean;
  origemTipo?: 'produto' | 'complemento' | 'novo';
  grupoComplementoId?: string;
}

export interface ComboChoiceGroup {
  id: string;
  nome: string; // Ex: "Escolha o Lanche - I", "Escolha sua bebida - I"
  descricao?: string;
  minimo: number; // Quantidade mínima obrigatória (ex: 1)
  maximo: number; // Quantidade máxima permitida (ex: 1, 2...)
  obrigatorio: boolean; // Se o cliente é obrigado a escolher nesta etapa
  ativo: boolean;
  opcoes: ComboChoiceOption[];
  precoEtapaPadrao?: number;
  grupoComplementoOrigemId?: string;
}

export interface Product {
  id: string;
  nome: string;
  descricao: string;
  preco: number; // Preço base / Balcão (mantido para compatibilidade)
  precoBalcao?: number; // Preço específico no Balcão / Totem / PDV
  precoDelivery?: number; // Preço específico no Cardápio Delivery
  precoMarketplace?: number; // Preço específico nos Marketplaces (iFood, etc.)
  codigoPdv?: string; // Código PDV (External Code / SKU) para integração nos Marketplaces (iFood)
  imagem: string;
  categoriaId: string;
  ingredientesPadraoIds: string[];
  gruposComplementosIds: string[];
  tempoPreparo: number; // minutes
  ativo: boolean; // Chave geral do produto
  ativoBalcao?: boolean; // Disponível no Balcão / Totem (padrão: true)
  ativoDelivery?: boolean; // Disponível no Delivery (padrão: true)
  ativoMarketplace?: boolean; // Disponível nos Marketplaces / iFood (padrão: true)
  destaque: boolean;
  turnosIds?: string[]; // IDs dos turnos (normais ou especiais) aos quais este produto está vinculado
  permiteMeiaMeia?: boolean; // Permite escolher pizza 2 sabores (meio a meio)
  categoriaMeiaMeiaId?: string; // ID da categoria onde buscar sabores da outra metade (opcional)
  alertaEsquecimento?: boolean; // Item com atenção especial / passível de esquecimento (bebida, talher, sobremesa...)
  iconeEsquecimento?: ItemAlertaEsquecimentoIcone; // Ícone P&B para impressão e alerta visual
  isCombo?: boolean; // Se true, este produto é um Combo formado por outros produtos cadastrados
  comboItens?: ComboItemConfig[]; // Lista de produtos fixos que compõem este combo
  itensCombo?: ComboItemConfig[]; // Alias legado para comboItens
  comboGrupos?: ComboChoiceGroup[]; // Etapas/Grupos de escolha onde o cliente escolhe os produtos do combo
  display_order?: number;
}

export interface SelectedComplement {
  grupoId: string;
  grupoNome: string;
  ingredienteId: string;
  ingredienteNome: string;
  preco: number;
  quantidade?: number;
  nome?: string;
}

export interface SelectedComboSubItem {
  comboItemId: string; // Referência ao ComboItemConfig.id ou ComboChoiceOption.id
  grupoId?: string; // Referência ao ComboChoiceGroup.id
  grupoNome?: string; // Nome da etapa (ex: "Escolha o Lanche - I")
  precoAdicional?: number; // Valor adicional deste item escolhido na etapa do combo
  produtoId: string;
  nomeProduto: string;
  quantidade: number;
  usarComplementos: boolean;
  ingredientesRemovidos: string[];
  complementosSelecionados: SelectedComplement[];
}

export interface PizzaHalfInfo {
  produtoId: string;
  nome: string;
  precoOriginal: number;
  ingredientesRemovidos?: string[];
}

export interface OrderItem {
  id: string;
  produtoId: string;
  codigoPdv?: string;
  nomeProduto: string;
  precoUnitario: number;
  quantidade: number;
  ingredientesRemovidos: string[]; // names of removed default ingredients
  complementosSelecionados: SelectedComplement[];
  observacao?: string;
  isMeiaMeia?: boolean;
  meia1?: PizzaHalfInfo;
  meia2?: PizzaHalfInfo;
  tipoCalculoMeia?: 'maior_valor' | 'media';
  isCombo?: boolean;
  comboSubItens?: SelectedComboSubItem[];
  alertaEsquecimento?: boolean;
  iconeEsquecimento?: ItemAlertaEsquecimentoIcone;
}

export type MotivoComplemento = 'Erro da Cozinha' | 'Erro do Entregador' | 'Erro no Atendimento' | 'Outro';

export interface ComplementoInfo {
  motivo: MotivoComplemento;
  relato: string;
  pagarEntrega: boolean;
  novaTaxaEntrega: number;
  entregadorAnteriorId?: string;
  entregadorAnteriorNome?: string;
  entregadorComplementoId?: string;
  entregadorComplementoNome?: string;
  dataHoraAbertura: string;
  pedidoOrigemId?: string;
  pedidoOrigemSenha?: string;
}

export interface Order {
  id: string;
  senha: string; // e.g. '#012'
  codigoLocalizador?: string; // Código localizador aleatório de 8 dígitos para o entregador escanear/digitar
  cliente: string;
  whatsapp?: string;
  telefone?: string;
  trackingToken?: string;
  itens: OrderItem[];
  complementosPedido?: SelectedComplement[]; // Complementos específicos de final de pedido / sacola (sachês, talheres, etc.)
  total: number;
  metodoPagamento: PaymentMethod;
  formaPagamentoDetalhe?: string; // e.g. 'Dinheiro', 'Cartão de Crédito', 'Cartão de Débito', 'PIX Caixa', 'PIX Delivery', 'Pagamento PIX Transferência'
  pixCopiaECola?: string;
  pixQrCodeBase64?: string;
  pixPaymentId?: string;
  pixTransferenciaInfo?: {
    chave: string;
    nome: string;
    banco: string;
  };
  status: OrderStatus;
  noPainel?: boolean;
  pagamentoPendente?: boolean;
  tipoPedido?: 'delivery' | 'retirada' | 'balcao';
  saiuParaEntrega?: boolean;
  prontoCozinha?: boolean;
  motivoCancelamento?: string;
  enderecoEntrega?: {
    rua: string;
    numero: string;
    bairro: string;
    cidade?: string;
    cep?: string;
    complemento?: string;
    referencia?: string;
    taxaEntrega: number;
    latitude?: number;
    longitude?: number;
  };
  origem?: 'cardapio' | 'ifood' | 'pdv' | 'whatsapp';
  ifoodOrderId?: string;
  ifoodDisplayId?: string;
  ifoodStatus?: string;
  ifoodDetails?: IfoodOrderDetails;
  trocoPara?: string;
  isAgendado?: boolean;
  agendadoPara?: string; // e.g. "19:30" or "Hoje às 19:30"
  deliveryDriverId?: string;
  deliveryRouteOrder?: number;
  deliveryPaidToDriver?: boolean;
  mensagensChat?: OrderChatMessage[];
  chatMessages?: Array<{ id: string; sender: 'cliente' | 'operador' | 'sistema'; text: string; timestamp: string; read?: boolean }>;
  solicitacaoCancelamento?: {
    motivo: string;
    dataHora: string;
    status: 'pendente' | 'aceito' | 'recusado';
  };
  cancellationRequest?: {
    motivo: string;
    data: string;
    status: 'pendente' | 'aprovado' | 'recusado';
  };
  trocaFormaPagamento?: {
    formaAntiga: string;
    novaForma: string;
    novoTroco?: string;
    dataHora: string;
    visualizado?: boolean;
  };
  isComplemento?: boolean;
  tagComplemento?: string; // e.g. "COMPLEMENTO"
  complementoInfo?: ComplementoInfo;
  statusComplemento?: 'complemento_aberto' | 'concluido';
  complementoFilhoId?: string;
  complementoFilhoSenha?: string;
  dataCriacao: string;
  dataAtualizacao: string;
  updatedAtMs?: number;
}

export interface OrderChatMessage {
  id: string;
  remetente: 'cliente' | 'operador';
  nomeRemetente: string;
  texto: string;
  dataHora: string;
  lida?: boolean;
}

export interface DeliveryDriver {
  id: string;
  nome: string;
  telefone: string;
  token: string;
  ativo: boolean;
  permissaoVerProntos?: boolean; // Permissão concedida pelo admin para ver pedidos prontos para coleta
  exibirTaxaDuranteEntrega?: boolean; // Se deve exibir a taxa ao entregador enquanto realiza a rota (se falso, somente no histórico após concluir)
  ultimaLocalizacao?: {
    lat: number;
    lng: number;
    timestamp: number;
    velocidade?: number;
    enderecoAproximado?: string;
  };
}

export interface ShiftItem {
  id: string;
  nome: string;
  tipo?: 'normal' | 'especial'; // 'normal' (padrão) ou 'especial' (para produtos específicos)
  ativo: boolean;
  horarioInicio: string; // e.g. "18:30"
  horarioFim: string; // e.g. "00:30"
  diasSemana: {
    domingo: boolean;
    segunda: boolean;
    terca: boolean;
    quarta: boolean;
    quinta: boolean;
    sexta: boolean;
    sabado: boolean;
  };
  produtosIds?: string[]; // IDs dos produtos selecionados para este turno
}

export interface ScheduledPause {
  id: string;
  titulo: string;
  tipo: 'dia_inteiro' | 'intervalo_horario';
  recorrente: boolean;
  diaSemana?: 'todos' | 'domingo' | 'segunda' | 'terca' | 'quarta' | 'quinta' | 'sexta' | 'sabado';
  dataEspecifica?: string; // YYYY-MM-DD
  horarioInicio?: string; // e.g. "15:00"
  horarioFim?: string; // e.g. "17:00"
  ativo: boolean;
}

export type ShiftPauseDurationType = '15min' | '30min' | '1h' | '12h' | '24h' | 'indefinido';

export interface ShiftActivePause {
  ativo: boolean;
  tipoDuracao: ShiftPauseDurationType;
  iniciadoEm: string; // ISO string
  terminaEm?: string | null; // ISO string (null if 'indefinido')
  motivo?: string;
  pausadoPor?: string;
}

export interface ShiftSettings {
  ativo: boolean;
  horarioInicio: string; // e.g. "18:30"
  horarioFim: string; // e.g. "00:30"
  diasSemana: {
    domingo: boolean;
    segunda: boolean;
    terca: boolean;
    quarta: boolean;
    quinta: boolean;
    sexta: boolean;
    sabado: boolean;
  };
  turnos?: ShiftItem[];
  pausasProgramadas?: ScheduledPause[];
  pausaAtual?: ShiftActivePause | null; // Pausa rápida iniciada nos PDVs
}

export interface TotemPrinterSettings {
  modo: 'botao' | 'automatica' | 'desativado';
  impressora: string;
}

export interface PedidosPrinterSettings {
  modo: 'botao' | 'automatica' | 'desativado';
  impressora: string;
  imprimirAutoPdv?: boolean;
}

export interface CozinhaPrinterSettings {
  modo: 'botao' | 'automatica' | 'desativado';
  impressora: string;
  ocultarValores?: boolean;
  alertaSonoro?: boolean;
}

export interface PrinterSettings {
  totem: TotemPrinterSettings;
  pedidos: PedidosPrinterSettings;
  cozinha: CozinhaPrinterSettings;
}

export type SystemPermission =
  | 'dashboard'
  | 'desempenho'
  | 'products'
  | 'orders'
  | 'settings'
  | 'users'
  | 'manual'
  | 'totem'
  | 'cozinha'
  | 'painel'
  | 'entregador'
  | 'delivery'
  | 'pdv'
  | 'raios'
  | 'multitenant';

export interface TenantCompany {
  id: string;
  slug: string;
  nome: string;
  responsavel?: string;
  whatsappContato?: string;
  documento?: string;
  plano?: 'mensal' | 'trimestral' | 'anual' | 'vitalicio' | 'teste';
  valorMensalidade?: number;
  vencimento?: string;
  diaVencimento?: number;
  proximoVencimento?: string; // YYYY-MM-DD
  statusFinanceiro?: 'em_dia' | 'pendente' | 'atrasado' | 'isento';
  diasAtraso?: number;
  ultimoPagamentoEm?: string;
  ultimoValorPago?: number;
  motivoBloqueio?: string;
  ativo: boolean;
  criadoEm: string;
  observacoes?: string;
  isDefault?: boolean;
  stats?: {
    totalProducts: number;
    totalOrders: number;
    ordersToday: number;
    whatsappStatus: 'disconnected' | 'connecting' | 'qr_ready' | 'connected';
    ifoodAtivo: boolean;
    updatedAt?: number;
    deliveryToken?: string;
    totemToken?: string;
    cozinhaToken?: string;
    painelToken?: string;
    entregadoresToken?: string;
  };
}

export interface SaasInvoiceRecord {
  id: string;
  tenantSlug: string;
  tenantNome: string;
  referencia: string;
  valor: number;
  vencimento: string;
  status: 'pendente' | 'pago' | 'cancelado';
  metodoPagamento?: 'pix_mercadopago' | 'pix_manual' | 'dinheiro' | 'transferencia' | 'cartao';
  criadoEm: string;
  pagoEm?: string;
  mpPaymentId?: string;
  pixQrCode?: string;
  pixQrCodeBase64?: string;
  observacao?: string;
}

export interface SaasCentralSettings {
  nomePlataforma: string;
  whatsappSuporte: string;
  mercadoPagoAccessToken: string;
  mercadoPagoPublicKey?: string;
  pixChave?: string;
  pixFavorecido?: string;
  pixBanco?: string;
  valorMensalidadePadrao: number;
  diaVencimentoPadrao: number;
  bloqueioAutomaticoInadimplencia: boolean;
  diasToleranciaAtraso: number;
  desbloqueioAutomaticoAposPagamento: boolean;
  permitirPagamentoNaTelaDeBloqueio: boolean;
  mensagemCobrancaWhatsapp: string;
}

export interface ServerPerformanceStats {
  memoryRssMb: number;
  memoryHeapUsedMb: number;
  memoryHeapTotalMb: number;
  uptimeSeconds: number;
  activeTenantsCount: number;
  totalTenantsCount: number;
  connectedWhatsappCount: number;
  nodeVersion: string;
  platform: string;
}

export interface ManagerAlertSettings {
  pausaTurno?: boolean;
  pausaProduto?: boolean;
  cancelamentoPedido?: boolean;
  sangriaFechamentoCaixa?: boolean;
}

export interface AppUser {
  id: string;
  nome: string;
  username: string;
  password: string;
  role: 'admin' | 'operador';
  ativo: boolean;
  permissoes: SystemPermission[];
  criadoEm: string;
  ultimoAcesso?: string;
  whatsapp?: string; // Número de WhatsApp para contato e alertas operacionais
  alertasGerente?: ManagerAlertSettings; // Checkboxes de alertas automáticos do gerente
}

export interface DeliveryRadiusTier {
  distanciaKm: number;
  tempoMin: number;
  taxa: number;
  cor?: string; // Cor visual do aro no mapa (ex: #F59E0B, #10B981, #EF4444)
  nome?: string; // Nome customizado do aro (ex: "Aro 1 (Até 1 km)")
}

export type DeliveryZoneMode = 'aros' | 'hexagono' | 'hibrido';

export interface DeliveryHexagonZone {
  id: string;
  nome: string; // Nome da zona (ex: "Zona Norte - Difícil Acesso", "Comunidade / Morro", "Setor Industrial")
  descricao?: string; // Detalhe da dificuldade regional (ex: "Ladeiras íngremes e trânsito intenso")
  lat: number; // Coordenada central (latitude)
  lon: number; // Coordenada central (longitude)
  raioKm: number; // Raio do hexágono em KM
  taxa: number; // Valor da taxa (R$)
  tipoPreco: 'fixo' | 'adicional'; // 'fixo' = cobra esta taxa; 'adicional' = taxa do aro + adicional
  tempoMin?: number; // Tempo estimado em minutos (ex: 50 min)
  bloqueado?: boolean; // Se verdadeiro, não realiza entregas nesta zona
  cor: string; // Cor do hexágono no mapa
  ativa: boolean;
  distanciaKm?: number; // Distância do centro da loja em KM
  aroOrigem?: string; // Identificador ou nome do aro concêntrico de origem
  taxaOriginalAro?: number; // Preço original herdado do aro correspondente
}

export interface StoreSettings {
  nomeLoja: string;
  enderecoLoja?: string;
  telefoneLoja?: string;
  logoUrl?: string;
  bannerUrl?: string;
  contadorSenha: number;
  mercadoPagoToken: string;
  whatsappAtivo: boolean;
  whatsappMsgNovoPedido?: boolean;
  whatsappMsgPreparo?: boolean;
  whatsappMsgSaiuEntrega?: boolean;
  whatsappMsgPronto?: boolean;
  whatsappMsgConcluido?: boolean;
  whatsappMsgCancelado?: boolean;
  whatsappTextoNovoPedido?: string;
  whatsappTextoPreparo?: string;
  whatsappTextoSaiuEntrega?: string;
  whatsappTextoPronto?: string;
  whatsappTextoConcluido?: string;
  whatsappTextoCancelado?: string;
  evolutionApiUrl?: string;
  evolutionApiKey?: string;
  evolutionInstance?: string;
  tempoPreparoMinutos?: number;
  pedidoMinimo?: number;
  permitirPreparoAntesPagamento: boolean;
  caixaAceitaPix: boolean;
  caixaAceitaDinheiro: boolean;
  caixaAceitaCredito: boolean;
  caixaAceitaDebito: boolean;
  totemAceitaPix?: boolean;
  totemAceitaPagarNoCaixa?: boolean;
  totemTempoInatividadeMinutos?: number;
  totemToken?: string;
  cozinhaToken?: string;
  painelToken?: string;
  entregadoresToken?: string;
  deliveryToken?: string;
  deliveryDrivers?: DeliveryDriver[];
  deliveryExibirTaxaDuranteEntrega?: boolean; // Padrão global se a taxa de entrega deve ser exibida durante a rota ou apenas após conclusão
  deliveryAceitaPix?: boolean;
  deliveryAceitaPixTransferencia?: boolean;
  whatsappNotificationNumber?: string;
  pixTransferenciaAtivo?: boolean;
  pixTransferenciaChave?: string;
  pixTransferenciaNome?: string;
  pixTransferenciaBanco?: string;
  imprimirAoCriar?: boolean;
  deliveryAceitaDinheiro?: boolean;
  deliveryAceitaCredito?: boolean;
  deliveryAceitaDebito?: boolean;
  deliveryAlertaFormaPagamentoItinerario?: boolean; // Ligar alerta de forma de pagamento no itinerário (maquininha 1x por itinerário, troco em todos os pedidos)
  deliveryModoRetiradaAtivo?: boolean;
  deliveryTaxaFixa?: number;
  deliveryTempoEstimado?: string;
  deliveryAceitaAgendamento?: boolean;
  deliveryMinutosAposAberto?: number;
  deliveryMinutosAntesFechar?: number;
  deliveryTiers?: DeliveryRadiusTier[];
  deliveryModoZonas?: DeliveryZoneMode; // 'aros' | 'hexagono' | 'hibrido'
  deliveryHexagons?: DeliveryHexagonZone[]; // Zonas hexagonais de precificação diferenciada
  lojaLat?: number;
  lojaLon?: number;
  autoPreencherEndereco?: boolean;
  pdvAdicionarSemVariacaoUmClique?: boolean;
  pdvBuscarClientePorNomeEmBranco?: boolean;
  alertaSonoroCozinha?: boolean;
  alertaSonoroPixPendente?: boolean;
  tipoAlertaSonoro?: OrderSoundAlertType; // 'chime_classico' | 'ding_dong' | 'marimba_delivery' | 'telefone_antigo'
  imprimirAutoPdv?: boolean;
  regraCalculoMeiaMeia?: 'maior_valor' | 'media'; // Como calcular o preço da pizza 2 sabores
  turno?: ShiftSettings;
  impressoras?: PrinterSettings;
  gruposPausa?: PauseGroup[];
  ifood?: IfoodSettings;
  ifoodExtension?: IfoodExtensionSettings;
  destaquesModo?: DestaquesModo;
  destaquesQtdSelecionados?: number;
  destaquesQtdFallback?: number;
}

export type DestaquesModo = 'somente_selecionados' | 'selecionados_com_fallback' | 'fallback_sozinho';

export interface IfoodExtensionSettings {
  connected?: boolean;
  lastSyncAt?: number;
  totalCaptured?: number;
  lastOrderId?: string;
  lastDisplayId?: string;
}

export type OrderSoundAlertType = 'chime_classico' | 'ding_dong' | 'marimba_delivery' | 'telefone_antigo' | 'bip_urgente';

export interface IfoodSettings {
  ativo: boolean;
  ambiente: 'sandbox' | 'production';
  clientId: string;
  clientSecret: string;
  merchantId: string;
  autoConfirmarPedidos?: boolean;
  pollingIntervalSeconds?: number;
  ultimoPolling?: string;
  statusConexao?: 'conectado' | 'desconectado' | 'erro' | 'pendente';
  mensagemErro?: string;
  merchantNome?: string;
}

export interface IfoodOrderDetails {
  orderId: string;
  displayId: string;
  createdAt: string;
  orderTiming?: 'IMMEDIATE' | 'SCHEDULED';
  deliveryBy?: 'MERCHANT' | 'IFOOD';
  customer?: {
    id?: string;
    name: string;
    phone?: string;
    documentNumber?: string;
  };
  deliveryAddress?: {
    streetName: string;
    streetNumber: string;
    formattedAddress?: string;
    neighborhood: string;
    complement?: string;
    reference?: string;
    postalCode?: string;
    city?: string;
    state?: string;
    coordinates?: {
      latitude: number;
      longitude: number;
    };
  };
  payments?: {
    prepaid: boolean;
    pending?: number;
    methods?: Array<{
      value: number;
      currency?: string;
      method: string;
      type: 'ONLINE' | 'OFFLINE';
      card?: {
        brand: string;
      };
    }>;
  };
  rawStatus?: string;
}

export interface PauseGroup {
  id: string;
  nome: string;
  descricao?: string;
  cor?: 'amber' | 'red' | 'blue' | 'emerald' | 'purple' | 'stone';
  produtosIds: string[];
  complementosIds: string[];
  criadoEm?: string;
}
