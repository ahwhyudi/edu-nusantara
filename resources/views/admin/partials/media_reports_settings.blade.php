{{-- ===================================================================== --}}
{{-- TAB: VIRTUAL HOSTS (1:1 AdminVirtualHosts.tsx)                        --}}
{{-- ===================================================================== --}}
@if($tab === 'hosts')
    @if(!$selectedEvent)
        <div class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">Pilih kegiatan terlebih dahulu.</div>
    @else
        @php
            $expressions = [
                'idle' => 'Netral',
                'talking' => 'Berbicara',
                'happy' => 'Senang',
                'surprised' => 'Terkejut',
                'thinking' => 'Berpikir',
                'celebrating' => 'Selebrasi',
                'encouraging' => 'Menyemangati',
            ];
            $cues = [
                'opening' => 'Pembukaan Sesi',
                'before_quiz' => 'Sebelum Kuis Dimulai',
                'correct_answer' => 'Jawaban Benar',
                'wrong_answer' => 'Jawaban Kurang Tepat',
                'coding_game' => 'Tantangan Coding Game',
                'leaderboard' => 'Pengumuman Leaderboard',
                'closing' => 'Penutupan Pelatihan',
            ];
        @endphp
        <div class="space-y-6">
            <div>
                <h1 class="font-display text-2xl font-bold text-slate-900">Karakter Virtual &amp; Dialog Suara</h1>
                <p class="text-sm text-slate-600 mt-0.5">Uji ekspresi 2D ({{ $settings->host_a_name }} &amp; {{ $settings->host_b_name }}) dan sesuaikan naskah dialog Bahasa Indonesia (TTS).</p>
            </div>

            {{-- Live Expression Tester --}}
            <div class="space-y-3">
                <div class="flex flex-wrap items-center gap-1.5">
                    @foreach($expressions as $ek => $el)
                        <button type="button" data-test-expr="{{ $ek }}"
                                class="px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors {{ $ek === 'happy' ? 'border-violet-700 bg-violet-700 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50' }}">
                            {{ $el }}
                        </button>
                    @endforeach
                </div>
                <div id="admin-host-preview"></div>
            </div>

            {{-- 2-Col Editable Cues --}}
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                @foreach($cues as $cueKey => $cueLabel)
                    @php
                        $row = $dialogs->get($cueKey);
                        $lineA = $row?->host_a_line ?? '';
                        $lineB = $row?->host_b_line ?? '';
                    @endphp
                    <form method="POST" action="{{ route('admin.dialogs.update', $selectedEvent) }}" class="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                        @csrf
                        <input type="hidden" name="cue" value="{{ $cueKey }}">
                        <div class="flex items-center justify-between gap-2">
                            <h3 class="font-display font-bold text-sm text-slate-900">{{ $cueLabel }}</h3>
                            <span class="font-mono-nums text-[10px] font-semibold text-slate-400 uppercase">{{ $cueKey }}</span>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-violet-700 mb-1">{{ $settings->host_a_name }}</label>
                            <textarea name="host_a_line" rows="2" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs">{{ $lineA }}</textarea>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-blue-700 mb-1">{{ $settings->host_b_name }}</label>
                            <textarea name="host_b_line" rows="2" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs">{{ $lineB }}</textarea>
                        </div>
                        <div class="flex items-center justify-end gap-2 pt-1">
                            <button type="button" data-preview-cue="{{ $cueKey }}" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                                <i data-lucide="volume-2" class="w-3.5 h-3.5"></i>
                                Pratinjau
                            </button>
                            <button type="submit" class="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">
                                <i data-lucide="save" class="w-3.5 h-3.5"></i>
                                Simpan Dialog
                            </button>
                        </div>
                    </form>
                @endforeach
            </div>
        </div>

        <script>
        document.addEventListener('DOMContentLoaded', function () {
            const box = document.getElementById('admin-host-preview');
            const hostA = @json($settings->host_a_name ?: 'Kak Raka');
            const hostB = @json($settings->host_b_name ?: 'Bu Nadia');
            const rate = Number(@json($settings->default_tts_rate ?? 1.0));
            let curExpr = 'happy';
            let curA = 'Halo, Bapak dan Ibu Guru! Selamat datang di sesi pelatihan hari ini.';
            let curB = 'Sudah siap belajar, bermain, dan meraih poin tertinggi?';

            function draw(autoSpeak) {
                window.NusantaraHosts.renderStage(box, {
                    hostAName: hostA,
                    hostBName: hostB,
                    speaker: 'both',
                    expression: curExpr,
                    dialogText: curA,
                    secondaryDialogText: curB,
                    ttsRate: rate,
                    compact: false,
                    autoSpeak: Boolean(autoSpeak),
                });
            }

            document.querySelectorAll('[data-test-expr]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    curExpr = btn.dataset.testExpr;
                    document.querySelectorAll('[data-test-expr]').forEach((b) => {
                        b.className = b.dataset.testExpr === curExpr
                            ? 'px-3 py-1.5 rounded-xl border text-xs font-semibold border-violet-700 bg-violet-700 text-white'
                            : 'px-3 py-1.5 rounded-xl border text-xs font-semibold border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
                    });
                    draw(false);
                });
            });

            document.querySelectorAll('[data-preview-cue]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const form = btn.closest('form');
                    curA = form.querySelector('[name="host_a_line"]').value || '';
                    curB = form.querySelector('[name="host_b_line"]').value || '';
                    draw(true);
                    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
                });
            });

            draw(false);
        });
        </script>
    @endif

