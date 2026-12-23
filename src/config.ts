import {
  AdminAkses,
  AdminTabKey,
  AutoReportScheduleConfig,
  EmailTemplateItem,
  LembagaConfig,
  Panitia,
  ReportTemplatesMap,
} from './types';

export const DEFAULT_WAGATE_BASE_URL = 'https://api.wa.wadahdigital.web.id';

/** Menu default yang diizinkan untuk role Admin (Super Admin dapat mengubah show/hide kapan saja) */
export const DEFAULT_ADMIN_MENUS: AdminTabKey[] = [
  'dashboard',
  'donatur',
  'konfirmasi',
  'verifikasi',
  'mutasi',
  'perangkat_wa',
  'obrolan_wa',
  'broadcast',
  'grup_wa',
  'riwayat_notifikasi',
  'teks_notifikasi',
];

/** Semua menu yang bisa diatur show/hide untuk Admin (tidak termasuk akses_admin yg khusus Super Admin) */
export const CONFIGURABLE_ADMIN_MENUS: {
  key: AdminTabKey;
  label: string;
  group: 'utama' | 'wa';
  description: string;
}[] = [
  { key: 'dashboard', label: 'Dashboard', group: 'utama', description: 'Ringkasan dana, grafik perkembangan & laporan' },
  { key: 'donatur', label: 'Data Donatur', group: 'utama', description: 'Daftar donatur tetap, tambah data & ekspor CSV' },
  { key: 'konfirmasi', label: 'Konfirmasi Donasi', group: 'utama', description: 'Input konfirmasi donasi atas nama donatur' },
  { key: 'verifikasi', label: 'Verifikasi Bukti', group: 'utama', description: 'Validasi bukti transfer donasi masuk' },
  { key: 'mutasi', label: 'Mutasi Donasi', group: 'utama', description: 'Riwayat mutasi dana masuk & ekspor CSV' },
  { key: 'perangkat_wa', label: 'Perangkat WA', group: 'wa', description: 'Tambah, ubah & tautkan WhatsApp via QR / Kode 8 Digit' },
  { key: 'obrolan_wa', label: 'Obrolan WA', group: 'wa', description: 'Pantau pesan masuk & balas langsung ke donatur' },
  { key: 'broadcast', label: 'Broadcast WA', group: 'wa', description: 'Kirim pesan massal, lampirkan flyer & catatan japri' },
  { key: 'grup_wa', label: 'Grup WA Donatur', group: 'wa', description: 'Pantau keanggotaan & undang donatur ke grup WA' },
  { key: 'riwayat_notifikasi', label: 'Antrean Notifikasi', group: 'wa', description: 'Pantau pesan proses, tertunda, gagal & kontrol draf' },
  { key: 'teks_notifikasi', label: 'Format Pesan & Teks', group: 'wa', description: 'Atur teks tampilan, format WA, Email & jadwal otomatis' },
];

/**
 * URL layanan sinkronisasi data default.
 */
export const DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycbza8ngK4Wtqqw9vtAH96d-LejP2mp9KNXvUQVrFg77WGCKooQCEbgfxEyozSQ38FP72nA/exec';

export const APP_BRAND_NAME = 'DAIKITA — Dakwah Pelosok';
export const APP_PROGRAM_FOCUS = 'Dakwah Pelosok';
export const APP_TAGLINE = 'Dukungan Amal Infak, Kuatkan Ikhtiar, Teguhkan Amanah.';
export const APP_PUBLIC_URL = 'https://dakwahpelosok.web.id/';
export const APP_BAYAR_URL = 'https://dakwahpelosok.web.id/#/bayar';
export const APP_ADMIN_URL = 'https://dakwahpelosok.web.id/#/admin';
export const DEFAULT_LOGO_URL = 'https://lh3.googleusercontent.com/d/1OOSQydygv0K9SNcQUXQTqQyduW57mv4Y';
export const DEFAULT_BROWSER_TITLE_FORMAT = '{program} - {halaman}';
export const DEFAULT_PUBLIC_DAFTAR_TITLE = 'Pendaftaran Donatur Tetap {program}';
export const DEFAULT_PUBLIC_DAFTAR_SUBTITLE =
  '{tagline} Masukkan nomor WhatsApp aktif Anda terlebih dahulu untuk memulai pendaftaran atau mengecek data kepesertaan Anda.';
export const DEFAULT_PUBLIC_BAYAR_TITLE = 'Konfirmasi Penyaluran Donasi';
export const DEFAULT_PUBLIC_BAYAR_SUBTITLE =
  'Masukkan nomor WhatsApp terdaftar untuk mengunggah bukti transfer, melihat status verifikasi, dan memantau rekap donasi per bulan.';
