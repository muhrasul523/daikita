/**
 * ============================================================================
 * DAIKITA - DAKWAH PELOSOK | SISTEM MANAJEMEN DONATUR TETAP (BACKEND APPS SCRIPT)
 * "Dukungan Amal Infak, Kuatkan Ikhtiar, Teguhkan Amanah."
 * Arsitektur Serverless: Google Sheets + Google Drive + Gmail + ReChat WA API
 * ============================================================================
 * CARA SETUP / PERBARUI CEPAT:
 * 1. Buka Google Sheets -> menu Ekstensi -> Apps Script.
 * 2. Tempel seluruh kode ini ke file Code.gs lalu simpan (Ctrl+S).
 * 3. Pastikan DRIVE_FOLDER_ID sudah sesuai dengan folder Google Drive Anda.
 * 4. Pilih fungsi "setupDatabase" di toolbar atas -> klik Jalankan (Run).
 *    (Aman dijalankan berulang kali: merapikan sheet Master_Donatur,
 *    Transaksi_Donasi, Donasi_Lainnya, Akses_Admin, Pengaturan, Antrean_Pesan,
 *    menghapus sheet Data_Panitia lama setelah migrasi Akses_Admin, serta
 *    memasang trigger jadwal.)
 * 5. Klik Terapkan (Deploy) -> Kelola deployment -> Edit -> Versi baru -> Terapkan.
 *    Pastikan Execute as = Me (Saya) dan Who has access = Anyone (Siapa saja).
 * ============================================================================
 */

// ==================== KONFIGURASI DEFAULT ====================
const DRIVE_FOLDER_ID = '1KqfNK8yLOpb-7Ew6KXkfJoNU6XKmzK73';

const NAMA_LEMBAGA = 'DAIKITA — Dakwah Pelosok';
const TAGLINE_LEMBAGA = 'Dukungan Amal Infak, Kuatkan Ikhtiar, Teguhkan Amanah.';
const DEFAULT_APP_BRAND_NAME = 'DAIKITA — Dakwah Pelosok';
const DEFAULT_APP_PROGRAM_FOCUS = 'Dakwah Pelosok';
const DEFAULT_BROWSER_TITLE_FORMAT = '{program} - {halaman}';
const DEFAULT_PUBLIC_DAFTAR_TITLE = 'Pendaftaran Donatur Tetap {program}';
const DEFAULT_PUBLIC_DAFTAR_SUBTITLE = '{tagline} Masukkan nomor WhatsApp aktif Anda terlebih dahulu untuk memulai pendaftaran atau mengecek data kepesertaan Anda.';
const DEFAULT_PUBLIC_BAYAR_TITLE = 'Konfirmasi Penyaluran Donasi';
const DEFAULT_PUBLIC_BAYAR_SUBTITLE = 'Masukkan nomor WhatsApp terdaftar untuk mengunggah bukti transfer, melihat status verifikasi, dan memantau rekap donasi per bulan.';
const DEFAULT_ADMIN_LOGIN_TITLE = 'Masuk Admin';
const DEFAULT_ADMIN_LOGIN_SUBTITLE = 'Masukkan nomor HP / WhatsApp yang telah didaftarkan sebagai pengelola {lembaga}.';
const DEFAULT_EMAIL_FOOTER_NOTE = 'Email ini dikirim otomatis oleh sistem {lembaga}.';
const APP_PUBLIC_URL = 'https://dakwahpelosok.web.id/';
const APP_BAYAR_URL = 'https://dakwahpelosok.web.id/#/bayar';
const APP_ADMIN_URL = 'https://dakwahpelosok.web.id/#/admin';
const DEFAULT_LOGO_URL = 'https://lh3.googleusercontent.com/d/1OOSQydygv0K9SNcQUXQTqQyduW57mv4Y';

const ADMIN_SESSION_TTL_SEC = 21600; // 6 jam
const PUB_CONFIG_CACHE_KEY = 'DAIKITA_PUB_CFG_V3';
const PUB_CONFIG_CACHE_TTL_SEC = 300; // 5 menit
const LOOKUP_CACHE_PREFIX = 'DAIKITA_WA_V2_';
const LOOKUP_CACHE_TTL_SEC = 180; // 3 menit

// Konstanta Keamanan Backend
const MAX_REQUEST_BODY_BYTES = 8 * 1024 * 1024; // Maks 8 MB (untuk upload bukti/flyer base64)
const MAX_UPLOAD_IMAGE_BYTES = 4 * 1024 * 1024; // Maks 4 MB untuk gambar logo/QRIS/flyer/grafik
const MAX_UPLOAD_PROOF_BYTES = 5 * 1024 * 1024; // Maks 5 MB untuk bukti transfer (gambar/PDF)
const MAX_DONATION_NOMINAL = 10000000000; // Batas kewajaran Rp 10 Miliar per transaksi
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_LOCKOUT_SHORT_SEC = 300; // 5 menit setelah 5x gagal
const LOGIN_LOCKOUT_LONG_SEC = 900; // 15 menit setelah 10x gagal
const SECRET_PROP_WA_API_KEY = 'WA_API_KEY';
const SECRET_PROP_WAGATE_TOKEN = 'WAGATE_API_TOKEN';
const SECRET_PROP_WEBHOOK_SECRET = 'WEBHOOK_SECRET';
const SECRET_PROP_SUPER_ADMIN_HASH = 'SUPER_ADMIN_CODE_HASH';

const DEFAULT_WA_ENDPOINT = 'https://www.rechat.id/api/v1/messages';
// JANGAN simpan API Key langsung di source code! Isi melalui Script Properties (WA_API_KEY / WAGATE_API_TOKEN) atau menu Pengaturan Super Admin.
const DEFAULT_WA_API_KEY = '';
const DEFAULT_WAGATE_BASE_URL = 'https://api.wa.wadahdigital.web.id';
const DEFAULT_ADMIN_MENUS_SERVER = [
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
  'teks_notifikasi'
];
const VALID_ADMIN_MENU_KEYS_SERVER = [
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
  'teks_notifikasi'
];
const DEFAULT_CALL_CENTER_LABEL = 'Call Center Admin DAIKITA';
const DEFAULT_CALL_CENTER_WA = '6281243086241';

const DEFAULT_EMAIL_ALIAS = 'lajnahdai.dpp@gmail.com';
const DEFAULT_EMAIL_SENDER_NAME = 'DAIKITA — Dakwah Pelosok';

const TRANSFER_MIN_DATE = '2026-01-01';

const INFO_REKENING_DEFAULT = [
  {
    bank: 'BSI (Bank Syariah Indonesia)',
    nomor: '7777767407',
    atasNama: 'LAJNAH DAI'
  }
];

const DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE =
  "Assalamu'alaikum Admin {lembaga}, konfirmasi donasi *{program}*:\nNama: *{nama}* ({id_donatur})\nPeriode: *{bulan}* · Tgl: {tanggal_transfer}\nNominal: *{nominal}*\nBukti: {link_bukti}\nMohon diverifikasi. Jazakumullahu khairan.";

/** Pesan 1: Notifikasi Awal Pendaftaran Donatur Baru (ringkas & padat, rotasi anti-spam) */
const DEFAULT_WA_TEMPLATES = [
  "Assalamu'alaikum {sapaan} *{nama}* 🌟\nAlhamdulillah, terdaftar sbg Donatur Tetap *{program}* ({lembaga}).\n\nID: *{id_donatur}* · Komitmen: *{nominal}/bln* (Tgl {tgl_pengingat})\nRekening:\n{rekening}\n{qris_note}\n\nKonfirmasi: {link_konfirmasi}\n{link_grup_section}\n_Jazakumullahu khairan, semoga berkah & jadi amal jariyah._",
  "Bismillah, Assalamu'alaikum {sapaan} *{nama}*.\nPendaftaran Donatur Tetap *{program}* di *{lembaga}* telah tercatat.\n\nID: *{id_donatur}* · Komitmen: *{nominal}/bln* (Tgl {tgl_pengingat})\nRekening resmi:\n{rekening}\n{qris_note}\n\nKonfirmasi bukti: {link_konfirmasi} atau balas pesan ini.\n{link_grup_section}\n_Syukran wa jazakumullahu khairan._",
  "Assalamu'alaikum {sapaan} *{nama}*, terima kasih bergabung bersama *{lembaga}* (*{program}*).\n\nID: *{id_donatur}* · Komitmen: *{nominal}/bln* (Pengingat tgl {tgl_pengingat})\nRekening:\n{rekening}\n{qris_note}\n\nKonfirmasi transfer: {link_konfirmasi}\n{link_grup_section}\n_Barakallahu fiikum, semoga menjadi pahala jariyah._"
];

/** Pesan 2: Arahan Save Nomor + Tautan Grup WA (ringkas, jeda 1 menit setelah daftar) */
const DEFAULT_WA_FOLLOWUP_TEMPLATES = [
  "Assalamu'alaikum {sapaan} *{nama}*, mohon *simpan (save) nomor WA ini* dgn nama *{lembaga}* agar tautan konfirmasi & info *{program}* langsung bisa diklik.\n{link_grup_section}\n_Syukran, balas pesan ini kapan saja bila perlu bantuan._",
  "Izin mengingatkan {sapaan} *{nama}* 😊 Silakan *save nomor resmi {lembaga}* ini agar pengingat bulanan & tautan web konfirmasi dapat diklik langsung.\n{link_grup_section}\n_Jazakumullahu khairan._",
  "Halo {sapaan} *{nama}*, silakan *simpan nomor {lembaga}* di kontak HP agar gambar QRIS, pengingat *{program}*, & tautan grup tampil utuh.\n{link_grup_section}\n_Barakallahu fiikum._"
];

/** Template WA Reminder Bulanan (ringkas & langsung ke inti + otomatis lampirkan QRIS bila ada) */
const DEFAULT_WA_REMINDER_TEMPLATES = [
  "Assalamu'alaikum {sapaan} *{nama}* 🌿\nPengingat donasi tetap *{program}* periode *{bulan}* sebesar *{nominal}* ({lembaga}).\n\nRekening:\n{rekening}\n{qris_note}\n\nKonfirmasi: {link_konfirmasi} atau balas pesan ini.\n_Jazakumullahu khairan, semoga Allah lapangkan rezeki {sapaan}._",
  "Bismillah, Assalamu'alaikum {sapaan} *{nama}*.\nIzin mengingatkan komitmen donasi *{program}* bulan *{bulan}* (*{nominal}*).\n\nSalurkan via:\n{rekening}\n{qris_note}\n\nKonfirmasi transfer: {link_konfirmasi}\n_Syukran wa jazakumullahu khairan._",
  "Assalamu'alaikum {sapaan} *{nama}*, waktu kebaikan bulan *{bulan}* telah tiba.\nKomitmen donasi *{program}*: *{nominal}* ({lembaga}).\n\nRekening:\n{rekening}\n{qris_note}\n\nKonfirmasi: {link_konfirmasi} / japri nomor ini.\n_Barakallahu fiikum._"
];

/** Template WA Ajakan Donatur Tetap Baru (ringkas, dapat ditambah-tambah) */
const DEFAULT_WA_INVITE_TEMPLATES = [
  "Assalamu'alaikum {sapaan} *{nama}* 🌿\nIzin mengajak {sapaan} ikut amal jariyah *Donatur Tetap {program}* bersama *{lembaga}* (komitmen fleksibel mulai {nominal}/bln).\n\nDaftar 1 menit:\n{link_daftar}\n\n_Jazakumullahu khairan atas perhatian & doanya._",
  "Bismillah, Assalamu'alaikum {sapaan} *{nama}*.\nMari kuatkan perjuangan para da'i di pedalaman lewat program *{program}* (*{lembaga}*).\n\nDaftar Donatur Tetap: {link_daftar}\nRekening langsung:\n{rekening}\n{qris_note}\n\n_Semoga menjadi pahala jariyah yg terus mengalir. Aamiin._",
  "Assalamu'alaikum {sapaan} *{nama}* 😊\nKami dari *{lembaga}* mengundang {sapaan} bergabung sbg *Donatur Tetap {program}* (pengingat rutin & laporan transparan).\n\nKlik daftar: {link_daftar}\n_Barakallahu fiikum, balas pesan ini bila ada pertanyaan._"
];

/** Template WA Notif Grup Admin: Donatur Baru (ringkas & dapat diedit) */
const DEFAULT_WA_ADMIN_REGISTER_TEMPLATE =
  "*[Donatur Baru] {brand}*\nNama: *{nama}* ({id_donatur})\nWA: {no_wa} · {domisili}\nKomitmen: *{nominal}/bln* (Tgl {tgl_pengingat}) · Grup: {minat_grup}\nPanel: {link_admin}";

/** Template WA Notif Grup Admin: Konfirmasi Pembayaran Masuk (ringkas & dapat diedit) */
const DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE =
  "*[Konfirmasi Donasi] {brand}*\n{jenis_donatur}: *{nama}* ({id_donatur})\nNominal: *{nominal}* · Periode: {bulan}\nTgl Transfer: {tanggal_transfer} · {bank_tujuan}\nBukti: {link_bukti}\nVerifikasi: {link_admin}";

/** 1 Template Email Pendaftaran Awal */
const DEFAULT_EMAIL_TEMPLATE_DAFTAR = {
  subject: 'Selamat Bergabung di {lembaga} — Donatur Tetap {program} ({id_donatur})',
  body: "Assalamu'alaikum Warahmatullahi Wabarakatuh,\n\nYth. {sapaan} {nama},\n\nTerima kasih telah bergabung sebagai Donatur Tetap Program {program} bersama {lembaga}.\n\nRincian Data Donatur:\n• ID Donatur: {id_donatur}\n• Nama Lengkap: {nama}\n• Domisili: {domisili}\n• Komitmen Bulanan: {nominal} / bulan (Pengingat tgl {tgl_pengingat})\n\nRekening resmi penyaluran:\n{rekening}\n{qris_note}\n\nKonfirmasi bukti transfer: {link_konfirmasi}\n{link_grup_section}\nJazakumullahu khairan, semoga Allah membalas dengan keberkahan rezeki dan pahala jariyah.\n\nWassalamu'alaikum Warahmatullahi Wabarakatuh,\n{lembaga}"
};

/** 1 Template Email Pengingat / Reminder Bulanan */
const DEFAULT_EMAIL_TEMPLATE_REMINDER = {
  subject: 'Pengingat Donasi Tetap {program} ({bulan}) — {lembaga}',
  body: "Assalamu'alaikum Warahmatullahi Wabarakatuh,\n\nYth. {sapaan} {nama},\n\nIzin menyampaikan pengingat rutin donasi tetap {program} periode {bulan} sebesar {nominal} bersama {lembaga}.\n\nRekening resmi penyaluran:\n{rekening}\n{qris_note}\n\nKonfirmasi bukti transfer: {link_konfirmasi}\n\nJazakumullahu khairan, semoga Allah lapangkan rezeki dan berkahi keluarga {sapaan}.\n\nWassalamu'alaikum Warahmatullahi Wabarakatuh,\n{lembaga}"
};

const TIMEZONE = 'Asia/Jakarta';
const BULAN_INDO_SERVER = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const VALID_REPORT_TYPES_SERVER = [
  'ringkasan_utama',
  'dana_masuk',
  'pertambahan_donatur',
  'komitmen_nominal',
  'sebaran_wilayah'
];

const REPORT_TITLES_SERVER = {
  ringkasan_utama: 'Laporan Ringkasan Utama DAIKITA',
  dana_masuk: 'Rekap Dana Masuk Valid DAIKITA',
  pertambahan_donatur: 'Rekap Pertambahan Donatur Tetap',
  komitmen_nominal: 'Rekap Komitmen Nominal Donatur',
  sebaran_wilayah: 'Rekap Sebaran Wilayah Donatur'
};

const DEFAULT_REPORT_TEMPLATES_SERVER = {
  ringkasan_utama:
    '*{judul}*\n*{lembaga}*\nPeriode: {periode} | {waktu_cetak}\n\n' +
    '*Capaian Hari Ini ({tanggal_hari_ini})*\n' +
    '• Dana Masuk Valid: *{dana_valid_hari_ini}* ({trx_hari_ini} trx)\n' +
    '• Donatur Tetap Baru: *+{donatur_baru_hari_ini} donatur*\n\n' +
    '*Rekap Bulan {periode}*\n' +
    '• Dana Masuk Valid: *{total_valid_bulan}* ({jumlah_trx_bulan} trx)\n' +
    '  - Donatur Tetap: {valid_tetap_bulan}\n' +
    '  - Tambahan/Umum: {valid_tambahan_bulan}\n' +
    '• Menunggu Verifikasi: {pending_bulan}\n' +
    '• Donatur Aktif: *{donatur_aktif}* / {total_donatur} (+{donatur_baru_bulan} baru)\n' +
    '• Potensi Komitmen: {potensi_bulanan}/bln\n' +
    '• Kepatuhan Bayar: *{kepatuhan_pct}* ({orang_berdonasi_bulan} donatur)\n\n' +
    '*Akumulasi Seluruh Periode*\n' +
    '• Total Dana Valid: *{total_valid_semua}* ({jumlah_trx_semua} trx)\n' +
    '• Grup WA Donatur: {sudah_grup_wa} gabung · {belum_grup_wa} belum',
  dana_masuk:
    '*{judul}*\n*{lembaga}*\nFilter: {periode} | {waktu_cetak}\n\n' +
    '• Dana Valid Hari Ini: *{dana_valid_hari_ini}* ({trx_hari_ini} trx)\n' +
    '• Dana Valid Bulan Ini: *{total_valid_bulan}* ({jumlah_trx_bulan} trx)\n' +
    '• Akumulasi Dana Valid: *{total_valid_semua}*\n\n' +
    '*Rincian Dana Masuk Valid (Tgl Konfirmasi):*\n{rincian}',
  pertambahan_donatur:
    '*{judul}*\n*{lembaga}*\nFilter: {periode} | {waktu_cetak}\n\n' +
    '• Donatur Baru Hari Ini: *+{donatur_baru_hari_ini}*\n' +
    '• Donatur Baru Bulan Ini: *+{donatur_baru_bulan}*\n' +
    '• Total Donatur Aktif: *{donatur_aktif}* / {total_donatur} terdaftar\n' +
    '• Potensi Komitmen Aktif: *{potensi_bulanan}/bln*\n\n' +
    '*Rincian Pertambahan Donatur:*\n{rincian}',
  komitmen_nominal:
    '*{judul}*\n*{lembaga}*\nFilter: {periode} | {waktu_cetak}\n\n' +
    '• Total Donatur Aktif: *{donatur_aktif}* donatur\n' +
    '• Total Potensi Bulanan: *{potensi_bulanan}/bln*\n\n' +
    '*Sebaran Komitmen Nominal:*\n{rincian}',
  sebaran_wilayah:
    '*{judul}*\n*{lembaga}*\nFilter: {periode} | {waktu_cetak}\n\n' +
    '• Total Donatur Tercatat: *{total_donatur}* ({donatur_aktif} aktif)\n\n' +
    '*Rincian Sebaran Wilayah:*\n{rincian}'
};

const DEFAULT_AUTO_REPORT_CONFIG_SERVER = {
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
  lastRunStatus: ''
};

// ==================== KONSTANTA SHEET & HEADER ====================
const SHEET_NAMES = {
  DONATUR: 'Master_Donatur',
  TRANSAKSI: 'Transaksi_Donasi',
  DONASI_LAINNYA: 'Donasi_Lainnya',
  AKSES_ADMIN: 'Akses_Admin',
  PENGATURAN: 'Pengaturan',
  ANTREAN: 'Antrean_Pesan',
  ARSIP_LAPORAN: 'Arsip_Laporan_Dashboard',
  OBROLAN_WA: 'Obrolan_WA'
};

const HEADERS = {
  Master_Donatur: [
    'ID_Donatur',
    'Tanggal_Daftar',
    'Nama_Lengkap',
    'Jenis_Kelamin',
    'No_WA',
    'Kab_ID',
    'Domisili',
    'Provinsi',
    'Pulau',
    'Nominal_Komitmen',
    'Tgl_Jatuh_Tempo',
    'Metode_Daftar',
    'Kode_Perantara',
    'Nama_Perantara',
    'Status_Aktif',
    'Email',
    'Minat_Grup_WA',
    'Status_Grup_WA'
  ],
  Transaksi_Donasi: [
    'ID_Transaksi',
    'Waktu_Input',
    'Tanggal_Transfer',
    'Jenis_Donatur',
    'ID_Donatur',
    'Nama_Donatur',
    'No_WA',
    'Bulan_Tagihan',
    'Nominal_Komitmen',
    'Donasi_Lainnya',
    'Nominal_Transfer',
    'Bank_Tujuan',
    'Link_Bukti_Drive',
    'Status_Verifikasi',
    'Diinput_Oleh',
    'Status_Penyaluran',
    'Keterangan'
  ],
  Donasi_Lainnya: [
    'ID_Transaksi',
    'Tanggal_Transfer',
    'Bulan_Tagihan',
    'Jenis_Sumber',
    'ID_Donatur',
    'Nama_Donatur',
    'No_WA',
    'Nominal_Komitmen',
    'Nominal_Donasi_Lainnya',
    'Total_Transfer',
    'Status_Verifikasi',
    'Keterangan',
    'Link_Bukti_Drive'
  ],
  Akses_Admin: [
    'No_WA',
    'Nama',
    'Role',
    'Status',
    'Catatan',
    'Menu_Akses',
    'Perangkat_WA'
  ],
  Pengaturan: [
    'Kunci',
    'Nilai'
  ],
  Antrean_Pesan: [
    'ID_Antrean',
    'Waktu_Buat',
    'Jadwal_Kirim',
    'Jenis_Pesan',
    'ID_Donatur',
    'Nama_Donatur',
    'No_WA',
    'Isi_Pesan',
    'Media_Url',
    'Status',
    'Keterangan_Hasil',
    'Waktu_Terkirim',
    'Session_ID'
  ],
  Arsip_Laporan_Dashboard: [
    'ID_Laporan',
    'Waktu_Kirim',
    'Judul_Laporan',
    'Jenis_Kirim',
    'Filter_Konteks',
    'Isi_Laporan',
    'Dikirim_Oleh',
    'Status_Kirim',
    'Keterangan_Hasil'
  ],
  Obrolan_WA: [
    'ID_Pesan',
    'Message_ID',
    'Session_ID',
    'Nama_Perangkat',
    'Chat_JID',
    'No_WA',
    'Nama_Kontak',
    'Is_Group',
    'Arah',
    'Tipe_Pesan',
    'Isi_Pesan',
    'Media_Url',
    'Waktu',
    'Dikirim_Oleh',
    'Status'
  ]
};

// ==================== SETUP DATABASE (AMAN DIJALANKAN BERULANG) ====================
function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Spreadsheet aktif tidak ditemukan. Pastikan skrip terikat pada file Google Sheets.');
  }

  ensureSheetWithHeaders_(ss, SHEET_NAMES.DONATUR, HEADERS.Master_Donatur, {
    textHeaders: [
      'ID_Donatur',
      'Tanggal_Daftar',
      'Jenis_Kelamin',
      'No_WA',
      'Kab_ID',
      'Status_Aktif',
      'Email',
      'Kode_Perantara',
      'Minat_Grup_WA',
      'Status_Grup_WA'
    ],
    currencyHeaders: ['Nominal_Komitmen'],
    widthByHeader: {
      ID_Donatur: 145,
      Tanggal_Daftar: 165,
      Nama_Lengkap: 220,
      Jenis_Kelamin: 120,
      No_WA: 155,
      Kab_ID: 100,
      Domisili: 190,
      Provinsi: 175,
      Pulau: 120,
      Nominal_Komitmen: 155,
      Tgl_Jatuh_Tempo: 130,
      Metode_Daftar: 165,
      Kode_Perantara: 130,
      Nama_Perantara: 195,
      Status_Aktif: 120,
      Email: 210,
      Minat_Grup_WA: 130,
      Status_Grup_WA: 155
    }
  });

  ensureSheetWithHeaders_(ss, SHEET_NAMES.TRANSAKSI, HEADERS.Transaksi_Donasi, {
    textHeaders: [
      'ID_Transaksi',
      'Waktu_Input',
      'Tanggal_Transfer',
      'Jenis_Donatur',
      'ID_Donatur',
      'No_WA',
      'Bulan_Tagihan',
      'Status_Verifikasi',
      'Status_Penyaluran',
      'Keterangan'
    ],
    currencyHeaders: ['Nominal_Komitmen', 'Donasi_Lainnya', 'Nominal_Transfer'],
    widthByHeader: {
      ID_Transaksi: 165,
      Waktu_Input: 165,
      Tanggal_Transfer: 135,
      Jenis_Donatur: 120,
      ID_Donatur: 145,
      Nama_Donatur: 210,
      No_WA: 155,
      Bulan_Tagihan: 125,
      Nominal_Komitmen: 155,
      Donasi_Lainnya: 150,
      Nominal_Transfer: 155,
      Bank_Tujuan: 190,
      Link_Bukti_Drive: 260,
      Status_Verifikasi: 145,
      Diinput_Oleh: 185,
      Status_Penyaluran: 165,
      Keterangan: 240
    }
  });

  ensureSheetWithHeaders_(ss, SHEET_NAMES.DONASI_LAINNYA, HEADERS.Donasi_Lainnya, {
    textHeaders: [
      'ID_Transaksi',
      'Tanggal_Transfer',
      'Bulan_Tagihan',
      'Jenis_Sumber',
      'ID_Donatur',
      'No_WA',
      'Status_Verifikasi',
      'Keterangan'
    ],
    currencyHeaders: ['Nominal_Komitmen', 'Nominal_Donasi_Lainnya', 'Total_Transfer'],
    widthByHeader: {
      ID_Transaksi: 165,
      Tanggal_Transfer: 135,
      Bulan_Tagihan: 125,
      Jenis_Sumber: 165,
      ID_Donatur: 145,
      Nama_Donatur: 210,
      No_WA: 155,
      Nominal_Komitmen: 150,
      Nominal_Donasi_Lainnya: 170,
      Total_Transfer: 155,
      Status_Verifikasi: 140,
      Keterangan: 240,
      Link_Bukti_Drive: 240
    }
  });

  const aksesAdminSheet = ensureSheetWithHeaders_(ss, SHEET_NAMES.AKSES_ADMIN, HEADERS.Akses_Admin, {
    textHeaders: ['No_WA', 'Role', 'Status', 'Menu_Akses', 'Perangkat_WA'],
    widthByHeader: {
      No_WA: 165,
      Nama: 220,
      Role: 140,
      Status: 120,
      Catatan: 240,
      Menu_Akses: 260,
      Perangkat_WA: 220
    }
  });

  // Jika sheet Data_Panitia lama masih ada, migrasikan admin ke Akses_Admin (jika kosong) lalu hapus Data_Panitia
  const legacyPanitiaSheet = ss.getSheetByName('Data_Panitia');
  if (aksesAdminSheet.getLastRow() <= 1) {
    const seededMap = {};
    const seedList = [];

    if (legacyPanitiaSheet) {
      const panitiaRows = readSheetAsObjects_(legacyPanitiaSheet);
      panitiaRows.forEach(function (row) {
        const roleNorm = normalizeRole_(row.Role);
        if (roleNorm !== 'Super Admin' && roleNorm !== 'Admin') return;
        const waNorm = safeNormalizeOrKeep_(row.No_WA_Panitia);
        if (!waNorm || seededMap[waNorm]) return;
        seededMap[waNorm] = true;
        seedList.push({
          No_WA: waNorm,
          Nama: String(row.Nama_Panitia || 'Admin').trim(),
          Role: roleNorm,
          Status: 'Aktif',
          Catatan: 'Dimigrasikan dari Data_Panitia'
        });
      });
    }

    if (seedList.length === 0) {
      seedList.push({
        No_WA: '6281100000001',
        Nama: 'Super Admin Utama',
        Role: 'Super Admin',
        Status: 'Aktif',
        Catatan: 'Ganti dengan nomor WA Super Admin Anda'
      });
    } else if (!seedList.some(function (item) { return item.Role === 'Super Admin'; })) {
      seedList[0].Role = 'Super Admin';
    }

    seedList.forEach(function (rowObj) {
      appendRowByHeaderMap_(aksesAdminSheet, rowObj, ['No_WA', 'Role', 'Status'], []);
    });
  }

  if (legacyPanitiaSheet && ss.getSheets().length > 1) {
    try {
      ss.deleteSheet(legacyPanitiaSheet);
    } catch (delErr) {
      Logger.log('Info hapus Data_Panitia: ' + delErr);
    }
  }

  const pengaturanSheet = ensureSheetWithHeaders_(ss, SHEET_NAMES.PENGATURAN, HEADERS.Pengaturan, {
    textHeaders: ['Kunci', 'Nilai'],
    widthByHeader: {
      Kunci: 240,
      Nilai: 560
    }
  });

  if (pengaturanSheet.getLastRow() <= 1) {
    const defaults = buildDefaultSettingsMap_();
    writeSettingsMap_(pengaturanSheet, defaults);
  }

  ensureSheetWithHeaders_(ss, SHEET_NAMES.ANTREAN, HEADERS.Antrean_Pesan, {
    textHeaders: [
      'ID_Antrean',
      'Waktu_Buat',
      'Jadwal_Kirim',
      'Jenis_Pesan',
      'ID_Donatur',
      'No_WA',
      'Status',
      'Waktu_Terkirim',
      'Session_ID'
    ],
    widthByHeader: {
      ID_Antrean: 160,
      Waktu_Buat: 160,
      Jadwal_Kirim: 160,
      Jenis_Pesan: 150,
      ID_Donatur: 135,
      Nama_Donatur: 190,
      No_WA: 145,
      Isi_Pesan: 340,
      Media_Url: 220,
      Status: 115,
      Keterangan_Hasil: 230,
      Waktu_Terkirim: 160,
      Session_ID: 185
    }
  });

  ensureSheetWithHeaders_(ss, SHEET_NAMES.ARSIP_LAPORAN, HEADERS.Arsip_Laporan_Dashboard, {
    textHeaders: HEADERS.Arsip_Laporan_Dashboard,
    widthByHeader: {
      ID_Laporan: 175,
      Waktu_Kirim: 165,
      Judul_Laporan: 240,
      Jenis_Kirim: 130,
      Filter_Konteks: 220,
      Isi_Laporan: 460,
      Dikirim_Oleh: 170,
      Status_Kirim: 115,
      Keterangan_Hasil: 280
    }
  });

  ensureSheetWithHeaders_(ss, SHEET_NAMES.OBROLAN_WA, HEADERS.Obrolan_WA, {
    textHeaders: HEADERS.Obrolan_WA,
    widthByHeader: {
      ID_Pesan: 165,
      Message_ID: 185,
      Session_ID: 175,
      Nama_Perangkat: 170,
      Chat_JID: 210,
      No_WA: 155,
      Nama_Kontak: 195,
      Is_Group: 90,
      Arah: 85,
      Tipe_Pesan: 110,
      Isi_Pesan: 380,
      Media_Url: 220,
      Waktu: 165,
      Dikirim_Oleh: 160,
      Status: 115
    }
  });

  ensureMigratedDefaultLogo_(ss);
  ensureMigratedDefaultRekeningAndTemplates_(ss);
  ensureMigratedV3GrupFollowupAndNonAktif_(ss);
  backfillDonasiLainnyaSheet_(ss);

  // Pasang trigger berkala 5 menit (antrean) & 10 menit (cadangan rekap otomatis harian)
  let triggerStatus = '';
  try {
    const trigRes = ensureAutoReportTriggers_(true);
    triggerStatus = trigRes.ok
      ? ' Trigger antrean & notifikasi otomatis harian aktif (' + trigRes.triggerCount + ' trigger).'
      : ' Peringatan Trigger: ' + (trigRes.error || 'Gagal memasang trigger.');
  } catch (trigErr) {
    triggerStatus = ' Peringatan Trigger: ' + (trigErr && trigErr.message ? trigErr.message : String(trigErr));
  }

  // Picu verifikasi izin Google Drive & Gmail saat setupDatabase() dijalankan
  let driveStatus = '';
  try {
    const targetFolder = getDriveTargetFolder_();
    driveStatus = ' Folder Drive aktif: ' + targetFolder.getName() + '.';
  } catch (driveErr) {
    driveStatus = ' Peringatan Drive: ' + (driveErr && driveErr.message ? driveErr.message : String(driveErr));
  }

  let gmailStatus = '';
  try {
    const aliases = GmailApp.getAliases();
    gmailStatus = ' Izin Email aktif (alias terdeteksi: ' + (aliases.length > 0 ? aliases.join(', ') : 'akun utama') + ').';
  } catch (mailErr) {
    gmailStatus = ' Peringatan Email: ' + (mailErr && mailErr.message ? mailErr.message : String(mailErr));
  }

  SpreadsheetApp.flush();
  Logger.log('setupDatabase() selesai.' + driveStatus + gmailStatus + triggerStatus);
  return {
    status: 'success',
    message: 'Struktur data DAIKITA siap digunakan tanpa menghapus data lama.' + driveStatus + gmailStatus + triggerStatus
  };
}

function setupSheets() {
  return setupDatabase();
}

/**
 * Fungsi publik Apps Script: jalankan sekali dari editor Apps Script bila ingin
 * memastikan izin ScriptApp aktif dan memasang trigger notifikasi otomatis harian.
 */
function aktifkanNotifikasiOtomatis() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (sheet) {
    const current = loadConfigObject_(ss);
    const curAuto = Object.assign({}, current.autoReportConfig || DEFAULT_AUTO_REPORT_CONFIG_SERVER);
    curAuto.enabled = true;
    upsertSettingKey_(sheet, 'autoReportConfig', JSON.stringify(curAuto));
    SpreadsheetApp.flush();
  }
  const trigRes = ensureAutoReportTriggers_(true);
  const health = getAutoReportHealth_(loadConfigObject_(ss));
  Logger.log('aktifkanNotifikasiOtomatis(): ' + JSON.stringify({ trigRes: trigRes, health: health }));
  return { ok: trigRes.ok, health: health };
}

function ensureRecurringQueueTrigger_() {
  return ensureAutoReportTriggers_(false);
}

function ensureAutoReportTriggers_(includeDedicatedReportTrigger) {
  try {
    const triggers = ScriptApp.getProjectTriggers();
    let recurringCount = 0;
    let dedicatedCount = 0;
    for (let i = 0; i < triggers.length; i++) {
      const t = triggers[i];
      const fn = t.getHandlerFunction();
      if (fn === 'processScheduledMessagesRecurring') {
        recurringCount++;
        // Bersihkan duplikat trigger berlebih bila ada > 1
        if (recurringCount > 1) {
          try { ScriptApp.deleteTrigger(t); } catch (e) {}
        }
      } else if (fn === 'runScheduledAutoReport') {
        dedicatedCount++;
        if (dedicatedCount > 1) {
          try { ScriptApp.deleteTrigger(t); } catch (e) {}
        }
      }
    }

    if (recurringCount === 0) {
      ScriptApp.newTrigger('processScheduledMessagesRecurring')
        .timeBased()
        .everyMinutes(5)
        .create();
      recurringCount = 1;
    }

    if (includeDedicatedReportTrigger && dedicatedCount === 0) {
      ScriptApp.newTrigger('runScheduledAutoReport')
        .timeBased()
        .everyMinutes(10)
        .create();
      dedicatedCount = 1;
    }

    return {
      ok: true,
      recurringTriggerActive: recurringCount > 0,
      dedicatedReportTriggerActive: dedicatedCount > 0,
      triggerCount: (recurringCount > 0 ? 1 : 0) + (dedicatedCount > 0 ? 1 : 0),
      error: ''
    };
  } catch (err) {
    const errMsg = err && err.message ? err.message : String(err);
    Logger.log('Peringatan ensureAutoReportTriggers_: ' + errMsg);
    return {
      ok: false,
      recurringTriggerActive: false,
      dedicatedReportTriggerActive: false,
      triggerCount: 0,
      error: errMsg
    };
  }
}

function getAutoReportHealth_(configObj) {
  const cfg = configObj || {};
  const autoCfg = cfg.autoReportConfig || DEFAULT_AUTO_REPORT_CONFIG_SERVER;
  const now = new Date();
  const todayIso = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd');
  const serverTimeWib = Utilities.formatDate(now, TIMEZONE, 'dd/MM/yyyy HH:mm') + ' WIB';
  const destRaw = String(autoCfg.targetDestination || '').trim() || String(cfg.adminWaGroupId || '').trim();
  const destCheck = normalizeWaDestinationServer_(destRaw);

  let recurringActive = false;
  let dedicatedActive = false;
  let triggerError = '';
  try {
    const triggers = ScriptApp.getProjectTriggers();
    for (let i = 0; i < triggers.length; i++) {
      const fn = triggers[i].getHandlerFunction();
      if (fn === 'processScheduledMessagesRecurring') recurringActive = true;
      if (fn === 'runScheduledAutoReport') dedicatedActive = true;
    }
  } catch (err) {
    triggerError = err && err.message ? err.message : String(err);
  }

  return {
    triggerInstalled: recurringActive || dedicatedActive,
    recurringTriggerActive: recurringActive,
    dedicatedReportTriggerActive: dedicatedActive,
    triggerCount: (recurringActive ? 1 : 0) + (dedicatedActive ? 1 : 0),
    hasWaApiKey: hasActiveWaCredentials_(cfg),
    hasDestination: Boolean(destCheck.valid),
    effectiveDestinationLabel: destCheck.valid
      ? (autoCfg.targetLabel || (destCheck.kind === 'group' ? (cfg.adminWaGroupName || 'Grup WA Admin Utama') : destCheck.destination))
      : 'Belum diatur',
    serverTimeWib: serverTimeWib,
    todayIso: todayIso,
    alreadySentToday: Boolean(autoCfg.lastRunDate && autoCfg.lastRunDate === todayIso),
    triggerError: triggerError
  };
}

function scheduleOneTimeQueueTrigger_(delayMs) {
  try {
    const safeDelay = Math.max(15000, Math.min(600000, Number(delayMs) || 60000));
    ScriptApp.newTrigger('processScheduledMessagesOneTime')
      .timeBased()
      .after(safeDelay)
      .create();
    return true;
  } catch (err) {
    Logger.log('Gagal membuat trigger one-time: ' + err);
    return false;
  }
}

function processScheduledMessagesRecurring() {
  const sentQueue = processScheduledMessages();
  try {
    checkAndRunAutoReport_();
  } catch (autoErr) {
    Logger.log('Info cek rekap otomatis berkala: ' + (autoErr && autoErr.message ? autoErr.message : String(autoErr)));
  }
  return sentQueue;
}

/**
 * Fungsi publik Apps Script: dapat dijalankan manual atau via trigger waktu khusus
 * untuk mengeksekusi pengecekan & pengiriman rekap otomatis harian (default jam 21:00).
 */
function runScheduledAutoReport() {
  return checkAndRunAutoReport_();
}

function processScheduledMessagesOneTime() {
  try {
    const triggers = ScriptApp.getProjectTriggers();
    for (let i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === 'processScheduledMessagesOneTime') {
        try {
          ScriptApp.deleteTrigger(triggers[i]);
        } catch (delErr) {
          Logger.log('Info hapus trigger one-time: ' + delErr);
        }
      }
    }
  } catch (err) {
    Logger.log('Info cek trigger one-time: ' + err);
  }
  return processScheduledMessages();
}

function ensureSheetWithHeaders_(ss, sheetName, targetHeaders, options) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  const lastRow = sheet.getLastRow();
  let finalHeaders = [];

  if (lastRow === 0) {
    finalHeaders = targetHeaders.slice();
    if (sheet.getMaxColumns() < finalHeaders.length) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), finalHeaders.length - sheet.getMaxColumns());
    }
    sheet.getRange(1, 1, 1, finalHeaders.length).setValues([finalHeaders]);
  } else {
    const existingCols = Math.max(sheet.getLastColumn(), 1);
    const existingRow1 = sheet.getRange(1, 1, 1, existingCols).getValues()[0];
    const isHeaderEmpty = existingRow1.every(function (cell) {
      return String(cell || '').trim() === '';
    });

    if (isHeaderEmpty) {
      finalHeaders = targetHeaders.slice();
      if (sheet.getMaxColumns() < finalHeaders.length) {
        sheet.insertColumnsAfter(sheet.getMaxColumns(), finalHeaders.length - sheet.getMaxColumns());
      }
      sheet.getRange(1, 1, 1, finalHeaders.length).setValues([finalHeaders]);
    } else {
      finalHeaders = existingRow1.map(function (h) {
        return String(h || '').trim();
      });
      const existingSet = {};
      finalHeaders.forEach(function (h) {
        if (h) existingSet[h] = true;
      });

      targetHeaders.forEach(function (h) {
        if (!existingSet[h]) {
          finalHeaders.push(h);
          if (sheet.getMaxColumns() < finalHeaders.length) {
            sheet.insertColumnsAfter(sheet.getMaxColumns(), 1);
          }
          sheet.getRange(1, finalHeaders.length).setValue(h);
        }
      });
    }
  }

  const headerCount = finalHeaders.length;
  const headerRange = sheet.getRange(1, 1, 1, headerCount);
  headerRange
    .setBackground('#065F46')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setFontFamily('Montserrat')
    .setFontSize(10)
    .setVerticalAlignment('middle')
    .setWrap(true);
  sheet.setRowHeight(1, 34);
  sheet.setFrozenRows(1);

  const maxRows = Math.max(sheet.getMaxRows(), 1000);
  const indexMap = getHeaderIndexMap_(sheet);

  if (options && options.textHeaders) {
    options.textHeaders.forEach(function (hName) {
      const col = indexMap[hName];
      if (col) {
        sheet.getRange(2, col, maxRows - 1, 1).setNumberFormat('@');
      }
    });
  }

  if (options && options.currencyHeaders) {
    options.currencyHeaders.forEach(function (hName) {
      const col = indexMap[hName];
      if (col) {
        sheet.getRange(2, col, maxRows - 1, 1).setNumberFormat('#,##0');
      }
    });
  }

  if (options && options.widthByHeader) {
    Object.keys(options.widthByHeader).forEach(function (hName) {
      const col = indexMap[hName];
      if (col) {
        sheet.setColumnWidth(col, options.widthByHeader[hName]);
      }
    });
  }

  return sheet;
}

function getHeaderIndexMap_(sheet) {
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) return {};
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const map = {};
  for (let i = 0; i < headers.length; i++) {
    const key = String(headers[i] || '').trim();
    if (key) {
      map[key] = i + 1;
    }
  }
  return map;
}

// ==================== KEAMANAN, HASHING, SANITASI & RATE LIMIT ====================
function getScriptSecret_(propKey) {
  try {
    return String(PropertiesService.getScriptProperties().getProperty(propKey) || '').trim();
  } catch (err) {
    return '';
  }
}

function getEffectiveWaApiKey_(sheetWaApiKey) {
  const fromProp = getScriptSecret_(SECRET_PROP_WA_API_KEY);
  if (fromProp) return fromProp;
  return String(sheetWaApiKey || '').trim();
}

function normalizeWAGateToken_(rawToken) {
  let clean = String(rawToken || '').trim();
  if (!clean) return '';
  clean = clean.replace(/^Bearer\s+/i, '').trim();
  clean = clean.replace(/^["']+|["']+$/g, '').trim();
  return clean;
}

function getEffectiveWAGateToken_(sheetToken) {
  const fromProp = normalizeWAGateToken_(getScriptSecret_(SECRET_PROP_WAGATE_TOKEN));
  if (fromProp) return fromProp;
  return normalizeWAGateToken_(sheetToken);
}

function hasActiveWaCredentials_(config) {
  if (!config) return false;
  if (config.waProvider === 'wagate') {
    return Boolean(String(config.wagateApiToken || '').trim());
  }
  return Boolean(String(config.waApiKey || '').trim());
}

function isValidWAGateSessionId_(sessionId) {
  const s = String(sessionId || '').trim();
  return /^[a-zA-Z0-9_-]{3,80}$/.test(s);
}

function parseCsvOrJsonStringList_(rawVal, allowedSet) {
  if (!rawVal) return [];
  let list = [];
  if (Array.isArray(rawVal)) {
    list = rawVal;
  } else {
    const str = String(rawVal || '').trim();
    if (!str) return [];
    if (str.charAt(0) === '[') {
      try {
        const parsed = JSON.parse(str);
        if (Array.isArray(parsed)) list = parsed;
      } catch (e) {
        list = str.split(',');
      }
    } else {
      list = str.split(',');
    }
  }
  const out = [];
  const seen = {};
  for (let i = 0; i < list.length; i++) {
    const item = String(list[i] || '').trim();
    if (!item) continue;
    if (allowedSet && allowedSet.indexOf(item) === -1) continue;
    if (seen[item]) continue;
    seen[item] = true;
    out.push(item);
  }
  return out;
}

function parseAdminMenuList_(rawVal) {
  const rawList = parseCsvOrJsonStringList_(rawVal, null);
  if (rawList.length === 0) return [];
  const legacyMap = {
    transaksi: ['konfirmasi', 'verifikasi'],
    rekap: ['mutasi'],
    riwayat_notif: ['riwayat_notifikasi'],
    teks_notif: ['teks_notifikasi']
  };
  const out = [];
  const seen = {};
  let hasLegacyKey = false;
  const pushValid = function (key) {
    if (VALID_ADMIN_MENU_KEYS_SERVER.indexOf(key) === -1) return;
    if (seen[key]) return;
    seen[key] = true;
    out.push(key);
  };
  for (let i = 0; i < rawList.length; i++) {
    const token = String(rawList[i] || '').trim();
    if (!token) continue;
    if (legacyMap[token]) {
      hasLegacyKey = true;
      const mapped = legacyMap[token];
      for (let m = 0; m < mapped.length; m++) {
        pushValid(mapped[m]);
      }
    } else {
      pushValid(token);
    }
  }
  if (hasLegacyKey) {
    pushValid('perangkat_wa');
    pushValid('obrolan_wa');
  }
  return out;
}

function getEffectiveAdminMenus_(adminUser, config) {
  if (adminUser && adminUser.role === 'Super Admin') {
    return VALID_ADMIN_MENU_KEYS_SERVER.concat(['akses_admin']);
  }
  if (adminUser && Array.isArray(adminUser.allowedMenus) && adminUser.allowedMenus.length > 0) {
    const normalizedUserMenus = parseAdminMenuList_(adminUser.allowedMenus);
    if (normalizedUserMenus.length > 0) return normalizedUserMenus;
  }
  const cfgMenus =
    config && Array.isArray(config.adminDefaultMenus) && config.adminDefaultMenus.length > 0
      ? parseAdminMenuList_(config.adminDefaultMenus)
      : DEFAULT_ADMIN_MENUS_SERVER;
  return cfgMenus.length > 0 ? cfgMenus : DEFAULT_ADMIN_MENUS_SERVER;
}

function isMenuAllowedForAdmin_(adminUser, config, menuKey) {
  if (!adminUser) return false;
  if (adminUser.role === 'Super Admin') return true;
  const allowed = getEffectiveAdminMenus_(adminUser, config);
  return allowed.indexOf(menuKey) !== -1;
}

function isSessionAllowedForAdmin_(adminUser, sessionId) {
  if (!adminUser) return false;
  if (adminUser.role === 'Super Admin') return true;
  const cleanSession = String(sessionId || '').trim();
  if (!cleanSession) return true;
  const allowedList = Array.isArray(adminUser.allowedWaSessions) ? adminUser.allowedWaSessions : [];
  if (allowedList.length === 0) return true;
  return allowedList.indexOf(cleanSession) !== -1;
}

function constantTimeEqual_(a, b) {
  const strA = String(a === undefined || a === null ? '' : a);
  const strB = String(b === undefined || b === null ? '' : b);
  const maxLen = Math.max(strA.length, strB.length);
  let diff = strA.length ^ strB.length;
  for (let i = 0; i < maxLen; i++) {
    const codeA = i < strA.length ? strA.charCodeAt(i) : 0;
    const codeB = i < strB.length ? strB.charCodeAt(i) : 0;
    diff |= codeA ^ codeB;
  }
  return diff === 0;
}

function sha256Hex_(inputStr) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(inputStr || ''),
    Utilities.Charset.UTF_8
  );
  let hex = '';
  for (let i = 0; i < digest.length; i++) {
    const byteVal = (digest[i] + 256) % 256;
    hex += (byteVal < 16 ? '0' : '') + byteVal.toString(16);
  }
  return hex;
}

function hashSecretWithSalt_(plainSecret) {
  const salt = sha256Hex_(Utilities.getUuid() + ':' + Date.now() + ':' + Math.random()).substring(0, 16);
  const digest = sha256Hex_(salt + ':' + String(plainSecret || ''));
  return 'sha256$' + salt + '$' + digest;
}

function isHashedSecret_(val) {
  return /^sha256\$[a-f0-9]{8,64}\$[a-f0-9]{64}$/i.test(String(val || '').trim());
}

function verifyHashedSecret_(plainCandidate, storedHash) {
  const cleanStored = String(storedHash || '').trim();
  if (!isHashedSecret_(cleanStored)) return false;
  const parts = cleanStored.split('$');
  if (parts.length !== 3) return false;
  const salt = parts[1];
  const expectedHex = parts[2].toLowerCase();
  const actualHex = sha256Hex_(salt + ':' + String(plainCandidate || '')).toLowerCase();
  return constantTimeEqual_(actualHex, expectedHex);
}

/**
 * Helper opsional di editor Apps Script untuk menyimpan hash kode akses Super Admin
 * ke Script Properties (SUPER_ADMIN_CODE_HASH) tanpa menyimpan plaintext di Sheet.
 * Contoh pemakaian dari editor Apps Script: setSuperAdminCodeHash_('KodeRahasiaAnda')
 */
function setSuperAdminCodeHash_(plainCode) {
  const clean = String(plainCode || '').trim();
  if (!clean) {
    throw new Error('Kode akses tidak boleh kosong.');
  }
  if (hasAuthInjectionPattern_(clean)) {
    throw new Error('Kode akses mengandung karakter yang dilarang demi keamanan.');
  }
  const hashed = hashSecretWithSalt_(clean);
  PropertiesService.getScriptProperties().setProperty(SECRET_PROP_SUPER_ADMIN_HASH, hashed);
  Logger.log('SUPER_ADMIN_CODE_HASH berhasil diperbarui dengan salted SHA-256.');
  return hashed;
}

/**
 * Deteksi karakter kontrol, null byte, kutip, komentar, dan pola manipulasi logika
 * pada input login sambil tetap mendukung kode akses singkat Super Admin (mis. 1 huruf/1 angka)
 * maupun nomor WhatsApp standar (+628..., 08..., 628...).
 */
function hasAuthInjectionPattern_(rawInput) {
  const str = String(rawInput === undefined || rawInput === null ? '' : rawInput);
  if (str.length === 0 || str.length > 64) return true;
  // Null byte atau karakter kontrol ASCII
  if (/[\x00-\x1F\x7F]/.test(str)) return true;
  // Karakter kutip, operator perbandingan/assignment, komentar, tag HTML, atau pemisah query
  if (/['"`=;<>{}\[\]\\|]/.test(str)) return true;
  if (/(--|\/\*|\*\/|\/\/|#)/.test(str)) return true;
  // Pola manipulasi logika berbasis kata kunci (mis. "1 OR 1", "admin AND true")
  if (/\b(or|and|union|select|insert|update|delete|drop|script)\b/i.test(str) && /\s/.test(str)) {
    return true;
  }
  return false;
}

function sanitizeTextInput_(val, maxLen, allowMultiline) {
  let s = String(val === undefined || val === null ? '' : val);
  // Hapus null byte & karakter kontrol berbahaya
  if (allowMultiline) {
    s = s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  } else {
    s = s.replace(/[\x00-\x1F\x7F]/g, ' ');
  }
  s = s.trim();
  if (maxLen && maxLen > 0 && s.length > maxLen) {
    s = s.substring(0, maxLen);
  }
  return s;
}

/**
 * Pencegahan Spreadsheet Formula Injection (CSV/Sheets Injection):
 * Setiap nilai teks yang diawali =, +, -, @, tab, atau CR/LF diawali tanda kutip tunggal (')
 * sehingga Google Sheets dan Excel memperlakukannya sebagai teks murni, bukan rumus.
 */
function sanitizeSheetCellValue_(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  if (Object.prototype.toString.call(val) === '[object Date]') return val;
  let str = String(val).replace(/\x00/g, '');
  if (!str) return '';
  // Jangan tambahkan apostrof ganda jika sudah diawali apostrof pengaman
  if (str.charAt(0) === "'") return str;
  if (/^[\s\t\r\n]*[=+\-@]/.test(str) || /^[\t\r\n]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function isSafeExternalHttpUrl_(rawUrl, options) {
  const opts = options || {};
  const str = String(rawUrl || '').trim();
  if (!str || str.length > 2048) return false;
  if (/[\x00-\x1F\x7F\s]/.test(str)) return false;

  const match = str.match(/^(https?):\/\/([^\/:?#]+)(?::(\d+))?(\/|$|\?|#)/i);
  if (!match) return false;

  const protocol = match[1].toLowerCase();
  const host = match[2].toLowerCase();

  if (opts.requireHttps && protocol !== 'https') {
    return false;
  }

  if (opts.blockPrivateHosts) {
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.localhost') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^0\./.test(host) ||
      host === 'metadata.google.internal'
    ) {
      return false;
    }
  }

  return true;
}

function checkRateLimit_(bucketName, identifier, maxRequests, windowSec) {
  try {
    const cache = CacheService.getScriptCache();
    const keyHash = sha256Hex_(String(bucketName) + ':' + String(identifier || 'global')).substring(0, 24);
    const cacheKey = 'RL_' + bucketName + '_' + keyHash;
    const nowSec = Math.floor(Date.now() / 1000);
    const raw = cache.get(cacheKey);
    let record = { count: 0, resetAt: nowSec + windowSec };

    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Number(parsed.resetAt) > nowSec) {
          record = {
            count: Number(parsed.count) || 0,
            resetAt: Number(parsed.resetAt)
          };
        }
      } catch (e) {
        record = { count: 0, resetAt: nowSec + windowSec };
      }
    }

    if (record.count >= maxRequests) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, record.resetAt - nowSec)
      };
    }

    record.count += 1;
    const ttl = Math.max(1, record.resetAt - nowSec);
    cache.put(cacheKey, JSON.stringify(record), ttl);
    return { allowed: true, retryAfterSec: 0 };
  } catch (err) {
    return { allowed: true, retryAfterSec: 0 };
  }
}

function getLoginLockoutInfo_(identifier) {
  try {
    const cache = CacheService.getScriptCache();
    const keyHash = sha256Hex_('LOGIN_LOCK:' + String(identifier || 'unknown').toLowerCase()).substring(0, 24);
    const raw = cache.get('LGN_FAIL_' + keyHash);
    if (!raw) return { locked: false, retryAfterSec: 0, count: 0 };
    const parsed = JSON.parse(raw);
    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed && Number(parsed.lockUntil || 0) > nowSec) {
      return {
        locked: true,
        retryAfterSec: Number(parsed.lockUntil) - nowSec,
        count: Number(parsed.count || 0)
      };
    }
    return { locked: false, retryAfterSec: 0, count: Number(parsed.count || 0) };
  } catch (err) {
    return { locked: false, retryAfterSec: 0, count: 0 };
  }
}

function recordLoginFailure_(identifier) {
  try {
    const cache = CacheService.getScriptCache();
    const keyHash = sha256Hex_('LOGIN_LOCK:' + String(identifier || 'unknown').toLowerCase()).substring(0, 24);
    const cacheKey = 'LGN_FAIL_' + keyHash;
    const nowSec = Math.floor(Date.now() / 1000);
    let count = 0;
    const raw = cache.get(cacheKey);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        count = Number(parsed.count || 0);
      } catch (e) {
        count = 0;
      }
    }
    count += 1;
    let lockUntil = 0;
    let ttl = LOGIN_LOCKOUT_LONG_SEC;
    if (count >= LOGIN_MAX_ATTEMPTS * 2) {
      lockUntil = nowSec + LOGIN_LOCKOUT_LONG_SEC;
      ttl = LOGIN_LOCKOUT_LONG_SEC;
    } else if (count >= LOGIN_MAX_ATTEMPTS) {
      lockUntil = nowSec + LOGIN_LOCKOUT_SHORT_SEC;
      ttl = LOGIN_LOCKOUT_LONG_SEC;
    }
    cache.put(cacheKey, JSON.stringify({ count: count, lockUntil: lockUntil }), ttl);
    return { count: count, locked: lockUntil > nowSec, retryAfterSec: Math.max(0, lockUntil - nowSec) };
  } catch (err) {
    return { count: 1, locked: false, retryAfterSec: 0 };
  }
}

function clearLoginFailures_(identifier) {
  try {
    const keyHash = sha256Hex_('LOGIN_LOCK:' + String(identifier || 'unknown').toLowerCase()).substring(0, 24);
    CacheService.getScriptCache().remove('LGN_FAIL_' + keyHash);
  } catch (err) {
    // abaikan
  }
}

function verifyFileMagicBytes_(bytes, mimeType) {
  if (!bytes || bytes.length < 4) return false;
  const b0 = (bytes[0] + 256) % 256;
  const b1 = (bytes[1] + 256) % 256;
  const b2 = (bytes[2] + 256) % 256;
  const b3 = (bytes[3] + 256) % 256;
  const mime = String(mimeType || '').toLowerCase();

  if (mime === 'image/png') {
    return b0 === 0x89 && b1 === 0x50 && b2 === 0x4E && b3 === 0x47;
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return b0 === 0xFF && b1 === 0xD8 && b2 === 0xFF;
  }
  if (mime === 'image/webp') {
    if (bytes.length < 12) return false;
    const b8 = (bytes[8] + 256) % 256;
    const b9 = (bytes[9] + 256) % 256;
    const b10 = (bytes[10] + 256) % 256;
    const b11 = (bytes[11] + 256) % 256;
    return (
      b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46 &&
      b8 === 0x57 && b9 === 0x45 && b10 === 0x42 && b11 === 0x50
    );
  }
  if (mime === 'application/pdf') {
    return b0 === 0x25 && b1 === 0x50 && b2 === 0x44 && b3 === 0x46; // %PDF
  }
  return false;
}

function sanitizeConfigForRole_(configObj, adminUser) {
  const safeConfig = Object.assign({}, configObj || {});
  const isSuperAdmin = adminUser && adminUser.role === 'Super Admin';
  safeConfig.autoReportHealth = getAutoReportHealth_(configObj);
  safeConfig.wagateConfigured = Boolean(String(configObj && configObj.wagateApiToken ? configObj.wagateApiToken : '').trim());
  if (!isSuperAdmin) {
    safeConfig.waApiKey = '';
    safeConfig.waEndpointUrl = '';
    safeConfig.wagateBaseUrl = '';
    safeConfig.wagateApiToken = '';
    safeConfig.adminWaGroupId = '';
    safeConfig.adminWaGroupLink = '';
  }
  return safeConfig;
}

function safeClientErrorMessage_(err, fallbackMsg) {
  const defaultMsg = fallbackMsg || 'Terjadi kesalahan saat memproses permintaan. Silakan coba lagi.';
  if (err) {
    Logger.log('Internal server error: ' + (err.message || String(err)) + (err.stack ? '\n' + err.stack : ''));
  }
  // Hanya teruskan pesan validasi bisnis eksplisit yang aman (ditandai dengan kode SAFE_ERR:)
  const raw = err && err.message ? String(err.message) : '';
  if (raw.indexOf('SAFE_ERR:') === 0) {
    return raw.substring(9).trim() || defaultMsg;
  }
  return defaultMsg;
}

// ==================== ENDPOINT WEB APP (GET & POST) ====================
function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = String(params.action || 'getPublicConfig').trim();

    // Blokir tegas pengiriman token sesi atau akses data sensitif melalui URL (query string)
    if (params.adminToken || action === 'getAdminData' || action === 'getInitialData' || action === 'lookupDonaturByWa') {
      return jsonResponse_({
        status: 'error',
        code: 'METHOD_NOT_ALLOWED',
        message: 'Aksi ini hanya diperbolehkan melalui permintaan POST yang aman.'
      });
    }

    if (action === 'ping') {
      const cfg = loadConfigObject_(SpreadsheetApp.getActiveSpreadsheet());
      return jsonResponse_({
        status: 'success',
        message: 'Koneksi layanan data DAIKITA aktif.',
        data: {
          namaLembaga: cfg.namaLembaga,
          tagline: cfg.tagline,
          serverTime: formatTimestamp_(new Date())
        }
      });
    }

    if (action === 'getPublicConfig') {
      return jsonResponse_({
        status: 'success',
        message: 'Konfigurasi publik siap.',
        data: getPublicConfig_()
      });
    }

    return jsonResponse_({
      status: 'error',
      message: 'Permintaan tidak dikenali.'
    });
  } catch (err) {
    return jsonResponse_({
      status: 'error',
      message: safeClientErrorMessage_(err, 'Terjadi kesalahan pada server.')
    });
  }
}

function doPost(e) {
  let lock = null;
  try {
    const payload = parseRequestBody_(e);
    const action = String(payload.action || '').trim();

    // Deteksi Webhook masuk dari WAGate (POST JSON dengan event message.*/webhook.test atau sessionId/deviceId)
    const rawWebhookEvent = String((payload && payload.event) || '').trim().toLowerCase();
    const webhookNestedData =
      payload && payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? payload.data
        : null;
    const webhookSessionCandidate = String(
      (payload && (payload.sessionId || payload.session_id || payload.deviceId || payload.device_id)) ||
      (webhookNestedData && (webhookNestedData.sessionId || webhookNestedData.session_id || webhookNestedData.deviceId)) ||
      ''
    ).trim();
    if (
      !action &&
      payload &&
      (rawWebhookEvent === 'webhook.test' ||
        rawWebhookEvent === 'message.received' ||
        rawWebhookEvent === 'message.sent' ||
        rawWebhookEvent === 'message.create' ||
        rawWebhookEvent === 'messages.upsert' ||
        (webhookSessionCandidate && (rawWebhookEvent.indexOf('message') !== -1 || payload.from || payload.sender || (webhookNestedData && (webhookNestedData.from || webhookNestedData.sender)))))
    ) {
      return jsonResponse_(handleWAGateWebhook_(payload, e));
    }

    // Deteksi Webhook masuk dari ReChat (POST JSON tanpa field "action")
    if (
      !action &&
      payload &&
      (payload.event ||
        (payload.data &&
          (payload.data.is_group !== undefined || payload.data.chat || payload.data.from)))
    ) {
      return jsonResponse_(handleRechatWebhook_(payload, e));
    }

    if (!action) {
      return jsonResponse_({
        status: 'error',
        message: 'Parameter permintaan tidak lengkap.'
      });
    }

    // Read-only, login, dan logout actions (tidak perlu lock tulis berat)
    if (action === 'getPublicConfig') {
      return jsonResponse_({
        status: 'success',
        message: 'Konfigurasi publik siap.',
        data: getPublicConfig_()
      });
    }

    if (action === 'lookupDonaturByWa') {
      const rlLookup = checkRateLimit_('LOOKUP', 'global', 120, 60);
      if (!rlLookup.allowed) {
        return jsonResponse_({
          status: 'error',
          code: 'RATE_LIMITED',
          message: 'Terlalu banyak permintaan pencarian. Silakan tunggu beberapa detik lalu coba lagi.'
        });
      }
      return jsonResponse_(handleLookupDonaturByWa_(payload));
    }

    if (action === 'loginAdmin') {
      return jsonResponse_(handleLoginAdmin_(payload));
    }

    if (action === 'logoutAdmin') {
      return jsonResponse_(handleLogoutAdmin_(payload));
    }

    if (action === 'verifyAdminSession') {
      const authCheck = requireAdminRole_(payload.adminToken, 'Admin');
      if (!authCheck.ok) return jsonResponse_(authCheck.response);
      return jsonResponse_({
        status: 'success',
        message: 'Sesi admin aktif.',
        data: { admin: authCheck.admin }
      });
    }

    if (action === 'getAdminData' || action === 'getInitialData') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_({
        status: 'success',
        message: 'Data admin berhasil disinkronkan.',
        data: getAdminDataset_(auth.admin)
      });
    }

    if (action === 'sendAdminGroupReport') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleSendAdminGroupReport_(payload, auth.admin));
    }

    if (action === 'runAutoReportNow') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleRunAutoReportNow_(payload, auth.admin));
    }

    // Aksi proxy WAGate & Obrolan WA (read/proxy ringan tanpa lock tulis spreadsheet)
    if (action === 'wagateListDevices') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateListDevices_(payload, auth.admin));
    }
    if (action === 'wagateStartSession') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateStartSession_(payload, auth.admin));
    }
    if (action === 'wagateSessionStatus') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateSessionStatus_(payload, auth.admin));
    }
    if (action === 'wagateLogoutSession') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateLogoutSession_(payload, auth.admin));
    }
    if (action === 'wagateDeleteSession') {
      const auth = requireAdminRole_(payload.adminToken, 'Super Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateDeleteSession_(payload, auth.admin));
    }
    if (action === 'wagateListGroups') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateListGroups_(payload, auth.admin));
    }
    if (action === 'wagateListWebhooks') {
      const auth = requireAdminRole_(payload.adminToken, 'Super Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateListWebhooks_(payload));
    }
    if (action === 'wagateRegisterWebhook') {
      const auth = requireAdminRole_(payload.adminToken, 'Super Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateRegisterWebhook_(payload));
    }
    if (action === 'wagateTestWebhook') {
      const auth = requireAdminRole_(payload.adminToken, 'Super Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateTestWebhook_(payload));
    }
    if (action === 'wagateDeleteWebhook') {
      const auth = requireAdminRole_(payload.adminToken, 'Super Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateDeleteWebhook_(payload));
    }
    if (action === 'wagateGetChats') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateGetChats_(payload, auth.admin));
    }
    if (action === 'wagateChatList') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateChatList_(payload, auth.admin));
    }
    if (action === 'wagateChatMessages') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateChatMessages_(payload, auth.admin));
    }
    if (action === 'wagateChatLoadOlder') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateChatLoadOlder_(payload, auth.admin));
    }
    if (action === 'wagateChatAvatars') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateChatAvatars_(payload, auth.admin));
    }
    if (action === 'wagateChatInfo') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateChatInfo_(payload, auth.admin));
    }
    if (action === 'wagateChatMedia') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateChatMedia_(payload, auth.admin));
    }
    if (action === 'wagateChatSyncGroups') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateChatSyncGroups_(payload, auth.admin));
    }
    if (action === 'wagateChatRead') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateChatRead_(payload, auth.admin));
    }
    if (action === 'wagateChatPatch') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateChatPatch_(payload, auth.admin));
    }
    if (action === 'wagateChatReact') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateChatReact_(payload, auth.admin));
    }
    if (action === 'wagateChatEdit') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateChatEdit_(payload, auth.admin));
    }
    if (action === 'wagateChatDelete') {
      const auth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!auth.ok) return jsonResponse_(auth.response);
      return jsonResponse_(handleWAGateChatDelete_(payload, auth.admin));
    }

    // Validasi hak akses SEBELUM mengambil lock tulis
    const adminOnlyActions = {
      verifikasiTransaksi: true,
      updateStatusPenyaluran: true,
      updateStatusDonatur: true,
      updateStatusGrupDonatur: true,
      bulkUpdateStatusGrupDonatur: true,
      syncGroupMembers: true,
      sendBroadcastSingle: true,
      scheduleBroadcast: true,
      processQueue: true,
      cancelScheduledMessage: true,
      updateQueueItems: true,
      uploadBroadcastFlyer: true,
      saveInviteTemplates: true,
      saveReportSettings: true,
      saveAppTextsAndNotif: true,
      savePengaturan: true,
      syncAutoReportTrigger: true,
      wagateSendChat: true,
      wagateUpdateDevice: true
    };

    const superAdminOnlyActions = {
      saveWaGatewaySettings: true,
      testNotification: true,
      saveAdminAkses: true,
      deleteAdminAkses: true
    };

    const publicWriteActions = {
      registerDonatur: true,
      updateDonaturMandiri: true,
      submitPembayaran: true
    };

    let verifiedAdmin = null;
    if (superAdminOnlyActions[action]) {
      const saAuth = requireAdminRole_(payload.adminToken, 'Super Admin');
      if (!saAuth.ok) return jsonResponse_(saAuth.response);
      verifiedAdmin = saAuth.admin;
    } else if (adminOnlyActions[action]) {
      const admAuth = requireAdminRole_(payload.adminToken, 'Admin');
      if (!admAuth.ok) return jsonResponse_(admAuth.response);
      verifiedAdmin = admAuth.admin;
    } else if (publicWriteActions[action]) {
      if (payload.adminToken) {
        verifiedAdmin = verifyAdminSession_(payload.adminToken);
      }
      if (action === 'submitPembayaran' && String(payload.jenisDonatur || '').trim() === 'Umum' && !verifiedAdmin) {
        return jsonResponse_({
          status: 'error',
          code: 'AUTH_REQUIRED',
          message: 'Sesi login Admin tidak valid atau telah berakhir. Silakan login kembali.'
        });
      }
      if (!verifiedAdmin) {
        const rlKey = String(payload.noWa || payload.originalNoWa || 'public').replace(/\D/g, '').substring(0, 16) || 'public';
        const rlPub = checkRateLimit_('PUB_WRITE_' + action, rlKey, 15, 300);
        if (!rlPub.allowed) {
          return jsonResponse_({
            status: 'error',
            code: 'RATE_LIMITED',
            message: 'Terlalu banyak permintaan dalam waktu singkat. Silakan coba beberapa menit lagi.'
          });
        }
      }
    } else {
      return jsonResponse_({
        status: 'error',
        message: 'Aksi permintaan tidak dikenali.'
      });
    }

    lock = LockService.getScriptLock();
    const lockAcquired = lock.tryLock(25000);
    if (!lockAcquired) {
      return jsonResponse_({
        status: 'error',
        message: 'Server sedang memproses permintaan lain. Silakan coba beberapa detik lagi.'
      });
    }

    let result;
    switch (action) {
      case 'registerDonatur':
        result = handleRegisterDonatur_(payload);
        break;
      case 'updateDonaturMandiri':
        result = handleUpdateDonaturMandiri_(payload);
        break;
      case 'submitPembayaran':
        result = handleSubmitPembayaran_(payload, verifiedAdmin);
        break;
      case 'verifikasiTransaksi':
        result = handleVerifikasiTransaksi_(payload);
        break;
      case 'updateStatusPenyaluran':
        result = handleUpdateStatusPenyaluran_(payload);
        break;
      case 'updateStatusDonatur':
        result = handleUpdateStatusDonatur_(payload);
        break;
      case 'updateStatusGrupDonatur':
        result = handleUpdateStatusGrupDonatur_(payload);
        break;
      case 'bulkUpdateStatusGrupDonatur':
        result = handleBulkUpdateStatusGrupDonatur_(payload);
        break;
      case 'syncGroupMembers':
        result = handleSyncGroupMembers_(payload, verifiedAdmin);
        break;
      case 'savePengaturan':
        result = handleSavePengaturan_(payload, verifiedAdmin);
        break;
      case 'saveWaGatewaySettings':
        result = handleSaveWaGatewaySettings_(payload, verifiedAdmin);
        break;
      case 'saveAdminAkses':
        result = handleSaveAdminAkses_(payload);
        break;
      case 'deleteAdminAkses':
        result = handleDeleteAdminAkses_(payload);
        break;
      case 'testNotification':
        result = handleTestNotification_(payload);
        break;
      case 'sendBroadcastSingle':
        result = handleSendBroadcastSingle_(payload, verifiedAdmin);
        break;
      case 'scheduleBroadcast':
        result = handleScheduleBroadcast_(payload, verifiedAdmin);
        break;
      case 'processQueue':
        result = handleProcessQueueNow_();
        break;
      case 'cancelScheduledMessage':
        result = handleCancelScheduledMessage_(payload);
        break;
      case 'updateQueueItems':
        result = handleUpdateQueueItems_(payload, verifiedAdmin);
        break;
      case 'uploadBroadcastFlyer':
        result = handleUploadBroadcastFlyer_(payload);
        break;
      case 'saveInviteTemplates':
        result = handleSaveInviteTemplates_(payload, verifiedAdmin);
        break;
      case 'saveReportSettings':
        result = handleSaveReportSettings_(payload, verifiedAdmin);
        break;
      case 'saveAppTextsAndNotif':
        result = handleSaveAppTextsAndNotif_(payload, verifiedAdmin);
        break;
      case 'syncAutoReportTrigger':
        result = handleSyncAutoReportTrigger_(payload, verifiedAdmin);
        break;
      case 'wagateSendChat':
        result = handleWAGateSendChat_(payload, verifiedAdmin);
        break;
      case 'wagateUpdateDevice':
        result = handleWAGateUpdateDevice_(payload, verifiedAdmin);
        break;
      default:
        return jsonResponse_({
          status: 'error',
          message: 'Aksi permintaan tidak dikenali.'
        });
    }

    return jsonResponse_(result);
  } catch (err) {
    return jsonResponse_({
      status: 'error',
      message: safeClientErrorMessage_(err, 'Terjadi kesalahan saat memproses permintaan.')
    });
  } finally {
    if (lock) {
      try {
        lock.releaseLock();
      } catch (releaseErr) {
        Logger.log('Gagal melepas lock: ' + releaseErr);
      }
    }
  }
}

// ==================== HANDLER PENGATURAN & KONFIGURASI ====================
function sanitizeLegacyBrandText_(val) {
  return String(val || '')
    .replace(/kafalah\s*da['’`]?i/gi, 'Dakwah Pelosok')
    .replace(/penyaluran\s+kafalah/gi, 'penyaluran donasi')
    .replace(/\bkafalah\b/gi, 'Dakwah Pelosok')
    .replace(/\s*[-–—|•]?\s*wahdah\s+islamiyah\b/gi, '')
    .replace(/\bwahdah\s+islamiyah\b/gi, 'DAIKITA')
    .replace(/\s*[-–—|•]?\s*\bwahdah\b/gi, '')
    .replace(/\bDAIKITA\s*[-–—]\s*Dakwah Pelosok/gi, 'DAIKITA — Dakwah Pelosok')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

function buildDefaultSettingsMap_() {
  return {
    namaLembaga: NAMA_LEMBAGA,
    appBrandName: DEFAULT_APP_BRAND_NAME,
    appProgramFocus: DEFAULT_APP_PROGRAM_FOCUS,
    tagline: TAGLINE_LEMBAGA,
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
    showQris: 'true',
    showRekening: 'true',
    defaultNominal: '50000',
    defaultTglPengingat: '5',
    catatanPembayaran: 'Penyaluran donasi tetap Dakwah Pelosok hanya melalui rekening resmi atau QRIS lembaga.',
    infoRekening: JSON.stringify(INFO_REKENING_DEFAULT),
    enableWaNotif: 'true',
    waProvider: 'rechat',
    waEndpointUrl: DEFAULT_WA_ENDPOINT,
    waApiKey: DEFAULT_WA_API_KEY,
    wagateBaseUrl: DEFAULT_WAGATE_BASE_URL,
    wagateApiToken: '',
    wagateDefaultSessionId: '',
    adminDefaultMenus: JSON.stringify(DEFAULT_ADMIN_MENUS_SERVER),
    waTemplates: JSON.stringify(DEFAULT_WA_TEMPLATES),
    waFollowupTemplates: JSON.stringify(DEFAULT_WA_FOLLOWUP_TEMPLATES),
    waFollowupDelaySec: '60',
    waReminderTemplates: JSON.stringify(DEFAULT_WA_REMINDER_TEMPLATES),
    waInviteTemplates: JSON.stringify(DEFAULT_WA_INVITE_TEMPLATES),
    waAdminRegisterTemplate: DEFAULT_WA_ADMIN_REGISTER_TEMPLATE,
    waAdminPaymentTemplate: DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE,
    showWaGroupPublic: 'true',
    waGroupName: 'Donatur Tetap DAIKITA — Dakwah Pelosok',
    waGroupLink: '',
    waGroupId: '',
    callCenterWa: DEFAULT_CALL_CENTER_WA,
    callCenterLabel: DEFAULT_CALL_CENTER_LABEL,
    waManualConfirmTemplate: DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE,
    enableAdminWaGroupNotif: 'false',
    adminWaGroupName: 'Grup Admin DAIKITA — Dakwah Pelosok',
    adminWaGroupLink: '',
    adminWaGroupId: '',
    enableEmailNotif: 'true',
    emailSenderAlias: DEFAULT_EMAIL_ALIAS,
    emailSenderName: DEFAULT_EMAIL_SENDER_NAME,
    emailFooterNote: DEFAULT_EMAIL_FOOTER_NOTE,
    emailTemplateDaftar: JSON.stringify(DEFAULT_EMAIL_TEMPLATE_DAFTAR),
    emailTemplateReminder: JSON.stringify(DEFAULT_EMAIL_TEMPLATE_REMINDER),
    emailTemplates: JSON.stringify([DEFAULT_EMAIL_TEMPLATE_DAFTAR, DEFAULT_EMAIL_TEMPLATE_REMINDER]),
    reportTemplates: JSON.stringify(DEFAULT_REPORT_TEMPLATES_SERVER),
    reportTargets: JSON.stringify([]),
    autoReportConfig: JSON.stringify(DEFAULT_AUTO_REPORT_CONFIG_SERVER)
  };
}

function writeSettingsMap_(sheet, map) {
  const rows = Object.keys(map).map(function (k) {
    const safeVal = sanitizeSheetCellValue_(map[k] === undefined || map[k] === null ? '' : String(map[k]));
    return [sanitizeSheetCellValue_(k), safeVal];
  });
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, 2).clearContent();
  }
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, 2).setNumberFormat('@').setValues(rows);
  }
}

function parseTemplateArray_(rawJson, fallback) {
  try {
    const parsed = JSON.parse(rawJson || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      const clean = parsed.map(function (t) { return String(t || '').trim(); }).filter(Boolean);
      if (clean.length > 0) return clean;
    }
  } catch (e) {
    // fallback
  }
  return fallback;
}

function parseSingleEmailTemplate_(rawJson, fallback) {
  try {
    const parsed = JSON.parse(rawJson || '{}');
    if (parsed && String(parsed.subject || '').trim() && String(parsed.body || '').trim()) {
      return {
        subject: String(parsed.subject).trim(),
        body: String(parsed.body).trim()
      };
    }
  } catch (e) {
    // fallback
  }
  return fallback;
}

function loadConfigObject_(ss) {
  const defaults = buildDefaultSettingsMap_();
  const sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  const rawMap = Object.assign({}, defaults);

  if (sheet && sheet.getLastRow() > 1) {
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
    data.forEach(function (row) {
      const key = String(row[0] || '').trim();
      const val = row[1];
      if (key) {
        rawMap[key] = val === undefined || val === null ? '' : String(val);
      }
    });
  }

  let parsedRekening = INFO_REKENING_DEFAULT;
  try {
    const candidate = JSON.parse(rawMap.infoRekening || '[]');
    if (Array.isArray(candidate) && candidate.length > 0) {
      parsedRekening = candidate;
    }
  } catch (e) {
    parsedRekening = INFO_REKENING_DEFAULT;
  }

  const parsedWaTemplates = parseTemplateArray_(rawMap.waTemplates, DEFAULT_WA_TEMPLATES);
  const parsedWaFollowupTemplates = parseTemplateArray_(rawMap.waFollowupTemplates, DEFAULT_WA_FOLLOWUP_TEMPLATES);
  const parsedWaReminderTemplates = parseTemplateArray_(rawMap.waReminderTemplates, DEFAULT_WA_REMINDER_TEMPLATES);
  const parsedWaInviteTemplates = parseTemplateArray_(rawMap.waInviteTemplates, DEFAULT_WA_INVITE_TEMPLATES);

  const parsedEmailDaftar = parseSingleEmailTemplate_(rawMap.emailTemplateDaftar, DEFAULT_EMAIL_TEMPLATE_DAFTAR);
  const parsedEmailReminder = parseSingleEmailTemplate_(rawMap.emailTemplateReminder, DEFAULT_EMAIL_TEMPLATE_REMINDER);

  const effectiveWaKey = getEffectiveWaApiKey_(rawMap.waApiKey);
  const candidateWaEndpoint = String(rawMap.waEndpointUrl || '').trim();
  const effectiveWaEndpoint =
    candidateWaEndpoint && isSafeExternalHttpUrl_(candidateWaEndpoint, { requireHttps: true, blockPrivateHosts: true })
      ? candidateWaEndpoint
      : DEFAULT_WA_ENDPOINT;
  const effectiveWAGateToken = getEffectiveWAGateToken_(rawMap.wagateApiToken);
  const candidateWAGateUrl = String(rawMap.wagateBaseUrl || '').trim().replace(/\/+$/, '');
  const effectiveWAGateUrl =
    candidateWAGateUrl && isSafeExternalHttpUrl_(candidateWAGateUrl, { requireHttps: true, blockPrivateHosts: true })
      ? candidateWAGateUrl
      : DEFAULT_WAGATE_BASE_URL;
  const effectiveWaProvider = String(rawMap.waProvider || '').trim().toLowerCase() === 'wagate' ? 'wagate' : 'rechat';
  const effectiveWAGateDefaultSession = String(rawMap.wagateDefaultSessionId || '').trim();
  const parsedAdminDefaultMenus = parseAdminMenuList_(rawMap.adminDefaultMenus);
  const effectiveEmailAlias = String(rawMap.emailSenderAlias || '').trim() || DEFAULT_EMAIL_ALIAS;
  const effectiveEmailName = String(rawMap.emailSenderName || '').trim() || DEFAULT_EMAIL_SENDER_NAME;
  const delayNum = parseNumber_(rawMap.waFollowupDelaySec);

  return {
    namaLembaga: sanitizeLegacyBrandText_(rawMap.namaLembaga || NAMA_LEMBAGA) || NAMA_LEMBAGA,
    appBrandName: String(rawMap.appBrandName || '').trim() || sanitizeLegacyBrandText_(rawMap.namaLembaga || DEFAULT_APP_BRAND_NAME) || DEFAULT_APP_BRAND_NAME,
    appProgramFocus: String(rawMap.appProgramFocus || '').trim() || DEFAULT_APP_PROGRAM_FOCUS,
    tagline: String(rawMap.tagline || TAGLINE_LEMBAGA).trim() || TAGLINE_LEMBAGA,
    logoUrl: String(rawMap.logoUrl || DEFAULT_LOGO_URL).trim() || DEFAULT_LOGO_URL,
    faviconUrl: String(rawMap.faviconUrl || '').trim(),
    browserTitleFormat: String(rawMap.browserTitleFormat || '').trim() || DEFAULT_BROWSER_TITLE_FORMAT,
    publicDaftarTitle: String(rawMap.publicDaftarTitle || '').trim() || DEFAULT_PUBLIC_DAFTAR_TITLE,
    publicDaftarSubtitle: String(rawMap.publicDaftarSubtitle || '').trim() || DEFAULT_PUBLIC_DAFTAR_SUBTITLE,
    publicBayarTitle: String(rawMap.publicBayarTitle || '').trim() || DEFAULT_PUBLIC_BAYAR_TITLE,
    publicBayarSubtitle: String(rawMap.publicBayarSubtitle || '').trim() || DEFAULT_PUBLIC_BAYAR_SUBTITLE,
    adminLoginTitle: String(rawMap.adminLoginTitle || '').trim() || DEFAULT_ADMIN_LOGIN_TITLE,
    adminLoginSubtitle: String(rawMap.adminLoginSubtitle || '').trim() || DEFAULT_ADMIN_LOGIN_SUBTITLE,
    qrisUrl: String(rawMap.qrisUrl || '').trim(),
    qrisMerchantName: sanitizeLegacyBrandText_(rawMap.qrisMerchantName || NAMA_LEMBAGA) || NAMA_LEMBAGA,
    showQris: String(rawMap.showQris || 'true').toLowerCase() !== 'false',
    showRekening: String(rawMap.showRekening || 'true').toLowerCase() !== 'false',
    defaultNominal: parseNumber_(rawMap.defaultNominal) || 50000,
    defaultTglPengingat: Math.min(31, Math.max(1, parseNumber_(rawMap.defaultTglPengingat) || 5)),
    catatanPembayaran: sanitizeLegacyBrandText_(rawMap.catatanPembayaran || ''),
    infoRekening: parsedRekening,
    enableWaNotif: String(rawMap.enableWaNotif || 'true').toLowerCase() !== 'false',
    waProvider: effectiveWaProvider,
    waEndpointUrl: effectiveWaEndpoint,
    waApiKey: effectiveWaKey,
    wagateBaseUrl: effectiveWAGateUrl,
    wagateApiToken: effectiveWAGateToken,
    wagateDefaultSessionId: effectiveWAGateDefaultSession,
    wagateConfigured: Boolean(effectiveWAGateToken),
    adminDefaultMenus: parsedAdminDefaultMenus.length > 0 ? parsedAdminDefaultMenus : DEFAULT_ADMIN_MENUS_SERVER,
    waTemplates: parsedWaTemplates,
    waFollowupTemplates: parsedWaFollowupTemplates,
    waFollowupDelaySec: delayNum >= 15 && delayNum <= 600 ? delayNum : 60,
    waReminderTemplates: parsedWaReminderTemplates,
    waInviteTemplates: parsedWaInviteTemplates,
    waAdminRegisterTemplate: String(rawMap.waAdminRegisterTemplate || '').trim() || DEFAULT_WA_ADMIN_REGISTER_TEMPLATE,
    waAdminPaymentTemplate: String(rawMap.waAdminPaymentTemplate || '').trim() || DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE,
    showWaGroupPublic: String(rawMap.showWaGroupPublic || 'true').toLowerCase() !== 'false',
    waGroupName: sanitizeLegacyBrandText_(rawMap.waGroupName || 'Donatur Tetap DAIKITA — Dakwah Pelosok'),
    waGroupLink: String(rawMap.waGroupLink || '').trim(),
    waGroupId: String(rawMap.waGroupId || '').trim(),
    callCenterWa: safeNormalizeOrKeep_(rawMap.callCenterWa || ''),
    callCenterLabel: String(rawMap.callCenterLabel || DEFAULT_CALL_CENTER_LABEL).trim() || DEFAULT_CALL_CENTER_LABEL,
    waManualConfirmTemplate:
      String(rawMap.waManualConfirmTemplate || '').trim() || DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE,
    enableAdminWaGroupNotif: String(rawMap.enableAdminWaGroupNotif || 'false').toLowerCase() === 'true',
    adminWaGroupName: sanitizeLegacyBrandText_(rawMap.adminWaGroupName || 'Grup Admin DAIKITA — Dakwah Pelosok'),
    adminWaGroupLink: String(rawMap.adminWaGroupLink || '').trim(),
    adminWaGroupId: String(rawMap.adminWaGroupId || '').trim(),
    enableEmailNotif: String(rawMap.enableEmailNotif || 'true').toLowerCase() !== 'false',
    emailSenderAlias: effectiveEmailAlias,
    emailSenderName: sanitizeLegacyBrandText_(effectiveEmailName) || DEFAULT_EMAIL_SENDER_NAME,
    emailFooterNote: String(rawMap.emailFooterNote || '').trim() || DEFAULT_EMAIL_FOOTER_NOTE,
    emailTemplateDaftar: parsedEmailDaftar,
    emailTemplateReminder: parsedEmailReminder,
    emailTemplates: [parsedEmailDaftar, parsedEmailReminder],
    reportTemplates: parseReportTemplatesServer_(rawMap.reportTemplates),
    reportTargets: parseReportTargetsServer_(rawMap.reportTargets),
    autoReportConfig: parseAutoReportConfigServer_(rawMap.autoReportConfig)
  };
}

function parseReportTemplatesServer_(rawStr) {
  let parsed = {};
  if (rawStr) {
    try {
      const obj = typeof rawStr === 'string' ? JSON.parse(rawStr) : rawStr;
      if (obj && typeof obj === 'object') parsed = obj;
    } catch (e) {
      parsed = {};
    }
  }
  const out = {};
  for (let i = 0; i < VALID_REPORT_TYPES_SERVER.length; i++) {
    const key = VALID_REPORT_TYPES_SERVER[i];
    const val = String(parsed[key] || '').trim();
    out[key] = val || DEFAULT_REPORT_TEMPLATES_SERVER[key];
  }
  return out;
}

function parseReportTargetsServer_(rawStr) {
  let list = [];
  if (rawStr) {
    try {
      const parsed = typeof rawStr === 'string' ? JSON.parse(rawStr) : rawStr;
      if (Array.isArray(parsed)) list = parsed;
    } catch (e) {
      list = [];
    }
  }
  const out = [];
  const seen = {};
  for (let i = 0; i < list.length && out.length < 30; i++) {
    const item = list[i];
    if (!item) continue;
    const dest = normalizeWaDestinationServer_(item.destination);
    if (!dest.valid) continue;
    const key = dest.destination.toLowerCase();
    if (seen[key]) continue;
    seen[key] = true;
    out.push({
      id: String(item.id || ('tgt-' + (i + 1))).trim().substring(0, 48),
      label: sanitizeLegacyBrandText_(item.label || (dest.kind === 'group' ? 'Grup WA' : dest.destination)).substring(0, 80) || 'Tujuan WA',
      destination: dest.destination,
      kind: dest.kind
    });
  }
  return out;
}

function parseAutoReportConfigServer_(rawStr) {
  let parsed = {};
  if (rawStr) {
    try {
      const obj = typeof rawStr === 'string' ? JSON.parse(rawStr) : rawStr;
      if (obj && typeof obj === 'object') parsed = obj;
    } catch (e) {
      parsed = {};
    }
  }
  const h = Number(parsed.hour);
  const m = Number(parsed.minute);
  const rt = String(parsed.reportType || '').trim();
  const safeReportType = VALID_REPORT_TYPES_SERVER.indexOf(rt) !== -1 ? rt : DEFAULT_AUTO_REPORT_CONFIG_SERVER.reportType;
  const rawDays = Array.isArray(parsed.days)
    ? parsed.days.map(function (d) { return String(d).trim(); }).filter(function (d) {
        return d === 'everyday' || ['0', '1', '2', '3', '4', '5', '6'].indexOf(d) !== -1;
      })
    : [];
  const destCheck = normalizeWaDestinationServer_(parsed.targetDestination);
  return {
    enabled: Boolean(parsed.enabled),
    hour: isFinite(h) && h >= 0 && h <= 23 ? Math.floor(h) : 21,
    minute: isFinite(m) && m >= 0 && m <= 59 ? Math.floor(m) : 0,
    days: rawDays.length > 0 ? rawDays : ['everyday'],
    reportType: safeReportType,
    sendMode: parsed.sendMode === 'text' ? 'text' : 'image_caption',
    targetDestination: destCheck.valid ? destCheck.destination : '',
    targetLabel: sanitizeLegacyBrandText_(parsed.targetLabel || 'Grup WA Admin Utama').substring(0, 80) || 'Grup WA Admin Utama',
    lastRunDate: String(parsed.lastRunDate || '').trim().substring(0, 10),
    lastRunAt: String(parsed.lastRunAt || '').trim().substring(0, 25),
    lastRunStatus: String(parsed.lastRunStatus || '').trim().substring(0, 240)
  };
}

function normalizeWaDestinationServer_(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { valid: false, destination: '', kind: 'group', error: 'Tujuan WhatsApp kosong.' };
  if (trimmed.indexOf('@g.us') !== -1) {
    if (!/^[0-9A-Za-z_-]{6,64}@g\.us$/.test(trimmed)) {
      return { valid: false, destination: '', kind: 'group', error: 'Format ID Grup WA tidak valid (contoh: 120363xxxxx@g.us).' };
    }
    return { valid: true, destination: trimmed, kind: 'group' };
  }
  const waCheck = validateAndNormalizeWA_(trimmed);
  if (!waCheck.valid) {
    return { valid: false, destination: '', kind: 'individual', error: waCheck.error || 'Format nomor WA tujuan tidak valid.' };
  }
  return { valid: true, destination: waCheck.normalized, kind: 'individual' };
}

function handleSavePengaturan_(payload, verifiedAdmin) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  }

  const isSuperAdmin = Boolean(verifiedAdmin && verifiedAdmin.role === 'Super Admin');
  const current = loadConfigObject_(ss);
  let logoUrl = payload.logoUrl !== undefined ? String(payload.logoUrl || '').trim() : current.logoUrl;
  let qrisUrl = payload.qrisUrl !== undefined ? String(payload.qrisUrl || '').trim() : current.qrisUrl;

  if (payload.logoBase64) {
    const logoUpload = uploadAssetToDrive_({
      fileBase64: String(payload.logoBase64),
      fileMimeType: String(payload.logoMimeType || 'image/png'),
      fileName: String(payload.logoFileName || 'logo-lembaga.png'),
      prefix: 'LOGO'
    });
    logoUrl = logoUpload.directImageUrl;
  }

  if (payload.qrisBase64) {
    const qrisUpload = uploadAssetToDrive_({
      fileBase64: String(payload.qrisBase64),
      fileMimeType: String(payload.qrisMimeType || 'image/png'),
      fileName: String(payload.qrisFileName || 'qris-lembaga.png'),
      prefix: 'QRIS'
    });
    qrisUrl = qrisUpload.directImageUrl;
  }

  const rekeningInput = Array.isArray(payload.infoRekening)
    ? payload.infoRekening
        .map(function (r) {
          return {
            bank: String((r && r.bank) || '').trim(),
            nomor: String((r && r.nomor) || '').trim(),
            atasNama: String((r && r.atasNama) || '').trim()
          };
        })
        .filter(function (r) {
          return r.bank !== '' && r.nomor !== '';
        })
    : current.infoRekening;

  const waTemplatesInput = Array.isArray(payload.waTemplates)
    ? payload.waTemplates.map(function (t) { return String(t || '').trim(); }).filter(Boolean)
    : current.waTemplates;

  const waFollowupInput = Array.isArray(payload.waFollowupTemplates)
    ? payload.waFollowupTemplates.map(function (t) { return String(t || '').trim(); }).filter(Boolean)
    : current.waFollowupTemplates;

  const waReminderInput = Array.isArray(payload.waReminderTemplates)
    ? payload.waReminderTemplates.map(function (t) { return String(t || '').trim(); }).filter(Boolean)
    : current.waReminderTemplates;

  const waInviteInput = Array.isArray(payload.waInviteTemplates)
    ? payload.waInviteTemplates.map(function (t) { return String(t || '').trim(); }).filter(Boolean)
    : current.waInviteTemplates;

  const emailDaftarInput =
    payload.emailTemplateDaftar &&
    String(payload.emailTemplateDaftar.subject || '').trim() &&
    String(payload.emailTemplateDaftar.body || '').trim()
      ? {
          subject: String(payload.emailTemplateDaftar.subject).trim(),
          body: String(payload.emailTemplateDaftar.body).trim()
        }
      : current.emailTemplateDaftar;

  const emailReminderInput =
    payload.emailTemplateReminder &&
    String(payload.emailTemplateReminder.subject || '').trim() &&
    String(payload.emailTemplateReminder.body || '').trim()
      ? {
          subject: String(payload.emailTemplateReminder.subject).trim(),
          body: String(payload.emailTemplateReminder.body).trim()
        }
      : current.emailTemplateReminder;

  const delayVal = parseNumber_(payload.waFollowupDelaySec);
  const safeDelay = delayVal >= 15 && delayVal <= 600 ? delayVal : current.waFollowupDelaySec || 60;

  const rawCallCenterWa =
    payload.callCenterWa !== undefined ? String(payload.callCenterWa || '').trim() : current.callCenterWa;
  const cleanCallCenterWa = rawCallCenterWa ? safeNormalizeOrKeep_(rawCallCenterWa) : '';

  const candidateEndpoint = isSuperAdmin
    ? (String(payload.waEndpointUrl !== undefined ? payload.waEndpointUrl : current.waEndpointUrl).trim() || DEFAULT_WA_ENDPOINT)
    : (String(current.waEndpointUrl || '').trim() || DEFAULT_WA_ENDPOINT);
  if (isSuperAdmin && !isSafeExternalHttpUrl_(candidateEndpoint, { requireHttps: true, blockPrivateHosts: true })) {
    return {
      status: 'error',
      message: 'URL Endpoint WA tidak valid. Wajib menggunakan HTTPS ke alamat publik yang sah.'
    };
  }

  const candidateGroupLink = String(
    payload.waGroupLink !== undefined ? payload.waGroupLink : current.waGroupLink
  ).trim();
  if (candidateGroupLink && !isSafeExternalHttpUrl_(candidateGroupLink, { requireHttps: false, blockPrivateHosts: true })) {
    return { status: 'error', message: 'Link Grup WA Donatur tidak valid (wajib diawali https://).' };
  }

  const candidateAdminGroupLink = String(
    payload.adminWaGroupLink !== undefined ? payload.adminWaGroupLink : current.adminWaGroupLink
  ).trim();
  if (candidateAdminGroupLink && !isSafeExternalHttpUrl_(candidateAdminGroupLink, { requireHttps: false, blockPrivateHosts: true })) {
    return { status: 'error', message: 'Link Grup WA Admin tidak valid (wajib diawali https://).' };
  }

  if (logoUrl && !isSafeExternalHttpUrl_(logoUrl, { requireHttps: false, blockPrivateHosts: true })) {
    return { status: 'error', message: 'URL Logo tidak valid (wajib diawali https://).' };
  }
  if (qrisUrl && !isSafeExternalHttpUrl_(qrisUrl, { requireHttps: false, blockPrivateHosts: true })) {
    return { status: 'error', message: 'URL QRIS tidak valid (wajib diawali https://).' };
  }

  // Bidang teknis & kredensial gateway WA hanya boleh diubah oleh Super Admin
  const rawSavedWaKey = isSuperAdmin
    ? String(payload.waApiKey !== undefined ? payload.waApiKey : current.waApiKey).trim()
    : String(current.waApiKey || '').trim();
  const nextWaProvider = isSuperAdmin
    ? (payload.waProvider !== undefined
        ? (String(payload.waProvider).trim().toLowerCase() === 'wagate' ? 'wagate' : 'rechat')
        : current.waProvider || 'rechat')
    : (current.waProvider || 'rechat');
  const candidateWAGateUrl = isSuperAdmin
    ? (String(payload.wagateBaseUrl !== undefined ? payload.wagateBaseUrl : current.wagateBaseUrl)
        .trim()
        .replace(/\/+$/, '') || DEFAULT_WAGATE_BASE_URL)
    : (String(current.wagateBaseUrl || '').trim().replace(/\/+$/, '') || DEFAULT_WAGATE_BASE_URL);
  if (isSuperAdmin && !isSafeExternalHttpUrl_(candidateWAGateUrl, { requireHttps: true, blockPrivateHosts: true })) {
    return {
      status: 'error',
      message: 'URL Server WAGate tidak valid. Wajib menggunakan HTTPS ke alamat publik yang sah.'
    };
  }
  const rawSavedWAGateToken = isSuperAdmin
    ? normalizeWAGateToken_(payload.wagateApiToken !== undefined ? payload.wagateApiToken : current.wagateApiToken)
    : String(current.wagateApiToken || '').trim();
  const rawSavedWAGateSession = isSuperAdmin
    ? String(payload.wagateDefaultSessionId !== undefined ? payload.wagateDefaultSessionId : current.wagateDefaultSessionId).trim()
    : String(current.wagateDefaultSessionId || '').trim();
  if (isSuperAdmin && rawSavedWAGateSession && !isValidWAGateSessionId_(rawSavedWAGateSession)) {
    return {
      status: 'error',
      message: 'Format ID Perangkat Default WAGate tidak valid (gunakan huruf, angka, tanda _ atau -).'
    };
  }
  const nextAdminDefaultMenus = isSuperAdmin
    ? (Array.isArray(payload.adminDefaultMenus)
        ? parseAdminMenuList_(payload.adminDefaultMenus)
        : current.adminDefaultMenus || DEFAULT_ADMIN_MENUS_SERVER)
    : (current.adminDefaultMenus || DEFAULT_ADMIN_MENUS_SERVER);
  const nextEmailSenderAlias = isSuperAdmin
    ? (String(payload.emailSenderAlias !== undefined ? payload.emailSenderAlias : current.emailSenderAlias).trim() || DEFAULT_EMAIL_ALIAS)
    : (String(current.emailSenderAlias || '').trim() || DEFAULT_EMAIL_ALIAS);

  const updatedMap = {
    namaLembaga: sanitizeLegacyBrandText_(payload.namaLembaga || current.namaLembaga) || NAMA_LEMBAGA,
    appBrandName: String(payload.appBrandName !== undefined ? payload.appBrandName : current.appBrandName).trim() || current.appBrandName || DEFAULT_APP_BRAND_NAME,
    appProgramFocus: String(payload.appProgramFocus !== undefined ? payload.appProgramFocus : current.appProgramFocus).trim() || current.appProgramFocus || DEFAULT_APP_PROGRAM_FOCUS,
    tagline: sanitizeTextInput_(payload.tagline || current.tagline, 200, false) || TAGLINE_LEMBAGA,
    logoUrl: logoUrl,
    faviconUrl: String(payload.faviconUrl !== undefined ? payload.faviconUrl : current.faviconUrl).trim(),
    browserTitleFormat: String(payload.browserTitleFormat !== undefined ? payload.browserTitleFormat : current.browserTitleFormat).trim() || DEFAULT_BROWSER_TITLE_FORMAT,
    publicDaftarTitle: String(payload.publicDaftarTitle !== undefined ? payload.publicDaftarTitle : current.publicDaftarTitle).trim() || DEFAULT_PUBLIC_DAFTAR_TITLE,
    publicDaftarSubtitle: String(payload.publicDaftarSubtitle !== undefined ? payload.publicDaftarSubtitle : current.publicDaftarSubtitle).trim() || DEFAULT_PUBLIC_DAFTAR_SUBTITLE,
    publicBayarTitle: String(payload.publicBayarTitle !== undefined ? payload.publicBayarTitle : current.publicBayarTitle).trim() || DEFAULT_PUBLIC_BAYAR_TITLE,
    publicBayarSubtitle: String(payload.publicBayarSubtitle !== undefined ? payload.publicBayarSubtitle : current.publicBayarSubtitle).trim() || DEFAULT_PUBLIC_BAYAR_SUBTITLE,
    adminLoginTitle: String(payload.adminLoginTitle !== undefined ? payload.adminLoginTitle : current.adminLoginTitle).trim() || DEFAULT_ADMIN_LOGIN_TITLE,
    adminLoginSubtitle: String(payload.adminLoginSubtitle !== undefined ? payload.adminLoginSubtitle : current.adminLoginSubtitle).trim() || DEFAULT_ADMIN_LOGIN_SUBTITLE,
    qrisUrl: qrisUrl,
    qrisMerchantName: sanitizeLegacyBrandText_(
      payload.qrisMerchantName !== undefined ? payload.qrisMerchantName : current.qrisMerchantName
    ),
    showQris: payload.showQris === false ? 'false' : (payload.showQris === true ? 'true' : (current.showQris === false ? 'false' : 'true')),
    showRekening: payload.showRekening === false ? 'false' : (payload.showRekening === true ? 'true' : (current.showRekening === false ? 'false' : 'true')),
    defaultNominal: String(Math.min(MAX_DONATION_NOMINAL, parseNumber_(payload.defaultNominal) || current.defaultNominal || 50000)),
    defaultTglPengingat: String(Math.min(31, Math.max(1, parseNumber_(payload.defaultTglPengingat) || current.defaultTglPengingat || 5))),
    catatanPembayaran: sanitizeLegacyBrandText_(
      payload.catatanPembayaran !== undefined ? payload.catatanPembayaran : current.catatanPembayaran
    ),
    infoRekening: JSON.stringify(rekeningInput.length > 0 ? rekeningInput : current.infoRekening),
    enableWaNotif: payload.enableWaNotif === false ? 'false' : (payload.enableWaNotif === true ? 'true' : (current.enableWaNotif === false ? 'false' : 'true')),
    waProvider: nextWaProvider,
    waEndpointUrl: candidateEndpoint,
    waApiKey: rawSavedWaKey,
    wagateBaseUrl: candidateWAGateUrl,
    wagateApiToken: rawSavedWAGateToken,
    wagateDefaultSessionId: rawSavedWAGateSession,
    adminDefaultMenus: JSON.stringify(nextAdminDefaultMenus.length > 0 ? nextAdminDefaultMenus : DEFAULT_ADMIN_MENUS_SERVER),
    waTemplates: JSON.stringify(waTemplatesInput.length > 0 ? waTemplatesInput : current.waTemplates),
    waFollowupTemplates: JSON.stringify(waFollowupInput.length > 0 ? waFollowupInput : current.waFollowupTemplates),
    waFollowupDelaySec: String(safeDelay),
    waReminderTemplates: JSON.stringify(waReminderInput.length > 0 ? waReminderInput : current.waReminderTemplates),
    waInviteTemplates: JSON.stringify(waInviteInput.length > 0 ? waInviteInput : current.waInviteTemplates),
    waAdminRegisterTemplate:
      String(payload.waAdminRegisterTemplate !== undefined ? payload.waAdminRegisterTemplate : current.waAdminRegisterTemplate).trim() ||
      DEFAULT_WA_ADMIN_REGISTER_TEMPLATE,
    waAdminPaymentTemplate:
      String(payload.waAdminPaymentTemplate !== undefined ? payload.waAdminPaymentTemplate : current.waAdminPaymentTemplate).trim() ||
      DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE,
    showWaGroupPublic: payload.showWaGroupPublic === false ? 'false' : (payload.showWaGroupPublic === true ? 'true' : (current.showWaGroupPublic === false ? 'false' : 'true')),
    waGroupName: sanitizeLegacyBrandText_(
      payload.waGroupName !== undefined ? payload.waGroupName : current.waGroupName
    ),
    waGroupLink: candidateGroupLink,
    waGroupId: isSuperAdmin
      ? sanitizeTextInput_(payload.waGroupId !== undefined ? payload.waGroupId : current.waGroupId, 80, false)
      : String(current.waGroupId || ''),
    callCenterWa: cleanCallCenterWa,
    callCenterLabel:
      sanitizeTextInput_(payload.callCenterLabel !== undefined ? payload.callCenterLabel : current.callCenterLabel, 80, false) ||
      DEFAULT_CALL_CENTER_LABEL,
    waManualConfirmTemplate:
      String(
        payload.waManualConfirmTemplate !== undefined
          ? payload.waManualConfirmTemplate
          : current.waManualConfirmTemplate
      ).trim() || DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE,
    enableAdminWaGroupNotif:
      payload.enableAdminWaGroupNotif === true
        ? 'true'
        : (payload.enableAdminWaGroupNotif === false ? 'false' : (current.enableAdminWaGroupNotif ? 'true' : 'false')),
    adminWaGroupName: sanitizeLegacyBrandText_(
      payload.adminWaGroupName !== undefined ? payload.adminWaGroupName : current.adminWaGroupName
    ),
    adminWaGroupLink: candidateAdminGroupLink,
    adminWaGroupId: isSuperAdmin
      ? sanitizeTextInput_(payload.adminWaGroupId !== undefined ? payload.adminWaGroupId : current.adminWaGroupId, 80, false)
      : String(current.adminWaGroupId || ''),
    enableEmailNotif: payload.enableEmailNotif === false ? 'false' : (payload.enableEmailNotif === true ? 'true' : (current.enableEmailNotif === false ? 'false' : 'true')),
    emailSenderAlias: nextEmailSenderAlias,
    emailSenderName:
      sanitizeLegacyBrandText_(
        payload.emailSenderName !== undefined ? payload.emailSenderName : current.emailSenderName
      ) || DEFAULT_EMAIL_SENDER_NAME,
    emailFooterNote:
      String(payload.emailFooterNote !== undefined ? payload.emailFooterNote : current.emailFooterNote).trim() ||
      DEFAULT_EMAIL_FOOTER_NOTE,
    emailTemplateDaftar: JSON.stringify(emailDaftarInput),
    emailTemplateReminder: JSON.stringify(emailReminderInput),
    emailTemplates: JSON.stringify([emailDaftarInput, emailReminderInput]),
    reportTemplates: JSON.stringify(current.reportTemplates || DEFAULT_REPORT_TEMPLATES_SERVER),
    reportTargets: JSON.stringify(current.reportTargets || []),
    autoReportConfig: JSON.stringify(current.autoReportConfig || DEFAULT_AUTO_REPORT_CONFIG_SERVER)
  };

  writeSettingsMap_(sheet, updatedMap);

  if (isSuperAdmin && payload.wagateApiToken !== undefined) {
    try {
      const props = PropertiesService.getScriptProperties();
      if (rawSavedWAGateToken) {
        props.setProperty(SECRET_PROP_WAGATE_TOKEN, rawSavedWAGateToken);
      } else {
        props.deleteProperty(SECRET_PROP_WAGATE_TOKEN);
      }
    } catch (propErr) {
      Logger.log('Sinkronisasi ScriptProperties WAGATE_API_TOKEN dilewati: ' + propErr);
    }
  }

  SpreadsheetApp.flush();
  invalidatePublicConfigCache_();

  const freshCfg = loadConfigObject_(ss);
  freshCfg.autoReportHealth = getAutoReportHealth_(freshCfg);

  return {
    status: 'success',
    message: 'Pengaturan aplikasi berhasil disimpan.',
    data: {
      config: sanitizeConfigForRole_(freshCfg, verifiedAdmin)
    }
  };
}

/**
 * Endpoint khusus Admin & Super Admin untuk mengubah seluruh teks tampilan aplikasi,
 * favicon, format notifikasi WA, format notifikasi Email, dan pengaturan rekap harian
 * tanpa menyentuh kredensial sensitif (API Key WA / Rekening).
 */
function handleSaveAppTextsAndNotif_(payload, verifiedAdmin) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  }
  const current = loadConfigObject_(ss);

  if (payload.faviconUrl !== undefined) {
    const cleanFav = String(payload.faviconUrl || '').trim();
    if (cleanFav && !isSafeExternalHttpUrl_(cleanFav, { requireHttps: false, blockPrivateHosts: true })) {
      return { status: 'error', message: 'URL Favicon tidak valid (wajib diawali https:// atau kosongkan untuk default).' };
    }
    upsertSettingKey_(sheet, 'faviconUrl', cleanFav);
  }

  const singleTextFields = [
    ['appBrandName', 120, DEFAULT_APP_BRAND_NAME],
    ['appProgramFocus', 120, DEFAULT_APP_PROGRAM_FOCUS],
    ['namaLembaga', 140, NAMA_LEMBAGA],
    ['tagline', 240, TAGLINE_LEMBAGA],
    ['browserTitleFormat', 140, DEFAULT_BROWSER_TITLE_FORMAT],
    ['publicDaftarTitle', 180, DEFAULT_PUBLIC_DAFTAR_TITLE],
    ['publicDaftarSubtitle', 400, DEFAULT_PUBLIC_DAFTAR_SUBTITLE],
    ['publicBayarTitle', 180, DEFAULT_PUBLIC_BAYAR_TITLE],
    ['publicBayarSubtitle', 400, DEFAULT_PUBLIC_BAYAR_SUBTITLE],
    ['adminLoginTitle', 140, DEFAULT_ADMIN_LOGIN_TITLE],
    ['adminLoginSubtitle', 320, DEFAULT_ADMIN_LOGIN_SUBTITLE],
    ['catatanPembayaran', 360, current.catatanPembayaran],
    ['callCenterLabel', 100, DEFAULT_CALL_CENTER_LABEL],
    ['emailSenderName', 120, DEFAULT_EMAIL_SENDER_NAME],
    ['emailFooterNote', 240, DEFAULT_EMAIL_FOOTER_NOTE]
  ];

  for (let i = 0; i < singleTextFields.length; i++) {
    const key = singleTextFields[i][0];
    const maxLen = singleTextFields[i][1];
    const fallbackVal = singleTextFields[i][2];
    if (payload[key] !== undefined) {
      const cleaned = sanitizeTextInput_(payload[key], maxLen, false) || fallbackVal;
      upsertSettingKey_(sheet, key, cleaned);
    }
  }

  const multiLineTemplates = [
    ['waManualConfirmTemplate', DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE],
    ['waAdminRegisterTemplate', DEFAULT_WA_ADMIN_REGISTER_TEMPLATE],
    ['waAdminPaymentTemplate', DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE]
  ];
  for (let m = 0; m < multiLineTemplates.length; m++) {
    const tKey = multiLineTemplates[m][0];
    const tFallback = multiLineTemplates[m][1];
    if (payload[tKey] !== undefined) {
      const cleanBody = String(payload[tKey] || '').trim().substring(0, 3500) || tFallback;
      upsertSettingKey_(sheet, tKey, cleanBody);
    }
  }

  const arrayTemplateFields = [
    ['waTemplates', DEFAULT_WA_TEMPLATES],
    ['waFollowupTemplates', DEFAULT_WA_FOLLOWUP_TEMPLATES],
    ['waReminderTemplates', DEFAULT_WA_REMINDER_TEMPLATES],
    ['waInviteTemplates', DEFAULT_WA_INVITE_TEMPLATES]
  ];
  for (let a = 0; a < arrayTemplateFields.length; a++) {
    const aKey = arrayTemplateFields[a][0];
    const aFallback = arrayTemplateFields[a][1];
    if (Array.isArray(payload[aKey])) {
      const cleanedArr = payload[aKey]
        .map(function (t) { return String(t || '').trim().substring(0, 3500); })
        .filter(Boolean)
        .slice(0, 10);
      upsertSettingKey_(sheet, aKey, JSON.stringify(cleanedArr.length > 0 ? cleanedArr : aFallback));
    }
  }

  if (payload.waFollowupDelaySec !== undefined) {
    const dNum = parseNumber_(payload.waFollowupDelaySec);
    const safeDelay = dNum >= 15 && dNum <= 600 ? Math.round(dNum) : current.waFollowupDelaySec || 60;
    upsertSettingKey_(sheet, 'waFollowupDelaySec', String(safeDelay));
  }

  if (payload.enableWaNotif !== undefined) {
    upsertSettingKey_(sheet, 'enableWaNotif', payload.enableWaNotif === false ? 'false' : 'true');
  }
  if (payload.enableEmailNotif !== undefined) {
    upsertSettingKey_(sheet, 'enableEmailNotif', payload.enableEmailNotif === false ? 'false' : 'true');
  }
  if (payload.enableAdminWaGroupNotif !== undefined) {
    upsertSettingKey_(sheet, 'enableAdminWaGroupNotif', payload.enableAdminWaGroupNotif === true ? 'true' : 'false');
  }

  let nextEmailDaftar = current.emailTemplateDaftar || DEFAULT_EMAIL_TEMPLATE_DAFTAR;
  if (payload.emailTemplateDaftar && typeof payload.emailTemplateDaftar === 'object') {
    const subj = String(payload.emailTemplateDaftar.subject || '').trim().substring(0, 240);
    const body = String(payload.emailTemplateDaftar.body || '').trim().substring(0, 5000);
    if (subj && body) {
      nextEmailDaftar = { subject: subj, body: body };
      upsertSettingKey_(sheet, 'emailTemplateDaftar', JSON.stringify(nextEmailDaftar));
    }
  }

  let nextEmailReminder = current.emailTemplateReminder || DEFAULT_EMAIL_TEMPLATE_REMINDER;
  if (payload.emailTemplateReminder && typeof payload.emailTemplateReminder === 'object') {
    const subjR = String(payload.emailTemplateReminder.subject || '').trim().substring(0, 240);
    const bodyR = String(payload.emailTemplateReminder.body || '').trim().substring(0, 5000);
    if (subjR && bodyR) {
      nextEmailReminder = { subject: subjR, body: bodyR };
      upsertSettingKey_(sheet, 'emailTemplateReminder', JSON.stringify(nextEmailReminder));
    }
  }
  upsertSettingKey_(sheet, 'emailTemplates', JSON.stringify([nextEmailDaftar, nextEmailReminder]));

  if (payload.reportTemplates && typeof payload.reportTemplates === 'object') {
    const mergedRep = Object.assign({}, current.reportTemplates || DEFAULT_REPORT_TEMPLATES_SERVER);
    for (let r = 0; r < VALID_REPORT_TYPES_SERVER.length; r++) {
      const rk = VALID_REPORT_TYPES_SERVER[r];
      if (payload.reportTemplates[rk] !== undefined) {
        mergedRep[rk] = String(payload.reportTemplates[rk] || '').trim().substring(0, 4000) || DEFAULT_REPORT_TEMPLATES_SERVER[rk];
      }
    }
    upsertSettingKey_(sheet, 'reportTemplates', JSON.stringify(mergedRep));
  }

  if (Array.isArray(payload.reportTargets)) {
    upsertSettingKey_(sheet, 'reportTargets', JSON.stringify(parseReportTargetsServer_(payload.reportTargets)));
  }

  let triggerNote = '';
  if (payload.autoReportConfig && typeof payload.autoReportConfig === 'object') {
    const prevAuto = current.autoReportConfig || DEFAULT_AUTO_REPORT_CONFIG_SERVER;
    const mergedAuto = parseAutoReportConfigServer_(Object.assign({}, prevAuto, payload.autoReportConfig));
    const scheduleChanged =
      mergedAuto.hour !== prevAuto.hour ||
      mergedAuto.minute !== prevAuto.minute ||
      (!prevAuto.enabled && mergedAuto.enabled);
    const now = new Date();
    const curMinDay =
      parseInt(Utilities.formatDate(now, TIMEZONE, 'HH'), 10) * 60 +
      parseInt(Utilities.formatDate(now, TIMEZONE, 'mm'), 10);
    const nextMinDay = mergedAuto.hour * 60 + mergedAuto.minute;

    if (scheduleChanged && nextMinDay > curMinDay) {
      mergedAuto.lastRunDate = '';
    } else {
      mergedAuto.lastRunDate = prevAuto.lastRunDate || '';
    }
    mergedAuto.lastRunAt = prevAuto.lastRunAt || '';
    mergedAuto.lastRunStatus = prevAuto.lastRunStatus || '';
    upsertSettingKey_(sheet, 'autoReportConfig', JSON.stringify(mergedAuto));

    if (mergedAuto.enabled) {
      const trigRes = ensureAutoReportTriggers_(true);
      triggerNote = trigRes.ok
        ? ' Trigger otomatis harian aktif & terverifikasi.'
        : ' Peringatan trigger: ' + trigRes.error;
    }
  }

  SpreadsheetApp.flush();
  invalidatePublicConfigCache_();

  return {
    status: 'success',
    message: 'Perubahan teks tampilan, favicon, dan format notifikasi berhasil disimpan.' + triggerNote,
    data: {
      config: sanitizeConfigForRole_(loadConfigObject_(ss), verifiedAdmin)
    }
  };
}

function handleSyncAutoReportTrigger_(payload, verifiedAdmin) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  }
  const current = loadConfigObject_(ss);
  const curAuto = Object.assign({}, current.autoReportConfig || DEFAULT_AUTO_REPORT_CONFIG_SERVER);
  if (payload && payload.enableAutoReport === true) {
    curAuto.enabled = true;
    upsertSettingKey_(sheet, 'autoReportConfig', JSON.stringify(curAuto));
    SpreadsheetApp.flush();
  }

  const trigRes = ensureAutoReportTriggers_(true);
  const freshCfg = loadConfigObject_(ss);
  const safeCfg = sanitizeConfigForRole_(freshCfg, verifiedAdmin);

  if (!trigRes.ok) {
    return {
      status: 'error',
      message: 'Gagal memasang trigger otomatis dari Web App: ' + trigRes.error + '. Jalankan fungsi aktifkanNotifikasiOtomatis() 1x di editor Apps Script.',
      data: { config: safeCfg }
    };
  }

  return {
    status: 'success',
    message: 'Trigger notifikasi otomatis harian berhasil diaktifkan (' + trigRes.triggerCount + ' trigger berkala aktif).',
    data: { config: safeCfg }
  };
}

function upsertSettingKey_(sheet, keyName, valueStr) {
  const safeKey = sanitizeSheetCellValue_(keyName);
  const safeVal = sanitizeSheetCellValue_(valueStr === undefined || valueStr === null ? '' : String(valueStr));
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const data = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (let i = 0; i < data.length; i++) {
      if (String(data[i][0] || '').trim() === String(keyName || '').trim()) {
        sheet.getRange(i + 2, 2).setNumberFormat('@').setValue(safeVal);
        return;
      }
    }
  }
  sheet.getRange(lastRow + 1, 1, 1, 2).setNumberFormat('@').setValues([[safeKey, safeVal]]);
}

function ensureMigratedDefaultLogo_(ss) {
  try {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('MIGRATED_LOGO_1OOSQ') === '1') return;
    const sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
    if (sheet) {
      upsertSettingKey_(sheet, 'logoUrl', DEFAULT_LOGO_URL);
    }
    props.setProperty('MIGRATED_LOGO_1OOSQ', '1');
  } catch (err) {
    Logger.log('Info migrasi logo default: ' + err);
  }
}

function ensureMigratedDefaultRekeningAndTemplates_(ss) {
  try {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('MIGRATED_BSI_7777767407_V2') === '1') return;
    const sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
    if (sheet && sheet.getLastRow() > 1) {
      const cfg = loadConfigObject_(ss);
      const hasOldDummyRek = cfg.infoRekening.some(function (r) {
        return String(r.nomor || '').trim() === '7123456789';
      });
      if (hasOldDummyRek) {
        upsertSettingKey_(sheet, 'infoRekening', JSON.stringify(INFO_REKENING_DEFAULT));
      }
      const hasOldAmanahTpl = cfg.waTemplates.some(function (t) {
        return t.indexOf('Ringkasan Amanah Anda') !== -1;
      });
      if (hasOldAmanahTpl) {
        upsertSettingKey_(sheet, 'waTemplates', JSON.stringify(DEFAULT_WA_TEMPLATES));
      }
      upsertSettingKey_(sheet, 'waFollowupTemplates', JSON.stringify(DEFAULT_WA_FOLLOWUP_TEMPLATES));
      upsertSettingKey_(sheet, 'waFollowupDelaySec', '60');
      upsertSettingKey_(sheet, 'waReminderTemplates', JSON.stringify(DEFAULT_WA_REMINDER_TEMPLATES));
      upsertSettingKey_(sheet, 'emailTemplateDaftar', JSON.stringify(DEFAULT_EMAIL_TEMPLATE_DAFTAR));
      upsertSettingKey_(sheet, 'emailTemplateReminder', JSON.stringify(DEFAULT_EMAIL_TEMPLATE_REMINDER));
    }
    props.setProperty('MIGRATED_BSI_7777767407_V2', '1');
  } catch (err) {
    Logger.log('Info migrasi rekening/template: ' + err);
  }
}

function ensureMigratedV3GrupFollowupAndNonAktif_(ss) {
  try {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('MIGRATED_V3_GRUP_FOLLOWUP_NONAKTIF') === '1') return;

    // 1. Pastikan template WA Pesan 2 (Save Nomor) memuat {link_grup_section}
    const cfgSheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
    if (cfgSheet && cfgSheet.getLastRow() > 1) {
      const cfg = loadConfigObject_(ss);
      const updatedFollowups = (cfg.waFollowupTemplates || DEFAULT_WA_FOLLOWUP_TEMPLATES).map(function (t) {
        const s = String(t || '').trim();
        if (!s) return s;
        if (s.indexOf('{link_grup') === -1) {
          return s + '\n{link_grup_section}';
        }
        return s;
      });
      upsertSettingKey_(cfgSheet, 'waFollowupTemplates', JSON.stringify(updatedFollowups));
    }

    // 2. Migrasi aman status 'Cuti' -> 'Non Aktif' pada Master_Donatur
    const donorSheet = ss.getSheetByName(SHEET_NAMES.DONATUR);
    if (donorSheet && donorSheet.getLastRow() > 1) {
      const idxMap = getHeaderIndexMap_(donorSheet);
      const statusCol = idxMap.Status_Aktif;
      if (statusCol) {
        const numRows = donorSheet.getLastRow() - 1;
        const vals = donorSheet.getRange(2, statusCol, numRows, 1).getValues();
        let changed = false;
        for (let i = 0; i < vals.length; i++) {
          const cur = String(vals[i][0] || '').trim().toLowerCase();
          if (cur === 'cuti') {
            vals[i][0] = 'Non Aktif';
            changed = true;
          }
        }
        if (changed) {
          donorSheet.getRange(2, statusCol, numRows, 1).setNumberFormat('@').setValues(vals);
        }
      }
    }

    props.setProperty('MIGRATED_V3_GRUP_FOLLOWUP_NONAKTIF', '1');
  } catch (err) {
    Logger.log('Info migrasi V3: ' + err);
  }
}

function backfillDonasiLainnyaSheet_(ss) {
  try {
    const trxSheet = ss.getSheetByName(SHEET_NAMES.TRANSAKSI);
    const otherSheet = ss.getSheetByName(SHEET_NAMES.DONASI_LAINNYA);
    if (!trxSheet || !otherSheet) return;

    const existingOtherIds = {};
    readSheetAsObjects_(otherSheet).forEach(function (row) {
      const id = String(row.ID_Transaksi || '').trim();
      if (id) existingOtherIds[id] = true;
    });

    const allTrx = readSheetAsObjects_(trxSheet);
    allTrx.forEach(function (row) {
      const idTrx = String(row.ID_Transaksi || '').trim();
      if (!idTrx || existingOtherIds[idTrx]) return;
      const jenis = normalizeJenisDonatur_(row.Jenis_Donatur, row.ID_Donatur);
      const donasiLainnya = Math.max(0, parseNumber_(row.Donasi_Lainnya));
      const nominalTransfer = parseNumber_(row.Nominal_Transfer);
      const nominalKomitmen = parseNumber_(row.Nominal_Komitmen);
      if (jenis === 'Umum' || donasiLainnya > 0) {
        appendDonasiLainnyaRow_(ss, {
          idTransaksi: idTrx,
          tanggalTransfer: formatIsoDateCell_(row.Tanggal_Transfer) || formatCellDateString_(row.Waktu_Input).substring(0, 10),
          bulanTagihan: formatBulanTagihan_(row.Bulan_Tagihan),
          jenisSumber: jenis === 'Umum' ? 'Donatur Insidentil' : 'Donasi Umum (Kelebihan Komitmen)',
          idDonatur: String(row.ID_Donatur || (jenis === 'Umum' ? 'UMUM' : '-')).trim(),
          namaDonatur: String(row.Nama_Donatur || 'Hamba Allah').trim(),
          noWa: safeNormalizeOrKeep_(row.No_WA),
          nominalKomitmen: jenis === 'Umum' ? 0 : nominalKomitmen,
          nominalDonasiLainnya: jenis === 'Umum' ? nominalTransfer : donasiLainnya,
          totalTransfer: nominalTransfer,
          statusVerifikasi: String(row.Status_Verifikasi || 'Pending').trim(),
          keterangan: String(row.Keterangan || '').trim(),
          linkBuktiDrive: String(row.Link_Bukti_Drive || '').trim()
        });
        existingOtherIds[idTrx] = true;
      }
    });
  } catch (err) {
    Logger.log('Info backfill Donasi_Lainnya: ' + err);
  }
}

function appendDonasiLainnyaRow_(ss, item) {
  let otherSheet = ss.getSheetByName(SHEET_NAMES.DONASI_LAINNYA);
  if (!otherSheet) {
    otherSheet = ensureSheetWithHeaders_(ss, SHEET_NAMES.DONASI_LAINNYA, HEADERS.Donasi_Lainnya, {
      textHeaders: [
        'ID_Transaksi',
        'Tanggal_Transfer',
        'Bulan_Tagihan',
        'Jenis_Sumber',
        'ID_Donatur',
        'No_WA',
        'Status_Verifikasi',
        'Keterangan'
      ],
      currencyHeaders: ['Nominal_Komitmen', 'Nominal_Donasi_Lainnya', 'Total_Transfer']
    });
  }
  appendRowByHeaderMap_(otherSheet, {
    ID_Transaksi: String(item.idTransaksi || ''),
    Tanggal_Transfer: String(item.tanggalTransfer || ''),
    Bulan_Tagihan: String(item.bulanTagihan || ''),
    Jenis_Sumber: String(item.jenisSumber || 'Kelebihan Komitmen'),
    ID_Donatur: String(item.idDonatur || '-'),
    Nama_Donatur: String(item.namaDonatur || 'Hamba Allah'),
    No_WA: String(item.noWa || ''),
    Nominal_Komitmen: Math.max(0, parseNumber_(item.nominalKomitmen)),
    Nominal_Donasi_Lainnya: Math.max(0, parseNumber_(item.nominalDonasiLainnya)),
    Total_Transfer: Math.max(0, parseNumber_(item.totalTransfer)),
    Status_Verifikasi: String(item.statusVerifikasi || 'Pending'),
    Keterangan: String(item.keterangan || ''),
    Link_Bukti_Drive: String(item.linkBuktiDrive || '')
  }, [
    'ID_Transaksi',
    'Tanggal_Transfer',
    'Bulan_Tagihan',
    'Jenis_Sumber',
    'ID_Donatur',
    'No_WA',
    'Status_Verifikasi',
    'Keterangan'
  ], ['Nominal_Komitmen', 'Nominal_Donasi_Lainnya', 'Total_Transfer']);
}

// ==================== AUTH ADMIN, PUBLIC CONFIG & LOOKUP DONATUR ====================
function normalizeAdminRole_(rawRole) {
  const r = String(rawRole || '').trim().toLowerCase();
  if (r === 'super admin' || r === 'superadmin' || r === 'super_admin') return 'Super Admin';
  return 'Admin';
}

function normalizeAdminIdentifier_(raw, role) {
  if (raw === null || raw === undefined) return '';
  const str = String(raw).trim();
  if (!str) return '';
  const waCheck = validateAndNormalizeWA_(str);
  if (waCheck.valid) return waCheck.normalized;
  if (normalizeAdminRole_(role) === 'Super Admin') {
    return str;
  }
  return str.replace(/\D/g, '');
}

function readAdminAksesList_(ss) {
  let sheet = ss.getSheetByName(SHEET_NAMES.AKSES_ADMIN);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(SHEET_NAMES.AKSES_ADMIN);
  }
  if (!sheet) return [];
  return readSheetAsObjects_(sheet).map(function (row) {
    const role = normalizeAdminRole_(row.Role);
    const allowedMenus = parseAdminMenuList_(row.Menu_Akses);
    const allowedWaSessions = parseCsvOrJsonStringList_(row.Perangkat_WA, null).filter(function (s) {
      return isValidWAGateSessionId_(s);
    });
    return {
      noWa: normalizeAdminIdentifier_(row.No_WA, role),
      nama: String(row.Nama || '').trim(),
      role: role,
      status: normalizeStatusAktif_(row.Status),
      catatan: String(row.Catatan || '').trim(),
      allowedMenus: allowedMenus.length > 0 ? allowedMenus : undefined,
      allowedWaSessions: allowedWaSessions.length > 0 ? allowedWaSessions : undefined
    };
  }).filter(function (item) {
    return item.noWa !== '';
  });
}

function createAdminSession_(adminEntry) {
  const entropy = Utilities.getUuid() + ':' + Utilities.getUuid() + ':' + Date.now() + ':' + Math.random();
  const token = sha256Hex_(entropy) + Utilities.getUuid().replace(/-/g, '');
  const nowMs = Date.now();
  const expiresAtMs = nowMs + ADMIN_SESSION_TTL_SEC * 1000;
  const sessionObj = {
    noWa: adminEntry.noWa,
    nama: adminEntry.nama,
    role: adminEntry.role,
    loginAt: formatTimestamp_(new Date(nowMs)),
    expiresAtMs: expiresAtMs,
    fromPropHash: Boolean(adminEntry.fromPropHash),
    allowedMenus: Array.isArray(adminEntry.allowedMenus) ? adminEntry.allowedMenus : undefined,
    allowedWaSessions: Array.isArray(adminEntry.allowedWaSessions) ? adminEntry.allowedWaSessions : undefined
  };
  CacheService.getScriptCache().put('ADM_SESS_' + token, JSON.stringify(sessionObj), ADMIN_SESSION_TTL_SEC);
  return {
    token: token,
    expiresAt: new Date(expiresAtMs).toISOString(),
    admin: {
      noWa: sessionObj.noWa,
      nama: sessionObj.nama,
      role: sessionObj.role,
      loginAt: sessionObj.loginAt,
      allowedMenus: sessionObj.allowedMenus,
      allowedWaSessions: sessionObj.allowedWaSessions
    }
  };
}

function handleLogoutAdmin_(payload) {
  const cleanToken = String((payload && payload.adminToken) || '').trim();
  if (cleanToken && cleanToken.length >= 16 && /^[a-f0-9-]+$/i.test(cleanToken)) {
    try {
      CacheService.getScriptCache().remove('ADM_SESS_' + cleanToken);
    } catch (err) {
      Logger.log('Info revoke token logout: ' + err);
    }
  }
  return {
    status: 'success',
    message: 'Sesi login telah diakhiri dan token dicabut.'
  };
}

function verifyAdminSession_(token) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken || cleanToken.length < 32 || !/^[a-f0-9]+$/i.test(cleanToken)) return null;
  const cached = CacheService.getScriptCache().get('ADM_SESS_' + cleanToken);
  if (!cached) return null;

  let parsed;
  try {
    parsed = JSON.parse(cached);
  } catch (err) {
    return null;
  }
  if (!parsed || !parsed.noWa) return null;
  if (parsed.expiresAtMs && Date.now() > Number(parsed.expiresAtMs)) {
    CacheService.getScriptCache().remove('ADM_SESS_' + cleanToken);
    return null;
  }

  // Jika login melalui hash SUPER_ADMIN_CODE_HASH di Script Properties, pastikan property masih aktif
  if (parsed.fromPropHash) {
    const activePropHash = getScriptSecret_(SECRET_PROP_SUPER_ADMIN_HASH);
    if (!activePropHash) {
      CacheService.getScriptCache().remove('ADM_SESS_' + cleanToken);
      return null;
    }
    return {
      noWa: parsed.noWa,
      nama: parsed.nama || 'Super Admin',
      role: 'Super Admin',
      loginAt: parsed.loginAt || ''
    };
  }

  // Verifikasi ulang ke sheet Akses_Admin agar pencabutan/ubah role/menu/perangkat berlaku langsung
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const list = readAdminAksesList_(ss);
  const matched = list.find(function (item) {
    return constantTimeEqual_(item.noWa, parsed.noWa) && item.status === 'Aktif';
  });
  if (!matched) {
    CacheService.getScriptCache().remove('ADM_SESS_' + cleanToken);
    return null;
  }

  return {
    noWa: matched.noWa,
    nama: matched.nama || parsed.nama,
    role: matched.role,
    loginAt: parsed.loginAt || '',
    allowedMenus: matched.allowedMenus,
    allowedWaSessions: matched.allowedWaSessions
  };
}

function requireAdminRole_(token, requiredRole) {
  const admin = verifyAdminSession_(token);
  if (!admin) {
    return {
      ok: false,
      response: {
        status: 'error',
        code: 'AUTH_REQUIRED',
        message: 'Sesi login Admin tidak valid atau telah berakhir. Silakan login kembali dengan nomor HP terdaftar.'
      }
    };
  }
  if (requiredRole === 'Super Admin' && admin.role !== 'Super Admin') {
    return {
      ok: false,
      response: {
        status: 'error',
        code: 'FORBIDDEN',
        message: 'Akses ditolak. Fitur ini hanya dapat diakses oleh Super Admin.'
      }
    };
  }
  return { ok: true, admin: admin };
}

function handleLoginAdmin_(payload) {
  const rawInput = String((payload && payload.noWa) || '').trim();
  if (!rawInput) {
    return { status: 'error', message: 'Masukkan nomor HP / WhatsApp terlebih dahulu.' };
  }

  // Tolak karakter kontrol, null byte, kutip, komentar, dan pola manipulasi logika
  if (hasAuthInjectionPattern_(rawInput)) {
    recordLoginFailure_('injection_guard');
    return {
      status: 'error',
      code: 'INVALID_CREDENTIALS',
      message: 'Input mengandung karakter yang tidak diizinkan. Masukkan nomor WA atau kode akses yang valid.'
    };
  }

  // Rate limit global percobaan login (cegah credential stuffing / brute force)
  const rlGlobal = checkRateLimit_('LOGIN_GLOBAL', 'all', 30, 300);
  if (!rlGlobal.allowed) {
    return {
      status: 'error',
      code: 'RATE_LIMITED',
      message: 'Terlalu banyak percobaan login. Silakan tunggu beberapa menit lalu coba lagi.'
    };
  }

  const waCheck = validateAndNormalizeWA_(rawInput);
  const lockBucketId = waCheck.valid ? waCheck.normalized : rawInput;
  const lockInfo = getLoginLockoutInfo_(lockBucketId);
  if (lockInfo.locked) {
    const mins = Math.max(1, Math.ceil(lockInfo.retryAfterSec / 60));
    return {
      status: 'error',
      code: 'LOGIN_LOCKED',
      message: 'Terlalu banyak percobaan gagal. Silakan coba lagi dalam ' + mins + ' menit.'
    };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const aksesList = readAdminAksesList_(ss);
  let matched = null;

  // 1) Cek opsional kode akses Super Admin tersimpan sebagai salted SHA-256 di Script Properties
  const propSuperHash = getScriptSecret_(SECRET_PROP_SUPER_ADMIN_HASH);
  if (propSuperHash && verifyHashedSecret_(rawInput, propSuperHash)) {
    const primarySuper = aksesList.find(function (item) {
      return item.role === 'Super Admin' && item.status === 'Aktif';
    });
    matched = {
      noWa: primarySuper ? primarySuper.noWa : 'SUPER_ADMIN',
      nama: primarySuper ? primarySuper.nama : 'Super Admin',
      role: 'Super Admin',
      status: 'Aktif',
      fromPropHash: true
    };
  }

  // 2) Kondisi khusus Super Admin di Akses_Admin: mendukung salted SHA-256 hash maupun kode akses bebas (termasuk 1 huruf/1 angka) dengan perbandingan constant-time
  if (!matched) {
    for (let i = 0; i < aksesList.length; i++) {
      const item = aksesList[i];
      if (item.role !== 'Super Admin') continue;
      const stored = String(item.noWa || '').trim();
      if (isHashedSecret_(stored)) {
        if (verifyHashedSecret_(rawInput, stored)) {
          matched = item;
          break;
        }
      } else if (
        constantTimeEqual_(stored, rawInput) ||
        (waCheck.valid && constantTimeEqual_(stored, waCheck.normalized))
      ) {
        matched = item;
        break;
      }
    }
  }

  // 3) Admin biasa: wajib memenuhi format nomor WA dan cocok secara constant-time dengan daftar yang didaftarkan Super Admin
  if (!matched && waCheck.valid) {
    for (let i = 0; i < aksesList.length; i++) {
      const item = aksesList[i];
      if (item.role === 'Super Admin') continue;
      if (constantTimeEqual_(item.noWa, waCheck.normalized)) {
        matched = item;
        break;
      }
    }
  }

  if (!matched || matched.status !== 'Aktif') {
    const failState = recordLoginFailure_(lockBucketId);
    if (failState.locked) {
      const lockMins = Math.max(1, Math.ceil(failState.retryAfterSec / 60));
      return {
        status: 'error',
        code: 'LOGIN_LOCKED',
        message: 'Terlalu banyak percobaan login gagal. Akun dikunci sementara selama ' + lockMins + ' menit.'
      };
    }
    return {
      status: 'error',
      code: 'INVALID_CREDENTIALS',
      message: 'Akses ditolak. Nomor HP / kode akses tidak terdaftar atau berstatus tidak aktif.'
    };
  }

  clearLoginFailures_(lockBucketId);
  const session = createAdminSession_(matched);
  return {
    status: 'success',
    message: 'Login berhasil sebagai ' + matched.role + ' (' + (matched.nama || matched.noWa) + ').',
    data: session
  };
}

function invalidatePublicConfigCache_() {
  try {
    CacheService.getScriptCache().remove(PUB_CONFIG_CACHE_KEY);
  } catch (e) {
    // abaikan error cache
  }
}

function invalidateDonorLookupCache_(noWa) {
  const norm = safeNormalizeOrKeep_(noWa);
  if (!norm) return;
  try {
    CacheService.getScriptCache().remove(LOOKUP_CACHE_PREFIX + norm);
  } catch (e) {
    // abaikan error cache
  }
}

function invalidateDonorLookupCacheList_(waList) {
  if (!Array.isArray(waList) || waList.length === 0) return;
  const keys = [];
  const seen = {};
  for (let i = 0; i < waList.length; i++) {
    const norm = safeNormalizeOrKeep_(waList[i]);
    if (norm && !seen[norm]) {
      seen[norm] = true;
      keys.push(LOOKUP_CACHE_PREFIX + norm);
    }
  }
  if (keys.length === 0) return;
  try {
    const cache = CacheService.getScriptCache();
    // removeAll menerima array kunci
    for (let i = 0; i < keys.length; i += 100) {
      cache.removeAll(keys.slice(i, i + 100));
    }
  } catch (e) {
    // abaikan error cache
  }
}

function getPublicConfig_() {
  try {
    const cached = CacheService.getScriptCache().get(PUB_CONFIG_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && parsed.config) return parsed;
    }
  } catch (e) {
    // lanjut baca sheet
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName(SHEET_NAMES.PENGATURAN)) {
    setupDatabase();
  }
  const fullCfg = loadConfigObject_(ss);

  // Strip kunci rahasia (waApiKey, waEndpointUrl, grup WA admin, dll.) dari respons publik
  const publicConfig = {
    namaLembaga: fullCfg.namaLembaga,
    appBrandName: fullCfg.appBrandName,
    appProgramFocus: fullCfg.appProgramFocus,
    tagline: fullCfg.tagline,
    logoUrl: fullCfg.logoUrl,
    faviconUrl: fullCfg.faviconUrl,
    browserTitleFormat: fullCfg.browserTitleFormat,
    publicDaftarTitle: fullCfg.publicDaftarTitle,
    publicDaftarSubtitle: fullCfg.publicDaftarSubtitle,
    publicBayarTitle: fullCfg.publicBayarTitle,
    publicBayarSubtitle: fullCfg.publicBayarSubtitle,
    adminLoginTitle: fullCfg.adminLoginTitle,
    adminLoginSubtitle: fullCfg.adminLoginSubtitle,
    qrisUrl: fullCfg.qrisUrl,
    qrisMerchantName: fullCfg.qrisMerchantName,
    showQris: fullCfg.showQris,
    showRekening: fullCfg.showRekening,
    defaultNominal: fullCfg.defaultNominal,
    defaultTglPengingat: fullCfg.defaultTglPengingat,
    catatanPembayaran: fullCfg.catatanPembayaran,
    infoRekening: fullCfg.infoRekening,
    enableWaNotif: false,
    waProvider: 'rechat',
    waEndpointUrl: '',
    waApiKey: '',
    wagateBaseUrl: '',
    wagateApiToken: '',
    wagateDefaultSessionId: '',
    wagateConfigured: false,
    adminDefaultMenus: [],
    waTemplates: [],
    waFollowupTemplates: [],
    waFollowupDelaySec: fullCfg.waFollowupDelaySec,
    waReminderTemplates: [],
    waInviteTemplates: [],
    showWaGroupPublic: fullCfg.showWaGroupPublic,
    waGroupName: fullCfg.waGroupName,
    waGroupLink: fullCfg.waGroupLink,
    waGroupId: '',
    callCenterWa: fullCfg.callCenterWa,
    callCenterLabel: fullCfg.callCenterLabel,
    waManualConfirmTemplate: fullCfg.waManualConfirmTemplate,
    enableAdminWaGroupNotif: false,
    adminWaGroupName: '',
    adminWaGroupLink: '',
    adminWaGroupId: '',
    enableEmailNotif: false,
    emailSenderAlias: '',
    emailSenderName: fullCfg.emailSenderName,
    emailTemplateDaftar: { subject: '', body: '' },
    emailTemplateReminder: { subject: '', body: '' },
    emailTemplates: []
  };

  const payload = {
    config: publicConfig,
    panitia: []
  };

  try {
    CacheService.getScriptCache().put(
      PUB_CONFIG_CACHE_KEY,
      JSON.stringify(payload),
      PUB_CONFIG_CACHE_TTL_SEC
    );
  } catch (e) {
    // abaikan error cache
  }

  return payload;
}

function rowArrayToHeaderObject_(headers, rowVals) {
  const obj = {};
  for (let c = 0; c < headers.length; c++) {
    const h = String(headers[c] || '').trim();
    if (h) obj[h] = rowVals[c];
  }
  return obj;
}

function findDonorRowFast_(donaturSheet, normalizedWa) {
  const lastRow = donaturSheet.getLastRow();
  const lastCol = donaturSheet.getLastColumn();
  if (lastRow <= 1 || lastCol <= 0) return null;

  const headers = donaturSheet.getRange(1, 1, 1, lastCol).getValues()[0];
  let waCol = 0;
  for (let c = 0; c < headers.length; c++) {
    if (String(headers[c] || '').trim() === 'No_WA') {
      waCol = c + 1;
      break;
    }
  }
  if (!waCol) return null;

  const colRange = donaturSheet.getRange(2, waCol, lastRow - 1, 1);

  // 1. Exact match via TextFinder (sangat cepat bahkan untuk puluhan ribu baris)
  const exactCell = colRange.createTextFinder(normalizedWa).matchEntireCell(true).findNext();
  if (exactCell) {
    const rowVals = donaturSheet.getRange(exactCell.getRow(), 1, 1, lastCol).getValues()[0];
    return rowArrayToHeaderObject_(headers, rowVals);
  }

  // 2. Fallback untuk nomor lama yang mungkin masih tersimpan format 08... atau +628...
  const suffix = normalizedWa.replace(/^62/, '');
  if (suffix && suffix.length >= 8) {
    const partialMatches = colRange.createTextFinder(suffix).matchEntireCell(false).findAll();
    for (let i = 0; i < partialMatches.length; i++) {
      const candidateVal = partialMatches[i].getValue();
      if (safeNormalizeOrKeep_(candidateVal) === normalizedWa) {
        const rowVals = donaturSheet.getRange(partialMatches[i].getRow(), 1, 1, lastCol).getValues()[0];
        return rowArrayToHeaderObject_(headers, rowVals);
      }
    }
  }

  return null;
}

function findDonorTransactionsFast_(txSheet, idDonatur, normalizedWa) {
  const lastRow = txSheet.getLastRow();
  const lastCol = txSheet.getLastColumn();
  if (lastRow <= 1 || lastCol <= 0) return [];

  const headers = txSheet.getRange(1, 1, 1, lastCol).getValues()[0];
  let idCol = 0;
  let waCol = 0;
  for (let c = 0; c < headers.length; c++) {
    const h = String(headers[c] || '').trim();
    if (h === 'ID_Donatur') idCol = c + 1;
    if (h === 'No_WA') waCol = c + 1;
  }

  const matchedRowMap = {};
  if (idCol && idDonatur) {
    const idHits = txSheet
      .getRange(2, idCol, lastRow - 1, 1)
      .createTextFinder(idDonatur)
      .matchEntireCell(true)
      .findAll();
    for (let i = 0; i < idHits.length; i++) {
      matchedRowMap[idHits[i].getRow()] = true;
    }
  }

  if (waCol && normalizedWa) {
    const waColRange = txSheet.getRange(2, waCol, lastRow - 1, 1);
    const waHits = waColRange.createTextFinder(normalizedWa).matchEntireCell(true).findAll();
    for (let i = 0; i < waHits.length; i++) {
      matchedRowMap[waHits[i].getRow()] = true;
    }
    const suffix = normalizedWa.replace(/^62/, '');
    if (waHits.length === 0 && suffix && suffix.length >= 8) {
      const partialWaHits = waColRange.createTextFinder(suffix).matchEntireCell(false).findAll();
      for (let i = 0; i < partialWaHits.length; i++) {
        if (safeNormalizeOrKeep_(partialWaHits[i].getValue()) === normalizedWa) {
          matchedRowMap[partialWaHits[i].getRow()] = true;
        }
      }
    }
  }

  const rowNums = Object.keys(matchedRowMap)
    .map(function (k) { return parseInt(k, 10); })
    .filter(function (n) { return !isNaN(n) && n >= 2; })
    .sort(function (a, b) { return a - b; });

  if (rowNums.length === 0) return [];

  // Baca baris yang cocok secara ringkas (grupkan baris berurutan atau pakai RangeList)
  const rawObjects = [];
  const a1Ranges = rowNums.map(function (r) {
    return txSheet.getRange(r, 1, 1, lastCol).getA1Notation();
  });

  // Batch via getRangeList untuk meminimalkan RPC ke Google Sheets
  const CHUNK_SIZE = 40;
  for (let start = 0; start < a1Ranges.length; start += CHUNK_SIZE) {
    const slice = a1Ranges.slice(start, start + CHUNK_SIZE);
    const ranges = txSheet.getRangeList(slice).getRanges();
    for (let i = 0; i < ranges.length; i++) {
      const vals = ranges[i].getValues()[0];
      rawObjects.push(rowArrayToHeaderObject_(headers, vals));
    }
  }

  return rawObjects;
}

function handleLookupDonaturByWa_(payload) {
  const rawWa = String(payload.noWa || '').trim();
  if (!rawWa) {
    return { status: 'error', message: 'Masukkan nomor WhatsApp terlebih dahulu.' };
  }
  const waCheck = validateAndNormalizeWA_(rawWa);
  if (!waCheck.valid) {
    return { status: 'error', message: waCheck.error };
  }

  const normalizedWa = waCheck.normalized;
  const forceRefresh = Boolean(payload.forceRefresh);
  const cacheKey = LOOKUP_CACHE_PREFIX + normalizedWa;

  if (!forceRefresh) {
    try {
      const cachedRaw = CacheService.getScriptCache().get(cacheKey);
      if (cachedRaw) {
        const cachedData = JSON.parse(cachedRaw);
        if (cachedData && typeof cachedData.found === 'boolean') {
          return {
            status: 'success',
            message: cachedData.found
              ? 'Data donatur ditemukan.'
              : 'Nomor belum terdaftar sebagai donatur.',
            data: cachedData
          };
        }
      }
    } catch (e) {
      // lanjut lookup langsung ke sheet
    }
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const donaturSheet = ss.getSheetByName(SHEET_NAMES.DONATUR);
  const txSheet = ss.getSheetByName(SHEET_NAMES.TRANSAKSI);
  if (!donaturSheet || !txSheet) {
    setupDatabase();
  }

  const matchedRow = findDonorRowFast_(ss.getSheetByName(SHEET_NAMES.DONATUR), normalizedWa);

  if (!matchedRow) {
    const notFoundData = {
      found: false,
      normalizedWa: normalizedWa
    };
    try {
      CacheService.getScriptCache().put(cacheKey, JSON.stringify(notFoundData), 60);
    } catch (e) {
      // abaikan
    }
    return {
      status: 'success',
      message: 'Nomor belum terdaftar sebagai donatur.',
      data: notFoundData
    };
  }

  const donatur = {
    idDonatur: String(matchedRow.ID_Donatur || '').trim(),
    tanggalDaftar: formatCellDateString_(matchedRow.Tanggal_Daftar),
    namaLengkap: String(matchedRow.Nama_Lengkap || '').trim(),
    jenisKelamin: normalizeJenisKelamin_(matchedRow.Jenis_Kelamin),
    noWa: safeNormalizeOrKeep_(matchedRow.No_WA),
    email: String(matchedRow.Email || '').trim(),
    kabId: String(matchedRow.Kab_ID || '').trim(),
    domisili: String(matchedRow.Domisili || '').trim(),
    provinsi: String(matchedRow.Provinsi || '').trim(),
    pulau: String(matchedRow.Pulau || '').trim(),
    nominalKomitmen: parseNumber_(matchedRow.Nominal_Komitmen),
    tglJatuhTempo: parseNumber_(matchedRow.Tgl_Jatuh_Tempo) || 1,
    metodeDaftar: String(matchedRow.Metode_Daftar || 'Mandiri').trim(),
    kodePerantara: String(matchedRow.Kode_Perantara || '').trim(),
    namaPerantara: String(matchedRow.Nama_Perantara || '-').trim(),
    statusAktif: normalizeStatusAktif_(matchedRow.Status_Aktif),
    minatGrupWa: normalizeMinatGrup_(matchedRow.Minat_Grup_WA),
    statusGrupWa: normalizeStatusGrup_(matchedRow.Status_Grup_WA)
  };

  // Ambil hanya baris transaksi milik donatur ini via TextFinder (tanpa scan seluruh sheet)
  const rawTxRows = findDonorTransactionsFast_(
    ss.getSheetByName(SHEET_NAMES.TRANSAKSI),
    donatur.idDonatur,
    normalizedWa
  );

  const transaksi = rawTxRows
    .filter(function (row) {
      const jenis = normalizeJenisDonatur_(row.Jenis_Donatur, row.ID_Donatur);
      if (jenis === 'Umum') return false;
      const idMatch = donatur.idDonatur && String(row.ID_Donatur || '').trim() === donatur.idDonatur;
      const waMatch = safeNormalizeOrKeep_(row.No_WA) === normalizedWa;
      return idMatch || waMatch;
    })
    .map(function (row) {
      const waktuInput = formatCellDateString_(row.Waktu_Input);
      const tanggalTransfer = formatIsoDateCell_(row.Tanggal_Transfer) || waktuInput.substring(0, 10);
      const nominalTransfer = parseNumber_(row.Nominal_Transfer);
      const donasiLainnya = Math.max(0, parseNumber_(row.Donasi_Lainnya));
      const nominalKomitmenRaw = parseNumber_(row.Nominal_Komitmen);
      const nominalKomitmen = nominalKomitmenRaw > 0
        ? nominalKomitmenRaw
        : Math.max(0, nominalTransfer - donasiLainnya);

      return {
        idTransaksi: String(row.ID_Transaksi || '').trim(),
        waktuInput: waktuInput,
        tanggalTransfer: tanggalTransfer,
        jenisDonatur: 'Rutin',
        idDonatur: String(row.ID_Donatur || '').trim(),
        namaDonatur: String(row.Nama_Donatur || '').trim(),
        noWa: safeNormalizeOrKeep_(row.No_WA),
        bulanTagihan: formatBulanTagihan_(row.Bulan_Tagihan),
        nominalKomitmen: nominalKomitmen,
        donasiLainnya: donasiLainnya,
        nominalTransfer: nominalTransfer,
        bankTujuan: String(row.Bank_Tujuan || '').trim(),
        linkBuktiDrive: String(row.Link_Bukti_Drive || '').trim(),
        statusVerifikasi: String(row.Status_Verifikasi || 'Pending').trim(),
        diinputOleh: String(row.Diinput_Oleh || '').trim(),
        keterangan: String(row.Keterangan || '').trim()
      };
    })
    .filter(function (t) {
      return t.idTransaksi !== '';
    })
    .sort(function (a, b) {
      return (b.tanggalTransfer || b.waktuInput).localeCompare(a.tanggalTransfer || a.waktuInput);
    });

  const foundData = {
    found: true,
    normalizedWa: normalizedWa,
    donatur: donatur,
    transaksi: transaksi
  };

  try {
    const serialized = JSON.stringify(foundData);
    if (serialized.length < 95000) {
      CacheService.getScriptCache().put(cacheKey, serialized, LOOKUP_CACHE_TTL_SEC);
    }
  } catch (e) {
    // abaikan jika melebihi kapasitas cache
  }

  return {
    status: 'success',
    message: 'Data donatur ditemukan.',
    data: foundData
  };
}

function getAdminDataset_(adminUser) {
  const full = getInitialData_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const isSuperAdmin = adminUser && adminUser.role === 'Super Admin';
  const safeConfig = sanitizeConfigForRole_(full.config, adminUser);
  return {
    config: safeConfig,
    donatur: full.donatur,
    transaksi: full.transaksi,
    panitia: [],
    antreanPesan: full.antreanPesan,
    japriStats: computeJapriStats_(ss),
    adminAkses: isSuperAdmin ? readAdminAksesList_(ss) : []
  };
}

// ==================== HANDLER DATA UTAMA ====================
function getInitialData_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName(SHEET_NAMES.DONATUR) ||
      !ss.getSheetByName(SHEET_NAMES.TRANSAKSI) ||
      !ss.getSheetByName(SHEET_NAMES.DONASI_LAINNYA) ||
      !ss.getSheetByName(SHEET_NAMES.AKSES_ADMIN) ||
      !ss.getSheetByName(SHEET_NAMES.PENGATURAN) ||
      !ss.getSheetByName(SHEET_NAMES.ANTREAN)) {
    setupDatabase();
  } else {
    ensureMigratedDefaultLogo_(ss);
    ensureMigratedDefaultRekeningAndTemplates_(ss);
    ensureMigratedV3GrupFollowupAndNonAktif_(ss);
  }

  const config = loadConfigObject_(ss);

  const donatur = readSheetAsObjects_(ss.getSheetByName(SHEET_NAMES.DONATUR)).map(function (row) {
    return {
      idDonatur: String(row.ID_Donatur || '').trim(),
      tanggalDaftar: formatCellDateString_(row.Tanggal_Daftar),
      namaLengkap: String(row.Nama_Lengkap || '').trim(),
      jenisKelamin: normalizeJenisKelamin_(row.Jenis_Kelamin),
      noWa: safeNormalizeOrKeep_(row.No_WA),
      email: String(row.Email || '').trim(),
      kabId: String(row.Kab_ID || '').trim(),
      domisili: String(row.Domisili || '').trim(),
      provinsi: String(row.Provinsi || '').trim(),
      pulau: String(row.Pulau || '').trim(),
      nominalKomitmen: parseNumber_(row.Nominal_Komitmen),
      tglJatuhTempo: parseNumber_(row.Tgl_Jatuh_Tempo) || 1,
      metodeDaftar: String(row.Metode_Daftar || 'Mandiri').trim(),
      kodePerantara: String(row.Kode_Perantara || '').trim(),
      namaPerantara: String(row.Nama_Perantara || '-').trim(),
      statusAktif: normalizeStatusAktif_(row.Status_Aktif),
      minatGrupWa: normalizeMinatGrup_(row.Minat_Grup_WA),
      statusGrupWa: normalizeStatusGrup_(row.Status_Grup_WA)
    };
  }).filter(function (d) {
    return d.idDonatur !== '' || d.namaLengkap !== '';
  });

  const transaksi = readSheetAsObjects_(ss.getSheetByName(SHEET_NAMES.TRANSAKSI)).map(function (row) {
    const rawPenyaluran = String(row.Status_Penyaluran || '').trim();
    const waktuInput = formatCellDateString_(row.Waktu_Input);
    const tanggalTransfer = formatIsoDateCell_(row.Tanggal_Transfer) || waktuInput.substring(0, 10);
    const jenisDonatur = normalizeJenisDonatur_(row.Jenis_Donatur, row.ID_Donatur);
    const nominalTransfer = parseNumber_(row.Nominal_Transfer);
    const donasiLainnya = jenisDonatur === 'Umum' ? 0 : Math.max(0, parseNumber_(row.Donasi_Lainnya));
    const nominalKomitmenRaw = parseNumber_(row.Nominal_Komitmen);
    const nominalKomitmen = jenisDonatur === 'Umum'
      ? 0
      : (nominalKomitmenRaw > 0 ? nominalKomitmenRaw : Math.max(0, nominalTransfer - donasiLainnya));

    return {
      idTransaksi: String(row.ID_Transaksi || '').trim(),
      waktuInput: waktuInput,
      tanggalTransfer: tanggalTransfer,
      jenisDonatur: jenisDonatur,
      idDonatur: String(row.ID_Donatur || '').trim(),
      namaDonatur: String(row.Nama_Donatur || '').trim(),
      noWa: safeNormalizeOrKeep_(row.No_WA),
      bulanTagihan: formatBulanTagihan_(row.Bulan_Tagihan),
      nominalKomitmen: nominalKomitmen,
      donasiLainnya: donasiLainnya,
      nominalTransfer: nominalTransfer,
      bankTujuan: String(row.Bank_Tujuan || '').trim(),
      linkBuktiDrive: String(row.Link_Bukti_Drive || '').trim(),
      statusVerifikasi: String(row.Status_Verifikasi || 'Pending').trim(),
      diinputOleh: String(row.Diinput_Oleh || '').trim(),
      statusPenyaluran: rawPenyaluran === 'Sudah Disalurkan' ? 'Sudah Disalurkan' : 'Belum Disalurkan',
      keterangan: String(row.Keterangan || '').trim()
    };
  }).filter(function (t) {
    return t.idTransaksi !== '';
  });

  const antreanPesan = readAntreanList_(ss);

  return {
    config: config,
    donatur: donatur,
    transaksi: transaksi,
    panitia: [],
    antreanPesan: antreanPesan
  };
}

function readAntreanList_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.ANTREAN);
  if (!sheet) return [];
  const rawRows = readSheetAsObjects_(sheet);
  const all = [];
  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    const idAntrean = String(row.ID_Antrean || '').trim();
    if (!idAntrean) continue;
    const rawWa = String(row.No_WA || '').trim();
    const isGroupTarget = rawWa.indexOf('@g.us') !== -1;
    all.push({
      idAntrean: idAntrean,
      waktuBuat: formatCellDateString_(row.Waktu_Buat),
      jadwalKirim: formatCellDateString_(row.Jadwal_Kirim),
      jenisPesan: String(row.Jenis_Pesan || 'Broadcast').trim(),
      idDonatur: String(row.ID_Donatur || '').trim(),
      namaDonatur: String(row.Nama_Donatur || '').trim(),
      noWa: isGroupTarget ? rawWa : safeNormalizeOrKeep_(rawWa),
      isiPesan: String(row.Isi_Pesan || ''),
      mediaUrl: String(row.Media_Url || '').trim(),
      status: String(row.Status || 'Menunggu').trim(),
      keteranganHasil: String(row.Keterangan_Hasil || '').trim(),
      waktuTerkirim: formatCellDateString_(row.Waktu_Terkirim),
      sessionId: String(row.Session_ID || '').trim() || undefined,
      _rowOrder: i
    });
  }

  // Urutkan strictly dari yang paling terbaru (Waktu_Buat desc, lalu Jadwal_Kirim desc, lalu urutan baris desc)
  all.sort(function (a, b) {
    const keyA = a.waktuBuat || a.jadwalKirim || '';
    const keyB = b.waktuBuat || b.jadwalKirim || '';
    if (keyA !== keyB) return keyB.localeCompare(keyA);
    if (a.jadwalKirim !== b.jadwalKirim) return (b.jadwalKirim || '').localeCompare(a.jadwalKirim || '');
    return b._rowOrder - a._rowOrder;
  });

  // Pastikan seluruh item non-Terkirim (Diproses, Menunggu, Dijeda, Gagal, Dibatalkan) selalu ikut dikirim,
  // ditambah hingga 300 riwayat Terkirim terbaru agar payload tetap ringan.
  const activeOrIssue = [];
  const sentRecent = [];
  for (let j = 0; j < all.length; j++) {
    const item = all[j];
    delete item._rowOrder;
    if (item.status === 'Terkirim') {
      if (sentRecent.length < 300) sentRecent.push(item);
    } else {
      activeOrIssue.push(item);
    }
  }

  const combined = activeOrIssue.concat(sentRecent);
  combined.sort(function (a, b) {
    const keyA = a.waktuBuat || a.jadwalKirim || '';
    const keyB = b.waktuBuat || b.jadwalKirim || '';
    if (keyA !== keyB) return keyB.localeCompare(keyA);
    return (b.jadwalKirim || '').localeCompare(a.jadwalKirim || '');
  });
  return combined;
}

function computeJapriStats_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.ANTREAN);
  const stats = {};
  if (!sheet || sheet.getLastRow() <= 1) return stats;

  const ensureEntry = function (key) {
    if (!stats[key]) {
      stats[key] = { sentCount: 0, pendingCount: 0, lastSentAt: '' };
    }
    return stats[key];
  };

  const rows = readSheetAsObjects_(sheet);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const idAntrean = String(row.ID_Antrean || '').trim();
    if (!idAntrean) continue;
    const status = String(row.Status || 'Menunggu').trim();
    const isQueued = status === 'Menunggu' || status === 'Diproses' || status === 'Dijeda';
    if (status !== 'Terkirim' && !isQueued) continue;

    const normWa = safeNormalizeOrKeep_(row.No_WA);
    const idDonatur = String(row.ID_Donatur || '').trim();
    const sentAt = formatCellDateString_(row.Waktu_Terkirim) || formatCellDateString_(row.Waktu_Buat);

    const recordKey = function (key) {
      if (!key) return;
      const entry = ensureEntry(key);
      if (status === 'Terkirim') {
        entry.sentCount++;
        if (sentAt && (!entry.lastSentAt || sentAt > entry.lastSentAt)) {
          entry.lastSentAt = sentAt;
        }
      } else if (isQueued) {
        entry.pendingCount++;
      }
    };

    if (normWa) recordKey(normWa);
    if (idDonatur && idDonatur !== '-' && idDonatur !== 'MANUAL') {
      recordKey('id:' + idDonatur);
    }
  }
  return stats;
}

// ==================== PENDAFTARAN DONATUR ====================
function handleRegisterDonatur_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAMES.DONATUR);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(SHEET_NAMES.DONATUR);
  } else {
    ensureSheetWithHeaders_(ss, SHEET_NAMES.DONATUR, HEADERS.Master_Donatur, {
      textHeaders: [
        'ID_Donatur',
        'Tanggal_Daftar',
        'Jenis_Kelamin',
        'No_WA',
        'Kab_ID',
        'Status_Aktif',
        'Email',
        'Kode_Perantara',
        'Minat_Grup_WA',
        'Status_Grup_WA'
      ],
      currencyHeaders: ['Nominal_Komitmen']
    });
  }

  const namaLengkap = sanitizeTextInput_(payload.namaLengkap, 120, false);
  const jenisKelamin = normalizeJenisKelamin_(payload.jenisKelamin);
  const email = sanitizeTextInput_(payload.email, 160, false);
  const kabId = sanitizeTextInput_(payload.kabId, 32, false);
  const domisili = sanitizeTextInput_(payload.domisili, 120, false);
  const provinsi = sanitizeTextInput_(payload.provinsi, 100, false);
  const pulau = sanitizeTextInput_(payload.pulau, 80, false);
  const nominalKomitmen = parseNumber_(payload.nominalKomitmen);
  const tglJatuhTempo = parseNumber_(payload.tglJatuhTempo);
  const metodeDaftar = 'Mandiri';
  const kodePerantara = '';
  const namaPerantara = '-';
  const minatGrupWa = normalizeMinatGrup_(payload.minatGrupWa);
  const statusGrupWa = 'Belum Bergabung';

  if (!namaLengkap) {
    return { status: 'error', message: 'Nama lengkap wajib diisi.' };
  }
  if (!jenisKelamin) {
    return { status: 'error', message: 'Jenis kelamin donatur wajib dipilih (Laki-laki atau Perempuan).' };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: 'error', message: 'Format alamat email tidak valid.' };
  }
  if (nominalKomitmen <= 0 || nominalKomitmen > MAX_DONATION_NOMINAL) {
    return { status: 'error', message: 'Nominal komitmen tidak valid. Pastikan nominal lebih dari Rp 0.' };
  }
  if (tglJatuhTempo < 1 || tglJatuhTempo > 31) {
    return { status: 'error', message: 'Tanggal pengingat bulanan wajib antara 1 sampai 31.' };
  }

  const waCheck = validateAndNormalizeWA_(payload.noWa);
  if (!waCheck.valid) {
    return { status: 'error', message: waCheck.error };
  }
  const normalizedWa = waCheck.normalized;

  const existingRows = readSheetAsObjects_(sheet);
  for (let i = 0; i < existingRows.length; i++) {
    const existingWa = safeNormalizeOrKeep_(existingRows[i].No_WA);
    if (existingWa && existingWa === normalizedWa) {
      return {
        status: 'error',
        code: 'DUPLICATE_WA',
        message: 'Nomor WA ' + normalizedWa + ' sudah terdaftar atas nama ' +
          String(existingRows[i].Nama_Lengkap || '-') + ' (ID: ' +
          String(existingRows[i].ID_Donatur || '-') + ').',
        data: {
          existingDonatur: {
            idDonatur: String(existingRows[i].ID_Donatur || ''),
            tanggalDaftar: formatCellDateString_(existingRows[i].Tanggal_Daftar),
            namaLengkap: String(existingRows[i].Nama_Lengkap || ''),
            jenisKelamin: normalizeJenisKelamin_(existingRows[i].Jenis_Kelamin),
            noWa: existingWa,
            email: String(existingRows[i].Email || ''),
            kabId: String(existingRows[i].Kab_ID || ''),
            domisili: String(existingRows[i].Domisili || ''),
            provinsi: String(existingRows[i].Provinsi || ''),
            pulau: String(existingRows[i].Pulau || ''),
            nominalKomitmen: parseNumber_(existingRows[i].Nominal_Komitmen),
            tglJatuhTempo: parseNumber_(existingRows[i].Tgl_Jatuh_Tempo) || 1,
            statusAktif: normalizeStatusAktif_(existingRows[i].Status_Aktif),
            minatGrupWa: normalizeMinatGrup_(existingRows[i].Minat_Grup_WA),
            statusGrupWa: normalizeStatusGrup_(existingRows[i].Status_Grup_WA)
          }
        }
      };
    }
  }

  const now = new Date();
  const idDonatur = generateDonaturId_(existingRows, now);
  const tanggalDaftar = formatTimestamp_(now);
  const statusAktif = 'Aktif';

  const rowValuesByHeader = {
    ID_Donatur: idDonatur,
    Tanggal_Daftar: tanggalDaftar,
    Nama_Lengkap: namaLengkap,
    Jenis_Kelamin: jenisKelamin,
    No_WA: normalizedWa,
    Kab_ID: kabId,
    Domisili: domisili,
    Provinsi: provinsi,
    Pulau: pulau,
    Program_Donasi: 'Dakwah Pelosok',
    Nominal_Komitmen: nominalKomitmen,
    Tgl_Jatuh_Tempo: tglJatuhTempo,
    Metode_Daftar: metodeDaftar,
    Kode_Perantara: kodePerantara,
    Nama_Perantara: namaPerantara,
    Status_Aktif: statusAktif,
    Email: email,
    Minat_Grup_WA: minatGrupWa,
    Status_Grup_WA: statusGrupWa
  };

  appendRowByHeaderMap_(sheet, rowValuesByHeader, [
    'ID_Donatur',
    'Tanggal_Daftar',
    'Jenis_Kelamin',
    'No_WA',
    'Kab_ID',
    'Kode_Perantara',
    'Status_Aktif',
    'Email',
    'Minat_Grup_WA',
    'Status_Grup_WA'
  ], ['Nominal_Komitmen']);
  SpreadsheetApp.flush();
  invalidateDonorLookupCache_(normalizedWa);

  const createdDonatur = {
    idDonatur: idDonatur,
    tanggalDaftar: tanggalDaftar,
    namaLengkap: namaLengkap,
    jenisKelamin: jenisKelamin,
    noWa: normalizedWa,
    email: email,
    kabId: kabId,
    domisili: domisili,
    provinsi: provinsi,
    pulau: pulau,
    nominalKomitmen: nominalKomitmen,
    tglJatuhTempo: tglJatuhTempo,
    metodeDaftar: metodeDaftar,
    kodePerantara: kodePerantara,
    namaPerantara: namaPerantara,
    statusAktif: statusAktif,
    minatGrupWa: minatGrupWa,
    statusGrupWa: statusGrupWa
  };

  const config = loadConfigObject_(ss);
  const notifStatus = sendDonorNotifications_(createdDonatur, config, { messageType: 'daftar' });
  notifStatus.adminGroup = sendAdminGroupNotifForRegister_(createdDonatur, config);

  return {
    status: 'success',
    message: 'Donatur Tetap ' + namaLengkap + ' berhasil didaftarkan (' + idDonatur + ').',
    data: {
      donatur: createdDonatur,
      notifStatus: notifStatus
    }
  };
}

function handleUpdateDonaturMandiri_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.DONATUR);
  if (!sheet || sheet.getLastRow() <= 1) {
    return { status: 'error', message: 'Data donatur tidak ditemukan.' };
  }

  const idDonatur = String(payload.idDonatur || '').trim();
  const origCheck = validateAndNormalizeWA_(payload.originalNoWa);
  if (!idDonatur || !origCheck.valid) {
    return { status: 'error', message: 'Identitas donatur (ID & Nomor WA terdaftar) tidak valid.' };
  }
  const originalNoWa = origCheck.normalized;

  const namaLengkap = sanitizeTextInput_(payload.namaLengkap, 120, false);
  const jenisKelamin = normalizeJenisKelamin_(payload.jenisKelamin);
  const email = sanitizeTextInput_(payload.email, 160, false);
  const kabId = sanitizeTextInput_(payload.kabId, 32, false);
  const domisili = sanitizeTextInput_(payload.domisili, 120, false);
  const provinsi = sanitizeTextInput_(payload.provinsi, 100, false);
  const pulau = sanitizeTextInput_(payload.pulau, 80, false);
  const nominalKomitmen = parseNumber_(payload.nominalKomitmen);
  const tglJatuhTempo = parseNumber_(payload.tglJatuhTempo);
  const minatGrupWa = normalizeMinatGrup_(payload.minatGrupWa);

  if (!namaLengkap) {
    return { status: 'error', message: 'Nama lengkap wajib diisi.' };
  }
  if (!jenisKelamin) {
    return { status: 'error', message: 'Jenis kelamin wajib dipilih (Laki-laki atau Perempuan).' };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: 'error', message: 'Format alamat email tidak valid.' };
  }
  if (nominalKomitmen <= 0 || nominalKomitmen > MAX_DONATION_NOMINAL) {
    return { status: 'error', message: 'Nominal komitmen tidak valid. Pastikan nominal lebih dari Rp 0.' };
  }
  if (tglJatuhTempo < 1 || tglJatuhTempo > 31) {
    return { status: 'error', message: 'Tanggal pengingat bulanan wajib antara 1 sampai 31.' };
  }

  const newWaCheck = validateAndNormalizeWA_(payload.noWa);
  if (!newWaCheck.valid) {
    return { status: 'error', message: newWaCheck.error };
  }
  const newNoWa = newWaCheck.normalized;

  const indexMap = getHeaderIndexMap_(sheet);
  const idCol = indexMap.ID_Donatur;
  const waCol = indexMap.No_WA;
  if (!idCol || !waCol) {
    return { status: 'error', message: 'Struktur data donatur tidak lengkap.' };
  }

  const values = sheet.getDataRange().getValues();
  let targetRow = -1;
  let existingStatusAktif = 'Aktif';
  let existingStatusGrup = 'Belum Bergabung';
  let existingTanggalDaftar = '';

  for (let r = 1; r < values.length; r++) {
    const rowId = String(values[r][idCol - 1] || '').trim();
    const rowWa = safeNormalizeOrKeep_(values[r][waCol - 1]);
    if (constantTimeEqual_(rowId, idDonatur) && constantTimeEqual_(rowWa, originalNoWa)) {
      targetRow = r + 1;
      existingStatusAktif = indexMap.Status_Aktif ? normalizeStatusAktif_(values[r][indexMap.Status_Aktif - 1]) : 'Aktif';
      existingStatusGrup = indexMap.Status_Grup_WA ? normalizeStatusGrup_(values[r][indexMap.Status_Grup_WA - 1]) : 'Belum Bergabung';
      existingTanggalDaftar = indexMap.Tanggal_Daftar ? formatCellDateString_(values[r][indexMap.Tanggal_Daftar - 1]) : '';
      break;
    }
  }

  if (targetRow === -1) {
    return { status: 'error', message: 'Data donatur tidak cocok dengan nomor WA terdaftar.' };
  }

  // Cegah duplikasi nomor WA jika donatur mengubah nomor WA-nya
  if (newNoWa !== originalNoWa) {
    for (let r = 1; r < values.length; r++) {
      if (r + 1 === targetRow) continue;
      const otherWa = safeNormalizeOrKeep_(values[r][waCol - 1]);
      if (otherWa && otherWa === newNoWa) {
        return {
          status: 'error',
          message: 'Nomor WA baru (' + newNoWa + ') sudah digunakan oleh donatur lain.'
        };
      }
    }
  }

  const setCell = function (headerName, val, format) {
    const col = indexMap[headerName];
    if (!col) return;
    const cell = sheet.getRange(targetRow, col);
    if (format) cell.setNumberFormat(format);
    cell.setValue(sanitizeSheetCellValue_(val));
  };

  setCell('Nama_Lengkap', namaLengkap);
  setCell('Jenis_Kelamin', jenisKelamin, '@');
  setCell('No_WA', newNoWa, '@');
  setCell('Email', email, '@');
  setCell('Kab_ID', kabId, '@');
  setCell('Domisili', domisili);
  setCell('Provinsi', provinsi);
  setCell('Pulau', pulau);
  setCell('Program_Donasi', 'Dakwah Pelosok');
  setCell('Nominal_Komitmen', nominalKomitmen, '#,##0');
  setCell('Tgl_Jatuh_Tempo', tglJatuhTempo);
  setCell('Minat_Grup_WA', minatGrupWa, '@');
  SpreadsheetApp.flush();
  invalidateDonorLookupCache_(originalNoWa);
  if (newNoWa !== originalNoWa) {
    invalidateDonorLookupCache_(newNoWa);
  }

  const updatedDonatur = {
    idDonatur: idDonatur,
    tanggalDaftar: existingTanggalDaftar,
    namaLengkap: namaLengkap,
    jenisKelamin: jenisKelamin,
    noWa: newNoWa,
    email: email,
    kabId: kabId,
    domisili: domisili,
    provinsi: provinsi,
    pulau: pulau,
    nominalKomitmen: nominalKomitmen,
    tglJatuhTempo: tglJatuhTempo,
    metodeDaftar: 'Mandiri',
    kodePerantara: '',
    namaPerantara: '-',
    statusAktif: existingStatusAktif,
    minatGrupWa: minatGrupWa,
    statusGrupWa: existingStatusGrup
  };

  return {
    status: 'success',
    message: 'Data Donatur Tetap ' + namaLengkap + ' berhasil diperbarui.',
    data: {
      donatur: updatedDonatur
    }
  };
}

function handleTestNotification_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  const messageType = String(payload.messageType || 'daftar').trim();

  if (messageType === 'admin_group') {
    const targetGroupId = String(payload.adminWaGroupId || config.adminWaGroupId || '').trim();
    if (!targetGroupId) {
      return { status: 'error', message: 'ID Grup WA Admin (format xxxx@g.us) belum diisi di Pengaturan.' };
    }
    if (!hasActiveWaCredentials_(config)) {
      return { status: 'error', message: 'Kredensial gateway WhatsApp (ReChat API Key / Token WAGate) belum diisi di Pengaturan.' };
    }
    const testMsg =
      '*[TES NOTIFIKASI GRUP ADMIN — ' + (config.namaLembaga || NAMA_LEMBAGA) + ']*\n\n' +
      'Assalamu\'alaikum warahmatullahi wabarakatuh.\n' +
      'Ini adalah pesan uji koneksi notifikasi otomatis untuk Grup WA Khusus Admin (' +
      (config.adminWaGroupName || 'Grup Admin DAIKITA') + ').\n\n' +
      'Notifikasi otomatis akan masuk ke grup ini setiap kali ada:\n' +
      '• Pendaftaran Donatur Tetap baru\n' +
      '• Konfirmasi Penyaluran Donasi baru\n\n' +
      'Waktu uji: ' + formatTimestamp_(new Date());

    const groupRes = sendWaGroupViaRechat_(targetGroupId, testMsg, config);
    return {
      status: groupRes.ok ? 'success' : 'error',
      message: groupRes.detail,
      data: {
        notifStatus: {
          wa: { attempted: false, ok: false, detail: 'Uji khusus Grup WA Admin.' },
          email: { attempted: false, ok: false, detail: 'Uji khusus Grup WA Admin.' },
          adminGroup: groupRes
        }
      }
    };
  }

  const testWaRaw = String(payload.noWa || '').trim();
  const testEmail = String(payload.email || '').trim();
  const testNama = String(payload.namaLengkap || 'Hamba Allah (Tes Notifikasi)').trim();
  const testJk = normalizeJenisKelamin_(payload.jenisKelamin) || 'Laki-laki';
  const testMinat = normalizeMinatGrup_(payload.minatGrupWa);

  let normalizedWa = '';
  if (testWaRaw) {
    const waCheck = validateAndNormalizeWA_(testWaRaw);
    if (!waCheck.valid) {
      return { status: 'error', message: waCheck.error };
    }
    normalizedWa = waCheck.normalized;
  }

  if (!normalizedWa && !testEmail) {
    return { status: 'error', message: 'Isi minimal Nomor WhatsApp atau Email tujuan untuk pengujian.' };
  }

  const now = new Date();
  const sampleDonor = {
    idDonatur: 'DK' + Utilities.formatDate(now, TIMEZONE, 'yyMMdd') + '0001',
    namaLengkap: testNama,
    jenisKelamin: testJk,
    noWa: normalizedWa,
    email: testEmail,
    domisili: 'Kota Makassar',
    provinsi: 'Sulawesi Selatan',
    pulau: 'Sulawesi',
    nominalKomitmen: config.defaultNominal || 100000,
    tglJatuhTempo: config.defaultTglPengingat || 5,
    namaPerantara: '-',
    minatGrupWa: testMinat
  };

  const notifStatus = sendDonorNotifications_(sampleDonor, config, {
    messageType: messageType,
    forcedIndex: payload.templateIndex,
    isTest: true
  });
  return {
    status: 'success',
    message: 'Pengujian pengiriman notifikasi (' + messageType + ') selesai dijalankan.',
    data: {
      notifStatus: notifStatus
    }
  };
}

// ==================== NOTIFIKASI WA (RECHAT) & EMAIL ALIAS ====================
function nextNotificationRotationIndex_(scopeKey) {
  const propKey = 'NOTIF_ROTATION_' + String(scopeKey || 'DAFTAR').toUpperCase();
  try {
    const props = PropertiesService.getScriptProperties();
    const raw = props.getProperty(propKey);
    const current = raw ? parseInt(raw, 10) : 0;
    const safeCurrent = isNaN(current) || current < 0 ? 0 : current;
    props.setProperty(propKey, String((safeCurrent + 1) % 1000000));
    return safeCurrent;
  } catch (e) {
    return Math.floor(Math.random() * 100);
  }
}

function formatRupiahServer_(amount) {
  const num = Math.round(parseNumber_(amount));
  const str = String(num).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return 'Rp ' + str;
}

function formatBulanLabelServer_(ym) {
  const match = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return ym || '-';
  const idx = parseInt(match[2], 10) - 1;
  return (BULAN_INDO_SERVER[idx] || match[2]) + ' ' + match[1];
}

function formatRekeningTextServer_(rekeningList) {
  if (!Array.isArray(rekeningList) || rekeningList.length === 0) {
    return 'BSI (Bank Syariah Indonesia): *7777767407* a.n. LAJNAH DAI';
  }
  return rekeningList
    .map(function (r) {
      return r.bank + ': *' + r.nomor + '* a.n. ' + r.atasNama;
    })
    .join('\n');
}

function renderNotifTemplate_(templateStr, donatur, config, options) {
  const opts = options || {};
  const jk = normalizeJenisKelamin_(donatur.jenisKelamin);
  const sapaan = jk === 'Laki-laki' ? 'Bapak' : jk === 'Perempuan' ? 'Ibu' : 'Bapak/Ibu';
  const wilayahParts = [donatur.domisili, donatur.provinsi].filter(Boolean);
  const domisiliLabel = wilayahParts.length > 0 ? wilayahParts.join(', ') : '-';
  const bulanYm = opts.bulanTagihan || Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM');
  const bulanLabel = formatBulanLabelServer_(bulanYm);

  const groupLink = String(config.waGroupLink || '').trim();
  const groupName = String(config.waGroupName || 'Donatur Tetap DAIKITA — Dakwah Pelosok').trim();
  const groupActive = config.showWaGroupPublic !== false;
  const shouldIncludeGroup =
    groupActive &&
    (opts.includeGroupLink !== undefined
      ? Boolean(opts.includeGroupLink)
      : normalizeMinatGrup_(donatur.minatGrupWa) === 'Ya');

  const linkGrupSection =
    shouldIncludeGroup && groupLink
      ? '\nSilakan bergabung ke *Grup WhatsApp ' + groupName + '* melalui tautan berikut:\n' + groupLink + '\n'
      : '';

  const qrisNote =
    config.showQris && config.qrisUrl
      ? 'Pembayaran juga dapat melalui QRIS resmi terlampir atau di web konfirmasi.'
      : '';

  const vars = {
    '{nama}': donatur.namaLengkap || 'Sahabat Kebaikan',
    '{sapaan}': sapaan,
    '{jenis_kelamin}': jk || '-',
    '{id_donatur}': donatur.idDonatur || '-',
    '{no_wa}': donatur.noWa || '-',
    '{email}': donatur.email || '-',
    '{domisili}': domisiliLabel,
    '{nominal}': formatRupiahServer_(donatur.nominalKomitmen || 0),
    '{tgl_pengingat}': String(donatur.tglJatuhTempo || config.defaultTglPengingat || 5),
    '{minat_grup}': donatur.minatGrupWa || 'Ya',
    '{perantara}': '-',
    '{lembaga}': config.namaLembaga || NAMA_LEMBAGA,
    '{brand}': config.appBrandName || config.namaLembaga || DEFAULT_APP_BRAND_NAME,
    '{program}': config.appProgramFocus || DEFAULT_APP_PROGRAM_FOCUS,
    '{tagline}': config.tagline || TAGLINE_LEMBAGA,
    '{rekening}': formatRekeningTextServer_(config.infoRekening),
    '{link_daftar}': APP_PUBLIC_URL,
    '{link_konfirmasi}': APP_BAYAR_URL,
    '{link_admin}': APP_ADMIN_URL,
    '{bulan}': bulanLabel,
    '{link_grup}': groupLink || '-',
    '{nama_grup}': groupName,
    '{link_grup_section}': linkGrupSection,
    '{qris_note}': qrisNote
  };

  let out = String(templateStr || '');
  Object.keys(vars).forEach(function (token) {
    out = out.split(token).join(vars[token]);
  });
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

function escapeHtmlServer_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractDriveFileIdServer_(url) {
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

function buildDirectImageCandidatesServer_(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean || !/^https?:\/\//i.test(clean)) return [];
  const fileId = extractDriveFileIdServer_(clean);
  if (fileId) {
    try {
      const f = DriveApp.getFileById(fileId);
      f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (shareErr) {
      Logger.log('Info sharing QRIS/media: ' + shareErr);
    }
    return [
      'https://lh3.googleusercontent.com/d/' + fileId + '=s1200',
      'https://drive.google.com/uc?export=view&id=' + fileId,
      'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200'
    ];
  }
  return [clean];
}

function fetchQrisBlobServer_(qrisUrl) {
  const clean = String(qrisUrl || '').trim();
  if (!clean) return null;
  const fileId = extractDriveFileIdServer_(clean);
  if (fileId) {
    try {
      const file = DriveApp.getFileById(fileId);
      const blob = file.getBlob();
      const mime = blob.getContentType() || 'image/png';
      const ext = resolveExtension_(mime, file.getName() || 'qris.png');
      return blob.setName('QRIS-DAIKITA.' + ext);
    } catch (driveErr) {
      Logger.log('Fallback ambil QRIS via URL: ' + driveErr);
    }
  }
  const candidates = buildDirectImageCandidatesServer_(clean);
  for (let i = 0; i < candidates.length; i++) {
    if (!isSafeExternalHttpUrl_(candidates[i], { requireHttps: true, blockPrivateHosts: true })) {
      continue;
    }
    try {
      const resp = UrlFetchApp.fetch(candidates[i], {
        muteHttpExceptions: true,
        followRedirects: true
      });
      if (resp.getResponseCode() >= 200 && resp.getResponseCode() < 300) {
        const blob = resp.getBlob();
        const mime = String(blob.getContentType() || '').toLowerCase();
        if (mime.indexOf('image/') === 0) {
          const ext = resolveExtension_(mime, 'qris.png');
          return blob.setName('QRIS-DAIKITA.' + ext);
        }
      }
    } catch (fetchErr) {
      Logger.log('Info fetch QRIS candidate: ' + fetchErr);
    }
  }
  return null;
}

function sendDonorNotifications_(donatur, config, options) {
  const opts = options || {};
  const messageType = String(opts.messageType || 'daftar').trim();
  const forcedIndex = opts.forcedIndex;
  const rotationIdx =
    typeof forcedIndex === 'number' && !isNaN(forcedIndex) && forcedIndex >= 0
      ? Math.floor(forcedIndex)
      : nextNotificationRotationIndex_(messageType);

  const result = {
    wa: { attempted: false, ok: false, detail: 'Tidak dikirim.', templateIndex: undefined },
    waFollowup: undefined,
    email: { attempted: false, ok: false, detail: 'Tidak dikirim.', templateIndex: 0 }
  };

  const wantGroup = config.showWaGroupPublic !== false && normalizeMinatGrup_(donatur.minatGrupWa) === 'Ya';
  const qrisMedia = config.showQris && config.qrisUrl ? config.qrisUrl : '';

  // 1. Kirim WhatsApp sesuai jenis pesan
  if (!config.enableWaNotif) {
    result.wa.detail = 'Notifikasi WA otomatis sedang dinonaktifkan di Pengaturan.';
  } else if (!donatur.noWa) {
    result.wa.detail = 'Nomor WA donatur kosong.';
  } else if (!hasActiveWaCredentials_(config)) {
    result.wa.detail = 'Kredensial gateway WA (ReChat / WAGate) belum diisi di Pengaturan.';
  } else if (messageType === 'followup') {
    const fList = Array.isArray(config.waFollowupTemplates) && config.waFollowupTemplates.length > 0
      ? config.waFollowupTemplates
      : DEFAULT_WA_FOLLOWUP_TEMPLATES;
    const fIdx = rotationIdx % fList.length;
    const fBody = renderNotifTemplate_(fList[fIdx], donatur, config, { includeGroupLink: wantGroup });
    result.wa = sendWaViaRechat_(donatur.noWa, fBody, config, '');
    result.wa.templateIndex = fIdx;
  } else if (messageType === 'reminder') {
    const rList = Array.isArray(config.waReminderTemplates) && config.waReminderTemplates.length > 0
      ? config.waReminderTemplates
      : DEFAULT_WA_REMINDER_TEMPLATES;
    const rIdx = rotationIdx % rList.length;
    const rBody = renderNotifTemplate_(rList[rIdx], donatur, config, { includeGroupLink: false });
    result.wa = sendWaViaRechat_(donatur.noWa, rBody, config, qrisMedia);
    result.wa.templateIndex = rIdx;
  } else {
    // Default: Pendaftaran Awal (Pesan 1 langsung + QRIS bila ada + Pesan 2 terjadwal jeda 1 menit dengan link grup WA)
    const waList = Array.isArray(config.waTemplates) && config.waTemplates.length > 0
      ? config.waTemplates
      : DEFAULT_WA_TEMPLATES;
    const waTemplateIdx = rotationIdx % waList.length;
    const waBody = renderNotifTemplate_(waList[waTemplateIdx], donatur, config, {
      includeGroupLink: wantGroup
    });
    result.wa = sendWaViaRechat_(donatur.noWa, waBody, config, qrisMedia);
    result.wa.templateIndex = waTemplateIdx;

    // Jadwalkan Pesan 2 (Arahan Save Nomor + Link Grup WA) dengan jeda default 60 detik di Antrean_Pesan
    const fList = Array.isArray(config.waFollowupTemplates) && config.waFollowupTemplates.length > 0
      ? config.waFollowupTemplates
      : DEFAULT_WA_FOLLOWUP_TEMPLATES;
    const fIdx = nextNotificationRotationIndex_('followup') % fList.length;
    let fTpl = fList[fIdx];
    if (wantGroup && config.waGroupLink && fTpl.indexOf('{link_grup') === -1) {
      fTpl = fTpl + '\n{link_grup_section}';
    }
    const fBody = renderNotifTemplate_(fTpl, donatur, config, { includeGroupLink: wantGroup });
    const delaySec = Math.max(15, Math.min(600, Number(config.waFollowupDelaySec) || 60));
    const scheduledDate = new Date(Date.now() + delaySec * 1000);

    try {
      enqueueMessageRow_(SpreadsheetApp.getActiveSpreadsheet(), {
        jadwalKirim: formatTimestamp_(scheduledDate),
        jenisPesan: 'Daftar Pesan 2 (Save Nomor)',
        idDonatur: donatur.idDonatur || '-',
        namaDonatur: donatur.namaLengkap || '-',
        noWa: donatur.noWa,
        isiPesan: fBody,
        mediaUrl: ''
      });
      scheduleOneTimeQueueTrigger_(delaySec * 1000);
      result.waFollowup = {
        attempted: true,
        ok: true,
        detail: 'Dijadwalkan terkirim ±' + delaySec + ' detik lagi (Template #' + (fIdx + 1) + ').',
        templateIndex: fIdx
      };
    } catch (qErr) {
      result.waFollowup = {
        attempted: true,
        ok: false,
        detail: 'Gagal menjadwalkan Pesan 2: ' + (qErr && qErr.message ? qErr.message : String(qErr)),
        templateIndex: fIdx
      };
    }
  }

  // 2. Kirim Email (1 template per jenis: Daftar atau Reminder, sertakan QRIS bila tersedia)
  if (messageType === 'followup') {
    result.email.detail = 'Pesan arahan save nomor khusus WA (tidak mengirim email).';
  } else if (!config.enableEmailNotif) {
    result.email.detail = 'Notifikasi Email otomatis sedang dinonaktifkan di Pengaturan.';
  } else if (!donatur.email) {
    result.email.detail = 'Donatur tidak mengisi alamat email.';
  } else {
    const chosenTpl =
      messageType === 'reminder'
        ? (config.emailTemplateReminder || DEFAULT_EMAIL_TEMPLATE_REMINDER)
        : (config.emailTemplateDaftar || DEFAULT_EMAIL_TEMPLATE_DAFTAR);
    const subject = renderNotifTemplate_(chosenTpl.subject, donatur, config, {
      includeGroupLink: messageType === 'daftar' && wantGroup
    });
    const plainBody = renderNotifTemplate_(chosenTpl.body, donatur, config, {
      includeGroupLink: messageType === 'daftar' && wantGroup
    });
    result.email = sendEmailViaAlias_(donatur.email, subject, plainBody, config, qrisMedia);
    result.email.templateIndex = 0;
  }

  return result;
}

function trimCaptionSafe_(text, maxLen) {
  const s = String(text || '').trim();
  const limit = Number(maxLen) || 1000;
  if (s.length <= limit) return s;
  return s.substring(0, Math.max(0, limit - 3)).trim() + '...';
}

function sendWaViaRechat_(toNumber, messageText, config, mediaUrl, mediaCaption, singleMessageOnly, overrideSessionId) {
  if (config && config.waProvider === 'wagate') {
    return sendWaViaWAGate_(toNumber, messageText, config, mediaUrl, mediaCaption, singleMessageOnly, overrideSessionId);
  }
  try {
    let endpoint = String(config.waEndpointUrl || DEFAULT_WA_ENDPOINT).trim();
    const apiKey = String(config.waApiKey || '').trim();
    if (!apiKey) {
      return { attempted: false, ok: false, detail: 'API Key gateway WA belum dikonfigurasi.' };
    }
    if (!isSafeExternalHttpUrl_(endpoint.replace(/\{API_KEY\}/g, 'placeholder'), { requireHttps: true, blockPrivateHosts: true })) {
      return { attempted: false, ok: false, detail: 'Endpoint gateway WA tidak valid (wajib HTTPS publik).' };
    }
    const useUrlKey = endpoint.indexOf('{API_KEY}') !== -1 || (apiKey && endpoint.indexOf(apiKey) !== -1);

    if (endpoint.indexOf('{API_KEY}') !== -1) {
      endpoint = endpoint.replace(/\{API_KEY\}/g, encodeURIComponent(apiKey));
    }

    const headers = { Accept: 'application/json' };
    if (!useUrlKey && apiKey) {
      headers.Authorization = 'Bearer ' + apiKey;
    }

    const cleanTo = String(toNumber || '').replace(/\D/g, '');
    const imageCandidates = buildDirectImageCandidatesServer_(mediaUrl);
    const hasMedia = imageCandidates.length > 0;
    const isQrisMedia = Boolean(
      mediaUrl &&
      config.qrisUrl &&
      (String(mediaUrl).trim() === String(config.qrisUrl).trim() ||
        (extractDriveFileIdServer_(mediaUrl) &&
          extractDriveFileIdServer_(mediaUrl) === extractDriveFileIdServer_(config.qrisUrl)))
    );
    const mediaLabel = isQrisMedia ? 'gambar QRIS' : 'gambar grafik/media';

    // Mode 1: Kirim sekaligus 1 pesan (gambar + caption penuh tanpa dipisah)
    if (hasMedia && (singleMessageOnly || String(messageText || '').length <= 3800)) {
      const fullCap = trimCaptionSafe_(messageText, 3800);
      for (let i = 0; i < imageCandidates.length; i++) {
        const imagePayload = {
          recipient_type: 'individual',
          to: cleanTo,
          type: 'image',
          image: {
            link: imageCandidates[i],
            caption: fullCap
          }
        };
        const imgResp = UrlFetchApp.fetch(endpoint, {
          method: 'post',
          contentType: 'application/json',
          headers: headers,
          payload: JSON.stringify(imagePayload),
          muteHttpExceptions: true
        });
        const imgCode = imgResp.getResponseCode();
        if (imgCode >= 200 && imgCode < 300) {
          return {
            attempted: true,
            ok: true,
            detail: 'Pesan WA + ' + mediaLabel + ' terkirim dalam 1 pesan (HTTP ' + imgCode + ').'
          };
        }
        // Jika ditolak karena panjang caption > 1024 karakter, coba ulang sekali dengan caption 1000 karakter
        if (imgCode >= 400 && imgCode < 500 && fullCap.length > 1000) {
          const compactResp = UrlFetchApp.fetch(endpoint, {
            method: 'post',
            contentType: 'application/json',
            headers: headers,
            payload: JSON.stringify({
              recipient_type: 'individual',
              to: cleanTo,
              type: 'image',
              image: {
                link: imageCandidates[i],
                caption: trimCaptionSafe_(fullCap, 1000)
              }
            }),
            muteHttpExceptions: true
          });
          const compactCode = compactResp.getResponseCode();
          if (compactCode >= 200 && compactCode < 300) {
            return {
              attempted: true,
              ok: true,
              detail: 'Pesan WA + ' + mediaLabel + ' terkirim dalam 1 pesan (caption disesuaikan, HTTP ' + compactCode + ').'
            };
          }
        }
        Logger.log('Percobaan ' + mediaLabel + ' #' + (i + 1) + ' HTTP ' + imgCode + ': ' + imgResp.getContentText().substring(0, 140));
      }
      if (singleMessageOnly) {
        // Fallback 1 pesan teks saja bila semua tautan gambar gagal diambil gateway (TIDAK mengirim 2 pesan terpisah)
        const fbResp = UrlFetchApp.fetch(endpoint, {
          method: 'post',
          contentType: 'application/json',
          headers: headers,
          payload: JSON.stringify({
            recipient_type: 'individual',
            to: cleanTo,
            type: 'text',
            text: { body: messageText }
          }),
          muteHttpExceptions: true
        });
        const fbCode = fbResp.getResponseCode();
        if (fbCode >= 200 && fbCode < 300) {
          return {
            attempted: true,
            ok: true,
            detail: 'Pesan WA teks terkirim (HTTP ' + fbCode + '); gambar belum berhasil dimuat gateway.'
          };
        }
        return {
          attempted: true,
          ok: false,
          detail: 'Gagal kirim WA (HTTP ' + fbCode + '): ' + fbResp.getContentText().substring(0, 140)
        };
      }
    }

    // Mode 2: Kirim pesan teks terlebih dahulu
    const bodyPayload = {
      recipient_type: 'individual',
      to: cleanTo,
      type: 'text',
      text: {
        body: messageText
      }
    };

    const response = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      headers: headers,
      payload: JSON.stringify(bodyPayload),
      muteHttpExceptions: true
    });

    const code = response.getResponseCode();
    const rawText = response.getContentText();
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch (parseErr) {
      parsed = null;
    }

    if (code >= 200 && code < 300) {
      // Jika ada gambar, kirim gambar terpisah dengan caption ringkas agar tidak kena batas 1024 karakter WA
      if (hasMedia) {
        let mediaSent = false;
        const customCap = String(mediaCaption || '').trim();
        const shortCaption = customCap
          ? customCap
          : isQrisMedia
          ? 'QRIS Pembayaran Resmi ' +
            (config.namaLembaga || NAMA_LEMBAGA) +
            (config.qrisMerchantName ? ' (' + config.qrisMerchantName + ')' : '')
          : 'Flyer Program ' + (config.namaLembaga || NAMA_LEMBAGA);
        for (let j = 0; j < imageCandidates.length; j++) {
          try {
            const qResp = UrlFetchApp.fetch(endpoint, {
              method: 'post',
              contentType: 'application/json',
              headers: headers,
              payload: JSON.stringify({
                recipient_type: 'individual',
                to: cleanTo,
                type: 'image',
                image: {
                  link: imageCandidates[j],
                  caption: shortCaption
                }
              }),
              muteHttpExceptions: true
            });
            if (qResp.getResponseCode() >= 200 && qResp.getResponseCode() < 300) {
              mediaSent = true;
              break;
            }
          } catch (qErr) {
            Logger.log('Info kirim ' + mediaLabel + ' terpisah: ' + qErr);
          }
        }
        return {
          attempted: true,
          ok: true,
          detail: mediaSent
            ? 'Pesan WA + ' + mediaLabel + ' terkirim (HTTP ' + code + ').'
            : 'Pesan WA teks terkirim (HTTP ' + code + '), ' + mediaLabel + ' belum berhasil diunduh gateway.'
        };
      }

      return {
        attempted: true,
        ok: true,
        detail: 'Pesan WA masuk antrean kirim (HTTP ' + code + ').'
      };
    }

    const errMsg =
      (parsed && (parsed.message || parsed.error)) ||
      (code === 429 ? 'Kuota pengiriman harian WA habis (HTTP 429).' : 'HTTP ' + code + ': ' + rawText.substring(0, 140));
    return {
      attempted: true,
      ok: false,
      detail: 'Gagal kirim WA: ' + errMsg
    };
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      detail: 'Kendala koneksi webhook WA: ' + (err && err.message ? err.message : String(err))
    };
  }
}

function sendWaGroupViaRechat_(groupId, messageText, config, mediaUrl, overrideSessionId) {
  if (config && config.waProvider === 'wagate') {
    return sendWaGroupViaWAGate_(groupId, messageText, config, mediaUrl, overrideSessionId, false);
  }
  try {
    const cleanGroupId = String(groupId || '').trim();
    if (!cleanGroupId) {
      return { attempted: false, ok: false, detail: 'ID Grup WA belum diisi.' };
    }
    if (!config.waApiKey) {
      return { attempted: false, ok: false, detail: 'API Key nomor WA belum diisi.' };
    }

    let endpoint = String(config.waEndpointUrl || DEFAULT_WA_ENDPOINT).trim();
    const apiKey = String(config.waApiKey || '').trim();
    if (!isSafeExternalHttpUrl_(endpoint.replace(/\{API_KEY\}/g, 'placeholder'), { requireHttps: true, blockPrivateHosts: true })) {
      return { attempted: false, ok: false, detail: 'Endpoint gateway WA tidak valid (wajib HTTPS publik).' };
    }
    const useUrlKey = endpoint.indexOf('{API_KEY}') !== -1 || (apiKey && endpoint.indexOf(apiKey) !== -1);
    if (endpoint.indexOf('{API_KEY}') !== -1) {
      endpoint = endpoint.replace(/\{API_KEY\}/g, encodeURIComponent(apiKey));
    }

    const headers = { Accept: 'application/json' };
    if (!useUrlKey && apiKey) {
      headers.Authorization = 'Bearer ' + apiKey;
    }

    const imageCandidates = buildDirectImageCandidatesServer_(mediaUrl);
    const hasMedia = imageCandidates.length > 0;

    // WAJIB SEKALI KIRIM (1 pesan saja): jika ada grafik/gambar, kirim langsung type='image' + caption penuh
    if (hasMedia) {
      const fullCap = trimCaptionSafe_(messageText, 3800);
      let lastImgErr = '';
      for (let i = 0; i < imageCandidates.length; i++) {
        const imagePayload = {
          recipient_type: 'group',
          to: cleanGroupId,
          type: 'image',
          image: {
            link: imageCandidates[i],
            caption: fullCap
          }
        };
        const imgResp = UrlFetchApp.fetch(endpoint, {
          method: 'post',
          contentType: 'application/json',
          headers: headers,
          payload: JSON.stringify(imagePayload),
          muteHttpExceptions: true
        });
        const imgCode = imgResp.getResponseCode();
        if (imgCode >= 200 && imgCode < 300) {
          return {
            attempted: true,
            ok: true,
            detail: 'Notifikasi grafik + caption terkirim ke Grup WA dalam 1 pesan (HTTP ' + imgCode + ').'
          };
        }
        // Jika gateway menolak karena batas caption 1024 char, coba ulang 1x dengan caption 1000 char
        if (imgCode >= 400 && imgCode < 500 && fullCap.length > 1000) {
          const compactResp = UrlFetchApp.fetch(endpoint, {
            method: 'post',
            contentType: 'application/json',
            headers: headers,
            payload: JSON.stringify({
              recipient_type: 'group',
              to: cleanGroupId,
              type: 'image',
              image: {
                link: imageCandidates[i],
                caption: trimCaptionSafe_(fullCap, 1000)
              }
            }),
            muteHttpExceptions: true
          });
          const compactCode = compactResp.getResponseCode();
          if (compactCode >= 200 && compactCode < 300) {
            return {
              attempted: true,
              ok: true,
              detail: 'Notifikasi grafik + caption terkirim ke Grup WA dalam 1 pesan (caption disesuaikan, HTTP ' + compactCode + ').'
            };
          }
        }
        lastImgErr = 'HTTP ' + imgCode + ': ' + imgResp.getContentText().substring(0, 120);
        Logger.log('Percobaan gambar Grup WA #' + (i + 1) + ' ' + lastImgErr);
      }

      // Fallback HANYA jika semua gambar gagal diambil gateway: kirim 1 pesan teks (tidak pernah 2 pesan)
      const fbResp = UrlFetchApp.fetch(endpoint, {
        method: 'post',
        contentType: 'application/json',
        headers: headers,
        payload: JSON.stringify({
          recipient_type: 'group',
          to: cleanGroupId,
          type: 'text',
          text: { body: messageText }
        }),
        muteHttpExceptions: true
      });
      const fbCode = fbResp.getResponseCode();
      if (fbCode >= 200 && fbCode < 300) {
        return {
          attempted: true,
          ok: true,
          detail: 'Teks terkirim ke Grup WA (HTTP ' + fbCode + '), namun gambar grafik gagal dimuat gateway (' + lastImgErr + ').'
        };
      }
      return {
        attempted: true,
        ok: false,
        detail: 'Gagal kirim ke Grup WA (HTTP ' + fbCode + '): ' + fbResp.getContentText().substring(0, 140)
      };
    }

    // Mode teks saja (tanpa gambar): 1 pesan teks
    const bodyPayload = {
      recipient_type: 'group',
      to: cleanGroupId,
      type: 'text',
      text: {
        body: messageText
      }
    };

    const response = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      headers: headers,
      payload: JSON.stringify(bodyPayload),
      muteHttpExceptions: true
    });

    const code = response.getResponseCode();
    const rawText = response.getContentText();
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      parsed = null;
    }

    if (code >= 200 && code < 300) {
      return {
        attempted: true,
        ok: true,
        detail: 'Notifikasi teks ke Grup WA terkirim (HTTP ' + code + ').'
      };
    }

    const errMsg =
      (parsed && (parsed.message || parsed.error)) ||
      (code === 429 ? 'Kuota pengiriman harian WA habis (HTTP 429).' : 'HTTP ' + code + ': ' + rawText.substring(0, 140));
    return {
      attempted: true,
      ok: false,
      detail: 'Gagal kirim ke Grup WA: ' + errMsg
    };
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      detail: 'Kendala kirim ke Grup WA: ' + (err && err.message ? err.message : String(err))
    };
  }
}

function sendWaToTarget_(destination, messageText, config, mediaUrl, overrideSessionId) {
  const destCheck = normalizeWaDestinationServer_(destination);
  if (!destCheck.valid) {
    return { attempted: false, ok: false, detail: destCheck.error || 'Tujuan WhatsApp tidak valid.' };
  }
  if (destCheck.kind === 'group') {
    return sendWaGroupViaRechat_(destCheck.destination, messageText, config, mediaUrl, overrideSessionId);
  }
  return sendWaViaRechat_(destCheck.destination, messageText, config, mediaUrl, '', true, overrideSessionId);
}

function handleSendAdminGroupReport_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    return { status: 'error', message: 'Spreadsheet aktif tidak ditemukan.' };
  }
  const config = loadConfigObject_(ss);

  // Bersihkan file gambar sementara (jika ada sisa yang sudah kadaluwarsa) agar Drive tidak penuh
  try {
    cleanupExpiredTempGraphics_();
  } catch (cleanErr) {
    Logger.log('Info cleanup temp graphic sebelum kirim: ' + cleanErr);
  }

  const messageText = String(payload.messageText || '').trim();
  const reportTitle = String(payload.title || 'Laporan Dashboard').trim().substring(0, 140);
  const filterContext = String(payload.filterContext || '').trim().substring(0, 180);
  if (!messageText) {
    return { status: 'error', message: 'Isi pesan notifikasi laporan tidak boleh kosong.' };
  }
  if (messageText.length > 8000) {
    return { status: 'error', message: 'Panjang teks laporan melebihi batas maksimal 8.000 karakter.' };
  }

  const rawTarget = String(payload.targetDestination || '').trim() || String(config.adminWaGroupId || '').trim();
  const targetCheck = normalizeWaDestinationServer_(rawTarget);
  if (!targetCheck.valid) {
    return {
      status: 'error',
      message: rawTarget
        ? targetCheck.error
        : 'Tujuan WA belum diatur. Pilih grup/nomor tujuan atau isi ID Grup WA Admin di menu Pengaturan.'
    };
  }
  const targetLabel = sanitizeLegacyBrandText_(payload.targetLabel || (targetCheck.kind === 'group' ? (config.adminWaGroupName || 'Grup WA') : targetCheck.destination)).substring(0, 90);

  if (!hasActiveWaCredentials_(config)) {
    return {
      status: 'error',
      message: 'Kredensial gateway WhatsApp (ReChat / WAGate) belum diatur di menu Pengaturan.'
    };
  }

  const scheduleAtRaw = String(payload.scheduleAt || '').trim();
  const hasImagePayload = Boolean(payload.imageBase64 && String(payload.imageBase64).trim());
  const jenisKirim = hasImagePayload ? 'Grafik + Caption' : 'Teks Saja';
  const senderLabel = adminUser && adminUser.nama ? adminUser.nama : 'Admin';

  // MODE TERJADWAL: masukkan ke sheet Antrean_Pesan untuk dikirim otomatis pada jam pilihan
  if (scheduleAtRaw) {
    const normalizedSchedule = normalizeScheduledTimestampServer_(scheduleAtRaw);
    if (!normalizedSchedule.valid) {
      return { status: 'error', message: normalizedSchedule.error };
    }

    let mediaUrlSched = '';
    if (hasImagePayload) {
      try {
        const ttlUntilSend = Math.max(
          TEMP_WA_GRAPHIC_TTL_MS,
          Math.min(30 * 24 * 60 * 60 * 1000, normalizedSchedule.targetMs - Date.now() + 15 * 60 * 1000)
        );
        const tempGraphic = createTempReportGraphicForWa_({
          fileBase64: String(payload.imageBase64),
          fileMimeType: String(payload.imageMimeType || 'image/png'),
          fileName: String(payload.fileName || reportTitle || 'grafik_dashboard'),
          ttlMs: ttlUntilSend
        });
        mediaUrlSched = tempGraphic.directImageUrl || '';
      } catch (uploadErr) {
        return {
          status: 'error',
          message: 'Gagal menyiapkan gambar grafik terjadwal: ' + (uploadErr && uploadErr.message ? uploadErr.message : String(uploadErr))
        };
      }
    }

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) {
      return { status: 'error', message: 'Server sibuk saat menjadwalkan rekap. Coba beberapa detik lagi.' };
    }
    try {
      const queueSheet = ensureSheetWithHeaders_(ss, SHEET_NAMES.ANTREAN, HEADERS.Antrean_Pesan, {
        textHeaders: ['ID_Antrean', 'Waktu_Buat', 'Jadwal_Kirim', 'No_WA', 'Waktu_Terkirim']
      });
      const now = new Date();
      const idAntrean = 'RKP-' + Utilities.formatDate(now, TIMEZONE, 'yyyyMMdd-HHmmss') + '-' + String(Math.floor(100 + Math.random() * 900));
      const jenisPesan = 'Rekap Terjadwal: ' + reportTitle.substring(0, 60);
      const rowObj = {
        ID_Antrean: idAntrean,
        Waktu_Buat: formatTimestamp_(now),
        Jadwal_Kirim: normalizedSchedule.formatted,
        Jenis_Pesan: jenisPesan,
        ID_Donatur: targetCheck.kind === 'group' ? 'GRUP_WA' : 'REKAP_WA',
        Nama_Donatur: targetLabel,
        No_WA: targetCheck.destination,
        Isi_Pesan: messageText,
        Media_Url: mediaUrlSched,
        Status: 'Menunggu',
        Keterangan_Hasil: 'Dijadwalkan oleh ' + senderLabel + ' (' + jenisKirim + ')',
        Waktu_Terkirim: ''
      };
      appendRowByHeaderMap_(queueSheet, rowObj, HEADERS.Antrean_Pesan, ['ID_Antrean', 'Waktu_Buat', 'Jadwal_Kirim', 'No_WA', 'Waktu_Terkirim']);
      SpreadsheetApp.flush();
      ensureRecurringQueueTrigger_();

      return {
        status: 'success',
        message: 'Rekap berhasil dijadwalkan untuk ' + normalizedSchedule.formatted + ' WIB ke ' + targetLabel + '.',
        data: {
          ok: true,
          scheduled: true,
          detail: 'Rekap (' + jenisKirim + ') dijadwalkan pada ' + normalizedSchedule.formatted + ' WIB ke ' + targetLabel + '.',
          antreanItem: {
            idAntrean: idAntrean,
            waktuBuat: rowObj.Waktu_Buat,
            jadwalKirim: rowObj.Jadwal_Kirim,
            jenisPesan: rowObj.Jenis_Pesan,
            idDonatur: rowObj.ID_Donatur,
            namaDonatur: rowObj.Nama_Donatur,
            noWa: rowObj.No_WA,
            isiPesan: rowObj.Isi_Pesan,
            mediaUrl: rowObj.Media_Url,
            status: 'Menunggu',
            keteranganHasil: rowObj.Keterangan_Hasil,
            waktuTerkirim: ''
          }
        }
      };
    } finally {
      try { lock.releaseLock(); } catch (e) {}
    }
  }

  // MODE KIRIM SEKARANG (1 pesan sekaligus: foto+caption atau teks saja)
  let mediaUrl = '';
  let tempFileId = '';

  if (hasImagePayload) {
    try {
      const tempGraphic = createTempReportGraphicForWa_({
        fileBase64: String(payload.imageBase64),
        fileMimeType: String(payload.imageMimeType || 'image/png'),
        fileName: String(payload.fileName || reportTitle || 'grafik_dashboard')
      });
      mediaUrl = tempGraphic.directImageUrl || '';
      tempFileId = tempGraphic.fileId || '';
    } catch (uploadErr) {
      const uploadErrMsg = uploadErr && uploadErr.message ? uploadErr.message : String(uploadErr);
      logDashboardReportArchive_(ss, {
        title: reportTitle,
        jenisKirim: jenisKirim,
        filterContext: filterContext + (targetLabel ? ' | Tujuan: ' + targetLabel : ''),
        messageText: messageText,
        senderLabel: senderLabel,
        statusKirim: 'Gagal',
        detail: 'Gagal menyiapkan gambar grafik sementara: ' + uploadErrMsg
      });
      return {
        status: 'error',
        message: 'Gagal menyiapkan gambar grafik untuk dikirim ke WA: ' + uploadErrMsg
      };
    }
  }

  const sendRes = sendWaToTarget_(targetCheck.destination, messageText, config, mediaUrl);

  // Jika pengiriman gagal, segera hapus file sementara saat itu juga
  if (!sendRes.ok && tempFileId) {
    trashTempGraphicFileNow_(tempFileId);
  }

  const archiveRes = logDashboardReportArchive_(ss, {
    title: reportTitle,
    jenisKirim: jenisKirim,
    filterContext: (filterContext || '-') + ' | Tujuan: ' + targetLabel,
    messageText: messageText,
    senderLabel: senderLabel,
    statusKirim: sendRes.ok ? 'Terkirim' : 'Gagal',
    detail: sendRes.detail || (sendRes.ok ? 'Terkirim ke ' + targetLabel : 'Gagal mengirim ke ' + targetLabel)
  });

  if (!sendRes.ok) {
    return {
      status: 'error',
      message: sendRes.detail || 'Gagal mengirim notifikasi laporan ke WhatsApp.'
    };
  }

  const finalDetail =
    (sendRes.detail || 'Notifikasi berhasil dikirim ke ' + targetLabel + '.') +
    (archiveRes && archiveRes.ok ? ' Data tercatat di sheet ' + SHEET_NAMES.ARSIP_LAPORAN + '.' : '');

  return {
    status: 'success',
    message: finalDetail,
    data: {
      ok: true,
      detail: finalDetail,
      reportId: archiveRes && archiveRes.reportId ? archiveRes.reportId : ''
    }
  };
}

function normalizeScheduledTimestampServer_(rawStr) {
  const s = String(rawStr || '').trim().replace('T', ' ');
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) {
    return { valid: false, error: 'Format jadwal kirim harus YYYY-MM-DD HH:mm (contoh: 2026-12-05 21:00).' };
  }
  const yr = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const dy = parseInt(m[3], 10);
  const hr = parseInt(m[4], 10);
  const mn = parseInt(m[5], 10);
  const sc = m[6] ? parseInt(m[6], 10) : 0;
  if (mo < 1 || mo > 12 || dy < 1 || dy > 31 || hr > 23 || mn > 59 || sc > 59) {
    return { valid: false, error: 'Tanggal atau jam jadwal kirim tidak valid.' };
  }
  const formatted =
    m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5] + ':' + (m[6] || '00');
  // Parse dalam zona waktu Asia/Jakarta (+07:00)
  const targetDate = new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':' + (m[6] || '00') + '+07:00');
  const targetMs = targetDate.getTime();
  if (!isFinite(targetMs)) {
    return { valid: false, error: 'Tanggal jadwal tidak dapat diproses.' };
  }
  return { valid: true, formatted: formatted, targetMs: targetMs };
}

function handleSaveReportSettings_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  }
  const current = loadConfigObject_(ss);

  let nextTemplates = current.reportTemplates || DEFAULT_REPORT_TEMPLATES_SERVER;
  if (payload.reportTemplates && typeof payload.reportTemplates === 'object') {
    const merged = Object.assign({}, nextTemplates);
    for (let i = 0; i < VALID_REPORT_TYPES_SERVER.length; i++) {
      const k = VALID_REPORT_TYPES_SERVER[i];
      if (payload.reportTemplates[k] !== undefined) {
        const val = String(payload.reportTemplates[k] || '').trim().substring(0, 4000);
        merged[k] = val || DEFAULT_REPORT_TEMPLATES_SERVER[k];
      }
    }
    nextTemplates = merged;
  }

  let nextTargets = current.reportTargets || [];
  if (Array.isArray(payload.reportTargets)) {
    nextTargets = parseReportTargetsServer_(payload.reportTargets);
  }

  let nextAuto = current.autoReportConfig || DEFAULT_AUTO_REPORT_CONFIG_SERVER;
  if (payload.autoReportConfig && typeof payload.autoReportConfig === 'object') {
    const prevAuto = current.autoReportConfig || DEFAULT_AUTO_REPORT_CONFIG_SERVER;
    const mergedAuto = Object.assign({}, prevAuto, payload.autoReportConfig);
    nextAuto = parseAutoReportConfigServer_(mergedAuto);
    const scheduleChanged =
      nextAuto.hour !== prevAuto.hour ||
      nextAuto.minute !== prevAuto.minute ||
      (!prevAuto.enabled && nextAuto.enabled);
    const now = new Date();
    const curMinDay =
      parseInt(Utilities.formatDate(now, TIMEZONE, 'HH'), 10) * 60 +
      parseInt(Utilities.formatDate(now, TIMEZONE, 'mm'), 10);
    const nextMinDay = nextAuto.hour * 60 + nextAuto.minute;

    if (scheduleChanged && nextMinDay > curMinDay) {
      nextAuto.lastRunDate = '';
    } else {
      nextAuto.lastRunDate = prevAuto.lastRunDate || '';
    }
    nextAuto.lastRunAt = prevAuto.lastRunAt || '';
    nextAuto.lastRunStatus = prevAuto.lastRunStatus || '';
  }

  upsertSettingKey_(sheet, 'reportTemplates', JSON.stringify(nextTemplates));
  upsertSettingKey_(sheet, 'reportTargets', JSON.stringify(nextTargets));
  upsertSettingKey_(sheet, 'autoReportConfig', JSON.stringify(nextAuto));
  SpreadsheetApp.flush();

  let triggerMsg = '';
  if (nextAuto.enabled) {
    const trigRes = ensureAutoReportTriggers_(true);
    triggerMsg = trigRes.ok
      ? ' Trigger otomatis harian aktif & siap berjalan.'
      : ' Peringatan trigger: ' + trigRes.error;
  }

  return {
    status: 'success',
    message: 'Pengaturan template & jadwal rekap otomatis berhasil disimpan.' + triggerMsg,
    data: {
      config: sanitizeConfigForRole_(loadConfigObject_(ss), adminUser)
    }
  };
}

function handleRunAutoReportNow_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return { status: 'error', message: 'Database aktif tidak ditemukan.' };
  const config = loadConfigObject_(ss);
  const effectiveAuto =
    payload && payload.overrideConfig && typeof payload.overrideConfig === 'object'
      ? parseAutoReportConfigServer_(Object.assign({}, config.autoReportConfig, payload.overrideConfig))
      : config.autoReportConfig;

  const senderLabel = (adminUser && adminUser.nama ? adminUser.nama : 'Admin') + ' (Uji Rekap Otomatis)';
  const execRes = executeAutoReport_(ss, config, effectiveAuto, senderLabel, false);
  if (!execRes.ok) {
    return { status: 'error', message: execRes.detail };
  }
  return {
    status: 'success',
    message: execRes.detail,
    data: {
      detail: execRes.detail,
      reportId: execRes.reportId || '',
      config: sanitizeConfigForRole_(loadConfigObject_(ss), adminUser)
    }
  };
}

function checkAndRunAutoReport_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return { ran: false, detail: 'Spreadsheet tidak ditemukan.' };
  const config = loadConfigObject_(ss);
  const autoCfg = config.autoReportConfig || DEFAULT_AUTO_REPORT_CONFIG_SERVER;
  if (!autoCfg.enabled) return { ran: false, detail: 'Rekap otomatis nonaktif.' };

  const now = new Date();
  const todayIso = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd');
  if (autoCfg.lastRunDate === todayIso) {
    return { ran: false, detail: 'Rekap otomatis hari ini sudah terkirim.' };
  }

  // Cek hari aktif (0=Min..6=Sab dalam zona waktu Asia/Jakarta)
  const dayIsoNum = Utilities.formatDate(now, TIMEZONE, 'u'); // '1'=Mon .. '7'=Sun
  const jsDayStr = dayIsoNum === '7' ? '0' : dayIsoNum;
  const activeDays = Array.isArray(autoCfg.days) && autoCfg.days.length > 0 ? autoCfg.days : ['everyday'];
  const dayMatched = activeDays.indexOf('everyday') !== -1 || activeDays.indexOf(jsDayStr) !== -1;
  if (!dayMatched) {
    return { ran: false, detail: 'Hari ini bukan hari aktif jadwal rekap otomatis.' };
  }

  // Cek jam & menit (WIB)
  const curHour = parseInt(Utilities.formatDate(now, TIMEZONE, 'HH'), 10);
  const curMin = parseInt(Utilities.formatDate(now, TIMEZONE, 'mm'), 10);
  const curTotalMin = curHour * 60 + curMin;
  const targetTotalMin = (Number(autoCfg.hour) || 21) * 60 + (Number(autoCfg.minute) || 0);
  if (curTotalMin < targetTotalMin) {
    return { ran: false, detail: 'Belum masuk waktu jadwal kirim otomatis.' };
  }

  // Kunci lock agar tidak terjadi double-send bila dua trigger beririsan
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    return { ran: false, detail: 'Lock sibuk saat menjalankan rekap otomatis.' };
  }
  try {
    const freshConfig = loadConfigObject_(ss);
    const freshAuto = freshConfig.autoReportConfig || DEFAULT_AUTO_REPORT_CONFIG_SERVER;
    if (!freshAuto.enabled || freshAuto.lastRunDate === todayIso) {
      return { ran: false, detail: 'Sudah dijalankan oleh proses sebelumnya.' };
    }
    const execRes = executeAutoReport_(ss, freshConfig, freshAuto, 'Sistem Otomatis (' + pad2Server_(freshAuto.hour) + ':' + pad2Server_(freshAuto.minute) + ' WIB)', true);
    return { ran: true, ok: execRes.ok, detail: execRes.detail };
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

function pad2Server_(n) {
  const num = Number(n) || 0;
  return num < 10 ? '0' + num : String(num);
}

function executeAutoReport_(ss, config, autoCfg, senderLabel, markTodayRun) {
  const destRaw = String(autoCfg.targetDestination || '').trim() || String(config.adminWaGroupId || '').trim();
  const targetCheck = normalizeWaDestinationServer_(destRaw);
  if (!targetCheck.valid) {
    const msg = 'Tujuan WA untuk rekap otomatis belum diatur atau tidak valid.';
    // JANGAN kunci lastRunDate pada kegagalan agar tetap bisa berjalan otomatis begitu tujuan diperbaiki
    updateAutoReportRunMeta_(ss, config, false, false, msg);
    return { ok: false, detail: msg };
  }
  if (!hasActiveWaCredentials_(config)) {
    const msg = 'Kredensial gateway WA (ReChat / WAGate) belum diatur di Pengaturan.';
    updateAutoReportRunMeta_(ss, config, false, false, msg);
    return { ok: false, detail: msg };
  }

  const reportType = VALID_REPORT_TYPES_SERVER.indexOf(autoCfg.reportType) !== -1 ? autoCfg.reportType : 'ringkasan_utama';
  const sendMode = autoCfg.sendMode === 'text' ? 'text' : 'image_caption';
  const targetLabel = autoCfg.targetLabel || (targetCheck.kind === 'group' ? (config.adminWaGroupName || 'Grup WA Admin') : targetCheck.destination);

  const bundle = computeServerReportBundle_(ss, config, reportType);
  let mediaUrl = '';
  let tempFileId = '';

  if (sendMode === 'image_caption') {
    try {
      const chartBlob = generateServerChartBlob_(reportType, bundle);
      if (chartBlob) {
        const tempGraphic = createTempReportGraphicFromBlob_(chartBlob, 'auto_' + reportType);
        mediaUrl = tempGraphic.directImageUrl || '';
        tempFileId = tempGraphic.fileId || '';
      }
    } catch (chartErr) {
      Logger.log('Info generate grafik server otomatis (' + reportType + '): ' + chartErr);
    }
  }

  let sendRes = sendWaToTarget_(targetCheck.destination, bundle.messageText, config, mediaUrl);
  // Fallback otomatis ke teks saja jika pengiriman dengan gambar gagal
  if (!sendRes.ok && mediaUrl) {
    if (tempFileId) trashTempGraphicFileNow_(tempFileId);
    tempFileId = '';
    const textFallbackRes = sendWaToTarget_(targetCheck.destination, bundle.messageText, config, '');
    if (textFallbackRes.ok) {
      sendRes = {
        ok: true,
        detail: textFallbackRes.detail + ' (fallback teks karena gambar gagal)'
      };
      mediaUrl = '';
    }
  } else if (!sendRes.ok && tempFileId) {
    trashTempGraphicFileNow_(tempFileId);
  }

  // Jika tetap gagal, catat ke Antrean_Pesan dengan status 'Gagal' agar tampil di Riwayat Notifikasi & bisa dicoba ulang
  if (!sendRes.ok) {
    try {
      let qSheet = ss.getSheetByName(SHEET_NAMES.ANTREAN);
      if (!qSheet) {
        qSheet = ensureSheetWithHeaders_(ss, SHEET_NAMES.ANTREAN, HEADERS.Antrean_Pesan, {
          textHeaders: ['ID_Antrean', 'Waktu_Buat', 'Jadwal_Kirim', 'Jenis_Pesan', 'ID_Donatur', 'No_WA', 'Status', 'Waktu_Terkirim']
        });
      }
      const nowStr = formatTimestamp_(new Date());
      const failId = 'AUTO-' + Utilities.formatDate(new Date(), TIMEZONE, 'yyMMddHHmmss') + '-' + ('000' + Math.floor(Math.random() * 1000)).slice(-3);
      appendRowByHeaderMap_(
        qSheet,
        {
          ID_Antrean: failId,
          Waktu_Buat: nowStr,
          Jadwal_Kirim: nowStr,
          Jenis_Pesan: 'Rekap Otomatis Harian',
          ID_Donatur: 'AUTO',
          Nama_Donatur: targetLabel,
          No_WA: targetCheck.destination,
          Isi_Pesan: bundle.messageText,
          Media_Url: '',
          Status: 'Gagal',
          Keterangan_Hasil: sendRes.detail,
          Waktu_Terkirim: ''
        },
        ['ID_Antrean', 'Waktu_Buat', 'Jadwal_Kirim', 'Jenis_Pesan', 'ID_Donatur', 'No_WA', 'Status', 'Waktu_Terkirim'],
        []
      );
    } catch (qFailErr) {
      Logger.log('Info catat gagal auto-report ke Antrean_Pesan: ' + qFailErr);
    }
  }

  const archiveRes = logDashboardReportArchive_(ss, {
    title: bundle.title,
    jenisKirim: mediaUrl ? 'Otomatis (Grafik + Caption)' : 'Otomatis (Teks)',
    filterContext: bundle.periodeLabel + ' | Tujuan: ' + targetLabel,
    messageText: bundle.messageText,
    senderLabel: senderLabel,
    statusKirim: sendRes.ok ? 'Terkirim' : 'Gagal',
    detail: sendRes.detail
  });

  updateAutoReportRunMeta_(ss, config, markTodayRun && sendRes.ok, sendRes.ok, sendRes.detail);

  return {
    ok: sendRes.ok,
    detail: sendRes.detail,
    reportId: archiveRes && archiveRes.reportId ? archiveRes.reportId : ''
  };
}

function updateAutoReportRunMeta_(ss, config, markToday, ok, statusMsg) {
  try {
    const sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
    if (!sheet) return;
    const now = new Date();
    const todayIso = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd');
    const curAuto = Object.assign({}, config.autoReportConfig || DEFAULT_AUTO_REPORT_CONFIG_SERVER);
    if (markToday) curAuto.lastRunDate = todayIso;
    curAuto.lastRunAt = formatTimestamp_(now);
    curAuto.lastRunStatus = (ok ? 'Sukses: ' : 'Gagal: ') + String(statusMsg || '').substring(0, 180);
    upsertSettingKey_(sheet, 'autoReportConfig', JSON.stringify(curAuto));
    SpreadsheetApp.flush();
  } catch (err) {
    Logger.log('Info simpan meta eksekusi rekap otomatis: ' + err);
  }
}

function computeServerReportBundle_(ss, config, reportType) {
  const now = new Date();
  const todayIso = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM-dd');
  const currentYm = Utilities.formatDate(now, TIMEZONE, 'yyyy-MM');
  const waktuCetak = Utilities.formatDate(now, TIMEZONE, 'dd/MM/yyyy HH:mm') + ' WIB';
  const tanggalHariIni = formatTanggalIndoServer_(todayIso);
  const periodeBulanLabel = formatBulanLabelServer_(currentYm);

  const donaturRows = readSheetAsObjects_(ss.getSheetByName(SHEET_NAMES.DONATUR)).map(function (row) {
    return {
      idDonatur: String(row.ID_Donatur || '').trim(),
      tanggalDaftar: formatCellDateString_(row.Tanggal_Daftar),
      namaLengkap: String(row.Nama_Lengkap || '').trim(),
      domisili: String(row.Domisili || '').trim(),
      provinsi: String(row.Provinsi || '').trim(),
      pulau: String(row.Pulau || '').trim(),
      nominalKomitmen: parseNumber_(row.Nominal_Komitmen),
      statusAktif: normalizeStatusAktif_(row.Status_Aktif),
      statusGrupWa: normalizeStatusGrup_(row.Status_Grup_WA)
    };
  }).filter(function (d) { return d.idDonatur !== '' || d.namaLengkap !== ''; });

  const trxRows = readSheetAsObjects_(ss.getSheetByName(SHEET_NAMES.TRANSAKSI)).map(function (row) {
    const waktuInput = formatCellDateString_(row.Waktu_Input);
    const tanggalTransfer = formatIsoDateCell_(row.Tanggal_Transfer) || waktuInput.substring(0, 10);
    const jenisDonatur = normalizeJenisDonatur_(row.Jenis_Donatur, row.ID_Donatur);
    const nominalTransfer = parseNumber_(row.Nominal_Transfer);
    const donasiLainnya = jenisDonatur === 'Umum' ? 0 : Math.max(0, parseNumber_(row.Donasi_Lainnya));
    const nominalKomitmen = jenisDonatur === 'Umum' ? 0 : Math.max(0, parseNumber_(row.Nominal_Komitmen) || (nominalTransfer - donasiLainnya));
    return {
      idTransaksi: String(row.ID_Transaksi || '').trim(),
      waktuInput: waktuInput,
      tanggalKonfirmasi: waktuInput.substring(0, 10) || tanggalTransfer,
      tanggalTransfer: tanggalTransfer,
      jenisDonatur: jenisDonatur,
      idDonatur: String(row.ID_Donatur || '').trim(),
      bulanTagihan: formatBulanTagihan_(row.Bulan_Tagihan),
      nominalKomitmen: nominalKomitmen,
      donasiLainnya: donasiLainnya,
      nominalTransfer: nominalTransfer,
      statusVerifikasi: String(row.Status_Verifikasi || 'Pending').trim()
    };
  }).filter(function (t) { return t.idTransaksi !== ''; });

  let donaturAktif = 0;
  let potensiBulanan = 0;
  let donaturBaruHariIni = 0;
  let donaturBaruBulan = 0;
  let sudahGrupWa = 0;
  let belumGrupWa = 0;

  const nominalBuckets = {};
  const provBuckets = {};
  const growthByDate = {};

  for (let i = 0; i < donaturRows.length; i++) {
    const d = donaturRows[i];
    const regDate = String(d.tanggalDaftar || '').substring(0, 10);
    if (regDate === todayIso) donaturBaruHariIni++;
    if (regDate.substring(0, 7) === currentYm) donaturBaruBulan++;
    if (regDate) {
      growthByDate[regDate] = (growthByDate[regDate] || 0) + 1;
    }
    if (d.statusAktif === 'Aktif') {
      donaturAktif++;
      potensiBulanan += d.nominalKomitmen || 0;
      const nomKey = String(d.nominalKomitmen || 0);
      nominalBuckets[nomKey] = (nominalBuckets[nomKey] || 0) + 1;
    }
    if (d.statusGrupWa === 'Sudah Bergabung') sudahGrupWa++;
    else belumGrupWa++;

    const prov = d.provinsi || d.domisili || 'Lainnya';
    provBuckets[prov] = (provBuckets[prov] || 0) + 1;
  }

  let danaValidHariIni = 0;
  let trxHariIni = 0;
  let totalValidBulan = 0;
  let validTetapBulan = 0;
  let validTambahanBulan = 0;
  let jumlahTrxBulan = 0;
  let pendingBulanCount = 0;
  let pendingBulanSum = 0;
  let totalValidSemua = 0;
  let jumlahTrxSemua = 0;
  const paidDonorsBulan = {};
  const danaByConfirmDate = {};
  const danaByMonth = {};

  for (let j = 0; j < trxRows.length; j++) {
    const t = trxRows[j];
    const confDate = t.tanggalKonfirmasi || t.tanggalTransfer;
    const isValid = t.statusVerifikasi === 'Valid';
    const isPending = t.statusVerifikasi === 'Pending';

    if (isValid) {
      totalValidSemua += t.nominalTransfer;
      jumlahTrxSemua++;
      if (confDate) {
        danaByConfirmDate[confDate] = (danaByConfirmDate[confDate] || 0) + t.nominalTransfer;
        const ymKey = confDate.substring(0, 7);
        danaByMonth[ymKey] = (danaByMonth[ymKey] || 0) + t.nominalTransfer;
      }
      if (confDate === todayIso) {
        danaValidHariIni += t.nominalTransfer;
        trxHariIni++;
      }
    }

    if (t.bulanTagihan === currentYm) {
      if (isValid) {
        totalValidBulan += t.nominalTransfer;
        jumlahTrxBulan++;
        if (t.jenisDonatur === 'Umum') {
          validTambahanBulan += t.nominalTransfer;
        } else {
          validTetapBulan += t.nominalKomitmen;
          validTambahanBulan += t.donasiLainnya;
          if (t.idDonatur && t.idDonatur !== 'UMUM') paidDonorsBulan[t.idDonatur] = true;
        }
      } else if (isPending) {
        pendingBulanCount++;
        pendingBulanSum += t.nominalTransfer;
      }
    }
  }

  const orangBerdonasiBulan = Object.keys(paidDonorsBulan).length;
  const kepatuhanPct = donaturAktif > 0 ? ((orangBerdonasiBulan / donaturAktif) * 100).toFixed(1) + '%' : '0%';

  // Bangun seri 14 hari terakhir (untuk dana masuk & pertambahan donatur) + 6 bulan terakhir (untuk ringkasan utama)
  const last14Days = [];
  for (let dIdx = 13; dIdx >= 0; dIdx--) {
    const dt = new Date(now.getTime() - dIdx * 24 * 60 * 60 * 1000);
    const iso = Utilities.formatDate(dt, TIMEZONE, 'yyyy-MM-dd');
    const shortLbl = Utilities.formatDate(dt, TIMEZONE, 'dd/MM');
    last14Days.push({
      iso: iso,
      label: shortLbl,
      danaValid: danaByConfirmDate[iso] || 0,
      donaturBaru: growthByDate[iso] || 0
    });
  }

  const last6Months = [];
  const curYr = parseInt(currentYm.substring(0, 4), 10);
  const curMo = parseInt(currentYm.substring(5, 7), 10);
  for (let mIdx = 5; mIdx >= 0; mIdx--) {
    const dt = new Date(curYr, curMo - 1 - mIdx, 1);
    const ym = Utilities.formatDate(dt, TIMEZONE, 'yyyy-MM');
    const shortMo = BULAN_INDO_SERVER[dt.getMonth()].substring(0, 3) + ' ' + String(dt.getFullYear()).substring(2);
    last6Months.push({
      ym: ym,
      label: shortMo,
      danaValid: danaByMonth[ym] || 0
    });
  }

  // Rincian sesuai jenis rekap
  let rincianLines = [];
  let periodeLabel = periodeBulanLabel;
  let chartSeries = [];

  if (reportType === 'dana_masuk') {
    periodeLabel = '14 Hari Terakhir (Tgl Konfirmasi)';
    const last7 = last14Days.slice(-7);
    rincianLines = last7.map(function (item) {
      return '• ' + item.label + ': *' + formatRupiahServer_(item.danaValid) + '*';
    });
    chartSeries = last14Days.map(function (item) { return { label: item.label, value: item.danaValid }; });
  } else if (reportType === 'pertambahan_donatur') {
    periodeLabel = '14 Hari Terakhir';
    const last7 = last14Days.slice(-7);
    rincianLines = last7.map(function (item) {
      return '• ' + item.label + ': *+' + item.donaturBaru + ' donatur*';
    });
    chartSeries = last14Days.map(function (item) { return { label: item.label, value: item.donaturBaru }; });
  } else if (reportType === 'komitmen_nominal') {
    periodeLabel = 'Donatur Tetap Aktif';
    const sortedNom = Object.keys(nominalBuckets)
      .map(function (k) { return { nominal: Number(k) || 0, count: nominalBuckets[k] }; })
      .sort(function (a, b) { return b.count - a.count || b.nominal - a.nominal; })
      .slice(0, 8);
    rincianLines = sortedNom.map(function (item, idx) {
      return (idx + 1) + '. ' + formatRupiahServer_(item.nominal) + '/bln: *' + item.count + ' donatur*';
    });
    chartSeries = sortedNom.map(function (item) {
      return { label: formatRupiahServer_(item.nominal), value: item.count };
    });
  } else if (reportType === 'sebaran_wilayah') {
    periodeLabel = 'Top 10 Provinsi';
    const sortedProv = Object.keys(provBuckets)
      .map(function (k) { return { label: k, count: provBuckets[k] }; })
      .sort(function (a, b) { return b.count - a.count; })
      .slice(0, 10);
    rincianLines = sortedProv.map(function (item, idx) {
      return (idx + 1) + '. ' + item.label + ': *' + item.count + ' donatur*';
    });
    chartSeries = sortedProv.map(function (item) { return { label: item.label, value: item.count }; });
  } else {
    periodeLabel = periodeBulanLabel;
    rincianLines = last6Months.map(function (item) {
      return '• ' + item.label + ': ' + formatRupiahServer_(item.danaValid);
    });
    chartSeries = last6Months.map(function (item) { return { label: item.label, value: item.danaValid }; });
  }

  const title = REPORT_TITLES_SERVER[reportType] || 'Laporan Ringkasan Utama DAIKITA';
  const templates = config.reportTemplates || DEFAULT_REPORT_TEMPLATES_SERVER;
  const tpl = String(templates[reportType] || DEFAULT_REPORT_TEMPLATES_SERVER[reportType] || '');

  const vars = {
    '{lembaga}': config.namaLembaga || NAMA_LEMBAGA,
    '{judul}': title,
    '{periode}': periodeLabel,
    '{tanggal_hari_ini}': tanggalHariIni,
    '{waktu_cetak}': waktuCetak,
    '{dana_valid_hari_ini}': formatRupiahServer_(danaValidHariIni),
    '{trx_hari_ini}': String(trxHariIni),
    '{donatur_baru_hari_ini}': String(donaturBaruHariIni),
    '{total_valid_bulan}': formatRupiahServer_(totalValidBulan),
    '{valid_tetap_bulan}': formatRupiahServer_(validTetapBulan),
    '{valid_tambahan_bulan}': formatRupiahServer_(validTambahanBulan),
    '{jumlah_trx_bulan}': String(jumlahTrxBulan),
    '{pending_bulan}': pendingBulanCount + ' trx (' + formatRupiahServer_(pendingBulanSum) + ')',
    '{donatur_aktif}': String(donaturAktif),
    '{total_donatur}': String(donaturRows.length),
    '{donatur_baru_bulan}': String(donaturBaruBulan),
    '{potensi_bulanan}': formatRupiahServer_(potensiBulanan),
    '{kepatuhan_pct}': kepatuhanPct,
    '{orang_berdonasi_bulan}': String(orangBerdonasiBulan),
    '{total_valid_semua}': formatRupiahServer_(totalValidSemua),
    '{jumlah_trx_semua}': String(jumlahTrxSemua),
    '{sudah_grup_wa}': String(sudahGrupWa),
    '{belum_grup_wa}': String(belumGrupWa),
    '{rincian}': rincianLines.length > 0 ? rincianLines.join('\n') : '-',
    '{link_admin}': APP_ADMIN_URL
  };

  let rendered = tpl;
  Object.keys(vars).forEach(function (tok) {
    rendered = rendered.split(tok).join(vars[tok]);
  });

  return {
    title: title,
    periodeLabel: periodeLabel,
    messageText: rendered.replace(/\n{3,}/g, '\n\n').trim(),
    chartSeries: chartSeries
  };
}

function generateServerChartBlob_(reportType, bundle) {
  const series = Array.isArray(bundle.chartSeries) ? bundle.chartSeries : [];
  if (series.length === 0) return null;

  const isHorizontal = reportType === 'komitmen_nominal' || reportType === 'sebaran_wilayah';
  const isCurrency = reportType === 'ringkasan_utama' || reportType === 'dana_masuk';
  const valColLabel = isCurrency ? 'Dana Valid (Rp)' : 'Jumlah Donatur';

  const dtBuilder = Charts.newDataTable()
    .addColumn(Charts.ColumnType.STRING, 'Kategori')
    .addColumn(Charts.ColumnType.NUMBER, valColLabel);

  for (let i = 0; i < series.length; i++) {
    dtBuilder.addRow([String(series[i].label || '-'), Number(series[i].value) || 0]);
  }
  const dataTable = dtBuilder.build();

  const chartTitle = (bundle.title || 'Grafik Rekap') + ' — ' + (bundle.periodeLabel || '');
  const chartColor = reportType === 'dana_masuk' ? '#0ea5e9' : '#059669';

  const builder = isHorizontal ? Charts.newBarChart() : Charts.newColumnChart();
  const chart = builder
    .setDataTable(dataTable)
    .setTitle(chartTitle)
    .setColors([chartColor])
    .setDimensions(960, 520)
    .setLegendPosition(Charts.Position.BOTTOM)
    .setOption('backgroundColor', '#ffffff')
    .setOption('titleTextStyle', { color: '#0f172a', fontSize: 16, bold: true })
    .setOption('chartArea', { left: isHorizontal ? 190 : 95, top: 68, width: isHorizontal ? '68%' : '82%', height: '68%' })
    .build();

  return chart.getAs('image/png');
}

function createTempReportGraphicFromBlob_(blob, namePrefix) {
  const ts = Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMMdd_HHmmss');
  const rand = String(Math.floor(100 + Math.random() * 900));
  const safePrefix = String(namePrefix || 'grafik').replace(/[^a-zA-Z0-9_-]/g, '').substring(0, 24);
  const finalFileName = '_TEMP_WA_GRAFIK_' + safePrefix + '_' + ts + '_' + rand + '.png';
  blob.setName(finalFileName);

  const rootFolder = getDriveTargetFolder_();
  const file = rootFolder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    Logger.log('Peringatan izin sharing grafik otomatis: ' + shareErr);
  }
  const fileId = file.getId();
  registerTempGraphicForCleanup_(fileId, Date.now() + TEMP_WA_GRAPHIC_TTL_MS);
  return {
    fileId: fileId,
    directImageUrl: 'https://lh3.googleusercontent.com/d/' + fileId + '=s1200'
  };
}

function formatTanggalIndoServer_(isoDate) {
  const s = String(isoDate || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return s || '-';
  const moIdx = parseInt(m[2], 10) - 1;
  const dy = parseInt(m[3], 10);
  const moName = BULAN_INDO_SERVER[moIdx] || m[2];
  return dy + ' ' + moName + ' ' + m[1];
}

function logDashboardReportArchive_(ss, entry) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    locked = lock.tryLock(15000);
    if (!locked) {
      return { ok: false, reportId: '', error: 'Lock sibuk saat mencatat arsip laporan.' };
    }

    const sheet = ensureSheetWithHeaders_(ss, SHEET_NAMES.ARSIP_LAPORAN, HEADERS.Arsip_Laporan_Dashboard, {
      textHeaders: HEADERS.Arsip_Laporan_Dashboard,
      widthByHeader: {
        ID_Laporan: 175,
        Waktu_Kirim: 165,
        Judul_Laporan: 240,
        Jenis_Kirim: 130,
        Filter_Konteks: 220,
        Isi_Laporan: 460,
        Dikirim_Oleh: 170,
        Status_Kirim: 115,
        Keterangan_Hasil: 280
      }
    });

    const now = new Date();
    const tsPart = Utilities.formatDate(now, TIMEZONE, 'yyyyMMdd-HHmmss');
    const randPart = String(Math.floor(100 + Math.random() * 900));
    const reportId = 'LAP-' + tsPart + '-' + randPart;

    appendRowByHeaderMap_(
      sheet,
      {
        ID_Laporan: reportId,
        Waktu_Kirim: formatTimestamp_(now),
        Judul_Laporan: String(entry.title || 'Laporan Dashboard').trim().substring(0, 140),
        Jenis_Kirim: String(entry.jenisKirim || 'Chat').trim(),
        Filter_Konteks: String(entry.filterContext || '-').trim().substring(0, 180) || '-',
        Isi_Laporan: String(entry.messageText || '').trim(),
        Dikirim_Oleh: String(entry.senderLabel || 'Admin').trim(),
        Status_Kirim: String(entry.statusKirim || 'Terkirim').trim(),
        Keterangan_Hasil: String(entry.detail || '').trim().substring(0, 400)
      },
      HEADERS.Arsip_Laporan_Dashboard,
      []
    );

    SpreadsheetApp.flush();
    return { ok: true, reportId: reportId };
  } catch (err) {
    Logger.log('Peringatan catat arsip laporan dashboard: ' + (err && err.message ? err.message : String(err)));
    return { ok: false, reportId: '', error: err && err.message ? err.message : String(err) };
  } finally {
    if (locked) {
      try {
        lock.releaseLock();
      } catch (e) {
        // ignore
      }
    }
  }
}

function sendAdminGroupNotifForRegister_(donatur, config) {
  if (!config || !config.enableAdminWaGroupNotif) {
    return { attempted: false, ok: false, detail: 'Notifikasi Grup WA Admin dinonaktifkan.' };
  }
  if (!config.adminWaGroupId) {
    return { attempted: false, ok: false, detail: 'ID Grup WA Admin belum diatur.' };
  }

  const tpl = String(config.waAdminRegisterTemplate || '').trim() || DEFAULT_WA_ADMIN_REGISTER_TEMPLATE;
  const msg = renderNotifTemplate_(tpl, donatur, config, { includeGroupLink: false })
    .split('{waktu_daftar}')
    .join(donatur.tanggalDaftar || formatTimestamp_(new Date()));

  return sendWaGroupViaRechat_(config.adminWaGroupId, msg, config);
}

function sendAdminGroupNotifForPayment_(createdRows, config, meta) {
  if (!config || !config.enableAdminWaGroupNotif) {
    return { attempted: false, ok: false, detail: 'Notifikasi Grup WA Admin dinonaktifkan.' };
  }
  if (!config.adminWaGroupId) {
    return { attempted: false, ok: false, detail: 'ID Grup WA Admin belum diatur.' };
  }
  if (!Array.isArray(createdRows) || createdRows.length === 0) {
    return { attempted: false, ok: false, detail: 'Tidak ada data transaksi untuk dikirim.' };
  }

  const first = createdRows[0];
  const isInsidentil = Boolean(meta && meta.isInsidentil);
  const bulanArr = (meta && Array.isArray(meta.bulanList) ? meta.bulanList : [first.bulanTagihan])
    .map(function (b) { return formatBulanLabelServer_(b); });
  const totalRp = meta && meta.totalRp ? meta.totalRp : first.nominalTransfer;
  const totalDonasiUmum = meta && meta.totalDonasiUmum ? meta.totalDonasiUmum : 0;
  const totalKomitmen = Math.max(0, totalRp - totalDonasiUmum);
  const rincianKomitmen =
    !isInsidentil && totalDonasiUmum > 0
      ? ' (Tetap: ' + formatRupiahServer_(totalKomitmen) + ', Umum: ' + formatRupiahServer_(totalDonasiUmum) + ')'
      : '';

  const tpl = String(config.waAdminPaymentTemplate || '').trim() || DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE;
  const vars = {
    '{brand}': config.appBrandName || config.namaLembaga || DEFAULT_APP_BRAND_NAME,
    '{lembaga}': config.namaLembaga || NAMA_LEMBAGA,
    '{program}': config.appProgramFocus || DEFAULT_APP_PROGRAM_FOCUS,
    '{jenis_donatur}': isInsidentil ? 'Donatur Insidentil' : 'Donatur Tetap',
    '{nama}': first.namaDonatur || '-',
    '{id_donatur}': isInsidentil ? 'Insidentil' : (first.idDonatur || '-'),
    '{no_wa}': first.noWa || '-',
    '{tanggal_transfer}': first.tanggalTransfer || '-',
    '{bulan}': bulanArr.join(', '),
    '{nominal}': formatRupiahServer_(totalRp) + rincianKomitmen,
    '{bank_tujuan}': first.bankTujuan || '-',
    '{link_bukti}': first.linkBuktiDrive ? first.linkBuktiDrive : 'Tanpa lampiran',
    '{keterangan}': first.keterangan || '-',
    '{diinput_oleh}': first.diinputOleh || 'Donatur (Mandiri)',
    '{link_admin}': APP_ADMIN_URL
  };
  let msg = tpl;
  Object.keys(vars).forEach(function (k) {
    msg = msg.split(k).join(vars[k]);
  });
  msg = msg.replace(/\n{3,}/g, '\n\n').trim();

  return sendWaGroupViaRechat_(config.adminWaGroupId, msg, config);
}

function sendEmailViaAlias_(recipientEmail, subject, plainBody, config, qrisImageUrl) {
  try {
    const aliasEmail = String(config.emailSenderAlias || DEFAULT_EMAIL_ALIAS).trim();
    const senderName = String(config.emailSenderName || DEFAULT_EMAIL_SENDER_NAME).trim();

    const safeHtmlParagraphs = escapeHtmlServer_(plainBody)
      .replace(/\n\n/g, '</p><p style="margin:0 0 12px 0;">')
      .replace(/\n/g, '<br/>');

    const qrisBlob = qrisImageUrl ? fetchQrisBlobServer_(qrisImageUrl) : null;
    const directFallbackUrls = buildDirectImageCandidatesServer_(qrisImageUrl);
    const fallbackImgUrl = directFallbackUrls.length > 0 ? directFallbackUrls[0] : '';

    let qrisBlock = '';
    if (qrisBlob) {
      qrisBlock =
        '<div style="margin-top:16px;text-align:center;padding:16px;background:#f8fafc;border-radius:14px;border:1px solid #d1fae5;">' +
        '<div style="font-size:12px;font-weight:700;color:#065f46;margin-bottom:8px;">QRIS Pembayaran Resmi — ' +
        escapeHtmlServer_(config.qrisMerchantName || config.namaLembaga || NAMA_LEMBAGA) +
        '</div>' +
        '<img src="cid:qrisCode" alt="QRIS Resmi" style="max-width:260px;width:100%;height:auto;border-radius:10px;border:1px solid #e2e8f0;"/>' +
        '<div style="font-size:11px;color:#64748b;margin-top:6px;">Scan langsung gambar QRIS di atas atau unduh lampiran email ini.</div>' +
        '</div>';
    } else if (fallbackImgUrl) {
      qrisBlock =
        '<div style="margin-top:16px;text-align:center;padding:16px;background:#f8fafc;border-radius:14px;border:1px solid #d1fae5;">' +
        '<div style="font-size:12px;font-weight:700;color:#065f46;margin-bottom:8px;">QRIS Pembayaran Resmi</div>' +
        '<img src="' + escapeHtmlServer_(fallbackImgUrl) + '" alt="QRIS Resmi" style="max-width:260px;width:100%;height:auto;border-radius:10px;"/>' +
        '</div>';
    }

    const rawFooter = String(config.emailFooterNote || DEFAULT_EMAIL_FOOTER_NOTE).trim();
    const resolvedFooter = rawFooter
      .split('{lembaga}').join(config.namaLembaga || NAMA_LEMBAGA)
      .split('{brand}').join(config.appBrandName || config.namaLembaga || DEFAULT_APP_BRAND_NAME)
      .split('{program}').join(config.appProgramFocus || DEFAULT_APP_PROGRAM_FOCUS);

    const htmlBody =
      '<div style="font-family:Montserrat,Arial,sans-serif;background:#f0fdf9;padding:24px;color:#0f172a;">' +
      '<div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:18px;border:1px solid #d1fae5;overflow:hidden;">' +
      '<div style="background:linear-gradient(135deg,#059669,#0d9488);padding:18px 24px;color:#ffffff;">' +
      '<div style="font-size:16px;font-weight:700;">' + escapeHtmlServer_(config.namaLembaga || NAMA_LEMBAGA) + '</div>' +
      '<div style="font-size:12px;opacity:0.9;margin-top:4px;">' + escapeHtmlServer_(config.tagline || TAGLINE_LEMBAGA) + '</div>' +
      '</div>' +
      '<div style="padding:24px;font-size:14px;line-height:1.65;color:#1e293b;"><p style="margin:0 0 12px 0;">' +
      safeHtmlParagraphs +
      '</p>' + qrisBlock + '</div>' +
      '<div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">' +
      escapeHtmlServer_(resolvedFooter) +
      '</div></div></div>';

    const mailOptions = {
      name: senderName,
      replyTo: aliasEmail,
      htmlBody: htmlBody
    };

    if (qrisBlob) {
      mailOptions.inlineImages = { qrisCode: qrisBlob };
      mailOptions.attachments = [qrisBlob];
    }

    let usedAliasFrom = false;
    try {
      const aliases = GmailApp.getAliases();
      const matchedAlias = aliases.find(function (a) {
        return String(a || '').trim().toLowerCase() === aliasEmail.toLowerCase();
      });
      if (matchedAlias) {
        mailOptions.from = matchedAlias;
        usedAliasFrom = true;
      }
    } catch (aliasCheckErr) {
      Logger.log('Pengecekan alias Gmail: ' + aliasCheckErr);
    }

    GmailApp.sendEmail(recipientEmail, subject, plainBody, mailOptions);

    return {
      attempted: true,
      ok: true,
      detail: (usedAliasFrom
        ? 'Email terkirim menggunakan alias ' + aliasEmail
        : 'Email terkirim (Reply-To: ' + aliasEmail + ')') +
        (qrisBlob ? ' + QRIS terlampir.' : '.')
    };
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      detail: 'Gagal kirim email: ' + (err && err.message ? err.message : String(err))
    };
  }
}

// ==================== ANTREAN PESAN & BROADCAST TERJADWAL ====================
function enqueueMessageRow_(ss, item) {
  let sheet = ss.getSheetByName(SHEET_NAMES.ANTREAN);
  if (!sheet) {
    sheet = ensureSheetWithHeaders_(ss, SHEET_NAMES.ANTREAN, HEADERS.Antrean_Pesan, {
      textHeaders: ['ID_Antrean', 'Waktu_Buat', 'Jadwal_Kirim', 'Jenis_Pesan', 'ID_Donatur', 'No_WA', 'Status', 'Waktu_Terkirim', 'Session_ID']
    });
  } else {
    ensureSheetWithHeaders_(ss, SHEET_NAMES.ANTREAN, HEADERS.Antrean_Pesan, {
      textHeaders: ['Session_ID']
    });
  }
  const now = new Date();
  const idAntrean = 'MSG-' + Utilities.formatDate(now, TIMEZONE, 'yyMMddHHmmss') + '-' + ('000' + Math.floor(Math.random() * 1000)).slice(-3);
  const waktuBuat = formatTimestamp_(now);
  const safeSessionId = item.sessionId && isValidWAGateSessionId_(item.sessionId) ? String(item.sessionId).trim() : '';

  appendRowByHeaderMap_(sheet, {
    ID_Antrean: idAntrean,
    Waktu_Buat: waktuBuat,
    Jadwal_Kirim: String(item.jadwalKirim || waktuBuat),
    Jenis_Pesan: String(item.jenisPesan || 'Broadcast'),
    ID_Donatur: String(item.idDonatur || '-'),
    Nama_Donatur: String(item.namaDonatur || '-'),
    No_WA: safeNormalizeOrKeep_(item.noWa),
    Isi_Pesan: String(item.isiPesan || ''),
    Media_Url: String(item.mediaUrl || ''),
    Status: 'Menunggu',
    Keterangan_Hasil: 'Menunggu jadwal pengiriman.',
    Waktu_Terkirim: '',
    Session_ID: safeSessionId
  }, ['ID_Antrean', 'Waktu_Buat', 'Jadwal_Kirim', 'Jenis_Pesan', 'ID_Donatur', 'No_WA', 'Status', 'Waktu_Terkirim', 'Session_ID'], []);

  return idAntrean;
}

function handleSendBroadcastSingle_(payload, verifiedAdmin) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  if (verifiedAdmin && !isMenuAllowedForAdmin_(verifiedAdmin, config, 'broadcast')) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak memiliki izin akses untuk menu Broadcast WA.' };
  }
  const waCheck = validateAndNormalizeWA_(payload.noWa);
  if (!waCheck.valid) {
    return { status: 'error', message: waCheck.error };
  }
  const messageText = String(payload.messageText || '').trim();
  if (!messageText) {
    return { status: 'error', message: 'Isi pesan tidak boleh kosong.' };
  }
  if (!hasActiveWaCredentials_(config)) {
    return { status: 'error', message: 'Kredensial gateway WA (ReChat / WAGate) belum diatur di menu Pengaturan.' };
  }

  const requestedSessionId = String(payload.sessionId || '').trim();
  if (requestedSessionId && !isValidWAGateSessionId_(requestedSessionId)) {
    return { status: 'error', message: 'ID Perangkat WA tidak valid.' };
  }
  if (config.waProvider === 'wagate' && verifiedAdmin && !isSessionAllowedForAdmin_(verifiedAdmin, requestedSessionId)) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak diizinkan mengirim melalui perangkat WA ini.' };
  }
  const effectiveSessionId =
    config.waProvider === 'wagate'
      ? resolveEffectiveSessionForAdmin_(requestedSessionId, verifiedAdmin, config)
      : '';

  const mediaUrl = String(payload.mediaUrl || '').trim();
  const mediaCaption = String(payload.mediaCaption || '').trim();
  const waRes = sendWaViaRechat_(waCheck.normalized, messageText, config, mediaUrl, mediaCaption, false, effectiveSessionId);

  let emailDetail = '';
  if (payload.sendEmailReminder && payload.email) {
    const emailSubj = String(payload.emailSubject || 'Pengingat Donasi Tetap DAIKITA - Dakwah Pelosok').trim();
    const emailBody = String(payload.emailBody || messageText).trim();
    const emRes = sendEmailViaAlias_(String(payload.email).trim(), emailSubj, emailBody, config, mediaUrl);
    emailDetail = emRes.detail;
  }

  let createdAntreanItem = null;
  // Catat log broadcast ke Antrean_Pesan
  try {
    let sheet = ss.getSheetByName(SHEET_NAMES.ANTREAN);
    if (!sheet) {
      sheet = ensureSheetWithHeaders_(ss, SHEET_NAMES.ANTREAN, HEADERS.Antrean_Pesan, {
        textHeaders: ['ID_Antrean', 'Waktu_Buat', 'Jadwal_Kirim', 'Jenis_Pesan', 'ID_Donatur', 'No_WA', 'Status', 'Waktu_Terkirim', 'Session_ID']
      });
    } else {
      ensureSheetWithHeaders_(ss, SHEET_NAMES.ANTREAN, HEADERS.Antrean_Pesan, {
        textHeaders: ['Session_ID']
      });
    }
    const nowStr = formatTimestamp_(new Date());
    const idAntrean = 'MSG-' + Utilities.formatDate(new Date(), TIMEZONE, 'yyMMddHHmmss') + '-' + ('000' + Math.floor(Math.random() * 1000)).slice(-3);
    const jenisPesanStr = String(payload.jenisPesan || 'Broadcast Langsung');
    const idDonaturStr = String(payload.idDonatur || '-');
    const namaDonaturStr = String(payload.namaDonatur || '-');
    const statusStr = waRes.ok ? 'Terkirim' : 'Gagal';
    const ketHasilStr = waRes.detail + (emailDetail ? ' | ' + emailDetail : '');
    const waktuTerkirimStr = waRes.ok ? nowStr : '';

    appendRowByHeaderMap_(sheet, {
      ID_Antrean: idAntrean,
      Waktu_Buat: nowStr,
      Jadwal_Kirim: nowStr,
      Jenis_Pesan: jenisPesanStr,
      ID_Donatur: idDonaturStr,
      Nama_Donatur: namaDonaturStr,
      No_WA: waCheck.normalized,
      Isi_Pesan: messageText,
      Media_Url: mediaUrl,
      Status: statusStr,
      Keterangan_Hasil: ketHasilStr,
      Waktu_Terkirim: waktuTerkirimStr,
      Session_ID: effectiveSessionId
    }, ['ID_Antrean', 'Waktu_Buat', 'Jadwal_Kirim', 'Jenis_Pesan', 'ID_Donatur', 'No_WA', 'Status', 'Waktu_Terkirim', 'Session_ID'], []);
    SpreadsheetApp.flush();

    createdAntreanItem = {
      idAntrean: idAntrean,
      waktuBuat: nowStr,
      jadwalKirim: nowStr,
      jenisPesan: jenisPesanStr,
      idDonatur: idDonaturStr,
      namaDonatur: namaDonaturStr,
      noWa: waCheck.normalized,
      isiPesan: messageText,
      mediaUrl: mediaUrl,
      status: statusStr,
      keteranganHasil: ketHasilStr,
      waktuTerkirim: waktuTerkirimStr,
      sessionId: effectiveSessionId || undefined
    };
  } catch (logErr) {
    Logger.log('Info log broadcast: ' + logErr);
  }

  if (!waRes.ok) {
    return {
      status: 'error',
      message: waRes.detail,
      data: { ok: false, detail: waRes.detail, emailDetail: emailDetail, antreanItem: createdAntreanItem }
    };
  }
  return {
    status: 'success',
    message: waRes.detail,
    data: { ok: true, detail: waRes.detail, emailDetail: emailDetail, antreanItem: createdAntreanItem }
  };
}

function handleScheduleBroadcast_(payload, verifiedAdmin) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  if (verifiedAdmin && !isMenuAllowedForAdmin_(verifiedAdmin, config, 'broadcast')) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak memiliki izin akses untuk menu Broadcast WA.' };
  }
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (items.length === 0) {
    return { status: 'error', message: 'Daftar penerima broadcast terjadwal masih kosong.' };
  }

  const batchSessionId = String(payload.sessionId || '').trim();
  if (batchSessionId && !isValidWAGateSessionId_(batchSessionId)) {
    return { status: 'error', message: 'ID Perangkat WA tidak valid.' };
  }
  if (config.waProvider === 'wagate' && verifiedAdmin && !isSessionAllowedForAdmin_(verifiedAdmin, batchSessionId)) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak diizinkan menggunakan perangkat WA ini.' };
  }

  let queuedCount = 0;
  items.forEach(function (item) {
    const waCheck = validateAndNormalizeWA_(item.noWa);
    const body = String(item.isiPesan || '').trim();
    if (!waCheck.valid || !body) return;
    const itemSessionRaw = String(item.sessionId || batchSessionId || '').trim();
    const itemSession =
      config.waProvider === 'wagate' && isSessionAllowedForAdmin_(verifiedAdmin, itemSessionRaw)
        ? resolveEffectiveSessionForAdmin_(itemSessionRaw, verifiedAdmin, config)
        : '';
    enqueueMessageRow_(ss, {
      jadwalKirim: String(item.jadwalKirim || formatTimestamp_(new Date())),
      jenisPesan: String(item.jenisPesan || 'Broadcast Terjadwal'),
      idDonatur: String(item.idDonatur || '-'),
      namaDonatur: String(item.namaDonatur || '-'),
      noWa: waCheck.normalized,
      isiPesan: body,
      mediaUrl: String(item.mediaUrl || ''),
      sessionId: itemSession
    });
    queuedCount++;
  });

  try {
    ensureRecurringQueueTrigger_();
  } catch (trigErr) {
    Logger.log('Info trigger jadwal: ' + trigErr);
  }
  SpreadsheetApp.flush();

  return {
    status: 'success',
    message: queuedCount + ' pesan berhasil dimasukkan ke antrean broadcast terjadwal.',
    data: {
      queuedCount: queuedCount,
      antreanPesan: readAntreanList_(ss),
      japriStats: computeJapriStats_(ss)
    }
  };
}

function handleProcessQueueNow_() {
  const processedCount = processScheduledMessagesInternal_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return {
    status: 'success',
    message: processedCount > 0
      ? processedCount + ' pesan jatuh tempo berhasil diproses.'
      : 'Belum ada pesan antrean yang jatuh tempo saat ini.',
    data: {
      processedCount: processedCount,
      antreanPesan: readAntreanList_(ss),
      japriStats: computeJapriStats_(ss)
    }
  };
}

function processScheduledMessages() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return 0;
  try {
    return processScheduledMessagesInternal_();
  } finally {
    try {
      lock.releaseLock();
    } catch (e) {
      // ignore
    }
  }
}

function processScheduledMessagesInternal_() {
  // Bersihkan file grafik sementara yang sudah melewati masa transit WA (2 menit)
  try {
    cleanupExpiredTempGraphics_();
  } catch (cleanErr) {
    Logger.log('Info cleanup temp graphic berkala: ' + cleanErr);
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.ANTREAN);
  if (!sheet || sheet.getLastRow() <= 1) return 0;

  const config = loadConfigObject_(ss);
  if (!hasActiveWaCredentials_(config)) return 0;

  const indexMap = getHeaderIndexMap_(sheet);
  const jenisCol = indexMap.Jenis_Pesan;
  const jadwalCol = indexMap.Jadwal_Kirim;
  const waCol = indexMap.No_WA;
  const isiCol = indexMap.Isi_Pesan;
  const mediaCol = indexMap.Media_Url;
  const statusCol = indexMap.Status;
  const ketCol = indexMap.Keterangan_Hasil;
  const sentCol = indexMap.Waktu_Terkirim;
  const sessionCol = indexMap.Session_ID;

  if (!jadwalCol || !waCol || !isiCol || !statusCol) return 0;

  const nowStr = formatTimestamp_(new Date());
  const values = sheet.getDataRange().getValues();
  let processed = 0;
  const MAX_PER_RUN = 15;

  for (let r = 1; r < values.length && processed < MAX_PER_RUN; r++) {
    const status = String(values[r][statusCol - 1] || '').trim();
    if (status !== 'Menunggu') continue;

    const jadwalStr = formatCellDateString_(values[r][jadwalCol - 1]);
    if (jadwalStr && jadwalStr > nowStr) continue;

    const rawTargetVal = String(values[r][waCol - 1] || '').trim();
    const isGroupTarget = rawTargetVal.indexOf('@g.us') !== -1;
    const noWa = isGroupTarget ? rawTargetVal : safeNormalizeOrKeep_(rawTargetVal);
    const isi = String(values[r][isiCol - 1] || '').trim();
    const media = mediaCol ? String(values[r][mediaCol - 1] || '').trim() : '';
    const jenisPesanRow = jenisCol ? String(values[r][jenisCol - 1] || '').trim() : '';
    const rowSessionId = sessionCol ? String(values[r][sessionCol - 1] || '').trim() : '';
    const isSingleMsgRekap = jenisPesanRow.indexOf('Rekap') === 0;

    if (!noWa || !isi) {
      sheet.getRange(r + 1, statusCol).setNumberFormat('@').setValue('Gagal');
      if (ketCol) sheet.getRange(r + 1, ketCol).setValue('Tujuan WA atau isi pesan kosong.');
      processed++;
      continue;
    }

    sheet.getRange(r + 1, statusCol).setNumberFormat('@').setValue('Diproses');
    if (ketCol) sheet.getRange(r + 1, ketCol).setValue('Sedang mengirim pesan...');
    SpreadsheetApp.flush();

    const res = isGroupTarget
      ? sendWaGroupViaRechat_(noWa, isi, config, media, rowSessionId)
      : sendWaViaRechat_(noWa, isi, config, media, '', isSingleMsgRekap, rowSessionId);
    const doneTime = formatTimestamp_(new Date());
    sheet.getRange(r + 1, statusCol).setNumberFormat('@').setValue(res.ok ? 'Terkirim' : 'Gagal');
    if (ketCol) sheet.getRange(r + 1, ketCol).setValue(sanitizeSheetCellValue_(res.detail));
    if (sentCol && res.ok) sheet.getRange(r + 1, sentCol).setNumberFormat('@').setValue(doneTime);
    processed++;

    if (processed < MAX_PER_RUN) {
      Utilities.sleep(2500);
    }
  }

  if (processed > 0) {
    SpreadsheetApp.flush();
  }
  return processed;
}

function handleCancelScheduledMessage_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.ANTREAN);
  if (!sheet) {
    return { status: 'error', message: 'Sheet antrean pesan tidak ditemukan.' };
  }
  const idAntrean = String(payload.idAntrean || '').trim();
  if (!idAntrean) {
    return { status: 'error', message: 'ID Antrean wajib diisi.' };
  }

  const indexMap = getHeaderIndexMap_(sheet);
  const idCol = indexMap.ID_Antrean || 1;
  const statusCol = indexMap.Status || 10;
  const ketCol = indexMap.Keterangan_Hasil || 11;

  const values = sheet.getDataRange().getValues();
  for (let r = 1; r < values.length; r++) {
    if (String(values[r][idCol - 1] || '').trim() === idAntrean) {
      sheet.getRange(r + 1, statusCol).setNumberFormat('@').setValue('Dibatalkan');
      sheet.getRange(r + 1, ketCol).setValue('Dibatalkan oleh pengurus.');
      SpreadsheetApp.flush();
      return {
        status: 'success',
        message: 'Pesan terjadwal ' + idAntrean + ' berhasil dibatalkan.',
        data: {
          idAntrean: idAntrean,
          antreanPesan: readAntreanList_(ss),
          japriStats: computeJapriStats_(ss)
        }
      };
    }
  }
  return { status: 'error', message: 'Antrean ' + idAntrean + ' tidak ditemukan.' };
}

function handleUpdateQueueItems_(payload, verifiedAdmin) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.ANTREAN);
  if (!sheet) {
    return { status: 'error', message: 'Sheet antrean pesan tidak ditemukan.' };
  }

  const operation = String(payload.operation || '').trim().toLowerCase();
  if (['pause', 'resume', 'stop', 'delete'].indexOf(operation) === -1) {
    return { status: 'error', message: 'Operasi antrean tidak valid.' };
  }

  const rawIds = Array.isArray(payload.ids)
    ? payload.ids
    : payload.idAntrean
    ? [payload.idAntrean]
    : [];
  const targetIdMap = {};
  let requestedCount = 0;
  for (let i = 0; i < rawIds.length && requestedCount < 500; i++) {
    const cleanId = String(rawIds[i] || '').trim();
    if (cleanId && !targetIdMap[cleanId]) {
      targetIdMap[cleanId] = true;
      requestedCount++;
    }
  }
  if (requestedCount === 0) {
    return { status: 'error', message: 'Pilih minimal 1 antrean notifikasi terlebih dahulu.' };
  }

  const indexMap = getHeaderIndexMap_(sheet);
  const idCol = indexMap.ID_Antrean;
  const statusCol = indexMap.Status;
  const ketCol = indexMap.Keterangan_Hasil;
  if (!idCol || !statusCol) {
    return { status: 'error', message: 'Struktur kolom antrean pesan tidak lengkap.' };
  }

  const actorName = verifiedAdmin && verifiedAdmin.nama ? String(verifiedAdmin.nama).trim() : 'Pengurus';
  const nowStr = formatTimestamp_(new Date());
  const values = sheet.getDataRange().getValues();
  let updatedCount = 0;
  let deletedCount = 0;
  let skippedCount = 0;
  const rowsToDelete = [];

  for (let r = 1; r < values.length; r++) {
    const rowId = String(values[r][idCol - 1] || '').trim();
    if (!rowId || !targetIdMap[rowId]) continue;

    const currentStatus = String(values[r][statusCol - 1] || 'Menunggu').trim();
    if (operation === 'pause') {
      if (currentStatus === 'Menunggu' || currentStatus === 'Diproses') {
        sheet.getRange(r + 1, statusCol).setNumberFormat('@').setValue('Dijeda');
        if (ketCol) {
          sheet
            .getRange(r + 1, ketCol)
            .setValue(sanitizeSheetCellValue_('Dijeda oleh ' + actorName + ' (' + nowStr + ')'));
        }
        updatedCount++;
      } else {
        skippedCount++;
      }
    } else if (operation === 'resume') {
      if (currentStatus === 'Dijeda' || currentStatus === 'Gagal' || currentStatus === 'Dibatalkan') {
        sheet.getRange(r + 1, statusCol).setNumberFormat('@').setValue('Menunggu');
        if (ketCol) {
          sheet
            .getRange(r + 1, ketCol)
            .setValue(sanitizeSheetCellValue_('Dilanjutkan/antre ulang oleh ' + actorName + ' (' + nowStr + ')'));
        }
        updatedCount++;
      } else {
        skippedCount++;
      }
    } else if (operation === 'stop') {
      if (currentStatus === 'Menunggu' || currentStatus === 'Diproses' || currentStatus === 'Dijeda') {
        sheet.getRange(r + 1, statusCol).setNumberFormat('@').setValue('Dibatalkan');
        if (ketCol) {
          sheet
            .getRange(r + 1, ketCol)
            .setValue(sanitizeSheetCellValue_('Dihentikan oleh ' + actorName + ' (' + nowStr + ')'));
        }
        updatedCount++;
      } else {
        skippedCount++;
      }
    } else if (operation === 'delete') {
      if (currentStatus !== 'Terkirim') {
        rowsToDelete.push(r + 1);
      } else {
        skippedCount++;
      }
    }
  }

  if (operation === 'delete' && rowsToDelete.length > 0) {
    rowsToDelete.sort(function (a, b) {
      return b - a;
    });
    for (let d = 0; d < rowsToDelete.length; d++) {
      sheet.deleteRow(rowsToDelete[d]);
      deletedCount++;
    }
  }

  if (operation === 'resume' && updatedCount > 0) {
    try {
      ensureRecurringQueueTrigger_();
    } catch (trigErr) {
      Logger.log('Info trigger antrean saat resume: ' + trigErr);
    }
  }

  if (updatedCount > 0 || deletedCount > 0) {
    SpreadsheetApp.flush();
  }

  let msg = '';
  if (operation === 'pause') {
    msg = updatedCount > 0
      ? updatedCount + ' notifikasi berhasil dijeda.'
      : 'Tidak ada notifikasi berstatus Menunggu/Diproses yang dapat dijeda.';
  } else if (operation === 'resume') {
    msg = updatedCount > 0
      ? updatedCount + ' notifikasi berhasil dilanjutkan kembali ke antrean.'
      : 'Tidak ada notifikasi berstatus Dijeda/Gagal/Dihentikan yang dapat dilanjutkan.';
  } else if (operation === 'stop') {
    msg = updatedCount > 0
      ? updatedCount + ' notifikasi berhasil dihentikan.'
      : 'Tidak ada notifikasi aktif yang dapat dihentikan.';
  } else {
    msg = deletedCount > 0
      ? deletedCount + ' draf/riwayat notifikasi berhasil dihapus.'
      : 'Tidak ada draf notifikasi non-terkirim yang dapat dihapus.';
  }

  return {
    status: 'success',
    message: msg,
    data: {
      operation: operation,
      updatedCount: updatedCount,
      deletedCount: deletedCount,
      skippedCount: skippedCount,
      antreanPesan: readAntreanList_(ss),
      japriStats: computeJapriStats_(ss)
    }
  };
}

// ==================== KONFIRMASI PEMBAYARAN ====================
function handleSubmitPembayaran_(payload, verifiedAdmin) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAMES.TRANSAKSI);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(SHEET_NAMES.TRANSAKSI);
  } else {
    ensureSheetWithHeaders_(ss, SHEET_NAMES.TRANSAKSI, HEADERS.Transaksi_Donasi, {
      textHeaders: [
        'ID_Transaksi',
        'Waktu_Input',
        'Tanggal_Transfer',
        'Jenis_Donatur',
        'ID_Donatur',
        'No_WA',
        'Bulan_Tagihan',
        'Status_Verifikasi',
        'Status_Penyaluran',
        'Keterangan'
      ],
      currencyHeaders: ['Nominal_Komitmen', 'Donasi_Lainnya', 'Nominal_Transfer']
    });
  }

  const jenisDonatur = normalizeJenisDonatur_(payload.jenisDonatur, payload.idDonatur);
  const isUmum = jenisDonatur === 'Umum';
  const idDonatur = isUmum ? 'UMUM' : sanitizeTextInput_(payload.idDonatur, 48, false);
  const rawNamaDonatur = sanitizeTextInput_(payload.namaDonatur, 120, false);
  let namaDonatur = rawNamaDonatur || (isUmum ? 'Hamba Allah' : '');
  const rawNoWa = String(payload.noWa || '').trim();
  const nominalTransfer = parseNumber_(payload.nominalTransfer);
  const bankTujuan = sanitizeTextInput_(payload.bankTujuan, 100, false);
  const diinputOleh = verifiedAdmin
    ? sanitizeTextInput_(payload.diinputOleh || (verifiedAdmin.role + ': ' + (verifiedAdmin.nama || verifiedAdmin.noWa)), 100, false)
    : 'Donatur (Mandiri)';
  const userKeterangan = sanitizeTextInput_(payload.keterangan, 300, false);

  const todayIso = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  const tanggalTransfer = formatIsoDateCell_(payload.tanggalTransfer) || todayIso;
  if (tanggalTransfer < TRANSFER_MIN_DATE) {
    return { status: 'error', message: 'Tanggal transfer tidak boleh sebelum ' + TRANSFER_MIN_DATE + '.' };
  }
  if (tanggalTransfer > todayIso) {
    return { status: 'error', message: 'Tanggal transfer tidak boleh melebihi tanggal hari ini (' + todayIso + ').' };
  }

  const rawMonths = Array.isArray(payload.bulanTagihanList) && payload.bulanTagihanList.length > 0
    ? payload.bulanTagihanList
    : [payload.bulanTagihan];

  const monthMap = {};
  rawMonths.forEach(function (m) {
    const formatted = formatBulanTagihan_(m);
    if (/^\d{4}-\d{2}$/.test(formatted)) {
      monthMap[formatted] = true;
    }
  });
  const bulanList = Object.keys(monthMap).sort();

  if (!namaDonatur) {
    return { status: 'error', message: 'Pilih donatur terdaftar atau masukkan nama donatur terlebih dahulu.' };
  }

  let normalizedWa = '';
  if (rawNoWa) {
    const waCheck = validateAndNormalizeWA_(rawNoWa);
    if (!waCheck.valid) {
      return { status: 'error', message: waCheck.error };
    }
    normalizedWa = waCheck.normalized;
  } else if (!isUmum) {
    return { status: 'error', message: 'Nomor WhatsApp donatur terdaftar wajib diisi.' };
  }

  if (bulanList.length === 0) {
    return { status: 'error', message: 'Pilih minimal 1 bulan pencatatan yang valid (format YYYY-MM).' };
  }
  if (bulanList.length > 24) {
    return { status: 'error', message: 'Maksimal 24 bulan tagihan dalam satu kali konfirmasi.' };
  }
  if (nominalTransfer <= 0 || nominalTransfer > MAX_DONATION_NOMINAL) {
    return { status: 'error', message: 'Nominal transfer tidak valid. Pastikan nominal lebih dari Rp 0.' };
  }

  // Verifikasi kepemilikan & ambil komitmen otoritatif dari Master_Donatur (cegah ID/nominal tampering)
  let komitmenPerBulan = isUmum ? 0 : parseNumber_(payload.nominalKomitmenPerBulan);
  if (!isUmum) {
    const donaturSheet = ss.getSheetByName(SHEET_NAMES.DONATUR);
    const matchedDonor = findDonorRowFast_(donaturSheet, normalizedWa);
    if (!verifiedAdmin) {
      if (!matchedDonor) {
        return {
          status: 'error',
          message: 'Nomor WhatsApp belum terdaftar sebagai Donatur Tetap.'
        };
      }
      const officialId = String(matchedDonor.ID_Donatur || '').trim();
      if (idDonatur && officialId && !constantTimeEqual_(officialId, idDonatur)) {
        return {
          status: 'error',
          message: 'Data ID Donatur tidak cocok dengan nomor WhatsApp terdaftar.'
        };
      }
      namaDonatur = String(matchedDonor.Nama_Lengkap || namaDonatur).trim();
      komitmenPerBulan = parseNumber_(matchedDonor.Nominal_Komitmen);
    } else if (matchedDonor && (!idDonatur || String(matchedDonor.ID_Donatur || '').trim() === idDonatur)) {
      if (komitmenPerBulan <= 0) {
        komitmenPerBulan = parseNumber_(matchedDonor.Nominal_Komitmen);
      }
    } else if (komitmenPerBulan <= 0 && idDonatur) {
      const allDonors = readSheetAsObjects_(donaturSheet);
      for (let i = 0; i < allDonors.length; i++) {
        if (String(allDonors[i].ID_Donatur || '').trim() === idDonatur) {
          komitmenPerBulan = parseNumber_(allDonors[i].Nominal_Komitmen);
          break;
        }
      }
    }
  }

  let proofUrl = '';
  let savedFileName = '';
  if (payload.fileBase64) {
    const uploadResult = uploadBuktiToDrive_({
      fileBase64: String(payload.fileBase64),
      fileMimeType: String(payload.fileMimeType || 'image/jpeg'),
      fileName: String(payload.fileName || 'bukti.jpg'),
      tanggalTransfer: tanggalTransfer,
      bulanTagihan: bulanList[0],
      bulanList: isUmum ? [bulanList[0]] : bulanList,
      namaDonatur: namaDonatur,
      nominalTransfer: nominalTransfer
    });
    proofUrl = uploadResult.url;
    savedFileName = uploadResult.savedFileName;
  }

  const now = new Date();
  const waktuInput = formatTimestamp_(now);
  const statusVerifikasi = 'Pending';
  const statusPenyaluran = 'Belum Disalurkan';
  const existingCount = Math.max(sheet.getLastRow() - 1, 0);

  const effectiveMonths = isUmum ? [bulanList[0]] : bulanList;
  const totalRp = Math.round(nominalTransfer);
  const totalKomitmenExpected = komitmenPerBulan * effectiveMonths.length;
  const hasExcess = !isUmum && komitmenPerBulan > 0 && totalRp > totalKomitmenExpected;
  const totalDonasiLainnya = hasExcess ? totalRp - totalKomitmenExpected : 0;

  const basePerMonth = Math.floor(totalRp / effectiveMonths.length);
  const remainder = totalRp % effectiveMonths.length;

  const batchNote = !isUmum && effectiveMonths.length > 1
    ? 'Bayar sekaligus ' + effectiveMonths.length + ' bln (Total ' + formatRupiahServer_(totalRp) + ')'
    : '';
  const excessNote = totalDonasiLainnya > 0
    ? 'Termasuk Donasi Umum ' + formatRupiahServer_(totalDonasiLainnya)
    : '';
  const finalKeterangan = [userKeterangan, batchNote, excessNote].filter(Boolean).join(' · ');

  const createdRows = [];
  for (let idx = 0; idx < effectiveMonths.length; idx++) {
    const bulanItem = effectiveMonths[idx];
    const nominalKomitmenBulan = isUmum
      ? 0
      : hasExcess
      ? komitmenPerBulan
      : basePerMonth + (idx < remainder ? 1 : 0);
    const donasiLainnyaBulan = !isUmum && hasExcess && idx === 0 ? totalDonasiLainnya : 0;
    const nominalTransferBulan = isUmum ? totalRp : nominalKomitmenBulan + donasiLainnyaBulan;
    const idTransaksi = generateTransaksiId_(existingCount + idx + 1, now);

    appendRowByHeaderMap_(sheet, {
      ID_Transaksi: idTransaksi,
      Waktu_Input: waktuInput,
      Tanggal_Transfer: tanggalTransfer,
      Jenis_Donatur: jenisDonatur,
      ID_Donatur: idDonatur || '-',
      Nama_Donatur: namaDonatur,
      No_WA: normalizedWa,
      Bulan_Tagihan: bulanItem,
      Nominal_Komitmen: nominalKomitmenBulan,
      Donasi_Lainnya: donasiLainnyaBulan,
      Nominal_Transfer: nominalTransferBulan,
      Bank_Tujuan: bankTujuan,
      Link_Bukti_Drive: proofUrl,
      Status_Verifikasi: statusVerifikasi,
      Diinput_Oleh: diinputOleh,
      Status_Penyaluran: statusPenyaluran,
      Keterangan: finalKeterangan
    }, [
      'ID_Transaksi',
      'Waktu_Input',
      'Tanggal_Transfer',
      'Jenis_Donatur',
      'ID_Donatur',
      'No_WA',
      'Bulan_Tagihan',
      'Status_Verifikasi',
      'Status_Penyaluran',
      'Keterangan'
    ], ['Nominal_Komitmen', 'Donasi_Lainnya', 'Nominal_Transfer']);

    // Catat khusus ke sheet Donasi_Lainnya jika ada kelebihan komitmen (Donasi Umum) atau merupakan Donatur Insidentil
    if (isUmum || donasiLainnyaBulan > 0) {
      appendDonasiLainnyaRow_(ss, {
        idTransaksi: idTransaksi,
        tanggalTransfer: tanggalTransfer,
        bulanTagihan: bulanItem,
        jenisSumber: isUmum ? 'Donatur Insidentil' : 'Donasi Umum (Kelebihan Komitmen)',
        idDonatur: idDonatur || '-',
        namaDonatur: namaDonatur,
        noWa: normalizedWa,
        nominalKomitmen: nominalKomitmenBulan,
        nominalDonasiLainnya: isUmum ? nominalTransferBulan : donasiLainnyaBulan,
        totalTransfer: nominalTransferBulan,
        statusVerifikasi: statusVerifikasi,
        keterangan: finalKeterangan,
        linkBuktiDrive: proofUrl
      });
    }

    createdRows.push({
      idTransaksi: idTransaksi,
      waktuInput: waktuInput,
      tanggalTransfer: tanggalTransfer,
      jenisDonatur: jenisDonatur,
      idDonatur: idDonatur || '-',
      namaDonatur: namaDonatur,
      noWa: normalizedWa,
      bulanTagihan: bulanItem,
      nominalKomitmen: nominalKomitmenBulan,
      donasiLainnya: donasiLainnyaBulan,
      nominalTransfer: nominalTransferBulan,
      bankTujuan: bankTujuan,
      linkBuktiDrive: proofUrl,
      statusVerifikasi: statusVerifikasi,
      diinputOleh: diinputOleh,
      statusPenyaluran: statusPenyaluran,
      keterangan: finalKeterangan
    });
  }

  SpreadsheetApp.flush();
  if (normalizedWa) {
    invalidateDonorLookupCache_(normalizedWa);
  }

  const config = loadConfigObject_(ss);
  const adminGroupNotif = sendAdminGroupNotifForPayment_(createdRows, config, {
    totalRp: totalRp,
    totalDonasiUmum: totalDonasiLainnya,
    isInsidentil: isUmum,
    bulanList: effectiveMonths
  });

  return {
    status: 'success',
    message: createdRows.length > 1
      ? 'Konfirmasi penyaluran donasi untuk ' + createdRows.length + ' bulan berhasil dikirim dan menunggu verifikasi admin.'
      : isUmum
      ? 'Donasi Insidentil atas nama ' + namaDonatur + ' berhasil dicatat dan menunggu verifikasi admin.'
      : 'Konfirmasi penyaluran donasi berhasil dikirim dan menunggu verifikasi admin.',
    data: {
      transaksi: createdRows[0],
      transaksiList: createdRows,
      savedFileName: savedFileName,
      adminGroupNotif: adminGroupNotif
    }
  };
}

// ==================== VERIFIKASI & STATUS DONATUR / GRUP WA ====================
function handleVerifikasiTransaksi_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.TRANSAKSI);
  if (!sheet) {
    return { status: 'error', message: 'Data transaksi tidak ditemukan.' };
  }

  const idTransaksi = String(payload.idTransaksi || '').trim();
  const newStatus = String(payload.status || '').trim();

  if (!idTransaksi) {
    return { status: 'error', message: 'ID Transaksi wajib diisi.' };
  }
  if (newStatus !== 'Valid' && newStatus !== 'Ditolak' && newStatus !== 'Pending') {
    return { status: 'error', message: 'Status verifikasi harus Valid atau Ditolak.' };
  }

  const indexMap = getHeaderIndexMap_(sheet);
  const idCol = indexMap.ID_Transaksi || 1;
  const verCol = indexMap.Status_Verifikasi;
  const salurCol = indexMap.Status_Penyaluran;

  const values = sheet.getDataRange().getValues();
  for (let r = 1; r < values.length; r++) {
    if (String(values[r][idCol - 1] || '').trim() === idTransaksi) {
      if (verCol) sheet.getRange(r + 1, verCol).setNumberFormat('@').setValue(newStatus);
      if (newStatus === 'Ditolak' && salurCol && salurCol <= sheet.getLastColumn()) {
        sheet.getRange(r + 1, salurCol).setNumberFormat('@').setValue('Belum Disalurkan');
      }

      // Sinkronkan juga status verifikasi pada sheet Donasi_Lainnya jika ID transaksi tercatat di sana
      const otherSheet = ss.getSheetByName(SHEET_NAMES.DONASI_LAINNYA);
      if (otherSheet && otherSheet.getLastRow() > 1) {
        const oIdx = getHeaderIndexMap_(otherSheet);
        const oIdCol = oIdx.ID_Transaksi || 1;
        const oVerCol = oIdx.Status_Verifikasi;
        if (oVerCol) {
          const oVals = otherSheet.getDataRange().getValues();
          for (let k = 1; k < oVals.length; k++) {
            if (String(oVals[k][oIdCol - 1] || '').trim() === idTransaksi) {
              otherSheet.getRange(k + 1, oVerCol).setNumberFormat('@').setValue(newStatus);
            }
          }
        }
      }

      SpreadsheetApp.flush();
      const txWaCol = indexMap.No_WA;
      if (txWaCol) {
        invalidateDonorLookupCache_(values[r][txWaCol - 1]);
      }
      return {
        status: 'success',
        message: 'Transaksi ' + idTransaksi + ' diperbarui menjadi ' + newStatus + '.',
        data: {
          idTransaksi: idTransaksi,
          statusVerifikasi: newStatus
        }
      };
    }
  }

  return { status: 'error', message: 'Transaksi dengan ID ' + idTransaksi + ' tidak ditemukan.' };
}

function handleUpdateStatusPenyaluran_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.TRANSAKSI);
  if (!sheet) {
    return { status: 'error', message: 'Data transaksi tidak ditemukan.' };
  }
  const idTransaksi = String(payload.idTransaksi || '').trim();
  const statusPenyaluran = String(payload.statusPenyaluran || '').trim();
  return {
    status: 'success',
    message: 'Transaksi ' + idTransaksi + ' dicatat.',
    data: { idTransaksi: idTransaksi, statusPenyaluran: statusPenyaluran }
  };
}

function handleUpdateStatusDonatur_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.DONATUR);
  if (!sheet) {
    return { status: 'error', message: 'Data donatur tidak ditemukan.' };
  }

  const idDonatur = String(payload.idDonatur || '').trim();
  const rawStatus = String(payload.status || '').trim();
  const newStatus = normalizeStatusAktif_(rawStatus);

  if (!idDonatur) {
    return { status: 'error', message: 'ID Donatur wajib diisi.' };
  }
  if (!rawStatus || (newStatus !== 'Aktif' && newStatus !== 'Non Aktif')) {
    return { status: 'error', message: 'Status donatur harus Aktif atau Non Aktif.' };
  }

  const indexMap = getHeaderIndexMap_(sheet);
  const idCol = indexMap.ID_Donatur || 1;
  const statusCol = indexMap.Status_Aktif || 15;

  const values = sheet.getDataRange().getValues();
  for (let r = 1; r < values.length; r++) {
    if (String(values[r][idCol - 1] || '').trim() === idDonatur) {
      sheet.getRange(r + 1, statusCol).setNumberFormat('@').setValue(newStatus);
      SpreadsheetApp.flush();
      if (indexMap.No_WA) invalidateDonorLookupCache_(values[r][indexMap.No_WA - 1]);
      return {
        status: 'success',
        message: 'Status donatur ' + idDonatur + ' diubah menjadi ' + newStatus + '.',
        data: {
          idDonatur: idDonatur,
          statusAktif: newStatus
        }
      };
    }
  }

  return { status: 'error', message: 'Donatur dengan ID ' + idDonatur + ' tidak ditemukan.' };
}

function handleUpdateStatusGrupDonatur_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.DONATUR);
  if (!sheet) {
    return { status: 'error', message: 'Data donatur tidak ditemukan.' };
  }
  ensureSheetWithHeaders_(ss, SHEET_NAMES.DONATUR, HEADERS.Master_Donatur, {
    textHeaders: ['Minat_Grup_WA', 'Status_Grup_WA']
  });

  const idDonatur = String(payload.idDonatur || '').trim();
  const statusGrupWa = normalizeStatusGrup_(payload.statusGrupWa);
  const hasMinat = payload.minatGrupWa !== undefined && payload.minatGrupWa !== null && String(payload.minatGrupWa).trim() !== '';
  const minatGrupWa = hasMinat ? normalizeMinatGrup_(payload.minatGrupWa) : '';

  if (!idDonatur) {
    return { status: 'error', message: 'ID Donatur wajib diisi.' };
  }

  const indexMap = getHeaderIndexMap_(sheet);
  const idCol = indexMap.ID_Donatur || 1;
  const statusGrupCol = indexMap.Status_Grup_WA;
  const minatGrupCol = indexMap.Minat_Grup_WA;

  const values = sheet.getDataRange().getValues();
  for (let r = 1; r < values.length; r++) {
    if (String(values[r][idCol - 1] || '').trim() === idDonatur) {
      if (statusGrupCol) sheet.getRange(r + 1, statusGrupCol).setNumberFormat('@').setValue(statusGrupWa);
      if (hasMinat && minatGrupCol) sheet.getRange(r + 1, minatGrupCol).setNumberFormat('@').setValue(minatGrupWa);
      SpreadsheetApp.flush();
      if (indexMap.No_WA) invalidateDonorLookupCache_(values[r][indexMap.No_WA - 1]);
      return {
        status: 'success',
        message: 'Status grup WA donatur ' + idDonatur + ' diperbarui menjadi ' + statusGrupWa + '.',
        data: {
          idDonatur: idDonatur,
          statusGrupWa: statusGrupWa,
          minatGrupWa: hasMinat ? minatGrupWa : undefined
        }
      };
    }
  }

  return { status: 'error', message: 'Donatur dengan ID ' + idDonatur + ' tidak ditemukan.' };
}

function handleBulkUpdateStatusGrupDonatur_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.DONATUR);
  if (!sheet) {
    return { status: 'error', message: 'Data donatur tidak ditemukan.' };
  }
  ensureSheetWithHeaders_(ss, SHEET_NAMES.DONATUR, HEADERS.Master_Donatur, {
    textHeaders: ['Minat_Grup_WA', 'Status_Grup_WA']
  });

  const ids = Array.isArray(payload.ids) ? payload.ids : [];
  if (ids.length === 0) {
    return { status: 'error', message: 'Pilih minimal 1 donatur.' };
  }
  const statusGrupWa = normalizeStatusGrup_(payload.statusGrupWa);
  const idSet = {};
  ids.forEach(function (id) { idSet[String(id || '').trim()] = true; });

  const indexMap = getHeaderIndexMap_(sheet);
  const idCol = indexMap.ID_Donatur || 1;
  const waCol = indexMap.No_WA;
  const statusGrupCol = indexMap.Status_Grup_WA;
  const values = sheet.getDataRange().getValues();
  const updatedIds = [];
  const invalidatedPhones = [];

  for (let r = 1; r < values.length; r++) {
    const id = String(values[r][idCol - 1] || '').trim();
    if (id && idSet[id]) {
      if (statusGrupCol) sheet.getRange(r + 1, statusGrupCol).setNumberFormat('@').setValue(statusGrupWa);
      updatedIds.push(id);
      if (waCol) invalidatedPhones.push(values[r][waCol - 1]);
    }
  }

  SpreadsheetApp.flush();
  invalidateDonorLookupCacheList_(invalidatedPhones);
  return {
    status: 'success',
    message: updatedIds.length + ' donatur diperbarui menjadi ' + statusGrupWa + '.',
    data: {
      updatedIds: updatedIds,
      statusGrupWa: statusGrupWa
    }
  };
}

// ==================== DETEKSI OTOMATIS ANGGOTA GRUP WA (API + SCRAB + WEBHOOK) ====================
function extractPhonesFromAnyJson_(node, outSet) {
  if (node === null || node === undefined) return;
  if (typeof node === 'string' || typeof node === 'number') {
    const str = String(node);
    // Tangkap nomor JID (628...@s.whatsapp.net / @c.us) maupun nomor biasa
    const matches = str.match(/(?:\+?62|0)8\d{7,13}/g);
    if (matches) {
      for (let i = 0; i < matches.length; i++) {
        const norm = safeNormalizeOrKeep_(matches[i]);
        if (norm && /^628\d{7,13}$/.test(norm)) {
          outSet[norm] = true;
        }
      }
    }
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      extractPhonesFromAnyJson_(node[i], outSet);
    }
    return;
  }
  if (typeof node === 'object') {
    const keys = Object.keys(node);
    for (let i = 0; i < keys.length; i++) {
      extractPhonesFromAnyJson_(node[keys[i]], outSet);
    }
  }
}

function fetchRechatGroupMemberPhones_(config) {
  const apiKey = String(config.waApiKey || '').trim();
  const groupId = String(config.waGroupId || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      phones: [],
      detail: 'API Key ReChat belum diisi di Pengaturan.'
    };
  }
  if (!groupId) {
    return {
      ok: false,
      phones: [],
      detail: 'ID Grup WA Donatur (format xxxx@g.us) belum diisi di Pengaturan.'
    };
  }

  const baseEndpoint = String(config.waEndpointUrl || DEFAULT_WA_ENDPOINT)
    .trim()
    .replace(/\/messages\/?$/i, '')
    .replace(/\/+$/, '');
  if (!isSafeExternalHttpUrl_(baseEndpoint, { requireHttps: true, blockPrivateHosts: true })) {
    return {
      ok: false,
      phones: [],
      detail: 'Endpoint gateway WA tidak valid (wajib HTTPS publik).'
    };
  }
  const encodedGroup = encodeURIComponent(groupId);
  const candidateUrls = [
    baseEndpoint + '/' + encodeURIComponent(apiKey) + '/groups/' + encodedGroup + '/participants',
    baseEndpoint + '/' + encodeURIComponent(apiKey) + '/groups/' + encodedGroup,
    baseEndpoint + '/groups/' + encodedGroup + '/participants',
    baseEndpoint + '/groups/' + encodedGroup
  ];

  let lastStatus = 0;
  for (let i = 0; i < candidateUrls.length; i++) {
    try {
      const resp = UrlFetchApp.fetch(candidateUrls[i], {
        method: 'get',
        headers: {
          Authorization: 'Bearer ' + apiKey,
          Accept: 'application/json'
        },
        muteHttpExceptions: true
      });
      const code = resp.getResponseCode();
      lastStatus = code;
      if (code >= 200 && code < 300) {
        const text = resp.getContentText() || '';
        const phoneSet = {};
        try {
          const parsed = JSON.parse(text);
          extractPhonesFromAnyJson_(parsed, phoneSet);
        } catch (parseErr) {
          extractPhonesFromAnyJson_(text, phoneSet);
        }
        const phones = Object.keys(phoneSet);
        if (phones.length > 0) {
          return {
            ok: true,
            phones: phones,
            detail: 'Berhasil menarik ' + phones.length + ' nomor anggota grup dari ReChat API.'
          };
        }
      }
    } catch (fetchErr) {
      Logger.log('Cek endpoint grup ReChat (' + candidateUrls[i] + '): ' + fetchErr);
    }
  }

  return {
    ok: false,
    phones: [],
    detail:
      'API ReChat belum menyediakan endpoint tarik daftar anggota grup secara langsung (HTTP ' +
      (lastStatus || '-') +
      '). Gunakan menu "Scrab Nomor" di ReChat lalu tempel/unggah ke kolom Cocokkan Scrab Nomor di sebelah, atau aktifkan Webhook Real-Time.'
  };
}

function handleSyncGroupMembers_(payload, verifiedAdmin) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.DONATUR);
  if (!sheet || sheet.getLastRow() <= 1) {
    return { status: 'error', message: 'Belum ada data donatur terdaftar.' };
  }
  ensureSheetWithHeaders_(ss, SHEET_NAMES.DONATUR, HEADERS.Master_Donatur, {
    textHeaders: ['Minat_Grup_WA', 'Status_Grup_WA']
  });

  const config = loadConfigObject_(ss);
  const markOthersNotJoined = Boolean(payload.markOthersNotJoined);
  const inputPhones = Array.isArray(payload.memberPhones) ? payload.memberPhones : [];
  const requestedSessionId = String(payload.sessionId || '').trim();

  let source = config.waProvider === 'wagate' ? 'wagate_api' : 'rechat_api';
  const memberSet = {};

  if (inputPhones.length > 0) {
    source = 'scrab_import';
    for (let i = 0; i < inputPhones.length; i++) {
      const norm = safeNormalizeOrKeep_(inputPhones[i]);
      if (norm && /^628\d{7,13}$/.test(norm)) {
        memberSet[norm] = true;
      }
    }
    if (Object.keys(memberSet).length === 0) {
      return {
        status: 'error',
        message: 'Tidak ada nomor WhatsApp Indonesia (628.../08...) yang valid ditemukan pada daftar yang dikirim.'
      };
    }
  } else if (config.waProvider === 'wagate') {
    if (requestedSessionId && !isValidWAGateSessionId_(requestedSessionId)) {
      return { status: 'error', message: 'ID Perangkat WA tidak valid.' };
    }
    if (verifiedAdmin && !isSessionAllowedForAdmin_(verifiedAdmin, requestedSessionId)) {
      return { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak diizinkan menggunakan perangkat WA ini.' };
    }
    const effSession = resolveEffectiveSessionForAdmin_(requestedSessionId, verifiedAdmin, config);
    const wgRes = fetchWAGateGroupMemberPhones_(config, effSession);
    if (!wgRes.ok) {
      return {
        status: 'error',
        message: wgRes.detail
      };
    }
    wgRes.phones.forEach(function (p) {
      memberSet[p] = true;
    });
  } else {
    const apiRes = fetchRechatGroupMemberPhones_(config);
    if (!apiRes.ok) {
      return {
        status: 'error',
        message: apiRes.detail
      };
    }
    apiRes.phones.forEach(function (p) {
      memberSet[p] = true;
    });
  }

  const totalExtracted = Object.keys(memberSet).length;
  const indexMap = getHeaderIndexMap_(sheet);
  const idCol = indexMap.ID_Donatur || 1;
  const waCol = indexMap.No_WA;
  const statusGrupCol = indexMap.Status_Grup_WA;
  if (!waCol || !statusGrupCol) {
    return { status: 'error', message: 'Kolom No_WA atau Status_Grup_WA tidak ditemukan di Master_Donatur.' };
  }

  const lastRow = sheet.getLastRow();
  const values = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  const updatedColValues = [];
  const updatedJoinedIds = [];
  const updatedNotJoinedIds = [];
  const invalidatedPhones = [];
  let matchedDonors = 0;
  let alreadyJoined = 0;
  let hasAnyChange = false;

  for (let i = 0; i < values.length; i++) {
    const idDonatur = String(values[i][idCol - 1] || '').trim();
    const donorWa = safeNormalizeOrKeep_(values[i][waCol - 1]);
    const currentStatus = normalizeStatusGrup_(values[i][statusGrupCol - 1]);
    let nextStatus = currentStatus;

    if (donorWa && memberSet[donorWa]) {
      matchedDonors++;
      if (currentStatus === 'Sudah Bergabung') {
        alreadyJoined++;
      } else {
        nextStatus = 'Sudah Bergabung';
        updatedJoinedIds.push(idDonatur);
        invalidatedPhones.push(donorWa);
        hasAnyChange = true;
      }
    } else if (markOthersNotJoined && currentStatus === 'Sudah Bergabung') {
      nextStatus = 'Belum Bergabung';
      updatedNotJoinedIds.push(idDonatur);
      if (donorWa) invalidatedPhones.push(donorWa);
      hasAnyChange = true;
    }

    updatedColValues.push([nextStatus]);
  }

  if (hasAnyChange && updatedColValues.length > 0) {
    sheet
      .getRange(2, statusGrupCol, updatedColValues.length, 1)
      .setNumberFormat('@')
      .setValues(updatedColValues);
    SpreadsheetApp.flush();
    invalidateDonorLookupCacheList_(invalidatedPhones);
  }

  const sourceLabel =
    source === 'scrab_import' ? 'Scrab Nomor' : source === 'wagate_api' ? 'WAGate API' : 'ReChat API';
  const summaryMsg =
    'Deteksi selesai (' +
    sourceLabel +
    '): ' +
    matchedDonors +
    ' donatur cocok di grup, ' +
    updatedJoinedIds.length +
    ' baru ditandai Sudah Bergabung' +
    (updatedNotJoinedIds.length > 0 ? ', ' + updatedNotJoinedIds.length + ' diperbarui Belum Bergabung' : '') +
    '.';

  return {
    status: 'success',
    message: summaryMsg,
    data: {
      source: source,
      totalExtracted: totalExtracted,
      matchedDonors: matchedDonors,
      newlyJoined: updatedJoinedIds.length,
      newlyNotJoined: updatedNotJoinedIds.length,
      alreadyJoined: alreadyJoined,
      updatedJoinedIds: updatedJoinedIds,
      updatedNotJoinedIds: updatedNotJoinedIds
    }
  };
}

function handleRechatWebhook_(payload, e) {
  let lock = null;
  try {
    // 1. Rate limit webhook masuk (cegah flooding)
    const rlHook = checkRateLimit_('WEBHOOK', 'rechat', 120, 60);
    if (!rlHook.allowed) {
      return {
        status: 'error',
        code: 'RATE_LIMITED',
        message: 'Terlalu banyak permintaan webhook.'
      };
    }

    // 2. Verifikasi token rahasia webhook bila WEBHOOK_SECRET sudah diatur di Script Properties
    const expectedSecret = getScriptSecret_(SECRET_PROP_WEBHOOK_SECRET);
    if (expectedSecret) {
      const qParams = (e && e.parameter) ? e.parameter : {};
      const providedSecret = String(
        qParams.webhookToken ||
        qParams.token ||
        (payload && payload.webhookSecret) ||
        (payload && payload.token) ||
        ''
      ).trim();
      if (!providedSecret || !constantTimeEqual_(providedSecret, expectedSecret)) {
        return {
          status: 'error',
          code: 'UNAUTHORIZED_WEBHOOK',
          message: 'Autentikasi webhook tidak valid.'
        };
      }
    }

    const eventName = String(payload.event || '').trim().toLowerCase();
    const data = payload.data || {};
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const config = loadConfigObject_(ss);
    const targetGroupId = String(config.waGroupId || '').trim().toLowerCase();

    // Hanya proses jika ID Grup WA Donatur sudah dikonfigurasi agar grup lain tidak salah tandai
    if (!targetGroupId) {
      return {
        status: 'success',
        message: 'Webhook diterima, namun ID Grup WA Donatur belum diatur.'
      };
    }

    const chatId = String(data.chat || data.group_id || data.group || '').trim().toLowerCase();
    const isGroupEvent =
      data.is_group === true ||
      chatId.indexOf('@g.us') !== -1 ||
      eventName.indexOf('group') !== -1;

    if (!isGroupEvent || !constantTimeEqual_(chatId, targetGroupId)) {
      return {
        status: 'success',
        message: 'Webhook diterima (bukan aktivitas pada Grup WA Donatur target).'
      };
    }

    // Kumpulkan nomor peserta/pengirim dari payload webhook
    const candidateSet = {};
    const directCandidates = [
      data.from,
      data.sender,
      data.participant,
      data.author,
      data.phone
    ];
    for (let i = 0; i < directCandidates.length; i++) {
      const norm = safeNormalizeOrKeep_(directCandidates[i]);
      if (norm && /^628\d{7,13}$/.test(norm)) {
        candidateSet[norm] = true;
      }
    }
    if (Array.isArray(data.participants)) {
      extractPhonesFromAnyJson_(data.participants, candidateSet);
    }

    const phones = Object.keys(candidateSet).sort();
    if (phones.length === 0) {
      return {
        status: 'success',
        message: 'Webhook grup diterima (tidak ada nomor peserta yang terdeteksi).'
      };
    }

    // 3. Idempotency / anti-replay: hindari pemrosesan ganda event webhook identik dalam 10 menit
    const eventNonce = String(data.id || data.message_id || data.timestamp || payload.timestamp || '').trim();
    const replayFingerprint = sha256Hex_(eventName + '|' + chatId + '|' + eventNonce + '|' + phones.join(',')).substring(0, 32);
    const replayCacheKey = 'WH_EVT_' + replayFingerprint;
    const cache = CacheService.getScriptCache();
    if (eventNonce && cache.get(replayCacheKey)) {
      return {
        status: 'success',
        message: 'Webhook duplikat diabaikan.'
      };
    }

    lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) {
      return {
        status: 'error',
        message: 'Server sedang sibuk memproses pembaruan lain.'
      };
    }

    const sheet = ss.getSheetByName(SHEET_NAMES.DONATUR);
    if (!sheet || sheet.getLastRow() <= 1) {
      return { status: 'success', message: 'Webhook grup diterima (belum ada data donatur).' };
    }

    const indexMap = getHeaderIndexMap_(sheet);
    const waCol = indexMap.No_WA;
    const statusGrupCol = indexMap.Status_Grup_WA;
    if (!waCol || !statusGrupCol) {
      return { status: 'success', message: 'Webhook grup diterima.' };
    }

    const isLeaveEvent =
      eventName.indexOf('leave') !== -1 ||
      eventName.indexOf('remove') !== -1 ||
      String(data.action || '').toLowerCase() === 'remove' ||
      String(data.action || '').toLowerCase() === 'leave';
    const nextStatus = isLeaveEvent ? 'Belum Bergabung' : 'Sudah Bergabung';

    const colRange = sheet.getRange(2, waCol, sheet.getLastRow() - 1, 1);
    let updatedCount = 0;

    for (let i = 0; i < phones.length; i++) {
      const phone = phones[i];
      const hit = colRange.createTextFinder(phone).matchEntireCell(true).findNext();
      if (hit) {
        const rowNum = hit.getRow();
        const currVal = normalizeStatusGrup_(sheet.getRange(rowNum, statusGrupCol).getValue());
        if (currVal !== nextStatus) {
          sheet.getRange(rowNum, statusGrupCol).setNumberFormat('@').setValue(nextStatus);
          invalidateDonorLookupCache_(phone);
          updatedCount++;
        }
      }
    }

    if (updatedCount > 0) {
      SpreadsheetApp.flush();
    }
    if (eventNonce) {
      cache.put(replayCacheKey, '1', 600);
    }

    return {
      status: 'success',
      message: 'Webhook grup WA diproses (' + updatedCount + ' donatur diperbarui menjadi ' + nextStatus + ').'
    };
  } catch (err) {
    return {
      status: 'error',
      message: safeClientErrorMessage_(err, 'Gagal memproses webhook masuk.')
    };
  } finally {
    if (lock) {
      try {
        lock.releaseLock();
      } catch (releaseErr) {
        Logger.log('Gagal melepas lock webhook: ' + releaseErr);
      }
    }
  }
}

// (Sheet Data_Panitia telah dihapus dan digantikan oleh Akses_Admin)



// ==================== KELOLA AKSES ADMIN & SUPER ADMIN ====================
function handleSaveAdminAkses_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAMES.AKSES_ADMIN);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(SHEET_NAMES.AKSES_ADMIN);
  } else {
    ensureSheetWithHeaders_(ss, SHEET_NAMES.AKSES_ADMIN, HEADERS.Akses_Admin, {
      textHeaders: ['No_WA', 'Role', 'Status', 'Menu_Akses', 'Perangkat_WA']
    });
  }

  const rawWa = String(payload.noWa || '').trim();
  const rawOriginalNoWa = String(payload.originalNoWa || '').trim();
  const origWaCheck = validateAndNormalizeWA_(rawOriginalNoWa);
  const originalNoWa = origWaCheck.valid ? origWaCheck.normalized : rawOriginalNoWa;
  const nama = sanitizeTextInput_(payload.nama, 100, false);
  const role = normalizeAdminRole_(payload.role);
  const status = normalizeStatusAktif_(payload.status || 'Aktif');
  const catatan = sanitizeTextInput_(payload.catatan, 240, false);
  const allowedMenusClean =
    role === 'Super Admin'
      ? []
      : parseAdminMenuList_(payload.allowedMenus);
  const allowedSessionsClean =
    role === 'Super Admin'
      ? []
      : parseCsvOrJsonStringList_(payload.allowedWaSessions, null).filter(function (s) {
          return isValidWAGateSessionId_(s);
        });
  const menuAksesCell = allowedMenusClean.length > 0 ? allowedMenusClean.join(',') : '';
  const perangkatWaCell = allowedSessionsClean.length > 0 ? allowedSessionsClean.join(',') : '';

  if (!rawWa || !nama) {
    return { status: 'error', message: 'Nomor HP / kode akses dan nama admin wajib diisi.' };
  }
  if (!isHashedSecret_(rawWa) && hasAuthInjectionPattern_(rawWa)) {
    return { status: 'error', message: 'Nomor HP / kode akses mengandung karakter yang tidak diizinkan.' };
  }

  const waCheck = validateAndNormalizeWA_(rawWa);
  if (role !== 'Super Admin' && !waCheck.valid) {
    return { status: 'error', message: waCheck.error };
  }
  const savedIdentifier = waCheck.valid ? waCheck.normalized : rawWa;

  const indexMap = getHeaderIndexMap_(sheet);
  const waCol = indexMap.No_WA || 1;
  const namaCol = indexMap.Nama || 2;
  const roleCol = indexMap.Role || 3;
  const statusCol = indexMap.Status || 4;
  const catatanCol = indexMap.Catatan || 5;
  const menuAksesCol = indexMap.Menu_Akses;
  const perangkatWaCol = indexMap.Perangkat_WA;

  const currentList = readAdminAksesList_(ss);
  const values = sheet.getDataRange().getValues();
  const targetLookupId = originalNoWa || savedIdentifier;

  let existingRow = -1;
  let existingItem = null;
  for (let r = 1; r < values.length; r++) {
    const rowRole = normalizeAdminRole_(values[r][roleCol - 1]);
    const rowId = normalizeAdminIdentifier_(values[r][waCol - 1], rowRole);
    if (rowId === targetLookupId || String(values[r][waCol - 1] || '').trim() === rawOriginalNoWa) {
      existingRow = r + 1;
      existingItem = currentList.find(function (x) { return x.noWa === rowId; }) || null;
      break;
    }
  }

  // Cegah duplikasi jika mengubah nomor WA / kode akses ke nilai lain yang sudah ada
  if (originalNoWa && originalNoWa !== savedIdentifier) {
    const clash = currentList.some(function (x) { return x.noWa === savedIdentifier; });
    if (clash) {
      return { status: 'error', message: 'Kode / nomor ' + savedIdentifier + ' sudah terdaftar di daftar akses admin.' };
    }
  }

  // Lindungi agar selalu ada minimal 1 Super Admin yang aktif
  if (existingItem && existingItem.role === 'Super Admin' && existingItem.status === 'Aktif') {
    const stillSuperActive = role === 'Super Admin' && status === 'Aktif';
    if (!stillSuperActive) {
      const otherActiveSuper = currentList.filter(function (x) {
        return x.noWa !== existingItem.noWa && x.role === 'Super Admin' && x.status === 'Aktif';
      });
      if (otherActiveSuper.length === 0) {
        return {
          status: 'error',
          message: 'Tidak dapat menurunkan atau menonaktifkan satu-satunya Super Admin yang aktif.'
        };
      }
    }
  }

  if (existingRow > 0) {
    sheet.getRange(existingRow, waCol).setNumberFormat('@').setValue(sanitizeSheetCellValue_(savedIdentifier));
    sheet.getRange(existingRow, namaCol).setValue(sanitizeSheetCellValue_(nama));
    sheet.getRange(existingRow, roleCol).setNumberFormat('@').setValue(role);
    sheet.getRange(existingRow, statusCol).setNumberFormat('@').setValue(status);
    sheet.getRange(existingRow, catatanCol).setValue(sanitizeSheetCellValue_(catatan));
    if (menuAksesCol) {
      sheet.getRange(existingRow, menuAksesCol).setNumberFormat('@').setValue(menuAksesCell);
    }
    if (perangkatWaCol) {
      sheet.getRange(existingRow, perangkatWaCol).setNumberFormat('@').setValue(perangkatWaCell);
    }
  } else {
    appendRowByHeaderMap_(sheet, {
      No_WA: savedIdentifier,
      Nama: nama,
      Role: role,
      Status: status,
      Catatan: catatan,
      Menu_Akses: menuAksesCell,
      Perangkat_WA: perangkatWaCell
    }, ['No_WA', 'Role', 'Status', 'Menu_Akses', 'Perangkat_WA'], []);
  }
  SpreadsheetApp.flush();

  // Jika Super Admin mengubah kode akses miliknya sendiri, sinkronkan sesi aktif agar tidak terputus
  try {
    const cleanToken = String(payload.adminToken || '').trim();
    if (cleanToken && existingItem && existingItem.noWa !== savedIdentifier) {
      const cache = CacheService.getScriptCache();
      const cached = cache.get('ADM_SESS_' + cleanToken);
      if (cached) {
        const sessObj = JSON.parse(cached);
        if (sessObj && sessObj.noWa === existingItem.noWa) {
          sessObj.noWa = savedIdentifier;
          sessObj.nama = nama;
          sessObj.role = role;
          cache.put('ADM_SESS_' + cleanToken, JSON.stringify(sessObj), ADMIN_SESSION_TTL_SEC);
        }
      }
    }
  } catch (sessErr) {
    Logger.log('Info sync admin session: ' + sessErr);
  }

  return {
    status: 'success',
    message: 'Akses ' + role + ' untuk ' + nama + ' (' + savedIdentifier + ') berhasil disimpan.',
    data: {
      adminAkses: readAdminAksesList_(ss),
      updatedIdentifier: savedIdentifier
    }
  };
}

function handleDeleteAdminAkses_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAMES.AKSES_ADMIN);
  if (!sheet) {
    return { status: 'error', message: 'Sheet Akses_Admin tidak ditemukan.' };
  }

  const rawTarget = String(payload.noWa || '').trim();
  const targetWaCheck = validateAndNormalizeWA_(rawTarget);
  const targetId = targetWaCheck.valid ? targetWaCheck.normalized : rawTarget;
  if (!targetId) {
    return { status: 'error', message: 'Nomor HP / kode akses admin yang akan dihapus wajib diisi.' };
  }

  const currentList = readAdminAksesList_(ss);
  const targetItem = currentList.find(function (x) {
    return x.noWa === targetId || x.noWa === rawTarget;
  });
  if (!targetItem) {
    return { status: 'error', message: 'Akses ' + targetId + ' tidak ditemukan di Akses_Admin.' };
  }

  if (targetItem.role === 'Super Admin' && targetItem.status === 'Aktif') {
    const otherActiveSuper = currentList.filter(function (x) {
      return x.noWa !== targetItem.noWa && x.role === 'Super Admin' && x.status === 'Aktif';
    });
    if (otherActiveSuper.length === 0) {
      return {
        status: 'error',
        message: 'Tidak dapat menghapus satu-satunya Super Admin yang aktif.'
      };
    }
  }

  const indexMap = getHeaderIndexMap_(sheet);
  const waCol = indexMap.No_WA || 1;
  const roleCol = indexMap.Role || 3;
  const values = sheet.getDataRange().getValues();
  for (let r = 1; r < values.length; r++) {
    const rowRole = normalizeAdminRole_(values[r][roleCol - 1]);
    const rowId = normalizeAdminIdentifier_(values[r][waCol - 1], rowRole);
    if (rowId === targetItem.noWa || String(values[r][waCol - 1] || '').trim() === rawTarget) {
      sheet.deleteRow(r + 1);
      SpreadsheetApp.flush();
      return {
        status: 'success',
        message: 'Akses admin untuk ' + targetItem.noWa + ' berhasil dihapus.',
        data: {
          adminAkses: readAdminAksesList_(ss)
        }
      };
    }
  }

  return { status: 'error', message: 'Akses ' + targetId + ' tidak ditemukan.' };
}

// ==================== UPLOAD GOOGLE DRIVE (BUKTI & ASET LEMBAGA) ====================
function extractDriveFolderId_(rawValue) {
  const str = String(rawValue || '').trim();
  if (!str) return '';
  const folderMatch = str.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch && folderMatch[1]) return folderMatch[1];
  const idMatch = str.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idMatch && idMatch[1]) return idMatch[1];
  return str.split('?')[0].trim();
}

function getDriveTargetFolder_() {
  const folderId = extractDriveFolderId_(DRIVE_FOLDER_ID);
  if (!folderId || folderId === 'GANTI_DENGAN_ID_FOLDER_GOOGLE_DRIVE_ANDA') {
    throw new Error('ID folder penyimpanan belum diisi di konfigurasi server.');
  }
  try {
    const folder = DriveApp.getFolderById(folderId);
    folder.getName();
    return folder;
  } catch (err) {
    const detail = err && err.message ? String(err.message) : '';
    if (/permission|izin|auth|scope|access/i.test(detail)) {
      throw new Error(
        'Izin akses Google Drive belum aktif atau akun deployment bukan Editor folder (' +
          folderId +
          '). Jalankan setupDatabase() di Apps Script dan pastikan deployment disetel Execute as: Me. Detail: ' +
          detail
      );
    }
    throw new Error(
      'Folder penyimpanan (' +
        folderId +
        ') tidak ditemukan atau akun Google Anda belum diberi akses Editor ke folder tersebut. Detail: ' +
        (detail || 'Akses ditolak')
    );
  }
}

function uploadAssetToDrive_(params) {
  let base64Data = String(params.fileBase64 || '').trim();
  let mimeType = String(params.fileMimeType || 'image/png').trim().toLowerCase();
  const dataUriMatch = base64Data.match(/^data:([^;]+);base64,(.*)$/);
  if (dataUriMatch) {
    mimeType = String(dataUriMatch[1] || '').trim().toLowerCase();
    base64Data = dataUriMatch[2];
  }

  const allowedMimes = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp'
  };
  if (!allowedMimes[mimeType]) {
    throw new Error('SAFE_ERR:Format gambar aset tidak didukung. Gunakan PNG, JPG, atau WEBP.');
  }

  const bytes = Utilities.base64Decode(base64Data);
  if (!bytes || bytes.length === 0) {
    throw new Error('SAFE_ERR:File gambar aset tidak berisi data.');
  }
  if (bytes.length > MAX_UPLOAD_IMAGE_BYTES) {
    throw new Error('SAFE_ERR:Ukuran gambar aset melebihi batas maksimal 4 MB.');
  }
  if (!verifyFileMagicBytes_(bytes, mimeType)) {
    throw new Error('SAFE_ERR:Isi file tidak sesuai dengan format gambar yang diizinkan.');
  }

  const rootFolder = getDriveTargetFolder_();
  let assetFolder = rootFolder;
  const subIter = rootFolder.getFoldersByName('Aset_Lembaga');
  if (subIter.hasNext()) {
    assetFolder = subIter.next();
  } else {
    try {
      assetFolder = rootFolder.createFolder('Aset_Lembaga');
    } catch (e) {
      assetFolder = rootFolder;
    }
  }

  const ext = allowedMimes[mimeType];
  const ts = Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMMdd_HHmmss');
  const safePrefix = sanitizeFileToken_(params.prefix || 'ASET').slice(0, 16) || 'ASET';
  const finalFileName = safePrefix + '_' + ts + '.' + ext;

  const blob = Utilities.newBlob(bytes, mimeType, finalFileName);
  const file = assetFolder.createFile(blob);

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    Logger.log('Peringatan izin sharing Drive aset: ' + shareErr);
  }

  const fileId = file.getId();
  return {
    fileId: fileId,
    url: file.getUrl(),
    directImageUrl: 'https://lh3.googleusercontent.com/d/' + fileId,
    savedFileName: finalFileName
  };
}

function handleUploadBroadcastFlyer_(payload) {
  let base64Data = String(payload.fileBase64 || '').trim();
  let mimeType = String(payload.fileMimeType || 'image/jpeg').trim().toLowerCase();
  const dataUriMatch = base64Data.match(/^data:([^;]+);base64,(.*)$/);
  if (dataUriMatch) {
    mimeType = String(dataUriMatch[1] || '').trim().toLowerCase();
    base64Data = dataUriMatch[2];
  }

  if (!base64Data) {
    return { status: 'error', message: 'Data file flyer masih kosong.' };
  }

  const allowedMimes = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp'
  };
  if (!allowedMimes[mimeType]) {
    return { status: 'error', message: 'Format flyer tidak didukung. Gunakan gambar PNG, JPG, atau WEBP.' };
  }

  const bytes = Utilities.base64Decode(base64Data);
  if (!bytes || bytes.length === 0) {
    return { status: 'error', message: 'File flyer tidak berisi data gambar.' };
  }
  if (bytes.length > MAX_UPLOAD_IMAGE_BYTES) {
    return { status: 'error', message: 'Ukuran flyer melebihi batas maksimal 4 MB.' };
  }
  if (!verifyFileMagicBytes_(bytes, mimeType)) {
    return { status: 'error', message: 'Isi file flyer tidak valid atau tidak sesuai format gambar.' };
  }

  const rootFolder = getDriveTargetFolder_();
  let flyerFolder = rootFolder;
  const subIter = rootFolder.getFoldersByName('Flyer_Broadcast');
  if (subIter.hasNext()) {
    flyerFolder = subIter.next();
  } else {
    try {
      flyerFolder = rootFolder.createFolder('Flyer_Broadcast');
    } catch (e) {
      flyerFolder = rootFolder;
    }
  }

  const ext = allowedMimes[mimeType];
  const ts = Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMMdd_HHmmss');
  const rawBaseName = String(payload.fileName || 'flyer').replace(/\.[^/.]+$/, '');
  const cleanName = sanitizeFileToken_(rawBaseName).slice(0, 40) || 'flyer';
  const finalFileName = 'FLYER_' + ts + '_' + cleanName + '.' + ext;

  const blob = Utilities.newBlob(bytes, mimeType, finalFileName);
  const file = flyerFolder.createFile(blob);

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    Logger.log('Peringatan izin sharing flyer broadcast: ' + shareErr);
  }

  const fileId = file.getId();
  return {
    status: 'success',
    message: 'Flyer broadcast berhasil diunggah ke Google Drive.',
    data: {
      fileId: fileId,
      url: file.getUrl(),
      directImageUrl: 'https://lh3.googleusercontent.com/d/' + fileId + '=s1200',
      savedFileName: finalFileName
    }
  };
}

function handleSaveInviteTemplates_(payload, adminUser) {
  const rawList = Array.isArray(payload.waInviteTemplates) ? payload.waInviteTemplates : [];
  const clean = rawList
    .map(function (t) { return sanitizeTextInput_(t, 4000, true); })
    .filter(Boolean)
    .slice(0, 20);

  if (clean.length === 0) {
    return { status: 'error', message: 'Minimal harus ada 1 variasi template ajakan donatur baru.' };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  }

  upsertSettingKey_(sheet, 'waInviteTemplates', JSON.stringify(clean));
  SpreadsheetApp.flush();
  invalidatePublicConfigCache_();

  return {
    status: 'success',
    message: clean.length + ' variasi template ajakan donatur baru berhasil disimpan.',
    data: {
      config: sanitizeConfigForRole_(loadConfigObject_(ss), adminUser)
    }
  };
}

const TEMP_WA_GRAPHIC_PROP_KEY = 'DAIKITA_TEMP_WA_GRAPHICS';
const TEMP_WA_GRAPHIC_TTL_MS = 2 * 60 * 1000; // 2 menit: cukup untuk gateway WA mengambil gambar lalu otomatis dihapus

function createTempReportGraphicForWa_(params) {
  let base64Data = String(params.fileBase64 || '').trim();
  let mimeType = String(params.fileMimeType || 'image/png').trim().toLowerCase();
  const dataUriMatch = base64Data.match(/^data:([^;]+);base64,(.*)$/);
  if (dataUriMatch) {
    mimeType = String(dataUriMatch[1] || '').trim().toLowerCase();
    base64Data = dataUriMatch[2];
  }

  const allowedMimes = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp'
  };
  if (!allowedMimes[mimeType]) {
    throw new Error('SAFE_ERR:Format gambar grafik tidak didukung. Hanya PNG, JPG, atau WEBP yang diperbolehkan.');
  }

  const bytes = Utilities.base64Decode(base64Data);
  if (!bytes || bytes.length === 0) {
    throw new Error('SAFE_ERR:Data gambar grafik kosong.');
  }
  if (bytes.length > MAX_UPLOAD_IMAGE_BYTES) {
    throw new Error('SAFE_ERR:Ukuran gambar grafik melebihi batas maksimal 4 MB.');
  }
  if (!verifyFileMagicBytes_(bytes, mimeType)) {
    throw new Error('SAFE_ERR:Isi file grafik tidak sesuai dengan format gambar yang diizinkan.');
  }

  const ext = allowedMimes[mimeType];
  const ts = Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMMdd_HHmmss');
  const rand = String(Math.floor(100 + Math.random() * 900));
  const finalFileName = '_TEMP_WA_GRAFIK_' + ts + '_' + rand + '.' + ext;

  const rootFolder = getDriveTargetFolder_();
  const blob = Utilities.newBlob(bytes, mimeType, finalFileName);
  const file = rootFolder.createFile(blob);

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    Logger.log('Peringatan izin sharing file sementara grafik WA: ' + shareErr);
  }

  const fileId = file.getId();
  const customTtl = Number(params.ttlMs);
  const ttlMs = isFinite(customTtl) && customTtl >= TEMP_WA_GRAPHIC_TTL_MS ? customTtl : TEMP_WA_GRAPHIC_TTL_MS;
  registerTempGraphicForCleanup_(fileId, Date.now() + ttlMs);

  return {
    fileId: fileId,
    directImageUrl: 'https://lh3.googleusercontent.com/d/' + fileId + '=s1200'
  };
}

function registerTempGraphicForCleanup_(fileId, expiresAtMs) {
  if (!fileId) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const raw = props.getProperty(TEMP_WA_GRAPHIC_PROP_KEY) || '[]';
    let list = [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch (e) {
      list = [];
    }
    list.push({ id: String(fileId), exp: Number(expiresAtMs) || (Date.now() + TEMP_WA_GRAPHIC_TTL_MS) });
    if (list.length > 50) {
      list = list.slice(list.length - 50);
    }
    props.setProperty(TEMP_WA_GRAPHIC_PROP_KEY, JSON.stringify(list));
  } catch (err) {
    Logger.log('Peringatan catat temp graphic untuk cleanup: ' + err);
  }
}

function trashTempGraphicFileNow_(fileId) {
  if (!fileId) return;
  try {
    const file = DriveApp.getFileById(String(fileId));
    try {
      file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    } catch (e) {
      // ignore
    }
    file.setTrashed(true);
  } catch (err) {
    Logger.log('Info hapus file grafik sementara (' + fileId + '): ' + err);
  }

  try {
    const props = PropertiesService.getScriptProperties();
    const raw = props.getProperty(TEMP_WA_GRAPHIC_PROP_KEY) || '[]';
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const filtered = parsed.filter(function (item) {
        return item && String(item.id || '') !== String(fileId);
      });
      props.setProperty(TEMP_WA_GRAPHIC_PROP_KEY, JSON.stringify(filtered));
    }
  } catch (e) {
    // ignore
  }
}

function cleanupExpiredTempGraphics_() {
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty(TEMP_WA_GRAPHIC_PROP_KEY) || '';
  if (!raw) return 0;

  let list = [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) list = parsed;
  } catch (e) {
    props.deleteProperty(TEMP_WA_GRAPHIC_PROP_KEY);
    return 0;
  }

  if (list.length === 0) return 0;

  const nowMs = Date.now();
  const remaining = [];
  let cleaned = 0;

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || !item.id) continue;
    if (nowMs >= Number(item.exp || 0)) {
      try {
        const file = DriveApp.getFileById(String(item.id));
        try {
          file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
        } catch (shareErr) {
          // ignore
        }
        file.setTrashed(true);
      } catch (e) {
        // File sudah dihapus sebelumnya atau tidak ditemukan
      }
      cleaned++;
    } else {
      remaining.push(item);
    }
  }

  if (remaining.length === 0) {
    props.deleteProperty(TEMP_WA_GRAPHIC_PROP_KEY);
  } else {
    props.setProperty(TEMP_WA_GRAPHIC_PROP_KEY, JSON.stringify(remaining));
  }
  return cleaned;
}

function uploadBuktiToDrive_(params) {
  let base64Data = String(params.fileBase64 || '').trim();
  let mimeType = String(params.fileMimeType || 'image/jpeg').trim().toLowerCase();
  const dataUriMatch = base64Data.match(/^data:([^;]+);base64,(.*)$/);
  if (dataUriMatch) {
    mimeType = String(dataUriMatch[1] || '').trim().toLowerCase();
    base64Data = dataUriMatch[2];
  }

  const allowedProofMimes = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/webp': 'webp',
    'application/pdf': 'pdf'
  };
  if (!allowedProofMimes[mimeType]) {
    throw new Error('SAFE_ERR:Format file bukti transfer tidak didukung. Gunakan PNG, JPG, WEBP, atau PDF.');
  }

  const bytes = Utilities.base64Decode(base64Data);
  if (!bytes || bytes.length === 0) {
    throw new Error('SAFE_ERR:File bukti transfer tidak berisi data.');
  }
  if (bytes.length > MAX_UPLOAD_PROOF_BYTES) {
    throw new Error('SAFE_ERR:Ukuran file bukti transfer melebihi batas maksimal 5 MB.');
  }
  if (!verifyFileMagicBytes_(bytes, mimeType)) {
    throw new Error('SAFE_ERR:Isi file bukti transfer tidak valid atau tidak sesuai dengan tipe file yang dipilih.');
  }

  const folder = getDriveTargetFolder_();
  const ext = allowedProofMimes[mimeType];
  const datePart = formatIsoDateCell_(params.tanggalTransfer) || Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  const bulanArr = Array.isArray(params.bulanList) && params.bulanList.length > 0 ? params.bulanList : [];
  const rawBulanToken = bulanArr.length > 1
    ? bulanArr[0] + '-sd-' + bulanArr[bulanArr.length - 1]
    : (bulanArr[0] || params.bulanTagihan || Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM'));
  const bulanPart = sanitizeFileToken_(rawBulanToken);
  const namaBersih = sanitizeDonorName_(params.namaDonatur || 'Donatur');
  const nominalPart = String(Math.round(parseNumber_(params.nominalTransfer)));

  const finalFileName = datePart + '_' + bulanPart + '_' + namaBersih + '_' + nominalPart + '.' + ext;

  const blob = Utilities.newBlob(bytes, mimeType, finalFileName);
  const file = folder.createFile(blob);

  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    Logger.log('Peringatan izin sharing Drive: ' + shareErr);
  }

  return {
    fileId: file.getId(),
    url: file.getUrl(),
    savedFileName: finalFileName
  };
}

// ==================== FUNGSI UTILITAS & VALIDASI ====================
function appendRowByHeaderMap_(sheet, valuesByHeader, textHeaders, currencyHeaders) {
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const row = [];
  for (let c = 0; c < headers.length; c++) {
    const hName = String(headers[c] || '').trim();
    if (hName && Object.prototype.hasOwnProperty.call(valuesByHeader, hName)) {
      row.push(sanitizeSheetCellValue_(valuesByHeader[hName]));
    } else {
      row.push('');
    }
  }

  const targetRow = sheet.getLastRow() + 1;
  const textSet = {};
  (textHeaders || []).forEach(function (h) { textSet[h] = true; });
  const currSet = {};
  (currencyHeaders || []).forEach(function (h) { currSet[h] = true; });

  for (let c = 0; c < headers.length; c++) {
    const hName = String(headers[c] || '').trim();
    if (textSet[hName]) {
      sheet.getRange(targetRow, c + 1).setNumberFormat('@');
    } else if (currSet[hName]) {
      sheet.getRange(targetRow, c + 1).setNumberFormat('#,##0');
    }
  }
  sheet.getRange(targetRow, 1, 1, row.length).setValues([row]);
}

function normalizeRole_(rawRole) {
  const clean = String(rawRole || '').trim().toLowerCase();
  if (clean === 'super admin' || clean === 'superadmin') return 'Super Admin';
  if (clean === 'publik' || clean === 'public') return 'Publik';
  return 'Admin';
}

function normalizeJenisKelamin_(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'laki-laki' || clean === 'l' || clean === 'pria' || clean === 'ikhwan') return 'Laki-laki';
  if (clean === 'perempuan' || clean === 'p' || clean === 'wanita' || clean === 'akhwat') return 'Perempuan';
  return '';
}

function normalizeMinatGrup_(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'tidak' || clean === 'no' || clean === 'false' || clean === '0') return 'Tidak';
  return 'Ya';
}

function normalizeStatusGrup_(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'sudah bergabung' || clean === 'sudah' || clean === 'joined' || clean === 'ya' || clean === 'true') {
    return 'Sudah Bergabung';
  }
  return 'Belum Bergabung';
}

function normalizeStatusAktif_(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'non aktif' || clean === 'non-aktif' || clean === 'nonaktif' || clean === 'tidak aktif' || clean === 'cuti' || clean === 'inactive') {
    return 'Non Aktif';
  }
  return 'Aktif';
}

function normalizeJenisDonatur_(raw, idDonatur) {
  const clean = String(raw || '').trim().toLowerCase();
  const cleanId = String(idDonatur || '').trim().toUpperCase();
  if (
    clean === 'umum' ||
    clean === 'insidental' ||
    clean === 'insidentil' ||
    clean === 'donatur insidentil' ||
    clean === 'non-rutin' ||
    cleanId === 'UMUM' ||
    cleanId.indexOf('DU-') === 0
  ) {
    return 'Umum';
  }
  return 'Rutin';
}

function parseRequestBody_(e) {
  if (!e || !e.postData || !e.postData.contents) {
    return {};
  }
  const raw = String(e.postData.contents).trim();
  if (!raw) {
    return {};
  }
  if (raw.length > MAX_REQUEST_BODY_BYTES) {
    throw new Error('SAFE_ERR:Ukuran data permintaan terlalu besar. Perkecil ukuran file lalu coba lagi.');
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error('SAFE_ERR:Format data permintaan tidak valid.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('SAFE_ERR:Format data permintaan tidak valid.');
  }
  return parsed;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function readSheetAsObjects_(sheet) {
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];

  const data = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = data[0].map(function (h) {
    return String(h || '').trim();
  });

  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const obj = {};
    let hasValue = false;
    for (let j = 0; j < headers.length; j++) {
      const key = headers[j];
      if (!key) continue;
      const val = data[i][j];
      if (val !== '' && val !== null && val !== undefined) {
        hasValue = true;
      }
      obj[key] = val;
    }
    if (hasValue) {
      rows.push(obj);
    }
  }
  return rows;
}

function validateAndNormalizeWA_(raw) {
  if (raw === null || raw === undefined) {
    return { valid: false, normalized: '', error: 'Nomor WhatsApp wajib diisi.' };
  }

  const trimmed = String(raw).trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Nomor WhatsApp wajib diisi.' };
  }

  const hasExplicitPlus = trimmed.charAt(0) === '+';
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) {
    return { valid: false, normalized: '', error: 'Nomor WhatsApp hanya boleh berisi angka.' };
  }

  if (digits.indexOf('00') === 0) {
    digits = digits.substring(2);
  }

  if (digits.indexOf('6208') === 0) {
    digits = '628' + digits.substring(4);
  } else if (!hasExplicitPlus && digits.indexOf('08') === 0) {
    digits = '62' + digits.substring(1);
  } else if (!hasExplicitPlus && digits.indexOf('8') === 0) {
    digits = '62' + digits;
  }

  if (digits.indexOf('628') === 0) {
    if (digits.length < 9 || digits.length > 15) {
      return {
        valid: false,
        normalized: '',
        error: 'Nomor WA Indonesia (awalan 628) harus terdiri dari 9 hingga 15 angka termasuk 628.'
      };
    }
    return { valid: true, normalized: digits, error: '' };
  }

  if (digits.indexOf('62') === 0 && digits.indexOf('628') !== 0) {
    return {
      valid: false,
      normalized: '',
      error: 'Nomor WA Indonesia harus berformat 628... (contoh: 08123456789 -> 628123456789).'
    };
  }

  if (digits.indexOf('0') === 0) {
    return {
      valid: false,
      normalized: '',
      error: 'Untuk nomor luar Indonesia, sertakan kode negara di depan (contoh: +60..., +65..., +966...).'
    };
  }

  if (digits.length < 7 || digits.length > 15) {
    return {
      valid: false,
      normalized: '',
      error: 'Nomor WhatsApp internasional harus terdiri dari 7 hingga 15 angka termasuk kode negara.'
    };
  }

  return { valid: true, normalized: digits, error: '' };
}

function safeNormalizeOrKeep_(raw) {
  if (raw === null || raw === undefined) return '';
  const str = String(raw).trim();
  if (!str) return '';
  const res = validateAndNormalizeWA_(str);
  return res.valid ? res.normalized : str.replace(/\D/g, '');
}

function parseNumber_(val) {
  if (typeof val === 'number' && !isNaN(val)) return val;
  const cleaned = String(val || '').replace(/[^\d]/g, '');
  return cleaned ? Number(cleaned) : 0;
}

function sanitizeDonorName_(name) {
  const cleaned = String(name || 'Donatur')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .substring(0, 40);
  return cleaned || 'Donatur';
}

function sanitizeFileToken_(token) {
  return String(token || '')
    .replace(/[^a-zA-Z0-9-]/g, '')
    .trim();
}

function resolveExtension_(mimeType, fileName) {
  const mime = String(mimeType || '').toLowerCase();
  if (mime.indexOf('jpeg') !== -1 || mime.indexOf('jpg') !== -1) return 'jpg';
  if (mime.indexOf('png') !== -1) return 'png';
  if (mime.indexOf('webp') !== -1) return 'webp';
  if (mime.indexOf('pdf') !== -1) return 'pdf';

  const match = String(fileName || '').toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  if (match && ['jpg', 'jpeg', 'png', 'webp', 'pdf'].indexOf(match[1]) !== -1) {
    return match[1] === 'jpeg' ? 'jpg' : match[1];
  }
  return 'png';
}

function formatTimestamp_(dateObj) {
  return Utilities.formatDate(dateObj, TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
}

function formatCellDateString_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
  }
  return String(val).trim();
}

function formatIsoDateCell_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    return isoMatch[1] + '-' + ('0' + isoMatch[2]).slice(-2) + '-' + ('0' + isoMatch[3]).slice(-2);
  }
  return '';
}

function formatBulanTagihan_(val) {
  if (!val) return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM');
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, TIMEZONE, 'yyyy-MM');
  }
  const str = String(val).trim();
  const match = str.match(/^(\d{4})-(\d{1,2})/);
  if (match) {
    return match[1] + '-' + ('0' + match[2]).slice(-2);
  }
  return str;
}

/**
 * Generator ID Donatur berurut harian: DK{yy}{mm}{dd}{0001}
 * Nomor urut otomatis reset ke 0001 setiap ganti hari.
 */
function generateDonaturId_(existingRows, dateObj) {
  const prefix = 'DK' + Utilities.formatDate(dateObj || new Date(), TIMEZONE, 'yyMMdd');
  let maxSeq = 0;
  if (Array.isArray(existingRows)) {
    for (let i = 0; i < existingRows.length; i++) {
      const id = String(existingRows[i].ID_Donatur || '').trim().toUpperCase();
      if (id.indexOf(prefix) === 0) {
        const suffix = id.substring(prefix.length);
        const parsed = parseInt(suffix, 10);
        if (!isNaN(parsed) && parsed > maxSeq) {
          maxSeq = parsed;
        }
      }
    }
  }
  const nextSeq = ('0000' + (maxSeq + 1)).slice(-4);
  return prefix + nextSeq;
}

function generateTransaksiId_(seq, dateObj) {
  const ymd = Utilities.formatDate(dateObj, TIMEZONE, 'yyMMdd');
  const num = ('000' + seq).slice(-3);
  const rand = ('000' + Math.floor(Math.random() * 90 + 10)).slice(-2);
  return 'TRX-' + ymd + '-' + num + rand;
}

// ============================================================================
// INTEGRASI WAGATE API (PERANGKAT WA, WEBHOOK, GRUP, & OBROLAN WA LIVE CHAT)
// ============================================================================

function callWAGateApi_(config, method, path, bodyObj) {
  const token = normalizeWAGateToken_((config && config.wagateApiToken) || '');
  if (!token) {
    return {
      ok: false,
      code: 0,
      message: 'Token Aplikasi / Perangkat WAGate belum diisi di Pengaturan Super Admin.',
      body: null
    };
  }
  const baseUrl = String((config && config.wagateBaseUrl) || DEFAULT_WAGATE_BASE_URL)
    .trim()
    .replace(/\/+$/, '');
  if (!isSafeExternalHttpUrl_(baseUrl, { requireHttps: true, blockPrivateHosts: true })) {
    return {
      ok: false,
      code: 0,
      message: 'URL Server WAGate tidak valid (wajib HTTPS publik).',
      body: null
    };
  }
  const cleanPath = String(path || '').charAt(0) === '/' ? String(path) : '/' + String(path || '');
  const fullUrl = baseUrl + cleanPath;
  const upperMethod = String(method || 'GET').toUpperCase();

  const fetchOpts = {
    method: upperMethod.toLowerCase(),
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/json'
    },
    muteHttpExceptions: true
  };
  if (bodyObj !== undefined && bodyObj !== null && (upperMethod === 'POST' || upperMethod === 'PUT' || upperMethod === 'PATCH')) {
    fetchOpts.contentType = 'application/json';
    fetchOpts.payload = JSON.stringify(bodyObj);
  }

  try {
    const resp = UrlFetchApp.fetch(fullUrl, fetchOpts);
    const code = resp.getResponseCode();
    const text = resp.getContentText() || '';
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      parsed = null;
    }
    const isOk = code >= 200 && code < 300 && (!parsed || parsed.success !== false);
    const errMsg =
      (parsed && (parsed.message || parsed.error)) ||
      (code === 401
        ? 'Token WAGate ditolak (HTTP 401). Pastikan Token Aplikasi/Perangkat benar dan masih aktif.'
        : code === 403
        ? 'Akses ditolak oleh server WAGate (HTTP 403).'
        : code === 404
        ? 'Endpoint atau perangkat WAGate tidak ditemukan (HTTP 404).'
        : 'HTTP ' + code + ': ' + text.substring(0, 160));
    return {
      ok: isOk,
      code: code,
      message: isOk ? (parsed && parsed.message ? String(parsed.message) : 'Berhasil.') : String(errMsg),
      body: parsed,
      rawText: text
    };
  } catch (err) {
    return {
      ok: false,
      code: 0,
      message: 'Gagal terhubung ke server WAGate: ' + (err && err.message ? err.message : String(err)),
      body: null
    };
  }
}

function resolveWAGateSessionId_(config, overrideSessionId) {
  const overrideClean = String(overrideSessionId || '').trim();
  if (overrideClean && isValidWAGateSessionId_(overrideClean)) {
    return overrideClean;
  }
  const defaultClean = String((config && config.wagateDefaultSessionId) || '').trim();
  if (defaultClean && isValidWAGateSessionId_(defaultClean)) {
    return defaultClean;
  }

  // Fallback otomatis: cari perangkat pertama berstatus connected (cache 60 detik)
  const cache = CacheService.getScriptCache();
  const cacheKey = 'WAGATE_AUTO_SESS_' + sha256Hex_(String((config && config.wagateApiToken) || '')).substring(0, 16);
  try {
    const cached = cache.get(cacheKey);
    if (cached && isValidWAGateSessionId_(cached)) {
      return cached;
    }
  } catch (e) {
    // ignore cache error
  }

  const listRes = callWAGateApi_(config, 'GET', '/session/list');
  if (listRes.ok && listRes.body) {
    const extracted = extractWAGateDevicesResponse_(listRes.body);
    const devices = extracted.rawList;
    const connected = devices.find(function (d) {
      const sid = extractWAGateSessionIdFromItem_(d);
      const st = normalizeWAGateDeviceStatus_(d && (d.status || d.state || d.connectionStatus));
      return st === 'connected' && isValidWAGateSessionId_(sid);
    });
    const picked = connected || devices.find(function (d) {
      return isValidWAGateSessionId_(extractWAGateSessionIdFromItem_(d));
    });
    const pickedSid = extractWAGateSessionIdFromItem_(picked);
    if (pickedSid) {
      try {
        cache.put(cacheKey, pickedSid, 60);
      } catch (e) {
        // ignore
      }
      return pickedSid;
    }
  }
  return '';
}

function resolveEffectiveSessionForAdmin_(requestedSessionId, adminUser, config) {
  const cleanReq = String(requestedSessionId || '').trim();
  if (cleanReq && isValidWAGateSessionId_(cleanReq)) {
    if (!adminUser || isSessionAllowedForAdmin_(adminUser, cleanReq)) {
      return cleanReq;
    }
  }
  if (adminUser && adminUser.role !== 'Super Admin' && Array.isArray(adminUser.allowedWaSessions) && adminUser.allowedWaSessions.length > 0) {
    return adminUser.allowedWaSessions[0];
  }
  return resolveWAGateSessionId_(config, '');
}

function sendWaViaWAGate_(toNumber, messageText, config, mediaUrl, mediaCaption, singleMessageOnly, overrideSessionId) {
  try {
    const sessionId = resolveWAGateSessionId_(config, overrideSessionId);
    if (!sessionId) {
      return {
        attempted: false,
        ok: false,
        detail: 'Belum ada perangkat WA terhubung di WAGate. Hubungkan perangkat di menu Perangkat WA terlebih dahulu.'
      };
    }

    const cleanTo = String(toNumber || '').replace(/\D/g, '');
    if (!cleanTo) {
      return { attempted: false, ok: false, detail: 'Nomor WA tujuan kosong.' };
    }

    const imageCandidates = buildDirectImageCandidatesServer_(mediaUrl);
    const hasMedia = imageCandidates.length > 0;
    const isQrisMedia = Boolean(
      mediaUrl &&
      config.qrisUrl &&
      (String(mediaUrl).trim() === String(config.qrisUrl).trim() ||
        (extractDriveFileIdServer_(mediaUrl) &&
          extractDriveFileIdServer_(mediaUrl) === extractDriveFileIdServer_(config.qrisUrl)))
    );
    const mediaLabel = isQrisMedia ? 'gambar QRIS' : 'gambar media';

    // Mode 1: Kirim 1 pesan gambar + caption penuh
    if (hasMedia && (singleMessageOnly || String(messageText || '').length <= 3800)) {
      const fullCap = trimCaptionSafe_(messageText, 3800);
      for (let i = 0; i < imageCandidates.length; i++) {
        const resImg = callWAGateApi_(config, 'POST', '/message/send-media', {
          sessionId: sessionId,
          to: cleanTo,
          mediaType: 'image',
          mediaUrl: imageCandidates[i],
          caption: fullCap
        });
        if (resImg.ok) {
          return {
            attempted: true,
            ok: true,
            detail: 'Pesan WA + ' + mediaLabel + ' terkirim via WAGate [' + sessionId + '] (HTTP ' + resImg.code + ').'
          };
        }
      }
      if (singleMessageOnly) {
        const resFb = callWAGateApi_(config, 'POST', '/message/send-text', {
          sessionId: sessionId,
          to: cleanTo,
          message: String(messageText || '')
        });
        if (resFb.ok) {
          return {
            attempted: true,
            ok: true,
            detail: 'Pesan WA teks terkirim via WAGate [' + sessionId + ']; gambar belum berhasil dimuat.'
          };
        }
        return {
          attempted: true,
          ok: false,
          detail: 'Gagal kirim WA via WAGate: ' + resFb.message
        };
      }
    }

    // Mode 2: Kirim teks lalu (bila ada media) kirim gambar terpisah
    const resText = callWAGateApi_(config, 'POST', '/message/send-text', {
      sessionId: sessionId,
      to: cleanTo,
      message: String(messageText || '')
    });
    if (!resText.ok) {
      return {
        attempted: true,
        ok: false,
        detail: 'Gagal kirim WA via WAGate: ' + resText.message
      };
    }

    if (hasMedia) {
      let mediaSent = false;
      const customCap = String(mediaCaption || '').trim();
      const shortCap = customCap
        ? customCap
        : isQrisMedia
        ? 'QRIS Pembayaran Resmi ' + (config.namaLembaga || NAMA_LEMBAGA)
        : 'Flyer Program ' + (config.namaLembaga || NAMA_LEMBAGA);
      for (let j = 0; j < imageCandidates.length; j++) {
        const mRes = callWAGateApi_(config, 'POST', '/message/send-media', {
          sessionId: sessionId,
          to: cleanTo,
          mediaType: 'image',
          mediaUrl: imageCandidates[j],
          caption: shortCap
        });
        if (mRes.ok) {
          mediaSent = true;
          break;
        }
      }
      return {
        attempted: true,
        ok: true,
        detail: mediaSent
          ? 'Pesan WA + ' + mediaLabel + ' terkirim via WAGate [' + sessionId + '].'
          : 'Pesan WA teks terkirim via WAGate [' + sessionId + '], ' + mediaLabel + ' belum berhasil diunduh.'
      };
    }

    return {
      attempted: true,
      ok: true,
      detail: 'Pesan WA terkirim via WAGate [' + sessionId + '] (HTTP ' + resText.code + ').'
    };
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      detail: 'Kendala koneksi WAGate: ' + (err && err.message ? err.message : String(err))
    };
  }
}

function sendWaGroupViaWAGate_(groupId, messageText, config, mediaUrl, overrideSessionId, tagAll) {
  try {
    const cleanGroupId = String(groupId || '').trim();
    if (!cleanGroupId) {
      return { attempted: false, ok: false, detail: 'ID Grup WA belum diisi.' };
    }
    const sessionId = resolveWAGateSessionId_(config, overrideSessionId);
    if (!sessionId) {
      return {
        attempted: false,
        ok: false,
        detail: 'Belum ada perangkat WA terhubung di WAGate. Hubungkan perangkat di menu Perangkat WA terlebih dahulu.'
      };
    }

    const imageCandidates = buildDirectImageCandidatesServer_(mediaUrl);
    if (imageCandidates.length > 0) {
      const fullCap = trimCaptionSafe_(messageText, 3800);
      for (let i = 0; i < imageCandidates.length; i++) {
        const imgRes = callWAGateApi_(config, 'POST', '/message/send-media', {
          sessionId: sessionId,
          to: cleanGroupId,
          mediaType: 'image',
          mediaUrl: imageCandidates[i],
          caption: fullCap
        });
        if (imgRes.ok) {
          return {
            attempted: true,
            ok: true,
            detail: 'Notifikasi media + caption terkirim ke Grup WA via WAGate [' + sessionId + '].'
          };
        }
      }
    }

    const grpRes = callWAGateApi_(config, 'POST', '/group/send', {
      sessionId: sessionId,
      groupId: cleanGroupId,
      message: String(messageText || ''),
      tagAll: Boolean(tagAll)
    });
    if (grpRes.ok) {
      return {
        attempted: true,
        ok: true,
        detail: 'Pesan terkirim ke Grup WA via WAGate [' + sessionId + '] (HTTP ' + grpRes.code + ').'
      };
    }
    return {
      attempted: true,
      ok: false,
      detail: 'Gagal kirim ke Grup WA via WAGate: ' + grpRes.message
    };
  } catch (err) {
    return {
      attempted: true,
      ok: false,
      detail: 'Kendala kirim grup WAGate: ' + (err && err.message ? err.message : String(err))
    };
  }
}

function fetchWAGateGroupMemberPhones_(config, overrideSessionId) {
  const groupId = String((config && config.waGroupId) || '').trim();
  if (!groupId) {
    return {
      ok: false,
      phones: [],
      detail: 'ID Grup WA Donatur (format xxxx@g.us) belum diisi di Pengaturan.'
    };
  }
  const sessionId = resolveWAGateSessionId_(config, overrideSessionId);
  if (!sessionId) {
    return {
      ok: false,
      phones: [],
      detail: 'Belum ada perangkat WA terhubung di WAGate. Hubungkan perangkat terlebih dahulu.'
    };
  }
  const res = callWAGateApi_(
    config,
    'GET',
    '/group/participants/' + encodeURIComponent(sessionId) + '/' + encodeURIComponent(groupId)
  );
  if (!res.ok) {
    return {
      ok: false,
      phones: [],
      detail: 'Gagal menarik anggota grup dari WAGate: ' + res.message
    };
  }
  const phoneSet = {};
  const participants =
    res.body && res.body.data && Array.isArray(res.body.data.participants)
      ? res.body.data.participants
      : [];
  for (let i = 0; i < participants.length; i++) {
    const p = participants[i];
    const norm = safeNormalizeOrKeep_(p && (p.phone || p.id || p.jid));
    if (norm && /^628\d{7,13}$/.test(norm)) {
      phoneSet[norm] = true;
    }
  }
  if (Object.keys(phoneSet).length === 0 && res.body && res.body.data) {
    extractPhonesFromAnyJson_(res.body.data, phoneSet);
  }
  const phones = Object.keys(phoneSet);
  if (phones.length === 0) {
    return {
      ok: false,
      phones: [],
      detail: 'WAGate tidak menemukan nomor anggota grup untuk ID ' + groupId + ' pada perangkat ' + sessionId + '.'
    };
  }
  return {
    ok: true,
    phones: phones,
    detail: 'Berhasil menarik ' + phones.length + ' nomor anggota grup dari WAGate [' + sessionId + '].'
  };
}

function handleSaveWaGatewaySettings_(payload, verifiedAdmin) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  }

  if (payload.waProvider !== undefined) {
    const prov = String(payload.waProvider).trim().toLowerCase() === 'wagate' ? 'wagate' : 'rechat';
    upsertSettingKey_(sheet, 'waProvider', prov);
  }
  if (payload.wagateBaseUrl !== undefined) {
    const cleanUrl = String(payload.wagateBaseUrl || '').trim().replace(/\/+$/, '') || DEFAULT_WAGATE_BASE_URL;
    if (!isSafeExternalHttpUrl_(cleanUrl, { requireHttps: true, blockPrivateHosts: true })) {
      return { status: 'error', message: 'URL Server WAGate tidak valid (wajib HTTPS publik).' };
    }
    upsertSettingKey_(sheet, 'wagateBaseUrl', cleanUrl);
  }
  if (payload.wagateApiToken !== undefined) {
    const cleanToken = normalizeWAGateToken_(payload.wagateApiToken);
    upsertSettingKey_(sheet, 'wagateApiToken', cleanToken);
    // Sinkronkan juga ScriptProperties agar token lama tidak menimpa token baru
    try {
      const props = PropertiesService.getScriptProperties();
      if (cleanToken) {
        props.setProperty(SECRET_PROP_WAGATE_TOKEN, cleanToken);
      } else {
        props.deleteProperty(SECRET_PROP_WAGATE_TOKEN);
      }
    } catch (propErr) {
      Logger.log('Sinkronisasi ScriptProperties WAGATE_API_TOKEN dilewati: ' + propErr);
    }
  }
  if (payload.wagateDefaultSessionId !== undefined) {
    const cleanSess = String(payload.wagateDefaultSessionId || '').trim();
    if (cleanSess && !isValidWAGateSessionId_(cleanSess)) {
      return { status: 'error', message: 'Format ID Perangkat Default tidak valid.' };
    }
    upsertSettingKey_(sheet, 'wagateDefaultSessionId', cleanSess);
  }
  if (payload.adminDefaultMenus !== undefined) {
    const cleanedMenus = parseAdminMenuList_(payload.adminDefaultMenus);
    upsertSettingKey_(
      sheet,
      'adminDefaultMenus',
      JSON.stringify(cleanedMenus.length > 0 ? cleanedMenus : DEFAULT_ADMIN_MENUS_SERVER)
    );
  }

  SpreadsheetApp.flush();
  invalidatePublicConfigCache_();
  const freshCfg = sanitizeConfigForRole_(loadConfigObject_(ss), verifiedAdmin);
  return {
    status: 'success',
    message: 'Pengaturan koneksi WA & hak akses menu berhasil diperbarui.',
    data: { config: freshCfg }
  };
}

function loadWAGateDeviceNamesMap_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (!sheet) return {};
  const rows = readSheetAsObjects_(sheet);
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i].Kunci || '').trim() === 'wagateDeviceNames') {
      try {
        const parsed = JSON.parse(String(rows[i].Nilai || '{}'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
      } catch (e) {
        return {};
      }
    }
  }
  return {};
}

function saveWAGateDeviceNameEntry_(ss, sessionId, deviceName) {
  let sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (!sheet) {
    setupDatabase();
    sheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  }
  if (!sheet) return;
  const map = loadWAGateDeviceNamesMap_(ss);
  map[sessionId] = deviceName;
  upsertSettingKey_(sheet, 'wagateDeviceNames', JSON.stringify(map));
  SpreadsheetApp.flush();
}

function normalizeWAGateDeviceStatus_(rawStatus) {
  const s = String(rawStatus || '').trim().toLowerCase();
  if (!s) return 'disconnected';
  if (s === 'connected' || s === 'open' || s === 'ready' || s === 'online' || s === 'authenticated' || s === 'terhubung') {
    return 'connected';
  }
  if (s === 'qr_ready' || s === 'qr' || s === 'scan_qr' || s === 'waiting_qr' || s.indexOf('scan qr') !== -1 || s.indexOf('qr') !== -1) {
    return 'qr_ready';
  }
  if (s === 'pairing_ready' || s === 'pairing' || s.indexOf('pairing') !== -1) {
    return 'pairing_ready';
  }
  if (s === 'connecting' || s === 'initializing' || s === 'starting' || s === 'menghubungkan') {
    return 'connecting';
  }
  return 'disconnected';
}

function extractWAGateSessionIdFromItem_(d) {
  if (!d || typeof d !== 'object') return '';
  return String(d.sessionId || d.session_id || d.deviceId || d.device_id || d.id || '').trim();
}

function extractWAGateDevicesResponse_(body) {
  if (!body || typeof body !== 'object') {
    return { rawList: [], rawMeta: {} };
  }
  let rawList = [];
  if (Array.isArray(body.data)) {
    rawList = body.data;
  } else if (body.data && typeof body.data === 'object') {
    if (Array.isArray(body.data.devices)) {
      rawList = body.data.devices;
    } else if (Array.isArray(body.data.sessions)) {
      rawList = body.data.sessions;
    } else if (Array.isArray(body.data.items)) {
      rawList = body.data.items;
    } else if (extractWAGateSessionIdFromItem_(body.data)) {
      rawList = [body.data];
    }
  } else if (Array.isArray(body.devices)) {
    rawList = body.devices;
  } else if (Array.isArray(body.sessions)) {
    rawList = body.sessions;
  } else if (Array.isArray(body.list)) {
    rawList = body.list;
  }

  const rawMeta =
    (body.meta && typeof body.meta === 'object' ? body.meta : null) ||
    (body.data && typeof body.data === 'object' && body.data.meta && typeof body.data.meta === 'object' ? body.data.meta : null) ||
    (body.data && typeof body.data === 'object' && !Array.isArray(body.data) ? body.data : null) ||
    body;

  return { rawList: rawList, rawMeta: rawMeta || {} };
}

function buildMaskedTokenHint_(token) {
  const clean = normalizeWAGateToken_(token);
  if (!clean) return '';
  const prefix = clean.substring(0, 4);
  const suffix = clean.length > 8 ? clean.slice(-4) : '';
  return prefix + '••••' + suffix;
}

function handleWAGateListDevices_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  const res = callWAGateApi_(config, 'GET', '/session/list');
  if (!res.ok) {
    return { status: 'error', message: res.message };
  }
  const isSuperAdmin = adminUser && adminUser.role === 'Super Admin';
  const canManageDevices = isSuperAdmin || isMenuAllowedForAdmin_(adminUser, config, 'perangkat_wa');
  const extracted = extractWAGateDevicesResponse_(res.body);
  const rawList = extracted.rawList;
  const allowedSet =
    !isSuperAdmin && adminUser && Array.isArray(adminUser.allowedWaSessions) && adminUser.allowedWaSessions.length > 0
      ? adminUser.allowedWaSessions
      : null;
  const customNameMap = loadWAGateDeviceNamesMap_(ss);

  const devices = rawList
    .filter(function (d) {
      const sid = extractWAGateSessionIdFromItem_(d);
      if (!sid) return false;
      // Admin yang memiliki izin menu Perangkat WA dapat memantau status seluruh perangkat WA
      if (!canManageDevices && allowedSet) {
        return allowedSet.indexOf(sid) !== -1;
      }
      return true;
    })
    .map(function (d) {
      const sid = extractWAGateSessionIdFromItem_(d);
      const customName = customNameMap[sid] ? String(customNameMap[sid]).trim() : '';
      const allowedForSend = isSuperAdmin || !allowedSet || allowedSet.indexOf(sid) !== -1;
      const rawPhone = d.phoneNumber || d.phone_number || d.phone || d.number || null;
      const rawName = d.deviceName || d.device_name || d.name || sid || '';
      const rawWebhook = d.webhookUrl || d.webhook_url || null;
      const rawDeviceToken = d.deviceToken || d.device_token || null;
      const rawQr = d.qrCode || d.qr_code || d.qr || null;
      const rawPairing = d.pairingCode || d.pairing_code || null;
      return {
        sessionId: sid,
        deviceName: customName || String(rawName),
        phoneNumber: rawPhone ? String(rawPhone) : null,
        status: normalizeWAGateDeviceStatus_(d.status || d.state || d.connectionStatus),
        webhookUrl: isSuperAdmin ? (rawWebhook ? String(rawWebhook) : null) : null,
        deviceToken: isSuperAdmin ? (rawDeviceToken ? String(rawDeviceToken) : null) : null,
        allowedForSend: allowedForSend,
        hasQr: Boolean(d.hasQr || d.has_qr || rawQr),
        qrCode: rawQr ? String(rawQr) : null,
        pairingCode: rawPairing ? String(rawPairing) : null,
        updatedAt: d.updatedAt || d.updated_at ? String(d.updatedAt || d.updated_at) : undefined
      };
    });

  const rawMeta = extracted.rawMeta || {};
  const totalFromMeta = Number(rawMeta.totalDevices !== undefined ? rawMeta.totalDevices : rawMeta.total_devices);
  const maxFromMeta = Number(rawMeta.maxDevices !== undefined ? rawMeta.maxDevices : rawMeta.max_devices);
  const metaOut = {
    totalDevices: isFinite(totalFromMeta) && totalFromMeta >= 0 ? Math.max(totalFromMeta, devices.length) : devices.length,
    maxDevices: isFinite(maxFromMeta) && maxFromMeta > 0 ? maxFromMeta : 5,
    canCreateDevice:
      rawMeta.canCreateDevice !== undefined
        ? Boolean(rawMeta.canCreateDevice)
        : rawMeta.can_create_device !== undefined
        ? Boolean(rawMeta.can_create_device)
        : true
  };

  if (isSuperAdmin) {
    const cleanTok = normalizeWAGateToken_(config.wagateApiToken);
    metaOut.tokenHint = buildMaskedTokenHint_(cleanTok);
    metaOut.tokenScopeType = cleanTok.indexOf('kwd_') === 0 ? 'device' : cleanTok.indexOf('kwa_') === 0 ? 'app' : 'unknown';
    if (devices.length === 0) {
      if (metaOut.tokenScopeType === 'device') {
        metaOut.diagnosticHint =
          'Token yang tersimpan bertipe Token Perangkat (kwd_...) yang hanya berlaku untuk 1 perangkat tertentu (atau perangkat tersebut sudah dihapus). Buat dan gunakan Token Aplikasi (kwa_...) dengan cakupan "Bebas / Semua Perangkat" di dashboard WAGate → menu Token Aplikasi.';
      } else {
        metaOut.diagnosticHint =
          'Server WAGate mengembalikan 0 perangkat untuk token aktif (' +
          metaOut.tokenHint +
          '). Jika di dashboard WAGate sudah ada perangkat terdaftar, pastikan Token Aplikasi yang dipakai memiliki cakupan "Bebas (Semua Perangkat)" — bukan khusus 1 perangkat lama yang sudah dihapus — dan berasal dari akun WAGate yang sama.';
      }
    }
  }

  return {
    status: 'success',
    message: 'Daftar perangkat WhatsApp dimuat.',
    data: {
      devices: devices,
      meta: metaOut
    }
  };
}

function handleWAGateStartSession_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  if (!isMenuAllowedForAdmin_(adminUser, config, 'perangkat_wa')) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak memiliki izin akses untuk menu Perangkat WA.' };
  }
  const isSuperAdmin = adminUser && adminUser.role === 'Super Admin';
  const sessionId = String(payload.sessionId || '').trim();
  if (sessionId && !isValidWAGateSessionId_(sessionId)) {
    return { status: 'error', message: 'ID Perangkat WA tidak valid.' };
  }

  const deviceName = sanitizeTextInput_(payload.deviceName, 80, false);
  if (!deviceName && !sessionId) {
    return { status: 'error', message: 'Nama perangkat WA wajib diisi.' };
  }

  const reqBody = {};
  if (deviceName) reqBody.deviceName = deviceName;
  if (sessionId) reqBody.sessionId = sessionId;
  if (payload.forceFresh === true) reqBody.forceFresh = true;

  const rawPhone = String(payload.phoneNumber || '').trim();
  if (rawPhone) {
    const waCheck = validateAndNormalizeWA_(rawPhone);
    if (!waCheck.valid) {
      return { status: 'error', message: waCheck.error || 'Format nomor WA (628...) untuk kode 8 digit tidak valid.' };
    }
    reqBody.phoneNumber = waCheck.normalized;
  }

  // Keamanan: hanya Super Admin yang boleh mengatur webhook
  const rawWebhook = isSuperAdmin ? String(payload.webhookUrl || '').trim() : '';
  if (rawWebhook) {
    if (!isSafeExternalHttpUrl_(rawWebhook, { requireHttps: true, blockPrivateHosts: true })) {
      return { status: 'error', message: 'Tautan webhook tidak valid (wajib HTTPS publik).' };
    }
    reqBody.webhookUrl = rawWebhook;
  }

  const res = callWAGateApi_(config, 'POST', '/session/start', reqBody);
  if (!res.ok) {
    return { status: 'error', message: res.message };
  }
  const d = (res.body && res.body.data) || {};
  const resolvedSessionId = extractWAGateSessionIdFromItem_(d) || sessionId || '';
  const customNameMap = loadWAGateDeviceNamesMap_(ss);
  const resolvedName =
    deviceName ||
    (resolvedSessionId && customNameMap[resolvedSessionId] ? String(customNameMap[resolvedSessionId]) : '') ||
    String(d.deviceName || d.device_name || d.name || '');
  if (resolvedSessionId && deviceName) {
    try {
      saveWAGateDeviceNameEntry_(ss, resolvedSessionId, deviceName);
    } catch (saveErr) {
      Logger.log('Simpan label nama perangkat WA dilewati: ' + saveErr);
    }
  }
  const rawQr = d.qrCode || d.qr_code || d.qr || null;
  const rawPairing = d.pairingCode || d.pairing_code || null;
  const rawPhoneOut = d.phoneNumber || d.phone_number || d.phone || null;
  return {
    status: 'success',
    message: res.message || 'Sesi perangkat WA berhasil dimulai.',
    data: {
      sessionId: resolvedSessionId,
      deviceName: resolvedName,
      phoneNumber: rawPhoneOut ? String(rawPhoneOut) : null,
      status: normalizeWAGateDeviceStatus_(d.status || d.state || 'connecting'),
      webhookUrl: isSuperAdmin ? (d.webhookUrl ? String(d.webhookUrl) : null) : null,
      deviceToken: isSuperAdmin ? (d.deviceToken ? String(d.deviceToken) : null) : null,
      hasQr: Boolean(rawQr || d.hasQr || d.has_qr),
      qrCode: rawQr ? String(rawQr) : null,
      pairingCode: rawPairing ? String(rawPairing) : null,
      updatedAt: d.updatedAt ? String(d.updatedAt) : undefined
    }
  };
}

function handleWAGateUpdateDevice_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  if (!isMenuAllowedForAdmin_(adminUser, config, 'perangkat_wa')) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak memiliki izin akses untuk menu Perangkat WA.' };
  }
  const sessionId = String(payload.sessionId || '').trim();
  if (!isValidWAGateSessionId_(sessionId)) {
    return { status: 'error', message: 'Perangkat WA tidak valid.' };
  }
  const deviceName = sanitizeTextInput_(payload.deviceName, 80, false);
  if (!deviceName || deviceName.length < 2) {
    return { status: 'error', message: 'Nama perangkat WA minimal 2 karakter.' };
  }

  saveWAGateDeviceNameEntry_(ss, sessionId, deviceName);

  // Sinkronkan juga perubahan nama ke server WAGate (best-effort)
  if (config.waProvider === 'wagate' && normalizeWAGateToken_(config.wagateApiToken)) {
    try {
      callWAGateApi_(config, 'PATCH', '/api/admin/devices/' + encodeURIComponent(sessionId), {
        deviceName: deviceName
      });
    } catch (e) {
      Logger.log('Info sync nama perangkat WAGate: ' + e);
    }
  }

  return {
    status: 'success',
    message: 'Nama perangkat WhatsApp berhasil diperbarui.',
    data: {
      sessionId: sessionId,
      deviceName: deviceName
    }
  };
}

function handleWAGateSessionStatus_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  if (!isMenuAllowedForAdmin_(adminUser, config, 'perangkat_wa')) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak memiliki izin akses untuk menu Perangkat WA.' };
  }
  const sessionId = String(payload.sessionId || '').trim();
  if (!isValidWAGateSessionId_(sessionId)) {
    return { status: 'error', message: 'ID Perangkat WA tidak valid.' };
  }
  const res = callWAGateApi_(config, 'GET', '/session/status/' + encodeURIComponent(sessionId));
  if (!res.ok) {
    return { status: 'error', message: res.message };
  }
  const d = (res.body && res.body.data) || {};
  const isSuperAdmin = adminUser && adminUser.role === 'Super Admin';
  const customNameMap = loadWAGateDeviceNamesMap_(ss);
  const customName = customNameMap[sessionId] ? String(customNameMap[sessionId]).trim() : '';
  const rawQr = d.qrCode || d.qr_code || d.qr || null;
  const rawPairing = d.pairingCode || d.pairing_code || null;
  const rawPhoneOut = d.phoneNumber || d.phone_number || d.phone || null;
  return {
    status: 'success',
    message: 'Status perangkat dimuat.',
    data: {
      sessionId: extractWAGateSessionIdFromItem_(d) || sessionId,
      deviceName: customName || String(d.deviceName || d.device_name || d.name || sessionId),
      phoneNumber: rawPhoneOut ? String(rawPhoneOut) : null,
      status: normalizeWAGateDeviceStatus_(d.status || d.state || d.connectionStatus),
      webhookUrl: isSuperAdmin ? (d.webhookUrl ? String(d.webhookUrl) : null) : null,
      hasQr: Boolean(rawQr || d.hasQr || d.has_qr),
      qrCode: rawQr ? String(rawQr) : null,
      pairingCode: rawPairing ? String(rawPairing) : null,
      updatedAt: d.updatedAt ? String(d.updatedAt) : undefined
    }
  };
}

function handleWAGateLogoutSession_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  if (!isMenuAllowedForAdmin_(adminUser, config, 'perangkat_wa')) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak memiliki izin akses untuk menu Perangkat WA.' };
  }
  const sessionId = String(payload.sessionId || '').trim();
  if (!isValidWAGateSessionId_(sessionId)) {
    return { status: 'error', message: 'ID Perangkat WA tidak valid.' };
  }
  const res = callWAGateApi_(config, 'POST', '/session/logout', { sessionId: sessionId });
  return {
    status: res.ok ? 'success' : 'error',
    message: res.ok ? 'Perangkat WA berhasil diputuskan (logout).' : res.message
  };
}

function handleWAGateDeleteSession_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  const sessionId = String(payload.sessionId || '').trim();
  if (!isValidWAGateSessionId_(sessionId)) {
    return { status: 'error', message: 'ID Perangkat WA tidak valid.' };
  }
  const res = callWAGateApi_(config, 'DELETE', '/session/' + encodeURIComponent(sessionId));
  return {
    status: res.ok ? 'success' : 'error',
    message: res.ok ? 'Perangkat WA berhasil dihapus permanen.' : res.message
  };
}

function handleWAGateListGroups_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  const reqSession = String(payload.sessionId || '').trim();
  if (reqSession && !isValidWAGateSessionId_(reqSession)) {
    return { status: 'error', message: 'ID Perangkat WA tidak valid.' };
  }
  if (!isSessionAllowedForAdmin_(adminUser, reqSession)) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Anda tidak diizinkan mengakses grup dari perangkat ini.' };
  }
  const sessionId = resolveEffectiveSessionForAdmin_(reqSession, adminUser, config);
  if (!sessionId) {
    return { status: 'error', message: 'Belum ada perangkat WA terhubung di WAGate.' };
  }
  const res = callWAGateApi_(config, 'GET', '/group/list/' + encodeURIComponent(sessionId));
  if (!res.ok) {
    return { status: 'error', message: res.message };
  }
  const rawGroups = res.body && Array.isArray(res.body.data) ? res.body.data : [];
  const groups = rawGroups.map(function (g) {
    const rawAvatar = String(
      (g && (g.pictureUrl || g.profilePictureUrl || g.avatarUrl || g.avatar || g.icon)) || ''
    ).trim();
    const safeAvatar =
      rawAvatar && isSafeExternalHttpUrl_(rawAvatar, { requireHttps: false, blockPrivateHosts: true })
        ? rawAvatar
        : '';
    return {
      id: String((g && g.id) || ''),
      subject: String((g && (g.subject || g.name)) || 'Grup Tanpa Nama'),
      size: Number(g && g.size) || 0,
      desc: String((g && g.desc) || ''),
      avatarUrl: safeAvatar
    };
  }).filter(function (g) { return g.id !== ''; });
  return {
    status: 'success',
    message: groups.length + ' grup WA ditemukan.',
    data: { sessionId: sessionId, groups: groups }
  };
}

function getWAGateGroupMetadataMap_(config, sessionIds) {
  const result = {};
  if (!config || config.waProvider !== 'wagate' || !String(config.wagateApiToken || '').trim()) {
    return result;
  }
  const uniqueSessions = [];
  const seen = {};
  (Array.isArray(sessionIds) ? sessionIds : []).forEach(function (sid) {
    const clean = String(sid || '').trim();
    if (clean && isValidWAGateSessionId_(clean) && !seen[clean]) {
      seen[clean] = true;
      uniqueSessions.push(clean);
    }
  });
  if (uniqueSessions.length === 0 && config.wagateDefaultSessionId && isValidWAGateSessionId_(config.wagateDefaultSessionId)) {
    uniqueSessions.push(String(config.wagateDefaultSessionId).trim());
  }
  const cache = CacheService.getScriptCache();
  uniqueSessions.slice(0, 4).forEach(function (sessId) {
    const cacheKey = 'WG_GRP_META_' + sha256Hex_(sessId).substring(0, 24);
    let sessionMap = null;
    try {
      const cached = cache.get(cacheKey);
      if (cached) {
        sessionMap = JSON.parse(cached);
      }
    } catch (e) {
      sessionMap = null;
    }
    if (!sessionMap || typeof sessionMap !== 'object') {
      sessionMap = {};
      try {
        const res = callWAGateApi_(config, 'GET', '/group/list/' + encodeURIComponent(sessId));
        if (res && res.ok && res.body && Array.isArray(res.body.data)) {
          res.body.data.forEach(function (g) {
            const gid = String((g && g.id) || '').trim().toLowerCase();
            const subj = String((g && (g.subject || g.name)) || '').trim();
            if (!gid || !subj) return;
            const rawAvatar = String(
              (g && (g.pictureUrl || g.profilePictureUrl || g.avatarUrl || g.avatar || g.icon)) || ''
            ).trim();
            const safeAvatar =
              rawAvatar && isSafeExternalHttpUrl_(rawAvatar, { requireHttps: false, blockPrivateHosts: true })
                ? rawAvatar
                : '';
            sessionMap[gid] = { subject: subj.substring(0, 120), avatarUrl: safeAvatar };
          });
          const serialized = JSON.stringify(sessionMap);
          if (serialized.length < 90000) {
            cache.put(cacheKey, serialized, 900);
          }
        }
      } catch (err) {
        Logger.log('Gagal memuat metadata grup WAGate untuk ' + sessId + ': ' + err);
      }
    }
    Object.keys(sessionMap).forEach(function (gid) {
      if (!result[gid]) {
        result[gid] = sessionMap[gid];
      }
    });
  });
  return result;
}

function handleWAGateListWebhooks_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  const sessionId = String((payload && payload.sessionId) || '').trim();
  if (sessionId && !isValidWAGateSessionId_(sessionId)) {
    return { status: 'error', message: 'ID Perangkat WA tidak valid.' };
  }
  const path = sessionId ? '/webhook/list?sessionId=' + encodeURIComponent(sessionId) : '/webhook/list';
  const res = callWAGateApi_(config, 'GET', path);
  if (!res.ok) {
    return { status: 'error', message: res.message };
  }
  const d = (res.body && res.body.data) || {};
  return {
    status: 'success',
    message: 'Daftar webhook WAGate dimuat.',
    data: {
      multiWebhookSupported: d.multiWebhookSupported !== false,
      totalActiveWebhookUrls: Number(d.totalActiveWebhookUrls) || 0,
      deviceWebhooks: Array.isArray(d.deviceWebhooks) ? d.deviceWebhooks : [],
      appWebhooks: Array.isArray(d.appWebhooks) ? d.appWebhooks : []
    }
  };
}

function handleWAGateRegisterWebhook_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  const webhookUrl = String(payload.webhookUrl || '').trim();
  if (!isSafeExternalHttpUrl_(webhookUrl, { requireHttps: true, blockPrivateHosts: true })) {
    return { status: 'error', message: 'URL Webhook tidak valid (wajib HTTPS publik).' };
  }
  const sessionId = String(payload.sessionId || '').trim();
  if (sessionId && !isValidWAGateSessionId_(sessionId)) {
    return { status: 'error', message: 'ID Perangkat WA tidak valid.' };
  }
  const reqBody = {
    appName: sanitizeTextInput_(payload.appName || (config.appBrandName || 'DAIKITA — Dakwah Pelosok'), 80, false),
    webhookUrl: webhookUrl,
    target: payload.target === 'device' ? 'device' : 'app',
    isActive: true
  };
  if (sessionId) reqBody.sessionId = sessionId;

  const res = callWAGateApi_(config, 'POST', '/webhook/register', reqBody);
  return {
    status: res.ok ? 'success' : 'error',
    message: res.ok ? 'Webhook Obrolan WA berhasil didaftarkan di WAGate.' : res.message,
    data: res.body && res.body.data ? res.body.data : null
  };
}

function handleWAGateTestWebhook_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  const webhookUrl = String(payload.webhookUrl || '').trim();
  if (!isSafeExternalHttpUrl_(webhookUrl, { requireHttps: true, blockPrivateHosts: true })) {
    return { status: 'error', message: 'URL Webhook tidak valid (wajib HTTPS publik).' };
  }
  const reqBody = { webhookUrl: webhookUrl };
  const sessionId = String(payload.sessionId || '').trim();
  if (sessionId && isValidWAGateSessionId_(sessionId)) {
    reqBody.sessionId = sessionId;
  }
  const res = callWAGateApi_(config, 'POST', '/webhook/test', reqBody);
  return {
    status: res.ok ? 'success' : 'error',
    message: res.ok ? 'Uji kirim webhook berhasil diterima.' : res.message
  };
}

function handleWAGateDeleteWebhook_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  const webhookId = String(payload.webhookId || '').trim();
  if (!webhookId || !/^[a-zA-Z0-9_-]{2,80}$/.test(webhookId)) {
    return { status: 'error', message: 'ID Webhook tidak valid.' };
  }
  const res = callWAGateApi_(config, 'DELETE', '/webhook/' + encodeURIComponent(webhookId));
  return {
    status: res.ok ? 'success' : 'error',
    message: res.ok ? 'Webhook berhasil dihapus.' : res.message
  };
}

function appendObrolanWaRow_(ss, entry) {
  let sheet = ss.getSheetByName(SHEET_NAMES.OBROLAN_WA);
  if (!sheet) {
    sheet = ensureSheetWithHeaders_(ss, SHEET_NAMES.OBROLAN_WA, HEADERS.Obrolan_WA, {
      textHeaders: HEADERS.Obrolan_WA
    });
  }
  const now = new Date();
  const idPesan =
    entry.idPesan ||
    'CHT-' + Utilities.formatDate(now, TIMEZONE, 'yyMMddHHmmss') + '-' + ('000' + Math.floor(Math.random() * 1000)).slice(-3);
  const waktu = entry.waktu || formatTimestamp_(now);

  appendRowByHeaderMap_(sheet, {
    ID_Pesan: idPesan,
    Message_ID: String(entry.messageId || '').substring(0, 120),
    Session_ID: String(entry.sessionId || '').substring(0, 80),
    Nama_Perangkat: sanitizeTextInput_(entry.deviceName || '', 80, false),
    Chat_JID: String(entry.chatJid || '').substring(0, 120),
    No_WA: String(entry.noWa || '').substring(0, 64),
    Nama_Kontak: sanitizeTextInput_(entry.contactName || '', 100, false),
    Is_Group: entry.isGroup ? 'Ya' : 'Tidak',
    Arah: entry.direction === 'out' ? 'Keluar' : 'Masuk',
    Tipe_Pesan: String(entry.msgType || 'text').substring(0, 40),
    Isi_Pesan: sanitizeTextInput_(entry.text || '', 4000, true),
    Media_Url: String(entry.mediaUrl || '').substring(0, 500),
    Waktu: waktu,
    Dikirim_Oleh: sanitizeTextInput_(entry.sentBy || '', 80, false),
    Status: String(entry.status || (entry.direction === 'out' ? 'Terkirim' : 'Diterima')).substring(0, 40)
  }, HEADERS.Obrolan_WA, []);

  return {
    idPesan: idPesan,
    messageId: String(entry.messageId || ''),
    sessionId: String(entry.sessionId || ''),
    deviceName: String(entry.deviceName || ''),
    chatJid: String(entry.chatJid || ''),
    noWa: String(entry.noWa || ''),
    contactName: String(entry.contactName || ''),
    isGroup: Boolean(entry.isGroup),
    direction: entry.direction === 'out' ? 'out' : 'in',
    msgType: String(entry.msgType || 'text'),
    text: String(entry.text || ''),
    mediaUrl: String(entry.mediaUrl || ''),
    waktu: waktu,
    sentBy: String(entry.sentBy || ''),
    status: String(entry.status || (entry.direction === 'out' ? 'Terkirim' : 'Diterima'))
  };
}

function handleWAGateGetChats_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  if (!isMenuAllowedForAdmin_(adminUser, config, 'obrolan_wa')) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak memiliki izin akses untuk menu Obrolan WA.' };
  }
  const sheet = ss.getSheetByName(SHEET_NAMES.OBROLAN_WA);
  if (!sheet || sheet.getLastRow() <= 1) {
    return { status: 'success', message: 'Belum ada riwayat obrolan WA.', data: { messages: [] } };
  }

  const filterSession = String((payload && payload.sessionId) || '').trim();
  if (filterSession && !isValidWAGateSessionId_(filterSession)) {
    return { status: 'error', message: 'ID Perangkat WA tidak valid.' };
  }
  if (filterSession && !isSessionAllowedForAdmin_(adminUser, filterSession)) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Anda tidak diizinkan melihat obrolan dari perangkat ini.' };
  }

  const isSuperAdmin = adminUser && adminUser.role === 'Super Admin';
  const allowedSessions =
    !isSuperAdmin && adminUser && Array.isArray(adminUser.allowedWaSessions) && adminUser.allowedWaSessions.length > 0
      ? adminUser.allowedWaSessions
      : null;

  const limit = Math.max(50, Math.min(2000, Number(payload && payload.limit) || 1000));
  const rawRows = readSheetAsObjects_(sheet);
  const customNameMap = loadWAGateDeviceNamesMap_(ss);
  const messages = [];
  const sessionsForGroupLookup = [];
  const seenGroupSessions = {};

  if (filterSession) {
    seenGroupSessions[filterSession] = true;
    sessionsForGroupLookup.push(filterSession);
  }

  for (let i = rawRows.length - 1; i >= 0 && messages.length < limit; i--) {
    const row = rawRows[i];
    const sess = String(row.Session_ID || '').trim();
    if (filterSession && sess && sess !== filterSession) continue;
    if (allowedSessions && sess && allowedSessions.indexOf(sess) === -1) continue;

    const arahRaw = String(row.Arah || '').trim().toLowerCase();
    const isOut = arahRaw === 'keluar' || arahRaw === 'out';
    const chatJidVal = String(row.Chat_JID || '').trim();
    const isGroup = String(row.Is_Group || '').trim().toLowerCase() === 'ya' || chatJidVal.indexOf('@g.us') !== -1;
    const mappedDeviceName = sess && customNameMap[sess] ? String(customNameMap[sess]).trim() : '';

    if (isGroup && sess && !seenGroupSessions[sess]) {
      seenGroupSessions[sess] = true;
      sessionsForGroupLookup.push(sess);
    }

    messages.push({
      idPesan: String(row.ID_Pesan || ('CHT-' + i)),
      messageId: String(row.Message_ID || ''),
      sessionId: sess,
      deviceName: mappedDeviceName || String(row.Nama_Perangkat || sess || ''),
      chatJid: chatJidVal,
      noWa: String(row.No_WA || ''),
      contactName: String(row.Nama_Kontak || row.No_WA || ''),
      avatarUrl: '',
      isGroup: isGroup,
      direction: isOut ? 'out' : 'in',
      msgType: String(row.Tipe_Pesan || 'text'),
      text: String(row.Isi_Pesan || ''),
      mediaUrl: String(row.Media_Url || ''),
      waktu: formatCellDateString_(row.Waktu),
      sentBy: String(row.Dikirim_Oleh || ''),
      status: String(row.Status || (isOut ? 'Terkirim' : 'Diterima'))
    });
  }

  // Perkaya nama asli & foto profil grup WhatsApp dari metadata WAGate (cached 15 menit)
  const hasGroupMessage = messages.some(function (m) { return m.isGroup; });
  if (hasGroupMessage && config.waProvider === 'wagate') {
    if (sessionsForGroupLookup.length === 0) {
      if (allowedSessions && allowedSessions.length > 0) {
        allowedSessions.forEach(function (s) { sessionsForGroupLookup.push(s); });
      } else if (config.wagateDefaultSessionId) {
        sessionsForGroupLookup.push(config.wagateDefaultSessionId);
      }
    }
    const groupMetaMap = getWAGateGroupMetadataMap_(config, sessionsForGroupLookup);
    for (let j = 0; j < messages.length; j++) {
      const m = messages[j];
      if (!m.isGroup) continue;
      const key = String(m.chatJid || '').trim().toLowerCase();
      const meta = groupMetaMap[key];
      if (meta) {
        if (meta.subject) m.contactName = meta.subject;
        if (meta.avatarUrl) m.avatarUrl = meta.avatarUrl;
      }
    }
  }

  messages.reverse();
  return {
    status: 'success',
    message: messages.length + ' pesan obrolan dimuat.',
    data: { messages: messages }
  };
}

function handleWAGateSendChat_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  if (!isMenuAllowedForAdmin_(adminUser, config, 'obrolan_wa')) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak memiliki izin akses untuk menu Obrolan WA.' };
  }
  if (!hasActiveWaCredentials_(config)) {
    return { status: 'error', message: 'Kredensial gateway WA (ReChat / WAGate) belum diatur di Pengaturan.' };
  }

  const rawTo = String(payload.to || '').trim();
  const messageText = String(payload.message || payload.messageText || '').trim();
  const mediaUrl = String(payload.mediaUrl || '').trim();
  const quotedMsgId = String(payload.quotedMsgId || '').trim();
  const isGroup = Boolean(payload.isGroup) || rawTo.indexOf('@g.us') !== -1;
  const tagAll = Boolean(payload.tagAll);
  const contactName = sanitizeTextInput_(payload.contactName || '', 100, false);

  if (!rawTo) {
    return { status: 'error', message: 'Tujuan WhatsApp wajib diisi.' };
  }
  if (!messageText && !mediaUrl) {
    return { status: 'error', message: 'Isi pesan atau lampiran media tidak boleh kosong.' };
  }
  if (messageText.length > 4000) {
    return { status: 'error', message: 'Panjang pesan maksimal 4.000 karakter.' };
  }
  if (quotedMsgId && !isValidWaMessageId_(quotedMsgId)) {
    return { status: 'error', message: 'ID pesan kutipan (reply) tidak valid.' };
  }

  const requestedSession = String(payload.sessionId || '').trim();
  if (requestedSession && !isValidWAGateSessionId_(requestedSession)) {
    return { status: 'error', message: 'ID Perangkat WA tidak valid.' };
  }
  if (config.waProvider === 'wagate' && !isSessionAllowedForAdmin_(adminUser, requestedSession)) {
    return { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak diizinkan mengirim dari perangkat WA ini.' };
  }
  const effectiveSession =
    config.waProvider === 'wagate'
      ? resolveEffectiveSessionForAdmin_(requestedSession, adminUser, config)
      : '';

  let normalizedTarget = rawTo;
  let chatJid = rawTo;
  let sendRes = null;
  let waReturnedMsg = null;

  if (isGroup) {
    if (!/^[0-9A-Za-z._-]{5,80}@g\.us$/.test(rawTo)) {
      return { status: 'error', message: 'Format ID Grup WA tidak valid (contoh: 120363xxxx@g.us).' };
    }
    chatJid = rawTo;
  } else if (rawTo.indexOf('@') !== -1) {
    if (!isValidWaChatJid_(rawTo)) {
      return { status: 'error', message: 'Format alamat obrolan WhatsApp (JID) tidak valid.' };
    }
    chatJid = rawTo;
    const rawUserPart = rawTo.split('@')[0];
    const waTry = validateAndNormalizeWA_(rawUserPart);
    normalizedTarget = waTry.valid ? waTry.normalized : rawUserPart;
  } else {
    const waCheck = validateAndNormalizeWA_(rawTo);
    if (!waCheck.valid) {
      return { status: 'error', message: waCheck.error };
    }
    normalizedTarget = waCheck.normalized;
    chatJid = normalizedTarget + '@s.whatsapp.net';
  }

  // Untuk mode WAGate teks (termasuk quote reply, grup, maupun @lid): gunakan /api/chat/:sessionId/send agar langsung masuk Inbox WAGate
  if (config.waProvider === 'wagate' && effectiveSession && !mediaUrl && !tagAll) {
    const chatSendBody = {
      jid: chatJid,
      text: messageText
    };
    if (quotedMsgId) {
      chatSendBody.quotedMsgId = quotedMsgId;
    }
    const apiRes = callWAGateApi_(
      config,
      'POST',
      '/api/chat/' + encodeURIComponent(effectiveSession) + '/send',
      chatSendBody
    );
    if (apiRes.ok) {
      waReturnedMsg = (apiRes.body && apiRes.body.data && apiRes.body.data.message) || null;
      sendRes = {
        attempted: true,
        ok: true,
        detail: 'Pesan WA terkirim via WAGate [' + effectiveSession + '].'
      };
    } else if (apiRes.code !== 404) {
      sendRes = {
        attempted: true,
        ok: false,
        detail: apiRes.message || 'Gagal mengirim pesan melalui WAGate.'
      };
    }
  }

  // Fallback atau saat kirim media (QRIS) / Tag All Grup / mode ReChat
  if (!sendRes) {
    if (isGroup) {
      sendRes =
        config.waProvider === 'wagate'
          ? sendWaGroupViaWAGate_(chatJid, messageText, config, mediaUrl, effectiveSession, tagAll)
          : sendWaGroupViaRechat_(chatJid, messageText, config, mediaUrl);
    } else {
      sendRes = sendWaViaRechat_(
        normalizedTarget,
        messageText,
        config,
        mediaUrl,
        '',
        Boolean(mediaUrl),
        effectiveSession
      );
    }
  }

  if (!sendRes.ok) {
    return { status: 'error', message: sendRes.detail || 'Gagal mengirim pesan WA.' };
  }

  const returnedMsgId = waReturnedMsg ? String(waReturnedMsg.msg_id || waReturnedMsg.msgId || '') : '';
  const created = appendObrolanWaRow_(ss, {
    messageId: returnedMsgId,
    sessionId: effectiveSession || (config.waProvider === 'wagate' ? config.wagateDefaultSessionId : 'rechat'),
    deviceName: String(payload.deviceName || effectiveSession || (config.waProvider === 'wagate' ? 'WAGate' : 'ReChat')),
    chatJid: chatJid,
    noWa: normalizedTarget,
    contactName: contactName || normalizedTarget,
    isGroup: isGroup,
    direction: 'out',
    msgType: mediaUrl ? 'image' : 'text',
    text: messageText || '[Media]',
    mediaUrl: mediaUrl,
    sentBy: adminUser ? (adminUser.nama || adminUser.noWa) : 'Admin',
    status: 'Terkirim'
  });
  SpreadsheetApp.flush();

  return {
    status: 'success',
    message: sendRes.detail || 'Pesan WA berhasil dikirim.',
    data: {
      message: created,
      waMessage: waReturnedMsg ? normalizeWAGateChatMessageItem_(waReturnedMsg) : null
    }
  };
}

function parseWebhookTimestamp_(rawTs) {
  if (rawTs === undefined || rawTs === null || rawTs === '') return new Date();
  if (typeof rawTs === 'number' && isFinite(rawTs) && rawTs > 0) {
    // WAGate mengirim Unix timestamp dalam satuan detik (10 digit, < 1e12)
    const ms = rawTs < 1e12 ? rawTs * 1000 : rawTs;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? new Date() : d;
  }
  const str = String(rawTs).trim();
  if (/^\d{9,13}$/.test(str)) {
    const num = Number(str);
    const ms = num < 1e12 ? num * 1000 : num;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? new Date() : d;
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? new Date() : d;
}

function handleWAGateWebhook_(payload, e) {
  let lock = null;
  try {
    const eventName = String((payload && payload.event) || '').trim().toLowerCase();
    if (eventName === 'webhook.test') {
      return {
        ok: true,
        status: 'success',
        message: 'Webhook WAGate DAIKITA aktif dan siap menerima pesan!'
      };
    }

    const rlHook = checkRateLimit_('WEBHOOK_WAGATE', 'global', 180, 60);
    if (!rlHook.allowed) {
      return { status: 'error', code: 'RATE_LIMITED', message: 'Terlalu banyak permintaan webhook.' };
    }

    const expectedSecret = getScriptSecret_(SECRET_PROP_WEBHOOK_SECRET);
    if (expectedSecret) {
      const qParams = (e && e.parameter) ? e.parameter : {};
      const providedSecret = String(
        qParams.webhookToken ||
        qParams.token ||
        (payload && payload.webhookSecret) ||
        (payload && payload.token) ||
        ''
      ).trim();
      if (!providedSecret || !constantTimeEqual_(providedSecret, expectedSecret)) {
        return { status: 'error', code: 'UNAUTHORIZED_WEBHOOK', message: 'Autentikasi webhook tidak valid.' };
      }
    }

    const nestedData =
      payload && payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? payload.data
        : null;
    const msg = nestedData ? Object.assign({}, payload, nestedData) : (payload || {});

    const messageId = String(msg.messageId || msg.message_id || msg.id || '').trim();
    const sessionId = String(msg.sessionId || msg.session_id || msg.deviceId || msg.device_id || '').trim();
    const cache = CacheService.getScriptCache();
    if (messageId) {
      const dedupKey = 'WG_MSG_' + sha256Hex_(sessionId + '|' + messageId).substring(0, 32);
      if (cache.get(dedupKey)) {
        return { ok: true, status: 'success', message: 'Pesan duplikat diabaikan.' };
      }
      cache.put(dedupKey, '1', 600);
    }

    const isFromMe = Boolean(msg.fromMe === true || msg.from_me === true || eventName === 'message.sent');
    const rawFrom = String(msg.from || msg.remoteJid || msg.chatJid || msg.chat || '').trim();
    const rawTo = String(msg.to || '').trim();
    const rawPeer = isFromMe ? (rawTo || rawFrom) : rawFrom;
    const rawSender = String(msg.sender || msg.participant || rawPeer).trim();
    const isGroup = Boolean(msg.isGroup || msg.is_group) || rawPeer.indexOf('@g.us') !== -1;
    const senderDigits = safeNormalizeOrKeep_(rawSender.split('@')[0]);
    const peerDigits = safeNormalizeOrKeep_(rawPeer.split('@')[0]);
    const noWa = isGroup ? (senderDigits || rawPeer) : (peerDigits || senderDigits || rawPeer);
    const chatJid = rawPeer || (noWa ? noWa + '@s.whatsapp.net' : '');
    const rawGroupName = String(msg.groupName || msg.groupSubject || msg.subject || '').trim();
    const rawPushName = String(msg.pushName || msg.push_name || msg.senderName || msg.name || '').trim();
    const senderDisplayName = sanitizeTextInput_(rawPushName || noWa || (isFromMe ? 'WhatsApp' : 'Kontak WA'), 80, false);
    const msgType = String(msg.msgType || msg.msg_type || msg.type || 'text').trim().substring(0, 40);
    const rawText = String(msg.text || msg.message || msg.body || msg.caption || '').trim();
    const textBody = rawText || ('[' + msgType + ']');
    const mediaUrl = String(msg.mediaUrl || msg.media_url || '').trim();
    const waktuStr = formatTimestamp_(parseWebhookTimestamp_(msg.timestamp !== undefined ? msg.timestamp : payload.timestamp));

    lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) {
      return { status: 'error', message: 'Server sedang sibuk memproses pembaruan lain.' };
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const customNameMap = loadWAGateDeviceNamesMap_(ss);
    const resolvedDeviceName =
      (sessionId && customNameMap[sessionId] ? String(customNameMap[sessionId]).trim() : '') ||
      String(msg.deviceName || msg.device_name || sessionId || 'WAGate');

    // Jika pesan dari Grup WA dan payload webhook belum menyertakan nama grup, ambil dari cache metadata grup WAGate
    let resolvedGroupName = rawGroupName;
    if (isGroup && !resolvedGroupName && chatJid) {
      const hookCfg = loadConfigObject_(ss);
      const grpMap = getWAGateGroupMetadataMap_(hookCfg, sessionId ? [sessionId] : []);
      const grpHit = grpMap[chatJid.toLowerCase()];
      if (grpHit && grpHit.subject) {
        resolvedGroupName = grpHit.subject;
      }
    }
    // Untuk grup, JANGAN timpa nama grup dengan nama pengirim (pushName) agar nama grup selalu konsisten
    const contactName = sanitizeTextInput_(
      (isGroup ? (resolvedGroupName || 'Grup WA') : (rawPushName || noWa || 'Kontak WA')),
      100,
      false
    );

    appendObrolanWaRow_(ss, {
      messageId: messageId,
      sessionId: sessionId,
      deviceName: resolvedDeviceName,
      chatJid: chatJid,
      noWa: noWa,
      contactName: contactName,
      isGroup: isGroup,
      direction: isFromMe ? 'out' : 'in',
      msgType: msgType,
      text: textBody,
      mediaUrl: mediaUrl,
      waktu: waktuStr,
      sentBy: isFromMe ? 'HP WhatsApp' : senderDisplayName,
      status: isFromMe ? 'Terkirim' : 'Diterima'
    });

    // Bonus otomatis: jika pesan masuk berasal dari Grup WA Donatur target, tandai pengirim sbg Sudah Bergabung
    if (!isFromMe && isGroup && senderDigits && /^628\d{7,13}$/.test(senderDigits)) {
      const config = loadConfigObject_(ss);
      const targetGroupId = String(config.waGroupId || '').trim().toLowerCase();
      if (targetGroupId && constantTimeEqual_(rawPeer.toLowerCase(), targetGroupId)) {
        const donaturSheet = ss.getSheetByName(SHEET_NAMES.DONATUR);
        if (donaturSheet && donaturSheet.getLastRow() > 1) {
          const idxMap = getHeaderIndexMap_(donaturSheet);
          if (idxMap.No_WA && idxMap.Status_Grup_WA) {
            const colRange = donaturSheet.getRange(2, idxMap.No_WA, donaturSheet.getLastRow() - 1, 1);
            const hit = colRange.createTextFinder(senderDigits).matchEntireCell(true).findNext();
            if (hit) {
              const rowNum = hit.getRow();
              const currVal = normalizeStatusGrup_(donaturSheet.getRange(rowNum, idxMap.Status_Grup_WA).getValue());
              if (currVal !== 'Sudah Bergabung') {
                donaturSheet.getRange(rowNum, idxMap.Status_Grup_WA).setNumberFormat('@').setValue('Sudah Bergabung');
                invalidateDonorLookupCache_(senderDigits);
              }
            }
          }
        }
      }
    }

    SpreadsheetApp.flush();
    return {
      ok: true,
      status: 'success',
      message: 'Pesan webhook WAGate berhasil dicatat ke Obrolan_WA.'
    };
  } catch (err) {
    return {
      status: 'error',
      message: safeClientErrorMessage_(err, 'Gagal memproses webhook WAGate.')
    };
  } finally {
    if (lock) {
      try {
        lock.releaseLock();
      } catch (releaseErr) {
        Logger.log('Gagal melepas lock webhook WAGate: ' + releaseErr);
      }
    }
  }
}

// ============================================================================
// WAGATE LIVE INBOX & RIWAYAT OBROLAN LENGKAP (API /api/chat/:sessionId/*)
// ============================================================================

function isValidWaChatJid_(rawJid) {
  const jid = String(rawJid || '').trim();
  if (!jid || jid.length > 140) return false;
  return /^[0-9A-Za-z._:-]{2,100}@(s\.whatsapp\.net|g\.us|lid|newsletter|broadcast)$/.test(jid);
}

function isValidWaMessageId_(rawId) {
  const id = String(rawId || '').trim();
  if (!id || id.length > 140) return false;
  return /^[0-9A-Za-z._:-]{1,140}$/.test(id);
}

function normalizeUnixTimestampMs_(raw) {
  if (raw === undefined || raw === null || raw === '') return 0;
  if (typeof raw === 'number' && isFinite(raw) && raw > 0) {
    return raw < 1e12 ? Math.round(raw * 1000) : Math.round(raw);
  }
  const s = String(raw).trim();
  if (/^\d{9,14}$/.test(s)) {
    const n = Number(s);
    return n < 1e12 ? Math.round(n * 1000) : Math.round(n);
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? 0 : d.getTime();
}

function getWAGateAvatarCacheKey_(sessionId, jid) {
  return 'WGAV_' + sha256Hex_(String(sessionId || '') + '|' + String(jid || '').toLowerCase()).substring(0, 32);
}

function sanitizeSafeAvatarUrl_(rawUrl) {
  const u = String(rawUrl || '').trim();
  if (!u) return '';
  if (!isSafeExternalHttpUrl_(u, { requireHttps: false, blockPrivateHosts: true })) return '';
  return u;
}

function verifyWAGateChatAccess_(payload, adminUser) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = loadConfigObject_(ss);
  if (!isMenuAllowedForAdmin_(adminUser, config, 'obrolan_wa')) {
    return {
      ok: false,
      response: { status: 'error', code: 'FORBIDDEN', message: 'Akun Anda tidak memiliki izin akses untuk menu Obrolan WA.' }
    };
  }
  if (config.waProvider !== 'wagate') {
    return {
      ok: false,
      response: { status: 'error', code: 'NOT_WAGATE', message: 'Fitur Obrolan WA langsung hanya tersedia saat metode koneksi WAGate aktif.' }
    };
  }
  if (!normalizeWAGateToken_(config.wagateApiToken)) {
    return {
      ok: false,
      response: { status: 'error', message: 'Token koneksi WAGate belum diatur oleh Super Admin.' }
    };
  }
  const requestedSession = String((payload && payload.sessionId) || '').trim();
  if (requestedSession && !isValidWAGateSessionId_(requestedSession)) {
    return {
      ok: false,
      response: { status: 'error', message: 'ID Perangkat WA tidak valid.' }
    };
  }
  if (requestedSession && !isSessionAllowedForAdmin_(adminUser, requestedSession)) {
    return {
      ok: false,
      response: { status: 'error', code: 'FORBIDDEN', message: 'Anda tidak memiliki izin mengakses obrolan perangkat WA ini.' }
    };
  }
  const effectiveSession = resolveEffectiveSessionForAdmin_(requestedSession, adminUser, config);
  if (!effectiveSession) {
    return {
      ok: false,
      response: { status: 'error', message: 'Belum ada perangkat WhatsApp yang dipilih atau terhubung.' }
    };
  }
  return {
    ok: true,
    ss: ss,
    config: config,
    sessionId: effectiveSession
  };
}

function parseWAGateMessageReactions_(rawReactions) {
  let obj = rawReactions;
  if (!obj) return {};
  if (typeof obj === 'string') {
    const trimmed = obj.trim();
    if (!trimmed) return {};
    try {
      obj = JSON.parse(trimmed);
    } catch (e) {
      return {};
    }
  }
  const out = {};
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const item = obj[i];
      if (!item || typeof item !== 'object') continue;
      const emoji = String(item.emoji || item.reaction || item.text || '').trim();
      const sender = String(item.sender || item.from || item.jid || ('r' + i)).trim();
      if (emoji) out[sender] = emoji;
    }
    return out;
  }
  if (typeof obj === 'object') {
    const keys = Object.keys(obj);
    for (let k = 0; k < keys.length; k++) {
      const key = keys[k];
      const val = obj[key];
      if (typeof val === 'string' && val.trim()) {
        out[key] = val.trim();
      } else if (val && typeof val === 'object' && val.emoji) {
        out[key] = String(val.emoji).trim();
      }
    }
  }
  return out;
}

function normalizeWAGateChatMessageItem_(raw) {
  const m = raw && typeof raw === 'object' ? raw : {};
  const msgId = String(m.msg_id || m.msgId || m.id || '').trim();
  const numId = Number(m.id);
  const fromMe = Boolean(m.from_me === 1 || m.from_me === true || m.fromMe === true || m.fromMe === 1);
  const hasMedia = Boolean(m.has_media === 1 || m.has_media === true || m.hasMedia === true || m.hasMedia === 1);
  const isEdited = Boolean(m.is_edited === 1 || m.is_edited === true || m.isEdited === true);
  const isDeleted = Boolean(m.is_deleted === 1 || m.is_deleted === true || m.isDeleted === true);
  const quotedObj = m.quoted && typeof m.quoted === 'object' ? m.quoted : null;
  const quotedMsgId = String(
    m.quoted_msg_id || m.quotedMsgId || (quotedObj && (quotedObj.msg_id || quotedObj.msgId || quotedObj.id)) || ''
  ).trim();
  const quotedBody = String(
    m.quoted_body || m.quoted_text || m.quotedText || m.quotedBody || (quotedObj && (quotedObj.body || quotedObj.text)) || ''
  );
  const quotedSender = String(
    m.quoted_sender || m.quoted_sender_name || m.quotedSender || m.quotedSenderName || (quotedObj && (quotedObj.sender_name || quotedObj.senderName || quotedObj.sender)) || ''
  ).trim();
  const rawMediaUrl = String(m.media_url || m.mediaUrl || '').trim();

  return {
    id: isFinite(numId) && numId > 0 ? numId : 0,
    msgId: msgId,
    jid: String(m.jid || m.chat_jid || m.chatJid || '').trim(),
    fromMe: fromMe,
    senderJid: String(m.sender_jid || m.senderJid || m.participant || '').trim(),
    senderName: String(m.sender_name || m.senderName || m.push_name || m.pushName || '').trim(),
    msgType: String(m.msg_type || m.msgType || m.type || 'text').trim(),
    body: String(m.body !== undefined && m.body !== null ? m.body : (m.text || m.caption || '')),
    hasMedia: hasMedia,
    mediaUrl: sanitizeSafeAvatarUrl_(rawMediaUrl),
    mediaMime: String(m.media_mime || m.mediaMime || m.mimetype || '').trim(),
    mediaFilename: String(m.media_filename || m.mediaFilename || m.file_name || m.fileName || '').trim(),
    status: String(m.status || (fromMe ? 'sent' : 'received')).trim(),
    timestampMs: normalizeUnixTimestampMs_(m.timestamp !== undefined ? m.timestamp : (m.ts || m.created_at)),
    quotedMsgId: quotedMsgId,
    quotedBody: quotedBody,
    quotedSender: quotedSender,
    reactions: parseWAGateMessageReactions_(m.reactions || m.reactions_json),
    isEdited: isEdited,
    isDeleted: isDeleted
  };
}

function handleWAGateChatList_(payload, adminUser) {
  const access = verifyWAGateChatAccess_(payload, adminUser);
  if (!access.ok) return access.response;

  const allowedFilters = { all: true, unread: true, groups: true, archived: true };
  const rawFilter = String((payload && payload.filter) || 'all').trim().toLowerCase();
  const filter = allowedFilters[rawFilter] ? rawFilter : 'all';
  const search = sanitizeTextInput_((payload && payload.search) || '', 120, false);
  const page = Math.max(1, Math.min(200, Number(payload && payload.page) || 1));
  const pageSize = Math.max(10, Math.min(100, Number(payload && payload.pageSize) || 60));
  const includeCounts = Boolean(payload && payload.includeCounts) && page === 1 && !search;

  const qs =
    'filter=' + encodeURIComponent(filter) +
    '&search=' + encodeURIComponent(search) +
    '&page=' + encodeURIComponent(String(page)) +
    '&pageSize=' + encodeURIComponent(String(pageSize));
  const mainPath = '/api/chat/' + encodeURIComponent(access.sessionId) + '/chats?' + qs;

  const res = callWAGateApi_(access.config, 'GET', mainPath);
  if (!res.ok) {
    return { status: 'error', message: res.message || 'Gagal memuat daftar obrolan WA.' };
  }

  const data = (res.body && res.body.data) || {};
  const rawItems = Array.isArray(data.items) ? data.items : (Array.isArray(data) ? data : []);
  const cache = CacheService.getScriptCache();
  const items = [];

  for (let i = 0; i < rawItems.length; i++) {
    const it = rawItems[i] || {};
    const jid = String(it.jid || it.chat_jid || '').trim();
    if (!jid) continue;
    const isGroup = Boolean(it.is_group === 1 || it.is_group === true || it.isGroup === true || jid.indexOf('@g.us') !== -1);
    let avatarUrl = sanitizeSafeAvatarUrl_(it.avatar_url || it.avatarUrl || '');
    if (!avatarUrl) {
      const cached = cache.get(getWAGateAvatarCacheKey_(access.sessionId, jid));
      if (cached && cached !== 'NONE') {
        avatarUrl = cached;
      }
    }
    const rawLastTs = it.last_message_ts !== undefined ? it.last_message_ts : (it.lastMessageTs || it.timestamp || 0);
    items.push({
      jid: jid,
      name: String(it.name || it.subject || it.phone || jid.split('@')[0] || '').trim(),
      phone: String(it.phone || (isGroup ? '' : jid.split('@')[0]) || '').trim(),
      isGroup: isGroup,
      lastMessage: String(it.last_message !== undefined && it.last_message !== null ? it.last_message : (it.lastMessage || '')),
      lastMessageTs: normalizeUnixTimestampMs_(rawLastTs),
      lastMessageFromMe: Boolean(it.last_message_from_me === 1 || it.last_message_from_me === true || it.lastMessageFromMe === true),
      lastMessageSender: String(it.last_message_sender || it.lastMessageSender || '').trim(),
      lastMessageStatus: String(it.last_message_status || it.lastMessageStatus || '').trim(),
      unreadCount: Math.max(0, Number(it.unread_count !== undefined ? it.unread_count : (it.unreadCount || 0)) || 0),
      isPinned: Boolean(it.is_pinned === 1 || it.is_pinned === true || it.isPinned === true),
      isArchived: Boolean(it.is_archived === 1 || it.is_archived === true || it.isArchived === true),
      isMuted: Boolean(it.is_muted === 1 || it.is_muted === true || it.isMuted === true),
      avatarUrl: avatarUrl
    });
  }

  const total = Number(data.total !== undefined ? data.total : items.length) || 0;
  let counts = null;
  if (includeCounts) {
    counts = { all: 0, unread: 0, groups: 0, archived: 0 };
    counts[filter] = total;
    const token = normalizeWAGateToken_(access.config.wagateApiToken);
    const baseUrl = String(access.config.wagateBaseUrl || DEFAULT_WAGATE_BASE_URL).trim().replace(/\/+$/, '');
    const countFilters = ['all', 'unread', 'groups', 'archived'].filter(function (f) { return f !== filter; });
    try {
      const reqs = countFilters.map(function (f) {
        return {
          url: baseUrl + '/api/chat/' + encodeURIComponent(access.sessionId) + '/chats?filter=' + f + '&page=1&pageSize=1',
          method: 'get',
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          muteHttpExceptions: true
        };
      });
      const responses = UrlFetchApp.fetchAll(reqs);
      for (let r = 0; r < responses.length; r++) {
        const resp = responses[r];
        if (resp.getResponseCode() >= 200 && resp.getResponseCode() < 300) {
          const parsed = JSON.parse(resp.getContentText() || '{}');
          if (parsed && parsed.data && typeof parsed.data.total === 'number') {
            counts[countFilters[r]] = parsed.data.total;
          }
        }
      }
    } catch (e) {
      Logger.log('Info hitung filter obrolan WAGate: ' + e);
    }
  }

  return {
    status: 'success',
    message: items.length + ' obrolan dimuat.',
    data: {
      sessionId: access.sessionId,
      items: items,
      total: total,
      page: Number(data.page) || page,
      pageSize: Number(data.pageSize) || pageSize,
      hasMore: Boolean(data.hasMore),
      counts: counts
    }
  };
}

function handleWAGateChatMessages_(payload, adminUser) {
  const access = verifyWAGateChatAccess_(payload, adminUser);
  if (!access.ok) return access.response;

  const jid = String((payload && payload.jid) || '').trim();
  if (!isValidWaChatJid_(jid)) {
    return { status: 'error', message: 'JID obrolan WhatsApp tidak valid.' };
  }
  const limit = Math.max(10, Math.min(200, Number(payload && payload.limit) || 80));
  const beforeId = Math.max(0, Number(payload && payload.beforeId) || 0);
  const search = sanitizeTextInput_((payload && payload.search) || '', 120, false);

  let qs = 'limit=' + encodeURIComponent(String(limit));
  if (beforeId > 0) qs += '&beforeId=' + encodeURIComponent(String(beforeId));
  if (search) qs += '&search=' + encodeURIComponent(search);

  const path = '/api/chat/' + encodeURIComponent(access.sessionId) + '/messages/' + encodeURIComponent(jid) + '?' + qs;
  const res = callWAGateApi_(access.config, 'GET', path);
  if (!res.ok) {
    return { status: 'error', message: res.message || 'Gagal memuat riwayat pesan obrolan.' };
  }

  const data = (res.body && res.body.data) || {};
  const rawItems = Array.isArray(data.items) ? data.items : (Array.isArray(data) ? data : []);
  const items = rawItems.map(normalizeWAGateChatMessageItem_);

  // Pastikan urutan kronologis (lama -> baru) berdasarkan timestamp / id
  items.sort(function (a, b) {
    if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs;
    return a.id - b.id;
  });

  return {
    status: 'success',
    message: items.length + ' pesan dimuat.',
    data: {
      sessionId: access.sessionId,
      jid: jid,
      items: items,
      hasMore: Boolean(data.hasMore),
      oldestId: Number(data.oldestId) || (items.length > 0 ? items[0].id : 0)
    }
  };
}

function handleWAGateChatLoadOlder_(payload, adminUser) {
  const access = verifyWAGateChatAccess_(payload, adminUser);
  if (!access.ok) return access.response;

  const jid = String((payload && payload.jid) || '').trim();
  if (!isValidWaChatJid_(jid)) {
    return { status: 'error', message: 'JID obrolan WhatsApp tidak valid.' };
  }

  const path = '/api/chat/' + encodeURIComponent(access.sessionId) + '/messages/' + encodeURIComponent(jid) + '/load-older';
  const res = callWAGateApi_(access.config, 'POST', path, {});
  if (!res.ok) {
    return { status: 'error', message: res.message || 'Gagal meminta riwayat pesan lama dari ponsel WhatsApp.' };
  }
  const d = (res.body && res.body.data) || {};
  return {
    status: 'success',
    message: String(d.message || 'Permintaan riwayat pesan lama dikirim ke ponsel WhatsApp Anda.'),
    data: {
      requested: Boolean(d.requested !== false),
      message: String(d.message || 'Permintaan riwayat pesan lama dikirim ke ponsel WhatsApp Anda.')
    }
  };
}

function handleWAGateChatAvatars_(payload, adminUser) {
  const access = verifyWAGateChatAccess_(payload, adminUser);
  if (!access.ok) return access.response;

  const rawJids = Array.isArray(payload && payload.jids) ? payload.jids : [];
  const validJids = [];
  const seen = {};
  for (let i = 0; i < rawJids.length && validJids.length < 30; i++) {
    const j = String(rawJids[i] || '').trim();
    if (!isValidWaChatJid_(j) || seen[j]) continue;
    seen[j] = true;
    validJids.push(j);
  }

  const avatars = {};
  if (validJids.length === 0) {
    return { status: 'success', message: 'Tidak ada avatar untuk dimuat.', data: { avatars: avatars } };
  }

  const cache = CacheService.getScriptCache();
  const toFetch = [];
  for (let i = 0; i < validJids.length; i++) {
    const jid = validJids[i];
    const cached = cache.get(getWAGateAvatarCacheKey_(access.sessionId, jid));
    if (cached !== null) {
      if (cached !== 'NONE') avatars[jid] = cached;
    } else {
      toFetch.push(jid);
    }
  }

  if (toFetch.length > 0) {
    const token = normalizeWAGateToken_(access.config.wagateApiToken);
    const baseUrl = String(access.config.wagateBaseUrl || DEFAULT_WAGATE_BASE_URL).trim().replace(/\/+$/, '');
    if (isSafeExternalHttpUrl_(baseUrl, { requireHttps: true, blockPrivateHosts: true })) {
      const reqs = toFetch.map(function (jid) {
        return {
          url: baseUrl + '/api/chat/' + encodeURIComponent(access.sessionId) + '/avatar/' + encodeURIComponent(jid),
          method: 'get',
          headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
          muteHttpExceptions: true
        };
      });
      try {
        const responses = UrlFetchApp.fetchAll(reqs);
        for (let r = 0; r < responses.length; r++) {
          const jid = toFetch[r];
          const resp = responses[r];
          const cacheKey = getWAGateAvatarCacheKey_(access.sessionId, jid);
          let foundUrl = '';
          if (resp.getResponseCode() >= 200 && resp.getResponseCode() < 300) {
            try {
              const parsed = JSON.parse(resp.getContentText() || '{}');
              const rawUrl = (parsed && parsed.data && (parsed.data.url || parsed.data.avatarUrl)) || '';
              foundUrl = sanitizeSafeAvatarUrl_(rawUrl);
            } catch (e) {
              foundUrl = '';
            }
          }
          if (foundUrl) {
            avatars[jid] = foundUrl;
            try { cache.put(cacheKey, foundUrl, 3600); } catch (ce) {}
          } else {
            try { cache.put(cacheKey, 'NONE', 600); } catch (ce) {}
          }
        }
      } catch (err) {
        Logger.log('Gagal batch fetch avatar WAGate: ' + err);
      }
    }
  }

  return {
    status: 'success',
    message: Object.keys(avatars).length + ' foto profil dimuat.',
    data: { avatars: avatars }
  };
}

function handleWAGateChatInfo_(payload, adminUser) {
  const access = verifyWAGateChatAccess_(payload, adminUser);
  if (!access.ok) return access.response;

  const jid = String((payload && payload.jid) || '').trim();
  if (!isValidWaChatJid_(jid)) {
    return { status: 'error', message: 'JID obrolan WhatsApp tidak valid.' };
  }

  const path = '/api/chat/' + encodeURIComponent(access.sessionId) + '/info/' + encodeURIComponent(jid);
  const res = callWAGateApi_(access.config, 'GET', path);
  if (!res.ok) {
    return { status: 'error', message: res.message || 'Gagal memuat detail kontak/grup WA.' };
  }

  const d = (res.body && res.body.data) || {};
  const isGroup = Boolean(d.isGroup || d.is_group || jid.indexOf('@g.us') !== -1);
  const rawParticipants = Array.isArray(d.participants) ? d.participants : [];
  const participants = rawParticipants.map(function (p) {
    const pObj = p && typeof p === 'object' ? p : { id: String(p || '') };
    const pJid = String(pObj.jid || pObj.id || '').trim();
    const adminFlag = String(pObj.admin || pObj.role || '').toLowerCase();
    return {
      jid: pJid,
      phone: String(pObj.phone || pJid.split('@')[0] || '').trim(),
      name: String(pObj.name || pObj.pushName || pObj.notify || pObj.phone || pJid.split('@')[0] || '').trim(),
      isSuperAdmin: Boolean(pObj.isSuperAdmin || adminFlag === 'superadmin'),
      isAdmin: Boolean(pObj.isAdmin || pObj.isSuperAdmin || adminFlag === 'admin' || adminFlag === 'superadmin')
    };
  });

  const avatarUrl = sanitizeSafeAvatarUrl_(d.avatarUrl || d.avatar_url || d.url || '');
  if (avatarUrl) {
    try {
      CacheService.getScriptCache().put(getWAGateAvatarCacheKey_(access.sessionId, jid), avatarUrl, 3600);
    } catch (ce) {}
  }

  return {
    status: 'success',
    message: 'Info obrolan dimuat.',
    data: {
      jid: String(d.jid || jid),
      isGroup: isGroup,
      name: String(d.name || d.subject || jid.split('@')[0] || '').trim(),
      phone: String(d.phone || (isGroup ? '' : jid.split('@')[0]) || '').trim(),
      avatarUrl: avatarUrl,
      about: String(d.about || d.status || '').trim(),
      description: String(d.description || d.desc || '').trim(),
      creation: normalizeUnixTimestampMs_(d.creation || d.createdAt || 0),
      participantCount: Number(d.participantCount || d.size || participants.length) || participants.length,
      participants: participants
    }
  };
}

function handleWAGateChatMedia_(payload, adminUser) {
  const access = verifyWAGateChatAccess_(payload, adminUser);
  if (!access.ok) return access.response;

  const msgId = String((payload && payload.msgId) || '').trim();
  const jid = String((payload && payload.jid) || '').trim();
  if (!isValidWaMessageId_(msgId)) {
    return { status: 'error', message: 'ID pesan media tidak valid.' };
  }
  if (jid && !isValidWaChatJid_(jid)) {
    return { status: 'error', message: 'JID obrolan media tidak valid.' };
  }

  const token = normalizeWAGateToken_(access.config.wagateApiToken);
  const baseUrl = String(access.config.wagateBaseUrl || DEFAULT_WAGATE_BASE_URL).trim().replace(/\/+$/, '');
  if (!isSafeExternalHttpUrl_(baseUrl, { requireHttps: true, blockPrivateHosts: true })) {
    return { status: 'error', message: 'URL Server WAGate tidak valid.' };
  }

  let url = baseUrl + '/api/chat/' + encodeURIComponent(access.sessionId) + '/media/' + encodeURIComponent(msgId);
  if (jid) url += '?jid=' + encodeURIComponent(jid);

  try {
    const resp = UrlFetchApp.fetch(url, {
      method: 'get',
      headers: { Authorization: 'Bearer ' + token },
      muteHttpExceptions: true
    });
    const code = resp.getResponseCode();
    if (code < 200 || code >= 300) {
      return { status: 'error', message: 'Media tidak tersedia atau sudah kedaluwarsa (HTTP ' + code + ').' };
    }
    const blob = resp.getBlob();
    const bytes = blob.getBytes();
    const maxBytes = 4.5 * 1024 * 1024;
    if (bytes.length > maxBytes) {
      return {
        status: 'error',
        message: 'Ukuran berkas media terlalu besar (> 4,5 MB) untuk pratinjau langsung.'
      };
    }
    const headers = resp.getHeaders() || {};
    const rawContentType = String(headers['Content-Type'] || headers['content-type'] || blob.getContentType() || 'application/octet-stream')
      .split(';')[0]
      .trim();
    const mimeType = /^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/i.test(rawContentType) ? rawContentType : 'application/octet-stream';
    const b64 = Utilities.base64Encode(bytes);
    return {
      status: 'success',
      message: 'Media berhasil dimuat.',
      data: {
        dataUrl: 'data:' + mimeType + ';base64,' + b64,
        mimeType: mimeType,
        fileName: String(blob.getName() || ('media-' + msgId)),
        sizeBytes: bytes.length
      }
    };
  } catch (err) {
    return {
      status: 'error',
      message: safeClientErrorMessage_(err, 'Gagal mengunduh media pesan WA.')
    };
  }
}

function handleWAGateChatSyncGroups_(payload, adminUser) {
  const access = verifyWAGateChatAccess_(payload, adminUser);
  if (!access.ok) return access.response;

  const path = '/api/chat/' + encodeURIComponent(access.sessionId) + '/sync-groups';
  const res = callWAGateApi_(access.config, 'POST', path, {});
  if (!res.ok) {
    return { status: 'error', message: res.message || 'Gagal menyinkronkan daftar grup & kontak WhatsApp.' };
  }
  const d = (res.body && res.body.data) || {};
  return {
    status: 'success',
    message:
      'Sinkronisasi selesai: ' +
      (Number(d.syncedGroups) || 0) +
      ' grup dan ' +
      (Number(d.syncedContacts) || 0) +
      ' kontak diperbarui.',
    data: {
      synced: Number(d.synced) || 0,
      syncedGroups: Number(d.syncedGroups) || 0,
      syncedContacts: Number(d.syncedContacts) || 0
    }
  };
}

function handleWAGateChatRead_(payload, adminUser) {
  const access = verifyWAGateChatAccess_(payload, adminUser);
  if (!access.ok) return access.response;

  const jid = String((payload && payload.jid) || '').trim();
  if (!isValidWaChatJid_(jid)) {
    return { status: 'error', message: 'JID obrolan tidak valid.' };
  }

  const path = '/api/chat/' + encodeURIComponent(access.sessionId) + '/read/' + encodeURIComponent(jid);
  const res = callWAGateApi_(access.config, 'POST', path, {});
  if (!res.ok) {
    return { status: 'error', message: res.message || 'Gagal menandai obrolan sudah dibaca.' };
  }
  return {
    status: 'success',
    message: 'Obrolan ditandai sudah dibaca.',
    data: { jid: jid, unreadCount: 0 }
  };
}

function handleWAGateChatPatch_(payload, adminUser) {
  const access = verifyWAGateChatAccess_(payload, adminUser);
  if (!access.ok) return access.response;

  const jid = String((payload && payload.jid) || '').trim();
  if (!isValidWaChatJid_(jid)) {
    return { status: 'error', message: 'JID obrolan tidak valid.' };
  }

  const body = {};
  if (typeof payload.isPinned === 'boolean') body.isPinned = payload.isPinned;
  if (typeof payload.isArchived === 'boolean') body.isArchived = payload.isArchived;
  if (typeof payload.isMuted === 'boolean') body.isMuted = payload.isMuted;

  if (Object.keys(body).length === 0) {
    return { status: 'error', message: 'Tidak ada perubahan status obrolan yang dikirim.' };
  }

  const path = '/api/chat/' + encodeURIComponent(access.sessionId) + '/chats/' + encodeURIComponent(jid);
  const res = callWAGateApi_(access.config, 'PATCH', path, body);
  if (!res.ok) {
    return { status: 'error', message: res.message || 'Gagal memperbarui status obrolan.' };
  }
  const chat = (res.body && res.body.data && res.body.data.chat) || {};
  return {
    status: 'success',
    message: 'Status obrolan diperbarui.',
    data: {
      jid: jid,
      isPinned: Boolean(chat.is_pinned === 1 || chat.is_pinned === true || body.isPinned),
      isArchived: Boolean(chat.is_archived === 1 || chat.is_archived === true || body.isArchived),
      isMuted: Boolean(chat.is_muted === 1 || chat.is_muted === true || body.isMuted)
    }
  };
}

function handleWAGateChatReact_(payload, adminUser) {
  const access = verifyWAGateChatAccess_(payload, adminUser);
  if (!access.ok) return access.response;

  const jid = String((payload && payload.jid) || '').trim();
  const msgId = String((payload && payload.msgId) || '').trim();
  if (!isValidWaChatJid_(jid) || !isValidWaMessageId_(msgId)) {
    return { status: 'error', message: 'Parameter JID atau ID pesan tidak valid.' };
  }
  const emoji = String((payload && payload.emoji) !== undefined ? payload.emoji : '').trim().substring(0, 16);

  const path =
    '/api/chat/' + encodeURIComponent(access.sessionId) +
    '/messages/' + encodeURIComponent(jid) +
    '/' + encodeURIComponent(msgId) + '/react';
  const res = callWAGateApi_(access.config, 'POST', path, { emoji: emoji });
  if (!res.ok) {
    return { status: 'error', message: res.message || 'Gagal mengirim reaksi emoji.' };
  }
  const msg = (res.body && res.body.data && res.body.data.message) || {};
  return {
    status: 'success',
    message: emoji ? 'Reaksi emoji terkirim.' : 'Reaksi emoji dihapus.',
    data: {
      msgId: msgId,
      reactions: parseWAGateMessageReactions_(msg.reactions)
    }
  };
}

function handleWAGateChatEdit_(payload, adminUser) {
  const access = verifyWAGateChatAccess_(payload, adminUser);
  if (!access.ok) return access.response;

  const jid = String((payload && payload.jid) || '').trim();
  const msgId = String((payload && payload.msgId) || '').trim();
  const text = String((payload && payload.text) || '').trim();
  if (!isValidWaChatJid_(jid) || !isValidWaMessageId_(msgId)) {
    return { status: 'error', message: 'Parameter JID atau ID pesan tidak valid.' };
  }
  if (!text || text.length > 4000) {
    return { status: 'error', message: 'Teks pesan baru wajib diisi (maks 4.000 karakter).' };
  }

  const path =
    '/api/chat/' + encodeURIComponent(access.sessionId) +
    '/messages/' + encodeURIComponent(jid) +
    '/' + encodeURIComponent(msgId);
  const res = callWAGateApi_(access.config, 'PATCH', path, { text: text });
  if (!res.ok) {
    return { status: 'error', message: res.message || 'Gagal mengedit pesan WA.' };
  }
  return {
    status: 'success',
    message: 'Pesan berhasil diperbarui.',
    data: {
      msgId: msgId,
      body: text,
      isEdited: true
    }
  };
}

function handleWAGateChatDelete_(payload, adminUser) {
  const access = verifyWAGateChatAccess_(payload, adminUser);
  if (!access.ok) return access.response;

  const jid = String((payload && payload.jid) || '').trim();
  const msgId = String((payload && payload.msgId) || '').trim();
  const scope = String((payload && payload.scope) || 'everyone').trim().toLowerCase() === 'local' ? 'local' : 'everyone';
  if (!isValidWaChatJid_(jid) || !isValidWaMessageId_(msgId)) {
    return { status: 'error', message: 'Parameter JID atau ID pesan tidak valid.' };
  }

  const path =
    '/api/chat/' + encodeURIComponent(access.sessionId) +
    '/messages/' + encodeURIComponent(jid) +
    '/' + encodeURIComponent(msgId) +
    '?scope=' + encodeURIComponent(scope);
  const res = callWAGateApi_(access.config, 'DELETE', path);
  if (!res.ok) {
    return { status: 'error', message: res.message || 'Gagal menghapus pesan WA.' };
  }
  return {
    status: 'success',
    message: scope === 'everyone' ? 'Pesan ditarik untuk semua orang.' : 'Pesan dihapus dari riwayat lokal.',
    data: {
      msgId: msgId,
      scope: scope
    }
  };
}


