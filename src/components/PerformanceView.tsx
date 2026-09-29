import React, { useState, useMemo, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { parseOrderDate } from './OrdersView';
import {
  normalizeForgottenOrderAfter24h,
  isOrderOlderThan48Hours,
  getOrderTimestamp,
  getOrderCodigoLocalizador,
  formatOrderNumber,
} from '../utils/orderUtils';
import {
  Info,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  TrendingDown,
  FileSpreadsheet,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Users,
  ShoppingBag,
  Filter,
  BarChart3,
  PieChart,
  Percent,
  Search,
  MapPin,
  Phone,
  CreditCard,
  Archive,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  PieChart as RePieChart,
  Pie,
} from 'recharts';

export const PerformanceView: React.FC = () => {
  const { orders, settings, products } = useStore();
  const [activeSubTab, setActiveSubTab] = useState<
    'analise' | 'vendas' | 'atendimento' | 'trafego' | 'ofertas' | 'itens' | 'clientes'
  >('analise');

  // Filter States
  const [statusFilter, setStatusFilter] = useState<'todos' | 'concluidos' | 'pendentes' | 'cancelados'>('todos');
  const [metodoFilter, setMetodoFilter] = useState<'todos' | 'PIX' | 'Caixa' | 'Cartao'>('todos');
  const [presetFilter, setPresetFilter] = useState<'hoje' | '7dias' | '30dias' | 'esteMes' | 'mesAnterior' | 'tudo' | 'custom'>('esteMes');

  const formatDateStr = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  // Default date range starts from the 1st day of current month to current day
  const [dateRange, setDateRange] = useState(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return {
      inicio: `${year}-${month}-01`,
      fim: `${year}-${month}-${day}`,
    };
  });

  // Auto-detect if current month has no orders, fallback to 'tudo' so data is immediately visible
  useEffect(() => {
    if (!orders || orders.length === 0) return;
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const hasCurrentMonthOrders = orders.some((o) => {
      const d = parseOrderDate(o.dataCriacao);
      return d >= startOfMonth && d <= endOfMonth;
    });

    if (!hasCurrentMonthOrders) {
      setPresetFilter('tudo');
      setDateRange({ inicio: '', fim: '' });
    }
  }, [orders]);

  const applyPreset = (preset: 'hoje' | '7dias' | '30dias' | 'esteMes' | 'mesAnterior' | 'tudo') => {
    setPresetFilter(preset);
    const today = new Date();
    if (preset === 'hoje') {
      const d = formatDateStr(today);
      setDateRange({ inicio: d, fim: d });
    } else if (preset === '7dias') {
      const past = new Date(today);
      past.setDate(today.getDate() - 7);
      setDateRange({ inicio: formatDateStr(past), fim: formatDateStr(today) });
    } else if (preset === '30dias') {
      const past = new Date(today);
      past.setDate(today.getDate() - 30);
      setDateRange({ inicio: formatDateStr(past), fim: formatDateStr(today) });
    } else if (preset === 'esteMes') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      setDateRange({ inicio: formatDateStr(start), fim: formatDateStr(today) });
    } else if (preset === 'mesAnterior') {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      setDateRange({ inicio: formatDateStr(start), fim: formatDateStr(end) });
    } else if (preset === 'tudo') {
      setDateRange({ inicio: '', fim: '' });
    }
  };

  const handlePrevMonth = () => {
    setPresetFilter('custom');
    const currStart = dateRange.inicio ? new Date(`${dateRange.inicio}T00:00:00`) : new Date();
    const prevMonthStart = new Date(currStart.getFullYear(), currStart.getMonth() - 1, 1);
    const prevMonthEnd = new Date(currStart.getFullYear(), currStart.getMonth(), 0);

    setDateRange({
      inicio: formatDateStr(prevMonthStart),
      fim: formatDateStr(prevMonthEnd),
    });
  };

  const handleNextMonth = () => {
    setPresetFilter('custom');
    const currStart = dateRange.inicio ? new Date(`${dateRange.inicio}T00:00:00`) : new Date();
    const nextMonthStart = new Date(currStart.getFullYear(), currStart.getMonth() + 1, 1);
    const today = new Date();

    let nextMonthEnd = new Date(currStart.getFullYear(), currStart.getMonth() + 2, 0);
    if (
      nextMonthStart.getFullYear() === today.getFullYear() &&
      nextMonthStart.getMonth() === today.getMonth()
    ) {
      nextMonthEnd = today;
    }

    setDateRange({
      inicio: formatDateStr(nextMonthStart),
      fim: formatDateStr(nextMonthEnd),
    });
  };

  const [vendasTipo, setVendasTipo] = useState<'ganhos' | 'despesas'>('ganhos');
  const [horariosPeriodo, setHorariosPeriodo] = useState<'seg-qui' | 'sex-dom'>('seg-qui');
  const [historySearchTerm, setHistorySearchTerm] = useState<string>('');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  // Normalize orders so any forgotten order >= 24h is evaluated as Concluído ('Entregue') with its chosen payment method
  const normalizedOrders = useMemo(() => {
    if (!orders || orders.length === 0) return [];
    return orders.map((o) => normalizeForgottenOrderAfter24h(o).order);
  }, [orders]);

  // 1. Filter orders based on chosen date range, status, and payment method
  const filteredOrders = useMemo(() => {
    if (!normalizedOrders || normalizedOrders.length === 0) return [];

    const start = dateRange.inicio ? new Date(`${dateRange.inicio}T00:00:00`) : null;
    const end = dateRange.fim ? new Date(`${dateRange.fim}T23:59:59`) : null;

    return normalizedOrders
      .filter((o) => {
        // Date filter
        const d = parseOrderDate(o.dataCriacao);
        if (start && d < start) return false;
        if (end && d > end) return false;

        // Status filter
        if (statusFilter === 'concluidos') {
          if (o.status === 'Cancelado' || o.status === 'Aguardando Pagamento') return false;
        } else if (statusFilter === 'pendentes') {
          if (o.status !== 'Aguardando Pagamento') return false;
        } else if (statusFilter === 'cancelados') {
          if (o.status !== 'Cancelado') return false;
        }

        // Payment Method Filter
        if (metodoFilter !== 'todos') {
          const method = (o.metodoPagamento || '').toLowerCase();
          const detalhe = (o.formaPagamentoDetalhe || '').toLowerCase();
          if (metodoFilter === 'Cartao') {
            if (
              !method.includes('cart') &&
              !method.includes('crédito') &&
              !method.includes('credito') &&
              !method.includes('débito') &&
              !method.includes('debito') &&
              !detalhe.includes('cart') &&
              !detalhe.includes('crédito') &&
              !detalhe.includes('credito') &&
              !detalhe.includes('débito') &&
              !detalhe.includes('debito')
            ) {
              return false;
            }
          } else if (metodoFilter === 'Caixa') {
            if (
              o.metodoPagamento !== 'Caixa' &&
              o.metodoPagamento !== 'Dinheiro' &&
              !method.includes('dinheiro') &&
              !detalhe.includes('dinheiro') &&
              !detalhe.includes('espécie')
            ) {
              return false;
            }
          } else if (o.metodoPagamento !== metodoFilter && !detalhe.includes(metodoFilter.toLowerCase())) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => getOrderTimestamp(b) - getOrderTimestamp(a));
  }, [normalizedOrders, dateRange, statusFilter, metodoFilter]);

  const displayedHistoryOrders = useMemo(() => {
    const q = historySearchTerm.trim().toLowerCase();
    if (!q) return filteredOrders;
    return filteredOrders.filter((o) => {
      const senha = (o.senha || '').toLowerCase();
      const loc = getOrderCodigoLocalizador(o).toLowerCase();
      const cli = (o.cliente || '').toLowerCase();
      const tel = (o.whatsapp || '').toLowerCase();
      const pag = `${o.metodoPagamento || ''} ${o.formaPagamentoDetalhe || ''}`.toLowerCase();
      const itensStr = (o.itens || []).map((i) => i.nomeProduto).join(' ').toLowerCase();
      return (
        senha.includes(q) ||
        loc.includes(q) ||
        cli.includes(q) ||
        tel.includes(q) ||
        pag.includes(q) ||
        itensStr.includes(q)
      );
    });
  }, [filteredOrders, historySearchTerm]);

  // 2. Computed real metrics from orders
  const stats = useMemo(() => {
    const totalOrdersCount = filteredOrders.length;
    const completedOrders = filteredOrders.filter((o) => o.status !== 'Cancelado');
    const completedCount = completedOrders.length;
    const canceledOrders = filteredOrders.filter((o) => o.status === 'Cancelado');
    const canceledCount = canceledOrders.length;

    const totalRevenue = completedOrders.reduce((acc, o) => acc + Number(o.total || 0), 0);
    const canceledLoss = canceledOrders.reduce((acc, o) => acc + Number(o.total || 0), 0);
    const avgOrderValue = completedCount > 0 ? totalRevenue / completedCount : 0;
    const storeGains = totalRevenue * 0.96; // ~4% fee deduction estimate

    // Today's real performance calculated from ALL orders directly (not restricted by historical filter)
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;

    const todayOrders = (orders || []).filter((o) => {
      const d = parseOrderDate(o.dataCriacao);
      const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      return dStr === todayStr;
    });

    const todayCompleted = todayOrders.filter((o) => o.status !== 'Cancelado');
    const todayCompletedCount = todayCompleted.length;
    const todayRevenue = todayCompleted.reduce((acc, o) => acc + Number(o.total || 0), 0);
    const todayStoreGains = todayRevenue * 0.96;
    const todayCanceled = todayOrders.filter((o) => o.status === 'Cancelado');
    const todayCanceledCount = todayCanceled.length;
    const todayCanceledLoss = todayCanceled.reduce((acc, o) => acc + Number(o.total || 0), 0);

    return {
      totalOrdersCount,
      completedCount,
      canceledCount,
      totalRevenue,
      canceledLoss,
      avgOrderValue,
      storeGains,
      todayOrdersCount: todayOrders.length,
      todayCompletedCount,
      todayRevenue,
      todayStoreGains,
      todayCanceledCount,
      todayCanceledLoss,
    };
  }, [filteredOrders, orders]);

  // Breakdown by payment method
  const paymentBreakdown = useMemo(() => {
    const map = {
      PIX: { count: 0, total: 0 },
      Caixa: { count: 0, total: 0 },
      Cartao: { count: 0, total: 0 },
      Outros: { count: 0, total: 0 },
    };

    filteredOrders.forEach((o) => {
      if (o.status === 'Cancelado') return;
      const total = Number(o.total || 0);
      const method = o.metodoPagamento || 'Outros';
      const mLower = `${method} ${o.formaPagamentoDetalhe || ''}`.toLowerCase();

      if (method === 'PIX' || mLower.includes('pix')) {
        map.PIX.count++;
        map.PIX.total += total;
      } else if (method === 'Caixa' || method === 'Dinheiro' || mLower.includes('dinheiro') || mLower.includes('espécie')) {
        map.Caixa.count++;
        map.Caixa.total += total;
      } else if (
        method === 'Credito' ||
        method === 'Debito' ||
        mLower.includes('cart') ||
        mLower.includes('débito') ||
        mLower.includes('debito') ||
        mLower.includes('crédito') ||
        mLower.includes('credito')
      ) {
        map.Cartao.count++;
        map.Cartao.total += total;
      } else {
        map.Outros.count++;
        map.Outros.total += total;
      }
    });

    return map;
  }, [filteredOrders]);

  // 3. Sales Chart Data grouped by date
  const salesChartData = useMemo(() => {
    const mapByDate = new Map<
      string,
      { date: string; total: number; vendas: number; esperados: number; rawDate: Date }
    >();

    filteredOrders.forEach((o) => {
      if (o.status === 'Cancelado') return;
      const d = parseOrderDate(o.dataCriacao);
      const dateLabel = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
        2,
        '0'
      )}`;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;

      const current = mapByDate.get(key) || {
        date: dateLabel,
        total: 0,
        vendas: 0,
        esperados: 0,
        rawDate: d,
      };
      current.total += o.total;
      current.vendas += 1;
      current.esperados = current.total * 0.96;
      mapByDate.set(key, current);
    });

    const sorted = Array.from(mapByDate.values()).sort((a, b) => a.rawDate.getTime() - b.rawDate.getTime());

    if (sorted.length === 0) {
      return [{ date: 'Sem dados', total: 0, vendas: 0, esperados: 0 }];
    }

    return sorted.map(({ date, total, vendas, esperados }) => ({
      date,
      total: Number(total.toFixed(2)),
      vendas,
      esperados: Number(esperados.toFixed(2)),
    }));
  }, [filteredOrders]);

  // 4. Sales Hours Distribution
  const hoursData = useMemo(() => {
    const ranges = [
      { range: '00:00~02:00' },
      { range: '02:00~04:00' },
      { range: '04:00~06:00' },
      { range: '06:00~08:00' },
      { range: '08:00~10:00' },
      { range: '10:00~12:00' },
      { range: '12:00~14:00' },
      { range: '14:00~16:00' },
      { range: '16:00~18:00' },
      { range: '18:00~20:00' },
      { range: '20:00~22:00' },
      { range: '22:00~00:00' },
    ];

    const counts = ranges.map((r) => ({ range: r.range, count: 0, highlight: false }));

    filteredOrders.forEach((o) => {
      if (o.status === 'Cancelado') return;
      const d = parseOrderDate(o.dataCriacao);
      const hour = d.getHours();
      const idx = Math.min(Math.floor(hour / 2), 11);
      if (counts[idx]) {
        counts[idx].count += 1;
      }
    });

    const maxCount = Math.max(...counts.map((c) => c.count));
    if (maxCount > 0) {
      counts.forEach((c) => {
        if (c.count === maxCount) c.highlight = true;
      });
    }

    return counts;
  }, [filteredOrders]);

  const busiestHourRange = useMemo(() => {
    const top = hoursData.find((h) => h.highlight);
    return top && top.count > 0 ? `${top.range} tem mais vendas` : 'Sem vendas registradas';
  }, [hoursData]);

  // 5. Sales Days of Week Distribution
  const daysData = useMemo(() => {
    const dayNames = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const counts = dayNames.map((day) => ({ day, count: 0, highlight: false }));

    filteredOrders.forEach((o) => {
      if (o.status === 'Cancelado') return;
      const d = parseOrderDate(o.dataCriacao);
      const dayIdx = d.getDay();
      if (counts[dayIdx]) {
        counts[dayIdx].count += 1;
      }
    });

    const maxCount = Math.max(...counts.map((c) => c.count));
    if (maxCount > 0) {
      counts.forEach((c) => {
        if (c.count === maxCount) c.highlight = true;
      });
    }

    return counts;
  }, [filteredOrders]);

  const busiestDayName = useMemo(() => {
    const top = daysData.find((d) => d.highlight);
    return top && top.count > 0 ? `${top.day} tem mais vendas` : 'Sem vendas no período';
  }, [daysData]);

  // 6. Real Item / Product Performance
  const itemPerformance = useMemo(() => {
    const map = new Map<
      string,
      { id: string; nome: string; quantidade: number; precoUnitario: number; receitaTotal: number }
    >();

    products.forEach((p) => {
      map.set(p.id, {
        id: p.id,
        nome: p.nome,
        quantidade: 0,
        precoUnitario: p.preco,
        receitaTotal: 0,
      });
    });

    filteredOrders.forEach((o) => {
      if (o.status === 'Cancelado') return;
      (o.itens || []).forEach((item) => {
        const existing = map.get(item.produtoId);
        if (existing) {
          existing.quantidade += item.quantidade;
          existing.receitaTotal += item.precoUnitario * item.quantidade;
        } else {
          map.set(item.produtoId, {
            id: item.produtoId,
            nome: item.nomeProduto,
            quantidade: item.quantidade,
            precoUnitario: item.precoUnitario,
            receitaTotal: item.precoUnitario * item.quantidade,
          });
        }
      });
    });

    return Array.from(map.values()).sort(
      (a, b) => b.quantidade - a.quantidade || b.receitaTotal - a.receitaTotal
    );
  }, [products, filteredOrders]);

  // 7. Real Client Statistics
  const clientStats = useMemo(() => {
    const clientMap = new Map<string, number>();

    filteredOrders.forEach((o) => {
      if (o.status === 'Cancelado') return;
      const key = (o.whatsapp && o.whatsapp.replace(/\D/g, '')) || o.cliente.trim();
      if (!key) return;
      clientMap.set(key, (clientMap.get(key) || 0) + 1);
    });

    const totalClients = clientMap.size;
    let newClients = 0;
    let returningClients = 0;

    clientMap.forEach((count) => {
      if (count === 1) newClients += 1;
      else returningClients += 1;
    });

    return {
      totalClients,
      newClients,
      returningClients,
      newClientsPercent: totalClients > 0 ? ((newClients / totalClients) * 100).toFixed(0) : '0',
      returningClientsPercent:
        totalClients > 0 ? ((returningClients / totalClients) * 100).toFixed(0) : '0',
    };
  }, [filteredOrders]);

  // 8. Sub-tabs configuration
  const subTabs = [
    { id: 'analise', label: 'Análise da loja', badge: 'Real' },
    { id: 'vendas', label: 'Vendas' },
    { id: 'atendimento', label: 'Atendimento de pedidos' },
    { id: 'trafego', label: 'Tráfego' },
    { id: 'ofertas', label: 'Ofertas' },
    { id: 'itens', label: 'Itens' },
    { id: 'clientes', label: 'Clientes' },
  ];

  const nowFormatted =
    new Date().toLocaleDateString('pt-BR') +
    ' ' +
    new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="p-6 space-y-5 bg-[#FAFAFA] min-h-screen text-stone-900 font-sans">
      {/* 1. Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Desempenho</h1>
          <p className="text-xs text-stone-500 mt-0.5 font-medium">
            Visão consolidada baseada nos dados reais da aba Vendas / Pedidos
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button className="p-1.5 text-stone-400 hover:text-stone-700 transition-colors" title="Informações">
            <Info size={16} />
          </button>
          <select className="px-3 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-semibold text-stone-800 shadow-2xs focus:outline-none focus:border-stone-900">
            <option>{settings.nomeLoja || 'Todas as vendas'}</option>
          </select>
        </div>
      </div>

      {/* 2. Performance do Dia */}
      <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-stone-900">Performance do dia (Hoje)</h2>
            <Info size={14} className="text-stone-400" />
            <span className="bg-emerald-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider">
              Ao Vivo
            </span>
          </div>
          <span className="text-[11px] font-medium text-stone-500">
            Última atualização: <strong className="text-stone-700">{nowFormatted}</strong>
          </span>
        </div>

        {/* 5 KPI Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 pt-1">
          {/* Card 1 */}
          <div className="bg-[#F8FAFC] border border-stone-200/80 rounded-xl p-3.5 space-y-1 hover:border-stone-300 transition-colors">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-stone-500">
              <span>Pedidos finalizados (Hoje)</span>
              <Info size={12} className="text-stone-400" />
            </div>
            <div className="text-xl font-bold text-stone-900">{stats.todayCompletedCount}</div>
            <div className="text-[10px] text-stone-500 font-medium">
              Total do período: <strong className="text-stone-700">{stats.completedCount}</strong>
            </div>
          </div>

          {/* Card 2 */}
          <div className="bg-[#F8FAFC] border border-stone-200/80 rounded-xl p-3.5 space-y-1 hover:border-stone-300 transition-colors">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-stone-500">
              <span>Ganhos de vendas (Hoje)</span>
              <Info size={12} className="text-stone-400" />
            </div>
            <div className="text-xl font-bold text-emerald-700">
              R$ {stats.todayRevenue.toFixed(2).replace('.', ',')}
            </div>
            <div className="text-[10px] text-stone-500 font-medium">
              Total do período: <strong className="text-stone-700">R$ {stats.totalRevenue.toFixed(2).replace('.', ',')}</strong>
            </div>
          </div>

          {/* Card 3 */}
          <div className="bg-[#F8FAFC] border border-stone-200/80 rounded-xl p-3.5 space-y-1 hover:border-stone-300 transition-colors">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-stone-500">
              <span>Ganhos líquidos estim. (Hoje)</span>
              <Info size={12} className="text-stone-400" />
            </div>
            <div className="text-xl font-bold text-stone-900">
              R$ {stats.todayStoreGains.toFixed(2).replace('.', ',')}
            </div>
            <div className="text-[10px] text-stone-500 font-medium">
              Total líquido: <strong className="text-stone-700">R$ {stats.storeGains.toFixed(2).replace('.', ',')}</strong>
            </div>
          </div>

          {/* Card 4 */}
          <div className="bg-[#FFF5F5] border border-red-100 rounded-xl p-3.5 space-y-1 hover:border-red-200 transition-colors">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-stone-500">
              <span>Pedidos cancelados (Hoje)</span>
              <Info size={12} className="text-stone-400" />
            </div>
            <div className="text-xl font-bold text-rose-600">{stats.todayCanceledCount}</div>
            <div className="text-[10px] text-stone-500 font-medium">
              Total cancelados: <strong className="text-stone-700">{stats.canceledCount}</strong>
            </div>
          </div>

          {/* Card 5 */}
          <div className="bg-[#FFF5F5] border border-red-100 rounded-xl p-3.5 space-y-1 hover:border-red-200 transition-colors">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-stone-500">
              <span>Perda por cancelamento (Hoje)</span>
              <Info size={12} className="text-stone-400" />
            </div>
            <div className="text-xl font-bold text-rose-600">
              R$ {stats.todayCanceledLoss.toFixed(2).replace('.', ',')}
            </div>
            <div className="text-[10px] text-stone-500 font-medium">
              Perda acumulada: <strong className="text-stone-700">R$ {stats.canceledLoss.toFixed(2).replace('.', ',')}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Sub-tabs Navigation Bar & Date Range Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-stone-200 pb-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          <button className="p-1 text-stone-400 hover:text-stone-700 rounded border border-stone-200 bg-white shrink-0">
            <ChevronLeft size={14} />
          </button>

          {subTabs.map((tab) => {
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveSubTab(tab.id as typeof activeSubTab)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-stone-900 text-white shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`text-[9px] font-extrabold px-1.5 py-0.2 rounded uppercase ${
                      isActive ? 'bg-emerald-500 text-white' : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}

          <button className="p-1 text-stone-400 hover:text-stone-700 rounded border border-stone-200 bg-white shrink-0">
            <ChevronRight size={14} />
          </button>
        </div>

        {/* Date Selector with Month Navigation */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={handlePrevMonth}
            title="Mês anterior"
            className="p-1.5 bg-white border border-stone-300 hover:bg-stone-100 rounded-lg text-stone-600 transition-colors shadow-2xs flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft size={15} />
          </button>

          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-semibold text-stone-700 shadow-2xs">
            <Calendar size={13} className="text-stone-400" />
            <span className="text-[11px] text-stone-500">Período:</span>
            <input
              type="date"
              value={dateRange.inicio}
              onChange={(e) => {
                setPresetFilter('custom');
                setDateRange({ ...dateRange, inicio: e.target.value });
              }}
              className="bg-transparent focus:outline-none text-xs cursor-pointer"
            />
            <span className="text-stone-400">-</span>
            <input
              type="date"
              value={dateRange.fim}
              onChange={(e) => {
                setPresetFilter('custom');
                setDateRange({ ...dateRange, fim: e.target.value });
              }}
              className="bg-transparent focus:outline-none text-xs cursor-pointer"
            />
          </div>

          <button
            onClick={handleNextMonth}
            title="Próximo mês"
            className="p-1.5 bg-white border border-stone-300 hover:bg-stone-100 rounded-lg text-stone-600 transition-colors shadow-2xs flex items-center justify-center cursor-pointer"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* 3.1 Presets and Filters Toolbar */}
      <div className="bg-white rounded-xl border border-stone-200 p-3 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        {/* Quick Date Presets */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <span className="text-[11px] font-semibold text-stone-500 shrink-0 mr-1">Filtros Rápidos:</span>
          {[
            { id: 'hoje', label: 'Hoje' },
            { id: '7dias', label: 'Últimos 7 dias' },
            { id: '30dias', label: 'Últimos 30 dias' },
            { id: 'esteMes', label: 'Este Mês' },
            { id: 'mesAnterior', label: 'Mês Passado' },
            { id: 'tudo', label: 'Todo o Histórico' },
          ].map((preset) => {
            const isActive = presetFilter === preset.id;
            return (
              <button
                key={preset.id}
                onClick={() => applyPreset(preset.id as any)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-amber-500 text-stone-900 shadow-2xs font-bold'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Status & Method Dropdowns */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-1">
            <span className="text-[11px] font-semibold text-stone-500">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="bg-transparent text-xs font-semibold text-stone-800 focus:outline-none cursor-pointer"
            >
              <option value="todos">Todos os Status</option>
              <option value="concluidos">Somente Concluídos/Pagos</option>
              <option value="pendentes">Aguardando Pagamento</option>
              <option value="cancelados">Cancelados</option>
            </select>
          </div>

          <div className="flex items-center gap-1 bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-1">
            <span className="text-[11px] font-semibold text-stone-500">Pagamento:</span>
            <select
              value={metodoFilter}
              onChange={(e) => setMetodoFilter(e.target.value as any)}
              className="bg-transparent text-xs font-semibold text-stone-800 focus:outline-none cursor-pointer"
            >
              <option value="todos">Todos os Métodos</option>
              <option value="PIX">PIX</option>
              <option value="Caixa">Caixa / Dinheiro</option>
              <option value="Cartao">Cartão</option>
            </select>
          </div>
        </div>
      </div>

      {/* Zero results alert */}
      {filteredOrders.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-amber-900 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div>
            <strong className="font-bold">Nenhum pedido encontrado com os filtros atuais.</strong>
            <p className="text-amber-700 mt-0.5">Tente alterar o período de datas ou os filtros de status e método de pagamento.</p>
          </div>
          <button
            onClick={() => {
              setStatusFilter('todos');
              setMetodoFilter('todos');
              applyPreset('tudo');
            }}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg transition-colors cursor-pointer shrink-0"
          >
            Limpar Filtros e Ver Todo o Histórico
          </button>
        </div>
      )}

      {/* 4. Tab Content Area */}

      {/* TAB 1: Análise da Loja */}
      {activeSubTab === 'analise' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-stone-900">Resumo de desempenho de Vendas</h3>
              <div className="text-xs font-semibold text-stone-500">
                {stats.completedCount} pedido(s) concluído(s) no período
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-stone-500 font-semibold uppercase tracking-wider">
                    <th className="py-3 px-4">Nome da loja</th>
                    <th className="py-3 px-4 text-center">Total de vendas realizadas</th>
                    <th className="py-3 px-4 text-right">Receita total de vendas</th>
                    <th className="py-3 px-4 text-center">Taxa de pedidos cancelados</th>
                    <th className="py-3 px-4 text-right">Ticket Médio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 font-medium text-stone-800">
                  <tr className="hover:bg-stone-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-stone-900">
                      {settings.nomeLoja || 'Minha Loja'}
                    </td>
                    <td className="py-3.5 px-4 text-center font-bold text-stone-900">
                      {stats.completedCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-emerald-700">
                      R$ {stats.totalRevenue.toFixed(2).replace('.', ',')}
                    </td>
                    <td className="py-3.5 px-4 text-center text-stone-700">
                      {stats.totalOrdersCount > 0
                        ? ((stats.canceledCount / stats.totalOrdersCount) * 100).toFixed(1)
                        : '0.0'}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-stone-900">
                      R$ {stats.avgOrderValue.toFixed(2).replace('.', ',')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Breakdown Card by Payment Method */}
          <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-2xs space-y-3">
            <h3 className="text-sm font-bold text-stone-900">Faturamento por Forma de Pagamento</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-1">
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-stone-500">PIX</span>
                <div className="text-lg font-bold text-stone-900">R$ {paymentBreakdown.PIX.total.toFixed(2).replace('.', ',')}</div>
                <div className="text-[10px] text-stone-500">{paymentBreakdown.PIX.count} pedido(s)</div>
              </div>
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-stone-500">Caixa / Dinheiro</span>
                <div className="text-lg font-bold text-stone-900">R$ {paymentBreakdown.Caixa.total.toFixed(2).replace('.', ',')}</div>
                <div className="text-[10px] text-stone-500">{paymentBreakdown.Caixa.count} pedido(s)</div>
              </div>
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-stone-500">Cartão de Crédito/Débito</span>
                <div className="text-lg font-bold text-stone-900">R$ {paymentBreakdown.Cartao.total.toFixed(2).replace('.', ',')}</div>
                <div className="text-[10px] text-stone-500">{paymentBreakdown.Cartao.count} pedido(s)</div>
              </div>
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 space-y-1">
                <span className="text-[11px] font-semibold text-stone-500">Outros Métodos</span>
                <div className="text-lg font-bold text-stone-900">R$ {paymentBreakdown.Outros.total.toFixed(2).replace('.', ',')}</div>
                <div className="text-[10px] text-stone-500">{paymentBreakdown.Outros.count} pedido(s)</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Vendas */}
      {activeSubTab === 'vendas' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-2xs space-y-4">
            <div>
              <h3 className="text-base font-bold text-stone-900">Análise de vendas (Dados Reais)</h3>
              <p className="text-xs text-stone-500 mt-1 max-w-4xl leading-relaxed">
                Acompanhe o faturamento e volume diário de vendas extraídos diretamente do histórico de pedidos registrados na aba Vendas.
              </p>
            </div>

            {/* Main Chart + Right Side Metrics */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 pt-4">
              {/* Chart (3 cols) */}
              <div className="lg:col-span-3 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={salesChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#666' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#666' }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#666' }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#111', borderRadius: '8px', color: '#fff', fontSize: '12px' }}
                      formatter={(value: any, name: any) => [
                        name === 'Total de vendas' ? value : `R$ ${Number(value).toFixed(2).replace('.', ',')}`,
                        name,
                      ]}
                    />
                    <Bar yAxisId="left" dataKey="total" fill="#3B82F6" name="Renda total das vendas" radius={[4, 4, 0, 0]} />
                    <Line yAxisId="right" type="monotone" dataKey="vendas" stroke="#111" strokeWidth={2} dot={{ r: 4 }} name="Total de vendas" />
                  </ComposedChart>
                </ResponsiveContainer>

                <div className="flex items-center justify-center gap-6 pt-3 text-xs font-semibold text-stone-600">
                  <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 bg-blue-500 rounded-2xs inline-block" />
                    <span>Renda total das vendas (R$)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-stone-900 rounded-full inline-block" />
                    <span>Quantidade de vendas</span>
                  </div>
                </div>
              </div>

              {/* Right Side Stats Panel */}
              <div className="space-y-4 border-l border-stone-200 lg:pl-6">
                <div>
                  <div className="text-xs font-semibold text-stone-500">Receita Total de Vendas</div>
                  <div className="text-xl font-bold text-emerald-700">
                    R$ {stats.totalRevenue.toFixed(2).replace('.', ',')}
                  </div>
                  <div className="flex items-center gap-1 text-[11px] font-bold text-stone-500 mt-0.5">
                    <span>Ticket médio: R$ {stats.avgOrderValue.toFixed(2).replace('.', ',')}</span>
                  </div>
                </div>

                <div className="border-t border-stone-100 pt-3">
                  <div className="text-xs font-semibold text-stone-500">Total de Vendas Concluídas</div>
                  <div className="text-xl font-bold text-stone-900">{stats.completedCount} pedidos</div>
                </div>

                <div className="border-t border-stone-100 pt-3">
                  <div className="text-xs font-semibold text-stone-500">Ganhos Líquidos Estimados</div>
                  <div className="text-xl font-bold text-stone-900">
                    R$ {stats.storeGains.toFixed(2).replace('.', ',')}
                  </div>
                </div>

                <div className="border-t border-stone-100 pt-3">
                  <div className="text-xs font-semibold text-stone-500">Clientes Únicos Atendidos</div>
                  <div className="text-xl font-bold text-stone-900">{clientStats.totalClients}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom 2 Widgets Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Widget 1: Horários com mais vendas */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-stone-200 p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-stone-900">Horários com mais vendas</h4>
                  <p className="text-sm font-extrabold text-blue-600 mt-1">{busiestHourRange}</p>
                </div>
              </div>

              <div className="space-y-1.5 pt-2">
                {hoursData.map((item) => {
                  const maxCount = Math.max(...hoursData.map((h) => h.count)) || 1;
                  return (
                    <div key={item.range} className="flex items-center gap-3 text-xs">
                      <span className="w-24 text-stone-500 font-mono text-[11px]">{item.range}</span>
                      <div className="flex-1 bg-stone-100 rounded-full h-5 overflow-hidden relative">
                        {item.count > 0 && (
                          <div
                            className={`h-full transition-all duration-300 flex items-center justify-end px-2 text-[10px] font-bold text-white ${
                              item.highlight ? 'bg-blue-600' : 'bg-stone-400 text-white'
                            }`}
                            style={{ width: `${Math.max((item.count / maxCount) * 100, 15)}%` }}
                          >
                            {item.count} pedido(s)
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Widget 2: Dias com mais vendas */}
            <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-2xs space-y-3">
              <div>
                <h4 className="text-sm font-bold text-stone-900">Dias da semana com mais vendas</h4>
                <p className="text-sm font-extrabold text-blue-600 mt-1">{busiestDayName}</p>
              </div>

              <div className="h-64 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={daysData} margin={{ top: 10, right: 0, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                      {daysData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.highlight ? '#3B82F6' : '#CBD5E1'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Atendimento de pedidos */}
      {activeSubTab === 'atendimento' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="bg-stone-900 text-white rounded-xl p-4 space-y-2 shadow-2xs">
              <div className="text-xs font-bold text-stone-300">Pedidos cancelados</div>
              <div className="text-xl font-extrabold">
                {stats.canceledCount}{' '}
                <span className="text-xs font-normal text-stone-400">
                  (
                  {stats.totalOrdersCount > 0
                    ? ((stats.canceledCount / stats.totalOrdersCount) * 100).toFixed(1)
                    : '0'}
                  %)
                </span>
              </div>
              <div className="text-[10px] text-stone-400 border-t border-stone-800 pt-2 space-y-0.5">
                <div>
                  Perda por cancelamentos:{' '}
                  <strong>R$ {stats.canceledLoss.toFixed(2).replace('.', ',')}</strong>
                </div>
                <div>
                  Pedidos concluídos: <strong>{stats.completedCount}</strong>
                </div>
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-2 shadow-2xs">
              <div className="text-xs font-bold text-stone-700">Total de Pedidos no Período</div>
              <div className="text-xl font-extrabold text-stone-900">{stats.totalOrdersCount}</div>
              <div className="text-[10px] text-stone-500 border-t border-stone-100 pt-2 space-y-0.5">
                <div>
                  Taxa de Conclusão:{' '}
                  <strong>
                    {stats.totalOrdersCount > 0
                      ? ((stats.completedCount / stats.totalOrdersCount) * 100).toFixed(1)
                      : '100'}
                    %
                  </strong>
                </div>
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-2 shadow-2xs">
              <div className="text-xs font-bold text-stone-700">Faturamento Bruto</div>
              <div className="text-xl font-extrabold text-emerald-700">
                R$ {stats.totalRevenue.toFixed(2).replace('.', ',')}
              </div>
              <div className="text-[10px] text-stone-500 border-t border-stone-100 pt-2 space-y-0.5">
                <div>
                  Ticket Médio: <strong>R$ {stats.avgOrderValue.toFixed(2).replace('.', ',')}</strong>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-stone-900">Histórico de Pedidos</h3>
                  <span className="px-2 py-0.5 rounded-full bg-stone-100 border border-stone-200 text-stone-700 text-[11px] font-bold">
                    {displayedHistoryOrders.length} {displayedHistoryOrders.length === 1 ? 'pedido' : 'pedidos'}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Exibindo todos os pedidos dentro do período e filtros selecionados (incluindo pedidos arquivados após 48h).
                </p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={historySearchTerm}
                  onChange={(e) => setHistorySearchTerm(e.target.value)}
                  placeholder="Buscar por nº, cliente, telefone ou item..."
                  className="w-full pl-9 pr-3 py-1.5 bg-stone-50 border border-stone-200 rounded-lg text-xs text-stone-800 focus:outline-none focus:border-stone-900 focus:bg-white transition-all"
                />
              </div>
            </div>

            {displayedHistoryOrders.length === 0 ? (
              <div className="py-8 text-center text-stone-400 text-xs font-medium">
                Nenhum pedido encontrado para os filtros selecionados.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-500 font-semibold uppercase">
                      <th className="py-2.5 px-3">Nº Pedido</th>
                      <th className="py-2.5 px-3">Data / Hora</th>
                      <th className="py-2.5 px-3">Cliente</th>
                      <th className="py-2.5 px-3">Tipo</th>
                      <th className="py-2.5 px-3">Itens</th>
                      <th className="py-2.5 px-3">Forma de Pagamento</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Valor</th>
                      <th className="py-2.5 px-3 text-center">Detalhes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {displayedHistoryOrders.map((o) => {
                      const isExpanded = expandedOrderId === o.id;
                      const isArchived48h = isOrderOlderThan48Hours(o);
                      const isCanceled = o.status === 'Cancelado';
                      const isCompleted = o.status === 'Entregue' || o.status === 'Pago' || o.status === 'Pronto';
                      const locCode = getOrderCodigoLocalizador(o);
                      const displayNum = formatOrderNumber(o.senha || o.id.slice(-3));
                      const paymentLabel = o.formaPagamentoDetalhe || o.metodoPagamento || 'Não informado';
                      const channelLabel =
                        o.tipoPedido === 'delivery'
                          ? 'Delivery'
                          : o.tipoPedido === 'retirada'
                          ? 'Retirada'
                          : 'Balcão / Totem';

                      return (
                        <React.Fragment key={o.id}>
                          <tr
                            onClick={() => setExpandedOrderId(isExpanded ? null : o.id)}
                            className={`hover:bg-stone-50/90 transition-colors cursor-pointer ${
                              isExpanded ? 'bg-stone-50' : ''
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-stone-900">{displayNum}</div>
                              <div className="text-[10px] font-mono text-stone-400">Loc: {locCode}</div>
                            </td>
                            <td className="py-2.5 px-3 text-stone-600 whitespace-nowrap">
                              <div>{o.dataCriacao}</div>
                              {isArchived48h && (
                                <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-stone-500 bg-stone-100 border border-stone-200 px-1.5 py-0.2 rounded mt-0.5">
                                  <Archive size={9} /> +48h (Arquivo)
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-stone-800">{o.cliente}</div>
                              {o.whatsapp && (
                                <div className="text-[10px] text-stone-400">{o.whatsapp}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-semibold text-[10px] uppercase">
                                {channelLabel}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-stone-600 max-w-[220px] truncate">
                              {(o.itens || []).map((i) => `${i.quantidade}x ${i.nomeProduto}`).join(', ')}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-stone-800 flex items-center gap-1">
                                <CreditCard size={12} className="text-stone-400 shrink-0" />
                                <span>{paymentLabel}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  isCanceled
                                    ? 'bg-rose-100 text-rose-700 border border-rose-200'
                                    : o.status === 'Entregue'
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                    : isCompleted
                                    ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                                }`}
                              >
                                {o.status === 'Entregue' ? 'Concluído' : o.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-stone-900 whitespace-nowrap">
                              R$ {Number(o.total || 0).toFixed(2).replace('.', ',')}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedOrderId(isExpanded ? null : o.id);
                                }}
                                className="p-1 rounded hover:bg-stone-200 text-stone-500 hover:text-stone-900 transition-colors cursor-pointer"
                                title="Ver detalhes do pedido"
                              >
                                {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                              </button>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-stone-50/80 border-b border-stone-200">
                              <td colSpan={9} className="p-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                  <div className="bg-white p-3.5 rounded-xl border border-stone-200 space-y-2">
                                    <div className="font-bold text-stone-800 uppercase text-[10px] tracking-wider border-b border-stone-100 pb-1.5">
                                      Itens do Pedido ({displayNum})
                                    </div>
                                    <div className="space-y-1.5">
                                      {(o.itens || []).map((item) => (
                                        <div key={item.id} className="flex justify-between items-start gap-2">
                                          <div>
                                            <span className="font-bold text-stone-900">
                                              {item.quantidade}x {item.nomeProduto}
                                            </span>
                                            {item.complementosSelecionados && item.complementosSelecionados.length > 0 && (
                                              <div className="text-[11px] text-stone-500 pl-2">
                                                + {item.complementosSelecionados.map((c) => c.ingredienteNome).join(', ')}
                                              </div>
                                            )}
                                            {item.ingredientesRemovidos && item.ingredientesRemovidos.length > 0 && (
                                              <div className="text-[11px] text-rose-600 pl-2">
                                                Sem: {item.ingredientesRemovidos.join(', ')}
                                              </div>
                                            )}
                                            {item.observacao && (
                                              <div className="text-[11px] text-amber-700 pl-2">
                                                Obs: {item.observacao}
                                              </div>
                                            )}
                                          </div>
                                          <span className="font-mono font-semibold text-stone-700 shrink-0">
                                            R$ {(item.precoUnitario * item.quantidade).toFixed(2).replace('.', ',')}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>

                                  <div className="bg-white p-3.5 rounded-xl border border-stone-200 space-y-2">
                                    <div className="font-bold text-stone-800 uppercase text-[10px] tracking-wider border-b border-stone-100 pb-1.5">
                                      Dados de Atendimento & Pagamento
                                    </div>
                                    <div className="space-y-1 text-stone-600">
                                      <div>
                                        <strong className="text-stone-800">Cliente:</strong> {o.cliente}
                                      </div>
                                      {o.whatsapp && (
                                        <div className="flex items-center gap-1">
                                          <Phone size={11} className="text-stone-400" />
                                          <strong className="text-stone-800">WhatsApp:</strong> {o.whatsapp}
                                        </div>
                                      )}
                                      <div>
                                        <strong className="text-stone-800">Pagamento Escolhido:</strong> {paymentLabel}
                                      </div>
                                      {o.trocoPara && (
                                        <div>
                                          <strong className="text-stone-800">Troco para:</strong> R$ {o.trocoPara}
                                        </div>
                                      )}
                                      {o.enderecoEntrega && (
                                        <div className="pt-1 flex items-start gap-1 text-stone-700">
                                          <MapPin size={12} className="text-amber-600 shrink-0 mt-0.5" />
                                          <span>
                                            <strong>Endereço:</strong> {o.enderecoEntrega.rua}, {o.enderecoEntrega.numero} -{' '}
                                            {o.enderecoEntrega.bairro}
                                            {o.enderecoEntrega.complemento ? ` (${o.enderecoEntrega.complemento})` : ''}
                                            {o.enderecoEntrega.taxaEntrega !== undefined
                                              ? ` • Taxa: R$ ${Number(o.enderecoEntrega.taxaEntrega).toFixed(2).replace('.', ',')}`
                                              : ''}
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Tráfego */}
      {activeSubTab === 'trafego' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-2xs space-y-4">
            <h3 className="text-base font-bold text-stone-900">
              Origem dos Pedidos Concluídos (Real)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-center space-y-1">
                <div className="text-xs font-bold text-blue-700 uppercase tracking-wider">
                  Total de Pedidos
                </div>
                <div className="text-3xl font-extrabold text-blue-900">{stats.completedCount}</div>
                <div className="text-[11px] text-blue-600 font-semibold">100% das vendas</div>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-center space-y-1">
                <div className="text-xs font-bold text-amber-800 uppercase tracking-wider">
                  Pedidos Delivery / WhatsApp
                </div>
                <div className="text-3xl font-extrabold text-amber-900">
                  {filteredOrders.filter((o) => o.tipoPedido === 'delivery').length}
                </div>
                <div className="text-[11px] text-amber-700 font-semibold">
                  {stats.completedCount > 0
                    ? (
                        (filteredOrders.filter((o) => o.tipoPedido === 'delivery').length /
                          stats.completedCount) *
                        100
                      ).toFixed(1)
                    : '0'}
                  % do total
                </div>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center space-y-1">
                <div className="text-xs font-bold text-emerald-800 uppercase tracking-wider">
                  Pedidos Totem / Presencial
                </div>
                <div className="text-3xl font-extrabold text-emerald-950">
                  {filteredOrders.filter((o) => o.tipoPedido !== 'delivery').length}
                </div>
                <div className="text-[11px] font-semibold text-emerald-700">
                  {stats.completedCount > 0
                    ? (
                        (filteredOrders.filter((o) => o.tipoPedido !== 'delivery').length /
                          stats.completedCount) *
                        100
                      ).toFixed(1)
                    : '0'}
                  % do total
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: Ofertas */}
      {activeSubTab === 'ofertas' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-2xs space-y-4">
            <h3 className="text-base font-bold text-stone-900">Visão Geral do Período</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-stone-50 border border-stone-200 p-4 rounded-xl">
                <div className="text-xs font-semibold text-stone-500">Faturamento das Vendas</div>
                <div className="text-2xl font-bold text-emerald-700 mt-1">
                  R$ {stats.totalRevenue.toFixed(2).replace('.', ',')}
                </div>
              </div>
              <div className="bg-stone-50 border border-stone-200 p-4 rounded-xl">
                <div className="text-xs font-semibold text-stone-500">Total de Pedidos Realizados</div>
                <div className="text-2xl font-bold text-stone-900 mt-1">{stats.completedCount}</div>
              </div>
              <div className="bg-stone-50 border border-stone-200 p-4 rounded-xl">
                <div className="text-xs font-semibold text-stone-500">Ticket Médio</div>
                <div className="text-2xl font-bold text-stone-900 mt-1">
                  R$ {stats.avgOrderValue.toFixed(2).replace('.', ',')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: Clientes */}
      {activeSubTab === 'clientes' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-2xs space-y-4">
            <h3 className="text-base font-bold text-stone-900">Segmentação de clientes (Dados Reais)</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="flex justify-between text-xs font-semibold text-stone-600">
                  <span>Total de Clientes Atendidos:</span>
                  <strong className="text-stone-900">{clientStats.totalClients}</strong>
                </div>
                <div className="flex justify-between text-xs font-semibold text-stone-600">
                  <span>Novos clientes no período:</span>
                  <strong className="text-stone-900">
                    {clientStats.newClients} ({clientStats.newClientsPercent}%)
                  </strong>
                </div>
                <div className="flex justify-between text-xs font-semibold text-stone-600">
                  <span>Clientes recorrentes ativos:</span>
                  <strong className="text-stone-900">
                    {clientStats.returningClients} ({clientStats.returningClientsPercent}%)
                  </strong>
                </div>
              </div>

              <div className="bg-stone-50 p-4 rounded-xl border border-stone-200 text-center space-y-2">
                <div className="text-xs font-bold text-stone-700">Taxa de Novos Clientes</div>
                <div className="text-3xl font-extrabold text-blue-600">
                  {clientStats.newClientsPercent}%
                </div>
                <div className="text-xs text-stone-500 font-medium">
                  fizeram seu 1º pedido na loja durante este período
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: Itens mais vendidos */}
      {activeSubTab === 'itens' && (
        <div className="bg-white rounded-xl border border-stone-200 p-5 shadow-2xs space-y-4">
          <h3 className="text-base font-bold text-stone-900">
            Desempenho por Item / Produto (Calculado do Histórico de Vendas)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-stone-500 font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Produto</th>
                  <th className="py-3 px-4 text-center">Unidades Vendidas</th>
                  <th className="py-3 px-4 text-right">Preço Unitário</th>
                  <th className="py-3 px-4 text-right">Receita Total Gerada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 font-medium text-stone-800">
                {itemPerformance.map((item) => (
                  <tr key={item.id} className="hover:bg-stone-50 transition-colors">
                    <td className="py-3 px-4 font-semibold text-stone-900">{item.nome}</td>
                    <td className="py-3 px-4 text-center font-bold text-stone-800">
                      {item.quantidade}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-stone-600">
                      R$ {item.precoUnitario.toFixed(2).replace('.', ',')}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-700 font-mono">
                      R$ {item.receitaTotal.toFixed(2).replace('.', ',')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default PerformanceView;
