import { OrderSoundAlertType } from '../types';

export interface SoundAlertOption {
  id: OrderSoundAlertType;
  nome: string;
  subtitulo: string;
  descricao: string;
  tag: string;
  icone: string;
}

export const ORDER_SOUND_ALERT_OPTIONS: SoundAlertOption[] = [
  {
    id: 'chime_classico',
    nome: 'Campainha Suave',
    subtitulo: 'Chime Clássico (D5 → A5)',
    descricao: 'Dois tons harmônicos suaves e elegantes. Ideal para salão, balcão e ambientes tranquilos.',
    tag: 'Padrão Suave',
    icone: '🔔',
  },
  {
    id: 'ding_dong',
    nome: 'Ding-Dong Balcão',
    subtitulo: 'Sino de Balcão / Recepção',
    descricao: 'Campainha tradicional com ressonância acústica encorpada. Tradicional, limpo e inconfundível.',
    tag: 'Ressonante',
    icone: '🛎️',
  },
  {
    id: 'marimba_delivery',
    nome: 'Marimba Delivery',
    subtitulo: 'Arpejo Digital Alegre (4 Notas)',
    descricao: 'Sequência musical ascendente rápida estilo aplicativo delivery. Ágil, positivo e fácil de notar.',
    tag: 'Moderno & Ágil',
    icone: '🎵',
  },
  {
    id: 'telefone_antigo',
    nome: 'Telefone Antigo Alto',
    subtitulo: 'Campainha Mecânica Vintage (Trrrim!)',
    descricao: 'Campainha dupla mecânica estridente e bem alta estilo telefone clássico. Impossível não ouvir mesmo no barulho!',
    tag: 'Muito Alto & Marcante',
    icone: '☎️',
  },
];

/**
 * Sintetizador Web Audio API puro para cada um dos 4 tipos de alerta sonoro.
 * Não requer arquivos externos nem conexão à internet, garantindo latência zero.
 */
