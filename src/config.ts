import {
  AdminAkses,
  AutoReportScheduleConfig,
  EmailTemplateItem,
  LembagaConfig,
  Panitia,
  ReportTemplatesMap,
} from './types';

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
 * Template WA Pesan 1: Notifikasi Awal Pendaftaran Donatur Baru (rotasi anti-spam)
 */
export const DEFAULT_WA_TEMPLATES: string[] = [
  `Assalamu'alaikum Warahmatullahi Wabarakatuh.

Ahlan wa sahlan {sapaan} *{nama}*,
Terima kasih telah bergabung sebagai Donatur Tetap *Dakwah Pelosok* di *{lembaga}*.

*Rincian Data Donatur:*
• ID Donatur: *{id_donatur}*
• Nama Lengkap: {nama}
• Jenis Kelamin: {jenis_kelamin}
• Domisili: {domisili}
• Komitmen Bulanan: *{nominal}*
• Jadwal Pengingat: Setiap tanggal {tgl_pengingat}

Penyaluran donasi dapat melalui rekening resmi:
{rekening}
{qris_note}

Konfirmasi bukti transfer dapat dikirim melalui web:
{link_konfirmasi}
atau melalui japri admin via nomor ini.
{link_grup_section}
_Syukran wa jazakumullahu khairan._
_Semoga Allah membalas dengan keberkahan rezeki dan pahala jariyah yang terus mengalir._
_Aamiin._`,

  `Bismillah, Assalamu'alaikum Warahmatullahi Wabarakatuh {sapaan} *{nama}*.

Alhamdulillah, pendaftaran Donatur Tetap *Dakwah Pelosok* di *{lembaga}* telah resmi tercatat.

*Rincian Data Donatur:*
- ID Donatur: *{id_donatur}*
- Nama: {nama}
- Jenis Kelamin: {jenis_kelamin}
- Wilayah: {domisili}
- Komitmen Bulanan: *{nominal} / bulan*
- Pengingat Rutin: Tanggal {tgl_pengingat} setiap bulan

Salurkan donasi melalui rekening resmi berikut:
{rekening}
{qris_note}

Konfirmasi bukti transfer dapat dikirim melalui web:
{link_konfirmasi}
atau melalui japri admin via nomor ini.
{link_grup_section}
_Syukran wa jazakumullahu khairan._
_Semoga Allah membalas dengan keberkahan rezeki dan pahala jariyah yang terus mengalir._
_Aamiin._`,

  `Assalamu'alaikum Warahmatullahi Wabarakatuh {sapaan} *{nama}*

Terima kasih atas kepercayaan {sapaan} mendukung program *Dakwah Pelosok* bersama *{lembaga}*.

*Detail Kepesertaan Donatur:*
• ID Donatur: *{id_donatur}*
• Nama Lengkap: {nama}
• Jenis Kelamin: {jenis_kelamin}
• Domisili: {domisili}
• Nominal Komitmen: *{nominal}*
• Tanggal Pengingat: Setiap tanggal {tgl_pengingat}

Rekening Resmi:
{rekening}
{qris_note}

Konfirmasi bukti transfer dapat dikirim melalui web:
{link_konfirmasi}
atau melalui japri admin via nomor ini.
{link_grup_section}
_Syukran wa jazakumullahu khairan._
_Semoga Allah membalas dengan keberkahan rezeki dan pahala jariyah yang terus mengalir._
_Aamiin._`,
];

/**
 * Template WA Pesan 2: Arahan Save Nomor + Tautan Grup WA (dikirim otomatis dengan jeda 1 menit setelah daftar)
 */
export const DEFAULT_WA_FOLLOWUP_TEMPLATES: string[] = [
  `Assalamu'alaikum {sapaan} *{nama}*,

Mohon berkenan untuk *menyimpan (save) nomor WhatsApp ini* di kontak {sapaan} dengan nama *{lembaga}*.

Dengan menyimpan nomor ini:
• Tautan konfirmasi & tautan grup di pesan ini dapat langsung diklik
• Notifikasi pengingat rutin & informasi program *Dakwah Pelosok* dapat diterima dengan lancar
• {sapaan} dapat langsung japri admin di nomor ini kapan saja
{link_grup_section}
_Syukran wa jazakumullahu khairan._`,

  `Bismillah, izin mengingatkan kembali {sapaan} *{nama}* 😊

Agar tautan web konfirmasi & tautan grup dapat diklik dan {sapaan} selalu menerima notifikasi pengingat rutin serta info program *Dakwah Pelosok*, silakan *simpan nomor ini* di buku kontak HP {sapaan} (contoh: *DAIKITA — Dakwah Pelosok*).
{link_grup_section}
Jika ada pertanyaan atau konfirmasi transfer, silakan balas langsung pesan ini ya {sapaan}.
_Jazakumullahu khairan._`,

  `Halo {sapaan} *{nama}*, satu langkah kecil agar komunikasi kita semakin lancar:

Silakan *save nomor resmi {lembaga}* ini di kontak HP {sapaan}. Dengan begitu, gambar QRIS, pengingat bulanan, serta update program *Dakwah Pelosok* akan tampil utuh dan tautannya langsung bisa dibuka.
{link_grup_section}
_Barakallahu fiikum, terima kasih banyak {sapaan}._`,
];