export const DEFAULT_ADMIN_LOGIN_TITLE = 'Masuk Admin';
export const DEFAULT_ADMIN_LOGIN_SUBTITLE =
  'Masukkan nomor HP / WhatsApp yang telah didaftarkan sebagai pengelola {lembaga}.';
export const DEFAULT_EMAIL_FOOTER_NOTE = 'Email ini dikirim otomatis oleh sistem {lembaga}.';

/** Bulan awal pencatatan pembayaran donasi */
export const PROGRAM_START_YM = '2026-11';
/** Batas awal tanggal transfer yang diperbolehkan */
export const TRANSFER_MIN_DATE = '2026-01-01';

export const DEFAULT_SCREEN_WIDTH_PCT = 95;

export const STORAGE_KEYS = {
  GAS_URL: 'donatur_rutin_gas_url_v1',
  LOCAL_DATA: 'donatur_rutin_local_sandbox_v1',
  THEME_PREF: 'daikita_theme_pref_v1',
  SCREEN_WIDTH: 'daikita_screen_width_pct_v1',
  PUBLIC_CONFIG_CACHE: 'daikita_public_config_cache_v1',
} as const;

/**
 * Template WA Pesan 1: Notifikasi Awal Pendaftaran Donatur Baru (ringkas & padat, rotasi anti-spam)
 */
export const DEFAULT_WA_TEMPLATES: string[] = [
  `Assalamu'alaikum {sapaan} *{nama}* 🌟
Alhamdulillah, terdaftar sbg Donatur Tetap *{program}* ({lembaga}).

ID: *{id_donatur}* · Komitmen: *{nominal}/bln* (Tgl {tgl_pengingat})
Rekening:
{rekening}
{qris_note}

Konfirmasi: {link_konfirmasi}
{link_grup_section}
_Jazakumullahu khairan, semoga berkah & jadi amal jariyah._`,

  `Bismillah, Assalamu'alaikum {sapaan} *{nama}*.
Pendaftaran Donatur Tetap *{program}* di *{lembaga}* telah tercatat.

ID: *{id_donatur}* · Komitmen: *{nominal}/bln* (Tgl {tgl_pengingat})
Rekening resmi:
{rekening}
{qris_note}

Konfirmasi bukti: {link_konfirmasi} atau balas pesan ini.
{link_grup_section}
_Syukran wa jazakumullahu khairan._`,

  `Assalamu'alaikum {sapaan} *{nama}*, terima kasih bergabung bersama *{lembaga}* (*{program}*).

ID: *{id_donatur}* · Komitmen: *{nominal}/bln* (Pengingat tgl {tgl_pengingat})
Rekening:
{rekening}
{qris_note}

Konfirmasi transfer: {link_konfirmasi}
{link_grup_section}
_Barakallahu fiikum, semoga menjadi pahala jariyah._`,
];

/**
 * Template WA Pesan 2: Arahan Save Nomor + Tautan Grup WA (ringkas, jeda 1 menit setelah daftar)
 */
export const DEFAULT_WA_FOLLOWUP_TEMPLATES: string[] = [
  `Assalamu'alaikum {sapaan} *{nama}*, mohon *simpan (save) nomor WA ini* dgn nama *{lembaga}* agar tautan konfirmasi & info *{program}* langsung bisa diklik.
{link_grup_section}
_Syukran, balas pesan ini kapan saja bila perlu bantuan._`,

  `Izin mengingatkan {sapaan} *{nama}* 😊 Silakan *save nomor resmi {lembaga}* ini agar pengingat bulanan & tautan web konfirmasi dapat diklik langsung.
{link_grup_section}
_Jazakumullahu khairan._`,

  `Halo {sapaan} *{nama}*, silakan *simpan nomor {lembaga}* di kontak HP agar gambar QRIS, pengingat *{program}*, & tautan grup tampil utuh.
{link_grup_section}
_Barakallahu fiikum._`,
];

/**
 * Template WA Pengingat / Reminder Bulanan (ringkas & langsung ke inti, siap disertai gambar QRIS)
 */
