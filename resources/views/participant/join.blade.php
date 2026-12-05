@extends('layouts.app')

@section('title', 'Masuk Ruang Kegiatan — ' . ($settings->app_name ?? 'NusantaraEdu Live'))

@section('content')
<div class="min-h-screen bg-slate-50 flex flex-col">
    {{-- Top Bar --}}
    <header class="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
        <a href="{{ route('portal') }}" class="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-violet-700 transition-colors">
            <i data-lucide="arrow-left" class="w-4 h-4"></i>
            Kembali ke Beranda
        </a>
        <span class="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
            {{ $settings->app_name }}
        </span>
    </header>

    {{-- Centered Card --}}
    <main class="flex-1 flex items-center justify-center p-6">
        <div class="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
            <div class="w-11 h-11 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center mb-4">
                <i data-lucide="users" class="w-5 h-5"></i>
            </div>
            <h1 class="font-display text-2xl font-bold text-slate-900">Masuk Ruang Kegiatan</h1>
            <p class="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Masukkan kode akses kegiatan yang dibagikan oleh panitia atau pemateri.
            </p>

            @if($errors->any())
                <div class="mt-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                    {{ $errors->first() }}
                </div>
            @endif

            <form method="POST" action="{{ route('participant.lookup') }}" class="mt-6 space-y-4">
                @csrf
                <div>
                    <label for="access_code" class="block text-xs font-semibold text-slate-700 mb-1.5">
                        Kode Akses Kegiatan
                    </label>
                    <input
                        id="access_code"
                        type="text"
                        name="access_code"
                        value="{{ old('access_code', $prefillCode) }}"
                        placeholder="Contoh: GTK2026"
                        autocomplete="off"
                        autofocus
                        required
                        class="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-lg font-mono-nums font-bold uppercase tracking-widest text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:border-violet-600"
                    >
                </div>

                <button
                    type="submit"
                    class="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-800 transition-colors"
                >
                    Lanjutkan
                    <i data-lucide="arrow-right" class="w-4 h-4"></i>
                </button>
            </form>

            <div class="mt-6 pt-5 border-t border-slate-200">
                <p class="text-xs text-slate-500 text-center mb-3">
                    Ingin mencoba simulasi tanpa kode panitia?
                </p>
                <form method="POST" action="{{ route('participant.lookup') }}">
                    @csrf
                    <input type="hidden" name="access_code" value="DEMO26">
                    <button
                        type="submit"
                        class="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-50 border border-blue-200 px-4 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-100 transition-colors"
                    >
                        <i data-lucide="sparkles" class="w-4 h-4"></i>
                        Buka Simulasi Pratinjau (DEMO26)
                    </button>
                </form>
            </div>
        </div>
    </main>
</div>
@endsection
