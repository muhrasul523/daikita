import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Globe,
  Image as ImageIcon,
  Info,
  Loader2,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import {
  APP_ADMIN_URL,
  APP_BRAND_NAME,
  APP_PROGRAM_FOCUS,
  APP_TAGLINE,
  DEFAULT_ADMIN_LOGIN_SUBTITLE,
  DEFAULT_ADMIN_LOGIN_TITLE,
  DEFAULT_AUTO_REPORT_CONFIG,
  DEFAULT_BROWSER_TITLE_FORMAT,
  DEFAULT_CONFIG,
  DEFAULT_EMAIL_FOOTER_NOTE,
  DEFAULT_EMAIL_TEMPLATE_DAFTAR,
  DEFAULT_EMAIL_TEMPLATE_REMINDER,
  DEFAULT_PUBLIC_BAYAR_SUBTITLE,
  DEFAULT_PUBLIC_BAYAR_TITLE,
  DEFAULT_PUBLIC_DAFTAR_SUBTITLE,
  DEFAULT_PUBLIC_DAFTAR_TITLE,
  DEFAULT_REPORT_TEMPLATES,
  DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE,
  DEFAULT_WA_ADMIN_REGISTER_TEMPLATE,
  DEFAULT_WA_FOLLOWUP_TEMPLATES,
  DEFAULT_WA_INVITE_TEMPLATES,
  DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE,
  DEFAULT_WA_REMINDER_TEMPLATES,
  DEFAULT_WA_TEMPLATES,
} from '../config';
import {
  AutoReportScheduleConfig,
  EmailTemplateItem,
  LembagaConfig,
  ReportTargetOption,
  ReportTemplatesMap,
  ReportTypeKey,
  SaveAppTextsAndNotifPayload,
  UploadFlyerPayload,
  UploadFlyerResult,
} from '../types';
import {
  formatBulanLabel,
  getCurrentYearMonth,
  normalizeDriveImageUrl,
  renderAppTextTemplate,
  renderManualConfirmWaMessage,
  renderMessageTemplate,
} from '../utils/formatters';

