import React, { useEffect } from 'react';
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
import { LoginView } from './components/LoginView';
import { SystemPermission } from './types';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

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

const MainAppContent: React.FC = () => {
  const { currentUser, activeTab, setActiveTab, hasPermission } = useStore();

  const handleBackToAdmin = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
    } else {
      setActiveTab('dashboard');
    }
  };

  // If not logged in, render the Login view
  if (!currentUser) {
    return <LoginView />;
  }

  // Fullscreen Operational Views (Totem, Kitchen, Call Panel, Delivery Menu, POS Panel)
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

  // Admin Portal Layout with Sidebar
  // Determine if active tab is permitted
  const checkTabPermission = (tab: string): boolean => {
    if (tab === 'dashboard') return hasPermission('dashboard');
    if (tab === 'desempenho') return hasPermission('desempenho');
    if (['products', 'produtos', 'categories', 'categorias', 'complements', 'complementos', 'ingredients', 'ingredientes'].includes(tab)) {
      return hasPermission('products');
    }
    if (['orders', 'pedidos'].includes(tab)) return hasPermission('orders');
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
            {(activeTab === 'settings' || activeTab === 'configuracoes') && <SettingsView />}
            {(activeTab === 'users' || activeTab === 'usuarios') && <UsersView />}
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
