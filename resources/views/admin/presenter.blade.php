@extends('layouts.app')

@section('title', 'Mode Pemateri - ' . $event->title)

@section('content')
<div class="min-h-screen bg-slate-950 text-white flex flex-col">
    <header class="px-6 py-4 border-b border-white/10 bg-slate-900 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
            <a href="{{ route('admin.dashboard', ['event_id' => $event->id, 'tab' => 'presentations']) }}" class="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold">
                ← Kembali ke Admin
            </a>
            <div>
                <div class="text-xs text-indigo-300 font-bold">Mode Pemateri · {{ $participantsOnline }} peserta online</div>
                <div class="font-display font-bold text-lg">{{ $event->title }}</div>
            </div>
        </div>
        <a href="{{ route('projector.stage', $event) }}" target="_blank" class="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold">
            Buka Layar Proyektor ↗
        </a>
    </header>

    @php
        $currentSlide = $slides->firstWhere('id', $liveSession->active_slide_id) ?? $slides->first();
    @endphp

    <main class="flex-1 max-w-7xl w-full mx-auto p-6 grid lg:grid-cols-12 gap-6">
        <div class="lg:col-span-8 space-y-4">
            <div class="rounded-3xl overflow-hidden border border-white/15 bg-slate-900 shadow-2xl">
                @if($currentSlide)
                    @if($currentSlide->render_mode === 'image_slide' && $currentSlide->image_url)
                        <img src="{{ $currentSlide->image_url }}" class="w-full max-h-[60vh] object-contain bg-black">
                    @else
                        <div class="p-10 min-h-[380px] flex flex-col justify-center space-y-3" style="background:{{ $currentSlide->bg_color }}; color:{{ $currentSlide->text_color }}">
                            <h2 class="font-display text-3xl font-bold">{{ $currentSlide->title }}</h2>
                            @if($currentSlide->subtitle)<p class="text-lg opacity-85">{{ $currentSlide->subtitle }}</p>@endif
                            <p class="whitespace-pre-line opacity-90">{{ $currentSlide->body_text }}</p>
                        </div>
                    @endif
                @else
                    <div class="p-12 text-center text-slate-400">Belum ada slide presentasi.</div>
                @endif
            </div>

            <div class="flex items-center justify-between gap-3">
                <form action="{{ route('admin.live-session.update', $event) }}" method="POST">
                    @csrf
                    <input type="hidden" name="step_slide" value="prev">
                    <button type="submit" class="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-bold cursor-pointer">
                        ← Slide Sebelumnya
                    </button>
                </form>

                <div class="text-xs font-mono text-slate-400">
                    Slide {{ $slides->search(fn($s) => $currentSlide && $s->id === $currentSlide->id) + 1 }} / {{ $slides->count() }}
                </div>

                <form action="{{ route('admin.live-session.update', $event) }}" method="POST">
                    @csrf
                    <input type="hidden" name="step_slide" value="next">
                    <button type="submit" class="px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-extrabold cursor-pointer">
                        Slide Berikutnya →
                    </button>
                </form>
            </div>
        </div>

        <div class="lg:col-span-4 space-y-4">
            <div class="bg-slate-900 border border-white/10 rounded-2xl p-5 space-y-2">
                <div class="text-xs font-bold uppercase tracking-wider text-amber-300">Catatan Pemateri</div>
                <p class="text-sm text-slate-200 leading-relaxed">{{ $currentSlide?->presenter_notes ?: 'Tidak ada catatan khusus pada slide ini.' }}</p>
            </div>

            <div class="bg-slate-900 border border-white/10 rounded-2xl p-5 space-y-3">
                <div class="text-xs font-bold uppercase tracking-wider text-indigo-300">Daftar Slide Cepat</div>
                <div class="space-y-2 max-h-80 overflow-y-auto pr-1">
                    @foreach($slides as $idx => $s)
                        <form action="{{ route('admin.live-session.update', $event) }}" method="POST">
                            @csrf
                            <input type="hidden" name="mode" value="presentation">
                            <input type="hidden" name="active_slide_id" value="{{ $s->id }}">
                            <input type="hidden" name="active_slide_index" value="{{ $idx }}">
                            <button type="submit" class="w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer {{ $currentSlide && $currentSlide->id === $s->id ? 'bg-indigo-600 text-white' : 'bg-white/5 hover:bg-white/10 text-slate-300' }}">
                                {{ $idx + 1 }}. {{ $s->title }}
                            </button>
                        </form>
                    @endforeach
                </div>
            </div>
        </div>
    </main>
</div>
@endsection
