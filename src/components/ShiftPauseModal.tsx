import React, { useState, useEffect } from 'react';
import {
  ShiftActivePause,
  ShiftPauseDurationType,
} from '../types';
import {
  formatPauseDurationLabel,
  getPauseRemainingFormatted,
} from '../utils/shiftUtils';
import {
  Pause,
  Play,
  Clock,
  AlertTriangle,
  X,
  CheckCircle2,
  Bell,
  Coffee,
  ShieldAlert,
} from 'lucide-react';

interface ShiftPauseModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPause?: ShiftActivePause | null;
  onApplyPause: (duration: ShiftPauseDurationType, motivo: string) => void;
  onUnpause: () => void;
  operatorName?: string;
  hasManagersWithAlert?: boolean;
}

const DURATION_OPTIONS: Array<{
  id: ShiftPauseDurationType;
  label: string;
  badge: string;
  desc: string;
  icon: string;
}> = [
  {
    id: '15min',
    label: '15 Minutos',
    badge: '15 min',
    desc: 'Intervalo rápido ou pausa operacional breve',
    icon: '☕',
  },
  {
    id: '30min',
    label: '30 Minutos',
    badge: '30 min',
    desc: 'Almoço da equipe ou pico de pedidos',
    icon: '⏱️',
  },
  {
    id: '1h',
    label: '1 Hora',
    badge: '60 min',
    desc: 'Pausa intermediária entre turnos de trabalho',
    icon: '⏳',
  },
  {
    id: '12h',
    label: '12 Horas',
    badge: '12 horas',
    desc: 'Encerramento do turno até o próximo período',
    icon: '🌙',
  },
  {
    id: '24h',
    label: '24 Horas',
    badge: '1 dia',
    desc: 'Folga da equipe, manutenção ou feriado',
    icon: '📅',
  },
  {
    id: 'indefinido',
    label: 'Até Despausar',
    badge: 'Manual',
    desc: 'Fica pausado até você clicar em despausar',
    icon: '⏸️',
  },
];

