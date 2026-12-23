export type PublicPageKey = 'daftar' | 'bayar';

export type AdminTabKey =
  | 'donatur'
  | 'konfirmasi'
  | 'verifikasi'
  | 'mutasi'
  | 'dashboard'
  | 'grup_wa'
  | 'broadcast'
  | 'perangkat_wa'
  | 'obrolan_wa'
  | 'riwayat_notifikasi'
  | 'teks_notifikasi'
  | 'akses_admin';

export type WaProviderType = 'rechat' | 'wagate';

export type TabKey = AdminTabKey | 'pendaftaran';

export type ThemeMode = 'system' | 'light' | 'dark';

export type AdminRole = 'Admin' | 'Super Admin';
export type RolePengurus = 'Publik' | 'Admin' | 'Super Admin';
export type JenisKelamin = 'Laki-laki' | 'Perempuan' | '';
export type MinatGrupWa = 'Ya' | 'Tidak';
export type StatusGrupWa = 'Sudah Bergabung' | 'Belum Bergabung';
export type JenisDonatur = 'Rutin' | 'Umum';

export type StatusAktif = 'Aktif' | 'Non Aktif';
export type StatusVerifikasi = 'Pending' | 'Valid' | 'Ditolak';
export type StatusPenyaluran = 'Belum Disalurkan' | 'Sudah Disalurkan';
export type StatusBayarBulan = 'Lunas' | 'Menunggu Verifikasi' | 'Belum Bayar';

export interface AdminAkses {
  noWa: string;
  nama: string;
  role: AdminRole;
  status: StatusAktif;
  catatan: string;
  /** Kosong / undefined = ikuti pengaturan menu default Admin dari Super Admin */
  allowedMenus?: AdminTabKey[];
  /** Kosong / undefined = semua perangkat WA yang terhubung */
  allowedWaSessions?: string[];
}

export interface AdminSessionUser {
  noWa: string;
  nama: string;
  role: AdminRole;
  loginAt?: string;
  allowedMenus?: AdminTabKey[];
  allowedWaSessions?: string[];
}

export interface AdminSession {
  token: string;
  admin: AdminSessionUser;
}

export interface SaveAdminAksesPayload {
  originalNoWa?: string;
  noWa: string;
  nama: string;
  role: AdminRole;
  status: StatusAktif;
  catatan?: string;
  allowedMenus?: AdminTabKey[];
  allowedWaSessions?: string[];
}

export interface PublicBootstrapData {
  config: LembagaConfig;
  panitia: Panitia[];
}

export interface DonorLookupResult {
  found: boolean;
  normalizedWa: string;
  donatur?: Donatur;
  transaksi?: TransaksiDonasi[];
}

export interface RekeningInfo {
  bank: string;
  nomor: string;
  atasNama: string;
}

export interface EmailTemplateItem {
  subject: string;
  body: string;
}

export type ReportTypeKey =
  | 'ringkasan_utama'
  | 'dana_masuk'
  | 'pertambahan_donatur'
  | 'komitmen_nominal'
  | 'sebaran_wilayah';

export type ReportSendMode = 'text' | 'image_caption';

export interface ReportTargetOption {
  id: string;
  label: string;
  destination: string; // ID Grup WA (...g.us) atau nomor WA (628...)
  kind: 'group' | 'individual';
}

export interface AutoReportScheduleConfig {
  enabled: boolean;
  hour: number; // 0 - 23 (default 21)
  minute: number; // 0 - 59 (default 0)
  days: string[]; // ['everyday'] atau subset ['0','1','2','3','4','5','6'] (0=Min..6=Sab)
  reportType: ReportTypeKey;
  sendMode: ReportSendMode;
  targetDestination: string; // Kosong = gunakan adminWaGroupId
  targetLabel: string;
  lastRunDate?: string; // YYYY-MM-DD
  lastRunAt?: string;
  lastRunStatus?: string;
}

export type ReportTemplatesMap = Record<ReportTypeKey, string>;

export interface SaveReportSettingsPayload {
  reportTemplates?: Partial<ReportTemplatesMap>;
  reportTargets?: ReportTargetOption[];
  autoReportConfig?: AutoReportScheduleConfig;
}

export interface AutoReportHealth {
  triggerInstalled: boolean;
  recurringTriggerActive: boolean;
  dedicatedReportTriggerActive: boolean;
  triggerCount: number;
  hasWaApiKey: boolean;
  hasDestination: boolean;
  effectiveDestinationLabel: string;
  serverTimeWib: string;
  todayIso: string;
  alreadySentToday: boolean;
  triggerError?: string;
}

