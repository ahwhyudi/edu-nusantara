@if($tab === 'hosts' && $selectedEvent)
    <div class="space-y-5">
        <h1 class="font-display text-2xl font-bold text-slate-900">Naskah Dialog Karakter Host Virtual</h1>
        <div class="grid gap-4">
            @foreach(['opening' => 'Pembukaan', 'before_quiz' => 'Sebelum Kuis', 'correct_answer' => 'Jawaban Benar', 'wrong_answer' => 'Jawaban Salah', 'coding_game' => 'Coding Game', 'leaderboard' => 'Papan Peringkat', 'closing' => 'Penutupan'] as $cueKey => $cueLabel)
                @php $dlg = $dialogs[$cueKey] ?? null; @endphp
                <form action="{{ route('admin.dialogs.update', $selectedEvent) }}" method="POST" class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                    @csrf
                    <input type="hidden" name="cue" value="{{ $cueKey }}">
                    <div class="flex items-center justify-between">
                        <span class="font-bold text-sm text-indigo-700">Momen: {{ $cueLabel }}</span>
                        <button type="submit" class="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer">Simpan</button>
                    </div>
                    <div class="grid sm:grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-bold text-slate-500 mb-1">Dialog {{ $settings->host_a_name }}</label>
                            <input type="text" name="host_a_line" required value="{{ $dlg?->host_a_line }}" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs">
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-slate-500 mb-1">Dialog {{ $settings->host_b_name }}</label>
                            <input type="text" name="host_b_line" value="{{ $dlg?->host_b_line }}" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs">
                        </div>
                    </div>
                </form>
            @endforeach
        </div>
    </div>
@elseif($tab === 'audio' && $selectedEvent)
    <div class="space-y-5">
        <h1 class="font-display text-2xl font-bold text-slate-900">Audio Latar &amp; Efek Suara Lokal</h1>
        <div class="grid gap-4">
            @foreach(['opening','presentation','quiz','countdown','correct','wrong','game','victory','leaderboard','closing'] as $slotKey)
                @php $as = $audioAssets[$slotKey] ?? null; @endphp
                <form action="{{ route('admin.audio.update', $selectedEvent) }}" method="POST" enctype="multipart/form-data" class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm grid sm:grid-cols-12 gap-3 items-end">
                    @csrf
                    <input type="hidden" name="slot" value="{{ $slotKey }}">
                    <div class="sm:col-span-3">
                        <label class="block text-[11px] font-bold uppercase text-indigo-600 mb-1">Slot: {{ $slotKey }}</label>
                        <input type="text" name="title" required value="{{ $as?->title ?? ucfirst($slotKey) }}" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs">
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-[11px] font-bold text-slate-500 mb-1">Sumber</label>
                        <select name="source_type" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs">
                            <option value="synth" @selected(($as?->source_type ?? 'synth') === 'synth')>Synth Bawaan</option>
                            <option value="upload" @selected(($as?->source_type ?? '') === 'upload')>File Lokal</option>
                            <option value="url" @selected(($as?->source_type ?? '') === 'url')>URL Audio</option>
                        </select>
                    </div>
                    <div class="sm:col-span-3">
                        <label class="block text-[11px] font-bold text-slate-500 mb-1">Unggah MP3/WAV/OGG</label>
                        <input type="file" name="audio_file" accept=".mp3,.wav,.ogg,.m4a" class="block w-full text-[11px]">
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-[11px] font-bold text-slate-500 mb-1">Volume (0-1)</label>
                        <input type="number" step="0.05" min="0" max="1" name="volume" value="{{ $as?->volume ?? 0.25 }}" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs">
                    </div>
                    <div class="sm:col-span-2 flex items-center justify-between gap-2">
                        <label class="flex items-center gap-1 text-xs font-bold">
                            <input type="checkbox" name="enabled" value="1" @checked($as?->enabled ?? true)> Aktif
                        </label>
                        <button type="submit" class="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer">Simpan</button>
                    </div>
                </form>
            @endforeach
        </div>
    </div>
@elseif($tab === 'leaderboard' && $selectedEvent)
    <div class="space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <h1 class="font-display text-2xl font-bold text-slate-900">Papan Peringkat Kegiatan</h1>
            <form action="{{ route('admin.leaderboard.reset', $selectedEvent) }}" method="POST" onsubmit="return confirm('Reset seluruh skor kuis, coding game, dan leaderboard kegiatan ini?')">
                @csrf
                <button type="submit" class="px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer">
                    Reset Semua Skor Kegiatan
                </button>
            </form>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
            <table class="w-full text-left text-sm">
                <thead class="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                        <th class="py-3 px-4">#</th>
                        <th class="py-3 px-4">Peserta</th>
                        <th class="py-3 px-4 text-right">Poin Kuis</th>
                        <th class="py-3 px-4 text-right">Bonus Cepat</th>
                        <th class="py-3 px-4 text-right">Coding Game</th>
                        <th class="py-3 px-4 text-right">Total Poin</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                    @foreach($leaderboard as $idx => $entry)
                        <tr>
                            <td class="py-3 px-4 font-mono font-bold">{{ $idx + 1 }}</td>
                            <td class="py-3 px-4">
                                <div class="font-bold text-slate-900">{{ $entry->full_name }}</div>
                                <div class="text-xs text-slate-500">{{ $entry->institution }}</div>
                            </td>
                            <td class="py-3 px-4 text-right font-mono">{{ $entry->quiz_points }}</td>
                            <td class="py-3 px-4 text-right font-mono text-amber-600">+{{ $entry->speed_bonus_total }}</td>
                            <td class="py-3 px-4 text-right font-mono text-emerald-700">{{ $entry->game_points }}</td>
                            <td class="py-3 px-4 text-right font-mono font-extrabold text-indigo-700">{{ $entry->total_points }}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    </div>
