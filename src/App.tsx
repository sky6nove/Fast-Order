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
import { MobilePdvPanelView } from './components/MobilePdvPanelView';
import { EntregadoresView } from './components/EntregadoresView';
import { EntregadorPortalView } from './components/EntregadorPortalView';
import { DeliveryRaiosView } from './components/DeliveryRaiosView';
import { LoginView } from './components/LoginView';
import { CustomerTrackingView } from './components/CustomerTrackingView';
import { MultiTenantAdminView } from './components/MultiTenantAdminView';
import { SystemPermission } from './types';
import { ShieldAlert, ArrowLeft, Lock, KeyRound, Monitor, ChefHat, Bell, Bike, Loader2, RefreshCw } from 'lucide-react';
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

const OperationalLoadingView: React.FC<{
  moduleName?: string;
}> = ({ moduleName }) => {
  return (
    <div className="min-h-screen w-full bg-[#18181B] flex flex-col items-center justify-center p-6 text-center select-none text-stone-200">
      <div className="relative mb-6">
        <div className="w-20 h-20 rounded-3xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500 shadow-xl shadow-amber-500/5 ring-4 ring-amber-500/10">
          <Loader2 size={38} className="animate-spin text-amber-500" />
        </div>
        <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-stone-900 border border-stone-700 flex items-center justify-center">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
        </div>
      </div>
      <h2 className="text-xl sm:text-2xl font-serif font-bold text-white mb-2">
        Carregando {moduleName || 'o Cardápio Digital'}...
      </h2>
      <p className="text-sm text-stone-400 max-w-sm mb-6 leading-relaxed">
        Conectando com o restaurante e sincronizando o cardápio atualizado. Aguarde um instante...
      </p>
      <div className="w-52 h-1.5 bg-stone-800 rounded-full overflow-hidden">
        <div className="w-full h-full bg-gradient-to-r from-amber-500 via-orange-500 to-[#D94B2B] rounded-full animate-pulse" />
      </div>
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
          onClick={() => {
            if (typeof window !== 'undefined') {
              window.location.reload();
            }
          }}
          className="inline-flex items-center gap-2 bg-stone-800 hover:bg-stone-700 text-stone-200 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer border border-stone-700"
        >
          <RefreshCw size={16} />
          <span>Tentar Novamente</span>
        </button>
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
  const {
    currentUser,
    activeTab,
    setActiveTab,
    hasPermission,
    settings,
    tenantBlocked,
    tenantInfo,
    isSuperAdmin,
    activeTenantSlug,
    initialStateLoaded,
  } = useStore();
  const [forceAdminLoginMode, setForceAdminLoginMode] = useState(false);
  const [currentUrlLocation, setCurrentUrlLocation] = useState(() => ({
    hash: typeof window !== 'undefined' ? window.location.hash : '',
    pathname: typeof window !== 'undefined' ? window.location.pathname : '',
    search: typeof window !== 'undefined' ? window.location.search : '',
  }));

  useEffect(() => {
    const handleUrlChange = () => {
      setCurrentUrlLocation({
        hash: window.location.hash,
        pathname: window.location.pathname,
        search: window.location.search,
      });
    };
    window.addEventListener('hashchange', handleUrlChange);
    window.addEventListener('popstate', handleUrlChange);
    return () => {
      window.removeEventListener('hashchange', handleUrlChange);
      window.removeEventListener('popstate', handleUrlChange);
    };
  }, []);
  const [blockedPixData, setBlockedPixData] = useState<{
    qrCode: string;
    qrCodeBase64: string;
    paymentId: string;
    valor: number;
    referencia: string;
  } | null>(null);
  const [loadingBlockedPix, setLoadingBlockedPix] = useState(false);
  const [checkingBlockedPix, setCheckingBlockedPix] = useState(false);
  const [copiedBlockedPix, setCopiedBlockedPix] = useState(false);
  const [blockedFeedback, setBlockedFeedback] = useState<string | null>(null);

  if (tenantBlocked) {
    const handleGenerateSelfPix = async () => {
      setLoadingBlockedPix(true);
      setBlockedFeedback(null);
      try {
        const res = await fetch(`/api/tenants/${encodeURIComponent(activeTenantSlug)}/generate-pix`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        });
        const text = await res.text();
        const data = text.trim().startsWith('{') ? JSON.parse(text) : null;
        if (res.ok && data?.success) {
          setBlockedPixData({
            qrCode: data.qrCode,
            qrCodeBase64: data.qrCodeBase64,
            paymentId: data.paymentId,
            valor: data.valor,
            referencia: data.referencia,
          });
        } else {
          setBlockedFeedback(data?.error || 'Entre em contato com o suporte para regularização.');
        }
      } catch {
        setBlockedFeedback('Erro ao gerar PIX. Contate o suporte da plataforma.');
      } finally {
        setLoadingBlockedPix(false);
      }
    };

    const handleCheckSelfPix = async () => {
      if (!blockedPixData) return;
      setCheckingBlockedPix(true);
      setBlockedFeedback(null);
      try {
        const res = await fetch(`/api/tenants/${encodeURIComponent(activeTenantSlug)}/check-pix-status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ paymentId: blockedPixData.paymentId }),
        });
        const text = await res.text();
        const data = text.trim().startsWith('{') ? JSON.parse(text) : null;
        if (res.ok && data?.approved) {
          window.location.reload();
        } else {
          setBlockedFeedback('Pagamento ainda consta como pendente no Mercado Pago. Tente novamente em instantes após pagar.');
        }
      } catch {
        setBlockedFeedback('Erro ao consultar pagamento.');
      } finally {
        setCheckingBlockedPix(false);
      }
    };

    return (
      <div className="min-h-screen w-full bg-[#18181B] flex flex-col items-center justify-center p-6 text-center select-none">
        <div className="w-16 h-16 rounded-2xl bg-red-900/40 border border-red-700/60 text-red-400 flex items-center justify-center mb-4 shadow-lg">
          <ShieldAlert size={36} />
        </div>
        <h2 className="text-2xl font-serif font-bold text-white mb-2">
          Loja Temporariamente Indisponível
        </h2>
        <p className="text-sm text-stone-400 max-w-md mb-4 leading-relaxed">
          O acesso ao sistema da empresa <strong className="text-stone-200">{tenantInfo?.nome || settings.nomeLoja}</strong> encontra-se temporariamente suspenso.
          {tenantInfo?.motivoBloqueio ? ` (${tenantInfo.motivoBloqueio})` : ''}
        </p>

        {blockedFeedback && (
          <div className="max-w-md mb-4 px-4 py-2.5 rounded-xl bg-amber-950/70 border border-amber-700/70 text-amber-200 text-xs font-semibold">
            {blockedFeedback}
          </div>
        )}

        {!blockedPixData ? (
          <button
            type="button"
            onClick={handleGenerateSelfPix}
            disabled={loadingBlockedPix}
            className="px-5 py-3 rounded-xl bg-[#D94B2B] hover:bg-[#c23e20] text-white text-xs font-bold shadow-lg transition-all cursor-pointer disabled:opacity-50"
          >
            {loadingBlockedPix ? 'Gerando QR Code PIX...' : 'Regularizar Mensalidade via PIX (Desbloqueio Automático)'}
          </button>
        ) : (
          <div className="bg-stone-900 border border-stone-700 rounded-2xl p-5 max-w-sm w-full space-y-4 text-left">
            <div className="flex items-center justify-between border-b border-stone-800 pb-3">
              <span className="text-xs font-bold text-stone-300">{blockedPixData.referencia}</span>
              <span className="text-base font-extrabold text-emerald-400">
                R$ {Number(blockedPixData.valor || 0).toFixed(2).replace('.', ',')}
              </span>
            </div>

            {blockedPixData.qrCodeBase64 && (
              <div className="bg-white p-3 rounded-xl flex justify-center">
                <img src={blockedPixData.qrCodeBase64} alt="PIX QR Code" className="w-44 h-44 object-contain" />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold uppercase text-stone-400">PIX Copia e Cola</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={blockedPixData.qrCode}
                  className="flex-1 px-2.5 py-2 rounded-lg bg-stone-950 border border-stone-700 text-stone-300 text-xs font-mono outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(blockedPixData.qrCode);
                    setCopiedBlockedPix(true);
                    setTimeout(() => setCopiedBlockedPix(false), 2000);
                  }}
                  className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-white text-xs font-bold cursor-pointer"
                >
                  {copiedBlockedPix ? 'Copiado!' : 'Copiar'}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCheckSelfPix}
              disabled={checkingBlockedPix}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 text-center"
            >
              {checkingBlockedPix ? 'Verificando no Mercado Pago...' : 'Já Paguei • Liberar Acesso Agora'}
            </button>
          </div>
        )}
      </div>
    );
  }

  const handleBackToAdmin = () => {
    setActiveTab('dashboard');
  };

  // 0. Check if customer tracking token is present in URL
  const customerTrackingToken = (() => {
    if (typeof window === 'undefined') return null;
    const hash = currentUrlLocation.hash || window.location.hash || '';
    const search = currentUrlLocation.search || window.location.search || '';
    const pathname = currentUrlLocation.pathname || window.location.pathname || '';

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

  const moduleTitles: Record<string, string> = {
    totem: 'Totem de Autoatendimento',
    cozinha: 'Painel da Cozinha (KDS)',
    painel: 'Painel de Chamada de Senhas',
    delivery: 'o Cardápio Digital',
    entregador: 'Área do Entregador',
  };

  if (tokenAccess.isOperationalRoute && !forceAdminLoginMode) {
    // Sempre aguarda o estado real do servidor (/api/store/state) antes de exibir o cardápio/terminal,
    // impedindo que o cardápio padrão ou cache desatualizado apareça por 1-2s antes do cardápio cadastrado.
    if (!initialStateLoaded) {
      return (
        <OperationalLoadingView
          moduleName={tokenAccess.module ? moduleTitles[tokenAccess.module] : undefined}
        />
      );
    }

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
    }

    // Direct token access attempted, but server state already loaded and token is truly missing, invalid or expired
    return (
      <InvalidOperationalTokenView
        moduleName={tokenAccess.module ? moduleTitles[tokenAccess.module] : undefined}
        error={tokenAccess.error}
        onGoToLogin={() => setForceAdminLoginMode(true)}
      />
    );
  }

  // 2. If not logged in, render the Login view
  if (!currentUser || forceAdminLoginMode) {
    return <LoginView onLoginSuccess={() => setForceAdminLoginMode(false)} />;
  }

  // 3. Fullscreen Operational Views from inside the authenticated admin panel
  if (activeTab === 'totem') {
    if (!hasPermission('totem')) return <AccessDeniedView onBack={handleBackToAdmin} />;
    if (!initialStateLoaded) return <OperationalLoadingView moduleName="Totem de Autoatendimento" />;
    return <TotemView onBackToAdmin={handleBackToAdmin} />;
  }

  if (activeTab === 'cozinha') {
    if (!hasPermission('cozinha')) return <AccessDeniedView onBack={handleBackToAdmin} />;
    if (!initialStateLoaded) return <OperationalLoadingView moduleName="Painel da Cozinha (KDS)" />;
    return <CozinhaView onBackToAdmin={handleBackToAdmin} />;
  }

  if (activeTab === 'painel') {
    if (!hasPermission('painel')) return <AccessDeniedView onBack={handleBackToAdmin} />;
    if (!initialStateLoaded) return <OperationalLoadingView moduleName="Painel de Chamada de Senhas" />;
    return <CallPanelView onBackToAdmin={handleBackToAdmin} />;
  }

  if (activeTab === 'delivery') {
    if (!hasPermission('delivery')) return <AccessDeniedView onBack={handleBackToAdmin} />;
    if (!initialStateLoaded) return <OperationalLoadingView moduleName="o Cardápio Digital" />;
    return <DeliveryView onBackToAdmin={handleBackToAdmin} />;
  }

  if (activeTab === 'pdv') {
    if (!hasPermission('pdv')) return <AccessDeniedView onBack={handleBackToAdmin} />;
    return <PdvPanelView onBackToAdmin={handleBackToAdmin} />;
  }

  if (activeTab === 'pdv-mobile') {
    if (!hasPermission('pdv')) return <AccessDeniedView onBack={handleBackToAdmin} />;
    return <MobilePdvPanelView onBackToAdmin={handleBackToAdmin} />;
  }

  // 4. Admin Portal Layout with Sidebar
  const checkTabPermission = (tab: string): boolean => {
    if (tab === 'dashboard') return hasPermission('dashboard');
    if (tab === 'desempenho') return hasPermission('desempenho');
    if (['products', 'produtos', 'combos', 'categories', 'categorias', 'complements', 'complementos', 'ingredients', 'ingredientes'].includes(tab)) {
      return hasPermission('products');
    }
    if (['orders', 'pedidos'].includes(tab)) return hasPermission('orders');
    if (tab === 'entregador') return hasPermission('entregador');
    if (['raios', 'raios-entrega'].includes(tab)) return hasPermission('raios') || hasPermission('settings') || hasPermission('delivery');
    if (['settings', 'configuracoes'].includes(tab)) return hasPermission('settings');
    if (['users', 'usuarios'].includes(tab)) return hasPermission('users');
    if (['multitenant', 'empresas'].includes(tab)) return isSuperAdmin;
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
            {activeTab === 'combos' && <ProductsView initialTab="combos" />}
            {(activeTab === 'complements' || activeTab === 'complementos') && <ProductsView initialTab="complementos" />}
            {(activeTab === 'ingredients' || activeTab === 'ingredientes') && <ProductsView initialTab="ingredientes" />}
            {(activeTab === 'orders' || activeTab === 'pedidos') && <OrdersView />}
            {activeTab === 'entregador' && <EntregadoresView />}
            {(activeTab === 'raios' || activeTab === 'raios-entrega') && <DeliveryRaiosView />}
            {(activeTab === 'settings' || activeTab === 'configuracoes') && <SettingsView />}
            {(activeTab === 'users' || activeTab === 'usuarios') && <UsersView />}
            {(activeTab === 'multitenant' || activeTab === 'empresas') && isSuperAdmin && <MultiTenantAdminView />}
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
