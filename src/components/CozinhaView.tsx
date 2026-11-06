import React, { useState, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { ChefHat, Bell, CheckCircle2, Clock, LogOut, Printer, Volume2, VolumeX, BellRing, Filter } from 'lucide-react';
import { printOrderReceipt } from '../utils/printer';
import { isOrderInCurrentShift } from './OrdersView';
import { formatOrderNumber } from '../utils/orderUtils';

interface CozinhaViewProps {
  onBackToAdmin?: () => void;
}

const playNewOrderAlertSound = () => {
  try {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();

    const now = ctx.currentTime;

    // Tone 1 - High bell (880 Hz - A5)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, now);
    gain1.gain.setValueAtTime(0.35, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.35);

    // Tone 2 - Higher bell (1174.66 Hz - D6)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1174.66, now + 0.15);
    gain2.gain.setValueAtTime(0.45, now + 0.15);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.15);
    osc2.stop(now + 0.65);

    // Tone 3 - Echo chime (1760 Hz - A6)
    const osc3 = ctx.createOscillator();
    const gain3 = ctx.createGain();
    osc3.type = 'triangle';
    osc3.frequency.setValueAtTime(1760, now + 0.3);
    gain3.gain.setValueAtTime(0.25, now + 0.3);
    gain3.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    osc3.connect(gain3);
    gain3.connect(ctx.destination);
    osc3.start(now + 0.3);
    osc3.stop(now + 0.8);
  } catch (err) {
    console.error('Erro ao tocar som de novo pedido:', err);
  }
};