interface TabTeksNotifikasiProps {
  config: LembagaConfig;
  isLoading: boolean;
  isSuperAdmin?: boolean;
  connectionStatus: 'connected' | 'local' | 'error';
  onSaveAppTextsAndNotif: (payload: SaveAppTextsAndNotifPayload) => Promise<boolean>;
  onSyncAutoReportTrigger: (enableAutoReport: boolean) => Promise<boolean>;
  onRunAutoReportNow: (
    overrideConfig?: Partial<AutoReportScheduleConfig>
  ) => Promise<{ ok: boolean; message: string }>;
  onUploadFlyer: (
    payload: UploadFlyerPayload
  ) => Promise<{ ok: boolean; message: string; result?: UploadFlyerResult }>;
  onRefresh: () => Promise<boolean>;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

type EditorSectionKey = 'aplikasi' | 'whatsapp' | 'email' | 'otomatis';

type WaTemplateGroupKey =
  | 'daftar'
  | 'followup'
  | 'reminder'
  | 'invite'
  | 'manual_confirm'
  | 'admin_register'
  | 'admin_payment';

interface PlaceholderGuideItem {
  token: string;
  label: string;
  example: string;
}

const PLACEHOLDER_GUIDE: {
  id: string;
  title: string;
  subtitle: string;
  items: PlaceholderGuideItem[];
}[] = [
  {
    id: 'app',
    title: 'Identitas Aplikasi & Browser',
    subtitle: 'Cocok untuk Judul Tab Browser, Halaman Publik, Login Admin, WA, dan Email',
    items: [
      { token: '{brand}', label: 'Nama Brand Aplikasi', example: 'DAIKITA — Dakwah Pelosok' },
      { token: '{program}', label: 'Nama Fokus Program', example: 'Dakwah Pelosok' },
      { token: '{lembaga}', label: 'Nama Lembaga Resmi', example: 'DAIKITA — Dakwah Pelosok' },
      { token: '{tagline}', label: 'Tagline / Slogan', example: 'Dukungan Amal Infak...' },
      { token: '{halaman}', label: 'Nama Halaman Aktif (khusus judul tab)', example: 'Daftar / Dashboard' },
    ],
  },
  {
    id: 'donatur',
    title: 'Personalisasi Data Donatur',
    subtitle: 'Otomatis berganti mengikuti profil masing-masing donatur',
    items: [
      { token: '{sapaan}', label: 'Sapaan otomatis gender', example: 'Bapak / Ibu / Bapak/Ibu' },
      { token: '{nama}', label: 'Nama lengkap donatur', example: 'Ahmad Fauzi' },
      { token: '{id_donatur}', label: 'ID Donatur unik', example: 'DK26110001' },
      { token: '{no_wa}', label: 'Nomor WhatsApp donatur', example: '6281234567890' },
      { token: '{email}', label: 'Alamat email donatur', example: 'ahmad@contoh.id' },
      { token: '{jenis_kelamin}', label: 'Jenis kelamin', example: 'Laki-laki / Perempuan' },
      { token: '{domisili}', label: 'Kota/Kabupaten & Provinsi', example: 'Makassar, Sulawesi Selatan' },
      { token: '{nominal}', label: 'Nominal komitmen / transfer', example: 'Rp 100.000' },
      { token: '{tgl_pengingat}', label: 'Tanggal pengingat bulanan', example: '5' },
      { token: '{minat_grup}', label: 'Minat gabung Grup WA', example: 'Ya / Tidak' },
    ],
  },
  {
    id: 'transaksi',
    title: 'Pembayaran, Rekening & Tautan',
    subtitle: 'Untuk konfirmasi donasi, pengingat bulanan, ajakan, dan notif grup admin',
    items: [
      { token: '{bulan}', label: 'Periode bulan donasi', example: 'Desember 2026' },
      { token: '{tanggal_transfer}', label: 'Tanggal transfer', example: '16 Des 2026' },
      { token: '{jenis_donatur}', label: 'Kategori donatur', example: 'Donatur Tetap / Umum' },
      { token: '{bank_tujuan}', label: 'Bank / QRIS tujuan', example: 'BSI (Bank Syariah Indonesia)' },
      { token: '{keterangan}', label: 'Catatan transaksi', example: 'Transfer via m-banking' },
      { token: '{link_bukti}', label: 'Tautan bukti transfer Drive', example: 'https://drive.google.com/...' },
      { token: '{rekening}', label: 'Daftar rekening resmi otomatis', example: 'BSI: *7777767407* a.n. LAJNAH DAI' },
      { token: '{qris_note}', label: 'Catatan QRIS (muncul jika QRIS aktif)', example: 'QRIS resmi tersedia di web...' },
      { token: '{link_daftar}', label: 'Link pendaftaran publik', example: 'https://dakwahpelosok.web.id/' },
      { token: '{link_konfirmasi}', label: 'Link konfirmasi pembayaran', example: 'https://dakwahpelosok.web.id/#/bayar' },
      { token: '{link_admin}', label: 'Link panel admin', example: 'https://dakwahpelosok.web.id/#/admin' },
      { token: '{nama_grup}', label: 'Nama Grup WA Donatur', example: 'Donatur Tetap DAIKITA' },
      { token: '{link_grup}', label: 'Link undangan Grup WA', example: 'https://chat.whatsapp.com/...' },
      { token: '{link_grup_section}', label: 'Blok ajakan grup (otomatis jika minat=Ya)', example: 'Gabung Grup WA ...' },
    ],
  },
  {
    id: 'rekap',
    title: 'Rekap & Notifikasi Otomatis Harian',
    subtitle: 'Khusus untuk template Laporan Rekap Dashboard & Jadwal Harian (mis. jam 21:00)',
    items: [
      { token: '{judul}', label: 'Judul laporan rekap', example: 'Laporan Ringkasan Utama DAIKITA' },
      { token: '{periode}', label: 'Periode / filter rekap', example: 'Desember 2026' },
      { token: '{waktu_cetak}', label: 'Waktu pengiriman WIB', example: '16 Des 2026 21:00 WIB' },
      { token: '{tanggal_hari_ini}', label: 'Tanggal hari ini', example: '16 Des 2026' },
      { token: '{dana_valid_hari_ini}', label: 'Dana valid masuk hari ini', example: 'Rp 2.450.000' },
      { token: '{trx_hari_ini}', label: 'Jumlah transaksi valid hari ini', example: '14' },
      { token: '{donatur_baru_hari_ini}', label: 'Donatur tetap baru hari ini', example: '6' },
      { token: '{total_valid_bulan}', label: 'Total dana valid bulan ini', example: 'Rp 38.500.000' },
      { token: '{jumlah_trx_bulan}', label: 'Jumlah transaksi valid bulan ini', example: '215' },
      { token: '{valid_tetap_bulan}', label: 'Porsi donasi tetap bulan ini', example: 'Rp 32.000.000' },
      { token: '{valid_tambahan_bulan}', label: 'Porsi donasi umum/tambahan', example: 'Rp 6.500.000' },
      { token: '{pending_bulan}', label: 'Nominal menunggu verifikasi', example: 'Rp 1.250.000' },
      { token: '{donatur_aktif}', label: 'Jumlah donatur tetap aktif', example: '540' },
      { token: '{total_donatur}', label: 'Total seluruh donatur terdaftar', example: '575' },
      { token: '{donatur_baru_bulan}', label: 'Donatur baru bulan ini', example: '42' },
      { token: '{potensi_bulanan}', label: 'Total potensi komitmen/bulan', example: 'Rp 45.200.000' },
      { token: '{kepatuhan_pct}', label: 'Persentase kepatuhan bayar', example: '74.8%' },
      { token: '{orang_berdonasi_bulan}', label: 'Jumlah donatur yg bayar bulan ini', example: '404' },
      { token: '{total_valid_semua}', label: 'Akumulasi dana valid semua waktu', example: 'Rp 142.800.000' },
      { token: '{jumlah_trx_semua}', label: 'Total transaksi semua waktu', example: '820' },
      { token: '{sudah_grup_wa}', label: 'Donatur sudah gabung Grup WA', example: '412' },
      { token: '{belum_grup_wa}', label: 'Donatur belum gabung Grup WA', example: '163' },
      { token: '{rincian}', label: 'Daftar rincian otomatis per jenis rekap', example: '• 16 Des: Rp 2,45 jt...' },
    ],
  },
];

const WA_GROUP_OPTIONS: {
  key: WaTemplateGroupKey;
  label: string;
  desc: string;
  isMulti: boolean;
  quickTokens: string[];
}[] = [
  {
    key: 'daftar',
    label: 'Pendaftaran (Pesan 1)',
    desc: 'Dikirim otomatis segera setelah donatur mendaftar. Mendukung beberapa variasi acak (anti-spam).',
    isMulti: true,
    quickTokens: ['{sapaan}', '{nama}', '{program}', '{lembaga}', '{id_donatur}', '{nominal}', '{tgl_pengingat}', '{rekening}', '{qris_note}', '{link_konfirmasi}', '{link_grup_section}'],
  },
  {
    key: 'followup',
    label: 'Save Nomor (Pesan 2)',
    desc: 'Dikirim otomatis beberapa detik setelah Pesan 1 agar donatur menyimpan nomor WA & bisa klik tautan.',
    isMulti: true,
    quickTokens: ['{sapaan}', '{nama}', '{lembaga}', '{program}', '{link_grup_section}', '{nama_grup}', '{link_grup}'],
  },
  {
    key: 'reminder',
    label: 'Pengingat Bulanan',
    desc: 'Dipakai untuk Broadcast pengingat donasi bulanan & tombol pengingat cepat per donatur.',
    isMulti: true,
    quickTokens: ['{sapaan}', '{nama}', '{program}', '{bulan}', '{nominal}', '{lembaga}', '{rekening}', '{qris_note}', '{link_konfirmasi}'],
  },
  {
    key: 'invite',
    label: 'Ajakan Donatur Baru',
    desc: 'Dipakai di tab Broadcast untuk mengajak nomor/calon donatur baru bergabung.',
    isMulti: true,
    quickTokens: ['{sapaan}', '{nama}', '{program}', '{lembaga}', '{nominal}', '{link_daftar}', '{rekening}', '{qris_note}'],
  },
  {
    key: 'manual_confirm',
    label: 'Konfirmasi Manual ke Admin',
    desc: 'Teks otomatis yang terbuka di WhatsApp donatur saat menekan tombol Konfirmasi Manual ke Call Center.',
    isMulti: false,
    quickTokens: ['{lembaga}', '{program}', '{nama}', '{id_donatur}', '{no_wa}', '{bulan}', '{tanggal_transfer}', '{nominal}', '{keterangan}', '{link_bukti}'],
  },
  {
    key: 'admin_register',
    label: 'Grup Admin: Donatur Baru',
    desc: 'Notifikasi ringkas yang dikirim otomatis ke Grup WA Admin setiap ada pendaftar baru.',
    isMulti: false,
    quickTokens: ['{brand}', '{program}', '{nama}', '{id_donatur}', '{no_wa}', '{domisili}', '{nominal}', '{tgl_pengingat}', '{minat_grup}', '{link_admin}'],
  },
  {
    key: 'admin_payment',
    label: 'Grup Admin: Donasi Masuk',
    desc: 'Notifikasi ringkas ke Grup WA Admin setiap ada konfirmasi transfer masuk.',
    isMulti: false,
    quickTokens: ['{brand}', '{program}', '{jenis_donatur}', '{nama}', '{id_donatur}', '{nominal}', '{bulan}', '{tanggal_transfer}', '{bank_tujuan}', '{link_bukti}', '{link_admin}'],
  },
];

const REPORT_TYPE_LABELS: { key: ReportTypeKey; label: string; shortDesc: string }[] = [
  { key: 'ringkasan_utama', label: 'Ringkasan Utama', shortDesc: 'Capaian hari ini, bulan ini, kepatuhan & akumulasi' },
  { key: 'dana_masuk', label: 'Dana Masuk Valid', shortDesc: 'Rekap dana terverifikasi harian/pekanan/bulanan' },
  { key: 'pertambahan_donatur', label: 'Pertambahan Donatur', shortDesc: 'Pertumbuhan donatur tetap baru & potensi komitmen' },
  { key: 'komitmen_nominal', label: 'Komitmen Nominal', shortDesc: 'Sebaran donatur berdasarkan kelas nominal' },
  { key: 'sebaran_wilayah', label: 'Sebaran Wilayah', shortDesc: 'Distribusi donatur per provinsi / pulau' },
];

const DAY_OPTIONS = [
  { code: '1', label: 'Sen' },
  { code: '2', label: 'Sel' },
  { code: '3', label: 'Rab' },
  { code: '4', label: 'Kam' },
  { code: '5', label: 'Jum' },
  { code: '6', label: 'Sab' },
  { code: '0', label: 'Min' },
];

const SAMPLE_DONATUR = {
  idDonatur: 'DK26120042',
  namaLengkap: 'Ahmad Fauzi',
  jenisKelamin: 'Laki-laki' as const,
  noWa: '6281234567890',
  email: 'ahmad.fauzi@contoh.id',
  domisili: 'Kota Makassar',
  provinsi: 'Sulawesi Selatan',
  nominalKomitmen: 100000,
  tglJatuhTempo: 5,
  minatGrupWa: 'Ya' as const,
  namaPerantara: 'Admin',
};

function renderReportPreviewSample(
  template: string,
  reportType: ReportTypeKey,
  config: Partial<LembagaConfig>
): string {
  const titleObj = REPORT_TYPE_LABELS.find((r) => r.key === reportType);
  const vars: Record<string, string> = {
    '{judul}': `Laporan ${titleObj?.label || 'Ringkasan Utama'} ${config.appProgramFocus || APP_PROGRAM_FOCUS}`,
    '{lembaga}': config.namaLembaga || APP_BRAND_NAME,
    '{brand}': config.appBrandName || config.namaLembaga || APP_BRAND_NAME,
    '{program}': config.appProgramFocus || APP_PROGRAM_FOCUS,
    '{periode}': formatBulanLabel(getCurrentYearMonth()),
    '{waktu_cetak}': '16 Des 2026 21:00 WIB',
    '{tanggal_hari_ini}': '16 Des 2026',
    '{dana_valid_hari_ini}': 'Rp 2.450.000',
    '{trx_hari_ini}': '14',
    '{donatur_baru_hari_ini}': '6',
    '{total_valid_bulan}': 'Rp 38.500.000',
    '{jumlah_trx_bulan}': '215',
    '{valid_tetap_bulan}': 'Rp 32.000.000',
    '{valid_tambahan_bulan}': 'Rp 6.500.000',
    '{pending_bulan}': 'Rp 1.250.000',
    '{donatur_aktif}': '540',
    '{total_donatur}': '575',
    '{donatur_baru_bulan}': '42',
    '{potensi_bulanan}': 'Rp 45.200.000',
    '{kepatuhan_pct}': '74.8%',
    '{orang_berdonasi_bulan}': '404',
    '{total_valid_semua}': 'Rp 142.800.000',
    '{jumlah_trx_semua}': '820',
    '{sudah_grup_wa}': '412',
    '{belum_grup_wa}': '163',
    '{rincian}': '• 14 Des: Rp 1.800.000 (9 trx)\n• 15 Des: Rp 2.150.000 (11 trx)\n• 16 Des: Rp 2.450.000 (14 trx)',
  };
  let out = String(template || '');
  Object.keys(vars).forEach((k) => {
    out = out.split(k).join(vars[k]);
  });
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

export const TabTeksNotifikasi: React.FC<TabTeksNotifikasiProps> = ({
  config,
  isLoading,
  isSuperAdmin = false,
  connectionStatus,
  onSaveAppTextsAndNotif,
  onSyncAutoReportTrigger,
  onRunAutoReportNow,
  onUploadFlyer,
  onRefresh,
  onNotify,
}) => {
  const [section, setSection] = useState<EditorSectionKey>('aplikasi');
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncingTrigger, setIsSyncingTrigger] = useState(false);
  const [isRunningAutoNow, setIsRunningAutoNow] = useState(false);
  const [isUploadingFavicon, setIsUploadingFavicon] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  // === STATE: FAVICON & TEKS APLIKASI ===
  const [faviconUrl, setFaviconUrl] = useState(config.faviconUrl || '');
  const [appBrandName, setAppBrandName] = useState(config.appBrandName || config.namaLembaga || APP_BRAND_NAME);
  const [appProgramFocus, setAppProgramFocus] = useState(config.appProgramFocus || APP_PROGRAM_FOCUS);
  const [namaLembaga, setNamaLembaga] = useState(config.namaLembaga || DEFAULT_CONFIG.namaLembaga);
  const [tagline, setTagline] = useState(config.tagline || APP_TAGLINE);
  const [browserTitleFormat, setBrowserTitleFormat] = useState(
    config.browserTitleFormat || DEFAULT_BROWSER_TITLE_FORMAT
  );
  const [publicDaftarTitle, setPublicDaftarTitle] = useState(
    config.publicDaftarTitle || DEFAULT_PUBLIC_DAFTAR_TITLE
  );
  const [publicDaftarSubtitle, setPublicDaftarSubtitle] = useState(
    config.publicDaftarSubtitle || DEFAULT_PUBLIC_DAFTAR_SUBTITLE
  );
  const [publicBayarTitle, setPublicBayarTitle] = useState(
    config.publicBayarTitle || DEFAULT_PUBLIC_BAYAR_TITLE
  );
  const [publicBayarSubtitle, setPublicBayarSubtitle] = useState(
    config.publicBayarSubtitle || DEFAULT_PUBLIC_BAYAR_SUBTITLE
  );
  const [adminLoginTitle, setAdminLoginTitle] = useState(
    config.adminLoginTitle || DEFAULT_ADMIN_LOGIN_TITLE
  );
  const [adminLoginSubtitle, setAdminLoginSubtitle] = useState(
    config.adminLoginSubtitle || DEFAULT_ADMIN_LOGIN_SUBTITLE
  );
  const [catatanPembayaran, setCatatanPembayaran] = useState(
    config.catatanPembayaran || DEFAULT_CONFIG.catatanPembayaran
  );
  const [callCenterLabel, setCallCenterLabel] = useState(
    config.callCenterLabel || DEFAULT_CONFIG.callCenterLabel
  );

  // === STATE: NOTIFIKASI WHATSAPP ===
  const [enableWaNotif, setEnableWaNotif] = useState(config.enableWaNotif !== false);
  const [enableAdminWaGroupNotif, setEnableAdminWaGroupNotif] = useState(
    Boolean(config.enableAdminWaGroupNotif)
  );
  const [waFollowupDelaySec, setWaFollowupDelaySec] = useState(config.waFollowupDelaySec || 60);
  const [waTemplates, setWaTemplates] = useState<string[]>(
    config.waTemplates?.length ? [...config.waTemplates] : [...DEFAULT_WA_TEMPLATES]
  );
  const [waFollowupTemplates, setWaFollowupTemplates] = useState<string[]>(
    config.waFollowupTemplates?.length
      ? [...config.waFollowupTemplates]
      : [...DEFAULT_WA_FOLLOWUP_TEMPLATES]
  );
  const [waReminderTemplates, setWaReminderTemplates] = useState<string[]>(
    config.waReminderTemplates?.length
      ? [...config.waReminderTemplates]
      : [...DEFAULT_WA_REMINDER_TEMPLATES]
  );
  const [waInviteTemplates, setWaInviteTemplates] = useState<string[]>(
    config.waInviteTemplates?.length
      ? [...config.waInviteTemplates]
      : [...DEFAULT_WA_INVITE_TEMPLATES]
  );
  const [waManualConfirmTemplate, setWaManualConfirmTemplate] = useState(
    config.waManualConfirmTemplate || DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE
  );
  const [waAdminRegisterTemplate, setWaAdminRegisterTemplate] = useState(
    config.waAdminRegisterTemplate || DEFAULT_WA_ADMIN_REGISTER_TEMPLATE
  );
  const [waAdminPaymentTemplate, setWaAdminPaymentTemplate] = useState(
    config.waAdminPaymentTemplate || DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE
  );

  const [activeWaGroup, setActiveWaGroup] = useState<WaTemplateGroupKey>('daftar');
  const [activeWaVariantIdx, setActiveWaVariantIdx] = useState(0);

  // === STATE: NOTIFIKASI EMAIL ===
  const [enableEmailNotif, setEnableEmailNotif] = useState(config.enableEmailNotif !== false);
  const [emailSenderName, setEmailSenderName] = useState(
    config.emailSenderName || DEFAULT_CONFIG.emailSenderName
  );
  const [emailFooterNote, setEmailFooterNote] = useState(
    config.emailFooterNote || DEFAULT_EMAIL_FOOTER_NOTE
  );
  const [emailDaftar, setEmailDaftar] = useState<EmailTemplateItem>(
    config.emailTemplateDaftar?.subject && config.emailTemplateDaftar?.body
      ? { ...config.emailTemplateDaftar }
      : { ...DEFAULT_EMAIL_TEMPLATE_DAFTAR }
  );
  const [emailReminder, setEmailReminder] = useState<EmailTemplateItem>(
    config.emailTemplateReminder?.subject && config.emailTemplateReminder?.body
      ? { ...config.emailTemplateReminder }
      : { ...DEFAULT_EMAIL_TEMPLATE_REMINDER }
  );
  const [activeEmailTab, setActiveEmailTab] = useState<'daftar' | 'reminder'>('daftar');

  // === STATE: NOTIFIKASI OTOMATIS HARIAN & REKAP ===
  const [reportTemplates, setReportTemplates] = useState<ReportTemplatesMap>({
    ...DEFAULT_REPORT_TEMPLATES,
    ...(config.reportTemplates || {}),
  });
  const [reportTargets, setReportTargets] = useState<ReportTargetOption[]>(
    config.reportTargets ? [...config.reportTargets] : []
  );
  const [autoReportConfig, setAutoReportConfig] = useState<AutoReportScheduleConfig>({
    ...DEFAULT_AUTO_REPORT_CONFIG,
    ...(config.autoReportConfig || {}),
  });
  const [newTargetLabel, setNewTargetLabel] = useState('');
  const [newTargetDest, setNewTargetDest] = useState('');

  const faviconFileRef = useRef<HTMLInputElement | null>(null);
  const waTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const emailBodyRef = useRef<HTMLTextAreaElement | null>(null);
  const reportTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Sinkronkan state lokal saat config diperbarui dari server (bila tidak sedang mengedit lokal)
  useEffect(() => {
    if (isDirty) return;
    setFaviconUrl(config.faviconUrl || '');
    setAppBrandName(config.appBrandName || config.namaLembaga || APP_BRAND_NAME);
    setAppProgramFocus(config.appProgramFocus || APP_PROGRAM_FOCUS);
    setNamaLembaga(config.namaLembaga || DEFAULT_CONFIG.namaLembaga);
    setTagline(config.tagline || APP_TAGLINE);
    setBrowserTitleFormat(config.browserTitleFormat || DEFAULT_BROWSER_TITLE_FORMAT);
    setPublicDaftarTitle(config.publicDaftarTitle || DEFAULT_PUBLIC_DAFTAR_TITLE);
    setPublicDaftarSubtitle(config.publicDaftarSubtitle || DEFAULT_PUBLIC_DAFTAR_SUBTITLE);
    setPublicBayarTitle(config.publicBayarTitle || DEFAULT_PUBLIC_BAYAR_TITLE);
    setPublicBayarSubtitle(config.publicBayarSubtitle || DEFAULT_PUBLIC_BAYAR_SUBTITLE);
    setAdminLoginTitle(config.adminLoginTitle || DEFAULT_ADMIN_LOGIN_TITLE);
    setAdminLoginSubtitle(config.adminLoginSubtitle || DEFAULT_ADMIN_LOGIN_SUBTITLE);
    setCatatanPembayaran(config.catatanPembayaran || DEFAULT_CONFIG.catatanPembayaran);
    setCallCenterLabel(config.callCenterLabel || DEFAULT_CONFIG.callCenterLabel);

    setEnableWaNotif(config.enableWaNotif !== false);
    setEnableAdminWaGroupNotif(Boolean(config.enableAdminWaGroupNotif));
    setWaFollowupDelaySec(config.waFollowupDelaySec || 60);
    setWaTemplates(config.waTemplates?.length ? [...config.waTemplates] : [...DEFAULT_WA_TEMPLATES]);
    setWaFollowupTemplates(
      config.waFollowupTemplates?.length
        ? [...config.waFollowupTemplates]
        : [...DEFAULT_WA_FOLLOWUP_TEMPLATES]
    );
    setWaReminderTemplates(
      config.waReminderTemplates?.length
        ? [...config.waReminderTemplates]
        : [...DEFAULT_WA_REMINDER_TEMPLATES]
    );
    setWaInviteTemplates(
      config.waInviteTemplates?.length
        ? [...config.waInviteTemplates]
        : [...DEFAULT_WA_INVITE_TEMPLATES]
    );
    setWaManualConfirmTemplate(
      config.waManualConfirmTemplate || DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE
    );
    setWaAdminRegisterTemplate(
      config.waAdminRegisterTemplate || DEFAULT_WA_ADMIN_REGISTER_TEMPLATE
    );
    setWaAdminPaymentTemplate(
      config.waAdminPaymentTemplate || DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE
    );

    setEnableEmailNotif(config.enableEmailNotif !== false);
    setEmailSenderName(config.emailSenderName || DEFAULT_CONFIG.emailSenderName);
    setEmailFooterNote(config.emailFooterNote || DEFAULT_EMAIL_FOOTER_NOTE);
    setEmailDaftar(
      config.emailTemplateDaftar?.subject && config.emailTemplateDaftar?.body
        ? { ...config.emailTemplateDaftar }
        : { ...DEFAULT_EMAIL_TEMPLATE_DAFTAR }
    );
    setEmailReminder(
      config.emailTemplateReminder?.subject && config.emailTemplateReminder?.body
        ? { ...config.emailTemplateReminder }
        : { ...DEFAULT_EMAIL_TEMPLATE_REMINDER }
    );
    setReportTemplates({
      ...DEFAULT_REPORT_TEMPLATES,
      ...(config.reportTemplates || {}),
    });
    setReportTargets(config.reportTargets ? [...config.reportTargets] : []);
    setAutoReportConfig({
      ...DEFAULT_AUTO_REPORT_CONFIG,
      ...(config.autoReportConfig || {}),
    });
  }, [config, isDirty]);

  const markDirty = () => {
    if (!isDirty) setIsDirty(true);
  };

  const previewConfig = useMemo<LembagaConfig>(
    () => ({
      ...config,
      faviconUrl,
      appBrandName,
      appProgramFocus,
      namaLembaga,
      tagline,
      browserTitleFormat,
      publicDaftarTitle,
      publicDaftarSubtitle,
      publicBayarTitle,
      publicBayarSubtitle,
      adminLoginTitle,
      adminLoginSubtitle,
      catatanPembayaran,
      callCenterLabel,
      enableWaNotif,
      enableAdminWaGroupNotif,
      waFollowupDelaySec,
      waTemplates,
      waFollowupTemplates,
      waReminderTemplates,
      waInviteTemplates,
      waManualConfirmTemplate,
      waAdminRegisterTemplate,
      waAdminPaymentTemplate,
      enableEmailNotif,
      emailSenderName,
      emailFooterNote,
      emailTemplateDaftar: emailDaftar,
      emailTemplateReminder: emailReminder,
      reportTemplates,
      reportTargets,
      autoReportConfig,
    }),
    [
      config,
      faviconUrl,
      appBrandName,
      appProgramFocus,
      namaLembaga,
      tagline,
      browserTitleFormat,
      publicDaftarTitle,
      publicDaftarSubtitle,
      publicBayarTitle,
      publicBayarSubtitle,
      adminLoginTitle,
      adminLoginSubtitle,
      catatanPembayaran,
      callCenterLabel,
      enableWaNotif,
      enableAdminWaGroupNotif,
      waFollowupDelaySec,
      waTemplates,
      waFollowupTemplates,
      waReminderTemplates,
      waInviteTemplates,
      waManualConfirmTemplate,
      waAdminRegisterTemplate,
      waAdminPaymentTemplate,
      enableEmailNotif,
      emailSenderName,
      emailFooterNote,
      emailDaftar,
      emailReminder,
      reportTemplates,
      reportTargets,
      autoReportConfig,
    ]
  );

  // === HELPER: CURRENT ACTIVE WA TEMPLATE ===
  const activeWaMeta = useMemo(
    () => WA_GROUP_OPTIONS.find((g) => g.key === activeWaGroup) || WA_GROUP_OPTIONS[0],
    [activeWaGroup]
  );

  const getActiveWaArray = (): string[] => {
    if (activeWaGroup === 'daftar') return waTemplates;
    if (activeWaGroup === 'followup') return waFollowupTemplates;
    if (activeWaGroup === 'reminder') return waReminderTemplates;
    if (activeWaGroup === 'invite') return waInviteTemplates;
    return [];
  };

  const setActiveWaArray = (next: string[]) => {
    markDirty();
    if (activeWaGroup === 'daftar') setWaTemplates(next);
    else if (activeWaGroup === 'followup') setWaFollowupTemplates(next);
    else if (activeWaGroup === 'reminder') setWaReminderTemplates(next);
    else if (activeWaGroup === 'invite') setWaInviteTemplates(next);
  };

  const currentWaText = useMemo(() => {
    if (activeWaGroup === 'manual_confirm') return waManualConfirmTemplate;
    if (activeWaGroup === 'admin_register') return waAdminRegisterTemplate;
    if (activeWaGroup === 'admin_payment') return waAdminPaymentTemplate;
    const arr =
      activeWaGroup === 'daftar'
        ? waTemplates
        : activeWaGroup === 'followup'
        ? waFollowupTemplates
        : activeWaGroup === 'reminder'
        ? waReminderTemplates
        : waInviteTemplates;
    const safeIdx = Math.min(activeWaVariantIdx, Math.max(0, arr.length - 1));
    return arr[safeIdx] || '';
  }, [
    activeWaGroup,
    activeWaVariantIdx,
    waTemplates,
    waFollowupTemplates,
    waReminderTemplates,
    waInviteTemplates,
    waManualConfirmTemplate,
    waAdminRegisterTemplate,
    waAdminPaymentTemplate,
  ]);

  const updateCurrentWaText = (nextVal: string) => {
    markDirty();
    if (activeWaGroup === 'manual_confirm') {
      setWaManualConfirmTemplate(nextVal);
      return;
    }
    if (activeWaGroup === 'admin_register') {
      setWaAdminRegisterTemplate(nextVal);
      return;
    }
    if (activeWaGroup === 'admin_payment') {
      setWaAdminPaymentTemplate(nextVal);
      return;
    }
    const arr = [...getActiveWaArray()];
    const safeIdx = Math.min(activeWaVariantIdx, Math.max(0, arr.length - 1));
    arr[safeIdx] = nextVal;
    setActiveWaArray(arr);
  };

  const handleResetActiveWaGroup = () => {
    markDirty();
    setActiveWaVariantIdx(0);
    if (activeWaGroup === 'daftar') setWaTemplates([...DEFAULT_WA_TEMPLATES]);
    else if (activeWaGroup === 'followup') setWaFollowupTemplates([...DEFAULT_WA_FOLLOWUP_TEMPLATES]);
    else if (activeWaGroup === 'reminder') setWaReminderTemplates([...DEFAULT_WA_REMINDER_TEMPLATES]);
    else if (activeWaGroup === 'invite') setWaInviteTemplates([...DEFAULT_WA_INVITE_TEMPLATES]);
    else if (activeWaGroup === 'manual_confirm')
      setWaManualConfirmTemplate(DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE);
    else if (activeWaGroup === 'admin_register')
      setWaAdminRegisterTemplate(DEFAULT_WA_ADMIN_REGISTER_TEMPLATE);
    else if (activeWaGroup === 'admin_payment')
      setWaAdminPaymentTemplate(DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE);
    onNotify(
      'info',
      'Format ringkas default diterapkan',
      'Klik "Simpan Perubahan" untuk mengaktifkan ke seluruh sistem.'
    );
  };

  const handleResetAllWaShort = () => {
    markDirty();
    setActiveWaVariantIdx(0);
    setWaTemplates([...DEFAULT_WA_TEMPLATES]);
    setWaFollowupTemplates([...DEFAULT_WA_FOLLOWUP_TEMPLATES]);
    setWaReminderTemplates([...DEFAULT_WA_REMINDER_TEMPLATES]);
    setWaInviteTemplates([...DEFAULT_WA_INVITE_TEMPLATES]);
    setWaManualConfirmTemplate(DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE);
    setWaAdminRegisterTemplate(DEFAULT_WA_ADMIN_REGISTER_TEMPLATE);
    setWaAdminPaymentTemplate(DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE);
    onNotify(
      'info',
      'Seluruh template WA dipersingkat ke standar baru',
      'Klik "Simpan Perubahan" untuk menerapkan perubahan.'
    );
  };

  const insertTokenIntoTextarea = (
    ref: React.RefObject<HTMLTextAreaElement | null>,
    currentVal: string,
    setter: (v: string) => void,
    token: string
  ) => {
    const el = ref.current;
    if (!el) {
      setter(currentVal + (currentVal.endsWith(' ') || !currentVal ? '' : ' ') + token);
      return;
    }
    const start = el.selectionStart ?? currentVal.length;
    const end = el.selectionEnd ?? currentVal.length;
    const next = currentVal.slice(0, start) + token + currentVal.slice(end);
    setter(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + token.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleCopyToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopiedToken(token);
      window.setTimeout(() => setCopiedToken((prev) => (prev === token ? null : prev)), 1600);
    } catch {
      onNotify('info', `Salin manual: ${token}`);
    }
  };

  // === LIVE PREVIEW WA ===
  const renderedWaPreview = useMemo(() => {
    if (activeWaGroup === 'manual_confirm') {
      return renderManualConfirmWaMessage(
        currentWaText,
        {
          nama: SAMPLE_DONATUR.namaLengkap,
          idDonatur: SAMPLE_DONATUR.idDonatur,
          noWa: SAMPLE_DONATUR.noWa,
          bulanLabel: formatBulanLabel(getCurrentYearMonth()),
          tanggalTransfer: '2026-12-16',
          nominal: 100000,
          keterangan: 'Transfer BSI Mobile',
          linkBukti: 'https://drive.google.com/file/d/contoh-bukti',
        },
        previewConfig
      );
    }
    if (activeWaGroup === 'admin_payment') {
      return renderMessageTemplate(currentWaText, SAMPLE_DONATUR, previewConfig, {
        bulanTagihan: getCurrentYearMonth(),
        includeGroupLink: false,
        extraVars: {
          '{jenis_donatur}': 'Donatur Tetap',
          '{tanggal_transfer}': '16 Des 2026',
          '{bank_tujuan}': 'BSI (Bank Syariah Indonesia)',
          '{link_bukti}': 'https://drive.google.com/file/d/contoh-bukti',
          '{keterangan}': 'Transfer BSI Mobile',
          '{link_admin}': APP_ADMIN_URL,
        },
      });
    }
    return renderMessageTemplate(currentWaText, SAMPLE_DONATUR, previewConfig, {
      bulanTagihan: getCurrentYearMonth(),
      includeGroupLink: activeWaGroup === 'daftar' || activeWaGroup === 'followup',
    });
  }, [activeWaGroup, currentWaText, previewConfig]);

  // === LIVE PREVIEW EMAIL ===
  const activeEmailObj = activeEmailTab === 'daftar' ? emailDaftar : emailReminder;
  const setActiveEmailObj = (updater: (prev: EmailTemplateItem) => EmailTemplateItem) => {
    markDirty();
    if (activeEmailTab === 'daftar') {
      setEmailDaftar((prev) => updater(prev));
    } else {
      setEmailReminder((prev) => updater(prev));
    }
  };

  const renderedEmailPreview = useMemo(() => {
    const subject = renderMessageTemplate(activeEmailObj.subject, SAMPLE_DONATUR, previewConfig, {
      bulanTagihan: getCurrentYearMonth(),
      includeGroupLink: activeEmailTab === 'daftar',
    });
    const body = renderMessageTemplate(activeEmailObj.body, SAMPLE_DONATUR, previewConfig, {
      bulanTagihan: getCurrentYearMonth(),
      includeGroupLink: activeEmailTab === 'daftar',
    });
    const footer = renderAppTextTemplate(emailFooterNote || DEFAULT_EMAIL_FOOTER_NOTE, previewConfig);
    return { subject, body, footer };
  }, [activeEmailObj, activeEmailTab, emailFooterNote, previewConfig]);

  // === UPLOAD FAVICON ===
  const handleFaviconFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('error', 'Format file tidak didukung', 'Pilih file gambar PNG, JPG, WebP, atau ICO.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onNotify('error', 'Ukuran gambar terlalu besar', 'Gunakan gambar favicon maksimal 2 MB.');
      return;
    }
    setIsUploadingFavicon(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        reader.readAsDataURL(file);
      });

