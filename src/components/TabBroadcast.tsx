import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Image as ImageIcon,
  Loader2,
  Mail,
  MessageCircle,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { WILAYAH_KABUPATEN } from '../data/wilayah';
import {
  DEFAULT_WA_FOLLOWUP_TEMPLATES,
  DEFAULT_WA_INVITE_TEMPLATES,
  DEFAULT_WA_REMINDER_TEMPLATES,
  DEFAULT_WA_TEMPLATES,
} from '../config';
import {
  Donatur,
  JapriStatEntry,
  LembagaConfig,
  PageSizeOption,
  ScheduleBroadcastItemPayload,
  ScheduledMessageItem,
  SendBroadcastSinglePayload,
  StatusAktif,
  StatusBayarBulan,
  TransaksiDonasi,
  UploadFlyerPayload,
  UploadFlyerResult,
  WAGateDevice,
} from '../types';
import {
  buildGroupInviteMessage,
  buildWaMeUrl,
  formatBulanLabel,
  formatRupiah,
  formatWADisplay,
  formatWaLiveClean,
  getCurrentYearMonth,
  getDriveThumbnailFallback,
  normalizeDriveImageUrl,
  normalizeMinatGrup,
  normalizeStatusGrup,
  normalizeWA,
  parseBulkManualTargets,
  renderMessageTemplate,
  validateAndNormalizeWA,
} from '../utils/formatters';
import {
  BroadcastExcelInvalidRow,
  downloadBroadcastExcelTemplate,
  parseBroadcastExcelFile,
} from '../utils/broadcastExcel';
import { processBroadcastFlyer } from '../utils/imageCompressor';
import { PaginationBar, slicePaginated } from './PaginationBar';
import { SearchableOption, SearchableSelect } from './SearchableSelect';

