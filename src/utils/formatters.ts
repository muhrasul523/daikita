import {
  APP_ADMIN_URL,
  APP_BAYAR_URL,
  APP_BRAND_NAME,
  APP_PROGRAM_FOCUS,
  APP_PUBLIC_URL,
  APP_TAGLINE,
  DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE,
  DEFAULT_WA_REMINDER_TEMPLATES,
} from '../config';
import {
  Donatur,
  JenisDonatur,
  LembagaConfig,
  MinatGrupWa,
  RekeningInfo,
  StatusAktif,
  StatusGrupWa,
  TransaksiDonasi,
} from '../types';

const BULAN_INDO = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export interface WaValidationResult {
  valid: boolean;
  normalized: string;
  isIndonesia: boolean;
  error: string;
}

/**
 * Validasi & normalisasi nomor WhatsApp (Indonesia & Internasional):
 * - Nomor Indonesia (awalan 08, 628, +628, 00628, 6208, atau 8... tanpa '+'):
 *   disimpan sebagai format "628..." dengan panjang 9 sampai 15 angka termasuk 628.
 * - Nomor Internasional (mis. +60..., +65..., +966..., +81..., 6012...):
 *   disimpan sebagai angka kode negara + nomor (7 sampai 15 angka, tanpa awalan 0).
 */
export function validateAndNormalizeWA(raw: string): WaValidationResult {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      isIndonesia: false,
      error: 'Nomor WhatsApp wajib diisi.',
    };
  }

  const hasExplicitPlus = trimmed.startsWith('+');
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) {
    return {
      valid: false,
      normalized: '',
      isIndonesia: false,
      error: 'Nomor WhatsApp hanya boleh berisi angka.',
    };
  }

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  if (digits.startsWith('6208')) {
    digits = '628' + digits.slice(4);
  } else if (!hasExplicitPlus && digits.startsWith('08')) {
    digits = '62' + digits.slice(1);
  } else if (!hasExplicitPlus && digits.startsWith('8')) {
    digits = '62' + digits;
  }

  if (digits.startsWith('628')) {
    if (digits.length < 9 || digits.length > 15) {
      return {
        valid: false,
        normalized: digits,
        isIndonesia: true,
        error: `Nomor WA Indonesia (628...) harus 9–15 angka termasuk 628 (saat ini ${digits.length} angka).`,
      };
    }
    return {
      valid: true,
      normalized: digits,
      isIndonesia: true,
      error: '',
    };
  }

  if (digits.startsWith('62') && !digits.startsWith('628')) {
    return {
      valid: false,
      normalized: digits,
      isIndonesia: true,
      error: 'Nomor WA Indonesia harus berformat 628... (contoh: 08123456789 → 628123456789).',
    };
  }

  if (digits.startsWith('0')) {
    return {
      valid: false,
      normalized: digits,
      isIndonesia: false,
      error: 'Untuk nomor luar Indonesia, awali dengan kode negara (contoh: +60..., +65..., +966...).',
    };
  }

  if (digits.length < 7 || digits.length > 15) {
    return {
      valid: false,
      normalized: digits,
      isIndonesia: false,
      error: `Nomor WA internasional harus 7–15 angka termasuk kode negara (saat ini ${digits.length} angka).`,
    };
  }

  return {
    valid: true,
    normalized: digits,
    isIndonesia: false,
    error: '',
  };
}

export function normalizeWA(raw: string): string {
  const res = validateAndNormalizeWA(raw);
  return res.valid ? res.normalized : '';
}

export function formatWADisplay(wa: string): string {
  const clean = normalizeWA(wa) || String(wa || '').replace(/\D/g, '');
  if (!clean) return '-';
  if (clean.startsWith('62') && clean.length >= 9) {
    return `+${clean.slice(0, 2)} ${clean.slice(2, 5)}-${clean.slice(5, 9)}${clean.length > 9 ? '-' + clean.slice(9) : ''}`;
  }
  return `+${clean}`;
}

export function normalizeRoleLabel(role: string): 'Super Admin' | 'Admin' | 'Publik' {
  const clean = String(role || '').trim().toLowerCase();
  if (clean === 'super admin' || clean === 'superadmin') return 'Super Admin';
  if (clean === 'publik' || clean === 'public') return 'Publik';
  return 'Admin';
}

