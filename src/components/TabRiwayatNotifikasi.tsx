import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckSquare,
  Clock,
  Eye,
  Image as ImageIcon,
  Loader2,
  PauseCircle,
  Play,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Square,
  StopCircle,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  PageSizeOption,
  QueueControlOperation,
  QueueStatus,
  ScheduledMessageItem,
  ToastMessage,
} from '../types';
import { formatWADisplay, sanitizeExternalUrl } from '../utils/formatters';
import { PaginationBar, slicePaginated } from './PaginationBar';

type StatusFilterKey = 'all' | 'proses_pending' | 'dijeda' | 'gagal' | 'dibatalkan';

interface TabRiwayatNotifikasiProps {
  antreanPesan: ScheduledMessageItem[];
  isLoading: boolean;
  onRefresh: () => Promise<unknown> | void;
  onProcessQueue: () => Promise<boolean>;
  onControlQueueItems: (operation: QueueControlOperation, ids: string[]) => Promise<boolean>;
  onGoToBroadcast?: () => void;
  onNotify: (type: ToastMessage['type'], title: string, description?: string) => void;
}

interface PendingConfirmAction {
  operation: QueueControlOperation;
  ids: string[];
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'amber' | 'rose' | 'emerald' | 'indigo';
}

function getSortTimestampKey(item: ScheduledMessageItem): string {
  return (item.waktuBuat || item.jadwalKirim || '').trim();
}

function sortNewestFirst(list: ScheduledMessageItem[]): ScheduledMessageItem[] {
  return [...list].sort((a, b) => {
    const keyA = getSortTimestampKey(a);
    const keyB = getSortTimestampKey(b);
    if (keyA !== keyB) return keyB.localeCompare(keyA);
    if (a.jadwalKirim !== b.jadwalKirim) {
      return (b.jadwalKirim || '').localeCompare(a.jadwalKirim || '');
    }
    return (b.idAntrean || '').localeCompare(a.idAntrean || '');
  });
}

function formatTargetLabel(item: ScheduledMessageItem): {
  isGroup: boolean;
  displayTarget: string;
} {
  const rawWa = String(item.noWa || '').trim();
  const isGroup = rawWa.includes('@g.us');
  if (isGroup) {
    return {
      isGroup: true,
      displayTarget: rawWa,
    };
  }
  return {
    isGroup: false,
    displayTarget: formatWADisplay(rawWa),
  };
}

function renderStatusBadge(status: QueueStatus) {
  switch (status) {
    case 'Diproses':
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-300 whitespace-nowrap">
          <Loader2 className="h-3 w-3 animate-spin shrink-0" />
          Proses
        </span>
      );
    case 'Menunggu':
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300 whitespace-nowrap">
          <Clock className="h-3 w-3 shrink-0" />
          Pending
        </span>
      );
    case 'Dijeda':
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
          <PauseCircle className="h-3 w-3 shrink-0" />
          Dijeda
        </span>
      );
    case 'Gagal':
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-300 whitespace-nowrap">
          <XCircle className="h-3 w-3 shrink-0" />
          Gagal
        </span>
      );
    case 'Dibatalkan':
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
          <StopCircle className="h-3 w-3 shrink-0" />
          Dihentikan
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
          {status}
        </span>
      );
  }
}

