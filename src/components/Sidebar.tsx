import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { SystemPermission } from '../types';
import {
  LayoutDashboard,
  TrendingUp,
  Package,
  ClipboardList,
  Settings,
  Users,
  BookOpen,
  Monitor,
  ChefHat,
  Bell,
  Bike,
  Store,
  ExternalLink,
  LogOut,
  Shield,
  User,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronLeft,
  ChevronRight,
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
  | 'users'
  | 'usuarios'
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
  const { currentUser, logout, hasPermission } = store;
  const currentTab = props.currentTab || store.activeTab;
  const handleSelectTab = props.onSelectTab || store.setActiveTab;
  const handleOpenView = props.onOpenView || store.setActiveTab;

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('fastorder_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('fastorder_sidebar_collapsed', String(next));
      } catch (e) {
        console.error(e);
      }
      return next;
    });
  };

  const allMenuItems: { id: SystemPermission; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
    { id: 'desempenho', label: 'Desempenho', icon: <TrendingUp size={18} /> },
    { id: 'products', label: 'Produtos', icon: <Package size={18} /> },
    { id: 'orders', label: 'Pedidos', icon: <ClipboardList size={18} /> },
    { id: 'settings', label: 'Configurações', icon: <Settings size={18} /> },
    { id: 'users', label: 'Usuários', icon: <Users size={18} /> },
    { id: 'manual', label: 'Manual', icon: <BookOpen size={18} /> },
  ];

  // Filter main menu items based on permissions
  const allowedMenuItems = allMenuItems.filter((item) => hasPermission(item.id));

  // Check which operational views are allowed
  const canAccessTotem = hasPermission('totem');
  const canAccessCozinha = hasPermission('cozinha');
  const canAccessPainel = hasPermission('painel');
  const canAccessDelivery = hasPermission('delivery');
  const canAccessPdv = hasPermission('pdv');

  const hasAnyOperationalView =
    canAccessTotem || canAccessCozinha || canAccessPainel || canAccessDelivery || canAccessPdv;

  const storeInitial = (store.settings.nomeLoja || 'FastOrder').charAt(0).toUpperCase();

  return (
    <aside
      className={`${
        isCollapsed ? 'w-20' : 'w-64'
      } bg-[#18181B] text-stone-200 flex flex-col h-screen sticky top-0 border-r border-stone-800 shadow-sm shrink-0 select-none transition-all duration-300 ease-in-out`}
    >
      {/* Brand Header & Collapse Toggle */}
      <div className={`p-4 border-b border-stone-800 flex items-center ${isCollapsed ? 'flex-col gap-3 justify-center' : 'justify-between gap-2'}`}>
        {!isCollapsed ? (
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-serif font-bold text-[#FDFCFB] tracking-tight truncate flex items-center gap-1.5">
              {store.settings.nomeLoja || 'FastOrder'}
            </h1>
            <p className="text-[10px] text-stone-400 font-semibold tracking-wider uppercase mt-0.5">Gestão Editorial</p>
          </div>
        ) : (
          <div
            className="w-10 h-10 rounded-xl bg-stone-800 border border-stone-700 flex items-center justify-center font-bold text-base text-[#FDFCFB] shadow-sm shrink-0"
            title={store.settings.nomeLoja || 'FastOrder'}
          >
            {storeInitial}
          </div>
        )}

        {/* Toggle Collapse Button */}
        <button
          id="btn-collapse-sidebar"
          type="button"
          onClick={toggleCollapse}
          className="p-2 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors cursor-pointer shrink-0 border border-stone-700/50"
          title={isCollapsed ? 'Expandir Menu Principal' : 'Colapsar Menu Principal'}
          aria-label={isCollapsed ? 'Expandir menu' : 'Colapsar menu'}
        >
          {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>

      {/* Main Navigation */}
      <nav className={`flex-1 ${isCollapsed ? 'px-2' : 'px-3'} py-4 space-y-1.5 overflow-y-auto overflow-x-hidden`}>
        {allowedMenuItems.map((item) => {
          const isActive =
            currentTab === item.id ||
            (item.id === 'products' &&
              (currentTab === 'produtos' ||
                currentTab === 'categories' ||
                currentTab === 'categorias' ||
                currentTab === 'complements' ||
                currentTab === 'ingredients')) ||
            (item.id === 'orders' && currentTab === 'pedidos') ||
            (item.id === 'settings' && currentTab === 'configuracoes') ||
            (item.id === 'users' && currentTab === 'usuarios');

          return (
            <button
              key={item.id}
              id={`nav-item-${item.id}`}
              onClick={() => handleSelectTab(item.id)}
              title={isCollapsed ? item.label : undefined}
              className={`w-full flex items-center ${
                isCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-3.5 py-2.5'
              } rounded-xl text-sm transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-[#D94B2B] text-white font-semibold shadow-sm'
                  : 'text-stone-300 font-medium hover:text-white hover:bg-stone-800/70'
              }`}
            >
              <span className={isActive ? 'text-white shrink-0' : 'text-stone-400 shrink-0'}>{item.icon}</span>
              {!isCollapsed && <span className="tracking-wide truncate">{item.label}</span>}
            </button>
          );
        })}

        {hasAnyOperationalView && (
          <>
            <div className="pt-3 pb-1">
              <div className="h-px bg-stone-800/80 mx-1 mb-2.5" />
              {!isCollapsed && (
                <p className="px-2 text-[10px] font-semibold uppercase tracking-widest text-stone-500 mb-2">Visões Operacionais</p>
              )}
            </div>

            {/* Quick External Views Launchers */}
            <div className={`space-y-1.5 ${isCollapsed ? 'px-0' : 'px-1'}`}>
              {canAccessTotem && (
                isCollapsed ? (
                  <button
                    id="nav-operational-totem"
                    onClick={() => handleOpenView('totem')}
                    className="w-full flex items-center justify-center p-2.5 text-stone-300 rounded-xl hover:bg-stone-800 hover:text-white transition-colors group cursor-pointer"
                    title="Abrir Totem de Autoatendimento"
                  >
                    <Monitor size={18} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
                  </button>
                ) : (
                  <div className="flex items-center justify-between px-3 py-2 text-stone-300 rounded-lg hover:bg-stone-800/50 group">
                    <div className="flex items-center gap-2 text-xs font-medium">
                      <Monitor size={15} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
                      <span>Totem</span>
                    </div>
                    <button
                      onClick={() => handleOpenView('totem')}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-stone-800 text-stone-200 rounded border border-stone-700/60 hover:bg-[#D94B2B] hover:border-[#D94B2B] hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      Abrir
                      <ExternalLink size={10} />
                    </button>
                  </div>
                )
              )}

              {canAccessCozinha && (
                isCollapsed ? (
                  <button
                    id="nav-operational-cozinha"
                    onClick={() => handleOpenView('cozinha')}
                    className="w-full flex items-center justify-center p-2.5 text-stone-300 rounded-xl hover:bg-stone-800 hover:text-white transition-colors group cursor-pointer"
                    title="Abrir Painel da Cozinha (KDS)"
                  >
                    <ChefHat size={18} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
                  </button>
                ) : (
                  <div className="flex items-center justify-between px-3 py-2 text-stone-300 rounded-lg hover:bg-stone-800/50 group">
                    <div className="flex items-center gap-2 text-xs font-medium">
                      <ChefHat size={15} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
                      <span>Cozinha</span>
                    </div>
                    <button
                      onClick={() => handleOpenView('cozinha')}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-stone-800 text-stone-200 rounded border border-stone-700/60 hover:bg-[#D94B2B] hover:border-[#D94B2B] hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      Abrir
                      <ExternalLink size={10} />
                    </button>
                  </div>
                )
              )}

              {canAccessPainel && (
                isCollapsed ? (
                  <button
                    id="nav-operational-painel"
                    onClick={() => handleOpenView('painel')}
                    className="w-full flex items-center justify-center p-2.5 text-stone-300 rounded-xl hover:bg-stone-800 hover:text-white transition-colors group cursor-pointer"
                    title="Abrir Painel de Chamada de Senhas"
                  >
                    <Bell size={18} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
                  </button>
                ) : (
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
                )
              )}

              {canAccessDelivery && (
                isCollapsed ? (
                  <button
                    id="nav-operational-delivery"
                    onClick={() => handleOpenView('delivery')}
                    className="w-full flex items-center justify-center p-2.5 text-amber-500 rounded-xl hover:bg-stone-800 hover:text-white transition-colors group cursor-pointer"
                    title="Abrir Cardápio Delivery"
                  >
                    <Bike size={18} className="text-amber-500 group-hover:text-[#D94B2B] transition-colors" />
                  </button>
                ) : (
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
                )
              )}

              {canAccessPdv && (
                isCollapsed ? (
                  <button
                    id="nav-operational-pdv"
                    onClick={() => handleOpenView('pdv')}
                    className="w-full flex items-center justify-center p-2.5 text-emerald-500 rounded-xl hover:bg-stone-800 hover:text-white transition-colors group cursor-pointer"
                    title="Abrir Painel PDV"
                  >
                    <Store size={18} className="text-emerald-500 group-hover:text-[#D94B2B] transition-colors" />
                  </button>
                ) : (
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
                )
              )}
            </div>
          </>
        )}
      </nav>

      {/* User Session Footer */}
      {currentUser && (
        <div className={`border-t border-stone-800 bg-[#141416] ${isCollapsed ? 'p-2' : 'p-3'}`}>
          {isCollapsed ? (
            <div className="flex flex-col items-center gap-2 py-1">
              <div
                className="w-9 h-9 rounded-xl bg-[#D94B2B] text-white flex items-center justify-center font-bold text-xs shadow-2xs cursor-default"
                title={`${currentUser.nome || currentUser.username} (${currentUser.role === 'admin' ? 'Admin' : 'Operador'})`}
              >
                {currentUser.nome ? currentUser.nome.charAt(0).toUpperCase() : currentUser.username.charAt(0).toUpperCase()}
              </div>
              <button
                id="btn-logout-sidebar-collapsed"
                onClick={logout}
                className="p-2 text-stone-400 hover:text-red-400 hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                title="Sair / Encerrar Sessão"
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-stone-900/80 border border-stone-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#D94B2B] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  {currentUser.nome ? currentUser.nome.charAt(0).toUpperCase() : currentUser.username.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-stone-200 truncate">
                    {currentUser.nome || currentUser.username}
                  </p>
                  <div className="flex items-center gap-1">
                    {currentUser.role === 'admin' ? (
                      <span className="text-[10px] text-purple-400 font-semibold flex items-center gap-0.5">
                        <Shield size={10} /> Admin
                      </span>
                    ) : (
                      <span className="text-[10px] text-stone-400 font-semibold flex items-center gap-0.5">
                        <User size={10} /> Operador
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                id="btn-logout-sidebar"
                onClick={logout}
                className="p-1.5 text-stone-400 hover:text-red-400 hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer shrink-0"
                title="Sair / Encerrar Sessão"
              >
                <LogOut size={16} />
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};