export function normalizeMinatGrup(raw?: string): MinatGrupWa {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'tidak' || clean === 'no' || clean === 'false' || clean === '0') {
    return 'Tidak';
  }
  return 'Ya';
}

export function normalizeStatusGrup(raw?: string): StatusGrupWa {
  const clean = String(raw || '').trim().toLowerCase();
  if (
    clean === 'sudah bergabung' ||
    clean === 'sudah' ||
    clean === 'joined' ||
    clean === 'ya' ||
    clean === 'true'
  ) {
    return 'Sudah Bergabung';
  }
  return 'Belum Bergabung';
}

export function normalizeStatusAktif(raw?: string): StatusAktif {
  const clean = String(raw || '').trim().toLowerCase();
  if (
    clean === 'non aktif' ||
    clean === 'non-aktif' ||
    clean === 'nonaktif' ||
    clean === 'tidak aktif' ||
    clean === 'cuti' ||
    clean === 'inactive'
  ) {
    return 'Non Aktif';
  }
  return 'Aktif';
}

export function normalizeJenisDonatur(raw?: string, idDonatur?: string): JenisDonatur {
  const clean = String(raw || '').trim().toLowerCase();
  const cleanId = String(idDonatur || '').trim().toUpperCase();
  if (clean === 'umum' || clean === 'insidental' || clean === 'non-rutin' || cleanId === 'UMUM' || cleanId.startsWith('DU-')) {
    return 'Umum';
  }
  return 'Rutin';
}

export function extractDriveFileId(url: string): string {
  const raw = String(url || '').trim();
  if (!raw) return '';
  const pathMatch = raw.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (pathMatch) return pathMatch[1];
  const queryMatch = raw.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (queryMatch) return queryMatch[1];
  const lhMatch = raw.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
  if (lhMatch) return lhMatch[1];
  return '';
}

export function normalizeDriveImageUrl(url: string): string {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=\s]+$/i.test(raw)) {
    return raw;
  }
  const fileId = extractDriveFileId(raw);
  if (fileId) {
    return `https://lh3.googleusercontent.com/d/${fileId}`;
  }
  return sanitizeExternalUrl(raw);
}

