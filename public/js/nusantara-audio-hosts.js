/**
 * NusantaraEdu Live — Audio Engine, Bahasa Indonesia TTS, and Exact 2D Virtual Hosts SVG
 * 1:1 port of src/lib/audioEngine.ts, src/lib/ttsEngine.ts, and src/components/VirtualHosts.tsx
 */
(function () {
    'use strict';

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // -------------------------------------------------------------------------
    // Audio Synthesizer & Background Track Player
    // -------------------------------------------------------------------------
    class NusantaraAudioEngine {
        constructor() {
            this.ctx = null;
            this.musicEnabled = false;
            this.sfxEnabled = true;
            this.musicVolume = 0.22;
            this.sfxVolume = 0.65;
            this.ducked = false;
            this.currentTrack = null;
            this.htmlAudio = null;
            this.synthTimer = null;
            this.synthStep = 0;
        }

        ensureContext() {
            if (!this.ctx) {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (AudioCtx) {
                    this.ctx = new AudioCtx();
                }
            }
            if (this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume().catch(function () {});
            }
            return this.ctx;
        }

        effectiveMusicVolume() {
            const base = Math.max(0, Math.min(1, Number(this.musicVolume) || 0.22));
            return this.ducked ? base * 0.28 : base;
        }

        duckForSpeech(isDucking) {
            this.ducked = Boolean(isDucking);
            if (this.htmlAudio) {
                this.htmlAudio.volume = this.effectiveMusicVolume();
            }
        }

        playTone(freq, duration, type, volume, delay) {
            const ctx = this.ensureContext();
            if (!ctx) return;
            const now = ctx.currentTime + (delay || 0);
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = type || 'sine';
            osc.frequency.setValueAtTime(freq, now);
            const v = Math.max(0.001, Math.min(0.45, volume || 0.08));
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.exponentialRampToValueAtTime(v, now + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.001, now + (duration || 0.18));
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + (duration || 0.18) + 0.02);
        }

        playSfx(kind, overrideVolume) {
            if (!this.sfxEnabled) return;
            const vol = (overrideVolume != null ? overrideVolume : this.sfxVolume) * 0.25;
            if (kind === 'click') {
                this.playTone(620, 0.06, 'triangle', vol * 0.6, 0);
            } else if (kind === 'step') {
                this.playTone(460, 0.08, 'sine', vol * 0.7, 0);
            } else if (kind === 'countdown') {
                this.playTone(740, 0.12, 'triangle', vol * 0.9, 0);
            } else if (kind === 'correct') {
                this.playTone(523.25, 0.14, 'triangle', vol, 0);
                this.playTone(659.25, 0.14, 'triangle', vol, 0.11);
                this.playTone(783.99, 0.26, 'triangle', vol * 1.1, 0.22);
            } else if (kind === 'wrong') {
                this.playTone(310, 0.18, 'sawtooth', vol * 0.55, 0);
                this.playTone(230, 0.28, 'sawtooth', vol * 0.55, 0.15);
            } else if (kind === 'victory') {
                const notes = [523.25, 659.25, 783.99, 1046.5];
                notes.forEach((n, i) => {
                    this.playTone(n, i === 3 ? 0.45 : 0.13, 'triangle', vol * 1.05, i * 0.11);
                });
            }
        }

        stopMusic() {
            if (this.synthTimer) {
                clearInterval(this.synthTimer);
                this.synthTimer = null;
            }
            if (this.htmlAudio) {
                try {
                    this.htmlAudio.pause();
                    this.htmlAudio.currentTime = 0;
                } catch (e) {}
                this.htmlAudio = null;
            }
            this.musicEnabled = false;
            this.currentTrack = null;
        }

        startMusic(slot, audioUrl, volume) {
            this.stopMusic();
            this.musicEnabled = true;
            this.currentTrack = slot || 'presentation';
            if (volume != null) {
                this.musicVolume = Number(volume);
            }

            if (audioUrl && String(audioUrl).trim() !== '') {
                try {
                    const audio = new Audio(audioUrl);
                    audio.loop = true;
                    audio.volume = this.effectiveMusicVolume();
                    audio.play().catch(function () {});
                    this.htmlAudio = audio;
                    return;
                } catch (e) {}
            }

            const patterns = {
                opening: [261.63, 329.63, 392.0, 523.25, 392.0, 329.63],
                presentation: [220.0, 261.63, 329.63, 293.66],
                quiz: [329.63, 392.0, 440.0, 392.0, 493.88, 440.0],
                game: [293.66, 369.99, 440.0, 587.33, 440.0, 369.99],
                leaderboard: [261.63, 329.63, 392.0, 493.88, 523.25],
                closing: [246.94, 293.66, 369.99, 329.63],
            };
            const tempo = slot === 'quiz' || slot === 'game' ? 420 : slot === 'opening' ? 520 : 880;
            const seq = patterns[slot] || patterns.presentation;
            this.synthStep = 0;

            const tick = () => {
                if (!this.musicEnabled) return;
                const freq = seq[this.synthStep % seq.length];
                this.synthStep += 1;
                this.playTone(freq, tempo / 1000 * 0.85, 'sine', this.effectiveMusicVolume() * 0.16, 0);
            };
            tick();
            this.synthTimer = setInterval(tick, tempo);
        }

        previewSlot(slot, sourceType, audioUrl, volume) {
            if (['countdown', 'correct', 'wrong', 'victory'].includes(slot)) {
                if (sourceType !== 'synth' && audioUrl) {
                    try {
                        const a = new Audio(audioUrl);
                        a.volume = Math.max(0, Math.min(1, Number(volume) || 0.65));
                        a.play().catch(() => this.playSfx(slot, volume));
                        return;
                    } catch (e) {}
                }
                this.playSfx(slot, volume);
                return;
            }
            this.startMusic(slot, sourceType !== 'synth' ? audioUrl : null, volume);
            setTimeout(() => {
                if (this.currentTrack === slot) {
                    this.stopMusic();
                }
            }, 3800);
        }
    }

    // -------------------------------------------------------------------------
    // Bahasa Indonesia Text-to-Speech Engine
    // -------------------------------------------------------------------------
    class NusantaraTtsEngine {
        constructor() {
            this.fallbackTimer = null;
        }

        stop() {
            if (this.fallbackTimer) {
                clearInterval(this.fallbackTimer);
                this.fallbackTimer = null;
            }
            if ('speechSynthesis' in window) {
                try {
                    window.speechSynthesis.cancel();
                } catch (e) {}
            }
        }

        pickVoice(speaker) {
            if (!('speechSynthesis' in window)) return null;
            const voices = window.speechSynthesis.getVoices() || [];
            const idVoices = voices.filter(function (v) {
                return (v.lang || '').toLowerCase().startsWith('id');
            });
            const pool = idVoices.length ? idVoices : voices;
            if (!pool.length) return null;
            if (speaker === 'B') {
                return pool.find((v) => /female|perempuan|gadis|damayanti|nadia|siti/i.test(v.name)) || pool[pool.length - 1] || pool[0];
            }
            return pool.find((v) => /male|pria|ardi|raka|andika/i.test(v.name)) || pool[0];
        }

        speak(text, speaker, opts, callbacks) {
            this.stop();
            const clean = String(text || '').trim();
            if (!clean || (opts && opts.enabled === false)) {
                if (callbacks && callbacks.onEnd) callbacks.onEnd();
                return;
            }

            if (!('speechSynthesis' in window)) {
                if (callbacks && callbacks.onStart) callbacks.onStart();
                let ticks = 0;
                this.fallbackTimer = setInterval(() => {
                    ticks += 1;
                    if (callbacks && callbacks.onBoundary) callbacks.onBoundary();
                    if (ticks >= Math.min(18, Math.max(6, Math.ceil(clean.length / 8)))) {
                        clearInterval(this.fallbackTimer);
                        this.fallbackTimer = null;
                        if (callbacks && callbacks.onEnd) callbacks.onEnd();
                    }
                }, 140);
                return;
            }

            const utter = new SpeechSynthesisUtterance(clean);
            utter.lang = 'id-ID';
            utter.rate = (opts && opts.rate) ? Number(opts.rate) : 1.0;
            utter.volume = (opts && opts.volume != null) ? Number(opts.volume) : 0.9;
            utter.pitch = speaker === 'B' ? 1.12 : 0.94;
            const voice = this.pickVoice(speaker);
            if (voice) utter.voice = voice;

            let started = false;
            const startLipFallback = () => {
                if (this.fallbackTimer) clearInterval(this.fallbackTimer);
                this.fallbackTimer = setInterval(() => {
                    if (callbacks && callbacks.onBoundary) callbacks.onBoundary();
                }, 140);
            };

            utter.onstart = () => {
                started = true;
                if (callbacks && callbacks.onStart) callbacks.onStart();
                startLipFallback();
            };
            utter.onboundary = () => {
                if (callbacks && callbacks.onBoundary) callbacks.onBoundary();
            };
            utter.onend = () => {
                if (this.fallbackTimer) {
                    clearInterval(this.fallbackTimer);
                    this.fallbackTimer = null;
                }
                if (callbacks && callbacks.onEnd) callbacks.onEnd();
            };
            utter.onerror = () => {
                if (this.fallbackTimer) {
                    clearInterval(this.fallbackTimer);
                    this.fallbackTimer = null;
                }
                if (callbacks && callbacks.onEnd) callbacks.onEnd();
            };

            try {
                window.speechSynthesis.speak(utter);
                setTimeout(() => {
                    if (!started && window.speechSynthesis.speaking) {
                        started = true;
                        if (callbacks && callbacks.onStart) callbacks.onStart();
                        startLipFallback();
                    }
                }, 200);
            } catch (e) {
                if (callbacks && callbacks.onEnd) callbacks.onEnd();
            }
        }
    }

    // -------------------------------------------------------------------------
    // Exact 100x100 SVG Character Generator (1:1 with VirtualHosts.tsx)
    // -------------------------------------------------------------------------
    function renderMouthSvg(expression, isSpeaking, mouthOpen) {
        if (isSpeaking && mouthOpen > 0) {
            return mouthOpen === 2
                ? '<ellipse cx="50" cy="60" rx="5.5" ry="4.5" fill="#7F1D1D" />'
                : '<ellipse cx="50" cy="60" rx="4" ry="2.5" fill="#7F1D1D" />';
        }
        if (expression === 'happy' || expression === 'celebrating') {
            return '<path d="M 43 58 Q 50 65 57 58" fill="none" stroke="#7F1D1D" stroke-width="2.4" stroke-linecap="round" />';
        }
        if (expression === 'surprised') {
            return '<circle cx="50" cy="60" r="3.2" fill="#7F1D1D" />';
        }
        if (expression === 'thinking') {
            return '<path d="M 45 60 Q 50 58 55 60" fill="none" stroke="#7F1D1D" stroke-width="2.2" stroke-linecap="round" />';
        }
        return '<path d="M 44 59 Q 50 63 56 59" fill="none" stroke="#7F1D1D" stroke-width="2.2" stroke-linecap="round" />';
    }

    function buildHostCharacterHtml(opts) {
        const isHostA = opts.variant === 'A';
        const expression = opts.expression || 'idle';
        const isSpeaking = Boolean(opts.isSpeaking);
        const mouthOpen = opts.mouthOpen || 0;
        const compact = Boolean(opts.compact);
        const name = escapeHtml(opts.name || (isHostA ? 'Kak Raka' : 'Bu Nadia'));

        const sizeClass = compact ? 'w-16 h-16' : 'w-24 h-24 sm:w-28 sm:h-28';
        const motionClass = expression === 'celebrating' ? 'animate-host-celebrate' : 'animate-host-idle';
        const eyeY = (expression === 'happy' || expression === 'celebrating') ? 43 : 44;
        const browOffset = expression === 'surprised' ? -3 : expression === 'thinking' ? -2 : expression === 'encouraging' ? -1 : 0;

        const eyesSvg = (expression === 'happy' || expression === 'celebrating')
            ? '<path d="M 38 45 Q 41.5 41 45 45" fill="none" stroke="#0F172A" stroke-width="2.3" stroke-linecap="round" />' +
              '<path d="M 55 45 Q 58.5 41 62 45" fill="none" stroke="#0F172A" stroke-width="2.3" stroke-linecap="round" />'
            : '<circle cx="41.5" cy="' + eyeY + '" r="3" fill="#0F172A" />' +
              '<circle cx="42.5" cy="' + (eyeY - 1) + '" r="1" fill="#FFFFFF" />' +
              '<circle cx="58.5" cy="' + eyeY + '" r="3" fill="#0F172A" />' +
              '<circle cx="59.5" cy="' + (eyeY - 1) + '" r="1" fill="#FFFFFF" />';

        const accentSvg = expression === 'thinking'
            ? '<g fill="#2563EB"><circle cx="81" cy="24" r="2.2" /><circle cx="86" cy="18" r="3" /></g>'
            : expression === 'celebrating'
            ? '<g fill="#EAB308">' +
              '<polygon points="18,22 20,27 25,27 21,30 22,35 18,32 14,35 15,30 11,27 16,27" />' +
              '<polygon points="82,20 83.5,24 88,24 84.5,26.5 85.5,30.5 82,28 78.5,30.5 79.5,26.5 76,24 80.5,24" />' +
              '</g>'
            : '';

        return (
            '<div class="flex flex-col items-center shrink-0" data-host-variant="' + (isHostA ? 'A' : 'B') + '">' +
                '<div class="' + sizeClass + ' ' + motionClass + ' relative">' +
                    '<svg viewBox="0 0 100 100" role="img" aria-label="Karakter Virtual ' + name + '" class="w-full h-full drop-shadow-sm">' +
                        '<circle cx="50" cy="50" r="46" fill="' + (isHostA ? '#EDE9FE' : '#DBEAFE') + '" stroke="' + (isHostA ? '#7C3AED' : '#2563EB') + '" stroke-width="2" />' +
                        '<path d="M 20 92 C 22 72 34 68 50 68 C 66 68 78 72 80 92 Z" fill="' + (isHostA ? '#5B21B6' : '#1D4ED8') + '" />' +
                        '<path d="M 41 68 L 50 82 L 59 68 Z" fill="#FFFFFF" />' +
                        (isHostA
                            ? '<path d="M 48.5 72 L 50 84 L 51.5 72 Z" fill="#EAB308" />'
                            : '<circle cx="62" cy="79" r="3" fill="#EAB308" />') +
                        '<rect x="44" y="60" width="12" height="10" rx="4" fill="#F1C29B" />' +
                        (!isHostA
                            ? '<path d="M 25 46 C 24 22 36 16 50 16 C 64 16 76 22 75 46 C 75 62 68 72 62 72 L 38 72 C 32 72 25 62 25 46 Z" fill="#1E3A8A" />'
                            : '') +
                        (isHostA
                            ? '<circle cx="29" cy="47" r="4" fill="#E6B089" /><circle cx="71" cy="47" r="4" fill="#E6B089" />'
                            : '') +
                        '<ellipse cx="50" cy="46" rx="20" ry="22" fill="#F5CBA7" />' +
                        (isHostA
                            ? '<path d="M 29 42 C 29 22 40 16 52 17 C 64 18 71 25 71 42 C 67 32 58 29 46 30 C 37 31 32 36 29 42 Z" fill="#1E293B" />'
                            : '<path d="M 31 44 C 31 27 40 22 50 22 C 60 22 69 27 69 44 C 66 34 59 30 50 30 C 41 30 34 34 31 44 Z" fill="#3B82F6" />') +
                        '<path d="M 37 ' + (38 + browOffset) + ' Q 41 ' + (36 + browOffset) + ' 45 ' + (38 + browOffset) + '" fill="none" stroke="#1E293B" stroke-width="2" stroke-linecap="round" />' +
                        '<path d="M 55 ' + (38 + browOffset) + ' Q 59 ' + (36 + browOffset) + ' 63 ' + (38 + browOffset) + '" fill="none" stroke="#1E293B" stroke-width="2" stroke-linecap="round" />' +
                        eyesSvg +
                        (isHostA
                            ? '<g stroke="#334155" stroke-width="1.5" fill="none">' +
                              '<rect x="35.5" y="40.5" width="12" height="8" rx="2.5" />' +
                              '<rect x="52.5" y="40.5" width="12" height="8" rx="2.5" />' +
                              '<line x1="47.5" y1="44" x2="52.5" y2="44" />' +
                              '</g>'
                            : '') +
                        '<ellipse cx="36" cy="52" rx="3.5" ry="2" fill="#FDA4AF" opacity="0.55" />' +
                        '<ellipse cx="64" cy="52" rx="3.5" ry="2" fill="#FDA4AF" opacity="0.55" />' +
                        '<g data-host-mouth>' + renderMouthSvg(expression, isSpeaking, mouthOpen) + '</g>' +
                        accentSvg +
                    '</svg>' +
                '</div>' +
                '<span class="mt-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap">' + name + '</span>' +
            '</div>'
        );
    }

    const stageStateMap = new WeakMap();

    function renderStage(container, config) {
        if (!container) return;
        const prev = stageStateMap.get(container) || { muted: false, mouthFrame: 0, isSpeaking: false, activeSpeaker: 'A' };
        const hostAName = config.hostAName || 'Kak Raka';
        const hostBName = config.hostBName || 'Bu Nadia';
        const speaker = config.speaker || 'both';
        const expression = config.expression || 'idle';
        const dialogText = config.dialogText || '';
        const secondaryDialogText = config.secondaryDialogText || '';
        const ttsRate = Number(config.ttsRate || 1.0);
        const compact = Boolean(config.compact);

        const state = Object.assign({}, prev, {
            hostAName,
            hostBName,
            speaker,
            expression,
            dialogText,
            secondaryDialogText,
            ttsRate,
            compact,
        });
        stageStateMap.set(container, state);

        const speakerLabel = speaker === 'B' ? hostBName : speaker === 'both' ? (hostAName + ' & ' + hostBName) : hostAName;
        const muted = state.muted;

        container.innerHTML =
            '<div class="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-center gap-4 md:gap-6">' +
                '<div class="flex items-center gap-3 sm:gap-4 shrink-0">' +
                    buildHostCharacterHtml({
                        variant: 'A',
                        name: hostAName,
                        expression: speaker === 'B' ? 'idle' : expression,
                        isSpeaking: state.isSpeaking && state.activeSpeaker === 'A',
                        mouthOpen: state.isSpeaking && state.activeSpeaker === 'A' ? state.mouthFrame : 0,
                        compact: compact,
                    }) +
                    buildHostCharacterHtml({
                        variant: 'B',
                        name: hostBName,
                        expression: speaker === 'A' ? 'idle' : expression,
                        isSpeaking: state.isSpeaking && state.activeSpeaker === 'B',
                        mouthOpen: state.isSpeaking && state.activeSpeaker === 'B' ? state.mouthFrame : 0,
                        compact: compact,
                    }) +
                '</div>' +
                '<div class="flex-1 min-w-0 w-full">' +
                    '<div class="flex items-center justify-between gap-3 mb-1.5">' +
                        '<div class="text-xs font-semibold text-violet-700 truncate">' + escapeHtml(speakerLabel) + '</div>' +
                        '<div class="flex items-center gap-1.5 shrink-0">' +
                            '<button type="button" data-host-replay ' + (muted ? 'disabled' : '') + ' aria-label="Ulangi dialog suara" ' +
                                'class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap">' +
                                '<i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>Ulangi' +
                            '</button>' +
                            '<button type="button" data-host-mute aria-label="' + (muted ? 'Aktifkan suara pemandu' : 'Bisukan suara pemandu') + '" ' +
                                'class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap ' +
                                (muted ? 'border-slate-200 bg-slate-100 text-slate-600' : 'border-violet-200 bg-violet-50 text-violet-700') + '">' +
                                '<i data-lucide="' + (muted ? 'volume-x' : 'volume-2') + '" class="w-3.5 h-3.5"></i>' +
                                (muted ? 'Suara Mati' : 'Suara Aktif') +
                            '</button>' +
                        '</div>' +
                    '</div>' +
                    '<p class="text-sm sm:text-base text-slate-800 leading-relaxed font-medium">\u201C' + escapeHtml(dialogText) + '\u201D</p>' +
                    (secondaryDialogText
                        ? '<p class="text-sm text-blue-800 mt-1.5 leading-relaxed">' + escapeHtml(hostBName) + ': \u201C' + escapeHtml(secondaryDialogText) + '\u201D</p>'
                        : '') +
                '</div>' +
            '</div>';

        const updateMouthDom = (targetVariant, speaking, frame) => {
            const node = container.querySelector('[data-host-variant="' + targetVariant + '"] [data-host-mouth]');
            if (node) {
                const expr = (targetVariant === 'A' && speaker === 'B') || (targetVariant === 'B' && speaker === 'A') ? 'idle' : expression;
                node.innerHTML = renderMouthSvg(expr, speaking, frame);
            }
        };

        const speakNow = () => {
            if (state.muted || !state.dialogText.trim()) return;
            const firstSpeaker = state.speaker === 'B' ? 'B' : 'A';
            state.activeSpeaker = firstSpeaker;
            window.NusantaraAudio.duckForSpeech(true);

            window.NusantaraTTS.speak(
                state.dialogText,
                firstSpeaker,
                { enabled: !state.muted, rate: state.ttsRate, volume: 0.9 },
                {
                    onStart: () => {
                        state.isSpeaking = true;
                        state.mouthFrame = 1;
                        updateMouthDom(firstSpeaker, true, 1);
                    },
                    onBoundary: () => {
                        state.mouthFrame = state.mouthFrame === 1 ? 2 : 1;
                        updateMouthDom(firstSpeaker, true, state.mouthFrame);
                    },
                    onEnd: () => {
                        state.isSpeaking = false;
                        state.mouthFrame = 0;
                        updateMouthDom(firstSpeaker, false, 0);
                        if (state.secondaryDialogText && firstSpeaker === 'A' && state.speaker === 'both' && !state.muted) {
                            state.activeSpeaker = 'B';
                            window.NusantaraTTS.speak(
                                state.secondaryDialogText,
                                'B',
                                { enabled: !state.muted, rate: state.ttsRate, volume: 0.9 },
                                {
                                    onStart: () => {
                                        state.isSpeaking = true;
                                        state.mouthFrame = 1;
                                        updateMouthDom('B', true, 1);
                                    },
                                    onBoundary: () => {
                                        state.mouthFrame = state.mouthFrame === 1 ? 2 : 1;
                                        updateMouthDom('B', true, state.mouthFrame);
                                    },
                                    onEnd: () => {
                                        state.isSpeaking = false;
                                        state.mouthFrame = 0;
                                        updateMouthDom('B', false, 0);
                                        window.NusantaraAudio.duckForSpeech(false);
                                    },
                                }
                            );
                        } else {
                            window.NusantaraAudio.duckForSpeech(false);
                        }
                    },
                }
            );
        };

        const replayBtn = container.querySelector('[data-host-replay]');
        if (replayBtn) {
            replayBtn.addEventListener('click', speakNow);
        }

        const muteBtn = container.querySelector('[data-host-mute]');
        if (muteBtn) {
            muteBtn.addEventListener('click', function () {
                state.muted = !state.muted;
                if (state.muted) {
                    window.NusantaraTTS.stop();
                    state.isSpeaking = false;
                    state.mouthFrame = 0;
                    window.NusantaraAudio.duckForSpeech(false);
                }
                renderStage(container, config);
            });
        }

        if (window.refreshIcons) window.refreshIcons();

        if (config.autoSpeak && !state.muted && dialogText.trim()) {
            speakNow();
        }
    }

    function hydrateAll() {
        document.querySelectorAll('[data-virtual-hosts-stage]').forEach(function (el) {
            renderStage(el, {
                hostAName: el.dataset.hostAName || 'Kak Raka',
                hostBName: el.dataset.hostBName || 'Bu Nadia',
                speaker: el.dataset.speaker || 'both',
                expression: el.dataset.expression || 'idle',
                dialogText: el.dataset.dialogText || '',
                secondaryDialogText: el.dataset.secondaryDialogText || '',
                ttsRate: Number(el.dataset.ttsRate || 1.0),
                compact: el.dataset.compact === '1',
                autoSpeak: el.dataset.autoSpeak === '1',
            });
        });
    }

    window.NusantaraAudio = new NusantaraAudioEngine();
    window.NusantaraTTS = new NusantaraTtsEngine();
    window.NusantaraHosts = {
        renderStage: renderStage,
        buildHostCharacterHtml: buildHostCharacterHtml,
        hydrateAll: hydrateAll,
    };
})();