export interface LembagaConfig {
  namaLembaga: string;
  appBrandName?: string;
  appProgramFocus?: string;
  tagline: string;
  logoUrl: string;
  faviconUrl?: string;
  browserTitleFormat?: string;
  publicDaftarTitle?: string;
  publicDaftarSubtitle?: string;
  publicBayarTitle?: string;
  publicBayarSubtitle?: string;
  adminLoginTitle?: string;
  adminLoginSubtitle?: string;
  qrisUrl: string;
  qrisMerchantName: string;
  showQris: boolean;
  showRekening: boolean;
  defaultNominal: number;
  defaultTglPengingat: number;
  catatanPembayaran: string;
  infoRekening: RekeningInfo[];
  enableWaNotif: boolean;
  /** Provider gateway WA aktif: 'rechat' (lama) atau 'wagate' (wa.wadahdigital.web.id) */
  waProvider?: WaProviderType;
  waEndpointUrl: string;
  waApiKey: string;
  /** Konfigurasi WAGate (token hanya dikirim ke Super Admin, tidak pernah ke publik/Admin) */
  wagateBaseUrl?: string;
  wagateApiToken?: string;
  wagateDefaultSessionId?: string;
  /** Penanda aman (non-rahasia) bahwa token WAGate sudah siap di server */
  wagateConfigured?: boolean;
  /** Daftar menu default yang diizinkan untuk role Admin (diatur Super Admin) */
  adminDefaultMenus?: AdminTabKey[];
  /** Template WA Pesan 1 (Notifikasi Awal Pendaftaran) */
  waTemplates: string[];
  /** Template WA Pesan 2 (Arahan Save Nomor, dikirim delay 1 menit setelah daftar) */
  waFollowupTemplates: string[];
  /** Jeda pengiriman Pesan 2 pendaftaran awal dalam detik (default 60 detik) */
  waFollowupDelaySec: number;
  /** Template WA Notifikasi Pengingat / Reminder Bulanan */
  waReminderTemplates: string[];
  /** Template WA Khusus Ajakan Donatur Baru (dapat ditambah & dirotasi) */
  waInviteTemplates: string[];
  /** Template WA Notifikasi Grup Admin saat donatur baru daftar */
  waAdminRegisterTemplate?: string;
  /** Template WA Notifikasi Grup Admin saat konfirmasi pembayaran masuk */
  waAdminPaymentTemplate?: string;
  /** Pengaturan Grup WhatsApp Donatur */
  showWaGroupPublic: boolean;
  waGroupName: string;
  waGroupLink: string;
  waGroupId: string;
  /** Pengaturan Call Center Admin & Konfirmasi Manual WA */
  callCenterWa: string;
  callCenterLabel: string;
  waManualConfirmTemplate: string;
  /** Pengaturan Grup WhatsApp Khusus Admin (Notifikasi Pendaftar & Penyaluran Donasi) */
  enableAdminWaGroupNotif: boolean;
  adminWaGroupName: string;
  adminWaGroupLink: string;
  adminWaGroupId: string;
  enableEmailNotif: boolean;
  emailSenderAlias: string;
  emailSenderName: string;
  emailFooterNote?: string;
  /** 1 Template Email khusus Notifikasi Awal Daftar */
  emailTemplateDaftar: EmailTemplateItem;
  /** 1 Template Email khusus Pengingat / Reminder Bulanan */
  emailTemplateReminder: EmailTemplateItem;
  /** Legacy array untuk kompatibilitas mundur */
  emailTemplates: EmailTemplateItem[];
  /** Pengaturan Template Rekap Dashboard, Daftar Tujuan, & Jadwal Otomatis (mis. 21:00) */
  reportTemplates?: ReportTemplatesMap;
  reportTargets?: ReportTargetOption[];
  autoReportConfig?: AutoReportScheduleConfig;
  /** Diagnostik status trigger & kesiapan notifikasi otomatis harian dari Apps Script */
  autoReportHealth?: AutoReportHealth;
}

