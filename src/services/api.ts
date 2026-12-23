import {
  APP_BRAND_NAME,
  APP_PROGRAM_FOCUS,
  DEFAULT_ADMIN_AKSES,
  DEFAULT_ADMIN_LOGIN_SUBTITLE,
  DEFAULT_ADMIN_LOGIN_TITLE,
  DEFAULT_ADMIN_MENUS,
  DEFAULT_AUTO_REPORT_CONFIG,
  DEFAULT_BROWSER_TITLE_FORMAT,
  DEFAULT_CONFIG,
  DEFAULT_EMAIL_FOOTER_NOTE,
  DEFAULT_EMAIL_TEMPLATE_DAFTAR,
  DEFAULT_EMAIL_TEMPLATE_REMINDER,
  DEFAULT_GAS_URL,
  DEFAULT_LOGO_URL,
  DEFAULT_PANITIA,
  DEFAULT_PUBLIC_BAYAR_SUBTITLE,
  DEFAULT_PUBLIC_BAYAR_TITLE,
  DEFAULT_PUBLIC_DAFTAR_SUBTITLE,
  DEFAULT_PUBLIC_DAFTAR_TITLE,
  DEFAULT_REPORT_TEMPLATES,
  DEFAULT_WAGATE_BASE_URL,
  DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE,
  DEFAULT_WA_ADMIN_REGISTER_TEMPLATE,
  DEFAULT_WA_FOLLOWUP_TEMPLATES,
  DEFAULT_WA_INVITE_TEMPLATES,
  DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE,
  DEFAULT_WA_REMINDER_TEMPLATES,
  DEFAULT_WA_TEMPLATES,
  STORAGE_KEYS,
  TRANSFER_MIN_DATE,
} from '../config';
import {
  AdminAkses,
  AdminRole,
  AdminSession,
  AdminTabKey,
  ApiResult,
  AppDataState,
  AutoReportHealth,
  AutoReportScheduleConfig,
  Donatur,
  DonorLookupResult,
  JapriStatEntry,
  LembagaConfig,
  MinatGrupWa,
  NotifDeliveryResult,
  Panitia,
  PublicBootstrapData,
  QueueStatus,
  RegisterDonaturPayload,
  ReportTargetOption,
  ReportTemplatesMap,
  ReportTypeKey,
  SaveAdminAksesPayload,
  SaveAppTextsAndNotifPayload,
  SavePengaturanPayload,
  SaveReportSettingsPayload,
  ScheduleBroadcastItemPayload,
  ScheduledMessageItem,
  SendAdminGroupReportPayload,
  SendAdminGroupReportResult,
  SendBroadcastSinglePayload,
  StatusAktif,
  StatusGrupWa,
  StatusPenyaluran,
  StatusVerifikasi,
  SubmitPembayaranPayload,
  SyncGroupMembersResult,
  TestNotificationPayload,
  TransaksiDonasi,
  UpdateDonaturMandiriPayload,
  UploadFlyerPayload,
  UploadFlyerResult,
  WAGateChatFilter,
  WAGateChatInfo,
  WAGateChatListResult,
  WAGateChatMediaResult,
  WAGateChatMessageItem,
  WAGateChatMessagesResult,
  WAGateDevice,
  WAGateDevicesMeta,
  WAGateGroup,
  WAGateWebhookListResult,
  WaChatMessage,
  WaProviderType,
} from '../types';
import {
  extractIsoDateFromDateStr,
  getTodayIsoDate,
  hasSuspiciousAuthInput,
  normalizeJenisDonatur,
  normalizeJenisKelamin,
  normalizeMinatGrup,
  normalizeRoleLabel,
  normalizeStatusAktif,
  normalizeStatusGrup,
  previewAutoRenameFile,
  sanitizeLegacyBrandText,
  validateAndNormalizeWA,
} from '../utils/formatters';

const LOOKUP_CACHE_TTL_MS = 120_000;
const LOOKUP_SESSION_KEY = 'daikita_lookup_cache_v1';
const PUBLIC_CFG_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface LookupCacheEntry {
  ts: number;
  data: DonorLookupResult;
}

const memoryLookupCache = new Map<string, LookupCacheEntry>();

function readCachedLookup(normalizedWa: string): DonorLookupResult | null {
  const now = Date.now();
  const mem = memoryLookupCache.get(normalizedWa);
  if (mem && now - mem.ts < LOOKUP_CACHE_TTL_MS) {
    return mem.data;
  }
  try {
    const raw = window.sessionStorage.getItem(LOOKUP_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, LookupCacheEntry>;
    const entry = parsed[normalizedWa];
    if (entry && now - entry.ts < LOOKUP_CACHE_TTL_MS) {
      memoryLookupCache.set(normalizedWa, entry);
      return entry.data;
    }
  } catch {
    // Ignore sessionStorage errors
  }
  return null;
}

function writeCachedLookup(normalizedWa: string, data: DonorLookupResult): void {
  const entry: LookupCacheEntry = { ts: Date.now(), data };
  memoryLookupCache.set(normalizedWa, entry);
  try {
    const raw = window.sessionStorage.getItem(LOOKUP_SESSION_KEY);
    const parsed: Record<string, LookupCacheEntry> = raw ? JSON.parse(raw) : {};
    parsed[normalizedWa] = entry;
    // Batasi maksimal 40 entri agar sessionStorage tetap ringan
    const keys = Object.keys(parsed);
    if (keys.length > 40) {
      keys
        .sort((a, b) => (parsed[a]?.ts || 0) - (parsed[b]?.ts || 0))
        .slice(0, keys.length - 40)
        .forEach((k) => {
          delete parsed[k];
        });
    }
    window.sessionStorage.setItem(LOOKUP_SESSION_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore sessionStorage errors
  }
}

export function invalidateLookupCache(noWa?: string): void {
  if (!noWa) {
    memoryLookupCache.clear();
    try {
      window.sessionStorage.removeItem(LOOKUP_SESSION_KEY);
    } catch {
      // Ignore
    }
    return;
  }
  const normalized = validateAndNormalizeWA(noWa).normalized || noWa.trim();
  memoryLookupCache.delete(normalized);
  try {
    const raw = window.sessionStorage.getItem(LOOKUP_SESSION_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, LookupCacheEntry>;
    delete parsed[normalized];
    window.sessionStorage.setItem(LOOKUP_SESSION_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore
  }
}

export function getCachedPublicConfig(): PublicBootstrapData | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.PUBLIC_CONFIG_CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts: number; data: PublicBootstrapData };
    if (!parsed || !parsed.data || !parsed.data.config) return null;
    if (Date.now() - (parsed.ts || 0) > PUBLIC_CFG_CACHE_TTL_MS) return null;
    const norm = normalizeLoadedState({
      config: parsed.data.config,
      panitia: parsed.data.panitia,
    });
    return { config: norm.config, panitia: norm.panitia };
  } catch {
    return null;
  }
}

function saveCachedPublicConfig(data: PublicBootstrapData): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEYS.PUBLIC_CONFIG_CACHE,
      JSON.stringify({ ts: Date.now(), data })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function getSavedGasUrl(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.GAS_URL);
    if (saved !== null) {
      return saved.trim();
    }
  } catch {
    // Ignore storage access restrictions
  }
  return DEFAULT_GAS_URL.trim();
}

export function saveGasUrl(url: string): void {
  try {
    const cleaned = url.trim();
    if (!cleaned) {
      window.localStorage.removeItem(STORAGE_KEYS.GAS_URL);
    } else {
      window.localStorage.setItem(STORAGE_KEYS.GAS_URL, cleaned);
    }
  } catch {
    // Ignore storage access restrictions
  }
}

export function isValidGasUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && parsed.hostname.includes('script.google.com');
  } catch {
    return false;
  }
}

const VALID_REPORT_TYPES: ReportTypeKey[] = [
  'ringkasan_utama',
  'dana_masuk',
  'pertambahan_donatur',
  'komitmen_nominal',
  'sebaran_wilayah',
];

function normalizeReportTemplates(raw?: Partial<ReportTemplatesMap> | null): ReportTemplatesMap {
  return {
    ringkasan_utama:
      String(raw?.ringkasan_utama || '').trim() || DEFAULT_REPORT_TEMPLATES.ringkasan_utama,
    dana_masuk: String(raw?.dana_masuk || '').trim() || DEFAULT_REPORT_TEMPLATES.dana_masuk,
    pertambahan_donatur:
      String(raw?.pertambahan_donatur || '').trim() ||
      DEFAULT_REPORT_TEMPLATES.pertambahan_donatur,
    komitmen_nominal:
      String(raw?.komitmen_nominal || '').trim() || DEFAULT_REPORT_TEMPLATES.komitmen_nominal,
    sebaran_wilayah:
      String(raw?.sebaran_wilayah || '').trim() || DEFAULT_REPORT_TEMPLATES.sebaran_wilayah,
  };
}

function normalizeReportTargets(raw?: unknown): ReportTargetOption[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ReportTargetOption[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Partial<ReportTargetOption> | null;
    if (!item) continue;
    const dest = String(item.destination || '').trim();
    if (!dest) continue;
    const key = dest.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = dest.includes('@g.us') || item.kind === 'group' ? 'group' : 'individual';
    out.push({
      id: String(item.id || `tgt-${i + 1}`).trim(),
      label: String(item.label || (kind === 'group' ? 'Grup WA' : dest)).trim(),
      destination: dest,
      kind,
    });
  }
  return out;
}

function normalizeAutoReportConfig(
  raw?: Partial<AutoReportScheduleConfig> | null
): AutoReportScheduleConfig {
  const hourNum = Number(raw?.hour);
  const minNum = Number(raw?.minute);
  const rawType = String(raw?.reportType || '').trim() as ReportTypeKey;
  const reportType: ReportTypeKey = VALID_REPORT_TYPES.includes(rawType)
    ? rawType
    : DEFAULT_AUTO_REPORT_CONFIG.reportType;
  const rawDays = Array.isArray(raw?.days)
    ? raw!.days.map((d) => String(d).trim()).filter(Boolean)
    : [];
  const days =
    rawDays.length > 0 ? rawDays : [...DEFAULT_AUTO_REPORT_CONFIG.days];

  return {
    enabled: Boolean(raw?.enabled),
    hour: Number.isFinite(hourNum) && hourNum >= 0 && hourNum <= 23 ? Math.floor(hourNum) : 21,
    minute: Number.isFinite(minNum) && minNum >= 0 && minNum <= 59 ? Math.floor(minNum) : 0,
    days,
    reportType,
    sendMode: raw?.sendMode === 'text' ? 'text' : 'image_caption',
    targetDestination: String(raw?.targetDestination || '').trim(),
    targetLabel: String(raw?.targetLabel || '').trim() || 'Grup WA Admin Utama',
    lastRunDate: String(raw?.lastRunDate || '').trim(),
    lastRunAt: String(raw?.lastRunAt || '').trim(),
    lastRunStatus: String(raw?.lastRunStatus || '').trim(),
  };
}