{{-- ===================================================================== --}}
{{-- TAB: AUDIO & BACKSOUND (1:1 AdminAudio.tsx)                           --}}
{{-- ===================================================================== --}}
@elseif($tab === 'audio')
    @if(!$selectedEvent)
        <div class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">Pilih kegiatan terlebih dahulu.</div>
    @else
        @php
            $slotMeta = [
                'opening' => 'Musik Pembukaan Semangat',
                'presentation' => 'Musik Latar Presentasi Tenang',
                'quiz' => 'Musik Kompetisi Kuis',
                'countdown' => 'Efek Hitung Mundur',
                'correct' => 'Efek Jawaban Benar',
                'wrong' => 'Efek Jawaban Kurang Tepat',
                'game' => 'Musik Tantangan Coding Game',
                'victory' => 'Efek Kemenangan',
                'leaderboard' => 'Musik Pengumuman Peringkat',
                'closing' => 'Musik Penutupan Hangat',
            ];
        @endphp
        <div class="space-y-6">
            <div>
                <h1 class="font-display text-2xl font-bold text-slate-900">Audio &amp; Backsound</h1>
                <p class="text-sm text-slate-600 mt-0.5">Kelola 10 slot musik latar dan efek suara. Gunakan synthesizer bawaan, URL audio, atau unggah MP3/WAV lokal.</p>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                @foreach($slotMeta as $slotKey => $defaultTitle)
                    @php
                        $asset = $audioAssets->get($slotKey);
                        $src = $asset?->source_type ?? 'synth';
                        $vol = $asset?->volume ?? 0.25;
                        $en = $asset ? (bool)$asset->enabled : true;
                    @endphp
                    <form method="POST" action="{{ route('admin.audio.update', $selectedEvent) }}" enctype="multipart/form-data" class="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                        @csrf
                        <input type="hidden" name="slot" value="{{ $slotKey }}">
                        <div class="flex items-start justify-between gap-2">
                            <div class="flex-1 min-w-0">
                                <input type="text" name="title" value="{{ $asset?->title ?? $defaultTitle }}" required class="w-full font-display font-bold text-sm text-slate-900 bg-transparent border-b border-transparent focus:border-violet-400 focus:outline-none">
                                <div class="text-[11px] font-mono-nums text-slate-400 uppercase mt-0.5">Slot: {{ $slotKey }}</div>
                            </div>
                            <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 shrink-0">
                                <input type="checkbox" name="enabled" value="1" @checked($en) class="rounded border-slate-300 text-violet-700">
                                Aktif
                            </label>
                        </div>

                        <div class="grid grid-cols-2 gap-3 items-center">
                            <div>
                                <label class="block text-[11px] font-semibold text-slate-600 mb-1">Sumber Audio</label>
                                <select name="source_type" class="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs">
                                    <option value="synth" @selected($src === 'synth')>Synth Bawaan</option>
                                    <option value="url" @selected($src === 'url')>URL Eksternal</option>
                                    <option value="upload" @selected($src === 'upload')>Unggah File Lokal</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-[11px] font-semibold text-slate-600 mb-1">
                                    Volume: <span class="font-mono-nums" data-vol-label>{{ (int) round($vol * 100) }}%</span>
                                </label>
                                <input type="range" name="volume" min="0" max="1" step="0.05" value="{{ $vol }}"
                                       oninput="this.parentElement.querySelector('[data-vol-label]').textContent = Math.round(this.value * 100) + '%'"
                                       class="w-full accent-violet-700">
                            </div>
                        </div>

                        <input type="text" name="audio_url" value="{{ $asset?->audio_url }}" placeholder="URL MP3/WAV/OGG (opsional)" class="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs">
                        <input type="file" name="audio_file" accept=".mp3,.wav,.ogg,.m4a" class="block w-full text-[11px] text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-slate-100 file:font-semibold">

                        <div class="flex items-center justify-end gap-2 pt-1">
                            <button type="button"
                                    onclick="const f=this.closest('form'); window.NusantaraAudio.previewSlot('{{ $slotKey }}', f.source_type.value, f.audio_url.value, f.volume.value)"
                                    class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                                <i data-lucide="play" class="w-3.5 h-3.5"></i>
                                Uji Audio
                            </button>
                            <button type="submit" class="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">
                                <i data-lucide="save" class="w-3.5 h-3.5"></i>
                                Simpan
                            </button>
                        </div>
                    </form>
                @endforeach
            </div>
        </div>
    @endif

