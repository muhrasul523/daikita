/**
 * Utilitas ekspor CSV yang aman untuk Excel / Google Sheets:
 * - Menyertakan UTF-8 BOM agar karakter Bahasa Indonesia tampil sempurna di Excel.
 * - Menetralkan potensi CSV Formula Injection (=, +, -, @, tab, CR).
 * - Mengunduh langsung via Blob URL tanpa window.open.
 */

export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let text = String(value);

  // Netralkan potensi formula injection pada spreadsheet
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  // RFC-4180 escaping
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCsvContent(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','));
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}

export function buildCsvDateSlug(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): void {
  const safeName = filename.toLowerCase().endsWith('.csv') ? filename : `${filename}.csv`;
  const csvContent = buildCsvContent(headers, rows);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = objectUrl;
  link.setAttribute('download', safeName);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1500);
}
