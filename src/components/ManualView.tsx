import React from 'react';
import {
  LayoutDashboard,
  TrendingUp,
  Folder,
  Package,
  Layers,
  Utensils,
  ClipboardList,
  Settings,
  Monitor,
  ChefHat,
  Bell,
  Bike,
  Lock,
  Lightbulb,
  ShieldCheck,
  Printer,
  DollarSign,
} from 'lucide-react';

export const ManualView: React.FC = () => {
  const sections = [
    {
      icon: <LayoutDashboard className="text-blue-500" size={24} />,
      title: 'Dashboard Geral',
      subtitle: 'Visão panorâmica em tempo real da operação do estabelecimento.',
      points: [
        'Exibe indicadores cruciais do dia: quantidade de pedidos, faturamento total, ticket médio e produtos ativos.',
        'Acompanhamento visual do status dos pedidos em tempo real (aguardando pagamento, em preparo, prontos e entregues).',
        'Lista os pedidos mais recentes com senha, nome do cliente, valor total, método de pagamento e horário.',
        'Permite identificar gargalos de atendimento e fluxo de balcão instantaneamente.',
      ],
    },
    {
      icon: <TrendingUp className="text-emerald-600" size={24} />,
      title: 'Desempenho e Relatórios',
      subtitle: 'Análise avançada de vendas, horários de pico, tráfego e cancelamentos.',
      points: [
        'Métricas consolidadas de desempenho diário, semanal e mensal com comparativo de ganhos e perdas.',
        'Análise da Loja: ranking de vendas por categoria e produto mais vendido.',
        'Gráficos de Curva de Faturamento e fluxo de pedidos por faixa horária (00h às 24h) e dias da semana.',
        'Análise de Tráfego do Totem: funil de conversão (visitas, carrinhos iniciados e pedidos concluídos) e taxa de cancelamentos.',
      ],
    },
    {
      icon: <Folder className="text-amber-500" size={24} />,
      title: 'Categorias de Produtos',
      subtitle: 'Organização estruturada do cardápio exibido no Totem e Delivery.',
      points: [
        'Cadastro de categorias (ex: Lanches, Bebidas, Sobremesas, Combos, Porções).',
        'Controle de ordem de exibição (display_order) para priorizar itens no cardápio do cliente.',
        'Chave de ativação rápida: oculte categorias inteiras no Totem sem precisar excluí-las.',
        'Adição de imagens ilustrativas para tornar a navegação visual e atrativa.',
      ],
    },
    {
      icon: <Package className="text-purple-500" size={24} />,
      title: 'Catálogo de Produtos',
      subtitle: 'Cadastro detalhado de itens comercializados.',
      points: [
        'Definição de nome, descrição detalhada, preço de venda, tempo estimado de preparo e foto.',
        'Vínculo de grupos de complementos (adicionais) e ingredientes removíveis.',
        'Opção de destaque ("Destaque") para posicionar o produto em seções especiais.',
        'Gerenciamento de estoque/disponibilidade com ativação ou pausa imediata.',
      ],
    },
    {
      icon: <Layers className="text-indigo-500" size={24} />,
      title: 'Grupos de Complementos',
      subtitle: 'Regras de montagem e adicionais para os produtos.',
      points: [
        'Criação de grupos modulares (ex: "Adicionais", "Ponto da Carne", "Molhos", "Tamanho").',
        'Configuração de obrigatoriedade e limites de seleção (mínimo e máximo de itens permitidos).',
        'Organização lógica que guia o cliente passo a passo durante a montagem do pedido no Totem.',
      ],
    },
    {
      icon: <Utensils className="text-emerald-500" size={24} />,
      title: 'Ingredientes e Adicionais',
      subtitle: 'Itens unitários que compõem os grupos de complementos.',
      points: [
        'Cadastro de ingredientes com nome e preço adicional (ex: Bacon +R$ 4,50, Queijo Extra +R$ 3,00).',
        'Suporte a preços zerados (ex: R$ 0,00 para opções gratuitas ou remoções).',
        'Definição de ingredientes removíveis para que o cliente possa personalizar o lanche (ex: Sem Cebola).',
      ],
    },
    {
      icon: <ClipboardList className="text-rose-500" size={24} />,
      title: 'Gestão de Pedidos',
      subtitle: 'Controle operacional completo de comandas e pagamentos.',
      points: [
        'Painel unificado com todos os pedidos, senhas, status e histórico.',
        'Botão "Receber no Caixa" para confirmar pagamentos pendentes e registrar a entrada.',
        'Impressão térmica dedicada: via completa do cliente (com valores) e via de produção da cozinha.',
        'Controle de turnos e abertura/fechamento de caixa.',
      ],
    },
    {
      icon: <Lock className="text-emerald-700" size={24} />,
      title: 'Links de Acesso Seguro (Sem Senha)',
      subtitle: 'Acesso direto e protegido para estações operacionais.',
      points: [
        'Totem, Cozinha (KDS), Painel de Chamada (TV) e Cardápio Delivery rodam sem exigir login e senha.',
        'Utilizam links exclusivos com tokens criptográficos complexos (ex: ?view=cozinha&token=kds_...).',
        'Protegem a operação contra invasões em tablets fixados e Smart TVs, dispensando senhas complexas para operadores.',
        'Possibilidade de copiar, testar ou regerar novos tokens de segurança instantaneamente nas Configurações.',
      ],
    },
    {
      icon: <Monitor className="text-amber-600" size={24} />,
      title: 'Totem de Autoatendimento',
      subtitle: 'Quiosque interativo para autosserviço dos clientes na loja.',
      points: [
        'Interface touch fluida com categorias, busca rápida e carrinho de compras.',
        'Personalização completa de itens (adicionais e remoções).',
        'Opções de pagamento flexíveis: PIX dinâmico (Mercado Pago) ou Pagamento direto no Caixa.',
        'Emissão de senha numerada e impressão automática de comanda.',
      ],
    },
    {
      icon: <ChefHat className="text-blue-600" size={24} />,
      title: 'Display da Cozinha (KDS)',
      subtitle: 'Painel de preparo para a equipe de cozinha e copa.',
      points: [
        'Visualização em colunas por status: Novos Pedidos e Em Preparo.',
        'Impressão automática de comandas de produção assim que o pedido é confirmado.',
        'Configuração opcional para ocultar valores nas comandas de cozinha (foco exclusivo na receita).',
        'Botão para marcar o pedido como Pronto, enviando a senha automaticamente para o painel da TV.',
      ],
    },
    {
      icon: <Bell className="text-red-600" size={24} />,
      title: 'Painel de Chamada de Senhas',
      subtitle: 'Exibição em TV/monitor no salão para retirada de pedidos.',
      points: [
        'Projeção em tela cheia otimizada para smart TVs e monitores de salão.',
        'Destaca as senhas prontas mais recentes com alerta sonoro automático.',
        'Exibe a senha e o nome do cliente para agilizar a entrega no balcão.',
      ],
    },
    {
      icon: <Bike className="text-emerald-600" size={24} />,
      title: 'Cardápio Delivery para Clientes',
      subtitle: 'Plataforma online para pedidos via WhatsApp e navegador.',
      points: [
        'Catálogo digital acessível via link seguro compartilhado no WhatsApp ou Instagram.',
        'Calculadora de frete por raio de distância em quilômetros.',
        'Endereço detalhado (Rua, Número, Bairro, CEP e Complemento).',
        'Finalização com envio automático do resumo completo e comprovante para o WhatsApp do restaurante.',
      ],
    },
    {
      icon: <Settings className="text-slate-600" size={24} />,
      title: 'Configurações e Integrações',
      subtitle: 'Ajustes estruturais do sistema e periféricos.',
      points: [
        'Configuração de impressoras térmicas (Totem, Caixa, Cozinha) com modo automático ou manual.',
        'Credenciais de API (Mercado Pago para PIX) e Conexão Direta WhatsApp (QR Code).',
        'Controle de horários de funcionamento, taxas de entrega por raio e opções de faturamento.',
      ],
    },
  ];

  return (
    <div className="p-8 space-y-8 max-w-5xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-serif font-bold text-stone-900 tracking-tight">Manual do Sistema Operacional</h1>
        <p className="text-stone-500 text-xs font-medium mt-1">Guia completo de referência e operação de todos os módulos do sistema.</p>
      </div>

      {/* Flow Tip Banner */}
      <div className="p-6 bg-[#D94B2B] text-white rounded-xl shadow-2xs flex items-start gap-4">
        <div className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
          <Lightbulb size={20} className="text-white" />
        </div>
        <div>
          <h2 className="text-base font-serif font-bold tracking-tight mb-1">💡 Dica de Fluxo do Sistema</h2>
          <p className="text-xs font-medium leading-relaxed text-stone-100">
            O fluxo operacional padrão é: o cliente faz o pedido no <strong>Totem de Autoatendimento</strong> ou <strong>Delivery</strong> → o pagamento é confirmado (PIX ou Caixa) → o pedido vai para o <strong>Display da Cozinha (KDS)</strong> → ao ficar pronto, é anunciado no <strong>Painel de Chamada (TV)</strong> para retirada. Todas as etapas ficam registradas no <strong>Dashboard</strong> e na gestão de <strong>Pedidos</strong>.
          </p>
        </div>
      </div>

      {/* Grid of Manual Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {sections.map((sec, idx) => (
          <div key={idx} className="bg-white rounded-xl border border-stone-200/90 p-6 shadow-2xs space-y-3">
            <div className="flex items-center gap-3 border-b border-stone-200/80 pb-3">
              <div className="p-2 rounded-lg bg-[#FAF8F5] border border-stone-200 text-stone-800">{sec.icon}</div>
              <div>
                <h3 className="text-base font-serif font-bold text-stone-900">{sec.title}</h3>
                <p className="text-xs font-medium text-stone-500">{sec.subtitle}</p>
              </div>
            </div>

            <ul className="space-y-2 pt-1 text-xs text-stone-700 font-medium">
              {sec.points.map((pt, pIdx) => (
                <li key={pIdx} className="flex items-start gap-2">
                  <span className="text-[#D94B2B] font-bold shrink-0">•</span>
                  <span className="leading-relaxed">{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
};
