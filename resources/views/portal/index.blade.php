@extends('layouts.app')

@section('title', ($settings->app_name ?? 'NusantaraEdu Live') . ' - Portal Utama')

@section('content')
<div class="min-h-screen flex flex-col bg-gradient-to-br from-indigo-950 via-violet-950 to-slate-950 text-white">
    <header class="border-b border-white/10 bg-white/5 backdrop-blur-md">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            <div class="flex items-center gap-3">
                @if(!empty($settings->logo_url))
                    <img src="{{ $settings->logo_url }}" alt="Logo" class="w-10 h-10 rounded-xl object-cover border border-white/20">
                @else
                    <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-amber-400 flex items-center justify-center font-display font-bold text-lg shadow-lg">
                        NE
                    </div>
                @endif
                <div>
                    <div class="font-display font-bold text-lg leading-tight">{{ $settings->app_name }}</div>
                    <div class="text-xs text-indigo-200 hidden sm:block">{{ $settings->tagline }}</div>
                </div>
            </div>

            <div class="flex items-center gap-3">
                <a href="{{ route('participant.join') }}" class="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-semibold transition">
                    Gabung Peserta
                </a>
                <a href="{{ route('admin.login') }}" class="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-extrabold transition shadow-lg">
                    Masuk Pemateri / Admin
                </a>
            </div>
        </div>
    </header>

    <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
        <div class="grid lg:grid-cols-12 gap-10 items-center">
            <div class="lg:col-span-7 space-y-6">
                <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs font-bold tracking-wide">
                    <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                    SERVER LOKAL LARAVEL · SIAP DIGUNAKAN DI KELAS
                </div>

                <h1 class="font-display text-4xl sm:text-5xl lg:text-6xl font-bold leading-tight">
                    Pelatihan Guru <span class="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-emerald-300 to-cyan-300">Interaktif &amp; Gamifikasi</span> Real-Time
                </h1>

                <p class="text-indigo-100/90 text-base sm:text-lg max-w-2xl leading-relaxed">
                    Kelola presentasi sinkron, kuis cepat berhadiah bonus kecepatan, tantangan Coding Game blok visual, pemandu virtual {{ $settings->host_a_name }} &amp; {{ $settings->host_b_name }}, serta papan peringkat langsung — berjalan 100% di server lokal Anda.
                </p>

                <div class="bg-white/10 backdrop-blur-xl border border-white/15 rounded-2xl p-5 max-w-xl shadow-2xl">
                    <form action="{{ route('participant.lookup') }}" method="POST" class="space-y-3">
                        @csrf
                        <label for="access_code" class="block text-xs font-bold uppercase tracking-wider text-indigo-200">
                            Gabung sebagai Peserta Pelatihan
                        </label>
                        <div class="flex flex-col sm:flex-row gap-3">
                            <input
                                id="access_code"
                                name="access_code"
                                type="text"
                                required
                                placeholder="Masukkan Kode Kegiatan (misal: DEMO26)"
                                value="{{ old('access_code') }}"
                                class="flex-1 px-4 py-3.5 rounded-xl bg-slate-950/60 border border-white/20 text-white placeholder-slate-400 font-mono font-bold uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-amber-400"
                            >
                            <button type="submit" class="px-6 py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold shadow-lg transition cursor-pointer">
                                Gabung Sesi →
                            </button>
                        </div>
                        @error('access_code')
                            <p class="text-sm text-rose-300 font-semibold">{{ $message }}</p>
                        @enderror
                    </form>

                    @if($demoEvent)
                        <div class="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                            <span class="text-xs text-indigo-200">Ingin mencoba simulasi instan terlebih dahulu?</span>
                            <a href="{{ route('participant.join', ['code' => $demoEvent->access_code]) }}" class="px-3.5 py-1.5 rounded-lg bg-violet-500/30 hover:bg-violet-500/50 border border-violet-300/30 text-xs font-bold text-white transition">
                                Coba Ruang Demo ({{ $demoEvent->access_code }})
                            </a>
                        </div>
                    @endif
                </div>
            </div>

            <div class="lg:col-span-5 space-y-5">
                <div class="rounded-3xl overflow-hidden border border-white/15 shadow-2xl bg-slate-900/80">
                    <img src="{{ asset('images/hero_training_stage_1796018505563.jpg') }}" alt="Panggung Pelatihan NusantaraEdu" class="w-full h-64 object-cover">
                    <div class="p-5 space-y-4">
                        <h2 class="font-display font-bold text-xl">Kegiatan Pelatihan Aktif</h2>
                        @forelse($activeEvents as $ev)
                            <div class="p-3.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-3">
                                <div>
                                    <div class="font-bold text-sm text-white">{{ $ev->title }}</div>
                                    <div class="text-xs text-indigo-200 mt-0.5">
                                        Kode: <span class="font-mono font-bold text-amber-300">{{ $ev->access_code }}</span>
                                        · {{ $ev->event_date }}
                                    </div>
                                </div>
                                <div class="flex items-center gap-2">
                                    <a href="{{ route('projector.stage', $ev) }}" target="_blank" class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold">
                                        Proyektor
                                    </a>
                                    <a href="{{ route('participant.join', ['code' => $ev->access_code]) }}" class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold">
                                        Masuk
                                    </a>
                                </div>
                            </div>
                        @empty
                            <p class="text-sm text-slate-300">Belum ada kegiatan aktif. Login sebagai admin untuk membuat kegiatan baru.</p>
                        @endforelse
                    </div>
                </div>
            </div>
        </div>
    </main>
</div>
@endsection
