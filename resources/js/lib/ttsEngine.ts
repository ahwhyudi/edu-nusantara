import type { HostSpeaker } from '../shared/types';

export interface TtsConfig {
  enabled: boolean;
  rate: number;
  volume: number;
}

export interface TtsVoiceProvider {
  speak: (
    text: string,
    speaker: HostSpeaker,
    config: TtsConfig,
    callbacks?: {
      onStart?: () => void;
      onBoundary?: () => void;
      onEnd?: () => void;
    }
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

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  stop(): void {
    if (this.fallbackTimer !== null) {
      window.clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
  }

  speak(
    text: string,
    speaker: HostSpeaker,
    config: TtsConfig,
    callbacks?: {
      onStart?: () => void;
      onBoundary?: () => void;
      onEnd?: () => void;
    }
  ): void {
    this.stop();
    if (!config.enabled || !text.trim()) {
      callbacks?.onEnd?.();
      return;
    }

    if (!this.isSupported()) {
      // Graceful lip-sync fallback when Web Speech API is unavailable
      callbacks?.onStart?.();
      let ticks = 0;
      const maxTicks = Math.max(6, Math.min(24, Math.ceil(text.length / 4)));
      this.fallbackTimer = window.setInterval(() => {
        ticks += 1;
        callbacks?.onBoundary?.();
        if (ticks >= maxTicks) {
          this.stop();
          callbacks?.onEnd?.();
        }
      }, 150);
      return;
    }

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
        callbacks?.onStart?.();
        mouthInterval = window.setInterval(() => {
          callbacks?.onBoundary?.();
        }, 160);
      };
      utterance.onboundary = () => {
        callbacks?.onBoundary?.();
      };
      utterance.onend = () => {
        clearMouth();
        callbacks?.onEnd?.();
      };
      utterance.onerror = () => {
        clearMouth();
        callbacks?.onEnd?.();
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      callbacks?.onEnd?.();
    }
  }
}

export const ttsEngine: TtsVoiceProvider = new WebSpeechTtsProvider();
