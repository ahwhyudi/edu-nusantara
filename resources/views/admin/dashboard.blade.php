@extends('layouts.app')

@section('title', 'Panel Admin — ' . ($settings->app_name ?? 'NusantaraEdu Live'))

@section('content')
@php
    $user = auth()->user();
    $roleLabels = [
        'super_admin' => 'Super Admin',
        'admin' => 'Admin Panitia',
        'presenter' => 'Pemateri',
    ];
    $navItems = [
        ['id' => 'overview', 'label' => 'Dashboard', 'icon' => 'layout-dashboard'],
        ['id' => 'live', 'label' => 'Pusat Kendali Live', 'icon' => 'radio'],
        ['id' => 'events', 'label' => 'Manajemen Kegiatan', 'icon' => 'calendar-days'],
        ['id' => 'participants', 'label' => 'Database Peserta', 'icon' => 'users'],
        ['id' => 'presentations', 'label' => 'Materi Presentasi', 'icon' => 'presentation'],
        ['id' => 'quizzes', 'label' => 'Manajemen Kuis', 'icon' => 'help-circle'],
        ['id' => 'game', 'label' => 'Coding Game', 'icon' => 'gamepad-2'],
        ['id' => 'hosts', 'label' => 'Karakter Virtual', 'icon' => 'bot'],
        ['id' => 'audio', 'label' => 'Audio & Backsound', 'icon' => 'volume-2'],
        ['id' => 'leaderboard', 'label' => 'Live Leaderboard', 'icon' => 'trophy'],
        ['id' => 'reports', 'label' => 'Laporan & Hasil', 'icon' => 'file-spreadsheet'],
        ['id' => 'settings', 'label' => 'Pengaturan Aplikasi', 'icon' => 'settings'],
    ];
@endphp

