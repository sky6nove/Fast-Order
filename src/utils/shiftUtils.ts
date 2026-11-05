import {
  ShiftSettings,
  ShiftItem,
  ScheduledPause,
  ShiftActivePause,
  ShiftPauseDurationType,
  Product,
  Category,
  ProductChannel,
} from '../types';
import { isProductActiveInChannel } from './productPriceUtils';

export interface ShiftStatusResult {
  isShiftActive: boolean;
  mode: 'normal' | 'especial' | 'fora_de_turno' | 'pausado';
  activeNormalShifts: ShiftItem[];
  activeSpecialShifts: ShiftItem[];
  activePause?: ScheduledPause;
  activeShiftPause?: ShiftActivePause;
  message?: string;
}

export function calculatePauseEndTime(
  duration: ShiftPauseDurationType,
  startDate: Date = new Date()
): Date | null {
  const d = new Date(startDate);
  switch (duration) {
    case '15min':
      return new Date(d.getTime() + 15 * 60 * 1000);
    case '30min':
      return new Date(d.getTime() + 30 * 60 * 1000);
    case '1h':
      return new Date(d.getTime() + 60 * 60 * 1000);
    case '12h':
      return new Date(d.getTime() + 12 * 60 * 60 * 1000);
    case '24h':
      return new Date(d.getTime() + 24 * 60 * 60 * 1000);
    case 'indefinido':
      return null;
    default:
      return null;
  }
}

export function formatPauseDurationLabel(duration: ShiftPauseDurationType): string {
  switch (duration) {
    case '15min':
      return '15 Minutos';
    case '30min':
      return '30 Minutos';
    case '1h':
      return '1 Hora';
    case '12h':
      return '12 Horas';
    case '24h':
      return '24 Horas';
    case 'indefinido':
      return 'Até Despausar (Indefinido)';
    default:
      return duration;
  }
}

export function getPauseRemainingFormatted(
  pause?: ShiftActivePause | null,
  now: Date = new Date()
): {
  label: string;
  isExpired: boolean;
  remainingSecs: number;
  isPaused: boolean;
  isIndefinite: boolean;
  formattedRemaining: string;
} {
  if (!pause || !pause.ativo) {
    return {
      label: 'Inativo',
      isExpired: true,
      remainingSecs: 0,
      isPaused: false,
      isIndefinite: false,
      formattedRemaining: '0s',
    };
  }
  if (!pause.terminaEm || pause.tipoDuracao === 'indefinido') {
    return {
      label: 'Pausado até despausar manualmente',
      isExpired: false,
      remainingSecs: Infinity,
      isPaused: true,
      isIndefinite: true,
      formattedRemaining: 'Até despausar',
    };
  }

  const endMs = new Date(pause.terminaEm).getTime();
  const diffMs = endMs - now.getTime();

  if (diffMs <= 0) {
    return {
      label: 'Tempo de pausa esgotado',
      isExpired: true,
      remainingSecs: 0,
      isPaused: false,
      isIndefinite: false,
      formattedRemaining: 'Expirado',
    };
  }

  const totalSecs = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;

  const shortFmt =
    hours > 0
      ? `${hours}h ${mins.toString().padStart(2, '0')}m`
      : `${mins}m ${secs.toString().padStart(2, '0')}s`;

  return {
    label: `${shortFmt} restantes`,
    isExpired: false,
    remainingSecs: totalSecs,
    isPaused: true,
    isIndefinite: false,
    formattedRemaining: shortFmt,
  };
}

/**
 * Converte horário "HH:MM" em minutos desde o início do dia.
 */
export function timeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Verifica se um turno específico está ativo em uma determinada data/hora.
 */
export function isShiftActiveAt(shift: ShiftItem, date: Date = new Date()): boolean {
  if (!shift.ativo) return false;

  const daysMap: Array<keyof ShiftItem['diasSemana']> = [
    'domingo',
    'segunda',
    'terca',
    'quarta',
    'quinta',
    'sexta',
    'sabado',
  ];

  const dayOfWeekIndex = date.getDay(); // 0 = Domingo, 1 = Segunda, ...
  const currentDayKey = daysMap[dayOfWeekIndex];

  const startMin = timeToMinutes(shift.horarioInicio);
  const endMin = timeToMinutes(shift.horarioFim);
  const currentMin = date.getHours() * 60 + date.getMinutes();

  // Caso 1: Turno normal dentro do mesmo dia (ex: 09:00 às 18:00)
  if (startMin <= endMin) {
    const isTodayEnabled = !!shift.diasSemana[currentDayKey];
    return isTodayEnabled && currentMin >= startMin && currentMin <= endMin;
  }

  // Caso 2: Turno que atravessa a meia-noite (ex: 18:30 às 00:30)
  // Se estamos após o horário de início (ex: 20:00), verifica se HOJE é dia do turno
  if (currentMin >= startMin) {
    return !!shift.diasSemana[currentDayKey];
  }

  // Se estamos antes do horário de término (ex: 00:15 de Terça), verifica se ONTEM era dia do turno
  if (currentMin <= endMin) {
    const yesterdayIndex = (dayOfWeekIndex + 6) % 7;
    const yesterdayKey = daysMap[yesterdayIndex];
    return !!shift.diasSemana[yesterdayKey];
  }

  return false;
}

