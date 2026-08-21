import React from 'react';
import { useStore } from '../context/StoreContext';
import {
  LayoutDashboard,
  TrendingUp,
  Folder,
  Package,
  Layers,
  Utensils,
  ClipboardList,
  Settings,
  BookOpen,
  Monitor,
  ChefHat,
  Bell,
  Bike,
  Store,
  ExternalLink,
} from 'lucide-react';

export type AdminTab =
  | 'dashboard'
  | 'desempenho'
  | 'categories'
  | 'products'
  | 'complements'
  | 'ingredients'
  | 'orders'
  | 'settings'
  | 'manual'
  | 'categorias'
  | 'produtos'
  | 'complementos'
  | 'ingredientes'
  | 'pedidos'
  | 'configuracoes';

interface SidebarProps {
  currentTab?: string;
  onSelectTab?: (tab: string) => void;
  onOpenView?: (view: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = (props) => {
  const store = useStore();
  const currentTab = props.currentTab || store.activeTab;
  const handleSelectTab = props.onSelectTab || store.setActiveTab;
  const handleOpenView = props.onOpenView || store.setActiveTab;

  const menuItems: { id: string; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
    { id: 'desempenho', label: 'Desempenho', icon: <TrendingUp size={18} /> },
    { id: 'products', label: 'Produtos', icon: <Package size={18} /> },
    { id: 'orders', label: 'Pedidos', icon: <ClipboardList size={18} /> },
    { id: 'settings', label: 'Configurações', icon: <Settings size={18} /> },
    { id: 'manual', label: 'Manual', icon: <BookOpen size={18} /> },
  ];

  return (
    <aside className="w-64 bg-[#18181B] text-stone-200 flex flex-col h-screen sticky top-0 border-r border-stone-800 shadow-sm shrink-0 select-none">
      {/* Brand Header */}
      <div className="p-6 border-b border-stone-800">
        <h1 className="text-2xl font-serif font-bold text-[#FDFCFB] tracking-tight flex items-center gap-2">
          FastOrder
        </h1>
        <p className="text-[11px] text-stone-400 font-semibold tracking-wider uppercase mt-0.5">Gestão Editorial</p>
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
        {menuItems.map((item) => {
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelectTab(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm transition-all duration-150 ${
                isActive
                  ? 'bg-[#D94B2B] text-white font-semibold shadow-sm'
                  : 'text-stone-300 font-medium hover:text-white hover:bg-stone-800/70'
              }`}
            >
              <span className={isActive ? 'text-white' : 'text-stone-400'}>{item.icon}</span>
              <span className="tracking-wide">{item.label}</span>
            </button>
          );
        })}

        <div className="pt-4 pb-2">
          <div className="h-px bg-stone-800/80 mx-2 mb-3" />
          <p className="px-3 text-[10px] font-semibold uppercase tracking-widest text-stone-500 mb-2">Visões Operacionais</p>
        </div>

        {/* Quick External Views Launchers */}
        <div className="space-y-1 px-1">
          <div className="flex items-center justify-between px-3 py-2 text-stone-300 rounded-lg hover:bg-stone-800/50 group">
            <div className="flex items-center gap-2 text-xs font-medium">
              <Monitor size={15} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
              <span>Totem</span>
            </div>
            <button
              onClick={() => handleOpenView('totem')}
              className="px-2.5 py-1 text-[11px] font-semibold bg-stone-800 text-stone-200 rounded border border-stone-700/60 hover:bg-[#D94B2B] hover:border-[#D94B2B] hover:text-white transition-colors flex items-center gap-1"
            >
              Abrir
              <ExternalLink size={10} />
            </button>
          </div>

          <div className="flex items-center justify-between px-3 py-2 text-stone-300 rounded-lg hover:bg-stone-800/50 group">
            <div className="flex items-center gap-2 text-xs font-medium">
              <ChefHat size={15} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
              <span>Cozinha</span>
            </div>
            <button
              onClick={() => handleOpenView('cozinha')}
              className="px-2.5 py-1 text-[11px] font-semibold bg-stone-800 text-stone-200 rounded border border-stone-700/60 hover:bg-[#D94B2B] hover:border-[#D94B2B] hover:text-white transition-colors flex items-center gap-1"
            >
              Abrir
              <ExternalLink size={10} />
            </button>
          </div>

          <div className="flex items-center justify-between px-3 py-2 text-stone-300 rounded-lg hover:bg-stone-800/50 group">
            <div className="flex items-center gap-2 text-xs font-medium">
              <Bell size={15} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
              <span>Painel Chamada</span>
            </div>
            <button
              onClick={() => handleOpenView('painel')}
              className="px-2.5 py-1 text-[11px] font-semibold bg-stone-800 text-stone-200 rounded border border-stone-700/60 hover:bg-[#D94B2B] hover:border-[#D94B2B] hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
            >
              Abrir
              <ExternalLink size={10} />
            </button>
          </div>

          <div className="flex items-center justify-between px-3 py-2 text-stone-300 rounded-lg hover:bg-stone-800/50 group">
            <div className="flex items-center gap-2 text-xs font-medium">
              <Bike size={15} className="text-amber-500 group-hover:text-[#D94B2B] transition-colors" />
              <span>Cardápio Delivery</span>
            </div>
            <button
              onClick={() => handleOpenView('delivery')}
              className="px-2.5 py-1 text-[11px] font-semibold bg-amber-600 text-white rounded border border-amber-500 hover:bg-[#D94B2B] hover:border-[#D94B2B] transition-colors flex items-center gap-1 cursor-pointer"
              title="Abrir Cardápio do Cliente para Delivery / Pedidos em Casa"
            >
              Abrir
              <ExternalLink size={10} />
            </button>
          </div>

          <div className="flex items-center justify-between px-3 py-2 text-stone-300 rounded-lg hover:bg-stone-800/50 group">
            <div className="flex items-center gap-2 text-xs font-medium">
              <Store size={15} className="text-emerald-500 group-hover:text-[#D94B2B] transition-colors" />
              <span>Painel PDV</span>
            </div>
            <button
              onClick={() => handleOpenView('pdv')}
              className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 text-white rounded border border-emerald-500 hover:bg-[#D94B2B] hover:border-[#D94B2B] transition-colors flex items-center gap-1 cursor-pointer"
              title="Abrir Painel PDV de Atendimento e Operação de Loja"
            >
              Abrir
              <ExternalLink size={10} />
            </button>
          </div>
        </div>
      </nav>
    </aside>
  );
};