export const TabRiwayatNotifikasi: React.FC<TabRiwayatNotifikasiProps> = ({
  antreanPesan,
  isLoading,
  onRefresh,
  onProcessQueue,
  onControlQueueItems,
  onGoToBroadcast,
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [jenisFilter, setJenisFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const deferredSearch = useDeferredValue(searchQuery);

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(20);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const [isProcessingQueue, setIsProcessingQueue] = useState<boolean>(false);
  const [isRunningAction, setIsRunningAction] = useState<boolean>(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction | null>(null);
  const [previewItem, setPreviewItem] = useState<ScheduledMessageItem | null>(null);

  // Fokus khusus pada notifikasi non-Terkirim (Diproses, Menunggu, Dijeda, Gagal, Dibatalkan),
  // diurutkan strictly dari yang paling terbaru.
  const nonSentItems = useMemo(() => {
    const filtered = (antreanPesan || []).filter((item) => item.status !== 'Terkirim');
    return sortNewestFirst(filtered);
  }, [antreanPesan]);

  const sentArchiveCount = useMemo(
    () => (antreanPesan || []).filter((item) => item.status === 'Terkirim').length,
    [antreanPesan]
  );

  // Ringkasan metrik status
  const stats = useMemo(() => {
    let proses = 0;
    let pending = 0;
    let dijeda = 0;
    let gagal = 0;
    let dibatalkan = 0;
    for (const item of nonSentItems) {
      if (item.status === 'Diproses') proses++;
      else if (item.status === 'Menunggu') pending++;
      else if (item.status === 'Dijeda') dijeda++;
      else if (item.status === 'Gagal') gagal++;
      else if (item.status === 'Dibatalkan') dibatalkan++;
    }
    return {
      total: nonSentItems.length,
      proses,
      pending,
      prosesPending: proses + pending,
      dijeda,
      gagal,
      dibatalkan,
      aktifBisaDihentikan: proses + pending + dijeda,
      gagalAtauDihentikan: gagal + dibatalkan,
    };
  }, [nonSentItems]);

  // Daftar unik Jenis Pesan untuk dropdown filter
  const jenisOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of nonSentItems) {
      const label = (item.jenisPesan || 'Broadcast').trim();
      if (label) set.add(label);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [nonSentItems]);

  // Hasil penyaringan berdasarkan status, jenis pesan, dan pencarian
  const filteredItems = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return nonSentItems.filter((item) => {
      if (statusFilter === 'proses_pending') {
        if (item.status !== 'Diproses' && item.status !== 'Menunggu') return false;
      } else if (statusFilter === 'dijeda') {
        if (item.status !== 'Dijeda') return false;
      } else if (statusFilter === 'gagal') {
        if (item.status !== 'Gagal') return false;
      } else if (statusFilter === 'dibatalkan') {
        if (item.status !== 'Dibatalkan') return false;
      }

      if (jenisFilter !== 'all') {
        const jenis = (item.jenisPesan || 'Broadcast').trim();
        if (jenis !== jenisFilter) return false;
      }

      if (q) {
        const haystack = [
          item.idAntrean,
          item.namaDonatur,
          item.noWa,
          item.idDonatur,
          item.jenisPesan,
          item.isiPesan,
          item.keteranganHasil,
          item.waktuBuat,
          item.jadwalKirim,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [nonSentItems, statusFilter, jenisFilter, deferredSearch]);

  // Reset halaman ke 1 jika filter berubah
  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, jenisFilter, deferredSearch]);

  // Bersihkan pilihan ID yang sudah terhapus dari daftar
  useEffect(() => {
    const validIdSet = new Set(nonSentItems.map((i) => i.idAntrean));
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validIdSet.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [nonSentItems]);

  const { pageItems, safePage, startIndex } = useMemo(
    () => slicePaginated(filteredItems, currentPage, pageSize),
    [filteredItems, currentPage, pageSize]
  );

  // Item terpilih yang masih ada di nonSentItems
  const selectedItems = useMemo(
    () => nonSentItems.filter((item) => selectedIds.has(item.idAntrean)),
    [nonSentItems, selectedIds]
  );

  const selectedPausableIds = useMemo(
    () =>
      selectedItems
        .filter((i) => i.status === 'Menunggu' || i.status === 'Diproses')
        .map((i) => i.idAntrean),
    [selectedItems]
  );

  const selectedResumableIds = useMemo(
    () =>
      selectedItems
        .filter(
          (i) => i.status === 'Dijeda' || i.status === 'Gagal' || i.status === 'Dibatalkan'
        )
        .map((i) => i.idAntrean),
    [selectedItems]
  );

  const selectedStoppableIds = useMemo(
    () =>
      selectedItems
        .filter(
          (i) => i.status === 'Menunggu' || i.status === 'Diproses' || i.status === 'Dijeda'
        )
        .map((i) => i.idAntrean),
    [selectedItems]
  );

  const selectedDeletableIds = useMemo(
    () => selectedItems.map((i) => i.idAntrean),
    [selectedItems]
  );

  const allPageSelected =
    pageItems.length > 0 && pageItems.every((item) => selectedIds.has(item.idAntrean));

  const toggleSelectItem = (idAntrean: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(idAntrean)) next.delete(idAntrean);
      else next.add(idAntrean);
      return next;
    });
  };

  const handleToggleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        pageItems.forEach((item) => next.delete(item.idAntrean));
      } else {
        pageItems.forEach((item) => next.add(item.idAntrean));
      }
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredItems.forEach((item) => next.add(item.idAntrean));
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const executeControlOperation = async (
    operation: QueueControlOperation,
    ids: string[],
    singleId?: string
  ) => {
    if (ids.length === 0) {
      onNotify('info', 'Tidak ada antrean yang memenuhi kriteria aksi tersebut.');
      return;
    }
    setIsRunningAction(true);
    if (singleId) setBusyItemId(singleId);
    try {
      const ok = await onControlQueueItems(operation, ids);
      if (ok && operation === 'delete') {
        const deletedSet = new Set(ids);
        setSelectedIds((prev) => {
          const next = new Set(prev);
          deletedSet.forEach((id) => next.delete(id));
          return next;
        });
      }
    } finally {
      setIsRunningAction(false);
      setBusyItemId(null);
      setConfirmAction(null);
    }
  };

  const requestConfirm = (
    operation: QueueControlOperation,
    ids: string[],
    customLabel?: string
  ) => {
    if (ids.length === 0) {
      onNotify('info', 'Tidak ada draf notifikasi yang memenuhi kriteria aksi ini.');
      return;
    }
    const count = ids.length;
    if (operation === 'pause') {
      setConfirmAction({
        operation,
        ids,
        title: customLabel || `Jeda ${count} Notifikasi?`,
        description:
          'Notifikasi berstatus Pending/Proses akan diubah menjadi Dijeda sehingga tidak dikirim otomatis oleh jadwal berkala hingga Anda melanjutkannya kembali.',
        confirmLabel: `Ya, Jeda (${count})`,
        tone: 'indigo',
      });
    } else if (operation === 'resume') {
      setConfirmAction({
        operation,
        ids,
        title: customLabel || `Lanjutkan / Antre Ulang ${count} Notifikasi?`,
        description:
          'Notifikasi yang dipilih akan dikembalikan ke status Pending (Menunggu) agar segera diproses oleh pengiriman otomatis atau tombol Proses Sekarang.',
        confirmLabel: `Ya, Lanjutkan (${count})`,
        tone: 'emerald',
      });
    } else if (operation === 'stop') {
      setConfirmAction({
        operation,
        ids,
        title: customLabel || `Hentikan ${count} Notifikasi?`,
        description:
          'Notifikasi aktif yang dipilih akan dihentikan permanen (status Dihentikan / Dibatalkan) dan tidak akan dikirim ke WhatsApp penerima.',
        confirmLabel: `Ya, Hentikan (${count})`,
        tone: 'amber',
      });
    } else {
      setConfirmAction({
        operation,
        ids,
        title: customLabel || `Hapus ${count} Draf Notifikasi?`,
        description:
          'Baris draf notifikasi yang dipilih akan dihapus permanen dari sheet Antrean_Pesan. Riwayat yang sudah berstatus Terkirim tidak akan ikut terhapus.',
        confirmLabel: `Ya, Hapus Permanen (${count})`,
        tone: 'rose',
      });
    }
  };

  const handleTriggerProcessNow = async () => {
    setIsProcessingQueue(true);
    try {
      await onProcessQueue();
    } finally {
      setIsProcessingQueue(false);
    }
  };

  const allPendingIds = useMemo(
    () =>
      nonSentItems
        .filter((i) => i.status === 'Menunggu' || i.status === 'Diproses')
        .map((i) => i.idAntrean),
    [nonSentItems]
  );

  const allPausedIds = useMemo(
    () => nonSentItems.filter((i) => i.status === 'Dijeda').map((i) => i.idAntrean),
    [nonSentItems]
  );

  const allActiveIds = useMemo(
    () =>
      nonSentItems
        .filter(
          (i) => i.status === 'Menunggu' || i.status === 'Diproses' || i.status === 'Dijeda'
        )
        .map((i) => i.idAntrean),
    [nonSentItems]
  );

  const allFailedOrStoppedIds = useMemo(
    () =>
      nonSentItems
        .filter((i) => i.status === 'Gagal' || i.status === 'Dibatalkan')
        .map((i) => i.idAntrean),
    [nonSentItems]
  );

  const safePreviewMediaUrl = previewItem?.mediaUrl
    ? sanitizeExternalUrl(previewItem.mediaUrl)
    : '';

  return (
    <div className="space-y-5">
      {/* Header Section */}
      <section className="glass-surface rounded-2xl p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white shadow-sm shrink-0">
                <BellRing className="h-4 w-4" />
              </span>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Riwayat Notifikasi &amp; Kontrol Draf Broadcast
              </h1>
            </div>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 safe-wrap">
              Menampilkan khusus notifikasi yang masih <strong>proses</strong>,{' '}
              <strong>pending</strong>, <strong>dijeda</strong>, <strong>gagal</strong>, atau{' '}
              <strong>dihentikan</strong> — diurutkan dari yang paling terbaru. Gunakan tombol
              kontrol untuk menjeda, melanjutkan, menghentikan, atau menghapus draf broadcast.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={isLoading || isRunningAction}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>

            <button
              type="button"
              onClick={() => void handleTriggerProcessNow()}
              disabled={isProcessingQueue || isRunningAction || stats.pending === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 transition-all cursor-pointer"
              title="Jalankan pengiriman antrean Pending yang sudah masuk waktunya sekarang"
            >
              {isProcessingQueue ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>
                {isProcessingQueue
                  ? 'Memproses...'
                  : `Proses Pending (${stats.pending.toLocaleString('id-ID')})`}
              </span>
            </button>
          </div>
        </div>

        {/* 4 Summary KPI Cards */}
        <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === 'proses_pending' ? 'all' : 'proses_pending'))
            }
            className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
              statusFilter === 'proses_pending'
                ? 'border-amber-400 dark:border-amber-600 bg-amber-50/90 dark:bg-amber-950/50 ring-2 ring-amber-400/30'
                : 'border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-900/60 hover:border-amber-300 dark:hover:border-amber-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Proses &amp; Pending
              </span>
              <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {stats.prosesPending.toLocaleString('id-ID')}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {stats.proses} proses · {stats.pending} menunggu
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'dijeda' ? 'all' : 'dijeda'))}
            className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
              statusFilter === 'dijeda'
                ? 'border-indigo-400 dark:border-indigo-600 bg-indigo-50/90 dark:bg-indigo-950/50 ring-2 ring-indigo-400/30'
                : 'border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-900/60 hover:border-indigo-300 dark:hover:border-indigo-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Dijeda
              </span>
              <PauseCircle className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {stats.dijeda.toLocaleString('id-ID')}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Ditahan sementara oleh admin
            </p>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter((prev) => (prev === 'gagal' ? 'all' : 'gagal'))}
            className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
              statusFilter === 'gagal'
                ? 'border-rose-400 dark:border-rose-600 bg-rose-50/90 dark:bg-rose-950/50 ring-2 ring-rose-400/30'
                : 'border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-900/60 hover:border-rose-300 dark:hover:border-rose-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Gagal Terkirim
              </span>
              <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {stats.gagal.toLocaleString('id-ID')}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Bisa dicoba ulang atau dihapus
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === 'dibatalkan' ? 'all' : 'dibatalkan'))
            }
            className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
              statusFilter === 'dibatalkan'
                ? 'border-slate-400 dark:border-slate-500 bg-slate-100/90 dark:bg-slate-800/80 ring-2 ring-slate-400/30'
                : 'border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Dihentikan
              </span>
              <StopCircle className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
            </div>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {stats.dibatalkan.toLocaleString('id-ID')}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {sentArchiveCount > 0
                ? `${sentArchiveCount.toLocaleString('id-ID')} terkirim diarsipkan`
                : 'Siap dibersihkan / hapus draf'}
            </p>
          </button>
        </div>

        {/* Quick Global Draft Controls */}
        {nonSentItems.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Kontrol Cepat Draf Broadcast:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {allPendingIds.length > 0 && (
                <button
                  type="button"
                  disabled={isRunningAction}
                  onClick={() =>
                    requestConfirm(
                      'pause',
                      allPendingIds,
                      `Jeda Semua Antrean Pending (${allPendingIds.length})?`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/90 dark:bg-indigo-950/50 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <PauseCircle className="h-3.5 w-3.5" />
                  <span>Jeda Semua Pending ({allPendingIds.length})</span>
                </button>
              )}

              {allPausedIds.length > 0 && (
                <button
                  type="button"
                  disabled={isRunningAction}
                  onClick={() =>
                    requestConfirm(
                      'resume',
                      allPausedIds,
                      `Lanjutkan Semua yang Dijeda (${allPausedIds.length})?`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  <span>Lanjutkan Semua Dijeda ({allPausedIds.length})</span>
                </button>
              )}

              {allActiveIds.length > 0 && (
                <button
                  type="button"
                  disabled={isRunningAction}
                  onClick={() =>
                    requestConfirm(
                      'stop',
                      allActiveIds,
                      `Hentikan Semua Antrean Aktif (${allActiveIds.length})?`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/50 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <StopCircle className="h-3.5 w-3.5" />
                  <span>Hentikan Semua Aktif ({allActiveIds.length})</span>
                </button>
              )}

              {allFailedOrStoppedIds.length > 0 && (
                <button
                  type="button"
                  disabled={isRunningAction}
                  onClick={() =>
                    requestConfirm(
                      'delete',
                      allFailedOrStoppedIds,
                      `Hapus Semua Draf Gagal & Dihentikan (${allFailedOrStoppedIds.length})?`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/50 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus Gagal &amp; Dihentikan ({allFailedOrStoppedIds.length})</span>
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Filter, Selection & List Section */}
      <section className="glass-surface rounded-2xl overflow-hidden">
        {/* Filter Controls */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama penerima, nomor WA, ID antrean, isi pesan, atau keterangan gagal..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-9 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Jenis Pesan Filter */}
            <div className="flex items-center gap-2 shrink-0">
              <select
                value={jenisFilter}
                onChange={(e) => setJenisFilter(e.target.value)}
                aria-label="Filter jenis pesan"
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
              >
                <option value="all">Semua Jenis Pesan</option>
                {jenisOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Status Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: `Semua (${stats.total})` },
                { key: 'proses_pending', label: `Proses & Pending (${stats.prosesPending})` },
                { key: 'dijeda', label: `Dijeda (${stats.dijeda})` },
                { key: 'gagal', label: `Gagal (${stats.gagal})` },
                { key: 'dibatalkan', label: `Dihentikan (${stats.dibatalkan})` },
              ] as { key: StatusFilterKey; label: string }[]
            ).map((opt) => {
              const active = statusFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setStatusFilter(opt.key)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold tabular-nums transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'border border-slate-200 dark:border-slate-700 bg-white/85 dark:bg-slate-800/85 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Selection & Batch Action Toolbar */}
          {filteredItems.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleSelectPage}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  {allPageSelected ? (
                    <CheckSquare className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Square className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span>
                    {allPageSelected
                      ? `Lepas Tampil (${pageItems.length})`
                      : `Pilih Tampil (${pageItems.length})`}
                  </span>
                </button>

                {filteredItems.length > pageItems.length && (
                  <button
                    type="button"
                    onClick={handleSelectAllFiltered}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
                  >
                    <span>Pilih Semua Filter ({filteredItems.length.toLocaleString('id-ID')})</span>
                  </button>
                )}

                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Lepas Pilihan ({selectedIds.size})</span>
                  </button>
                )}
              </div>

              {/* Targeted Batch Actions when items are selected */}
              {selectedIds.size > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedPausableIds.length > 0 && (
                    <button
                      type="button"
                      disabled={isRunningAction}
                      onClick={() => requestConfirm('pause', selectedPausableIds)}
                      className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <PauseCircle className="h-3.5 w-3.5" />
                      <span>Jeda ({selectedPausableIds.length})</span>
                    </button>
                  )}

                  {selectedResumableIds.length > 0 && (
                    <button
                      type="button"
                      disabled={isRunningAction}
                      onClick={() => requestConfirm('resume', selectedResumableIds)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Lanjutkan ({selectedResumableIds.length})</span>
                    </button>
                  )}

                  {selectedStoppableIds.length > 0 && (
                    <button
                      type="button"
                      disabled={isRunningAction}
                      onClick={() => requestConfirm('stop', selectedStoppableIds)}
                      className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <StopCircle className="h-3.5 w-3.5" />
                      <span>Hentikan ({selectedStoppableIds.length})</span>
                    </button>
                  )}

                  {selectedDeletableIds.length > 0 && (
                    <button
                      type="button"
                      disabled={isRunningAction}
                      onClick={() => requestConfirm('delete', selectedDeletableIds)}
                      className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus Draf ({selectedDeletableIds.length})</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* List Body */}
        {filteredItems.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <BellRing className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {nonSentItems.length === 0
                ? 'Tidak ada antrean proses, pending, atau gagal'
                : 'Tidak ada notifikasi yang cocok dengan filter'}
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {nonSentItems.length === 0
                ? 'Semua draf broadcast & notifikasi terjadwal dalam kondisi bersih. Jika Anda menjadwalkan broadcast baru, progres dan kendalanya akan langsung tampil di sini.'
                : 'Coba ubah kata kunci pencarian atau pilih filter status lainnya.'}
            </p>
            {nonSentItems.length === 0 && onGoToBroadcast && (
              <button
                type="button"
                onClick={onGoToBroadcast}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Buka Menu Broadcast</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {pageItems.map((item, idx) => {
              const rowNumber = startIndex + idx + 1;
              const isSelected = selectedIds.has(item.idAntrean);
              const isRowBusy = busyItemId === item.idAntrean;
              const target = formatTargetLabel(item);
              const canPause = item.status === 'Menunggu' || item.status === 'Diproses';
              const canResume =
                item.status === 'Dijeda' ||
                item.status === 'Gagal' ||
                item.status === 'Dibatalkan';
              const canStop =
                item.status === 'Menunggu' ||
                item.status === 'Diproses' ||
                item.status === 'Dijeda';
              const safeMedia = item.mediaUrl ? sanitizeExternalUrl(item.mediaUrl) : '';

              return (
                <div
                  key={item.idAntrean}
                  className={`p-4 sm:px-5 transition-colors ${
                    isSelected
                      ? 'bg-emerald-50/60 dark:bg-emerald-950/25'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/35'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {/* Row Index + Checkbox */}
                    <div className="flex items-center gap-2 pt-0.5 shrink-0">
                      <span className="inline-flex h-6 min-w-[26px] items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 px-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                        {rowNumber}
                      </span>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectItem(item.idAntrean)}
                        aria-label={`Pilih notifikasi ${item.namaDonatur || item.noWa}`}
                        className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                      />
                    </div>

                    {/* Main Details */}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {renderStatusBadge(item.status)}

                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white safe-wrap">
                          {item.namaDonatur || (target.isGroup ? 'Grup WhatsApp' : 'Penerima WA')}
                        </span>

                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                          {target.isGroup && <Users className="h-3 w-3 shrink-0" />}
                          {target.displayTarget}
                        </span>

                        <span className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                          {item.jenisPesan || 'Broadcast'}
                        </span>

                        {safeMedia && (
                          <a
                            href={safeMedia}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300 hover:underline"
                          >
                            <ImageIcon className="h-3 w-3 shrink-0" />
                            <span>Lampiran Flyer</span>
                          </a>
                        )}
                      </div>

                      {/* Metadata Timestamps */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          ID: <strong className="text-slate-700 dark:text-slate-300">{item.idAntrean}</strong>
                        </span>
                        {item.waktuBuat && (
                          <span>
                            Dibuat: <strong className="text-slate-700 dark:text-slate-300">{item.waktuBuat}</strong>
                          </span>
                        )}
                        {item.jadwalKirim && (
                          <span>
                            Jadwal Kirim:{' '}
                            <strong className="text-slate-700 dark:text-slate-300">{item.jadwalKirim}</strong>
                          </span>
                        )}
                      </div>

                      {/* Message Snippet */}
                      <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2 safe-wrap bg-slate-50/90 dark:bg-slate-900/60 rounded-xl px-3 py-2 border border-slate-200/70 dark:border-slate-800">
                        {item.isiPesan || '(Pesan kosong)'}
                      </p>

                      {/* Failure / Status Note */}
                      {item.keteranganHasil && (
                        <div
                          className={`flex items-start gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] safe-wrap ${
                            item.status === 'Gagal'
                              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-900/60'
                              : item.status === 'Dijeda'
                              ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-900/60'
                              : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>{item.keteranganHasil}</span>
                        </div>
                      )}

                      {/* Per-Item Action Row */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setPreviewItem(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Detail Pesan</span>
                        </button>

                        {canPause && (
                          <button
                            type="button"
                            disabled={isRunningAction}
                            onClick={() =>
                              void executeControlOperation('pause', [item.idAntrean], item.idAntrean)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            {isRowBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <PauseCircle className="h-3 w-3" />
                            )}
                            <span>Jeda</span>
                          </button>
                        )}

                        {canResume && (
                          <button
                            type="button"
                            disabled={isRunningAction}
                            onClick={() =>
                              void executeControlOperation('resume', [item.idAntrean], item.idAntrean)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            {isRowBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RotateCcw className="h-3 w-3" />
                            )}
                            <span>{item.status === 'Dijeda' ? 'Lanjutkan' : 'Coba Ulang'}</span>
                          </button>
                        )}

                        {canStop && (
                          <button
                            type="button"
                            disabled={isRunningAction}
                            onClick={() =>
                              requestConfirm(
                                'stop',
                                [item.idAntrean],
                                `Hentikan Notifikasi untuk ${item.namaDonatur || target.displayTarget}?`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            <StopCircle className="h-3 w-3" />
                            <span>Hentikan</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isRunningAction}
                          onClick={() =>
                            requestConfirm(
                              'delete',
                              [item.idAntrean],
                              `Hapus Draf untuk ${item.namaDonatur || target.displayTarget}?`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Hapus Draf</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Bar */}
        {filteredItems.length > 0 && (
          <PaginationBar
            currentPage={safePage}
            pageSize={pageSize}
            totalItems={filteredItems.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setCurrentPage(1);
            }}
            itemLabel="notifikasi"
          />
        )}
      </section>

      {/* Modal Konfirmasi Aksi (Jeda / Lanjutkan / Hentikan / Hapus Draf) */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-queue-action-title"
        >
          <div className="glass-surface w-full max-w-md rounded-2xl p-5 sm:p-6 shadow-2xl border border-slate-200/90 dark:border-slate-700 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
                    confirmAction.tone === 'rose'
                      ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                      : confirmAction.tone === 'amber'
                      ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                      : confirmAction.tone === 'indigo'
                      ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                      : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {confirmAction.operation === 'delete' ? (
                    <Trash2 className="h-5 w-5" />
                  ) : confirmAction.operation === 'stop' ? (
                    <StopCircle className="h-5 w-5" />
                  ) : confirmAction.operation === 'pause' ? (
                    <PauseCircle className="h-5 w-5" />
                  ) : (
                    <PlayCircle className="h-5 w-5" />
                  )}
                </span>
                <h2
                  id="confirm-queue-action-title"
                  className="text-base font-bold text-slate-900 dark:text-white safe-wrap"
                >
                  {confirmAction.title}
                </h2>
              </div>
              <button
                type="button"
                disabled={isRunningAction}
                onClick={() => setConfirmAction(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Tutup dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 safe-wrap leading-relaxed">
              {confirmAction.description}
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isRunningAction}
                onClick={() => setConfirmAction(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isRunningAction}
                onClick={() =>
                  void executeControlOperation(confirmAction.operation, confirmAction.ids)
                }
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-sm disabled:opacity-50 transition-colors cursor-pointer ${
                  confirmAction.tone === 'rose'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : confirmAction.tone === 'amber'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : confirmAction.tone === 'indigo'
                    ? 'bg-indigo-600 hover:bg-indigo-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {isRunningAction && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{confirmAction.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Isi Pesan */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-notif-title"
        >
          <div className="glass-surface w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl shadow-2xl border border-slate-200/90 dark:border-slate-700 overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <div className="min-w-0">
                <h2
                  id="preview-notif-title"
                  className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate"
                >
                  Detail Draf Notifikasi · {previewItem.idAntrean}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {previewItem.namaDonatur || 'Penerima WA'} ·{' '}
                  {formatTargetLabel(previewItem).displayTarget}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Tutup pratinjau"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {renderStatusBadge(previewItem.status)}
                <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  {previewItem.jenisPesan || 'Broadcast'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs tabular-nums">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200/70 dark:border-slate-800">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Waktu Dibuat
                  </span>
                  <span className="mt-0.5 block font-semibold text-slate-800 dark:text-slate-200">
                    {previewItem.waktuBuat || '-'}
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3 border border-slate-200/70 dark:border-slate-800">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Jadwal Kirim
                  </span>
                  <span className="mt-0.5 block font-semibold text-slate-800 dark:text-slate-200">
                    {previewItem.jadwalKirim || '-'}
                  </span>
                </div>
              </div>

              {previewItem.keteranganHasil && (
                <div className="rounded-xl border border-amber-200/80 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-200 safe-wrap">
                  <span className="block text-[10px] font-bold uppercase tracking-wide mb-0.5">
                    Keterangan / Log Terakhir
                  </span>
                  {previewItem.keteranganHasil}
                </div>
              )}

              <div>
                <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Isi Pesan
                </span>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                  {previewItem.isiPesan || '(Pesan kosong)'}
                </div>
              </div>

              {safePreviewMediaUrl && (
                <div>
                  <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                    Lampiran Media / Flyer
                  </span>
                  <a
                    href={safePreviewMediaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 px-3 py-2 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline break-all"
                  >
                    <ImageIcon className="h-4 w-4 shrink-0" />
                    <span>Buka Lampiran Media</span>
                  </a>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60">
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="rounded-xl bg-slate-900 dark:bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-500 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