function normalizeLoadedState(raw?: Partial<AppDataState>): AppDataState {
  const transaksi: TransaksiDonasi[] = Array.isArray(raw?.transaksi)
    ? raw!.transaksi.map((t) => {
        const jenisDonatur = normalizeJenisDonatur(t.jenisDonatur, t.idDonatur);
        const nominalTransfer = Number(t.nominalTransfer) || 0;
        const donasiLainnya = jenisDonatur === 'Umum' ? 0 : Math.max(0, Number(t.donasiLainnya) || 0);
        const nominalKomitmen =
          jenisDonatur === 'Umum'
            ? 0
            : Number(t.nominalKomitmen) > 0
            ? Number(t.nominalKomitmen)
            : Math.max(0, nominalTransfer - donasiLainnya);
        const tanggalTransfer =
          extractIsoDateFromDateStr(t.tanggalTransfer) ||
          extractIsoDateFromDateStr(t.waktuInput) ||
          '';

        return {
          ...t,
          jenisDonatur,
          tanggalTransfer,
          nominalKomitmen,
          donasiLainnya,
          nominalTransfer,
          bankTujuan: t.bankTujuan || '',
          linkBuktiDrive: t.linkBuktiDrive || '',
          keterangan: t.keterangan || '',
          statusPenyaluran: (t.statusPenyaluran === 'Sudah Disalurkan'
            ? 'Sudah Disalurkan'
            : 'Belum Disalurkan') as StatusPenyaluran,
        };
      })
    : [];

  const donatur: Donatur[] = Array.isArray(raw?.donatur)
    ? raw!.donatur.map((d) => ({
        ...d,
        jenisKelamin: normalizeJenisKelamin(d.jenisKelamin),
        statusAktif: normalizeStatusAktif(d.statusAktif),
        email: d.email || '',
        kabId: d.kabId || '',
        domisili: d.domisili || '',
        provinsi: d.provinsi || '',
        pulau: d.pulau || '',
        kodePerantara: d.kodePerantara || '',
        minatGrupWa: normalizeMinatGrup(d.minatGrupWa),
        statusGrupWa: normalizeStatusGrup(d.statusGrupWa),
      }))
    : [];

  const panitia: Panitia[] =
    Array.isArray(raw?.panitia) && raw!.panitia.length > 0
      ? raw!.panitia.map((p) => ({
          ...p,
          jenisKelamin: normalizeJenisKelamin(p.jenisKelamin),
          role: normalizeRoleLabel(p.role),
        }))
      : DEFAULT_PANITIA;

  const antreanPesan: ScheduledMessageItem[] = Array.isArray(raw?.antreanPesan)
    ? raw!.antreanPesan.map((a) => ({
        idAntrean: String(a.idAntrean || ''),
        waktuBuat: String(a.waktuBuat || ''),
        jadwalKirim: String(a.jadwalKirim || ''),
        jenisPesan: String(a.jenisPesan || 'Broadcast'),
        idDonatur: String(a.idDonatur || ''),
        namaDonatur: String(a.namaDonatur || ''),
        noWa: String(a.noWa || ''),
        isiPesan: String(a.isiPesan || ''),
        mediaUrl: String(a.mediaUrl || ''),
        status: ([
          'Menunggu',
          'Diproses',
          'Dijeda',
          'Terkirim',
          'Gagal',
          'Dibatalkan',
        ].includes(a.status)
          ? a.status
          : 'Menunggu') as QueueStatus,
        keteranganHasil: String(a.keteranganHasil || ''),
        waktuTerkirim: String(a.waktuTerkirim || ''),
        sessionId: String(a.sessionId || '').trim() || undefined,
      }))
    : [];

  const rawCfg = raw?.config;
  const emailDaftar =
    rawCfg?.emailTemplateDaftar?.subject && rawCfg?.emailTemplateDaftar?.body
      ? rawCfg.emailTemplateDaftar
      : Array.isArray(rawCfg?.emailTemplates) &&
        rawCfg!.emailTemplates[0]?.subject &&
        rawCfg!.emailTemplates[0]?.body
      ? rawCfg!.emailTemplates[0]
      : DEFAULT_EMAIL_TEMPLATE_DAFTAR;

  const emailReminder =
    rawCfg?.emailTemplateReminder?.subject && rawCfg?.emailTemplateReminder?.body
      ? rawCfg.emailTemplateReminder
      : DEFAULT_EMAIL_TEMPLATE_REMINDER;

  const rawHealth = rawCfg?.autoReportHealth as Partial<AutoReportHealth> | undefined;
  const normalizedHealth: AutoReportHealth | undefined =
    rawHealth && typeof rawHealth === 'object'
      ? {
          triggerInstalled: Boolean(rawHealth.triggerInstalled),
          recurringTriggerActive: Boolean(rawHealth.recurringTriggerActive),
          dedicatedReportTriggerActive: Boolean(rawHealth.dedicatedReportTriggerActive),
          triggerCount: Number(rawHealth.triggerCount) || 0,
          hasWaApiKey: Boolean(rawHealth.hasWaApiKey),
          hasDestination: Boolean(rawHealth.hasDestination),
          effectiveDestinationLabel: String(rawHealth.effectiveDestinationLabel || 'Belum diatur').trim(),
          serverTimeWib: String(rawHealth.serverTimeWib || '').trim(),
          todayIso: String(rawHealth.todayIso || '').trim(),
          alreadySentToday: Boolean(rawHealth.alreadySentToday),
          triggerError: String(rawHealth.triggerError || '').trim() || undefined,
        }
      : undefined;

  const config: LembagaConfig = rawCfg
    ? {
        ...DEFAULT_CONFIG,
        ...rawCfg,
        namaLembaga:
          sanitizeLegacyBrandText(rawCfg.namaLembaga) || DEFAULT_CONFIG.namaLembaga,
        appBrandName:
          sanitizeLegacyBrandText(rawCfg.appBrandName) ||
          sanitizeLegacyBrandText(rawCfg.namaLembaga) ||
          APP_BRAND_NAME,
        appProgramFocus:
          sanitizeLegacyBrandText(rawCfg.appProgramFocus) || APP_PROGRAM_FOCUS,
        tagline: sanitizeLegacyBrandText(rawCfg.tagline) || DEFAULT_CONFIG.tagline,
        logoUrl: rawCfg.logoUrl || DEFAULT_LOGO_URL,
        faviconUrl: String(rawCfg.faviconUrl || '').trim(),
        browserTitleFormat:
          String(rawCfg.browserTitleFormat || '').trim() || DEFAULT_BROWSER_TITLE_FORMAT,
        publicDaftarTitle:
          String(rawCfg.publicDaftarTitle || '').trim() || DEFAULT_PUBLIC_DAFTAR_TITLE,
        publicDaftarSubtitle:
          String(rawCfg.publicDaftarSubtitle || '').trim() || DEFAULT_PUBLIC_DAFTAR_SUBTITLE,
        publicBayarTitle:
          String(rawCfg.publicBayarTitle || '').trim() || DEFAULT_PUBLIC_BAYAR_TITLE,
        publicBayarSubtitle:
          String(rawCfg.publicBayarSubtitle || '').trim() || DEFAULT_PUBLIC_BAYAR_SUBTITLE,
        adminLoginTitle:
          String(rawCfg.adminLoginTitle || '').trim() || DEFAULT_ADMIN_LOGIN_TITLE,
        adminLoginSubtitle:
          String(rawCfg.adminLoginSubtitle || '').trim() || DEFAULT_ADMIN_LOGIN_SUBTITLE,
        qrisUrl: rawCfg.qrisUrl || '',
        qrisMerchantName:
          sanitizeLegacyBrandText(rawCfg.qrisMerchantName) || DEFAULT_CONFIG.qrisMerchantName,
        showQris: typeof rawCfg.showQris === 'boolean' ? rawCfg.showQris : DEFAULT_CONFIG.showQris,
        showRekening:
          typeof rawCfg.showRekening === 'boolean'
            ? rawCfg.showRekening
            : DEFAULT_CONFIG.showRekening,
        defaultNominal:
          Number(rawCfg.defaultNominal) > 0
            ? Number(rawCfg.defaultNominal)
            : DEFAULT_CONFIG.defaultNominal,
        defaultTglPengingat:
          Number(rawCfg.defaultTglPengingat) >= 1 && Number(rawCfg.defaultTglPengingat) <= 31
            ? Number(rawCfg.defaultTglPengingat)
            : DEFAULT_CONFIG.defaultTglPengingat,
        catatanPembayaran:
          sanitizeLegacyBrandText(rawCfg.catatanPembayaran) || DEFAULT_CONFIG.catatanPembayaran,
        infoRekening:
          Array.isArray(rawCfg.infoRekening) && rawCfg.infoRekening.length > 0
            ? rawCfg.infoRekening
            : DEFAULT_CONFIG.infoRekening,
        enableWaNotif:
          typeof rawCfg.enableWaNotif === 'boolean'
            ? rawCfg.enableWaNotif
            : DEFAULT_CONFIG.enableWaNotif,
        waProvider: (rawCfg.waProvider === 'wagate' ? 'wagate' : 'rechat') as WaProviderType,
        waEndpointUrl: rawCfg.waEndpointUrl || DEFAULT_CONFIG.waEndpointUrl,
        waApiKey: rawCfg.waApiKey || '',
        wagateBaseUrl: String(rawCfg.wagateBaseUrl || '').trim() || DEFAULT_WAGATE_BASE_URL,
        wagateApiToken: String(rawCfg.wagateApiToken || '').trim(),
        wagateDefaultSessionId: String(rawCfg.wagateDefaultSessionId || '').trim(),
        wagateConfigured:
          typeof rawCfg.wagateConfigured === 'boolean'
            ? rawCfg.wagateConfigured
            : Boolean(String(rawCfg.wagateApiToken || '').trim()),
        adminDefaultMenus:
          Array.isArray(rawCfg.adminDefaultMenus) && rawCfg.adminDefaultMenus.length > 0
            ? (rawCfg.adminDefaultMenus.filter(Boolean) as AdminTabKey[])
            : DEFAULT_ADMIN_MENUS,
        waTemplates:
          Array.isArray(rawCfg.waTemplates) && rawCfg.waTemplates.length > 0
            ? rawCfg.waTemplates
            : DEFAULT_WA_TEMPLATES,
        waFollowupTemplates:
          Array.isArray(rawCfg.waFollowupTemplates) && rawCfg.waFollowupTemplates.length > 0
            ? rawCfg.waFollowupTemplates
            : DEFAULT_WA_FOLLOWUP_TEMPLATES,
        waFollowupDelaySec:
          Number(rawCfg.waFollowupDelaySec) >= 15 && Number(rawCfg.waFollowupDelaySec) <= 600
            ? Math.round(Number(rawCfg.waFollowupDelaySec))
            : DEFAULT_CONFIG.waFollowupDelaySec,
        waReminderTemplates:
          Array.isArray(rawCfg.waReminderTemplates) && rawCfg.waReminderTemplates.length > 0
            ? rawCfg.waReminderTemplates
            : DEFAULT_WA_REMINDER_TEMPLATES,
        waInviteTemplates:
          Array.isArray(rawCfg.waInviteTemplates) && rawCfg.waInviteTemplates.length > 0
            ? rawCfg.waInviteTemplates
            : DEFAULT_WA_INVITE_TEMPLATES,
        waAdminRegisterTemplate:
          String(rawCfg.waAdminRegisterTemplate || '').trim() ||
          DEFAULT_WA_ADMIN_REGISTER_TEMPLATE,
        waAdminPaymentTemplate:
          String(rawCfg.waAdminPaymentTemplate || '').trim() ||
          DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE,
        showWaGroupPublic:
          typeof rawCfg.showWaGroupPublic === 'boolean'
            ? rawCfg.showWaGroupPublic
            : DEFAULT_CONFIG.showWaGroupPublic,
        waGroupName:
          sanitizeLegacyBrandText(rawCfg.waGroupName) || DEFAULT_CONFIG.waGroupName,
        waGroupLink: rawCfg.waGroupLink || '',
        waGroupId: rawCfg.waGroupId || '',
        callCenterWa: String(rawCfg.callCenterWa || '').trim(),
        callCenterLabel:
          sanitizeLegacyBrandText(rawCfg.callCenterLabel) || DEFAULT_CONFIG.callCenterLabel,
        waManualConfirmTemplate:
          String(rawCfg.waManualConfirmTemplate || '').trim() ||
          DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE,
        enableAdminWaGroupNotif:
          typeof rawCfg.enableAdminWaGroupNotif === 'boolean'
            ? rawCfg.enableAdminWaGroupNotif
            : DEFAULT_CONFIG.enableAdminWaGroupNotif,
        adminWaGroupName:
          sanitizeLegacyBrandText(rawCfg.adminWaGroupName) || DEFAULT_CONFIG.adminWaGroupName,
        adminWaGroupLink: rawCfg.adminWaGroupLink || '',
        adminWaGroupId: rawCfg.adminWaGroupId || '',
        enableEmailNotif:
          typeof rawCfg.enableEmailNotif === 'boolean'
            ? rawCfg.enableEmailNotif
            : DEFAULT_CONFIG.enableEmailNotif,
        emailSenderAlias: rawCfg.emailSenderAlias || DEFAULT_CONFIG.emailSenderAlias,
        emailSenderName:
          sanitizeLegacyBrandText(rawCfg.emailSenderName) || DEFAULT_CONFIG.emailSenderName,
        emailFooterNote:
          String(rawCfg.emailFooterNote || '').trim() || DEFAULT_EMAIL_FOOTER_NOTE,
        emailTemplateDaftar: emailDaftar,
        emailTemplateReminder: emailReminder,
        emailTemplates: [emailDaftar, emailReminder],
        reportTemplates: normalizeReportTemplates(rawCfg.reportTemplates),
        reportTargets: normalizeReportTargets(rawCfg.reportTargets),
        autoReportConfig: normalizeAutoReportConfig(rawCfg.autoReportConfig),
        autoReportHealth: normalizedHealth,
      }
    : DEFAULT_CONFIG;

  const adminAkses: AdminAkses[] = Array.isArray(raw?.adminAkses)
    ? raw!.adminAkses
        .map((a) => ({
          noWa: String(a.noWa || '').trim(),
          nama: String(a.nama || '').trim(),
          role: (String(a.role || '').trim().toLowerCase() === 'super admin'
            ? 'Super Admin'
            : 'Admin') as AdminRole,
          status: normalizeStatusAktif(a.status),
          catatan: String(a.catatan || '').trim(),
          allowedMenus: Array.isArray(a.allowedMenus)
            ? (a.allowedMenus.map((m) => String(m || '').trim()).filter(Boolean) as AdminTabKey[])
            : undefined,
          allowedWaSessions: Array.isArray(a.allowedWaSessions)
            ? a.allowedWaSessions.map((s) => String(s || '').trim()).filter(Boolean)
            : undefined,
        }))
        .filter((a) => a.noWa !== '')
    : [];

  const japriStats: Record<string, JapriStatEntry> = {};
  if (raw?.japriStats && typeof raw.japriStats === 'object') {
    Object.entries(raw.japriStats).forEach(([k, val]) => {
      if (!k || !val) return;
      japriStats[k] = {
        sentCount: Number(val.sentCount) || 0,
        pendingCount: Number(val.pendingCount) || 0,
        lastSentAt: String(val.lastSentAt || '').trim() || undefined,
      };
    });
  }

  return {
    config,
    donatur,
    transaksi,
    panitia,
    antreanPesan,
    adminAkses,
    japriStats,
  };
}

function getLocalState(): AppDataState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.LOCAL_DATA);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppDataState>;
      const normalized = normalizeLoadedState(parsed);
      if (!normalized.adminAkses || normalized.adminAkses.length === 0) {
        normalized.adminAkses = DEFAULT_ADMIN_AKSES;
      }
      return normalized;
    }
  } catch {
    // Ignore malformed local state
  }
  const fresh = normalizeLoadedState();
  fresh.adminAkses = DEFAULT_ADMIN_AKSES;
  return fresh;
}

function saveLocalState(state: AppDataState): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.LOCAL_DATA, JSON.stringify(state));
  } catch {
    try {
      const slimState: AppDataState = {
        ...state,
        transaksi: state.transaksi.map((t) => ({
          ...t,
          linkBuktiDrive: t.linkBuktiDrive.startsWith('data:') ? '' : t.linkBuktiDrive,
        })),
      };
      window.localStorage.setItem(STORAGE_KEYS.LOCAL_DATA, JSON.stringify(slimState));
    } catch {
      // Ignore if still full
    }
  }
}

