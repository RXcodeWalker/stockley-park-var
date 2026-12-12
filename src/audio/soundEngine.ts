// Procedural Web Audio API sound engine for the VAR Control Room (VOR)
// Zero external asset dependencies; synthesizes stadium atmosphere, match impacts,
// whistle, EVS jog-shuttle ticks, broadcast camera tally beeps, radio comms PTT squelch,
// stadium PA chime, tension ambience modulation, and crowd roar / gasp reactions.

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

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.ambienceStarted && this.ctx && this.masterGain) {
      this.startStadiumAmbience();
    }

    return this.ctx;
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
      if (!mute && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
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
    if (!this.ctx) {
      const nav = typeof navigator !== 'undefined'
        ? (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } })
        : undefined;
      if (nav?.userActivation && !nav.userActivation.hasBeenActive && !this.unlocked) {
        return;
      }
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
      default: {
        const _exhaustive: never = sound;
        void _exhaustive;
        break;
      }
    }
  }
}

export const soundEngine = new VarSoundEngine();
