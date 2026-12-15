@extends('layouts.app')

@section('title', 'Mode Proyektor — ' . $event->title)
@section('body_class', 'bg-slate-950 text-white antialiased overflow-hidden')

@section('content')
<div class="min-h-screen w-screen flex flex-col bg-slate-950 text-white">
    {{-- Top Minimal Overlay Bar --}}
    <header class="px-6 py-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
        <div class="flex items-center gap-3 min-w-0">
            <div class="w-7 h-7 rounded-lg flex items-center justify-center text-white font-display font-bold text-xs shrink-0" style="background-color: {{ $settings->primary_color ?: '#6D28D9' }}">
                NE
            </div>
            <div class="min-w-0">
                <div class="font-display font-bold text-sm text-white truncate">{{ $event->title }}</div>
                <div class="text-xs text-slate-400">
                    Kode Akses: <span class="font-mono-nums font-bold text-amber-300">{{ $event->access_code }}</span>
                </div>
            </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
            <span id="proj-mode-label" class="px-3 py-1 rounded-lg bg-slate-800 text-xs font-semibold text-violet-300">
                Sinkronisasi...
            </span>
            <button type="button" id="btn-fullscreen" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white">
                <i data-lucide="maximize-2" class="w-3.5 h-3.5"></i>
                Layar Penuh
            </button>
        </div>
    </header>

    {{-- Main Projection Canvas --}}
    <main id="projector-canvas" class="flex-1 flex items-center justify-center p-6 sm:p-10 overflow-y-auto">
        <div class="text-center text-slate-400 text-sm">Memuat layar proyektor...</div>
    </main>
</div>

