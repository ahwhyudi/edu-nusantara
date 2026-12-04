@extends('layouts.app')

@section('title', $event->title . ' - Ruang Peserta')

@section('content')
<div class="min-h-screen bg-slate-100 flex flex-col">
    <!-- Top Bar -->
    <header class="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div class="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
                <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-display font-bold flex items-center justify-center shrink-0">
                    {{ strtoupper(substr($participant->full_name, 0, 2)) }}
                </div>
                <div class="min-w-0">
                    <div class="font-bold text-sm text-slate-900 truncate">{{ $participant->full_name }}</div>
                    <div class="text-xs text-slate-500 truncate">{{ $participant->institution }} · Kode {{ $event->access_code }}</div>
                </div>
            </div>

            <div class="flex items-center gap-2 shrink-0">
                <div class="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-extrabold">
                    Skor: <span id="my-total-points">0</span> pts
                </div>
                <button id="btn-toggle-tts" type="button" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
                    Suara Host: Mati
                </button>
                <button id="btn-toggle-mute" type="button" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
                    Audio: Aktif
                </button>
                <form action="{{ route('participant.leave') }}" method="POST">
                    @csrf
                    <button type="submit" class="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer">
                        Keluar
                    </button>
                </form>
            </div>
        </div>

        <!-- Mode Navigation -->
        <div class="border-t border-slate-100 bg-slate-50/80">
            <div class="max-w-6xl mx-auto px-4 py-2 flex items-center gap-2 overflow-x-auto">
                <button data-view-tab="auto" class="view-tab-btn px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 text-white cursor-pointer">
                    Sinkron Pemateri
                </button>
                <button data-view-tab="presentation" class="view-tab-btn px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-600 border border-slate-200 cursor-pointer">
                    Materi Slide
                </button>
                <button data-view-tab="quiz" class="view-tab-btn px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-600 border border-slate-200 cursor-pointer">
                    Arena Kuis
                </button>
                <button data-view-tab="game" class="view-tab-btn px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-600 border border-slate-200 cursor-pointer">
                    Coding Game
                </button>
                <button data-view-tab="leaderboard" class="view-tab-btn px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-600 border border-slate-200 cursor-pointer">
                    Papan Peringkat
                </button>
            </div>
        </div>
    </header>

    <!-- Main Stage -->
    <main class="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 space-y-5">
        <div id="virtual-hosts-container"></div>
        <div id="stage-body"></div>
    </main>
</div>

<script id="initial-game-levels" type="application/json">@json($levels)</script>
@endsection

