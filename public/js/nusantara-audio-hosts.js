window.NusantaraAudio = (() => {
  let ctx = null;
  let muted = false;
  let activeBgAudio = null;

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration = 0.14, type = 'sine', gainVal = 0.12, delay = 0) {
    if (muted) return;
    const ac = ensureCtx();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime + delay);
    gain.gain.setValueAtTime(0.001, ac.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(gainVal, ac.currentTime + delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + delay + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(ac.currentTime + delay);
    osc.stop(ac.currentTime + delay + duration + 0.02);
  }

  return {
    setMuted(v) {
      muted = !!v;
      if (muted && activeBgAudio) {
        activeBgAudio.pause();
      }
    },
    isMuted() {
      return muted;
    },
    playSfx(slot) {
      if (muted) return;
      if (slot === 'correct') {
        tone(523.25, 0.12, 'triangle', 0.14, 0);
        tone(659.25, 0.14, 'triangle', 0.14, 0.09);
        tone(783.99, 0.22, 'triangle', 0.16, 0.18);
      } else if (slot === 'wrong') {
        tone(311.13, 0.18, 'sawtooth', 0.08, 0);
        tone(246.94, 0.26, 'sawtooth', 0.08, 0.14);
      } else if (slot === 'victory') {
        tone(523.25, 0.12, 'triangle', 0.15, 0);
        tone(659.25, 0.12, 'triangle', 0.15, 0.1);
        tone(783.99, 0.12, 'triangle', 0.15, 0.2);
        tone(1046.5, 0.35, 'triangle', 0.18, 0.3);
      } else if (slot === 'countdown') {
        tone(880, 0.07, 'sine', 0.08, 0);
      } else {
        tone(620, 0.06, 'sine', 0.07, 0);
      }
    },
    syncTrack(asset, enabled) {
      if (!enabled || muted || !asset || !asset.enabled || asset.source_type === 'synth' || !asset.audio_url) {
        if (activeBgAudio) {
          activeBgAudio.pause();
          activeBgAudio = null;
        }
        return;
      }
      if (activeBgAudio && activeBgAudio.dataset.url === asset.audio_url) {
        activeBgAudio.volume = Math.max(0, Math.min(1, Number(asset.volume ?? 0.25)));
        if (activeBgAudio.paused) activeBgAudio.play().catch(() => {});
        return;
      }
      if (activeBgAudio) activeBgAudio.pause();
      activeBgAudio = new Audio(asset.audio_url);
      activeBgAudio.dataset.url = asset.audio_url;
      activeBgAudio.loop = true;
      activeBgAudio.volume = Math.max(0, Math.min(1, Number(asset.volume ?? 0.25)));
      activeBgAudio.play().catch(() => {});
    }
  };
})();

window.NusantaraTTS = (() => {
  let enabled = false;
  let lastSpoken = '';

  return {
    setEnabled(v) {
      enabled = !!v;
      if (!enabled && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    },
    isEnabled() {
      return enabled;
    },
    speak(text, speaker = 'A', rate = 1.0) {
      if (!enabled || !text || !window.speechSynthesis) return;
      const clean = String(text).trim();
      if (!clean || clean === lastSpoken) return;
      lastSpoken = clean;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(clean);
      utter.lang = 'id-ID';
      utter.rate = Math.max(0.7, Math.min(1.4, Number(rate || 1.0)));
      utter.pitch = speaker === 'B' ? 1.15 : 0.96;
      window.speechSynthesis.speak(utter);
    }
  };
})();

window.renderVirtualHostsHtml = function renderVirtualHostsHtml({
  speaker = 'both',
  expression = 'happy',
  dialogText = '',
  hostAName = 'Kak Raka',
  hostBName = 'Bu Nadia'
}) {
  const esc = (s) => String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const activeA = speaker === 'A' || speaker === 'both';
  const activeB = speaker === 'B' || speaker === 'both';
  const mouthOpen = expression === 'talking' || expression === 'happy' || expression === 'celebrating';

  const avatar = (name, bg, shirt, active, isFemale) => `
    <div class="flex flex-col items-center transition-all duration-300 ${active ? 'scale-105 opacity-100' : 'opacity-65 scale-95'}">
      <div class="relative w-16 h-16 rounded-2xl border-2 ${active ? 'border-amber-400 shadow-lg shadow-amber-500/20' : 'border-white/20'} flex items-center justify-center overflow-hidden" style="background:${bg}">
        <svg viewBox="0 0 80 80" class="w-14 h-14">
          <circle cx="40" cy="34" r="17" fill="#FCD5B5"/>
          ${isFemale
            ? '<path d="M20 38 C20 14, 60 14, 60 38 L62 56 L18 56 Z" fill="#6D28D9" opacity="0.92"/><circle cx="40" cy="34" r="15" fill="#FCD5B5"/>'
            : '<path d="M23 28 C23 15, 57 15, 57 28 Q48 20 40 22 Q32 20 23 28 Z" fill="#1E293B"/>'}
          <circle cx="34" cy="33" r="2.3" fill="#0F172A"/>
          <circle cx="46" cy="33" r="2.3" fill="#0F172A"/>
          ${mouthOpen
            ? '<path d="M34 41 Q40 48 46 41 Z" fill="#DC2626"/>'
            : '<path d="M35 42 Q40 45 45 42" stroke="#0F172A" stroke-width="2" fill="none" stroke-linecap="round"/>'}
          <path d="M20 76 C22 57, 58 57, 60 76 Z" fill="${shirt}"/>
        </svg>
        ${active ? '<span class="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>' : ''}
      </div>
      <span class="mt-1 text-[11px] font-bold text-slate-700">${esc(name)}</span>
    </div>
  `;

  return `
    <div class="bg-white/95 backdrop-blur border border-indigo-100 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row items-center gap-4">
      <div class="flex items-center gap-3 shrink-0">
        ${avatar(hostAName, '#EEF2FF', '#4F46E5', activeA, false)}
        ${avatar(hostBName, '#FDF2F8', '#EC4899', activeB, true)}
      </div>
      <div class="flex-1 bg-indigo-50/70 border border-indigo-100 rounded-xl px-4 py-3 text-sm text-slate-800 leading-relaxed">
        <div class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 mb-1">
          Pemandu Virtual · ${esc(speaker === 'A' ? hostAName : speaker === 'B' ? hostBName : `${hostAName} & ${hostBName}`)}
        </div>
        <p class="font-medium">${esc(dialogText || 'Selamat mengikuti sesi pelatihan interaktif hari ini!')}</p>
      </div>
    </div>
  `;
};