export const DEFAULT_WA_REMINDER_TEMPLATES: string[] = [
  `Assalamu'alaikum {sapaan} *{nama}* 🌿
Pengingat donasi tetap *{program}* periode *{bulan}* sebesar *{nominal}* ({lembaga}).

Rekening:
{rekening}
{qris_note}

Konfirmasi: {link_konfirmasi} atau balas pesan ini.
_Jazakumullahu khairan, semoga Allah lapangkan rezeki {sapaan}._`,

  `Bismillah, Assalamu'alaikum {sapaan} *{nama}*.
Izin mengingatkan komitmen donasi *{program}* bulan *{bulan}* (*{nominal}*).

Salurkan via:
{rekening}
{qris_note}

Konfirmasi transfer: {link_konfirmasi}
_Syukran wa jazakumullahu khairan._`,

  `Assalamu'alaikum {sapaan} *{nama}*, waktu kebaikan bulan *{bulan}* telah tiba.
Komitmen donasi *{program}*: *{nominal}* ({lembaga}).

Rekening:
{rekening}
{qris_note}

Konfirmasi: {link_konfirmasi} / japri nomor ini.
_Barakallahu fiikum._`,
];

/**
 * Template WA Khusus Ajakan Donatur Baru (ringkas, dapat ditambah-tambah & dirotasi)
 */
export const DEFAULT_WA_INVITE_TEMPLATES: string[] = [
  `Assalamu'alaikum {sapaan} *{nama}* 🌿
Izin mengajak {sapaan} ikut amal jariyah *Donatur Tetap {program}* bersama *{lembaga}* (komitmen fleksibel mulai {nominal}/bln).

Daftar 1 menit:
{link_daftar}

_Jazakumullahu khairan atas perhatian & doanya._`,

  `Bismillah, Assalamu'alaikum {sapaan} *{nama}*.
Mari kuatkan perjuangan para da'i di pedalaman lewat program *{program}* (*{lembaga}*).

Daftar Donatur Tetap: {link_daftar}
Rekening langsung:
{rekening}
{qris_note}

_Semoga menjadi pahala jariyah yg terus mengalir. Aamiin._`,

  `Assalamu'alaikum {sapaan} *{nama}* 😊
Kami dari *{lembaga}* mengundang {sapaan} bergabung sbg *Donatur Tetap {program}* (pengingat rutin & laporan transparan).

Klik daftar: {link_daftar}
_Barakallahu fiikum, balas pesan ini bila ada pertanyaan._`,
];

/**
 * Template WA Notifikasi Grup Admin: Donatur Baru (ringkas & dapat diedit)
 */
export const DEFAULT_WA_ADMIN_REGISTER_TEMPLATE = `*[Donatur Baru] {brand}*
Nama: *{nama}* ({id_donatur})
WA: {no_wa} · {domisili}
Komitmen: *{nominal}/bln* (Tgl {tgl_pengingat}) · Grup: {minat_grup}
Panel: {link_admin}`;

/**
 * Template WA Notifikasi Grup Admin: Konfirmasi Pembayaran Masuk (ringkas & dapat diedit)
 */
export const DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE = `*[Konfirmasi Donasi] {brand}*
{jenis_donatur}: *{nama}* ({id_donatur})
Nominal: *{nominal}* · Periode: {bulan}
Tgl Transfer: {tanggal_transfer} · {bank_tujuan}
Bukti: {link_bukti}
Verifikasi: {link_admin}`;

/**
 * 1 Template Email Khusus Pendaftaran Awal
 */
export const DEFAULT_EMAIL_TEMPLATE_DAFTAR: EmailTemplateItem = {
  subject: 'Selamat Bergabung di {lembaga} — Donatur Tetap {program} ({id_donatur})',
  body: `Assalamu'alaikum Warahmatullahi Wabarakatuh,

Yth. {sapaan} {nama},

Terima kasih telah bergabung sebagai Donatur Tetap Program {program} bersama {lembaga}.

Rincian Data Donatur:
• ID Donatur: {id_donatur}
• Nama Lengkap: {nama}
• Domisili: {domisili}
• Komitmen Bulanan: {nominal} / bulan (Pengingat tgl {tgl_pengingat})

Rekening resmi penyaluran:
{rekening}
{qris_note}

Konfirmasi bukti transfer: {link_konfirmasi}
{link_grup_section}
Jazakumullahu khairan, semoga Allah membalas dengan keberkahan rezeki dan pahala jariyah.

Wassalamu'alaikum Warahmatullahi Wabarakatuh,
{lembaga}`,
};

/**
 * 1 Template Email Khusus Pengingat / Reminder Bulanan
 */