interface TabBroadcastProps {
  config: LembagaConfig;
  donaturList: Donatur[];
  transaksiList: TransaksiDonasi[];
  antreanPesan: ScheduledMessageItem[];
  japriStats?: Record<string, JapriStatEntry>;
  waDevices?: WAGateDevice[];
  connectionStatus: 'connected' | 'local' | 'error';
  onSendBroadcastSingle: (
    payload: SendBroadcastSinglePayload
  ) => Promise<{ ok: boolean; detail: string; emailDetail?: string }>;
  onUploadFlyer: (
    payload: UploadFlyerPayload
  ) => Promise<{ ok: boolean; message: string; result?: UploadFlyerResult }>;
  onSaveInviteTemplates: (templates: string[]) => Promise<boolean>;
  onScheduleBroadcast: (items: ScheduleBroadcastItemPayload[]) => Promise<boolean>;
  onProcessQueue: () => Promise<boolean>;
  onCancelScheduled: (idAntrean: string) => Promise<boolean>;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

type BroadcastMessageKind =
  | 'reminder'
  | 'daftar'
  | 'followup'
  | 'ajakan'
  | 'grup_wa'
  | 'custom';
type QueueSortField = 'jadwal' | 'nama' | 'jenis' | 'status';
type RecipientSourceTab = 'donatur' | 'manual';
type JapriFilterOption = 'Semua' | 'Belum Dijapri' | 'Sudah Dijapri';
type MediaAttachmentMode = 'none' | 'qris' | 'flyer';

interface ManualBroadcastTarget {
  id: string;
  noWa: string;
  nama: string;
  selected: boolean;
}

interface UnifiedBroadcastRecipient {
  key: string;
  source: 'donatur' | 'manual';
  donor: Donatur;
  displayName: string;
  cleanWa: string;
  hasEmail: boolean;
}

function manualTargetToDonor(target: ManualBroadcastTarget, config: LembagaConfig): Donatur {
  return {
    idDonatur: 'MANUAL',
    tanggalDaftar: '',
    namaLengkap: target.nama.trim(),
    jenisKelamin: '',
    noWa: target.noWa,
    email: '',
    kabId: '',
    domisili: '',
    provinsi: '',
    pulau: '',
    nominalKomitmen: config.defaultNominal || 0,
    tglJatuhTempo: config.defaultTglPengingat || 5,
    metodeDaftar: 'Manual',
    namaPerantara: '-',
    statusAktif: 'Aktif',
    minatGrupWa: 'Ya',
    statusGrupWa: 'Belum Bergabung',
  };
}

function toLocalDatetimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function formatServerScheduleStr(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

const DELAY_PRESET_MINUTES = [1, 2, 3, 4, 5, 10, 15, 20, 30, 60] as const;
const MIN_PRESET_DELAY_SECONDS = DELAY_PRESET_MINUTES[0] * 60;
const MAX_DELAY_SECONDS = 24 * 60 * 60;

const HARI_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const BULAN_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function formatDelayHuman(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec < 60) return `${sec} detik`;
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} hari`);
  if (hours > 0) parts.push(`${hours} jam`);
  if (mins > 0) parts.push(`${mins} menit`);
  if (remSec > 0) parts.push(`${remSec} detik`);
  return parts.join(' ');
}

function formatCountdownClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec < 60) return `${sec}d`;
  const pad = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (hours > 0) return `${hours}:${pad(mins)}:${pad(rem)}`;
  return `${pad(mins)}:${pad(rem)}`;
}

function formatClockOnly(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDateShortIndo(date: Date): string {
  return `${HARI_SHORT_ID[date.getDay()]}, ${date.getDate()} ${BULAN_SHORT_ID[date.getMonth()]} ${date.getFullYear()}`;
}

function formatDelayInputFromSeconds(seconds: number, unit: 'minutes' | 'seconds'): string {
  if (unit === 'seconds') return String(Math.max(1, Math.round(seconds)));
  const mins = seconds / 60;
  return Number.isInteger(mins) ? String(mins) : String(Math.round(mins * 100) / 100);
}

const INVITE_TEMPLATE_VARIABLES = [
  '{sapaan}',
  '{nama}',
  '{lembaga}',
  '{link_daftar}',
  '{nominal}',
  '{rekening}',
  '{nama_grup}',
  '{link_grup}',
];

export const TabBroadcast: React.FC<TabBroadcastProps> = ({
  config,
  donaturList,
  transaksiList,
  antreanPesan,
  japriStats,
  waDevices = [],
  connectionStatus,
  onSendBroadcastSingle,
  onUploadFlyer,
  onSaveInviteTemplates,
  onScheduleBroadcast,
  onProcessQueue,
  onCancelScheduled,
  onNotify,
}) => {
  // Filter Penerima
  const [selectedMonth, setSelectedMonth] = useState(getCurrentYearMonth());
  const [bayarFilter, setBayarFilter] = useState<'Semua' | StatusBayarBulan>('Belum Bayar');
  const [aktifFilter, setAktifFilter] = useState<'Semua' | StatusAktif>('Aktif');
  const [tglFilter, setTglFilter] = useState<string>('Semua');
  const [genderFilter, setGenderFilter] = useState<'Semua' | 'Laki-laki' | 'Perempuan'>('Semua');
  const [grupFilter, setGrupFilter] = useState<'Semua' | 'Minat Belum Gabung' | 'Sudah Bergabung'>(
    'Semua'
  );
  const [japriFilter, setJapriFilter] = useState<JapriFilterOption>('Semua');
  const [pulauFilter, setPulauFilter] = useState('');
  const [provinsiFilter, setProvinsiFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [recipientTab, setRecipientTab] = useState<RecipientSourceTab>('donatur');
  const [manualTargets, setManualTargets] = useState<ManualBroadcastTarget[]>([]);
  const [manualSearchQuery, setManualSearchQuery] = useState('');
  const deferredManualSearchQuery = useDeferredValue(manualSearchQuery);
  const [manualJapriFilter, setManualJapriFilter] = useState<JapriFilterOption>('Semua');
  const [manualPage, setManualPage] = useState(1);
  const [manualPageSize, setManualPageSize] = useState<PageSizeOption>(10);
  const [manualInputMode, setManualInputMode] = useState<'single' | 'bulk' | 'excel'>('single');
  const [manualWaInput, setManualWaInput] = useState('');
  const [manualNameInput, setManualNameInput] = useState('');
  const [manualWaError, setManualWaError] = useState('');
  const [manualBulkInput, setManualBulkInput] = useState('');
  const [isImportingExcel, setIsImportingExcel] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [excelImportError, setExcelImportError] = useState<string | null>(null);
  const [excelImportReport, setExcelImportReport] = useState<{
    fileName: string;
    added: number;
    duplicates: number;
    invalidRows: BroadcastExcelInvalidRow[];
  } | null>(null);
  const manualWaInputRef = useRef<HTMLInputElement | null>(null);
  const excelFileInputRef = useRef<HTMLInputElement | null>(null);
  const flyerFileInputRef = useRef<HTMLInputElement | null>(null);
  const [donorPage, setDonorPage] = useState(1);
  const [donorPageSize, setDonorPageSize] = useState<PageSizeOption>(10);
  const [queuePage, setQueuePage] = useState(1);
  const [queuePageSize, setQueuePageSize] = useState<PageSizeOption>(10);

  // Pengaturan Pesan & Jadwal
  const [messageKind, setMessageKind] = useState<BroadcastMessageKind>('reminder');
  const [rotateTemplates, setRotateTemplates] = useState<boolean>(true);
  const [fixedTemplateIdx, setFixedTemplateIdx] = useState<number>(0);
  const [customMessageText, setCustomMessageText] = useState<string>(
    `Assalamu'alaikum {sapaan} *{nama}*,\n\nSemoga {sapaan} sekeluarga senantiasa dalam lindungan dan keberkahan Allah Subhanahu wa Ta'ala.\n\n_Syukran wa jazakumullahu khairan._`
  );
  const [inviteTemplatesDraft, setInviteTemplatesDraft] = useState<string[]>(() =>
    config.waInviteTemplates?.length
      ? [...config.waInviteTemplates]
      : [...DEFAULT_WA_INVITE_TEMPLATES]
  );
  const [isSavingInviteTemplates, setIsSavingInviteTemplates] = useState(false);
  const [mediaMode, setMediaMode] = useState<MediaAttachmentMode>(
    config.showQris && config.qrisUrl ? 'qris' : 'none'
  );
  const [uploadedFlyer, setUploadedFlyer] = useState<{
    url: string;
    directImageUrl: string;
    previewSrc: string;
    fileName: string;
  } | null>(null);
  const [isUploadingFlyer, setIsUploadingFlyer] = useState(false);
  const [flyerCaption, setFlyerCaption] = useState('');
  const [alsoSendEmail, setAlsoSendEmail] = useState<boolean>(false);
  const [delaySeconds, setDelaySeconds] = useState<number>(60);
  const [delayInputUnit, setDelayInputUnit] = useState<'minutes' | 'seconds'>('minutes');
  const [delayInputRaw, setDelayInputRaw] = useState<string>('1');
  const [pendingShortDelay, setPendingShortDelay] = useState<{
    seconds: number;
    unit: 'minutes' | 'seconds';
  } | null>(null);
  const [showSendConfirmModal, setShowSendConfirmModal] = useState(false);
  const [ackShortDelayInSendModal, setAckShortDelayInSendModal] = useState(false);
  const [confirmClockMs, setConfirmClockMs] = useState<number>(() => Date.now());
  const [sendMode, setSendMode] = useState<'now' | 'scheduled'>('now');
  const [scheduleDatetime, setScheduleDatetime] = useState<string>(() => {
    const d = new Date(Date.now() + 10 * 60 * 1000);
    return toLocalDatetimeInputValue(d);
  });
  const [previewDonorId, setPreviewDonorId] = useState<string>('');
  const [copiedPreview, setCopiedPreview] = useState(false);
  const [selectedWaSessionId, setSelectedWaSessionId] = useState<string>('');

  const isWaGateActive = config.waProvider === 'wagate';

  useEffect(() => {
    if (!isWaGateActive) return;
    const validIds = new Set(waDevices.map((d) => d.sessionId));
    if (selectedWaSessionId && validIds.has(selectedWaSessionId)) return;
    if (config.wagateDefaultSessionId && validIds.has(config.wagateDefaultSessionId)) {
      setSelectedWaSessionId(config.wagateDefaultSessionId);
      return;
    }
    const connected = waDevices.find((d) => d.status === 'connected');
    if (connected) {
      setSelectedWaSessionId(connected.sessionId);
    } else if (waDevices.length > 0) {
      setSelectedWaSessionId(waDevices[0].sessionId);
    } else {
      setSelectedWaSessionId(config.wagateDefaultSessionId || '');
    }
  }, [isWaGateActive, waDevices, config.wagateDefaultSessionId, selectedWaSessionId]);

  // Live Broadcast Execution State
  const [isSendingLive, setIsSendingLive] = useState(false);
  const [liveProgress, setLiveProgress] = useState<{
    current: number;
    total: number;
    sent: number;
    failed: number;
    currentName: string;
    countdownSec: number;
  } | null>(null);
  const [liveLogs, setLiveLogs] = useState<
    { idDonatur: string; nama: string; ok: boolean; detail: string }[]
  >([]);
  const stopLiveRef = useRef(false);

  // Scheduled Queue UI State
  const [isScheduling, setIsScheduling] = useState(false);
  const [isProcessingQueue, setIsProcessingQueue] = useState(false);
  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const [queueSortField, setQueueSortField] = useState<QueueSortField>('jadwal');
  const [queueSortDir, setQueueSortDir] = useState<'asc' | 'desc'>('desc');
  const [qrisFallbackTriedFor, setQrisFallbackTriedFor] = useState<string>('');

  const qrisPreviewSrc = useMemo(() => {
    if (!config.qrisUrl) return '';
    if (qrisFallbackTriedFor === config.qrisUrl) {
      return getDriveThumbnailFallback(config.qrisUrl) || normalizeDriveImageUrl(config.qrisUrl);
    }
    return normalizeDriveImageUrl(config.qrisUrl);
  }, [config.qrisUrl, qrisFallbackTriedFor]);

  useEffect(() => {
    setInviteTemplatesDraft(
      config.waInviteTemplates?.length
        ? [...config.waInviteTemplates]
        : [...DEFAULT_WA_INVITE_TEMPLATES]
    );
  }, [config.waInviteTemplates]);

  useEffect(() => {
    if (!showSendConfirmModal || sendMode !== 'now') return;
    setConfirmClockMs(Date.now());
    const timer = window.setInterval(() => {
      setConfirmClockMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [showSendConfirmModal, sendMode]);

  // Peta Status Bayar untuk bulan terpilih (O(N+M) menggunakan Map)
  const donorStatusMap = useMemo(() => {
    const map = new Map<string, StatusBayarBulan>();
    const validIdSet = new Set<string>();
    const validWaSet = new Set<string>();
    const pendingIdSet = new Set<string>();
    const pendingWaSet = new Set<string>();

    transaksiList.forEach((t) => {
      if (t.bulanTagihan !== selectedMonth) return;
      const normWa = normalizeWA(t.noWa) || t.noWa;
      if (t.statusVerifikasi === 'Valid') {
        if (t.idDonatur && t.idDonatur !== '-') validIdSet.add(t.idDonatur);
        if (normWa) validWaSet.add(normWa);
      } else if (t.statusVerifikasi === 'Pending') {
        if (t.idDonatur && t.idDonatur !== '-') pendingIdSet.add(t.idDonatur);
        if (normWa) pendingWaSet.add(normWa);
      }
    });

    donaturList.forEach((d) => {
      const donorWa = normalizeWA(d.noWa) || d.noWa;
      if ((d.idDonatur && validIdSet.has(d.idDonatur)) || (donorWa && validWaSet.has(donorWa))) {
        map.set(d.idDonatur, 'Lunas');
      } else if (
        (d.idDonatur && pendingIdSet.has(d.idDonatur)) ||
        (donorWa && pendingWaSet.has(donorWa))
      ) {
        map.set(d.idDonatur, 'Menunggu Verifikasi');
      } else {
        map.set(d.idDonatur, 'Belum Bayar');
      }
    });
    return map;
  }, [donaturList, transaksiList, selectedMonth]);

  const pulauOptions = useMemo<SearchableOption[]>(() => {
    const set = new Set<string>();
    WILAYAH_KABUPATEN.forEach((w) => set.add(w.pulau));
    return Array.from(set).map((p) => ({ value: p, label: p, keywords: p }));
  }, []);

  const provinsiOptions = useMemo<SearchableOption[]>(() => {
    const set = new Set<string>();
    WILAYAH_KABUPATEN.forEach((w) => {
      if (pulauFilter && w.pulau !== pulauFilter) return;
      set.add(w.prov);
    });
    return Array.from(set).map((p) => ({ value: p, label: p, keywords: p }));
  }, [pulauFilter]);

  const tglOptions = useMemo<SearchableOption[]>(
    () => [
      { value: 'Semua', label: 'Tgl Pengingat: Semua', keywords: 'semua' },
      ...Array.from({ length: 31 }, (_, i) => ({
        value: String(i + 1),
        label: `Tanggal ${i + 1}`,
        keywords: `${i + 1} tgl ${i + 1}`,
      })),
    ],
    []
  );

  // Peta riwayat sudah dijapri (gabungan seluruh histori server + slice antrean lokal)
  const antreanJapriScan = useMemo(() => {
    const map = new Map<string, JapriStatEntry>();
    const bump = (key: string, status: string, sentAt: string) => {
      if (!key) return;
      const cur = map.get(key) || { sentCount: 0, pendingCount: 0, lastSentAt: '' };
      if (status === 'Terkirim') {
        cur.sentCount += 1;
        if (sentAt && (!cur.lastSentAt || sentAt > cur.lastSentAt)) {
          cur.lastSentAt = sentAt;
        }
      } else if (status === 'Menunggu') {
        cur.pendingCount += 1;
      }
      map.set(key, cur);
    };
    antreanPesan.forEach((item) => {
      const status = String(item.status || '');
      if (status !== 'Terkirim' && status !== 'Menunggu') return;
      const normWa = normalizeWA(item.noWa) || String(item.noWa || '').trim();
      const sentAt = String(item.waktuTerkirim || item.jadwalKirim || '').trim();
      if (normWa) bump(normWa, status, sentAt);
      if (item.idDonatur && item.idDonatur !== '-' && item.idDonatur !== 'MANUAL') {
        bump(`id:${item.idDonatur}`, status, sentAt);
      }
    });
    return map;
  }, [antreanPesan]);

  const getJapriInfo = useMemo(() => {
    return (noWa: string, idDonatur?: string): JapriStatEntry => {
      const normWa = normalizeWA(noWa) || String(noWa || '').trim();
      const waServer = normWa ? japriStats?.[normWa] : undefined;
      const waScan = normWa ? antreanJapriScan.get(normWa) : undefined;
      const idKey =
        idDonatur && idDonatur !== '-' && idDonatur !== 'MANUAL' ? `id:${idDonatur}` : '';
      const idServer = idKey ? japriStats?.[idKey] : undefined;
      const idScan = idKey ? antreanJapriScan.get(idKey) : undefined;

      const sentCount = Math.max(
        waServer?.sentCount || 0,
        waScan?.sentCount || 0,
        idServer?.sentCount || 0,
        idScan?.sentCount || 0
      );
      const pendingCount = Math.max(
        waServer?.pendingCount || 0,
        waScan?.pendingCount || 0,
        idServer?.pendingCount || 0,
        idScan?.pendingCount || 0
      );
      const dates = [
        waServer?.lastSentAt,
        waScan?.lastSentAt,
        idServer?.lastSentAt,
        idScan?.lastSentAt,
      ].filter((s): s is string => Boolean(s));
      dates.sort();

      return {
        sentCount,
        pendingCount,
        lastSentAt: dates.length > 0 ? dates[dates.length - 1] : undefined,
      };
    };
  }, [japriStats, antreanJapriScan]);

  const filteredDonors = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    return donaturList.filter((d) => {
      const st = donorStatusMap.get(d.idDonatur) || 'Belum Bayar';
      if (bayarFilter !== 'Semua' && st !== bayarFilter) return false;
      if (aktifFilter !== 'Semua' && d.statusAktif !== aktifFilter) return false;
      if (tglFilter !== 'Semua' && String(d.tglJatuhTempo) !== tglFilter) return false;
      if (genderFilter !== 'Semua' && d.jenisKelamin !== genderFilter) return false;
      if (pulauFilter && d.pulau !== pulauFilter) return false;
      if (provinsiFilter && d.provinsi !== provinsiFilter) return false;

      if (grupFilter === 'Minat Belum Gabung') {
        if (
          !(
            normalizeMinatGrup(d.minatGrupWa) === 'Ya' &&
            normalizeStatusGrup(d.statusGrupWa) !== 'Sudah Bergabung'
          )
        ) {
          return false;
        }
      } else if (grupFilter === 'Sudah Bergabung') {
        if (normalizeStatusGrup(d.statusGrupWa) !== 'Sudah Bergabung') return false;
      }

      if (japriFilter !== 'Semua') {
        const jInfo = getJapriInfo(d.noWa, d.idDonatur);
        const hasJapri = jInfo.sentCount > 0 || jInfo.pendingCount > 0;
        if (japriFilter === 'Belum Dijapri' && hasJapri) return false;
        if (japriFilter === 'Sudah Dijapri' && !hasJapri) return false;
      }

      if (!q) return true;
      return (
        d.namaLengkap.toLowerCase().includes(q) ||
        d.idDonatur.toLowerCase().includes(q) ||
        d.noWa.toLowerCase().includes(q) ||
        (d.domisili || '').toLowerCase().includes(q)
      );
    });
  }, [
    donaturList,
    donorStatusMap,
    bayarFilter,
    aktifFilter,
    tglFilter,
    genderFilter,
    pulauFilter,
    provinsiFilter,
    grupFilter,
    japriFilter,
    getJapriInfo,
    deferredSearchQuery,
  ]);

  useEffect(() => {
    setDonorPage(1);
  }, [
    selectedMonth,
    bayarFilter,
    aktifFilter,
    tglFilter,
    genderFilter,
    pulauFilter,
    provinsiFilter,
    grupFilter,
    japriFilter,
    deferredSearchQuery,
    donorPageSize,
  ]);

  const paginatedDonors = useMemo(
    () => slicePaginated(filteredDonors, donorPage, donorPageSize),
    [filteredDonors, donorPage, donorPageSize]
  );

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const selectedInFilteredCount = useMemo(
    () => filteredDonors.reduce((acc, d) => acc + (selectedIdSet.has(d.idDonatur) ? 1 : 0), 0),
    [filteredDonors, selectedIdSet]
  );

  const selectedInPageCount = useMemo(
    () => paginatedDonors.items.reduce((acc, d) => acc + (selectedIdSet.has(d.idDonatur) ? 1 : 0), 0),
    [paginatedDonors.items, selectedIdSet]
  );

  const isAllInPageSelected =
    paginatedDonors.items.length > 0 && selectedInPageCount === paginatedDonors.items.length;
  const isSomeInPageSelected = selectedInPageCount > 0 && !isAllInPageSelected;
  const isAllInFilteredSelected =
    filteredDonors.length > 0 && selectedInFilteredCount === filteredDonors.length;
  const isDonorListPaginated = paginatedDonors.items.length < filteredDonors.length;

  const donorByWaMap = useMemo(() => {
    const map = new Map<string, Donatur>();
    donaturList.forEach((d) => {
      const clean = normalizeWA(d.noWa);
      if (clean && !map.has(clean)) {
        map.set(clean, d);
      }
    });
    return map;
  }, [donaturList]);

  const filteredManualTargets = useMemo(() => {
    const q = deferredManualSearchQuery.trim().toLowerCase();
    return manualTargets.filter((t) => {
      const matchedMaster = donorByWaMap.get(t.noWa);
      if (manualJapriFilter !== 'Semua') {
        const jInfo = getJapriInfo(t.noWa, matchedMaster?.idDonatur);
        const hasJapri = jInfo.sentCount > 0 || jInfo.pendingCount > 0;
        if (manualJapriFilter === 'Belum Dijapri' && hasJapri) return false;
        if (manualJapriFilter === 'Sudah Dijapri' && !hasJapri) return false;
      }
      if (!q) return true;
      return (
        t.noWa.toLowerCase().includes(q) ||
        t.nama.toLowerCase().includes(q) ||
        (matchedMaster?.namaLengkap || '').toLowerCase().includes(q)
      );
    });
  }, [manualTargets, manualJapriFilter, deferredManualSearchQuery, donorByWaMap, getJapriInfo]);

  useEffect(() => {
    setManualPage(1);
  }, [manualJapriFilter, deferredManualSearchQuery, manualPageSize]);

  const paginatedManual = useMemo(
    () => slicePaginated(filteredManualTargets, manualPage, manualPageSize),
    [filteredManualTargets, manualPage, manualPageSize]
  );

  const selectedFilteredManualCount = useMemo(
    () => filteredManualTargets.reduce((acc, t) => acc + (t.selected ? 1 : 0), 0),
    [filteredManualTargets]
  );

  const selectedInPageManualCount = useMemo(
    () => paginatedManual.items.reduce((acc, t) => acc + (t.selected ? 1 : 0), 0),
    [paginatedManual.items]
  );

  const isAllInPageManualSelected =
    paginatedManual.items.length > 0 && selectedInPageManualCount === paginatedManual.items.length;
  const isSomeInPageManualSelected =
    selectedInPageManualCount > 0 && !isAllInPageManualSelected;
  const isAllInFilteredManualSelected =
    filteredManualTargets.length > 0 &&
    selectedFilteredManualCount === filteredManualTargets.length;
  const isManualListPaginated = paginatedManual.items.length < filteredManualTargets.length;

  const selectedDonors = useMemo(() => {
    const idSet = new Set(selectedIds);
    return donaturList.filter((d) => idSet.has(d.idDonatur));
  }, [donaturList, selectedIds]);

  const selectedManualTargets = useMemo(
    () => manualTargets.filter((t) => t.selected),
    [manualTargets]
  );

  const allSelectedRecipients = useMemo<UnifiedBroadcastRecipient[]>(() => {
    const list: UnifiedBroadcastRecipient[] = [];
    const seenWa = new Set<string>();

    selectedDonors.forEach((d) => {
      const cleanWa = normalizeWA(d.noWa) || String(d.noWa || '').replace(/\D/g, '');
      if (cleanWa) seenWa.add(cleanWa);
      list.push({
        key: d.idDonatur,
        source: 'donatur',
        donor: d,
        displayName: d.namaLengkap,
        cleanWa,
        hasEmail: Boolean(d.email),
      });
    });

    selectedManualTargets.forEach((t) => {
      if (seenWa.has(t.noWa)) return;
      seenWa.add(t.noWa);
      const donorLike = manualTargetToDonor(t, config);
      list.push({
        key: t.id,
        source: 'manual',
        donor: donorLike,
        displayName: t.nama.trim() || t.noWa,
        cleanWa: t.noWa,
        hasEmail: false,
      });
    });

    return list;
  }, [selectedDonors, selectedManualTargets, config]);

  const activeTemplates = useMemo<string[]>(() => {
    switch (messageKind) {
      case 'reminder':
        return config.waReminderTemplates?.length
          ? config.waReminderTemplates
          : DEFAULT_WA_REMINDER_TEMPLATES;
      case 'daftar':
        return config.waTemplates?.length ? config.waTemplates : DEFAULT_WA_TEMPLATES;
      case 'followup':
        return config.waFollowupTemplates?.length
          ? config.waFollowupTemplates
          : DEFAULT_WA_FOLLOWUP_TEMPLATES;
      case 'ajakan':
        return inviteTemplatesDraft.filter((t) => t.trim() !== '').length > 0
          ? inviteTemplatesDraft.filter((t) => t.trim() !== '')
          : DEFAULT_WA_INVITE_TEMPLATES;
      case 'grup_wa':
      case 'custom':
        return [];
    }
  }, [messageKind, config, inviteTemplatesDraft]);

  const buildMessageForDonor = (donor: Donatur, recipientIndex: number): string => {
    if (messageKind === 'grup_wa') {
      return buildGroupInviteMessage(donor, config);
    }
    if (messageKind === 'custom') {
      return renderMessageTemplate(customMessageText, donor, config, {
        bulanTagihan: selectedMonth,
      });
    }
    const list = activeTemplates;
    const tplIdx = rotateTemplates
      ? recipientIndex % Math.max(list.length, 1)
      : Math.min(fixedTemplateIdx, Math.max(list.length - 1, 0));
    const tpl = list[tplIdx] || '';
    return renderMessageTemplate(tpl, donor, config, {
      bulanTagihan: selectedMonth,
      includeGroupLink: messageKind === 'daftar' || messageKind === 'ajakan',
    });
  };

  const previewRecipient: UnifiedBroadcastRecipient | null = useMemo(() => {
    if (previewDonorId) {
      const fromSelected = allSelectedRecipients.find((r) => r.key === previewDonorId);
      if (fromSelected) return fromSelected;
      const fromManual = manualTargets.find((t) => t.id === previewDonorId);
      if (fromManual) {
        return {
          key: fromManual.id,
          source: 'manual',
          donor: manualTargetToDonor(fromManual, config),
          displayName: fromManual.nama.trim() || fromManual.noWa,
          cleanWa: fromManual.noWa,
          hasEmail: false,
        };
      }
      const fromDonors = donaturList.find((d) => d.idDonatur === previewDonorId);
      if (fromDonors) {
        return {
          key: fromDonors.idDonatur,
          source: 'donatur',
          donor: fromDonors,
          displayName: fromDonors.namaLengkap,
          cleanWa: normalizeWA(fromDonors.noWa) || fromDonors.noWa,
          hasEmail: Boolean(fromDonors.email),
        };
      }
    }

    if (recipientTab === 'manual') {
      const firstManual = selectedManualTargets[0] || manualTargets[0];
      if (firstManual) {
        return {
          key: firstManual.id,
          source: 'manual',
          donor: manualTargetToDonor(firstManual, config),
          displayName: firstManual.nama.trim() || firstManual.noWa,
          cleanWa: firstManual.noWa,
          hasEmail: false,
        };
      }
    }

    if (allSelectedRecipients.length > 0) return allSelectedRecipients[0];
    if (filteredDonors.length > 0) {
      const d = filteredDonors[0];
      return {
        key: d.idDonatur,
        source: 'donatur',
        donor: d,
        displayName: d.namaLengkap,
        cleanWa: normalizeWA(d.noWa) || d.noWa,
        hasEmail: Boolean(d.email),
      };
    }
    if (manualTargets.length > 0) {
      const t = manualTargets[0];
      return {
        key: t.id,
        source: 'manual',
        donor: manualTargetToDonor(t, config),
        displayName: t.nama.trim() || t.noWa,
        cleanWa: t.noWa,
        hasEmail: false,
      };
    }
    if (donaturList.length > 0) {
      const d = donaturList[0];
      return {
        key: d.idDonatur,
        source: 'donatur',
        donor: d,
        displayName: d.namaLengkap,
        cleanWa: normalizeWA(d.noWa) || d.noWa,
        hasEmail: Boolean(d.email),
      };
    }
    return null;
  }, [
    previewDonorId,
    recipientTab,
    allSelectedRecipients,
    selectedManualTargets,
    manualTargets,
    filteredDonors,
    donaturList,
    config,
  ]);

  const previewIndex = useMemo(() => {
    if (!previewRecipient) return 0;
    const idx = allSelectedRecipients.findIndex((r) => r.key === previewRecipient.key);
    return idx >= 0 ? idx : 0;
  }, [previewRecipient, allSelectedRecipients]);

  const previewMessageText = useMemo(() => {
    if (!previewRecipient) {
      return 'Pilih donatur atau tambahkan nomor WA target untuk melihat pratinjau pesan.';
    }
    return buildMessageForDonor(previewRecipient.donor, previewIndex);
  }, [
    previewRecipient,
    previewIndex,
    messageKind,
    rotateTemplates,
    fixedTemplateIdx,
    customMessageText,
    selectedMonth,
    config,
    activeTemplates,
  ]);

  const previewWaMeUrl = useMemo(() => {
    if (!previewRecipient) return '#';
    return buildWaMeUrl(previewRecipient.cleanWa, previewMessageText);
  }, [previewRecipient, previewMessageText]);

  const handleToggleDonor = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSelectCurrentPageDonors = () => {
    if (paginatedDonors.items.length === 0) return;
    setSelectedIds((prev) => {
      const merged = new Set(prev);
      paginatedDonors.items.forEach((d) => merged.add(d.idDonatur));
      return Array.from(merged);
    });
  };

  const handleDeselectCurrentPageDonors = () => {
    if (paginatedDonors.items.length === 0) return;
    const pageSet = new Set(paginatedDonors.items.map((d) => d.idDonatur));
    setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
  };

  const handleToggleCurrentPageDonors = () => {
    if (isAllInPageSelected) {
      handleDeselectCurrentPageDonors();
    } else {
      handleSelectCurrentPageDonors();
    }
  };

  const handleSelectAllFiltered = () => {
    const merged = new Set([...selectedIds, ...filteredDonors.map((d) => d.idDonatur)]);
    setSelectedIds(Array.from(merged));
  };

  const handleDeselectFiltered = () => {
    const filteredSet = new Set(filteredDonors.map((d) => d.idDonatur));
    setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
  };

  const handleManualWaInputChange = (rawVal: string) => {
    setManualWaError('');
    // Jika pengguna menempel beberapa baris sekaligus di kotak nomor, alihkan otomatis ke mode Tempel Banyak
    if (rawVal.includes('\n')) {
      setManualBulkInput((prev) => (prev ? `${prev}\n${rawVal}` : rawVal));
      setManualInputMode('bulk');
      setManualWaInput('');
      return;
    }
    const cleaned = formatWaLiveClean(rawVal);
    setManualWaInput(cleaned);
  };

  const handleManualWaBlur = () => {
    if (!manualWaInput.trim()) return;
    const check = validateAndNormalizeWA(manualWaInput);
    if (check.valid) {
      setManualWaInput(check.normalized);
      setManualWaError('');
    }
  };

  const handleAddSingleManualTarget = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const check = validateAndNormalizeWA(manualWaInput);
    if (!check.valid) {
      setManualWaError(check.error || 'Nomor WhatsApp tidak valid.');
      return;
    }
    const cleanWa = check.normalized;
    const cleanName = manualNameInput.trim();
    const existingIdx = manualTargets.findIndex((t) => t.noWa === cleanWa);

    if (existingIdx >= 0) {
      if (cleanName && !manualTargets[existingIdx].nama) {
        setManualTargets((prev) =>
          prev.map((item, idx) =>
            idx === existingIdx ? { ...item, nama: cleanName, selected: true } : item
          )
        );
        setManualWaInput('');
        setManualNameInput('');
        setManualWaError('');
        setPreviewDonorId(manualTargets[existingIdx].id);
        onNotify('info', `Nomor ${cleanWa} sudah ada — nama diperbarui menjadi ${cleanName}.`);
      } else {
        setManualWaError(`Nomor ${cleanWa} sudah ada di daftar target manual.`);
      }
      return;
    }

    const newTarget: ManualBroadcastTarget = {
      id: `MANUAL-${cleanWa}`,
      noWa: cleanWa,
      nama: cleanName,
      selected: true,
    };
    setManualTargets((prev) => [...prev, newTarget]);
    setManualWaInput('');
    setManualNameInput('');
    setManualWaError('');
    setPreviewDonorId(newTarget.id);
    window.setTimeout(() => {
      manualWaInputRef.current?.focus();
    }, 0);
  };

  const handleAddBulkManualTargets = () => {
    if (!manualBulkInput.trim()) {
      onNotify('error', 'Masukkan minimal 1 nomor WhatsApp terlebih dahulu.');
      return;
    }
    const { validItems, invalidLines } = parseBulkManualTargets(manualBulkInput);
    if (validItems.length === 0) {
      onNotify(
        'error',
        'Tidak ada nomor WA valid yang terbaca.',
        'Contoh format: 0812-3456-7890 atau +62 812 3456 7890, Ahmad Fauzi'
      );
      return;
    }

    const existingWaSet = new Set(manualTargets.map((t) => t.noWa));
    const toAppend: ManualBroadcastTarget[] = [];
    let duplicateCount = 0;

    validItems.forEach((item) => {
      if (existingWaSet.has(item.noWa)) {
        duplicateCount += 1;
        return;
      }
      existingWaSet.add(item.noWa);
      toAppend.push({
        id: `MANUAL-${item.noWa}`,
        noWa: item.noWa,
        nama: item.nama,
        selected: true,
      });
    });

    if (toAppend.length > 0) {
      setManualTargets((prev) => [...prev, ...toAppend]);
      setPreviewDonorId(toAppend[0].id);
    }

    if (invalidLines.length > 0) {
      setManualBulkInput(invalidLines.join('\n'));
    } else {
      setManualBulkInput('');
    }

    const parts: string[] = [`${toAppend.length} nomor ditambahkan`];
    if (duplicateCount > 0) parts.push(`${duplicateCount} duplikat dilewati`);
    if (invalidLines.length > 0) parts.push(`${invalidLines.length} baris tidak valid tersisa di kotak`);
    onNotify(toAppend.length > 0 ? 'success' : 'info', 'Impor target manual selesai', parts.join(' · '));
  };

  const handleDownloadExcelTemplate = async () => {
    setIsDownloadingTemplate(true);
    try {
      await downloadBroadcastExcelTemplate();
      onNotify(
        'success',
        'Template Excel berhasil diunduh',
        'Isi Kolom A dengan Nomor WA dan Kolom B dengan Nama (opsional) mulai baris ke-2.'
      );
    } catch (err) {
      onNotify(
        'error',
        'Gagal membuat template Excel',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset value supaya file yang sama bisa dipilih ulang jika diperbaiki
    e.target.value = '';
    if (!file) return;

    setExcelImportError(null);
    setExcelImportReport(null);
    setIsImportingExcel(true);

    try {
      const parsed = await parseBroadcastExcelFile(file);
      const existingWaSet = new Set(manualTargets.map((t) => t.noWa));
      const toAppend: ManualBroadcastTarget[] = [];
      let duplicateExistingCount = 0;

      parsed.validItems.forEach((item) => {
        if (existingWaSet.has(item.noWa)) {
          duplicateExistingCount += 1;
          return;
        }
        existingWaSet.add(item.noWa);
        toAppend.push({
          id: `MANUAL-${item.noWa}`,
          noWa: item.noWa,
          nama: item.nama,
          selected: true,
        });
      });

      if (toAppend.length > 0) {
        setManualTargets((prev) => [...prev, ...toAppend]);
        setPreviewDonorId(toAppend[0].id);
      }

      const totalDuplicates = parsed.duplicateInFileCount + duplicateExistingCount;
      setExcelImportReport({
        fileName: file.name,
        added: toAppend.length,
        duplicates: totalDuplicates,
        invalidRows: parsed.invalidRows,
      });

      const summaryParts: string[] = [`${toAppend.length} nomor ditambahkan`];
      if (totalDuplicates > 0) summaryParts.push(`${totalDuplicates} duplikat dilewati`);
      if (parsed.invalidRows.length > 0) {
        summaryParts.push(`${parsed.invalidRows.length} baris tidak valid`);
      }

      onNotify(
        toAppend.length > 0 ? 'success' : 'info',
        'Import Excel selesai',
        summaryParts.join(' · ')
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membaca file Excel.';
      setExcelImportError(msg);
      onNotify('error', 'Import Excel ditolak', msg);
    } finally {
      setIsImportingExcel(false);
    }
  };

  const handleToggleManualTarget = (id: string) => {
    setManualTargets((prev) =>
      prev.map((t) => (t.id === id ? { ...t, selected: !t.selected } : t))
    );
  };

  const handleUpdateManualTargetName = (id: string, nama: string) => {
    setManualTargets((prev) => prev.map((t) => (t.id === id ? { ...t, nama } : t)));
  };

  const handleRemoveManualTarget = (id: string) => {
    setManualTargets((prev) => prev.filter((t) => t.id !== id));
    if (previewDonorId === id) setPreviewDonorId('');
  };

  const handleSelectCurrentPageManual = () => {
    if (paginatedManual.items.length === 0) return;
    const pageIds = new Set(paginatedManual.items.map((t) => t.id));
    setManualTargets((prev) =>
      prev.map((t) => (pageIds.has(t.id) ? { ...t, selected: true } : t))
    );
  };

  const handleDeselectCurrentPageManual = () => {
    if (paginatedManual.items.length === 0) return;
    const pageIds = new Set(paginatedManual.items.map((t) => t.id));
    setManualTargets((prev) =>
      prev.map((t) => (pageIds.has(t.id) ? { ...t, selected: false } : t))
    );
  };

  const handleToggleCurrentPageManual = () => {
    if (isAllInPageManualSelected) {
      handleDeselectCurrentPageManual();
    } else {
      handleSelectCurrentPageManual();
    }
  };

  const handleSelectAllFilteredManual = () => {
    const targetIds = new Set(filteredManualTargets.map((t) => t.id));
    setManualTargets((prev) =>
      prev.map((t) => (targetIds.has(t.id) ? { ...t, selected: true } : t))
    );
  };

  const handleDeselectFilteredManual = () => {
    const targetIds = new Set(filteredManualTargets.map((t) => t.id));
    setManualTargets((prev) =>
      prev.map((t) => (targetIds.has(t.id) ? { ...t, selected: false } : t))
    );
  };

  const handleClearManualSelection = () => {
    setManualTargets((prev) => prev.map((t) => ({ ...t, selected: false })));
  };

  const handleClearManualTargets = () => {
    setManualTargets([]);
    if (previewDonorId.startsWith('MANUAL-')) setPreviewDonorId('');
  };

  const handleKindChange = (kind: BroadcastMessageKind) => {
    setMessageKind(kind);
    setFixedTemplateIdx(0);
    if (kind === 'reminder' && mediaMode === 'none' && config.showQris && config.qrisUrl) {
      setMediaMode('qris');
    } else if (kind !== 'reminder' && mediaMode === 'qris') {
      setMediaMode('none');
    }
  };

  const handleSelectFlyerFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsUploadingFlyer(true);
    try {
      const processed = await processBroadcastFlyer(file, 1280);
      const uploadRes = await onUploadFlyer({
        fileBase64: processed.base64,
        fileMimeType: processed.mimeType,
        fileName: processed.originalName,
      });
      if (uploadRes.ok && uploadRes.result?.directImageUrl) {
        setUploadedFlyer({
          url: uploadRes.result.url,
          directImageUrl: uploadRes.result.directImageUrl,
          previewSrc: processed.base64,
          fileName: uploadRes.result.savedFileName || processed.originalName,
        });
        setMediaMode('flyer');
      }
    } catch (err) {
      onNotify(
        'error',
        'Gagal memproses gambar flyer',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setIsUploadingFlyer(false);
    }
  };

  const handleRemoveFlyer = () => {
    setUploadedFlyer(null);
    setFlyerCaption('');
    if (mediaMode === 'flyer') {
      setMediaMode(messageKind === 'reminder' && config.showQris && config.qrisUrl ? 'qris' : 'none');
    }
  };

  const handleSaveInviteVariations = async () => {
    const clean = inviteTemplatesDraft.map((t) => t.trim()).filter(Boolean);
    if (clean.length === 0) {
      onNotify('error', 'Minimal 1 variasi template ajakan donatur baru harus terisi.');
      return;
    }
    setIsSavingInviteTemplates(true);
    const ok = await onSaveInviteTemplates(clean);
    setIsSavingInviteTemplates(false);
    if (ok) {
      setInviteTemplatesDraft(clean);
    }
  };

  const handleCopyInviteVarToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      onNotify('info', `Variabel ${token} disalin`, 'Tempelkan ke template ajakan donatur.');
    } catch {
      onNotify('error', 'Gagal menyalin variabel.');
    }
  };

  const handleCopyPreviewText = async () => {
    if (!previewRecipient) return;
    try {
      await navigator.clipboard.writeText(previewMessageText);
      setCopiedPreview(true);
      onNotify('success', `Teks pesan untuk ${previewRecipient.displayName} disalin`);
      setTimeout(() => setCopiedPreview(false), 2000);
    } catch {
      onNotify('error', 'Gagal menyalin teks pesan.');
    }
  };

  const handleCopyRowText = async (d: Donatur, idx: number, fallbackLabel?: string) => {
    const text = buildMessageForDonor(d, idx);
    try {
      await navigator.clipboard.writeText(text);
      onNotify('success', `Teks untuk ${d.namaLengkap || fallbackLabel || d.noWa} disalin`);
    } catch {
      onNotify('error', 'Gagal menyalin teks.');
    }
  };

  const getMediaUrlForSend = () => {
    if (mediaMode === 'qris') {
      return config.qrisUrl ? normalizeDriveImageUrl(config.qrisUrl) : '';
    }
    if (mediaMode === 'flyer') {
      return uploadedFlyer?.directImageUrl || '';
    }
    return '';
  };

  const getJenisLabel = (): string => {
    switch (messageKind) {
      case 'reminder':
        return `Reminder ${selectedMonth}`;
      case 'daftar':
        return 'Notifikasi Awal';
      case 'followup':
        return 'Arahan Save Nomor';
      case 'ajakan':
        return 'Ajakan Donatur Baru';
      case 'grup_wa':
        return 'Undangan Grup WA';
      case 'custom':
        return 'Broadcast Kustom';
    }
  };

  const parseManualDelaySeconds = (
    raw: string,
    unit: 'minutes' | 'seconds'
  ): number | null => {
    const normalized = raw.replace(',', '.').trim();
    if (!normalized) return null;
    const num = Number(normalized);
    if (!Number.isFinite(num) || num <= 0) return null;
    const sec = unit === 'minutes' ? Math.round(num * 60) : Math.round(num);
    return Math.max(1, Math.min(MAX_DELAY_SECONDS, sec));
  };

  const handleSelectDelayPresetMinutes = (minutes: number) => {
    const sec = minutes * 60;
    setDelaySeconds(sec);
    setDelayInputUnit('minutes');
    setDelayInputRaw(String(minutes));
    setPendingShortDelay(null);
  };

  const handleDelayInputChange = (rawVal: string) => {
    setDelayInputRaw(rawVal);
    const parsed = parseManualDelaySeconds(rawVal, delayInputUnit);
    if (parsed !== null && parsed >= MIN_PRESET_DELAY_SECONDS) {
      setDelaySeconds(parsed);
    }
  };

  const handleCommitManualDelay = () => {
    const parsed = parseManualDelaySeconds(delayInputRaw, delayInputUnit);
    if (parsed === null) {
      setDelayInputRaw(formatDelayInputFromSeconds(delaySeconds, delayInputUnit));
      return;
    }
    if (parsed < MIN_PRESET_DELAY_SECONDS) {
      if (parsed !== delaySeconds) {
        setPendingShortDelay({ seconds: parsed, unit: delayInputUnit });
      }
      return;
    }
    setDelaySeconds(parsed);
    setDelayInputRaw(formatDelayInputFromSeconds(parsed, delayInputUnit));
  };

  const handleDelayUnitChange = (nextUnit: 'minutes' | 'seconds') => {
    setDelayInputUnit(nextUnit);
    setDelayInputRaw(formatDelayInputFromSeconds(delaySeconds, nextUnit));
  };

  const handleConfirmShortDelay = () => {
    if (!pendingShortDelay) return;
    setDelaySeconds(pendingShortDelay.seconds);
    setDelayInputUnit(pendingShortDelay.unit);
    setDelayInputRaw(
      formatDelayInputFromSeconds(pendingShortDelay.seconds, pendingShortDelay.unit)
    );
    setPendingShortDelay(null);
  };

  const handleCancelShortDelayToSafe = () => {
    setDelaySeconds(MIN_PRESET_DELAY_SECONDS);
    setDelayInputUnit('minutes');
    setDelayInputRaw('1');
    setPendingShortDelay(null);
  };

  const resolveActiveDelaySeconds = (): number => {
    const parsed = parseManualDelaySeconds(delayInputRaw, delayInputUnit);
    if (parsed !== null) {
      return parsed;
    }
    return Math.max(1, Math.min(MAX_DELAY_SECONDS, Math.round(delaySeconds || 60)));
  };

  const broadcastSchedulePreview = useMemo(() => {
    const activeDelaySec = resolveActiveDelaySeconds();
    const totalRecipients = allSelectedRecipients.length;
    const totalDurationSec = totalRecipients > 1 ? (totalRecipients - 1) * activeDelaySec : 0;
    const startDt =
      sendMode === 'scheduled'
        ? (() => {
            const parsed = new Date(scheduleDatetime);
            return Number.isNaN(parsed.getTime()) ? new Date(confirmClockMs) : parsed;
          })()
        : new Date(confirmClockMs);
    const endDt = new Date(startDt.getTime() + totalDurationSec * 1000);
    return {
      activeDelaySec,
      isShortDelay: activeDelaySec < MIN_PRESET_DELAY_SECONDS,
      totalRecipients,
      totalDurationSec,
      startDt,
      endDt,
    };
  }, [
    allSelectedRecipients.length,
    delaySeconds,
    delayInputRaw,
    delayInputUnit,
    sendMode,
    scheduleDatetime,
    confirmClockMs,
  ]);

  const handleRequestStartBroadcast = () => {
    if (allSelectedRecipients.length === 0) {
      onNotify(
        'error',
        'Pilih minimal 1 donatur atau tambahkan minimal 1 nomor WA target terlebih dahulu.'
      );
      return;
    }

    if (mediaMode === 'flyer' && !uploadedFlyer?.directImageUrl) {
      onNotify(
        'error',
        'Flyer belum diunggah',
        'Unggah gambar flyer terlebih dahulu atau pilih Tanpa Gambar.'
      );
      return;
    }

    if (sendMode === 'scheduled') {
      const startDt = new Date(scheduleDatetime);
      if (Number.isNaN(startDt.getTime())) {
        onNotify('error', 'Tanggal & jam jadwal kirim tidak valid.');
        return;
      }
    } else if (connectionStatus !== 'connected') {
      onNotify(
        'error',
        'Layanan pengiriman otomatis belum terhubung',
        'Kirim otomatis via broadcast membutuhkan koneksi layanan aktif. Anda tetap bisa memakai tombol Salin Teks atau Buka wa.me.'
      );
      return;
    }

    const activeDelay = resolveActiveDelaySeconds();
    setDelaySeconds(activeDelay);
    setDelayInputRaw(formatDelayInputFromSeconds(activeDelay, delayInputUnit));
    setPendingShortDelay(null);
    setAckShortDelayInSendModal(false);
    setConfirmClockMs(Date.now());
    setShowSendConfirmModal(true);
  };

  // Opsi 1: Kirim Otomatis via Broadcast (Live dengan jeda/delay atau Terjadwal di Server)
  const handleStartBroadcast = async () => {
    if (allSelectedRecipients.length === 0) {
      onNotify('error', 'Pilih minimal 1 donatur atau tambahkan minimal 1 nomor WA target terlebih dahulu.');
      return;
    }

    if (mediaMode === 'flyer' && !uploadedFlyer?.directImageUrl) {
      onNotify('error', 'Flyer belum diunggah', 'Unggah gambar flyer terlebih dahulu atau pilih Tanpa Gambar.');
      return;
    }

    const mediaUrl = getMediaUrlForSend();
    const mediaCaption =
      mediaMode === 'flyer' && flyerCaption.trim() ? flyerCaption.trim() : undefined;
    const jenisPesan = getJenisLabel();
    const safeDelay = Math.max(
      1,
      Math.min(MAX_DELAY_SECONDS, Math.round(resolveActiveDelaySeconds()))
    );

    if (sendMode === 'scheduled') {
      const startDt = new Date(scheduleDatetime);
      if (Number.isNaN(startDt.getTime())) {
        onNotify('error', 'Tanggal & jam jadwal kirim tidak valid.');
        return;
      }

      const activeSessionId = isWaGateActive ? selectedWaSessionId || undefined : undefined;
      const items: ScheduleBroadcastItemPayload[] = allSelectedRecipients.map((recipient, idx) => {
        const sendAt = new Date(startDt.getTime() + idx * safeDelay * 1000);
        return {
          idDonatur: recipient.source === 'manual' ? 'MANUAL' : recipient.donor.idDonatur,
          namaDonatur: recipient.displayName,
          noWa: recipient.cleanWa,
          isiPesan: buildMessageForDonor(recipient.donor, idx),
          mediaUrl,
          jadwalKirim: formatServerScheduleStr(sendAt),
          jenisPesan,
          sessionId: activeSessionId,
        };
      });

      setIsScheduling(true);
      const ok = await onScheduleBroadcast(items);
      setIsScheduling(false);
      if (ok) {
        setSelectedIds([]);
        setManualTargets((prev) => prev.filter((t) => !t.selected));
      }
      return;
    }

    // Live Sequential Broadcast
    if (connectionStatus !== 'connected') {
      onNotify(
        'error',
        'Layanan pengiriman otomatis belum terhubung',
        'Kirim otomatis via broadcast membutuhkan koneksi layanan aktif. Anda tetap bisa memakai tombol Salin Teks atau Buka wa.me.'
      );
      return;
    }

    stopLiveRef.current = false;
    setIsSendingLive(true);
    setLiveLogs([]);

    let sent = 0;
    let failed = 0;

    for (let i = 0; i < allSelectedRecipients.length; i++) {
      if (stopLiveRef.current) break;

      const recipient = allSelectedRecipients[i];
      const donor = recipient.donor;
      const msgText = buildMessageForDonor(donor, i);

      setLiveProgress({
        current: i + 1,
        total: allSelectedRecipients.length,
        sent,
        failed,
        currentName: recipient.displayName,
        countdownSec: 0,
      });

      let emailSubject: string | undefined;
      let emailBody: string | undefined;
      if (alsoSendEmail && recipient.hasEmail && donor.email) {
        const tplEmail =
          messageKind === 'daftar' ? config.emailTemplateDaftar : config.emailTemplateReminder;
        emailSubject = renderMessageTemplate(tplEmail.subject, donor, config, {
          bulanTagihan: selectedMonth,
        });
        emailBody = renderMessageTemplate(tplEmail.body, donor, config, {
          bulanTagihan: selectedMonth,
          includeGroupLink: messageKind === 'daftar',
        });
      }

      const res = await onSendBroadcastSingle({
        idDonatur: recipient.source === 'manual' ? 'MANUAL' : donor.idDonatur,
        namaDonatur: recipient.displayName,
        noWa: recipient.cleanWa,
        email: recipient.hasEmail ? donor.email : undefined,
        messageText: msgText,
        mediaUrl,
        mediaCaption,
        jenisPesan,
        sendEmailReminder: Boolean(alsoSendEmail && recipient.hasEmail && donor.email),
        emailSubject,
        emailBody,
        sessionId: isWaGateActive ? selectedWaSessionId || undefined : undefined,
      });

      if (res.ok) sent += 1;
      else failed += 1;

      setLiveLogs((prev) => [
        {
          idDonatur: recipient.key,
          nama: recipient.displayName,
          ok: res.ok,
          detail: res.emailDetail ? `${res.detail} · Email: ${res.emailDetail}` : res.detail,
        },
        ...prev,
      ]);

      setLiveProgress({
        current: i + 1,
        total: allSelectedRecipients.length,
        sent,
        failed,
        currentName: recipient.displayName,
        countdownSec: i < allSelectedRecipients.length - 1 ? safeDelay : 0,
      });

      // Countdown jeda antar pesan sebelum penerima berikutnya
      if (i < allSelectedRecipients.length - 1 && !stopLiveRef.current) {
        for (let s = safeDelay; s > 0; s--) {
          if (stopLiveRef.current) break;
          setLiveProgress({
            current: i + 1,
            total: allSelectedRecipients.length,
            sent,
            failed,
            currentName: recipient.displayName,
            countdownSec: s,
          });
          await new Promise((resolve) => window.setTimeout(resolve, 1000));
        }
      }
    }

    setIsSendingLive(false);
    setLiveProgress(null);
    onNotify(
      failed === 0 ? 'success' : 'info',
      stopLiveRef.current ? 'Broadcast dihentikan' : 'Broadcast selesai',
      `Terkirim: ${sent} · Gagal: ${failed}`
    );
  };

  const handleStopLive = () => {
    stopLiveRef.current = true;
  };

  const handleProcessQueueClick = async () => {
    setIsProcessingQueue(true);
    await onProcessQueue();
    setIsProcessingQueue(false);
  };

  const handleCancelRow = async (id: string) => {
    setCancelingId(id);
    await onCancelScheduled(id);
    setCancelingId(null);
  };

  const sortedQueue = useMemo(() => {
    const dir = queueSortDir === 'asc' ? 1 : -1;
    return [...antreanPesan].sort((a, b) => {
      let cmp = 0;
      switch (queueSortField) {
        case 'jadwal':
          cmp = (a.jadwalKirim || '').localeCompare(b.jadwalKirim || '');
          break;
        case 'nama':
          cmp = (a.namaDonatur || '').localeCompare(b.namaDonatur || '', 'id');
          break;
        case 'jenis':
          cmp = (a.jenisPesan || '').localeCompare(b.jenisPesan || '', 'id');
          break;
        case 'status':
          cmp = (a.status || '').localeCompare(b.status || '', 'id');
          break;
      }
      if (cmp === 0) return (a.idAntrean || '').localeCompare(b.idAntrean || '');
      return cmp * dir;
    });
  }, [antreanPesan, queueSortField, queueSortDir]);

  useEffect(() => {
    setQueuePage(1);
  }, [queueSortField, queueSortDir, queuePageSize]);

  const paginatedQueue = useMemo(
    () => slicePaginated(sortedQueue, queuePage, queuePageSize),
    [sortedQueue, queuePage, queuePageSize]
  );

  const pendingQueueCount = useMemo(
    () => antreanPesan.filter((q) => q.status === 'Menunggu').length,
    [antreanPesan]
  );

  const toggleQueueSort = (field: QueueSortField) => {
    if (queueSortField === field) {
      setQueueSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setQueueSortField(field);
      setQueueSortDir(field === 'jadwal' ? 'desc' : 'asc');
    }
  };

  const renderQueueSortIcon = (field: QueueSortField) => {
    if (queueSortField !== field) return <ArrowUpDown className="h-3 w-3 opacity-60 shrink-0" />;
    return queueSortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 shrink-0" />
    ) : (
      <ArrowDown className="h-3 w-3 shrink-0" />
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Pusat Broadcast &amp; Pengingat Donatur
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 safe-wrap">
            Kirim pesan ke donatur terdaftar maupun nomor WA baru (belum disave) dengan rotasi
            template, jeda antar pesan, jadwal otomatis, salin teks, atau buka link{' '}
            <code className="font-mono text-xs">wa.me</code>.
          </p>
        </div>

        <div className="relative flex items-center shrink-0">
          <Calendar className="pointer-events-none absolute left-3.5 h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          <input
            type="month"
            aria-label="Periode bulan pengingat"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="glass-surface rounded-2xl pl-10 pr-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 tabular-nums focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* KIRI: Pemilihan Penerima (Donatur Terdaftar & Nomor Baru / Manual) */}
        <section className="lg:col-span-6 glass-surface rounded-3xl overflow-hidden min-w-0">
          <div className="p-5 border-b border-slate-200/70 dark:border-slate-700/70 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  1. Pilih Penerima Broadcast
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Total terpilih{' '}
                  <strong className="text-emerald-700 dark:text-emerald-300">
                    {allSelectedRecipients.length}
                  </strong>
                  {selectedDonors.length > 0 || selectedManualTargets.length > 0
                    ? ` (${selectedDonors.length} donatur · ${selectedManualTargets.length} nomor manual)`
                    : ' · pilih donatur atau tambah nomor WA langsung'}
                </p>
              </div>
              {recipientTab === 'donatur' ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {isDonorListPaginated && (
                    <>
                      {!isAllInPageSelected && (
                        <button
                          type="button"
                          disabled={paginatedDonors.items.length === 0}
                          onClick={handleSelectCurrentPageDonors}
                          title="Centang hanya donatur yang tampil di halaman pagination ini (pilihan halaman sebelumnya tetap tersimpan)"
                          className="inline-flex items-center gap-1 rounded-xl border border-sky-200 dark:border-sky-700 bg-sky-50/85 dark:bg-sky-950/60 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 dark:text-sky-200 hover:bg-sky-100 disabled:opacity-45 whitespace-nowrap tabular-nums cursor-pointer"
                        >
                          <Check className="h-3 w-3 shrink-0" />
                          <span>
                            Pilih Tampil ({paginatedDonors.items.length.toLocaleString('id-ID')})
                          </span>
                        </button>
                      )}
                      {selectedInPageCount > 0 && (
                        <button
                          type="button"
                          onClick={handleDeselectCurrentPageDonors}
                          title="Lepas centang hanya pada donatur yang tampil di halaman ini"
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap tabular-nums cursor-pointer"
                        >
                          <Square className="h-3 w-3 shrink-0" />
                          <span>
                            Lepas Tampil ({selectedInPageCount.toLocaleString('id-ID')})
                          </span>
                        </button>
                      )}
                    </>
                  )}
                  {!isAllInFilteredSelected && (
                    <button
                      type="button"
                      disabled={filteredDonors.length === 0}
                      onClick={handleSelectAllFiltered}
                      title="Centang seluruh data donatur sesuai filter aktif (semua halaman)"
                      className="rounded-xl border border-emerald-200 dark:border-emerald-700 bg-emerald-50/85 dark:bg-emerald-950/60 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 disabled:opacity-45 whitespace-nowrap tabular-nums cursor-pointer"
                    >
                      Pilih Semua ({filteredDonors.length.toLocaleString('id-ID')})
                    </button>
                  )}
                  {selectedInFilteredCount > 0 && (
                    <button
                      type="button"
                      onClick={handleDeselectFiltered}
                      title="Lepas centang semua donatur sesuai filter aktif"
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 whitespace-nowrap tabular-nums cursor-pointer"
                    >
                      Lepas Semua ({selectedInFilteredCount.toLocaleString('id-ID')})
                    </button>
                  )}
                  {selectedIds.length > selectedInFilteredCount && (
                    <button
                      type="button"
                      onClick={handleClearSelection}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 whitespace-nowrap tabular-nums cursor-pointer"
                    >
                      Bersihkan ({selectedIds.length.toLocaleString('id-ID')})
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  {manualTargets.length > 0 && (
                    <>
                      {isManualListPaginated && (
                        <>
                          {!isAllInPageManualSelected && (
                            <button
                              type="button"
                              disabled={paginatedManual.items.length === 0}
                              onClick={handleSelectCurrentPageManual}
                              title="Centang hanya nomor yang tampil di halaman pagination ini (pilihan halaman sebelumnya tetap tersimpan)"
                              className="inline-flex items-center gap-1 rounded-xl border border-sky-200 dark:border-sky-700 bg-sky-50/85 dark:bg-sky-950/60 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800 dark:text-sky-200 hover:bg-sky-100 disabled:opacity-45 whitespace-nowrap tabular-nums cursor-pointer"
                            >
                              <Check className="h-3 w-3 shrink-0" />
                              <span>
                                Pilih Tampil (
                                {paginatedManual.items.length.toLocaleString('id-ID')})
                              </span>
                            </button>
                          )}
                          {selectedInPageManualCount > 0 && (
                            <button
                              type="button"
                              onClick={handleDeselectCurrentPageManual}
                              title="Lepas centang hanya pada nomor yang tampil di halaman ini"
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap tabular-nums cursor-pointer"
                            >
                              <Square className="h-3 w-3 shrink-0" />
                              <span>
                                Lepas Tampil (
                                {selectedInPageManualCount.toLocaleString('id-ID')})
                              </span>
                            </button>
                          )}
                        </>
                      )}
                      {!isAllInFilteredManualSelected && (
                        <button
                          type="button"
                          disabled={filteredManualTargets.length === 0}
                          onClick={handleSelectAllFilteredManual}
                          title="Centang seluruh nomor manual sesuai filter aktif (semua halaman)"
                          className="rounded-xl border border-emerald-200 dark:border-emerald-700 bg-emerald-50/85 dark:bg-emerald-950/60 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 disabled:opacity-45 whitespace-nowrap tabular-nums cursor-pointer"
                        >
                          Pilih Semua ({filteredManualTargets.length.toLocaleString('id-ID')})
                        </button>
                      )}
                      {selectedFilteredManualCount > 0 && (
                        <button
                          type="button"
                          onClick={handleDeselectFilteredManual}
                          title="Lepas centang semua nomor manual sesuai filter aktif"
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 whitespace-nowrap tabular-nums cursor-pointer"
                        >
                          Lepas Semua ({selectedFilteredManualCount.toLocaleString('id-ID')})
                        </button>
                      )}
                      {selectedManualTargets.length > selectedFilteredManualCount && (
                        <button
                          type="button"
                          onClick={handleClearManualSelection}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 whitespace-nowrap tabular-nums cursor-pointer"
                        >
                          Bersihkan ({selectedManualTargets.length.toLocaleString('id-ID')})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleClearManualTargets}
                        className="rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 whitespace-nowrap cursor-pointer"
                      >
                        Hapus Daftar
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Switcher Sumber Penerima: Donatur Terdaftar vs Nomor Baru / Manual */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100/90 dark:bg-slate-800/85 p-1">
              <button
                type="button"
                onClick={() => setRecipientTab('donatur')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  recipientTab === 'donatur'
                    ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Donatur Terdaftar</span>
                <span className="rounded-md bg-emerald-100/90 dark:bg-emerald-900/70 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
                  {selectedDonors.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setRecipientTab('manual')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  recipientTab === 'manual'
                    ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Nomor Baru / Manual</span>
                <span className="rounded-md bg-sky-100/90 dark:bg-sky-900/70 px-1.5 py-0.5 text-[10px] font-bold text-sky-800 dark:text-sky-200 tabular-nums">
                  {selectedManualTargets.length}
                </span>
              </button>
            </div>

            {recipientTab === 'donatur' ? (
              <>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama donatur, nomor WA, ID, atau domisili..."
                    className="w-full rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/90 dark:bg-slate-900/85 pl-10 pr-4 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100/85 dark:bg-slate-800/80 p-1">
                    {(['Belum Bayar', 'Menunggu Verifikasi', 'Lunas', 'Semua'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setBayarFilter(st)}
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          bayarFilter === st
                            ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {st === 'Menunggu Verifikasi' ? 'Pending' : st}
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-1 rounded-xl bg-slate-100/85 dark:bg-slate-800/80 p-1">
                    {(['Aktif', 'Non Aktif', 'Semua'] as const).map((ak) => (
                      <button
                        key={ak}
                        type="button"
                        onClick={() => setAktifFilter(ak)}
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          aktifFilter === ak
                            ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {ak}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <SearchableSelect
                    ariaLabel="Filter tanggal pengingat"
                    options={tglOptions}
                    value={tglFilter}
                    onChange={(v) => setTglFilter(v || 'Semua')}
                    compact
                  />
                  <SearchableSelect
                    ariaLabel="Filter pulau"
                    options={pulauOptions}
                    value={pulauFilter}
                    onChange={(v) => {
                      setPulauFilter(v);
                      setProvinsiFilter('');
                    }}
                    allowClear
                    compact
                    placeholder="Pulau: Semua"
                  />
                  <SearchableSelect
                    ariaLabel="Filter provinsi"
                    options={provinsiOptions}
                    value={provinsiFilter}
                    onChange={(v) => setProvinsiFilter(v)}
                    allowClear
                    compact
                    placeholder="Provinsi: Semua"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex gap-1 rounded-xl bg-slate-100/85 dark:bg-slate-800/80 p-1">
                    {(['Semua', 'Laki-laki', 'Perempuan'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGenderFilter(g)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                          genderFilter === g
                            ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {g === 'Semua' ? 'Semua Gender' : g}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex gap-1 rounded-xl bg-slate-100/85 dark:bg-slate-800/80 p-1">
                    {(['Semua', 'Minat Belum Gabung', 'Sudah Bergabung'] as const).map((gr) => (
                      <button
                        key={gr}
                        type="button"
                        onClick={() => setGrupFilter(gr)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                          grupFilter === gr
                            ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {gr === 'Semua' ? 'Grup: Semua' : gr}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex gap-1 rounded-xl bg-slate-100/85 dark:bg-slate-800/80 p-1">
                    {(['Semua', 'Belum Dijapri', 'Sudah Dijapri'] as const).map((jf) => (
                      <button
                        key={jf}
                        type="button"
                        onClick={() => setJapriFilter(jf)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                          japriFilter === jf
                            ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {jf === 'Semua' ? 'Japri: Semua' : jf}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 safe-wrap">
                    Kirim ke nomor WA yang belum terdaftar/disave. Nomor otomatis diformat bersih ke{' '}
                    <code className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                      628xxxx
                    </code>{' '}
                    tanpa spasi, tanda +, atau garis datar.
                  </p>
                  <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 p-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setManualInputMode('single')}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        manualInputMode === 'single'
                          ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Plus className="h-3 w-3" />
                      <span>Tambah 1 per 1</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualInputMode('bulk')}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        manualInputMode === 'bulk'
                          ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <ClipboardList className="h-3 w-3" />
                      <span>Tempel Banyak</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setManualInputMode('excel');
                        setExcelImportError(null);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        manualInputMode === 'excel'
                          ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <FileSpreadsheet className="h-3 w-3" />
                      <span>Import Excel</span>
                    </button>
                  </div>
                </div>

                {manualInputMode === 'single' ? (
                  <form
                    onSubmit={handleAddSingleManualTarget}
                    className="rounded-2xl border border-slate-200/85 dark:border-slate-700/85 bg-slate-50/75 dark:bg-slate-800/45 p-3.5 space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Nomor WhatsApp <span className="text-rose-500">*</span>
                        </label>
                        <input
                          ref={manualWaInputRef}
                          type="tel"
                          inputMode="tel"
                          value={manualWaInput}
                          onChange={(e) => handleManualWaInputChange(e.target.value)}
                          onBlur={handleManualWaBlur}
                          placeholder="0812-3456-7890 atau +62 812..."
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Nama untuk {'{nama}'}{' '}
                          <span className="font-normal text-slate-400">(opsional)</span>
                        </label>
                        <input
                          type="text"
                          value={manualNameInput}
                          onChange={(e) => setManualNameInput(e.target.value)}
                          placeholder="Kosongkan jika tanpa nama"
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] min-w-0">
                        {manualWaError ? (
                          <span className="font-medium text-rose-600 dark:text-rose-400">
                            {manualWaError}
                          </span>
                        ) : manualWaInput ? (
                          (() => {
                            const previewCheck = validateAndNormalizeWA(manualWaInput);
                            return previewCheck.valid ? (
                              <span className="text-emerald-700 dark:text-emerald-300 font-mono tabular-nums">
                                Format bersih: <strong>{previewCheck.normalized}</strong>
                              </span>
                            ) : (
                              <span className="text-slate-500 dark:text-slate-400">
                                Ketik nomor WA — otomatis bersih menjadi 628xxxx
                              </span>
                            );
                          })()
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            Tekan Enter atau klik Tambah untuk menambah 1, 2, 3, 4+ target.
                          </span>
                        )}
                      </div>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0" />
                        <span>Tambah Target</span>
                      </button>
                    </div>
                  </form>
                ) : manualInputMode === 'bulk' ? (
                  <div className="rounded-2xl border border-slate-200/85 dark:border-slate-700/85 bg-slate-50/75 dark:bg-slate-800/45 p-3.5 space-y-2.5">
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      Tempel Daftar Nomor WA (1 baris per nomor, boleh sertakan nama opsional)
                    </label>
                    <textarea
                      rows={4}
                      value={manualBulkInput}
                      onChange={(e) => setManualBulkInput(e.target.value)}
                      placeholder={
                        '0812-3456-7890\n+62 813 9876 5432, Ahmad Fauzi\nSiti Rahma - 0852 1122 3344'
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono leading-relaxed text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Mendukung salin-tempel dari WhatsApp, Excel, atau Google Sheets.
                      </span>
                      <button
                        type="button"
                        onClick={handleAddBulkManualTargets}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0" />
                        <span>Tambahkan ke Daftar</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200/85 dark:border-slate-700/85 bg-slate-50/75 dark:bg-slate-800/45 p-3.5 space-y-3">
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        Import Massal dari File Excel (.xlsx)
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed safe-wrap">
                        Format wajib: <strong>Baris 1 adalah header</strong>, data dimulai dari{' '}
                        <strong>Baris 2</strong> dengan <strong>Kolom A = Nomor WA</strong> dan{' '}
                        <strong>Kolom B = Nama (opsional untuk {'{nama}'})</strong>. Hanya menerima
                        file <strong>Excel (.xlsx)</strong> — bukan Word, PDF, atau CSV.
                      </p>
                    </div>

                    <input
                      ref={excelFileInputRef}
                      type="file"
                      accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      onChange={(e) => void handleExcelFileSelected(e)}
                      className="hidden"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isImportingExcel}
                        onClick={() => excelFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {isImportingExcel ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                        ) : (
                          <Upload className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>
                          {isImportingExcel ? 'Membaca File Excel...' : 'Import Massal Excel (.xlsx)'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isDownloadingTemplate}
                        onClick={() => void handleDownloadExcelTemplate()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {isDownloadingTemplate ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                        ) : (
                          <Download className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>Download Template Excel</span>
                      </button>
                    </div>

                    {excelImportError && (
                      <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/50 px-3 py-2 text-[11px] font-medium text-rose-700 dark:text-rose-200 safe-wrap">
                        {excelImportError}
                      </div>
                    )}

                    {excelImportReport && (
                      <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/70 bg-white/90 dark:bg-slate-900/75 px-3 py-2.5 space-y-1.5 text-[11px]">
                        <p className="font-semibold text-slate-800 dark:text-slate-100 safe-wrap">
                          Hasil Import: <span className="font-mono">{excelImportReport.fileName}</span>
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                          Ditambahkan: <strong className="text-emerald-700 dark:text-emerald-400">{excelImportReport.added}</strong>
                          {excelImportReport.duplicates > 0 && (
                            <> · Duplikat dilewati: <strong>{excelImportReport.duplicates}</strong></>
                          )}
                          {excelImportReport.invalidRows.length > 0 && (
                            <>
                              {' '}· Baris tidak valid:{' '}
                              <strong className="text-rose-600 dark:text-rose-400">
                                {excelImportReport.invalidRows.length}
                              </strong>
                            </>
                          )}
                        </p>
                        {excelImportReport.invalidRows.length > 0 && (
                          <div className="max-h-24 overflow-y-auto clean-scroll pt-1 border-t border-slate-200/70 dark:border-slate-700/70 space-y-0.5 text-[10px] text-rose-700 dark:text-rose-300">
                            {excelImportReport.invalidRows.slice(0, 10).map((row) => (
                              <p key={row.rowNumber}>
                                Baris {row.rowNumber} ({row.rawValue}): {row.reason}
                              </p>
                            ))}
                            {excelImportReport.invalidRows.length > 10 && (
                              <p className="text-slate-500">
                                ...dan {excelImportReport.invalidRows.length - 10} baris tidak valid lainnya.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {manualTargets.length > 0 && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <div className="relative flex-1 min-w-0">
                      <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={manualSearchQuery}
                        onChange={(e) => setManualSearchQuery(e.target.value)}
                        placeholder="Cari nomor atau nama di daftar manual..."
                        className="w-full rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white/90 dark:bg-slate-900/85 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="inline-flex gap-1 rounded-xl bg-slate-100/85 dark:bg-slate-800/80 p-1 shrink-0">
                      {(['Semua', 'Belum Dijapri', 'Sudah Dijapri'] as const).map((jf) => (
                        <button
                          key={jf}
                          type="button"
                          onClick={() => setManualJapriFilter(jf)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                            manualJapriFilter === jf
                              ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {jf === 'Semua' ? 'Japri: Semua' : jf}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Daftar Checklist Penerima */}
          {recipientTab === 'donatur' ? (
            <>
              {filteredDonors.length > 0 && (
                <div className="px-4 py-2 border-b border-slate-200/70 dark:border-slate-700/70 bg-slate-50/80 dark:bg-slate-900/55 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isAllInPageSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isSomeInPageSelected;
                      }}
                      onChange={handleToggleCurrentPageDonors}
                      className="rounded accent-emerald-600 cursor-pointer"
                    />
                    <span className="tabular-nums">
                      {isAllInPageSelected
                        ? `Lepas yang tampil di halaman ini (${(
                            paginatedDonors.startIndex + 1
                          ).toLocaleString('id-ID')}–${(
                            paginatedDonors.startIndex + paginatedDonors.items.length
                          ).toLocaleString('id-ID')})`
                        : `Pilih yang tampil di halaman ini (${(
                            paginatedDonors.startIndex + 1
                          ).toLocaleString('id-ID')}–${(
                            paginatedDonors.startIndex + paginatedDonors.items.length
                          ).toLocaleString('id-ID')})`}
                    </span>
                  </label>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Halaman ini:{' '}
                    <strong className="text-emerald-700 dark:text-emerald-300">
                      {selectedInPageCount}/{paginatedDonors.items.length}
                    </strong>{' '}
                    terpilih
                  </span>
                </div>
              )}
              <div className="max-h-[480px] overflow-y-auto clean-scroll divide-y divide-slate-200/70 dark:divide-slate-700/70">
                {filteredDonors.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Tidak ada donatur yang cocok dengan filter di atas.
                  </div>
                ) : (
                  paginatedDonors.items.map((d, idx) => {
                    const absoluteIdx = paginatedDonors.startIndex + idx;
                    const checked = selectedIdSet.has(d.idDonatur);
                    const st = donorStatusMap.get(d.idDonatur) || 'Belum Bayar';
                    const japri = getJapriInfo(d.noWa, d.idDonatur);
                    const rowMsg = buildMessageForDonor(d, absoluteIdx);
                    const rowWaMe = buildWaMeUrl(d.noWa, rowMsg);

                    return (
                      <div
                        key={d.idDonatur}
                        className={`px-4 py-3 flex items-start justify-between gap-3 transition-colors ${
                          checked
                            ? 'bg-emerald-50/75 dark:bg-emerald-950/40'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <label className="flex items-start gap-2.5 min-w-0 flex-1 cursor-pointer">
                          <span className="mt-0.5 inline-flex min-w-[26px] justify-center rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                            {absoluteIdx + 1}
                          </span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleDonor(d.idDonatur)}
                            className="mt-1 rounded accent-emerald-600 shrink-0 cursor-pointer"
                          />
                          <div className="min-w-0 space-y-1">
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 safe-wrap">
                              {d.namaLengkap}
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums safe-wrap">
                              {formatWADisplay(d.noWa)} · {formatRupiah(d.nominalKomitmen)} · Tgl{' '}
                              {d.tglJatuhTempo}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span
                                className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-semibold ${
                                  st === 'Lunas'
                                    ? 'bg-emerald-100/90 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                                    : st === 'Menunggu Verifikasi'
                                    ? 'bg-amber-100/90 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200'
                                    : 'bg-rose-100/90 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200'
                                }`}
                              >
                                {st}
                              </span>
                              <span
                                title={
                                  japri.lastSentAt
                                    ? `Terakhir dijapri: ${japri.lastSentAt}`
                                    : 'Belum pernah tercatat dijapri lewat aplikasi'
                                }
                                className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-semibold tabular-nums ${
                                  japri.sentCount > 0
                                    ? 'bg-violet-100/90 dark:bg-violet-900/50 text-violet-800 dark:text-violet-200'
                                    : japri.pendingCount > 0
                                    ? 'bg-sky-100/90 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {japri.sentCount > 0
                                  ? `Sudah dijapri ${japri.sentCount}x${
                                      japri.pendingCount > 0 ? ` (+${japri.pendingCount} antre)` : ''
                                    }`
                                  : japri.pendingCount > 0
                                  ? `Terjadwal (${japri.pendingCount}x)`
                                  : 'Belum dijapri (0x)'}
                              </span>
                              {d.domisili && (
                                <span className="text-slate-500 dark:text-slate-400 safe-wrap">
                                  · {d.domisili}
                                </span>
                              )}
                              {d.email && (
                                <span className="text-slate-500 dark:text-slate-400">· Email ada</span>
                              )}
                            </div>
                          </div>
                        </label>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewDonorId(d.idDonatur)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-300 cursor-pointer"
                            title="Lihat pratinjau pesan donatur ini"
                          >
                            Pratinjau
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyRowText(d, absoluteIdx)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-emerald-700 cursor-pointer"
                            title="Salin teks pesan donatur ini"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <a
                            href={rowWaMe}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            title="Buka link wa.me di tab baru"
                          >
                            <MessageCircle className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              {filteredDonors.length > 0 && (
                <PaginationBar
                  totalItems={filteredDonors.length}
                  currentPage={paginatedDonors.safePage}
                  pageSize={donorPageSize}
                  onPageChange={setDonorPage}
                  onPageSizeChange={(next) => {
                    setDonorPageSize(next);
                    setDonorPage(1);
                  }}
                  itemLabel="donatur"
                />
              )}
            </>
          ) : (
            <>
              {filteredManualTargets.length > 0 && (
                <div className="px-4 py-2 border-b border-slate-200/70 dark:border-slate-700/70 bg-slate-50/80 dark:bg-slate-900/55 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isAllInPageManualSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isSomeInPageManualSelected;
                      }}
                      onChange={handleToggleCurrentPageManual}
                      className="rounded accent-emerald-600 cursor-pointer"
                    />
                    <span className="tabular-nums">
                      {isAllInPageManualSelected
                        ? `Lepas yang tampil di halaman ini (${(
                            paginatedManual.startIndex + 1
                          ).toLocaleString('id-ID')}–${(
                            paginatedManual.startIndex + paginatedManual.items.length
                          ).toLocaleString('id-ID')})`
                        : `Pilih yang tampil di halaman ini (${(
                            paginatedManual.startIndex + 1
                          ).toLocaleString('id-ID')}–${(
                            paginatedManual.startIndex + paginatedManual.items.length
                          ).toLocaleString('id-ID')})`}
                    </span>
                  </label>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Halaman ini:{' '}
                    <strong className="text-emerald-700 dark:text-emerald-300">
                      {selectedInPageManualCount}/{paginatedManual.items.length}
                    </strong>{' '}
                    terpilih
                  </span>
                </div>
              )}
              <div className="max-h-[480px] overflow-y-auto clean-scroll divide-y divide-slate-200/70 dark:divide-slate-700/70">
                {manualTargets.length === 0 ? (
                  <div className="p-8 text-center space-y-1">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Belum ada nomor WA manual ditambahkan.
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Masukkan nomor WA pada formulir di atas (nama bersifat opsional untuk{' '}
                      <code className="font-mono">{'{nama}'}</code>), lalu kirim broadcast langsung
                      tanpa harus terdaftar sebagai donatur.
                    </p>
                  </div>
                ) : filteredManualTargets.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Tidak ada nomor target manual yang cocok dengan pencarian/filter di atas.
                  </div>
                ) : (
                  paginatedManual.items.map((target, idx) => {
                    const absoluteIdx = paginatedManual.startIndex + idx;
                    const donorLike = manualTargetToDonor(target, config);
                    const matchedMaster = donorByWaMap.get(target.noWa);
                    const masterStatus = matchedMaster
                      ? donorStatusMap.get(matchedMaster.idDonatur) || 'Belum Bayar'
                      : null;
                    const japri = getJapriInfo(target.noWa, matchedMaster?.idDonatur);
                    const rowMsg = buildMessageForDonor(donorLike, absoluteIdx);
                    const rowWaMe = buildWaMeUrl(target.noWa, rowMsg);

                    return (
                      <div
                        key={target.id}
                        className={`px-4 py-3 flex items-start justify-between gap-3 transition-colors ${
                          target.selected
                            ? 'bg-emerald-50/75 dark:bg-emerald-950/40'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <span className="mt-1 inline-flex min-w-[26px] justify-center rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                            {absoluteIdx + 1}
                          </span>
                          <input
                            type="checkbox"
                            checked={target.selected}
                            onChange={() => handleToggleManualTarget(target.id)}
                            aria-label={`Pilih nomor ${target.noWa}`}
                            className="mt-1.5 rounded accent-emerald-600 shrink-0 cursor-pointer"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                                {target.noWa}
                              </span>
                              {matchedMaster ? (
                                <>
                                  <span className="rounded-md bg-amber-100/90 dark:bg-amber-900/50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                                    Donatur Tetap: {matchedMaster.namaLengkap}
                                  </span>
                                  {masterStatus && (
                                    <span
                                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                        masterStatus === 'Lunas'
                                          ? 'bg-emerald-100/90 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                                          : masterStatus === 'Menunggu Verifikasi'
                                          ? 'bg-amber-100/90 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200'
                                          : 'bg-rose-100/90 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200'
                                      }`}
                                    >
                                      {masterStatus}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="rounded-md bg-sky-100/80 dark:bg-sky-900/40 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 dark:text-sky-200">
                                  Calon Donatur Baru
                                </span>
                              )}
                              <span
                                title={
                                  japri.lastSentAt
                                    ? `Terakhir dijapri: ${japri.lastSentAt}`
                                    : 'Belum pernah tercatat dijapri lewat aplikasi'
                                }
                                className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                                  japri.sentCount > 0
                                    ? 'bg-violet-100/90 dark:bg-violet-900/50 text-violet-800 dark:text-violet-200'
                                    : japri.pendingCount > 0
                                    ? 'bg-sky-100/90 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {japri.sentCount > 0
                                  ? `Sudah dijapri ${japri.sentCount}x${
                                      japri.pendingCount > 0 ? ` (+${japri.pendingCount} antre)` : ''
                                    }`
                                  : japri.pendingCount > 0
                                  ? `Terjadwal (${japri.pendingCount}x)`
                                  : 'Belum dijapri (0x)'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={target.nama}
                                onChange={(e) =>
                                  handleUpdateManualTargetName(target.id, e.target.value)
                                }
                                placeholder="Nama opsional untuk {nama} (kosong = Sahabat Kebaikan)"
                                className="w-full max-w-xs rounded-lg border border-slate-200/90 dark:border-slate-700 bg-white/90 dark:bg-slate-900/85 px-2.5 py-1 text-[11px] text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                              />
                              {matchedMaster && !target.nama && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateManualTargetName(target.id, matchedMaster.namaLengkap)
                                  }
                                  className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 px-2 py-1 text-[10px] font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 whitespace-nowrap cursor-pointer"
                                  title="Isi nama otomatis dari data Donatur Terdaftar"
                                >
                                  Pakai Nama
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0 pt-0.5">
                          <button
                            type="button"
                            onClick={() => setPreviewDonorId(target.id)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-300 cursor-pointer"
                            title="Lihat pratinjau pesan nomor ini"
                          >
                            Pratinjau
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyRowText(donorLike, absoluteIdx, target.noWa)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-emerald-700 cursor-pointer"
                            title="Salin teks pesan nomor ini"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          <a
                            href={rowWaMe}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                            title="Buka link wa.me di tab baru"
                          >
                            <MessageCircle className="h-3 w-3" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleRemoveManualTarget(target.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 cursor-pointer"
                            title="Hapus target ini"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              {filteredManualTargets.length > 0 && (
                <PaginationBar
                  totalItems={filteredManualTargets.length}
                  currentPage={paginatedManual.safePage}
                  pageSize={manualPageSize}
                  onPageChange={setManualPage}
                  onPageSizeChange={(next) => {
                    setManualPageSize(next);
                    setManualPage(1);
                  }}
                  itemLabel="target"
                />
              )}
            </>
          )}
        </section>

        {/* KANAN: Komposer Pesan, Pengaturan Jeda & Jadwal, serta 3 Opsi Pengiriman */}
        <section className="lg:col-span-6 glass-surface rounded-3xl p-5 sm:p-6 space-y-5 min-w-0">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              2. Susun Pesan, Template &amp; Jadwal Pengiriman
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 safe-wrap">
              Pilih jenis pesan, rotasi template anti-spam, lampiran QRIS atau flyer, dan jeda antar
              pesan.
            </p>
          </div>

          {/* Pilihan Jenis Pesan */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: 'reminder', label: 'Pengingat Bulanan' },
                { key: 'daftar', label: 'Notif Daftar Awal' },
                { key: 'followup', label: 'Arahan Save Nomor' },
                { key: 'ajakan', label: 'Ajakan Donatur Baru' },
                { key: 'grup_wa', label: 'Undangan Grup WA' },
                { key: 'custom', label: 'Pesan Kustom' },
              ] as const
            ).map((k) => {
              const active = messageKind === k.key;
              return (
                <button
                  key={k.key}
                  type="button"
                  onClick={() => handleKindChange(k.key)}
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-emerald-300'
                  }`}
                >
                  {k.key === 'ajakan' && <Sparkles className="h-3.5 w-3.5 shrink-0" />}
                  <span>{k.label}</span>
                </button>
              );
            })}
          </div>

          {/* Pilihan Template atau Teks Kustom */}
          {messageKind === 'custom' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Isi Pesan Kustom (Mendukung variabel {'{sapaan}'}, {'{nama}'}, {'{nominal}'},{' '}
                {'{bulan}'}, {'{rekening}'}, {'{link_konfirmasi}'}, {'{link_daftar}'},{' '}
                {'{link_grup}'})
              </label>
              <textarea
                rows={5}
                value={customMessageText}
                onChange={(e) => setCustomMessageText(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          ) : messageKind === 'ajakan' ? (
            <div className="rounded-2xl border border-emerald-200/85 dark:border-emerald-800/75 bg-emerald-50/35 dark:bg-emerald-950/20 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rotateTemplates}
                    onChange={(e) => setRotateTemplates(e.target.checked)}
                    className="rounded accent-emerald-600"
                  />
                  <span>
                    Rotasi template ajakan otomatis bergantian ({inviteTemplatesDraft.length} variasi)
                  </span>
                </label>
                {!rotateTemplates && (
                  <div className="flex flex-wrap items-center gap-1">
                    {inviteTemplatesDraft.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setFixedTemplateIdx(idx)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                          fixedTemplateIdx === idx
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        #{idx + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                  Variabel (klik salin):
                </span>
                {INVITE_TEMPLATE_VARIABLES.map((token) => (
                  <button
                    key={token}
                    type="button"
                    onClick={() => void handleCopyInviteVarToken(token)}
                    className="rounded-md border border-emerald-200 dark:border-emerald-700 bg-white dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 cursor-pointer"
                  >
                    {token}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5 max-h-72 overflow-y-auto clean-scroll pr-1">
                {inviteTemplatesDraft.map((tpl, idx) => (
                  <div
                    key={`invite-tpl-${idx}`}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-900/75 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        Variasi Ajakan #{idx + 1}
                      </span>
                      {inviteTemplatesDraft.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setInviteTemplatesDraft((prev) => prev.filter((_, i) => i !== idx));
                            setFixedTemplateIdx(0);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={4}
                      value={tpl}
                      onChange={(e) => {
                        const val = e.target.value;
                        setInviteTemplatesDraft((prev) =>
                          prev.map((item, i) => (i === idx ? val : item))
                        );
                      }}
                      placeholder="Tulis isi pesan ajakan menjadi Donatur Tetap baru..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950/60 px-3 py-2 text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={inviteTemplatesDraft.length >= 20}
                  onClick={() =>
                    setInviteTemplatesDraft((prev) => [
                      ...prev,
                      `Assalamu'alaikum {sapaan} *{nama}*,\nKami mengajak {sapaan} menjadi bagian dari Donatur Tetap *{lembaga}* untuk mendukung dakwah dai di daerah pelosok.\n\nSetiap kontribusi insyaaAllah sangat berarti bagi keberlangsungan dakwah.\nDaftar praktis melalui link berikut:\n{link_daftar}\n\n_Syukran wa jazakumullahu khairan._`,
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 dark:border-emerald-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span>Tambah Variasi ({inviteTemplatesDraft.length}/20)</span>
                </button>

                <button
                  type="button"
                  disabled={isSavingInviteTemplates}
                  onClick={() => void handleSaveInviteVariations()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-55 cursor-pointer"
                >
                  {isSavingInviteTemplates ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                  ) : (
                    <Save className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{isSavingInviteTemplates ? 'Menyimpan...' : 'Simpan Template Ajakan'}</span>
                </button>
              </div>
            </div>
          ) : activeTemplates.length > 0 ? (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rotateTemplates}
                    onChange={(e) => setRotateTemplates(e.target.checked)}
                    className="rounded accent-emerald-600"
                  />
                  <span>Rotasi template otomatis bergantian ({activeTemplates.length} variasi)</span>
                </label>
                {!rotateTemplates && (
                  <div className="flex items-center gap-1">
                    {activeTemplates.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setFixedTemplateIdx(idx)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                          fixedTemplateIdx === idx
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        #{idx + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Isi template pesan dapat disesuaikan oleh Super Admin melalui menu{' '}
                <strong>Pengaturan → WA &amp; Email</strong>.
              </p>
            </div>
          ) : null}

          {/* Lampiran Gambar (Tanpa Gambar / QRIS / Upload Flyer) & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/50 p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <ImageIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>Lampiran Gambar WhatsApp</span>
              </div>

              <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/85 p-1">
                <button
                  type="button"
                  onClick={() => setMediaMode('none')}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    mediaMode === 'none'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Tanpa
                </button>
                <button
                  type="button"
                  disabled={!config.qrisUrl}
                  onClick={() => setMediaMode('qris')}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-45 cursor-pointer ${
                    mediaMode === 'qris'
                      ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  QRIS
                </button>
                <button
                  type="button"
                  onClick={() => setMediaMode('flyer')}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    mediaMode === 'flyer'
                      ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Upload Flyer
                </button>
              </div>

              <input
                ref={flyerFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleSelectFlyerFile(e)}
                className="hidden"
              />

              {mediaMode === 'qris' &&
                (qrisPreviewSrc ? (
                  <div className="flex items-center gap-2">
                    <img
                      src={qrisPreviewSrc}
                      alt="QRIS"
                      referrerPolicy="no-referrer"
                      onError={() => {
                        if (qrisFallbackTriedFor !== config.qrisUrl) {
                          setQrisFallbackTriedFor(config.qrisUrl);
                        }
                      }}
                      className="h-14 w-auto max-w-[96px] rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                    />
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 safe-wrap">
                      QRIS ikut terkirim bersama pesan (khusus broadcast otomatis).
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Belum ada file QRIS diunggah di Pengaturan.
                  </p>
                ))}

              {mediaMode === 'flyer' && (
                <div className="space-y-2">
                  {uploadedFlyer ? (
                    <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/30 p-2">
                      {uploadedFlyer.previewSrc && (
                        <img
                          src={uploadedFlyer.previewSrc}
                          alt={uploadedFlyer.fileName}
                          className="h-12 w-12 rounded-lg object-cover bg-white border border-slate-200 shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {uploadedFlyer.fileName}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <button
                            type="button"
                            disabled={isUploadingFlyer}
                            onClick={() => flyerFileInputRef.current?.click()}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 dark:border-emerald-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 cursor-pointer"
                          >
                            {isUploadingFlyer ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Upload className="h-3 w-3" />
                            )}
                            <span>Ganti</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleRemoveFlyer}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isUploadingFlyer}
                      onClick={() => flyerFileInputRef.current?.click()}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/25 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 disabled:opacity-60 cursor-pointer"
                    >
                      {isUploadingFlyer ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                      ) : (
                        <Upload className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>
                        {isUploadingFlyer
                          ? 'Mengunggah Flyer ke Drive...'
                          : 'Pilih & Upload Flyer (PNG/JPG)'}
                      </span>
                    </button>
                  )}

                  {uploadedFlyer && (
                    <input
                      type="text"
                      value={flyerCaption}
                      onChange={(e) => setFlyerCaption(e.target.value)}
                      placeholder="Keterangan gambar (opsional)"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  )}
                </div>
              )}

              {mediaMode === 'none' && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 safe-wrap">
                  Hanya teks pesan tanpa lampiran gambar. Pilih QRIS atau Upload Flyer bila ingin
                  menyertakan gambar.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/50 p-3 space-y-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoSendEmail}
                  disabled={sendMode === 'scheduled'}
                  onChange={(e) => setAlsoSendEmail(e.target.checked)}
                  className="rounded accent-sky-600"
                />
                <Mail className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                <span>Sekaligus Kirim Email (1 Template)</span>
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 safe-wrap">
                {sendMode === 'scheduled'
                  ? 'Opsi email aktif khusus pengiriman langsung (Live).'
                  : 'Terkirim ke donatur yang memiliki alamat email memakai template Email Pengingat/Daftar.'}
              </p>
            </div>
          </div>

          {/* Pengaturan Jeda / Delay & Mode Jadwal */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3.5">
            {isWaGateActive && (
              <div className="pb-3 border-b border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="broadcast-wagate-device"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <Smartphone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Perangkat WA Pengirim</span>
                  </label>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {waDevices.filter((d) => d.status === 'connected').length} perangkat terhubung
                  </span>
                </div>
                {waDevices.length > 0 ? (
                  <select
                    id="broadcast-wagate-device"
                    value={selectedWaSessionId}
                    onChange={(e) => setSelectedWaSessionId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 [color-scheme:light] dark:[color-scheme:dark] focus:border-emerald-500 focus:outline-none"
                  >
                    {waDevices.map((dev) => (
                      <option key={dev.sessionId} value={dev.sessionId}>
                        {dev.deviceName || dev.sessionId} {dev.phoneNumber ? `(+${dev.phoneNumber})` : ''} —{' '}
                        {dev.status === 'connected' ? 'Terhubung' : dev.status}
                        {dev.sessionId === config.wagateDefaultSessionId ? ' (Utama)' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">
                    Belum ada perangkat WA terhubung untuk akun ini. Hubungkan perangkat di menu{' '}
                    <strong>Perangkat WA</strong> terlebih dahulu.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Jeda Antar Pesan
                </label>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  Aktif: {formatDelayHuman(broadcastSchedulePreview.activeDelaySec)}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {DELAY_PRESET_MINUTES.map((mins) => {
                  const presetSec = mins * 60;
                  const active = broadcastSchedulePreview.activeDelaySec === presetSec;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => handleSelectDelayPresetMinutes(mins)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-emerald-300'
                      }`}
                    >
                      {mins} mnt
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Isi manual:
                </span>
                <input
                  type="number"
                  min={delayInputUnit === 'minutes' ? 0.1 : 1}
                  max={delayInputUnit === 'minutes' ? 1440 : MAX_DELAY_SECONDS}
                  step="any"
                  aria-label="Jeda antar pesan manual"
                  value={delayInputRaw}
                  onChange={(e) => handleDelayInputChange(e.target.value)}
                  onBlur={handleCommitManualDelay}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCommitManualDelay();
                    }
                  }}
                  className="w-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
                <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-900/70 p-0.5">
                  <button
                    type="button"
                    onClick={() => handleDelayUnitChange('minutes')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      delayInputUnit === 'minutes'
                        ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Menit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelayUnitChange('seconds')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      delayInputUnit === 'seconds'
                        ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Detik
                  </button>
                </div>
                {broadcastSchedulePreview.isShortDelay && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-2 py-1 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    <span>Di bawah 1 menit (perlu konfirmasi)</span>
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
              <div>
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Waktu Pengiriman Broadcast
                </span>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 dark:bg-slate-900/70 p-1">
                  <button
                    type="button"
                    onClick={() => setSendMode('now')}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      sendMode === 'now'
                        ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Kirim Sekarang
                  </button>
                  <button
                    type="button"
                    onClick={() => setSendMode('scheduled')}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      sendMode === 'scheduled'
                        ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-200 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Terjadwal
                  </button>
                </div>
              </div>

              {sendMode === 'scheduled' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Mulai Kirim pada Tanggal &amp; Jam
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduleDatetime}
                    onChange={(e) => setScheduleDatetime(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex flex-col justify-end">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed safe-wrap">
                    Pesan dikirim bertahap dari browser dengan jeda{' '}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {formatDelayHuman(broadcastSchedulePreview.activeDelaySec)}
                    </strong>
                    . Untuk jeda panjang, mode <strong>Terjadwal</strong> lebih praktis.
                  </p>
                </div>
              )}
            </div>

            {allSelectedRecipients.length > 0 && (
              <div className="rounded-xl border border-emerald-200/75 dark:border-emerald-800/70 bg-white/85 dark:bg-slate-900/65 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">
                  Estimasi:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {allSelectedRecipients.length.toLocaleString('id-ID')} penerima
                  </strong>{' '}
                  · Jeda{' '}
                  <strong className="text-emerald-700 dark:text-emerald-300">
                    {formatDelayHuman(broadcastSchedulePreview.activeDelaySec)}
                  </strong>
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  Total durasi{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {broadcastSchedulePreview.totalDurationSec > 0
                      ? `±${formatDelayHuman(broadcastSchedulePreview.totalDurationSec)}`
                      : 'Langsung selesai'}
                  </strong>
                </span>
              </div>
            )}
          </div>

          {/* Pratinjau Pesan */}
          <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/25 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                Pratinjau Pesan
                {previewRecipient
                  ? ` — ${previewRecipient.displayName}${
                      previewRecipient.source === 'manual' ? ' (Manual)' : ''
                    }`
                  : ''}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {mediaMode === 'flyer' && uploadedFlyer && (
                  <span className="rounded-md bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200">
                    +Flyer: {uploadedFlyer.fileName}
                  </span>
                )}
                {mediaMode === 'qris' && config.qrisUrl && (
                  <span className="rounded-md bg-teal-100 dark:bg-teal-900/60 px-2 py-0.5 text-[10px] font-semibold text-teal-800 dark:text-teal-200">
                    +Gambar QRIS
                  </span>
                )}
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Periode: {formatBulanLabel(selectedMonth)}
                </span>
              </div>
            </div>
            <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-800 dark:text-slate-100 bg-white/90 dark:bg-slate-900/80 rounded-xl border border-emerald-200/70 dark:border-emerald-800/60 p-3.5 max-h-56 overflow-y-auto clean-scroll">
              {previewMessageText}
            </pre>
          </div>

          {/* 3 OPSI AKSI UTAMA */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pilih Cara Pengiriman (3 Opsi)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Opsi 1: Kirim Otomatis via Broadcast */}
              {!isSendingLive ? (
                <button
                  type="button"
                  disabled={isScheduling || allSelectedRecipients.length === 0}
                  onClick={handleRequestStartBroadcast}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-4 py-3 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-45 transition-all cursor-pointer"
                >
                  {isScheduling ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  ) : sendMode === 'scheduled' ? (
                    <Clock className="h-4 w-4 shrink-0" />
                  ) : (
                    <Send className="h-4 w-4 shrink-0" />
                  )}
                  <span className="truncate">
                    {isScheduling
                      ? 'Menjadwalkan...'
                      : sendMode === 'scheduled'
                      ? `Jadwalkan (${allSelectedRecipients.length})`
                      : `Kirim Otomatis (${allSelectedRecipients.length})`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopLive}
                  className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-rose-600 px-4 py-3 text-xs font-semibold text-white hover:bg-rose-700 transition-colors cursor-pointer"
                >
                  <Square className="h-4 w-4 shrink-0" />
                  <span>Hentikan Broadcast</span>
                </button>
              )}

              {/* Opsi 2: Copy Teks Pesannya */}
              <button
                type="button"
                disabled={!previewRecipient}
                onClick={() => void handleCopyPreviewText()}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-emerald-400 disabled:opacity-45 transition-colors cursor-pointer"
              >
                {copiedPreview ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Teks Disalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 shrink-0" />
                    <span>Copy Teks Pesannya</span>
                  </>
                )}
              </button>

              {/* Opsi 3: Buka Link wa.me di Tab Baru */}
              <a
                href={previewWaMeUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!previewRecipient) e.preventDefault();
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 dark:border-emerald-700 bg-emerald-50/90 dark:bg-emerald-950/60 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors ${
                  !previewRecipient ? 'pointer-events-none opacity-45' : ''
                }`}
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>Buka wa.me (Tab Baru)</span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            </div>
          </div>

          {/* Progres Live Broadcast */}
          {liveProgress && (
            <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/85 dark:bg-emerald-950/60 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="truncate">
                    Mengirim {liveProgress.current}/{liveProgress.total}: {liveProgress.currentName}
                  </span>
                </span>
                {liveProgress.countdownSec > 0 && (
                  <span className="tabular-nums text-teal-700 dark:text-teal-300 shrink-0">
                    Jeda {formatCountdownClock(liveProgress.countdownSec)}...
                  </span>
                )}
              </div>
              <div className="h-2 w-full rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-all duration-300"
                  style={{
                    width: `${Math.round((liveProgress.current / liveProgress.total) * 100)}%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                Berhasil: <strong>{liveProgress.sent}</strong> · Gagal:{' '}
                <strong>{liveProgress.failed}</strong>
              </p>
            </div>
          )}

          {/* Log Hasil Kirim Live */}
          {liveLogs.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-900/50 p-3.5 space-y-2 max-h-48 overflow-y-auto clean-scroll">
              <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                Hasil Pengiriman Sesi Ini ({liveLogs.length})
              </p>
              {liveLogs.map((log, idx) => (
                <div
                  key={`${log.idDonatur}-${idx}`}
                  className="flex items-start justify-between gap-2 text-[11px] border-t border-slate-200/60 dark:border-slate-700/60 pt-1.5 first:border-t-0 first:pt-0"
                >
                  <span className="font-semibold text-slate-800 dark:text-slate-200 safe-wrap">
                    {log.nama}
                  </span>
                  <span
                    className={`safe-wrap text-right ${
                      log.ok
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : 'text-rose-600 dark:text-rose-400 font-medium'
                    }`}
                  >
                    {log.detail}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Antrean & Riwayat Pesan Terjadwal */}
      <section className="glass-surface rounded-3xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-slate-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Antrean &amp; Riwayat Pesan Terjadwal ({antreanPesan.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 safe-wrap">
              Mencakup Pesan 2 otomatis (arahan save nomor delay 1 menit) dan broadcast terjadwal.
              Saat ini <strong className="tabular-nums">{pendingQueueCount}</strong> pesan menunggu
              jadwal kirim.
            </p>
          </div>
          {connectionStatus === 'connected' && (
            <button
              type="button"
              disabled={isProcessingQueue}
              onClick={() => void handleProcessQueueClick()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isProcessingQueue ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
              ) : (
                <Play className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{isProcessingQueue ? 'Memproses...' : 'Proses Jatuh Tempo Sekarang'}</span>
            </button>
          )}
        </div>

        {sortedQueue.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Belum ada antrean pesan terjadwal.
          </div>
        ) : (
          <div className="overflow-x-auto clean-scroll">
            <table className="w-full min-w-[860px] text-left border-collapse">
              <thead>
                <tr className="bg-teal-800 dark:bg-teal-950 text-white dark:text-teal-100 text-[11px] font-semibold">
                  <th className="py-3 pl-5 pr-3">
                    <button
                      type="button"
                      onClick={() => toggleQueueSort('jadwal')}
                      className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <span>Jadwal Kirim</span>
                      {renderQueueSortIcon('jadwal')}
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleQueueSort('nama')}
                      className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <span>Penerima</span>
                      {renderQueueSortIcon('nama')}
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleQueueSort('jenis')}
                      className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <span>Jenis &amp; Cuplikan Pesan</span>
                      {renderQueueSortIcon('jenis')}
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleQueueSort('status')}
                      className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <span>Status</span>
                      {renderQueueSortIcon('status')}
                    </button>
                  </th>
                  <th className="py-3 pl-3 pr-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/70 text-xs">
                {paginatedQueue.items.map((item) => (
                  <tr
                    key={item.idAntrean}
                    className="odd:bg-white/90 even:bg-emerald-50/40 dark:odd:bg-slate-900/75 dark:even:bg-slate-800/60 align-top"
                  >
                    <td className="py-3.5 pl-5 pr-3 whitespace-nowrap tabular-nums">
                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                        {item.jadwalKirim}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400">{item.idAntrean}</p>
                    </td>
                    <td className="py-3.5 px-3 min-w-0 max-w-[200px]">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 safe-wrap">
                        {item.namaDonatur}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatWADisplay(item.noWa)}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 min-w-0 max-w-[300px]">
                      <p className="font-semibold text-teal-800 dark:text-teal-300">
                        {item.jenisPesan}
                        {item.mediaUrl
                          ? config.qrisUrl &&
                            (item.mediaUrl === normalizeDriveImageUrl(config.qrisUrl) ||
                              item.mediaUrl === config.qrisUrl)
                            ? ' · +QRIS'
                            : ' · +Flyer'
                          : ''}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 safe-wrap">
                        {item.isiPesan}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {item.status === 'Terkirim' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>Terkirim</span>
                        </span>
                      )}
                      {item.status === 'Diproses' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                          <span>Diproses</span>
                        </span>
                      )}
                      {item.status === 'Menunggu' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          <span>Menunggu</span>
                        </span>
                      )}
                      {item.status === 'Dijeda' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-400">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          <span>Dijeda</span>
                        </span>
                      )}
                      {item.status === 'Gagal' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                          <XCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>Gagal</span>
                        </span>
                      )}
                      {item.status === 'Dibatalkan' && (
                        <span className="text-slate-400 font-semibold">Dihentikan</span>
                      )}
                      {item.keteranganHasil && (
                        <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 max-w-[180px] safe-wrap">
                          {item.keteranganHasil}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      {item.status === 'Menunggu' ? (
                        <button
                          type="button"
                          disabled={cancelingId === item.idAntrean}
                          onClick={() => void handleCancelRow(item.idAntrean)}
                          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                        >
                          {cancelingId === item.idAntrean ? '...' : 'Batalkan'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {item.waktuTerkirim || '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {sortedQueue.length > 0 && (
          <PaginationBar
            totalItems={sortedQueue.length}
            currentPage={paginatedQueue.safePage}
            pageSize={queuePageSize}
            onPageChange={setQueuePage}
            onPageSizeChange={(next) => {
              setQueuePageSize(next);
              setQueuePage(1);
            }}
            itemLabel="antrean"
          />
        )}
      </section>

      {/* Modal Konfirmasi Jeda Manual Di Bawah 1 Menit */}
      {pendingShortDelay && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="short-delay-confirm-title"
        >
          <div className="w-full max-w-md rounded-3xl border border-amber-200 dark:border-amber-800/80 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h3
                    id="short-delay-confirm-title"
                    className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100"
                  >
                    Konfirmasi Jeda Pesan Singkat
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed safe-wrap">
                    Jeda manual yang Anda masukkan adalah{' '}
                    <strong className="text-amber-700 dark:text-amber-300 tabular-nums">
                      {formatDelayHuman(pendingShortDelay.seconds)}
                    </strong>
                    , lebih singkat dari pilihan minimum yang disarankan (<strong>1 menit</strong>).
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/70 bg-amber-50/75 dark:bg-amber-950/35 px-3.5 py-2.5 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed safe-wrap">
                Pengiriman WhatsApp dengan jeda terlalu rapat berisiko terkena pembatasan atau
                pemblokiran nomor oleh WhatsApp. Apakah Anda yakin ingin tetap memakai jeda ini?
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCancelShortDelayToSafe}
                  className="inline-flex items-center justify-center rounded-xl border border-emerald-200 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 cursor-pointer"
                >
                  Gunakan 1 Menit (Aman)
                </button>
                <button
                  type="button"
                  onClick={handleConfirmShortDelay}
                  className="inline-flex items-center justify-center rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
                >
                  Ya, Tetap {formatDelayHuman(pendingShortDelay.seconds)}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Sebelum Kirim / Jadwalkan Broadcast */}
      {showSendConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="send-broadcast-confirm-title"
        >
          <div className="w-full max-w-lg rounded-3xl border border-slate-200/85 dark:border-slate-700/85 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-800/60">
              <div className="min-w-0">
                <h3
                  id="send-broadcast-confirm-title"
                  className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  Konfirmasi Pengiriman Broadcast
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Periksa rincian pengiriman di bawah ini sebelum melanjutkan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSendConfirmModal(false)}
                aria-label="Tutup konfirmasi"
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto clean-scroll">
              {/* Ringkasan Utama 4 Kartu */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/75 dark:bg-slate-800/50 p-3">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Jumlah Penerima
                  </p>
                  <p className="mt-0.5 text-base font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {broadcastSchedulePreview.totalRecipients.toLocaleString('id-ID')} pesan
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {selectedDonors.length} donatur · {selectedManualTargets.length} manual
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/75 dark:bg-slate-800/50 p-3">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Jeda Antar Pesan
                  </p>
                  <p
                    className={`mt-0.5 text-base font-bold tabular-nums ${
                      broadcastSchedulePreview.isShortDelay
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {formatDelayHuman(broadcastSchedulePreview.activeDelaySec)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Total durasi:{' '}
                    {broadcastSchedulePreview.totalDurationSec > 0
                      ? `±${formatDelayHuman(broadcastSchedulePreview.totalDurationSec)}`
                      : 'Langsung selesai'}
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/55 dark:bg-emerald-950/30 p-3">
                  <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                    Mulai Kirim
                  </p>
                  <p className="mt-0.5 text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    Jam {formatClockOnly(broadcastSchedulePreview.startDt)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatDateShortIndo(broadcastSchedulePreview.startDt)}
                  </p>
                </div>

                <div className="rounded-2xl border border-sky-200/80 dark:border-sky-800/70 bg-sky-50/55 dark:bg-sky-950/30 p-3">
                  <p className="text-[11px] font-medium text-sky-800 dark:text-sky-300">
                    Target Selesai
                  </p>
                  <p className="mt-0.5 text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    Jam {formatClockOnly(broadcastSchedulePreview.endDt)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatDateShortIndo(broadcastSchedulePreview.endDt)}
                  </p>
                </div>
              </div>

              {/* Detail Tambahan */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-slate-950/40 px-3.5 py-2.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Mode Pengiriman</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {sendMode === 'scheduled'
                      ? 'Terjadwal (Kirim Otomatis)'
                      : 'Kirim Sekarang (Live)'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Jenis Pesan</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {getJenisLabel()}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Lampiran Gambar</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {mediaMode === 'flyer' && uploadedFlyer
                      ? `Flyer (${uploadedFlyer.fileName})`
                      : mediaMode === 'qris' && config.qrisUrl
                      ? 'Gambar QRIS'
                      : 'Tanpa Gambar'}
                  </span>
                </div>
                {sendMode === 'now' && alsoSendEmail && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Notifikasi Email</span>
                    <span className="font-semibold text-sky-700 dark:text-sky-300">
                      Aktif (untuk donatur ber-email)
                    </span>
                  </div>
                )}
              </div>

              {/* Peringatan Khusus Jeda Singkat (< 1 Menit) */}
              {broadcastSchedulePreview.isShortDelay && (
                <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50/90 dark:bg-amber-950/45 p-3.5 space-y-2.5">
                  <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <p className="leading-relaxed safe-wrap">
                      <strong>Peringatan Jeda Singkat:</strong> Anda menggunakan jeda manual{' '}
                      <strong>{formatDelayHuman(broadcastSchedulePreview.activeDelaySec)}</strong>{' '}
                      (kurang dari opsi minimum <strong>1 menit</strong>). Pengiriman terlalu cepat
                      berisiko terkena pembatasan WhatsApp.
                    </p>
                  </div>
                  <label className="flex items-start gap-2 text-[11px] font-semibold text-amber-950 dark:text-amber-100 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={ackShortDelayInSendModal}
                      onChange={(e) => setAckShortDelayInSendModal(e.target.checked)}
                      className="mt-0.5 rounded accent-amber-600 cursor-pointer"
                    />
                    <span>
                      Saya memahami risikonya dan tetap ingin mengirim dengan jeda{' '}
                      {formatDelayHuman(broadcastSchedulePreview.activeDelaySec)}.
                    </span>
                  </label>
                </div>
              )}

              {/* Info Mode Live / Terjadwal */}
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed safe-wrap">
                {sendMode === 'scheduled'
                  ? 'Semua pesan akan masuk ke antrean pengiriman dan dikirim otomatis sesuai jadwal masing-masing (tab browser boleh ditutup).'
                  : broadcastSchedulePreview.totalDurationSec >= 900
                  ? 'Catatan: Estimasi durasi cukup panjang. Pada mode Kirim Sekarang, tab browser harus tetap terbuka sampai selesai. Jika ingin tutup browser, batalkan lalu pilih mode Terjadwal.'
                  : 'Pada mode Kirim Sekarang, pastikan tab browser tetap terbuka selama proses pengiriman berlangsung.'}
              </p>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200/70 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-800/45 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSendConfirmModal(false)}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  isScheduling ||
                  (broadcastSchedulePreview.isShortDelay && !ackShortDelayInSendModal)
                }
                onClick={() => {
                  setShowSendConfirmModal(false);
                  void handleStartBroadcast();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-45 cursor-pointer"
              >
                {sendMode === 'scheduled' ? (
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Send className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>
                  {sendMode === 'scheduled'
                    ? `Ya, Jadwalkan (${broadcastSchedulePreview.totalRecipients.toLocaleString('id-ID')})`
                    : `Ya, Mulai Kirim (${broadcastSchedulePreview.totalRecipients.toLocaleString('id-ID')})`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
