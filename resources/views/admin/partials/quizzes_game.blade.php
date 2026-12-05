@if(!$selectedEvent)
    <div class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
        Pilih atau buat kegiatan terlebih dahulu untuk mengelola data ini.
    </div>

{{-- ===================================================================== --}}
{{-- TAB: QUIZZES (1:1 AdminQuizzes.tsx)                                   --}}
{{-- ===================================================================== --}}
@elseif($tab === 'quizzes')
    @php
        $selectedQuizId = (int) request()->query('quiz_id', $quizzes->first()?->id ?? 0);
        $activeQuiz = $quizzes->firstWhere('id', $selectedQuizId) ?? $quizzes->first();
        $formulaLabels = [
            'linear' => 'Linear (Proporsional)',
            'tiered' => 'Bertingkat (Tiered)',
            'exponential' => 'Eksponensial (Cepat)',
        ];
        $typeLabels = [
            'multiple_choice' => 'Pilihan Ganda',
            'true_false' => 'Benar / Salah',
            'short_answer' => 'Jawaban Singkat',
        ];
    @endphp
    <div class="space-y-6">
        <div>
            <h1 class="font-display text-2xl font-bold text-slate-900">Manajemen Kuis &amp; Soal</h1>
            <p class="text-sm text-slate-600 mt-0.5">Susun set kuis, atur formula bonus kecepatan, dan kelola bank pertanyaan.</p>
        </div>

        {{-- Create Quiz Set Row --}}
        <div class="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <h2 class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Buat Set Kuis Baru</h2>
            <form method="POST" action="{{ route('admin.quizzes.store', $selectedEvent) }}" class="grid grid-cols-1 md:grid-cols-12 gap-3">
                @csrf
                <input type="text" name="title" required placeholder="Judul Set Kuis (mis. Kuis Modul 1)" class="md:col-span-5 rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                <input type="text" name="description" placeholder="Deskripsi singkat (opsional)" class="md:col-span-3 rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                <select name="speed_formula" class="md:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-800">
                    @foreach($formulaLabels as $fk => $fl)
                        <option value="{{ $fk }}">{{ $fl }}</option>
                    @endforeach
                </select>
                <button type="submit" class="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 whitespace-nowrap">
                    <i data-lucide="plus" class="w-4 h-4"></i>
                    Buat Set
                </button>
            </form>
        </div>

        {{-- Quiz Set Tabs --}}
        @if($quizzes->isNotEmpty())
            <div class="flex flex-wrap items-center gap-2">
                @foreach($quizzes as $qz)
                    @php $isAct = $activeQuiz && $activeQuiz->id === $qz->id; @endphp
                    <div class="inline-flex items-center rounded-xl border {{ $isAct ? 'border-violet-700 bg-violet-700 text-white' : 'border-slate-200 bg-white text-slate-700' }}">
                        <a href="{{ route('admin.dashboard', ['tab' => 'quizzes', 'event_id' => $selectedEvent->id, 'quiz_id' => $qz->id]) }}"
                           class="px-3.5 py-2 text-xs font-semibold">
                            {{ $qz->title }}
                            <span class="ml-1 font-mono-nums opacity-80">({{ $qz->questions->count() }})</span>
                        </a>
                        <form method="POST" action="{{ route('admin.quizzes.destroy', [$selectedEvent, $qz]) }}" onsubmit="return confirm('Hapus set kuis {{ addslashes($qz->title) }} beserta seluruh soalnya?')">
                            @csrf
                            @method('DELETE')
                            <button type="submit" class="pr-2.5 pl-1 py-2 opacity-70 hover:opacity-100" title="Hapus Set Kuis">
                                <i data-lucide="x" class="w-3.5 h-3.5"></i>
                            </button>
                        </form>
                    </div>
                @endforeach
            </div>
        @endif

        @if($activeQuiz)
            {{-- 2-Col Question Builder + Question List --}}
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div class="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
                    <h2 class="font-display font-bold text-base text-slate-900 mb-1">Tambah Soal ke "{{ $activeQuiz->title }}"</h2>
                    <p class="text-xs text-slate-500 mb-4">Formula bonus: {{ $formulaLabels[$activeQuiz->speed_formula] ?? $activeQuiz->speed_formula }}</p>

                    <form method="POST" action="{{ route('admin.questions.store', [$selectedEvent, $activeQuiz]) }}" class="space-y-3.5">
                        @csrf
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Tipe Soal</label>
                            <select id="q-type-select" name="type" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                                <option value="multiple_choice">Pilihan Ganda</option>
                                <option value="true_false">Benar / Salah</option>
                                <option value="short_answer">Jawaban Singkat</option>
                            </select>
                        </div>

                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Pertanyaan</label>
                            <textarea name="prompt" rows="3" required placeholder="Tuliskan pertanyaan kuis di sini..." class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"></textarea>
                        </div>

                        <div id="q-options-wrap">
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Opsi Jawaban (1 opsi per baris)</label>
                            <textarea name="options_raw" rows="4" placeholder="Opsi A&#10;Opsi B&#10;Opsi C&#10;Opsi D" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"></textarea>
                        </div>

                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Kunci Jawaban Persis</label>
                            <input type="text" name="correct_answer" required placeholder="Ketik teks jawaban yang benar..." class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                            <p class="text-[11px] text-slate-500 mt-0.5">Untuk Benar/Salah ketik <code class="font-mono-nums">Benar</code> atau <code class="font-mono-nums">Salah</code>.</p>
                        </div>

                        <div class="grid grid-cols-3 gap-2">
                            <div>
                                <label class="block text-[11px] font-semibold text-slate-700 mb-1">Durasi (dtk)</label>
                                <input type="number" name="duration_seconds" value="20" min="5" max="300" required class="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-mono-nums">
                            </div>
                            <div>
                                <label class="block text-[11px] font-semibold text-slate-700 mb-1">Poin Dasar</label>
                                <input type="number" name="base_points" value="100" min="10" max="1000" required class="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-mono-nums">
                            </div>
                            <div>
                                <label class="block text-[11px] font-semibold text-slate-700 mb-1">Maks Bonus</label>
                                <input type="number" name="max_speed_bonus" value="50" min="0" max="500" required class="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-mono-nums">
                            </div>
                        </div>

                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Pembahasan Singkat (Opsional)</label>
                            <textarea name="explanation" rows="2" placeholder="Muncul setelah peserta menjawab atau waktu ditutup..." class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"></textarea>
                        </div>

                        <button type="submit" class="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800">
                            <i data-lucide="plus-circle" class="w-4 h-4"></i>
                            Simpan Soal Kuis
                        </button>
                    </form>
                </div>

                <div class="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
                    <div class="flex items-center justify-between">
                        <h2 class="font-display font-bold text-base text-slate-900">
                            Daftar Soal ({{ $activeQuiz->questions->count() }})
                        </h2>
                        <a href="{{ route('admin.dashboard', ['tab' => 'live', 'event_id' => $selectedEvent->id]) }}" class="text-xs font-semibold text-violet-700 hover:underline">
                            Jalankan di Kendali Live &rarr;
                        </a>
                    </div>

                    @forelse($activeQuiz->questions as $idx => $q)
                        <div class="rounded-xl border border-slate-200 p-4 space-y-2.5">
                            <div class="flex items-start justify-between gap-3">
                                <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                                    <span class="font-mono-nums px-2 py-0.5 rounded bg-violet-50 text-violet-700">#{{ $idx + 1 }}</span>
                                    <span class="px-2 py-0.5 rounded bg-slate-100 text-slate-700">{{ $typeLabels[$q->type] ?? $q->type }}</span>
                                    <span class="text-slate-500 font-mono-nums">{{ $q->duration_seconds }} dtk &middot; {{ $q->base_points }}+{{ $q->max_speed_bonus }} poin</span>
                                </div>
                                <form method="POST" action="{{ route('admin.questions.destroy', [$selectedEvent, $q]) }}" onsubmit="return confirm('Hapus soal ini?')">
                                    @csrf
                                    @method('DELETE')
                                    <button type="submit" class="p-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50" title="Hapus Soal">
                                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                                    </button>
                                </form>
                            </div>
                            <p class="text-sm font-semibold text-slate-900">{{ $q->prompt }}</p>
                            @if(is_array($q->options) && count($q->options))
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                    @foreach($q->options as $oi => $opt)
                                        @php $isCor = trim($opt) === trim($q->correct_answer); @endphp
                                        <div class="px-3 py-1.5 rounded-lg border text-xs {{ $isCor ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold' : 'border-slate-200 bg-slate-50 text-slate-700' }}">
                                            {{ chr(65 + $oi) }}. {{ $opt }}
                                        </div>
                                    @endforeach
                                </div>
                            @else
                                <div class="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
                                    Kunci: <strong>{{ $q->correct_answer }}</strong>
                                </div>
                            @endif
                            @if($q->explanation)
                                <p class="text-xs text-slate-500">Pembahasan: {{ $q->explanation }}</p>
                            @endif
                        </div>
                    @empty
                        <div class="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
                            Belum ada soal di set kuis ini. Tambahkan melalui formulir di sebelah kiri.
                        </div>
                    @endforelse
                </div>
            </div>
        @else
            <div class="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-sm text-slate-500">
                Belum ada set kuis. Buat set kuis pertama Anda di atas.
            </div>
        @endif
    </div>

    <script>
    document.addEventListener('DOMContentLoaded', function () {
        const sel = document.getElementById('q-type-select');
        const wrap = document.getElementById('q-options-wrap');
        if (sel && wrap) {
            const sync = () => wrap.classList.toggle('hidden', sel.value !== 'multiple_choice');
            sel.addEventListener('change', sync);
            sync();
        }
    });
    </script>

