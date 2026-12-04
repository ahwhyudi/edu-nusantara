@if($tab === 'quizzes' && $selectedEvent)
    <div class="space-y-6">
        <h1 class="font-display text-2xl font-bold text-slate-900">Bank Kuis &amp; Soal Interaktif</h1>

        <form action="{{ route('admin.quizzes.store', $selectedEvent) }}" method="POST" class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm grid sm:grid-cols-4 gap-3 items-end">
            @csrf
            <div class="sm:col-span-2">
                <label class="block text-xs font-bold text-slate-600 mb-1">Judul Paket Kuis</label>
                <input type="text" name="title" required placeholder="Kuis Evaluasi Sesi 1" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
            </div>
            <div>
                <label class="block text-xs font-bold text-slate-600 mb-1">Rumus Bonus Kecepatan</label>
                <select name="speed_formula" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                    <option value="linear">Linear</option>
                    <option value="tiered">Bertingkat (Tiered)</option>
                    <option value="exponential">Eksponensial</option>
                </select>
            </div>
            <button type="submit" class="py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer">
                + Buat Paket Kuis
            </button>
        </form>

        @foreach($quizzes as $qz)
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
                <div class="flex items-center justify-between">
                    <div>
                        <h2 class="font-display font-bold text-lg text-slate-900">{{ $qz->title }}</h2>
                        <p class="text-xs text-slate-500">Formula: {{ $qz->speed_formula }} · {{ $qz->questions->count() }} soal</p>
                    </div>
                    <form action="{{ route('admin.quizzes.destroy', [$selectedEvent, $qz]) }}" method="POST" onsubmit="return confirm('Hapus paket kuis ini?')">
                        @csrf
                        @method('DELETE')
                        <button type="submit" class="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer">Hapus Kuis</button>
                    </form>
                </div>

                <!-- Add Question Form -->
                <form action="{{ route('admin.questions.store', [$selectedEvent, $qz]) }}" method="POST" class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    @csrf
                    <div class="text-xs font-bold text-slate-700">Tambah Soal Baru ke "{{ $qz->title }}"</div>
                    <div class="grid sm:grid-cols-4 gap-2.5">
                        <select name="type" class="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold">
                            <option value="multiple_choice">Pilihan Ganda</option>
                            <option value="true_false">Benar / Salah</option>
                            <option value="short_answer">Isian Singkat</option>
                        </select>
                        <input type="number" name="duration_seconds" value="25" min="5" max="300" placeholder="Detik" class="px-3 py-2 rounded-xl border border-slate-300 text-xs">
                        <input type="number" name="base_points" value="100" min="10" max="1000" placeholder="Poin Dasar" class="px-3 py-2 rounded-xl border border-slate-300 text-xs">
                        <input type="number" name="max_speed_bonus" value="50" min="0" max="500" placeholder="Bonus Kecepatan" class="px-3 py-2 rounded-xl border border-slate-300 text-xs">
                    </div>
                    <input type="text" name="prompt" required placeholder="Tulis pertanyaan kuis..." class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                    <div class="grid sm:grid-cols-2 gap-3">
                        <textarea name="options_raw" rows="3" placeholder="Opsi pilihan ganda (1 opsi per baris, kosongkan untuk Benar/Salah)" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"></textarea>
                        <div class="space-y-2">
                            <input type="text" name="correct_answer" required placeholder="Kunci Jawaban Persis (misal: Benar)" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs">
                            <input type="text" name="explanation" placeholder="Pembahasan singkat jawaban..." class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs">
                        </div>
                    </div>
                    <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer">
                        + Tambah Soal
                    </button>
                </form>

                <!-- Questions List -->
                <div class="space-y-2">
                    @foreach($qz->questions as $idx => $qq)
                        <div class="p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <div class="text-xs font-bold text-indigo-600">Soal #{{ $idx + 1 }} · {{ $qq->type }} · {{ $qq->duration_seconds }} dtk</div>
                                <div class="font-semibold text-sm text-slate-900">{{ $qq->prompt }}</div>
                                <div class="text-xs text-emerald-700 mt-0.5">Kunci: <strong>{{ $qq->correct_answer }}</strong></div>
                            </div>
                            <div class="flex items-center gap-2">
                                <form action="{{ route('admin.live-session.update', $selectedEvent) }}" method="POST">
                                    @csrf
                                    <input type="hidden" name="mode" value="quiz">
                                    <input type="hidden" name="active_quiz_id" value="{{ $qz->id }}">
                                    <input type="hidden" name="active_question_id" value="{{ $qq->id }}">
                                    <input type="hidden" name="quiz_state" value="open">
                                    <button type="submit" class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer">Buka Soal Ini</button>
                                </form>
                                <form action="{{ route('admin.questions.destroy', [$selectedEvent, $qq]) }}" method="POST">
                                    @csrf
                                    @method('DELETE')
                                    <button type="submit" class="text-xs font-bold text-rose-600 cursor-pointer">Hapus</button>
                                </form>
                            </div>
                        </div>
                    @endforeach
                </div>
            </div>
        @endforeach
    </div>
@elseif($tab === 'game' && $selectedEvent && $gameConfig)
    <div class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <h1 class="font-display text-2xl font-bold text-slate-900">Konfigurasi Coding Game</h1>
            <form action="{{ route('admin.coding-game.reset', $selectedEvent) }}" method="POST" onsubmit="return confirm('Reset seluruh skor Coding Game peserta pada kegiatan ini?')">
                @csrf
                <button type="submit" class="px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer">
                    Reset Skor Coding Game
                </button>
            </form>
        </div>

        <form action="{{ route('admin.coding-game.update', $selectedEvent) }}" method="POST" class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            @csrf
            <div class="grid sm:grid-cols-2 gap-4">
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Poin Dasar per Level</label>
                    <input type="number" name="base_level_points" value="{{ $gameConfig->base_level_points }}" min="50" max="1000" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Maksimal Bonus Efisiensi &amp; Kecepatan</label>
                    <input type="number" name="efficiency_bonus" value="{{ $gameConfig->efficiency_bonus }}" min="0" max="500" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                </div>
            </div>

            <div>
                <div class="text-xs font-bold text-slate-600 mb-2">Level yang Diaktifkan untuk Peserta:</div>
                <div class="grid sm:grid-cols-3 gap-2">
                    @foreach($gameLevels as $lvl)
                        <label class="p-3 rounded-xl border border-slate-200 flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                            <input type="checkbox" name="enabled_levels[]" value="{{ $lvl['id'] }}" @checked(in_array($lvl['id'], $gameConfig->enabled_levels ?? [], true))>
                            Level {{ $lvl['number'] }}: {{ $lvl['title'] }}
                        </label>
                    @endforeach
                </div>
            </div>

            <button type="submit" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer">
                Simpan Konfigurasi Coding Game
            </button>
        </form>
    </div>
@endif