<div class="min-h-screen bg-slate-50 flex">
    {{-- Mobile Drawer Backdrop --}}
    <div id="sidebar-backdrop" class="hidden fixed inset-0 z-40 bg-slate-900/40 lg:hidden"></div>

    {{-- Light White Sidebar (1:1 AdminDashboard.tsx) --}}
    <aside id="admin-sidebar" class="fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-white border-r border-slate-200 flex flex-col shrink-0 transform -translate-x-full lg:translate-x-0 transition-transform duration-200 no-print">
        <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div class="min-w-0">
                <div class="font-display font-bold text-base text-violet-700 truncate">
                    {{ $settings->app_name }}
                </div>
                <div class="text-[11px] font-medium text-slate-500">
                    Panel Admin &amp; Pemateri
                </div>
            </div>
            <button type="button" id="btn-close-sidebar" class="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
                <i data-lucide="x" class="w-4 h-4"></i>
            </button>
        </div>

        <nav class="flex-1 overflow-y-auto px-3 py-3 space-y-1">
            @foreach($navItems as $item)
                @php
                    $isActive = $tab === $item['id'];
                    $href = route('admin.dashboard', array_filter([
                        'tab' => $item['id'],
                        'event_id' => $selectedEvent?->id,
                    ]));
                @endphp
                <a
                    href="{{ $href }}"
                    class="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap {{ $isActive ? 'bg-violet-700 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-100' }}"
                >
                    <i data-lucide="{{ $item['icon'] }}" class="w-4 h-4 shrink-0"></i>
                    <span class="truncate">{{ $item['label'] }}</span>
                </a>
            @endforeach
        </nav>

        <div class="p-3 border-t border-slate-200 bg-slate-50/70">
            <div class="px-2 mb-2.5">
                <div class="text-xs font-bold text-slate-900 truncate">{{ $user?->name ?? 'Admin' }}</div>
                <div class="text-[11px] font-semibold text-violet-700">
                    {{ $roleLabels[$user?->role ?? 'admin'] ?? ucfirst($user?->role ?? 'Admin') }}
                </div>
                <div class="text-[11px] text-slate-500 truncate">{{ $user?->email }}</div>
            </div>
            <div class="grid grid-cols-2 gap-1.5">
                <a href="{{ route('portal') }}" class="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100">
                    <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
                    Portal
                </a>
                <form method="POST" action="{{ route('admin.logout') }}">
                    @csrf
                    <button type="submit" class="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50">
                        <i data-lucide="log-out" class="w-3.5 h-3.5"></i>
                        Keluar
                    </button>
                </form>
            </div>
        </div>
    </aside>

    {{-- Main Column --}}
    <div class="flex-1 min-w-0 flex flex-col">
        {{-- Sticky Top Bar --}}
        <header class="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 no-print">
            <div class="flex items-center gap-2.5 min-w-0 flex-1">
                <button type="button" id="btn-open-sidebar" class="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0">
                    <i data-lucide="menu" class="w-4 h-4"></i>
                </button>
                <i data-lucide="bar-chart-3" class="w-4 h-4 text-violet-700 shrink-0 hidden sm:block"></i>
                <form method="GET" action="{{ route('admin.dashboard') }}" class="min-w-0 flex-1 max-w-md">
                    <input type="hidden" name="tab" value="{{ $tab }}">
                    <select
                        name="event_id"
                        onchange="this.form.submit()"
                        aria-label="Pilih Kegiatan Aktif"
                        class="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:border-violet-600 truncate"
                    >
                        @forelse($events as $ev)
                            <option value="{{ $ev->id }}" @selected($selectedEvent && $selectedEvent->id === $ev->id)>
                                {{ $ev->title }} ({{ $ev->access_code }})
                            </option>
                        @empty
                            <option value="">Belum ada kegiatan</option>
                        @endforelse
                    </select>
                </form>
            </div>

            <div class="flex items-center gap-2 shrink-0">
                @if($selectedEvent)
                    <a href="{{ route('projector.stage', $selectedEvent) }}" target="_blank" class="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap">
                        <i data-lucide="monitor" class="w-3.5 h-3.5"></i>
                        Proyektor
                    </a>
                    <a href="{{ route('admin.dashboard', ['tab' => 'live', 'event_id' => $selectedEvent->id]) }}" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-violet-700 text-white text-xs sm:text-sm font-semibold hover:bg-violet-800 whitespace-nowrap">
                        <i data-lucide="radio" class="w-3.5 h-3.5"></i>
                        Kendali Live
                    </a>
                @endif
            </div>
        </header>

        {{-- Flash Status & Validation Errors --}}
        <div class="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 space-y-3 no-print">
            @if(session('status'))
                <div class="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium flex items-center justify-between gap-3">
                    <span class="inline-flex items-center gap-2">
                        <i data-lucide="check-circle-2" class="w-4 h-4 text-emerald-600 shrink-0"></i>
                        {{ session('status') }}
                    </span>
                    <button type="button" onclick="this.parentElement.remove()" class="text-emerald-700 hover:text-emerald-900">
                        <i data-lucide="x" class="w-4 h-4"></i>
                    </button>
                </div>
            @endif

            @if($errors->any())
                <div class="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800">
                    <div class="font-semibold flex items-center gap-1.5 mb-1">
                        <i data-lucide="alert-circle" class="w-4 h-4 text-rose-600"></i>
                        Periksa kembali data yang dikirim:
                    </div>
                    <ul class="list-disc list-inside text-xs space-y-0.5">
                        @foreach($errors->all() as $err)
                            <li>{{ $err }}</li>
                        @endforeach
                    </ul>
                </div>
            @endif
        </div>

        {{-- Active Tab Content --}}
        <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6">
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
</div>

@push('scripts')
<script>
document.addEventListener('DOMContentLoaded', function () {
    const sidebar = document.getElementById('admin-sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    const openBtn = document.getElementById('btn-open-sidebar');
    const closeBtn = document.getElementById('btn-close-sidebar');

    function openDrawer() {
        sidebar.classList.remove('-translate-x-full');
        backdrop.classList.remove('hidden');
    }
    function closeDrawer() {
        sidebar.classList.add('-translate-x-full');
        backdrop.classList.add('hidden');
    }
    if (openBtn) openBtn.addEventListener('click', openDrawer);
    if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
    if (backdrop) backdrop.addEventListener('click', closeDrawer);
});
</script>
@endpush
@endsection
