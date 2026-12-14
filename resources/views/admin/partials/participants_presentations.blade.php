@if($tab === 'participants' && $selectedEvent)
    <div class="space-y-6">
        <h1 class="font-display text-2xl font-bold text-slate-900">Daftar Peserta — {{ $selectedEvent->access_code }}</h1>

        <div class="grid lg:grid-cols-2 gap-5">
            <form action="{{ route('admin.participants.store', $selectedEvent) }}" method="POST" class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                @csrf
                <h2 class="font-bold text-base">Tambah Peserta Satuan</h2>
                <div class="grid sm:grid-cols-2 gap-3">
                    <input type="text" name="participant_code" required placeholder="Kode (misal P009)" class="px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase">
                    <input type="text" name="full_name" required placeholder="Nama Lengkap" class="px-3 py-2 rounded-xl border border-slate-300 text-sm">
                    <input type="text" name="institution" required placeholder="Sekolah / Instansi" class="px-3 py-2 rounded-xl border border-slate-300 text-sm">
                    <input type="text" name="city" placeholder="Kota / Kabupaten" class="px-3 py-2 rounded-xl border border-slate-300 text-sm">
                    <input type="text" name="group_name" placeholder="Gugus / Kelompok" class="px-3 py-2 rounded-xl border border-slate-300 text-sm">
                    <input type="text" name="pin" placeholder="PIN Opsional (misal 1234)" class="px-3 py-2 rounded-xl border border-slate-300 text-sm">
                </div>
                <button type="submit" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer">
                    + Simpan Peserta
                </button>
            </form>

            <form action="{{ route('admin.participants.import', $selectedEvent) }}" method="POST" enctype="multipart/form-data" class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                @csrf
                <h2 class="font-bold text-base">Impor Massal (CSV / Tempel Teks)</h2>
                <p class="text-xs text-slate-500">Format kolom: <code>Kode, Nama Lengkap, Instansi, Kota, Provinsi, Gugus, PIN</code></p>
                <input type="file" name="csv_file" accept=".csv,.txt" class="block w-full text-xs text-slate-600">
                <textarea name="csv_text" rows="3" placeholder="P010, Rina Melati, SMA Negeri 2, Palembang, Sumatera Selatan, Gugus 1, 1234" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono"></textarea>
                <button type="submit" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer">
                    Impor Data Peserta
                </button>
            </form>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
            <table class="w-full text-left text-sm">
                <thead class="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                        <th class="py-3 px-4">Kode</th>
                        <th class="py-3 px-4">Nama</th>
                        <th class="py-3 px-4">Instansi</th>
                        <th class="py-3 px-4">Status</th>
                        <th class="py-3 px-4 text-right">Aksi</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                    @foreach($participants as $p)
                        <tr>
                            <td class="py-3 px-4 font-mono text-xs font-bold">{{ $p->participant_code }}</td>
                            <td class="py-3 px-4 font-semibold text-slate-900">{{ $p->full_name }}</td>
                            <td class="py-3 px-4 text-slate-600">{{ $p->institution }} @if($p->city) · {{ $p->city }} @endif</td>
                            <td class="py-3 px-4">
                                <span class="px-2 py-0.5 rounded-full text-[11px] font-bold {{ $p->is_online ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500' }}">
                                    {{ $p->is_online ? 'Online' : 'Offline' }}
                                </span>
                            </td>
                            <td class="py-3 px-4 text-right">
                                <form action="{{ route('admin.participants.destroy', [$selectedEvent, $p]) }}" method="POST" onsubmit="return confirm('Hapus peserta ini?')">
                                    @csrf
                                    @method('DELETE')
                                    <button type="submit" class="text-xs font-bold text-rose-600 hover:underline cursor-pointer">Hapus</button>
                                </form>
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    </div>
@elseif($tab === 'presentations' && $selectedEvent)
    <div class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <h1 class="font-display text-2xl font-bold text-slate-900">Presentasi &amp; Materi Lokal</h1>
            <a href="{{ route('admin.presenter', $selectedEvent) }}" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold">
                Buka Mode Pemateri →
            </a>
        </div>

        <div class="grid lg:grid-cols-2 gap-5">
            <!-- Upload PPTX/PDF -->
            <form action="{{ route('admin.decks.upload', $selectedEvent) }}" method="POST" enctype="multipart/form-data" class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                @csrf
                <h2 class="font-bold text-base">Unggah Materi PPTX / PDF ke Penyimpanan Lokal</h2>
                <p class="text-xs text-slate-500">File asli disimpan aman di <code>storage/app/public/presentations/</code> dan slide otomatis dibuat.</p>
                <input type="text" name="title" required placeholder="Judul Materi Presentasi" class="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm">
                <input type="file" name="deck_file" accept=".pptx,.pdf" required class="block w-full text-xs text-slate-600">
                <button type="submit" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer">
                    Unggah &amp; Konversi Slide
                </button>
            </form>

            <!-- Create Manual Slide -->
            <form action="{{ route('admin.slides.store', $selectedEvent) }}" method="POST" enctype="multipart/form-data" class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                @csrf
                <h2 class="font-bold text-base">Tambah Slide Manual</h2>
                <div class="grid sm:grid-cols-2 gap-2.5">
                    <input type="text" name="title" required placeholder="Judul Slide" class="px-3 py-2 rounded-xl border border-slate-300 text-sm">
                    <input type="text" name="module_title" placeholder="Nama Modul" class="px-3 py-2 rounded-xl border border-slate-300 text-sm">
                    <select name="template" class="px-3 py-2 rounded-xl border border-slate-300 text-sm">
                        @foreach(['cover','intro','main','image_explain','video','discussion','reflection','conclusion'] as $tpl)
                            <option value="{{ $tpl }}">{{ ucfirst($tpl) }}</option>
                        @endforeach
                    </select>
                    <input type="file" name="image_file" accept="image/*" class="text-xs">
                </div>
                <textarea name="body_text" rows="2" placeholder="Isi teks materi slide..." class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"></textarea>
                <input type="text" name="host_dialog" placeholder="Dialog Pemandu Virtual untuk slide ini (opsional)" class="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm">
                <button type="submit" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer">
                    + Tambah Slide
                </button>
            </form>
        </div>

        <!-- Uploaded Decks -->
        @if($decks->isNotEmpty())
            <div class="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                <h2 class="font-bold text-base">File Materi Terunggah</h2>
                <div class="grid sm:grid-cols-2 gap-3">
                    @foreach($decks as $dk)
                        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                            <div>
                                <div class="font-bold text-sm text-slate-900">{{ $dk->title }}</div>
                                <div class="text-xs text-slate-500 uppercase">{{ $dk->file_type }} · {{ $dk->page_count }} slide</div>
                            </div>
                            <div class="flex items-center gap-2">
                                <a href="{{ $dk->original_file_url }}" target="_blank" class="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold">Unduh</a>
                                <form action="{{ route('admin.decks.destroy', [$selectedEvent, $dk]) }}" method="POST" onsubmit="return confirm('Hapus file dan seluruh slide turunannya?')">
                                    @csrf
                                    @method('DELETE')
                                    <button type="submit" class="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer">Hapus</button>
                                </form>
                            </div>
                        </div>
                    @endforeach
                </div>
            </div>
        @endif

        <!-- Slide Cards -->
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            @foreach($slides as $idx => $sl)
                <div class="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col justify-between gap-3">
                    <div>
                        <div class="flex items-center justify-between text-xs text-slate-500 mb-1">
                            <span class="font-mono font-bold">Slide #{{ $idx + 1 }}</span>
                            <span>{{ $sl->template }}</span>
                        </div>
                        @if($sl->image_url)
                            <img src="{{ $sl->image_url }}" class="w-full h-32 object-cover rounded-xl mb-2 bg-slate-900">
                        @endif
                        <div class="font-bold text-sm text-slate-900">{{ $sl->title }}</div>
                        <p class="text-xs text-slate-500 line-clamp-2 mt-1">{{ $sl->body_text }}</p>
                    </div>
                    <div class="flex items-center justify-between pt-2 border-t border-slate-100">
                        <form action="{{ route('admin.live-session.update', $selectedEvent) }}" method="POST">
                            @csrf
                            <input type="hidden" name="mode" value="presentation">
                            <input type="hidden" name="active_slide_id" value="{{ $sl->id }}">
                            <input type="hidden" name="active_slide_index" value="{{ $idx }}">
                            <button type="submit" class="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer">Tayangkan</button>
                        </form>
                        <form action="{{ route('admin.slides.destroy', [$selectedEvent, $sl]) }}" method="POST" onsubmit="return confirm('Hapus slide ini?')">
                            @csrf
                            @method('DELETE')
                            <button type="submit" class="text-xs font-bold text-rose-600 cursor-pointer">Hapus</button>
                        </form>
                    </div>
                </div>
            @endforeach
        </div>
    </div>
@endif
