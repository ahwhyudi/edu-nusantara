@extends('layouts.app')

@section('title', $event->title . ' — Ruang Peserta')

@section('content')
@php
    $isDemo = strtoupper($event->access_code) === 'DEMO26';
@endphp
<div class="min-h-screen bg-slate-50 flex flex-col">
    {{-- Sticky White Header (1:1 ParticipantFlow step 'room') --}}
    <header class="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div class="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
            <div class="min-w-0">
                <div class="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
                    {{ $participant->full_name }}
                </div>
                <div class="flex items-center gap-1.5 text-xs text-slate-500 truncate">
                    <span class="truncate">{{ $participant->institution ?: 'Peserta' }}</span>
                    <span>&middot;</span>
                    <span id="conn-badge" class="inline-flex items-center gap-1 text-emerald-600 font-medium shrink-0">
                        <i data-lucide="wifi" class="w-3.5 h-3.5"></i>
                        Terhubung
                    </span>
                </div>
            </div>

            <div class="flex items-center gap-2 shrink-0">
                <div class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs sm:text-sm font-bold font-mono-nums whitespace-nowrap">
                    <i data-lucide="award" class="w-4 h-4 text-amber-500"></i>
                    <span id="hdr-points">0</span> Poin
                </div>

                <button
                    type="button"
                    id="btn-music-toggle"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap"
                >
                    <i data-lucide="volume-x" class="w-3.5 h-3.5" id="music-icon"></i>
                    <span class="hidden sm:inline" id="music-label">Musik Mati</span>
                </button>

                <form method="POST" action="{{ route('participant.leave') }}">
                    @csrf
                    <button
                        type="submit"
                        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-xs font-medium text-slate-600 whitespace-nowrap transition-colors"
                    >
                        <i data-lucide="log-out" class="w-3.5 h-3.5"></i>
                        <span class="hidden sm:inline">Keluar</span>
                    </button>
                </form>
            </div>
        </div>
    </header>

    {{-- Main Workspace --}}
    <main class="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
        {{-- DEMO26 Preview Mode Switcher Bar --}}
        @if($isDemo)
            <div class="bg-blue-50 border border-blue-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="flex items-center gap-2 text-xs sm:text-sm text-blue-900 font-medium">
                    <i data-lucide="sparkles" class="w-4 h-4 text-blue-600 shrink-0"></i>
                    <span>Mode Simulasi Pratinjau (DEMO26) &mdash; coba pindah mode tampilan di bawah ini:</span>
                </div>
                <div class="flex flex-wrap items-center gap-1.5" id="demo-switcher">
                    <button type="button" data-demo-mode="sync" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-700 text-white">Ikuti Live</button>
                    <button type="button" data-demo-mode="presentation" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-blue-800 border border-blue-200 hover:bg-blue-100">Presentasi</button>
                    <button type="button" data-demo-mode="quiz" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-blue-800 border border-blue-200 hover:bg-blue-100">Kuis Interaktif</button>
                    <button type="button" data-demo-mode="game" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-blue-800 border border-blue-200 hover:bg-blue-100">Coding Game</button>
                    <button type="button" data-demo-mode="leaderboard" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-blue-800 border border-blue-200 hover:bg-blue-100">Leaderboard</button>
                </div>
            </div>
        @endif

        {{-- Compact Virtual Hosts Stage --}}
        <div id="participant-hosts-slot"></div>

        {{-- Paused Banner --}}
        <div id="paused-banner" class="hidden bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm text-amber-900 font-medium">
            <i data-lucide="pause-circle" class="w-4 h-4 text-amber-600 shrink-0"></i>
            <span>Sesi pelatihan sedang dijeda sementara oleh pemateri. Mohon tunggu hingga dilanjutkan kembali.</span>
        </div>

        {{-- Dynamic Stage Slot --}}
        <section id="stage-slot">
            <div class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-slate-500 text-sm">
                Menghubungkan ke ruang kegiatan real-time...
            </div>
        </section>
    </main>

    {{-- Fullscreen Presentation Modal --}}
    <div id="slide-fullscreen-modal" class="hidden fixed inset-0 z-50 bg-slate-950 flex flex-col">
        <div class="px-5 py-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-white">
            <span id="fs-slide-meta" class="text-xs font-medium text-slate-300">Mode Proyektor</span>
            <button type="button" id="btn-close-fs" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold">
                <i data-lucide="x" class="w-3.5 h-3.5"></i>
                Tutup (Esc)
            </button>
        </div>
        <div id="fs-slide-body" class="flex-1 flex items-center justify-center p-6 overflow-auto"></div>
    </div>
</div>

