@extends('layouts.app')

@section('title', 'Pilih Nama Peserta — ' . $event->title)

@section('content')
<div class="min-h-screen bg-slate-50 flex flex-col">
    {{-- Top Bar --}}
    <header class="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
        <a href="{{ route('participant.join') }}" class="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-violet-700 transition-colors">
            <i data-lucide="arrow-left" class="w-4 h-4"></i>
            Ganti Kode
        </a>
        <div class="text-xs sm:text-sm font-medium text-slate-600">
            Kode: <span class="font-mono-nums font-bold text-violet-700">{{ $event->access_code }}</span>
        </div>
    </header>

    {{-- Step 2: Select Participant --}}
    <main id="step-select" class="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8">
        <div class="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
            @if(strtoupper($event->access_code) === 'DEMO26')
                <p class="text-xs font-semibold text-blue-700 mb-1">
                    Mode Pratinjau Lokal
                </p>
            @endif
            <h1 class="font-display text-xl sm:text-2xl font-bold text-slate-900">
                {{ $event->title }}
            </h1>
            <p class="mt-1 text-sm text-slate-600">
                Pilih nama Anda dari daftar peserta terdaftar (<span class="font-mono-nums font-semibold">{{ $participants->count() }}</span> peserta)
            </p>

            @if($errors->any())
                <div class="mt-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                    {{ $errors->first() }}
                </div>
            @endif

            {{-- Search --}}
            <form method="GET" action="{{ route('participant.select') }}" class="mt-5">
                <div class="relative">
                    <i data-lucide="search" class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
                    <input
                        id="participant-search"
                        type="text"
                        name="q"
                        value="{{ $search }}"
                        placeholder="Cari nama lengkap, instansi, atau kode peserta..."
                        class="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:border-violet-600"
                    >
                </div>
            </form>

            {{-- Participant Grid --}}
            @if($participants->isEmpty())
                <div class="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                    <p class="text-sm font-medium text-slate-700">Tidak ada nama peserta yang cocok.</p>
                    <p class="text-xs text-slate-500 mt-1">Coba kata kunci lain atau hubungi panitia untuk menambahkan data Anda.</p>
                </div>
            @else
                <div id="participant-grid" class="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[520px] overflow-y-auto pr-1">
                    @foreach($participants as $p)
                        @php
                            $needsPin = (bool) ($event->require_pin || $p->has_pin);
                            $subtitle = collect([$p->institution, $p->city])->filter()->implode(' · ');
                        @endphp
                        <button
                            type="button"
                            data-participant-card
                            data-search-text="{{ strtolower($p->full_name . ' ' . $p->institution . ' ' . ($p->city ?? '') . ' ' . $p->participant_code) }}"
                            data-id="{{ $p->id }}"
                            data-name="{{ $p->full_name }}"
                            data-institution="{{ $subtitle }}"
                            data-needs-pin="{{ $needsPin ? '1' : '0' }}"
                            class="text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-violet-400 hover:bg-violet-50/40 transition-colors flex items-center justify-between gap-3"
                        >
                            <div class="min-w-0">
                                <div class="font-semibold text-sm text-slate-900 truncate">{{ $p->full_name }}</div>
                                <div class="text-xs text-slate-500 truncate mt-0.5">{{ $subtitle ?: 'Peserta Terdaftar' }}</div>
                            </div>
                            <div class="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 shrink-0">
                                @if($needsPin)
                                    <i data-lucide="key-round" class="w-3.5 h-3.5 text-amber-600"></i>
                                @endif
                                Pilih
                            </div>
                        </button>
                    @endforeach
                </div>
            @endif
        </div>
    </main>

    {{-- Step 3: PIN Verification View (hidden until participant with PIN is clicked) --}}
    <main id="step-pin" class="hidden flex-1 flex items-center justify-center p-6">
        <div class="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
            <div class="w-11 h-11 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center mb-4">
                <i data-lucide="key-round" class="w-5 h-5"></i>
            </div>
            <h2 class="font-display text-xl font-bold text-slate-900">Verifikasi PIN Peserta</h2>
            <p class="mt-1 text-sm text-slate-600">
                Masukkan 4&ndash;12 digit PIN untuk masuk sebagai:
            </p>
            <div class="mt-3 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                <div id="pin-participant-name" class="font-semibold text-sm text-slate-900"></div>
                <div id="pin-participant-inst" class="text-xs text-slate-500 mt-0.5"></div>
            </div>

            <form id="bind-form" method="POST" action="{{ route('participant.bind') }}" class="mt-5 space-y-4">
                @csrf
                <input type="hidden" name="participant_id" id="bind-participant-id" value="">
                <div id="pin-input-wrap">
                    <label for="bind-pin" class="block text-xs font-semibold text-slate-700 mb-1.5">PIN Peserta</label>
                    <input
                        id="bind-pin"
                        type="password"
                        name="pin"
                        inputmode="numeric"
                        minlength="4"
                        maxlength="12"
                        placeholder="Masukkan PIN..."
                        class="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-mono-nums tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:border-violet-600"
                    >
                </div>

                <div class="flex items-center gap-3 pt-1">
                    <button
                        type="button"
                        id="btn-pin-back"
                        class="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        Kembali
                    </button>
                    <button
                        type="submit"
                        class="flex-[1.4] rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-800"
                    >
                        Masuk Ruang Kegiatan
                    </button>
                </div>
            </form>
        </div>
    </main>
</div>

@push('scripts')
<script>
document.addEventListener('DOMContentLoaded', function () {
    const searchInput = document.getElementById('participant-search');
    const cards = Array.from(document.querySelectorAll('[data-participant-card]'));
    const stepSelect = document.getElementById('step-select');
    const stepPin = document.getElementById('step-pin');
    const bindForm = document.getElementById('bind-form');
    const bindId = document.getElementById('bind-participant-id');
    const bindPin = document.getElementById('bind-pin');
    const pinName = document.getElementById('pin-participant-name');
    const pinInst = document.getElementById('pin-participant-inst');
    const backBtn = document.getElementById('btn-pin-back');

    if (searchInput) {
        searchInput.addEventListener('input', function () {
            const q = searchInput.value.trim().toLowerCase();
            cards.forEach(function (card) {
                const hay = card.dataset.searchText || '';
                card.classList.toggle('hidden', q !== '' && !hay.includes(q));
            });
        });
    }

    cards.forEach(function (card) {
        card.addEventListener('click', function () {
            const id = card.dataset.id;
            const needsPin = card.dataset.needsPin === '1';
            bindId.value = id;

            if (!needsPin) {
                bindPin.value = '';
                bindPin.removeAttribute('required');
                bindForm.submit();
                return;
            }

            pinName.textContent = card.dataset.name || '';
            pinInst.textContent = card.dataset.institution || '';
            bindPin.value = '';
            bindPin.setAttribute('required', 'required');
            stepSelect.classList.add('hidden');
            stepPin.classList.remove('hidden');
            setTimeout(() => bindPin.focus(), 60);
        });
    });

    if (backBtn) {
        backBtn.addEventListener('click', function () {
            stepPin.classList.add('hidden');
            stepSelect.classList.remove('hidden');
        });
    }
});
</script>
@endpush
@endsection
