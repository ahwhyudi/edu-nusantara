@extends('layouts.app')

@section('title', 'Layar Proyektor - ' . $event->title)

@section('content')
<div class="min-h-screen bg-slate-950 text-white flex flex-col">
    <header class="px-6 py-4 border-b border-white/10 bg-white/5 flex items-center justify-between">
        <div>
            <div class="text-xs font-bold uppercase tracking-widest text-amber-300">Kode Gabung: {{ $event->access_code }}</div>
            <h1 class="font-display text-xl font-bold">{{ $event->title }}</h1>
        </div>
        <button onclick="document.documentElement.requestFullscreen?.()" class="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer">
            Layar Penuh
        </button>
    </header>

    <main id="projector-main" class="flex-1 max-w-7xl w-full mx-auto p-6 flex flex-col justify-center">
        <div class="text-center text-slate-400">Memuat layar proyektor...</div>
    </main>
</div>
@endsection

@push('scripts')
<script>
(() => {
    const URL = @json(route('projector.state', $event));
    const esc = (s) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

    async function refresh() {
        try {
            const res = await fetch(URL, { headers: { Accept: 'application/json' } });
            if (!res.ok) return;
            const d = await res.json();
            const ls = d.liveSession || {};
            const main = document.getElementById('projector-main');

            if (ls.mode === 'presentation' && d.activeSlide) {
                const s = d.activeSlide;
                if (s.render_mode === 'image_slide' && s.image_url) {
                    main.innerHTML = `<img src="${esc(s.image_url)}" class="w-full max-h-[82vh] object-contain mx-auto rounded-3xl shadow-2xl">`;
                } else {
                    main.innerHTML = `
                        <div class="rounded-3xl p-12 shadow-2xl min-h-[520px] flex flex-col justify-center space-y-5" style="background:${esc(s.bg_color || '#1E1B4B')}; color:${esc(s.text_color || '#FFFFFF')}">
                            <div class="text-sm font-bold uppercase tracking-widest opacity-75">${esc(s.module_title || '')}</div>
                            <h2 class="font-display text-5xl font-bold leading-tight">${esc(s.title)}</h2>
                            ${s.subtitle ? `<p class="text-2xl opacity-90">${esc(s.subtitle)}</p>` : ''}
                            <p class="text-xl leading-relaxed whitespace-pre-line opacity-95">${esc(s.body_text)}</p>
                        </div>
                    `;
                }
            } else if (ls.mode === 'quiz' && d.activeQuestion) {
                const q = d.activeQuestion;
                main.innerHTML = `
                    <div class="bg-white text-slate-900 rounded-3xl p-10 shadow-2xl space-y-6">
                        <div class="flex items-center justify-between">
                            <span class="px-4 py-1.5 rounded-full bg-indigo-100 text-indigo-800 text-sm font-bold">Kuis Langsung (${esc(ls.quiz_state)})</span>
                            <span class="font-mono font-bold text-slate-500">Durasi ${q.duration_seconds} dtk</span>
                        </div>
                        <h2 class="font-display text-4xl font-bold">${esc(q.prompt)}</h2>
                        <div class="grid sm:grid-cols-2 gap-4">
                            ${(q.options || []).map((o, i) => `
                                <div class="p-5 rounded-2xl border-2 ${q.correct_answer && q.correct_answer === o ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 bg-slate-50'} font-bold text-xl flex items-center gap-3">
                                    <span class="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-mono">${String.fromCharCode(65 + i)}</span>
                                    <span>${esc(o)}</span>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            } else {
                const list = (d.leaderboard || []).slice(0, 10);
                main.innerHTML = `
                    <div class="bg-white/5 border border-white/10 rounded-3xl p-8 space-y-5">
                        <h2 class="font-display text-3xl font-bold text-center text-amber-300">Papan Peringkat Langsung</h2>
                        <div class="space-y-3">
                            ${list.map((r, i) => `
                                <div class="flex items-center justify-between px-6 py-4 rounded-2xl ${i === 0 ? 'bg-amber-400/20 border border-amber-400/40' : 'bg-white/5 border border-white/10'}">
                                    <div class="flex items-center gap-4">
                                        <span class="font-display text-2xl font-bold w-10">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '#' + (i + 1)}</span>
                                        <div>
                                            <div class="font-bold text-lg">${esc(r.full_name)}</div>
                                            <div class="text-xs text-slate-400">${esc(r.institution)}</div>
                                        </div>
                                    </div>
                                    <div class="font-mono text-2xl font-extrabold text-emerald-300">${r.total_points} pts</div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            }
        } catch (e) {}
    }
    refresh();
    setInterval(refresh, 1500);
})();
</script>
@endpush