@push('scripts')
<script>
(() => {
    const STATE_URL = @json(route('participant.state'));
    const QUIZ_SUBMIT_URL = @json(route('participant.quiz.submit'));
    const GAME_SUBMIT_URL = @json(route('participant.game.submit'));
    const CSRF_TOKEN = document.querySelector('meta[name="csrf-token"]').content;
    const LEVELS = JSON.parse(document.getElementById('initial-game-levels').textContent || '[]');
    const PARTICIPANT_ID = @json($participant->id);

    let state = null;
    let manualTab = 'auto';
    let lastQuizQuestionId = null;
    let selectedQuizOption = '';
    let quizSubmitting = false;
    let quizResultOverride = null;

    // Coding game local builder state
    let selectedLevelId = 'level-1';
    let programBlocks = [];
    let activeLoopId = null;
    let gameRunning = false;
    let gameStepIndex = -1;
    let gameSimSteps = [];
    let gameFeedback = null;
    let levelStartedAt = Date.now();

    const btnTts = document.getElementById('btn-toggle-tts');
    const btnMute = document.getElementById('btn-toggle-mute');

    btnTts.addEventListener('click', () => {
        const next = !window.NusantaraTTS.isEnabled();
        window.NusantaraTTS.setEnabled(next);
        btnTts.textContent = next ? 'Suara Host: Aktif' : 'Suara Host: Mati';
        btnTts.className = next
            ? 'px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer'
            : 'px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer';
    });

    btnMute.addEventListener('click', () => {
        const next = !window.NusantaraAudio.isMuted();
        window.NusantaraAudio.setMuted(next);
        btnMute.textContent = next ? 'Audio: Dibisukan' : 'Audio: Aktif';
    });

    document.querySelectorAll('.view-tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            manualTab = btn.dataset.viewTab;
            document.querySelectorAll('.view-tab-btn').forEach((b) => {
                b.className = b === btn
                    ? 'view-tab-btn px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 text-white cursor-pointer'
                    : 'view-tab-btn px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-600 border border-slate-200 cursor-pointer';
            });
            renderStage();
        });
    });

    function esc(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function countBlocks(blocks) {
        let total = 0;
        for (const b of blocks) {
            total += 1;
            if (b.type === 'LOOP' && Array.isArray(b.children)) {
                total += countBlocks(b.children);
            }
        }
        return total;
    }

    function flattenCommands(blocks, depth = 0) {
        if (depth > 3) return [];
        const out = [];
        for (const b of blocks) {
            if (b.type === 'LOOP') {
                const rep = Math.max(1, Math.min(8, Number(b.repeatCount || 2)));
                const inner = flattenCommands(b.children || [], depth + 1);
                for (let i = 0; i < rep; i++) {
                    for (const c of inner) {
                        out.push(c);
                        if (out.length >= 200) return out;
                    }
                }
            } else {
                out.push(b.type);
                if (out.length >= 200) return out;
            }
        }
        return out;
    }

    function simulateLocal(level, blocks) {
        const turnLeft = { N: 'W', W: 'S', S: 'E', E: 'N' };
        const turnRight = { N: 'E', E: 'S', S: 'W', W: 'N' };
        const delta = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } };
        const obsSet = new Set((level.obstacles || []).map(o => `${o.x},${o.y}`));
        const commands = flattenCommands(blocks);
        let x = level.start.x;
        let y = level.start.y;
        let dir = level.startDir;
        const steps = [];

        if (countBlocks(blocks) === 0) return { success: false, reason: 'Tambahkan minimal 1 blok perintah terlebih dahulu.', steps };
        if (countBlocks(blocks) > level.maxBlocks) return { success: false, reason: `Maksimal ${level.maxBlocks} blok pada level ini.`, steps };
        if (level.requireLoop && !blocks.some(b => b.type === 'LOOP' && (b.children || []).length > 0)) {
            return { success: false, reason: 'Level ini wajib menggunakan blok Ulangi (LOOP).', steps };
        }

        for (const action of commands) {
            if (action === 'TURN_LEFT') {
                dir = turnLeft[dir];
                steps.push({ x, y, dir });
            } else if (action === 'TURN_RIGHT') {
                dir = turnRight[dir];
                steps.push({ x, y, dir });
            } else {
                const mult = action === 'MOVE_BACKWARD' ? -1 : 1;
                const nx = x + delta[dir].x * mult;
                const ny = y + delta[dir].y * mult;
                if (nx < 0 || ny < 0 || nx >= level.gridSize || ny >= level.gridSize) {
                    return { success: false, reason: 'Robot keluar dari batas arena!', steps };
                }
                if (obsSet.has(`${nx},${ny}`)) {
                    steps.push({ x: nx, y: ny, dir });
                    return { success: false, reason: 'Robot menabrak rintangan!', steps };
                }
                x = nx;
                y = ny;
                steps.push({ x, y, dir });
                if (x === level.goal.x && y === level.goal.y) {
                    return { success: true, reason: 'Tujuan tercapai!', steps };
                }
            }
        }
        return { success: false, reason: 'Robot belum mencapai bendera tujuan.', steps };
    }

    async function fetchState() {
        try {
            const res = await fetch(STATE_URL, { headers: { Accept: 'application/json' } });
            if (!res.ok) return;
            const nextState = await res.json();
            state = nextState;

            const myEntry = (state.leaderboard || []).find(e => Number(e.participant_id) === Number(PARTICIPANT_ID));
            document.getElementById('my-total-points').textContent = myEntry ? myEntry.total_points : 0;

            if (state.liveSession && state.liveSession.active_question_id !== lastQuizQuestionId) {
                lastQuizQuestionId = state.liveSession.active_question_id;
                selectedQuizOption = '';
                quizResultOverride = null;
            }

            if (state.liveSession) {
                const track = state.liveSession.music_track || state.liveSession.mode;
                const asset = state.audioAssets ? state.audioAssets[track] : null;
                window.NusantaraAudio.syncTrack(asset, !!state.liveSession.music_enabled);

                if (state.liveSession.host_dialog_text) {
                    window.NusantaraTTS.speak(
                        state.liveSession.host_dialog_text,
                        state.liveSession.host_speaker || 'A',
                        state.settings?.default_tts_rate || 1.0
                    );
                }
            }

            renderHosts();
            if (!gameRunning) renderStage();
        } catch (err) {
            console.error(err);
        }
    }

    function renderHosts() {
        if (!state || !state.liveSession) return;
        const ls = state.liveSession;
        const st = state.settings || {};
        document.getElementById('virtual-hosts-container').innerHTML = window.renderVirtualHostsHtml({
            speaker: ls.host_speaker || 'both',
            expression: ls.host_expression || 'happy',
            dialogText: ls.host_dialog_text || '',
            hostAName: st.host_a_name || 'Kak Raka',
            hostBName: st.host_b_name || 'Bu Nadia',
        });
    }

    function renderPresentation(slide) {
        if (!slide) {
            return `<div class="bg-white rounded-3xl p-10 text-center border border-slate-200 shadow-sm text-slate-500">Belum ada slide presentasi yang ditayangkan.</div>`;
        }
        if (slide.render_mode === 'image_slide' && slide.image_url) {
            return `
                <div class="bg-slate-900 rounded-3xl overflow-hidden shadow-xl border border-slate-800">
                    <img src="${esc(slide.image_url)}" alt="${esc(slide.title)}" class="w-full max-h-[70vh] object-contain mx-auto bg-slate-950">
                    <div class="px-6 py-4 bg-slate-900/95 text-white flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <div class="text-xs font-bold text-indigo-300">${esc(slide.module_title || 'Materi Presentasi')}</div>
                            <div class="font-bold text-base">${esc(slide.title)}</div>
                        </div>
                        ${slide.attachment_url ? `<a href="${esc(slide.attachment_url)}" target="_blank" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white">${esc(slide.attachment_label || 'Unduh Materi')}</a>` : ''}
                    </div>
                </div>
            `;
        }

        return `
            <div class="rounded-3xl p-8 sm:p-10 shadow-xl border border-slate-200 min-h-[380px] flex flex-col justify-between" style="background:${esc(slide.bg_color || '#1E1B4B')}; color:${esc(slide.text_color || '#FFFFFF')}">
                <div class="space-y-4">
                    ${slide.module_title ? `<span class="inline-block px-3 py-1 rounded-full bg-white/15 text-xs font-bold">${esc(slide.module_title)}</span>` : ''}
                    <h2 class="font-display text-3xl sm:text-4xl font-bold leading-tight">${esc(slide.title)}</h2>
                    ${slide.subtitle ? `<p class="text-lg opacity-85 font-medium">${esc(slide.subtitle)}</p>` : ''}
                    <div class="grid md:grid-cols-12 gap-6 items-center pt-2">
                        <div class="${slide.image_url ? 'md:col-span-7' : 'md:col-span-12'} whitespace-pre-line text-base leading-relaxed opacity-95">${esc(slide.body_text)}</div>
                        ${slide.image_url ? `<div class="md:col-span-5"><img src="${esc(slide.image_url)}" class="w-full rounded-2xl shadow-lg object-cover max-h-72"></div>` : ''}
                    </div>
                </div>
                ${slide.attachment_url ? `<div class="pt-6"><a href="${esc(slide.attachment_url)}" target="_blank" class="inline-flex px-4 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-xs font-bold">${esc(slide.attachment_label || 'Unduh Lampiran')}</a></div>` : ''}
            </div>
        `;
    }

    function renderQuiz() {
        const ls = state.liveSession;
        const q = state.activeQuestion;
        const existing = quizResultOverride || state.existingAnswer;

        if (!q) {
            return `<div class="bg-white rounded-3xl p-10 text-center border border-slate-200 shadow-sm text-slate-500">Pemateri belum memilih soal kuis aktif.</div>`;
        }

        if (ls.quiz_state === 'idle' && !existing) {
            return `
                <div class="bg-white rounded-3xl p-10 text-center border border-slate-200 shadow-sm space-y-3">
                    <div class="text-xs font-bold uppercase tracking-wider text-indigo-600">Arena Kuis Interaktif</div>
                    <h2 class="font-display text-2xl font-bold text-slate-900">Bersiap! Soal Kuis Akan Segera Dibuka</h2>
                    <p class="text-sm text-slate-600">Tunggu aba-aba dari pemateri untuk mulai menjawab.</p>
                </div>
            `;
        }

        if (ls.quiz_state === 'countdown') {
            return `
                <div class="bg-gradient-to-br from-violet-700 to-indigo-900 text-white rounded-3xl p-12 text-center shadow-xl space-y-4">
                    <div class="text-sm font-bold uppercase tracking-widest text-amber-300">Hitung Mundur</div>
                    <div class="font-display text-6xl font-bold animate-bounce">SIAP!</div>
                    <p class="text-indigo-100 text-sm">Fokus pada layar, soal akan segera terbuka.</p>
                </div>
            `;
        }

        const nowMs = Date.now();
        const elapsedSec = ls.quiz_started_at_ms ? Math.max(0, Math.floor((nowMs - ls.quiz_started_at_ms) / 1000)) : 0;
        const remainingSec = Math.max(0, Number(q.duration_seconds || 25) - elapsedSec);

        let bodyHtml = '';
        if (existing) {
            const ans = existing.answer || existing;
            const correctAns = q.correct_answer || existing.correct_answer || '';
            const explanation = q.explanation || existing.explanation || '';
            bodyHtml = `
                <div class="rounded-2xl p-6 ${ans.is_correct ? 'bg-emerald-50 border border-emerald-200' : 'bg-rose-50 border border-rose-200'} space-y-3">
                    <div class="flex items-center justify-between">
                        <span class="font-display font-bold text-xl ${ans.is_correct ? 'text-emerald-800' : 'text-rose-800'}">
                            ${ans.is_correct ? 'Jawaban Anda Benar!' : 'Jawaban Belum Tepat'}
                        </span>
                        <span class="px-3 py-1 rounded-xl bg-white font-extrabold text-sm text-slate-900 shadow-sm">
                            +${ans.total_points} poin (Bonus Kecepatan: +${ans.speed_bonus})
                        </span>
                    </div>
                    <div class="text-sm text-slate-700">Jawaban Anda: <strong>${esc(ans.answer)}</strong></div>
                    ${correctAns ? `<div class="text-sm text-slate-800">Kunci Jawaban: <strong>${esc(correctAns)}</strong></div>` : ''}
                    ${explanation ? `<div class="text-xs text-slate-600 bg-white/80 rounded-xl p-3 border border-slate-200">${esc(explanation)}</div>` : ''}
                </div>
            `;
        } else if (ls.quiz_state === 'closed') {
            bodyHtml = `
                <div class="rounded-2xl p-6 bg-slate-100 border border-slate-200 space-y-2">
                    <div class="font-bold text-slate-800">Waktu menjawab untuk soal ini telah ditutup.</div>
                    ${q.correct_answer ? `<div class="text-sm text-emerald-700 font-semibold">Jawaban Benar: ${esc(q.correct_answer)}</div>` : ''}
                    ${q.explanation ? `<p class="text-xs text-slate-600">${esc(q.explanation)}</p>` : ''}
                </div>
            `;
        } else if (q.type === 'short_answer') {
            bodyHtml = `
                <div class="space-y-3">
                    <input id="short-answer-input" type="text" placeholder="Ketik jawaban singkat Anda..." value="${esc(selectedQuizOption)}" class="w-full px-4 py-3.5 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500">
                    <button id="btn-submit-short" type="button" class="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm cursor-pointer">
                        Kirim Jawaban
                    </button>
                </div>
            `;
        } else {
            const opts = Array.isArray(q.options) ? q.options : [];
            const colors = ['bg-indigo-600 hover:bg-indigo-700', 'bg-emerald-600 hover:bg-emerald-700', 'bg-amber-500 hover:bg-amber-600', 'bg-rose-600 hover:bg-rose-700'];
            bodyHtml = `
                <div class="grid sm:grid-cols-2 gap-3">
                    ${opts.map((opt, idx) => `
                        <button type="button" data-quiz-option="${esc(opt)}" class="quiz-option-btn p-4 rounded-2xl ${colors[idx % colors.length]} text-white font-bold text-left shadow-md transition transform active:scale-95 cursor-pointer flex items-center gap-3">
                            <span class="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center font-mono text-sm shrink-0">${String.fromCharCode(65 + idx)}</span>
                            <span>${esc(opt)}</span>
                        </button>
                    `).join('')}
                </div>
            `;
        }

        return `
            <div class="bg-white rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-200 space-y-6">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <span class="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">
                        Poin Dasar: ${q.base_points} · Bonus Kecepatan maks +${q.max_speed_bonus}
                    </span>
                    <span class="px-3.5 py-1.5 rounded-xl ${remainingSec <= 5 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-800'} font-mono text-sm font-extrabold">
                        Sisa Waktu: ${remainingSec} dtk
                    </span>
                </div>
                <h2 class="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-snug">${esc(q.prompt)}</h2>
                ${bodyHtml}
            </div>
        `;
    }

    function renderCodingGame() {
        const cfg = state.gameConfig || { enabled_levels: ['level-1','level-2','level-3','level-4','level-5'], base_level_points: 150, efficiency_bonus: 50 };
        const enabledSet = new Set(cfg.enabled_levels || []);
        const level = LEVELS.find(l => l.id === selectedLevelId) || LEVELS[0];
        const doneMap = state.gameResults || {};
        const doneResult = doneMap[level.id];

        const activeStep = gameStepIndex >= 0 && gameSimSteps[gameStepIndex]
            ? gameSimSteps[gameStepIndex]
            : { x: level.start.x, y: level.start.y, dir: level.startDir };

        const dirArrow = { N: '↑', E: '→', S: '↓', W: '←' }[activeStep.dir] || '→';
        const obsSet = new Set((level.obstacles || []).map(o => `${o.x},${o.y}`));

        let gridCells = '';
        for (let y = 0; y < level.gridSize; y++) {
            for (let x = 0; x < level.gridSize; x++) {
                const isRobot = activeStep.x === x && activeStep.y === y;
                const isGoal = level.goal.x === x && level.goal.y === y;
                const isObs = obsSet.has(`${x},${y}`);
                let cls = 'bg-slate-100 border-slate-200';
                let content = '';
                if (isObs) {
                    cls = 'bg-slate-800 border-slate-900 text-white';
                    content = '🧱';
                } else if (isGoal) {
                    cls = 'bg-emerald-100 border-emerald-400';
                    content = '🏁';
                }
                if (isRobot) {
                    cls = 'bg-indigo-600 border-indigo-400 text-white shadow-lg';
                    content = `<span class="font-bold text-lg">🤖${dirArrow}</span>`;
                }
                gridCells += `<div class="aspect-square rounded-xl border ${cls} flex items-center justify-center text-xl select-none transition-all duration-200">${content}</div>`;
            }
        }

        const cmdLabel = {
            MOVE_FORWARD: '⬆️ Maju',
            TURN_LEFT: '↩️ Belok Kiri',
            TURN_RIGHT: '↪️ Belok Kanan',
            MOVE_BACKWARD: '⬇️ Mundur',
            LOOP: '🔁 Ulangi (LOOP)',
        };

        const renderBlockList = (blocks, isChild = false) => blocks.map((b) => {
            if (b.type === 'LOOP') {
                const isTarget = activeLoopId === b.id;
                return `
                    <div class="p-3 rounded-xl border-2 ${isTarget ? 'border-amber-400 bg-amber-50' : 'border-violet-200 bg-violet-50'} space-y-2">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-xs font-extrabold text-violet-900">🔁 Ulangi ${b.repeatCount}x</span>
                            <div class="flex items-center gap-1">
                                <button type="button" data-loop-select="${b.id}" class="px-2 py-1 rounded-md text-[11px] font-bold ${isTarget ? 'bg-amber-400 text-slate-950' : 'bg-white text-violet-700 border border-violet-200'} cursor-pointer">
                                    ${isTarget ? 'Mengisi Loop' : 'Isi Blok'}
                                </button>
                                <button type="button" data-loop-inc="${b.id}" class="px-2 py-1 rounded-md bg-white border border-violet-200 text-xs font-bold cursor-pointer">+1</button>
                                <button type="button" data-remove-block="${b.id}" class="px-2 py-1 rounded-md bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer">✕</button>
                            </div>
                        </div>
                        <div class="pl-3 border-l-2 border-violet-300 space-y-1.5">
                            ${(b.children || []).length ? renderBlockList(b.children, true) : '<div class="text-[11px] text-violet-500 italic">Klik perintah di palet untuk mengisi LOOP ini...</div>'}
                        </div>
                    </div>
                `;
            }
            return `
                <div class="px-3 py-2 rounded-xl ${isChild ? 'bg-white' : 'bg-slate-50'} border border-slate-200 flex items-center justify-between text-xs font-bold text-slate-800">
                    <span>${cmdLabel[b.type] || b.type}</span>
                    <button type="button" data-remove-block="${b.id}" class="text-rose-500 hover:text-rose-700 font-bold cursor-pointer">✕</button>
                </div>
            `;
        }).join('');

        return `
            <div class="space-y-4">
                <!-- Level Pills -->
                <div class="flex flex-wrap gap-2">
                    ${LEVELS.filter(l => enabledSet.has(l.id)).map(l => {
                        const completed = !!doneMap[l.id];
                        const active = l.id === level.id;
                        return `
                            <button type="button" data-level-id="${l.id}" class="level-pick-btn px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${active ? 'bg-indigo-600 text-white border-indigo-600 shadow' : completed ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-white text-slate-700 border-slate-200'}">
                                Level ${l.number}: ${esc(l.title)} ${completed ? '⭐' + doneMap[l.id].stars : ''}
                            </button>
                        `;
                    }).join('')}
                </div>

                <div class="grid lg:grid-cols-12 gap-5">
                    <!-- Grid Board -->
                    <div class="lg:col-span-6 bg-white rounded-3xl p-5 border border-slate-200 shadow-sm space-y-4">
                        <div class="flex items-start justify-between gap-2">
                            <div>
                                <div class="text-xs font-bold text-indigo-600">Level ${level.number} · Optimal ${level.optimalBlocks} blok (Maks ${level.maxBlocks})</div>
                                <h3 class="font-display text-xl font-bold text-slate-900">${esc(level.title)}</h3>
                                <p class="text-xs text-slate-500 mt-0.5">${esc(level.hint)}</p>
                            </div>
                            ${doneResult ? `<span class="px-3 py-1 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-extrabold">Selesai · +${doneResult.points_awarded} pts</span>` : ''}
                        </div>

                        <div class="grid gap-1.5 max-w-md mx-auto" style="grid-template-columns: repeat(${level.gridSize}, minmax(0, 1fr));">
                            ${gridCells}
                        </div>

                        ${gameFeedback ? `
                            <div class="p-3.5 rounded-xl text-xs font-bold ${gameFeedback.ok ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}">
                                ${esc(gameFeedback.message)}
                            </div>
                        ` : ''}
                    </div>

                    <!-- Block Builder -->
                    <div class="lg:col-span-6 bg-white rounded-3xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between gap-4">
                        <div class="space-y-4">
                            <div>
                                <div class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Palet Blok Perintah (${countBlocks(programBlocks)}/${level.maxBlocks} blok)</div>
                                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                    <button type="button" data-add-cmd="MOVE_FORWARD" class="add-cmd-btn px-3 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold cursor-pointer">⬆️ Maju</button>
                                    <button type="button" data-add-cmd="TURN_LEFT" class="add-cmd-btn px-3 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold cursor-pointer">↩️ Belok Kiri</button>
                                    <button type="button" data-add-cmd="TURN_RIGHT" class="add-cmd-btn px-3 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold cursor-pointer">↪️ Belok Kanan</button>
                                    <button type="button" data-add-cmd="MOVE_BACKWARD" class="add-cmd-btn px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer">⬇️ Mundur</button>
                                    <button type="button" data-add-cmd="LOOP" class="add-cmd-btn sm:col-span-2 px-3 py-2.5 rounded-xl bg-violet-100 hover:bg-violet-200 text-violet-900 text-xs font-extrabold cursor-pointer">🔁 + Blok LOOP (Ulangi)</button>
                                </div>
                                ${activeLoopId ? `<div class="mt-2 flex items-center justify-between text-xs bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 text-amber-900 font-semibold"><span>Menambahkan perintah ke dalam LOOP aktif</span><button type="button" id="btn-exit-loop" class="underline font-bold cursor-pointer">Selesai Isi Loop</button></div>` : ''}
                            </div>

                            <div>
                                <div class="flex items-center justify-between mb-2">
                                    <span class="text-xs font-bold uppercase tracking-wider text-slate-500">Susunan Algoritma Anda</span>
                                    <button type="button" id="btn-clear-blocks" class="text-xs font-bold text-rose-600 hover:underline cursor-pointer">Bersihkan</button>
                                </div>
                                <div class="space-y-2 max-h-64 overflow-y-auto pr-1">
                                    ${programBlocks.length ? renderBlockList(programBlocks) : '<div class="p-6 text-center rounded-2xl border border-dashed border-slate-300 text-xs text-slate-400">Belum ada blok perintah. Klik tombol di palet di atas untuk menyusun langkah robot.</div>'}
                                </div>
                            </div>
                        </div>

                        <button type="button" id="btn-run-program" ${gameRunning ? 'disabled' : ''} class="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-sm shadow-lg transition cursor-pointer disabled:opacity-50">
                            ${gameRunning ? 'Menjalankan Simulasi...' : '▶ Jalankan & Verifikasi Skor'}
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    function renderLeaderboard() {
        const list = state.leaderboard || [];
        return `
            <div class="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-5">
                <div class="flex items-center justify-between">
                    <h2 class="font-display text-2xl font-bold text-slate-900">Papan Peringkat Langsung</h2>
                    <span class="text-xs font-bold text-slate-500">${list.length} peserta tercatat</span>
                </div>
                <div class="overflow-x-auto">
                    <table class="w-full text-left text-sm">
                        <thead class="text-xs uppercase text-slate-500 border-b border-slate-200">
                            <tr>
                                <th class="py-3 px-3">#</th>
                                <th class="py-3 px-3">Peserta</th>
                                <th class="py-3 px-3 text-right">Kuis</th>
                                <th class="py-3 px-3 text-right">Bonus Cepat</th>
                                <th class="py-3 px-3 text-right">Coding Game</th>
                                <th class="py-3 px-3 text-right">Total</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                            ${list.map((row, idx) => {
                                const isMe = Number(row.participant_id) === Number(PARTICIPANT_ID);
                                return `
                                    <tr class="${isMe ? 'bg-indigo-50/80 font-bold' : ''}">
                                        <td class="py-3 px-3 font-mono font-bold">${idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}</td>
                                        <td class="py-3 px-3">
                                            <div class="text-slate-900">${esc(row.full_name)} ${isMe ? '<span class="text-xs text-indigo-600">(Anda)</span>' : ''}</div>
                                            <div class="text-xs text-slate-500">${esc(row.institution)}</div>
                                        </td>
                                        <td class="py-3 px-3 text-right font-mono">${row.quiz_points}</td>
                                        <td class="py-3 px-3 text-right font-mono text-amber-600">+${row.speed_bonus_total}</td>
                                        <td class="py-3 px-3 text-right font-mono text-emerald-700">${row.game_points}</td>
                                        <td class="py-3 px-3 text-right font-mono font-extrabold text-indigo-700">${row.total_points}</td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function renderStage() {
        if (!state || !state.liveSession) return;
        const ls = state.liveSession;
        const activeView = manualTab === 'auto' ? ls.mode : manualTab;
        const body = document.getElementById('stage-body');

        if (activeView === 'presentation') {
            body.innerHTML = renderPresentation(state.activeSlide);
        } else if (activeView === 'quiz') {
            body.innerHTML = renderQuiz();
            bindQuizEvents();
        } else if (activeView === 'game') {
            body.innerHTML = renderCodingGame();
            bindGameEvents();
        } else if (activeView === 'leaderboard') {
            body.innerHTML = renderLeaderboard();
        } else if (activeView === 'closing') {
            body.innerHTML = `
                <div class="bg-gradient-to-br from-indigo-900 to-violet-900 text-white rounded-3xl p-10 text-center shadow-xl space-y-3">
                    <h2 class="font-display text-3xl font-bold">Terima Kasih Atas Partisipasi Anda!</h2>
                    <p class="text-indigo-100 max-w-xl mx-auto">Sesi pelatihan telah selesai. Silakan cek papan peringkat akhir untuk melihat pencapaian terbaik hari ini.</p>
                </div>
            `;
        } else {
            body.innerHTML = `
                <div class="bg-white rounded-3xl p-10 text-center border border-slate-200 shadow-sm space-y-3">
                    <div class="inline-flex px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold">Ruang Tunggu Aktif</div>
                    <h2 class="font-display text-2xl font-bold text-slate-900">Menunggu Pemateri Memulai Sesi</h2>
                    <p class="text-sm text-slate-600">Layar akan berpindah otomatis begitu pemateri menayangkan slide, membuka kuis, atau memulai Coding Game.</p>
                </div>
            `;
        }
    }

    function bindQuizEvents() {
        document.querySelectorAll('.quiz-option-btn').forEach((btn) => {
            btn.addEventListener('click', () => submitQuiz(btn.dataset.quizOption));
        });
        const shortBtn = document.getElementById('btn-submit-short');
        if (shortBtn) {
            shortBtn.addEventListener('click', () => {
                const val = document.getElementById('short-answer-input')?.value || '';
                if (val.trim()) submitQuiz(val.trim());
            });
        }
    }

    async function submitQuiz(answerText) {
        if (quizSubmitting || !state?.activeQuestion) return;
        quizSubmitting = true;
        window.NusantaraAudio.playSfx('click');
        try {
            const res = await fetch(QUIZ_SUBMIT_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-CSRF-TOKEN': CSRF_TOKEN,
                },
                body: JSON.stringify({
                    question_id: state.activeQuestion.id,
                    answer: answerText,
                }),
            });
            const data = await res.json();
            if (res.ok || res.status === 409) {
                quizResultOverride = data;
                if (data.answer?.is_correct) window.NusantaraAudio.playSfx('correct');
                else window.NusantaraAudio.playSfx('wrong');
                await fetchState();
            } else {
                alert(data.message || 'Gagal mengirim jawaban.');
            }
        } finally {
            quizSubmitting = false;
        }
    }

    function removeBlockById(blocks, id) {
        return blocks.filter(b => b.id !== id).map(b => {
            if (b.type === 'LOOP' && Array.isArray(b.children)) {
                return { ...b, children: removeBlockById(b.children, id) };
            }
            return b;
        });
    }

    function bindGameEvents() {
        document.querySelectorAll('.level-pick-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                selectedLevelId = btn.dataset.levelId;
                programBlocks = [];
                activeLoopId = null;
                gameStepIndex = -1;
                gameSimSteps = [];
                gameFeedback = null;
                levelStartedAt = Date.now();
                renderStage();
            });
        });

        document.querySelectorAll('.add-cmd-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const type = btn.dataset.addCmd;
                const newBlock = {
                    id: 'b_' + Math.random().toString(36).slice(2, 9),
                    type,
                    ...(type === 'LOOP' ? { repeatCount: 3, children: [] } : {}),
                };
                if (activeLoopId && type !== 'LOOP') {
                    programBlocks = programBlocks.map(b => b.id === activeLoopId ? { ...b, children: [...(b.children || []), newBlock] } : b);
                } else {
                    programBlocks.push(newBlock);
                    if (type === 'LOOP') activeLoopId = newBlock.id;
                }
                window.NusantaraAudio.playSfx('click');
                renderStage();
            });
        });

        document.querySelectorAll('[data-loop-select]').forEach(btn => {
            btn.addEventListener('click', () => {
                activeLoopId = activeLoopId === btn.dataset.loopSelect ? null : btn.dataset.loopSelect;
                renderStage();
            });
        });

        document.querySelectorAll('[data-loop-inc]').forEach(btn => {
            btn.addEventListener('click', () => {
                programBlocks = programBlocks.map(b => b.id === btn.dataset.loopInc
                    ? { ...b, repeatCount: b.repeatCount >= 6 ? 2 : (b.repeatCount || 2) + 1 }
                    : b);
                renderStage();
            });
        });

        document.querySelectorAll('[data-remove-block]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (activeLoopId === btn.dataset.removeBlock) activeLoopId = null;
                programBlocks = removeBlockById(programBlocks, btn.dataset.removeBlock);
                renderStage();
            });
        });

        document.getElementById('btn-exit-loop')?.addEventListener('click', () => {
            activeLoopId = null;
            renderStage();
        });

        document.getElementById('btn-clear-blocks')?.addEventListener('click', () => {
            programBlocks = [];
            activeLoopId = null;
            gameStepIndex = -1;
            gameSimSteps = [];
            gameFeedback = null;
            renderStage();
        });

        document.getElementById('btn-run-program')?.addEventListener('click', async () => {
            if (gameRunning) return;
            const level = LEVELS.find(l => l.id === selectedLevelId) || LEVELS[0];
            const sim = simulateLocal(level, programBlocks);
            gameSimSteps = sim.steps;
            gameStepIndex = -1;
            gameFeedback = null;
            gameRunning = true;
            renderStage();

            for (let i = 0; i < sim.steps.length; i++) {
                gameStepIndex = i;
                window.NusantaraAudio.playSfx('click');
                renderStage();
                await new Promise(r => setTimeout(r, 260));
            }

            if (!sim.success) {
                gameRunning = false;
                window.NusantaraAudio.playSfx('wrong');
                gameFeedback = { ok: false, message: sim.reason };
                renderStage();
                return;
            }

            try {
                const elapsedMs = Math.max(1000, Date.now() - levelStartedAt);
                const res = await fetch(GAME_SUBMIT_URL, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                        'X-CSRF-TOKEN': CSRF_TOKEN,
                    },
                    body: JSON.stringify({
                        level_id: level.id,
                        blocks: programBlocks,
                        elapsed_ms: elapsedMs,
                    }),
                });
                const data = await res.json();
                if (res.ok) {
                    window.NusantaraAudio.playSfx('victory');
                    gameFeedback = {
                        ok: true,
                        message: `Hebat! Level selesai dengan ${data.result.stars} bintang (+${data.result.points_awarded} poin).`,
                    };
                } else if (res.status === 409) {
                    gameFeedback = { ok: true, message: data.message || 'Skor level ini sudah tercatat sebelumnya.' };
                } else {
                    window.NusantaraAudio.playSfx('wrong');
                    gameFeedback = { ok: false, message: data.message || 'Gagal memverifikasi skor di server.' };
                }
            } catch (e) {
                gameFeedback = { ok: false, message: 'Gagal terhubung ke server lokal.' };
            } finally {
                gameRunning = false;
                await fetchState();
            }
        });
    }

    fetchState();
    setInterval(fetchState, 1500);
})();
</script>
@endpush