      if (connectionStatus === 'connected') {
        const res = await onUploadFlyer({
          fileBase64: base64,
          fileMimeType: file.type,
          fileName: `favicon_${Date.now()}_${file.name}`,
        });
        if (res.ok && res.result?.directImageUrl) {
          setFaviconUrl(res.result.directImageUrl);
          markDirty();
          onNotify(
            'success',
            'Favicon diunggah ke Drive',
            'Klik "Simpan Perubahan" untuk menerapkan favicon baru.'
          );
        }
      } else {
        setFaviconUrl(base64);
        markDirty();
        onNotify('info', 'Favicon dimuat (Mode Lokal)', 'Klik "Simpan Perubahan" untuk menerapkan.');
      }
    } catch (err) {
      onNotify(
        'error',
        'Gagal mengunggah favicon',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat membaca file.'
      );
    } finally {
      setIsUploadingFavicon(false);
    }
  };

  // === SAVE ALL CHANGES ===
  const handleSaveAll = async () => {
    setIsSaving(true);
    const payload: SaveAppTextsAndNotifPayload = {
      faviconUrl: faviconUrl.trim(),
      appBrandName: appBrandName.trim(),
      appProgramFocus: appProgramFocus.trim(),
      namaLembaga: namaLembaga.trim(),
      tagline: tagline.trim(),
      browserTitleFormat: browserTitleFormat.trim(),
      publicDaftarTitle: publicDaftarTitle.trim(),
      publicDaftarSubtitle: publicDaftarSubtitle.trim(),
      publicBayarTitle: publicBayarTitle.trim(),
      publicBayarSubtitle: publicBayarSubtitle.trim(),
      adminLoginTitle: adminLoginTitle.trim(),
      adminLoginSubtitle: adminLoginSubtitle.trim(),
      catatanPembayaran: catatanPembayaran.trim(),
      callCenterLabel: callCenterLabel.trim(),
      enableWaNotif,
      enableAdminWaGroupNotif,
      waFollowupDelaySec: Math.max(15, Math.min(600, Math.round(Number(waFollowupDelaySec) || 60))),
      waTemplates: waTemplates.map((t) => t.trim()).filter(Boolean),
      waFollowupTemplates: waFollowupTemplates.map((t) => t.trim()).filter(Boolean),
      waReminderTemplates: waReminderTemplates.map((t) => t.trim()).filter(Boolean),
      waInviteTemplates: waInviteTemplates.map((t) => t.trim()).filter(Boolean),
      waManualConfirmTemplate: waManualConfirmTemplate.trim(),
      waAdminRegisterTemplate: waAdminRegisterTemplate.trim(),
      waAdminPaymentTemplate: waAdminPaymentTemplate.trim(),
      enableEmailNotif,
      emailSenderName: emailSenderName.trim(),
      emailFooterNote: emailFooterNote.trim(),
      emailTemplateDaftar: {
        subject: emailDaftar.subject.trim(),
        body: emailDaftar.body.trim(),
      },
      emailTemplateReminder: {
        subject: emailReminder.subject.trim(),
        body: emailReminder.body.trim(),
      },
      reportTemplates,
      reportTargets,
      autoReportConfig,
    };

    const ok = await onSaveAppTextsAndNotif(payload);
    setIsSaving(false);
    if (ok) {
      setIsDirty(false);
    }
  };

  const handleActivateTrigger = async () => {
    setIsSyncingTrigger(true);
    // Simpan dulu jika ada perubahan jadwal yang belum tersimpan
    if (isDirty) {
      await handleSaveAll();
    }
    const ok = await onSyncAutoReportTrigger(true);
    setIsSyncingTrigger(false);
    if (ok) {
      setAutoReportConfig((prev) => ({ ...prev, enabled: true }));
    }
  };

  const handleTestAutoReportNow = async () => {
    setIsRunningAutoNow(true);
    if (isDirty) {
      await handleSaveAll();
    }
    await onRunAutoReportNow(autoReportConfig);
    setIsRunningAutoNow(false);
  };

  const handleToggleDay = (code: string) => {
    markDirty();
    setAutoReportConfig((prev) => {
      const currentDays = prev.days.includes('everyday')
        ? DAY_OPTIONS.map((d) => d.code)
        : [...prev.days];
      const next = currentDays.includes(code)
        ? currentDays.filter((c) => c !== code)
        : [...currentDays, code];
      if (next.length === 0) return prev;
      if (next.length === 7) return { ...prev, days: ['everyday'] };
      return { ...prev, days: next };
    });
  };

  const handleAddReportTarget = () => {
    const label = newTargetLabel.trim();
    const dest = newTargetDest.trim();
    if (!label || !dest) {
      onNotify('error', 'Lengkapi label & ID Grup / nomor WA tujuan');
      return;
    }
    const kind = dest.includes('@g.us') ? 'group' : 'individual';
    const nextItem: ReportTargetOption = {
      id: `tgt-${Date.now()}`,
      label,
      destination: dest,
      kind,
    };
    markDirty();
    setReportTargets((prev) => [...prev, nextItem]);
    setAutoReportConfig((prev) => ({
      ...prev,
      targetDestination: dest,
      targetLabel: label,
    }));
    setNewTargetLabel('');
    setNewTargetDest('');
  };

  const resolvedFaviconPreview = useMemo(() => {
    const fromFavicon = faviconUrl.trim() ? normalizeDriveImageUrl(faviconUrl.trim()) : '';
    if (fromFavicon) return fromFavicon;
    const fromLogo = config.logoUrl ? normalizeDriveImageUrl(config.logoUrl) : '';
    if (fromLogo) return fromLogo;
    return './favicon.png';
  }, [faviconUrl, config.logoUrl]);

  const health = config.autoReportHealth;
  const formattedScheduleTime = `${String(autoReportConfig.hour).padStart(2, '0')}:${String(
    autoReportConfig.minute
  ).padStart(2, '0')} WIB`;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <section className="glass-surface rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Pengaturan Teks, Favicon &amp; Format Notifikasi
              </h1>
              {isDirty && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-800 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                  Perubahan belum disimpan
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 safe-wrap">
              Ubah tampilan teks aplikasi, ikon favicon browser, format pesan WhatsApp &amp; Email,
              hingga memastikan jadwal notifikasi otomatis harian berjalan aktif. Tersedia untuk{' '}
              <strong>Admin &amp; Super Admin</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={isLoading}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSaveAll()}
              disabled={isSaving}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-sm disabled:opacity-60 cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
            </button>
          </div>
        </div>

        {/* 4 Segmented Sub-Sections */}
        <div
          className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-2"
          role="tablist"
          aria-label="Kategori Pengaturan Teks & Notifikasi"
        >
          {(
            [
              {
                key: 'aplikasi',
                label: 'Favicon & Teks App',
                sub: 'Ikon tab, judul, portal publik',
                icon: Globe,
              },
              {
                key: 'whatsapp',
                label: 'Notifikasi WhatsApp',
                sub: '7 jenis pesan ringkas & variasi',
                icon: MessageSquare,
              },
              {
                key: 'email',
                label: 'Notifikasi Email',
                sub: 'Pengirim, daftar, pengingat',
                icon: Mail,
              },
              {
                key: 'otomatis',
                label: 'Notif Harian & Panduan',
                sub: 'Jadwal otomatis & panduan variabel',
                icon: BellRing,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSection(item.key)}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all cursor-pointer ${
                  active
                    ? 'border-emerald-500 bg-emerald-50/90 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100 shadow-xs'
                    : 'border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 text-slate-700 dark:text-slate-300 hover:border-emerald-300 dark:hover:border-emerald-700'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs sm:text-[13px] font-bold truncate">
                    {item.label}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {item.sub}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ==================== SECTION 1: FAVICON & TEKS APLIKASI ==================== */}
      {section === 'aplikasi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Form */}
          <section className="lg:col-span-7 glass-surface rounded-3xl p-5 sm:p-6 space-y-6">
            {/* Favicon & Judul Tab */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Favicon &amp; Format Judul Tab Browser
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Ikon kecil dan teks yang tampil di tab browser donatur maupun admin.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    markDirty();
                    setFaviconUrl('');
                    setBrowserTitleFormat(DEFAULT_BROWSER_TITLE_FORMAT);
                    setAppBrandName(APP_BRAND_NAME);
                    setAppProgramFocus(APP_PROGRAM_FOCUS);
                    setNamaLembaga(DEFAULT_CONFIG.namaLembaga);
                    setTagline(APP_TAGLINE);
                    setPublicDaftarTitle(DEFAULT_PUBLIC_DAFTAR_TITLE);
                    setPublicDaftarSubtitle(DEFAULT_PUBLIC_DAFTAR_SUBTITLE);
                    setPublicBayarTitle(DEFAULT_PUBLIC_BAYAR_TITLE);
                    setPublicBayarSubtitle(DEFAULT_PUBLIC_BAYAR_SUBTITLE);
                    setAdminLoginTitle(DEFAULT_ADMIN_LOGIN_TITLE);
                    setAdminLoginSubtitle(DEFAULT_ADMIN_LOGIN_SUBTITLE);
                    setCatatanPembayaran(DEFAULT_CONFIG.catatanPembayaran);
                    setCallCenterLabel(DEFAULT_CONFIG.callCenterLabel);
                    onNotify('info', 'Teks tampilan dikembalikan ke default');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset Default</span>
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-1.5 shadow-xs">
                    <img
                      src={resolvedFaviconPreview}
                      alt="Pratinjau Favicon"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain rounded-lg"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <label
                      htmlFor="favicon-url-input"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      URL Favicon Kustom (opsional, kosongkan untuk mengikuti logo)
                    </label>
                    <input
                      id="favicon-url-input"
                      type="text"
                      value={faviconUrl}
                      onChange={(e) => {
                        markDirty();
                        setFaviconUrl(e.target.value);
                      }}
                      placeholder="https://... atau unggah gambar favicon"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={faviconFileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/x-icon,image/svg+xml"
                    onChange={(e) => void handleFaviconFileChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => faviconFileRef.current?.click()}
                    disabled={isUploadingFavicon}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {isUploadingFavicon ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>{isUploadingFavicon ? 'Mengunggah...' : 'Unggah Gambar Favicon'}</span>
                  </button>
                  {faviconUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        markDirty();
                        setFaviconUrl('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Pakai Logo Default</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="browser-title-format"
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  Format Judul Tab Browser
                </label>
                <input
                  id="browser-title-format"
                  type="text"
                  value={browserTitleFormat}
                  onChange={(e) => {
                    markDirty();
                    setBrowserTitleFormat(e.target.value);
                  }}
                  placeholder="{program} - {halaman}"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Sisipkan:
                  </span>
                  {['{program}', '{halaman}', '{brand}', '{lembaga}'].map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => {
                        markDirty();
                        setBrowserTitleFormat((prev) => `${prev}${prev ? ' ' : ''}${tok}`);
                      }}
                      className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-mono font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
                    >
                      {tok}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <hr className="border-slate-200/80 dark:border-slate-800" />

            {/* Identitas Brand & Teks Halaman */}
            <div className="space-y-4">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Teks Identitas &amp; Halaman Aplikasi
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Nama Brand Aplikasi (<code className="font-mono">{'{brand}'}</code>)
                  </label>
                  <input
                    type="text"
                    value={appBrandName}
                    onChange={(e) => {
                      markDirty();
                      setAppBrandName(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Nama Fokus Program (<code className="font-mono">{'{program}'}</code>)
                  </label>
                  <input
                    type="text"
                    value={appProgramFocus}
                    onChange={(e) => {
                      markDirty();
                      setAppProgramFocus(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Nama Lembaga (<code className="font-mono">{'{lembaga}'}</code>)
                  </label>
                  <input
                    type="text"
                    value={namaLembaga}
                    onChange={(e) => {
                      markDirty();
                      setNamaLembaga(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Label Call Center Publik
                  </label>
                  <input
                    type="text"
                    value={callCenterLabel}
                    onChange={(e) => {
                      markDirty();
                      setCallCenterLabel(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Tagline / Slogan (<code className="font-mono">{'{tagline}'}</code>)
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => {
                    markDirty();
                    setTagline(e.target.value);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3.5 pt-1">
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Halaman Publik: Pendaftaran Donatur
                  </p>
                  <input
                    type="text"
                    value={publicDaftarTitle}
                    onChange={(e) => {
                      markDirty();
                      setPublicDaftarTitle(e.target.value);
                    }}
                    placeholder="Judul halaman pendaftaran..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={publicDaftarSubtitle}
                    onChange={(e) => {
                      markDirty();
                      setPublicDaftarSubtitle(e.target.value);
                    }}
                    placeholder="Subjudul / narasi halaman pendaftaran..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Halaman Publik: Konfirmasi Penyaluran Donasi
                  </p>
                  <input
                    type="text"
                    value={publicBayarTitle}
                    onChange={(e) => {
                      markDirty();
                      setPublicBayarTitle(e.target.value);
                    }}
                    placeholder="Judul halaman konfirmasi..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={publicBayarSubtitle}
                    onChange={(e) => {
                      markDirty();
                      setPublicBayarSubtitle(e.target.value);
                    }}
                    placeholder="Subjudul halaman konfirmasi..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Halaman Login Admin &amp; Catatan Pembayaran
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={adminLoginTitle}
                      onChange={(e) => {
                        markDirty();
                        setAdminLoginTitle(e.target.value);
                      }}
                      placeholder="Judul login admin..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={adminLoginSubtitle}
                      onChange={(e) => {
                        markDirty();
                        setAdminLoginSubtitle(e.target.value);
                      }}
                      placeholder="Subjudul login admin..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={catatanPembayaran}
                    onChange={(e) => {
                      markDirty();
                      setCatatanPembayaran(e.target.value);
                    }}
                    placeholder="Catatan keamanan pembayaran di kotak rekening/QRIS..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Right Live Preview */}
          <aside className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
            <div className="glass-surface rounded-3xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Eye className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Pratinjau Langsung Tab Browser</span>
              </div>

              {/* Simulated Browser Tab Strip */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-2.5 space-y-2">
                {(['Daftar', 'Konfirmasi', 'Dashboard'] as const).map((hal) => (
                  <div
                    key={hal}
                    className="flex items-center gap-2 rounded-xl bg-white dark:bg-slate-800 px-3 py-2 shadow-xs border border-slate-200/70 dark:border-slate-700"
                  >
                    <img
                      src={resolvedFaviconPreview}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-4 w-4 rounded object-contain shrink-0"
                    />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {renderAppTextTemplate(browserTitleFormat, previewConfig, {
                        '{halaman}': hal,
                      })}
                    </span>
                  </div>
                ))}
              </div>

              {/* Simulated Public Hero Preview */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/70 p-4 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {appBrandName || namaLembaga}
                </p>
                <p className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  {renderAppTextTemplate(publicDaftarTitle, previewConfig)}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {renderAppTextTemplate(publicDaftarSubtitle, previewConfig)}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/70 p-4 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                  Halaman Konfirmasi
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {renderAppTextTemplate(publicBayarTitle, previewConfig)}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {renderAppTextTemplate(publicBayarSubtitle, previewConfig)}
                </p>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ==================== SECTION 2: NOTIFIKASI WHATSAPP ==================== */}
      {section === 'whatsapp' && (
        <div className="space-y-5">
          {/* Quick WA Toggles & Action */}
          <section className="glass-surface rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
              <label className="inline-flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableWaNotif}
                  onChange={(e) => {
                    markDirty();
                    setEnableWaNotif(e.target.checked);
                  }}
                  className="h-4 w-4 rounded border-slate-300 accent-emerald-600 cursor-pointer"
                />
                <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Notif WA Donatur Aktif
                </span>
              </label>

              <label className="inline-flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableAdminWaGroupNotif}
                  onChange={(e) => {
                    markDirty();
                    setEnableAdminWaGroupNotif(e.target.checked);
                  }}
                  className="h-4 w-4 rounded border-slate-300 accent-emerald-600 cursor-pointer"
                />
                <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Notif Grup Admin Aktif
                </span>
              </label>

              <div className="inline-flex items-center gap-2">
                <label
                  htmlFor="wa-delay-sec"
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap"
                >
                  Jeda Pesan 2:
                </label>
                <input
                  id="wa-delay-sec"
                  type="number"
                  min={15}
                  max={600}
                  value={waFollowupDelaySec}
                  onChange={(e) => {
                    markDirty();
                    setWaFollowupDelaySec(Number(e.target.value) || 60);
                  }}
                  className="w-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100"
                />
                <span className="text-xs text-slate-500">dtk</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetAllWaShort}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-3.5 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Terapkan Semua Format Ringkas Baru</span>
            </button>
          </section>

          {/* Template Group Selector + Editor + Live Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section className="lg:col-span-7 glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
              {/* 7 WA Categories */}
              <div className="flex flex-wrap gap-1.5">
                {WA_GROUP_OPTIONS.map((grp) => {
                  const active = activeWaGroup === grp.key;
                  return (
                    <button
                      key={grp.key}
                      type="button"
                      onClick={() => {
                        setActiveWaGroup(grp.key);
                        setActiveWaVariantIdx(0);
                      }}
                      className={`rounded-xl px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      {grp.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                <p className="text-xs text-slate-600 dark:text-slate-300 safe-wrap">
                  {activeWaMeta.desc}
                </p>
                <button
                  type="button"
                  onClick={handleResetActiveWaGroup}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Format Ringkas Default</span>
                </button>
              </div>

              {/* Variation switcher for multi-variant WA groups */}
              {activeWaMeta.isMulti && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {getActiveWaArray().map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveWaVariantIdx(idx)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums cursor-pointer ${
                          activeWaVariantIdx === idx
                            ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        Variasi {idx + 1}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {getActiveWaArray().length < 10 && (
                      <button
                        type="button"
                        onClick={() => {
                          const arr = getActiveWaArray();
                          const next = [...arr, currentWaText || DEFAULT_WA_TEMPLATES[0]];
                          setActiveWaArray(next);
                          setActiveWaVariantIdx(next.length - 1);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Tambah</span>
                      </button>
                    )}
                    {getActiveWaArray().length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const arr = getActiveWaArray();
                          const next = arr.filter((_, i) => i !== activeWaVariantIdx);
                          setActiveWaArray(next);
                          setActiveWaVariantIdx(Math.max(0, activeWaVariantIdx - 1));
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Quick Placeholder Inserter */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Klik Placeholder untuk Menyisipkan ke Posisi Kursor
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeWaMeta.quickTokens.map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() =>
                        insertTokenIntoTextarea(
                          waTextareaRef,
                          currentWaText,
                          updateCurrentWaText,
                          tok
                        )
                      }
                      className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/60 px-2 py-1 text-[11px] font-mono font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 cursor-pointer"
                    >
                      {tok}
                    </button>
                  ))}
                </div>
              </div>

              {/* Editor Textarea */}
              <div className="space-y-1.5">
                <textarea
                  ref={waTextareaRef}
                  rows={10}
                  value={currentWaText}
                  onChange={(e) => updateCurrentWaText(e.target.value)}
                  placeholder="Tulis format pesan WhatsApp di sini..."
                  className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-xs sm:text-sm leading-relaxed font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>
                    Format WA: <strong className="font-mono">*tebal*</strong> ·{' '}
                    <em className="font-mono">_miring_</em> ·{' '}
                    <span className="font-mono">~coret~</span>
                  </span>
                  <span>
                    {currentWaText.length} karakter ·{' '}
                    {currentWaText ? currentWaText.split('\n').length : 0} baris
                  </span>
                </div>
              </div>
            </section>

            {/* Right: Live WhatsApp Bubble Preview */}
            <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
              <div className="glass-surface rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <Eye className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Pratinjau Pesan WhatsApp</span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {renderedWaPreview.split('\n').length} baris · {renderedWaPreview.length} kar
                  </span>
                </div>

                {/* WhatsApp Chat Canvas */}
                <div className="rounded-2xl bg-[#e5ddd5] dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800">
                  <div className="ml-auto max-w-[95%] rounded-2xl rounded-tr-sm bg-[#dcf8c6] dark:bg-emerald-950/90 border border-emerald-200/70 dark:border-emerald-800 px-3.5 py-2.5 shadow-xs">
                    <p className="whitespace-pre-wrap break-words text-xs sm:text-[13px] leading-relaxed text-slate-900 dark:text-emerald-50">
                      {renderedWaPreview}
                    </p>
                    <p className="mt-1.5 text-right text-[10px] text-slate-500 dark:text-emerald-300/70 tabular-nums">
                      21:00 ✓✓
                    </p>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Contoh data: <strong>{SAMPLE_DONATUR.namaLengkap}</strong> (
                  {SAMPLE_DONATUR.idDonatur}, Rp 100.000/bln, {SAMPLE_DONATUR.domisili}).
                </p>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* ==================== SECTION 3: NOTIFIKASI EMAIL ==================== */}
      {section === 'email' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-7 glass-surface rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableEmailNotif}
                  onChange={(e) => {
                    markDirty();
                    setEnableEmailNotif(e.target.checked);
                  }}
                  className="h-4 w-4 rounded border-slate-300 accent-emerald-600 cursor-pointer"
                />
                <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                  Aktifkan Notifikasi Email Otomatis
                </span>
              </label>

              <button
                type="button"
                onClick={() => {
                  markDirty();
                  setEmailSenderName(DEFAULT_CONFIG.emailSenderName);
                  setEmailFooterNote(DEFAULT_EMAIL_FOOTER_NOTE);
                  setEmailDaftar({ ...DEFAULT_EMAIL_TEMPLATE_DAFTAR });
                  setEmailReminder({ ...DEFAULT_EMAIL_TEMPLATE_REMINDER });
                  onNotify('info', 'Template email dikembalikan ke default');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Email Default</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Nama Pengirim Email
                </label>
                <input
                  type="text"
                  value={emailSenderName}
                  onChange={(e) => {
                    markDirty();
                    setEmailSenderName(e.target.value);
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Catatan Footer Email
                </label>
                <input
                  type="text"
                  value={emailFooterNote}
                  onChange={(e) => {
                    markDirty();
                    setEmailFooterNote(e.target.value);
                  }}
                  placeholder="Email ini dikirim otomatis oleh sistem {lembaga}."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Email Template Switcher */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setActiveEmailTab('daftar')}
                className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                  activeEmailTab === 'daftar'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                Email Pendaftaran Donatur Baru
              </button>
              <button
                type="button"
                onClick={() => setActiveEmailTab('reminder')}
                className={`rounded-xl px-4 py-2 text-xs font-bold cursor-pointer ${
                  activeEmailTab === 'reminder'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                Email Pengingat Bulanan
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Subjek Email
                </label>
                <input
                  type="text"
                  value={activeEmailObj.subject}
                  onChange={(e) =>
                    setActiveEmailObj((prev) => ({ ...prev, subject: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  '{sapaan}',
                  '{nama}',
                  '{id_donatur}',
                  '{program}',
                  '{lembaga}',
                  '{domisili}',
                  '{nominal}',
                  '{bulan}',
                  '{tgl_pengingat}',
                  '{rekening}',
                  '{qris_note}',
                  '{link_konfirmasi}',
                  '{link_grup_section}',
                ].map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() =>
                      insertTokenIntoTextarea(
                        emailBodyRef,
                        activeEmailObj.body,
                        (v) => setActiveEmailObj((prev) => ({ ...prev, body: v })),
                        tok
                      )
                    }
                    className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-mono font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
                  >
                    {tok}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Isi Pesan Email
                </label>
                <textarea
                  ref={emailBodyRef}
                  rows={11}
                  value={activeEmailObj.body}
                  onChange={(e) =>
                    setActiveEmailObj((prev) => ({ ...prev, body: e.target.value }))
                  }
                  className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-xs sm:text-sm leading-relaxed font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Email Live Preview */}
          <aside className="lg:col-span-5 lg:sticky lg:top-20">
            <div className="glass-surface rounded-3xl overflow-hidden border border-slate-200/80 dark:border-slate-800">
              <div className="bg-emerald-800 px-5 py-4 text-white">
                <p className="text-sm font-bold">{emailSenderName || namaLembaga}</p>
                <p className="text-[11px] text-emerald-100/90">{tagline}</p>
              </div>
              <div className="p-5 space-y-3 bg-white dark:bg-slate-950">
                <div className="border-b border-slate-200 dark:border-slate-800 pb-3 space-y-1">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Kepada: <span className="font-semibold">{SAMPLE_DONATUR.email}</span>
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {renderedEmailPreview.subject}
                  </p>
                </div>
                <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  {renderedEmailPreview.body}
                </p>
                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 text-[11px] text-slate-500 dark:text-slate-400">
                  {renderedEmailPreview.footer}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ==================== SECTION 4: NOTIF OTOMATIS HARIAN & PANDUAN PLACEHOLDER ==================== */}
      {section === 'otomatis' && (
        <div className="space-y-5">
          {/* Health & Trigger Activation Panel */}
          <section className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Zap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Status &amp; Aktivasi Notifikasi Otomatis Harian</span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isSuperAdmin
                    ? 'Pastikan trigger Google Apps Script aktif dan terpasang agar laporan harian terkirim tepat waktu setiap hari.'
                    : 'Pastikan layanan pengiriman otomatis aktif agar laporan harian terkirim tepat waktu setiap hari.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleActivateTrigger()}
                  disabled={isSyncingTrigger}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-60 cursor-pointer"
                >
                  {isSyncingTrigger ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Zap className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isSyncingTrigger
                      ? 'Mengaktifkan...'
                      : isSuperAdmin
                      ? 'Aktifkan & Pasang Trigger Otomatis'
                      : 'Aktifkan Jadwal Otomatis'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestAutoReportNow()}
                  disabled={isRunningAutoNow}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 cursor-pointer"
                >
                  {isRunningAutoNow ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span>{isRunningAutoNow ? 'Mengirim...' : 'Tes Kirim Sekarang'}</span>
                </button>
              </div>
            </div>

            {/* 4 Clean Status Indicators */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 p-3.5 space-y-1">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Jadwal Harian
                </p>
                <p
                  className={`text-sm font-bold tabular-nums flex items-center gap-1.5 ${
                    autoReportConfig.enabled
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {autoReportConfig.enabled ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <Clock className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {autoReportConfig.enabled ? `Aktif · ${formattedScheduleTime}` : 'Nonaktif'}
                  </span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {autoReportConfig.days.includes('everyday')
                    ? 'Setiap Hari'
                    : `${autoReportConfig.days.length} hari dipilih`}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 p-3.5 space-y-1">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {isSuperAdmin ? 'Trigger Apps Script' : 'Layanan Otomatis'}
                </p>
                <p
                  className={`text-sm font-bold tabular-nums flex items-center gap-1.5 ${
                    health?.triggerInstalled
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {health?.triggerInstalled ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {health
                      ? health.triggerInstalled
                        ? isSuperAdmin
                          ? `Terpasang (${health.triggerCount} trigger)`
                          : 'Aktif & Siap'
                        : 'Belum Aktif'
                      : 'Belum Dicek'}
                  </span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {health
                    ? `Utama 5 mnt: ${health.recurringTriggerActive ? 'OK' : 'Off'} · Cadangan 10 mnt: ${health.dedicatedReportTriggerActive ? 'OK' : 'Off'}`
                    : 'Klik tombol aktivasi di atas'}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 p-3.5 space-y-1">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Kesiapan WA &amp; Tujuan
                </p>
                <p
                  className={`text-sm font-bold flex items-center gap-1.5 ${
                    health?.hasWaApiKey && health?.hasDestination
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {health?.hasWaApiKey && health?.hasDestination ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span className="truncate">
                    {health
                      ? !health.hasWaApiKey
                        ? isSuperAdmin
                          ? 'API Key WA Kosong'
                          : 'Koneksi WA Belum Siap'
                        : !health.hasDestination
                        ? 'Tujuan WA Kosong'
                        : 'Siap Kirim'
                      : 'Periksa Pengaturan'}
                  </span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Tujuan: {health?.effectiveDestinationLabel || autoReportConfig.targetLabel}
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 p-3.5 space-y-1">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Eksekusi Terakhir
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums truncate">
                  {autoReportConfig.lastRunAt || 'Belum pernah jalan'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {autoReportConfig.lastRunStatus ||
                    (health?.serverTimeWib ? `Waktu: ${health.serverTimeWib}` : 'Menunggu jadwal')}
                </p>
              </div>
            </div>

            {(health?.triggerError || (health && !health.triggerInstalled)) && (
              <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/40 p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div className="space-y-1">
                  <p className="font-bold">
                    {isSuperAdmin
                      ? health.triggerError
                        ? `Info Trigger: ${health.triggerError}`
                        : 'Trigger otomatis belum terpasang di Google Apps Script.'
                      : 'Pengiriman otomatis harian belum aktif.'}
                  </p>
                  <p className="leading-relaxed">
                    {isSuperAdmin ? (
                      <>
                        Klik tombol <strong>Aktifkan &amp; Pasang Trigger Otomatis</strong> di atas.
                        Bila muncul kendala izin Google, buka editor Apps Script lalu jalankan fungsi{' '}
                        <code className="font-mono font-bold">aktifkanNotifikasiOtomatis</code> 1 kali
                        dan setujui izin (Authorize).
                      </>
                    ) : (
                      <>
                        Klik tombol <strong>Aktifkan Jadwal Otomatis</strong> di atas, atau hubungi
                        Super Admin bila pengiriman otomatis masih belum aktif.
                      </>
                    )}
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Schedule & Report Template Editor */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <section className="lg:col-span-7 glass-surface rounded-3xl p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  Pengaturan Jadwal &amp; Template Rekap Harian
                </h3>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoReportConfig.enabled}
                    onChange={(e) => {
                      markDirty();
                      setAutoReportConfig((prev) => ({ ...prev, enabled: e.target.checked }));
                    }}
                    className="h-4 w-4 rounded accent-emerald-600 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Aktifkan Jadwal
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Jam Kirim (WIB)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={autoReportConfig.hour}
                      onChange={(e) => {
                        markDirty();
                        setAutoReportConfig((prev) => ({
                          ...prev,
                          hour: Number(e.target.value),
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100"
                    >
                      {Array.from({ length: 24 }, (_, h) => (
                        <option key={h} value={h}>
                          {String(h).padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                    <span className="font-bold text-slate-500">:</span>
                    <select
                      value={autoReportConfig.minute}
                      onChange={(e) => {
                        markDirty();
                        setAutoReportConfig((prev) => ({
                          ...prev,
                          minute: Number(e.target.value),
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100"
                    >
                      {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((m) => (
                        <option key={m} value={m}>
                          {String(m).padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Jenis Rekap
                  </label>
                  <select
                    value={autoReportConfig.reportType}
                    onChange={(e) => {
                      markDirty();
                      setAutoReportConfig((prev) => ({
                        ...prev,
                        reportType: e.target.value as ReportTypeKey,
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {REPORT_TYPE_LABELS.map((rt) => (
                      <option key={rt.key} value={rt.key}>
                        {rt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Format Kirim
                  </label>
                  <select
                    value={autoReportConfig.sendMode}
                    onChange={(e) => {
                      markDirty();
                      setAutoReportConfig((prev) => ({
                        ...prev,
                        sendMode: e.target.value === 'text' ? 'text' : 'image_caption',
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
                  >
                    <option value="image_caption">1 Pesan: Grafik + Caption</option>
                    <option value="text">Teks Saja</option>
                  </select>
                </div>
              </div>

              {/* Hari Aktif */}
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Hari Aktif</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      markDirty();
                      setAutoReportConfig((prev) => ({ ...prev, days: ['everyday'] }));
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      autoReportConfig.days.includes('everyday')
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Setiap Hari
                  </button>
                  {DAY_OPTIONS.map((d) => {
                    const selected =
                      autoReportConfig.days.includes('everyday') ||
                      autoReportConfig.days.includes(d.code);
                    return (
                      <button
                        key={d.code}
                        type="button"
                        onClick={() => handleToggleDay(d.code)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                          selected
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tujuan Pengiriman */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Tujuan Pengiriman WA
                </label>
                <select
                  value={autoReportConfig.targetDestination}
                  onChange={(e) => {
                    markDirty();
                    const dest = e.target.value;
                    const found = reportTargets.find((t) => t.destination === dest);
                    setAutoReportConfig((prev) => ({
                      ...prev,
                      targetDestination: dest,
                      targetLabel: dest
                        ? found?.label || dest
                        : config.adminWaGroupName || 'Grup WA Admin Utama',
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
                >
                  <option value="">
                    Grup WA Admin Utama ({config.adminWaGroupName || 'Default Pengaturan'})
                  </option>
                  {reportTargets.map((t) => (
                    <option key={t.id} value={t.destination}>
                      {t.label} ({t.destination})
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
                  <input
                    type="text"
                    value={newTargetLabel}
                    onChange={(e) => setNewTargetLabel(e.target.value)}
                    placeholder="Label tujuan baru (mis. Grup Pimpinan)"
                    className="sm:col-span-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={newTargetDest}
                    onChange={(e) => setNewTargetDest(e.target.value)}
                    placeholder="ID Grup (...g.us) atau 628xxx"
                    className="sm:col-span-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={handleAddReportTarget}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 dark:bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
              </div>

              {/* Editor Template Pesan Rekap */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Template Pesan Rekap (
                    {REPORT_TYPE_LABELS.find((r) => r.key === autoReportConfig.reportType)?.label})
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      markDirty();
                      setReportTemplates((prev) => ({
                        ...prev,
                        [autoReportConfig.reportType]:
                          DEFAULT_REPORT_TEMPLATES[autoReportConfig.reportType],
                      }));
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-emerald-700 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset Template Ini</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    '{judul}',
                    '{lembaga}',
                    '{periode}',
                    '{waktu_cetak}',
                    '{dana_valid_hari_ini}',
                    '{trx_hari_ini}',
                    '{donatur_baru_hari_ini}',
                    '{total_valid_bulan}',
                    '{donatur_aktif}',
                    '{kepatuhan_pct}',
                    '{rincian}',
                  ].map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() =>
                        insertTokenIntoTextarea(
                          reportTextareaRef,
                          reportTemplates[autoReportConfig.reportType] || '',
                          (v) => {
                            markDirty();
                            setReportTemplates((prev) => ({
                              ...prev,
                              [autoReportConfig.reportType]: v,
                            }));
                          },
                          tok
                        )
                      }
                      className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-mono font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
                    >
                      {tok}
                    </button>
                  ))}
                </div>

                <textarea
                  ref={reportTextareaRef}
                  rows={10}
                  value={reportTemplates[autoReportConfig.reportType] || ''}
                  onChange={(e) => {
                    markDirty();
                    setReportTemplates((prev) => ({
                      ...prev,
                      [autoReportConfig.reportType]: e.target.value,
                    }));
                  }}
                  className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3.5 text-xs leading-relaxed font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </section>

            {/* Right: Preview Rekap */}
            <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
              <div className="glass-surface rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <ImageIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Pratinjau Pesan Harian</span>
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {autoReportConfig.sendMode === 'image_caption'
                      ? 'Grafik + Caption (1 pesan)'
                      : 'Teks Saja'}
                  </span>
                </div>

                <div className="rounded-2xl bg-[#e5ddd5] dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800">
                  <div className="ml-auto max-w-[96%] rounded-2xl rounded-tr-sm bg-[#dcf8c6] dark:bg-emerald-950/90 border border-emerald-200/70 dark:border-emerald-800 p-3 shadow-xs space-y-2">
                    {autoReportConfig.sendMode === 'image_caption' && (
                      <div className="rounded-xl bg-emerald-700/15 dark:bg-emerald-900/50 border border-emerald-500/20 px-3 py-4 text-center text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                        [Gambar Grafik Rekap Terlampir Otomatis]
                      </div>
                    )}
                    <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-900 dark:text-emerald-50">
                      {renderReportPreviewSample(
                        reportTemplates[autoReportConfig.reportType] || '',
                        autoReportConfig.reportType,
                        previewConfig
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* ==================== PANDUAN LENGKAP PLACEHOLDER & PERSONALISASI (SELALU TERSEDIA) ==================== */}
      <section className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
              <BookOpen className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Panduan Lengkap Placeholder &amp; Personalisasi
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Ketik kode dalam kurung kurawal{' '}
                <code className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                  {'{seperti_ini}'}
                </code>{' '}
                agar sistem otomatis menggantinya dengan data donatur, lembaga, atau angka rekap
                nyata saat pesan dikirim. Klik tombol salin pada placeholder mana pun.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/80 dark:border-sky-900/70 bg-sky-50/70 dark:bg-sky-950/30 p-3.5 flex items-start gap-2.5 text-xs text-sky-900 dark:text-sky-200">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
          <div className="space-y-1 leading-relaxed">
            <p className="font-bold">Cara Mengatur Personalisasi dengan Benar:</p>
            <p>
              1. Gunakan huruf kecil persis seperti di tabel (misalnya{' '}
              <code className="font-mono font-bold">{'{nama}'}</code>, bukan{' '}
              <code className="font-mono">{'{Nama}'}</code>). 2. Untuk WhatsApp, bungkus teks dengan{' '}
              <code className="font-mono font-bold">*bintang*</code> agar cetak tebal dan{' '}
              <code className="font-mono font-bold">_garis bawah_</code> agar miring (contoh:{' '}
              <code className="font-mono">*{'{nominal}'}*</code> → <strong>Rp 100.000</strong>). 3.
              Khusus <code className="font-mono font-bold">{'{link_grup_section}'}</code> dan{' '}
              <code className="font-mono font-bold">{'{qris_note}'}</code>, sistem otomatis
              mengosongkannya jika fitur Grup WA / QRIS sedang nonaktif agar pesan tetap rapi.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {PLACEHOLDER_GUIDE.map((group) => (
            <div
              key={group.id}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/50 overflow-hidden"
            >
              <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80">
                <p className="text-xs font-bold text-slate-900 dark:text-white">{group.title}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{group.subtitle}</p>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-72 overflow-y-auto">
                {group.items.map((item) => {
                  const isCopied = copiedToken === item.token;
                  return (
                    <div
                      key={item.token}
                      className="px-4 py-2 flex items-center justify-between gap-2 hover:bg-emerald-50/40 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="rounded-md bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200/80 dark:border-emerald-800 px-1.5 py-0.5 text-[11px] font-mono font-bold text-emerald-800 dark:text-emerald-300">
                            {item.token}
                          </code>
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {item.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          Contoh: {item.example}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopyToken(item.token)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-400 shrink-0 cursor-pointer"
                        title={`Salin ${item.token}`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span className="text-emerald-700 dark:text-emerald-400">Disalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Salin</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