{{-- ===================================================================== --}}
{{-- TAB: CODING GAME (1:1 AdminCodingGame.tsx + Embedded Tester Arena)    --}}
{{-- ===================================================================== --}}
@elseif($tab === 'game')
    @php
        $enabledLevels = $gameConfig?->enabled_levels ?? ['level-1', 'level-2', 'level-3', 'level-4', 'level-5'];
    @endphp
    <div class="space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
                <h1 class="font-display text-2xl font-bold text-slate-900">Pengaturan Coding Game</h1>
                <p class="text-sm text-slate-600 mt-0.5">Aktifkan level tantangan, atur poin dasar &amp; bonus efisiensi, dan uji langsung arena robot.</p>
            </div>
            <form method="POST" action="{{ route('admin.coding-game.reset', $selectedEvent) }}" onsubmit="return confirm('Reset semua skor Coding Game peserta pada kegiatan ini?')">
                @csrf
                <button type="submit" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50">
                    <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>
                    Reset Skor Game
                </button>
            </form>
        </div>

        {{-- Config Form --}}
        <form method="POST" action="{{ route('admin.coding-game.update', $selectedEvent) }}" class="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
            @csrf
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Poin Dasar per Level</label>
                    <input type="number" name="base_level_points" value="{{ $gameConfig?->base_level_points ?? 150 }}" min="50" max="1000" required class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono-nums font-bold">
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Bonus Efisiensi (3 Bintang)</label>
                    <input type="number" name="efficiency_bonus" value="{{ $gameConfig?->efficiency_bonus ?? 50 }}" min="0" max="500" required class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono-nums font-bold">
                </div>
            </div>

            <div>
                <div class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">Level Aktif (5 Level Standar)</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    @foreach($gameLevels as $lvl)
                        @php $checked = in_array($lvl['id'], $enabledLevels, true); @endphp
                        <label class="cursor-pointer rounded-xl border p-3.5 flex flex-col justify-between gap-2 transition-colors {{ $checked ? 'border-violet-400 bg-violet-50/40' : 'border-slate-200 bg-white' }}">
                            <div class="flex items-start justify-between gap-2">
                                <span class="text-xs font-bold text-violet-700">Level {{ $lvl['number'] }}</span>
                                <input type="checkbox" name="enabled_levels[]" value="{{ $lvl['id'] }}" @checked($checked) class="rounded border-slate-300 text-violet-700">
                            </div>
                            <div>
                                <div class="text-sm font-bold text-slate-900">{{ $lvl['title'] }}</div>
                                <div class="text-[11px] text-slate-500 mt-0.5">{{ $lvl['gridSize'] }}&times;{{ $lvl['gridSize'] }} &middot; Opt {{ $lvl['optimalBlocks'] }} blok</div>
                            </div>
                        </label>
                    @endforeach
                </div>
            </div>

            <div class="flex justify-end">
                <button type="submit" class="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800">
                    <i data-lucide="save" class="w-4 h-4"></i>
                    Simpan Konfigurasi Game
                </button>
            </div>
        </form>

        {{-- Embedded Interactive Tester Arena (1:1 CodingGameView.tsx) --}}
        <div class="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                    <h2 class="font-display font-bold text-base text-slate-900">Pratinjau &amp; Uji Coba Arena Robot</h2>
                    <p class="text-xs text-slate-500">Simulasi lokal identik dengan layar peserta (tidak menambah skor leaderboard).</p>
                </div>
                <div id="adm-game-tabs" class="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start"></div>
            </div>
            <div id="adm-game-arena"></div>
        </div>

        {{-- Recent Completions --}}
        <div class="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div class="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h2 class="font-display font-bold text-sm text-slate-900">Riwayat Penyelesaian Peserta Terbaru</h2>
                <span class="text-xs text-slate-500 font-mono-nums">{{ $gameResults->count() }} catatan</span>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-sm">
                    <thead class="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                        <tr>
                            <th class="px-4 py-2.5 text-left">Peserta</th>
                            <th class="px-4 py-2.5 text-left">Level</th>
                            <th class="px-4 py-2.5 text-center">Blok</th>
                            <th class="px-4 py-2.5 text-center">Bintang</th>
                            <th class="px-4 py-2.5 text-right">Poin</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        @forelse($gameResults as $gr)
                            <tr>
                                <td class="px-4 py-2.5 font-semibold text-slate-900">{{ $gr->participant_name }}</td>
                                <td class="px-4 py-2.5 font-mono-nums text-xs text-slate-600">{{ strtoupper($gr->level_id) }}</td>
                                <td class="px-4 py-2.5 text-center font-mono-nums text-xs">{{ $gr->blocks_used }}</td>
                                <td class="px-4 py-2.5 text-center">
                                    <span class="inline-flex items-center gap-0.5">
                                        @for($st = 1; $st <= 3; $st++)
                                            <i data-lucide="star" class="w-3.5 h-3.5 {{ $st <= $gr->stars ? 'text-amber-500 fill-amber-400' : 'text-slate-300' }}"></i>
                                        @endfor
                                    </span>
                                </td>
                                <td class="px-4 py-2.5 text-right font-mono-nums font-bold text-emerald-700">+{{ $gr->points_awarded }}</td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="5" class="px-4 py-6 text-center text-xs text-slate-500">Belum ada peserta yang menyelesaikan level Coding Game.</td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </div>
    </div>

    <script>
    document.addEventListener('DOMContentLoaded', function () {
        const levels = @json($gameLevels);
        const DIR_ROT = { N: 0, E: 90, S: 180, W: 270 };
        const TL = { N: 'W', W: 'S', S: 'E', E: 'N' };
        const TR = { N: 'E', E: 'S', S: 'W', W: 'N' };
        const DD = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } };
        const META = {
            FORWARD: { l: 'Maju', c: 'bg-blue-600 text-white', i: 'arrow-up' },
            TURN_LEFT: { l: 'Kiri', c: 'bg-violet-600 text-white', i: 'rotate-ccw' },
            TURN_RIGHT: { l: 'Kanan', c: 'bg-indigo-600 text-white', i: 'rotate-cw' },
            BACKWARD: { l: 'Mundur', c: 'bg-slate-700 text-white', i: 'arrow-down' },
        };

        let curId = levels[0]?.id || 'level-1';
        let blocks = [];
        let bot = null;
        let dir = 'E';
        let trail = [];
        let msg = '';
        let timers = [];

        function getLvl() { return levels.find((l) => l.id === curId) || levels[0]; }
        function resetBot() {
            timers.forEach(clearTimeout);
            timers = [];
            const l = getLvl();
            bot = { x: l.start.x, y: l.start.y };
            dir = l.startDir || 'E';
            trail = [l.start.x + ',' + l.start.y];
        }

        function render() {
            const l = getLvl();
            if (!bot) resetBot();

            const tabs = document.getElementById('adm-game-tabs');
            tabs.innerHTML = levels.map((lv) =>
                '<button type="button" data-lv="' + lv.id + '" class="px-2.5 py-1 rounded-lg text-xs font-semibold ' +
                (lv.id === curId ? 'bg-white text-violet-700 shadow-sm' : 'text-slate-600') + '">Lv.' + lv.number + '</button>'
            ).join('');
            tabs.querySelectorAll('[data-lv]').forEach((b) => b.addEventListener('click', () => {
                curId = b.dataset.lv;
                blocks = [];
                msg = '';
                resetBot();
                render();
            }));

            const obs = new Set((l.obstacles || []).map((o) => o.x + ',' + o.y));
            const tr = new Set(trail);
            let grid = '';
            for (let y = 0; y < l.gridSize; y++) {
                for (let x = 0; x < l.gridSize; x++) {
                    const k = x + ',' + y;
                    const isB = bot.x === x && bot.y === y;
                    const isG = l.goal.x === x && l.goal.y === y;
                    const isO = obs.has(k);
                    const isT = tr.has(k) && !isB && !isO;
                    let cls = 'bg-white border-slate-200', inner = '';
                    if (isO) { cls = 'bg-slate-800 border-slate-700'; inner = '<div class="w-3/5 h-3/5 rounded bg-slate-600/80"></div>'; }
                    else if (isB) { cls = 'bg-blue-50 border-violet-300'; inner = '<div class="w-4/5 h-4/5 rounded-xl bg-violet-700 text-white flex items-center justify-center" style="transform:rotate(' + (DIR_ROT[dir]||0) + 'deg)"><i data-lucide="arrow-up" class="w-4 h-4"></i></div>'; }
                    else if (isG) { cls = 'bg-emerald-50 border-emerald-300'; inner = '<i data-lucide="flag" class="w-4 h-4 text-emerald-600"></i>'; }
                    else if (l.start.x === x && l.start.y === y) { inner = '<span class="text-[8px] font-bold text-slate-400">MULAI</span>'; }
                    else if (isT) { cls = 'bg-blue-50 border-blue-200'; }
                    grid += '<div class="rounded-lg border aspect-square flex items-center justify-center ' + cls + '">' + inner + '</div>';
                }
            }

            const arena = document.getElementById('adm-game-arena');
            arena.innerHTML =
                '<div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">' +
                    '<div class="lg:col-span-5 flex flex-col items-center">' +
                        '<div class="w-full max-w-[320px] aspect-square bg-slate-50 border border-slate-200 rounded-2xl p-2.5 grid gap-1" style="grid-template-columns:repeat(' + l.gridSize + ',minmax(0,1fr))">' + grid + '</div>' +
                        '<p class="mt-2 text-xs text-slate-500">Level ' + l.number + ': ' + l.title + ' &middot; Opt ' + l.optimalBlocks + ' blok</p>' +
                    '</div>' +
                    '<div class="lg:col-span-7 space-y-3">' +
                        '<div class="flex flex-wrap gap-2">' +
                            Object.keys(META).map((t) =>
                                '<button type="button" data-add="' + t + '" class="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold ' + META[t].c + '"><i data-lucide="' + META[t].i + '" class="w-3.5 h-3.5"></i>' + META[t].l + '</button>'
                            ).join('') +
                        '</div>' +
                        '<div class="min-h-[84px] rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 flex flex-wrap gap-1.5 items-start">' +
                            (!blocks.length ? '<span class="text-xs text-slate-400">Klik blok perintah di atas untuk uji coba.</span>' :
                            blocks.map((t, i) => '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ' + META[t].c + '">' + (i+1) + '. ' + META[t].l + '</span>').join('')) +
                        '</div>' +
                        '<div class="flex gap-2">' +
                            '<button type="button" id="adm-run" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">Jalankan</button>' +
                            '<button type="button" id="adm-rst" class="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700">Reset</button>' +
                            '<button type="button" id="adm-clr" class="px-4 py-2 rounded-xl border border-rose-200 text-xs font-semibold text-rose-700">Hapus</button>' +
                        '</div>' +
                        (msg ? '<p class="text-xs font-semibold text-violet-700">' + msg + '</p>' : '') +
                    '</div>' +
                '</div>';

            arena.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => {
                if (blocks.length < l.maxBlocks) { blocks.push(b.dataset.add); render(); }
            }));
            document.getElementById('adm-rst').addEventListener('click', () => { msg = ''; resetBot(); render(); });
            document.getElementById('adm-clr').addEventListener('click', () => { blocks = []; msg = ''; resetBot(); render(); });
            document.getElementById('adm-run').addEventListener('click', () => {
                resetBot();
                msg = '';
                let x = l.start.x, y = l.start.y, d = l.startDir || 'E';
                const frames = [];
                let crashed = false;
                for (const c of blocks) {
                    if (c === 'TURN_LEFT') d = TL[d];
                    else if (c === 'TURN_RIGHT') d = TR[d];
                    else {
                        const dt = DD[d], m = c === 'FORWARD' ? 1 : -1;
                        const nx = x + dt.x * m, ny = y + dt.y * m;
                        if (nx < 0 || ny < 0 || nx >= l.gridSize || ny >= l.gridSize || obs.has(nx + ',' + ny)) { crashed = true; break; }
                        x = nx; y = ny;
                    }
                    frames.push({ x, y, d });
                    if (x === l.goal.x && y === l.goal.y) break;
                }
                frames.forEach((f, i) => timers.push(setTimeout(() => { bot = { x: f.x, y: f.y }; dir = f.d; trail.push(f.x + ',' + f.y); render(); }, (i + 1) * 220)));
                timers.push(setTimeout(() => {
                    msg = !crashed && x === l.goal.x && y === l.goal.y ? 'Berhasil mencapai bendera tujuan!' : (crashed ? 'Robot menabrak rintangan / batas.' : 'Robot belum mencapai bendera.');
                    render();
                }, (frames.length + 1) * 220));
            });

            if (window.refreshIcons) window.refreshIcons();
        }
        render();
    });
    </script>
@endif
