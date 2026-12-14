<?php if(!$selectedEvent): ?>
    <div class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
        Pilih atau buat kegiatan terlebih dahulu untuk mengelola data ini.
    </div>




<?php elseif($tab === 'participants'): ?>
    <?php
        $groups = $participants->pluck('group_name')->filter()->unique()->sort()->values();
    ?>
    <div class="space-y-6">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
                <h1 class="font-display text-2xl font-bold text-slate-900">Database Peserta</h1>
                <p class="text-sm text-slate-600 mt-0.5">
                    Total <span class="font-mono-nums font-bold text-slate-900"><?php echo e($participants->count()); ?></span> peserta terdaftar &middot;
                    <span class="text-emerald-700 font-semibold"><?php echo e($participants->where('is_online', true)->count()); ?> online</span>
                </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
                <a href="<?php echo e(route('admin.participants.template', $selectedEvent)); ?>"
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

        
        <div id="import-csv-panel" class="hidden bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <h2 class="font-display font-bold text-base text-slate-900 mb-1">Impor Massal Peserta (CSV)</h2>
            <p class="text-xs text-slate-500 mb-4">
                Format kolom: <code class="font-mono-nums bg-slate-100 px-1.5 py-0.5 rounded">kode_peserta, nama_lengkap, instansi, kota, provinsi, kelompok, pin</code>
            </p>
            <form method="POST" action="<?php echo e(route('admin.participants.import', $selectedEvent)); ?>" enctype="multipart/form-data" class="space-y-3">
                <?php echo csrf_field(); ?>
                <input type="file" name="csv_file" accept=".csv,.txt" class="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-violet-50 file:text-violet-700 hover:file:bg-violet-100">
                <textarea name="csv_text" rows="4" placeholder="Atau tempel baris CSV langsung di sini..." class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-mono-nums"></textarea>
                <div class="flex justify-end gap-2">
                    <button type="button" onclick="document.getElementById('import-csv-panel').classList.add('hidden')" class="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700">Batal</button>
                    <button type="submit" class="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700">Mulai Impor</button>
                </div>
            </form>
        </div>

        
        <div id="add-participant-panel" class="hidden bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <h2 class="font-display font-bold text-base text-slate-900 mb-4">Tambah Peserta Manual</h2>
            <form method="POST" action="<?php echo e(route('admin.participants.store', $selectedEvent)); ?>" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <?php echo csrf_field(); ?>
                <input type="text" name="participant_code" required placeholder="Kode (mis. P011)" value="P<?php echo e(str_pad((string)($participants->count() + 1), 3, '0', STR_PAD_LEFT)); ?>" class="rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-nums uppercase">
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

        
        <div class="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div class="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3">
                <div class="relative flex-1">
                    <i data-lucide="search" class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"></i>
                    <input type="text" id="adm-part-search" placeholder="Cari nama, kode, atau instansi..." class="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-600">
                </div>
                <select id="adm-part-group" class="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-700">
                    <option value="">Semua Kelompok</option>
                    <?php $__currentLoopData = $groups; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $g): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                        <option value="<?php echo e(strtolower($g)); ?>"><?php echo e($g); ?></option>
                    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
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
                        <?php $__empty_1 = true; $__currentLoopData = $participants; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $p): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                            <tr data-part-row data-hay="<?php echo e(strtolower($p->participant_code.' '.$p->full_name.' '.$p->institution.' '.($p->city ?? ''))); ?>" data-group="<?php echo e(strtolower($p->group_name ?? '')); ?>" class="hover:bg-slate-50">
                                <td class="px-4 py-3 font-mono-nums text-xs font-bold text-slate-700"><?php echo e($p->participant_code); ?></td>
                                <td class="px-4 py-3 font-semibold text-slate-900">
                                    <?php echo e($p->full_name); ?>

                                    <?php if($p->has_pin): ?>
                                        <span class="ml-1 inline-flex items-center text-amber-600" title="Dilindungi PIN"><i data-lucide="key-round" class="w-3 h-3"></i></span>
                                    <?php endif; ?>
                                </td>
                                <td class="px-4 py-3 text-slate-600"><?php echo e($p->institution); ?></td>
                                <td class="px-4 py-3 text-slate-500 text-xs hidden md:table-cell"><?php echo e(collect([$p->city, $p->province])->filter()->implode(', ') ?: '-'); ?></td>
                                <td class="px-4 py-3 text-slate-600 text-xs hidden lg:table-cell"><?php echo e($p->group_name ?: '-'); ?></td>
                                <td class="px-4 py-3 text-center">
                                    <?php if($p->is_online): ?>
                                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                                            <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Online
                                        </span>
                                    <?php else: ?>
                                        <span class="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px] font-medium">Offline</span>
                                    <?php endif; ?>
                                </td>
                                <td class="px-4 py-3 text-right whitespace-nowrap">
                                    <button type="button" onclick="document.getElementById('edit-part-<?php echo e($p->id); ?>').classList.toggle('hidden')" class="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100" title="Edit">
                                        <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                                    </button>
                                    <form method="POST" action="<?php echo e(route('admin.participants.destroy', [$selectedEvent, $p])); ?>" class="inline" onsubmit="return confirm('Hapus peserta <?php echo e(addslashes($p->full_name)); ?>?')">
                                        <?php echo csrf_field(); ?>
                                        <?php echo method_field('DELETE'); ?>
                                        <button type="submit" class="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50" title="Hapus">
                                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                                        </button>
                                    </form>
                                </td>
                            </tr>
                            <tr id="edit-part-<?php echo e($p->id); ?>" class="hidden bg-slate-50">
                                <td colspan="7" class="px-4 py-3">
                                    <form method="POST" action="<?php echo e(route('admin.participants.update', [$selectedEvent, $p])); ?>" class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                                        <?php echo csrf_field(); ?>
                                        <?php echo method_field('PUT'); ?>
                                        <input type="text" name="participant_code" value="<?php echo e($p->participant_code); ?>" required class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono-nums uppercase">
                                        <input type="text" name="full_name" value="<?php echo e($p->full_name); ?>" required class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2">
                                        <input type="text" name="institution" value="<?php echo e($p->institution); ?>" required class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                                        <input type="text" name="city" value="<?php echo e($p->city); ?>" placeholder="Kota" class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                                        <input type="text" name="province" value="<?php echo e($p->province); ?>" placeholder="Provinsi" class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                                        <input type="text" name="group_name" value="<?php echo e($p->group_name); ?>" placeholder="Kelompok" class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                                        <input type="text" name="pin" placeholder="PIN baru (opsional)" class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono-nums">
                                        <div class="sm:col-span-4 flex justify-end gap-2">
                                            <button type="button" onclick="document.getElementById('edit-part-<?php echo e($p->id); ?>').classList.add('hidden')" class="px-3 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700">Batal</button>
                                            <button type="submit" class="px-3 py-1 rounded-lg bg-violet-700 text-white text-xs font-semibold">Simpan Perubahan</button>
                                        </div>
                                    </form>
                                </td>
                            </tr>
                        <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                            <tr>
                                <td colspan="7" class="px-4 py-10 text-center text-slate-500 text-sm">Belum ada data peserta.</td>
                            </tr>
                        <?php endif; ?>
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




