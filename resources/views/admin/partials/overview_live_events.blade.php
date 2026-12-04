@if($tab === 'overview')
    <div class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
                <h1 class="font-display text-2xl font-bold text-slate-900">Ringkasan Pelatihan</h1>
                <p class="text-sm text-slate-500">{{ $selectedEvent ? $selectedEvent->title . ' (' . $selectedEvent->access_code . ')' : 'Silakan buat kegiatan terlebih dahulu.' }}</p>
            </div>
            @if($selectedEvent)
                <a href="{{ route('admin.dashboard', ['event_id' => $selectedEvent->id, 'tab' => 'live']) }}" class="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold">
                    Buka Kontrol Sesi Live →
                </a>
            @endif
        </div>

        <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <div class="text-xs font-bold text-slate-500">Total Peserta</div>
                <div class="font-display text-3xl font-bold text-slate-900 mt-1">{{ $participants->count() }}</div>
                <div class="text-xs text-emerald-600 font-semibold mt-1">{{ $participants->where('is_online', true)->count() }} online sekarang</div>
            </div>
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <div class="text-xs font-bold text-slate-500">Slide Presentasi</div>
                <div class="font-display text-3xl font-bold text-slate-900 mt-1">{{ $slides->count() }}</div>
                <div class="text-xs text-slate-500 mt-1">{{ $decks->count() }} file deck lokal</div>
            </div>
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <div class="text-xs font-bold text-slate-500">Jawaban Kuis Masuk</div>
                <div class="font-display text-3xl font-bold text-slate-900 mt-1">{{ $quizAnswersCount }}</div>
                <div class="text-xs text-slate-500 mt-1">{{ $quizzes->count() }} paket kuis</div>
            </div>
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <div class="text-xs font-bold text-slate-500">Penyelesaian Coding Game</div>
                <div class="font-display text-3xl font-bold text-slate-900 mt-1">{{ $gameResults->count() }}</div>
                <div class="text-xs text-indigo-600 font-semibold mt-1">Mode: {{ $liveSession?->mode ?? 'waiting' }}</div>
            </div>
        </div>
    </div>
