import { vibrate } from '@/utils/haptics';

/**
 * Sons curtos de interface (Web Audio), opcionais e locais.
 *
 * - Só toca depois de um gesto do usuário ou quando o navegador já liberou o
 *   áudio; se o navegador bloquear ou não existir Web Audio, a chamada falha em
 *   silêncio e devolve `false` — o app nunca finge que tocou.
 * - Respeita `sound_enabled` (padrão ligado) e `haptics_enabled` (padrão ligado).
 * - Nada de arquivos de áudio baixados: são tons sintetizados na hora.
 */

export type FeedbackKind = 'capture' | 'success' | 'start' | 'pause' | 'alarm' | 'error' | 'tap';

interface Tone {
  /** Frequência em Hz. */
  hz: number;
  /** Atraso em ms desde o início. */
  at: number;
  /** Duração em ms. */
  ms: number;
  type: OscillatorType;
  gain: number;
}

const TONES: Record<FeedbackKind, Tone[]> = {
  tap: [{ hz: 660, at: 0, ms: 45, type: 'sine', gain: 0.035 }],
  capture: [
    { hz: 523.25, at: 0, ms: 70, type: 'sine', gain: 0.05 },
    { hz: 659.25, at: 70, ms: 95, type: 'sine', gain: 0.045 },
  ],
  success: [
    { hz: 587.33, at: 0, ms: 75, type: 'sine', gain: 0.05 },
    { hz: 880, at: 80, ms: 130, type: 'sine', gain: 0.05 },
  ],
  start: [{ hz: 440, at: 0, ms: 90, type: 'triangle', gain: 0.05 }],
  pause: [
    { hz: 440, at: 0, ms: 70, type: 'triangle', gain: 0.045 },
    { hz: 330, at: 75, ms: 90, type: 'triangle', gain: 0.04 },
  ],
  alarm: [
    { hz: 880, at: 0, ms: 160, type: 'square', gain: 0.035 },
    { hz: 880, at: 230, ms: 160, type: 'square', gain: 0.035 },
    { hz: 1046.5, at: 460, ms: 220, type: 'square', gain: 0.035 },
  ],
  error: [
    { hz: 311.13, at: 0, ms: 90, type: 'sawtooth', gain: 0.035 },
    { hz: 261.63, at: 95, ms: 130, type: 'sawtooth', gain: 0.035 },
  ],
};

const HAPTIC_PATTERNS: Record<FeedbackKind, number | number[]> = {
  tap: 8,
  capture: 12,
  success: [14, 36, 14],
  start: 10,
  pause: 8,
  alarm: [40, 60, 40, 60, 40],
  error: [20, 40, 20],
};

type AudioContextCtor = new () => AudioContext;

let sharedContext: AudioContext | null = null;

function audioCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export function soundSupported(): boolean {
  return audioCtor() !== null;
}

/** Preferência salva: ausente conta como ligado (como nas demais preferências). */
export function soundsEnabled(values: Record<string, string | undefined>): boolean {
  return values.sound_enabled !== 'false';
}

export function hapticsEnabled(values: Record<string, string | undefined>): boolean {
  return values.haptics_enabled !== 'false';
}

function getContext(): AudioContext | null {
  if (sharedContext) return sharedContext;
  const Ctor = audioCtor();
  if (!Ctor) return null;
  try {
    sharedContext = new Ctor();
    return sharedContext;
  } catch {
    return null;
  }
}

/** Toca um som curto. Devolve `false` sem lançar erro quando não é possível tocar. */
export function playSound(kind: FeedbackKind, enabled = true): boolean {
  if (!enabled) return false;
  const ctx = getContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    const start = ctx.currentTime + 0.01;
    for (const tone of TONES[kind]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = start + tone.at / 1000;
      const t1 = t0 + tone.ms / 1000;
      osc.type = tone.type;
      osc.frequency.setValueAtTime(tone.hz, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, tone.gain), t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    }
    return true;
  } catch {
    return false;
  }
}

/** Só para testes: descarta o contexto compartilhado. */
export function resetSoundContextForTests(): void {
  sharedContext = null;
}

/**
 * Feedback combinado (som + vibração) respeitando as preferências salvas.
 * Cada parte só acontece onde o aparelho/navegador suporta.
 */
export function uiFeedback(
  kind: FeedbackKind,
  values: Record<string, string | undefined>,
): { sound: boolean; haptic: boolean } {
  const sound = playSound(kind, soundsEnabled(values));
  const haptic = vibrate(HAPTIC_PATTERNS[kind], hapticsEnabled(values));
  return { sound, haptic };
}
