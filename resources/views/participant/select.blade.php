@extends('layouts.app')

@section('title', 'Pilih Nama Peserta - ' . $event->title)

@section('content')
<div class="min-h-screen bg-slate-100 py-8 px-4">
    <div class="max-w-3xl mx-auto space-y-6">
        <div class="bg-gradient-to-r from-indigo-900 to-violet-800 text-white rounded-3xl p-6 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
                <div class="text-xs font-bold uppercase tracking-wider text-indigo-200">Kode Kegiatan: {{ $event->access_code }}</div>
                <h1 class="font-display text-2xl font-bold mt-1">{{ $event->title }}</h1>
                <p class="text-sm text-indigo-100 mt-1">Pilih nama Anda dari daftar peserta di bawah ini untuk masuk ke ruang kegiatan.</p>
            </div>
            <a href="{{ route('participant.join') }}" class="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold shrink-0">
                Ganti Kode
            </a>
        </div>

        <form action="{{ route('participant.select') }}" method="GET" class="flex gap-2">
            <input
                type="text"
                name="q"
                value="{{ $search }}"
                placeholder="Cari nama, instansi, atau kode peserta..."
                class="flex-1 px-4 py-3 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
            <button type="submit" class="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold cursor-pointer">
                Cari
            </button>
        </form>

        @error('pin')
            <div class="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold">
                {{ $message }}
            </div>
        @enderror

        <div class="grid sm:grid-cols-2 gap-4">
            @forelse($participants as $p)
                <form action="{{ route('participant.bind') }}" method="POST" class="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm hover:border-indigo-400 transition flex flex-col justify-between gap-3">
                    @csrf
                    <input type="hidden" name="participant_id" value="{{ $p->id }}">
                    <div>
                        <div class="flex items-center justify-between gap-2">
                            <span class="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-mono text-xs font-bold">{{ $p->participant_code }}</span>
                            @if($p->group_name)
                                <span class="text-xs font-semibold text-slate-500">{{ $p->group_name }}</span>
                            @endif
                        </div>
                        <h3 class="font-bold text-slate-900 text-base mt-2">{{ $p->full_name }}</h3>
                        <p class="text-xs text-slate-600">{{ $p->institution }} @if($p->city) · {{ $p->city }} @endif</p>
                    </div>

                    @if($event->require_pin || $p->has_pin)
                        <div>
                            <input
                                type="password"
                                name="pin"
                                required
                                placeholder="Masukkan PIN Peserta"
                                class="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                        </div>
                    @endif

                    <button type="submit" class="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold transition cursor-pointer">
                        Masuk sebagai {{ $p->full_name }} →
                    </button>
                </form>
            @empty
                <div class="sm:col-span-2 bg-white border border-slate-200 rounded-2xl p-8 text-center text-slate-500 text-sm">
                    Data peserta tidak ditemukan. Hubungi admin untuk menambahkan nama Anda.
                </div>
            @endforelse
        </div>
    </div>
</div>
@endsection
