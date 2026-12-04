import { DEFAULT_REPORT_TEMPLATES } from '../config';
import { ReportTemplatesMap, ReportTypeKey } from '../types';

export interface ReportTypeMeta {
  key: ReportTypeKey;
  label: string;
  shortLabel: string;
  description: string;
  defaultTitle: string;
  hasChart: boolean;
}

export const REPORT_TYPE_LIST: ReportTypeMeta[] = [
  {
    key: 'ringkasan_utama',
    label: 'Ringkasan Utama & Akumulasi',
    shortLabel: 'Ringkasan Utama',
    description:
      'Capaian hari ini, rekap bulan aktif, kepatuhan donatur tetap, dan akumulasi seluruh periode.',
    defaultTitle: 'Laporan Ringkasan Utama DAIKITA',
    hasChart: true,
  },
  {
    key: 'dana_masuk',
    label: 'Rekap Dana Masuk Valid',
    shortLabel: 'Dana Masuk Valid',
    description:
      'Dana terverifikasi valid berdasarkan tanggal konfirmasi (harian, pekanan, atau bulanan).',
    defaultTitle: 'Rekap Dana Masuk Valid DAIKITA',
    hasChart: true,
  },
  {
    key: 'pertambahan_donatur',
    label: 'Pertambahan Donatur Tetap',
    shortLabel: 'Pertambahan Donatur',
    description:
      'Pendaftaran donatur tetap baru harian, pekanan, atau bulanan beserta akumulasi total.',
    defaultTitle: 'Rekap Pertambahan Donatur Tetap',
    hasChart: true,
  },
  {
    key: 'komitmen_nominal',
    label: 'Komitmen Nominal Donatur',
    shortLabel: 'Komitmen Nominal',
    description: 'Distribusi nominal komitmen bulanan donatur aktif maupun seluruh donatur.',
    defaultTitle: 'Rekap Komitmen Nominal Donatur',
    hasChart: true,
  },
  {
    key: 'sebaran_wilayah',
    label: 'Sebaran Wilayah Donatur',
    shortLabel: 'Sebaran Wilayah',
    description: 'Peringkat sebaran domisili donatur berdasarkan Pulau, Provinsi, atau Kab/Kota.',
    defaultTitle: 'Rekap Sebaran Wilayah Donatur',
    hasChart: true,
  },
];

export const REPORT_TYPE_MAP: Record<ReportTypeKey, ReportTypeMeta> = REPORT_TYPE_LIST.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<ReportTypeKey, ReportTypeMeta>
);

export interface ReportPlaceholderInfo {
  token: string;
  label: string;
}

export const REPORT_PLACEHOLDERS: ReportPlaceholderInfo[] = [
  { token: '{lembaga}', label: 'Nama Lembaga' },
  { token: '{judul}', label: 'Judul Rekap' },
  { token: '{periode}', label: 'Periode / Filter Aktif' },
  { token: '{tanggal_hari_ini}', label: 'Tanggal Hari Ini' },
  { token: '{waktu_cetak}', label: 'Waktu Cetak / Kirim' },
  { token: '{dana_valid_hari_ini}', label: 'Dana Valid Hari Ini' },
  { token: '{trx_hari_ini}', label: 'Jumlah Trx Hari Ini' },
  { token: '{donatur_baru_hari_ini}', label: 'Donatur Baru Hari Ini' },
  { token: '{total_valid_bulan}', label: 'Dana Valid Bulan Ini' },
  { token: '{valid_tetap_bulan}', label: 'Dana Tetap Bulan Ini' },
  { token: '{valid_tambahan_bulan}', label: 'Dana Tambahan Bulan Ini' },
  { token: '{jumlah_trx_bulan}', label: 'Jumlah Trx Bulan Ini' },
  { token: '{pending_bulan}', label: 'Pending Verifikasi Bulan Ini' },
  { token: '{donatur_aktif}', label: 'Donatur Tetap Aktif' },
  { token: '{total_donatur}', label: 'Total Donatur Terdaftar' },
  { token: '{donatur_baru_bulan}', label: 'Donatur Baru Bulan Ini' },
  { token: '{potensi_bulanan}', label: 'Potensi Komitmen Bulanan' },
  { token: '{kepatuhan_pct}', label: 'Persentase Kepatuhan' },
  { token: '{orang_berdonasi_bulan}', label: 'Donatur Sudah Bayar' },
  { token: '{total_valid_semua}', label: 'Akumulasi Dana Valid Semua' },
  { token: '{jumlah_trx_semua}', label: 'Akumulasi Trx Valid Semua' },
  { token: '{sudah_grup_wa}', label: 'Sudah Gabung Grup WA' },
  { token: '{belum_grup_wa}', label: 'Belum Gabung Grup WA' },
  { token: '{rincian}', label: 'Rincian Data Rekap' },
  { token: '{link_admin}', label: 'Link Dashboard Admin' },
];