export const DEFAULT_EMAIL_TEMPLATE_REMINDER: EmailTemplateItem = {
  subject: 'Pengingat Donasi Tetap {program} ({bulan}) — {lembaga}',
  body: `Assalamu'alaikum Warahmatullahi Wabarakatuh,

Yth. {sapaan} {nama},

Izin menyampaikan pengingat rutin donasi tetap {program} periode {bulan} sebesar {nominal} bersama {lembaga}.

Rekening resmi penyaluran:
{rekening}
{qris_note}

Konfirmasi bukti transfer: {link_konfirmasi}

Jazakumullahu khairan, semoga Allah lapangkan rezeki dan berkahi keluarga {sapaan}.

Wassalamu'alaikum Warahmatullahi Wabarakatuh,
{lembaga}`,
};

export const DEFAULT_EMAIL_TEMPLATES: EmailTemplateItem[] = [
  DEFAULT_EMAIL_TEMPLATE_DAFTAR,
  DEFAULT_EMAIL_TEMPLATE_REMINDER,
];

/**
 * Template Konfirmasi Manual Penyaluran Donasi via WhatsApp ke Admin / Call Center (ringkas)
 */
export const DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE = `Assalamu'alaikum Admin {lembaga}, konfirmasi donasi *{program}*:
Nama: *{nama}* ({id_donatur})
Periode: *{bulan}* · Tgl: {tanggal_transfer}
Nominal: *{nominal}*
Bukti: {link_bukti}
Mohon diverifikasi. Jazakumullahu khairan.`;

export const DEFAULT_REPORT_TEMPLATES: ReportTemplatesMap = {
  ringkasan_utama: `*{judul}*
*{lembaga}*
Periode: {periode} | {waktu_cetak}

*Capaian Hari Ini ({tanggal_hari_ini})*
• Dana Masuk Valid: *{dana_valid_hari_ini}* ({trx_hari_ini} trx)
• Donatur Tetap Baru: *+{donatur_baru_hari_ini} donatur*

*Rekap Bulan {periode}*
• Dana Masuk Valid: *{total_valid_bulan}* ({jumlah_trx_bulan} trx)
  - Donatur Tetap: {valid_tetap_bulan}
  - Tambahan/Umum: {valid_tambahan_bulan}
• Menunggu Verifikasi: {pending_bulan}
• Donatur Aktif: *{donatur_aktif}* / {total_donatur} (+{donatur_baru_bulan} baru)
• Potensi Komitmen: {potensi_bulanan}/bln
• Kepatuhan Bayar: *{kepatuhan_pct}* ({orang_berdonasi_bulan} donatur)

*Akumulasi Seluruh Periode*
• Total Dana Valid: *{total_valid_semua}* ({jumlah_trx_semua} trx)
• Grup WA Donatur: {sudah_grup_wa} gabung · {belum_grup_wa} belum`,

  dana_masuk: `*{judul}*
*{lembaga}*
Filter: {periode} | {waktu_cetak}

• Dana Valid Hari Ini: *{dana_valid_hari_ini}* ({trx_hari_ini} trx)
• Dana Valid Bulan Ini: *{total_valid_bulan}* ({jumlah_trx_bulan} trx)
• Akumulasi Dana Valid: *{total_valid_semua}*

*Rincian Dana Masuk Valid (Tgl Konfirmasi):*
{rincian}`,

  pertambahan_donatur: `*{judul}*
*{lembaga}*
Filter: {periode} | {waktu_cetak}

• Donatur Baru Hari Ini: *+{donatur_baru_hari_ini}*
• Donatur Baru Bulan Ini: *+{donatur_baru_bulan}*
• Total Donatur Aktif: *{donatur_aktif}* / {total_donatur} terdaftar
• Potensi Komitmen Aktif: *{potensi_bulanan}/bln*

*Rincian Pertambahan Donatur:*
{rincian}`,

  komitmen_nominal: `*{judul}*
*{lembaga}*
Filter: {periode} | {waktu_cetak}

• Total Donatur Aktif: *{donatur_aktif}* donatur
• Total Potensi Bulanan: *{potensi_bulanan}/bln*

*Sebaran Komitmen Nominal:*
{rincian}`,

  sebaran_wilayah: `*{judul}*
*{lembaga}*
Filter: {periode} | {waktu_cetak}

• Total Donatur Tercatat: *{total_donatur}* ({donatur_aktif} aktif)

*Rincian Sebaran Wilayah:*
{rincian}`,
};

export const DEFAULT_AUTO_REPORT_CONFIG: AutoReportScheduleConfig = {
  enabled: false,
  hour: 21,
  minute: 0,
  days: ['everyday'],
  reportType: 'ringkasan_utama',
  sendMode: 'image_caption',
  targetDestination: '',
  targetLabel: 'Grup WA Admin Utama',
  lastRunDate: '',
  lastRunAt: '',
  lastRunStatus: '',
};

