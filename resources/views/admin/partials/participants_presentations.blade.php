@if(!$selectedEvent)
    <div class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
        Pilih atau buat kegiatan terlebih dahulu untuk mengelola data ini.
    </div>

{{-- ===================================================================== --}}
{{-- TAB: PARTICIPANTS (1:1 AdminParticipants.tsx)                         --}}
{{-- ===================================================================== --}}
@elseif($tab === 'participants')
    @php
        $groups = $participants->pluck('group_name')->filter()->unique()->sort()->values();
    @endphp
    <div class="space-y-6">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
                <h1 class="font-display text-2xl font-bold text-slate-900">Database Peserta</h1>
                <p class="text-sm text-slate-600 mt-0.5">
                    Total <span class="font-mono-nums font-bold text-slate-900">{{ $participants->count() }}</span> peserta terdaftar &middot;
                    <span class="text-emerald-700 font-semibold">{{ $participants->where('is_online', true)->count() }} online</span>
                </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
                <a href="{{ route('admin.participants.template', $selectedEvent) }}"
                   class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <i data-lucide="download" class="w-4 h-4"></i>
                    Unduh Template CSV
                </a>
                <button type="button" onclick="document.getElementById('import-csv-panel').classList.toggle('hidden')"
                        class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-800 hover:bg-blue-100">
                    <i data-lucide="upload" class="w-4 h-4"></i>
                    Impor CSV
                </button>
                <button type="button" onclick="document.getElementById('add-participant-panel').classList.toggle('hidden')"
                        class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">
                    <i data-lucide="user-plus" class="w-4 h-4"></i>
                    Tambah Manual
                </button>
            </div>
        </div>

        {{-- Import CSV Panel --}}
        <div id="import-csv-panel" class="hidden bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <h2 class="font-display font-bold text-base text-slate-900 mb-1">Impor Massal Peserta (CSV)</h2>
            <p class="text-xs text-slate-500 mb-4">
                Format kolom: <code class="font-mono-nums bg-slate-100 px-1.5 py-0.5 rounded">kode_peserta, nama_lengkap, instansi, kota, provinsi, kelompok, pin</code>
            </p>
            <form method="POST" action="{{ route('admin.participants.import', $selectedEvent) }}" enctype="multipart/form-data" class="space-y-3">
                @csrf
                <input type="file" name="csv_file" accept=".csv,.txt" class="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-violet-50 file:text-violet-700 hover:file:bg-violet-100">
                <textarea name="csv_text" rows="4" placeholder="Atau tempel baris CSV langsung di sini..." class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-mono-nums"></textarea>
                <div class="flex justify-end gap-2">
                    <button type="button" onclick="document.getElementById('import-csv-panel').classList.add('hidden')" class="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700">Batal</button>
                    <button type="submit" class="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700">Mulai Impor</button>
                </div>
            </form>
        </div>

        {{-- Add Manual Participant Panel --}}
        <div id="add-participant-panel" class="hidden bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <h2 class="font-display font-bold text-base text-slate-900 mb-4">Tambah Peserta Manual</h2>
            <form method="POST" action="{{ route('admin.participants.store', $selectedEvent) }}" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                @csrf
                <input type="text" name="participant_code" required placeholder="Kode (mis. P011)" value="P{{ str_pad((string)($participants->count() + 1), 3, '0', STR_PAD_LEFT) }}" class="rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-nums uppercase">
                <input type="text" name="full_name" required placeholder="Nama Lengkap & Gelar" class="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2">
                <input type="text" name="institution" required placeholder="Sekolah / Instansi" class="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <input type="text" name="city" placeholder="Kota / Kabupaten" class="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <input type="text" name="province" placeholder="Provinsi" class="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <input type="text" name="group_name" placeholder="Kelompok / Kelas" class="rounded-xl border border-slate-300 px-3 py-2 text-sm">
                <input type="text" name="pin" placeholder="PIN Opsional (4-12 digit)" class="rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-nums">
                <div class="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-1">
                    <button type="button" onclick="document.getElementById('add-participant-panel').classList.add('hidden')" class="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700">Batal</button>
                    <button type="submit" class="px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">Simpan Peserta</button>
                </div>
            </form>
        </div>

        {{-- Search & Group Filter + Table --}}
        <div class="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div class="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3">
                <div class="relative flex-1">
                    <i data-lucide="search" class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"></i>
                    <input type="text" id="adm-part-search" placeholder="Cari nama, kode, atau instansi..." class="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600">
                </div>
                <select id="adm-part-group" class="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-700">
                    <option value="">Semua Kelompok</option>
                    @foreach($groups as $g)
                        <option value="{{ strtolower($g) }}">{{ $g }}</option>
                    @endforeach
                </select>
            </div>

            <div class="overflow-x-auto">
                <table class="w-full text-sm">
                    <thead class="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                        <tr>
                            <th class="px-4 py-3 text-left">Kode</th>
                            <th class="px-4 py-3 text-left">Nama Peserta</th>
                            <th class="px-4 py-3 text-left">Instansi</th>
                            <th class="px-4 py-3 text-left hidden md:table-cell">Wilayah</th>
                            <th class="px-4 py-3 text-left hidden lg:table-cell">Kelompok</th>
                            <th class="px-4 py-3 text-center">Status</th>
                            <th class="px-4 py-3 text-right">Aksi</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100" id="adm-part-tbody">
                        @forelse($participants as $p)
                            <tr data-part-row data-hay="{{ strtolower($p->participant_code.' '.$p->full_name.' '.$p->institution.' '.($p->city ?? '')) }}" data-group="{{ strtolower($p->group_name ?? '') }}" class="hover:bg-slate-50">
                                <td class="px-4 py-3 font-mono-nums text-xs font-bold text-slate-700">{{ $p->participant_code }}</td>
                                <td class="px-4 py-3 font-semibold text-slate-900">
                                    {{ $p->full_name }}
                                    @if($p->has_pin)
                                        <span class="ml-1 inline-flex items-center text-amber-600" title="Dilindungi PIN"><i data-lucide="key-round" class="w-3 h-3"></i></span>
                                    @endif
                                </td>
                                <td class="px-4 py-3 text-slate-600">{{ $p->institution }}</td>
                                <td class="px-4 py-3 text-slate-500 text-xs hidden md:table-cell">{{ collect([$p->city, $p->province])->filter()->implode(', ') ?: '-' }}</td>
                                <td class="px-4 py-3 text-slate-600 text-xs hidden lg:table-cell">{{ $p->group_name ?: '-' }}</td>
                                <td class="px-4 py-3 text-center">
                                    @if($p->is_online)
                                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                                            <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Online
                                        </span>
                                    @else
                                        <span class="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px] font-medium">Offline</span>
                                    @endif
                                </td>
                                <td class="px-4 py-3 text-right whitespace-nowrap">
                                    <button type="button" onclick="document.getElementById('edit-part-{{ $p->id }}').classList.toggle('hidden')" class="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100" title="Edit">
                                        <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                                    </button>
                                    <form method="POST" action="{{ route('admin.participants.destroy', [$selectedEvent, $p]) }}" class="inline" onsubmit="return confirm('Hapus peserta {{ addslashes($p->full_name) }}?')">
                                        @csrf
                                        @method('DELETE')
                                        <button type="submit" class="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50" title="Hapus">
                                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                                        </button>
                                    </form>
                                </td>
                            </tr>
                            <tr id="edit-part-{{ $p->id }}" class="hidden bg-slate-50">
                                <td colspan="7" class="px-4 py-3">
                                    <form method="POST" action="{{ route('admin.participants.update', [$selectedEvent, $p]) }}" class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                                        @csrf
                                        @method('PUT')
                                        <input type="text" name="participant_code" value="{{ $p->participant_code }}" required class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono-nums uppercase">
                                        <input type="text" name="full_name" value="{{ $p->full_name }}" required class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2">
                                        <input type="text" name="institution" value="{{ $p->institution }}" required class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                                        <input type="text" name="city" value="{{ $p->city }}" placeholder="Kota" class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                                        <input type="text" name="province" value="{{ $p->province }}" placeholder="Provinsi" class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                                        <input type="text" name="group_name" value="{{ $p->group_name }}" placeholder="Kelompok" class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                                        <input type="text" name="pin" placeholder="PIN baru (opsional)" class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono-nums">
                                        <div class="sm:col-span-4 flex justify-end gap-2">
                                            <button type="button" onclick="document.getElementById('edit-part-{{ $p->id }}').classList.add('hidden')" class="px-3 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700">Batal</button>
                                            <button type="submit" class="px-3 py-1 rounded-lg bg-violet-700 text-white text-xs font-semibold">Simpan Perubahan</button>
                                        </div>
                                    </form>
                                </td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="7" class="px-4 py-10 text-center text-slate-500 text-sm">Belum ada data peserta.</td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </div>
    </div>

    <script>
    document.addEventListener('DOMContentLoaded', function () {
        const s = document.getElementById('adm-part-search');
        const g = document.getElementById('adm-part-group');
        const rows = Array.from(document.querySelectorAll('[data-part-row]'));
        function filter() {
            const q = (s && s.value || '').trim().toLowerCase();
            const gv = (g && g.value || '').trim().toLowerCase();
            rows.forEach((r) => {
                const okQ = !q || (r.dataset.hay || '').includes(q);
                const okG = !gv || (r.dataset.group || '') === gv;
                r.classList.toggle('hidden', !(okQ && okG));
            });
        }
        if (s) s.addEventListener('input', filter);
        if (g) g.addEventListener('change', filter);
    });
    </script>

