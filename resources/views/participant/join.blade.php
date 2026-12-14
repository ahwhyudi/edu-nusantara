@extends('layouts.app')

@section('title', 'Gabung Peserta - ' . ($settings->app_name ?? 'NusantaraEdu Live'))

@section('content')
<div class="min-h-screen bg-gradient-to-br from-indigo-950 via-violet-950 to-slate-950 text-white flex items-center justify-center p-4">
    <div class="w-full max-w-md bg-white/10 backdrop-blur-xl border border-white/15 rounded-3xl p-7 shadow-2xl space-y-6">
        <div class="flex items-center justify-between">
            <a href="{{ route('portal') }}" class="text-xs font-bold text-indigo-200 hover:text-white">← Kembali ke Beranda</a>
            <span class="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 text-[11px] font-bold">Mode Peserta</span>
        </div>

        <div class="space-y-1">
            <h1 class="font-display text-2xl font-bold">Gabung Kegiatan Pelatihan</h1>
            <p class="text-sm text-indigo-200">Masukkan kode kegiatan yang diberikan oleh pemateri atau panitia.</p>
        </div>

        <form action="{{ route('participant.lookup') }}" method="POST" class="space-y-4">
            @csrf
            <div>
                <label for="access_code" class="block text-xs font-bold uppercase tracking-wider text-indigo-200 mb-2">Kode Kegiatan</label>
                <input
                    id="access_code"
                    name="access_code"
                    type="text"
                    required
                    autofocus
                    value="{{ old('access_code', $prefillCode) }}"
                    placeholder="Contoh: DEMO26"
                    class="w-full px-4 py-3.5 rounded-xl bg-slate-950/60 border border-white/20 text-white font-mono text-lg font-bold uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                @error('access_code')
                    <p class="mt-2 text-sm text-rose-300 font-semibold">{{ $message }}</p>
                @enderror
            </div>

            <button type="submit" class="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold shadow-lg transition cursor-pointer">
                Periksa Kode Kegiatan
            </button>
        </form>
    </div>
</div>
@endsection