export const CozinhaView: React.FC<CozinhaViewProps> = ({ onBackToAdmin }) => {
  const { orders, updateOrderStatus, settings, updateSettings, playCallSound } = useStore();
  const printedOrderIdsRef = useRef<Set<string>>(new Set());
  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const isInitialRenderRef = useRef<boolean>(true);

  const isAudioAlertEnabled =
    settings.alertaSonoroCozinha ?? settings.impressoras?.cozinha?.alertaSonoro ?? true;

  const toggleAudioAlert = () => {
    const nextVal = !isAudioAlertEnabled;
    updateSettings({
      alertaSonoroCozinha: nextVal,
      impressoras: {
        ...settings.impressoras,
        cozinha: {
          ...settings.impressoras?.cozinha,
          modo: settings.impressoras?.cozinha?.modo ?? 'automatica',
          impressora: settings.impressoras?.cozinha?.impressora ?? 'Impressora Cozinha (80mm)',
          alertaSonoro: nextVal,
        },
      },
    });
    if (nextVal) {
      playCallSound();
    }
  };

  const [onlyCurrentShift, setOnlyCurrentShift] = useState<boolean>(true);

  // Filter orders by active shift
  const shiftFilteredOrders = orders.filter((o) => {
    if (onlyCurrentShift && settings.turno?.ativo) {
      return isOrderInCurrentShift(o.dataCriacao, settings);
    }
    return true;
  });

  // Orders waiting prep
  const novosPedidos = shiftFilteredOrders.filter((o) => {
    if (o.status === 'Pago') return true;
    if (o.status === 'Aguardando Pagamento') {
      // Bloqueio de segurança: pedidos com pagamento PIX pendente NUNCA entram na cozinha antes da confirmação real
      const isPixPending = o.metodoPagamento === 'PIX' || (o.formaPagamentoDetalhe && o.formaPagamentoDetalhe.toUpperCase().includes('PIX'));
      if (isPixPending) {
        return false;
      }
      return settings.permitirPreparoAntesPagamento ?? true;
    }
    return false;
  });

  // Orders in prep
  const emPreparoPedidos = shiftFilteredOrders.filter((o) => o.status === 'Preparando');

  // Automatic Sound Alert when new orders arrive
  useEffect(() => {
    const currentIds = new Set(novosPedidos.map((o) => o.id));

    if (isInitialRenderRef.current) {
      isInitialRenderRef.current = false;
      knownOrderIdsRef.current = currentIds;
      return;
    }

    let hasNewOrder = false;
    for (const id of currentIds) {
      if (!knownOrderIdsRef.current.has(id)) {
        hasNewOrder = true;
        break;
      }
    }

    if (hasNewOrder && isAudioAlertEnabled) {
      playCallSound();
    }

    knownOrderIdsRef.current = currentIds;
  }, [novosPedidos, isAudioAlertEnabled, playCallSound]);

  // Automatic Printing for Kitchen if Cozinha Printer Mode is 'automatica'
  useEffect(() => {
    if (settings.impressoras?.cozinha?.modo === 'automatica') {
      novosPedidos.forEach((ord) => {
        if (!printedOrderIdsRef.current.has(ord.id)) {
          printedOrderIdsRef.current.add(ord.id);
          printOrderReceipt(ord, settings, 'cozinha');
        }
      });
    }
  }, [novosPedidos, settings]);

  return (
    <div className="min-h-screen bg-[#FDFCFB] text-[#1A1A1B] flex flex-col select-none">
      {/* Top Bar */}
      <header className="bg-[#18181B] text-white border-b border-stone-800 px-8 py-4 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-stone-800 text-[#D94B2B] border border-stone-700 flex items-center justify-center">
            <ChefHat size={20} />
          </div>
          <div>
            <h1 className="text-xl font-serif font-bold text-white tracking-tight">Painel da Cozinha</h1>
            <p className="text-[10px] font-semibold text-stone-400 uppercase tracking-widest">Controle de Preparo</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Turno Filter Button */}
          {settings.turno?.ativo ? (
            <button
              onClick={() => setOnlyCurrentShift(!onlyCurrentShift)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border flex items-center gap-1.5 cursor-pointer ${
                onlyCurrentShift
                  ? 'bg-amber-500/20 text-amber-300 border-amber-600/60 hover:bg-amber-500/30'
                  : 'bg-stone-800 text-stone-400 border-stone-700 hover:bg-stone-700'
              }`}
              title="Alternar entre ver pedidos de todos os turnos ou apenas do turno atual"
            >
              <Clock size={14} className={onlyCurrentShift ? 'text-amber-400' : ''} />
              <span className="hidden lg:inline">
                {onlyCurrentShift
                  ? `Turno (${settings.turno.horarioInicio} - ${settings.turno.horarioFim})`
                  : 'Todos os Turnos'}
              </span>
              <span className="lg:hidden">
                {onlyCurrentShift ? 'Turno Atual' : 'Todos'}
              </span>
            </button>
          ) : (
            <div className="px-2.5 py-1 rounded-lg bg-stone-800/80 text-stone-400 border border-stone-700 text-[11px] font-medium flex items-center gap-1">
              <Clock size={13} />
              <span className="hidden sm:inline">Turno: Desativado</span>
            </div>
          )}

          {/* Audio Alert Toggle Button */}
          <div className="flex items-center gap-1.5 bg-stone-800/90 border border-stone-700 p-1 rounded-lg">
            <button
              onClick={toggleAudioAlert}
              title={isAudioAlertEnabled ? 'Desativar alerta sonoro' : 'Ativar alerta sonoro'}
              className={`px-3 py-1.5 rounded-md font-semibold text-xs transition-all flex items-center gap-1.5 ${
                isAudioAlertEnabled
                  ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800 hover:bg-emerald-900'
                  : 'bg-stone-900 text-stone-400 hover:bg-stone-700 hover:text-stone-200'
              }`}
            >
              {isAudioAlertEnabled ? (
                <BellRing size={15} className="text-emerald-400 animate-pulse" />
              ) : (
                <VolumeX size={15} />
              )}
              <span className="hidden sm:inline">
                {isAudioAlertEnabled ? 'Alerta Sonoro: LIGADO' : 'Alerta Sonoro: DESLIGADO'}
              </span>
            </button>

            {isAudioAlertEnabled && (
              <button
                onClick={() => playCallSound()}
                title="Testar som de notificação"
                className="px-2 py-1.5 text-stone-300 hover:text-white bg-stone-700 hover:bg-stone-600 rounded-md text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Volume2 size={13} />
                <span className="hidden md:inline">Testar</span>
              </button>
            )}
          </div>

          <span className="px-3 py-1 rounded-md bg-amber-100 text-amber-900 border border-amber-200 font-semibold text-xs uppercase tracking-wider">
            {novosPedidos.length} {novosPedidos.length === 1 ? 'Novo' : 'Novos'}
          </span>
          <span className="px-3 py-1 rounded-md bg-stone-800 text-stone-200 border border-stone-700 font-semibold text-xs uppercase tracking-wider">
            {emPreparoPedidos.length} em Preparo
          </span>

          {onBackToAdmin && (
            <button
              onClick={onBackToAdmin}
              className="ml-2 px-3.5 py-1.5 bg-stone-800 hover:bg-stone-700 text-stone-200 font-semibold text-xs rounded-lg border border-stone-700 transition-colors flex items-center gap-1.5"
            >
              <LogOut size={14} /> Voltar Admin
            </button>
          )}
        </div>
      </header>

      {/* Main KDS Grid Columns */}
      <main className="flex-1 p-8 grid grid-cols-1 md:grid-cols-2 gap-8 max-w-7xl w-full mx-auto">
        {/* Column 1: Novos Pedidos */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-stone-200/80 pb-3">
            <Bell size={18} className="text-[#D94B2B]" />
            <h2 className="text-lg font-serif font-bold tracking-tight text-stone-900">Aguardando Preparo</h2>
          </div>

          <div className="space-y-4">
            {novosPedidos.map((ord) => (
              <div
                key={ord.id}
                className="bg-white text-stone-900 rounded-xl p-5 shadow-xs border border-stone-200/90 border-l-4 border-l-[#D94B2B] space-y-4"
              >
                {/* Header */}
                <div className="flex items-start justify-between border-b border-stone-100 pb-3">
                  <div>
                    <span className="text-2xl font-serif font-bold text-[#D94B2B] mr-2">{formatOrderNumber(ord.senha)}</span>
                    <span className="text-sm font-semibold text-stone-800">{ord.cliente}</span>
                    {ord.status === 'Aguardando Pagamento' && (
                      <span className="ml-2 text-[10px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded border border-amber-200">
                        Pagar no Caixa
                      </span>
                    )}
                    {ord.status === 'Pago' && (
                      <span className="ml-2 text-[10px] font-bold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200">
                        Pago
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-stone-400 block font-mono">{ord.dataCriacao}</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                      {ord.formaPagamentoDetalhe || ord.metodoPagamento}
                    </span>
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-2">
                  {ord.itens.map((item) => (
                    <div key={item.id} className="p-3 bg-[#FAF8F5] rounded-lg border border-stone-200/60 space-y-1">
                      <p className="font-semibold text-xs text-stone-900">
                        {item.quantidade}x <span className="font-serif font-bold text-sm">{item.nomeProduto}</span>
                        {item.isCombo && (
                          <span className="ml-1.5 text-[10px] font-bold bg-violet-100 text-violet-900 px-1.5 py-0.5 rounded border border-violet-200 uppercase">
                            Combo
                          </span>
                        )}
                      </p>

                      {item.isCombo && item.comboSubItens && item.comboSubItens.length > 0 && (
                        <div className="text-xs space-y-1 my-1 p-2 bg-violet-50 rounded border border-violet-200">
                          {item.comboSubItens.map((sub, sIdx) => (
                            <div key={sIdx}>
                              <span className="font-bold text-violet-950">• {sub.quantidade}x {sub.nomeProduto}</span>
                              {sub.ingredientesRemovidos && sub.ingredientesRemovidos.length > 0 && (
                                <p className="text-xs text-rose-700 font-semibold pl-4">
                                  ❌ Sem: {sub.ingredientesRemovidos.join(', ')}
                                </p>
                              )}
                              {sub.complementosSelecionados && sub.complementosSelecionados.length > 0 && (
                                <p className="text-xs text-emerald-800 font-semibold pl-4">
                                  ✅ + {sub.complementosSelecionados.map((c) => c.ingredienteNome).join(', ')}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {item.isMeiaMeia && item.meia1 && item.meia2 ? (
                        <div className="text-xs space-y-1 my-1 p-2 bg-amber-50 rounded border border-amber-200">
                          <div>
                            <span className="font-bold text-amber-950">🍕 ½ 1: {item.meia1.nome}</span>
                            {item.meia1.ingredientesRemovidos && item.meia1.ingredientesRemovidos.length > 0 && (
                              <p className="text-xs text-rose-700 font-semibold pl-4">
                                ❌ Sem: {item.meia1.ingredientesRemovidos.join(', ')}
                              </p>
                            )}
                          </div>
                          <div>
                            <span className="font-bold text-amber-950">🍕 ½ 2: {item.meia2.nome}</span>
                            {item.meia2.ingredientesRemovidos && item.meia2.ingredientesRemovidos.length > 0 && (
                              <p className="text-xs text-rose-700 font-semibold pl-4">
                                ❌ Sem: {item.meia2.ingredientesRemovidos.join(', ')}
                              </p>
                            )}
                          </div>
                        </div>
                      ) : (
                        item.ingredientesRemovidos.length > 0 && (
                          <p className="text-xs text-rose-700 font-medium">
                            ❌ Sem: {item.ingredientesRemovidos.join(', ')}
                          </p>
                        )
                      )}

                      {item.complementosSelecionados.length > 0 && (
                        <p className="text-xs text-emerald-800 font-medium">
                          ✅ + {item.complementosSelecionados.map((c) => c.ingredienteNome).join(', ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {ord.complementosPedido && ord.complementosPedido.length > 0 && (
                  <div className="p-2.5 bg-amber-50 border-2 border-amber-300 rounded-lg text-xs space-y-1">
                    <span className="font-extrabold text-amber-950 flex items-center gap-1 uppercase tracking-wide text-[11px]">
                      🛍️ Itens da Sacola / Final do Pedido:
                    </span>
                    <div className="space-y-1">
                      {ord.complementosPedido.map((c, cIdx) => {
                        const qty = Number(c.quantidade) || 1;
                        return (
                          <div key={cIdx} className="text-stone-900 font-bold flex items-center gap-1.5 text-xs">
                            <span className="text-amber-800 font-black">•</span>
                            <span>{qty > 1 ? `${qty}x ` : ''}{c.ingredienteNome || c.nome}</span>
                            {c.grupoNome && (
                              <span className="text-[10px] text-stone-500 font-normal">
                                ({c.grupoNome})
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="space-y-2">
                  {settings.impressoras?.cozinha?.modo !== 'desativado' && (
                    <button
                      onClick={() => printOrderReceipt(ord, settings, 'cozinha')}
                      className="w-full py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 border border-stone-200"
                    >
                      <Printer size={14} /> Imprimir Comprovante Cozinha
                    </button>
                  )}
                  <button
                    onClick={() => updateOrderStatus(ord.id, 'Preparando')}
                    className="w-full py-2.5 bg-[#D94B2B] hover:bg-[#B83214] text-white font-semibold text-xs rounded-lg shadow-2xs transition-all flex items-center justify-center gap-2 uppercase tracking-wider"
                  >
                    <ChefHat size={15} /> Iniciar Preparo
                  </button>
                </div>
              </div>
            ))}

            {novosPedidos.length === 0 && (
              <div className="p-8 text-center bg-white rounded-xl border border-stone-200/90 text-stone-500 font-medium text-xs uppercase tracking-wider">
                Nenhum novo pedido aguardando no momento.
              </div>
            )}
          </div>
        </section>

        {/* Column 2: Em Preparo */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 border-b border-stone-200/80 pb-3">
            <ChefHat size={18} className="text-stone-700" />
            <h2 className="text-lg font-serif font-bold tracking-tight text-stone-900">Em Preparo</h2>
          </div>

          <div className="space-y-4">
            {emPreparoPedidos.map((ord) => (
              <div
                key={ord.id}
                className="bg-white text-stone-900 rounded-xl p-5 shadow-xs border border-stone-200/90 border-l-4 border-l-stone-800 space-y-4"
              >
                {/* Header */}
                <div className="flex items-start justify-between border-b border-stone-100 pb-3">
                  <div>
                    <span className="text-2xl font-serif font-bold text-stone-900 mr-2">{formatOrderNumber(ord.senha)}</span>
                    <span className="text-sm font-semibold text-stone-800">{ord.cliente}</span>
                    {ord.pagamentoPendente && (
                      <span className="ml-2 text-[10px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded border border-amber-200">
                        Pagar na Coleta
                      </span>
                    )}
                  </div>
                  <div className="text-right flex items-center gap-1 text-stone-400 text-xs font-mono">
                    <Clock size={12} />
                    <span>{ord.dataAtualizacao || ord.dataCriacao}</span>
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-2">
                  {ord.itens.map((item) => (
                    <div key={item.id} className="p-3 bg-[#FAF8F5] rounded-lg border border-stone-200/60 space-y-1">
                      <p className="font-semibold text-xs text-stone-900">
                        {item.quantidade}x <span className="font-serif font-bold text-sm">{item.nomeProduto}</span>
                        {item.isCombo && (
                          <span className="ml-1.5 text-[10px] font-bold bg-violet-100 text-violet-900 px-1.5 py-0.5 rounded border border-violet-200 uppercase">
                            Combo
                          </span>
                        )}
                      </p>

                      {item.isCombo && item.comboSubItens && item.comboSubItens.length > 0 && (
                        <div className="text-xs space-y-1 my-1 p-2 bg-violet-50 rounded border border-violet-200">
                          {item.comboSubItens.map((sub, sIdx) => (
                            <div key={sIdx}>
                              <span className="font-bold text-violet-950">• {sub.quantidade}x {sub.nomeProduto}</span>
                              {sub.ingredientesRemovidos && sub.ingredientesRemovidos.length > 0 && (
                                <p className="text-xs text-rose-700 font-semibold pl-4">
                                  ❌ Sem: {sub.ingredientesRemovidos.join(', ')}
                                </p>
                              )}
                              {sub.complementosSelecionados && sub.complementosSelecionados.length > 0 && (
                                <p className="text-xs text-emerald-800 font-semibold pl-4">
                                  ✅ + {sub.complementosSelecionados.map((c) => c.ingredienteNome).join(', ')}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {item.isMeiaMeia && item.meia1 && item.meia2 ? (
                        <div className="text-xs space-y-1 my-1 p-2 bg-amber-50 rounded border border-amber-200">
                          <div>
                            <span className="font-bold text-amber-950">🍕 ½ 1: {item.meia1.nome}</span>
                            {item.meia1.ingredientesRemovidos && item.meia1.ingredientesRemovidos.length > 0 && (
                              <p className="text-xs text-rose-700 font-semibold pl-4">
                                ❌ Sem: {item.meia1.ingredientesRemovidos.join(', ')}
                              </p>
                            )}
                          </div>
                          <div>
                            <span className="font-bold text-amber-950">🍕 ½ 2: {item.meia2.nome}</span>
                            {item.meia2.ingredientesRemovidos && item.meia2.ingredientesRemovidos.length > 0 && (
                              <p className="text-xs text-rose-700 font-semibold pl-4">
                                ❌ Sem: {item.meia2.ingredientesRemovidos.join(', ')}
                              </p>
                            )}
                          </div>
                        </div>
                      ) : (
                        item.ingredientesRemovidos.length > 0 && (
                          <p className="text-xs text-rose-700 font-medium">
                            ❌ Sem: {item.ingredientesRemovidos.join(', ')}
                          </p>
                        )
                      )}

                      {item.complementosSelecionados.length > 0 && (
                        <p className="text-xs text-emerald-800 font-medium">
                          ✅ + {item.complementosSelecionados.map((c) => c.ingredienteNome).join(', ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {ord.complementosPedido && ord.complementosPedido.length > 0 && (
                  <div className="p-2.5 bg-amber-50 border-2 border-amber-300 rounded-lg text-xs space-y-1">
                    <span className="font-extrabold text-amber-950 flex items-center gap-1 uppercase tracking-wide text-[11px]">
                      🛍️ Itens da Sacola / Final do Pedido:
                    </span>
                    <div className="space-y-1">
                      {ord.complementosPedido.map((c, cIdx) => {
                        const qty = Number(c.quantidade) || 1;
                        return (
                          <div key={cIdx} className="text-stone-900 font-bold flex items-center gap-1.5 text-xs">
                            <span className="text-amber-800 font-black">•</span>
                            <span>{qty > 1 ? `${qty}x ` : ''}{c.ingredienteNome || c.nome}</span>
                            {c.grupoNome && (
                              <span className="text-[10px] text-stone-500 font-normal">
                                ({c.grupoNome})
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="space-y-2">
                  {settings.impressoras?.cozinha?.modo !== 'desativado' && (
                    <button
                      onClick={() => printOrderReceipt(ord, settings, 'cozinha')}
                      className="w-full py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 border border-stone-200"
                    >
                      <Printer size={14} /> Imprimir Comprovante Cozinha
                    </button>
                  )}
                  <button
                    onClick={() => updateOrderStatus(ord.id, 'Pronto', { prontoCozinha: true })}
                    className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs rounded-lg shadow-2xs transition-all flex items-center justify-center gap-2 uppercase tracking-wider"
                  >
                    <CheckCircle2 size={16} /> Marcar como Pronto
                  </button>
                </div>
              </div>
            ))}

            {emPreparoPedidos.length === 0 && (
              <div className="p-8 text-center bg-white rounded-xl border border-stone-200/90 text-stone-500 font-medium text-xs uppercase tracking-wider">
                Nenhum pedido em preparo no momento.
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