{{-- ===================================================================== --}}
{{-- TAB: PRESENTATIONS (1:1 AdminPresentations.tsx)                       --}}
{{-- ===================================================================== --}}
@elseif($tab === 'presentations')
    @php
        $tplLabels = [
            'cover' => 'Sampul',
            'intro' => 'Pengantar',
            'main' => 'Materi Utama',
            'image_explain' => 'Gambar & Penjelasan',
            'video' => 'Video',
            'discussion' => 'Diskusi',
            'reflection' => 'Refleksi',
            'conclusion' => 'Kesimpulan',
        ];
        $activeEditSlideId = (int) request()->query('slide_id', $slides->first()?->id ?? 0);
        $editSlide = $slides->firstWhere('id', $activeEditSlideId) ?? $slides->first();
    @endphp
    <div class="space-y-6">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
                <h1 class="font-display text-2xl font-bold text-slate-900">Materi Presentasi</h1>
                <p class="text-sm text-slate-600 mt-0.5">Unggah file PPTX/PDF ke penyimpanan lokal atau susun slide interaktif.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
                <button type="button" onclick="document.getElementById('upload-deck-panel').classList.toggle('hidden')"
                        class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-800 hover:bg-blue-100">
                    <i data-lucide="file-up" class="w-4 h-4"></i>
                    Unggah PDF / PPTX
                </button>
                <button type="button" onclick="document.getElementById('new-slide-panel').classList.toggle('hidden')"
                        class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <i data-lucide="plus" class="w-4 h-4"></i>
                    Slide Baru
                </button>
                <a href="{{ route('admin.presenter', $selectedEvent) }}"
                   class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">
                    <i data-lucide="play-circle" class="w-4 h-4"></i>
                    Mode Pemateri
                </a>
            </div>
        </div>

        {{-- Upload Deck Panel --}}
        <div id="upload-deck-panel" class="hidden bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <div>
                <h2 class="font-display font-bold text-base text-slate-900">Unggah File Presentasi (PDF / PPTX)</h2>
                <p class="text-xs text-slate-500 mt-0.5">File disimpan ke disk lokal <code class="font-mono-nums bg-slate-100 px-1 rounded">storage/app/public</code> tanpa batas layanan eksternal.</p>
            </div>
            <form method="POST" action="{{ route('admin.decks.upload', $selectedEvent) }}" enctype="multipart/form-data" class="grid grid-cols-1 md:grid-cols-2 gap-4">
                @csrf
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Judul Modul / Deck</label>
                    <input type="text" name="title" required placeholder="Contoh: Modul 1 - Pengantar Koding" class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">File Asli (.pdf / .pptx, maks 50 MB)</label>
                    <input type="file" name="deck_file" accept=".pdf,.pptx" required class="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-violet-50 file:text-violet-700">
                </div>
                <div class="md:col-span-2">
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Opsional: Gambar Halaman Slide (.jpg/.png hasil ekspor)</label>
                    <input type="file" name="page_images[]" accept="image/*" multiple class="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700">
                </div>
                <div class="md:col-span-2 flex justify-end gap-2">
                    <button type="button" onclick="document.getElementById('upload-deck-panel').classList.add('hidden')" class="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700">Batal</button>
                    <button type="submit" class="px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">Simpan &amp; Unggah</button>
                </div>
            </form>

            @if($decks->isNotEmpty())
                <div class="pt-3 border-t border-slate-100 space-y-2">
                    <div class="text-xs font-semibold text-slate-600">File Terunggah ({{ $decks->count() }})</div>
                    @foreach($decks as $dk)
                        <div class="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs">
                            <span class="font-semibold text-slate-800 truncate">{{ $dk->title }} ({{ strtoupper($dk->file_type) }})</span>
                            <form method="POST" action="{{ route('admin.decks.destroy', [$selectedEvent, $dk]) }}" onsubmit="return confirm('Hapus file deck ini?')">
                                @csrf
                                @method('DELETE')
                                <button type="submit" class="text-rose-600 font-semibold hover:underline">Hapus</button>
                            </form>
                        </div>
                    @endforeach
                </div>
            @endif
        </div>

        {{-- New Slide Form --}}
        <div id="new-slide-panel" class="hidden bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <h2 class="font-display font-bold text-base text-slate-900 mb-4">Tambah Slide Interaktif Baru</h2>
            <form method="POST" action="{{ route('admin.slides.store', $selectedEvent) }}" enctype="multipart/form-data" class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                @csrf
                <input type="text" name="title" required placeholder="Judul Slide" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                <input type="text" name="subtitle" placeholder="Subjudul (opsional)" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                <input type="text" name="module_title" placeholder="Nama Modul (mis. Modul 1)" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                <select name="template" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                    @foreach($tplLabels as $tk => $tl)
                        <option value="{{ $tk }}">{{ $tl }}</option>
                    @endforeach
                </select>
                <textarea name="body_text" rows="3" placeholder="Isi poin-poin materi slide..." class="md:col-span-2 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"></textarea>
                <div class="flex items-center gap-3">
                    <label class="text-xs font-semibold text-slate-600 flex items-center gap-1.5">Latar: <input type="color" name="bg_color" value="#1E1B4B" class="w-8 h-8 rounded border border-slate-300"></label>
                    <label class="text-xs font-semibold text-slate-600 flex items-center gap-1.5">Teks: <input type="color" name="text_color" value="#FFFFFF" class="w-8 h-8 rounded border border-slate-300"></label>
                </div>
                <input type="text" name="image_url" placeholder="URL Gambar atau pilih preset di editor" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                <input type="text" name="video_url" placeholder="URL YouTube / MP4 (opsional)" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                <input type="file" name="image_file" accept="image/*" class="text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:font-semibold">
                <textarea name="presenter_notes" rows="2" placeholder="Catatan pemateri..." class="rounded-xl border border-slate-300 px-3.5 py-2 text-xs"></textarea>
                <div class="space-y-1.5">
                    <input type="text" name="host_dialog" placeholder="Dialog pemandu virtual untuk slide ini..." class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs">
                    <select name="host_speaker" class="rounded-lg border border-slate-300 px-2.5 py-1 text-xs">
                        <option value="A">{{ $settings->host_a_name }}</option>
                        <option value="B">{{ $settings->host_b_name }}</option>
                    </select>
                </div>
                <div class="md:col-span-2 flex justify-end gap-2">
                    <button type="button" onclick="document.getElementById('new-slide-panel').classList.add('hidden')" class="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700">Batal</button>
                    <button type="submit" class="px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">Tambah Slide</button>
                </div>
            </form>
        </div>

        {{-- Split Slide List + Live Editor --}}
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div class="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 max-h-[680px] overflow-y-auto">
                <div class="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                    Daftar Slide ({{ $slides->count() }})
                </div>
                @forelse($slides as $idx => $sl)
                    @php $sel = $editSlide && $editSlide->id === $sl->id; @endphp
                    <div class="rounded-xl border p-3 transition-colors {{ $sel ? 'border-violet-500 bg-violet-50/50' : 'border-slate-200 hover:bg-slate-50' }}">
                        <a href="{{ route('admin.dashboard', ['tab' => 'presentations', 'event_id' => $selectedEvent->id, 'slide_id' => $sl->id]) }}" class="block">
                            <div class="flex items-center gap-2 text-[11px] font-semibold text-slate-500">
                                <span class="font-mono-nums text-violet-700 font-bold">#{{ $idx + 1 }}</span>
                                <span>&middot;</span>
                                <span>{{ $tplLabels[$sl->template] ?? $sl->template }}</span>
                            </div>
                            <div class="text-sm font-bold text-slate-900 mt-0.5 truncate">{{ $sl->title }}</div>
                        </a>
                        <div class="mt-2 pt-2 border-t border-slate-100 flex items-center justify-end gap-1">
                            <form method="POST" action="{{ route('admin.slides.reorder', [$selectedEvent, $sl]) }}">
                                @csrf
                                <input type="hidden" name="direction" value="up">
                                <button type="submit" @disabled($idx === 0) class="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30" title="Naik">
                                    <i data-lucide="arrow-up" class="w-3 h-3"></i>
                                </button>
                            </form>
                            <form method="POST" action="{{ route('admin.slides.reorder', [$selectedEvent, $sl]) }}">
                                @csrf
                                <input type="hidden" name="direction" value="down">
                                <button type="submit" @disabled($idx === $slides->count() - 1) class="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30" title="Turun">
                                    <i data-lucide="arrow-down" class="w-3 h-3"></i>
                                </button>
                            </form>
                            <form method="POST" action="{{ route('admin.slides.duplicate', [$selectedEvent, $sl]) }}">
                                @csrf
                                <button type="submit" class="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100" title="Duplikasi">
                                    <i data-lucide="copy" class="w-3 h-3"></i>
                                </button>
                            </form>
                            <form method="POST" action="{{ route('admin.slides.destroy', [$selectedEvent, $sl]) }}" onsubmit="return confirm('Hapus slide ini?')">
                                @csrf
                                @method('DELETE')
                                <button type="submit" class="p-1 rounded border border-rose-200 bg-white text-rose-600 hover:bg-rose-50" title="Hapus">
                                    <i data-lucide="trash-2" class="w-3 h-3"></i>
                                </button>
                            </form>
                        </div>
                    </div>
                @empty
                    <div class="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                        Belum ada slide. Klik <strong>Slide Baru</strong> atau <strong>Unggah PDF / PPTX</strong>.
                    </div>
                @endforelse
            </div>

            <div class="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-5">
                @if($editSlide)
                    {{-- Live Preview --}}
                    <div class="rounded-xl overflow-hidden border border-slate-200 aspect-video flex flex-col justify-center p-6 sm:p-9"
                         style="background-color: {{ $editSlide->bg_color ?: '#1E1B4B' }}; color: {{ $editSlide->text_color ?: '#FFFFFF' }}">
                        @if($editSlide->render_mode === 'image_slide' && $editSlide->slide_image_url)
                            <img src="{{ $editSlide->slide_image_url }}" alt="{{ $editSlide->title }}" class="w-full h-full object-contain">
                        @else
                            @if($editSlide->module_title)
                                <p class="text-[11px] font-semibold uppercase tracking-widest opacity-75 mb-1">{{ $editSlide->module_title }}</p>
                            @endif
                            <h3 class="font-display text-xl sm:text-3xl font-extrabold leading-tight">{{ $editSlide->title }}</h3>
                            @if($editSlide->subtitle)
                                <p class="mt-2 text-sm sm:text-base opacity-90">{{ $editSlide->subtitle }}</p>
                            @endif
                            @if($editSlide->body_text)
                                <p class="mt-3 text-xs sm:text-sm opacity-85 whitespace-pre-line line-clamp-5">{{ $editSlide->body_text }}</p>
                            @endif
                        @endif
                    </div>

                    {{-- Full Slide Editor Form --}}
                    <form method="POST" action="{{ route('admin.slides.update', [$selectedEvent, $editSlide]) }}" enctype="multipart/form-data" class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        @csrf
                        @method('PUT')
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Judul Slide</label>
                            <input type="text" name="title" value="{{ $editSlide->title }}" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Subjudul</label>
                            <input type="text" name="subtitle" value="{{ $editSlide->subtitle }}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Modul</label>
                            <input type="text" name="module_title" value="{{ $editSlide->module_title }}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Template Slide</label>
                            <select name="template" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                                @foreach($tplLabels as $tk => $tl)
                                    <option value="{{ $tk }}" @selected($editSlide->template === $tk)>{{ $tl }}</option>
                                @endforeach
                            </select>
                        </div>
                        <div class="md:col-span-2">
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Konten / Poin Materi</label>
                            <textarea name="body_text" rows="4" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">{{ $editSlide->body_text }}</textarea>
                        </div>
                        <div class="flex items-center gap-4">
                            <label class="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                                Latar:
                                <input type="color" name="bg_color" value="{{ $editSlide->bg_color ?: '#1E1B4B' }}" class="w-8 h-8 rounded border border-slate-300">
                            </label>
                            <label class="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                                Teks:
                                <input type="color" name="text_color" value="{{ $editSlide->text_color ?: '#FFFFFF' }}" class="w-8 h-8 rounded border border-slate-300">
                            </label>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">URL Video (YouTube / MP4)</label>
                            <input type="text" name="video_url" value="{{ $editSlide->video_url }}" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs">
                        </div>
                        <div class="md:col-span-2 space-y-1.5">
                            <label class="block text-xs font-semibold text-slate-700">Gambar Slide (URL, Unggah, atau Preset)</label>
                            <div class="flex flex-wrap gap-2">
                                <input id="edit-slide-img-url" type="text" name="image_url" value="{{ $editSlide->image_url }}" class="flex-1 min-w-[200px] rounded-xl border border-slate-300 px-3 py-1.5 text-xs">
                                <button type="button" onclick="document.getElementById('edit-slide-img-url').value='{{ asset('images/slide_digital_pedagogy_1796018506127.jpg') }}'" class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">Preset Pedagogi</button>
                                <button type="button" onclick="document.getElementById('edit-slide-img-url').value='{{ asset('images/slide_coding_logic_1796018505629.jpg') }}'" class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">Preset Koding</button>
                            </div>
                            <input type="file" name="image_file" accept="image/*" class="text-xs text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-slate-100 file:font-semibold">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Catatan Pemateri</label>
                            <textarea name="presenter_notes" rows="2" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs">{{ $editSlide->presenter_notes }}</textarea>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Dialog Pemandu Virtual</label>
                            <textarea name="host_dialog" rows="2" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs">{{ $editSlide->host_dialog }}</textarea>
                            <select name="host_speaker" class="mt-1.5 rounded-lg border border-slate-300 px-2.5 py-1 text-xs">
                                <option value="A" @selected($editSlide->host_speaker !== 'B')>{{ $settings->host_a_name }}</option>
                                <option value="B" @selected($editSlide->host_speaker === 'B')>{{ $settings->host_b_name }}</option>
                            </select>
                        </div>
                        <div class="md:col-span-2 flex justify-end pt-2">
                            <button type="submit" class="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-violet-700 text-white text-xs sm:text-sm font-semibold hover:bg-violet-800">
                                <i data-lucide="save" class="w-4 h-4"></i>
                                Simpan Perubahan Slide
                            </button>
                        </div>
                    </form>
                @else
                    <div class="py-16 text-center text-sm text-slate-500">
                        Pilih slide di sebelah kiri atau buat slide baru untuk mulai mengedit.
                    </div>
                @endif
            </div>
        </div>
    </div>
@endif
