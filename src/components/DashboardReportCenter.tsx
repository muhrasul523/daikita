import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_AUTO_REPORT_CONFIG, DEFAULT_REPORT_TEMPLATES } from '../config';
import {
  AutoReportScheduleConfig,
  LembagaConfig,
  ReportSendMode,
  ReportTargetOption,
  ReportTemplatesMap,
  ReportTypeKey,
  SaveReportSettingsPayload,
  SendAdminGroupReportPayload,
  ToastMessage,
} from '../types';
import {
  DashboardReportBundle,
  downloadPngDataUrl,
  renderDashboardGraphicPng,
} from '../utils/dashboardGraphic';
import { getTodayIsoDate, normalizeWA } from '../utils/formatters';
import {
  DAY_OF_WEEK_OPTIONS,
  REPORT_PLACEHOLDERS,
  REPORT_TYPE_LIST,
  REPORT_TYPE_MAP,
  ReportTemplateContext,
  renderReportTemplate,
  resolveReportTemplates,
} from '../utils/reportTemplates';

type CenterTab = 'send' | 'auto' | 'templates';

interface DashboardReportCenterProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: CenterTab;
  initialReportType?: ReportTypeKey;
  config: LembagaConfig;
  reportBuilders: Record<ReportTypeKey, () => DashboardReportBundle>;
  templateContext: ReportTemplateContext;
  onSendAdminGroupReport: (
    payload: SendAdminGroupReportPayload
  ) => Promise<{ ok: boolean; message: string; imageUrl?: string; scheduled?: boolean }>;
  onSaveReportSettings: (payload: SaveReportSettingsPayload) => Promise<boolean>;
  onRunAutoReportNow: (
    overrideConfig?: Partial<AutoReportScheduleConfig>
  ) => Promise<{ ok: boolean; message: string }>;
  onNotify?: (type: ToastMessage['type'], title: string, description?: string) => void;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatDestinationInput(raw: string): {
  valid: boolean;
  destination: string;
  kind: 'group' | 'individual';
  error?: string;
} {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { valid: false, destination: '', kind: 'group', error: 'Tujuan WA belum diisi.' };
  }
  if (trimmed.includes('@g.us')) {
    if (!/^[0-9A-Za-z_-]{6,64}@g\.us$/.test(trimmed)) {
      return {
        valid: false,
        destination: '',
        kind: 'group',
        error: 'Format ID Grup WA tidak valid (contoh: 120363xxxxxx@g.us).',
      };
    }
    return { valid: true, destination: trimmed, kind: 'group' };
  }
  const normalized = normalizeWA(trimmed);
  if (!normalized || normalized.length < 10) {
    return {
      valid: false,
      destination: '',
      kind: 'individual',
      error: 'Format nomor WA tidak valid. Gunakan nomor 08.../628... atau ID Grup ...@g.us.',
    };
  }
  return { valid: true, destination: normalized, kind: 'individual' };
}