export const DEFAULT_CONFIG: LembagaConfig = {
  namaLembaga: 'DAIKITA — Dakwah Pelosok',
  appBrandName: APP_BRAND_NAME,
  appProgramFocus: APP_PROGRAM_FOCUS,
  tagline: APP_TAGLINE,
  logoUrl: DEFAULT_LOGO_URL,
  faviconUrl: '',
  browserTitleFormat: DEFAULT_BROWSER_TITLE_FORMAT,
  publicDaftarTitle: DEFAULT_PUBLIC_DAFTAR_TITLE,
  publicDaftarSubtitle: DEFAULT_PUBLIC_DAFTAR_SUBTITLE,
  publicBayarTitle: DEFAULT_PUBLIC_BAYAR_TITLE,
  publicBayarSubtitle: DEFAULT_PUBLIC_BAYAR_SUBTITLE,
  adminLoginTitle: DEFAULT_ADMIN_LOGIN_TITLE,
  adminLoginSubtitle: DEFAULT_ADMIN_LOGIN_SUBTITLE,
  qrisUrl: '',
  qrisMerchantName: 'DAIKITA — Dakwah Pelosok',
  showQris: true,
  showRekening: true,
  defaultNominal: 50000,
  defaultTglPengingat: 5,
  catatanPembayaran:
    'Penyaluran donasi tetap Dakwah Pelosok hanya melalui rekening resmi atau QRIS lembaga.',
  infoRekening: [
    {
      bank: 'BSI (Bank Syariah Indonesia)',
      nomor: '7777767407',
      atasNama: 'LAJNAH DAI',
    },
  ],
  enableWaNotif: true,
  waProvider: 'rechat',
  waEndpointUrl: 'https://www.rechat.id/api/v1/messages',
  waApiKey: '',
  wagateBaseUrl: DEFAULT_WAGATE_BASE_URL,
  wagateApiToken: '',
  wagateDefaultSessionId: '',
  wagateConfigured: false,
  adminDefaultMenus: DEFAULT_ADMIN_MENUS,
  waTemplates: DEFAULT_WA_TEMPLATES,
  waFollowupTemplates: DEFAULT_WA_FOLLOWUP_TEMPLATES,
  waFollowupDelaySec: 60,
  waReminderTemplates: DEFAULT_WA_REMINDER_TEMPLATES,
  waInviteTemplates: DEFAULT_WA_INVITE_TEMPLATES,
  waAdminRegisterTemplate: DEFAULT_WA_ADMIN_REGISTER_TEMPLATE,
  waAdminPaymentTemplate: DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE,
  showWaGroupPublic: true,
  waGroupName: 'Donatur Tetap DAIKITA — Dakwah Pelosok',
  waGroupLink: '',
  waGroupId: '',
  callCenterWa: '',
  callCenterLabel: 'Call Center Admin DAIKITA',
  waManualConfirmTemplate: DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE,
  enableAdminWaGroupNotif: false,
  adminWaGroupName: 'Grup Admin DAIKITA — Dakwah Pelosok',
  adminWaGroupLink: '',
  adminWaGroupId: '',
  enableEmailNotif: true,
  emailSenderAlias: 'lajnahdai.dpp@gmail.com',
  emailSenderName: 'DAIKITA — Dakwah Pelosok',
  emailFooterNote: DEFAULT_EMAIL_FOOTER_NOTE,
  emailTemplateDaftar: DEFAULT_EMAIL_TEMPLATE_DAFTAR,
  emailTemplateReminder: DEFAULT_EMAIL_TEMPLATE_REMINDER,
  emailTemplates: DEFAULT_EMAIL_TEMPLATES,
  reportTemplates: DEFAULT_REPORT_TEMPLATES,
  reportTargets: [],
  autoReportConfig: DEFAULT_AUTO_REPORT_CONFIG,
};

export const DEFAULT_PANITIA: Panitia[] = [];

export const DEFAULT_ADMIN_AKSES: AdminAkses[] = [
  {
    noWa: '6281100000001',
    nama: 'Super Admin DAIKITA',
    role: 'Super Admin',
    status: 'Aktif',
    catatan: 'Super Admin bawaan (Mode Lokal)',
  },
  {
    noWa: '6281100000002',
    nama: 'Admin Operasional',
    role: 'Admin',
    status: 'Aktif',
    catatan: 'Admin bawaan (Mode Lokal)',
  },
];