export interface SaveAppTextsAndNotifPayload {
  faviconUrl?: string;
  appBrandName?: string;
  appProgramFocus?: string;
  namaLembaga?: string;
  tagline?: string;
  browserTitleFormat?: string;
  publicDaftarTitle?: string;
  publicDaftarSubtitle?: string;
  publicBayarTitle?: string;
  publicBayarSubtitle?: string;
  adminLoginTitle?: string;
  adminLoginSubtitle?: string;
  catatanPembayaran?: string;
  callCenterLabel?: string;
  enableWaNotif?: boolean;
  enableAdminWaGroupNotif?: boolean;
  waFollowupDelaySec?: number;
  waTemplates?: string[];
  waFollowupTemplates?: string[];
  waReminderTemplates?: string[];
  waInviteTemplates?: string[];
  waManualConfirmTemplate?: string;
  waAdminRegisterTemplate?: string;
  waAdminPaymentTemplate?: string;
  enableEmailNotif?: boolean;
  emailSenderName?: string;
  emailFooterNote?: string;
  emailTemplateDaftar?: EmailTemplateItem;
  emailTemplateReminder?: EmailTemplateItem;
  reportTemplates?: Partial<ReportTemplatesMap>;
  reportTargets?: ReportTargetOption[];
  autoReportConfig?: AutoReportScheduleConfig;
}

export interface Donatur {
  idDonatur: string;
  tanggalDaftar: string;
  namaLengkap: string;
  jenisKelamin?: JenisKelamin;
  noWa: string;
  email?: string;
  kabId: string;
  domisili: string; // Nama Kabupaten/Kota
  provinsi: string;
  pulau: string;
  nominalKomitmen: number;
  tglJatuhTempo: number;
  metodeDaftar: string;
  kodePerantara?: string;
  namaPerantara: string;
  statusAktif: StatusAktif;
  minatGrupWa?: MinatGrupWa;
  statusGrupWa?: StatusGrupWa;
}

export interface TransaksiDonasi {
  idTransaksi: string;
  waktuInput: string;
  tanggalTransfer: string; // YYYY-MM-DD
  jenisDonatur?: JenisDonatur; // 'Rutin' | 'Umum'
  idDonatur: string;
  namaDonatur: string;
  noWa: string;
  bulanTagihan: string; // YYYY-MM
  nominalKomitmen: number; // Porsi donasi komitmen (0 untuk Donatur Umum)
  donasiLainnya: number; // Kelebihan di atas komitmen (untuk Donatur Rutin)
  nominalTransfer: number; // Total dana masuk
  bankTujuan: string;
  linkBuktiDrive: string;
  statusVerifikasi: StatusVerifikasi;
  diinputOleh: string;
  statusPenyaluran?: StatusPenyaluran;
  keterangan?: string;
}

export interface Panitia {
  kodePanitia: string;
  namaPanitia: string;
  jenisKelamin?: JenisKelamin;
  noWaPanitia: string;
  role: string; // Siap untuk pembagian role Publik / Admin / Super Admin
}

export type QueueStatus =
  | 'Menunggu'
  | 'Diproses'
  | 'Dijeda'
  | 'Terkirim'
  | 'Gagal'
  | 'Dibatalkan';

export type QueueControlOperation = 'pause' | 'resume' | 'stop' | 'delete';

export interface ScheduledMessageItem {
  idAntrean: string;
  waktuBuat: string;
  jadwalKirim: string;
  jenisPesan: string;
  idDonatur: string;
  namaDonatur: string;
  noWa: string;
  isiPesan: string;
  mediaUrl: string;
  status: QueueStatus;
  keteranganHasil: string;
  waktuTerkirim: string;
  sessionId?: string;
}

export interface JapriStatEntry {
  sentCount: number;
  pendingCount: number;
  lastSentAt?: string;
}

export interface AppDataState {
  config: LembagaConfig;
  donatur: Donatur[];
  transaksi: TransaksiDonasi[];
  panitia: Panitia[];
  antreanPesan?: ScheduledMessageItem[];
  adminAkses?: AdminAkses[];
  japriStats?: Record<string, JapriStatEntry>;
}

export interface RegisterDonaturPayload {
  namaLengkap: string;
  jenisKelamin?: JenisKelamin;
  noWa: string;
  email?: string;
  kabId: string;
  domisili: string;
  provinsi: string;
  pulau: string;
  nominalKomitmen: number;
  tglJatuhTempo: number;
  metodeDaftar: string;
  kodePerantara?: string;
  namaPerantara: string;
  minatGrupWa: MinatGrupWa;
}

export interface UpdateDonaturMandiriPayload {
  idDonatur: string;
  originalNoWa: string;
  noWa: string;
  namaLengkap: string;
  jenisKelamin?: JenisKelamin;
  email?: string;
  kabId: string;
  domisili: string;
  provinsi: string;
  pulau: string;
  nominalKomitmen: number;
  tglJatuhTempo: number;
  minatGrupWa: MinatGrupWa;
}