export const DashboardReportCenter: React.FC<DashboardReportCenterProps> = ({
  isOpen,
  onClose,
  initialTab = 'send',
  initialReportType = 'ringkasan_utama',
  config,
  reportBuilders,
  templateContext,
  onSendAdminGroupReport,
  onSaveReportSettings,
  onRunAutoReportNow,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<CenterTab>(initialTab);

  // ==================== TAB 1: KIRIM / JADWALKAN REKAP ====================
  const [selectedType, setSelectedType] = useState<ReportTypeKey>(initialReportType);
  const [sendMode, setSendMode] = useState<ReportSendMode>('image_caption');
  const [deliveryTiming, setDeliveryTiming] = useState<'now' | 'scheduled'>('now');
  const [scheduleDate, setScheduleDate] = useState<string>(getTodayIsoDate());
  const [scheduleTime, setScheduleTime] = useState<string>('21:00');
  const [targetSelect, setTargetSelect] = useState<string>('__default_admin__');
  const [customTargetDest, setCustomTargetDest] = useState<string>('');
  const [customTargetLabel, setCustomTargetLabel] = useState<string>('');
  const [draftMessage, setDraftMessage] = useState<string>('');
  const [isSending, setIsSending] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  // ==================== TAB 2: NOTIFIKASI OTOMATIS ====================
  const [autoDraft, setAutoDraft] = useState<AutoReportScheduleConfig>(
    config.autoReportConfig || DEFAULT_AUTO_REPORT_CONFIG
  );
  const [targetsDraft, setTargetsDraft] = useState<ReportTargetOption[]>(
    config.reportTargets || []
  );
  const [newTargetLabel, setNewTargetLabel] = useState('');
  const [newTargetDest, setNewTargetDest] = useState('');
  const [isSavingAuto, setIsSavingAuto] = useState(false);
  const [isTestingAuto, setIsTestingAuto] = useState(false);
  const [showGuide, setShowGuide] = useState(true);

  // ==================== TAB 3: TEMPLATE PESAN REKAP ====================
  const [templatesDraft, setTemplatesDraft] = useState<ReportTemplatesMap>(
    resolveReportTemplates(config.reportTemplates)
  );
  const [editingTemplateType, setEditingTemplateType] = useState<ReportTypeKey>('ringkasan_utama');
  const [isSavingTemplates, setIsSavingTemplates] = useState(false);
  const templateTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Sync state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setSelectedType(initialReportType);
    setAutoDraft(config.autoReportConfig || DEFAULT_AUTO_REPORT_CONFIG);
    setTargetsDraft(config.reportTargets || []);
    setTemplatesDraft(resolveReportTemplates(config.reportTemplates));
  }, [isOpen, initialTab, initialReportType, config]);

  // Rebuild preview message when selected report type or saved templates change
  const activeBundle = useMemo(() => {
    const builder = reportBuilders[selectedType];
    return builder ? builder() : reportBuilders.ringkasan_utama();
  }, [reportBuilders, selectedType]);

  useEffect(() => {
    if (!isOpen) return;
    setDraftMessage(activeBundle.messageText || '');
  }, [isOpen, activeBundle.messageText, selectedType]);

  const savedTargetOptions = useMemo(() => {
    const list: ReportTargetOption[] = [];
    if (config.adminWaGroupId) {
      list.push({
        id: '__default_admin__',
        label: `${config.adminWaGroupName || 'Grup WA Admin Utama'} (Bawaan)`,
        destination: config.adminWaGroupId,
        kind: 'group',
      });
    } else {
      list.push({
        id: '__default_admin__',
        label: `${config.adminWaGroupName || 'Grup WA Admin Utama'} (Grup Default Server)`,
        destination: '',
        kind: 'group',
      });
    }
    (targetsDraft || []).forEach((t) => {
      if (!list.some((x) => x.destination && x.destination === t.destination)) {
        list.push(t);
      }
    });
    return list;
  }, [config.adminWaGroupId, config.adminWaGroupName, targetsDraft]);

  const resolvedManualTarget = useMemo(() => {
    if (targetSelect === '__custom__') {
      const check = formatDestinationInput(customTargetDest);
      return {
        valid: check.valid,
        destination: check.destination,
        label: customTargetLabel.trim() || check.destination || 'Tujuan Khusus',
        error: check.error,
      };
    }
    const found = savedTargetOptions.find((t) => t.id === targetSelect);
    if (!found || targetSelect === '__default_admin__') {
      return {
        valid: true, // Server will validate against config.adminWaGroupId
        destination: found?.destination || '',
        label: config.adminWaGroupName || 'Grup WA Admin Utama',
      };
    }
    return {
      valid: Boolean(found.destination),
      destination: found.destination,
      label: found.label,
    };
  }, [targetSelect, customTargetDest, customTargetLabel, savedTargetOptions, config.adminWaGroupName]);

  const templateLivePreview = useMemo(() => {
    return renderReportTemplate(templatesDraft[editingTemplateType], editingTemplateType, {
      ...templateContext,
      judul: REPORT_TYPE_MAP[editingTemplateType].defaultTitle,
    });
  }, [templatesDraft, editingTemplateType, templateContext]);

  if (!isOpen) return null;

  const handleDownloadGraphic = () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const bundle = reportBuilders[selectedType]();
      if (!bundle.graphicSpec) {
        onNotify?.('info', 'Grafik tidak tersedia', 'Jenis rekap ini tidak memiliki data grafik.');
        return;
      }
      const dataUrl = renderDashboardGraphicPng(bundle.graphicSpec);
      const safeName =
        (bundle.fileName || bundle.title || 'grafik_rekap')
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '') || 'grafik_rekap';
      downloadPngDataUrl(dataUrl, `${safeName}.png`);
      onNotify?.('success', 'Grafik diunduh', `File ${safeName}.png berhasil disimpan.`);
    } catch (err) {
      onNotify?.(
        'error',
        'Gagal mengunduh grafik',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat membuat gambar grafik.'
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSendManualOrScheduled = async () => {
    if (isSending) return;
    const text = draftMessage.trim();
    if (!text) {
      onNotify?.('error', 'Pesan kosong', 'Isi pesan rekap tidak boleh kosong.');
      return;
    }

    if (targetSelect === '__custom__' && !resolvedManualTarget.valid) {
      onNotify?.(
        'error',
        'Tujuan WA tidak valid',
        resolvedManualTarget.error || 'Periksa kembali ID Grup WA atau nomor WA tujuan.'
      );
      return;
    }

    let scheduleAt = '';
    if (deliveryTiming === 'scheduled') {
      if (!scheduleDate || !scheduleTime) {
        onNotify?.('error', 'Jadwal belum lengkap', 'Pilih tanggal dan jam pengiriman.');
        return;
      }
      scheduleAt = `${scheduleDate} ${scheduleTime}:00`;
    }

    setIsSending(true);
    try {
      let imageBase64: string | undefined;
      let imageMimeType: string | undefined;
      let fileName: string | undefined;

      if (sendMode === 'image_caption' && activeBundle.graphicSpec) {
        const dataUrl = renderDashboardGraphicPng(activeBundle.graphicSpec);
        imageBase64 = dataUrl.split(',')[1] || '';
        imageMimeType = 'image/png';
        fileName = `${activeBundle.fileName || selectedType}.png`;
      }

      await onSendAdminGroupReport({
        title: activeBundle.title,
        messageText: text,
        reportType: selectedType,
        filterContext: activeBundle.graphicSpec?.filterBadge || activeBundle.title,
        targetDestination: resolvedManualTarget.destination || undefined,
        targetLabel: resolvedManualTarget.label,
        scheduleAt: scheduleAt || undefined,
        imageBase64,
        imageMimeType,
        fileName,
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleAddTargetOption = () => {
    const check = formatDestinationInput(newTargetDest);
    if (!check.valid) {
      onNotify?.('error', 'Tujuan tidak valid', check.error || 'Periksa ID Grup / nomor WA.');
      return;
    }
    const label = newTargetLabel.trim() || (check.kind === 'group' ? 'Grup WA Baru' : check.destination);
    if (targetsDraft.some((t) => t.destination.toLowerCase() === check.destination.toLowerCase())) {
      onNotify?.('info', 'Tujuan sudah ada', 'ID Grup / nomor WA ini sudah tersimpan di daftar.');
      return;
    }
    const nextItem: ReportTargetOption = {
      id: `tgt-${Date.now()}`,
      label,
      destination: check.destination,
      kind: check.kind,
    };
    setTargetsDraft((prev) => [...prev, nextItem]);
    setAutoDraft((prev) => ({
      ...prev,
      targetDestination: nextItem.destination,
      targetLabel: nextItem.label,
    }));
    setNewTargetLabel('');
    setNewTargetDest('');
  };

  const handleRemoveTargetOption = (id: string) => {
    const removed = targetsDraft.find((t) => t.id === id);
    setTargetsDraft((prev) => prev.filter((t) => t.id !== id));
    if (removed && autoDraft.targetDestination === removed.destination) {
      setAutoDraft((prev) => ({
        ...prev,
        targetDestination: '',
        targetLabel: config.adminWaGroupName || 'Grup WA Admin Utama',
      }));
    }
  };

  const handleToggleDay = (dayVal: string) => {
    setAutoDraft((prev) => {
      if (dayVal === 'everyday') {
        return { ...prev, days: ['everyday'] };
      }
      const current = prev.days.includes('everyday')
        ? []
        : prev.days.filter((d) => d !== 'everyday');
      const exists = current.includes(dayVal);
      const next = exists ? current.filter((d) => d !== dayVal) : [...current, dayVal];
      return { ...prev, days: next.length === 0 ? ['everyday'] : next };
    });
  };

  const handleSaveAutoSchedule = async () => {
    if (isSavingAuto) return;
    if (autoDraft.targetDestination) {
      const check = formatDestinationInput(autoDraft.targetDestination);
      if (!check.valid) {
        onNotify?.('error', 'Tujuan otomatis tidak valid', check.error);
        return;
      }
    }
    setIsSavingAuto(true);
    try {
      await onSaveReportSettings({
        autoReportConfig: autoDraft,
        reportTargets: targetsDraft,
      });
    } finally {
      setIsSavingAuto(false);
    }
  };

  const handleTestAutoNow = async () => {
    if (isTestingAuto) return;
    setIsTestingAuto(true);
    try {
      await onRunAutoReportNow(autoDraft);
    } finally {
      setIsTestingAuto(false);
    }
  };

  const handleInsertPlaceholder = (token: string) => {
    const textarea = templateTextareaRef.current;
    const currentText = templatesDraft[editingTemplateType] || '';
    if (!textarea) {
      setTemplatesDraft((prev) => ({
        ...prev,
        [editingTemplateType]: `${currentText}${token}`,
      }));
      return;
    }
    const start = textarea.selectionStart ?? currentText.length;
    const end = textarea.selectionEnd ?? currentText.length;
    const nextText = `${currentText.slice(0, start)}${token}${currentText.slice(end)}`;
    setTemplatesDraft((prev) => ({
      ...prev,
      [editingTemplateType]: nextText,
    }));
    window.setTimeout(() => {
      textarea.focus();
      const cursorPos = start + token.length;
      textarea.setSelectionRange(cursorPos, cursorPos);
    }, 0);
  };

  const handleSaveTemplates = async () => {
    if (isSavingTemplates) return;
    setIsSavingTemplates(true);
    try {
      await onSaveReportSettings({
        reportTemplates: templatesDraft,
      });
    } finally {
      setIsSavingTemplates(false);
    }
  };

  const autoTimeValue = `${pad2(autoDraft.hour)}:${pad2(autoDraft.minute)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-center-title"
    >
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-emerald-50/90 via-white to-sky-50/70 dark:from-emerald-950/50 dark:via-slate-900 dark:to-sky-950/40 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <h2
                id="report-center-title"
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate"
              >
                Pusat Kirim & Jadwal Rekap WhatsApp
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 safe-wrap">
              Kirim rekap penting dalam 1 pesan (foto grafik + caption langsung), atur jadwal otomatis
              harian, dan sesuaikan template pesan dengan placeholder.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0 cursor-pointer"
            aria-label="Tutup Pusat Rekap"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-5 sm:px-6 pt-3 pb-2.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 overflow-x-auto shrink-0">
          {(
            [
              { key: 'send', label: 'Kirim / Jadwalkan', icon: Send },
              {
                key: 'auto',
                label: `Otomatis (${pad2(autoDraft.hour)}:${pad2(autoDraft.minute)})`,
                icon: CalendarClock,
                badge: autoDraft.enabled ? 'Aktif' : '',
              },
              { key: 'templates', label: 'Atur Template ({})', icon: FileText },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
                {'badge' in tab && tab.badge && (
                  <span
                    className={`ml-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* ==================== TAB 1: KIRIM / JADWALKAN REKAP ==================== */}
          {activeTab === 'send' && (
            <div className="space-y-5">
              {/* 1. Pilih Jenis Rekap (5 Inti) */}
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                  1. Pilih Jenis Rekap Penting
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {REPORT_TYPE_LIST.map((item) => {
                    const active = selectedType === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setSelectedType(item.key)}
                        className={`text-left rounded-2xl p-3 border transition-all cursor-pointer ${
                          active
                            ? 'border-emerald-500 bg-emerald-50/90 dark:bg-emerald-950/50 ring-1 ring-emerald-500/30'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-emerald-300 dark:hover:border-emerald-700'
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {item.shortLabel}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {item.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Format Kirim, Tujuan, & Waktu */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Format Kirim */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/40 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      2. Format Pengiriman (1 Pesan)
                    </span>
                    {activeBundle.graphicSpec && (
                      <button
                        type="button"
                        onClick={handleDownloadGraphic}
                        disabled={isDownloading}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        {isDownloading ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Download className="h-3 w-3" />
                        )}
                        <span>Download Grafik</span>
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSendMode('image_caption')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold border transition-all cursor-pointer ${
                        sendMode === 'image_caption'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>Grafik + Caption</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSendMode('text')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold border transition-all cursor-pointer ${
                        sendMode === 'text'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      <span>Teks Saja</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Mode <strong>Grafik + Caption</strong> mengirim <strong>1 kali saja</strong>{' '}
                    (gambar grafik beserta caption lengkap, tidak dipisah menjadi 2 chat).
                  </p>
                </div>

                {/* Waktu Kirim */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/40 p-4 space-y-3">
                  <span className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    3. Waktu Pengiriman
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryTiming('now')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold border transition-all cursor-pointer ${
                        deliveryTiming === 'now'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Send className="h-3.5 w-3.5 shrink-0" />
                      <span>Kirim Sekarang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryTiming('scheduled')}
                      className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold border transition-all cursor-pointer ${
                        deliveryTiming === 'scheduled'
                          ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>Jadwalkan Kirim</span>
                    </button>
                  </div>
                  {deliveryTiming === 'scheduled' ? (
                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <input
                        type="date"
                        value={scheduleDate}
                        onChange={(e) => setScheduleDate(e.target.value)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 tabular-nums"
                      />
                      <input
                        type="time"
                        value={scheduleTime}
                        onChange={(e) => setScheduleTime(e.target.value)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 tabular-nums"
                      />
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Dikirim langsung ke WhatsApp tujuan dan dicatat ke arsip laporan dashboard.
                    </p>
                  )}
                </div>
              </div>

              {/* 4. Pilih Tujuan Pengiriman */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/40 p-4 space-y-3">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  4. Tujuan Pengiriman (Grup WA atau Nomor WA)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={targetSelect}
                    onChange={(e) => setTargetSelect(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                  >
                    {savedTargetOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                        {opt.destination ? ` (${opt.destination})` : ''}
                      </option>
                    ))}
                    <option value="__custom__">+ Input ID Grup WA / Nomor WA Lainnya...</option>
                  </select>

                  {targetSelect === '__custom__' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={customTargetDest}
                        onChange={(e) => setCustomTargetDest(e.target.value)}
                        placeholder="120363xxxx@g.us atau 628xxx"
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                      />
                      <input
                        type="text"
                        value={customTargetLabel}
                        onChange={(e) => setCustomTargetLabel(e.target.value)}
                        placeholder="Nama Grup / Pimpinan (opsional)"
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* 5. Pratinjau & Edit Pesan */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    5. Pratinjau Isi Pesan / Caption ({draftMessage.length} karakter)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDraftMessage(activeBundle.messageText)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Muat Ulang dari Template</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTemplateType(selectedType);
                        setActiveTab('templates');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <span>Ubah Template Permanen</span>
                    </button>
                  </div>
                </div>
                <textarea
                  rows={10}
                  value={draftMessage}
                  onChange={(e) => setDraftMessage(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/60 p-3.5 text-xs sm:text-[13px] font-mono leading-relaxed text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {/* Action Footer Tab 1 */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => void handleSendManualOrScheduled()}
                  disabled={isSending}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {isSending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : deliveryTiming === 'scheduled' ? (
                    <CalendarClock className="h-4 w-4" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>
                    {isSending
                      ? deliveryTiming === 'scheduled'
                        ? 'Menjadwalkan...'
                        : 'Mengirim...'
                      : deliveryTiming === 'scheduled'
                      ? `Jadwalkan (${sendMode === 'image_caption' ? 'Grafik + Caption' : 'Teks'})`
                      : `Kirim Sekarang (${sendMode === 'image_caption' ? 'Grafik + Caption' : 'Teks'})`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* ==================== TAB 2: NOTIFIKASI OTOMATIS (DEFAULT 21:00) ==================== */}
          {activeTab === 'auto' && (
            <div className="space-y-5">
              {/* Toggle Utama */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/35 p-4">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                    Notifikasi Rekap Otomatis Harian
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-800/90 dark:text-emerald-300/90">
                    Server Apps Script otomatis menghitung data terbaru dan mengirim 1 pesan rekap
                    sesuai jadwal tanpa perlu membuka web.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2.5 shrink-0 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoDraft.enabled}
                    onChange={(e) =>
                      setAutoDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    className="h-5 w-5 rounded accent-emerald-600 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-emerald-950 dark:text-emerald-100">
                    {autoDraft.enabled ? 'Aktif' : 'Nonaktif'}
                  </span>
                </label>
              </div>

              {/* Pengaturan Waktu, Hari, Jenis, & Format */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                      Jam Pengiriman Otomatis (WIB / Asia Jakarta)
                    </label>
                    <input
                      type="time"
                      value={autoTimeValue}
                      onChange={(e) => {
                        const [hStr, mStr] = (e.target.value || '21:00').split(':');
                        setAutoDraft((prev) => ({
                          ...prev,
                          hour: Math.min(23, Math.max(0, Number(hStr) || 0)),
                          minute: Math.min(59, Math.max(0, Number(mStr) || 0)),
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums"
                    />
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Default: <strong>21:00 WIB</strong>. Dipicu otomatis oleh trigger 5 menit
                      Apps Script (1 kali per hari).
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                      Hari Aktif
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleDay('everyday')}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer ${
                          autoDraft.days.includes('everyday')
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        Setiap Hari
                      </button>
                      {DAY_OF_WEEK_OPTIONS.map((d) => {
                        const active =
                          !autoDraft.days.includes('everyday') && autoDraft.days.includes(d.value);
                        return (
                          <button
                            key={d.value}
                            type="button"
                            onClick={() => handleToggleDay(d.value)}
                            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {d.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                      Jenis Rekap yang Dikirim Otomatis
                    </label>
                    <select
                      value={autoDraft.reportType}
                      onChange={(e) =>
                        setAutoDraft((prev) => ({
                          ...prev,
                          reportType: e.target.value as ReportTypeKey,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                    >
                      {REPORT_TYPE_LIST.map((item) => (
                        <option key={item.key} value={item.key}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Menggunakan template pesan yang Anda atur pada tab{' '}
                      <strong>Atur Template</strong>.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                      Format Pesan Otomatis
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setAutoDraft((prev) => ({ ...prev, sendMode: 'image_caption' }))
                        }
                        className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border cursor-pointer ${
                          autoDraft.sendMode === 'image_caption'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>Grafik + Caption</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAutoDraft((prev) => ({ ...prev, sendMode: 'text' }))}
                        className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border cursor-pointer ${
                          autoDraft.sendMode === 'text'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Teks Saja</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Tujuan Pengiriman Otomatis + Daftar Tujuan Tersimpan */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3.5">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Tujuan Pengiriman Rekap Otomatis (ID Grup WA / Nomor WA)
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Pilih Tujuan Aktif untuk Jadwal Otomatis
                    </label>
                    <select
                      value={autoDraft.targetDestination || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        const found = targetsDraft.find((t) => t.destination === val);
                        setAutoDraft((prev) => ({
                          ...prev,
                          targetDestination: val,
                          targetLabel:
                            found?.label || config.adminWaGroupName || 'Grup WA Admin Utama',
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
                    >
                      <option value="">
                        Gunakan Grup WA Admin Utama ({config.adminWaGroupName || 'Default'})
                      </option>
                      {targetsDraft.map((t) => (
                        <option key={t.id} value={t.destination}>
                          {t.label} ({t.destination})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Atau Ketik Langsung ID Grup / No WA Tujuan
                    </label>
                    <input
                      type="text"
                      value={autoDraft.targetDestination}
                      onChange={(e) =>
                        setAutoDraft((prev) => ({ ...prev, targetDestination: e.target.value }))
                      }
                      placeholder="Kosongkan = Grup Admin Utama, atau 120363xxxx@g.us"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                {/* Tambah Daftar Grup / Tujuan Tersimpan */}
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-2">
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Daftar Grup / Nomor Tujuan Tersimpan (bisa dipakai untuk Kirim Manual maupun Otomatis):
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newTargetLabel}
                      onChange={(e) => setNewTargetLabel(e.target.value)}
                      placeholder="Label (mis. Grup Pimpinan / Grup Pengurus)"
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={newTargetDest}
                      onChange={(e) => setNewTargetDest(e.target.value)}
                      placeholder="ID Grup (120363...@g.us) atau No WA (628...)"
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={handleAddTargetOption}
                      className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-800 dark:bg-slate-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-900 dark:hover:bg-slate-600 cursor-pointer shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Tambah</span>
                    </button>
                  </div>

                  {targetsDraft.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {targetsDraft.map((t) => (
                        <div
                          key={t.id}
                          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 text-xs"
                        >
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {t.label}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {t.destination}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveTargetOption(t.id)}
                            className="text-rose-500 hover:text-rose-700 cursor-pointer"
                            title="Hapus tujuan"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Status Eksekusi Terakhir */}
              {(autoDraft.lastRunAt || autoDraft.lastRunStatus) && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 px-4 py-3 text-xs">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 dark:text-slate-200">
                      Eksekusi Terakhir: {autoDraft.lastRunAt || '-'}
                    </p>
                    {autoDraft.lastRunStatus && (
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5 safe-wrap">
                        {autoDraft.lastRunStatus}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Petunjuk Penggunaan & Setup Trigger */}
              <div className="rounded-2xl border border-sky-200/80 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/30 p-4 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowGuide((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-sky-950 dark:text-sky-100">
                    <BookOpen className="h-4 w-4 text-sky-700 dark:text-sky-400" />
                    <span>Petunjuk Aktivasi Notifikasi Otomatis Jam 21:00</span>
                  </span>
                  <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                    {showGuide ? 'Sembunyikan' : 'Tampilkan'}
                  </span>
                </button>
                {showGuide && (
                  <ol className="list-decimal pl-5 space-y-1.5 text-xs text-sky-900/90 dark:text-sky-200/90 leading-relaxed pt-1">
                    <li>
                      Pastikan kode backend <strong>Code.gs</strong> terbaru sudah ditempel di
                      Google Apps Script lalu jalankan fungsi <strong>setupDatabase</strong> sekali
                      (tombol <em>Run</em> di toolbar Apps Script) agar trigger otomatis 5 menit
                      terpasang.
                    </li>
                    <li>
                      Masukkan <strong>ID Grup WA</strong> tujuan (format{' '}
                      <code className="rounded bg-white/80 dark:bg-slate-800 px-1 py-0.5 font-mono text-[11px]">
                        120363xxxxxxx@g.us
                      </code>
                      ) atau pilih Grup Admin Utama, lalu atur jam (default <strong>21:00 WIB</strong>
                      ), jenis rekap, dan format (<strong>Grafik + Caption</strong> atau{' '}
                      <strong>Teks Saja</strong>).
                    </li>
                    <li>
                      Sesuaikan format narasi pada tab <strong>Atur Template</strong> menggunakan
                      placeholder <code className="font-mono">{'{...}'}</code> bila diinginkan.
                    </li>
                    <li>
                      Aktifkan centang <strong>Aktif</strong> di atas, klik{' '}
                      <strong>Simpan Pengaturan Otomatis</strong>, lalu klik{' '}
                      <strong>Tes Kirim Sekarang</strong> untuk memastikan 1 pesan (foto grafik +
                      caption) langsung masuk ke grup tujuan.
                    </li>
                    <li>
                      Server akan mengirim otomatis maksimal <strong>1 kali sehari</strong> pada jam
                      yang dipilih tanpa perlu membuka aplikasi web.
                    </li>
                  </ol>
                )}
              </div>

              {/* Action Footer Tab 2 */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => void handleTestAutoNow()}
                  disabled={isTestingAuto || isSavingAuto}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-60 cursor-pointer"
                >
                  {isTestingAuto ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  <span>{isTestingAuto ? 'Menguji Kirim...' : 'Tes Kirim Otomatis Sekarang'}</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveAutoSchedule()}
                    disabled={isSavingAuto}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                  >
                    {isSavingAuto ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>{isSavingAuto ? 'Menyimpan...' : 'Simpan Pengaturan Otomatis'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ==================== TAB 3: ATUR TEMPLATE PESAN REKAP ==================== */}
          {activeTab === 'templates' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {REPORT_TYPE_LIST.map((item) => {
                    const active = editingTemplateType === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setEditingTemplateType(item.key)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        {item.shortLabel}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setTemplatesDraft((prev) => ({
                      ...prev,
                      [editingTemplateType]: DEFAULT_REPORT_TEMPLATES[editingTemplateType],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset Default</span>
                </button>
              </div>

              {/* Placeholder Chips */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2">
                <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Klik placeholder untuk menyisipkan otomatis ke template:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {REPORT_PLACEHOLDERS.map((ph) => (
                    <button
                      key={ph.token}
                      type="button"
                      onClick={() => handleInsertPlaceholder(ph.token)}
                      title={ph.label}
                      className="rounded-lg border border-emerald-200/80 dark:border-emerald-800/70 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-mono font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition-colors cursor-pointer"
                    >
                      {ph.token}
                    </button>
                  ))}
                </div>
              </div>

              {/* Editor + Live Preview Side-by-Side */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    Template: {REPORT_TYPE_MAP[editingTemplateType].label}
                  </label>
                  <textarea
                    ref={templateTextareaRef}
                    rows={12}
                    value={templatesDraft[editingTemplateType] || ''}
                    onChange={(e) =>
                      setTemplatesDraft((prev) => ({
                        ...prev,
                        [editingTemplateType]: e.target.value,
                      }))
                    }
                    className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 p-3.5 text-xs font-mono leading-relaxed text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    Pratinjau Hasil (Data Saat Ini · {templateLivePreview.length} karakter)
                  </label>
                  <div className="h-[268px] overflow-y-auto rounded-2xl border border-emerald-200/70 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-slate-950/50 p-3.5 text-xs whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-100">
                    {templateLivePreview}
                  </div>
                </div>
              </div>

              {/* Action Footer Tab 3 */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveTemplates()}
                  disabled={isSavingTemplates}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {isSavingTemplates ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>{isSavingTemplates ? 'Menyimpan...' : 'Simpan Semua Template Rekap'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
