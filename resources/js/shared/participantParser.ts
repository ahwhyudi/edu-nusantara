export interface ParsedParticipantRow {
  participantCode: string;
  fullName: string;
  institution: string;
  city: string;
  province: string;
  groupName: string;
  pin?: string;
}

export interface ParticipantParseResult {
  validRows: ParsedParticipantRow[];
  skippedCount: number;
  errors: string[];
}

function pickField(record: Record<string, unknown>, candidates: string[]): string {
  const entries = Object.entries(record);
  for (const key of candidates) {
    const found = entries.find(
      ([k]) => k.trim().toLowerCase() === key.toLowerCase()
    );
    if (found && found[1] !== undefined && found[1] !== null) {
      const str = String(found[1]).trim();
      if (str.length > 0) return str;
    }
  }
  return '';
}

export function normalizeParticipantRows(
  rows: Record<string, unknown>[]
): ParticipantParseResult {
  const validRows: ParsedParticipantRow[] = [];
  const errors: string[] = [];
  let skippedCount = 0;

  rows.forEach((row, index) => {
    const fullName = pickField(row, [
      'Nama Lengkap',
      'Nama',
      'fullName',
      'name',
      'Peserta',
    ]).slice(0, 120);

    const institution = pickField(row, [
      'Instansi',
      'Sekolah',
      'Unit Kerja',
      'institution',
      'school',
    ]).slice(0, 140);

    if (fullName.length < 2 || institution.length < 1) {
      skippedCount += 1;
      if (errors.length < 10) {
        errors.push(`Baris ${index + 2}: Nama lengkap atau instansi kosong.`);
      }
      return;
    }

    const rawCode = pickField(row, [
      'ID Peserta',
      'ID',
      'Kode',
      'participantCode',
      'id',
    ]);
    const participantCode = (
      rawCode || `P${String(validRows.length + 1).padStart(3, '0')}`
    ).slice(0, 40);

    const city = pickField(row, [
      'Kabupaten/Kota',
      'Kabupaten',
      'Kota',
      'city',
    ]).slice(0, 80);

    const province = pickField(row, ['Provinsi', 'province']).slice(0, 80);
    const groupName = pickField(row, ['Kelompok', 'Kelas', 'groupName', 'group']).slice(0, 60);
    const pin = pickField(row, ['PIN', 'Pin Peserta', 'pin']).slice(0, 12);

    validRows.push({
      participantCode,
      fullName,
      institution,
      city,
      province,
      groupName,
      pin: pin || undefined,
    });
  });

  return { validRows, skippedCount, errors };
}