/**
 * Template WA Pengingat / Reminder Bulanan (ringkas tanpa rincian data daftar, siap disertai gambar QRIS)
 */
export const DEFAULT_WA_REMINDER_TEMPLATES: string[] = [
  `Assalamu'alaikum Warahmatullahi Wabarakatuh, {sapaan} *{nama}*.

Semoga {sapaan} sekeluarga senantiasa dalam kesehatan dan lindungan Allah.

Izin menyampaikan pengingat rutin donasi *Dakwah Pelosok* untuk periode *{bulan}* sebesar *{nominal}* melalui *{lembaga}*.

Penyaluran dapat melalui rekening resmi:
{rekening}
{qris_note}

Konfirmasi bukti transfer dapat dikirim melalui web:
{link_konfirmasi}
atau melalui japri admin via nomor ini.

_Syukran wa jazakumullahu khairan._
_Semoga Allah membalas dengan keberkahan rezeki dan pahala jariyah yang terus mengalir._
_Aamiin._`,

  `Bismillah, Assalamu'alaikum {sapaan} *{nama}*.

Mengingatkan dengan penuh hormat untuk jadwal donasi tetap *Dakwah Pelosok* periode *{bulan}* (Komitmen: *{nominal}*).

Salurkan melalui rekening resmi berikut:
{rekening}
{qris_note}

Konfirmasi bukti transfer dapat dikirim melalui web:
{link_konfirmasi}
atau melalui japri admin via nomor ini.

_Syukran wa jazakumullahu khairan._
_Semoga Allah membalas dengan keberkahan rezeki dan pahala jariyah yang terus mengalir._
_Aamiin._`,

  `Assalamu'alaikum Warahmatullahi Wabarakatuh {sapaan} *{nama}*.

Waktu kebaikan bulan *{bulan}* telah tiba. Izin mengingatkan komitmen donasi *Dakwah Pelosok* sebesar *{nominal}* bersama *{lembaga}*.

Rekening resmi penyaluran:
{rekening}
{qris_note}

Konfirmasi bukti transfer dapat dikirim melalui web:
{link_konfirmasi}
atau melalui japri admin via nomor ini.

_Syukran wa jazakumullahu khairan._
_Semoga Allah membalas dengan keberkahan rezeki dan pahala jariyah yang terus mengalir._
_Aamiin._`,
];

/**
 * Template WA Khusus Ajakan Donatur Baru (dapat ditambah-tambah & dirotasi agar pesan berbeda tiap penerima)
 */
export const DEFAULT_WA_INVITE_TEMPLATES: string[] = [
  `Assalamu'alaikum Warahmatullahi Wabarakatuh, {sapaan} *{nama}*.

Izin menyapa dan mengajak {sapaan} mengambil bagian dalam amal jariyah melalui program *Dakwah Pelosok* bersama *{lembaga}*.

Insya Allah sedekah rutin setiap bulan akan disalurkan untuk mendukung para dai yang berjuang membina umat hingga pelosok negeri. Nilai komitmennya sangat fleksibel, mulai dari *{nominal}/bulan* atau sesuai keikhlasan {sapaan}.

Daftar mudah dalam 1 menit melalui link berikut:
{link_daftar}

Atau dapat langsung menyalurkan melalui rekening resmi:
{rekening}
{qris_note}

_Semoga setiap huruf ilmu dan kebaikan yang tersebar dari dakwah pelosok menjadi pemberat timbangan amal {sapaan} sekeluarga._
_Syukran wa jazakumullahu khairan._`,

  `Bismillah, Assalamu'alaikum {sapaan} *{nama}*.

Amalan yang paling dicintai Allah adalah amalan yang kontinu (istiqomah) meskipun kecil. Mari titipkan sebagian rezeki terbaik bersama *{lembaga}* sebagai *Donatur Tetap Dakwah Pelosok*.

Cukup daftarkan komitmen bulanan (bisa disesuaikan kemampuan, acuan *{nominal}/bulan*) lewat tautan resmi:
{link_daftar}

Salurkan donasi melalui rekening resmi:
{rekening}
{qris_note}

_Semoga Allah melapangkan rezeki, menjaga kesehatan keluarga, dan mengalirkan pahala jariyah tanpa henti. Aamiin._`,

  `Assalamu'alaikum Warahmatullahi Wabarakatuh {sapaan} *{nama}* 😊

Kami dari *{lembaga}* ingin mengundang {sapaan} bergabung menjadi bagian dari keluarga besar *Donatur Tetap Dakwah Pelosok*.

Kenapa ikut berdonasi tetap?
• Membantu keberlangsungan dakwah & pembinaan masyarakat di daerah pelosok
• Pengingat rutin bulanan otomatis sesuai tanggal yang {sapaan} pilih
• Laporan & mutasi tercatat transparan

Mari mendaftar melalui halaman resmi kami:
{link_daftar}

Rekening resmi lembaga:
{rekening}
{qris_note}

_Jazakumullahu khairan katsiran atas perhatian dan doa terbaiknya._`,
];