@elseif($tab === 'live' && $selectedEvent && $liveSession)
    <div class="space-y-6">
        <h1 class="font-display text-2xl font-bold text-slate-900">Kontrol Sesi Live — {{ $selectedEvent->access_code }}</h1>

        <div class="grid lg:grid-cols-2 gap-5">
            <!-- Switch Mode -->
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
                <h2 class="font-bold text-base text-slate-900">1. Mode Layar Peserta &amp; Proyektor</h2>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    @foreach(['waiting' => 'Ruang Tunggu', 'presentation' => 'Presentasi', 'quiz' => 'Arena Kuis', 'game' => 'Coding Game', 'leaderboard' => 'Peringkat', 'closing' => 'Penutupan'] as $mKey => $mLabel)
                        <form action="{{ route('admin.live-session.update', $selectedEvent) }}" method="POST">
                            @csrf
                            <input type="hidden" name="mode" value="{{ $mKey }}">
                            <input type="hidden" name="session_status" value="live">
                            <button type="submit" class="w-full px-3 py-2.5 rounded-xl text-xs font-extrabold border transition cursor-pointer {{ $liveSession->mode === $mKey ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200' }}">
                                {{ $mLabel }}
                            </button>
                        </form>
                    @endforeach
                </div>

                <!-- Slide Stepper -->
                <div class="pt-3 border-t border-slate-100 space-y-2">
                    <div class="text-xs font-bold text-slate-600">Navigasi Slide Aktif ({{ $slides->count() }} slide)</div>
                    <div class="flex items-center gap-2">
                        <form action="{{ route('admin.live-session.update', $selectedEvent) }}" method="POST" class="flex-1">
                            @csrf
                            <input type="hidden" name="step_slide" value="prev">
                            <button type="submit" class="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold cursor-pointer">← Slide Sebelumnya</button>
                        </form>
                        <form action="{{ route('admin.live-session.update', $selectedEvent) }}" method="POST" class="flex-1">
                            @csrf
                            <input type="hidden" name="step_slide" value="next">
                            <button type="submit" class="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer">Slide Berikutnya →</button>
                        </form>
                    </div>
                </div>
            </div>

            <!-- Quiz Live Control -->
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
                <h2 class="font-bold text-base text-slate-900">2. Kontrol Kuis Real-Time</h2>
                <form action="{{ route('admin.live-session.update', $selectedEvent) }}" method="POST" class="space-y-3">
                    @csrf
                    <div>
                        <label class="block text-xs font-bold text-slate-600 mb-1">Pilih Soal Kuis Aktif</label>
                        <select name="active_question_id" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold">
                            @foreach($quizzes as $qz)
                                @foreach($qz->questions as $qq)
                                    <option value="{{ $qq->id }}" @selected((int) $liveSession->active_question_id === (int) $qq->id)>
                                        [{{ $qz->title }}] #{{ $qq->order_index + 1 }} — {{ \Illuminate\Support\Str::limit($qq->prompt, 55) }}
                                    </option>
                                @endforeach
                            @endforeach
                        </select>
                    </div>
                    <div class="grid grid-cols-4 gap-2">
                        @foreach(['idle' => 'Siap', 'countdown' => 'Hitung Mundur', 'open' => 'Buka Soal', 'closed' => 'Tutup Soal'] as $qState => $qLabel)
                            <button type="submit" name="quiz_state" value="{{ $qState }}" class="px-2 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer {{ $liveSession->quiz_state === $qState ? 'bg-emerald-600 text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-700' }}">
                                {{ $qLabel }}
                            </button>
                        @endforeach
                    </div>
                </form>

                <div class="pt-3 border-t border-slate-100">
                    <div class="text-xs font-bold text-slate-600 mb-2">Status Arena Coding Game</div>
                    <form action="{{ route('admin.live-session.update', $selectedEvent) }}" method="POST" class="flex gap-2">
                        @csrf
                        <button type="submit" name="game_state" value="open" class="flex-1 py-2 rounded-xl text-xs font-bold cursor-pointer {{ $liveSession->game_state === 'open' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700' }}">Buka Coding Game</button>
                        <button type="submit" name="game_state" value="closed" class="flex-1 py-2 rounded-xl text-xs font-bold cursor-pointer {{ $liveSession->game_state === 'closed' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-700' }}">Tutup Coding Game</button>
                    </form>
                </div>
            </div>

            <!-- Virtual Host & Audio Quick Control -->
            <div class="lg:col-span-2 bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                <h2 class="font-bold text-base text-slate-900 mb-3">3. Kontrol Dialog Host Virtual &amp; Audio</h2>
                <form action="{{ route('admin.live-session.update', $selectedEvent) }}" method="POST" class="grid sm:grid-cols-12 gap-3 items-end">
                    @csrf
                    <div class="sm:col-span-3">
                        <label class="block text-xs font-bold text-slate-600 mb-1">Pembicara</label>
                        <select name="host_speaker" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold">
                            <option value="A" @selected($liveSession->host_speaker === 'A')>{{ $settings->host_a_name }}</option>
                            <option value="B" @selected($liveSession->host_speaker === 'B')>{{ $settings->host_b_name }}</option>
                            <option value="both" @selected($liveSession->host_speaker === 'both')>Keduanya</option>
                        </select>
                    </div>
                    <div class="sm:col-span-3">
                        <label class="block text-xs font-bold text-slate-600 mb-1">Ekspresi</label>
                        <select name="host_expression" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold">
                            @foreach(['idle','talking','happy','surprised','thinking','celebrating','encouraging'] as $exp)
                                <option value="{{ $exp }}" @selected($liveSession->host_expression === $exp)>{{ ucfirst($exp) }}</option>
                            @endforeach
                        </select>
                    </div>
                    <div class="sm:col-span-6">
                        <label class="block text-xs font-bold text-slate-600 mb-1">Teks Dialog Host</label>
                        <input type="text" name="host_dialog_text" value="{{ $liveSession->host_dialog_text }}" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs">
                    </div>
                    <div class="sm:col-span-4 flex items-center gap-4">
                        <label class="flex items-center gap-2 text-xs font-bold text-slate-700">
                            <input type="hidden" name="music_enabled" value="0">
                            <input type="checkbox" name="music_enabled" value="1" @checked($liveSession->music_enabled)> Musik Latar Aktif
                        </label>
                        <label class="flex items-center gap-2 text-xs font-bold text-slate-700">
                            <input type="hidden" name="sfx_enabled" value="0">
                            <input type="checkbox" name="sfx_enabled" value="1" @checked($liveSession->sfx_enabled)> Efek Suara (SFX)
                        </label>
                    </div>
                    <div class="sm:col-span-8 text-right">
                        <button type="submit" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer">
                            Terapkan ke Layar Peserta
                        </button>
                    </div>
                </form>
            </div>
        </div>
    </div>
