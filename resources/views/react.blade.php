<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>{{ ($settings->app_name ?? 'NusantaraEdu Live') . ' — Platform Pelatihan Interaktif & Gamifikasi' }}</title>
    <meta name="description" content="{{ $settings->tagline ?? 'Platform Pelatihan Guru Interaktif & Gamifikasi Real-Time' }}">

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..800;1,9..40,400..700&family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">

    <script>
        window.__LARAVEL_BOOT__ = @json($bootPayload);
    </script>

    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/main.tsx'])
</head>
<body class="bg-slate-50 text-slate-900 antialiased selection:bg-violet-200 selection:text-violet-950">
    <div id="root"></div>
</body>
</html>