export function synthesizeOrderSound(ctx: AudioContext, tipo: OrderSoundAlertType = 'chime_classico', now: number = ctx.currentTime) {
  try {
    switch (tipo) {
      case 'ding_dong': {
        // "Ding" brilhante (F#5: 739.99 Hz)
        const oscDing = ctx.createOscillator();
        const gainDing = ctx.createGain();
        oscDing.type = 'triangle';
        oscDing.frequency.setValueAtTime(739.99, now);
        gainDing.gain.setValueAtTime(0.5, now);
        gainDing.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        oscDing.connect(gainDing);
        gainDing.connect(ctx.destination);
        oscDing.start(now);
        oscDing.stop(now + 0.55);

        // Harmônico superior de sino no "Ding" (1479.98 Hz)
        const oscDingHarm = ctx.createOscillator();
        const gainDingHarm = ctx.createGain();
        oscDingHarm.type = 'sine';
        oscDingHarm.frequency.setValueAtTime(1479.98, now);
        gainDingHarm.gain.setValueAtTime(0.18, now);
        gainDingHarm.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        oscDingHarm.connect(gainDingHarm);
        gainDingHarm.connect(ctx.destination);
        oscDingHarm.start(now);
        oscDingHarm.stop(now + 0.35);

        // "Dong" encorpado e ressonante (C#5: 554.37 Hz + Fundamental C#4: 277.18 Hz)
        const dongStart = now + 0.32;
        const oscDong = ctx.createOscillator();
        const gainDong = ctx.createGain();
        oscDong.type = 'triangle';
        oscDong.frequency.setValueAtTime(554.37, dongStart);
        gainDong.gain.setValueAtTime(0.55, dongStart);
        gainDong.gain.exponentialRampToValueAtTime(0.001, dongStart + 1.2);
        oscDong.connect(gainDong);
        gainDong.connect(ctx.destination);
        oscDong.start(dongStart);
        oscDong.stop(dongStart + 1.2);

        const oscDongBass = ctx.createOscillator();
        const gainDongBass = ctx.createGain();
        oscDongBass.type = 'sine';
        oscDongBass.frequency.setValueAtTime(277.18, dongStart);
        gainDongBass.gain.setValueAtTime(0.28, dongStart);
        gainDongBass.gain.exponentialRampToValueAtTime(0.001, dongStart + 1.2);
        oscDongBass.connect(gainDongBass);
        gainDongBass.connect(ctx.destination);
        oscDongBass.start(dongStart);
        oscDongBass.stop(dongStart + 1.2);
        break;
      }

      case 'marimba_delivery': {
        // Arpejo de 4 notas ascendentes (C5, E5, G5, C6)
        const notes = [
          { freq: 523.25, offset: 0.0, dur: 0.22, gain: 0.4 },
          { freq: 659.25, offset: 0.11, dur: 0.22, gain: 0.42 },
          { freq: 783.99, offset: 0.22, dur: 0.25, gain: 0.45 },
          { freq: 1046.5, offset: 0.33, dur: 0.65, gain: 0.5 },
        ];

        notes.forEach((n) => {
          const startTime = now + n.offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(n.freq, startTime);
          gain.gain.setValueAtTime(n.gain, startTime);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + n.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(startTime);
          osc.stop(startTime + n.dur);
        });
        break;
      }

      case 'telefone_antigo':
      case 'bip_urgente': {
        // Telefone Antigo Alto: Campainha mecânica eletromagnética clássica contínua ("TRRRRRRIIIIIMMMM!")
        // Badalo oscilante a 22 Hz modulando em amplitude e frequência dois sinos de bronze (753 Hz e 1050 Hz + harmônico 2100 Hz)
        const bursts = [
          { start: now, dur: 0.82 },
          { start: now + 1.05, dur: 0.82 },
        ];

        bursts.forEach((burst) => {
          const tStart = burst.start;
          const tEnd = burst.start + burst.dur;
          const tDecay = tEnd + 0.35;

          // Master Gain do toque (ataque imediato, sustentação alta e decaimento acústico natural do bronze)
          const masterGain = ctx.createGain();
          masterGain.gain.setValueAtTime(0.001, tStart);
          masterGain.gain.linearRampToValueAtTime(0.72, tStart + 0.03);
          masterGain.gain.setValueAtTime(0.72, tEnd);
          masterGain.gain.exponentialRampToValueAtTime(0.0001, tDecay);
          masterGain.connect(ctx.destination);

          // Tremolo Gain (Amplitude Modulation): o vibrato do badalo batendo em 22 Hz ("TR-R-R-R-R-R-I-M")
          const tremoloGain = ctx.createGain();
          tremoloGain.gain.setValueAtTime(0.5, tStart);
          tremoloGain.connect(masterGain);

          // LFO a 22 Hz (frequência exata da oscilação mecânica da campainha)
          const lfo = ctx.createOscillator();
          lfo.type = 'triangle';
          lfo.frequency.setValueAtTime(22, tStart);

          // Profundidade da modulação do badalo (de 0.04 a 0.96 de oscilação de volume)
          const lfoAmp = ctx.createGain();
          lfoAmp.gain.setValueAtTime(0.46, tStart);
          // Quando o badalo para no fim do toque (tEnd), a modulação cessa para o sino reverberar limpo
          lfoAmp.gain.setValueAtTime(0.46, tEnd);
          lfoAmp.gain.linearRampToValueAtTime(0, tEnd + 0.04);

          lfo.connect(lfoAmp);
          lfoAmp.connect(tremoloGain.gain);

          // Jitter vibratório de impacto metálico na afinação (FM sutil de ±14 Hz a 22 Hz)
          const lfoFm = ctx.createGain();
          lfoFm.gain.setValueAtTime(14, tStart);
          lfoFm.gain.setValueAtTime(14, tEnd);
          lfoFm.gain.linearRampToValueAtTime(0, tEnd + 0.03);
          lfo.connect(lfoFm);

          // Sinos clássicos de bronze de telefone analógico:
          // Sino 1 (753 Hz), Sino 2 (1050 Hz), Harmônico agudo cortante (2100 Hz), Sub-ressonância (525 Hz)
          const bells = [
            { freq: 753, type: 'triangle' as OscillatorType, vol: 0.42 },
            { freq: 1050, type: 'triangle' as OscillatorType, vol: 0.38 },
            { freq: 2100, type: 'sine' as OscillatorType, vol: 0.18 },
            { freq: 525, type: 'sine' as OscillatorType, vol: 0.12 },
          ];

          bells.forEach((bell) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = bell.type;
            osc.frequency.setValueAtTime(bell.freq, tStart);
            gain.gain.setValueAtTime(bell.vol, tStart);

            // Conecta o vibrato do badalo na afinação para o efeito metálico de impacto
            lfoFm.connect(osc.frequency);

            osc.connect(gain);
            gain.connect(tremoloGain);

            osc.start(tStart);
            osc.stop(tDecay);
          });

          lfo.start(tStart);
          lfo.stop(tDecay);
        });
        break;
      }

      case 'chime_classico':
      default: {
        // Tom 1 - D5 (587.33 Hz)
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(587.33, now);
        gain1.gain.setValueAtTime(0.35, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.8);

        // Tom 2 - A5 (880 Hz)
        const t2 = now + 0.25;
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(880, t2);
        gain2.gain.setValueAtTime(0.45, t2);
        gain2.gain.exponentialRampToValueAtTime(0.001, t2 + 0.95);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(t2);
        osc2.stop(t2 + 0.95);
        break;
      }
    }
  } catch (err) {
    console.error('Erro na síntese de áudio de alerta:', err);
  }
}
