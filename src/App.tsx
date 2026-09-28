import React, { useState, useEffect } from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { PerformanceView } from './components/PerformanceView';
import { ProductsView } from './components/ProductsView';
import { OrdersView } from './components/OrdersView';
import { SettingsView } from './components/SettingsView';
import { UsersView } from './components/UsersView';
import { ManualView } from './components/ManualView';
import { TotemView } from './components/TotemView';
import { CozinhaView } from './components/CozinhaView';
import { CallPanelView } from './components/CallPanelView';
import { DeliveryView } from './components/DeliveryView';
import { PdvPanelView } from './components/PdvPanelView';
import { EntregadoresView } from './components/EntregadoresView';
import { EntregadorPortalView } from './components/EntregadorPortalView';
import { DeliveryRaiosView } from './components/DeliveryRaiosView';
import { LoginView } from './components/LoginView';
import { CustomerTrackingView } from './components/CustomerTrackingView';
import { MultiTenantAdminView } from './components/MultiTenantAdminView';
import { SystemPermission } from './types';
import { ShieldAlert, ArrowLeft, Lock, KeyRound, Monitor, ChefHat, Bell, Bike } from 'lucide-react';
import { checkOperationalTokenAccess } from './utils/securityTokens';

const AccessDeniedView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  return (
    <div className="min-h-screen w-full bg-[#18181B] flex flex-col items-center justify-center p-6 text-center select-none">
      <div className="w-16 h-16 rounded-2xl bg-red-900/40 border border-red-700/60 text-red-400 flex items-center justify-center mb-4 shadow-lg">
        <ShieldAlert size={36} />
      </div>
      <h2 className="text-2xl font-serif font-bold text-white mb-2">Acesso Não Autorizado</h2>
      <p className="text-sm text-stone-400 max-w-md mb-6 leading-relaxed">
        Seu usuário não possui permissão concedida pelo administrador para acessar esta área ou terminal.
      </p>
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 bg-stone-800 hover:bg-stone-700 text-stone-200 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer border border-stone-700"
      >
        <ArrowLeft size={16} />
        <span>Voltar ao Início</span>
      </button>
    </div>
  );
};