{{-- ===================================================================== --}}
{{-- TAB: LEADERBOARD (1:1 LeaderboardView.tsx)                            --}}
{{-- ===================================================================== --}}
@elseif($tab === 'leaderboard')
    @if(!$selectedEvent)
        <div class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">Pilih kegiatan terlebih dahulu.</div>
    @else
        @php
            $limit = (int) request()->query('limit', 10);
            $shown = $limit === 0 ? $leaderboard : $leaderboard->take($limit);
            $p1 = $leaderboard->get(0);
            $p2 = $leaderboard->get(1);
            $p3 = $leaderboard->get(2);
        @endphp
        <div class="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-6">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 class="font-display text-xl sm:text-2xl font-bold text-slate-900">
                        {{ ($liveSession?->leaderboard_mode === 'final') ? 'Peringkat Akhir Pelatihan' : 'Live Leaderboard Sementara' }}
                    </h1>
                    <p class="text-xs text-slate-500 mt-0.5">Menampilkan {{ $shown->count() }} dari {{ $leaderboard->count() }} peserta</p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <div class="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                        @foreach([3 => 'Top 3', 10 => 'Top 10', 20 => 'Top 20', 0 => 'Semua'] as $lv => $ll)
                            <a href="{{ route('admin.dashboard', ['tab' => 'leaderboard', 'event_id' => $selectedEvent->id, 'limit' => $lv]) }}"
                               class="px-2.5 py-1.5 rounded-lg text-xs font-semibold {{ $limit === $lv ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-600 hover:text-slate-900' }}">
                                {{ $ll }}
                            </a>
                        @endforeach
                    </div>
                    <a href="{{ route('projector.stage', $selectedEvent) }}" target="_blank"
                       class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        <i data-lucide="monitor" class="w-3.5 h-3.5"></i>
                        Proyektor
                    </a>
                </div>
            </div>

            {{-- Top 3 Podium --}}
            @if($leaderboard->isNotEmpty())
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                    <div class="order-2 md:order-1 bg-slate-50 border border-slate-200 rounded-2xl p-5 text-center">
                        <div class="w-10 h-10 mx-auto rounded-full bg-slate-300 text-slate-800 flex items-center justify-center font-display font-extrabold text-sm mb-2">2</div>
                        <div class="font-display font-bold text-base text-slate-900 truncate">{{ $p2?->full_name ?? '—' }}</div>
                        <div class="text-xs text-slate-500 truncate mt-0.5">{{ $p2?->institution ?? '' }}</div>
                        <div class="mt-2 font-mono-nums text-2xl font-extrabold text-violet-700">{{ $p2?->total_points ?? 0 }} <span class="text-xs font-sans font-medium text-slate-500">poin</span></div>
                    </div>

                    <div class="order-1 md:order-2 bg-violet-50 border border-violet-200 rounded-2xl p-6 md:pb-8 text-center">
                        <div class="w-11 h-11 mx-auto rounded-full bg-amber-400 text-amber-950 flex items-center justify-center mb-2">
                            <i data-lucide="trophy" class="w-5 h-5"></i>
                        </div>
                        <div class="font-display font-bold text-base sm:text-lg text-slate-900 truncate">{{ $p1?->full_name ?? '—' }}</div>
                        <div class="text-xs text-slate-500 truncate mt-0.5">{{ $p1?->institution ?? '' }}</div>
                        <div class="mt-2 font-mono-nums text-3xl font-extrabold text-violet-700">{{ $p1?->total_points ?? 0 }} <span class="text-xs font-sans font-medium text-slate-500">poin</span></div>
                    </div>

                    <div class="order-3 bg-amber-50/50 border border-amber-200 rounded-2xl p-5 text-center">
                        <div class="w-10 h-10 mx-auto rounded-full bg-amber-200 text-amber-900 flex items-center justify-center font-display font-extrabold text-sm mb-2">3</div>
                        <div class="font-display font-bold text-base text-slate-900 truncate">{{ $p3?->full_name ?? '—' }}</div>
                        <div class="text-xs text-slate-500 truncate mt-0.5">{{ $p3?->institution ?? '' }}</div>
                        <div class="mt-2 font-mono-nums text-2xl font-extrabold text-violet-700">{{ $p3?->total_points ?? 0 }} <span class="text-xs font-sans font-medium text-slate-500">poin</span></div>
                    </div>
                </div>
            @endif

            {{-- Table --}}
            <div class="overflow-x-auto rounded-xl border border-slate-200">
                <table class="w-full text-sm">
                    <thead class="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                        <tr>
                            <th class="px-4 py-3 text-left">Peringkat</th>
                            <th class="px-4 py-3 text-left">Nama Peserta</th>
                            <th class="px-4 py-3 text-left">Instansi</th>
                            <th class="px-4 py-3 text-right">Kuis</th>
                            <th class="px-4 py-3 text-right">Game</th>
                            <th class="px-4 py-3 text-right">Total Poin</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        @forelse($shown as $idx => $row)
                            <tr class="hover:bg-slate-50">
                                <td class="px-4 py-3 font-mono-nums font-bold text-slate-700">#{{ $idx + 1 }}</td>
                                <td class="px-4 py-3 font-semibold text-slate-900">{{ $row->full_name }}</td>
                                <td class="px-4 py-3 text-slate-600">{{ $row->institution ?: '-' }}</td>
                                <td class="px-4 py-3 text-right font-mono-nums text-slate-700">{{ $row->quiz_points }}</td>
                                <td class="px-4 py-3 text-right font-mono-nums text-slate-700">{{ $row->game_points }}</td>
                                <td class="px-4 py-3 text-right font-mono-nums font-bold text-violet-700">
                                    <span class="inline-flex items-center gap-1">
                                        @if($idx === 0)
                                            <i data-lucide="award" class="w-4 h-4 text-amber-500"></i>
                                        @elseif($idx < 3)
                                            <i data-lucide="trending-up" class="w-3.5 h-3.5 text-emerald-600"></i>
                                        @endif
                                        {{ $row->total_points }}
                                    </span>
                                </td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="6" class="px-4 py-8 text-center text-slate-500">Belum ada skor yang tercatat.</td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </div>
    @endif