<?php elseif($tab === 'presentations'): ?>
    <?php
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
        $moduleFilter = trim((string) request()->query('module', 'ALL'));
        $moduleGroups = $slides->groupBy(fn ($s) => trim((string) ($s->module_title ?? '')) ?: 'Materi Umum');
        $visibleSlides = $moduleFilter === 'ALL'
            ? $slides
            : $slides->filter(fn ($s) => (trim((string) ($s->module_title ?? '')) ?: 'Materi Umum') === $moduleFilter)->values();

        $activeEditSlideId = (int) request()->query('slide_id', 0);
        $editSlide = ($activeEditSlideId ? $slides->firstWhere('id', $activeEditSlideId) : null)
            ?? $visibleSlides->first()
            ?? $slides->first();
    ?>
    <div class="space-y-6">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
                <h1 class="font-display text-2xl font-bold text-slate-900">Materi Presentasi</h1>
                <p class="text-sm text-slate-600 mt-0.5">Unggah file PowerPoint (.PPTX) atau PDF (.PDF), atur urutan slide, dan tayangkan sinkron untuk <span class="font-semibold text-slate-900"><?php echo e($selectedEvent->title); ?></span>.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
                <button type="button" onclick="document.getElementById('upload-deck-panel').classList.toggle('hidden')"
                        class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-800 hover:bg-blue-100">
                    <i data-lucide="file-up" class="w-4 h-4"></i>
                    Upload Materi (PPTX / PDF)
                </button>
                <button type="button" onclick="document.getElementById('new-slide-panel').classList.toggle('hidden')"
                        class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <i data-lucide="plus" class="w-4 h-4"></i>
                    Slide Baru
                </button>
                <a href="<?php echo e(route('admin.presenter', $selectedEvent)); ?>"
                   class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">
                    <i data-lucide="play-circle" class="w-4 h-4"></i>
                    Mode Pemateri
                </a>
            </div>
        </div>

        
        <div id="upload-deck-panel" class="<?php echo e(($slides->isEmpty() || $errors->has('deck_file') || $errors->has('title')) ? '' : 'hidden'); ?> bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <div class="flex items-start justify-between gap-3">
                <div>
                    <h2 class="font-display font-bold text-base text-slate-900">Unggah File Presentasi (.PPTX / .PDF)</h2>
                    <p class="text-xs text-slate-500 mt-0.5">Diproses langsung oleh server Laravel/PHP ke penyimpanan lokal agar slide materi langsung tampil di daftar slide, mode pemateri, proyektor, dan layar peserta.</p>
                </div>
                <button type="button" onclick="document.getElementById('upload-deck-panel').classList.add('hidden')" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                    <i data-lucide="x" class="w-4 h-4"></i>
                </button>
            </div>

            <form id="deck-upload-form" method="POST" action="<?php echo e(route('admin.decks.upload', $selectedEvent, false)); ?>" enctype="multipart/form-data" class="space-y-4">
                <?php echo csrf_field(); ?>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label class="block text-xs font-semibold text-slate-700 mb-1">Judul Materi / Modul Presentasi</label>
                        <input id="deck-title-input" type="text" name="title" value="<?php echo e(old('title')); ?>" placeholder="Otomatis dari nama file jika dikosongkan" class="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-slate-700 mb-1">File Presentasi (.pdf / .pptx, maks 50 MB)</label>
                        <input id="deck-file-input" type="file" name="deck_file" accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation" required class="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-violet-50 file:text-violet-700 hover:file:bg-violet-100">
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label class="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-200 bg-emerald-50/70 text-xs text-emerald-950 cursor-pointer">
                        <input id="chk-publish-live" type="checkbox" name="publish_live" value="1" checked class="mt-0.5 rounded border-emerald-400 text-emerald-700">
                        <span><strong>Langsung tayangkan slide pertama</strong> materi baru ke layar peserta secara real-time.</span>
                    </label>
                    <label class="flex items-start gap-2.5 p-3 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-950 cursor-pointer">
                        <input id="chk-replace-existing" type="checkbox" name="replace_existing" value="1" checked class="mt-0.5 rounded border-amber-400 text-amber-700">
                        <span><strong>Ganti semua slide lama</strong> dengan materi dari file yang diunggah ini.</span>
                    </label>
                </div>

                <div class="flex justify-end gap-2">
                    <button type="button" onclick="document.getElementById('upload-deck-panel').classList.add('hidden')" class="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700">Batal</button>
                    <button id="btn-submit-deck" type="submit" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 disabled:opacity-50">
                        <i data-lucide="upload" class="w-3.5 h-3.5"></i>
                        <span id="btn-submit-deck-label">Simpan &amp; Unggah Materi</span>
                    </button>
                </div>
            </form>
        </div>

        
        <?php if($decks->isNotEmpty()): ?>
            <section class="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-sm">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <h2 class="text-sm font-bold text-slate-900">Pustaka File Materi Tersimpan (<?php echo e($decks->count()); ?>)</h2>
                    <span class="text-xs text-slate-500">Klik Tayangkan untuk langsung memindahkan layar peserta ke materi ini</span>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <?php $__currentLoopData = $decks; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $dk): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                        <?php $linkedCount = $slides->where('source_deck_id', $dk->id)->count(); ?>
                        <div class="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div class="min-w-0">
                                <div class="flex items-center gap-2">
                                    <i data-lucide="<?php echo e($dk->file_type === 'pptx' ? 'file-spreadsheet' : 'file-text'); ?>" class="w-4 h-4 <?php echo e($dk->file_type === 'pptx' ? 'text-amber-600' : 'text-rose-600'); ?> shrink-0"></i>
                                    <span class="text-sm font-bold text-slate-900 truncate"><?php echo e($dk->title); ?></span>
                                </div>
                                <div class="text-[11px] text-slate-600 mt-0.5 truncate">
                                    <?php echo e($dk->file_name); ?> &middot; <?php echo e($linkedCount ?: $dk->page_count); ?> slide aktif
                                </div>
                            </div>
                            <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                                <form method="POST" action="<?php echo e(route('admin.decks.push', [$selectedEvent, $dk])); ?>">
                                    <?php echo csrf_field(); ?>
                                    <button type="submit" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700">
                                        <i data-lucide="play" class="w-3 h-3"></i>
                                        Tayangkan
                                    </button>
                                </form>
                                <a href="<?php echo e($dk->original_file_url); ?>" target="_blank" rel="noopener noreferrer" download="<?php echo e($dk->file_name); ?>"
                                   class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-100">
                                    <i data-lucide="download" class="w-3 h-3"></i>
                                    Unduh Asli
                                </a>
                                <form method="POST" action="<?php echo e(route('admin.decks.destroy', [$selectedEvent, $dk])); ?>" onsubmit="return confirm('Hapus file materi <?php echo e(addslashes($dk->title)); ?> beserta seluruh slide turunannya?')">
                                    <?php echo csrf_field(); ?>
                                    <?php echo method_field('DELETE'); ?>
                                    <button type="submit" class="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50" title="Hapus Deck">
                                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                                    </button>
                                </form>
                            </div>
                        </div>
                    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                </div>
            </section>
        <?php endif; ?>

        
        <div id="new-slide-panel" class="hidden bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <h2 class="font-display font-bold text-base text-slate-900 mb-4">Tambah Slide Interaktif Baru</h2>
            <form method="POST" action="<?php echo e(route('admin.slides.store', $selectedEvent)); ?>" enctype="multipart/form-data" class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <?php echo csrf_field(); ?>
                <input type="text" name="title" required placeholder="Judul Slide" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                <input type="text" name="subtitle" placeholder="Subjudul (opsional)" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                <input type="text" name="module_title" placeholder="Nama Modul (mis. Modul 1)" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                <select name="template" class="rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                    <?php $__currentLoopData = $tplLabels; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $tk => $tl): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                        <option value="<?php echo e($tk); ?>"><?php echo e($tl); ?></option>
                    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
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
                        <option value="A"><?php echo e($settings->host_a_name); ?></option>
                        <option value="B"><?php echo e($settings->host_b_name); ?></option>
                    </select>
                </div>
                <div class="md:col-span-2 flex justify-end gap-2">
                    <button type="button" onclick="document.getElementById('new-slide-panel').classList.add('hidden')" class="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700">Batal</button>
                    <button type="submit" class="px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">Tambah Slide</button>
                </div>
            </form>
        </div>

        
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div class="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                <div class="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                    <span>Daftar Slide</span>
                    <span class="font-mono-nums"><?php echo e($visibleSlides->count()); ?> / <?php echo e($slides->count()); ?></span>
                </div>

                <?php if($moduleGroups->count() > 1): ?>
                    <form method="GET" action="<?php echo e(route('admin.dashboard')); ?>">
                        <input type="hidden" name="tab" value="presentations">
                        <input type="hidden" name="event_id" value="<?php echo e($selectedEvent->id); ?>">
                        <select name="module" onchange="this.form.submit()" class="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium bg-white">
                            <option value="ALL" <?php if($moduleFilter === 'ALL'): echo 'selected'; endif; ?>>Semua Materi (<?php echo e($slides->count()); ?> slide)</option>
                            <?php $__currentLoopData = $moduleGroups; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $grpName => $grpSlides): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                                <option value="<?php echo e($grpName); ?>" <?php if($moduleFilter === $grpName): echo 'selected'; endif; ?>><?php echo e($grpName); ?> (<?php echo e($grpSlides->count()); ?> slide)</option>
                            <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                        </select>
                    </form>
                <?php endif; ?>

                <div class="space-y-2.5 max-h-[640px] overflow-y-auto pr-0.5">
                    <?php $__empty_1 = true; $__currentLoopData = $visibleSlides; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $idx => $sl): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                        <?php
                            $sel = $editSlide && $editSlide->id === $sl->id;
                            $isLiveNow = $liveSession && $liveSession->mode === 'presentation' && (int) $liveSession->active_slide_id === (int) $sl->id;
                            $thumbSrc = $sl->thumbnail_url ?: ($sl->render_mode === 'image_slide' ? $sl->image_url : null);
                        ?>
                        <div class="rounded-xl border p-3 transition-colors <?php echo e($sel ? 'border-violet-500 bg-violet-50/50' : 'border-slate-200 hover:bg-slate-50'); ?>">
                            <a href="<?php echo e(route('admin.dashboard', array_filter(['tab' => 'presentations', 'event_id' => $selectedEvent->id, 'slide_id' => $sl->id, 'module' => $moduleFilter !== 'ALL' ? $moduleFilter : null]))); ?>"
                               class="flex items-start gap-2.5">
                                <?php if($thumbSrc): ?>
                                    <div class="w-16 h-10 rounded-md overflow-hidden border border-slate-200 bg-slate-900 shrink-0 mt-0.5">
                                        <img src="<?php echo e($thumbSrc); ?>" alt="Thumbnail <?php echo e($sl->title); ?>" class="w-full h-full object-contain">
                                    </div>
                                <?php endif; ?>
                                <div class="min-w-0 flex-1">
                                    <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                                        <span class="font-mono-nums text-violet-700 font-bold">#<?php echo e($idx + 1); ?></span>
                                        <span>&middot;</span>
                                        <span><?php echo e($sl->render_mode === 'image_slide' ? 'Halaman Dokumen' : ($tplLabels[$sl->template] ?? $sl->template)); ?></span>
                                        <?php if($isLiveNow): ?>
                                            <span class="text-emerald-700 font-bold">&middot; Tayang</span>
                                        <?php endif; ?>
                                    </div>
                                    <div class="text-sm font-bold text-slate-900 mt-0.5 truncate"><?php echo e($sl->title); ?></div>
                                    <?php if($sl->module_title): ?>
                                        <div class="text-[11px] text-slate-500 truncate"><?php echo e($sl->module_title); ?></div>
                                    <?php endif; ?>
                                </div>
                            </a>
                            <div class="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                                <form method="POST" action="<?php echo e(route('admin.slides.push', [$selectedEvent, $sl])); ?>">
                                    <?php echo csrf_field(); ?>
                                    <button type="submit" class="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold <?php echo e($isLiveNow ? 'bg-emerald-600 text-white' : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'); ?>">
                                        <i data-lucide="radio" class="w-3 h-3"></i>
                                        <?php echo e($isLiveNow ? 'Sedang Tayang' : 'Tayangkan'); ?>

                                    </button>
                                </form>
                                <div class="flex items-center gap-1">
                                    <form method="POST" action="<?php echo e(route('admin.slides.reorder', [$selectedEvent, $sl])); ?>">
                                        <?php echo csrf_field(); ?>
                                        <input type="hidden" name="direction" value="up">
                                        <button type="submit" <?php if($idx === 0): echo 'disabled'; endif; ?> class="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30" title="Naik">
                                            <i data-lucide="arrow-up" class="w-3 h-3"></i>
                                        </button>
                                    </form>
                                    <form method="POST" action="<?php echo e(route('admin.slides.reorder', [$selectedEvent, $sl])); ?>">
                                        <?php echo csrf_field(); ?>
                                        <input type="hidden" name="direction" value="down">
                                        <button type="submit" <?php if($idx === $visibleSlides->count() - 1): echo 'disabled'; endif; ?> class="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30" title="Turun">
                                            <i data-lucide="arrow-down" class="w-3 h-3"></i>
                                        </button>
                                    </form>
                                    <form method="POST" action="<?php echo e(route('admin.slides.duplicate', [$selectedEvent, $sl])); ?>">
                                        <?php echo csrf_field(); ?>
                                        <button type="submit" class="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100" title="Duplikasi">
                                            <i data-lucide="copy" class="w-3 h-3"></i>
                                        </button>
                                    </form>
                                    <form method="POST" action="<?php echo e(route('admin.slides.destroy', [$selectedEvent, $sl])); ?>" onsubmit="return confirm('Hapus slide ini?')">
                                        <?php echo csrf_field(); ?>
                                        <?php echo method_field('DELETE'); ?>
                                        <button type="submit" class="p-1 rounded border border-rose-200 bg-white text-rose-600 hover:bg-rose-50" title="Hapus">
                                            <i data-lucide="trash-2" class="w-3 h-3"></i>
                                        </button>
                                    </form>
                                </div>
                            </div>
                        </div>
                    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                        <div class="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                            Belum ada slide. Klik <strong>Upload Materi (PPTX / PDF)</strong> atau <strong>Slide Baru</strong>.
                        </div>
                    <?php endif; ?>
                </div>
            </div>

            <div class="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-5">
                <?php if($editSlide): ?>
                    
                    <?php if($editSlide->render_mode === 'image_slide' && $editSlide->image_url): ?>
                        <?php
                            $isPdfSvgSlide = str_ends_with(strtolower((string) $editSlide->image_url), '.svg')
                                && $editSlide->attachment_url
                                && str_ends_with(strtolower((string) $editSlide->attachment_url), '.pdf');
                        ?>
                        <div class="rounded-xl overflow-hidden border border-slate-200 aspect-video bg-slate-950 flex items-center justify-center">
                            <?php if($isPdfSvgSlide): ?>
                                <object data="<?php echo e($editSlide->attachment_url); ?>#page=<?php echo e((int) ($editSlide->page_number ?: 1)); ?>&toolbar=0&navpanes=0&view=Fit" type="application/pdf" class="w-full h-full">
                                    <img src="<?php echo e($editSlide->image_url); ?>" alt="<?php echo e($editSlide->title); ?>" class="w-full h-full object-contain">
                                </object>
                            <?php else: ?>
                                <img src="<?php echo e($editSlide->image_url); ?>" alt="<?php echo e($editSlide->title); ?>" class="w-full h-full object-contain">
                            <?php endif; ?>
                        </div>
                    <?php else: ?>
                        <div class="rounded-xl overflow-hidden border border-slate-200 aspect-video flex flex-col justify-center p-6 sm:p-9"
                             style="background-color: <?php echo e($editSlide->bg_color ?: '#1E1B4B'); ?>; color: <?php echo e($editSlide->text_color ?: '#FFFFFF'); ?>">
                            <?php if($editSlide->module_title): ?>
                                <p class="text-[11px] font-semibold uppercase tracking-widest opacity-75 mb-1"><?php echo e($editSlide->module_title); ?></p>
                            <?php endif; ?>
                            <h3 class="font-display text-xl sm:text-3xl font-extrabold leading-tight"><?php echo e($editSlide->title); ?></h3>
                            <?php if($editSlide->subtitle): ?>
                                <p class="mt-2 text-sm sm:text-base opacity-90"><?php echo e($editSlide->subtitle); ?></p>
                            <?php endif; ?>
                            <?php if($editSlide->body_text): ?>
                                <p class="mt-3 text-xs sm:text-sm opacity-85 whitespace-pre-line line-clamp-5"><?php echo e($editSlide->body_text); ?></p>
                            <?php endif; ?>
                        </div>
                    <?php endif; ?>

                    
                    <form method="POST" action="<?php echo e(route('admin.slides.update', [$selectedEvent, $editSlide])); ?>" enctype="multipart/form-data" class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        <?php echo csrf_field(); ?>
                        <?php echo method_field('PUT'); ?>
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Judul Slide</label>
                            <input type="text" name="title" value="<?php echo e($editSlide->title); ?>" required class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Subjudul</label>
                            <input type="text" name="subtitle" value="<?php echo e($editSlide->subtitle); ?>" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Modul / Nama Materi</label>
                            <input type="text" name="module_title" value="<?php echo e($editSlide->module_title); ?>" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                        </div>
                        <div class="grid grid-cols-2 gap-2">
                            <div>
                                <label class="block text-xs font-semibold text-slate-700 mb-1">Mode Tampilan</label>
                                <select name="render_mode" class="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-medium bg-white">
                                    <option value="template" <?php if($editSlide->render_mode !== 'image_slide'): echo 'selected'; endif; ?>>Template Teks</option>
                                    <option value="image_slide" <?php if($editSlide->render_mode === 'image_slide'): echo 'selected'; endif; ?>>Gambar Penuh (PPTX/PDF)</option>
                                </select>
                            </div>
                            <div>
                                <label class="block text-xs font-semibold text-slate-700 mb-1">Template Slide</label>
                                <select name="template" class="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-medium bg-white">
                                    <?php $__currentLoopData = $tplLabels; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $tk => $tl): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                                        <option value="<?php echo e($tk); ?>" <?php if($editSlide->template === $tk): echo 'selected'; endif; ?>><?php echo e($tl); ?></option>
                                    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                                </select>
                            </div>
                        </div>
                        <div class="md:col-span-2">
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Konten / Poin Materi</label>
                            <textarea name="body_text" rows="4" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"><?php echo e($editSlide->body_text); ?></textarea>
                        </div>
                        <div class="flex items-center gap-4">
                            <label class="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                                Latar:
                                <input type="color" name="bg_color" value="<?php echo e($editSlide->bg_color ?: '#1E1B4B'); ?>" class="w-8 h-8 rounded border border-slate-300">
                            </label>
                            <label class="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                                Teks:
                                <input type="color" name="text_color" value="<?php echo e($editSlide->text_color ?: '#FFFFFF'); ?>" class="w-8 h-8 rounded border border-slate-300">
                            </label>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">URL Video (YouTube / MP4)</label>
                            <input type="text" name="video_url" value="<?php echo e($editSlide->video_url); ?>" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs">
                        </div>
                        <div class="md:col-span-2 space-y-1.5">
                            <label class="block text-xs font-semibold text-slate-700">Gambar Slide (URL, Unggah, atau Preset)</label>
                            <div class="flex flex-wrap gap-2">
                                <input id="edit-slide-img-url" type="text" name="image_url" value="<?php echo e($editSlide->image_url); ?>" class="flex-1 min-w-[200px] rounded-xl border border-slate-300 px-3 py-1.5 text-xs">
                                <button type="button" onclick="document.getElementById('edit-slide-img-url').value='<?php echo e(asset('images/slide_digital_pedagogy_1796018506127.jpg')); ?>'" class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">Preset Pedagogi</button>
                                <button type="button" onclick="document.getElementById('edit-slide-img-url').value='<?php echo e(asset('images/slide_coding_logic_1796018505629.jpg')); ?>'" class="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">Preset Koding</button>
                            </div>
                            <input type="file" name="image_file" accept="image/*" class="text-xs text-slate-600 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-slate-100 file:font-semibold">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Catatan Pemateri</label>
                            <textarea name="presenter_notes" rows="2" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"><?php echo e($editSlide->presenter_notes); ?></textarea>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 mb-1">Dialog Pemandu Virtual</label>
                            <textarea name="host_dialog" rows="2" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"><?php echo e($editSlide->host_dialog); ?></textarea>
                            <select name="host_speaker" class="mt-1.5 rounded-lg border border-slate-300 px-2.5 py-1 text-xs">
                                <option value="A" <?php if($editSlide->host_speaker !== 'B'): echo 'selected'; endif; ?>><?php echo e($settings->host_a_name); ?></option>
                                <option value="B" <?php if($editSlide->host_speaker === 'B'): echo 'selected'; endif; ?>><?php echo e($settings->host_b_name); ?></option>
                            </select>
                        </div>
                        <div class="md:col-span-2 flex flex-wrap justify-end gap-2 pt-2">
                            <button type="submit" name="push_live" value="1" class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-700">
                                <i data-lucide="radio" class="w-4 h-4"></i>
                                Simpan &amp; Tayangkan Live
                            </button>
                            <button type="submit" class="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-violet-700 text-white text-xs sm:text-sm font-semibold hover:bg-violet-800">
                                <i data-lucide="save" class="w-4 h-4"></i>
                                Simpan Perubahan Slide
                            </button>
                        </div>
                    </form>
                <?php else: ?>
                    <div class="py-16 text-center text-sm text-slate-500">
                        Pilih slide di sebelah kiri atau unggah file PDF/PPTX untuk mulai menampilkan materi.
                    </div>
                <?php endif; ?>
            </div>
        </div>
    </div>

    <script>
    document.addEventListener('DOMContentLoaded', function () {
        const form = document.getElementById('deck-upload-form');
        const fileInput = document.getElementById('deck-file-input');
        const titleInput = document.getElementById('deck-title-input');
        const submitBtn = document.getElementById('btn-submit-deck');
        const submitLabel = document.getElementById('btn-submit-deck-label');
        if (!form || !fileInput) return;

        fileInput.addEventListener('change', function () {
            const file = fileInput.files && fileInput.files[0];
            if (file && titleInput && !titleInput.value.trim()) {
                titleInput.value = file.name.replace(/\.(pptx|pdf)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Materi Presentasi';
            }
        });

        form.addEventListener('submit', function () {
            if (submitBtn) submitBtn.disabled = true;
            if (submitLabel) submitLabel.textContent = 'Mengunggah & Memproses di Server...';
        });
    });
    </script>
<?php endif; ?>
<?php /**PATH C:\Users\Lenovo\Desktop\edu nusantara\edu-nusantara\resources\views/admin/partials/participants_presentations.blade.php ENDPATH**/ ?>