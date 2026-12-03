import type { AllowedSoundEffect, ScenePlanSoundCue } from "./scenePlan";

export interface ScheduledSfxCue {
  id: string;
  type: AllowedSoundEffect;
  time: number;
  intensity: "soft" | "medium" | "strong";
}

function intensityGain(intensity: "soft" | "medium" | "strong"): number {
  if (intensity === "soft") return 0.22;
  if (intensity === "strong") return 0.52;
  return 0.36;
}

/**
 * Generates deterministic pseudo-random white noise buffer inside any BaseAudioContext
 * so WebAudio synthesis needs zero external sound files and renders identically offline.
 */
function createSeededNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec: number,
  seedInput: number
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let state = (Math.floor(seedInput) || 1337) >>> 0;
  for (let i = 0; i < length; i++) {
    state = (state * 1664525 + 1013904223) >>> 0;
    data[i] = (state / 0xffffffff) * 2 - 1;
  }
  return buffer;
}

export function scheduleSynthesizedSfx(
  ctx: BaseAudioContext,
  destination: AudioNode,
  cue: ScheduledSfxCue,
  atTime: number
): void {
  const start = Math.max(ctx.currentTime, atTime);
  const gBase = intensityGain(cue.intensity);

  switch (cue.type) {
    case "whoosh": {
      const dur = 0.38;
      const noise = ctx.createBufferSource();
      noise.buffer = createSeededNoiseBuffer(ctx, dur, Math.round(cue.time * 100) + 11);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.setValueAtTime(1.6, start);
      filter.frequency.setValueAtTime(240, start);
      filter.frequency.exponentialRampToValueAtTime(1900, start + dur * 0.45);
      filter.frequency.exponentialRampToValueAtTime(320, start + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(gBase * 0.75, start + dur * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(destination);
      noise.start(start);
      noise.stop(start + dur);
      break;
    }

    case "pop": {
      const dur = 0.12;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(340, start);
      osc.frequency.exponentialRampToValueAtTime(780, start + 0.045);
      osc.frequency.exponentialRampToValueAtTime(220, start + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(gBase * 0.8, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(gain);
      gain.connect(destination);
      osc.start(start);
      osc.stop(start + dur);
      break;
    }

    case "chime": {
      const dur = 0.65;
      const freqs = [587.33, 880]; // Clean D5 + A5 harmonic fifth
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(f, start + idx * 0.04);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, start + idx * 0.04);
        gain.gain.linearRampToValueAtTime(gBase * (idx === 0 ? 0.55 : 0.32), start + idx * 0.04 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(gain);
        gain.connect(destination);
        osc.start(start + idx * 0.04);
        osc.stop(start + dur + 0.02);
      });
      break;
    }

    case "click": {
      const dur = 0.055;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1450, start);
      osc.frequency.exponentialRampToValueAtTime(420, start + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gBase * 0.65, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(gain);
      gain.connect(destination);
      osc.start(start);
      osc.stop(start + dur);
      break;
    }

    case "rise": {
      const dur = 0.55;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(220, start);
      osc.frequency.exponentialRampToValueAtTime(660, start + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(gBase * 0.45, start + dur * 0.8);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(gain);
      gain.connect(destination);
      osc.start(start);
      osc.stop(start + dur);
      break;
    }

    case "thud": {
      const dur = 0.24;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(145, start);
      osc.frequency.exponentialRampToValueAtTime(46, start + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(gBase * 0.9, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(gain);
      gain.connect(destination);
      osc.start(start);
      osc.stop(start + dur);
      break;
    }

    case "sparkle": {
      const dur = 0.45;
      [987.77, 1318.51, 1760].forEach((f, idx) => {
        const tOffset = start + idx * 0.05;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, tOffset);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, tOffset);
        gain.gain.linearRampToValueAtTime(gBase * 0.34, tOffset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, tOffset + dur * 0.65);

        osc.connect(gain);
        gain.connect(destination);
        osc.start(tOffset);
        osc.stop(tOffset + dur);
      });
      break;
    }

    case "subtle_tick":
    default: {
      const dur = 0.035;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1100, start);
      osc.frequency.exponentialRampToValueAtTime(640, start + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gBase * 0.35, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(gain);
      gain.connect(destination);
      osc.start(start);
      osc.stop(start + dur);
      break;
    }
  }
}

export async function decodeVoiceBlob(
  blob: Blob
): Promise<AudioBuffer | null> {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;

  const ctx = new Ctor();
  try {
    const ab = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(ab);
    return decoded;
  } catch {
    return null;
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Offline WebAudio mix render for final video export:
 * mixes decoded user voice recording (if attached) + deterministic WebAudio SFX cues
 * through a master volume gain node into a 48kHz stereo AudioBuffer.
 */
export async function renderOfflineMixAudioBuffer(opts: {
  durationSeconds: number;
  soundCues: ScenePlanSoundCue[];
  soundEffectsEnabled: boolean;
  voiceBlob?: Blob | null;
  masterVolume?: number;
  sampleRate?: number;
}): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === "undefined") return null;
  const sampleRate = opts.sampleRate || 48000;
  const duration = Math.max(0.5, opts.durationSeconds);
  const frameCount = Math.ceil(duration * sampleRate);

  const hasVoice = Boolean(opts.voiceBlob);
  const hasSfx = opts.soundEffectsEnabled && opts.soundCues.length > 0;
  if (!hasVoice && !hasSfx) {
    // Still render silent stereo track if an audio stream mux is desired
    const ctx = new OfflineAudioContext(2, frameCount, sampleRate);
    return ctx.startRendering();
  }

  let decodedVoice: AudioBuffer | null = null;
  if (opts.voiceBlob) {
    decodedVoice = await decodeVoiceBlob(opts.voiceBlob);
  }

  const offline = new OfflineAudioContext(2, frameCount, sampleRate);
  const masterGain = offline.createGain();
  masterGain.gain.setValueAtTime(
    typeof opts.masterVolume === "number" ? opts.masterVolume : 0.9,
    0
  );
  masterGain.connect(offline.destination);

  if (decodedVoice) {
    const voiceSource = offline.createBufferSource();
    voiceSource.buffer = decodedVoice;
    const voiceGain = offline.createGain();
    voiceGain.gain.setValueAtTime(1.0, 0);
    voiceSource.connect(voiceGain);
    voiceGain.connect(masterGain);
    voiceSource.start(0);
  }

  if (hasSfx) {
    for (const cue of opts.soundCues) {
      if (cue.time >= 0 && cue.time < duration) {
        scheduleSynthesizedSfx(offline, masterGain, cue, cue.time);
      }
    }
  }

  return offline.startRendering();
}

/**
 * Real-time WebAudio controller for ScenePlanPlayer interactive preview.
 */
export class LiveAudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private voiceBuffer: AudioBuffer | null = null;
  private voiceSource: AudioBufferSourceNode | null = null;
  private triggeredCueIds = new Set<string>();
  private lastTickTime = 0;
  private volume = 0.85;
  private muted = false;

  async loadVoiceBlob(blob: Blob | null): Promise<void> {
    if (!blob) {
      this.voiceBuffer = null;
      return;
    }
    this.voiceBuffer = await decodeVoiceBlob(blob);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.masterGain = this.ctx.createGain();
      this.applyGain();
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private applyGain() {
    if (!this.masterGain || !this.ctx) return;
    const val = this.muted ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(val, this.ctx.currentTime, 0.02);
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.applyGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGain();
  }

  startFrom(offsetSec: number): void {
    this.stopVoice();
    this.triggeredCueIds.clear();
    this.lastTickTime = offsetSec;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (this.voiceBuffer && offsetSec < this.voiceBuffer.duration) {
      const src = ctx.createBufferSource();
      src.buffer = this.voiceBuffer;
      src.connect(this.masterGain);
      src.start(0, Math.max(0, offsetSec));
      this.voiceSource = src;
    }
  }

  tick(
    currentTimeSec: number,
    soundCues: ScenePlanSoundCue[],
    soundEffectsEnabled: boolean
  ): void {
    if (!soundEffectsEnabled || this.muted) {
      this.lastTickTime = currentTimeSec;
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (currentTimeSec < this.lastTickTime - 0.15) {
      // Looped back to start
      this.triggeredCueIds.clear();
    }

    for (const cue of soundCues) {
      if (this.triggeredCueIds.has(cue.id)) continue;
      if (
        cue.time <= currentTimeSec + 0.03 &&
        cue.time >= Math.max(0, currentTimeSec - 0.25)
      ) {
        this.triggeredCueIds.add(cue.id);
        scheduleSynthesizedSfx(ctx, this.masterGain, cue, ctx.currentTime);
      }
    }
    this.lastTickTime = currentTimeSec;
  }

  stopVoice(): void {
    if (this.voiceSource) {
      try {
        this.voiceSource.stop();
      } catch {
        // Already stopped
      }
      this.voiceSource.disconnect();
      this.voiceSource = null;
    }
  }

  pause(): void {
    this.stopVoice();
  }

  dispose(): void {
    this.stopVoice();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