export interface NotifChannelStatus {
  attempted: boolean;
  ok: boolean;
  detail: string;
  templateIndex?: number;
}

export interface NotifDeliveryResult {
  wa: NotifChannelStatus;
  waFollowup?: NotifChannelStatus;
  email: NotifChannelStatus;
  adminGroup?: NotifChannelStatus;
}

export interface SubmitPembayaranPayload {
  jenisDonatur?: JenisDonatur;
  idDonatur: string;
  namaDonatur: string;
  noWa: string;
  tanggalTransfer: string; // YYYY-MM-DD
  bulanTagihan: string;
  bulanTagihanList?: string[];
  nominalTransfer: number;
  nominalKomitmenPerBulan?: number;
  bankTujuan?: string;
  diinputOleh: string;
  keterangan?: string;
  fileBase64?: string;
  fileMimeType?: string;
  fileName?: string;
}

export interface SavePengaturanPayload {
  namaLembaga: string;
  tagline: string;
  logoUrl: string;
  logoBase64?: string;
  logoMimeType?: string;
  logoFileName?: string;
  qrisUrl: string;
  qrisBase64?: string;
  qrisMimeType?: string;
  qrisFileName?: string;
  qrisMerchantName: string;
  showQris: boolean;
  showRekening: boolean;
  defaultNominal: number;
  defaultTglPengingat: number;
  catatanPembayaran: string;
  infoRekening: RekeningInfo[];
  enableWaNotif: boolean;
  waProvider?: WaProviderType;
  waEndpointUrl?: string;
  waApiKey?: string;
  wagateBaseUrl?: string;
  wagateApiToken?: string;
  wagateDefaultSessionId?: string;
  adminDefaultMenus?: AdminTabKey[];
  waTemplates: string[];
  waFollowupTemplates: string[];
  waFollowupDelaySec: number;
  waReminderTemplates: string[];
  waInviteTemplates?: string[];
  showWaGroupPublic: boolean;
  waGroupName: string;
  waGroupLink: string;
  waGroupId?: string;
  callCenterWa: string;
  callCenterLabel: string;
  waManualConfirmTemplate: string;
  enableAdminWaGroupNotif: boolean;
  adminWaGroupName: string;
  adminWaGroupLink: string;
  adminWaGroupId?: string;
  enableEmailNotif: boolean;
  emailSenderAlias?: string;
  emailSenderName: string;
  emailTemplateDaftar: EmailTemplateItem;
  emailTemplateReminder: EmailTemplateItem;
  emailTemplates?: EmailTemplateItem[];
}

export interface TestNotificationPayload {
  noWa?: string;
  email?: string;
  namaLengkap?: string;
  jenisKelamin?: JenisKelamin;
  minatGrupWa?: MinatGrupWa;
  messageType?: 'daftar' | 'followup' | 'reminder' | 'admin_group';
  adminWaGroupId?: string;
  templateIndex?: number;
}

export interface SendBroadcastSinglePayload {
  idDonatur?: string;
  namaDonatur: string;
  noWa: string;
  email?: string;
  messageText: string;
  mediaUrl?: string;
  mediaCaption?: string;
  jenisPesan?: string;
  sendEmailReminder?: boolean;
  emailSubject?: string;
  emailBody?: string;
  /** ID perangkat WA WAGate (opsional; fallback ke default session jika kosong) */
  sessionId?: string;
}

export interface UploadFlyerPayload {
  fileBase64: string;
  fileMimeType: string;
  fileName: string;
}

export interface UploadFlyerResult {
  fileId: string;
  url: string;
  directImageUrl: string;
  savedFileName: string;
}

export interface ScheduleBroadcastItemPayload {
  idDonatur: string;
  namaDonatur: string;
  noWa: string;
  isiPesan: string;
  mediaUrl?: string;
  jadwalKirim: string; // YYYY-MM-DD HH:mm:ss
  jenisPesan: string;
  /** ID perangkat WA WAGate (opsional) */
  sessionId?: string;
}

export interface SendAdminGroupReportPayload {
  title: string;
  messageText: string;
  reportType?: ReportTypeKey;
  filterContext?: string;
  targetDestination?: string;
  targetLabel?: string;
  scheduleAt?: string; // YYYY-MM-DD HH:mm:ss jika dijadwalkan
  imageBase64?: string;
  imageMimeType?: string;
  fileName?: string;
  sessionId?: string;
}

