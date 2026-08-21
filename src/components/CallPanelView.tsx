import React, { useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { Volume2, VolumeX, LogOut, BellRing, Utensils, CheckCircle } from 'lucide-react';

interface CallPanelViewProps {
  onBackToAdmin?: () => void;
}

export const CallPanelView: React.FC<CallPanelViewProps> = ({ onBackToAdmin }) => {
  const { orders, settings, soundEnabled, setSoundEnabled, playChime } = useStore();

  const prontosOrders = orders.filter((o) => o.status === 'Pronto' && o.noPainel);
  const emPreparoOrders = orders.filter((o) => o.status === 'Pago' || o.status === 'Preparando');

  useEffect(() => {
    // If there are ready orders, play chime periodically or on initial render
    if (prontosOrders.length > 0 && soundEnabled) {
      playChime();
    }
  }, [prontosOrders.length]);

  return (
    <div className="min-h-screen bg-[#FDFCFB] text-[#1A1A1B] flex flex-col justify-between p-8 select-none font-sans overflow-hidden">
      {/* Top Header */}
      <header className="flex items-center justify-between pb-6 border-b border-stone-200">
        <div className="flex items-center gap-4">
          <img
            src="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=150&auto=format&fit=crop&q=80"
            alt="Logo"
            className="w-12 h-12 rounded-lg border border-stone-300 object-cover shadow-2xs"
          />
          <div>
            <h1 className="text-2xl font-serif font-bold text-stone-900 tracking-tight">{settings.nomeLoja}</h1>
            <p className="text-[10px] font-semibold text-[#D94B2B] uppercase tracking-widest">Painel de Chamada de Pedidos</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 border transition-all ${
              soundEnabled
                ? 'bg-stone-900 text-white border-stone-900'
                : 'bg-stone-100 text-stone-500 border-stone-200'
            }`}
          >
            {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>{soundEnabled ? 'Som Ativo' : 'Mudo'}</span>
          </button>

          {onBackToAdmin && (
            <button
              onClick={onBackToAdmin}
              className="px-3.5 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-xs rounded-lg border border-stone-200 transition-colors flex items-center gap-1.5"
            >
              <LogOut size={14} /> Voltar Admin
            </button>
          )}
        </div>
      </header>

      {/* Main Panel Content */}
      <main className="flex-1 my-6 grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Columns: Ready for Pick Up */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center gap-3 bg-[#D94B2B] text-white px-6 py-3.5 rounded-xl shadow-2xs">
            <BellRing className="animate-bounce" size={22} />
            <h2 className="text-base font-serif font-bold uppercase tracking-wider">Prontos para Retirada</h2>
          </div>

          {/* Featured Ready Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {prontosOrders.map((ord, idx) => {
              const isFirst = idx === 0;

              return (
                <div
                  key={ord.id}
                  className={`rounded-2xl p-6 shadow-xs flex flex-col items-center justify-center text-center transition-all ${
                    isFirst
                      ? 'bg-[#18181B] text-white border-2 border-[#D94B2B] scale-102 shadow-md'
                      : 'bg-white text-stone-900 border border-stone-200/90'
                  }`}
                >
                  <span className={`text-[10px] font-semibold uppercase tracking-widest mb-1 ${isFirst ? 'text-stone-400' : 'text-stone-500'}`}>
                    Retire no Balcão
                  </span>
                  <span className={`text-6xl font-serif font-bold tracking-tight mb-2 ${isFirst ? 'text-[#D94B2B]' : 'text-stone-900'}`}>
                    #{ord.senha}
                  </span>
                  <span className="text-lg font-serif font-bold truncate max-w-full px-2">{ord.cliente}</span>
                  <div className={`mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold ${isFirst ? 'bg-stone-800 text-emerald-400' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}`}>
                    <CheckCircle size={14} /> Pedido Pronto
                  </div>
                </div>
              );
            })}

            {prontosOrders.length === 0 && (
              <div className="col-span-2 p-16 text-center bg-white rounded-2xl border border-stone-200/90 text-stone-400 font-serif text-base flex flex-col items-center gap-3">
                <Utensils size={36} className="opacity-40 text-stone-400" />
                <span>Aguardando novos pedidos ficarem prontos...</span>
              </div>
            )}
          </div>
        </div>

        {/* Right 1 Column: In Preparation */}
        <div className="space-y-6 bg-white p-6 rounded-2xl border border-stone-200/90 flex flex-col justify-between shadow-2xs">
          <div>
            <div className="flex items-center gap-2 text-stone-800 border-b border-stone-100 pb-4 mb-4">
              <Utensils size={18} className="text-[#D94B2B]" />
              <h2 className="text-base font-serif font-bold uppercase tracking-wider text-stone-900">Em Preparo</h2>
            </div>

            <div className="grid grid-cols-2 gap-3 max-h-[50vh] overflow-y-auto">
              {emPreparoOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-[#FAF8F5] p-4 rounded-xl border border-stone-200/70 text-center space-y-1"
                >
                  <span className="text-2xl font-serif font-bold text-stone-900 block">#{ord.senha}</span>
                  <span className="text-xs font-semibold text-stone-600 block truncate">{ord.cliente}</span>
                </div>
              ))}

              {emPreparoOrders.length === 0 && (
                <p className="col-span-2 text-center text-xs text-stone-400 py-8 font-medium">
                  Nenhum pedido em preparo
                </p>
              )}
            </div>
          </div>

          <div className="p-4 bg-[#FAF8F5] rounded-xl border border-stone-200/60 text-center">
            <p className="text-xs text-stone-500 font-medium">
              Acompanhe seu número nas telas e retire seu pedido ao ser chamado.
            </p>
          </div>
        </div>
      </main>

      {/* Footer Ticker */}
      <footer className="bg-white py-3 px-6 rounded-xl border border-stone-200/90 text-center text-xs font-semibold text-stone-500 uppercase tracking-widest">
        Agradecemos a preferência — Bom Apetite!
      </footer>
    </div>
  );
};
