export type OrderStatus = 'Aguardando Pagamento' | 'Pago' | 'Preparando' | 'Pronto' | 'Entregue' | 'Cancelado';

export type PaymentMethod = 'PIX' | 'Caixa';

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
}

export interface ComplementGroup {
  id: string;
  nome: string;
  descricao?: string;
  minimo: number;
  maximo: number;
  obrigatorio: boolean;
  ativo: boolean;
}

export interface Product {
  id: string;
  nome: string;
  descricao: string;
  preco: number;
  imagem: string;
  categoriaId: string;
  ingredientesPadraoIds: string[];
  gruposComplementosIds: string[];
  tempoPreparo: number; // minutes
  ativo: boolean;
  destaque: boolean;
  turnosIds?: string[]; // IDs dos turnos (normais ou especiais) aos quais este produto está vinculado
}

export interface SelectedComplement {
  grupoId: string;
  grupoNome: string;
  ingredienteId: string;
  ingredienteNome: string;
  preco: number;
}

export interface OrderItem {
  id: string;
  produtoId: string;
  nomeProduto: string;
  precoUnitario: number;
  quantidade: number;
  ingredientesRemovidos: string[]; // names of removed default ingredients
  complementosSelecionados: SelectedComplement[];
  observacao?: string;
}

export interface Order {
  id: string;
  senha: string; // e.g. '#012'
  cliente: string;
  whatsapp?: string;
  itens: OrderItem[];
  total: number;
  metodoPagamento: PaymentMethod;
  formaPagamentoDetalhe?: string; // e.g. 'Dinheiro', 'Cartão de Crédito', 'Cartão de Débito', 'PIX Caixa', 'PIX Delivery'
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
    taxaEntrega: number;
  };
  trocoPara?: string;
  isAgendado?: boolean;
  agendadoPara?: string; // e.g. "19:30" or "Hoje às 19:30"
  dataCriacao: string;
  dataAtualizacao: string;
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

export interface DeliveryRadiusTier {
  distanciaKm: number;
  tempoMin: number;
  taxa: number;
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
  evolutionApiUrl: string;
  evolutionApiKey: string;
  evolutionInstance: string;
  tempoPreparoMinutos?: number;
  permitirPreparoAntesPagamento: boolean;
  caixaAceitaPix: boolean;
  caixaAceitaDinheiro: boolean;
  caixaAceitaCredito: boolean;
  caixaAceitaDebito: boolean;
  totemAceitaPix?: boolean;
  totemAceitaPagarNoCaixa?: boolean;
  totemTempoInatividadeMinutos?: number;
  deliveryAceitaPix?: boolean;
  deliveryAceitaDinheiro?: boolean;
  deliveryAceitaCredito?: boolean;
  deliveryAceitaDebito?: boolean;
  deliveryModoRetiradaAtivo?: boolean;
  deliveryTaxaFixa?: number;
  deliveryTempoEstimado?: string;
  deliveryAceitaAgendamento?: boolean;
  deliveryMinutosAposAberto?: number;
  deliveryMinutosAntesFechar?: number;
  deliveryTiers?: DeliveryRadiusTier[];
  autoPreencherEndereco?: boolean;
  pdvAdicionarSemVariacaoUmClique?: boolean;
  pdvBuscarClientePorNomeEmBranco?: boolean;
  alertaSonoroCozinha?: boolean;
  imprimirAutoPdv?: boolean;
  turno?: ShiftSettings;
  impressoras?: PrinterSettings;
}