export interface ReportTemplateContext {
  lembaga: string;
  judul: string;
  periode: string;
  tanggalHariIni: string;
  waktuCetak: string;
  danaValidHariIni: string;
  trxHariIni: string;
  donaturBaruHariIni: string;
  totalValidBulan: string;
  validTetapBulan: string;
  validTambahanBulan: string;
  jumlahTrxBulan: string;
  pendingBulan: string;
  donaturAktif: string;
  totalDonatur: string;
  donaturBaruBulan: string;
  potensiBulanan: string;
  kepatuhanPct: string;
  orangBerdonasiBulan: string;
  totalValidSemua: string;
  jumlahTrxSemua: string;
  sudahGrupWa: string;
  belumGrupWa: string;
  rincian: string;
  linkAdmin?: string;
}

export function resolveReportTemplates(
  saved?: Partial<ReportTemplatesMap> | null
): ReportTemplatesMap {
  return {
    ringkasan_utama:
      String(saved?.ringkasan_utama || '').trim() || DEFAULT_REPORT_TEMPLATES.ringkasan_utama,
    dana_masuk: String(saved?.dana_masuk || '').trim() || DEFAULT_REPORT_TEMPLATES.dana_masuk,
    pertambahan_donatur:
      String(saved?.pertambahan_donatur || '').trim() ||
      DEFAULT_REPORT_TEMPLATES.pertambahan_donatur,
    komitmen_nominal:
      String(saved?.komitmen_nominal || '').trim() || DEFAULT_REPORT_TEMPLATES.komitmen_nominal,
    sebaran_wilayah:
      String(saved?.sebaran_wilayah || '').trim() || DEFAULT_REPORT_TEMPLATES.sebaran_wilayah,
  };
}

export function renderReportTemplate(
  templateStr: string | undefined,
  reportType: ReportTypeKey,
  ctx: ReportTemplateContext
): string {
  const base =
    String(templateStr || '').trim() || DEFAULT_REPORT_TEMPLATES[reportType] || '';
  const vars: Record<string, string> = {
    '{lembaga}': ctx.lembaga || 'DAIKITA — Dakwah Pelosok',
    '{judul}': ctx.judul || REPORT_TYPE_MAP[reportType].defaultTitle,
    '{periode}': ctx.periode || '-',
    '{tanggal_hari_ini}': ctx.tanggalHariIni || '-',
    '{waktu_cetak}': ctx.waktuCetak || '-',
    '{dana_valid_hari_ini}': ctx.danaValidHariIni || 'Rp 0',
    '{trx_hari_ini}': ctx.trxHariIni || '0',
    '{donatur_baru_hari_ini}': ctx.donaturBaruHariIni || '0',
    '{total_valid_bulan}': ctx.totalValidBulan || 'Rp 0',
    '{valid_tetap_bulan}': ctx.validTetapBulan || 'Rp 0',
    '{valid_tambahan_bulan}': ctx.validTambahanBulan || 'Rp 0',
    '{jumlah_trx_bulan}': ctx.jumlahTrxBulan || '0',
    '{pending_bulan}': ctx.pendingBulan || '0 trx',
    '{donatur_aktif}': ctx.donaturAktif || '0',
    '{total_donatur}': ctx.totalDonatur || '0',
    '{donatur_baru_bulan}': ctx.donaturBaruBulan || '0',
    '{potensi_bulanan}': ctx.potensiBulanan || 'Rp 0',
    '{kepatuhan_pct}': ctx.kepatuhanPct || '0%',
    '{orang_berdonasi_bulan}': ctx.orangBerdonasiBulan || '0',
    '{total_valid_semua}': ctx.totalValidSemua || 'Rp 0',
    '{jumlah_trx_semua}': ctx.jumlahTrxSemua || '0',
    '{sudah_grup_wa}': ctx.sudahGrupWa || '0',
    '{belum_grup_wa}': ctx.belumGrupWa || '0',
    '{rincian}': ctx.rincian || '-',
    '{link_admin}': ctx.linkAdmin || 'https://dakwahpelosok.web.id/#/admin',
  };

  let out = base;
  Object.keys(vars).forEach((token) => {
    out = out.split(token).join(vars[token]);
  });

  return out.replace(/\n{3,}/g, '\n\n').trim();
}

export const DAY_OF_WEEK_OPTIONS: Array<{ value: string; shortLabel: string; label: string }> = [
  { value: '1', shortLabel: 'Sen', label: 'Senin' },
  { value: '2', shortLabel: 'Sel', label: 'Selasa' },
  { value: '3', shortLabel: 'Rab', label: 'Rabu' },
  { value: '4', shortLabel: 'Kam', label: 'Kamis' },
  { value: '5', shortLabel: 'Jum', label: 'Jumat' },
  { value: '6', shortLabel: 'Sab', label: 'Sabtu' },
  { value: '0', shortLabel: 'Min', label: 'Ahad / Minggu' },
];