/**
 * 1 Template Email Khusus Pendaftaran Awal
 */
export const DEFAULT_EMAIL_TEMPLATE_DAFTAR: EmailTemplateItem = {
  subject: 'Selamat Bergabung di {lembaga} — Donatur Tetap Dakwah Pelosok ({id_donatur})',
  body: `Assalamu'alaikum Warahmatullahi Wabarakatuh,

Yth. {sapaan} {nama},

Terima kasih telah bergabung sebagai Donatur Tetap Program Dakwah Pelosok bersama {lembaga}.

Rincian Data Donatur:
• ID Donatur: {id_donatur}
• Nama Lengkap: {nama}
• Jenis Kelamin: {jenis_kelamin}
• Domisili: {domisili}
• Nominal Komitmen: {nominal} / bulan
• Jadwal Pengingat Rutin: Setiap tanggal {tgl_pengingat}

Penyaluran donasi dapat melalui rekening resmi berikut:
{rekening}
{qris_note}

Konfirmasi bukti transfer dapat dikirim melalui web:
{link_konfirmasi}
atau melalui japri admin via nomor WhatsApp resmi kami.
{link_grup_section}
Syukran wa jazakumullahu khairan.
Semoga Allah membalas dengan keberkahan rezeki dan pahala jariyah yang terus mengalir.
Aamiin.

Wassalamu'alaikum Warahmatullahi Wabarakatuh,
{lembaga}`,
};

/**
 * 1 Template Email Khusus Pengingat / Reminder Bulanan
 */
export const DEFAULT_EMAIL_TEMPLATE_REMINDER: EmailTemplateItem = {
  subject: 'Pengingat Donasi Tetap Dakwah Pelosok ({bulan}) — {lembaga}',
  body: `Assalamu'alaikum Warahmatullahi Wabarakatuh,

Yth. {sapaan} {nama},

Semoga {sapaan} beserta keluarga senantiasa dalam lindungan dan keberkahan Allah.
Dengan hormat kami menyampaikan pengingat donasi tetap Dakwah Pelosok periode {bulan} sebesar {nominal}.

Penyaluran donasi dapat melalui rekening resmi berikut:
{rekening}
{qris_note}

Konfirmasi bukti transfer dapat dikirim melalui web:
{link_konfirmasi}
atau melalui japri admin via nomor WhatsApp resmi kami.

Syukran wa jazakumullahu khairan.
Semoga Allah membalas dengan keberkahan rezeki dan pahala jariyah yang terus mengalir.
Aamiin.

Wassalamu'alaikum Warahmatullahi Wabarakatuh,
{lembaga}`,
};

export const DEFAULT_EMAIL_TEMPLATES: EmailTemplateItem[] = [
  DEFAULT_EMAIL_TEMPLATE_DAFTAR,
  DEFAULT_EMAIL_TEMPLATE_REMINDER,
];

/**
 * Template Konfirmasi Manual Penyaluran Donasi via WhatsApp ke Admin / Call Center
 */
export const DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE = `Assalamu'alaikum Admin {lembaga}.

Saya ingin melakukan konfirmasi manual penyaluran donasi *Dakwah Pelosok*:
• Nama Donatur: *{nama}*
• ID Donatur: {id_donatur}
• No. WhatsApp: {no_wa}
• Periode Donasi: *{bulan}*
• Tanggal Transfer: {tanggal_transfer}
• Nominal Transfer: *{nominal}*
• Keterangan: {keterangan}
• Bukti Transfer: {link_bukti}

Mohon dibantu verifikasinya ya Admin. Jazakumullahu khairan.`;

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
  tagline: APP_TAGLINE,
  logoUrl: DEFAULT_LOGO_URL,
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
  waEndpointUrl: 'https://www.rechat.id/api/v1/messages',
  waApiKey: '',
  waTemplates: DEFAULT_WA_TEMPLATES,
  waFollowupTemplates: DEFAULT_WA_FOLLOWUP_TEMPLATES,
  waFollowupDelaySec: 60,
  waReminderTemplates: DEFAULT_WA_REMINDER_TEMPLATES,
  waInviteTemplates: DEFAULT_WA_INVITE_TEMPLATES,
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
