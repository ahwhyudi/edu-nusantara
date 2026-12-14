<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Participant;
use App\Models\TrainingEvent;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class ParticipantController extends Controller
{
    public function store(Request $request, TrainingEvent $event): RedirectResponse
    {
        $data = $request->validate([
            'participant_code' => ['required', 'string', 'max:40'],
            'full_name' => ['required', 'string', 'max:120'],
            'institution' => ['required', 'string', 'max:140'],
            'city' => ['nullable', 'string', 'max:80'],
            'province' => ['nullable', 'string', 'max:80'],
            'group_name' => ['nullable', 'string', 'max:60'],
            'pin' => ['nullable', 'string', 'max:20'],
        ]);

        $pin = trim((string) ($data['pin'] ?? ''));

        Participant::updateOrCreate(
            ['event_id' => $event->id, 'participant_code' => strtoupper($data['participant_code'])],
            [
                'full_name' => $data['full_name'],
                'institution' => $data['institution'],
                'city' => $data['city'] ?? null,
                'province' => $data['province'] ?? null,
                'group_name' => $data['group_name'] ?? null,
                'has_pin' => $pin !== '',
                'pin_hash' => $pin !== '' ? Hash::make($pin) : null,
            ]
        );

        $event->update(['participant_count' => $event->participants()->count()]);

        return back()->with('status', "Peserta \"{$data['full_name']}\" berhasil disimpan.");
    }

    public function importCsv(Request $request, TrainingEvent $event): RedirectResponse
    {
        $data = $request->validate([
            'csv_text' => ['nullable', 'string'],
            'csv_file' => ['nullable', 'file', 'mimes:csv,txt', 'max:4096'],
        ]);

        $raw = $data['csv_text'] ?? '';
        if ($request->hasFile('csv_file')) {
            $raw = file_get_contents($request->file('csv_file')->getRealPath()) ?: '';
        }

        $lines = preg_split("/\r\n|\n|\r/", trim($raw)) ?: [];
        $imported = 0;

        foreach ($lines as $idx => $line) {
            $line = trim($line);
            if ($line === '') {
                continue;
            }
            $delimiter = str_contains($line, ';') ? ';' : (str_contains($line, "\t") ? "\t" : ',');
            $cols = str_getcsv($line, $delimiter);
            if ($idx === 0 && isset($cols[0]) && preg_match('/nama|name|kode|code/i', $cols[0])) {
                continue;
            }
            if (count($cols) < 2) {
                continue;
            }

            // Format: code, full_name, institution, city, province, group_name, pin
            $hasExplicitCode = count($cols) >= 3 && preg_match('/^[A-Za-z0-9_-]{2,20}$/', trim($cols[0]));
            $code = $hasExplicitCode ? strtoupper(trim($cols[0])) : 'P'.str_pad((string) ($event->participants()->count() + $imported + 1), 3, '0', STR_PAD_LEFT);
            $fullName = trim($hasExplicitCode ? ($cols[1] ?? '') : ($cols[0] ?? ''));
            $institution = trim($hasExplicitCode ? ($cols[2] ?? 'Instansi Umum') : ($cols[1] ?? 'Instansi Umum'));
            $city = trim($hasExplicitCode ? ($cols[3] ?? '') : ($cols[2] ?? ''));
            $province = trim($hasExplicitCode ? ($cols[4] ?? '') : ($cols[3] ?? ''));
            $group = trim($hasExplicitCode ? ($cols[5] ?? '') : ($cols[4] ?? ''));
            $pin = trim($hasExplicitCode ? ($cols[6] ?? '') : ($cols[5] ?? ''));

            if ($fullName === '') {
                continue;
            }

            Participant::updateOrCreate(
                ['event_id' => $event->id, 'participant_code' => $code],
                [
                    'full_name' => mb_substr($fullName, 0, 120),
                    'institution' => mb_substr($institution ?: 'Instansi Umum', 0, 140),
                    'city' => $city !== '' ? mb_substr($city, 0, 80) : null,
                    'province' => $province !== '' ? mb_substr($province, 0, 80) : null,
                    'group_name' => $group !== '' ? mb_substr($group, 0, 60) : null,
                    'has_pin' => $pin !== '',
                    'pin_hash' => $pin !== '' ? Hash::make($pin) : null,
                ]
            );
            $imported++;
        }

        $event->update(['participant_count' => $event->participants()->count()]);

        return back()->with('status', "Berhasil mengimpor {$imported} data peserta.");
    }

    public function update(Request $request, TrainingEvent $event, Participant $participant): RedirectResponse
    {
        abort_unless((int) $participant->event_id === (int) $event->id, 404);

        $data = $request->validate([
            'participant_code' => ['required', 'string', 'max:40'],
            'full_name' => ['required', 'string', 'max:120'],
            'institution' => ['required', 'string', 'max:140'],
            'city' => ['nullable', 'string', 'max:80'],
            'province' => ['nullable', 'string', 'max:80'],
            'group_name' => ['nullable', 'string', 'max:60'],
            'pin' => ['nullable', 'string', 'max:20'],
        ]);

        $payload = [
            'participant_code' => strtoupper($data['participant_code']),
            'full_name' => $data['full_name'],
            'institution' => $data['institution'],
            'city' => $data['city'] ?? null,
            'province' => $data['province'] ?? null,
            'group_name' => $data['group_name'] ?? null,
        ];

        $pin = trim((string) ($data['pin'] ?? ''));
        if ($pin !== '') {
            $payload['has_pin'] = true;
            $payload['pin_hash'] = Hash::make($pin);
        }

        $participant->update($payload);

        return back()->with('status', "Data peserta \"{$participant->full_name}\" berhasil diperbarui.");
    }

    public function downloadTemplate(TrainingEvent $event)
    {
        $filename = 'template-peserta-'.$event->access_code.'.csv';

        return response()->streamDownload(function () {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['kode_peserta', 'nama_lengkap', 'instansi', 'kota', 'provinsi', 'kelompok', 'pin']);
            fputcsv($out, ['P001', 'Budi Santoso, S.Pd.', 'SMPN 1 Bandung', 'Bandung', 'Jawa Barat', 'Kelompok A', '1234']);
            fputcsv($out, ['P002', 'Siti Aminah, M.Pd.', 'SDN 3 Surabaya', 'Surabaya', 'Jawa Timur', 'Kelompok B', '5678']);
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function destroy(TrainingEvent $event, Participant $participant): RedirectResponse
    {
        abort_unless((int) $participant->event_id === (int) $event->id, 404);
        $participant->delete();
        $event->update(['participant_count' => $event->participants()->count()]);

        return back()->with('status', 'Peserta berhasil dihapus.');
    }
}