export const ShiftPauseModal: React.FC<ShiftPauseModalProps> = ({
  isOpen,
  onClose,
  currentPause,
  onApplyPause,
  onUnpause,
  operatorName = 'Operador',
  hasManagersWithAlert = false,
}) => {
  const [selectedDuration, setSelectedDuration] = useState<ShiftPauseDurationType>('30min');
  const [motivo, setMotivo] = useState('');
  const [now, setNow] = useState<Date>(new Date());

  // Live timer tick for remaining pause
  useEffect(() => {
    if (!isOpen) return;
    const interval = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      if (currentPause?.ativo) {
        setSelectedDuration(currentPause.tipoDuracao || '30min');
        setMotivo(currentPause.motivo || '');
      } else {
        setSelectedDuration('30min');
        setMotivo('');
      }
    }
  }, [isOpen, currentPause]);

  if (!isOpen) return null;

  const isCurrentlyPaused = !!(currentPause && currentPause.ativo);
  const remainingInfo = isCurrentlyPaused
    ? getPauseRemainingFormatted(currentPause, now)
    : null;

  const handleConfirm = () => {
    onApplyPause(selectedDuration, motivo.trim());
    onClose();
  };

  const handleUnpauseClick = () => {
    onUnpause();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-stone-200 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150 text-stone-900">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-stone-200 bg-stone-50/90 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isCurrentlyPaused
                  ? 'bg-amber-500/15 text-amber-600 border border-amber-500/30'
                  : 'bg-stone-900 text-white'
              }`}
            >
              {isCurrentlyPaused ? <Pause size={20} /> : <Clock size={20} />}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-serif font-bold text-stone-900 leading-tight">
                {isCurrentlyPaused ? 'Turno Atualmente Pausado' : 'Pausar Turno de Atendimento'}
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                {isCurrentlyPaused
                  ? 'Gerencie a pausa ativa ou reabra o atendimento imediatamente.'
                  : 'Selecione por quanto tempo deseja interromper o recebimento de pedidos.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-700 p-1.5 rounded-lg hover:bg-stone-200/60 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* Active Pause Status Banner if already paused */}
          {isCurrentlyPaused && (
            <div className="p-4 rounded-xl bg-amber-50 border-2 border-amber-400 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping" />
                    <span className="text-xs font-black uppercase tracking-wider text-amber-900">
                      Turno Pausado ({formatPauseDurationLabel(currentPause.tipoDuracao)})
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-amber-950 font-mono">
                    ⏳ {remainingInfo?.label}
                  </div>
                  {currentPause.motivo && (
                    <div className="text-xs text-amber-800 italic">
                      Motivo: "{currentPause.motivo}"
                    </div>
                  )}
                  {currentPause.pausadoPor && (
                    <div className="text-[11px] text-amber-700 font-medium">
                      Pausado por: <strong>{currentPause.pausadoPor}</strong>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleUnpauseClick}
                  className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-sm transition-all flex items-center gap-1.5 cursor-pointer uppercase tracking-wider shrink-0"
                >
                  <Play size={14} className="fill-white" />
                  <span>Despausar Agora</span>
                </button>
              </div>

              <div className="text-[11px] text-amber-800 border-t border-amber-200/80 pt-2 font-medium">
                💡 Você pode despausar agora mesmo ou escolher uma nova duração abaixo para atualizar o tempo de pausa.
              </div>
            </div>
          )}

          {/* Duração Options Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider">
              {isCurrentlyPaused ? 'Alterar Tempo de Pausa:' : 'Selecione a Duração da Pausa:'}
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DURATION_OPTIONS.map((opt) => {
                const isSelected = selectedDuration === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedDuration(opt.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 relative ${
                      isSelected
                        ? 'border-[#D94B2B] bg-[#D94B2B]/5 ring-2 ring-[#D94B2B] shadow-xs'
                        : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg">{opt.icon}</span>
                      <span
                        className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                          isSelected
                            ? 'bg-[#D94B2B] text-white'
                            : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {opt.badge}
                      </span>
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-stone-900 leading-tight">
                        {opt.label}
                      </h4>
                      <p className="text-[10px] text-stone-500 line-clamp-1 mt-0.5">
                        {opt.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Motivo Opcional */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-stone-700 uppercase tracking-wider">
              Motivo da Pausa (Opcional):
            </label>
            <input
              type="text"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex: Almoço da equipe, manutenção de equipamentos, sobrecarga..."
              className="w-full px-3.5 py-2.5 text-xs bg-white border border-stone-200 rounded-xl focus:border-[#D94B2B] focus:ring-1 focus:ring-[#D94B2B] outline-none text-stone-800"
              maxLength={100}
            />
          </div>

          {/* Notification Info Notice */}
          <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl flex items-start gap-2.5 text-xs text-stone-600">
            <Bell size={16} className="text-[#D94B2B] shrink-0 mt-0.5" />
            <div className="leading-tight">
              <span className="font-bold text-stone-800 block">Notificação ao Gerente via WhatsApp:</span>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Os administradores e gerentes cadastrados com o alerta de <strong>Pausa de Turno</strong> ativo receberão um aviso automático com os detalhes e o operador responsável ({operatorName}).
              </p>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-stone-200 bg-stone-50/80 flex items-center justify-between gap-3">
          {isCurrentlyPaused ? (
            <button
              type="button"
              onClick={handleUnpauseClick}
              className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-xs uppercase tracking-wider"
            >
              <Play size={15} className="fill-white" />
              <span>Despausar e Reabrir</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-4 rounded-xl bg-white hover:bg-stone-100 text-stone-700 border border-stone-200 font-bold text-xs transition-colors cursor-pointer"
            >
              Cancelar
            </button>
          )}

          <button
            type="button"
            onClick={handleConfirm}
            className="py-2.5 px-5 rounded-xl bg-[#D94B2B] hover:bg-[#B83214] text-white font-bold text-xs flex items-center gap-2 shadow-xs transition-all cursor-pointer uppercase tracking-wider"
          >
            <Pause size={15} />
            <span>{isCurrentlyPaused ? 'Atualizar Pausa' : 'Confirmar Pausa do Turno'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