@elseif($tab === 'reports' && $selectedEvent)
    <div class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <h1 class="font-display text-2xl font-bold text-slate-900">Laporan &amp; Ekspor Hasil</h1>
            <a href="{{ route('admin.reports.csv', $selectedEvent) }}" class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold">
                Unduh Rekap Skor (.CSV)
            </a>
        </div>

        <form action="{{ route('admin.reports.store', $selectedEvent) }}" method="POST" class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
            @csrf
            <h2 class="font-bold text-base">Simpan Arsip Laporan Kegiatan</h2>
            <input type="text" name="title" required value="Laporan {{ $selectedEvent->title }}" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
            <textarea name="summary_notes" rows="2" placeholder="Catatan evaluasi fasilitator / panitia..." class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"></textarea>
            <button type="submit" class="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold cursor-pointer">Simpan Arsip Laporan</button>
        </form>

        <div class="space-y-3">
            @foreach($reports as $rep)
                <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex items-center justify-between">
                    <div>
                        <div class="font-bold text-sm text-slate-900">{{ $rep->title }}</div>
                        <div class="text-xs text-slate-500">Peserta: {{ $rep->total_participants }} · Jawaban Kuis: {{ $rep->total_quiz_answers }} · Selesai Game: {{ $rep->total_game_completions }}</div>
                    </div>
                    <span class="text-xs text-slate-400">{{ $rep->created_at?->format('d M Y H:i') }}</span>
                </div>
            @endforeach
        </div>
    </div>
@elseif($tab === 'settings')
    <div class="space-y-6">
        <h1 class="font-display text-2xl font-bold text-slate-900">Pengaturan Aplikasi &amp; Akun Staf</h1>

        <form action="{{ route('admin.settings.update') }}" method="POST" enctype="multipart/form-data" class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            @csrf
            <h2 class="font-bold text-base">Identitas Aplikasi &amp; Pemandu</h2>
            <div class="grid sm:grid-cols-2 gap-4">
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Nama Aplikasi</label>
                    <input type="text" name="app_name" required value="{{ $settings->app_name }}" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Warna Utama (Hex)</label>
                    <input type="text" name="primary_color" required value="{{ $settings->primary_color }}" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono">
                </div>
                <div class="sm:col-span-2">
                    <label class="block text-xs font-bold text-slate-600 mb-1">Tagline</label>
                    <input type="text" name="tagline" required value="{{ $settings->tagline }}" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Nama Host A</label>
                    <input type="text" name="host_a_name" required value="{{ $settings->host_a_name }}" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Nama Host B</label>
                    <input type="text" name="host_b_name" required value="{{ $settings->host_b_name }}" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Volume Musik Bawaan</label>
                    <input type="number" step="0.05" min="0" max="1" name="default_music_volume" value="{{ $settings->default_music_volume }}" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Volume SFX Bawaan</label>
                    <input type="number" step="0.05" min="0" max="1" name="default_sfx_volume" value="{{ $settings->default_sfx_volume }}" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Kecepatan TTS (0.6 - 1.5)</label>
                    <input type="number" step="0.1" min="0.6" max="1.5" name="default_tts_rate" value="{{ $settings->default_tts_rate }}" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-bold text-slate-600 mb-1">Logo Aplikasi (Opsional)</label>
                    <input type="file" name="logo_file" accept="image/*" class="block w-full text-xs">
                </div>
            </div>
            <button type="submit" class="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold cursor-pointer">Simpan Pengaturan Global</button>
        </form>

        @if(auth()->user()->isSuperAdmin())
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
                <h2 class="font-bold text-base">Kelola Akun Staf (Super Admin)</h2>
                <form action="{{ route('admin.staff.store') }}" method="POST" class="grid sm:grid-cols-4 gap-3">
                    @csrf
                    <input type="text" name="name" required placeholder="Nama Lengkap" class="px-3 py-2 rounded-xl border border-slate-300 text-xs">
                    <input type="email" name="email" required placeholder="Email Staf" class="px-3 py-2 rounded-xl border border-slate-300 text-xs">
                    <input type="password" name="password" required minlength="8" placeholder="Kata Sandi (min 8)" class="px-3 py-2 rounded-xl border border-slate-300 text-xs">
                    <div class="flex gap-2">
                        <select name="role" class="flex-1 px-2 py-2 rounded-xl border border-slate-300 text-xs">
                            <option value="admin">Admin</option>
                            <option value="presenter">Pemateri</option>
                        </select>
                        <button type="submit" class="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">+ Tambah</button>
                    </div>
                </form>

                <div class="divide-y divide-slate-100">
                    @foreach($staffUsers as $u)
                        <div class="py-2.5 flex items-center justify-between text-xs">
                            <div>
                                <span class="font-bold text-slate-900">{{ $u->name }}</span>
                                <span class="text-slate-500">({{ $u->email }})</span>
                                <span class="ml-2 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold uppercase">{{ $u->role }}</span>
                            </div>
                            @if(!$u->isSuperAdmin())
                                <form action="{{ route('admin.staff.destroy', $u) }}" method="POST" onsubmit="return confirm('Hapus akun staf ini?')">
                                    @csrf
                                    @method('DELETE')
                                    <button type="submit" class="text-rose-600 font-bold cursor-pointer">Hapus</button>
                                </form>
                            @endif
                        </div>
                    @endforeach
                </div>
            </div>
        @endif
    </div>
@endif
