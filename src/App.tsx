import React from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { PerformanceView } from './components/PerformanceView';
import { CategoriesView } from './components/CategoriesView';
import { ProductsView } from './components/ProductsView';
import { ComplementGroupsView } from './components/ComplementGroupsView';
import { IngredientsView } from './components/IngredientsView';
import { OrdersView } from './components/OrdersView';
import { SettingsView } from './components/SettingsView';
import { ManualView } from './components/ManualView';
import { TotemView } from './components/TotemView';
import { CozinhaView } from './components/CozinhaView';
import { CallPanelView } from './components/CallPanelView';
import { DeliveryView } from './components/DeliveryView';
import { PdvPanelView } from './components/PdvPanelView';

const MainAppContent: React.FC = () => {
  const { activeTab, setActiveTab } = useStore();

  // Fullscreen Operational Views (Totem, Kitchen, Call Panel, Delivery Menu, POS Panel)
  if (activeTab === 'totem') {
    return <TotemView onBackToAdmin={() => setActiveTab('dashboard')} />;
  }

  if (activeTab === 'cozinha') {
    return <CozinhaView onBackToAdmin={() => setActiveTab('dashboard')} />;
  }

  if (activeTab === 'painel') {
    return <CallPanelView onBackToAdmin={() => setActiveTab('dashboard')} />;
  }

  if (activeTab === 'delivery') {
    return <DeliveryView onBackToAdmin={() => setActiveTab('dashboard')} />;
  }

  if (activeTab === 'pdv') {
    return <PdvPanelView onBackToAdmin={() => setActiveTab('dashboard')} />;
  }

  // Admin Portal Layout with Sidebar
  return (
    <div className="flex min-h-screen bg-[#FDFCFB] font-sans text-[#1A1A1B] antialiased">
      <Sidebar />
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'dashboard' && <DashboardView />}
        {activeTab === 'desempenho' && <PerformanceView />}
        {(activeTab === 'categories' || activeTab === 'categorias') && <ProductsView initialTab="categorias" />}
        {(activeTab === 'products' || activeTab === 'produtos') && <ProductsView initialTab="produtos" />}
        {(activeTab === 'complements' || activeTab === 'complementos') && <ProductsView initialTab="complementos" />}
        {(activeTab === 'ingredients' || activeTab === 'ingredientes') && <ProductsView initialTab="ingredientes" />}
        {(activeTab === 'orders' || activeTab === 'pedidos') && <OrdersView />}
        {(activeTab === 'settings' || activeTab === 'configuracoes') && <SettingsView />}
        {activeTab === 'manual' && <ManualView />}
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