export function getDriveThumbnailFallback(url: string): string {
  const raw = String(url || '').trim();
  if (!raw) return '';
  const fileId = extractDriveFileId(raw);
  if (fileId) {
    return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`;
  }
  return sanitizeExternalUrl(raw);
}

/**
 * Validasi awal input login (menolak null byte, karakter kontrol, kutip, komentar,
 * dan pola manipulasi logika sambil tetap mengizinkan kode akses singkat Super Admin
 * maupun nomor WhatsApp standar).
 */
export function hasSuspiciousAuthInput(raw: string): boolean {
  const str = String(raw || '').trim();
  if (!str || str.length > 64) return true;
  if (/[\x00-\x1F\x7F]/.test(str)) return true;
  if (/['"`=;<>{}\[\]\\|]/.test(str)) return true;
  if (/(--|\/\*|\*\/|\/\/|#)/.test(str)) return true;
  if (/\b(or|and|union|select|insert|update|delete|drop|script)\b/i.test(str) && /\s/.test(str)) {
    return true;
  }
  return false;
}

export function formatRupiah(amount: number): string {
  const num = Number.isFinite(amount) ? Math.round(amount) : 0;
  return 'Rp ' + num.toLocaleString('id-ID');
}

export function formatRupiahInput(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

export function parseRupiahInput(raw: string): number {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

export function getCurrentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function extractIsoDateFromDateStr(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  return '';
}

export function extractYearMonthFromDateStr(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}`;
  }
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
  }
  return '';
}

export function formatTanggalIndo(isoDate?: string): string {
  const iso = extractIsoDateFromDateStr(isoDate);
  if (!iso) return isoDate || '-';
  const [y, m, d] = iso.split('-');
  const monthName = BULAN_INDO[Number(m) - 1] || m;
  return `${Number(d)} ${monthName.slice(0, 3)} ${y}`;
}

export function getAdjacentYearMonth(ym: string, offsetMonths: number): string {
  const match = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  const baseYear = match ? Number(match[1]) : new Date().getFullYear();
  const baseMonthIdx = match ? Number(match[2]) - 1 : new Date().getMonth();
  const d = new Date(baseYear, baseMonthIdx + offsetMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function buildMonthSequence(startYm: string, count: number): string[] {
  const safeCount = Math.max(1, Math.min(24, Math.floor(count)));
  return Array.from({ length: safeCount }, (_, i) => getAdjacentYearMonth(startYm, i));
}

export function formatBulanLabel(ym: string): string {
  const match = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return ym || '-';
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const monthName = BULAN_INDO[monthIdx] || match[2];
  return `${monthName} ${year}`;
}

export function formatBulanShortLabel(ym: string): string {
  const match = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return ym || '-';
  const monthIdx = Number(match[2]) - 1;
  const monthName = BULAN_INDO[monthIdx] || match[2];
  return `${monthName.slice(0, 3)} ${match[1].slice(-2)}`;
}

export function sanitizeDonorNameForFile(name: string): string {
  const cleaned = String(name || 'Donatur')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 40);
  return cleaned || 'Donatur';
}

export function previewAutoRenameFile(params: {
  tanggalTransfer?: string;
  bulanTagihan: string;
  bulanList?: string[];
  namaDonatur: string;
  nominalTransfer: number;
  extension: string;
}): string {
  const datePart = extractIsoDateFromDateStr(params.tanggalTransfer) || getTodayIsoDate();
  const list = Array.isArray(params.bulanList) ? params.bulanList.filter(Boolean) : [];
  const bulan =
    list.length > 1
      ? `${list[0]}-sd-${list[list.length - 1]}`
      : list[0] || params.bulanTagihan || getCurrentYearMonth();
  const nama = sanitizeDonorNameForFile(params.namaDonatur || 'Nama-Donatur');
  const nominal = Math.round(params.nominalTransfer || 0);
  const ext = params.extension || 'jpg';
  return `${datePart}_${bulan}_${nama}_${nominal}.${ext}`;
}

export function formatRekeningLines(rekening: RekeningInfo[]): string {
  if (!rekening || rekening.length === 0) {
    return 'BSI (Bank Syariah Indonesia): *7777767407* a.n. LAJNAH DAI';
  }
  return rekening
    .map((r) => `${r.bank}: *${r.nomor}* a.n. ${r.atasNama}`)
    .join('\n');
}

export function normalizeJenisKelamin(raw?: string): 'Laki-laki' | 'Perempuan' | '' {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'laki-laki' || clean === 'l' || clean === 'pria' || clean === 'ikhwan') {
    return 'Laki-laki';
  }
  if (clean === 'perempuan' || clean === 'p' || clean === 'wanita' || clean === 'akhwat') {
    return 'Perempuan';
  }
  return '';
}

export function getSapaanByGender(raw?: string): string {
  const jk = normalizeJenisKelamin(raw);
  if (jk === 'Laki-laki') return 'Bapak';
  if (jk === 'Perempuan') return 'Ibu';
  return 'Bapak/Ibu';
}

/**
 * Render teks antarmuka aplikasi / judul tab browser dengan placeholder {brand}, {program}, {lembaga}, {tagline}, {halaman}, dll.
 */
export function renderAppTextTemplate(
  templateStr: string | undefined,
  config: Partial<LembagaConfig>,
  extraVars?: Record<string, string>
): string {
  const brand = (config.appBrandName || config.namaLembaga || APP_BRAND_NAME).trim();
  const lembaga = (config.namaLembaga || brand).trim();
  const program = (config.appProgramFocus || APP_PROGRAM_FOCUS).trim();
  const tagline = (config.tagline || APP_TAGLINE).trim();

  const vars: Record<string, string> = {
    '{brand}': brand,
    '{lembaga}': lembaga,
    '{program}': program,
    '{tagline}': tagline,
    '{link_daftar}': APP_PUBLIC_URL,
    '{link_konfirmasi}': APP_BAYAR_URL,
    '{link_admin}': APP_ADMIN_URL,
    ...(extraVars || {}),
  };

  let out = String(templateStr || '');
  Object.keys(vars).forEach((token) => {
    out = out.split(token).join(vars[token]);
  });
  return out.replace(/\s{2,}/g, ' ').trim();
}

/**
 * Render template pesan WA / Email dengan seluruh variabel donatur & konfigurasi
 */
export function renderMessageTemplate(
  templateStr: string,
  donatur: Partial<Donatur>,
  config: LembagaConfig,
  options?: { bulanTagihan?: string; includeGroupLink?: boolean; extraVars?: Record<string, string> }
): string {
  const jk = normalizeJenisKelamin(donatur.jenisKelamin);
  const sapaan = getSapaanByGender(jk);
  const wilayahParts = [donatur.domisili, donatur.provinsi].filter(Boolean);
  const domisiliLabel = wilayahParts.length > 0 ? wilayahParts.join(', ') : '-';
  const portalUrl =
    APP_BAYAR_URL ||
    APP_PUBLIC_URL ||
    (typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '');

  const bulanYm = options?.bulanTagihan || getCurrentYearMonth();
  const bulanLabel = formatBulanLabel(bulanYm);
  const groupLink = (config.waGroupLink || '').trim();
  const groupName = (config.waGroupName || 'Donatur Tetap DAIKITA — Dakwah Pelosok').trim();
  const shouldIncludeGroup =
    options?.includeGroupLink !== undefined
      ? options.includeGroupLink
      : config.showWaGroupPublic !== false && normalizeMinatGrup(donatur.minatGrupWa) === 'Ya';

  const linkGrupSection =
    shouldIncludeGroup && groupLink
      ? `\nGabung *Grup WA ${groupName}*:\n${groupLink}\n`
      : '';

  const qrisNote =
    config.showQris && config.qrisUrl
      ? 'QRIS resmi juga tersedia di web konfirmasi.'
      : '';

  const brand = (config.appBrandName || config.namaLembaga || APP_BRAND_NAME).trim();
  const lembaga = sanitizeLegacyBrandText(config.namaLembaga || brand);
  const program = (config.appProgramFocus || APP_PROGRAM_FOCUS).trim();
  const tagline = (config.tagline || APP_TAGLINE).trim();

  const vars: Record<string, string> = {
    '{nama}': donatur.namaLengkap || 'Sahabat Kebaikan',
    '{sapaan}': sapaan,
    '{jenis_kelamin}': jk || '-',
    '{id_donatur}': donatur.idDonatur || '-',
    '{no_wa}': donatur.noWa || '-',
    '{email}': donatur.email || '-',
    '{domisili}': domisiliLabel,
    '{nominal}': formatRupiah(donatur.nominalKomitmen || 0),
    '{tgl_pengingat}': String(donatur.tglJatuhTempo || config.defaultTglPengingat || 5),
    '{minat_grup}': normalizeMinatGrup(donatur.minatGrupWa),
    '{perantara}': donatur.namaPerantara || '-',
    '{brand}': brand,
    '{program}': program,
    '{tagline}': tagline,
    '{lembaga}': lembaga,
    '{rekening}': formatRekeningLines(config.infoRekening),
    '{link_daftar}': APP_PUBLIC_URL,
    '{link_konfirmasi}': portalUrl,
    '{link_admin}': APP_ADMIN_URL,
    '{bulan}': bulanLabel,
    '{link_grup}': groupLink || '-',
    '{nama_grup}': groupName,
    '{link_grup_section}': linkGrupSection,
    '{qris_note}': qrisNote,
    ...(options?.extraVars || {}),
  };

  let out = String(templateStr || '');
  Object.keys(vars).forEach((token) => {
    out = out.split(token).join(vars[token]);
  });

  // Rapikan baris kosong berlebih (> 2 baris kosong berturut-turut)
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

export function buildWaMeUrl(noWa: string, messageText: string): string {
  const wa = normalizeWA(noWa) || String(noWa || '').replace(/\D/g, '');
  return `https://wa.me/${wa}?text=${encodeURIComponent(messageText)}`;
}

/**
 * Membangun Smart Link wa.me untuk pengingat donasi tetap Dakwah Pelosok
 * Menggunakan template pengingat dari Pengaturan (tanpa rincian data daftar)
 */
export function buildReminderWaLink(
  donatur: Donatur,
  bulanTagihan: string,
  config: LembagaConfig,
  templateIndex = 0
): string {
  const templates =
    config.waReminderTemplates && config.waReminderTemplates.length > 0
      ? config.waReminderTemplates
      : DEFAULT_WA_REMINDER_TEMPLATES;
  const tpl = templates[Math.abs(templateIndex) % templates.length];
  const message = renderMessageTemplate(tpl, donatur, config, {
    bulanTagihan,
    includeGroupLink: false,
  });
  return buildWaMeUrl(donatur.noWa, message);
}

/**
 * Membangun teks undangan Grup WhatsApp Donatur
 */
export function buildGroupInviteMessage(donatur: Donatur, config: LembagaConfig): string {
  const sapaan = getSapaanByGender(donatur.jenisKelamin);
  const displayName = (donatur.namaLengkap || '').trim() || 'Sahabat Kebaikan';
  const groupName = sanitizeLegacyBrandText(config.waGroupName || 'Donatur Tetap DAIKITA — Dakwah Pelosok');
  const groupLink = config.waGroupLink || '(Link grup belum diatur di Pengaturan)';
  return [
    `Assalamu'alaikum Warahmatullahi Wabarakatuh ${sapaan} *${displayName}*.`,
    ``,
    `Terima kasih atas partisipasi ${sapaan} sebagai Donatur Tetap *Dakwah Pelosok* di *${sanitizeLegacyBrandText(config.namaLembaga)}*.`,
    `Silakan bergabung ke *Grup WhatsApp ${groupName}* untuk mendapatkan info penyaluran donasi & kabar dakwah pelosok melalui tautan berikut:`,
    groupLink,
    ``,
    `_Syukran wa jazakumullahu khairan._`,
    `_Semoga Allah membalas dengan keberkahan rezeki dan pahala jariyah yang terus mengalir._`,
    `_Aamiin._`,
  ].join('\n');
}

/**
 * Membangun Smart Link wa.me untuk kuitansi / ucapan terima kasih setelah validasi
 */
export function buildReceiptWaLink(
  trx: TransaksiDonasi,
  config: LembagaConfig
): string {
  const wa = normalizeWA(trx.noWa) || String(trx.noWa || '').replace(/\D/g, '');
  const bulanLabel = formatBulanLabel(trx.bulanTagihan);
  const isInsidentil = normalizeJenisDonatur(trx.jenisDonatur, trx.idDonatur) === 'Umum';
  const donasiKomitmen = isInsidentil
    ? 0
    : trx.nominalKomitmen > 0
    ? trx.nominalKomitmen
    : trx.nominalTransfer;
  const donasiUmum = isInsidentil ? 0 : Math.max(0, trx.donasiLainnya || 0);

  const lines = [
    `Assalamu'alaikum Warahmatullahi Wabarakatuh,`,
    ``,
    `Alhamdulillah, terima kasih Bapak/Ibu *${trx.namaDonatur}*.`,
    `Penyaluran donasi Dakwah Pelosok Anda telah kami terima dan *TERVERIFIKASI VALID* oleh *${config.namaLembaga}*.`,
    ``,
    `*RINGKASAN KUITANSI DONASI*`,
    `• No. Transaksi: ${trx.idTransaksi}`,
    trx.tanggalTransfer ? `• Tanggal Transfer: ${formatTanggalIndo(trx.tanggalTransfer)}` : '',
    `• Periode Donasi: ${bulanLabel}`,
    isInsidentil
      ? `• Kategori: Donatur Insidentil`
      : `• Donasi Tetap (Komitmen): *${formatRupiah(donasiKomitmen)}*`,
    !isInsidentil && donasiUmum > 0 ? `• Donasi Umum (Tambahan): *${formatRupiah(donasiUmum)}*` : '',
    `• Total Diterima: *${formatRupiah(trx.nominalTransfer)}*`,
    trx.keterangan ? `• Keterangan: ${trx.keterangan}` : '',
    `• Status Verifikasi: Valid / Diterima`,
    ``,
    `_Syukran wa jazakumullahu khairan._`,
    `_Semoga Allah membalas dengan keberkahan rezeki dan pahala jariyah yang terus mengalir._`,
    `_Aamiin._`,
    ``,
    `Wassalamu'alaikum Warahmatullahi Wabarakatuh.`,
  ].filter((line, idx, arr) => {
    if (line === '' && arr[idx - 1] === '') return false;
    return line !== '' || arr[idx - 1] !== undefined;
  });

  const message = lines.join('\n');

  return `https://wa.me/${wa}?text=${encodeURIComponent(message)}`;
}

export function buildReferralUrl(kodePanitia: string): string {
  if (typeof window === 'undefined') return `?ref=${encodeURIComponent(kodePanitia)}`;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('ref', kodePanitia);
  return url.toString();
}

export function sanitizeExternalUrl(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return '';
}

/**
 * Menghapus istilah merek lama dan menyeragamkan penulisan menjadi "DAIKITA — Dakwah Pelosok"
 */
export function sanitizeLegacyBrandText(raw?: string): string {
  const text = String(raw || '');
  if (!text) return '';
  return text
    .replace(/kafalah\s+da['’]?i/gi, 'Dakwah Pelosok')
    .replace(/penyaluran\s+kafalah/gi, 'penyaluran donasi')
    .replace(/\bkafalah\b/gi, 'Dakwah Pelosok')
    .replace(/\s*[-–—|•]?\s*wahdah\s+islamiyah\b/gi, '')
    .replace(/\bwahdah\s+islamiyah\b/gi, 'DAIKITA')
    .replace(/\s*[-–—|•]?\s*\bwahdah\b/gi, '')
    .replace(/DAIKITA\s*[-–—]\s*Dakwah\s+Pelosok/gi, APP_BRAND_NAME)
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

export interface ManualConfirmWaParams {
  nama: string;
  idDonatur?: string;
  noWa?: string;
  bulanLabel?: string;
  tanggalTransfer?: string;
  nominal?: number;
  keterangan?: string;
  linkBukti?: string;
}

/**
 * Merender template pesan Konfirmasi Manual Penyaluran Donasi via WhatsApp ke Admin
 */
export function renderManualConfirmWaMessage(
  templateStr: string | undefined,
  params: ManualConfirmWaParams,
  config: LembagaConfig
): string {
  const baseTemplate =
    (templateStr || '').trim() ||
    (config.waManualConfirmTemplate || '').trim() ||
    DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE;

  const brand = (config.appBrandName || config.namaLembaga || APP_BRAND_NAME).trim();
  const program = (config.appProgramFocus || APP_PROGRAM_FOCUS).trim();
  const vars: Record<string, string> = {
    '{nama}': params.nama || 'Donatur',
    '{id_donatur}': params.idDonatur || '-',
    '{no_wa}': params.noWa ? formatWADisplay(params.noWa) : '-',
    '{bulan}': params.bulanLabel || formatBulanLabel(getCurrentYearMonth()),
    '{tanggal_transfer}': params.tanggalTransfer ? formatTanggalIndo(params.tanggalTransfer) : formatTanggalIndo(getTodayIsoDate()),
    '{nominal}': params.nominal && params.nominal > 0 ? formatRupiah(params.nominal) : 'Rp -',
    '{keterangan}': (params.keterangan || '').trim() || '-',
    '{link_bukti}': (params.linkBukti || '').trim() || 'Akan dilampirkan langsung di chat WA ini',
    '{brand}': brand,
    '{program}': program,
    '{lembaga}': sanitizeLegacyBrandText(config.namaLembaga || brand),
  };

  let out = baseTemplate;
  Object.keys(vars).forEach((token) => {
    out = out.split(token).join(vars[token]);
  });

  return out.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Membangun tautan wa.me ke Call Center Admin untuk konfirmasi manual pembayaran
 */
export function buildManualConfirmWaUrl(
  params: ManualConfirmWaParams,
  config: LembagaConfig
): string {
  const adminWa = normalizeWA(config.callCenterWa || '');
  if (!adminWa) return '';
  const msg = renderManualConfirmWaMessage(config.waManualConfirmTemplate, params, config);
  return buildWaMeUrl(adminWa, msg);
}

/**
 * Mengekstrak daftar nomor WA unik (format 628... / internasional) dari teks bebas,
 * CSV, atau hasil ekspor menu "Scrab Nomor" ReChat.
 */
export function extractPhoneNumbersFromText(rawText: string): string[] {
  const text = String(rawText || '');
  if (!text.trim()) return [];
  const matches = text.match(/(?:\+|00)?\d[\d\s\-().]{6,20}\d/g) || [];
  const seen = new Set<string>();
  const results: string[] = [];

  matches.forEach((rawCandidate) => {
    const clean = normalizeWA(rawCandidate);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      results.push(clean);
    }
  });

  return results;
}

const PERSON_NAME_TITLES: Record<string, string> = {
  's.pd': 'S.Pd',
  's.pd.i': 'S.Pd.I',
  'm.pd': 'M.Pd',
  'm.pd.i': 'M.Pd.I',
  's.ag': 'S.Ag',
  'm.ag': 'M.Ag',
  's.h': 'S.H',
  'm.h': 'M.H',
  's.h.i': 'S.H.I',
  'm.h.i': 'M.H.I',
  's.e': 'S.E',
  'm.e': 'M.E',
  's.e.i': 'S.E.I',
  's.t': 'S.T',
  'm.t': 'M.T',
  's.si': 'S.Si',
  'm.si': 'M.Si',
  's.sos': 'S.Sos',
  'm.sos': 'M.Sos',
  's.kom': 'S.Kom',
  'm.kom': 'M.Kom',
  's.farm': 'S.Farm',
  's.kep': 'S.Kep',
  's.ked': 'S.Ked',
  's.gz': 'S.Gz',
  's.psi': 'S.Psi',
  's.ip': 'S.IP',
  's.pt': 'S.Pt',
  's.pi': 'S.Pi',
  's.p': 'S.P',
  's.hut': 'S.Hut',
  's.ak': 'S.Ak',
  's.km': 'S.KM',
  skm: 'SKM',
  's.tr.keb': 'S.Tr.Keb',
  's.tr.kep': 'S.Tr.Kep',
  'a.md': 'A.Md',
  'a.md.keb': 'A.Md.Keb',
  'a.md.kep': 'A.Md.Kep',
  'a.md.ak': 'A.Md.Ak',
  'a.md.farm': 'A.Md.Farm',
  'a.md.gz': 'A.Md.Gz',
  'a.ma': 'A.Ma',
  'a.ma.pd': 'A.Ma.Pd',
  'm.m': 'M.M',
  'm.a': 'M.A',
  'm.b.a': 'M.B.A',
  'm.kes': 'M.Kes',
  'm.sc': 'M.Sc',
  'm.hum': 'M.Hum',
  'm.kn': 'M.Kn',
  'm.fil.i': 'M.Fil.I',
  'ph.d': 'Ph.D',
  dr: 'Dr',
  drs: 'Drs',
  dra: 'Dra',
  drg: 'drg',
  prof: 'Prof',
  ir: 'Ir',
  lc: 'Lc',
  apt: 'Apt',
  ns: 'Ns',
  bdn: 'Bdn',
  h: 'H',
  hj: 'Hj',
  'sp.a': 'Sp.A',
  'sp.pd': 'Sp.PD',
  'sp.og': 'Sp.OG',
  'sp.b': 'Sp.B',
};

function capitalizeNameSegment(seg: string): string {
  if (!seg) return '';
  const match = seg.match(/^([^A-Za-z]*)([A-Za-z])(.*)$/);
  if (!match) return seg;
  return match[1] + match[2].toUpperCase() + match[3].toLowerCase();
}

/**
 * Merapikan huruf kapital nama lengkap dengan aturan apostrof yang benar:
 * huruf setelah tanda petik tunggal di tengah kata tetap huruf kecil
 * (contoh: "Amar Ma'Ruf" -> "Amar Ma'ruf", "Mu'Adz" -> "Mu'adz").
 */
export function formatProperPersonName(raw?: string): string {
  let s = String(raw || '');
  s = s.replace(/\\u2019|\\U2019|\\u2018|\\U2018/g, "'");
  s = s.replace(/[’‘`´]/g, "'");
  s = s.replace(/\\\//g, '/');
  s = s.replace(/\s+/g, ' ').trim();
  if (!s || /\?{2,}/.test(s) || !/[A-Za-z]/.test(s)) return '';

  return s
    .split(' ')
    .map((tok, idx) => {
      const m = tok.match(/^([([]*)(.*?)([.,;:)\]]*)$/);
      const lead = m ? m[1] : '';
      const core = m ? m[2] : tok;
      const trail = m ? m[3] : '';
      if (!core) return tok;

      const lower = core.toLowerCase();
      const hasDot = core.includes('.') || trail.includes('.');
      if (
        PERSON_NAME_TITLES[lower] &&
        (hasDot || idx > 0 || ['dr', 'drs', 'dra', 'drg', 'prof', 'ir', 'h', 'hj'].includes(lower))
      ) {
        return lead + PERSON_NAME_TITLES[lower] + trail;
      }

      if (core.includes('.') && !core.includes("'")) {
        return lead + core.split('.').map(capitalizeNameSegment).join('.') + trail;
      }
      if (core.includes('-')) {
        return lead + core.split('-').map(capitalizeNameSegment).join('-') + trail;
      }
      return lead + capitalizeNameSegment(core) + trail;
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Membersihkan input nomor WA secara langsung (live) menjadi format angka bersih
 * tanpa spasi, tanda tambah (+), maupun garis datar (-).
 * Awalan 08 / 6208 / 00628 / +628 otomatis diubah menjadi 628xxxx.
 */
export function formatWaLiveClean(raw: string): string {
  let digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('6208')) {
    digits = '628' + digits.slice(4);
  } else if (digits.startsWith('08')) {
    digits = '62' + digits.slice(1);
  }
  return digits.slice(0, 15);
}

export interface ParsedManualTargetItem {
  noWa: string;
  nama: string;
}

/**
 * Mem-parse daftar target broadcast manual (1 atau banyak baris) dengan nomor WA
 * otomatis diformat bersih ke 628xxxx serta nama opsional untuk placeholder {nama}.
 * Mendukung format:
 * - "0812-3456-7890"
 * - "+62 812 3456 7890, Ahmad Fauzi"
 * - "Ahmad Fauzi - 0812 3456 7890"
 * - "081234567890\tSiti Aminah"
 * - "081234567890, 081345678901, +62 852-1111-2222"
 */
export function parseBulkManualTargets(rawText: string): {
  validItems: ParsedManualTargetItem[];
  invalidLines: string[];
} {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '').trim())
    .filter(Boolean);

  const validItems: ParsedManualTargetItem[] = [];
  const invalidLines: string[] = [];
  const seen = new Set<string>();
  const phoneRegex = /(?:\+|00)?\d[\d\s\-().]{6,22}\d/g;

  lines.forEach((line) => {
    const matches = line.match(phoneRegex) || [];
    const validMatches: { raw: string; normalized: string }[] = [];

    matches.forEach((candidate) => {
      const check = validateAndNormalizeWA(candidate);
      if (check.valid) {
        validMatches.push({ raw: candidate, normalized: check.normalized });
      }
    });

    if (validMatches.length === 0) {
      invalidLines.push(line);
      return;
    }

    if (validMatches.length > 1) {
      validMatches.forEach((m) => {
        if (!seen.has(m.normalized)) {
          seen.add(m.normalized);
          validItems.push({ noWa: m.normalized, nama: '' });
        }
      });
      return;
    }

    const only = validMatches[0];
    const remainder = line
      .replace(only.raw, ' ')
      .replace(/^[\s,;:|/\-–—]+|[\s,;:|/\-–—]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!seen.has(only.normalized)) {
      seen.add(only.normalized);
      validItems.push({ noWa: only.normalized, nama: remainder });
    }
  });

  return { validItems, invalidLines };
}