@elseif($tab === 'events')
    <div class="space-y-6">
        <h1 class="font-display text-2xl font-bold text-slate-900">Manajemen Kegiatan Pelatihan</h1>

        <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
            <h2 class="font-bold text-base mb-4">Buat Kegiatan Baru</h2>
            <form action="{{ route('admin.events.store') }}" method="POST" class="grid sm:grid-cols-2 gap-4">
                @csrf
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Judul Kegiatan</label>
                    <input type="text" name="title" required placeholder="Workshop Inovasi Pembelajaran" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Kode Akses (4-16 Huruf/Angka)</label>
                    <input type="text" name="access_code" required placeholder="GURU2026" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono uppercase">
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Tanggal</label>
                    <input type="date" name="event_date" required value="{{ date('Y-m-d') }}" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Status</label>
                    <select name="status" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                        <option value="active">Aktif</option>
                        <option value="draft">Draf</option>
                        <option value="paused">Dijeda</option>
                        <option value="finished">Selesai</option>
                    </select>
                </div>
                <div class="sm:col-span-2">
                    <label class="block text-xs font-bold text-slate-600 mb-1">Deskripsi</label>
                    <textarea name="description" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"></textarea>
                </div>
                <div class="sm:col-span-2 flex items-center justify-between">
                    <label class="flex items-center gap-2 text-xs font-bold text-slate-700">
                        <input type="checkbox" name="require_pin" value="1"> Wajibkan PIN Peserta saat bergabung
                    </label>
                    <button type="submit" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer">
                        + Simpan Kegiatan Baru
                    </button>
                </div>
            </form>
        </div>

        <div class="grid gap-4">
            @foreach($events as $ev)
                <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <div class="flex items-center gap-2">
                            <span class="px-2.5 py-0.5 rounded-lg bg-indigo-100 text-indigo-800 font-mono text-xs font-bold">{{ $ev->access_code }}</span>
                            <span class="text-xs font-bold uppercase text-emerald-700">{{ $ev->status }}</span>
                            <span class="text-xs text-slate-500">· {{ $ev->event_date }}</span>
                        </div>
                        <h3 class="font-bold text-base text-slate-900 mt-1">{{ $ev->title }}</h3>
                    </div>
                    <div class="flex items-center gap-2">
                        <a href="{{ route('admin.dashboard', ['event_id' => $ev->id, 'tab' => 'live']) }}" class="px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold">Kelola Sesi</a>
                        <form action="{{ route('admin.events.destroy', $ev) }}" method="POST" onsubmit="return confirm('Hapus kegiatan ini beserta seluruh datanya?')">
                            @csrf
                            @method('DELETE')
                            <button type="submit" class="px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer">Hapus</button>
                        </form>
                    </div>
                </div>
            @endforeach
        </div>
    </div>
@endif
