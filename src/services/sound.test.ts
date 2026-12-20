import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  hapticsEnabled, playSound, resetSoundContextForTests, soundSupported, soundsEnabled, uiFeedback,
} from './sound';

class FakeParam {
  calls: Array<[string, ...number[]]> = [];
  setValueAtTime(...args: number[]) { this.calls.push(['set', ...args]); }
  exponentialRampToValueAtTime(...args: number[]) { this.calls.push(['ramp', ...args]); }
}

class FakeOsc {
  type = 'sine';
  frequency = new FakeParam();
  started = 0;
  stopped = 0;
  connect() { /* ok */ }
  start(t: number) { this.started = t; }
  stop(t: number) { this.stopped = t; }
}

class FakeGain {
  gain = new FakeParam();
  connect() { /* ok */ }
}

class FakeAudioContext {
  state = 'running';
  currentTime = 1;
  destination = {};
  oscillators: FakeOsc[] = [];
  resume = vi.fn(async () => { this.state = 'running'; });
  createOscillator() { const o = new FakeOsc(); this.oscillators.push(o); return o; }
  createGain() { return new FakeGain(); }
}

afterEach(() => {
  resetSoundContextForTests();
  delete (window as unknown as { AudioContext?: unknown }).AudioContext;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('sound service', () => {
  it('sem Web Audio não toca e não lança erro', () => {
    expect(soundSupported()).toBe(false);
    expect(playSound('capture')).toBe(false);
  });

  it('toca os tons do feedback quando há suporte', () => {
    const ctx = new FakeAudioContext();
    (window as unknown as { AudioContext: unknown }).AudioContext = function () { return ctx; };
    expect(soundSupported()).toBe(true);
    expect(playSound('success')).toBe(true);
    expect(ctx.oscillators).toHaveLength(2);
    expect(ctx.oscillators[0]!.frequency.calls[0]?.[1]).toBe(587.33);
    expect(ctx.oscillators[1]!.started).toBeGreaterThan(ctx.oscillators[0]!.started);
  });

  it('retoma o contexto suspenso antes de tocar', () => {
    const ctx = new FakeAudioContext();
    ctx.state = 'suspended';
    (window as unknown as { AudioContext: unknown }).AudioContext = function () { return ctx; };
    expect(playSound('tap')).toBe(true);
    expect(ctx.resume).toHaveBeenCalled();
  });

  it('respeita sound_enabled e nunca chama o áudio quando desligado', () => {
    const ctx = new FakeAudioContext();
    (window as unknown as { AudioContext: unknown }).AudioContext = function () { return ctx; };
    expect(soundsEnabled({})).toBe(true);
    expect(soundsEnabled({ sound_enabled: 'true' })).toBe(true);
    expect(soundsEnabled({ sound_enabled: 'false' })).toBe(false);
    expect(playSound('capture', false)).toBe(false);
    expect(ctx.oscillators).toHaveLength(0);
  });

  it('não quebra se o construtor de áudio falhar', () => {
    (window as unknown as { AudioContext: unknown }).AudioContext = function () { throw new Error('bloqueado'); };
    expect(playSound('alarm')).toBe(false);
  });

  it('combina som e vibração conforme preferências e suporte', () => {
    const ctx = new FakeAudioContext();
    (window as unknown as { AudioContext: unknown }).AudioContext = function () { return ctx; };
    const vibrate = vi.fn(() => true);
    vi.stubGlobal('navigator', { vibrate });
    expect(hapticsEnabled({})).toBe(true);
    expect(hapticsEnabled({ haptics_enabled: 'false' })).toBe(false);
    const on = uiFeedback('success', {});
    expect(on).toEqual({ sound: true, haptic: true });
    expect(vibrate).toHaveBeenCalled();
    const off = uiFeedback('success', { sound_enabled: 'false', haptics_enabled: 'false' });
    expect(off).toEqual({ sound: false, haptic: false });
  });
});
