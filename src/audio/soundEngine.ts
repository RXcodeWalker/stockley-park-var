// Procedural Web Audio API sound engine for the VAR Control Room (VOR)
// Zero external asset dependencies; synthesizes stadium atmosphere, match impacts,
// whistle, EVS jog-shuttle ticks, broadcast camera tally beeps, radio comms PTT squelch,
// stadium PA chime, tension ambience modulation, net ripple, crowd chant swells, and goal cheer.

import type { TimelineEvent } from '../types/var';

export type TimelineSoundEffect = NonNullable<TimelineEvent['sound']>;

const MASTER_GAIN_LEVEL = 0.45;
const BASELINE_CROWD_FREQ = 380;
const BASELINE_CROWD_GAIN = 0.14;
const TENSION_MAX_SEC = 90;
const TIMELINE_COOLDOWN_MS = 85; // >= 80ms per-sound anti-spam guard

interface NoiseBuffers {
  white: AudioBuffer;
  pink: AudioBuffer;
}

interface PaTailBus {
  input: GainNode;
}

export class VarSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private noiseBuffers: NoiseBuffers | null = null;
  private paTailBus: PaTailBus | null = null;

  private muted = false;
  private unlocked = false;
  private ambienceStarted = false;
  private lastTickTime = 0;

  private tensionActive = false;
  private tensionElapsedSec = 0;
  private crowdSwellUntil = 0;
  private lastTimelineSoundAt: Partial<Record<TimelineSoundEffect, number>> = {};

  private getNowMs(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  private normalizeIntensity(intensity: number): number {
    if (!Number.isFinite(intensity)) return 1.0;
    return Math.max(0, Math.min(1.5, intensity));
  }

  private getTargetCrowdFreq(): number {
    if (!this.tensionActive || this.muted) return BASELINE_CROWD_FREQ;
    const progress = Math.max(0, Math.min(1, this.tensionElapsedSec / TENSION_MAX_SEC));
    return 395 + progress * 240; // 395Hz -> 635Hz
  }

  private getTargetCrowdGain(): number {
    if (!this.tensionActive || this.muted) return BASELINE_CROWD_GAIN;
    const progress = Math.max(0, Math.min(1, this.tensionElapsedSec / TENSION_MAX_SEC));
    return 0.145 + progress * 0.08; // 0.145 -> 0.225
  }

  private attachCleanup(
    triggerNode: AudioScheduledSourceNode,
    nodesToDisconnect: AudioNode[]
  ): void {
    triggerNode.onended = () => {
      for (const node of nodesToDisconnect) {
        try {
          node.disconnect();
        } catch {
          // Ignore already-disconnected nodes
        }
      }
    };
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const win = window as unknown as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      const AudioCtx = win.AudioContext || win.webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = MASTER_GAIN_LEVEL;

      if (typeof this.ctx.createDynamicsCompressor === 'function') {
        const limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.value = -6;
        limiter.knee.value = 12;
        limiter.ratio.value = 4;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.15;
        this.masterGain.connect(limiter);
        limiter.connect(this.ctx.destination);
      } else {
        this.masterGain.connect(this.ctx.destination);
      }
    }

    if (this.ctx.state === 'closed') {
      return null;
    }

    if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      Promise.resolve(this.ctx.resume()).catch(() => {});
    }

    if (!this.ambienceStarted && this.ctx && this.masterGain) {
      this.startStadiumAmbience();
    }

    return this.ctx;
  }

  private hasUserActivationForNewContext(): boolean {
    if (this.ctx) return true;
    const nav = typeof navigator !== 'undefined'
      ? (navigator as Navigator & {
          userActivation?: { hasBeenActive: boolean; isActive?: boolean };
        })
      : undefined;
    if (nav?.userActivation && !nav.userActivation.hasBeenActive && !this.unlocked) {
      return false;
    }
    return true;
  }

  private getPlayableContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.hasUserActivationForNewContext()) return null;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return null;
    if (ctx.state === 'closed') return null;

    if (ctx.state === 'suspended') {
      const nav = typeof navigator !== 'undefined'
        ? (navigator as Navigator & { userActivation?: { isActive?: boolean } })
        : undefined;
      // Never pile up scheduled nodes when suspended outside an active user gesture
      if (nav?.userActivation && !nav.userActivation.isActive) {
        return null;
      }
    }

    return ctx;
  }

  private ensureNoiseBuffers(ctx: AudioContext): NoiseBuffers {
    if (this.noiseBuffers) return this.noiseBuffers;

    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * 4));

    const whiteBuffer = ctx.createBuffer(1, length, sampleRate);
    const whiteData = whiteBuffer.getChannelData(0);

    const pinkBuffer = ctx.createBuffer(1, length, sampleRate);
    const pinkData = pinkBuffer.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      whiteData[i] = white;

      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pinkData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.16;
      b6 = white * 0.115926;
    }

    this.noiseBuffers = { white: whiteBuffer, pink: pinkBuffer };
    return this.noiseBuffers;
  }

  private ensurePaTailBus(ctx: AudioContext, masterGain: GainNode): PaTailBus {
    if (this.paTailBus) return this.paTailBus;

    const input = ctx.createGain();
    input.gain.value = 1.0;
    input.connect(masterGain);

    if (typeof ctx.createDelay === 'function') {
      const tap1Delay = ctx.createDelay(0.5);
      tap1Delay.delayTime.value = 0.085;
      const tap1Filter = ctx.createBiquadFilter();
      tap1Filter.type = 'lowpass';
      tap1Filter.frequency.value = 1650;
      const tap1Gain = ctx.createGain();
      tap1Gain.gain.value = 0.24;

      const tap2Delay = ctx.createDelay(0.5);
      tap2Delay.delayTime.value = 0.18;
      const tap2Filter = ctx.createBiquadFilter();
      tap2Filter.type = 'lowpass';
      tap2Filter.frequency.value = 1250;
      const tap2Gain = ctx.createGain();
      tap2Gain.gain.value = 0.12;

      input.connect(tap1Delay);
      tap1Delay.connect(tap1Filter);
      tap1Filter.connect(tap1Gain);
      tap1Gain.connect(masterGain);

      input.connect(tap2Delay);
      tap2Delay.connect(tap2Filter);
      tap2Filter.connect(tap2Gain);
      tap2Gain.connect(masterGain);
    }

    this.paTailBus = { input };
    return this.paTailBus;
  }

  private applyCrowdTension(): void {
    if (!this.ctx || !this.crowdFilter || !this.crowdGain || !this.ambienceStarted) {
      return;
    }
    if (this.ctx.state === 'closed') return;

    const now = this.ctx.currentTime;
    if (!this.muted && now < this.crowdSwellUntil) {
      return;
    }

    if (this.muted) {
      this.crowdFilter.frequency.cancelScheduledValues(now);
      this.crowdGain.gain.cancelScheduledValues(now);
    }

    this.crowdFilter.frequency.setTargetAtTime(this.getTargetCrowdFreq(), now, 0.35);
    this.crowdGain.gain.setTargetAtTime(this.getTargetCrowdGain(), now, 0.35);
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx && this.ctx.state !== 'closed') {
      const now = this.ctx.currentTime;
      if (!mute && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        Promise.resolve(this.ctx.resume()).catch(() => {});
      }
      this.masterGain.gain.setTargetAtTime(mute ? 0 : MASTER_GAIN_LEVEL, now, 0.05);
      this.applyCrowdTension();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    this.unlocked = true;
    this.ensureContext();
  }

  private startStadiumAmbience(): void {
    if (!this.ctx || !this.masterGain || this.ambienceStarted) return;
    this.ambienceStarted = true;

    const { pink } = this.ensureNoiseBuffers(this.ctx);

    const noise = this.ctx.createBufferSource();
    noise.buffer = pink;
    noise.loop = true;

    // Scale shared 0.16-amplitude pink noise down to 0.06 ambience level
    const ambienceScale = this.ctx.createGain();
    ambienceScale.gain.value = 0.375;

    this.crowdFilter = this.ctx.createBiquadFilter();
    this.crowdFilter.type = 'bandpass';
    this.crowdFilter.frequency.value = this.getTargetCrowdFreq();
    this.crowdFilter.Q.value = 0.7;

    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = this.getTargetCrowdGain();

    noise.connect(ambienceScale);
    ambienceScale.connect(this.crowdFilter);
    this.crowdFilter.connect(this.crowdGain);
    this.crowdGain.connect(this.masterGain);
    noise.start();
  }

  public playJogTick(pitchScale = 1): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    if (now - this.lastTickTime < 0.025) return;
    this.lastTickTime = now;

    const safeScale = Number.isFinite(pitchScale)
      ? Math.max(0.25, Math.min(4, pitchScale))
      : 1;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920 * safeScale, now);
    osc.frequency.exponentialRampToValueAtTime(340 * safeScale, now + 0.018);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);

    osc.connect(gain);
    gain.connect(this.masterGain);
    this.attachCleanup(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.022);
  }

  public playCameraCut(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.setValueAtTime(1480, now + 0.03);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.masterGain);
    this.attachCleanup(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  public playLineCalibrate(isAttacker = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = isAttacker ? 740 : 580;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.11);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.masterGain);
    this.attachCleanup(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playRadioBeep(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1750, now);

    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.masterGain);
    this.attachCleanup(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playWhistle(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(2860, now);
    osc2.frequency.setValueAtTime(2975, now);

    // Pea-whistle trill modulation
    lfo.frequency.setValueAtTime(38, now);
    lfoGain.gain.setValueAtTime(95, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
    gain.gain.setValueAtTime(0.13, now + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);

    this.attachCleanup(osc1, [osc1, osc2, lfo, lfoGain, gain]);
    lfo.start(now);
    osc1.start(now);
    osc2.start(now);
    lfo.stop(now + 0.4);
    osc1.stop(now + 0.4);
    osc2.stop(now + 0.4);
  }

  public playVerdictReveal(isPositive: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    this.crowdSwellUntil = now + 3.2;

    // Swell stadium crowd dynamically!
    if (this.crowdGain && this.crowdFilter) {
      this.crowdFilter.frequency.cancelScheduledValues(now);
      this.crowdGain.gain.cancelScheduledValues(now);

      this.crowdFilter.frequency.setTargetAtTime(isPositive ? 820 : 520, now, 0.2);
      this.crowdGain.gain.setTargetAtTime(0.55, now, 0.12);
      this.crowdGain.gain.setTargetAtTime(this.getTargetCrowdGain(), now + 2.8, 0.8);
      this.crowdFilter.frequency.setTargetAtTime(this.getTargetCrowdFreq(), now + 3.0, 0.8);
    }

    // Broadcast decision chord sting
    const freqs = isPositive ? [440, 554.37, 659.25] : [220, 261.63, 311.13];
    freqs.forEach((f, idx) => {
      if (!this.masterGain) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isPositive ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);

      gain.gain.setValueAtTime(0.001, now + idx * 0.06);
      gain.gain.linearRampToValueAtTime(isPositive ? 0.09 : 0.055, now + idx * 0.06 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

      osc.connect(gain);
      gain.connect(this.masterGain);
      this.attachCleanup(osc, [osc, gain]);
      osc.start(now + idx * 0.06);
      osc.stop(now + 0.95);
    });
  }

  public playBallKick(intensity = 1.0): void {
    const level = this.normalizeIntensity(intensity);
    if (level <= 0.01) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const { white } = this.ensureNoiseBuffers(ctx);
    const now = ctx.currentTime;

    // Layer 1A: Crisp leather sub-thump (150Hz -> 42Hz over 90ms)
    const sineOsc = ctx.createOscillator();
    const sineGain = ctx.createGain();
    sineOsc.type = 'sine';
    sineOsc.frequency.setValueAtTime(150, now);
    sineOsc.frequency.exponentialRampToValueAtTime(42, now + 0.09);

    sineGain.gain.setValueAtTime(0.001, now);
    sineGain.gain.linearRampToValueAtTime(0.36 * level, now + 0.004);
    sineGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    sineOsc.connect(sineGain);
    sineGain.connect(this.masterGain);
    this.attachCleanup(sineOsc, [sineOsc, sineGain]);
    sineOsc.start(now);
    sineOsc.stop(now + 0.12);

    // Layer 1B: Triangle leather punch harmonic (150Hz -> 42Hz over 90ms)
    const triOsc = ctx.createOscillator();
    const triGain = ctx.createGain();
    triOsc.type = 'triangle';
    triOsc.frequency.setValueAtTime(150, now);
    triOsc.frequency.exponentialRampToValueAtTime(42, now + 0.09);

    triGain.gain.setValueAtTime(0.001, now);
    triGain.gain.linearRampToValueAtTime(0.14 * level, now + 0.003);
    triGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    triOsc.connect(triGain);
    triGain.connect(this.masterGain);
    this.attachCleanup(triOsc, [triOsc, triGain]);
    triOsc.start(now);
    triOsc.stop(now + 0.095);

    // Layer 2: Brief bandpass-filtered noise transient (900Hz, 25ms) for boot-on-ball pop
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = white;
    const offset = Math.random() * Math.max(0.01, white.duration - 0.1);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(900, now);
    bandpass.Q.setValueAtTime(1.8, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.34 * level, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

    noiseSource.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    this.attachCleanup(noiseSource, [noiseSource, bandpass, noiseGain]);
    noiseSource.start(now, offset);
    noiseSource.stop(now + 0.032);
  }

  public playTurfSlide(intensity = 1.0): void {
    const level = this.normalizeIntensity(intensity);
    if (level <= 0.01) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const { white } = this.ensureNoiseBuffers(ctx);
    const now = ctx.currentTime;

    // Layer 1: Bandpass-filtered grass whoosh sweeping 1400Hz -> 450Hz over 260ms
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = white;
    const offset = Math.random() * Math.max(0.01, white.duration - 0.4);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.3, now);
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(450, now + 0.26);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.26 * level, now + 0.035);
    noiseGain.gain.linearRampToValueAtTime(0.18 * level, now + 0.14);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    noiseSource.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    this.attachCleanup(noiseSource, [noiseSource, filter, noiseGain]);
    noiseSource.start(now, offset);
    noiseSource.stop(now + 0.295);

    // Layer 2: Soft low turf-impact thud (95Hz -> 38Hz)
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(95, now);
    thudOsc.frequency.exponentialRampToValueAtTime(38, now + 0.11);

    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.22 * level, now + 0.012);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    thudOsc.connect(thudGain);
    thudGain.connect(this.masterGain);
    this.attachCleanup(thudOsc, [thudOsc, thudGain]);
    thudOsc.start(now);
    thudOsc.stop(now + 0.15);
  }

  public playCrossbarClang(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const { white } = this.ensureNoiseBuffers(ctx);
    const now = ctx.currentTime;

    // Crisp initial ball-on-metal strike ping
    const pingNoise = ctx.createBufferSource();
    pingNoise.buffer = white;
    const offset = Math.random() * Math.max(0.01, white.duration - 0.1);
    const pingFilter = ctx.createBiquadFilter();
    pingFilter.type = 'bandpass';
    pingFilter.frequency.setValueAtTime(2200, now);
    pingFilter.Q.setValueAtTime(2.5, now);
    const pingGain = ctx.createGain();
    pingGain.gain.setValueAtTime(0.24, now);
    pingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);

    pingNoise.connect(pingFilter);
    pingFilter.connect(pingGain);
    pingGain.connect(this.masterGain);
    this.attachCleanup(pingNoise, [pingNoise, pingFilter, pingGain]);
    pingNoise.start(now, offset);
    pingNoise.stop(now + 0.026);

    // Brief FM modulator for authentic metallic impact splash
    const fmOsc = ctx.createOscillator();
    fmOsc.type = 'sine';
    fmOsc.frequency.setValueAtTime(512, now);

    const fmLowGain = ctx.createGain();
    fmLowGain.gain.setValueAtTime(260, now);
    fmLowGain.gain.exponentialRampToValueAtTime(1, now + 0.11);
    fmOsc.connect(fmLowGain);

    const fmMidGain = ctx.createGain();
    fmMidGain.gain.setValueAtTime(160, now);
    fmMidGain.gain.exponentialRampToValueAtTime(1, now + 0.085);
    fmOsc.connect(fmMidGain);

    const partials: Array<{ freq: number; peak: number; decay: number; fm?: GainNode }> = [
      { freq: 328, peak: 0.17, decay: 0.65, fm: fmLowGain },
      { freq: 785, peak: 0.14, decay: 0.58, fm: fmMidGain },
      { freq: 1240, peak: 0.10, decay: 0.45 },
      { freq: 1890, peak: 0.075, decay: 0.32 },
    ];

    for (const partial of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(partial.freq, now);

      if (partial.fm) {
        partial.fm.connect(osc.frequency);
      }

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(partial.peak, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + partial.decay);

      osc.connect(gain);
      gain.connect(this.masterGain);
      this.attachCleanup(osc, [osc, gain]);
      osc.start(now);
      osc.stop(now + partial.decay + 0.03);
    }

    this.attachCleanup(fmOsc, [fmOsc, fmLowGain, fmMidGain]);
    fmOsc.start(now);
    fmOsc.stop(now + 0.13);
  }

  public playCrowdGasp(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const { pink } = this.ensureNoiseBuffers(ctx);
    const now = ctx.currentTime;

    // Modulated bandpass pink noise swell (550Hz -> 1150Hz -> 480Hz over 0.45s)
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = pink;
    const offset = Math.random() * Math.max(0.01, pink.duration - 0.6);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.6, now);
    filter.frequency.setValueAtTime(550, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 0.16);
    filter.frequency.exponentialRampToValueAtTime(480, now + 0.45);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.14);
    gain.gain.linearRampToValueAtTime(0.21, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    noiseSource.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    this.attachCleanup(noiseSource, [noiseSource, filter, gain]);
    noiseSource.start(now, offset);
    noiseSource.stop(now + 0.48);

    // Briefly boost ambient crowdGain without overriding an active verdict roar
    if (this.crowdGain && this.crowdFilter && now >= this.crowdSwellUntil - 0.1) {
      this.crowdSwellUntil = now + 0.65;
      this.crowdFilter.frequency.cancelScheduledValues(now);
      this.crowdGain.gain.cancelScheduledValues(now);

      this.crowdFilter.frequency.setTargetAtTime(720, now, 0.08);
      this.crowdGain.gain.setTargetAtTime(0.32, now, 0.06);
      this.crowdGain.gain.setTargetAtTime(this.getTargetCrowdGain(), now + 0.34, 0.2);
      this.crowdFilter.frequency.setTargetAtTime(this.getTargetCrowdFreq(), now + 0.34, 0.22);
    }
  }

  public playPaChime(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const paBus = this.ensurePaTailBus(ctx, this.masterGain);
    const notes = [392.0, 493.88, 587.33]; // G4 -> B4 -> D5

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.17;

      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'sine';
      bodyOsc.frequency.setValueAtTime(freq, start);

      bodyGain.gain.setValueAtTime(0.001, start);
      bodyGain.gain.linearRampToValueAtTime(0.11, start + 0.012);
      bodyGain.gain.exponentialRampToValueAtTime(0.0008, start + 0.88);

      bodyOsc.connect(bodyGain);
      bodyGain.connect(paBus.input);
      this.attachCleanup(bodyOsc, [bodyOsc, bodyGain]);
      bodyOsc.start(start);
      bodyOsc.stop(start + 0.92);

      const partialOsc = ctx.createOscillator();
      const partialGain = ctx.createGain();
      partialOsc.type = 'triangle';
      partialOsc.frequency.setValueAtTime(freq * 2, start);

      partialGain.gain.setValueAtTime(0.001, start);
      partialGain.gain.linearRampToValueAtTime(0.028, start + 0.008);
      partialGain.gain.exponentialRampToValueAtTime(0.0008, start + 0.42);

      partialOsc.connect(partialGain);
      partialGain.connect(paBus.input);
      this.attachCleanup(partialOsc, [partialOsc, partialGain]);
      partialOsc.start(start);
      partialOsc.stop(start + 0.45);
    });
  }

  public playRadioSquelch(open = true): void {
    const ctx = this.getPlayableContext();
    if (!ctx || !this.masterGain) return;

    const { white } = this.ensureNoiseBuffers(ctx);
    const now = ctx.currentTime;

    // VHF PTT key-up / release squelch burst (~75ms total)
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = white;
    const offset = Math.random() * Math.max(0.01, white.duration - 0.15);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.Q.setValueAtTime(1.5, now);

    const noiseGain = ctx.createGain();

    if (open) {
      // Crisp PTT key-up mechanical/electronic click
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(2150, now);
      clickOsc.frequency.exponentialRampToValueAtTime(740, now + 0.012);

      clickGain.gain.setValueAtTime(0.001, now);
      clickGain.gain.linearRampToValueAtTime(0.11, now + 0.002);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);

      clickOsc.connect(clickGain);
      clickGain.connect(this.masterGain);
      this.attachCleanup(clickOsc, [clickOsc, clickGain]);
      clickOsc.start(now);
      clickOsc.stop(now + 0.018);

      // Short bandpass-filtered white-noise burst + ~75ms squelch drop tail
      bandpass.frequency.setValueAtTime(1750, now + 0.004);
      bandpass.frequency.setValueAtTime(1750, now + 0.032);
      bandpass.frequency.exponentialRampToValueAtTime(720, now + 0.076);

      noiseGain.gain.setValueAtTime(0.001, now + 0.004);
      noiseGain.gain.linearRampToValueAtTime(0.13, now + 0.012);
      noiseGain.gain.setValueAtTime(0.095, now + 0.036);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.076);

      noiseSource.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      this.attachCleanup(noiseSource, [noiseSource, bandpass, noiseGain]);
      noiseSource.start(now + 0.004, offset);
      noiseSource.stop(now + 0.08);
    } else {
      // PTT release squelch tail (~75ms) + soft de-key click
      bandpass.frequency.setValueAtTime(1880, now);
      bandpass.frequency.setValueAtTime(1880, now + 0.024);
      bandpass.frequency.exponentialRampToValueAtTime(620, now + 0.075);

      noiseGain.gain.setValueAtTime(0.001, now);
      noiseGain.gain.linearRampToValueAtTime(0.14, now + 0.008);
      noiseGain.gain.setValueAtTime(0.10, now + 0.028);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      noiseSource.connect(bandpass);
      bandpass.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      this.attachCleanup(noiseSource, [noiseSource, bandpass, noiseGain]);
      noiseSource.start(now, offset);
      noiseSource.stop(now + 0.079);

      const releaseOsc = ctx.createOscillator();
      const releaseGain = ctx.createGain();
      releaseOsc.type = 'triangle';
      releaseOsc.frequency.setValueAtTime(1120, now + 0.056);
      releaseOsc.frequency.exponentialRampToValueAtTime(360, now + 0.072);

      releaseGain.gain.setValueAtTime(0.001, now + 0.056);
      releaseGain.gain.linearRampToValueAtTime(0.08, now + 0.059);
      releaseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      releaseOsc.connect(releaseGain);
      releaseGain.connect(this.masterGain);
      this.attachCleanup(releaseOsc, [releaseOsc, releaseGain]);
      releaseOsc.start(now + 0.056);
      releaseOsc.stop(now + 0.078);
    }
  }

  public playNetRipple(intensity = 1.0): void {
    const level = this.normalizeIntensity(intensity);
    if (level <= 0.01) return;

    const ctx = this.getPlayableContext();
    if (!ctx || !this.masterGain) return;

    const { white } = this.ensureNoiseBuffers(ctx);
    const now = ctx.currentTime;

    // Layer 1A: Damped low-mid nylon snap (195Hz -> 78Hz)
    const snapOsc = ctx.createOscillator();
    const snapFilter = ctx.createBiquadFilter();
    const snapGain = ctx.createGain();

    snapOsc.type = 'triangle';
    snapOsc.frequency.setValueAtTime(195, now);
    snapOsc.frequency.exponentialRampToValueAtTime(78, now + 0.085);

    snapFilter.type = 'lowpass';
    snapFilter.frequency.setValueAtTime(520, now);
    snapFilter.Q.setValueAtTime(1.2, now);

    snapGain.gain.setValueAtTime(0.001, now);
    snapGain.gain.linearRampToValueAtTime(0.24 * level, now + 0.005);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);

    snapOsc.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(this.masterGain);
    this.attachCleanup(snapOsc, [snapOsc, snapFilter, snapGain]);
    snapOsc.start(now);
    snapOsc.stop(now + 0.125);

    // Layer 1B: Taut nylon cord overtone snap (340Hz -> 150Hz)
    const cordOsc = ctx.createOscillator();
    const cordGain = ctx.createGain();
    cordOsc.type = 'triangle';
    cordOsc.frequency.setValueAtTime(340, now);
    cordOsc.frequency.exponentialRampToValueAtTime(150, now + 0.055);

    cordGain.gain.setValueAtTime(0.001, now);
    cordGain.gain.linearRampToValueAtTime(0.11 * level, now + 0.004);
    cordGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);

    cordOsc.connect(cordGain);
    cordGain.connect(this.masterGain);
    this.attachCleanup(cordOsc, [cordOsc, cordGain]);
    cordOsc.start(now);
    cordOsc.stop(now + 0.075);

    // Layer 2A: Crisp initial mesh snap noise transient (2400Hz -> 1250Hz)
    const impactNoise = ctx.createBufferSource();
    impactNoise.buffer = white;
    const impactOffset = Math.random() * Math.max(0.01, white.duration - 0.35);

    const impactFilter = ctx.createBiquadFilter();
    impactFilter.type = 'bandpass';
    impactFilter.Q.setValueAtTime(1.2, now);
    impactFilter.frequency.setValueAtTime(2400, now);
    impactFilter.frequency.exponentialRampToValueAtTime(1250, now + 0.09);

    const impactGain = ctx.createGain();
    impactGain.gain.setValueAtTime(0.001, now);
    impactGain.gain.linearRampToValueAtTime(0.24 * level, now + 0.003);
    impactGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    impactNoise.connect(impactFilter);
    impactFilter.connect(impactGain);
    impactGain.connect(this.masterGain);
    this.attachCleanup(impactNoise, [impactNoise, impactFilter, impactGain]);
    impactNoise.start(now, impactOffset);
    impactNoise.stop(now + 0.105);

    // Layer 2B: Trailing mesh rustle & secondary nylon rebound ripple
    const rustleNoise = ctx.createBufferSource();
    rustleNoise.buffer = white;
    const rustleOffset = Math.random() * Math.max(0.01, white.duration - 0.35);

    const rustleHighpass = ctx.createBiquadFilter();
    rustleHighpass.type = 'highpass';
    rustleHighpass.frequency.setValueAtTime(1100, now);

    const rustleBandpass = ctx.createBiquadFilter();
    rustleBandpass.type = 'bandpass';
    rustleBandpass.Q.setValueAtTime(0.9, now);
    rustleBandpass.frequency.setValueAtTime(1650, now);
    rustleBandpass.frequency.exponentialRampToValueAtTime(750, now + 0.24);

    const rustleGain = ctx.createGain();
    rustleGain.gain.setValueAtTime(0.001, now);
    rustleGain.gain.linearRampToValueAtTime(0.14 * level, now + 0.018);
    rustleGain.gain.linearRampToValueAtTime(0.05 * level, now + 0.055);
    rustleGain.gain.linearRampToValueAtTime(0.09 * level, now + 0.092);
    rustleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    rustleNoise.connect(rustleHighpass);
    rustleHighpass.connect(rustleBandpass);
    rustleBandpass.connect(rustleGain);
    rustleGain.connect(this.masterGain);
    this.attachCleanup(rustleNoise, [
      rustleNoise,
      rustleHighpass,
      rustleBandpass,
      rustleGain,
    ]);
    rustleNoise.start(now, rustleOffset);
    rustleNoise.stop(now + 0.265);
  }

  public playCrowdChantSwell(durationSec = 1.6): void {
    if (Number.isFinite(durationSec) && durationSec <= 0.05) return;
    const safeDuration = Number.isFinite(durationSec)
      ? Math.max(0.4, Math.min(8.0, durationSec))
      : 1.6;

    const ctx = this.getPlayableContext();
    if (!ctx || !this.masterGain) return;

    const { pink } = this.ensureNoiseBuffers(ctx);
    const now = ctx.currentTime;
    const offset = Math.random() * Math.max(0.01, pink.duration - 0.1);

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = pink;
    noiseSource.loop = true;

    // Dual tuned vocal-formant bandpass filters on pink noise for terrace chant timbre
    const formant1 = ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.Q.setValueAtTime(2.6, now);
    formant1.frequency.setValueAtTime(420, now);
    formant1.frequency.linearRampToValueAtTime(560, now + safeDuration * 0.45);
    formant1.frequency.linearRampToValueAtTime(440, now + safeDuration);

    const formant1Gain = ctx.createGain();
    formant1Gain.gain.setValueAtTime(0.65, now);

    const formant2 = ctx.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.Q.setValueAtTime(3.0, now);
    formant2.frequency.setValueAtTime(1080, now);
    formant2.frequency.linearRampToValueAtTime(1360, now + safeDuration * 0.45);
    formant2.frequency.linearRampToValueAtTime(980, now + safeDuration);

    const formant2Gain = ctx.createGain();
    formant2Gain.gain.setValueAtTime(0.45, now);

    // Rhythmic stadium chant cadence modulation (keeps gain strictly positive)
    const rhythmGain = ctx.createGain();
    rhythmGain.gain.setValueAtTime(0.78, now);

    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(2.1, now);
    lfoDepth.gain.setValueAtTime(0.22, now);
    lfo.connect(lfoDepth);
    lfoDepth.connect(rhythmGain.gain);

    const envelopeGain = ctx.createGain();
    const attackEnd = now + Math.min(0.22, safeDuration * 0.22);
    const sustainEnd = now + Math.max(safeDuration * 0.65, safeDuration - 0.35);
    envelopeGain.gain.setValueAtTime(0.001, now);
    envelopeGain.gain.linearRampToValueAtTime(0.26, attackEnd);
    envelopeGain.gain.linearRampToValueAtTime(0.23, sustainEnd);
    envelopeGain.gain.exponentialRampToValueAtTime(0.001, now + safeDuration);

    noiseSource.connect(formant1);
    formant1.connect(formant1Gain);
    formant1Gain.connect(rhythmGain);

    noiseSource.connect(formant2);
    formant2.connect(formant2Gain);
    formant2Gain.connect(rhythmGain);

    rhythmGain.connect(envelopeGain);
    envelopeGain.connect(this.masterGain);

    const stopTime = now + safeDuration + 0.04;
    this.attachCleanup(lfo, [lfo, lfoDepth]);
    this.attachCleanup(noiseSource, [
      noiseSource,
      formant1,
      formant1Gain,
      formant2,
      formant2Gain,
      rhythmGain,
      envelopeGain,
    ]);

    lfo.start(now);
    noiseSource.start(now, offset);
    lfo.stop(stopTime);
    noiseSource.stop(stopTime);

    // Subtle ambient crowd lift without clobbering active verdict or goal roars
    if (this.crowdGain && this.crowdFilter && now >= this.crowdSwellUntil - 0.1) {
      this.crowdSwellUntil = now + safeDuration + 0.35;
      this.crowdFilter.frequency.cancelScheduledValues(now);
      this.crowdGain.gain.cancelScheduledValues(now);

      const liftFreq = Math.max(this.getTargetCrowdFreq(), 560);
      const liftGain = Math.max(this.getTargetCrowdGain(), 0.25);

      this.crowdFilter.frequency.setTargetAtTime(liftFreq, now, 0.22);
      this.crowdGain.gain.setTargetAtTime(liftGain, now, 0.2);
      this.crowdGain.gain.setTargetAtTime(
        this.getTargetCrowdGain(),
        now + safeDuration * 0.72,
        0.45
      );
      this.crowdFilter.frequency.setTargetAtTime(
        this.getTargetCrowdFreq(),
        now + safeDuration * 0.72,
        0.45
      );
    }
  }

  public playGoalCheer(): void {
    const ctx = this.getPlayableContext();
    if (!ctx || !this.masterGain) return;

    const { pink } = this.ensureNoiseBuffers(ctx);
    const now = ctx.currentTime;
    const paBus = this.ensurePaTailBus(ctx, this.masterGain);

    // Sustained stadium crowd excitement swell
    this.crowdSwellUntil = now + 3.6;
    if (this.crowdGain && this.crowdFilter) {
      this.crowdFilter.frequency.cancelScheduledValues(now);
      this.crowdGain.gain.cancelScheduledValues(now);

      this.crowdFilter.frequency.setTargetAtTime(920, now, 0.16);
      this.crowdGain.gain.setTargetAtTime(0.62, now, 0.1);
      this.crowdGain.gain.setTargetAtTime(this.getTargetCrowdGain(), now + 3.0, 0.85);
      this.crowdFilter.frequency.setTargetAtTime(this.getTargetCrowdFreq(), now + 3.1, 0.85);
    }

    // Layer 1: Triumphant stadium goal roar (low chest roar + high crowd excitement shimmer)
    const roarSource = ctx.createBufferSource();
    roarSource.buffer = pink;
    roarSource.loop = true;
    const roarOffset = Math.random() * Math.max(0.01, pink.duration - 0.1);

    const lowRoarFilter = ctx.createBiquadFilter();
    lowRoarFilter.type = 'bandpass';
    lowRoarFilter.Q.setValueAtTime(0.85, now);
    lowRoarFilter.frequency.setValueAtTime(460, now);
    lowRoarFilter.frequency.linearRampToValueAtTime(780, now + 0.32);
    lowRoarFilter.frequency.linearRampToValueAtTime(560, now + 2.4);

    const lowRoarGain = ctx.createGain();
    lowRoarGain.gain.setValueAtTime(0.001, now);
    lowRoarGain.gain.linearRampToValueAtTime(0.30, now + 0.07);
    lowRoarGain.gain.linearRampToValueAtTime(0.25, now + 0.75);
    lowRoarGain.gain.exponentialRampToValueAtTime(0.001, now + 2.45);

    const highCheerFilter = ctx.createBiquadFilter();
    highCheerFilter.type = 'bandpass';
    highCheerFilter.Q.setValueAtTime(1.0, now);
    highCheerFilter.frequency.setValueAtTime(1350, now);
    highCheerFilter.frequency.linearRampToValueAtTime(1950, now + 0.35);
    highCheerFilter.frequency.linearRampToValueAtTime(1250, now + 2.55);

    const highCheerGain = ctx.createGain();
    highCheerGain.gain.setValueAtTime(0.001, now);
    highCheerGain.gain.linearRampToValueAtTime(0.22, now + 0.09);
    highCheerGain.gain.linearRampToValueAtTime(0.18, now + 0.85);
    highCheerGain.gain.exponentialRampToValueAtTime(0.001, now + 2.6);

    roarSource.connect(lowRoarFilter);
    lowRoarFilter.connect(lowRoarGain);
    lowRoarGain.connect(this.masterGain);

    roarSource.connect(highCheerFilter);
    highCheerFilter.connect(highCheerGain);
    highCheerGain.connect(this.masterGain);

    this.attachCleanup(roarSource, [
      roarSource,
      lowRoarFilter,
      lowRoarGain,
      highCheerFilter,
      highCheerGain,
    ]);
    roarSource.start(now, roarOffset);
    roarSource.stop(now + 2.65);

    // Layer 2: Warm brass / stadium horn fifth chord (G3 + D4 + G4)
    const hornNotes: Array<{ freq: number; peak: number; delay: number }> = [
      { freq: 196.0, peak: 0.068, delay: 0.0 },    // G3
      { freq: 293.66, peak: 0.056, delay: 0.015 }, // D4
      { freq: 392.0, peak: 0.052, delay: 0.028 },  // G4
    ];

    const hornFilter = ctx.createBiquadFilter();
    hornFilter.type = 'lowpass';
    hornFilter.Q.setValueAtTime(1.4, now);
    hornFilter.frequency.setValueAtTime(640, now);
    hornFilter.frequency.linearRampToValueAtTime(1750, now + 0.14);
    hornFilter.frequency.linearRampToValueAtTime(1050, now + 1.35);
    hornFilter.connect(paBus.input);

    hornNotes.forEach((note, idx) => {
      const start = now + note.delay;
      const stop = now + 1.42 + idx * 0.01;

      const sawOsc = ctx.createOscillator();
      sawOsc.type = 'sawtooth';
      sawOsc.frequency.setValueAtTime(note.freq * 0.985, start);
      sawOsc.frequency.linearRampToValueAtTime(note.freq, start + 0.055);

      const bodyOsc = ctx.createOscillator();
      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(note.freq, start);

      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.001, start);
      voiceGain.gain.linearRampToValueAtTime(note.peak, start + 0.07);
      voiceGain.gain.linearRampToValueAtTime(note.peak * 0.82, start + 0.65);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, stop - 0.04);

      sawOsc.connect(voiceGain);
      bodyOsc.connect(voiceGain);
      voiceGain.connect(hornFilter);

      const nodesToClean: AudioNode[] = [sawOsc, voiceGain];
      if (idx === hornNotes.length - 1) {
        nodesToClean.push(hornFilter);
      }
      this.attachCleanup(sawOsc, nodesToClean);
      this.attachCleanup(bodyOsc, [bodyOsc]);

      sawOsc.start(start);
      bodyOsc.start(start);
      sawOsc.stop(stop);
      bodyOsc.stop(stop - 0.01);
    });
  }

  public setCheckTension(active: boolean, elapsedSec = 0): void {
    this.tensionActive = active;
    this.tensionElapsedSec = Number.isFinite(elapsedSec)
      ? Math.max(0, Math.min(TENSION_MAX_SEC, elapsedSec))
      : 0;
    this.applyCrowdTension();
  }

  public playTimelineEventSound(sound?: TimelineEvent['sound'], intensity = 1.0): void {
    if (!sound || this.muted) return;
    if (typeof window === 'undefined') return;

    // Avoid triggering browser autoplay blocks during initial un-unlocked playback
    if (!this.hasUserActivationForNewContext()) {
      return;
    }

    const nowMs = this.getNowMs();
    const lastMs = this.lastTimelineSoundAt[sound];
    if (lastMs !== undefined && nowMs - lastMs < TIMELINE_COOLDOWN_MS) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    // Never pile up scheduled sounds while AudioContext is suspended or closed
    if (ctx.state === 'suspended' || ctx.state === 'closed') {
      return;
    }

    this.lastTimelineSoundAt[sound] = nowMs;

    switch (sound) {
      case 'kick':
        this.playBallKick(intensity);
        break;
      case 'slide':
        this.playTurfSlide(intensity);
        break;
      case 'clang':
        this.playCrossbarClang();
        break;
      case 'whistle':
        this.playWhistle();
        break;
      case 'chime':
        this.playPaChime();
        break;
      case 'gasp':
        this.playCrowdGasp();
        break;
      case 'net':
        this.playNetRipple(intensity);
        break;
      case 'cheer':
        this.playGoalCheer();
        break;
      case 'squelch':
        this.playRadioSquelch(true);
        break;
      default: {
        const _exhaustive: never = sound;
        void _exhaustive;
        break;
      }
    }
  }
}

export const soundEngine = new VarSoundEngine();