{{-- ===================================================================== --}}
{{-- TAB: REPORTS (1:1 AdminReports.tsx)                                   --}}
{{-- ===================================================================== --}}
@elseif($tab === 'reports')
    @if(!$selectedEvent)
        <div class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">Pilih kegiatan terlebih dahulu.</div>
    @else
        <div class="space-y-6">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
                <div>
                    <h1 class="font-display text-2xl font-bold text-slate-900">Laporan &amp; Hasil Pelatihan</h1>
                    <p class="text-sm text-slate-600 mt-0.5">Unduh rekapitulasi skor CSV, cetak PDF, atau simpan arsip laporan kegiatan.</p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <a href="{{ route('admin.reports.csv', $selectedEvent) }}"
                       class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">
                        <i data-lucide="file-spreadsheet" class="w-4 h-4"></i>
                        Ekspor CSV / Excel
                    </a>
                    <button type="button" onclick="window.print()"
                            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        <i data-lucide="printer" class="w-4 h-4"></i>
                        Cetak / PDF
                    </button>
                </div>
            </div>

            {{-- Full Participant Score Report Table --}}
            <div class="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                <div class="px-5 py-4 border-b border-slate-200">
                    <h2 class="font-display font-bold text-base text-slate-900">Rekap Nilai: {{ $selectedEvent->title }}</h2>
                    <p class="text-xs text-slate-500 mt-0.5">Kode {{ $selectedEvent->access_code }} &middot; {{ $selectedEvent->event_date }} &middot; {{ $participants->count() }} peserta</p>
                </div>
                <div class="overflow-x-auto">
                    <table class="w-full text-xs sm:text-sm">
                        <thead class="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                            <tr>
                                <th class="px-3 py-3 text-left">#</th>
                                <th class="px-3 py-3 text-left">Kode</th>
                                <th class="px-3 py-3 text-left">Nama Peserta</th>
                                <th class="px-3 py-3 text-left">Instansi</th>
                                <th class="px-3 py-3 text-left hidden lg:table-cell">Wilayah</th>
                                <th class="px-3 py-3 text-right">Kuis</th>
                                <th class="px-3 py-3 text-right">Bonus</th>
                                <th class="px-3 py-3 text-right">Game</th>
                                <th class="px-3 py-3 text-right">Total</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                            @php $partById = $participants->keyBy('id'); @endphp
                            @forelse($leaderboard as $idx => $entry)
                                @php $pm = $partById->get($entry->participant_id); @endphp
                                <tr class="hover:bg-slate-50">
                                    <td class="px-3 py-2.5 font-mono-nums font-bold text-slate-700">{{ $idx + 1 }}</td>
                                    <td class="px-3 py-2.5 font-mono-nums text-xs text-slate-500">{{ $pm?->participant_code ?? '-' }}</td>
                                    <td class="px-3 py-2.5 font-semibold text-slate-900">{{ $entry->full_name }}</td>
                                    <td class="px-3 py-2.5 text-slate-600">{{ $entry->institution ?: '-' }}</td>
                                    <td class="px-3 py-2.5 text-slate-500 text-xs hidden lg:table-cell">{{ collect([$pm?->city, $pm?->province])->filter()->implode(', ') ?: '-' }}</td>
                                    <td class="px-3 py-2.5 text-right font-mono-nums">{{ $entry->quiz_points }}</td>
                                    <td class="px-3 py-2.5 text-right font-mono-nums text-emerald-700">+{{ $entry->speed_bonus_total }}</td>
                                    <td class="px-3 py-2.5 text-right font-mono-nums">{{ $entry->game_points }}</td>
                                    <td class="px-3 py-2.5 text-right font-mono-nums font-bold text-violet-700">{{ $entry->total_points }}</td>
                                </tr>
                            @empty
                                <tr>
                                    <td colspan="9" class="px-4 py-8 text-center text-slate-500">Belum ada data nilai untuk kegiatan ini.</td>
                                </tr>
                            @endforelse
                        </tbody>
                    </table>
                </div>
            </div>

            {{-- Archive Snapshot Form --}}
            <div class="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4 no-print">
                <h2 class="font-display font-bold text-base text-slate-900">Simpan Arsip Berita Acara / Laporan</h2>
                <form method="POST" action="{{ route('admin.reports.store', $selectedEvent) }}" class="grid grid-cols-1 md:grid-cols-12 gap-3">
                    @csrf
                    <input type="text" name="title" required value="Laporan {{ $selectedEvent->title }} ({{ date('d/m/Y') }})" class="md:col-span-5 rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                    <input type="text" name="summary_notes" placeholder="Catatan evaluasi singkat pemateri..." class="md:col-span-5 rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                    <button type="submit" class="md:col-span-2 px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 whitespace-nowrap">
                        Simpan Arsip
                    </button>
                </form>

                @if($reports->isNotEmpty())
                    <div class="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                        @foreach($reports as $rep)
                            <div class="py-2.5 flex items-center justify-between gap-3 text-xs">
                                <div>
                                    <div class="font-semibold text-slate-900">{{ $rep->title }}</div>
                                    <div class="text-slate-500">{{ $rep->total_participants }} peserta &middot; {{ $rep->total_quiz_answers }} jawaban kuis &middot; {{ $rep->total_game_completions }} game selesai</div>
                                </div>
                                <span class="text-slate-400 font-mono-nums shrink-0">{{ $rep->created_at?->format('d M Y H:i') }}</span>
                            </div>
                        @endforeach
                    </div>
                @endif
            </div>
        </div>
    @endif

