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
} from 'lucide-react';

export const ManualView: React.FC = () => {
  const sections = [
    {
      icon: <LayoutDashboard className="text-blue-500" size={24} />,
      title: 'Dashboard',
      subtitle: 'Visão geral do funcionamento do restaurante.',
      points: [
        'Exibe métricas do dia atual: quantidade de pedidos, faturamento, produtos ativos e categorias cadastradas.',
        'Mostra o status em tempo real dos pedidos: aguardando pagamento, em preparo e prontos para retirada.',
        'Lista os 10 pedidos mais recentes com senha, cliente, total, status e horário.',
        'Use para acompanhar o fluxo do dia rapidamente e identificar gargalos.',
      ],
    },
    {
      icon: <TrendingUp className="text-emerald-600" size={24} />,
      title: 'Desempenho',
      subtitle: 'Análise detalhada de vendas, tráfego, cancelamentos, ofertas e clientes.',
      points: [
        'Performance do dia: estimativa de vendas, ganhos da loja e perdas por cancelamentos.',
        'Análise da Loja: ranking e classificação com total de vendas, receita, taxa de prazo de preparo e tempo médio.',
        'Análise de Vendas: gráficos com curva de faturamento, vendas efetuadas e KPIs de tíquete médio.',
        'Horários e Dias com Mais Vendas: gráficos de pico de pedidos por faixa horária (00h-24h) e por dia da semana.',
        'Atendimento de Pedidos e Tráfego: funil de conversão do Totem (visitas, carrinhos, pedidos finalizados) e taxas de cancelamento.',
      ],
    },
    {
      icon: <Folder className="text-amber-500" size={24} />,
      title: 'Categorias',
      subtitle: 'Organização dos produtos em grupos exibidos no Totem.',
      points: [
        'Cadastre categorias como Lanches, Bebidas, Sobremesas, Combos etc.',
        'Cada categoria possui nome, imagem e ordem de exibição (display_order).',
        'O campo "ativa" controla se a categoria aparece no Totem — desative sem excluir para ocultar temporariamente.',
        'A ordem de exibição determina a sequência em que as categorias aparecem para o cliente.',
      ],
    },
    {
      icon: <Package className="text-purple-500" size={24} />,
      title: 'Produtos',
      subtitle: 'Cadastro dos itens vendáveis no Totem.',
      points: [
        'Cada produto tem nome, descrição, preço, imagem e categoria.',
        'Vincule grupos de complementos (ex: adicionais) e ingredientes padrão (removíveis).',
        'Marque "destaque" para destacar o produto no Totem.',
        'O tempo de preparo (em minutos) ajuda a estimar o atendimento na cozinha.',
        'Desative produtos sem excluí-los usando o campo "ativo".',
      ],
    },
    {
      icon: <Layers className="text-indigo-500" size={24} />,
      title: 'Complementos',
      subtitle: 'Grupos de adicionais que o cliente pode escolher ao montar o pedido.',
      points: [
        'Crie grupos como "Adicionais", "Tamanho", "Ponto da carne" etc.',
        'Defina seleção mínima e máxima: obrigatório escolher ao menos X, no máximo Y.',
        'Marque "obrigatório" quando o cliente precisa obrigatoriamente selecionar algo do grupo.',
        'Cada grupo agrupa ingredientes (cadastrados na área Ingredientes) com seus respectivos preços.',
      ],
    },
    {
      icon: <Utensils className="text-emerald-500" size={24} />,
      title: 'Ingredientes',
      subtitle: 'Itens que compõem os grupos de complementos e os ingredientes padrão dos produtos.',
      points: [
        'Cadastre ingredientes com nome, preço adicional e vínculo a um grupo de complementos.',
        'O campo "removível" permite que o cliente retire o ingrediente do produto padrão.',
        'Ingredientes com preço zero funcionam como opções gratuitas (ex: sem cebola).',
        'Organize por grupo de complemento para facilitar a montagem do pedido no Totem.',
      ],
    },
    {
      icon: <ClipboardList className="text-rose-500" size={24} />,
      title: 'Pedidos',
      subtitle: 'Gestão e acompanhamento de todos os pedidos.',
      points: [
        'Lista todos os pedidos com senha, cliente, itens, total, método de pagamento e status.',
        'Status possíveis: Aguardando pagamento, Pago, Preparando, Pronto, Entregue e Cancelado.',
        'Confirmação de pagamento manual no caixa com botão "Receber no Caixa" para pedidos em espera.',
        'Botões dedicados de impressão: "Imprimir Pedido" (via do caixa/cliente com valores) e "Imprimir P/ Cozinha" (via de produção sem ou com valores conforme config).',
        'Impressão automática configurável ao confirmar o recebimento no caixa.',
        'Filtro operacional por turno e acompanhamento do fluxo do pedido até a entrega.',
      ],
    },
    {
      icon: <Settings className="text-slate-600" size={24} />,
      title: 'Configurações',
      subtitle: 'Ajustes gerais do sistema, impressoras térmicas, pagamentos e notificações.',
      points: [
        'Nome da loja e regras de turno de trabalho.',
        'Gerenciamento de Impressoras Térmicas: Totem, Pedidos/Caixa e Cozinha.',
        'Modos de impressão: Automática, Manual ou Desativado para cada estação.',
        'Opção na Cozinha: "Não mostrar valores (somente o pedido)" para ocultar preços nas fichas de produção.',
        'Layouts térmicos em alto contraste e texto em negrito (font-weight 900) para máxima legibilidade.',
        'Credenciais Mercado Pago (PIX) e WhatsApp (Evolution API).',
        'Contador de senhas com opção de zerar para reinício de turno.',
      ],
    },
    {
      icon: <Monitor className="text-amber-600" size={24} />,
      title: 'Totem',
      subtitle: 'Interface de autoatendimento para o cliente fazer pedidos.',
      points: [
        'Tela touch intuitiva para navegação por categorias e busca de produtos.',
        'Customização completa de produtos: remoção de ingredientes, adição de complementos e observações.',
        'Checkout simplificado via PIX (QR Code dinâmico Mercado Pago) ou Pagamento no Caixa.',
        'Geração imediata de senha e ticket impresso (automático ou manual com botão de impressão no Totem).',
        'Visualização clara da senha no comprovante térmico e na tela de confirmação.',
      ],
    },
    {
      icon: <ChefHat className="text-blue-600" size={24} />,
      title: 'Cozinha',
      subtitle: 'Painel KDS para a equipe de produção gerenciar os pedidos.',
      points: [
        'Divisão visual em colunas: Novos Pedidos (aguardando) e Em Preparo.',
        'Impressão automática imediata de novas comandas assim que o pedido entra na cozinha.',
        'Botão "Imprimir Comprovante Cozinha" no próprio card do pedido para reimpressão rápida.',
        'Respeita a configuração de ocultar valores quando habilitado no painel administrativo.',
        'Avanço de status: "Iniciar Preparo" e "Marcar como Pronto" (que envia a senha para o Painel de Chamada).',
      ],
    },
    {
      icon: <Bell className="text-red-600" size={24} />,
      title: 'Painel de Chamada',
      subtitle: 'Display para TV que chama os clientes quando o pedido está pronto.',
      points: [
        'Tela cheia projetada em TV/monitor para os clientes acompanharem.',
        'Exibe os pedidos prontos destacando os mais recentes.',
        'Alerta sonoro automático ao chegar um novo pedido pronto.',
        'Mostra a senha do pedido e o nome do cliente para retirada.',
        'Atualização automática em tempo real.',
      ],
    },
    {
      icon: <Bike className="text-emerald-600" size={24} />,
      title: 'Cardápio Delivery para Clientes',
      subtitle: 'Catálogo online para clientes pedirem em casa pelo WhatsApp ou navegador.',
      points: [
        'Link direto sem necessidade de cadastro de senha para o cliente final.',
        'Calculadora inteligente de frete e tempo estimado por raio de entrega em km.',
        'Endereço detalhado por padrão (Rua, Número, Bairro, CEP e Complemento opcional).',
        'Suporte a pagamentos via PIX dinâmico, Cartões e Dinheiro com troco.',
        'Envio automático do resumo completo e comprovante do pedido diretamente no WhatsApp do restaurante.',
      ],
    },
    {
      icon: <Lock className="text-emerald-700" size={24} />,
      title: 'Links de Acesso Seguro (Sem Senha / Tokens Complexos)',
      subtitle: 'Como conectar Totem, Cozinha, Painel TV e Cardápio sem login.',
      points: [
        'Totem, Cozinha, Painel de Chamada e Cardápio Delivery não exigem digitação de usuário e senha.',
        'Utilizam links exclusivos com tokens criptográficos complexos (ex: ?view=cozinha&token=kds_xxxx).',
        'Protegem a operação contra invasões e ataques sem comprometer a praticidade em Smart TVs e tablets.',
        'Os links podem ser copiados, testados ou regerados a qualquer momento em Configurações > Links Seguros.',
      ],
    },
  ];

  return (
    <div className="p-8 space-y-8 max-w-5xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-serif font-bold text-stone-900 tracking-tight">Manual do FastOrder Totem</h1>
        <p className="text-stone-500 text-xs font-medium mt-1">Guia detalhado de cada área do sistema — como usar e para que serve.</p>
      </div>

      {/* Flow Tip Banner */}
      <div className="p-6 bg-[#D94B2B] text-white rounded-xl shadow-2xs flex items-start gap-4">
        <div className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
          <Lightbulb size={20} className="text-white" />
        </div>
        <div>
          <h2 className="text-base font-serif font-bold tracking-tight mb-1">💡 Dica de Fluxo do Sistema</h2>
          <p className="text-xs font-medium leading-relaxed text-stone-100">
            O fluxo completo é: o cliente faz o pedido no <strong>Totem</strong> → paga via PIX ou no caixa → o pedido cai na <strong>Cozinha</strong> → ao ficar pronto, aparece no <strong>Painel de Chamada</strong> para o cliente retirar. Todo o histórico fica em <strong>Pedidos</strong> e as métricas no <strong>Dashboard</strong>.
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