function formatNowLocal(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function generateLocalDonaturId(existingDonatur: Donatur[], now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const prefix = `DK${String(now.getFullYear()).slice(-2)}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  let maxSeq = 0;
  existingDonatur.forEach((d) => {
    const id = String(d.idDonatur || '').trim().toUpperCase();
    if (id.startsWith(prefix)) {
      const suffix = id.slice(prefix.length);
      const parsed = parseInt(suffix, 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  });
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

async function callGasPost<T>(gasUrl: string, body: Record<string, unknown>): Promise<ApiResult<T>> {
  const response = await fetch(gasUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    redirect: 'follow',
    body: JSON.stringify(body),
  });

  const text = await response.text();
  let parsed: ApiResult<T>;
  try {
    parsed = JSON.parse(text) as ApiResult<T>;
  } catch {
    throw new Error(
      'Respons layanan server tidak sesuai format. Periksa izin akses dan URL layanan sinkronisasi.'
    );
  }
  return parsed;
}

export async function pingGasConnection(
  gasUrl: string
): Promise<ApiResult<{ namaLembaga?: string; serverTime?: string }>> {
  const url = gasUrl.trim();
  if (!isValidGasUrl(url)) {
    return {
      status: 'error',
      message: 'URL layanan sinkronisasi harus diawali https://script.google.com/ dan diakhiri /exec.',
    };
  }
  try {
    const separator = url.includes('?') ? '&' : '?';
    const response = await fetch(`${url}${separator}action=ping`, {
      method: 'GET',
      redirect: 'follow',
    });
    const text = await response.text();
    return JSON.parse(text) as ApiResult<{ namaLembaga?: string; serverTime?: string }>;
  } catch (err) {
    return {
      status: 'error',
      message:
        err instanceof Error
          ? `Gagal menghubungi server: ${err.message}`
          : 'Gagal menghubungi server sinkronisasi.',
    };
  }
}

export async function fetchPublicConfig(
  gasUrl: string
): Promise<ApiResult<PublicBootstrapData>> {
  const url = gasUrl.trim();
  if (!url) {
    const state = getLocalState();
    return {
      status: 'success',
      message: 'Konfigurasi lokal siap.',
      data: {
        config: { ...state.config, waApiKey: '' },
        panitia: state.panitia.map((p) => ({ ...p, noWaPanitia: '' })),
      },
    };
  }

  try {
    const separator = url.includes('?') ? '&' : '?';
    const response = await fetch(`${url}${separator}action=getPublicConfig`, {
      method: 'GET',
      redirect: 'follow',
    });
    const text = await response.text();
    const parsed = JSON.parse(text) as ApiResult<PublicBootstrapData>;
    if (parsed.status === 'success' && parsed.data) {
      const norm = normalizeLoadedState({
        config: parsed.data.config,
        panitia: parsed.data.panitia,
      });
      const bootstrap: PublicBootstrapData = {
        config: norm.config,
        panitia: norm.panitia,
      };
      saveCachedPublicConfig(bootstrap);
      return {
        status: 'success',
        message: parsed.message || 'Konfigurasi publik siap.',
        data: bootstrap,
      };
    }
    return parsed;
  } catch (err) {
    return {
      status: 'error',
      message:
        err instanceof Error
          ? `Gagal memuat konfigurasi: ${err.message}`
          : 'Gagal memuat konfigurasi layanan.',
    };
  }
}

export async function lookupDonaturByWa(
  gasUrl: string,
  noWa: string,
  options?: { forceRefresh?: boolean }
): Promise<ApiResult<DonorLookupResult>> {
  const waCheck = validateAndNormalizeWA(noWa);
  if (!waCheck.valid) {
    return { status: 'error', message: waCheck.error };
  }
  const normalizedWa = waCheck.normalized;

  const url = gasUrl.trim();
  if (url) {
    if (!options?.forceRefresh) {
      const cached = readCachedLookup(normalizedWa);
      if (cached) {
        return {
          status: 'success',
          message: cached.found
            ? 'Data donatur ditemukan (instan).'
            : 'Nomor belum terdaftar sebagai donatur.',
          data: cached,
        };
      }
    }
    try {
      const res = await callGasPost<DonorLookupResult>(url, {
        action: 'lookupDonaturByWa',
        noWa: normalizedWa,
        ...(options?.forceRefresh ? { forceRefresh: true } : {}),
      });
      if (res.status === 'success' && res.data) {
        const normState = normalizeLoadedState({
          donatur: res.data.donatur ? [res.data.donatur] : [],
          transaksi: res.data.transaksi || [],
        });
        const lookupData: DonorLookupResult = {
          found: Boolean(res.data.found),
          normalizedWa: res.data.normalizedWa || normalizedWa,
          donatur: normState.donatur[0],
          transaksi: normState.transaksi,
        };
        writeCachedLookup(normalizedWa, lookupData);
        return {
          status: 'success',
          message: res.message,
          data: lookupData,
        };
      }
      return res;
    } catch (err) {
      return {
        status: 'error',
        message:
          err instanceof Error
            ? `Gagal memeriksa nomor WA: ${err.message}`
            : 'Gagal memeriksa nomor WA pada server.',
      };
    }
  }

  const state = getLocalState();
  const matched = state.donatur.find(
    (d) => (validateAndNormalizeWA(d.noWa).normalized || d.noWa) === normalizedWa
  );
  if (!matched) {
    return {
      status: 'success',
      message: 'Nomor belum terdaftar sebagai donatur.',
      data: {
        found: false,
        normalizedWa,
      },
    };
  }

  const donorTrx = state.transaksi
    .filter((t) => {
      if (t.jenisDonatur === 'Umum' || t.idDonatur === 'UMUM') return false;
      const byId = Boolean(matched.idDonatur && t.idDonatur === matched.idDonatur);
      const byWa = (validateAndNormalizeWA(t.noWa).normalized || t.noWa) === normalizedWa;
      return byId || byWa;
    })
    .sort((a, b) => (b.tanggalTransfer || b.waktuInput).localeCompare(a.tanggalTransfer || a.waktuInput));

  return {
    status: 'success',
    message: 'Data donatur ditemukan (Mode Lokal).',
    data: {
      found: true,
      normalizedWa,
      donatur: matched,
      transaksi: donorTrx,
    },
  };
}

export async function loginAdminByWa(
  gasUrl: string,
  noWa: string
): Promise<ApiResult<AdminSession>> {
  const rawInput = String(noWa || '').trim();
  if (!rawInput) {
    return { status: 'error', message: 'Masukkan nomor HP / WhatsApp terlebih dahulu.' };
  }
  if (hasSuspiciousAuthInput(rawInput)) {
    return {
      status: 'error',
      code: 'INVALID_CREDENTIALS',
      message: 'Input mengandung karakter yang tidak diizinkan. Masukkan nomor WA atau kode akses yang valid.',
    };
  }
  const waCheck = validateAndNormalizeWA(rawInput);

  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost<AdminSession>(url, {
        action: 'loginAdmin',
        noWa: waCheck.valid ? waCheck.normalized : rawInput,
      });
    } catch (err) {
      return {
        status: 'error',
        message:
          err instanceof Error
            ? `Gagal memverifikasi akses admin: ${err.message}`
            : 'Gagal menghubungi server login.',
      };
    }
  }

  const state = getLocalState();
  const list = state.adminAkses || DEFAULT_ADMIN_AKSES;

  // Kondisi khusus: kode akses Super Admin tidak wajib mengikuti format WA (bisa 1 huruf/1 angka)
  let matched = list.find((a) => {
    if (a.role !== 'Super Admin') return false;
    const stored = String(a.noWa || '').trim();
    if (stored === rawInput) return true;
    const storedWa = validateAndNormalizeWA(stored);
    return waCheck.valid && storedWa.valid && storedWa.normalized === waCheck.normalized;
  });

  if (!matched) {
    if (!waCheck.valid) {
      return {
        status: 'error',
        code: 'INVALID_CREDENTIALS',
        message: 'Akses ditolak. Nomor HP / kode akses tidak terdaftar atau berstatus tidak aktif.',
      };
    }
    matched = list.find(
      (a) => (validateAndNormalizeWA(a.noWa).normalized || String(a.noWa || '').trim()) === waCheck.normalized
    );
  }

  if (!matched || matched.status !== 'Aktif') {
    return {
      status: 'error',
      code: 'INVALID_CREDENTIALS',
      message: 'Akses ditolak. Nomor HP / kode akses tidak terdaftar atau berstatus tidak aktif.',
    };
  }
  return {
    status: 'success',
    message: `Login berhasil sebagai ${matched.role} (${matched.nama}).`,
    data: {
      token: `local-admin-${Date.now()}`,
      admin: {
        noWa: matched.noWa,
        nama: matched.nama,
        role: matched.role,
        loginAt: formatNowLocal(),
        allowedMenus: Array.isArray(matched.allowedMenus) ? matched.allowedMenus : undefined,
        allowedWaSessions: Array.isArray(matched.allowedWaSessions)
          ? matched.allowedWaSessions
          : undefined,
      },
    },
  };
}

export async function logoutAdmin(
  gasUrl: string,
  adminToken: string
): Promise<ApiResult<void>> {
  const url = gasUrl.trim();
  const token = String(adminToken || '').trim();
  if (!url || !token) {
    return { status: 'success', message: 'Sesi lokal ditutup.' };
  }
  try {
    return await callGasPost<void>(url, {
      action: 'logoutAdmin',
      adminToken: token,
    });
  } catch {
    return { status: 'success', message: 'Sesi lokal ditutup.' };
  }
}

export async function fetchAdminData(
  gasUrl: string,
  adminToken: string
): Promise<ApiResult<AppDataState>> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'success',
      message: 'Menggunakan penyimpanan lokal perangkat.',
      data: getLocalState(),
    };
  }

  try {
    const parsed = await callGasPost<AppDataState>(url, {
      action: 'getAdminData',
      adminToken,
    });
    if (parsed.status === 'success' && parsed.data) {
      return {
        status: 'success',
        message: parsed.message || 'Data berhasil disinkronkan.',
        data: normalizeLoadedState(parsed.data),
      };
    }
    return parsed;
  } catch (err) {
    return {
      status: 'error',
      message:
        err instanceof Error
          ? `Gagal memuat data admin: ${err.message}`
          : 'Gagal memuat data admin dari server.',
    };
  }
}

export async function fetchInitialData(
  gasUrl: string,
  adminToken?: string
): Promise<ApiResult<AppDataState>> {
  return fetchAdminData(gasUrl, adminToken || '');
}

export async function registerDonatur(
  gasUrl: string,
  payload: RegisterDonaturPayload
): Promise<
  ApiResult<{
    donatur?: Donatur;
    existingDonatur?: Partial<Donatur>;
    notifStatus?: NotifDeliveryResult;
  }>
> {
  const url = gasUrl.trim();
  if (url) {
    try {
      const res = await callGasPost<{
        donatur?: Donatur;
        existingDonatur?: Partial<Donatur>;
        notifStatus?: NotifDeliveryResult;
      }>(url, {
        action: 'registerDonatur',
        ...payload,
      });
      invalidateLookupCache(payload.noWa);
      return res;
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal mendaftarkan donatur.',
      };
    }
  }

  const state = getLocalState();
  const waCheck = validateAndNormalizeWA(payload.noWa);
  if (!waCheck.valid) {
    return { status: 'error', message: waCheck.error };
  }

  const normalizedWa = waCheck.normalized;
  const duplicate = state.donatur.find(
    (d) => (validateAndNormalizeWA(d.noWa).normalized || d.noWa) === normalizedWa
  );
  if (duplicate) {
    return {
      status: 'error',
      code: 'DUPLICATE_WA',
      message: `Nomor WA ${normalizedWa} sudah terdaftar atas nama ${duplicate.namaLengkap} (ID: ${duplicate.idDonatur}).`,
      data: { existingDonatur: duplicate },
    };
  }

  const now = new Date();
  const newDonatur: Donatur = {
    idDonatur: generateLocalDonaturId(state.donatur, now),
    tanggalDaftar: formatNowLocal(),
    namaLengkap: payload.namaLengkap.trim(),
    jenisKelamin: normalizeJenisKelamin(payload.jenisKelamin),
    noWa: normalizedWa,
    email: (payload.email || '').trim(),
    kabId: (payload.kabId || '').trim(),
    domisili: (payload.domisili || '').trim(),
    provinsi: (payload.provinsi || '').trim(),
    pulau: (payload.pulau || '').trim(),
    nominalKomitmen: payload.nominalKomitmen,
    tglJatuhTempo: payload.tglJatuhTempo,
    metodeDaftar: payload.metodeDaftar,
    kodePerantara: (payload.kodePerantara || '').trim(),
    namaPerantara: payload.namaPerantara,
    statusAktif: 'Aktif',
    minatGrupWa: normalizeMinatGrup(payload.minatGrupWa),
    statusGrupWa: 'Belum Bergabung',
  };

  state.donatur.push(newDonatur);
  saveLocalState(state);

  return {
    status: 'success',
    message: `Donatur Tetap ${newDonatur.namaLengkap} berhasil disimpan (Mode Lokal).`,
    data: {
      donatur: newDonatur,
      notifStatus: {
        wa: {
          attempted: false,
          ok: false,
          detail: 'Pengiriman WA otomatis hanya berjalan saat sinkronisasi aktif.',
        },
        waFollowup: {
          attempted: false,
          ok: false,
          detail: 'Pesan arahan save nomor (jeda 1 menit) hanya berjalan saat sinkronisasi aktif.',
        },
        email: {
          attempted: false,
          ok: false,
          detail: 'Pengiriman email otomatis hanya berjalan saat sinkronisasi aktif.',
        },
      },
    },
  };
}

export async function updateDonaturMandiri(
  gasUrl: string,
  payload: UpdateDonaturMandiriPayload
): Promise<ApiResult<{ donatur?: Donatur }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      const res = await callGasPost<{ donatur?: Donatur }>(url, {
        action: 'updateDonaturMandiri',
        ...payload,
      });
      invalidateLookupCache(payload.originalNoWa);
      invalidateLookupCache(payload.noWa);
      return res;
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal memperbarui data donatur.',
      };
    }
  }

  const state = getLocalState();
  const origCheck = validateAndNormalizeWA(payload.originalNoWa);
  const newCheck = validateAndNormalizeWA(payload.noWa);
  if (!origCheck.valid || !newCheck.valid) {
    return { status: 'error', message: newCheck.error || origCheck.error || 'Nomor WA tidak valid.' };
  }
  const origWa = origCheck.normalized;
  const newWa = newCheck.normalized;

  const idx = state.donatur.findIndex(
    (d) =>
      d.idDonatur === payload.idDonatur &&
      (validateAndNormalizeWA(d.noWa).normalized || d.noWa) === origWa
  );
  if (idx === -1) {
    return { status: 'error', message: 'Data donatur tidak ditemukan atau tidak sesuai.' };
  }

  if (newWa !== origWa) {
    const clash = state.donatur.some(
      (d, i) => i !== idx && (validateAndNormalizeWA(d.noWa).normalized || d.noWa) === newWa
    );
    if (clash) {
      return { status: 'error', message: `Nomor WA ${newWa} sudah digunakan oleh donatur lain.` };
    }
  }

  const updated: Donatur = {
    ...state.donatur[idx],
    namaLengkap: payload.namaLengkap.trim(),
    jenisKelamin: normalizeJenisKelamin(payload.jenisKelamin),
    noWa: newWa,
    email: (payload.email || '').trim(),
    kabId: (payload.kabId || '').trim(),
    domisili: (payload.domisili || '').trim(),
    provinsi: (payload.provinsi || '').trim(),
    pulau: (payload.pulau || '').trim(),
    nominalKomitmen: payload.nominalKomitmen,
    tglJatuhTempo: payload.tglJatuhTempo,
    minatGrupWa: normalizeMinatGrup(payload.minatGrupWa),
  };
  state.donatur[idx] = updated;
  saveLocalState(state);

  return {
    status: 'success',
    message: `Data Donatur Tetap ${updated.namaLengkap} berhasil diperbarui (Mode Lokal).`,
    data: { donatur: updated },
  };
}

export async function submitPembayaran(
  gasUrl: string,
  payload: SubmitPembayaranPayload,
  adminToken?: string
): Promise<
  ApiResult<{
    transaksi?: TransaksiDonasi;
    transaksiList?: TransaksiDonasi[];
    savedFileName?: string;
  }>
> {
  const url = gasUrl.trim();
  if (url) {
    try {
      const res = await callGasPost<{
        transaksi?: TransaksiDonasi;
        transaksiList?: TransaksiDonasi[];
        savedFileName?: string;
      }>(url, {
        action: 'submitPembayaran',
        ...(adminToken ? { adminToken } : {}),
        ...payload,
      });
      if (payload.noWa) invalidateLookupCache(payload.noWa);
      return res;
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal mengirim konfirmasi pembayaran.',
      };
    }
  }

  const state = getLocalState();
  const isUmum = normalizeJenisDonatur(payload.jenisDonatur, payload.idDonatur) === 'Umum';
  let normalizedWa = '';
  if (payload.noWa && payload.noWa.trim()) {
    const waCheck = validateAndNormalizeWA(payload.noWa);
    if (!waCheck.valid) {
      return { status: 'error', message: waCheck.error };
    }
    normalizedWa = waCheck.normalized;
  } else if (!isUmum) {
    return { status: 'error', message: 'Nomor WhatsApp donatur tetap wajib diisi.' };
  }

  const finalNamaDonatur = payload.namaDonatur.trim() || (isUmum ? 'Hamba Allah' : '');
  if (!finalNamaDonatur) {
    return { status: 'error', message: 'Nama donatur wajib diisi.' };
  }

  const todayIso = getTodayIsoDate();
  const tglTransfer = extractIsoDateFromDateStr(payload.tanggalTransfer) || todayIso;
  if (tglTransfer < TRANSFER_MIN_DATE) {
    return {
      status: 'error',
      message: `Tanggal transfer tidak boleh sebelum ${TRANSFER_MIN_DATE}.`,
    };
  }
  if (tglTransfer > todayIso) {
    return {
      status: 'error',
      message: 'Tanggal transfer tidak boleh melebihi tanggal hari ini.',
    };
  }

  const rawMonths =
    Array.isArray(payload.bulanTagihanList) && payload.bulanTagihanList.length > 0
      ? payload.bulanTagihanList
      : [payload.bulanTagihan];
  const months = Array.from(new Set(rawMonths.filter((m) => /^\d{4}-\d{2}$/.test(m)))).sort();
  if (months.length === 0) {
    return { status: 'error', message: 'Pilih minimal 1 bulan tagihan yang valid.' };
  }

  const hasFile = Boolean(payload.fileBase64);
  const ext = payload.fileMimeType?.includes('pdf') ? 'pdf' : 'jpg';
  const savedFileName = hasFile
    ? previewAutoRenameFile({
        tanggalTransfer: tglTransfer,
        bulanTagihan: months[0],
        bulanList: months,
        namaDonatur: finalNamaDonatur,
        nominalTransfer: payload.nominalTransfer,
        extension: ext,
      })
    : undefined;

  const now = new Date();
  const ymd = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const baseSeq = state.transaksi.length + 1;
  const totalRp = Math.round(payload.nominalTransfer);

  const matchedDonor = !isUmum
    ? state.donatur.find((d) => d.idDonatur === payload.idDonatur)
    : undefined;
  const komitmenPerBulan = isUmum
    ? 0
    : Math.max(0, Math.round(payload.nominalKomitmenPerBulan ?? matchedDonor?.nominalKomitmen ?? 0));
  const totalKomitmenExpected = komitmenPerBulan * months.length;
  const hasExcess = !isUmum && komitmenPerBulan > 0 && totalRp > totalKomitmenExpected;
  const totalDonasiLainnya = hasExcess ? totalRp - totalKomitmenExpected : 0;

  const basePerMonth = Math.floor(totalRp / months.length);
  const remainder = totalRp % months.length;

  const userNote = (payload.keterangan || '').trim();
  const batchNote =
    !isUmum && months.length > 1
      ? `Bayar sekaligus ${months.length} bln (Total Rp ${totalRp.toLocaleString('id-ID')})`
      : '';
  const excessNote =
    totalDonasiLainnya > 0
      ? `Termasuk Donasi Umum Rp ${totalDonasiLainnya.toLocaleString('id-ID')}`
      : '';
  const finalKeterangan = [userNote, batchNote, excessNote].filter(Boolean).join(' · ');

  const createdRows: TransaksiDonasi[] = (isUmum ? [months[0]] : months).map((bulan, idx) => {
    const seq = String(baseSeq + idx).padStart(3, '0');
    const nominalKomitmenBulan = isUmum
      ? 0
      : hasExcess
      ? komitmenPerBulan
      : basePerMonth + (idx < remainder ? 1 : 0);
    const donasiLainnyaBulan = !isUmum && hasExcess && idx === 0 ? totalDonasiLainnya : 0;
    const nominalTransferBulan = isUmum ? totalRp : nominalKomitmenBulan + donasiLainnyaBulan;

    return {
      idTransaksi: `TRX-${ymd}-${seq}`,
      waktuInput: formatNowLocal(),
      tanggalTransfer: tglTransfer,
      jenisDonatur: isUmum ? 'Umum' : 'Rutin',
      idDonatur: isUmum ? 'UMUM' : payload.idDonatur || '-',
      namaDonatur: finalNamaDonatur,
      noWa: normalizedWa,
      bulanTagihan: bulan,
      nominalKomitmen: nominalKomitmenBulan,
      donasiLainnya: donasiLainnyaBulan,
      nominalTransfer: nominalTransferBulan,
      bankTujuan: payload.bankTujuan || '',
      linkBuktiDrive: payload.fileBase64 || '',
      statusVerifikasi: 'Pending',
      diinputOleh: payload.diinputOleh || 'Donatur (Mandiri)',
      statusPenyaluran: 'Belum Disalurkan',
      keterangan: finalKeterangan,
    };
  });

  state.transaksi.push(...createdRows);
  saveLocalState(state);

  return {
    status: 'success',
    message:
      createdRows.length > 1
        ? `Konfirmasi pembayaran untuk ${createdRows.length} bulan berhasil dicatat (Mode Lokal) dan menunggu verifikasi.`
        : 'Konfirmasi pembayaran berhasil dicatat (Mode Lokal) dan menunggu verifikasi.',
    data: {
      transaksi: createdRows[0],
      transaksiList: createdRows,
      savedFileName,
    },
  };
}

export async function verifikasiTransaksi(
  gasUrl: string,
  idTransaksi: string,
  status: StatusVerifikasi,
  adminToken?: string
): Promise<ApiResult<{ idTransaksi: string; statusVerifikasi: StatusVerifikasi }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost<{ idTransaksi: string; statusVerifikasi: StatusVerifikasi }>(url, {
        action: 'verifikasiTransaksi',
        adminToken: adminToken || '',
        idTransaksi,
        status,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal memperbarui verifikasi transaksi.',
      };
    }
  }

  const state = getLocalState();
  const idx = state.transaksi.findIndex((t) => t.idTransaksi === idTransaksi);
  if (idx === -1) {
    return { status: 'error', message: `Transaksi ${idTransaksi} tidak ditemukan.` };
  }
  state.transaksi[idx].statusVerifikasi = status;
  if (status === 'Ditolak') {
    state.transaksi[idx].statusPenyaluran = 'Belum Disalurkan';
  }
  saveLocalState(state);

  return {
    status: 'success',
    message: `Transaksi ${idTransaksi} berhasil diubah menjadi ${status}.`,
    data: { idTransaksi, statusVerifikasi: status },
  };
}

export async function updateStatusPenyaluran(
  gasUrl: string,
  idTransaksi: string,
  statusPenyaluran: StatusPenyaluran,
  adminToken?: string
): Promise<ApiResult<{ idTransaksi: string; statusPenyaluran: StatusPenyaluran }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost<{ idTransaksi: string; statusPenyaluran: StatusPenyaluran }>(url, {
        action: 'updateStatusPenyaluran',
        adminToken: adminToken || '',
        idTransaksi,
        statusPenyaluran,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal memperbarui status penyaluran.',
      };
    }
  }

  const state = getLocalState();
  const idx = state.transaksi.findIndex((t) => t.idTransaksi === idTransaksi);
  if (idx === -1) {
    return { status: 'error', message: `Transaksi ${idTransaksi} tidak ditemukan.` };
  }
  state.transaksi[idx].statusPenyaluran = statusPenyaluran;
  saveLocalState(state);

  return {
    status: 'success',
    message: `Status penyaluran ${idTransaksi} diubah menjadi ${statusPenyaluran}.`,
    data: { idTransaksi, statusPenyaluran },
  };
}

export async function updateStatusDonatur(
  gasUrl: string,
  idDonatur: string,
  status: StatusAktif,
  adminToken?: string
): Promise<ApiResult<{ idDonatur: string; statusAktif: StatusAktif }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost<{ idDonatur: string; statusAktif: StatusAktif }>(url, {
        action: 'updateStatusDonatur',
        adminToken: adminToken || '',
        idDonatur,
        status,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal memperbarui status donatur.',
      };
    }
  }

  const state = getLocalState();
  const idx = state.donatur.findIndex((d) => d.idDonatur === idDonatur);
  if (idx === -1) {
    return { status: 'error', message: `Donatur ${idDonatur} tidak ditemukan.` };
  }
  state.donatur[idx].statusAktif = status;
  saveLocalState(state);

  return {
    status: 'success',
    message: `Status donatur ${idDonatur} diubah menjadi ${status}.`,
    data: { idDonatur, statusAktif: status },
  };
}

export async function updateStatusGrupDonatur(
  gasUrl: string,
  idDonatur: string,
  statusGrupWa: StatusGrupWa,
  minatGrupWa?: MinatGrupWa,
  adminToken?: string
): Promise<ApiResult<{ idDonatur: string; statusGrupWa: StatusGrupWa; minatGrupWa?: MinatGrupWa }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost<{
        idDonatur: string;
        statusGrupWa: StatusGrupWa;
        minatGrupWa?: MinatGrupWa;
      }>(url, {
        action: 'updateStatusGrupDonatur',
        adminToken: adminToken || '',
        idDonatur,
        statusGrupWa,
        minatGrupWa,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal memperbarui status grup WA.',
      };
    }
  }

  const state = getLocalState();
  const idx = state.donatur.findIndex((d) => d.idDonatur === idDonatur);
  if (idx === -1) {
    return { status: 'error', message: `Donatur ${idDonatur} tidak ditemukan.` };
  }
  state.donatur[idx].statusGrupWa = statusGrupWa;
  if (minatGrupWa) {
    state.donatur[idx].minatGrupWa = minatGrupWa;
  }
  saveLocalState(state);

  return {
    status: 'success',
    message: `Status grup WA donatur ${idDonatur} diperbarui menjadi ${statusGrupWa}.`,
    data: { idDonatur, statusGrupWa, minatGrupWa: state.donatur[idx].minatGrupWa },
  };
}

export async function bulkUpdateStatusGrupDonatur(
  gasUrl: string,
  ids: string[],
  statusGrupWa: StatusGrupWa,
  adminToken?: string
): Promise<ApiResult<{ updatedIds: string[]; statusGrupWa: StatusGrupWa }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost<{ updatedIds: string[]; statusGrupWa: StatusGrupWa }>(url, {
        action: 'bulkUpdateStatusGrupDonatur',
        adminToken: adminToken || '',
        ids,
        statusGrupWa,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal memperbarui status grup massal.',
      };
    }
  }

  const idSet = new Set(ids);
  const state = getLocalState();
  const updatedIds: string[] = [];
  state.donatur = state.donatur.map((d) => {
    if (idSet.has(d.idDonatur)) {
      updatedIds.push(d.idDonatur);
      return { ...d, statusGrupWa };
    }
    return d;
  });
  saveLocalState(state);

  return {
    status: 'success',
    message: `${updatedIds.length} donatur berhasil diperbarui menjadi ${statusGrupWa}.`,
    data: { updatedIds, statusGrupWa },
  };
}

export async function syncGroupMembers(
  gasUrl: string,
  adminToken?: string,
  options?: {
    memberPhones?: string[];
    markOthersNotJoined?: boolean;
    sessionId?: string;
  }
): Promise<ApiResult<SyncGroupMembersResult>> {
  const url = gasUrl.trim();
  const cleanPhones = Array.isArray(options?.memberPhones)
    ? Array.from(
        new Set(
          options!.memberPhones
            .map((p) => validateAndNormalizeWA(p).normalized || '')
            .filter(Boolean)
        )
      )
    : [];

  if (url) {
    try {
      const res = await callGasPost<SyncGroupMembersResult>(url, {
        action: 'syncGroupMembers',
        adminToken: adminToken || '',
        memberPhones: cleanPhones,
        markOthersNotJoined: Boolean(options?.markOthersNotJoined),
        sessionId: options?.sessionId || '',
      });
      invalidateLookupCache();
      return res;
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal menyinkronkan anggota Grup WA.',
      };
    }
  }

  if (cleanPhones.length === 0) {
    return {
      status: 'error',
      message:
        'Mode Lokal tidak terhubung ke API ReChat. Gunakan fitur "Cocokkan dari Scrab Nomor ReChat" untuk menempel daftar nomor anggota grup.',
    };
  }

  const phoneSet = new Set(cleanPhones);
  const state = getLocalState();
  const updatedJoinedIds: string[] = [];
  const updatedNotJoinedIds: string[] = [];
  let matchedDonors = 0;
  let alreadyJoined = 0;

  state.donatur = state.donatur.map((d) => {
    const norm = validateAndNormalizeWA(d.noWa).normalized || d.noWa;
    const isInGroup = phoneSet.has(norm);
    if (isInGroup) {
      matchedDonors += 1;
      if (d.statusGrupWa === 'Sudah Bergabung') {
        alreadyJoined += 1;
      } else {
        updatedJoinedIds.push(d.idDonatur);
        return { ...d, statusGrupWa: 'Sudah Bergabung' as StatusGrupWa };
      }
    } else if (options?.markOthersNotJoined && d.statusGrupWa === 'Sudah Bergabung') {
      updatedNotJoinedIds.push(d.idDonatur);
      return { ...d, statusGrupWa: 'Belum Bergabung' as StatusGrupWa };
    }
    return d;
  });

  saveLocalState(state);
  return {
    status: 'success',
    message: `Deteksi selesai (Mode Lokal): ${matchedDonors} donatur cocok sebagai anggota grup, ${updatedJoinedIds.length} baru ditandai Sudah Bergabung.`,
    data: {
      source: 'local',
      totalExtracted: cleanPhones.length,
      matchedDonors,
      newlyJoined: updatedJoinedIds.length,
      newlyNotJoined: updatedNotJoinedIds.length,
      alreadyJoined,
      updatedJoinedIds,
      updatedNotJoinedIds,
    },
  };
}

export async function sendBroadcastSingle(
  gasUrl: string,
  payload: SendBroadcastSinglePayload,
  adminToken?: string
): Promise<
  ApiResult<{
    ok: boolean;
    detail: string;
    emailDetail?: string;
    antreanItem?: ScheduledMessageItem;
  }>
> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'error',
      message: 'Kirim broadcast otomatis memerlukan sinkronisasi layanan aktif. Gunakan opsi Salin Teks atau Buka wa.me untuk mode lokal.',
    };
  }
  try {
    return await callGasPost<{
      ok: boolean;
      detail: string;
      emailDetail?: string;
      antreanItem?: ScheduledMessageItem;
    }>(url, {
      action: 'sendBroadcastSingle',
      adminToken: adminToken || '',
      ...payload,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal mengirim pesan broadcast.',
    };
  }
}

export async function uploadBroadcastFlyer(
  gasUrl: string,
  payload: UploadFlyerPayload,
  adminToken?: string
): Promise<ApiResult<UploadFlyerResult>> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'error',
      message:
        'Upload flyer ke Google Drive memerlukan koneksi server aktif agar gambar dapat dikirim via WhatsApp.',
    };
  }
  try {
    return await callGasPost<UploadFlyerResult>(url, {
      action: 'uploadBroadcastFlyer',
      adminToken: adminToken || '',
      ...payload,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal mengunggah gambar flyer broadcast.',
    };
  }
}

export async function saveInviteTemplates(
  gasUrl: string,
  waInviteTemplates: string[],
  adminToken?: string
): Promise<ApiResult<{ config: LembagaConfig }>> {
  const clean = waInviteTemplates.map((t) => String(t || '').trim()).filter(Boolean);
  if (clean.length === 0) {
    return {
      status: 'error',
      message: 'Minimal harus ada 1 variasi template ajakan donatur baru.',
    };
  }

  const url = gasUrl.trim();
  if (url) {
    try {
      const res = await callGasPost<{ config: LembagaConfig }>(url, {
        action: 'saveInviteTemplates',
        adminToken: adminToken || '',
        waInviteTemplates: clean,
      });
      if (res.status === 'success' && res.data?.config) {
        const norm = normalizeLoadedState({ config: res.data.config });
        return {
          ...res,
          data: { config: norm.config },
        };
      }
      return res;
    } catch (err) {
      return {
        status: 'error',
        message:
          err instanceof Error ? err.message : 'Gagal menyimpan template ajakan donatur baru.',
      };
    }
  }

  const state = getLocalState();
  state.config = {
    ...state.config,
    waInviteTemplates: clean,
  };
  saveLocalState(state);
  return {
    status: 'success',
    message: `${clean.length} variasi template ajakan donatur baru disimpan (Mode Lokal).`,
    data: { config: state.config },
  };
}

export async function sendAdminGroupReport(
  gasUrl: string,
  payload: SendAdminGroupReportPayload,
  adminToken?: string
): Promise<ApiResult<SendAdminGroupReportResult>> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'error',
      message:
        'Pengiriman notifikasi WA memerlukan koneksi layanan sinkronisasi aktif. Anda tetap dapat mengunduh grafik secara langsung.',
    };
  }
  try {
    return await callGasPost<SendAdminGroupReportResult>(url, {
      action: 'sendAdminGroupReport',
      adminToken: adminToken || '',
      ...payload,
    });
  } catch (err) {
    return {
      status: 'error',
      message:
        err instanceof Error
          ? err.message
          : 'Gagal mengirim notifikasi laporan ke WhatsApp.',
    };
  }
}

export async function saveReportSettings(
  gasUrl: string,
  payload: SaveReportSettingsPayload,
  adminToken?: string
): Promise<ApiResult<{ config: LembagaConfig }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      const res = await callGasPost<{ config: LembagaConfig }>(url, {
        action: 'saveReportSettings',
        adminToken: adminToken || '',
        ...payload,
      });
      if (res.status === 'success' && res.data?.config) {
        const norm = normalizeLoadedState({ config: res.data.config });
        return {
          ...res,
          data: { config: norm.config },
        };
      }
      return res;
    } catch (err) {
      return {
        status: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan pengaturan template & jadwal rekap.',
      };
    }
  }

  const state = getLocalState();
  const nextTemplates = payload.reportTemplates
    ? normalizeReportTemplates({
        ...(state.config.reportTemplates || DEFAULT_REPORT_TEMPLATES),
        ...payload.reportTemplates,
      })
    : normalizeReportTemplates(state.config.reportTemplates);
  const nextTargets = Array.isArray(payload.reportTargets)
    ? normalizeReportTargets(payload.reportTargets)
    : normalizeReportTargets(state.config.reportTargets);
  const nextAuto = payload.autoReportConfig
    ? normalizeAutoReportConfig(payload.autoReportConfig)
    : normalizeAutoReportConfig(state.config.autoReportConfig);

  state.config = {
    ...state.config,
    reportTemplates: nextTemplates,
    reportTargets: nextTargets,
    autoReportConfig: nextAuto,
  };
  saveLocalState(state);
  return {
    status: 'success',
    message: 'Pengaturan template & jadwal rekap otomatis disimpan (Mode Lokal).',
    data: { config: state.config },
  };
}

export async function runAutoReportNow(
  gasUrl: string,
  adminToken?: string,
  overrideConfig?: Partial<AutoReportScheduleConfig>
): Promise<ApiResult<{ detail: string; reportId?: string; config?: LembagaConfig }>> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'error',
      message: 'Uji kirim rekap otomatis memerlukan koneksi server Apps Script aktif.',
    };
  }
  try {
    const res = await callGasPost<{ detail: string; reportId?: string; config?: LembagaConfig }>(
      url,
      {
        action: 'runAutoReportNow',
        adminToken: adminToken || '',
        overrideConfig: overrideConfig || null,
      }
    );
    if (res.status === 'success' && res.data?.config) {
      const norm = normalizeLoadedState({ config: res.data.config });
      return {
        ...res,
        data: { ...res.data, config: norm.config },
      };
    }
    return res;
  } catch (err) {
    return {
      status: 'error',
      message:
        err instanceof Error ? err.message : 'Gagal menjalankan kirim rekap otomatis sekarang.',
    };
  }
}

export async function scheduleWaBroadcast(
  gasUrl: string,
  items: ScheduleBroadcastItemPayload[],
  adminToken?: string
): Promise<ApiResult<{ queuedCount: number; antreanPesan: ScheduledMessageItem[] }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost<{ queuedCount: number; antreanPesan: ScheduledMessageItem[] }>(url, {
        action: 'scheduleBroadcast',
        adminToken: adminToken || '',
        items,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal menjadwalkan broadcast.',
      };
    }
  }

  const state = getLocalState();
  const nowStr = formatNowLocal();
  const existing = state.antreanPesan || [];
  const created: ScheduledMessageItem[] = items.map((item, idx) => ({
    idAntrean: `MSG-${Date.now()}-${String(idx + 1).padStart(3, '0')}`,
    waktuBuat: nowStr,
    jadwalKirim: item.jadwalKirim,
    jenisPesan: item.jenisPesan || 'Broadcast',
    idDonatur: item.idDonatur,
    namaDonatur: item.namaDonatur,
    noWa: item.noWa,
    isiPesan: item.isiPesan,
    mediaUrl: item.mediaUrl || '',
    sessionId: item.sessionId || '',
    status: 'Menunggu',
    keteranganHasil: 'Tersimpan lokal (aktifkan sinkronisasi agar terkirim otomatis).',
    waktuTerkirim: '',
  }));
  state.antreanPesan = [...created, ...existing];
  saveLocalState(state);

  return {
    status: 'success',
    message: `${created.length} pesan ditambahkan ke daftar jadwal (Mode Lokal).`,
    data: { queuedCount: created.length, antreanPesan: state.antreanPesan },
  };
}

export async function processScheduledQueue(
  gasUrl: string,
  adminToken?: string
): Promise<ApiResult<{ processedCount: number; antreanPesan: ScheduledMessageItem[] }>> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'error',
      message: 'Pemrosesan antrean otomatis memerlukan layanan sinkronisasi aktif.',
    };
  }
  try {
    return await callGasPost<{ processedCount: number; antreanPesan: ScheduledMessageItem[] }>(
      url,
      { action: 'processQueue', adminToken: adminToken || '' }
    );
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memproses antrean terjadwal.',
    };
  }
}

export async function cancelScheduledMessage(
  gasUrl: string,
  idAntrean: string,
  adminToken?: string
): Promise<ApiResult<{ idAntrean: string; antreanPesan?: ScheduledMessageItem[] }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost<{ idAntrean: string; antreanPesan?: ScheduledMessageItem[] }>(url, {
        action: 'cancelScheduledMessage',
        adminToken: adminToken || '',
        idAntrean,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal membatalkan antrean pesan.',
      };
    }
  }

  const state = getLocalState();
  state.antreanPesan = (state.antreanPesan || []).map((item) =>
    item.idAntrean === idAntrean
      ? { ...item, status: 'Dibatalkan' as QueueStatus, keteranganHasil: 'Dibatalkan pengurus.' }
      : item
  );
  saveLocalState(state);

  return {
    status: 'success',
    message: `Antrean ${idAntrean} dibatalkan.`,
    data: { idAntrean, antreanPesan: state.antreanPesan },
  };
}

export async function controlQueueItems(
  gasUrl: string,
  operation: 'pause' | 'resume' | 'stop' | 'delete',
  ids: string[],
  adminToken?: string
): Promise<
  ApiResult<{
    operation: string;
    updatedCount: number;
    deletedCount: number;
    skippedCount?: number;
    antreanPesan: ScheduledMessageItem[];
    japriStats?: Record<string, JapriStatEntry>;
  }>
> {
  const cleanIds = Array.from(new Set(ids.map((id) => String(id || '').trim()).filter(Boolean)));
  if (cleanIds.length === 0) {
    return {
      status: 'error',
      message: 'Pilih minimal 1 antrean notifikasi terlebih dahulu.',
    };
  }

  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost(url, {
        action: 'updateQueueItems',
        adminToken: adminToken || '',
        operation,
        ids: cleanIds,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal memperbarui status antrean notifikasi.',
      };
    }
  }

  const state = getLocalState();
  const idSet = new Set(cleanIds);
  const nowStr = new Date().toISOString().slice(0, 19).replace('T', ' ');
  let updatedCount = 0;
  let deletedCount = 0;
  let skippedCount = 0;

  if (operation === 'delete') {
    const nextList: ScheduledMessageItem[] = [];
    for (const item of state.antreanPesan || []) {
      if (idSet.has(item.idAntrean)) {
        if (item.status !== 'Terkirim') {
          deletedCount++;
          continue;
        } else {
          skippedCount++;
        }
      }
      nextList.push(item);
    }
    state.antreanPesan = nextList;
  } else {
    state.antreanPesan = (state.antreanPesan || []).map((item) => {
      if (!idSet.has(item.idAntrean)) return item;
      if (operation === 'pause') {
        if (item.status === 'Menunggu' || item.status === 'Diproses') {
          updatedCount++;
          return {
            ...item,
            status: 'Dijeda' as QueueStatus,
            keteranganHasil: `Dijeda oleh pengurus (${nowStr})`,
          };
        }
        skippedCount++;
        return item;
      }
      if (operation === 'resume') {
        if (
          item.status === 'Dijeda' ||
          item.status === 'Gagal' ||
          item.status === 'Dibatalkan'
        ) {
          updatedCount++;
          return {
            ...item,
            status: 'Menunggu' as QueueStatus,
            keteranganHasil: `Dilanjutkan/antre ulang oleh pengurus (${nowStr})`,
          };
        }
        skippedCount++;
        return item;
      }
      // stop
      if (
        item.status === 'Menunggu' ||
        item.status === 'Diproses' ||
        item.status === 'Dijeda'
      ) {
        updatedCount++;
        return {
          ...item,
          status: 'Dibatalkan' as QueueStatus,
          keteranganHasil: `Dihentikan oleh pengurus (${nowStr})`,
        };
      }
      skippedCount++;
      return item;
    });
  }

  saveLocalState(state);

  const messageMap: Record<'pause' | 'resume' | 'stop' | 'delete', string> = {
    pause:
      updatedCount > 0
        ? `${updatedCount} notifikasi berhasil dijeda.`
        : 'Tidak ada notifikasi aktif yang dapat dijeda.',
    resume:
      updatedCount > 0
        ? `${updatedCount} notifikasi berhasil dilanjutkan kembali ke antrean.`
        : 'Tidak ada notifikasi yang dapat dilanjutkan.',
    stop:
      updatedCount > 0
        ? `${updatedCount} notifikasi berhasil dihentikan.`
        : 'Tidak ada notifikasi aktif yang dapat dihentikan.',
    delete:
      deletedCount > 0
        ? `${deletedCount} draf notifikasi berhasil dihapus.`
        : 'Tidak ada draf notifikasi yang dapat dihapus.',
  };

  return {
    status: 'success',
    message: messageMap[operation],
    data: {
      operation,
      updatedCount,
      deletedCount,
      skippedCount,
      antreanPesan: state.antreanPesan || [],
    },
  };
}

export async function savePengaturan(
  gasUrl: string,
  payload: SavePengaturanPayload,
  adminToken?: string
): Promise<ApiResult<{ config: LembagaConfig }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      const res = await callGasPost<{ config: LembagaConfig }>(url, {
        action: 'savePengaturan',
        adminToken: adminToken || '',
        ...payload,
      });
      if (res.status === 'success' && res.data?.config) {
        const norm = normalizeLoadedState({ config: res.data.config });
        saveCachedPublicConfig({ config: { ...norm.config, waApiKey: '' }, panitia: [] });
        return {
          ...res,
          data: { config: norm.config },
        };
      }
      return res;
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan ke server.',
      };
    }
  }

  const state = getLocalState();
  const cleanWaTemplates = payload.waTemplates.map((t) => t.trim()).filter(Boolean);
  const cleanFollowupTemplates = payload.waFollowupTemplates.map((t) => t.trim()).filter(Boolean);
  const cleanReminderTemplates = payload.waReminderTemplates.map((t) => t.trim()).filter(Boolean);
  const cleanInviteTemplates = (payload.waInviteTemplates || [])
    .map((t) => t.trim())
    .filter(Boolean);

  const emailDaftar =
    payload.emailTemplateDaftar?.subject.trim() && payload.emailTemplateDaftar?.body.trim()
      ? {
          subject: payload.emailTemplateDaftar.subject.trim(),
          body: payload.emailTemplateDaftar.body.trim(),
        }
      : DEFAULT_EMAIL_TEMPLATE_DAFTAR;

  const emailReminder =
    payload.emailTemplateReminder?.subject.trim() && payload.emailTemplateReminder?.body.trim()
      ? {
          subject: payload.emailTemplateReminder.subject.trim(),
          body: payload.emailTemplateReminder.body.trim(),
        }
      : DEFAULT_EMAIL_TEMPLATE_REMINDER;

  const updatedConfig: LembagaConfig = {
    ...state.config,
    namaLembaga: sanitizeLegacyBrandText(payload.namaLembaga.trim()) || DEFAULT_CONFIG.namaLembaga,
    tagline: sanitizeLegacyBrandText(payload.tagline.trim()) || DEFAULT_CONFIG.tagline,
    logoUrl: payload.logoBase64 || payload.logoUrl || '',
    qrisUrl: payload.qrisBase64 || payload.qrisUrl || '',
    qrisMerchantName: sanitizeLegacyBrandText(payload.qrisMerchantName.trim()),
    showQris: payload.showQris,
    showRekening: payload.showRekening,
    defaultNominal: payload.defaultNominal > 0 ? payload.defaultNominal : 50000,
    defaultTglPengingat:
      payload.defaultTglPengingat >= 1 && payload.defaultTglPengingat <= 31
        ? payload.defaultTglPengingat
        : 5,
    catatanPembayaran: sanitizeLegacyBrandText(payload.catatanPembayaran.trim()),
    infoRekening:
      payload.infoRekening.length > 0 ? payload.infoRekening : DEFAULT_CONFIG.infoRekening,
    enableWaNotif: payload.enableWaNotif,
    waProvider:
      payload.waProvider !== undefined
        ? payload.waProvider === 'wagate'
          ? 'wagate'
          : 'rechat'
        : state.config.waProvider || 'rechat',
    waEndpointUrl:
      payload.waEndpointUrl !== undefined
        ? payload.waEndpointUrl.trim() || DEFAULT_CONFIG.waEndpointUrl
        : state.config.waEndpointUrl || DEFAULT_CONFIG.waEndpointUrl,
    waApiKey:
      payload.waApiKey !== undefined ? payload.waApiKey.trim() : state.config.waApiKey || '',
    wagateBaseUrl:
      (payload.wagateBaseUrl || state.config.wagateBaseUrl || DEFAULT_WAGATE_BASE_URL).trim() ||
      DEFAULT_WAGATE_BASE_URL,
    wagateApiToken:
      payload.wagateApiToken !== undefined
        ? payload.wagateApiToken.trim()
        : state.config.wagateApiToken || '',
    wagateDefaultSessionId:
      payload.wagateDefaultSessionId !== undefined
        ? payload.wagateDefaultSessionId.trim()
        : state.config.wagateDefaultSessionId || '',
    wagateConfigured: Boolean(
      (payload.wagateApiToken !== undefined
        ? payload.wagateApiToken.trim()
        : state.config.wagateApiToken || '')
    ),
    adminDefaultMenus:
      Array.isArray(payload.adminDefaultMenus) && payload.adminDefaultMenus.length > 0
        ? payload.adminDefaultMenus
        : state.config.adminDefaultMenus || DEFAULT_ADMIN_MENUS,
    waTemplates: cleanWaTemplates.length > 0 ? cleanWaTemplates : DEFAULT_WA_TEMPLATES,
    waFollowupTemplates:
      cleanFollowupTemplates.length > 0
        ? cleanFollowupTemplates
        : DEFAULT_WA_FOLLOWUP_TEMPLATES,
    waFollowupDelaySec:
      payload.waFollowupDelaySec >= 15 && payload.waFollowupDelaySec <= 600
        ? Math.round(payload.waFollowupDelaySec)
        : 60,
    waReminderTemplates:
      cleanReminderTemplates.length > 0
        ? cleanReminderTemplates
        : DEFAULT_WA_REMINDER_TEMPLATES,
    waInviteTemplates:
      cleanInviteTemplates.length > 0
        ? cleanInviteTemplates
        : state.config.waInviteTemplates?.length
        ? state.config.waInviteTemplates
        : DEFAULT_WA_INVITE_TEMPLATES,
    showWaGroupPublic: payload.showWaGroupPublic,
    waGroupName: sanitizeLegacyBrandText(payload.waGroupName.trim()) || DEFAULT_CONFIG.waGroupName,
    waGroupLink: payload.waGroupLink.trim(),
    waGroupId:
      payload.waGroupId !== undefined ? payload.waGroupId.trim() : state.config.waGroupId || '',
    callCenterWa: payload.callCenterWa.trim(),
    callCenterLabel:
      sanitizeLegacyBrandText(payload.callCenterLabel.trim()) || DEFAULT_CONFIG.callCenterLabel,
    waManualConfirmTemplate:
      payload.waManualConfirmTemplate.trim() || DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE,
    enableAdminWaGroupNotif: payload.enableAdminWaGroupNotif,
    adminWaGroupName:
      sanitizeLegacyBrandText(payload.adminWaGroupName.trim()) || DEFAULT_CONFIG.adminWaGroupName,
    adminWaGroupLink: payload.adminWaGroupLink.trim(),
    adminWaGroupId:
      payload.adminWaGroupId !== undefined
        ? payload.adminWaGroupId.trim()
        : state.config.adminWaGroupId || '',
    enableEmailNotif: payload.enableEmailNotif,
    emailSenderAlias:
      payload.emailSenderAlias !== undefined
        ? payload.emailSenderAlias.trim() || DEFAULT_CONFIG.emailSenderAlias
        : state.config.emailSenderAlias || DEFAULT_CONFIG.emailSenderAlias,
    emailSenderName:
      sanitizeLegacyBrandText(payload.emailSenderName.trim()) || DEFAULT_CONFIG.emailSenderName,
    emailTemplateDaftar: emailDaftar,
    emailTemplateReminder: emailReminder,
    emailTemplates: [emailDaftar, emailReminder],
    reportTemplates: normalizeReportTemplates(state.config.reportTemplates),
    reportTargets: normalizeReportTargets(state.config.reportTargets),
    autoReportConfig: normalizeAutoReportConfig(state.config.autoReportConfig),
  };
  state.config = updatedConfig;
  saveLocalState(state);
  saveCachedPublicConfig({
    config: { ...updatedConfig, waApiKey: '', wagateApiToken: '' },
    panitia: state.panitia,
  });

  return {
    status: 'success',
    message: 'Pengaturan aplikasi berhasil disimpan (Mode Lokal).',
    data: { config: updatedConfig },
  };
}

export async function saveAppTextsAndNotif(
  gasUrl: string,
  payload: SaveAppTextsAndNotifPayload,
  adminToken?: string
): Promise<ApiResult<{ config: LembagaConfig }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      const res = await callGasPost<{ config: LembagaConfig }>(url, {
        action: 'saveAppTextsAndNotif',
        adminToken: adminToken || '',
        ...payload,
      });
      if (res.status === 'success' && res.data?.config) {
        const norm = normalizeLoadedState({ config: res.data.config });
        saveCachedPublicConfig({ config: { ...norm.config, waApiKey: '' }, panitia: [] });
        return {
          ...res,
          data: { config: norm.config },
        };
      }
      return res;
    } catch (err) {
      return {
        status: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyimpan teks tampilan dan format notifikasi.',
      };
    }
  }

  const state = getLocalState();
  const nextEmailDaftar =
    payload.emailTemplateDaftar?.subject.trim() && payload.emailTemplateDaftar?.body.trim()
      ? {
          subject: payload.emailTemplateDaftar.subject.trim(),
          body: payload.emailTemplateDaftar.body.trim(),
        }
      : state.config.emailTemplateDaftar || DEFAULT_EMAIL_TEMPLATE_DAFTAR;
  const nextEmailReminder =
    payload.emailTemplateReminder?.subject.trim() && payload.emailTemplateReminder?.body.trim()
      ? {
          subject: payload.emailTemplateReminder.subject.trim(),
          body: payload.emailTemplateReminder.body.trim(),
        }
      : state.config.emailTemplateReminder || DEFAULT_EMAIL_TEMPLATE_REMINDER;

  const updatedConfig: LembagaConfig = {
    ...state.config,
    ...(payload.faviconUrl !== undefined ? { faviconUrl: payload.faviconUrl.trim() } : {}),
    ...(payload.appBrandName !== undefined
      ? { appBrandName: payload.appBrandName.trim() || APP_BRAND_NAME }
      : {}),
    ...(payload.appProgramFocus !== undefined
      ? { appProgramFocus: payload.appProgramFocus.trim() || APP_PROGRAM_FOCUS }
      : {}),
    ...(payload.namaLembaga !== undefined
      ? { namaLembaga: payload.namaLembaga.trim() || DEFAULT_CONFIG.namaLembaga }
      : {}),
    ...(payload.tagline !== undefined
      ? { tagline: payload.tagline.trim() || DEFAULT_CONFIG.tagline }
      : {}),
    ...(payload.browserTitleFormat !== undefined
      ? { browserTitleFormat: payload.browserTitleFormat.trim() || DEFAULT_BROWSER_TITLE_FORMAT }
      : {}),
    ...(payload.publicDaftarTitle !== undefined
      ? { publicDaftarTitle: payload.publicDaftarTitle.trim() || DEFAULT_PUBLIC_DAFTAR_TITLE }
      : {}),
    ...(payload.publicDaftarSubtitle !== undefined
      ? {
          publicDaftarSubtitle:
            payload.publicDaftarSubtitle.trim() || DEFAULT_PUBLIC_DAFTAR_SUBTITLE,
        }
      : {}),
    ...(payload.publicBayarTitle !== undefined
      ? { publicBayarTitle: payload.publicBayarTitle.trim() || DEFAULT_PUBLIC_BAYAR_TITLE }
      : {}),
    ...(payload.publicBayarSubtitle !== undefined
      ? {
          publicBayarSubtitle: payload.publicBayarSubtitle.trim() || DEFAULT_PUBLIC_BAYAR_SUBTITLE,
        }
      : {}),
    ...(payload.adminLoginTitle !== undefined
      ? { adminLoginTitle: payload.adminLoginTitle.trim() || DEFAULT_ADMIN_LOGIN_TITLE }
      : {}),
    ...(payload.adminLoginSubtitle !== undefined
      ? { adminLoginSubtitle: payload.adminLoginSubtitle.trim() || DEFAULT_ADMIN_LOGIN_SUBTITLE }
      : {}),
    ...(payload.catatanPembayaran !== undefined
      ? { catatanPembayaran: payload.catatanPembayaran.trim() }
      : {}),
    ...(payload.callCenterLabel !== undefined
      ? { callCenterLabel: payload.callCenterLabel.trim() || DEFAULT_CONFIG.callCenterLabel }
      : {}),
    ...(payload.enableWaNotif !== undefined ? { enableWaNotif: payload.enableWaNotif } : {}),
    ...(payload.enableAdminWaGroupNotif !== undefined
      ? { enableAdminWaGroupNotif: payload.enableAdminWaGroupNotif }
      : {}),
    ...(payload.waFollowupDelaySec !== undefined
      ? {
          waFollowupDelaySec:
            payload.waFollowupDelaySec >= 15 && payload.waFollowupDelaySec <= 600
              ? Math.round(payload.waFollowupDelaySec)
              : 60,
        }
      : {}),
    ...(Array.isArray(payload.waTemplates)
      ? {
          waTemplates:
            payload.waTemplates.map((t) => t.trim()).filter(Boolean).length > 0
              ? payload.waTemplates.map((t) => t.trim()).filter(Boolean)
              : DEFAULT_WA_TEMPLATES,
        }
      : {}),
    ...(Array.isArray(payload.waFollowupTemplates)
      ? {
          waFollowupTemplates:
            payload.waFollowupTemplates.map((t) => t.trim()).filter(Boolean).length > 0
              ? payload.waFollowupTemplates.map((t) => t.trim()).filter(Boolean)
              : DEFAULT_WA_FOLLOWUP_TEMPLATES,
        }
      : {}),
    ...(Array.isArray(payload.waReminderTemplates)
      ? {
          waReminderTemplates:
            payload.waReminderTemplates.map((t) => t.trim()).filter(Boolean).length > 0
              ? payload.waReminderTemplates.map((t) => t.trim()).filter(Boolean)
              : DEFAULT_WA_REMINDER_TEMPLATES,
        }
      : {}),
    ...(Array.isArray(payload.waInviteTemplates)
      ? {
          waInviteTemplates:
            payload.waInviteTemplates.map((t) => t.trim()).filter(Boolean).length > 0
              ? payload.waInviteTemplates.map((t) => t.trim()).filter(Boolean)
              : DEFAULT_WA_INVITE_TEMPLATES,
        }
      : {}),
    ...(payload.waManualConfirmTemplate !== undefined
      ? {
          waManualConfirmTemplate:
            payload.waManualConfirmTemplate.trim() || DEFAULT_WA_MANUAL_CONFIRM_TEMPLATE,
        }
      : {}),
    ...(payload.waAdminRegisterTemplate !== undefined
      ? {
          waAdminRegisterTemplate:
            payload.waAdminRegisterTemplate.trim() || DEFAULT_WA_ADMIN_REGISTER_TEMPLATE,
        }
      : {}),
    ...(payload.waAdminPaymentTemplate !== undefined
      ? {
          waAdminPaymentTemplate:
            payload.waAdminPaymentTemplate.trim() || DEFAULT_WA_ADMIN_PAYMENT_TEMPLATE,
        }
      : {}),
    ...(payload.enableEmailNotif !== undefined
      ? { enableEmailNotif: payload.enableEmailNotif }
      : {}),
    ...(payload.emailSenderName !== undefined
      ? { emailSenderName: payload.emailSenderName.trim() || DEFAULT_CONFIG.emailSenderName }
      : {}),
    ...(payload.emailFooterNote !== undefined
      ? { emailFooterNote: payload.emailFooterNote.trim() || DEFAULT_EMAIL_FOOTER_NOTE }
      : {}),
    emailTemplateDaftar: nextEmailDaftar,
    emailTemplateReminder: nextEmailReminder,
    emailTemplates: [nextEmailDaftar, nextEmailReminder],
    ...(payload.reportTemplates
      ? {
          reportTemplates: normalizeReportTemplates({
            ...state.config.reportTemplates,
            ...payload.reportTemplates,
          }),
        }
      : {}),
    ...(payload.reportTargets
      ? { reportTargets: normalizeReportTargets(payload.reportTargets) }
      : {}),
    ...(payload.autoReportConfig
      ? {
          autoReportConfig: normalizeAutoReportConfig({
            ...state.config.autoReportConfig,
            ...payload.autoReportConfig,
          }),
        }
      : {}),
  };

  state.config = updatedConfig;
  saveLocalState(state);
  saveCachedPublicConfig({ config: { ...updatedConfig, waApiKey: '' }, panitia: state.panitia });

  return {
    status: 'success',
    message: 'Teks tampilan, favicon, dan format notifikasi berhasil disimpan (Mode Lokal).',
    data: { config: updatedConfig },
  };
}

export async function syncAutoReportTrigger(
  gasUrl: string,
  enableAutoReport: boolean,
  adminToken?: string
): Promise<ApiResult<{ config: LembagaConfig }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      const res = await callGasPost<{ config: LembagaConfig }>(url, {
        action: 'syncAutoReportTrigger',
        adminToken: adminToken || '',
        enableAutoReport,
      });
      if (res.data?.config) {
        const norm = normalizeLoadedState({ config: res.data.config });
        return {
          ...res,
          data: { config: norm.config },
        };
      }
      return res;
    } catch (err) {
      return {
        status: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyinkronkan trigger notifikasi otomatis harian.',
      };
    }
  }

  const state = getLocalState();
  const nextAuto = normalizeAutoReportConfig({
    ...state.config.autoReportConfig,
    ...(enableAutoReport ? { enabled: true } : {}),
  });
  state.config = {
    ...state.config,
    autoReportConfig: nextAuto,
    autoReportHealth: {
      triggerInstalled: false,
      recurringTriggerActive: false,
      dedicatedReportTriggerActive: false,
      triggerCount: 0,
      hasWaApiKey: Boolean(state.config.waApiKey),
      hasDestination: Boolean(nextAuto.targetDestination || state.config.adminWaGroupId),
      effectiveDestinationLabel: nextAuto.targetLabel || 'Grup WA Admin Utama',
      serverTimeWib: formatNowLocal() + ' (Lokal)',
      todayIso: getTodayIsoDate(),
      alreadySentToday: false,
      triggerError: 'Mode Lokal: hubungkan Google Apps Script agar trigger otomatis berjalan di server.',
    },
  };
  saveLocalState(state);
  return {
    status: 'success',
    message: 'Pengaturan jadwal lokal diperbarui. Hubungkan Google Apps Script agar trigger berjalan otomatis.',
    data: { config: state.config },
  };
}

export async function sendTestNotification(
  gasUrl: string,
  payload: TestNotificationPayload,
  adminToken?: string
): Promise<ApiResult<{ notifStatus: NotifDeliveryResult }>> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'error',
      message: 'Uji kirim notifikasi WA & Email memerlukan koneksi layanan sinkronisasi aktif.',
    };
  }
  try {
    return await callGasPost<{ notifStatus: NotifDeliveryResult }>(url, {
      action: 'testNotification',
      adminToken: adminToken || '',
      ...payload,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal mengirim tes notifikasi.',
    };
  }
}

export async function savePanitia(
  gasUrl: string,
  panitia: Panitia,
  adminToken?: string
): Promise<ApiResult<{ panitia: Panitia[] }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost<{ panitia: Panitia[] }>(url, {
        action: 'savePanitia',
        adminToken: adminToken || '',
        ...panitia,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal menyimpan data pengurus.',
      };
    }
  }

  const state = getLocalState();
  const kode = panitia.kodePanitia.trim().toUpperCase();
  const waCheck = validateAndNormalizeWA(panitia.noWaPanitia);
  const normalized: Panitia = {
    kodePanitia: kode,
    namaPanitia: panitia.namaPanitia.trim(),
    jenisKelamin: normalizeJenisKelamin(panitia.jenisKelamin),
    noWaPanitia: waCheck.valid ? waCheck.normalized : panitia.noWaPanitia.trim(),
    role: normalizeRoleLabel(panitia.role),
  };

  const idx = state.panitia.findIndex((p) => p.kodePanitia.toUpperCase() === kode);
  if (idx >= 0) {
    state.panitia[idx] = normalized;
  } else {
    state.panitia.push(normalized);
  }
  saveLocalState(state);

  return {
    status: 'success',
    message: `Pengurus ${normalized.namaPanitia} berhasil disimpan (Mode Lokal).`,
    data: { panitia: state.panitia },
  };
}

export async function deletePanitia(
  gasUrl: string,
  kodePanitia: string,
  adminToken?: string
): Promise<ApiResult<{ panitia: Panitia[] }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost<{ panitia: Panitia[] }>(url, {
        action: 'deletePanitia',
        adminToken: adminToken || '',
        kodePanitia,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal menghapus data pengurus.',
      };
    }
  }

  const state = getLocalState();
  state.panitia = state.panitia.filter(
    (p) => p.kodePanitia.toUpperCase() !== kodePanitia.trim().toUpperCase()
  );
  saveLocalState(state);

  return {
    status: 'success',
    message: `Pengurus ${kodePanitia} berhasil dihapus (Mode Lokal).`,
    data: { panitia: state.panitia },
  };
}

export async function saveAdminAkses(
  gasUrl: string,
  payload: SaveAdminAksesPayload,
  adminToken?: string
): Promise<ApiResult<{ adminAkses: AdminAkses[]; updatedIdentifier?: string }>> {
  const rawInput = String(payload.noWa || '').trim();
  if (!rawInput) {
    return { status: 'error', message: 'Nomor HP / kode akses wajib diisi.' };
  }

  const isSuper = payload.role === 'Super Admin';
  const waCheck = validateAndNormalizeWA(rawInput);
  if (!isSuper && !waCheck.valid) {
    return { status: 'error', message: waCheck.error };
  }
  const savedIdentifier = waCheck.valid ? waCheck.normalized : rawInput;

  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost<{ adminAkses: AdminAkses[]; updatedIdentifier?: string }>(url, {
        action: 'saveAdminAkses',
        adminToken: adminToken || '',
        ...payload,
        noWa: savedIdentifier,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal menyimpan data akses admin.',
      };
    }
  }

  const state = getLocalState();
  const list = [...(state.adminAkses || DEFAULT_ADMIN_AKSES)];
  const rawOriginal = String(payload.originalNoWa || '').trim();
  const origWaCheck = validateAndNormalizeWA(rawOriginal);
  const targetKey = rawOriginal
    ? origWaCheck.valid
      ? origWaCheck.normalized
      : rawOriginal
    : savedIdentifier;
  const idx = list.findIndex((a) => {
    const stored = String(a.noWa || '').trim();
    if (stored === targetKey) return true;
    const storedWa = validateAndNormalizeWA(stored);
    return storedWa.valid && storedWa.normalized === targetKey;
  });

  if (idx >= 0 && list[idx].role === 'Super Admin' && list[idx].status === 'Aktif') {
    const stillSuper = payload.role === 'Super Admin' && payload.status === 'Aktif';
    if (!stillSuper) {
      const others = list.filter(
        (x, i) => i !== idx && x.role === 'Super Admin' && x.status === 'Aktif'
      );
      if (others.length === 0) {
        return {
          status: 'error',
          message: 'Tidak dapat menurunkan atau menonaktifkan satu-satunya Super Admin yang aktif.',
        };
      }
    }
  }

  const entry: AdminAkses = {
    noWa: savedIdentifier,
    nama: payload.nama.trim(),
    role: payload.role === 'Super Admin' ? 'Super Admin' : 'Admin',
    status: normalizeStatusAktif(payload.status),
    catatan: (payload.catatan || '').trim(),
    allowedMenus: Array.isArray(payload.allowedMenus) ? payload.allowedMenus : undefined,
    allowedWaSessions: Array.isArray(payload.allowedWaSessions)
      ? payload.allowedWaSessions
      : undefined,
  };

  if (idx >= 0) {
    list[idx] = entry;
  } else {
    list.push(entry);
  }
  state.adminAkses = list;
  saveLocalState(state);

  return {
    status: 'success',
    message: `Akses ${entry.role} untuk ${entry.nama} disimpan (Mode Lokal).`,
    data: { adminAkses: list, updatedIdentifier: savedIdentifier },
  };
}

export async function deleteAdminAkses(
  gasUrl: string,
  noWa: string,
  adminToken?: string
): Promise<ApiResult<{ adminAkses: AdminAkses[] }>> {
  const rawTarget = String(noWa || '').trim();
  const waCheck = validateAndNormalizeWA(rawTarget);
  const normalizedTarget = waCheck.valid ? waCheck.normalized : rawTarget;
  const url = gasUrl.trim();
  if (url) {
    try {
      return await callGasPost<{ adminAkses: AdminAkses[] }>(url, {
        action: 'deleteAdminAkses',
        adminToken: adminToken || '',
        noWa: normalizedTarget,
      });
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal menghapus akses admin.',
      };
    }
  }

  const state = getLocalState();
  const list = [...(state.adminAkses || DEFAULT_ADMIN_AKSES)];
  const matchesTarget = (a: AdminAkses) => {
    const stored = String(a.noWa || '').trim();
    if (stored === normalizedTarget || stored === rawTarget) return true;
    const storedWa = validateAndNormalizeWA(stored);
    return waCheck.valid && storedWa.valid && storedWa.normalized === waCheck.normalized;
  };
  const target = list.find(matchesTarget);
  if (target && target.role === 'Super Admin' && target.status === 'Aktif') {
    const others = list.filter(
      (a) => a.noWa !== target.noWa && a.role === 'Super Admin' && a.status === 'Aktif'
    );
    if (others.length === 0) {
      return {
        status: 'error',
        message: 'Tidak dapat menghapus satu-satunya Super Admin yang aktif.',
      };
    }
  }
  state.adminAkses = list.filter((a) => !matchesTarget(a));
  saveLocalState(state);

  return {
    status: 'success',
    message: `Akses admin ${normalizedTarget} berhasil dihapus (Mode Lokal).`,
    data: { adminAkses: state.adminAkses },
  };
}

// ==================== WAGATE: KONEKSI, PERANGKAT, WEBHOOK & LIVE CHAT ====================

export async function saveWaGatewaySettings(
  gasUrl: string,
  payload: {
    waProvider?: WaProviderType;
    wagateBaseUrl?: string;
    wagateApiToken?: string;
    wagateDefaultSessionId?: string;
    adminDefaultMenus?: AdminTabKey[];
  },
  adminToken?: string
): Promise<ApiResult<{ config: LembagaConfig }>> {
  const url = gasUrl.trim();
  if (url) {
    try {
      const res = await callGasPost<{ config: LembagaConfig }>(url, {
        action: 'saveWaGatewaySettings',
        adminToken: adminToken || '',
        ...payload,
      });
      if (res.status === 'success' && res.data?.config) {
        const norm = normalizeLoadedState({ config: res.data.config });
        saveCachedPublicConfig({
          config: { ...norm.config, waApiKey: '', wagateApiToken: '' },
          panitia: [],
        });
        return { ...res, data: { config: norm.config } };
      }
      return res;
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan gateway WA.',
      };
    }
  }

  const state = getLocalState();
  const nextProvider: WaProviderType =
    payload.waProvider !== undefined
      ? payload.waProvider === 'wagate'
        ? 'wagate'
        : 'rechat'
      : state.config.waProvider === 'wagate'
      ? 'wagate'
      : 'rechat';
  const nextCfg: LembagaConfig = {
    ...state.config,
    waProvider: nextProvider,
    wagateBaseUrl:
      payload.wagateBaseUrl !== undefined
        ? payload.wagateBaseUrl.trim() || DEFAULT_WAGATE_BASE_URL
        : state.config.wagateBaseUrl || DEFAULT_WAGATE_BASE_URL,
    wagateApiToken:
      payload.wagateApiToken !== undefined
        ? payload.wagateApiToken.trim()
        : state.config.wagateApiToken || '',
    wagateDefaultSessionId:
      payload.wagateDefaultSessionId !== undefined
        ? payload.wagateDefaultSessionId.trim()
        : state.config.wagateDefaultSessionId || '',
    wagateConfigured: Boolean(
      payload.wagateApiToken !== undefined
        ? payload.wagateApiToken.trim()
        : state.config.wagateApiToken || ''
    ),
    adminDefaultMenus:
      Array.isArray(payload.adminDefaultMenus) && payload.adminDefaultMenus.length > 0
        ? payload.adminDefaultMenus
        : state.config.adminDefaultMenus || DEFAULT_ADMIN_MENUS,
  };
  state.config = nextCfg;
  saveLocalState(state);
  return {
    status: 'success',
    message: `Metode koneksi WA diubah ke ${nextCfg.waProvider === 'wagate' ? 'WAGate' : 'ReChat'} (Mode Lokal).`,
    data: { config: nextCfg },
  };
}

export async function fetchWAGateDevices(
  gasUrl: string,
  adminToken?: string
): Promise<ApiResult<{ devices: WAGateDevice[]; meta?: WAGateDevicesMeta }>> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'error',
      message: 'Hubungkan URL Google Apps Script terlebih dahulu untuk mengakses perangkat WAGate.',
    };
  }
  try {
    return await callGasPost<{ devices: WAGateDevice[]; meta?: WAGateDevicesMeta }>(url, {
      action: 'wagateListDevices',
      adminToken: adminToken || '',
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memuat daftar perangkat WAGate.',
    };
  }
}

export async function startWAGateSession(
  gasUrl: string,
  payload: {
    deviceName: string;
    sessionId?: string;
    phoneNumber?: string;
    webhookUrl?: string;
    forceFresh?: boolean;
  },
  adminToken?: string
): Promise<ApiResult<WAGateDevice>> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'error',
      message: 'Hubungkan URL Google Apps Script terlebih dahulu untuk menautkan perangkat WAGate.',
    };
  }
  try {
    return await callGasPost<WAGateDevice>(url, {
      action: 'wagateStartSession',
      adminToken: adminToken || '',
      ...payload,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memulai koneksi perangkat WhatsApp.',
    };
  }
}

export async function updateWAGateDeviceName(
  gasUrl: string,
  payload: { sessionId: string; deviceName: string },
  adminToken?: string
): Promise<ApiResult<{ sessionId: string; deviceName: string }>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Layanan data belum terhubung.' };
  }
  try {
    return await callGasPost<{ sessionId: string; deviceName: string }>(url, {
      action: 'wagateUpdateDevice',
      adminToken: adminToken || '',
      sessionId: payload.sessionId,
      deviceName: payload.deviceName,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memperbarui nama perangkat WhatsApp.',
    };
  }
}

export async function getWAGateSessionStatus(
  gasUrl: string,
  sessionId: string,
  adminToken?: string
): Promise<ApiResult<WAGateDevice>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Layanan data belum terhubung.' };
  }
  try {
    return await callGasPost<WAGateDevice>(url, {
      action: 'wagateSessionStatus',
      adminToken: adminToken || '',
      sessionId,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memeriksa status perangkat WhatsApp.',
    };
  }
}

export async function logoutWAGateSession(
  gasUrl: string,
  sessionId: string,
  adminToken?: string
): Promise<ApiResult<{ sessionId: string }>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Layanan data belum terhubung.' };
  }
  try {
    return await callGasPost<{ sessionId: string }>(url, {
      action: 'wagateLogoutSession',
      adminToken: adminToken || '',
      sessionId,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memutuskan perangkat WhatsApp.',
    };
  }
}

export async function deleteWAGateSession(
  gasUrl: string,
  sessionId: string,
  adminToken?: string
): Promise<ApiResult<{ sessionId: string }>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Layanan data belum terhubung.' };
  }
  try {
    return await callGasPost<{ sessionId: string }>(url, {
      action: 'wagateDeleteSession',
      adminToken: adminToken || '',
      sessionId,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal menghapus perangkat WhatsApp.',
    };
  }
}

export async function fetchWAGateGroups(
  gasUrl: string,
  sessionId: string,
  adminToken?: string
): Promise<ApiResult<{ groups: WAGateGroup[]; sessionId: string }>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Backend Google Apps Script belum terhubung.' };
  }
  try {
    return await callGasPost<{ groups: WAGateGroup[]; sessionId: string }>(url, {
      action: 'wagateListGroups',
      adminToken: adminToken || '',
      sessionId,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memuat daftar grup WA dari WAGate.',
    };
  }
}

export async function fetchWAGateWebhooks(
  gasUrl: string,
  sessionId?: string,
  adminToken?: string
): Promise<ApiResult<WAGateWebhookListResult>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Backend Google Apps Script belum terhubung.' };
  }
  try {
    return await callGasPost<WAGateWebhookListResult>(url, {
      action: 'wagateListWebhooks',
      adminToken: adminToken || '',
      sessionId: sessionId || '',
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memuat daftar webhook WAGate.',
    };
  }
}

export async function registerWAGateWebhook(
  gasUrl: string,
  payload: {
    appName: string;
    webhookUrl: string;
    sessionId?: string;
    target?: 'app' | 'device';
    isActive?: boolean;
  },
  adminToken?: string
): Promise<ApiResult<unknown>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Backend Google Apps Script belum terhubung.' };
  }
  try {
    return await callGasPost<unknown>(url, {
      action: 'wagateRegisterWebhook',
      adminToken: adminToken || '',
      ...payload,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal mendaftarkan webhook WAGate.',
    };
  }
}

export async function testWAGateWebhook(
  gasUrl: string,
  payload: { webhookUrl: string; sessionId?: string },
  adminToken?: string
): Promise<
  ApiResult<{
    ok?: boolean;
    statusCode?: number;
    durationMs?: number;
    responsePreview?: string;
  }>
> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Backend Google Apps Script belum terhubung.' };
  }
  try {
    return await callGasPost<{
      ok?: boolean;
      statusCode?: number;
      durationMs?: number;
      responsePreview?: string;
    }>(url, {
      action: 'wagateTestWebhook',
      adminToken: adminToken || '',
      ...payload,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal menguji webhook WAGate.',
    };
  }
}

export async function deleteWAGateWebhook(
  gasUrl: string,
  webhookId: number | string,
  adminToken?: string
): Promise<ApiResult<unknown>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Backend Google Apps Script belum terhubung.' };
  }
  try {
    return await callGasPost<unknown>(url, {
      action: 'wagateDeleteWebhook',
      adminToken: adminToken || '',
      webhookId: Number(webhookId) || webhookId,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal menghapus webhook WAGate.',
    };
  }
}

export async function fetchWaChats(
  gasUrl: string,
  options: { sessionId?: string; limit?: number },
  adminToken?: string
): Promise<ApiResult<{ messages: WaChatMessage[]; total?: number }>> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'success',
      message: 'Mode Lokal',
      data: { messages: [], total: 0 },
    };
  }
  try {
    return await callGasPost<{ messages: WaChatMessage[]; total?: number }>(url, {
      action: 'wagateGetChats',
      adminToken: adminToken || '',
      sessionId: options.sessionId || '',
      limit: options.limit || 400,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memuat riwayat obrolan WA.',
    };
  }
}

export async function sendWaChatMessage(
  gasUrl: string,
  payload: {
    sessionId?: string;
    deviceName?: string;
    to: string;
    contactName?: string;
    message?: string;
    messageText?: string;
    mediaUrl?: string;
    quotedMsgId?: string;
    isGroup?: boolean;
    tagAll?: boolean;
  },
  adminToken?: string
): Promise<ApiResult<{ message?: WaChatMessage; waMessage?: WAGateChatMessageItem | null; detail?: string }>> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'error',
      message: 'Kirim pesan langsung memerlukan koneksi layanan aktif.',
    };
  }
  try {
    const resolvedMessage = payload.message ?? payload.messageText ?? '';
    return await callGasPost<{ message?: WaChatMessage; waMessage?: WAGateChatMessageItem | null; detail?: string }>(url, {
      action: 'wagateSendChat',
      adminToken: adminToken || '',
      ...payload,
      message: resolvedMessage,
      messageText: resolvedMessage,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal mengirim pesan WhatsApp.',
    };
  }
}

export async function fetchWAGateChatList(
  gasUrl: string,
  options: {
    sessionId: string;
    filter?: WAGateChatFilter;
    search?: string;
    page?: number;
    pageSize?: number;
    includeCounts?: boolean;
  },
  adminToken?: string
): Promise<ApiResult<WAGateChatListResult>> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'success',
      message: 'Mode Lokal',
      data: {
        sessionId: options.sessionId || '',
        items: [],
        total: 0,
        page: 1,
        pageSize: 60,
        hasMore: false,
        counts: { all: 0, unread: 0, groups: 0, archived: 0 },
      },
    };
  }
  try {
    return await callGasPost<WAGateChatListResult>(url, {
      action: 'wagateChatList',
      adminToken: adminToken || '',
      sessionId: options.sessionId,
      filter: options.filter || 'all',
      search: options.search || '',
      page: options.page || 1,
      pageSize: options.pageSize || 60,
      includeCounts: Boolean(options.includeCounts),
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memuat daftar obrolan WA.',
    };
  }
}

export async function fetchWAGateChatMessages(
  gasUrl: string,
  options: {
    sessionId: string;
    jid: string;
    limit?: number;
    beforeId?: number;
    search?: string;
  },
  adminToken?: string
): Promise<ApiResult<WAGateChatMessagesResult>> {
  const url = gasUrl.trim();
  if (!url) {
    return {
      status: 'success',
      message: 'Mode Lokal',
      data: {
        sessionId: options.sessionId,
        jid: options.jid,
        items: [],
        hasMore: false,
        oldestId: 0,
      },
    };
  }
  try {
    return await callGasPost<WAGateChatMessagesResult>(url, {
      action: 'wagateChatMessages',
      adminToken: adminToken || '',
      sessionId: options.sessionId,
      jid: options.jid,
      limit: options.limit || 80,
      beforeId: options.beforeId || 0,
      search: options.search || '',
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memuat riwayat pesan obrolan.',
    };
  }
}

export async function requestWAGateLoadOlder(
  gasUrl: string,
  sessionId: string,
  jid: string,
  adminToken?: string
): Promise<ApiResult<{ requested: boolean; message: string }>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Layanan belum terhubung.' };
  }
  try {
    return await callGasPost<{ requested: boolean; message: string }>(url, {
      action: 'wagateChatLoadOlder',
      adminToken: adminToken || '',
      sessionId,
      jid,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal meminta riwayat pesan lama dari ponsel.',
    };
  }
}

export async function fetchWAGateChatAvatars(
  gasUrl: string,
  sessionId: string,
  jids: string[],
  adminToken?: string
): Promise<ApiResult<{ avatars: Record<string, string> }>> {
  const url = gasUrl.trim();
  if (!url || jids.length === 0) {
    return { status: 'success', message: 'OK', data: { avatars: {} } };
  }
  try {
    return await callGasPost<{ avatars: Record<string, string> }>(url, {
      action: 'wagateChatAvatars',
      adminToken: adminToken || '',
      sessionId,
      jids: jids.slice(0, 30),
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memuat foto profil WhatsApp.',
    };
  }
}

export async function fetchWAGateChatInfo(
  gasUrl: string,
  sessionId: string,
  jid: string,
  adminToken?: string
): Promise<ApiResult<WAGateChatInfo>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Layanan belum terhubung.' };
  }
  try {
    return await callGasPost<WAGateChatInfo>(url, {
      action: 'wagateChatInfo',
      adminToken: adminToken || '',
      sessionId,
      jid,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memuat info obrolan WhatsApp.',
    };
  }
}

export async function fetchWAGateChatMedia(
  gasUrl: string,
  sessionId: string,
  msgId: string,
  jid?: string,
  adminToken?: string
): Promise<ApiResult<WAGateChatMediaResult>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Layanan belum terhubung.' };
  }
  try {
    return await callGasPost<WAGateChatMediaResult>(url, {
      action: 'wagateChatMedia',
      adminToken: adminToken || '',
      sessionId,
      msgId,
      jid: jid || '',
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal mengunduh media pesan WA.',
    };
  }
}

export async function syncWAGateChatGroups(
  gasUrl: string,
  sessionId: string,
  adminToken?: string
): Promise<ApiResult<{ synced: number; syncedGroups: number; syncedContacts: number }>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Layanan belum terhubung.' };
  }
  try {
    return await callGasPost<{ synced: number; syncedGroups: number; syncedContacts: number }>(url, {
      action: 'wagateChatSyncGroups',
      adminToken: adminToken || '',
      sessionId,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal menyinkronkan grup & kontak WA.',
    };
  }
}

export async function markWAGateChatRead(
  gasUrl: string,
  sessionId: string,
  jid: string,
  adminToken?: string
): Promise<ApiResult<{ jid: string; unreadCount: number }>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'success', message: 'OK', data: { jid, unreadCount: 0 } };
  }
  try {
    return await callGasPost<{ jid: string; unreadCount: number }>(url, {
      action: 'wagateChatRead',
      adminToken: adminToken || '',
      sessionId,
      jid,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal menandai sudah dibaca.',
    };
  }
}

export async function patchWAGateChat(
  gasUrl: string,
  sessionId: string,
  jid: string,
  patch: { isPinned?: boolean; isArchived?: boolean; isMuted?: boolean },
  adminToken?: string
): Promise<ApiResult<{ jid: string; isPinned: boolean; isArchived: boolean; isMuted: boolean }>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Layanan belum terhubung.' };
  }
  try {
    return await callGasPost<{ jid: string; isPinned: boolean; isArchived: boolean; isMuted: boolean }>(url, {
      action: 'wagateChatPatch',
      adminToken: adminToken || '',
      sessionId,
      jid,
      ...patch,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal memperbarui status obrolan.',
    };
  }
}

export async function reactWAGateChatMessage(
  gasUrl: string,
  sessionId: string,
  jid: string,
  msgId: string,
  emoji: string,
  adminToken?: string
): Promise<ApiResult<{ msgId: string; reactions: Record<string, string> }>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Layanan belum terhubung.' };
  }
  try {
    return await callGasPost<{ msgId: string; reactions: Record<string, string> }>(url, {
      action: 'wagateChatReact',
      adminToken: adminToken || '',
      sessionId,
      jid,
      msgId,
      emoji,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal mengirim reaksi emoji.',
    };
  }
}

export async function editWAGateChatMessage(
  gasUrl: string,
  sessionId: string,
  jid: string,
  msgId: string,
  text: string,
  adminToken?: string
): Promise<ApiResult<{ msgId: string; body: string; isEdited: boolean }>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Layanan belum terhubung.' };
  }
  try {
    return await callGasPost<{ msgId: string; body: string; isEdited: boolean }>(url, {
      action: 'wagateChatEdit',
      adminToken: adminToken || '',
      sessionId,
      jid,
      msgId,
      text,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal mengedit pesan.',
    };
  }
}

export async function deleteWAGateChatMessage(
  gasUrl: string,
  sessionId: string,
  jid: string,
  msgId: string,
  scope: 'everyone' | 'local',
  adminToken?: string
): Promise<ApiResult<{ msgId: string; scope: string }>> {
  const url = gasUrl.trim();
  if (!url) {
    return { status: 'error', message: 'Layanan belum terhubung.' };
  }
  try {
    return await callGasPost<{ msgId: string; scope: string }>(url, {
      action: 'wagateChatDelete',
      adminToken: adminToken || '',
      sessionId,
      jid,
      msgId,
      scope,
    });
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Gagal menghapus pesan.',
    };
  }
}

