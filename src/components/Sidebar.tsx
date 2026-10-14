import React, { useState, useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { SystemPermission } from '../types';
import { getOperationalUrl, OperationalModule } from '../utils/securityTokens';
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
  Compass,
  Store,
  ExternalLink,
  LogOut,
  Shield,
  User,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronLeft,
  ChevronRight,
  Building2,
  Layers,
  Smartphone,
} from 'lucide-react';

export type AdminTab =
  | 'dashboard'
  | 'desempenho'
  | 'categories'
  | 'products'
  | 'combos'
  | 'complements'
  | 'ingredients'
  | 'orders'
  | 'settings'
  | 'users'
  | 'usuarios'
  | 'manual'
  | 'raios'
  | 'raios-entrega'
  | 'categorias'
  | 'produtos'
  | 'complementos'
  | 'ingredientes'
  | 'pedidos'
  | 'configuracoes'
  | 'multitenant'
  | 'empresas';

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

  const allMenuItems: { id: string; perm: SystemPermission; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', perm: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
    { id: 'desempenho', perm: 'desempenho', label: 'Desempenho', icon: <TrendingUp size={18} /> },
    { id: 'products', perm: 'products', label: 'Produtos', icon: <Package size={18} /> },
    { id: 'orders', perm: 'orders', label: 'Pedidos', icon: <ClipboardList size={18} /> },
    { id: 'entregador', perm: 'entregador', label: 'Entregadores', icon: <Bike size={18} /> },
    { id: 'raios', perm: 'raios', label: 'Aros & Raios', icon: <Compass size={18} /> },
    { id: 'settings', perm: 'settings', label: 'Configurações', icon: <Settings size={18} /> },
    { id: 'users', perm: 'users', label: 'Usuários', icon: <Users size={18} /> },
    ...(store.isSuperAdmin
      ? [{ id: 'multitenant', perm: 'multitenant' as SystemPermission, label: 'Multi-Empresas', icon: <Building2 size={18} /> }]
      : []),
    { id: 'manual', perm: 'manual', label: 'Manual', icon: <BookOpen size={18} /> },
  ];

  // Filter main menu items based on permissions
  const allowedMenuItems = allMenuItems.filter((item) => hasPermission(item.perm));

  // Check which operational views are allowed
  const canAccessTotem = hasPermission('totem');
  const canAccessCozinha = hasPermission('cozinha');
  const canAccessPainel = hasPermission('painel');
  const canAccessEntregador = hasPermission('entregador');
  const canAccessDelivery = hasPermission('delivery');
  const canAccessPdv = hasPermission('pdv');

  const hasAnyOperationalView =
    canAccessTotem || canAccessCozinha || canAccessPainel || canAccessEntregador || canAccessDelivery || canAccessPdv;

  const handleOpenOperationalLink = (module: OperationalModule | 'pdv' | 'pdv-mobile', e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    if (module === 'pdv' || module === 'pdv-mobile') {
      if (props.onOpenView) {
        props.onOpenView(module);
      } else {
        store.setActiveTab(module);
      }
      return;
    }

    const tokenMap: Record<OperationalModule, string> = {
      totem: store.settings.totemToken || 'ttm_8f93a7c2b5e1d4a0f6b3c9e2d5a8',
      cozinha: store.settings.cozinhaToken || 'kds_7e1b4c9a2f6d8b0c5e3f1a7b9c2',
      painel: store.settings.painelToken || 'pnl_3a9f2b8c7d1e5a0f4b6c9d2e5a7',
      delivery: store.settings.deliveryToken || 'dlv_6b4c8e2a0f1d9e5b7c3a1f4e5b8',
      entregador: store.settings.entregadoresToken || 'ent_5b8c3a1f4e2d7f9a0c6b3e1f4d8',
    };

    const token = tokenMap[module];
    const url = getOperationalUrl(module, token);
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const totemUrl = getOperationalUrl('totem', store.settings.totemToken || 'ttm_8f93a7c2b5e1d4a0f6b3c9e2d5a8');
  const cozinhaUrl = getOperationalUrl('cozinha', store.settings.cozinhaToken || 'kds_7e1b4c9a2f6d8b0c5e3f1a7b9c2');
  const painelUrl = getOperationalUrl('painel', store.settings.painelToken || 'pnl_3a9f2b8c7d1e5a0f4b6c9d2e5a7');
  const deliveryUrl = getOperationalUrl('delivery', store.settings.deliveryToken || 'dlv_6b4c8e2a0f1d9e5b7c3a1f4e5b8');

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
            <div className="flex items-center gap-1.5 mt-0.5">
              <p className="text-[10px] text-stone-400 font-semibold tracking-wider uppercase truncate">
                {store.isSuperAdmin ? 'Super Admin • Matriz' : 'Painel Administrativo'}
              </p>
            </div>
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
            (item.id === 'users' && currentTab === 'usuarios') ||
            (item.id === 'multitenant' && currentTab === 'empresas');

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
                    onClick={(e) => handleOpenOperationalLink('totem', e)}
                    className="w-full flex items-center justify-center p-2.5 text-stone-300 rounded-xl hover:bg-stone-800 hover:text-white transition-colors group cursor-pointer"
                    title="Abrir Totem de Autoatendimento (Link Seguro Sem Senha)"
                  >
                    <Monitor size={18} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
                  </button>
                ) : (
                  <div className="flex items-center justify-between px-3 py-2 text-stone-300 rounded-lg hover:bg-stone-800/50 group">
                    <div className="flex items-center gap-2 text-xs font-medium">
                      <Monitor size={15} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
                      <span>Totem</span>
                    </div>
                    <a
                      href={totemUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.preventDefault();
                        handleOpenOperationalLink('totem', e);
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-stone-800 text-stone-200 rounded border border-stone-700/60 hover:bg-[#D94B2B] hover:border-[#D94B2B] hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
                      title="Abrir Totem em nova aba com Link Seguro"
                    >
                      Abrir
                      <ExternalLink size={10} />
                    </a>
                  </div>
                )
              )}

              {canAccessCozinha && (
                isCollapsed ? (
                  <button
                    id="nav-operational-cozinha"
                    onClick={(e) => handleOpenOperationalLink('cozinha', e)}
                    className="w-full flex items-center justify-center p-2.5 text-stone-300 rounded-xl hover:bg-stone-800 hover:text-white transition-colors group cursor-pointer"
                    title="Abrir Painel da Cozinha KDS (Link Seguro Sem Senha)"
                  >
                    <ChefHat size={18} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
                  </button>
                ) : (
                  <div className="flex items-center justify-between px-3 py-2 text-stone-300 rounded-lg hover:bg-stone-800/50 group">
                    <div className="flex items-center gap-2 text-xs font-medium">
                      <ChefHat size={15} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
                      <span>Cozinha</span>
                    </div>
                    <a
                      href={cozinhaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.preventDefault();
                        handleOpenOperationalLink('cozinha', e);
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-stone-800 text-stone-200 rounded border border-stone-700/60 hover:bg-[#D94B2B] hover:border-[#D94B2B] hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
                      title="Abrir Painel da Cozinha KDS em nova aba com Link Seguro"
                    >
                      Abrir
                      <ExternalLink size={10} />
                    </a>
                  </div>
                )
              )}

              {canAccessPainel && (
                isCollapsed ? (
                  <button
                    id="nav-operational-painel"
                    onClick={(e) => handleOpenOperationalLink('painel', e)}
                    className="w-full flex items-center justify-center p-2.5 text-stone-300 rounded-xl hover:bg-stone-800 hover:text-white transition-colors group cursor-pointer"
                    title="Abrir Painel de Chamada de Senhas (Link Seguro Sem Senha)"
                  >
                    <Bell size={18} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
                  </button>
                ) : (
                  <div className="flex items-center justify-between px-3 py-2 text-stone-300 rounded-lg hover:bg-stone-800/50 group">
                    <div className="flex items-center gap-2 text-xs font-medium">
                      <Bell size={15} className="text-stone-400 group-hover:text-[#D94B2B] transition-colors" />
                      <span>Painel Chamada</span>
                    </div>
                    <a
                      href={painelUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.preventDefault();
                        handleOpenOperationalLink('painel', e);
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-stone-800 text-stone-200 rounded border border-stone-700/60 hover:bg-[#D94B2B] hover:border-[#D94B2B] hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
                      title="Abrir Painel de Chamada em nova aba com Link Seguro"
                    >
                      Abrir
                      <ExternalLink size={10} />
                    </a>
                  </div>
                )
              )}

              {canAccessEntregador && (
                isCollapsed ? (
                  <button
                    id="nav-view-entregador"
                    onClick={() => handleSelectTab('entregador')}
                    className={`w-full flex items-center justify-center p-2.5 rounded-xl transition-colors group cursor-pointer ${currentTab === 'entregador' ? 'bg-[#D94B2B] text-white' : 'text-stone-300 hover:bg-stone-800 hover:text-white'}`}
                    title="Área do Entregador & Roteirização"
                  >
                    <Bike size={18} className={currentTab === 'entregador' ? 'text-white' : 'text-stone-400 group-hover:text-[#D94B2B]'} />
                  </button>
                ) : (
                  <div className={`flex items-center justify-between px-3 py-2 rounded-lg transition-colors ${currentTab === 'entregador' ? 'bg-[#D94B2B] text-white font-semibold' : 'text-stone-300 hover:bg-stone-800/50 group'}`}>
                    <button
                      onClick={() => handleSelectTab('entregador')}
                      className="flex items-center gap-2 text-xs font-medium text-left flex-1 cursor-pointer"
                    >
                      <Bike size={15} className={currentTab === 'entregador' ? 'text-white' : 'text-stone-400 group-hover:text-[#D94B2B]'} />
                      <span>Área do Entregador</span>
                    </button>
                    <a
                      href={getOperationalUrl('entregador', store.settings.entregadoresToken || 'ent_5b8c3a1f4e2d7f9a0c6b3e1f4d8')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-0.5 text-[10px] font-semibold bg-stone-800 text-stone-200 rounded border border-stone-700/60 hover:bg-[#D94B2B] hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
                      title="Abrir Portal do Entregador em nova aba"
                    >
                      Portal
                      <ExternalLink size={9} />
                    </a>
                  </div>
                )
              )}

              {canAccessDelivery && (
                isCollapsed ? (
                  <button
                    id="nav-operational-delivery"
                    onClick={(e) => handleOpenOperationalLink('delivery', e)}
                    className="w-full flex items-center justify-center p-2.5 text-amber-500 rounded-xl hover:bg-stone-800 hover:text-white transition-colors group cursor-pointer"
                    title="Abrir Cardápio Delivery para Clientes (Link Seguro Sem Senha)"
                  >
                    <Bike size={18} className="text-amber-500 group-hover:text-[#D94B2B] transition-colors" />
                  </button>
                ) : (
                  <div className="flex items-center justify-between px-3 py-2 text-stone-300 rounded-lg hover:bg-stone-800/50 group">
                    <div className="flex items-center gap-2 text-xs font-medium">
                      <Bike size={15} className="text-amber-500 group-hover:text-[#D94B2B] transition-colors" />
                      <span>Cardápio Delivery</span>
                    </div>
                    <a
                      href={deliveryUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.preventDefault();
                        handleOpenOperationalLink('delivery', e);
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-amber-600 text-white rounded border border-amber-500 hover:bg-[#D94B2B] hover:border-[#D94B2B] transition-colors flex items-center gap-1 cursor-pointer"
                      title="Abrir Cardápio do Cliente em nova aba com Link Seguro"
                    >
                      Abrir
                      <ExternalLink size={10} />
                    </a>
                  </div>
                )
              )}

              {canAccessPdv && (
                <>
                  {isCollapsed ? (
                    <button
                      id="nav-operational-pdv"
                      onClick={(e) => handleOpenOperationalLink('pdv', e)}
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
                        onClick={(e) => handleOpenOperationalLink('pdv', e)}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 text-white rounded border border-emerald-500 hover:bg-[#D94B2B] hover:border-[#D94B2B] transition-colors flex items-center gap-1 cursor-pointer"
                        title="Abrir Painel PDV de Atendimento e Operação de Loja"
                      >
                        Abrir
                        <ExternalLink size={10} />
                      </button>
                    </div>
                  )}

                  {isCollapsed ? (
                    <button
                      id="nav-operational-pdv-mobile"
                      onClick={(e) => handleOpenOperationalLink('pdv-mobile', e)}
                      className="w-full flex items-center justify-center p-2.5 text-cyan-400 rounded-xl hover:bg-stone-800 hover:text-white transition-colors group cursor-pointer"
                      title="Abrir Mobile Painel PDV (Celular)"
                    >
                      <Smartphone size={18} className="text-cyan-400 group-hover:text-[#D94B2B] transition-colors" />
                    </button>
                  ) : (
                    <div className="flex items-center justify-between px-3 py-2 text-stone-300 rounded-lg hover:bg-stone-800/50 group">
                      <div className="flex items-center gap-2 text-xs font-medium">
                        <Smartphone size={15} className="text-cyan-400 group-hover:text-[#D94B2B] transition-colors" />
                        <span>Mobile Painel PDV</span>
                      </div>
                      <button
                        onClick={(e) => handleOpenOperationalLink('pdv-mobile', e)}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-cyan-600 text-white rounded border border-cyan-500 hover:bg-[#D94B2B] hover:border-[#D94B2B] transition-colors flex items-center gap-1 cursor-pointer"
                        title="Abrir Mobile Painel PDV otimizado para Celular"
                      >
                        Abrir
                        <ExternalLink size={10} />
                      </button>
                    </div>
                  )}
                </>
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
                        <Shield size={10} /> {store.isSuperAdmin ? 'Super Admin' : 'Admin'}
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


