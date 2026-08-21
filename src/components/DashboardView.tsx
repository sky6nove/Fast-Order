import React from 'react';
import { useStore } from '../context/StoreContext';
import { ShoppingCart, DollarSign, Package, TrendingUp, Clock, Box, CheckCircle2 } from 'lucide-react';

export const DashboardView: React.FC = () => {
  const { orders, products, categories } = useStore();

  // Metric calculations
  const totalOrdersToday = orders.length;

  const faturamentoHoje = orders
    .filter((o) => o.status !== 'Cancelado' && o.status !== 'Aguardando Pagamento')
    .reduce((acc, curr) => acc + curr.total, 0);

  const activeProductsCount = products.filter((p) => p.ativo).length;
  const categoriesCount = categories.length;

  const aguardandoPagamentoCount = orders.filter((o) => o.status === 'Aguardando Pagamento').length;
  const emPreparoCount = orders.filter((o) => o.status === 'Preparando').length;
  const prontosCount = orders.filter((o) => o.status === 'Pronto').length;

  const recentOrders = orders.slice(0, 10);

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
        <div className="bg-white p-6 rounded-xl border border-stone-200/90 shadow-xs flex items-center justify-between transition-all hover:border-stone-300">
          <div>
            <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-widest mb-1.5">Pedidos Hoje</p>
            <p className="text-3xl font-serif font-bold text-stone-900">{totalOrdersToday}</p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-stone-100 text-stone-800 border border-stone-200 flex items-center justify-center shrink-0">
            <ShoppingCart size={20} className="text-[#D94B2B]" />
          </div>
        </div>

        {/* Card 2: Faturamento Hoje */}
        <div className="bg-white p-6 rounded-xl border border-stone-200/90 shadow-xs flex items-center justify-between transition-all hover:border-stone-300">
          <div>
            <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-widest mb-1.5">Faturamento Hoje</p>
            <p className="text-3xl font-serif font-bold text-stone-900">
              R$ {faturamentoHoje.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-stone-100 text-stone-800 border border-stone-200 flex items-center justify-center shrink-0">
            <DollarSign size={20} className="text-[#D94B2B]" />
          </div>
        </div>

        {/* Card 3: Produtos Ativos */}
        <div className="bg-white p-6 rounded-xl border border-stone-200/90 shadow-xs flex items-center justify-between transition-all hover:border-stone-300">
          <div>
            <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-widest mb-1.5">Produtos Ativos</p>
            <p className="text-3xl font-serif font-bold text-stone-900">{activeProductsCount}</p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-stone-100 text-stone-800 border border-stone-200 flex items-center justify-center shrink-0">
            <Package size={20} className="text-stone-700" />
          </div>
        </div>

        {/* Card 4: Categorias */}
        <div className="bg-white p-6 rounded-xl border border-stone-200/90 shadow-xs flex items-center justify-between transition-all hover:border-stone-300">
          <div>
            <p className="text-[11px] font-semibold text-stone-500 uppercase tracking-widest mb-1.5">Categorias</p>
            <p className="text-3xl font-serif font-bold text-stone-900">{categoriesCount}</p>
          </div>
          <div className="w-11 h-11 rounded-lg bg-stone-100 text-stone-800 border border-stone-200 flex items-center justify-center shrink-0">
            <TrendingUp size={20} className="text-stone-700" />
          </div>
        </div>
      </div>

      {/* Realtime Order Status Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Aguardando Pagamento */}
        <div className="bg-amber-50/50 p-5 rounded-xl border border-amber-200/70 flex items-center gap-4">
          <div className="w-11 h-11 rounded-lg bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
            <Clock size={20} />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-900">Aguardando Pagamento</p>
            <p className="text-2xl font-serif font-bold text-amber-950">{aguardandoPagamentoCount}</p>
          </div>
        </div>

        {/* Em Preparo */}
        <div className="bg-orange-50/50 p-5 rounded-xl border border-orange-200/70 flex items-center gap-4">
          <div className="w-11 h-11 rounded-lg bg-orange-100 text-orange-800 border border-orange-200 flex items-center justify-center shrink-0">
            <Box size={20} />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-900">Em Preparo</p>
            <p className="text-2xl font-serif font-bold text-orange-950">{emPreparoCount}</p>
          </div>
        </div>

        {/* Prontos para Retirada */}
        <div className="bg-emerald-50/50 p-5 rounded-xl border border-emerald-200/70 flex items-center gap-4">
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
        <div className="p-5 border-b border-stone-200/80 bg-[#FAF8F5]/60 flex items-center justify-between">
          <h2 className="text-base font-serif font-bold text-stone-900">Pedidos Recentes</h2>
          <span className="text-xs font-semibold text-stone-500 uppercase tracking-widest">Últimos 10 registados</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-200/80 text-[11px] font-semibold text-stone-500 uppercase tracking-widest bg-[#FAF8F5]/40">
                <th className="py-3.5 px-6">Senha</th>
                <th className="py-3.5 px-6">Cliente</th>
                <th className="py-3.5 px-6">Total</th>
                <th className="py-3.5 px-6">Status</th>
                <th className="py-3.5 px-6">Horário</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {recentOrders.map((order) => (
                <tr key={order.id} className="hover:bg-[#FAF8F5]/60 transition-colors">
                  <td className="py-4 px-6 font-serif font-bold text-stone-900">#{order.senha}</td>
                  <td className="py-4 px-6 font-medium text-stone-700">{order.cliente}</td>
                  <td className="py-4 px-6 font-serif font-bold text-stone-900">
                    R$ {order.total.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-4 px-6">{getStatusBadge(order.status)}</td>
                  <td className="py-4 px-6 text-stone-500 text-xs font-mono">{order.dataCriacao}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