const InvalidOperationalTokenView: React.FC<{
  moduleName?: string;
  error?: string;
  onGoToLogin: () => void;
}> = ({ moduleName, error, onGoToLogin }) => {
  return (
    <div className="min-h-screen w-full bg-[#18181B] flex flex-col items-center justify-center p-6 text-center select-none">
      <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mb-4 shadow-lg ring-4 ring-amber-500/10">
        <Lock size={34} />
      </div>
      <h2 className="text-2xl font-serif font-bold text-white mb-2">
        Terminal Protegido por Link Seguro
      </h2>
      <p className="text-sm text-stone-300 max-w-lg mb-3 leading-relaxed">
        {moduleName
          ? `O terminal ${moduleName} não exige usuário e senha, mas só pode ser acessado através de seu link exclusivo com token complexo.`
          : 'Esta estação operacional não exige login e senha, mas requer um link com token de segurança complexo para evitar acessos indevidos.'}
      </p>
      {error && (
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-red-950/60 border border-red-800/80 text-red-300 text-xs font-semibold mb-6">
          <ShieldAlert size={14} className="shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          onClick={onGoToLogin}
          className="inline-flex items-center gap-2 bg-[#D94B2B] hover:bg-[#b83b1e] text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer shadow-md"
        >
          <KeyRound size={16} />
          <span>Fazer Login Administrativo</span>
        </button>
        <button
          onClick={() => {
            if (typeof window !== 'undefined') {
              window.location.href = window.location.origin + window.location.pathname;
            }
          }}
          className="inline-flex items-center gap-2 bg-stone-800 hover:bg-stone-700 text-stone-200 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer border border-stone-700"
        >
          <ArrowLeft size={16} />
          <span>Ir para Início</span>
        </button>
      </div>
      <p className="text-[11px] text-stone-500 max-w-md mt-6">
        💡 O administrador pode copiar o link seguro completo deste terminal acessando <strong>Configurações &gt; Links de Acesso Seguro</strong> no painel.
      </p>
    </div>
  );
};

const MainAppContent: React.FC = () => {
  const { currentUser, activeTab, setActiveTab, hasPermission, settings, tenantBlocked, tenantInfo, switchTenant } = useStore();
  const [forceAdminLoginMode, setForceAdminLoginMode] = useState(false);

  if (tenantBlocked) {
    return (
      <div className="min-h-screen w-full bg-[#18181B] flex flex-col items-center justify-center p-6 text-center select-none">
        <div className="w-16 h-16 rounded-2xl bg-red-900/40 border border-red-700/60 text-red-400 flex items-center justify-center mb-4 shadow-lg">
          <ShieldAlert size={36} />
        </div>
        <h2 className="text-2xl font-serif font-bold text-white mb-2">
          Loja Temporariamente Indisponível
        </h2>
        <p className="text-sm text-stone-400 max-w-md mb-6 leading-relaxed">
          O acesso ao sistema da empresa <strong className="text-stone-200">{tenantInfo?.nome || settings.nomeLoja}</strong> encontra-se temporariamente suspenso pelo administrador da plataforma.
        </p>
        <button
          onClick={() => switchTenant('default')}
          className="inline-flex items-center gap-2 bg-[#D94B2B] hover:bg-[#b83b1e] text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer"
        >
          <ArrowLeft size={16} />
          <span>Voltar para a Loja Matriz Principal</span>
        </button>
      </div>
    );
  }

  const handleBackToAdmin = () => {
    setActiveTab('dashboard');
  };

  // 0. Check if customer tracking token is present in URL
  const customerTrackingToken = (() => {
    if (typeof window === 'undefined') return null;
    const hash = window.location.hash;
    const search = window.location.search;
    const pathname = window.location.pathname;

    if (hash.includes('acompanhar/')) {
      const parts = hash.split('acompanhar/');
      if (parts[1]) return parts[1].split('?')[0];
    }
    if (pathname.includes('/acompanhar/')) {
      const parts = pathname.split('/acompanhar/');
      if (parts[1]) return parts[1].split('/')[0];
    }
    const searchParams = new URLSearchParams(search);
    if (searchParams.has('acompanhar')) return searchParams.get('acompanhar');
    if (hash.includes('acompanhar')) {
      const hashStr = hash.replace(/^#\/?/, '');
      const [pathPart, queryPart] = hashStr.split('?');
      if (queryPart) {
        const p = new URLSearchParams(queryPart);
        if (p.get('token')) return p.get('token');
      }
    }
    return null;
  })();

  if (customerTrackingToken && !forceAdminLoginMode) {
    return <CustomerTrackingView token={customerTrackingToken} />;
  }

  // 1. Check if the current URL contains a direct operational token route (Totem, Cozinha, Painel, Delivery, Entregador)
  const tokenAccess = checkOperationalTokenAccess(settings);

  if (tokenAccess.isOperationalRoute && !forceAdminLoginMode) {
    if (tokenAccess.isValid && tokenAccess.module) {
      // Valid complex token provided! Render operational view directly with NO user/password requirement
      if (tokenAccess.module === 'totem') {
        return <TotemView onBackToAdmin={() => setForceAdminLoginMode(true)} />;
      }
      if (tokenAccess.module === 'cozinha') {
        return <CozinhaView onBackToAdmin={() => setForceAdminLoginMode(true)} />;
      }
      if (tokenAccess.module === 'painel') {
        return <CallPanelView onBackToAdmin={() => setForceAdminLoginMode(true)} />;
      }
      if (tokenAccess.module === 'delivery') {
        return <DeliveryView onBackToAdmin={() => setForceAdminLoginMode(true)} />;
      }
      if (tokenAccess.module === 'entregador') {
        return <EntregadorPortalView onBackToAdmin={() => setForceAdminLoginMode(true)} />;
      }
    } else {
      // Direct token access attempted, but token is missing, invalid or expired
      const moduleTitles: Record<string, string> = {
        totem: 'Totem de Autoatendimento',
        cozinha: 'Painel da Cozinha (KDS)',
        painel: 'Painel de Chamada de Senhas',
        delivery: 'Cardápio Delivery para Clientes',
        entregador: 'Área do Entregador',
      };
      return (
        <InvalidOperationalTokenView
          moduleName={tokenAccess.module ? moduleTitles[tokenAccess.module] : undefined}
          error={tokenAccess.error}
          onGoToLogin={() => setForceAdminLoginMode(true)}
        />
      );
    }
  }

  // 2. If not logged in, render the Login view
  if (!currentUser || forceAdminLoginMode) {
    return <LoginView onLoginSuccess={() => setForceAdminLoginMode(false)} />;
  }

  // 3. Fullscreen Operational Views from inside the authenticated admin panel
  if (activeTab === 'totem') {
    if (!hasPermission('totem')) return <AccessDeniedView onBack={handleBackToAdmin} />;
    return <TotemView onBackToAdmin={handleBackToAdmin} />;
  }

  if (activeTab === 'cozinha') {
    if (!hasPermission('cozinha')) return <AccessDeniedView onBack={handleBackToAdmin} />;
    return <CozinhaView onBackToAdmin={handleBackToAdmin} />;
  }

  if (activeTab === 'painel') {
    if (!hasPermission('painel')) return <AccessDeniedView onBack={handleBackToAdmin} />;
    return <CallPanelView onBackToAdmin={handleBackToAdmin} />;
  }

  if (activeTab === 'delivery') {
    if (!hasPermission('delivery')) return <AccessDeniedView onBack={handleBackToAdmin} />;
    return <DeliveryView onBackToAdmin={handleBackToAdmin} />;
  }

  if (activeTab === 'pdv') {
    if (!hasPermission('pdv')) return <AccessDeniedView onBack={handleBackToAdmin} />;
    return <PdvPanelView onBackToAdmin={handleBackToAdmin} />;
  }

  // 4. Admin Portal Layout with Sidebar
  const checkTabPermission = (tab: string): boolean => {
    if (tab === 'dashboard') return hasPermission('dashboard');
    if (tab === 'desempenho') return hasPermission('desempenho');
    if (['products', 'produtos', 'categories', 'categorias', 'complements', 'complementos', 'ingredients', 'ingredientes'].includes(tab)) {
      return hasPermission('products');
    }
    if (['orders', 'pedidos'].includes(tab)) return hasPermission('orders');
    if (tab === 'entregador') return hasPermission('entregador');
    if (['raios', 'raios-entrega'].includes(tab)) return hasPermission('raios') || hasPermission('settings') || hasPermission('delivery');
    if (['settings', 'configuracoes'].includes(tab)) return hasPermission('settings');
    if (['users', 'usuarios'].includes(tab)) return hasPermission('users');
    if (tab === 'manual') return hasPermission('manual');
    return true;
  };

  const isTabAllowed = checkTabPermission(activeTab);

  return (
    <div className="flex min-h-screen bg-[#FDFCFB] font-sans text-[#1A1A1B] antialiased">
      <Sidebar />
      <div className="flex-1 overflow-y-auto">
        {!isTabAllowed ? (
          <div className="p-12 text-center max-w-md mx-auto mt-16">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto mb-4">
              <ShieldAlert size={28} />
            </div>
            <h3 className="text-xl font-serif font-bold text-stone-900 mb-1">Módulo Restrito</h3>
            <p className="text-xs text-stone-500 mb-6">
              Você não possui permissão para visualizar este módulo. Solicite ao administrador a liberação no menu de Usuários.
            </p>
            <button
              onClick={() => setActiveTab('dashboard')}
              className="px-4 py-2 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-stone-800 transition-colors cursor-pointer"
            >
              Ir para Tela Inicial
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'dashboard' && <DashboardView />}
            {activeTab === 'desempenho' && <PerformanceView />}
            {(activeTab === 'categories' || activeTab === 'categorias') && <ProductsView initialTab="categorias" />}
            {(activeTab === 'products' || activeTab === 'produtos') && <ProductsView initialTab="produtos" />}
            {(activeTab === 'complements' || activeTab === 'complementos') && <ProductsView initialTab="complementos" />}
            {(activeTab === 'ingredients' || activeTab === 'ingredientes') && <ProductsView initialTab="ingredientes" />}
            {(activeTab === 'orders' || activeTab === 'pedidos') && <OrdersView />}
            {activeTab === 'entregador' && <EntregadoresView />}
            {(activeTab === 'raios' || activeTab === 'raios-entrega') && <DeliveryRaiosView />}
            {(activeTab === 'settings' || activeTab === 'configuracoes') && <SettingsView />}
            {(activeTab === 'users' || activeTab === 'usuarios') && <UsersView />}
            {(activeTab === 'multitenant' || activeTab === 'empresas') && <MultiTenantAdminView />}
            {activeTab === 'manual' && <ManualView />}
          </>
        )}
      </div>
    </div>
  );
};

export function App() {
  return (
    <StoreProvider>
      <MainAppContent />
    </StoreProvider>
  );
}

export default App;
