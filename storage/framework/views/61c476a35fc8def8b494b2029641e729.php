<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="csrf-token" content="<?php echo e(csrf_token()); ?>">
    <title><?php echo e(($settings->app_name ?? 'NusantaraEdu Live') . ' — Platform Pelatihan Interaktif & Gamifikasi'); ?></title>
    <meta name="description" content="<?php echo e($settings->tagline ?? 'Platform Pelatihan Guru Interaktif & Gamifikasi Real-Time'); ?>">

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..800;1,9..40,400..700&family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">

    <script>
        window.__LARAVEL_BOOT__ = <?php echo json_encode($bootPayload, 15, 512) ?>;
    </script>

    <?php echo app('Illuminate\Foundation\Vite')->reactRefresh(); ?>
    <?php echo app('Illuminate\Foundation\Vite')(['resources/css/app.css', 'resources/js/main.tsx']); ?>
</head>
<body class="bg-slate-50 text-slate-900 antialiased selection:bg-violet-200 selection:text-violet-950">
    <div id="root"></div>
</body>
</html>
<?php /**PATH C:\Users\Lenovo\Desktop\edu nusantara\edu-nusantara\resources\views/react.blade.php ENDPATH**/ ?>