/**
 * Verifica se há uma pausa programada ativa no momento.
 */
export function getActivePauseAt(
  pausas: ScheduledPause[] = [],
  date: Date = new Date()
): ScheduledPause | undefined {
  const activePausas = pausas.filter((p) => p.ativo);
  const daysMap: Array<NonNullable<ScheduledPause['diaSemana']>> = [
    'domingo',
    'segunda',
    'terca',
    'quarta',
    'quinta',
    'sexta',
    'sabado',
  ];
  const currentDayKey = daysMap[date.getDay()];
  const currentMin = date.getHours() * 60 + date.getMinutes();
  const dateStr = date.toISOString().split('T')[0]; // YYYY-MM-DD

  return activePausas.find((pause) => {
    // Check recurrence / date
    if (pause.recorrente) {
      if (pause.diaSemana && pause.diaSemana !== 'todos' && pause.diaSemana !== currentDayKey) {
        return false;
      }
    } else {
      if (pause.dataEspecifica && pause.dataEspecifica !== dateStr) {
        return false;
      }
    }

    // Check full day vs time range
    if (pause.tipo === 'dia_inteiro') {
      return true;
    }

    if (pause.tipo === 'intervalo_horario' && pause.horarioInicio && pause.horarioFim) {
      const startMin = timeToMinutes(pause.horarioInicio);
      const endMin = timeToMinutes(pause.horarioFim);
      if (startMin <= endMin) {
        return currentMin >= startMin && currentMin <= endMin;
      } else {
        // Overnight pause
        return currentMin >= startMin || currentMin <= endMin;
      }
    }

    return false;
  });
}

/**
 * Avalia o status atual dos turnos com base na regra de prioridade:
 * Se um turno NORMAL e um turno ESPECIAL colidirem no horário,
 * o produto/operação segue o TURNO NORMAL e o TURNO ESPECIAL é ignorado.
 */
