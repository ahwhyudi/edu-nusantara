<?php
    $onlineCount = $participants->where('is_online', true)->count();
    $totalQuestions = $quizzes->sum(fn ($q) => $q->questions->count());
    $statusMap = [
        'draft' => ['label' => 'Draf', 'cls' => 'bg-slate-100 text-slate-700'],
        'active' => ['label' => 'Aktif', 'cls' => 'bg-emerald-50 text-emerald-700 border border-emerald-200'],
        'paused' => ['label' => 'Dijeda', 'cls' => 'bg-amber-50 text-amber-800 border border-amber-200'],
        'finished' => ['label' => 'Selesai', 'cls' => 'bg-blue-50 text-blue-700 border border-blue-200'],
    ];
?>




<?php if($tab === 'overview'): ?>
    <div class="space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
                <h1 class="font-display text-2xl font-bold text-slate-900">Ringkasan Dashboard</h1>
                <p class="text-sm text-slate-600 mt-0.5">
                    Pantau status kegiatan, jumlah peserta, materi presentasi, dan kendali sesi langsung.
                </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
                <a href="<?php echo e(route('admin.dashboard', ['tab' => 'events', 'event_id' => $selectedEvent?->id])); ?>"
                   class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50">
                    <i data-lucide="plus" class="w-4 h-4"></i>
                    Buat Kegiatan
                </a>
                <?php if($selectedEvent): ?>
                    <a href="<?php echo e(route('admin.dashboard', ['tab' => 'live', 'event_id' => $selectedEvent->id])); ?>"
                       class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-700 text-white text-xs sm:text-sm font-semibold hover:bg-violet-800">
                        <i data-lucide="radio" class="w-4 h-4"></i>
                        Buka Kendali Live
                    </a>
                <?php endif; ?>
            </div>
        </div>

        
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="bg-white border border-slate-200 rounded-2xl p-5">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold text-slate-500">Total Peserta</span>
                    <div class="w-9 h-9 rounded-xl bg-violet-50 text-violet-700 flex items-center justify-center">
                        <i data-lucide="users" class="w-4 h-4"></i>
                    </div>
                </div>
                <div class="mt-3 font-mono-nums text-3xl font-extrabold text-slate-900"><?php echo e($participants->count()); ?></div>
                <div class="mt-1 text-xs text-emerald-700 font-medium"><?php echo e($onlineCount); ?> peserta sedang online</div>
            </div>

            <div class="bg-white border border-slate-200 rounded-2xl p-5">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold text-slate-500">Slide Presentasi</span>
                    <div class="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                        <i data-lucide="presentation" class="w-4 h-4"></i>
                    </div>
                </div>
                <div class="mt-3 font-mono-nums text-3xl font-extrabold text-slate-900"><?php echo e($slides->count()); ?></div>
                <div class="mt-1 text-xs text-slate-500"><?php echo e($decks->count()); ?> file PDF/PPTX terunggah</div>
            </div>

            <div class="bg-white border border-slate-200 rounded-2xl p-5">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold text-slate-500">Bank Soal Kuis</span>
                    <div class="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                        <i data-lucide="help-circle" class="w-4 h-4"></i>
                    </div>
                </div>
                <div class="mt-3 font-mono-nums text-3xl font-extrabold text-slate-900"><?php echo e($totalQuestions); ?></div>
                <div class="mt-1 text-xs text-slate-500"><?php echo e($quizzes->count()); ?> set kuis &middot; <?php echo e($quizAnswersCount); ?> jawaban</div>
            </div>

            <div class="bg-white border border-slate-200 rounded-2xl p-5">
                <div class="flex items-center justify-between">
                    <span class="text-xs font-semibold text-slate-500">Penyelesaian Game</span>
                    <div class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <i data-lucide="gamepad-2" class="w-4 h-4"></i>
                    </div>
                </div>
                <div class="mt-3 font-mono-nums text-3xl font-extrabold text-slate-900"><?php echo e($gameResults->count()); ?></div>
                <div class="mt-1 text-xs text-slate-500">Status: <strong class="text-slate-700"><?php echo e(strtoupper($liveSession->session_status ?? 'idle')); ?></strong></div>
            </div>
        </div>

        
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div class="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <div class="flex items-center justify-between gap-2 mb-4">
                    <h2 class="font-display font-bold text-base text-slate-900">Daftar Kegiatan</h2>
                    <a href="<?php echo e(route('admin.dashboard', ['tab' => 'events', 'event_id' => $selectedEvent?->id])); ?>" class="text-xs font-semibold text-violet-700 hover:underline">
                        Kelola Semua
                    </a>
                </div>

                <div class="space-y-2.5">
                    <?php $__empty_1 = true; $__currentLoopData = $events; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $ev): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); $__empty_1 = false; ?>
                        <?php
                            $st = $statusMap[$ev->status] ?? $statusMap['draft'];
                            $isCur = $selectedEvent && $selectedEvent->id === $ev->id;
                        ?>
                        <a href="<?php echo e(route('admin.dashboard', ['tab' => 'overview', 'event_id' => $ev->id])); ?>"
                           class="block rounded-xl border p-4 transition-colors <?php echo e($isCur ? 'border-violet-400 bg-violet-50/40' : 'border-slate-200 hover:bg-slate-50'); ?>">
                            <div class="flex items-start justify-between gap-3">
                                <div class="min-w-0">
                                    <div class="font-semibold text-sm text-slate-900 truncate"><?php echo e($ev->title); ?></div>
                                    <div class="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                                        <span class="font-mono-nums font-bold text-violet-700"><?php echo e($ev->access_code); ?></span>
                                        <span>&middot;</span>
                                        <span><?php echo e($ev->event_date); ?></span>
                                        <span>&middot;</span>
                                        <span><?php echo e($ev->participant_count); ?> peserta</span>
                                    </div>
                                </div>
                                <span class="px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 <?php echo e($st['cls']); ?>">
                                    <?php echo e($st['label']); ?>

                                </span>
                            </div>
                        </a>
                    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); if ($__empty_1): ?>
                        <div class="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
                            Belum ada kegiatan pelatihan. Klik <strong>Buat Kegiatan</strong> untuk memulai.
                        </div>
                    <?php endif; ?>
                </div>
            </div>

            <div class="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <h2 class="font-display font-bold text-base text-slate-900 mb-4">Alur Cepat Pemateri</h2>
                <div class="space-y-2.5">
                    <?php
                        $steps = [
                            ['n' => '1', 'title' => 'Impor Database Peserta', 'desc' => 'Unggah CSV atau tambah nama peserta manual.', 'tab' => 'participants'],
                            ['n' => '2', 'title' => 'Siapkan Slide Presentasi', 'desc' => 'Unggah file PDF/PPTX atau susun slide interaktif.', 'tab' => 'presentations'],
                            ['n' => '3', 'title' => 'Susun Soal Kuis Cepat', 'desc' => 'Atur poin dasar, bonus kecepatan, dan timer.', 'tab' => 'quizzes'],
                            ['n' => '4', 'title' => 'Buka Pusat Kendali Live', 'desc' => 'Sinkronkan slide, kuis, coding game, & podium.', 'tab' => 'live'],
                        ];
                    ?>
                    <?php $__currentLoopData = $steps; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $s): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                        <a href="<?php echo e(route('admin.dashboard', ['tab' => $s['tab'], 'event_id' => $selectedEvent?->id])); ?>"
                           class="flex items-start gap-3 rounded-xl border border-slate-200 p-3.5 hover:border-violet-300 hover:bg-violet-50/30 transition-colors">
                            <span class="w-7 h-7 rounded-lg bg-violet-100 text-violet-700 font-mono-nums font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                                <?php echo e($s['n']); ?>

                            </span>
                            <div class="min-w-0">
                                <div class="text-sm font-semibold text-slate-900"><?php echo e($s['title']); ?></div>
                                <div class="text-xs text-slate-500 mt-0.5"><?php echo e($s['desc']); ?></div>
                            </div>
                        </a>
                    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                </div>
            </div>
        </div>
    </div>




