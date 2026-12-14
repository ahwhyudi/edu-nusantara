@extends('layouts.app')

@section('title', 'Mode Pemateri — ' . $event->title)

@section('content')
@php
    $slidesArray = $slides->values()->all();
    $initialIdx = 0;
    foreach ($slidesArray as $i => $sl) {
        if ((int) $sl->id === (int) $liveSession->active_slide_id) {
            $initialIdx = $i;
            break;
        }
    }
@endphp

<div class="min-h-screen bg-slate-50 flex flex-col">
    {{-- Light Top Status & Timer Bar (1:1 PresenterModeView.tsx) --}}
    <header class="bg-white border-b border-slate-200 sticky top-0 z-30 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
            <a href="{{ route('admin.dashboard', ['tab' => 'presentations', 'event_id' => $event->id]) }}"
               class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0">
                <i data-lucide="arrow-left" class="w-3.5 h-3.5"></i>
                Kembali ke Editor
            </a>
            <div class="min-w-0">
                <h1 class="font-display font-bold text-sm sm:text-base text-slate-900 truncate">{{ $event->title }}</h1>
                <div class="text-xs text-slate-500 flex items-center gap-2">
                    <span class="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
                        {{ $participantsOnline }} peserta online
                    </span>
                    <span>&middot;</span>
                    <span class="font-mono-nums font-semibold text-violet-700">Kode: {{ $event->access_code }}</span>
                </div>
            </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
            {{-- Session Timer --}}
            <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-mono-nums font-bold text-slate-800">
                <i data-lucide="clock" class="w-3.5 h-3.5 text-slate-500"></i>
                <span id="pres-timer">00:00:00</span>
                <button type="button" id="btn-timer-toggle" class="p-0.5 rounded hover:bg-slate-200" title="Mulai/Jeda Timer">
                    <i data-lucide="pause" class="w-3 h-3"></i>
                </button>
                <button type="button" id="btn-timer-reset" class="p-0.5 rounded hover:bg-slate-200" title="Reset Timer">
                    <i data-lucide="rotate-ccw" class="w-3 h-3"></i>
                </button>
            </div>

            <a href="{{ route('projector.stage', $event) }}" target="_blank"
               class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50">
                <i data-lucide="monitor" class="w-3.5 h-3.5"></i>
                Layar Proyektor
            </a>

            <button type="button" id="btn-broadcast-slide"
                    class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">
                <i data-lucide="radio" class="w-3.5 h-3.5"></i>
                Tayangkan ke Peserta
            </button>
        </div>
    </header>

    {{-- Main Workspace --}}
    <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {{-- Left 8 Cols: Active Slide Stage + Prev/Next + Thumbnail Grid --}}
        <div class="lg:col-span-8 space-y-4">
            <div class="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
                <div class="flex items-center justify-between gap-2 text-xs text-slate-600 font-semibold">
                    <span id="pres-slide-meta">Slide 1 dari {{ count($slidesArray) }}</span>
                    <span id="pres-sync-status" class="text-emerald-700 font-semibold hidden">Tersinkron ke peserta</span>
                </div>

                <div id="pres-slide-stage" class="w-full aspect-video rounded-xl overflow-hidden bg-slate-900 flex items-center justify-center text-slate-400 text-sm">
                    Belum ada slide presentasi.
                </div>

                <div class="flex items-center justify-between gap-3 pt-1">
                    <button type="button" id="btn-prev-slide" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">
                        <i data-lucide="chevron-left" class="w-4 h-4"></i>
                        Slide Sebelumnya
                    </button>
                    <label class="inline-flex items-center gap-2 text-xs font-medium text-slate-600 select-none">
                        <input type="checkbox" id="chk-auto-sync" checked class="rounded border-slate-300 text-violet-700 focus:ring-violet-600">
                        Sinkron otomatis saat pindah slide
                    </label>
                    <button type="button" id="btn-next-slide" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 disabled:opacity-40">
                        Slide Berikutnya
                        <i data-lucide="chevron-right" class="w-4 h-4"></i>
                    </button>
                </div>
            </div>

            {{-- Quick-Jump Thumbnail Strip --}}
            <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                <h2 class="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
                    Lompat Cepat Slide ({{ count($slidesArray) }})
                </h2>
                <div id="pres-thumbs" class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5"></div>
            </div>
        </div>

        {{-- Right 4 Cols: Next Slide Preview, Presenter Notes, Host Dialog TTS --}}
        <div class="lg:col-span-4 space-y-4">
            <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                <h2 class="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">Slide Berikutnya</h2>
                <div id="pres-next-preview" class="aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    Akhir presentasi
                </div>
            </div>

            <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                <h2 class="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">Catatan Pemateri</h2>
                <p id="pres-notes" class="text-sm text-slate-700 leading-relaxed whitespace-pre-line min-h-[72px]">
                    Tidak ada catatan untuk slide ini.
                </p>
            </div>

            <div class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
                <div class="flex items-center justify-between gap-2">
                    <h2 class="text-xs font-bold uppercase tracking-wider text-slate-600">Dialog Pemandu Virtual</h2>
                    <span id="pres-host-badge" class="text-[11px] font-semibold text-violet-700">{{ $settings->host_a_name }}</span>
                </div>
                <p id="pres-host-dialog" class="text-sm text-slate-700 italic leading-relaxed">
                    Tidak ada dialog khusus untuk slide ini.
                </p>
                <button type="button" id="btn-speak-host" class="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-violet-200 bg-violet-50 text-xs font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-40">
                    <i data-lucide="volume-2" class="w-4 h-4"></i>
                    Bacakan Dialog Host (TTS)
                </button>
            </div>
        </div>
    </main>