export function getCurrentShiftStatus(
  shiftSettings?: ShiftSettings,
  referenceDate: Date = new Date()
): ShiftStatusResult {
  if (!shiftSettings || !shiftSettings.ativo) {
    return {
      isShiftActive: true,
      mode: 'normal',
      activeNormalShifts: [],
      activeSpecialShifts: [],
    };
  }

  // 0. Verifica pausa rápida do turno (acionada via PDV: 15min, 30min, 1h, 12h, 24h, até despausar)
  if (shiftSettings.pausaAtual && shiftSettings.pausaAtual.ativo) {
    const isExpired = shiftSettings.pausaAtual.terminaEm
      ? new Date(shiftSettings.pausaAtual.terminaEm).getTime() <= referenceDate.getTime()
      : false;

    if (!isExpired) {
      const remaining = getPauseRemainingFormatted(shiftSettings.pausaAtual, referenceDate);
      return {
        isShiftActive: false,
        mode: 'pausado',
        activeNormalShifts: [],
        activeSpecialShifts: [],
        activeShiftPause: shiftSettings.pausaAtual,
        message: `Turno Pausado (${remaining.label})`,
      };
    }
  }

  // 1. Verifica pausa programada
  const activePause = getActivePauseAt(shiftSettings.pausasProgramadas, referenceDate);
  if (activePause) {
    return {
      isShiftActive: false,
      mode: 'pausado',
      activeNormalShifts: [],
      activeSpecialShifts: [],
      activePause,
      message: `Pausa Programada: ${activePause.titulo}`,
    };
  }

  const allTurnos = shiftSettings.turnos || [];
  
  // Se não houver turnos cadastrados no array novo, usa a configuração legado do ShiftSettings
  const turnosToEvaluate: ShiftItem[] =
    allTurnos.length > 0
      ? allTurnos
      : [
          {
            id: 'legacy-shift',
            nome: 'Turno Principal',
            tipo: 'normal',
            ativo: shiftSettings.ativo,
            horarioInicio: shiftSettings.horarioInicio,
            horarioFim: shiftSettings.horarioFim,
            diasSemana: shiftSettings.diasSemana,
          },
        ];

  // Filtra turnos ativos no horário atual
  const activeShifts = turnosToEvaluate.filter((s) => isShiftActiveAt(s, referenceDate));

  const activeNormalShifts = activeShifts.filter((s) => (s.tipo || 'normal') === 'normal');
  const activeSpecialShifts = activeShifts.filter((s) => s.tipo === 'especial');

  // REGRA DE PRIORIDADE:
  // 1. Se houver pelo menos UM turno normal ativo: Modo = 'normal'. Turnos especiais são ignorados!
  if (activeNormalShifts.length > 0) {
    return {
      isShiftActive: true,
      mode: 'normal',
      activeNormalShifts,
      activeSpecialShifts,
      message: `Turno Normal Ativo: ${activeNormalShifts.map((s) => s.nome).join(', ')}`,
    };
  }

  // 2. Se NÃO houver turno normal ativo, mas houver turno ESPECIAL ativo: Modo = 'especial'.
  if (activeSpecialShifts.length > 0) {
    return {
      isShiftActive: true,
      mode: 'especial',
      activeNormalShifts: [],
      activeSpecialShifts,
      message: `Turno Especial Ativo: ${activeSpecialShifts.map((s) => s.nome).join(', ')}`,
    };
  }

  // 3. Nenhum turno ativo no momento
  return {
    isShiftActive: false,
    mode: 'fora_de_turno',
    activeNormalShifts: [],
    activeSpecialShifts: [],
    message: 'Fora do horário de expediente',
  };
}

/**
 * Filtra a lista de produtos com base no estado do turno atual.
 */
export function getAvailableProductsForCurrentShift(
  products: Product[],
  shiftSettings?: ShiftSettings,
  referenceDate: Date = new Date(),
  categories?: Category[],
  channel?: ProductChannel
): {
  availableProducts: Product[];
  shiftStatus: ShiftStatusResult;
} {
  // Respeita a hierarquia: Se a categoria estiver inativa/pausada, seus produtos não ficam disponíveis
  const activeCategoryIds = categories ? new Set(categories.filter((c) => c.ativa).map((c) => c.id)) : null;
  const activeProducts = products.filter((p) => {
    if (!p.ativo) return false;
    if (channel && !isProductActiveInChannel(p, channel)) return false;
    if (activeCategoryIds && !activeCategoryIds.has(p.categoriaId)) return false;
    return true;
  });
  const shiftStatus = getCurrentShiftStatus(shiftSettings, referenceDate);

  const sortByDisplayOrder = (list: Product[]) => {
    return [...list].sort((a, b) => ((a.display_order ?? 0) - (b.display_order ?? 0)));
  };

  // Se o módulo de turnos estiver inativo ou estiver no modo 'normal', exibe todos os produtos ativos
  if (!shiftSettings?.ativo || shiftStatus.mode === 'normal') {
    return {
      availableProducts: sortByDisplayOrder(activeProducts),
      shiftStatus,
    };
  }

  // Se o modo for 'especial', SOMENTE os produtos ativos vinculados aos turnos especiais ativos serão exibidos
  if (shiftStatus.mode === 'especial') {
    const specialShiftIds = new Set(shiftStatus.activeSpecialShifts.map((s) => s.id));
    
    // Coleta produtos diretamente listados nos produtosIds dos turnos especiais
    const allowedProductIdsFromShifts = new Set<string>();
    shiftStatus.activeSpecialShifts.forEach((s) => {
      (s.produtosIds || []).forEach((pId) => allowedProductIdsFromShifts.add(pId));
    });

    const filtered = activeProducts.filter((p) => {
      // Produto está explicitamente marcado com id do turno especial em turnosIds
      const matchesTurnosIds = p.turnosIds?.some((id) => specialShiftIds.has(id));
      // Ou id do produto consta no array produtosIds do turno especial
      const matchesShiftProductList = allowedProductIdsFromShifts.has(p.id);

      return matchesTurnosIds || matchesShiftProductList;
    });

    return {
      availableProducts: sortByDisplayOrder(filtered),
      shiftStatus,
    };
  }

  // Fora do turno ou pausado: se desejado, retorna lista vazia ou produtos normais para visualização
  return {
    availableProducts: sortByDisplayOrder(activeProducts),
    shiftStatus,
  };
}

