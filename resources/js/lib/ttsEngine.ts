import type { HostSpeaker } from '../shared/types';

export interface TtsConfig {
  enabled: boolean;
  rate: number;
  volume: number;
}

export interface TtsVoiceCallbacks {
  onStart?: () => void;
  onBoundary?: () => void;
  onEnd?: () => void;
  onBlocked?: () => void;
}

export interface TtsVoiceProvider {
  speak: (
    text: string,
    speaker: HostSpeaker,
    config: TtsConfig,
    callbacks?: TtsVoiceCallbacks
  ) => void;
  stop: () => void;
  isSupported: () => boolean;
}

function selectIndonesianVoices(): { voiceA?: SpeechSynthesisVoice; voiceB?: SpeechSynthesisVoice } {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return {};
  }
  const voices = window.speechSynthesis.getVoices();
  const idVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('id'));
  const pool = idVoices.length > 0 ? idVoices : voices;
  return {
    voiceA: pool[0],
    voiceB: pool[1] ?? pool[0],
  };
}

class WebSpeechTtsProvider implements TtsVoiceProvider {
  private fallbackTimer: number | null = null;
  private speakDelayTimer: number | null = null;
  private voiceWaitCleanup: (() => void) | null = null;
  private sessionId = 0;

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  stop(): void {
    this.sessionId += 1;
    if (this.fallbackTimer !== null) {
      window.clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.speakDelayTimer !== null) {
      window.clearTimeout(this.speakDelayTimer);
      this.speakDelayTimer = null;
    }
    if (this.voiceWaitCleanup) {
      this.voiceWaitCleanup();
      this.voiceWaitCleanup = null;
    }
    if (this.isSupported()) {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
    }
  }

  speak(
    text: string,
    speaker: HostSpeaker,
    config: TtsConfig,
    callbacks?: TtsVoiceCallbacks
  ): void {
    const synth = this.isSupported() ? window.speechSynthesis : null;
    const wasActive = Boolean(synth && (synth.speaking || synth.pending));
    this.stop();
    const activeSession = this.sessionId;

    if (!config.enabled || !text.trim()) {
      callbacks?.onEnd?.();
      return;
    }

    if (!synth) {
      // Graceful lip-sync fallback when Web Speech API is unavailable
      callbacks?.onStart?.();
      let ticks = 0;
      const maxTicks = Math.max(6, Math.min(24, Math.ceil(text.length / 4)));
      this.fallbackTimer = window.setInterval(() => {
        if (this.sessionId !== activeSession) return;
        ticks += 1;
        callbacks?.onBoundary?.();
        if (ticks >= maxTicks) {
          this.stop();
          callbacks?.onEnd?.();
        }
      }, 150);
      return;
    }

    const startUtterance = () => {
      if (this.sessionId !== activeSession) return;
      try {
        const utterance = new SpeechSynthesisUtterance(text);
        const { voiceA, voiceB } = selectIndonesianVoices();
        const chosen = speaker === 'A' ? voiceA : voiceB;
        if (chosen) utterance.voice = chosen;
        utterance.lang = chosen?.lang || 'id-ID';
        utterance.rate = Math.max(0.6, Math.min(1.6, config.rate));
        utterance.volume = Math.max(0, Math.min(1, config.volume));
        // Distinct vocal character between Host A (warm presenter) and Host B (energetic co-host)
        utterance.pitch = speaker === 'A' ? 0.96 : 1.15;

        let mouthInterval: number | null = null;
        const clearMouth = () => {
          if (mouthInterval !== null) {
            window.clearInterval(mouthInterval);
            mouthInterval = null;
          }
        };

        utterance.onstart = () => {
          if (this.sessionId !== activeSession) {
            clearMouth();
            return;
          }
          callbacks?.onStart?.();
          mouthInterval = window.setInterval(() => {
            if (this.sessionId !== activeSession) {
              clearMouth();
              return;
            }
            callbacks?.onBoundary?.();
          }, 160);
        };
        utterance.onboundary = () => {
          if (this.sessionId !== activeSession) return;
          callbacks?.onBoundary?.();
        };
        utterance.onend = () => {
          clearMouth();
          if (this.sessionId !== activeSession) return;
          callbacks?.onEnd?.();
        };
        utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
          clearMouth();
          if (this.sessionId !== activeSession) return;
          if (event.error === 'not-allowed') {
            callbacks?.onBlocked?.();
            return;
          }
          callbacks?.onEnd?.();
        };

        if (synth.paused) {
          synth.resume();
        }
        synth.speak(utterance);
      } catch {
        if (this.sessionId === activeSession) {
          callbacks?.onEnd?.();
        }
      }
    };

    const launchWhenVoicesReady = () => {
      if (this.sessionId !== activeSession) return;
      if (synth.getVoices().length > 0) {
        startUtterance();
        return;
      }

      // First render often sees getVoices() === [] until voiceschanged fires
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        cleanup();
        startUtterance();
      };
      const onVoicesChanged = () => {
        if (synth.getVoices().length > 0) {
          finish();
        }
      };
      const fallbackId = window.setTimeout(finish, 180);
      const cleanup = () => {
        window.clearTimeout(fallbackId);
        synth.removeEventListener('voiceschanged', onVoicesChanged);
        if (this.voiceWaitCleanup === cleanup) {
          this.voiceWaitCleanup = null;
        }
      };
      this.voiceWaitCleanup = cleanup;
      synth.addEventListener('voiceschanged', onVoicesChanged);
    };

    if (wasActive) {
      // Allow Chromium to finish cancelling the previous utterance before speaking the next
      this.speakDelayTimer = window.setTimeout(() => {
        this.speakDelayTimer = null;
        launchWhenVoicesReady();
      }, 25);
    } else {
      launchWhenVoicesReady();
    }
  }
}

export const ttsEngine: TtsVoiceProvider = new WebSpeechTtsProvider();