{{-- ===================================================================== --}}
{{-- TAB: SETTINGS (1:1 AdminSettings.tsx + Super Admin RBAC Staff)        --}}
{{-- ===================================================================== --}}
@elseif($tab === 'settings')
    <div class="max-w-3xl space-y-6">
        <div>
            <h1 class="font-display text-2xl font-bold text-slate-900">Pengaturan Aplikasi</h1>
            <p class="text-sm text-slate-600 mt-0.5">Sesuaikan identitas platform, nama karakter pemandu virtual, volume bawaan, dan kecepatan suara TTS.</p>
        </div>

        <form method="POST" action="{{ route('admin.settings.update') }}" enctype="multipart/form-data" class="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            @csrf
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Nama Aplikasi</label>
                    <input type="text" name="app_name" value="{{ $settings->app_name }}" required class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Warna Utama Brand</label>
                    <div class="flex items-center gap-2">
                        <input type="color" name="primary_color" value="{{ $settings->primary_color ?: '#6D28D9' }}" class="w-10 h-10 rounded-lg border border-slate-300">
                        <span class="font-mono-nums text-xs text-slate-600">{{ $settings->primary_color ?: '#6D28D9' }}</span>
                    </div>
                </div>
            </div>

            <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Tagline</label>
                <input type="text" name="tagline" value="{{ $settings->tagline }}" required class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
            </div>

            <div>
                <label class="block text-xs font-semibold text-slate-700 mb-1">Logo Aplikasi (Opsional, PNG/JPG maks 2 MB)</label>
                <input type="file" name="logo_file" accept="image/*" class="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:bg-violet-50 file:text-violet-700 file:font-semibold">
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Nama Pemandu Virtual A (Pria)</label>
                    <input type="text" name="host_a_name" value="{{ $settings->host_a_name }}" required class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Nama Pemandu Virtual B (Wanita)</label>
                    <input type="text" name="host_b_name" value="{{ $settings->host_b_name }}" required class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Volume Musik: <span id="lbl-mv" class="font-mono-nums">{{ (int)round(($settings->default_music_volume ?? 0.25)*100) }}%</span></label>
                    <input type="range" name="default_music_volume" min="0" max="1" step="0.05" value="{{ $settings->default_music_volume ?? 0.25 }}" oninput="document.getElementById('lbl-mv').textContent=Math.round(this.value*100)+'%'" class="w-full accent-violet-700">
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Volume SFX: <span id="lbl-sv" class="font-mono-nums">{{ (int)round(($settings->default_sfx_volume ?? 0.65)*100) }}%</span></label>
                    <input type="range" name="default_sfx_volume" min="0" max="1" step="0.05" value="{{ $settings->default_sfx_volume ?? 0.65 }}" oninput="document.getElementById('lbl-sv').textContent=Math.round(this.value*100)+'%'" class="w-full accent-violet-700">
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Kecepatan TTS: <span id="lbl-tr" class="font-mono-nums">{{ number_format((float)($settings->default_tts_rate ?? 1.0), 2) }}x</span></label>
                    <input type="range" name="default_tts_rate" min="0.6" max="1.5" step="0.05" value="{{ $settings->default_tts_rate ?? 1.0 }}" oninput="document.getElementById('lbl-tr').textContent=Number(this.value).toFixed(2)+'x'" class="w-full accent-violet-700">
                </div>
            </div>

            <div class="flex justify-end pt-2">
                <button type="submit" class="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800">
                    <i data-lucide="save" class="w-4 h-4"></i>
                    Simpan Pengaturan
                </button>
            </div>
        </form>

        {{-- Super Admin RBAC Staff Management --}}
        @if(auth()->user()?->isSuperAdmin())
            <div class="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
                <div>
                    <h2 class="font-display font-bold text-base text-slate-900">Kelola Akun Staf (Super Admin)</h2>
                    <p class="text-xs text-slate-500 mt-0.5">Tambahkan akun Admin Panitia atau Pemateri untuk mengakses dashboard.</p>
                </div>

                <form method="POST" action="{{ route('admin.staff.store') }}" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    @csrf
                    <input type="text" name="name" required placeholder="Nama Lengkap" class="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <input type="email" name="email" required placeholder="Email Akun" class="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <input type="password" name="password" required minlength="8" placeholder="Kata sandi (min. 8 karakter)" class="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <div class="flex gap-2">
                        <select name="role" class="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm">
                            <option value="presenter">Pemateri</option>
                            <option value="admin">Admin Panitia</option>
                        </select>
                        <button type="submit" class="px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 whitespace-nowrap">
                            Tambah
                        </button>
                    </div>
                </form>

                <div class="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                    @foreach($staffUsers as $su)
                        <div class="py-2.5 flex items-center justify-between gap-3 text-sm">
                            <div class="min-w-0">
                                <div class="font-semibold text-slate-900 truncate">{{ $su->name }}</div>
                                <div class="text-xs text-slate-500 truncate">{{ $su->email }} &middot; <span class="font-semibold text-violet-700 uppercase">{{ $su->role }}</span></div>
                            </div>
                            @if(!$su->isSuperAdmin() && $su->id !== auth()->id())
                                <form method="POST" action="{{ route('admin.staff.destroy', $su) }}" onsubmit="return confirm('Hapus akun staf {{ addslashes($su->name) }}?')">
                                    @csrf
                                    @method('DELETE')
                                    <button type="submit" class="px-2.5 py-1 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50">
                                        Hapus
                                    </button>
                                </form>
                            @endif
                        </div>
                    @endforeach
                </div>
            </div>
        @endif
    </div>
@endif