/**
 * Converte minutos para string "HH:MM".
 */
export function minutesToTime(minutes: number): string {
  const norm = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Retorna os turnos do dia atual.
 */
export function getShiftsForDay(shiftSettings?: ShiftSettings, date: Date = new Date()): ShiftItem[] {
  if (!shiftSettings || !shiftSettings.ativo) return [];
  const allShifts =
    shiftSettings.turnos && shiftSettings.turnos.length > 0
      ? shiftSettings.turnos
      : [
          {
            id: 'legacy-shift',
            nome: 'Turno Principal',
            tipo: 'normal' as const,
            ativo: shiftSettings.ativo,
            horarioInicio: shiftSettings.horarioInicio,
            horarioFim: shiftSettings.horarioFim,
            diasSemana: shiftSettings.diasSemana,
          },
        ];

  const daysMap: Array<keyof ShiftItem['diasSemana']> = [
    'domingo',
    'segunda',
    'terca',
    'quarta',
    'quinta',
    'sexta',
    'sabado',
  ];
  const currentDayKey = daysMap[date.getDay()];

  return allShifts.filter((s) => s.ativo && s.diasSemana[currentDayKey]);
}

/**
 * Gera horários disponíveis para agendamento.
 */
export function getAvailableScheduleSlots(
  shiftSettings?: ShiftSettings,
  minutosAposAberto: number = 30,
  minutosAntesFechar: number = 30,
  referenceDate: Date = new Date()
): { time: string; label: string; shiftName: string }[] {
  if (!shiftSettings || !shiftSettings.ativo) {
    const defaultSlots: { time: string; label: string; shiftName: string }[] = [];
    for (let m = 600; m <= 1320; m += 15) {
      const time = minutesToTime(m);
      defaultSlots.push({ time, label: time, shiftName: 'Horário Comercial' });
    }
    return defaultSlots;
  }

  const shiftsToday = getShiftsForDay(shiftSettings, referenceDate);
  const slots: { time: string; label: string; shiftName: string }[] = [];
  const currentMin = referenceDate.getHours() * 60 + referenceDate.getMinutes();
  const isCurrentlyActive = getCurrentShiftStatus(shiftSettings, referenceDate).isShiftActive;

  // Processa turnos do dia
  shiftsToday.forEach((shift) => {
    let startMin = timeToMinutes(shift.horarioInicio) + (minutosAposAberto || 0);
    let endMin = timeToMinutes(shift.horarioFim) - (minutosAntesFechar || 0);

    if (endMin < startMin) {
      endMin += 1440;
    }

    if (endMin <= startMin) {
      startMin = timeToMinutes(shift.horarioInicio);
      endMin = timeToMinutes(shift.horarioFim);
      if (endMin < startMin) endMin += 1440;
    }

    for (let m = startMin; m <= endMin; m += 15) {
      const realMin = m % 1440;
      // Se a loja está aberta agora, desconsidera horários que já passaram
      if (isCurrentlyActive && m <= currentMin + 15) {
        continue;
      }

      const timeStr = minutesToTime(realMin);
      if (!slots.some((s) => s.time === timeStr)) {
        slots.push({
          time: timeStr,
          label: `${timeStr} (${shift.nome})`,
          shiftName: shift.nome,
        });
      }
    }
  });

  // Se nenhum slot for gerado (ex: fora de turno ou loja fechada), gera horários dos turnos cadastrados
  if (slots.length === 0) {
    const targetShifts =
      shiftsToday.length > 0 ? shiftsToday : shiftSettings.turnos?.filter((s) => s.ativo) || [];

    targetShifts.forEach((shift) => {
      let startMin = timeToMinutes(shift.horarioInicio) + (minutosAposAberto || 0);
      let endMin = timeToMinutes(shift.horarioFim) - (minutosAntesFechar || 0);

      if (endMin <= startMin) {
        startMin = timeToMinutes(shift.horarioInicio);
        endMin = timeToMinutes(shift.horarioFim);
        if (endMin < startMin) endMin += 1440;
      }

      for (let m = startMin; m <= endMin; m += 15) {
        const timeStr = minutesToTime(m % 1440);
        if (!slots.some((s) => s.time === timeStr)) {
          slots.push({
            time: timeStr,
            label: `${timeStr} (${shift.nome})`,
            shiftName: shift.nome,
          });
        }
      }
    });
  }

  return slots;
}