<?php elseif($tab === 'live'): ?>
    <?php if(!$selectedEvent || !$liveSession): ?>
        <div class="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
            Pilih atau buat kegiatan terlebih dahulu untuk membuka Pusat Kendali Live.
        </div>
    <?php else: ?>
        <?php
            $modes = [
                ['id' => 'waiting', 'label' => 'Ruang Tunggu', 'icon' => 'clock'],
                ['id' => 'presentation', 'label' => 'Presentasi', 'icon' => 'presentation'],
                ['id' => 'quiz', 'label' => 'Kuis Interaktif', 'icon' => 'zap'],
                ['id' => 'game', 'label' => 'Coding Game', 'icon' => 'gamepad-2'],
                ['id' => 'leaderboard', 'label' => 'Leaderboard', 'icon' => 'trophy'],
                ['id' => 'closing', 'label' => 'Penutupan', 'icon' => 'award'],
            ];
            $activeSlideIdx = $slides->search(fn ($s) => (int) $s->id === (int) $liveSession->active_slide_id);
            if ($activeSlideIdx === false) $activeSlideIdx = 0;
            $activeSlideObj = $slides[$activeSlideIdx] ?? null;
        ?>

        <div class="space-y-6">
            
            <div class="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <div class="flex flex-wrap items-center gap-2">
                        <h1 class="font-display text-xl sm:text-2xl font-bold text-slate-900">Pusat Kendali Live</h1>
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
                            <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
                            <?php echo e($onlineCount); ?> / <?php echo e($participants->count()); ?> online
                        </span>
                        <span class="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-mono-nums font-bold text-slate-700">
                            Kode: <?php echo e($selectedEvent->access_code); ?>

                        </span>
                    </div>
                    <p class="text-sm text-slate-600 mt-1">
                        Kendalikan apa yang tampil di layar seluruh peserta secara sinkron.
                    </p>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <form method="POST" action="<?php echo e(route('admin.live-session.update', $selectedEvent)); ?>">
                        <?php echo csrf_field(); ?>
                        <input type="hidden" name="session_status" value="live">
                        <button type="submit" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold <?php echo e($liveSession->session_status === 'live' ? 'bg-emerald-600 text-white' : 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'); ?>">
                            <i data-lucide="play" class="w-3.5 h-3.5"></i>
                            Mulai Sesi
                        </button>
                    </form>

                    <form method="POST" action="<?php echo e(route('admin.live-session.update', $selectedEvent)); ?>">
                        <?php echo csrf_field(); ?>
                        <input type="hidden" name="session_status" value="paused">
                        <button type="submit" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold <?php echo e($liveSession->session_status === 'paused' ? 'bg-amber-500 text-amber-950' : 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'); ?>">
                            <i data-lucide="pause" class="w-3.5 h-3.5"></i>
                            Jeda
                        </button>
                    </form>

                    <form method="POST" action="<?php echo e(route('admin.live-session.update', $selectedEvent)); ?>">
                        <?php echo csrf_field(); ?>
                        <input type="hidden" name="session_status" value="ended">
                        <input type="hidden" name="mode" value="closing">
                        <button type="submit" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100">
                            <i data-lucide="square" class="w-3.5 h-3.5"></i>
                            Akhiri
                        </button>
                    </form>
                </div>
            </div>

            
            <div class="bg-white border border-slate-200 rounded-2xl p-5">
                <h2 class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Mode Layar Peserta Aktif</h2>
                <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    <?php $__currentLoopData = $modes; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $m): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                        <?php $isAct = $liveSession->mode === $m['id']; ?>
                        <form method="POST" action="<?php echo e(route('admin.live-session.update', $selectedEvent)); ?>">
                            <?php echo csrf_field(); ?>
                            <input type="hidden" name="mode" value="<?php echo e($m['id']); ?>">
                            <input type="hidden" name="session_status" value="live">
                            <button type="submit" class="w-full rounded-xl border p-3.5 flex flex-col items-center gap-2 text-xs font-semibold transition-colors <?php echo e($isAct ? 'border-violet-700 bg-violet-700 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:border-violet-300 hover:bg-violet-50/40'); ?>">
                                <i data-lucide="<?php echo e($m['icon']); ?>" class="w-5 h-5"></i>
                                <span class="whitespace-nowrap"><?php echo e($m['label']); ?></span>
                            </button>
                        </form>
                    <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                </div>
            </div>

            
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
                
                <div class="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                    <div class="flex items-center justify-between gap-2">
                        <h3 class="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                            <i data-lucide="presentation" class="w-4 h-4 text-violet-700"></i>
                            Kendali Presentasi
                        </h3>
                        <a href="<?php echo e(route('admin.presenter', $selectedEvent)); ?>" class="text-xs font-semibold text-violet-700 hover:underline">
                            Mode Pemateri &rarr;
                        </a>
                    </div>

                    <?php if($slides->isEmpty()): ?>
                        <p class="text-xs text-slate-500">Belum ada slide presentasi. Tambahkan pada menu Materi Presentasi.</p>
                    <?php else: ?>
                        <div class="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                            <div class="text-[11px] font-semibold text-slate-500">
                                Slide <?php echo e($activeSlideIdx + 1); ?> dari <?php echo e($slides->count()); ?>

                            </div>
                            <div class="text-sm font-bold text-slate-900 mt-0.5 truncate">
                                <?php echo e($activeSlideObj?->title); ?>

                            </div>
                        </div>

                        <div class="flex items-center gap-2">
                            <form method="POST" action="<?php echo e(route('admin.live-session.update', $selectedEvent)); ?>" class="flex-1">
                                <?php echo csrf_field(); ?>
                                <input type="hidden" name="step_slide" value="prev">
                                <button type="submit" class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50">
                                    <i data-lucide="chevron-left" class="w-4 h-4"></i>
                                    Sebelumnya
                                </button>
                            </form>
                            <form method="POST" action="<?php echo e(route('admin.live-session.update', $selectedEvent)); ?>" class="flex-1">
                                <?php echo csrf_field(); ?>
                                <input type="hidden" name="step_slide" value="next">
                                <button type="submit" class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">
                                    Berikutnya
                                    <i data-lucide="chevron-right" class="w-4 h-4"></i>
                                </button>
                            </form>
                        </div>

                        <form method="POST" action="<?php echo e(route('admin.live-session.update', $selectedEvent)); ?>" class="flex items-center gap-2">
                            <?php echo csrf_field(); ?>
                            <input type="hidden" name="mode" value="presentation">
                            <select name="active_slide_id" class="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-800">
                                <?php $__currentLoopData = $slides; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $idx => $sl): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                                    <option value="<?php echo e($sl->id); ?>" <?php if((int)$liveSession->active_slide_id === (int)$sl->id): echo 'selected'; endif; ?>>
                                        <?php echo e($idx + 1); ?>. <?php echo e($sl->title); ?>

                                    </option>
                                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                            </select>
                            <button type="submit" class="px-3.5 py-2 rounded-xl border border-violet-200 bg-violet-50 text-xs font-semibold text-violet-700 hover:bg-violet-100 whitespace-nowrap">
                                Tayangkan
                            </button>
                        </form>
                    <?php endif; ?>
                </div>

                
                <div class="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                    <div class="flex items-center justify-between gap-2">
                        <h3 class="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                            <i data-lucide="zap" class="w-4 h-4 text-blue-600"></i>
                            Kendali Kuis Real-Time
                        </h3>
                        <span class="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-semibold uppercase">
                            <?php echo e($liveSession->quiz_state ?? 'idle'); ?>

                        </span>
                    </div>

                    <?php
                        $allQuestions = $quizzes->flatMap(fn ($qz) => $qz->questions->map(fn ($qq) => ['quiz' => $qz, 'q' => $qq]));
                    ?>

                    <?php if($allQuestions->isEmpty()): ?>
                        <p class="text-xs text-slate-500">Belum ada soal kuis. Buat set kuis dan soal di menu Manajemen Kuis.</p>
                    <?php else: ?>
                        <form method="POST" action="<?php echo e(route('admin.live-session.update', $selectedEvent)); ?>" class="space-y-3">
                            <?php echo csrf_field(); ?>
                            <input type="hidden" name="mode" value="quiz">
                            <select name="active_question_id" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-800">
                                <?php $__currentLoopData = $allQuestions; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $i => $item): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                                    <option value="<?php echo e($item['q']->id); ?>" <?php if((int)$liveSession->active_question_id === (int)$item['q']->id): echo 'selected'; endif; ?>>
                                        [<?php echo e($item['quiz']->title); ?>] #<?php echo e($i + 1); ?>: <?php echo e(\Illuminate\Support\Str::limit($item['q']->prompt, 65)); ?>

                                    </option>
                                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                            </select>

                            <div class="grid grid-cols-3 gap-2">
                                <button type="submit" name="quiz_state" value="countdown" class="px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 text-xs font-semibold text-amber-800 hover:bg-amber-100">
                                    Hitung Mundur
                                </button>
                                <button type="submit" name="quiz_state" value="open" class="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">
                                    Buka Soal
                                </button>
                                <button type="submit" name="quiz_state" value="closed" class="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50">
                                    Tutup &amp; Kunci
                                </button>
                            </div>
                        </form>
                    <?php endif; ?>
                </div>

                
                <div class="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                    <div class="flex items-center justify-between gap-2">
                        <h3 class="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                            <i data-lucide="gamepad-2" class="w-4 h-4 text-emerald-600"></i>
                            Kendali Coding Game
                        </h3>
                        <span class="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold uppercase">
                            <?php echo e($liveSession->game_state ?? 'idle'); ?>

                        </span>
                    </div>

                    <form method="POST" action="<?php echo e(route('admin.live-session.update', $selectedEvent)); ?>" class="space-y-3">
                        <?php echo csrf_field(); ?>
                        <input type="hidden" name="mode" value="game">
                        <select name="active_game_level_id" class="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-800">
                            <?php $__currentLoopData = $gameLevels; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $lvl): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                                <option value="<?php echo e($lvl['id']); ?>" <?php if(($liveSession->active_game_level_id ?? 'level-1') === $lvl['id']): echo 'selected'; endif; ?>>
                                    Level <?php echo e($lvl['number']); ?>: <?php echo e($lvl['title']); ?> (Optimal <?php echo e($lvl['optimalBlocks']); ?> blok)
                                </option>
                            <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                        </select>
                        <div class="grid grid-cols-2 gap-2">
                            <button type="submit" name="game_state" value="open" class="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">
                                Buka Arena Game
                            </button>
                            <button type="submit" name="game_state" value="closed" class="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50">
                                Tutup Arena Game
                            </button>
                        </div>
                    </form>
                </div>

                
                <div class="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                    <div class="flex items-center justify-between gap-2">
                        <h3 class="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                            <i data-lucide="trophy" class="w-4 h-4 text-amber-500"></i>
                            Kendali Live Leaderboard
                        </h3>
                        <a href="<?php echo e(route('projector.stage', $selectedEvent)); ?>" target="_blank" class="text-xs font-semibold text-violet-700 hover:underline">
                            Layar Proyektor &rarr;
                        </a>
                    </div>

                    <div class="grid grid-cols-2 gap-2">
                        <form method="POST" action="<?php echo e(route('admin.live-session.update', $selectedEvent)); ?>">
                            <?php echo csrf_field(); ?>
                            <input type="hidden" name="mode" value="leaderboard">
                            <input type="hidden" name="leaderboard_mode" value="interim">
                            <input type="hidden" name="leaderboard_visible" value="1">
                            <button type="submit" class="w-full px-3 py-2 rounded-xl border border-violet-200 bg-violet-50 text-xs font-semibold text-violet-700 hover:bg-violet-100">
                                Peringkat Sementara
                            </button>
                        </form>
                        <form method="POST" action="<?php echo e(route('admin.live-session.update', $selectedEvent)); ?>">
                            <?php echo csrf_field(); ?>
                            <input type="hidden" name="mode" value="leaderboard">
                            <input type="hidden" name="leaderboard_mode" value="final">
                            <input type="hidden" name="leaderboard_visible" value="1">
                            <button type="submit" class="w-full px-3 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">
                                Podium Juara Akhir
                            </button>
                        </form>
                    </div>

                    <form method="POST" action="<?php echo e(route('admin.leaderboard.reset', $selectedEvent)); ?>"
                          onsubmit="return confirm('Reset semua skor kuis, coding game, dan papan peringkat pada kegiatan ini?')">
                        <?php echo csrf_field(); ?>
                        <button type="submit" class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50">
                            <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i>
                            Reset Semua Skor Kegiatan
                        </button>
                    </form>
                </div>
            </div>

            
            <div class="bg-white border border-slate-200 rounded-2xl p-5">
                <h3 class="font-display font-bold text-base text-slate-900 mb-3 flex items-center gap-2">
                    <i data-lucide="bot" class="w-4 h-4 text-violet-700"></i>
                    Kirim Dialog Langsung ke Pemandu Virtual Peserta
                </h3>
                <form method="POST" action="<?php echo e(route('admin.live-session.update', $selectedEvent)); ?>" class="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <?php echo csrf_field(); ?>
                    <select name="host_speaker" class="md:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800">
                        <option value="both" <?php if($liveSession->host_speaker === 'both'): echo 'selected'; endif; ?>>Keduanya</option>
                        <option value="A" <?php if($liveSession->host_speaker === 'A'): echo 'selected'; endif; ?>><?php echo e($settings->host_a_name); ?></option>
                        <option value="B" <?php if($liveSession->host_speaker === 'B'): echo 'selected'; endif; ?>><?php echo e($settings->host_b_name); ?></option>
                    </select>
                    <select name="host_expression" class="md:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800">
                        <?php $__currentLoopData = ['idle'=>'Netral','talking'=>'Berbicara','happy'=>'Senang','surprised'=>'Terkejut','thinking'=>'Berpikir','celebrating'=>'Selebrasi','encouraging'=>'Menyemangati']; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $ek => $el): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                            <option value="<?php echo e($ek); ?>" <?php if($liveSession->host_expression === $ek): echo 'selected'; endif; ?>><?php echo e($el); ?></option>
                        <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                    </select>
                    <input type="text" name="host_dialog_text" value="<?php echo e($liveSession->host_dialog_text); ?>" placeholder="Ketik pesan singkat yang dibacakan pemandu virtual..." class="md:col-span-6 rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900">
                    <button type="submit" class="md:col-span-2 px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 whitespace-nowrap">
                        Kirim Dialog
                    </button>
                </form>
            </div>
        </div>
    <?php endif; ?>




