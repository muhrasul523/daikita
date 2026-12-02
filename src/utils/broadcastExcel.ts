import { readSheet } from 'read-excel-file/browser';
import writeXlsxFile, { type SheetData } from 'write-excel-file/browser';
import { ParsedManualTargetItem, validateAndNormalizeWA } from './formatters';

const MAX_EXCEL_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface BroadcastExcelInvalidRow {
  rowNumber: number;
  rawValue: string;
  reason: string;
}

export interface BroadcastExcelParseResult {
  validItems: ParsedManualTargetItem[];
  invalidRows: BroadcastExcelInvalidRow[];
  duplicateInFileCount: number;
  totalDataRows: number;
}

/**
 * Mengunduh file template Excel (.xlsx) untuk Import Massal Broadcast:
 * - Baris 1: Header (Kolom A = Nomor WA, Kolom B = Nama)
 * - Baris 2+: Contoh data siap ganti
 */
export async function downloadBroadcastExcelTemplate(): Promise<void> {
  const data: SheetData = [
    [
      {
        value: 'Nomor WA',
        type: String,
        fontWeight: 'bold',
        backgroundColor: '#D1FAE5',
        textColor: '#065F46',
      },
      {
        value: 'Nama (Opsional)',
        type: String,
        fontWeight: 'bold',
        backgroundColor: '#D1FAE5',
        textColor: '#065F46',
      },
    ],
    [
      { value: '6281234567890', type: String },
      { value: 'Ahmad Fauzi', type: String },
    ],
    [
      { value: '081398765432', type: String },
      { value: 'Siti Rahma', type: String },
    ],
    [
      { value: '6285211223344', type: String },
      { value: '', type: String },
    ],
  ];

  await writeXlsxFile(data, {
    sheet: 'Target_Broadcast',
    columns: [{ width: 24 }, { width: 32 }],
  }).toFile('Template_Import_Broadcast_DAIKITA.xlsx');
}

function cellToCleanString(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (typeof cell === 'number') {
    if (!Number.isFinite(cell)) return '';
    return String(Math.round(cell));
  }
  if (cell instanceof Date) {
    return '';
  }
  return String(cell)
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .trim();
}

async function hasZipMagicBytes(file: File): Promise<boolean> {
  try {
    const buf = await file.slice(0, 4).arrayBuffer();
    const bytes = new Uint8Array(buf);
    return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  } catch {
    return false;
  }
}

/**
 * Memvalidasi & membaca file Excel (.xlsx) untuk Import Massal Broadcast.
 * Hanya menerima file Excel (.xlsx) — menolak Word, PDF, CSV, dan format lain.
 * Membaca Kolom A (Nomor WA) dan Kolom B (Nama, opsional) mulai baris ke-2 (baris 1 = header).
 */
export async function parseBroadcastExcelFile(file: File): Promise<BroadcastExcelParseResult> {
  const fileName = String(file.name || '').trim();
  const lowerName = fileName.toLowerCase();

  if (lowerName.endsWith('.xls')) {
    throw new Error(
      'Format Excel lama (.xls) belum didukung langsung. Silakan buka di Excel lalu pilih Save As → Excel Workbook (.xlsx).'
    );
  }

  if (!lowerName.endsWith('.xlsx')) {
    throw new Error(
      'Format file tidak didukung. Hanya file Excel (.xlsx) yang diterima — bukan Word, PDF, ataupun CSV.'
    );
  }

  if (file.size > MAX_EXCEL_FILE_BYTES) {
    throw new Error('Ukuran file Excel melebihi batas maksimal 10 MB.');
  }

  const isZip = await hasZipMagicBytes(file);
  if (!isZip) {
    throw new Error(
      'Isi file bukan workbook Excel (.xlsx) yang valid. Pastikan file benar-benar disimpan sebagai Excel (.xlsx), bukan CSV/PDF/Word yang diganti ekstensinya.'
    );
  }

  let rows: unknown[][];
  try {
    rows = (await readSheet(file)) as unknown[][];
  } catch {
    throw new Error(
      'Gagal membaca file Excel (.xlsx). Pastikan file tidak rusak atau terproteksi kata sandi.'
    );
  }

  if (!Array.isArray(rows) || rows.length <= 1) {
    throw new Error(
      'Data pada file Excel kosong. Isi nomor WA di Kolom A dan nama (opsional) di Kolom B mulai baris ke-2.'
    );
  }

  const validItems: ParsedManualTargetItem[] = [];
  const invalidRows: BroadcastExcelInvalidRow[] = [];
  const seenWa = new Set<string>();
  let duplicateInFileCount = 0;
  let totalDataRows = 0;

  // Mulai indeks 1 (Baris 2 di Excel), karena indeks 0 (Baris 1) adalah Header
  for (let i = 1; i < rows.length; i++) {
    const row = Array.isArray(rows[i]) ? rows[i] : [];
    const rawWa = cellToCleanString(row[0]);
    const rawNama = cellToCleanString(row[1]);

    if (!rawWa && !rawNama) {
      continue;
    }

    totalDataRows += 1;
    const excelRowNumber = i + 1;

    if (!rawWa) {
      invalidRows.push({
        rowNumber: excelRowNumber,
        rawValue: rawNama || '(kosong)',
        reason: 'Kolom A (Nomor WA) kosong.',
      });
      continue;
    }

    const check = validateAndNormalizeWA(rawWa);
    if (!check.valid) {
      invalidRows.push({
        rowNumber: excelRowNumber,
        rawValue: rawWa,
        reason: check.error || 'Format nomor WA tidak valid.',
      });
      continue;
    }

    if (seenWa.has(check.normalized)) {
      duplicateInFileCount += 1;
      continue;
    }

    seenWa.add(check.normalized);
    validItems.push({
      noWa: check.normalized,
      nama: rawNama,
    });
  }

  return {
    validItems,
    invalidRows,
    duplicateInFileCount,
    totalDataRows,
  };
}