@push('scripts')
<script>
(function () {
    const stateUrl = @json(route('projector.state', $event, false));
    const eventTitle = @json($event->title);
    const accessCode = @json($event->access_code);
    const canvas = document.getElementById('projector-canvas');
    const modeLabel = document.getElementById('proj-mode-label');
    let lastProjKey = '';

    const MODE_NAMES = {
        waiting: 'Ruang Tunggu',
        presentation: 'Presentasi',
        quiz: 'Kuis Interaktif',
        game: 'Coding Game',
        leaderboard: 'Live Leaderboard',
        closing: 'Penutupan',
    };

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function toYouTubeEmbed(url) {
        if (!url) return null;
        const m = String(url).match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
        return m ? 'https://www.youtube.com/embed/' + m[1] : null;
    }

    function render(data) {
        const ls = data.liveSession || {};
        const mode = ls.mode || 'waiting';
        modeLabel.textContent = MODE_NAMES[mode] || mode;

        if (mode === 'presentation' && data.activeSlide) {
            const s = data.activeSlide;
            const pKey = 'pres|' + s.id + '|' + (s.updated_at || '');
            if (lastProjKey === pKey) return;
            lastProjKey = pKey;

            const slideImg = s.image_url || s.slide_image_url;
            if (s.render_mode === 'image_slide' && slideImg) {
                const isPdfSvg = String(slideImg).toLowerCase().endsWith('.svg')
                    && s.attachment_url
                    && String(s.attachment_url).toLowerCase().endsWith('.pdf');
                const mediaContent = isPdfSvg
                    ? '<object data="' + esc(String(s.attachment_url) + '#page=' + Number(s.page_number || 1) + '&toolbar=0&navpanes=0&view=Fit') + '" type="application/pdf" class="w-full h-full">' +
                          '<img src="' + esc(slideImg) + '" alt="' + esc(s.title) + '" class="w-full h-full object-contain">' +
                      '</object>'
                    : '<img src="' + esc(slideImg) + '" alt="' + esc(s.title) + '" class="w-full h-full object-contain">';
                canvas.innerHTML =
                    '<div class="w-full max-w-6xl aspect-video bg-black rounded-2xl overflow-hidden border border-slate-800 shadow-2xl">' +
                        mediaContent +
                    '</div>';
                return;
            }
            const bg = s.bg_color || '#1E1B4B';
            const fg = s.text_color || '#FFFFFF';
            const yt = toYouTubeEmbed(s.video_url);
            const hasMedia = Boolean(s.image_url || s.video_url);
            const isCover = s.template === 'cover' && !hasMedia;
            const mediaHtml = yt
                ? '<div class="aspect-video rounded-xl overflow-hidden bg-black"><iframe src="' + esc(yt) + '" class="w-full h-full" allowfullscreen></iframe></div>'
                : s.video_url
                ? '<video src="' + esc(s.video_url) + '" controls class="w-full rounded-xl max-h-[420px] bg-black"></video>'
                : s.image_url
                ? '<img src="' + esc(s.image_url) + '" alt="' + esc(s.title) + '" class="w-full rounded-xl object-cover max-h-[420px] shadow-lg">'
                : '';

            canvas.innerHTML =
                '<div class="w-full max-w-6xl aspect-video rounded-2xl p-10 sm:p-14 flex flex-col justify-center shadow-2xl border border-white/10" style="background-color:' + esc(bg) + ';color:' + esc(fg) + '">' +
                    (isCover
                        ? '<div class="text-center max-w-4xl mx-auto">' +
                              (s.module_title ? '<p class="text-sm font-semibold uppercase tracking-widest opacity-80 mb-3">' + esc(s.module_title) + '</p>' : '') +
                              '<h1 class="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-tight">' + esc(s.title) + '</h1>' +
                              (s.subtitle ? '<p class="mt-4 text-xl sm:text-2xl opacity-90">' + esc(s.subtitle) + '</p>' : '') +
                              (s.body_text ? '<div class="mt-6 text-lg opacity-85 whitespace-pre-line leading-relaxed">' + esc(s.body_text) + '</div>' : '') +
                          '</div>'
                        : '<div class="grid grid-cols-1 ' + (hasMedia ? 'lg:grid-cols-12' : '') + ' gap-8 items-center">' +
                              '<div class="' + (hasMedia ? 'lg:col-span-7' : '') + '">' +
                                  (s.module_title ? '<p class="text-xs font-semibold uppercase tracking-widest opacity-75 mb-2">' + esc(s.module_title) + '</p>' : '') +
                                  '<h1 class="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight">' + esc(s.title) + '</h1>' +
                                  (s.subtitle ? '<p class="mt-3 text-lg sm:text-xl opacity-90">' + esc(s.subtitle) + '</p>' : '') +
                                  (s.body_text ? '<div class="mt-5 text-base sm:text-lg opacity-90 whitespace-pre-line leading-relaxed">' + esc(s.body_text) + '</div>' : '') +
                              '</div>' +
                              (hasMedia ? '<div class="lg:col-span-5">' + mediaHtml + '</div>' : '') +
                          '</div>') +
                '</div>';
            return;
        }

        if (mode === 'quiz' && (data.activeQuiz || data.activeQuestion)) {
            lastProjKey = 'quiz';
            const qz = data.activeQuiz;
            const simultaneous = ls.quiz_simultaneous !== false;
            const durMode = ls.quiz_duration_mode || (qz && qz.duration_mode) || 'per_question';
            const sessSecs = Number(ls.quiz_session_duration_seconds || (qz && qz.session_duration_seconds) || 300);
            const started = Number(ls.quiz_started_at_ms || 0);
            const nowMs = Number(data.serverNowMs || Date.now());
            const remSess = ls.quiz_state === 'open' && simultaneous && durMode === 'per_session' && started
                ? Math.max(0, Math.ceil((started + sessSecs * 1000 - nowMs) / 1000))
                : sessSecs;
            const stateBadge = ls.quiz_state === 'open'
                ? 'Kuis Sedang Berlangsung'
                : ls.quiz_state === 'paused'
                ? 'Dihentikan Sementara'
                : ls.quiz_state === 'closed'
                ? 'Kuis Ditutup'
                : 'Menunggu Dimulai';

            if (ls.quiz_state === 'countdown') {
                canvas.innerHTML =
                    '<div class="w-full max-w-3xl rounded-3xl bg-violet-950 border border-violet-700 p-14 text-center">' +
                        '<p class="text-sm font-semibold uppercase tracking-widest text-violet-300">Bersiap untuk Kuis Cepat</p>' +
                        '<div class="mt-4 font-mono-nums text-7xl font-extrabold text-amber-400">SIAP!</div>' +
                        '<p class="mt-4 text-slate-300">Perhatikan layar perangkat masing-masing</p>' +
                    '</div>';
                return;
            }

            if (qz) {
                const mins = Math.floor(remSess / 60);
                const secs = remSess % 60;
                const remText = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
                canvas.innerHTML =
                    '<div class="w-full max-w-4xl bg-white text-slate-900 rounded-2xl p-8 sm:p-12 shadow-2xl space-y-6">' +
                        '<div class="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">' +
                            '<span class="px-3 py-1 rounded-lg bg-violet-100 text-violet-800 text-xs font-bold uppercase tracking-wider">' + esc(stateBadge) + '</span>' +
                            (durMode === 'per_session' && simultaneous && ls.quiz_state === 'open'
                                ? '<span class="inline-flex items-center gap-1.5 font-mono-nums text-2xl font-extrabold ' + (remSess <= 15 ? 'text-rose-600' : 'text-violet-700') + '"><i data-lucide="clock" class="w-5 h-5"></i>' + remText + '</span>'
                                : '<span class="text-sm font-semibold text-slate-600">' + (durMode === 'per_session' ? 'Durasi Seluruh Sesi (' + Math.round(sessSecs / 60) + ' mnt)' : 'Durasi Per Soal') + '</span>') +
                        '</div>' +
                        '<div>' +
                            '<h2 class="font-display text-3xl sm:text-4xl font-extrabold text-slate-900">' + esc(qz.title) + '</h2>' +
                            '<p class="mt-2 text-slate-600 text-base">' + (simultaneous ? 'Seluruh peserta mengerjakan serentak di perangkat masing-masing.' : 'Timer pengerjaan dimulai saat masing-masing peserta masuk ke halaman kuis.') + '</p>' +
                        '</div>' +
                        '<div class="grid grid-cols-2 gap-4">' +
                            '<div class="rounded-xl bg-slate-50 border border-slate-200 p-5"><div class="text-xs text-slate-500">Jumlah Soal</div><div class="text-3xl font-extrabold font-mono-nums text-slate-900 mt-1">' + Number(qz.questions_count || 0) + '</div></div>' +
                            '<div class="rounded-xl bg-emerald-50 border border-emerald-200 p-5"><div class="text-xs text-emerald-700">Total Jawaban Masuk</div><div class="text-3xl font-extrabold font-mono-nums text-emerald-900 mt-1">' + Number(qz.answers_count || 0) + '</div></div>' +
                        '</div>' +
                    '</div>';
                if (window.refreshIcons) window.refreshIcons();
                return;
            }
        }

        if (mode === 'leaderboard') {
            const list = Array.isArray(data.leaderboard) ? data.leaderboard : [];
            const top3 = [list[1], list[0], list[2]];
            const title = ls.leaderboard_mode === 'final' ? 'Peringkat Akhir Pelatihan' : 'Live Leaderboard Sementara';

            canvas.innerHTML =
                '<div class="w-full max-w-5xl bg-white text-slate-900 rounded-2xl p-8 sm:p-10 shadow-2xl">' +
                    '<div class="text-center mb-8">' +
                        '<p class="text-xs font-semibold uppercase tracking-widest text-violet-700">' + esc(eventTitle) + '</p>' +
                        '<h2 class="font-display text-3xl font-extrabold text-slate-900 mt-1">' + esc(title) + '</h2>' +
                    '</div>' +
                    '<div class="grid grid-cols-1 md:grid-cols-3 gap-4 items-end mb-8">' +
                        [
                            { e: list[1], rank: 2, cls: 'order-2 md:order-1 bg-slate-50 border-slate-200 p-5', badge: 'bg-slate-300 text-slate-800' },
                            { e: list[0], rank: 1, cls: 'order-1 md:order-2 bg-violet-50 border-violet-200 p-6 md:pb-8', badge: 'bg-amber-400 text-amber-950' },
                            { e: list[2], rank: 3, cls: 'order-3 bg-amber-50/50 border-amber-200 p-5', badge: 'bg-amber-200 text-amber-900' },
                        ].map(function (slot) {
                            if (!slot.e) return '<div class="' + slot.cls + ' rounded-2xl border text-center text-xs text-slate-400">Peringkat #' + slot.rank + '</div>';
                            return '<div class="' + slot.cls + ' rounded-2xl border text-center">' +
                                '<div class="w-10 h-10 mx-auto rounded-full ' + slot.badge + ' flex items-center justify-center font-display font-extrabold text-base mb-2">' +
                                    (slot.rank === 1 ? '<i data-lucide="trophy" class="w-5 h-5"></i>' : slot.rank) +
                                '</div>' +
                                '<div class="font-display font-bold text-base text-slate-900 truncate">' + esc(slot.e.full_name) + '</div>' +
                                '<div class="text-xs text-slate-500 truncate mt-0.5">' + esc(slot.e.institution || '') + '</div>' +
                                '<div class="mt-2 font-mono-nums text-2xl font-extrabold text-violet-700">' + (slot.e.total_points || 0) + ' <span class="text-xs font-sans font-medium text-slate-500">poin</span></div>' +
                            '</div>';
                        }).join('') +
                    '</div>' +
                    '<div class="overflow-hidden rounded-xl border border-slate-200">' +
                        '<table class="w-full text-sm">' +
                            '<thead class="bg-slate-50 text-xs font-semibold text-slate-600">' +
                                '<tr><th class="px-4 py-2.5 text-left">Peringkat</th><th class="px-4 py-2.5 text-left">Nama Peserta</th><th class="px-4 py-2.5 text-left">Instansi</th><th class="px-4 py-2.5 text-right">Total Poin</th></tr>' +
                            '</thead>' +
                            '<tbody class="divide-y divide-slate-100">' +
                                list.slice(0, 10).map(function (row, idx) {
                                    return '<tr>' +
                                        '<td class="px-4 py-2.5 font-mono-nums font-bold text-slate-700">#' + (idx + 1) + '</td>' +
                                        '<td class="px-4 py-2.5 font-semibold text-slate-900">' + esc(row.full_name) + '</td>' +
                                        '<td class="px-4 py-2.5 text-slate-600">' + esc(row.institution || '-') + '</td>' +
                                        '<td class="px-4 py-2.5 text-right font-mono-nums font-bold text-violet-700">' + (row.total_points || 0) + '</td>' +
                                    '</tr>';
                                }).join('') +
                            '</tbody>' +
                        '</table>' +
                    '</div>' +
                '</div>';
            if (window.refreshIcons) window.refreshIcons();
            return;
        }

        if (mode === 'game') {
            const gKey = 'game|' + (ls.active_game_level_id || 'level-1');
            if (lastProjKey === gKey) return;
            lastProjKey = gKey;
            canvas.innerHTML =
                '<div class="w-full max-w-3xl bg-white text-slate-900 rounded-2xl p-12 text-center shadow-2xl">' +
                    '<div class="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4"><i data-lucide="gamepad-2" class="w-8 h-8"></i></div>' +
                    '<h2 class="font-display text-3xl font-extrabold text-slate-900">Tantangan Coding Game Aktif</h2>' +
                    '<p class="mt-2 text-slate-600 text-base">Peserta sedang menyusun blok perintah robot pada level aktif: <span class="font-mono-nums font-bold text-violet-700">' + esc(ls.active_game_level_id || 'level-1') + '</span></p>' +
                '</div>';
            if (window.refreshIcons) window.refreshIcons();
            return;
        }

        if (mode === 'closing') {
            if (lastProjKey === 'closing') return;
            lastProjKey = 'closing';
            canvas.innerHTML =
                '<div class="w-full max-w-3xl bg-white text-slate-900 rounded-2xl p-12 text-center shadow-2xl">' +
                    '<div class="w-16 h-16 mx-auto rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center mb-4"><i data-lucide="award" class="w-8 h-8"></i></div>' +
                    '<h2 class="font-display text-3xl font-extrabold text-slate-900">Terima Kasih atas Partisipasi Anda</h2>' +
                    '<p class="mt-2 text-slate-600 text-base">' + esc(eventTitle) + ' telah selesai. Sampai jumpa di pelatihan berikutnya!</p>' +
                '</div>';
            if (window.refreshIcons) window.refreshIcons();
            return;
        }

        if (lastProjKey === 'waiting') return;
        lastProjKey = 'waiting';
        canvas.innerHTML =
            '<div class="w-full max-w-3xl bg-white text-slate-900 rounded-2xl p-12 text-center shadow-2xl">' +
                '<p class="text-xs font-semibold uppercase tracking-widest text-violet-700">Ruang Tunggu Pelatihan</p>' +
                '<h1 class="mt-2 font-display text-3xl sm:text-4xl font-extrabold text-slate-900">' + esc(eventTitle) + '</h1>' +
                '<p class="mt-4 text-slate-600">Buka aplikasi di perangkat Anda dan masukkan kode kegiatan:</p>' +
                '<div class="mt-4 inline-block px-8 py-4 rounded-2xl bg-violet-50 border border-violet-200 font-mono-nums text-4xl font-extrabold tracking-widest text-violet-700">' + esc(accessCode) + '</div>' +
            '</div>';
    }

    async function poll() {
        try {
            const res = await fetch(stateUrl, { headers: { 'Accept': 'application/json' } });
            if (res.ok) {
                render(await res.json());
            }
        } catch (e) {}
    }

    document.getElementById('btn-fullscreen').addEventListener('click', function () {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(function () {});
        } else {
            document.exitFullscreen().catch(function () {});
        }
    });

    poll();
    setInterval(poll, 2500);
})();
</script>
@endpush
@endsection
