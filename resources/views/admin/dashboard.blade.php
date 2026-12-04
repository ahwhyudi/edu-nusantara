@extends('layouts.app')

@section('title', 'Admin Dashboard - ' . ($settings->app_name ?? 'NusantaraEdu Live'))

@section('content')
@php
    $navTabs = [
        'overview' => 'Ringkasan',
        'live' => 'Kontrol Live',
        'events' => 'Kegiatan',
        'participants' => 'Peserta',
        'presentations' => 'Presentasi & Slide',
        'quizzes' => 'Bank Kuis',
        'game' => 'Coding Game',
        'hosts' => 'Karakter Host',
        'audio' => 'Audio & SFX',
        'leaderboard' => 'Papan Peringkat',
        'reports' => 'Laporan',
        'settings' => 'Pengaturan',
    ];
@endphp

<div class="min-h-screen bg-slate-100 flex flex-col lg:flex-row">
    <!-- Sidebar -->
    <aside class="w-full lg:w-64 bg-slate-950 text-white shrink-0 flex flex-col">
        <div class="p-5 border-b border-white/10 flex items-center justify-between lg:justify-start gap-3">
            <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-amber-400 flex items-center justify-center font-display font-bold">NE</div>
            <div>
                <div class="font-display font-bold text-sm leading-tight">{{ $settings->app_name }}</div>
                <div class="text-[11px] text-indigo-300 capitalize">{{ str_replace('_', ' ', auth()->user()->role) }}</div>
            </div>
        </div>

        <div class="p-4 border-b border-white/10">
            <form method="GET" action="{{ route('admin.dashboard') }}">
                <input type="hidden" name="tab" value="{{ $tab }}">
                <label class="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Kegiatan Aktif</label>
                <select name="event_id" onchange="this.form.submit()" class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs font-semibold text-white">
                    @forelse($events as $ev)
                        <option value="{{ $ev->id }}" @selected($selectedEvent && $selectedEvent->id === $ev->id)>
                            {{ $ev->access_code }} — {{ \Illuminate\Support\Str::limit($ev->title, 26) }}
                        </option>
                    @empty
                        <option value="">Belum ada kegiatan</option>
                    @endforelse
                </select>
            </form>
        </div>

        <nav class="flex-1 p-3 flex lg:flex-col gap-1 overflow-x-auto">
            @foreach($navTabs as $key => $label)
                <a href="{{ route('admin.dashboard', ['event_id' => $selectedEvent?->id, 'tab' => $key]) }}"
                   class="px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition {{ $tab === $key ? 'bg-indigo-600 text-white shadow' : 'text-slate-300 hover:bg-white/10 hover:text-white' }}">
                    {{ $label }}
                </a>
            @endforeach
        </nav>

        <div class="p-4 border-t border-white/10 space-y-2">
            @if($selectedEvent)
                <a href="{{ route('admin.presenter', $selectedEvent) }}" class="block w-full text-center px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold">
                    Buka Mode Pemateri
                </a>
                <a href="{{ route('projector.stage', $selectedEvent) }}" target="_blank" class="block w-full text-center px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold">
                    Layar Proyektor ↗
                </a>
            @endif
            <form action="{{ route('admin.logout') }}" method="POST">
                @csrf
                <button type="submit" class="w-full px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-bold cursor-pointer">
                    Keluar ({{ auth()->user()->name }})
                </button>
            </form>
        </div>
    </aside>

    <!-- Main Area -->
    <main class="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-5">
        @if(session('status'))
            <div class="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold">
                {{ session('status') }}
            </div>
        @endif

        @if($errors->any())
            <div class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm space-y-1">
                @foreach($errors->all() as $err)
                    <div class="font-semibold">• {{ $err }}</div>
                @endforeach
            </div>
        @endif

        @if(in_array($tab, ['overview', 'live', 'events'], true))
            @include('admin.partials.overview_live_events')
        @elseif(in_array($tab, ['participants', 'presentations'], true))
            @include('admin.partials.participants_presentations')
        @elseif(in_array($tab, ['quizzes', 'game'], true))
            @include('admin.partials.quizzes_game')
        @else
            @include('admin.partials.media_reports_settings')
        @endif
    </main>
</div>
@endsection