export interface SendAdminGroupReportResult {
  ok: boolean;
  detail: string;
  reportId?: string;
  imageUrl?: string;
  scheduled?: boolean;
  antreanItem?: ScheduledMessageItem;
}

export type PageSizeOption = 10 | 20 | 25 | 50 | 100 | 500 | 'all';

export interface SyncGroupMembersResult {
  source: 'rechat_api' | 'wagate_api' | 'scrab_import' | 'local';
  totalExtracted: number;
  matchedDonors: number;
  newlyJoined: number;
  newlyNotJoined: number;
  alreadyJoined: number;
  updatedJoinedIds: string[];
  updatedNotJoinedIds: string[];
}

export interface WAGateDevice {
  sessionId: string;
  deviceName: string;
  phoneNumber: string | null;
  status: string; // 'connected' | 'qr_ready' | 'pairing_ready' | 'connecting' | 'disconnected'
  webhookUrl?: string;
  deviceToken?: string;
  allowedForSend?: boolean;
  hasQr?: boolean;
  qrCode?: string | null;
  pairingCode?: string | null;
  updatedAt?: string;
}

export interface WAGateDevicesMeta {
  totalDevices: number;
  maxDevices: number;
  canCreateDevice: boolean;
  tokenHint?: string;
  tokenScopeType?: 'app' | 'device' | 'unknown';
  diagnosticHint?: string;
}

export interface WAGateGroup {
  id: string;
  subject: string;
  size: number;
  desc?: string;
  avatarUrl?: string;
}

export interface WAGateWebhookAppEntry {
  id: number;
  appName: string;
  sessionId: string;
  scope?: string;
  webhookUrl: string;
  isActive: boolean;
  tokenPreview?: string;
}

export interface WAGateWebhookListResult {
  multiWebhookSupported: boolean;
  totalActiveWebhookUrls: number;
  deviceWebhooks: Array<{
    sessionId: string;
    deviceName: string;
    webhookUrl: string;
  }>;
  appWebhooks: WAGateWebhookAppEntry[];
}

export interface WaChatMessage {
  idPesan: string;
  messageId: string;
  sessionId: string;
  deviceName: string;
  chatJid: string;
  noWa: string;
  contactName: string;
  avatarUrl?: string;
  isGroup: boolean;
  direction: 'in' | 'out';
  msgType: string;
  text: string;
  mediaUrl?: string;
  waktu: string;
  sentBy?: string;
  status?: string;
}

export type WAGateChatFilter = 'all' | 'unread' | 'groups' | 'archived';

export interface WAGateChatCounts {
  all: number;
  unread: number;
  groups: number;
  archived: number;
}

export interface WAGateChatItem {
  jid: string;
  name: string;
  phone: string;
  isGroup: boolean;
  lastMessage: string;
  lastMessageTs: number;
  lastMessageFromMe?: boolean;
  lastMessageSender?: string;
  lastMessageStatus?: string;
  unreadCount: number;
  isPinned: boolean;
  isArchived: boolean;
  isMuted: boolean;
  avatarUrl?: string;
}

export interface WAGateChatListResult {
  sessionId: string;
  items: WAGateChatItem[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  counts?: WAGateChatCounts | null;
}

export interface WAGateChatMessageItem {
  id: number;
  msgId: string;
  jid: string;
  fromMe: boolean;
  senderJid?: string;
  senderName?: string;
  msgType: string;
  body: string;
  hasMedia: boolean;
  mediaUrl?: string;
  mediaMime?: string;
  mediaFilename?: string;
  status: string;
  timestampMs: number;
  quotedMsgId?: string;
  quotedBody?: string;
  quotedSender?: string;
  reactions?: Record<string, string>;
  isEdited?: boolean;
  isDeleted?: boolean;
}

export interface WAGateChatMessagesResult {
  sessionId: string;
  jid: string;
  items: WAGateChatMessageItem[];
  hasMore: boolean;
  oldestId: number;
}

export interface WAGateChatParticipant {
  jid: string;
  phone: string;
  name: string;
  isAdmin: boolean;
  isSuperAdmin?: boolean;
}

export interface WAGateChatInfo {
  jid: string;
  isGroup: boolean;
  name: string;
  phone: string;
  avatarUrl?: string;
  about?: string;
  description?: string;
  creation?: number;
  participantCount: number;
  participants: WAGateChatParticipant[];
}

export interface WAGateChatMediaResult {
  dataUrl: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
}

export interface ApiResult<T = unknown> {
  status: 'success' | 'error';
  code?: string;
  message: string;
  data?: T;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
