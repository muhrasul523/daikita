import React, { useState } from 'react';
import { Check, Download, Image as ImageIcon, Loader2, Send } from 'lucide-react';
import { SendAdminGroupReportPayload, ToastMessage } from '../types';
import {
  DashboardReportBundle,
  downloadPngDataUrl,
  renderDashboardGraphicPng,
  sanitizeReportFileName,
} from '../utils/dashboardGraphic';

interface DashboardReportActionsProps {
  buildReport: () => DashboardReportBundle;
  onSendAdminGroupReport: (
    payload: SendAdminGroupReportPayload
  ) => Promise<{ ok: boolean; message: string; imageUrl?: string }>;
  onNotify?: (type: ToastMessage['type'], title: string, description?: string) => void;
  variant?: 'full' | 'compact';
  className?: string;
}

type ActionKind = 'chat' | 'chat_graphic' | 'download';

export const DashboardReportActions: React.FC<DashboardReportActionsProps> = ({
  buildReport,
  onSendAdminGroupReport,
  onNotify,
  variant = 'full',
  className = '',
}) => {
  const [busyAction, setBusyAction] = useState<ActionKind | null>(null);
  const [doneAction, setDoneAction] = useState<ActionKind | null>(null);

  const markDone = (kind: ActionKind) => {
    setDoneAction(kind);
    window.setTimeout(() => {
      setDoneAction((prev) => (prev === kind ? null : prev));
    }, 2200);
  };

  const handleSendChatOnly = async () => {
    if (busyAction) return;
    setBusyAction('chat');
    try {
      const report = buildReport();
      const filterContext = [report.graphicSpec.filterBadge, report.graphicSpec.subtitle]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 180);
      const res = await onSendAdminGroupReport({
        title: report.title,
        messageText: report.messageText,
        filterContext,
      });
      if (res.ok) {
        markDone('chat');
      }
    } catch (err) {
      onNotify?.(
        'error',
        'Gagal menyiapkan notifikasi',
        err instanceof Error ? err.message : 'Terjadi kendala saat menyiapkan data.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendChatWithGraphic = async () => {
    if (busyAction) return;
    setBusyAction('chat_graphic');
    try {
      const report = buildReport();
      const filterContext = [report.graphicSpec.filterBadge, report.graphicSpec.subtitle]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 180);
      const dataUrl = renderDashboardGraphicPng(report.graphicSpec);
      const res = await onSendAdminGroupReport({
        title: report.title,
        messageText: report.messageText,
        filterContext,
        imageBase64: dataUrl,
        imageMimeType: 'image/png',
        fileName: sanitizeReportFileName(report.fileName),
      });
      if (res.ok) {
        markDone('chat_graphic');
      }
    } catch (err) {
      onNotify?.(
        'error',
        'Gagal membuat / mengirim grafik',
        err instanceof Error ? err.message : 'Terjadi kendala saat memproses gambar grafik.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadGraphic = async () => {
    if (busyAction) return;
    setBusyAction('download');
    try {
      const report = buildReport();
      const dataUrl = renderDashboardGraphicPng(report.graphicSpec);
      const cleanName = sanitizeReportFileName(report.fileName);
      downloadPngDataUrl(dataUrl, cleanName);
      markDone('download');
      onNotify?.('success', 'Grafik berhasil diunduh', cleanName);
    } catch (err) {
      onNotify?.(
        'error',
        'Gagal mengunduh grafik',
        err instanceof Error ? err.message : 'Terjadi kendala saat membuat file gambar.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const isCompact = variant === 'compact';

  if (isCompact) {
    return (
      <div
        className={`flex flex-wrap items-center gap-1 ${className}`}
        role="group"
        aria-label="Aksi notifikasi Grup Admin & unduh grafik"
      >
        <button
          type="button"
          onClick={() => void handleSendChatOnly()}
          disabled={Boolean(busyAction)}
          title="Kirim notifikasi teks ke Grup WA Admin"
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200/90 dark:border-emerald-800/80 bg-emerald-50/80 dark:bg-emerald-950/50 px-2 py-1 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-55 transition-colors whitespace-nowrap cursor-pointer"
        >
          {busyAction === 'chat' ? (
            <Loader2 className="h-3 w-3 animate-spin shrink-0" />
          ) : doneAction === 'chat' ? (
            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-300 shrink-0" />
          ) : (
            <Send className="h-3 w-3 shrink-0" />
          )}
          <span>Chat</span>
        </button>

        <button
          type="button"
          onClick={() => void handleSendChatWithGraphic()}
          disabled={Boolean(busyAction)}
          title="Kirim 1 pesan foto grafik + caption lengkap ke Grup WA Admin"
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2 py-1 text-[10px] font-semibold text-white disabled:opacity-55 transition-colors whitespace-nowrap cursor-pointer"
        >
          {busyAction === 'chat_graphic' ? (
            <Loader2 className="h-3 w-3 animate-spin shrink-0" />
          ) : doneAction === 'chat_graphic' ? (
            <Check className="h-3 w-3 shrink-0" />
          ) : (
            <ImageIcon className="h-3 w-3 shrink-0" />
          )}
          <span>Grafik+Caption</span>
        </button>

        <button
          type="button"
          onClick={() => void handleDownloadGraphic()}
          disabled={Boolean(busyAction)}
          title="Download gambar grafik (PNG)"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-300 dark:hover:border-emerald-700 hover:text-emerald-700 dark:hover:text-emerald-300 disabled:opacity-55 transition-colors whitespace-nowrap cursor-pointer"
        >
          {busyAction === 'download' ? (
            <Loader2 className="h-3 w-3 animate-spin shrink-0" />
          ) : doneAction === 'download' ? (
            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-300 shrink-0" />
          ) : (
            <Download className="h-3 w-3 shrink-0" />
          )}
          <span>Unduh</span>
        </button>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-wrap items-center gap-1.5 ${className}`}
      role="group"
      aria-label="Aksi kirim rekap Grup Admin & unduh grafik"
    >
      <button
        type="button"
        onClick={() => void handleSendChatOnly()}
        disabled={Boolean(busyAction)}
        title="Kirim rekap teks saja (1 pesan) ke Grup WA Admin"
        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200/90 dark:border-emerald-800/80 bg-emerald-50/85 dark:bg-emerald-950/55 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/65 disabled:opacity-55 transition-colors whitespace-nowrap cursor-pointer"
      >
        {busyAction === 'chat' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
        ) : doneAction === 'chat' ? (
          <Check className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <Send className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>{busyAction === 'chat' ? 'Mengirim...' : 'Teks Saja'}</span>
      </button>

      <button
        type="button"
        onClick={() => void handleSendChatWithGraphic()}
        disabled={Boolean(busyAction)}
        title="Kirim 1 pesan foto grafik + caption lengkap ke Grup WA Admin (tidak dipisah)"
        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-xs disabled:opacity-55 transition-colors whitespace-nowrap cursor-pointer"
      >
        {busyAction === 'chat_graphic' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
        ) : doneAction === 'chat_graphic' ? (
          <Check className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <ImageIcon className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>{busyAction === 'chat_graphic' ? 'Mengirim...' : 'Grafik + Caption'}</span>
      </button>

      <button
        type="button"
        onClick={() => void handleDownloadGraphic()}
        disabled={Boolean(busyAction)}
        title="Download gambar grafik beserta judul & keterangan (PNG)"
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-300 dark:hover:border-emerald-700 hover:text-emerald-700 dark:hover:text-emerald-300 disabled:opacity-55 transition-colors whitespace-nowrap cursor-pointer"
      >
        {busyAction === 'download' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
        ) : doneAction === 'download' ? (
          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" />
        ) : (
          <Download className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>{busyAction === 'download' ? 'Menyiapkan...' : 'Download Grafik'}</span>
      </button>
    </div>
  );
};
