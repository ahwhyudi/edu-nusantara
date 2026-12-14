import type { AudioSlot } from '../shared/types';
import { sanitizeMediaUrl } from './urlSafety';

class AdaptiveAudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private loopTimer: number | null = null;
  private fadeFrame: number | null = null;
  private currentTrack: AudioSlot | null = null;
  private currentUrl: string | null = null;
  private externalAudio: HTMLAudioElement | null = null;
  private musicVolume = 0.25;
  private sfxVolume = 0.65;
  private musicEnabled = true;
  private sfxEnabled = true;
  private ducked = false;
  private pendingGestureUnlock: (() => void) | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? this.getEffectiveMusicVolume() : 0;
      this.sfxGain.gain.value = this.sfxEnabled ? this.sfxVolume : 0;
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getEffectiveMusicVolume(): number {
    if (!this.musicEnabled) return 0;
    const base = Math.max(0, Math.min(1, this.musicVolume));
    return this.ducked ? Math.max(0.02, base * 0.25) : base;
  }

  private rampExternalVolume(target: number, durationMs = 280): void {
    const audio = this.externalAudio;
    if (!audio) return;
    if (this.fadeFrame !== null) {
      cancelAnimationFrame(this.fadeFrame);
      this.fadeFrame = null;
    }
    const startVol = audio.volume;
    const clampedTarget = Math.max(0, Math.min(1, target));
    if (Math.abs(startVol - clampedTarget) < 0.01) {
      audio.volume = clampedTarget;
      return;
    }
    const startTime = performance.now();
    const tick = (now: number) => {
      if (!this.externalAudio || this.externalAudio !== audio) return;
      const progress = Math.min(1, (now - startTime) / durationMs);
      audio.volume = startVol + (clampedTarget - startVol) * progress;
      if (progress < 1) {
        this.fadeFrame = requestAnimationFrame(tick);
      } else {
        this.fadeFrame = null;
      }
    };
    this.fadeFrame = requestAnimationFrame(tick);
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.updateGainTargets();
    if (!enabled) {
      this.stopMusic();
    }
  }

  setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(enabled ? this.sfxVolume : 0, this.ctx.currentTime, 0.05);
    }
  }

  setVolumes(musicVol: number, sfxVol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, musicVol));
    this.sfxVolume = Math.max(0, Math.min(1, sfxVol));
    this.updateGainTargets();
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, this.ctx.currentTime, 0.05);
    }
  }

  duckForSpeech(isSpeaking: boolean): void {
    this.ducked = isSpeaking;
    this.updateGainTargets();
  }

  resumeIfNeeded(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.pendingGestureUnlock) {
      const retry = this.pendingGestureUnlock;
      this.pendingGestureUnlock = null;
      retry();
    }
  }

  private updateGainTargets(): void {
    const target = this.getEffectiveMusicVolume();
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.22);
    }
    if (this.externalAudio) {
      this.rampExternalVolume(target, 280);
    }
  }

  stopMusic(): void {
    this.pendingGestureUnlock = null;
    if (this.fadeFrame !== null) {
      cancelAnimationFrame(this.fadeFrame);
      this.fadeFrame = null;
    }
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.externalAudio) {
      this.externalAudio.pause();
      this.externalAudio.src = '';
      this.externalAudio = null;
    }
    this.currentTrack = null;
    this.currentUrl = null;
  }

  playBackgroundTrack(slot: AudioSlot, customUrl?: string): void {
    if (!this.musicEnabled) return;
    const safeUrl = sanitizeMediaUrl(customUrl) ?? null;

    if (this.currentTrack === slot && this.currentUrl === safeUrl) {
      this.updateGainTargets();
      return;
    }

    this.stopMusic();
    this.currentTrack = slot;
    this.currentUrl = safeUrl;

    if (safeUrl) {
      try {
        const audio = new Audio(safeUrl);
        audio.crossOrigin = 'anonymous';
        audio.loop = true;
        audio.volume = 0;
        this.externalAudio = audio;

        const attemptPlay = () => {
          if (!this.musicEnabled || this.externalAudio !== audio) return;
          audio
            .play()
            .then(() => {
              this.rampExternalVolume(this.getEffectiveMusicVolume(), 380);
            })
            .catch(() => {
              // Autoplay blocked prior to gesture: queue retry + play gentle synth until unlocked
              this.pendingGestureUnlock = () => {
                if (this.externalAudio === audio && this.musicEnabled) {
                  if (this.loopTimer !== null) {
                    window.clearInterval(this.loopTimer);
                    this.loopTimer = null;
                  }
                  audio
                    .play()
                    .then(() => this.rampExternalVolume(this.getEffectiveMusicVolume(), 350))
                    .catch(() => {});
                }
              };
            });
        };

        attemptPlay();
        return;
      } catch {
        this.externalAudio = null;
        this.currentUrl = null;
      }
    }

    this.startSynthLoop(slot);
  }

  private startSynthLoop(slot: AudioSlot): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;

    const patterns: Record<AudioSlot, { notes: number[]; tempoMs: number; wave: OscillatorType }> = {
      opening: { notes: [261.63, 329.63, 392.0, 523.25, 392.0, 329.63], tempoMs: 420, wave: 'sine' },
      presentation: { notes: [220.0, 277.18, 329.63, 440.0], tempoMs: 650, wave: 'triangle' },
      quiz: { notes: [329.63, 392.0, 440.0, 392.0, 493.88, 523.25], tempoMs: 260, wave: 'triangle' },
      countdown: { notes: [440, 440, 587.33], tempoMs: 320, wave: 'sine' },
      correct: { notes: [523.25, 659.25, 783.99], tempoMs: 180, wave: 'sine' },
      wrong: { notes: [246.94, 220.0], tempoMs: 240, wave: 'sawtooth' },
      game: { notes: [293.66, 369.99, 440.0, 587.33, 440.0, 369.99], tempoMs: 320, wave: 'triangle' },
      victory: { notes: [523.25, 659.25, 783.99, 1046.5], tempoMs: 240, wave: 'triangle' },
      leaderboard: { notes: [392.0, 493.88, 587.33, 783.99, 587.33, 493.88], tempoMs: 340, wave: 'sine' },
      closing: { notes: [261.63, 293.66, 329.63, 392.0], tempoMs: 580, wave: 'sine' },
    };

    const pattern = patterns[slot] ?? patterns.presentation;
    let step = 0;

    const triggerNote = () => {
      if (!this.musicEnabled || !this.ctx || !this.musicGain) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = pattern.wave;
      osc.frequency.value = pattern.notes[step % pattern.notes.length];
      step += 1;

      const now = this.ctx.currentTime;
      env.gain.setValueAtTime(0.001, now);
      env.gain.exponentialRampToValueAtTime(0.18, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.001, now + (pattern.tempoMs / 1000) * 0.9);

      osc.connect(env);
      env.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + pattern.tempoMs / 1000);
    };

    triggerNote();
    this.loopTimer = window.setInterval(triggerNote, pattern.tempoMs);
  }

  playSfx(type: 'countdown' | 'correct' | 'wrong' | 'victory' | 'click' | 'step'): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime;
    const playTone = (
      freq: number,
      delay: number,
      dur: number,
      wave: OscillatorType = 'sine',
      gainVal = 0.28
    ) => {
      if (!this.sfxGain) return;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + delay);
      env.gain.setValueAtTime(0.001, now + delay);
      env.gain.exponentialRampToValueAtTime(gainVal, now + delay + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    if (type === 'correct') {
      playTone(523.25, 0, 0.14, 'triangle', 0.35);
      playTone(659.25, 0.09, 0.14, 'triangle', 0.35);
      playTone(783.99, 0.18, 0.28, 'sine', 0.38);
    } else if (type === 'wrong') {
      playTone(280, 0, 0.18, 'sawtooth', 0.2);
      playTone(210, 0.14, 0.25, 'sawtooth', 0.2);
    } else if (type === 'victory') {
      playTone(523.25, 0, 0.15, 'triangle', 0.35);
      playTone(659.25, 0.12, 0.15, 'triangle', 0.35);
      playTone(783.99, 0.24, 0.15, 'triangle', 0.35);
      playTone(1046.5, 0.36, 0.45, 'triangle', 0.4);
    } else if (type === 'countdown') {
      playTone(660, 0, 0.12, 'sine', 0.28);
    } else if (type === 'step') {
      playTone(440, 0, 0.06, 'sine', 0.14);
    } else {
      playTone(580, 0, 0.05, 'sine', 0.15);
    }
  }
}

export const audioEngine = new AdaptiveAudioEngine();