</div>

@push('scripts')
<script>
(function () {
    const slides = @json($slidesArray);
    const updateUrl = @json(route('admin.live-session.update', $event, false));
    const csrf = document.querySelector('meta[name="csrf-token"]').getAttribute('content');
    const hostA = @json($settings->host_a_name ?: 'Kak Raka');
    const hostB = @json($settings->host_b_name ?: 'Bu Nadia');
    const ttsRate = Number(@json($settings->default_tts_rate ?? 1.0));

    let currentIdx = Number(@json($initialIdx));
    let timerRunning = true;
    let timerSec = 0;

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function renderMiniSlide(s, small) {
        if (!s) return '<div class="text-xs text-slate-400">Akhir presentasi</div>';
        const slideImg = small ? (s.thumbnail_url || s.image_url || s.slide_image_url) : (s.image_url || s.slide_image_url);
        if (s.render_mode === 'image_slide' && slideImg) {
            const isPdfSvg = !small
                && String(slideImg).toLowerCase().endsWith('.svg')
                && s.attachment_url
                && String(s.attachment_url).toLowerCase().endsWith('.pdf');
            if (isPdfSvg) {
                const pdfUrl = String(s.attachment_url) + '#page=' + Number(s.page_number || 1) + '&toolbar=0&navpanes=0&view=Fit';
                return '<object data="' + esc(pdfUrl) + '" type="application/pdf" class="w-full h-full bg-slate-950">' +
                    '<img src="' + esc(slideImg) + '" alt="' + esc(s.title) + '" class="w-full h-full object-contain bg-slate-950">' +
                '</object>';
            }
            return '<img src="' + esc(slideImg) + '" alt="' + esc(s.title) + '" class="w-full h-full object-contain bg-slate-950">';
        }
        const bg = s.bg_color || '#1E1B4B';
        const fg = s.text_color || '#FFFFFF';
        return '<div class="w-full h-full flex flex-col justify-center ' + (small ? 'p-3' : 'p-7 sm:p-10') + '" style="background-color:' + esc(bg) + ';color:' + esc(fg) + '">' +
            (s.module_title && !small ? '<p class="text-xs font-semibold uppercase tracking-widest opacity-75 mb-1.5">' + esc(s.module_title) + '</p>' : '') +
            '<div class="font-display font-extrabold leading-tight ' + (small ? 'text-xs line-clamp-2' : 'text-2xl sm:text-3xl') + '">' + esc(s.title) + '</div>' +
            (s.subtitle && !small ? '<p class="mt-2 text-sm sm:text-base opacity-90">' + esc(s.subtitle) + '</p>' : '') +
            (s.body_text && !small ? '<div class="mt-4 text-xs sm:text-sm opacity-85 whitespace-pre-line line-clamp-6">' + esc(s.body_text) + '</div>' : '') +
        '</div>';
    }

    async function broadcastSlide(s) {
        if (!s) return;
        const badge = document.getElementById('pres-sync-status');
        try {
            const res = await fetch(updateUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-CSRF-TOKEN': csrf,
                },
                body: JSON.stringify({
                    mode: 'presentation',
                    session_status: 'live',
                    active_slide_id: s.id,
                    active_slide_index: currentIdx,
                    host_dialog_text: s.host_dialog || '',
                    host_speaker: s.host_speaker || 'A',
                }),
            });
            if (res.ok && badge) {
                badge.classList.remove('hidden');
                setTimeout(() => badge.classList.add('hidden'), 2200);
            }
        } catch (e) {}
    }

    function render() {
        const s = slides[currentIdx];
        const next = slides[currentIdx + 1] || null;
        document.getElementById('pres-slide-meta').textContent = slides.length
            ? ('Slide ' + (currentIdx + 1) + ' dari ' + slides.length + (s.module_title ? ' · ' + s.module_title : ''))
            : 'Belum ada slide';

        document.getElementById('pres-slide-stage').innerHTML = renderMiniSlide(s, false);
        document.getElementById('pres-next-preview').innerHTML = renderMiniSlide(next, true);
        document.getElementById('pres-notes').textContent = (s && s.presenter_notes) ? s.presenter_notes : 'Tidak ada catatan untuk slide ini.';
        document.getElementById('pres-host-badge').textContent = (s && s.host_speaker === 'B') ? hostB : hostA;
        document.getElementById('pres-host-dialog').textContent = (s && s.host_dialog) ? ('“' + s.host_dialog + '”') : 'Tidak ada dialog khusus untuk slide ini.';
        document.getElementById('btn-speak-host').disabled = !(s && s.host_dialog);
        document.getElementById('btn-prev-slide').disabled = currentIdx <= 0;
        document.getElementById('btn-next-slide').disabled = currentIdx >= slides.length - 1;

        const thumbs = document.getElementById('pres-thumbs');
        thumbs.innerHTML = slides.map((item, i) =>
            '<button type="button" data-jump="' + i + '" class="text-left rounded-xl overflow-hidden border-2 transition-all ' +
            (i === currentIdx ? 'border-violet-700 ring-2 ring-violet-200' : 'border-slate-200 hover:border-slate-400') + '">' +
                '<div class="aspect-video overflow-hidden">' + renderMiniSlide(item, true) + '</div>' +
                '<div class="px-2 py-1 bg-white text-[11px] font-semibold text-slate-700 truncate">' + (i + 1) + '. ' + esc(item.title) + '</div>' +
            '</button>'
        ).join('');

        thumbs.querySelectorAll('[data-jump]').forEach((btn) => {
            btn.addEventListener('click', () => goTo(Number(btn.dataset.jump)));
        });
    }

    function goTo(idx) {
        if (!slides.length) return;
        currentIdx = Math.max(0, Math.min(slides.length - 1, idx));
        render();
        if (document.getElementById('chk-auto-sync').checked) {
            broadcastSlide(slides[currentIdx]);
        }
    }

    document.getElementById('btn-prev-slide').addEventListener('click', () => goTo(currentIdx - 1));
    document.getElementById('btn-next-slide').addEventListener('click', () => goTo(currentIdx + 1));
    document.getElementById('btn-broadcast-slide').addEventListener('click', () => broadcastSlide(slides[currentIdx]));
    document.getElementById('btn-speak-host').addEventListener('click', () => {
        const s = slides[currentIdx];
        if (s && s.host_dialog) {
            window.NusantaraTTS.speak(s.host_dialog, s.host_speaker === 'B' ? 'B' : 'A', { enabled: true, rate: ttsRate, volume: 0.95 });
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'PageDown') goTo(currentIdx + 1);
        if (e.key === 'ArrowLeft' || e.key === 'PageUp') goTo(currentIdx - 1);
    });

    // Timer
    setInterval(() => {
        if (!timerRunning) return;
        timerSec += 1;
        const hh = String(Math.floor(timerSec / 3600)).padStart(2, '0');
        const mm = String(Math.floor((timerSec % 3600) / 60)).padStart(2, '0');
        const ss = String(timerSec % 60).padStart(2, '0');
        document.getElementById('pres-timer').textContent = hh + ':' + mm + ':' + ss;
    }, 1000);

    document.getElementById('btn-timer-toggle').addEventListener('click', function () {
        timerRunning = !timerRunning;
        this.innerHTML = '<i data-lucide="' + (timerRunning ? 'pause' : 'play') + '" class="w-3 h-3"></i>';
        window.refreshIcons();
    });
    document.getElementById('btn-timer-reset').addEventListener('click', () => {
        timerSec = 0;
        document.getElementById('pres-timer').textContent = '00:00:00';
    });

    render();
})();
</script>
@endpush
@endsection