<?php elseif($tab === 'events'): ?>
    <div class="space-y-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
                <h1 class="font-display text-2xl font-bold text-slate-900">Manajemen Kegiatan</h1>
                <p class="text-sm text-slate-600 mt-0.5">Buat, ubah status, duplikasi, atau kelola kode akses kegiatan pelatihan.</p>
            </div>
            <button type="button" onclick="document.getElementById('new-event-form').classList.toggle('hidden')"
                    class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800 self-start">
                <i data-lucide="plus" class="w-4 h-4"></i>
                Tambah Kegiatan Baru
            </button>
        </div>

        
        <div id="new-event-form" class="hidden bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <h2 class="font-display font-bold text-base text-slate-900 mb-4">Buat Kegiatan Pelatihan Baru</h2>
            <form method="POST" action="<?php echo e(route('admin.events.store')); ?>" class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <?php echo csrf_field(); ?>
                <div class="md:col-span-2">
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Judul Kegiatan</label>
                    <input type="text" name="title" required placeholder="Contoh: Workshop Literasi Digital & Koding GTK 2026" class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Kode Akses Peserta (4&ndash;16 karakter alfanumerik)</label>
                    <input type="text" name="access_code" required minlength="4" maxlength="16" placeholder="GTK2026" class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono-nums font-bold uppercase">
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Tanggal Pelaksanaan</label>
                    <input type="date" name="event_date" value="<?php echo e(date('Y-m-d')); ?>" required class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm">
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Status Awal</label>
                    <select name="status" class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm">
                        <option value="active">Aktif (Terbuka untuk Peserta)</option>
                        <option value="draft">Draf (Belum Dibuka)</option>
                        <option value="paused">Dijeda</option>
                    </select>
                </div>
                <div class="flex items-center pt-5">
                    <label class="inline-flex items-center gap-2 text-sm text-slate-700">
                        <input type="checkbox" name="require_pin" value="1" class="rounded border-slate-300 text-violet-700">
                        Wajibkan verifikasi PIN saat peserta masuk
                    </label>
                </div>
                <div class="md:col-span-2">
                    <label class="block text-xs font-semibold text-slate-700 mb-1">Deskripsi Singkat</label>
                    <textarea name="description" rows="2" placeholder="Catatan singkat mengenai tujuan pelatihan..." class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"></textarea>
                </div>
                <div class="md:col-span-2 flex justify-end gap-2">
                    <button type="button" onclick="document.getElementById('new-event-form').classList.add('hidden')" class="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                        Batal
                    </button>
                    <button type="submit" class="px-5 py-2 rounded-xl bg-violet-700 text-white text-sm font-semibold hover:bg-violet-800">
                        Simpan Kegiatan
                    </button>
                </div>
            </form>
        </div>

        
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <?php $__currentLoopData = $events; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $ev): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                <?php
                    $st = $statusMap[$ev->status] ?? $statusMap['draft'];
                    $isCur = $selectedEvent && $selectedEvent->id === $ev->id;
                ?>
                <div class="bg-white border rounded-2xl p-5 space-y-4 <?php echo e($isCur ? 'border-violet-500 ring-2 ring-violet-100' : 'border-slate-200'); ?>">
                    <div class="flex items-start justify-between gap-3">
                        <div class="min-w-0">
                            <div class="flex items-center gap-2">
                                <span class="font-mono-nums text-xs font-bold px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200">
                                    <?php echo e($ev->access_code); ?>

                                </span>
                                <span class="text-[11px] font-semibold px-2 py-0.5 rounded-md <?php echo e($st['cls']); ?>">
                                    <?php echo e($st['label']); ?>

                                </span>
                                <?php if($ev->require_pin): ?>
                                    <span class="text-[11px] font-semibold text-amber-700 inline-flex items-center gap-0.5">
                                        <i data-lucide="key-round" class="w-3 h-3"></i> PIN
                                    </span>
                                <?php endif; ?>
                            </div>
                            <h3 class="font-display font-bold text-base text-slate-900 mt-2"><?php echo e($ev->title); ?></h3>
                            <?php if($ev->description): ?>
                                <p class="text-xs text-slate-600 mt-1 line-clamp-2"><?php echo e($ev->description); ?></p>
                            <?php endif; ?>
                            <p class="text-xs text-slate-500 mt-2">
                                <?php echo e($ev->event_date); ?> &middot; <?php echo e($ev->participant_count); ?> peserta
                            </p>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                        <a href="<?php echo e(route('admin.dashboard', ['tab' => 'live', 'event_id' => $ev->id])); ?>"
                           class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800">
                            <?php echo e($isCur ? 'Aktif · Kendali Live' : 'Pilih & Kelola'); ?>

                        </a>
                        <div class="flex items-center gap-1.5">
                            <button type="button" onclick="document.getElementById('edit-ev-<?php echo e($ev->id); ?>').classList.toggle('hidden')"
                                    class="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50" title="Edit Kegiatan">
                                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                            </button>
                            <form method="POST" action="<?php echo e(route('admin.events.duplicate', $ev)); ?>">
                                <?php echo csrf_field(); ?>
                                <button type="submit" class="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50" title="Duplikasi Kegiatan">
                                    <i data-lucide="copy" class="w-3.5 h-3.5"></i>
                                </button>
                            </form>
                            <form method="POST" action="<?php echo e(route('admin.events.destroy', $ev)); ?>" onsubmit="return confirm('Hapus permanen kegiatan <?php echo e(addslashes($ev->title)); ?>?')">
                                <?php echo csrf_field(); ?>
                                <?php echo method_field('DELETE'); ?>
                                <button type="submit" class="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50" title="Hapus Kegiatan">
                                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                                </button>
                            </form>
                        </div>
                    </div>

                    
                    <form id="edit-ev-<?php echo e($ev->id); ?>" method="POST" action="<?php echo e(route('admin.events.update', $ev)); ?>" class="hidden pt-3 border-t border-slate-100 space-y-2.5">
                        <?php echo csrf_field(); ?>
                        <?php echo method_field('PUT'); ?>
                        <input type="text" name="title" value="<?php echo e($ev->title); ?>" required class="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium">
                        <div class="grid grid-cols-2 gap-2">
                            <input type="date" name="event_date" value="<?php echo e($ev->event_date); ?>" required class="rounded-lg border border-slate-300 px-3 py-1.5 text-xs">
                            <select name="status" class="rounded-lg border border-slate-300 px-3 py-1.5 text-xs">
                                <option value="draft" <?php if($ev->status==='draft'): echo 'selected'; endif; ?>>Draf</option>
                                <option value="active" <?php if($ev->status==='active'): echo 'selected'; endif; ?>>Aktif</option>
                                <option value="paused" <?php if($ev->status==='paused'): echo 'selected'; endif; ?>>Dijeda</option>
                                <option value="finished" <?php if($ev->status==='finished'): echo 'selected'; endif; ?>>Selesai</option>
                            </select>
                        </div>
                        <textarea name="description" rows="2" class="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"><?php echo e($ev->description); ?></textarea>
                        <label class="inline-flex items-center gap-2 text-xs text-slate-700">
                            <input type="checkbox" name="require_pin" value="1" <?php if($ev->require_pin): echo 'checked'; endif; ?> class="rounded border-slate-300 text-violet-700">
                            Wajib PIN peserta
                        </label>
                        <div class="flex justify-end gap-2">
                            <button type="button" onclick="document.getElementById('edit-ev-<?php echo e($ev->id); ?>').classList.add('hidden')" class="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600">Batal</button>
                            <button type="submit" class="px-3 py-1.5 rounded-lg bg-violet-700 text-white text-xs font-semibold">Simpan</button>
                        </div>
                    </form>
                </div>
            <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
        </div>
    </div>
<?php endif; ?>
<?php /**PATH C:\Users\Lenovo\Desktop\edu nusantara\edu-nusantara\resources\views/admin/partials/overview_live_events.blade.php ENDPATH**/ ?>