@push('scripts')
<script>
(function () {
    'use strict';

    const CSRF = document.querySelector('meta[name="csrf-token"]').getAttribute('content');
    const STATE_URL = @json(route('participant.state'));
    const QUIZ_SUBMIT_URL = @json(route('participant.quiz.submit'));
    const GAME_SUBMIT_URL = @json(route('participant.game.submit'));
    const PARTICIPANT_ID = @json($participant->id);
    const IS_DEMO = @json($isDemo);
    const INITIAL_LEVELS = @json($levels);

    const TEMPLATE_LABELS = {
        cover: 'Sampul',
        intro: 'Pengantar',
        main: 'Materi Utama',
        image_explain: 'Gambar & Penjelasan',
        video: 'Video',
        discussion: 'Diskusi',
        reflection: 'Refleksi',
        conclusion: 'Kesimpulan',
    };

    const DIR_ROTATION = { N: 0, E: 90, S: 180, W: 270 };
    const TURN_LEFT = { N: 'W', W: 'S', S: 'E', E: 'N' };
    const TURN_RIGHT = { N: 'E', E: 'S', S: 'W', W: 'N' };
    const DIR_DELTA = {
        N: { x: 0, y: -1 },
        E: { x: 1, y: 0 },
        S: { x: 0, y: 1 },
        W: { x: -1, y: 0 },
    };

    let serverData = null;
    let demoOverrideMode = 'sync';
    let lastHostKey = '';
    let lastStageRenderKey = '';
    let localMusicOn = false;
    let leaderboardLimit = 10;

    // Quiz local state
    let quizSubmitting = false;
    let quizShortInput = '';
    let quizTimerHandle = null;
    let lastCountdownSec = null;

    // Presentation local state (for DEMO26 manual slide step)
    let demoSlideIndex = 0;

    // Coding Game local state
    let gameActiveLevelId = 'level-1';
    let gameBlocks = [];
    let gameTargetLoopId = null;
    let gameRunning = false;
    let gameBotPos = null;
    let gameBotDir = 'E';
    let gameTrail = [];
    let gameFeedback = null;
    let gameLevelStartMs = Date.now();
    let gameSubmitting = false;
    let gameAnimTimers = [];
    let blockSeq = 1;

    const hostsSlot = document.getElementById('participant-hosts-slot');
    const stageSlot = document.getElementById('stage-slot');
    const hdrPoints = document.getElementById('hdr-points');
    const pausedBanner = document.getElementById('paused-banner');
    const connBadge = document.getElementById('conn-badge');
    const fsModal = document.getElementById('slide-fullscreen-modal');
    const fsMeta = document.getElementById('fs-slide-meta');
    const fsBody = document.getElementById('fs-slide-body');

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function toYouTubeEmbed(url) {
        if (!url) return null;
        const m = String(url).match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
        return m ? 'https://www.youtube.com/embed/' + m[1] : null;
    }

    function getActiveMode(data) {
        if (IS_DEMO && demoOverrideMode !== 'sync') return demoOverrideMode;
        return (data.liveSession && data.liveSession.mode) || 'waiting';
    }

    function syncHeaderAndHosts(data) {
        const ls = data.liveSession || {};
        const settings = data.settings || {};
        const lb = Array.isArray(data.leaderboard) ? data.leaderboard : [];
        const me = lb.find((r) => Number(r.participant_id) === Number(PARTICIPANT_ID));
        hdrPoints.textContent = me ? (me.total_points || 0) : 0;

        pausedBanner.classList.toggle('hidden', ls.session_status !== 'paused');

        const mode = getActiveMode(data);
        const dialogs = data.dialogs || {};
        let speaker = ls.host_speaker || 'both';
        let expression = ls.host_expression || 'idle';
        let primaryText = ls.host_dialog_text || '';
        let secondaryText = '';

        if (!primaryText) {
            if (mode === 'quiz' && dialogs.before_quiz) {
                primaryText = dialogs.before_quiz.host_a_line;
                secondaryText = dialogs.before_quiz.host_b_line || '';
                expression = 'encouraging';
            } else if (mode === 'game' && dialogs.coding_game) {
                primaryText = dialogs.coding_game.host_a_line;
                secondaryText = dialogs.coding_game.host_b_line || '';
                expression = 'thinking';
            } else if (mode === 'leaderboard' && dialogs.leaderboard) {
                primaryText = dialogs.leaderboard.host_a_line;
                secondaryText = dialogs.leaderboard.host_b_line || '';
                expression = 'celebrating';
            } else if (mode === 'closing' && dialogs.closing) {
                primaryText = dialogs.closing.host_a_line;
                secondaryText = dialogs.closing.host_b_line || '';
                expression = 'happy';
            } else if (dialogs.opening) {
                primaryText = dialogs.opening.host_a_line;
                secondaryText = dialogs.opening.host_b_line || '';
                expression = 'happy';
            } else {
                primaryText = 'Selamat datang di ruang pelatihan interaktif! Ikuti arahan pemateri di layar ini.';
            }
        }

        const hostKey = [settings.host_a_name, settings.host_b_name, speaker, expression, primaryText, secondaryText].join('|');
        if (hostKey !== lastHostKey) {
            lastHostKey = hostKey;
            window.NusantaraHosts.renderStage(hostsSlot, {
                hostAName: settings.host_a_name || 'Kak Raka',
                hostBName: settings.host_b_name || 'Bu Nadia',
                speaker: speaker,
                expression: expression,
                dialogText: primaryText,
                secondaryDialogText: secondaryText,
                ttsRate: Number(settings.default_tts_rate || 1.0),
                compact: true,
                autoSpeak: false,
            });
        }
    }

    // -------------------------------------------------------------------------
    // Presentation Stage (1:1 PresentationStage.tsx)
    // -------------------------------------------------------------------------
    function buildSlideCanvasHtml(s, isFullscreen) {
        const slideImg = s.image_url || s.slide_image_url;
        if (s.render_mode === 'image_slide' && slideImg) {
            const isPdfSvg = String(slideImg).toLowerCase().endsWith('.svg')
                && s.attachment_url
                && String(s.attachment_url).toLowerCase().endsWith('.pdf');
            const mediaContent = isPdfSvg
                ? '<object data="' + esc(String(s.attachment_url) + '#page=' + Number(s.page_number || 1) + '&toolbar=0&navpanes=0&view=Fit') + '" type="application/pdf" class="w-full h-full">' +
                      '<img src="' + esc(slideImg) + '" alt="' + esc(s.title) + '" class="w-full h-full object-contain select-none">' +
                  '</object>'
                : '<img src="' + esc(slideImg) + '" alt="' + esc(s.title) + '" class="w-full h-full object-contain select-none">';

            return '<div class="space-y-3 w-full">' +
                '<div class="' + (isFullscreen ? 'w-full max-w-6xl mx-auto' : 'w-full') + ' aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-200">' +
                    mediaContent +
                '</div>' +
                (!isFullscreen && s.attachment_url
                    ? '<div class="flex items-center justify-between gap-3 px-1">' +
                          '<span class="text-xs font-medium text-slate-600 truncate">' + esc(s.title) + '</span>' +
                          '<a href="' + esc(s.attachment_url) + '" target="_blank" rel="noopener noreferrer" download class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0">' +
                              '<i data-lucide="file-text" class="w-3.5 h-3.5"></i>' + esc(s.attachment_label || 'Unduh File Asli') +
                          '</a>' +
                      '</div>'
                    : '') +
            '</div>';
        }
        const bg = s.bg_color || '#1E1B4B';
        const fg = s.text_color || '#FFFFFF';
        const yt = toYouTubeEmbed(s.video_url);
        const hasMedia = Boolean(s.image_url || s.video_url);
        const isCover = s.template === 'cover' && !hasMedia;

        const badgeMap = {
            discussion: 'Sesi Diskusi Kelompok',
            reflection: 'Refleksi Pembelajaran',
            conclusion: 'Ringkasan & Kesimpulan',
        };
        const badgeHtml = badgeMap[s.template]
            ? '<span class="inline-block px-3 py-1 rounded-lg bg-white/15 text-xs font-semibold tracking-wide mb-3">' + badgeMap[s.template] + '</span>'
            : '';

        const mediaHtml = yt
            ? '<div class="aspect-video rounded-xl overflow-hidden bg-black shadow-lg"><iframe src="' + esc(yt) + '" class="w-full h-full" allowfullscreen></iframe></div>'
            : s.video_url
            ? '<video src="' + esc(s.video_url) + '" controls class="w-full rounded-xl max-h-80 bg-black"></video>'
            : s.image_url
            ? '<img src="' + esc(s.image_url) + '" alt="' + esc(s.title) + '" class="w-full rounded-xl object-cover max-h-80 shadow-lg">'
            : '';

        return '<div class="' + (isFullscreen ? 'w-full max-w-6xl aspect-video p-10 sm:p-14' : 'w-full min-h-[340px] sm:min-h-[420px] p-7 sm:p-11') + ' rounded-xl flex flex-col justify-center" style="background-color:' + esc(bg) + ';color:' + esc(fg) + '">' +
            (isCover
                ? '<div class="text-center max-w-3xl mx-auto">' +
                      (s.module_title ? '<p class="text-xs sm:text-sm font-semibold uppercase tracking-widest opacity-80 mb-2.5">' + esc(s.module_title) + '</p>' : '') +
                      '<h2 class="font-display ' + (isFullscreen ? 'text-4xl sm:text-5xl' : 'text-2xl sm:text-4xl') + ' font-extrabold leading-tight">' + esc(s.title) + '</h2>' +
                      (s.subtitle ? '<p class="mt-3 text-base sm:text-xl opacity-90">' + esc(s.subtitle) + '</p>' : '') +
                      (s.body_text ? '<div class="mt-5 text-sm sm:text-base opacity-85 whitespace-pre-line leading-relaxed">' + esc(s.body_text) + '</div>' : '') +
                  '</div>'
                : '<div class="grid grid-cols-1 ' + (hasMedia ? 'lg:grid-cols-12' : '') + ' gap-6 sm:gap-8 items-center">' +
                      '<div class="' + (hasMedia ? 'lg:col-span-7' : '') + '">' +
                          badgeHtml +
                          (s.module_title ? '<p class="text-xs font-semibold uppercase tracking-widest opacity-75 mb-1.5">' + esc(s.module_title) + '</p>' : '') +
                          '<h2 class="font-display ' + (isFullscreen ? 'text-3xl sm:text-4xl' : 'text-xl sm:text-3xl') + ' font-extrabold leading-tight">' + esc(s.title) + '</h2>' +
                          (s.subtitle ? '<p class="mt-2 text-sm sm:text-lg opacity-90">' + esc(s.subtitle) + '</p>' : '') +
                          (s.body_text ? '<div class="mt-4 text-sm sm:text-base opacity-90 whitespace-pre-line leading-relaxed">' + esc(s.body_text) + '</div>' : '') +
                      '</div>' +
                      (hasMedia ? '<div class="lg:col-span-5">' + mediaHtml + '</div>' : '') +
                  '</div>') +
        '</div>';
    }

    function renderPresentation(data) {
        const slides = Array.isArray(data.slides) ? data.slides : [];
        if (!slides.length) {
            stageSlot.innerHTML =
                '<div class="bg-white border border-slate-200 rounded-2xl p-10 text-center">' +
                    '<div class="w-12 h-12 mx-auto rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center mb-3"><i data-lucide="presentation" class="w-6 h-6"></i></div>' +
                    '<h3 class="font-display font-bold text-slate-900">Materi Presentasi Belum Tersedia</h3>' +
                    '<p class="text-sm text-slate-500 mt-1">Pemateri sedang menyiapkan slide untuk kegiatan ini.</p>' +
                '</div>';
            window.refreshIcons();
            return;
        }

        let currentSlide = data.activeSlide || slides[0];
        let idx = slides.findIndex((x) => Number(x.id) === Number(currentSlide.id));
        if (idx < 0) idx = 0;

        if (IS_DEMO && demoOverrideMode === 'presentation') {
            idx = Math.max(0, Math.min(slides.length - 1, demoSlideIndex));
            currentSlide = slides[idx];
        }

        const tplLabel = TEMPLATE_LABELS[currentSlide.template] || 'Materi';
        const metaLine = [
            currentSlide.module_title || 'Materi Pelatihan',
            tplLabel,
            'Slide ' + (idx + 1) + ' dari ' + slides.length,
            IS_DEMO && demoOverrideMode === 'presentation' ? 'Pratinjau Lokal' : 'Sinkron Real-Time',
        ].join(' · ');

        stageSlot.innerHTML =
            '<div class="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">' +
                '<div class="flex flex-wrap items-center justify-between gap-3">' +
                    '<p class="text-xs font-semibold text-slate-600">' + esc(metaLine) + '</p>' +
                    '<div class="flex items-center gap-2">' +
                        (IS_DEMO && demoOverrideMode === 'presentation'
                            ? '<button type="button" id="demo-slide-prev" ' + (idx === 0 ? 'disabled' : '') + ' class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"><i data-lucide="chevron-left" class="w-3.5 h-3.5"></i></button>' +
                              '<button type="button" id="demo-slide-next" ' + (idx >= slides.length - 1 ? 'disabled' : '') + ' class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"><i data-lucide="chevron-right" class="w-3.5 h-3.5"></i></button>'
                            : '') +
                        '<button type="button" id="btn-open-fs" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">' +
                            '<i data-lucide="maximize-2" class="w-3.5 h-3.5"></i>Mode Proyektor' +
                        '</button>' +
                    '</div>' +
                '</div>' +
                buildSlideCanvasHtml(currentSlide, false) +
            '</div>';

        const fsBtn = document.getElementById('btn-open-fs');
        if (fsBtn) {
            fsBtn.addEventListener('click', function () {
                fsMeta.textContent = metaLine;
                fsBody.innerHTML = buildSlideCanvasHtml(currentSlide, true);
                fsModal.classList.remove('hidden');
            });
        }
        const prevBtn = document.getElementById('demo-slide-prev');
        const nextBtn = document.getElementById('demo-slide-next');
        if (prevBtn) prevBtn.addEventListener('click', () => { demoSlideIndex = Math.max(0, idx - 1); lastStageRenderKey = ''; renderPresentation(serverData); });
        if (nextBtn) nextBtn.addEventListener('click', () => { demoSlideIndex = Math.min(slides.length - 1, idx + 1); lastStageRenderKey = ''; renderPresentation(serverData); });
        window.refreshIcons();
    }

    // -------------------------------------------------------------------------
    // Quiz Arena (1:1 QuizArena.tsx)
    // -------------------------------------------------------------------------
    function renderQuiz(data) {
        const ls = data.liveSession || {};
        const q = data.activeQuestion;
        const ans = data.existingAnswer;

        if (!q || ls.quiz_state === 'idle') {
            stageSlot.innerHTML =
                '<div class="bg-white border border-slate-200 rounded-2xl p-10 text-center">' +
                    '<div class="w-12 h-12 mx-auto rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3"><i data-lucide="zap" class="w-6 h-6"></i></div>' +
                    '<h3 class="font-display text-lg font-bold text-slate-900">Menunggu Soal Kuis dari Pemateri</h3>' +
                    '<p class="text-sm text-slate-500 mt-1">Pertanyaan akan muncul otomatis di layar ini saat pemateri membuka kuis.</p>' +
                '</div>';
            window.refreshIcons();
            return;
        }

        if (ls.quiz_state === 'countdown') {
            stageSlot.innerHTML =
                '<div class="bg-violet-950 text-white rounded-2xl p-12 sm:p-16 text-center border border-violet-800">' +
                    '<p class="text-xs font-semibold uppercase tracking-widest text-violet-300">Bersiap Menjawab</p>' +
                    '<div class="mt-3 font-mono-nums text-6xl font-extrabold text-amber-400">3.. 2.. 1..</div>' +
                    '<p class="mt-3 text-sm text-violet-200">Jawab cepat dan tepat untuk mendapatkan bonus kecepatan!</p>' +
                '</div>';
            return;
        }

        const totalSec = Number(q.duration_seconds || 20);
        const started = Number(ls.quiz_started_at_ms || 0);
        const elapsedSec = started ? Math.max(0, (Date.now() - started) / 1000) : 0;
        const remSec = ls.quiz_state === 'open' ? Math.max(0, Math.ceil(totalSec - elapsedSec)) : 0;
        const pct = ls.quiz_state === 'open' ? Math.max(0, Math.min(100, ((totalSec - elapsedSec) / totalSec) * 100)) : 0;
        const isUrgent = ls.quiz_state === 'open' && remSec <= 5;

        const opts = Array.isArray(q.options) ? q.options : [];
        const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
        const locked = Boolean(ans) || ls.quiz_state === 'closed' || remSec <= 0 || quizSubmitting;

        let bodyHtml = '';
        if (q.type === 'short_answer') {
            bodyHtml =
                '<form id="quiz-short-form" class="mt-5 flex flex-col sm:flex-row gap-3">' +
                    '<input type="text" id="quiz-short-input" value="' + esc(ans ? ans.answer : quizShortInput) + '" ' + (locked ? 'disabled' : '') + ' placeholder="Ketik jawaban singkat Anda..." class="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600 disabled:bg-slate-100">' +
                    (!locked ? '<button type="submit" class="px-6 py-3 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 whitespace-nowrap">Kirim Jawaban</button>' : '') +
                '</form>';
        } else {
            bodyHtml =
                '<div class="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">' +
                    opts.map(function (opt, i) {
                        const isSelected = ans && ans.answer === opt;
                        const isCorrectOpt = q.correct_answer && q.correct_answer === opt;
                        let cardCls = 'border-slate-200 bg-white hover:border-violet-400 hover:bg-violet-50/40';
                        let badgeCls = 'bg-slate-100 text-slate-700';

                        if (locked) {
                            cardCls = 'border-slate-200 bg-white opacity-75';
                            if (isCorrectOpt) {
                                cardCls = 'border-emerald-500 bg-emerald-50';
                                badgeCls = 'bg-emerald-600 text-white';
                            } else if (isSelected && ans && !ans.is_correct) {
                                cardCls = 'border-rose-400 bg-rose-50';
                                badgeCls = 'bg-rose-600 text-white';
                            } else if (isSelected) {
                                cardCls = 'border-violet-600 bg-violet-50';
                                badgeCls = 'bg-violet-700 text-white';
                            }
                        }

                        return '<button type="button" data-quiz-opt="' + esc(opt) + '" ' + (locked ? 'disabled' : '') + ' class="text-left rounded-xl border p-4 flex items-center gap-3 transition-colors ' + cardCls + '">' +
                            '<span class="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ' + badgeCls + '">' + (letters[i] || (i + 1)) + '</span>' +
                            '<span class="text-sm sm:text-base font-medium text-slate-900 leading-snug">' + esc(opt) + '</span>' +
                        '</button>';
                    }).join('') +
                '</div>';
        }

        let feedbackHtml = '';
        if (ans) {
            const ok = Boolean(ans.is_correct);
            feedbackHtml =
                '<div class="mt-5 rounded-xl border p-4 sm:p-5 ' + (ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900') + '">' +
                    '<div class="flex flex-wrap items-center justify-between gap-2">' +
                        '<div class="flex items-center gap-2 font-display font-bold text-base">' +
                            '<i data-lucide="' + (ok ? 'check-circle-2' : 'x-circle') + '" class="w-5 h-5 ' + (ok ? 'text-emerald-600' : 'text-rose-600') + '"></i>' +
                            (ok ? 'Jawaban Benar!' : 'Belum Tepat') +
                        '</div>' +
                        '<span class="text-xs font-medium opacity-80">Terverifikasi oleh sistem penilaian server</span>' +
                    '</div>' +
                    '<div class="mt-2 flex flex-wrap items-center gap-3 text-sm font-mono-nums font-bold">' +
                        '<span>+' + (ans.total_points || 0) + ' poin</span>' +
                        (ok && ans.speed_bonus > 0 ? '<span class="text-xs font-sans font-semibold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">Bonus Kecepatan +' + ans.speed_bonus + '</span>' : '') +
                    '</div>' +
                    (q.correct_answer ? '<p class="mt-2.5 text-xs sm:text-sm"><span class="font-semibold">Kunci Jawaban:</span> ' + esc(q.correct_answer) + '</p>' : '') +
                    (q.explanation ? '<p class="mt-1 text-xs sm:text-sm opacity-90">' + esc(q.explanation) + '</p>' : '') +
                '</div>';
        } else if (ls.quiz_state === 'closed') {
            feedbackHtml =
                '<div class="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">' +
                    '<p class="font-semibold text-slate-900">Waktu menjawab telah ditutup.</p>' +
                    (q.correct_answer ? '<p class="mt-1"><span class="font-semibold">Kunci Jawaban:</span> ' + esc(q.correct_answer) + '</p>' : '') +
                    (q.explanation ? '<p class="mt-1 text-slate-600">' + esc(q.explanation) + '</p>' : '') +
                '</div>';
        }

        stageSlot.innerHTML =
            '<div class="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">' +
                '<div class="h-1.5 bg-slate-100 w-full">' +
                    '<div id="quiz-progress-bar" class="h-full transition-all duration-300 ' + (isUrgent ? 'bg-rose-600' : 'bg-violet-700') + '" style="width:' + pct.toFixed(1) + '%"></div>' +
                '</div>' +
                '<div class="p-5 sm:p-8">' +
                    '<div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">' +
                        '<p class="text-xs sm:text-sm font-semibold text-violet-700">Pertanyaan ' + ((q.order_index || 0) + 1) + ' &middot; Poin Dasar ' + q.base_points + ' + Bonus hingga ' + q.max_speed_bonus + '</p>' +
                        '<div id="quiz-timer-badge" class="inline-flex items-center gap-1.5 font-mono-nums text-sm sm:text-base font-bold ' + (isUrgent ? 'text-rose-600' : 'text-slate-800') + '">' +
                            '<i data-lucide="clock" class="w-4 h-4"></i>' +
                            '<span>' + (ls.quiz_state === 'closed' ? 'Selesai' : remSec + ' dtk') + '</span>' +
                        '</div>' +
                    '</div>' +
                    '<h2 class="mt-5 font-display text-lg sm:text-2xl font-bold text-slate-900 leading-snug">' + esc(q.prompt) + '</h2>' +
                    (q.image_url ? '<img src="' + esc(q.image_url) + '" alt="Ilustrasi soal" class="mt-4 rounded-xl max-h-64 object-contain border border-slate-200">' : '') +
                    bodyHtml +
                    feedbackHtml +
                '</div>' +
            '</div>';

        stageSlot.querySelectorAll('[data-quiz-opt]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                submitQuiz(q.id, btn.dataset.quizOpt);
            });
        });

        const shortForm = document.getElementById('quiz-short-form');
        const shortInput = document.getElementById('quiz-short-input');
        if (shortInput) {
            shortInput.addEventListener('input', () => { quizShortInput = shortInput.value; });
        }
        if (shortForm) {
            shortForm.addEventListener('submit', function (e) {
                e.preventDefault();
                if (shortInput && shortInput.value.trim()) {
                    submitQuiz(q.id, shortInput.value.trim());
                }
            });
        }

        window.refreshIcons();
    }

    async function submitQuiz(questionId, answerText) {
        if (quizSubmitting) return;
        quizSubmitting = true;
        window.NusantaraAudio.playSfx('click');
        try {
            const res = await fetch(QUIZ_SUBMIT_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-CSRF-TOKEN': CSRF,
                },
                body: JSON.stringify({ question_id: questionId, answer: answerText }),
            });
            const json = await res.json();
            if (json.answer && serverData) {
                serverData.existingAnswer = json.answer;
                if (serverData.activeQuestion) {
                    serverData.activeQuestion.correct_answer = json.correct_answer || null;
                    serverData.activeQuestion.explanation = json.explanation || null;
                }
                if (json.answer.is_correct) {
                    window.NusantaraAudio.playSfx('correct');
                } else {
                    window.NusantaraAudio.playSfx('wrong');
                }
            }
        } catch (e) {
        } finally {
            quizSubmitting = false;
            lastStageRenderKey = '';
            if (serverData) {
                renderQuiz(serverData);
                pollState();
            }
        }
    }

    // -------------------------------------------------------------------------
    // Coding Game View (1:1 CodingGameView.tsx — NO emojis, rotated arrow-up robot)
    // -------------------------------------------------------------------------
    function countBlocks(list) {
        let total = 0;
        (list || []).forEach(function (b) {
            total += 1;
            if (b.type === 'LOOP' && Array.isArray(b.children)) {
                total += countBlocks(b.children);
            }
        });
        return total;
    }

    function flattenBlocks(list, depth) {
        if ((depth || 0) > 3) return [];
        const out = [];
        (list || []).forEach(function (b) {
            if (b.type === 'LOOP') {
                const rep = Math.max(1, Math.min(8, Number(b.repeatCount || 2)));
                const inner = flattenBlocks(b.children || [], (depth || 0) + 1);
                for (let i = 0; i < rep; i++) {
                    for (let j = 0; j < inner.length; j++) {
                        out.push(inner[j]);
                        if (out.length >= 200) return out;
                    }
                }
            } else {
                out.push(b.type);
            }
        });
        return out;
    }

    function getLevelObj(data, id) {
        const levels = (data && data.gameLevels) || INITIAL_LEVELS || [];
        return levels.find((l) => l.id === id) || levels[0];
    }

    function resetBotToLevel(level) {
        gameAnimTimers.forEach(clearTimeout);
        gameAnimTimers = [];
        gameRunning = false;
        gameBotPos = { x: level.start.x, y: level.start.y };
        gameBotDir = level.startDir || 'E';
        gameTrail = [level.start.x + ',' + level.start.y];
    }

    function addGameBlock(type, level) {
        if (gameRunning) return;
        if (countBlocks(gameBlocks) >= level.maxBlocks) return;
        window.NusantaraAudio.playSfx('click');

        const newBlock = type === 'LOOP'
            ? { id: 'blk-' + (blockSeq++), type: 'LOOP', repeatCount: 3, children: [] }
            : { id: 'blk-' + (blockSeq++), type: type };

        if (gameTargetLoopId && type !== 'LOOP') {
            const loop = gameBlocks.find((b) => b.id === gameTargetLoopId && b.type === 'LOOP');
            if (loop) {
                loop.children.push(newBlock);
                renderCodingGame(serverData);
                return;
            }
        }
        gameBlocks.push(newBlock);
        if (type === 'LOOP') gameTargetLoopId = newBlock.id;
        renderCodingGame(serverData);
    }

    const BLOCK_META = {
        FORWARD: { label: 'Maju 1 Langkah', cls: 'bg-blue-600 text-white', icon: 'arrow-up' },
        TURN_LEFT: { label: 'Belok Kiri', cls: 'bg-violet-600 text-white', icon: 'rotate-ccw' },
        TURN_RIGHT: { label: 'Belok Kanan', cls: 'bg-indigo-600 text-white', icon: 'rotate-cw' },
        BACKWARD: { label: 'Mundur', cls: 'bg-slate-700 text-white', icon: 'arrow-down' },
        LOOP: { label: 'Ulangi (LOOP)', cls: 'bg-amber-500 text-amber-950', icon: 'repeat' },
    };

    function renderCodingGame(data) {
        const levels = (data && data.gameLevels) || INITIAL_LEVELS || [];
        const cfg = (data && data.gameConfig) || { enabled_levels: levels.map((l) => l.id), base_level_points: 150, efficiency_bonus: 50 };
        const enabledIds = Array.isArray(cfg.enabled_levels) && cfg.enabled_levels.length ? cfg.enabled_levels : levels.map((l) => l.id);
        const results = (data && data.gameResults) || {};
        const ls = (data && data.liveSession) || {};

        if (!enabledIds.includes(gameActiveLevelId)) {
            gameActiveLevelId = enabledIds[0] || 'level-1';
            gameBlocks = [];
            gameTargetLoopId = null;
            gameFeedback = null;
        }

        const level = getLevelObj(data, gameActiveLevelId);
        if (!gameBotPos) resetBotToLevel(level);

        const used = countBlocks(gameBlocks);
        const obsSet = new Set((level.obstacles || []).map((o) => o.x + ',' + o.y));
        const trailSet = new Set(gameTrail);
        const completedRes = results[level.id] || null;

        let cellsHtml = '';
        for (let y = 0; y < level.gridSize; y++) {
            for (let x = 0; x < level.gridSize; x++) {
                const key = x + ',' + y;
                const isBot = gameBotPos && gameBotPos.x === x && gameBotPos.y === y;
                const isStart = level.start.x === x && level.start.y === y;
                const isGoal = level.goal.x === x && level.goal.y === y;
                const isObs = obsSet.has(key);
                const isTrail = trailSet.has(key) && !isBot && !isObs;

                let cellCls = 'bg-white border-slate-200';
                let inner = '';

                if (isObs) {
                    cellCls = 'bg-slate-800 border-slate-700';
                    inner = '<div class="w-3/5 h-3/5 rounded bg-slate-600/80"></div>';
                } else if (isBot) {
                    cellCls = isGoal ? 'bg-emerald-100 border-emerald-400' : 'bg-blue-50 border-violet-300';
                    const deg = DIR_ROTATION[gameBotDir] || 0;
                    inner = '<div class="w-4/5 h-4/5 rounded-xl bg-violet-700 text-white flex items-center justify-center shadow-md transition-transform duration-200" style="transform:rotate(' + deg + 'deg)">' +
                        '<i data-lucide="arrow-up" class="w-5 h-5 stroke-[2.5]"></i>' +
                    '</div>';
                } else if (isGoal) {
                    cellCls = 'bg-emerald-50 border-emerald-300';
                    inner = '<i data-lucide="flag" class="w-5 h-5 text-emerald-600"></i>';
                } else if (isStart) {
                    cellCls = isTrail ? 'bg-blue-50 border-blue-200' : 'bg-slate-50 border-slate-200';
                    inner = '<span class="text-[9px] font-bold tracking-wider text-slate-400">MULAI</span>';
                } else if (isTrail) {
                    cellCls = 'bg-blue-50 border-blue-200';
                    inner = '<span class="w-2 h-2 rounded-full bg-blue-300"></span>';
                }

                cellsHtml += '<div class="rounded-lg border flex items-center justify-center aspect-square ' + cellCls + '">' + inner + '</div>';
            }
        }

        const programHtml = !gameBlocks.length
            ? '<div class="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">Klik blok perintah di atas untuk mulai menyusun program robot.</div>'
            : '<div class="space-y-2 max-h-[260px] overflow-y-auto pr-1">' +
                gameBlocks.map(function (b, idx) {
                    if (b.type === 'LOOP') {
                        const isTarget = gameTargetLoopId === b.id;
                        return '<div class="rounded-xl border-2 p-2.5 bg-amber-50 ' + (isTarget ? 'border-amber-500' : 'border-amber-300') + '">' +
                            '<div class="flex items-center justify-between gap-2">' +
                                '<button type="button" data-select-loop="' + b.id + '" class="inline-flex items-center gap-1.5 text-xs font-bold text-amber-950">' +
                                    '<i data-lucide="repeat" class="w-3.5 h-3.5"></i>' +
                                    'Ulangi' +
                                    (isTarget ? '<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-200 text-amber-900">Aktif</span>' : '') +
                                '</button>' +
                                '<div class="flex items-center gap-1.5">' +
                                    '<select data-loop-count="' + b.id + '" class="rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs font-mono-nums font-bold text-amber-950">' +
                                        [2,3,4,5,6,7,8].map((n) => '<option value="' + n + '"' + (Number(b.repeatCount) === n ? ' selected' : '') + '>' + n + 'x</option>').join('') +
                                    '</select>' +
                                    '<button type="button" data-rm-block="' + idx + '" class="p-1 rounded-lg text-amber-800 hover:bg-amber-200" aria-label="Hapus blok"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>' +
                                '</div>' +
                            '</div>' +
                            '<div class="mt-2 pl-3 border-l-2 border-amber-300 space-y-1.5">' +
                                (!b.children.length
                                    ? '<p class="text-[11px] text-amber-800/80 italic">Klik blok perintah untuk mengisi LOOP ini.</p>'
                                    : b.children.map(function (ch, cIdx) {
                                        const cm = BLOCK_META[ch.type] || BLOCK_META.FORWARD;
                                        return '<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold ' + cm.cls + '">' +
                                            '<span class="inline-flex items-center gap-1.5"><i data-lucide="' + cm.icon + '" class="w-3.5 h-3.5"></i>' + cm.label + '</span>' +
                                            '<button type="button" data-rm-child="' + idx + ':' + cIdx + '" class="opacity-80 hover:opacity-100"><i data-lucide="x" class="w-3 h-3"></i></button>' +
                                        '</div>';
                                    }).join('')) +
                            '</div>' +
                        '</div>';
                    }
                    const m = BLOCK_META[b.type] || BLOCK_META.FORWARD;
                    return '<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold ' + m.cls + '">' +
                        '<span class="inline-flex items-center gap-2"><span class="font-mono-nums opacity-75">' + (idx + 1) + '.</span><i data-lucide="' + m.icon + '" class="w-3.5 h-3.5"></i>' + m.label + '</span>' +
                        '<button type="button" data-rm-block="' + idx + '" class="opacity-80 hover:opacity-100" aria-label="Hapus blok"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>' +
                    '</div>';
                }).join('') +
              '</div>';

        const fb = gameFeedback;
        const starsHtml = (count) => [1,2,3].map((n) =>
            '<i data-lucide="star" class="w-4 h-4 ' + (n <= count ? 'text-amber-500 fill-amber-400' : 'text-slate-300') + '"></i>'
        ).join('');

        stageSlot.innerHTML =
            '<div class="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">' +
                '<div class="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100">' +
                    '<div>' +
                        '<p class="text-xs font-semibold text-violet-700">Arena Coding Game &middot; Level ' + level.number + ': ' + esc(level.title) + '</p>' +
                        '<p class="text-sm text-slate-600 mt-0.5">' + esc(level.hint) + '</p>' +
                    '</div>' +
                    '<div class="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start">' +
                        levels.filter((l) => enabledIds.includes(l.id)).map(function (l) {
                            const active = l.id === level.id;
                            const done = Boolean(results[l.id]);
                            return '<button type="button" data-game-level="' + l.id + '" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ' +
                                (active ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-600 hover:text-slate-900') + '">' +
                                'Lv.' + l.number +
                                (done ? '<i data-lucide="check" class="w-3.5 h-3.5 text-emerald-600"></i>' : '') +
                            '</button>';
                        }).join('') +
                    '</div>' +
                '</div>' +

                (ls.game_state === 'closed'
                    ? '<div class="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs sm:text-sm text-amber-900 font-medium">Sesi pengumpulan skor Coding Game sedang ditutup oleh pemateri. Anda tetap dapat mencoba simulasi lokal.</div>'
                    : '') +

                '<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">' +
                    {{-- Left 6 Cols: Grid --}}
                    '<div class="lg:col-span-6 flex flex-col items-center">' +
                        '<div class="w-full max-w-[420px] aspect-square bg-slate-50 border border-slate-200 rounded-2xl p-3 grid gap-1.5" style="grid-template-columns:repeat(' + level.gridSize + ',minmax(0,1fr))">' +
                            cellsHtml +
                        '</div>' +
                        '<div class="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-600 font-medium">' +
                            '<span>Target Optimal: <strong class="font-mono-nums text-slate-900">' + level.optimalBlocks + ' blok</strong></span>' +
                            '<span>&middot;</span>' +
                            '<span>Terpakai: <strong class="font-mono-nums ' + (used > level.maxBlocks ? 'text-rose-600' : 'text-violet-700') + '">' + used + '/' + level.maxBlocks + ' blok</strong></span>' +
                            (level.requireLoop ? '<span>&middot;</span><span class="text-amber-700 font-semibold">Wajib LOOP</span>' : '') +
                        '</div>' +
                        (completedRes
                            ? '<div class="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">' +
                                  '<span class="inline-flex items-center gap-0.5">' + starsHtml(completedRes.stars || 0) + '</span>' +
                                  '<span>Tersimpan: +' + completedRes.points_awarded + ' poin</span>' +
                              '</div>'
                            : '') +
                    '</div>' +

                    {{-- Right 6 Cols: Palette + Program --}}
                    '<div class="lg:col-span-6 space-y-4">' +
                        '<div>' +
                            '<div class="flex items-center justify-between mb-2">' +
                                '<h3 class="text-xs font-bold uppercase tracking-wider text-slate-600">1. Pilih Blok Perintah</h3>' +
                                (gameTargetLoopId ? '<button type="button" id="btn-exit-loop" class="text-xs font-semibold text-amber-700 hover:underline">Selesai isi LOOP</button>' : '') +
                            '</div>' +
                            '<div class="grid grid-cols-2 sm:grid-cols-3 gap-2">' +
                                ['FORWARD','TURN_LEFT','TURN_RIGHT','BACKWARD','LOOP'].map(function (t) {
                                    const m = BLOCK_META[t];
                                    return '<button type="button" data-add-block="' + t + '" ' + (gameRunning || used >= level.maxBlocks ? 'disabled' : '') + ' class="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-40 ' + m.cls + '">' +
                                        '<i data-lucide="' + m.icon + '" class="w-3.5 h-3.5"></i>' + m.label +
                                    '</button>';
                                }).join('') +
                            '</div>' +
                        '</div>' +

                        '<div>' +
                            '<h3 class="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">2. Susunan Program Anda</h3>' +
                            programHtml +
                        '</div>' +

                        '<div class="flex flex-wrap items-center gap-2 pt-1">' +
                            '<button type="button" id="btn-game-run" ' + (gameRunning || !gameBlocks.length || gameSubmitting ? 'disabled' : '') + ' class="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-40">' +
                                '<i data-lucide="play" class="w-4 h-4"></i>' + (gameRunning ? 'Menjalankan...' : 'Jalankan') +
                            '</button>' +
                            '<button type="button" id="btn-game-reset" class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50">' +
                                '<i data-lucide="rotate-ccw" class="w-4 h-4"></i>Ulangi' +
                            '</button>' +
                            '<button type="button" id="btn-game-clear" ' + (gameRunning ? 'disabled' : '') + ' class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40">' +
                                '<i data-lucide="trash-2" class="w-4 h-4"></i>Hapus' +
                            '</button>' +
                        '</div>' +

                        (fb
                            ? '<div class="rounded-xl border p-4 ' + (fb.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900') + '">' +
                                  '<div class="flex items-center justify-between gap-2">' +
                                      '<span class="font-display font-bold text-sm">' + esc(fb.title) + '</span>' +
                                      (fb.stars ? '<span class="inline-flex items-center gap-0.5">' + starsHtml(fb.stars) + '</span>' : '') +
                                  '</div>' +
                                  '<p class="text-xs mt-1">' + esc(fb.message) + '</p>' +
                              '</div>'
                            : '') +
                    '</div>' +
                '</div>' +
            '</div>';

        // Bindings
        stageSlot.querySelectorAll('[data-game-level]').forEach((btn) => {
            btn.addEventListener('click', () => {
                gameActiveLevelId = btn.dataset.gameLevel;
                gameBlocks = [];
                gameTargetLoopId = null;
                gameFeedback = null;
                gameLevelStartMs = Date.now();
                resetBotToLevel(getLevelObj(serverData, gameActiveLevelId));
                renderCodingGame(serverData);
            });
        });

        stageSlot.querySelectorAll('[data-add-block]').forEach((btn) => {
            btn.addEventListener('click', () => addGameBlock(btn.dataset.addBlock, level));
        });

        const exitLoop = document.getElementById('btn-exit-loop');
        if (exitLoop) exitLoop.addEventListener('click', () => { gameTargetLoopId = null; renderCodingGame(serverData); });

        stageSlot.querySelectorAll('[data-select-loop]').forEach((btn) => {
            btn.addEventListener('click', () => {
                gameTargetLoopId = gameTargetLoopId === btn.dataset.selectLoop ? null : btn.dataset.selectLoop;
                renderCodingGame(serverData);
            });
        });

        stageSlot.querySelectorAll('[data-loop-count]').forEach((sel) => {
            sel.addEventListener('change', () => {
                const loop = gameBlocks.find((b) => b.id === sel.dataset.loopCount);
                if (loop) loop.repeatCount = Number(sel.value);
            });
        });

        stageSlot.querySelectorAll('[data-rm-block]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const i = Number(btn.dataset.rmBlock);
                if (gameBlocks[i] && gameBlocks[i].id === gameTargetLoopId) gameTargetLoopId = null;
                gameBlocks.splice(i, 1);
                renderCodingGame(serverData);
            });
        });

        stageSlot.querySelectorAll('[data-rm-child]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const parts = btn.dataset.rmChild.split(':').map(Number);
                if (gameBlocks[parts[0]] && gameBlocks[parts[0]].children) {
                    gameBlocks[parts[0]].children.splice(parts[1], 1);
                }
                renderCodingGame(serverData);
            });
        });

        const runBtn = document.getElementById('btn-game-run');
        if (runBtn) runBtn.addEventListener('click', () => runCodingGame(level));

        const resetBtn = document.getElementById('btn-game-reset');
        if (resetBtn) resetBtn.addEventListener('click', () => { gameFeedback = null; resetBotToLevel(level); renderCodingGame(serverData); });

        const clearBtn = document.getElementById('btn-game-clear');
        if (clearBtn) clearBtn.addEventListener('click', () => { gameBlocks = []; gameTargetLoopId = null; gameFeedback = null; resetBotToLevel(level); renderCodingGame(serverData); });

        window.refreshIcons();
    }

    function runCodingGame(level) {
        if (gameRunning || !gameBlocks.length) return;
        resetBotToLevel(level);
        gameRunning = true;
        gameFeedback = null;
        renderCodingGame(serverData);

        const cmds = flattenBlocks(gameBlocks, 0);
        const obsSet = new Set((level.obstacles || []).map((o) => o.x + ',' + o.y));
        const hasLoop = gameBlocks.some((b) => b.type === 'LOOP' && Array.isArray(b.children) && b.children.length > 0);

        let x = level.start.x;
        let y = level.start.y;
        let dir = level.startDir || 'E';
        const frames = [];
        let crashed = false;
        let crashReason = '';

        for (let i = 0; i < cmds.length; i++) {
            const c = cmds[i];
            if (c === 'TURN_LEFT') {
                dir = TURN_LEFT[dir];
            } else if (c === 'TURN_RIGHT') {
                dir = TURN_RIGHT[dir];
            } else if (c === 'FORWARD' || c === 'BACKWARD') {
                const d = DIR_DELTA[dir];
                const mult = c === 'FORWARD' ? 1 : -1;
                const nx = x + d.x * mult;
                const ny = y + d.y * mult;
                if (nx < 0 || ny < 0 || nx >= level.gridSize || ny >= level.gridSize) {
                    crashed = true;
                    crashReason = 'Robot keluar dari batas arena. Periksa kembali langkah Anda.';
                    break;
                }
                if (obsSet.has(nx + ',' + ny)) {
                    crashed = true;
                    crashReason = 'Robot menabrak rintangan! Cari jalur memutar yang aman.';
                    break;
                }
                x = nx;
                y = ny;
            }
            frames.push({ x, y, dir });
            if (x === level.goal.x && y === level.goal.y) break;
        }

        frames.forEach((f, idx) => {
            const t = setTimeout(() => {
                gameBotPos = { x: f.x, y: f.y };
                gameBotDir = f.dir;
                gameTrail.push(f.x + ',' + f.y);
                window.NusantaraAudio.playSfx('step');
                renderCodingGame(serverData);
            }, (idx + 1) * 260);
            gameAnimTimers.push(t);
        });

        const endT = setTimeout(async () => {
            gameRunning = false;
            const reached = !crashed && x === level.goal.x && y === level.goal.y;
            if (!reached) {
                window.NusantaraAudio.playSfx('wrong');
                gameFeedback = {
                    ok: false,
                    title: crashed ? 'Terhalang!' : 'Belum Sampai Tujuan',
                    message: crashed ? crashReason : 'Robot berhenti sebelum mencapai bendera hijau. Tambahkan atau ubah urutan blok.',
                };
                renderCodingGame(serverData);
                return;
            }

            if (level.requireLoop && !hasLoop) {
                window.NusantaraAudio.playSfx('wrong');
                gameFeedback = {
                    ok: false,
                    title: 'Gunakan Blok LOOP',
                    message: 'Level ini mewajibkan minimal 1 blok Ulangi (LOOP) berisi perintah.',
                };
                renderCodingGame(serverData);
                return;
            }

            const used = countBlocks(gameBlocks);
            const stars = used <= level.optimalBlocks ? 3 : used <= level.optimalBlocks + 2 ? 2 : 1;
            const elapsedMs = Math.max(1000, Date.now() - gameLevelStartMs);
            window.NusantaraAudio.playSfx('victory');

            const ls = (serverData && serverData.liveSession) || {};
            if (ls.game_state === 'closed') {
                gameFeedback = {
                    ok: true,
                    stars: stars,
                    title: 'Berhasil! (Mode Latihan)',
                    message: 'Misi selesai dengan ' + used + ' blok. Pengumpulan skor sedang ditutup oleh pemateri.',
                };
                renderCodingGame(serverData);
                return;
            }

            gameSubmitting = true;
            try {
                const res = await fetch(GAME_SUBMIT_URL, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                        'X-CSRF-TOKEN': CSRF,
                    },
                    body: JSON.stringify({
                        level_id: level.id,
                        blocks: gameBlocks,
                        elapsed_ms: elapsedMs,
                    }),
                });
                const json = await res.json();
                if (res.ok && json.result) {
                    if (serverData) {
                        serverData.gameResults = serverData.gameResults || {};
                        serverData.gameResults[level.id] = json.result;
                    }
                    gameFeedback = {
                        ok: true,
                        stars: json.result.stars || stars,
                        title: 'Level ' + level.number + ' Selesai! +' + json.result.points_awarded + ' Poin',
                        message: 'Terverifikasi oleh server dengan ' + json.result.blocks_used + ' blok perintah.',
                    };
                    pollState();
                } else {
                    gameFeedback = {
                        ok: res.status === 409,
                        stars: stars,
                        title: res.status === 409 ? 'Level Sudah Terselesaikan' : 'Gagal Menyimpan Skor',
                        message: json.message || 'Terjadi kendala saat menyimpan skor ke server.',
                    };
                }
            } catch (e) {
                gameFeedback = {
                    ok: false,
                    title: 'Koneksi Terputus',
                    message: 'Tidak dapat menghubungi server untuk menyimpan skor. Silakan coba lagi.',
                };
            } finally {
                gameSubmitting = false;
                renderCodingGame(serverData);
            }
        }, (frames.length + 1) * 260);
        gameAnimTimers.push(endT);
    }

    // -------------------------------------------------------------------------
    // Leaderboard View (1:1 LeaderboardView.tsx — Top 3 Podium + Table)
    // -------------------------------------------------------------------------
    function renderLeaderboard(data) {
        const ls = data.liveSession || {};
        const list = Array.isArray(data.leaderboard) ? data.leaderboard : [];
        const shown = leaderboardLimit === 0 ? list : list.slice(0, leaderboardLimit);
        const title = ls.leaderboard_mode === 'final' ? 'Peringkat Akhir Pelatihan' : 'Live Leaderboard Sementara';

        const podiumSlots = [
            { e: list[1], rank: 2, cls: 'order-2 md:order-1 bg-slate-50 border-slate-200 p-4', badge: 'bg-slate-300 text-slate-800' },
            { e: list[0], rank: 1, cls: 'order-1 md:order-2 bg-violet-50 border-violet-200 p-5 md:pb-7', badge: 'bg-amber-400 text-amber-950' },
            { e: list[2], rank: 3, cls: 'order-3 bg-amber-50/50 border-amber-200 p-4', badge: 'bg-amber-200 text-amber-900' },
        ];

        stageSlot.innerHTML =
            '<div class="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-6">' +
                '<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
                    '<div>' +
                        '<h2 class="font-display text-lg sm:text-xl font-bold text-slate-900">' + esc(title) + '</h2>' +
                        '<p class="text-xs text-slate-500 mt-0.5">Menampilkan ' + shown.length + ' dari ' + list.length + ' peserta tercatat</p>' +
                    '</div>' +
                    '<div class="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start">' +
                        [{ n: 3, l: 'Top 3' }, { n: 10, l: 'Top 10' }, { n: 20, l: 'Top 20' }, { n: 0, l: 'Semua' }].map((f) =>
                            '<button type="button" data-lb-limit="' + f.n + '" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold ' +
                            (leaderboardLimit === f.n ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-600 hover:text-slate-900') + '">' + f.l + '</button>'
                        ).join('') +
                    '</div>' +
                '</div>' +

                (list.length > 0
                    ? '<div class="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">' +
                        podiumSlots.map((slot) => {
                            if (!slot.e) {
                                return '<div class="' + slot.cls + ' rounded-2xl border text-center text-xs text-slate-400 py-8">Peringkat #' + slot.rank + '</div>';
                            }
                            return '<div class="' + slot.cls + ' rounded-2xl border text-center">' +
                                '<div class="w-10 h-10 mx-auto rounded-full ' + slot.badge + ' flex items-center justify-center font-display font-extrabold text-sm mb-2">' +
                                    (slot.rank === 1 ? '<i data-lucide="trophy" class="w-5 h-5"></i>' : slot.rank) +
                                '</div>' +
                                '<div class="font-display font-bold text-sm sm:text-base text-slate-900 truncate">' + esc(slot.e.full_name) + '</div>' +
                                '<div class="text-xs text-slate-500 truncate mt-0.5">' + esc(slot.e.institution || '-') + '</div>' +
                                '<div class="mt-2 font-mono-nums text-xl sm:text-2xl font-extrabold text-violet-700">' + (slot.e.total_points || 0) + ' <span class="text-xs font-sans font-medium text-slate-500">poin</span></div>' +
                            '</div>';
                        }).join('') +
                      '</div>'
                    : '') +

                '<div class="overflow-x-auto rounded-xl border border-slate-200">' +
                    '<table class="w-full text-sm">' +
                        '<thead class="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">' +
                            '<tr>' +
                                '<th class="px-4 py-3 text-left">Peringkat</th>' +
                                '<th class="px-4 py-3 text-left">Nama Peserta</th>' +
                                '<th class="px-4 py-3 text-left hidden sm:table-cell">Instansi</th>' +
                                '<th class="px-4 py-3 text-right">Kuis</th>' +
                                '<th class="px-4 py-3 text-right">Game</th>' +
                                '<th class="px-4 py-3 text-right">Total Poin</th>' +
                            '</tr>' +
                        '</thead>' +
                        '<tbody class="divide-y divide-slate-100">' +
                            (!shown.length
                                ? '<tr><td colspan="6" class="px-4 py-8 text-center text-slate-500 text-sm">Belum ada skor yang tercatat.</td></tr>'
                                : shown.map(function (row, idx) {
                                    const isMe = Number(row.participant_id) === Number(PARTICIPANT_ID);
                                    return '<tr class="' + (isMe ? 'bg-violet-50/70' : 'hover:bg-slate-50') + '">' +
                                        '<td class="px-4 py-3 font-mono-nums font-bold text-slate-700">#' + (idx + 1) + '</td>' +
                                        '<td class="px-4 py-3 font-semibold text-slate-900">' + esc(row.full_name) + (isMe ? ' <span class="ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-100 text-violet-700">Anda</span>' : '') + '</td>' +
                                        '<td class="px-4 py-3 text-slate-600 hidden sm:table-cell">' + esc(row.institution || '-') + '</td>' +
                                        '<td class="px-4 py-3 text-right font-mono-nums text-slate-700">' + (row.quiz_points || 0) + '</td>' +
                                        '<td class="px-4 py-3 text-right font-mono-nums text-slate-700">' + (row.game_points || 0) + '</td>' +
                                        '<td class="px-4 py-3 text-right font-mono-nums font-bold text-violet-700">' + (row.total_points || 0) + '</td>' +
                                    '</tr>';
                                }).join('')) +
                        '</tbody>' +
                    '</table>' +
                '</div>' +
            '</div>';

        stageSlot.querySelectorAll('[data-lb-limit]').forEach((btn) => {
            btn.addEventListener('click', () => {
                leaderboardLimit = Number(btn.dataset.lbLimit);
                lastStageRenderKey = '';
                renderLeaderboard(serverData);
            });
        });

        window.refreshIcons();
    }

    // -------------------------------------------------------------------------
    // Master Render Router
    // -------------------------------------------------------------------------
    function renderAll(data) {
        serverData = data;
        syncHeaderAndHosts(data);

        const ls = data.liveSession || {};
        const mode = getActiveMode(data);

        if (mode === 'game') {
            const gameKey = 'game|' + ls.game_state + '|' + Object.keys(data.gameResults || {}).join(',');
            if (lastStageRenderKey !== gameKey && !gameRunning) {
                lastStageRenderKey = gameKey;
                renderCodingGame(data);
            }
            return;
        }

        if (mode === 'presentation') {
            const pKey = 'pres|' + (data.activeSlide ? (data.activeSlide.id + '|' + (data.activeSlide.updated_at || '')) : '0') + '|' + (Array.isArray(data.slides) ? data.slides.length : 0) + '|' + demoSlideIndex + '|' + demoOverrideMode;
            if (lastStageRenderKey !== pKey) {
                lastStageRenderKey = pKey;
                renderPresentation(data);
            }
            return;
        }

        if (mode === 'quiz') {
            const qKey = 'quiz|' + (data.activeQuestion ? data.activeQuestion.id : 0) + '|' + ls.quiz_state + '|' + (data.existingAnswer ? data.existingAnswer.id : 0);
            if (lastStageRenderKey !== qKey) {
                lastStageRenderKey = qKey;
                renderQuiz(data);
            }
            return;
        }

        if (mode === 'leaderboard') {
            const lbKey = 'lb|' + ls.leaderboard_mode + '|' + leaderboardLimit + '|' + JSON.stringify((data.leaderboard || []).slice(0, 5).map((r) => [r.participant_id, r.total_points]));
            if (lastStageRenderKey !== lbKey) {
                lastStageRenderKey = lbKey;
                renderLeaderboard(data);
            }
            return;
        }

        if (mode === 'closing') {
            if (lastStageRenderKey !== 'closing') {
                lastStageRenderKey = 'closing';
                stageSlot.innerHTML =
                    '<div class="bg-white border border-slate-200 rounded-2xl p-10 sm:p-14 text-center shadow-sm">' +
                        '<div class="w-14 h-14 mx-auto rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center mb-4"><i data-lucide="award" class="w-7 h-7"></i></div>' +
                        '<h2 class="font-display text-2xl font-bold text-slate-900">Terima Kasih atas Partisipasi Anda</h2>' +
                        '<p class="mt-2 text-sm sm:text-base text-slate-600 max-w-lg mx-auto">Seluruh sesi pelatihan telah selesai. Skor akhir dan laporan keaktifan Anda telah tersimpan di sistem.</p>' +
                    '</div>';
                window.refreshIcons();
            }
            return;
        }

        if (lastStageRenderKey !== 'waiting') {
            lastStageRenderKey = 'waiting';
            stageSlot.innerHTML =
                '<div class="bg-white border border-slate-200 rounded-2xl p-10 sm:p-14 text-center shadow-sm">' +
                    '<div class="w-14 h-14 mx-auto rounded-2xl bg-violet-50 text-violet-700 flex items-center justify-center mb-4"><i data-lucide="radio" class="w-7 h-7"></i></div>' +
                    '<h2 class="font-display text-xl sm:text-2xl font-bold text-slate-900">Menunggu Pemateri Memulai Sesi</h2>' +
                    '<p class="mt-2 text-sm text-slate-600 max-w-md mx-auto">Tetap di halaman ini. Presentasi, kuis cepat, coding game, dan leaderboard akan tampil otomatis secara real-time.</p>' +
                '</div>';
            window.refreshIcons();
        }
    }

    // Smooth 1-second local countdown update for active quiz
    quizTimerHandle = setInterval(() => {
        if (!serverData) return;
        const mode = getActiveMode(serverData);
        const ls = serverData.liveSession || {};
        const q = serverData.activeQuestion;
        if (mode !== 'quiz' || !q || ls.quiz_state !== 'open' || !ls.quiz_started_at_ms) return;

        const total = Number(q.duration_seconds || 20);
        const elapsed = Math.max(0, (Date.now() - Number(ls.quiz_started_at_ms)) / 1000);
        const rem = Math.max(0, Math.ceil(total - elapsed));
        const pct = Math.max(0, Math.min(100, ((total - elapsed) / total) * 100));
        const bar = document.getElementById('quiz-progress-bar');
        const badge = document.getElementById('quiz-timer-badge');
        if (bar) {
            bar.style.width = pct.toFixed(1) + '%';
            bar.className = 'h-full transition-all duration-300 ' + (rem <= 5 ? 'bg-rose-600' : 'bg-violet-700');
        }
        if (badge) {
            badge.className = 'inline-flex items-center gap-1.5 font-mono-nums text-sm sm:text-base font-bold ' + (rem <= 5 ? 'text-rose-600' : 'text-slate-800');
            const sp = badge.querySelector('span');
            if (sp) sp.textContent = rem + ' dtk';
        }
        if (rem <= 5 && rem > 0 && lastCountdownSec !== rem && !serverData.existingAnswer) {
            lastCountdownSec = rem;
            window.NusantaraAudio.playSfx('countdown');
        }
    }, 500);

    async function pollState() {
        try {
            const res = await fetch(STATE_URL, { headers: { 'Accept': 'application/json' } });
            if (res.status === 401 || res.status === 403) {
                window.location.href = @json(route('participant.join'));
                return;
            }
            if (res.ok) {
                const json = await res.json();
                connBadge.className = 'inline-flex items-center gap-1 text-emerald-600 font-medium shrink-0';
                connBadge.innerHTML = '<i data-lucide="wifi" class="w-3.5 h-3.5"></i>Terhubung';
                renderAll(json);
            }
        } catch (e) {
            connBadge.className = 'inline-flex items-center gap-1 text-amber-600 font-medium shrink-0';
            connBadge.innerHTML = '<i data-lucide="wifi-off" class="w-3.5 h-3.5"></i>Menyambung ulang...';
        }
    }

    // Music Toggle
    const musicBtn = document.getElementById('btn-music-toggle');
    const musicLabel = document.getElementById('music-label');
    musicBtn.addEventListener('click', function () {
        localMusicOn = !localMusicOn;
        if (localMusicOn) {
            const mode = serverData ? getActiveMode(serverData) : 'presentation';
            const slot = ['quiz', 'game', 'leaderboard', 'closing'].includes(mode) ? mode : 'presentation';
            const asset = serverData && serverData.audioAssets ? serverData.audioAssets[slot] : null;
            const vol = asset ? asset.volume : ((serverData && serverData.settings && serverData.settings.default_music_volume) || 0.22);
            window.NusantaraAudio.startMusic(slot, asset && asset.source_type !== 'synth' ? asset.audio_url : null, vol);
            musicBtn.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-violet-200 bg-violet-50 text-xs font-medium text-violet-700 whitespace-nowrap';
            musicBtn.innerHTML = '<i data-lucide="volume-2" class="w-3.5 h-3.5"></i><span class="hidden sm:inline">Musik Aktif</span>';
        } else {
            window.NusantaraAudio.stopMusic();
            musicBtn.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap';
            musicBtn.innerHTML = '<i data-lucide="volume-x" class="w-3.5 h-3.5"></i><span class="hidden sm:inline">Musik Mati</span>';
        }
        window.refreshIcons();
    });

    // DEMO26 switcher
    document.querySelectorAll('[data-demo-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
            demoOverrideMode = btn.dataset.demoMode;
            document.querySelectorAll('[data-demo-mode]').forEach((b) => {
                b.className = b.dataset.demoMode === demoOverrideMode
                    ? 'px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-700 text-white'
                    : 'px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-blue-800 border border-blue-200 hover:bg-blue-100';
            });
            lastStageRenderKey = '';
            if (serverData) renderAll(serverData);
        });
    });

    // Fullscreen modal close + keyboard
    document.getElementById('btn-close-fs').addEventListener('click', () => fsModal.classList.add('hidden'));
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') fsModal.classList.add('hidden');
    });

    pollState();
    setInterval(pollState, 2500);
})();
</script>
@endpush
@endsection
