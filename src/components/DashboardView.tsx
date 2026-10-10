import React, { useState, useMemo, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { getOrderTimestamp, formatOrderNumber } from '../utils/orderUtils';
import { ShoppingCart, DollarSign, Package, TrendingUp, Clock, Box, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';

export const DashboardView: React.FC = () => {
  const { orders, products, categories, setActiveTab } = useStore();
  const [recentPage, setRecentPage] = useState(1);
  const ITEMS_PER_PAGE = 5;
  const MAX_RECENT_ORDERS = 20;

  // Sort orders newest first by timestamp
  const sortedOrders = useMemo(() => {
    return [...orders].sort((a, b) => getOrderTimestamp(b) - getOrderTimestamp(a));
  }, [orders]);

  // Filter orders created strictly today (local day 00:00:00 to 23:59:59)
  const ordersToday = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();

    return sortedOrders.filter((o) => {
      const ts = getOrderTimestamp(o);
      if (!ts) return false;
      return ts >= startOfToday && ts <= endOfToday;
    });
  }, [sortedOrders]);

  // Metric calculations strictly for today
  const totalOrdersToday = ordersToday.length;

  const faturamentoHoje = useMemo(() => {
    return ordersToday
      .filter((o) => o.status !== 'Cancelado' && o.status !== 'Aguardando Pagamento')
      .reduce((acc, curr) => acc + (Number(curr.total) || 0), 0);
  }, [ordersToday]);

  const activeProductsCount = products.filter((p) => p.ativo).length;
  const categoriesCount = categories.length;

  const aguardandoPagamentoCount = ordersToday.filter((o) => o.status === 'Aguardando Pagamento').length;
  const emPreparoCount = ordersToday.filter((o) => o.status === 'Preparando').length;
  const prontosCount = ordersToday.filter((o) => o.status === 'Pronto').length;

  // Last 20 recent orders with pagination
  const last20Orders = useMemo(() => sortedOrders.slice(0, MAX_RECENT_ORDERS), [sortedOrders]);
  const totalPages = Math.max(1, Math.ceil(last20Orders.length / ITEMS_PER_PAGE));

  useEffect(() => {
    if (recentPage > totalPages) {
      setRecentPage(totalPages);
    }
  }, [recentPage, totalPages]);

  const paginatedRecentOrders = useMemo(() => {
    const startIndex = (recentPage - 1) * ITEMS_PER_PAGE;
    return last20Orders.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [last20Orders, recentPage]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Aguardando Pagamento':
        return <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-amber-50 text-amber-900 border border-amber-200">Aguardando</span>;
      case 'Pago':
        return <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-stone-100 text-stone-800 border border-stone-200">Pago</span>;
      case 'Preparando':
        return <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-orange-50 text-orange-900 border border-orange-200">Em Preparo</span>;
      case 'Pronto':
        return <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-emerald-50 text-emerald-900 border border-emerald-200">Pronto</span>;
      case 'Saiu para Entrega':
        return <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-blue-50 text-blue-900 border border-blue-200">Saiu p/ Entrega</span>;
      case 'Entregue':
        return <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-stone-100 text-stone-600 border border-stone-200">Entregue</span>;
      case 'Cancelado':
        return <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-red-50 text-red-900 border border-red-200">Cancelado</span>;
      default:
        return <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider bg-stone-100 text-stone-700 border border-stone-200">{status}</span>;
    }
  };

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="border-b border-stone-200 pb-5">
        <p className="text-xs font-semibold text-[#D94B2B] uppercase tracking-widest mb-1">Visão Geral</p>
        <h1 className="text-3xl font-serif font-bold text-stone-900 tracking-tight">Dashboard</h1>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Pedidos Hoje */}
        <div
          onClick={() => setActiveTab('orders')}
          className="bg-white p-6 rounded-xl border border-stone-200/90 shadow-xs flex items-center justify-between transition-all hover:border-stone-400 hover:shadow-sm cursor-pointer group"
          title="Ver todos os pedidos"
        >
          <div>
            <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-widest mb-1.5 group-hover:text-[#D94B2B] transition-colors">Pedidos Hoje</p>
            <p className="text-3xl font-serif font-bold text-stone-900">{totalOrdersToday}</p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-stone-100 group-hover:bg-[#D94B2B]/10 text-stone-800 border border-stone-200 flex items-center justify-center shrink-0 transition-colors">
            <ShoppingCart size={20} className="text-[#D94B2B]" />
          </div>
        </div>

        {/* Card 2: Faturamento Hoje */}
        <div
          onClick={() => setActiveTab('desempenho')}
          className="bg-white p-6 rounded-xl border border-stone-200/90 shadow-xs flex items-center justify-between transition-all hover:border-stone-400 hover:shadow-sm cursor-pointer group"
          title="Ver relatório de desempenho e faturamento"
        >
          <div>
            <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-widest mb-1.5 group-hover:text-[#D94B2B] transition-colors">Faturamento Hoje</p>
            <p className="text-3xl font-serif font-bold text-stone-900">
              R$ {faturamentoHoje.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-stone-100 group-hover:bg-[#D94B2B]/10 text-stone-800 border border-stone-200 flex items-center justify-center shrink-0 transition-colors">
            <DollarSign size={20} className="text-[#D94B2B]" />
          </div>
        </div>

        {/* Card 3: Produtos Ativos */}
        <div
          onClick={() => setActiveTab('products')}
          className="bg-white p-6 rounded-xl border border-stone-200/90 shadow-xs flex items-center justify-between transition-all hover:border-stone-400 hover:shadow-sm cursor-pointer group"
          title="Gerenciar produtos do cardápio"
        >
          <div>
            <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-widest mb-1.5 group-hover:text-[#D94B2B] transition-colors">Produtos Ativos</p>
            <p className="text-3xl font-serif font-bold text-stone-900">{activeProductsCount}</p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-stone-100 group-hover:bg-stone-200 text-stone-800 border border-stone-200 flex items-center justify-center shrink-0 transition-colors">
            <Package size={20} className="text-stone-700" />
          </div>
        </div>

        {/* Card 4: Categorias */}
        <div
          onClick={() => setActiveTab('categories')}
          className="bg-white p-6 rounded-xl border border-stone-200/90 shadow-xs flex items-center justify-between transition-all hover:border-stone-400 hover:shadow-sm cursor-pointer group"
          title="Gerenciar categorias do cardápio"
        >
          <div>
            <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-widest mb-1.5 group-hover:text-[#D94B2B] transition-colors">Categorias</p>
            <p className="text-3xl font-serif font-bold text-stone-900">{categoriesCount}</p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-stone-100 group-hover:bg-stone-200 text-stone-800 border border-stone-200 flex items-center justify-center shrink-0 transition-colors">
            <TrendingUp size={20} className="text-stone-700" />
          </div>
        </div>
      </div>

      {/* Realtime Order Status Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Aguardando Pagamento */}
        <div
          onClick={() => setActiveTab('orders')}
          className="bg-amber-50/50 hover:bg-amber-50 p-5 rounded-xl border border-amber-200/70 hover:border-amber-300 flex items-center gap-4 cursor-pointer transition-all shadow-2xs"
          title="Ver pedidos aguardando pagamento de hoje"
        >
          <div className="w-11 h-11 rounded-lg bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
            <Clock size={20} />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-900">Aguardando Pagamento</p>
            <p className="text-2xl font-serif font-bold text-amber-950">{aguardandoPagamentoCount}</p>
          </div>
        </div>

        {/* Em Preparo */}
        <div
          onClick={() => setActiveTab('orders')}
          className="bg-orange-50/50 hover:bg-orange-50 p-5 rounded-xl border border-orange-200/70 hover:border-orange-300 flex items-center gap-4 cursor-pointer transition-all shadow-2xs"
          title="Ver pedidos em preparo de hoje"
        >
          <div className="w-11 h-11 rounded-lg bg-orange-100 text-orange-800 border border-orange-200 flex items-center justify-center shrink-0">
            <Box size={20} />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-900">Em Preparo</p>
            <p className="text-2xl font-serif font-bold text-orange-950">{emPreparoCount}</p>
          </div>
        </div>

        {/* Prontos para Retirada */}
        <div
          onClick={() => setActiveTab('orders')}
          className="bg-emerald-50/50 hover:bg-emerald-50 p-5 rounded-xl border border-emerald-200/70 hover:border-emerald-300 flex items-center gap-4 cursor-pointer transition-all shadow-2xs"
          title="Ver pedidos prontos para retirada de hoje"
        >
          <div className="w-11 h-11 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center justify-center shrink-0">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-900">Prontos para Retirada</p>
            <p className="text-2xl font-serif font-bold text-emerald-950">{prontosCount}</p>
          </div>
        </div>
      </div>

      {/* Recent Orders Table */}
      <div className="bg-white rounded-xl border border-stone-200/90 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-stone-200/80 bg-[#FAF8F5]/60 flex items-center justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-serif font-bold text-stone-900">Pedidos Recentes</h2>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-stone-200/70 text-stone-700">
                Últimos {last20Orders.length}
              </span>
            </div>
            <p className="text-xs text-stone-500">Exibindo até os últimos 20 pedidos registrados no sistema</p>
          </div>
          <button
            onClick={() => setActiveTab('orders')}
            className="text-xs font-semibold text-[#D94B2B] hover:text-[#b83d21] hover:underline flex items-center gap-1 cursor-pointer"
          >
            Ver todos os pedidos →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200/80 text-[11px] font-semibold text-stone-500 uppercase tracking-widest bg-[#FAF8F5]/40">
                <th className="py-3.5 px-6">Nº Pedido</th>
                <th className="py-3.5 px-6">Cliente</th>
                <th className="py-3.5 px-6">Total</th>
                <th className="py-3.5 px-6">Status</th>
                <th className="py-3.5 px-6">Horário</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {paginatedRecentOrders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-6 text-center text-stone-400 text-sm">
                    Nenhum pedido registrado ainda.
                  </td>
                </tr>
              ) : (
                paginatedRecentOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#FAF8F5]/60 transition-colors">
                    <td className="py-4 px-6 font-serif font-bold text-stone-900">#{formatOrderNumber(order.senha)}</td>
                    <td className="py-4 px-6 font-medium text-stone-700">{order.cliente}</td>
                    <td className="py-4 px-6 font-serif font-bold text-stone-900">
                      R$ {(Number(order.total) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-4 px-6">{getStatusBadge(order.status)}</td>
                    <td className="py-4 px-6 text-stone-500 text-xs font-mono">{order.dataCriacao}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {last20Orders.length > 0 && (
          <div className="px-6 py-3.5 border-t border-stone-200/80 bg-[#FAF8F5]/40 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs text-stone-500">
              Mostrando <span className="font-semibold text-stone-700">{(recentPage - 1) * ITEMS_PER_PAGE + 1}</span> a{' '}
              <span className="font-semibold text-stone-700">
                {Math.min(recentPage * ITEMS_PER_PAGE, last20Orders.length)}
              </span>{' '}
              de <span className="font-semibold text-stone-700">{last20Orders.length}</span> pedidos recentes
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRecentPage((p) => Math.max(1, p - 1))}
                disabled={recentPage === 1}
                className="p-1.5 rounded-lg border border-stone-200 bg-white text-stone-600 hover:bg-stone-100 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                title="Página anterior"
              >
                <ChevronLeft size={16} />
              </button>
              {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setRecentPage(pageNum)}
                  className={`min-w-[30px] h-[30px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    recentPage === pageNum
                      ? 'bg-[#D94B2B] text-white border border-[#D94B2B]'
                      : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {pageNum}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setRecentPage((p) => Math.min(totalPages, p + 1))}
                disabled={recentPage === totalPages}
                className="p-1.5 rounded-lg border border-stone-200 bg-white text-stone-600 hover:bg-stone-100 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                title="Próxima página"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

