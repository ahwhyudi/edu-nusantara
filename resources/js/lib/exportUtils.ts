export interface ReportRow {
  peringkat: number;
  kodePeserta: string;
  namaLengkap: string;
  instansi: string;
  kabupatenKota: string;
  provinsi: string;
  poinKuis: number;
  bonusKecepatan: number;
  poinGame: number;
  totalPoin: number;
}

export async function downloadParticipantTemplate(): Promise<void> {
  const XLSX = await import('xlsx');
  const sampleRows = [
    {
      'ID Peserta': 'P001',
      'Nama Lengkap': 'Ahmad Fauzi',
      Instansi: 'SD Negeri 1',
      'Kabupaten/Kota': 'Lahat',
      Provinsi: 'Sumatera Selatan',
      Kelompok: 'Kelompok A',
      PIN: '1234',
    },
    {
      'ID Peserta': 'P002',
      'Nama Lengkap': 'Siti Rahma',
      Instansi: 'SD IT Harapan',
      'Kabupaten/Kota': 'Palembang',
      Provinsi: 'Sumatera Selatan',
      Kelompok: 'Kelompok A',
      PIN: '2345',
    },
    {
      'ID Peserta': 'P003',
      'Nama Lengkap': 'Budi Santoso',
      Instansi: 'SMP Negeri 2',
      'Kabupaten/Kota': 'Muara Enim',
      Provinsi: 'Sumatera Selatan',
      Kelompok: 'Kelompok B',
      PIN: '3456',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Peserta');
  XLSX.writeFile(workbook, 'template_peserta_pelatihan.xlsx');
}

export async function parseSpreadsheetFile(file: File): Promise<Record<string, unknown>[]> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
}

export async function exportReportToExcel(eventTitle: string, rows: ReportRow[]): Promise<void> {
  const XLSX = await import('xlsx');
  const formatted = rows.map((r) => ({
    Peringkat: r.peringkat,
    'ID Peserta': r.kodePeserta,
    'Nama Lengkap': r.namaLengkap,
    Instansi: r.instansi,
    'Kabupaten/Kota': r.kabupatenKota,
    Provinsi: r.provinsi,
    'Poin Kuis': r.poinKuis,
    'Bonus Kecepatan': r.bonusKecepatan,
    'Poin Coding Game': r.poinGame,
    'Total Poin': r.totalPoin,
  }));

  const ws = XLSX.utils.json_to_sheet(formatted);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan Hasil');
  const safeName = eventTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  XLSX.writeFile(wb, `laporan-${safeName || 'kegiatan'}.xlsx`);
}

export function exportReportToCsv(eventTitle: string, rows: ReportRow[]): void {
  const headers = [
    'Peringkat',
    'ID Peserta',
    'Nama Lengkap',
    'Instansi',
    'Kabupaten/Kota',
    'Provinsi',
    'Poin Kuis',
    'Bonus Kecepatan',
    'Poin Coding Game',
    'Total Poin',
  ];
  const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.peringkat,
        r.kodePeserta,
        r.namaLengkap,
        r.instansi,
        r.kabupatenKota,
        r.provinsi,
        r.poinKuis,
        r.bonusKecepatan,
        r.poinGame,
        r.totalPoin,
      ]
        .map(escape)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeName = eventTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  a.download = `laporan-${safeName || 'kegiatan'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportReportToPdf(
  eventTitle: string,
  eventDate: string,
  rows: ReportRow[]
): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(16);
  doc.text(`Laporan Hasil Kegiatan: ${eventTitle}`, 14, 18);
  doc.setFontSize(10);
  doc.text(`Tanggal: ${eventDate} · Total Peserta Tercatat: ${rows.length}`, 14, 25);

  autoTable(doc, {
    startY: 32,
    head: [[
      '#',
      'ID',
      'Nama Lengkap',
      'Instansi',
      'Kab/Kota',
      'Poin Kuis',
      'Bonus Cepat',
      'Coding Game',
      'Total Poin',
    ]],
    body: rows.map((r) => [
      r.peringkat,
      r.kodePeserta,
      r.namaLengkap,
      r.instansi,
      r.kabupatenKota || '-',
      r.poinKuis,
      r.bonusKecepatan,
      r.poinGame,
      r.totalPoin,
    ]),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [109, 40, 217] },
  });

  const safeName = eventTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  doc.save(`laporan-${safeName || 'kegiatan'}.pdf`);
}
