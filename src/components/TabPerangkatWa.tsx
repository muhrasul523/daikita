import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Hash,
  KeyRound,
  Link2,
  Loader2,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
  Star,
  Trash2,
  Webhook,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { DEFAULT_WAGATE_BASE_URL } from '../config';
import {
  deleteWAGateSession,
  deleteWAGateWebhook,
  fetchWAGateWebhooks,
  getWAGateSessionStatus,
  logoutWAGateSession,
  registerWAGateWebhook,
  saveWaGatewaySettings,
  startWAGateSession,
  testWAGateWebhook,
  updateWAGateDeviceName,
} from '../services/api';
import {
  AdminRole,
  LembagaConfig,
  WAGateDevice,
  WAGateDevicesMeta,
  WAGateWebhookListResult,
  WaProviderType,
} from '../types';

interface TabPerangkatWaProps {
  gasUrl: string;
  adminToken: string;
  adminRole: AdminRole;
  allowedWaSessions?: string[];
  config: LembagaConfig;
  devices: WAGateDevice[];
  devicesMeta: WAGateDevicesMeta | null;
  devicesError?: string | null;
  isLoadingDevices: boolean;
  onRefreshDevices: (showFeedback?: boolean) => Promise<void>;
  onConfigUpdated: (newConfig: LembagaConfig) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

type LinkingMode = 'qr' | 'pairing';

export const TabPerangkatWa: React.FC<TabPerangkatWaProps> = ({
  gasUrl,
  adminToken,
  adminRole,
  allowedWaSessions,
  config,
  devices,
  devicesMeta,
  devicesError,
  isLoadingDevices,
  onRefreshDevices,
  onConfigUpdated,
  onNotify,
}) => {
  const isSuperAdmin = adminRole === 'Super Admin';
  const hasRestrictedSessions =
    !isSuperAdmin && Array.isArray(allowedWaSessions) && allowedWaSessions.length > 0;
  const activeProvider: WaProviderType = config.waProvider === 'wagate' ? 'wagate' : 'rechat';
  const isWAGateConfigured = Boolean(config.wagateConfigured || config.wagateApiToken);

  // Switch provider & quick credential config (Super Admin)
  const [isSwitchingProvider, setIsSwitchingProvider] = useState(false);
  const [showQuickCreds, setShowQuickCreds] = useState(
    isSuperAdmin && activeProvider === 'wagate' && !isWAGateConfigured
  );
  const [wagateBaseUrlInput, setWAGateBaseUrlInput] = useState(
    config.wagateBaseUrl || DEFAULT_WAGATE_BASE_URL
  );
  const [wagateTokenInput, setWAGateTokenInput] = useState(config.wagateApiToken || '');
  const [showToken, setShowToken] = useState(false);
  const [isSavingCreds, setIsSavingCreds] = useState(false);

  // Form tambah perangkat baru
  const [linkingMode, setLinkingMode] = useState<LinkingMode>('qr');
  const [deviceNameInput, setDeviceNameInput] = useState('');
  const [pairingPhoneInput, setPairingPhoneInput] = useState('');
  const [customWebhookInput, setCustomWebhookInput] = useState('');
  const [isStartingSession, setIsStartingSession] = useState(false);

  // Modal linking aktif (QR / Kode 8 Digit + polling status 3 detik)
  const [linkingDevice, setLinkingDevice] = useState<WAGateDevice | null>(null);
  const [linkingModalMode, setLinkingModalMode] = useState<LinkingMode>('qr');
  const [reconnectPhoneInput, setReconnectPhoneInput] = useState('');
  const [reconnectTarget, setReconnectTarget] = useState<WAGateDevice | null>(null);
  const [isPollingStatus, setIsPollingStatus] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [confirmDeleteDevice, setConfirmDeleteDevice] = useState<WAGateDevice | null>(null);
  const [editingDevice, setEditingDevice] = useState<WAGateDevice | null>(null);
  const [editDeviceNameInput, setEditDeviceNameInput] = useState('');
  const [isSavingDeviceEdit, setIsSavingDeviceEdit] = useState(false);

  // Webhook management (Super Admin)
  const [webhooks, setWebhooks] = useState<WAGateWebhookListResult | null>(null);
  const [isLoadingWebhooks, setIsLoadingWebhooks] = useState(false);
  const [webhookUrlInput, setWebhookUrlInput] = useState(gasUrl || '');
  const [isRegisteringWebhook, setIsRegisteringWebhook] = useState(false);
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);

  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setWAGateBaseUrlInput(config.wagateBaseUrl || DEFAULT_WAGATE_BASE_URL);
    if (config.wagateApiToken) {
      setWAGateTokenInput(config.wagateApiToken);
    }
  }, [config.wagateBaseUrl, config.wagateApiToken]);

  useEffect(() => {
    if (gasUrl && !webhookUrlInput) {
      setWebhookUrlInput(gasUrl);
    }
  }, [gasUrl, webhookUrlInput]);

  const loadWebhooks = useCallback(async () => {
    if (!isSuperAdmin || !isWAGateConfigured) return;
    setIsLoadingWebhooks(true);
    const res = await fetchWAGateWebhooks(gasUrl, undefined, adminToken);
    setIsLoadingWebhooks(false);
    if (res.status === 'success' && res.data) {
      setWebhooks(res.data);
    }
  }, [isSuperAdmin, isWAGateConfigured, gasUrl, adminToken]);

  useEffect(() => {
    if (isSuperAdmin && activeProvider === 'wagate' && isWAGateConfigured) {
      void loadWebhooks();
    }
  }, [isSuperAdmin, activeProvider, isWAGateConfigured, loadWebhooks]);

  // Auto-poll status setiap 3 detik saat modal QR / Kode 8 Digit terbuka
  useEffect(() => {
    if (!linkingDevice || !linkingDevice.sessionId) return;
    if (linkingDevice.status === 'connected') return;

    let cancelled = false;
    const poll = async () => {
      if (cancelled) return;
      setIsPollingStatus(true);
      const res = await getWAGateSessionStatus(gasUrl, linkingDevice.sessionId, adminToken);
      setIsPollingStatus(false);
      if (cancelled) return;
      if (res.status === 'success' && res.data) {
        const updated = res.data;
        setLinkingDevice((prev) =>
          prev
            ? {
                ...prev,
                ...updated,
                qrCode: updated.qrCode || prev.qrCode,
                pairingCode: updated.pairingCode || prev.pairingCode,
              }
            : updated
        );
        if (updated.status === 'connected') {
          onNotify(
            'success',
            'WhatsApp Berhasil Terhubung!',
            `Perangkat "${updated.deviceName || updated.sessionId}" (${updated.phoneNumber || '-'}) kini aktif dan siap digunakan.`
          );
          await onRefreshDevices();
          return;
        }
      }
      pollTimerRef.current = window.setTimeout(() => {
        void poll();
      }, 3000);
    };

    pollTimerRef.current = window.setTimeout(() => {
      void poll();
    }, 3000);

    return () => {
      cancelled = true;
      if (pollTimerRef.current) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [linkingDevice?.sessionId, linkingDevice?.status, gasUrl, adminToken, onNotify, onRefreshDevices]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      onNotify('info', 'Salin manual', text);
    }
  };

  const handleSwitchProvider = async (nextProvider: WaProviderType) => {
    if (!isSuperAdmin || nextProvider === activeProvider) return;
    setIsSwitchingProvider(true);
    const res = await saveWaGatewaySettings(gasUrl, { waProvider: nextProvider }, adminToken);
    setIsSwitchingProvider(false);
    if (res.status === 'success' && res.data?.config) {
      onConfigUpdated(res.data.config);
      onNotify(
        'success',
        `Metode WA beralih ke ${nextProvider === 'wagate' ? 'WAGate' : 'ReChat'}`,
        nextProvider === 'wagate'
          ? 'Seluruh notifikasi, broadcast, dan obrolan kini memakai WAGate API.'
          : 'Seluruh notifikasi & broadcast kini memakai ReChat / MiPos.'
      );
      if (nextProvider === 'wagate') {
        if (!res.data.config.wagateConfigured && !res.data.config.wagateApiToken) {
          setShowQuickCreds(true);
        } else {
          await onRefreshDevices();
        }
      }
    } else {
      onNotify('error', 'Gagal mengganti metode WA', res.message);
    }
  };

  const handleSaveWAGateCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    if (!wagateTokenInput.trim()) {
      onNotify('error', 'Token WAGate wajib diisi.');
      return;
    }
    setIsSavingCreds(true);
    const res = await saveWaGatewaySettings(
      gasUrl,
      {
        waProvider: 'wagate',
        wagateBaseUrl: wagateBaseUrlInput.trim().replace(/\/+$/, '') || DEFAULT_WAGATE_BASE_URL,
        wagateApiToken: wagateTokenInput.trim(),
      },
      adminToken
    );
    setIsSavingCreds(false);
    if (res.status === 'success' && res.data?.config) {
      onConfigUpdated(res.data.config);
      setShowQuickCreds(false);
      onNotify('success', 'Konfigurasi WAGate disimpan', 'Menghubungkan ke server WAGate...');
      await onRefreshDevices();
      await loadWebhooks();
    } else {
      onNotify('error', 'Gagal menyimpan konfigurasi WAGate', res.message);
    }
  };

  const handleStartNewDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = deviceNameInput.trim();
    if (!cleanName) {
      onNotify('error', 'Nama Perangkat wajib diisi', 'Contoh: WhatsApp Admin DAIKITA');
      return;
    }
    if (linkingMode === 'pairing' && !pairingPhoneInput.trim()) {
      onNotify(
        'error',
        'Nomor WA wajib diisi untuk Kode 8 Digit',
        'Masukkan nomor WhatsApp perangkat (format 628... atau 08...).'
      );
      return;
    }

    setIsStartingSession(true);
    const res = await startWAGateSession(
      gasUrl,
      {
        deviceName: cleanName,
        phoneNumber: linkingMode === 'pairing' ? pairingPhoneInput.trim() : undefined,
        webhookUrl: isSuperAdmin ? customWebhookInput.trim() || undefined : undefined,
      },
      adminToken
    );
    setIsStartingSession(false);

    if (res.status === 'success' && res.data) {
      setLinkingModalMode(linkingMode);
      setLinkingDevice(res.data);
      setDeviceNameInput('');
      setPairingPhoneInput('');
      onNotify(
        'success',
        linkingMode === 'pairing' ? 'Kode 8 Digit Dibuat' : 'Kode QR Dibuat',
        'Tautkan perangkat WhatsApp Anda sebelum kode kedaluwarsa.'
      );
      await onRefreshDevices();
    } else {
      onNotify('error', 'Gagal memulai koneksi perangkat WA', res.message);
    }
  };

  const handleOpenEditDevice = (dev: WAGateDevice) => {
    setEditingDevice(dev);
    setEditDeviceNameInput(dev.deviceName || '');
  };

  const handleSaveDeviceEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDevice) return;
    const cleanName = editDeviceNameInput.trim();
    if (cleanName.length < 2) {
      onNotify('error', 'Nama perangkat terlalu pendek', 'Masukkan minimal 2 karakter.');
      return;
    }
    setIsSavingDeviceEdit(true);
    const res = await updateWAGateDeviceName(
      gasUrl,
      { sessionId: editingDevice.sessionId, deviceName: cleanName },
      adminToken
    );
    setIsSavingDeviceEdit(false);
    if (res.status === 'success') {
      onNotify(
        'success',
        'Nama perangkat diperbarui',
        `Perangkat kini bernama "${cleanName}".`
      );
      setEditingDevice(null);
      await onRefreshDevices();
    } else {
      onNotify('error', 'Gagal memperbarui perangkat', res.message);
    }
  };

  const handleReconnectDevice = async (
    dev: WAGateDevice,
    mode: LinkingMode,
    phoneOverride?: string
  ) => {
    if (mode === 'pairing' && !phoneOverride?.trim()) {
      setReconnectTarget(dev);
      setReconnectPhoneInput(dev.phoneNumber || '');
      return;
    }
    setBusyDeviceId(dev.sessionId);
    const res = await startWAGateSession(
      gasUrl,
      {
        sessionId: dev.sessionId,
        deviceName: dev.deviceName,
        phoneNumber: mode === 'pairing' ? phoneOverride?.trim() : undefined,
        forceFresh: mode === 'qr',
      },
      adminToken
    );
    setBusyDeviceId(null);
    setReconnectTarget(null);

    if (res.status === 'success' && res.data) {
      setLinkingModalMode(mode);
      setLinkingDevice(res.data);
    } else {
      onNotify('error', 'Gagal menghubungkan ulang perangkat', res.message);
    }
  };

  const handleSetDefaultDevice = async (sessionId: string) => {
    if (!isSuperAdmin) return;
    setBusyDeviceId(sessionId);
    const res = await saveWaGatewaySettings(
      gasUrl,
      { wagateDefaultSessionId: sessionId },
      adminToken
    );
    setBusyDeviceId(null);
    if (res.status === 'success' && res.data?.config) {
      onConfigUpdated(res.data.config);
      onNotify(
        'success',
        'Perangkat default diperbarui',
        `Notifikasi otomatis kini diprioritaskan melalui ${sessionId}.`
      );
    } else {
      onNotify('error', 'Gagal mengatur perangkat default', res.message);
    }
  };

  const handleLogoutDevice = async (dev: WAGateDevice) => {
    setBusyDeviceId(dev.sessionId);
    const res = await logoutWAGateSession(gasUrl, dev.sessionId, adminToken);
    setBusyDeviceId(null);
    if (res.status === 'success') {
      onNotify('success', 'Perangkat diputuskan', `${dev.deviceName} telah logout dari WhatsApp.`);
      await onRefreshDevices();
    } else {
      onNotify('error', 'Gagal memutuskan perangkat', res.message);
    }
  };

  const handleConfirmDeleteDevice = async () => {
    if (!confirmDeleteDevice || !isSuperAdmin) return;
    const target = confirmDeleteDevice;
    setBusyDeviceId(target.sessionId);
    const res = await deleteWAGateSession(gasUrl, target.sessionId, adminToken);
    setBusyDeviceId(null);
    setConfirmDeleteDevice(null);
    if (res.status === 'success') {
      onNotify('success', 'Perangkat dihapus', `${target.deviceName} berhasil dihapus permanen.`);
      await onRefreshDevices();
    } else {
      onNotify('error', 'Gagal menghapus perangkat', res.message);
    }
  };

  const handleRegisterWebhook = async () => {
    if (!isSuperAdmin) return;
    const targetUrl = webhookUrlInput.trim();
    if (!targetUrl) {
      onNotify('error', 'URL Webhook wajib diisi', 'Gunakan URL Web App Google Apps Script Anda.');
      return;
    }
    setIsRegisteringWebhook(true);
    const res = await registerWAGateWebhook(
      gasUrl,
      {
        appName: config.appBrandName || 'DAIKITA — Dakwah Pelosok',
        webhookUrl: targetUrl,
        target: 'app',
        isActive: true,
      },
      adminToken
    );
    setIsRegisteringWebhook(false);
    if (res.status === 'success') {
      onNotify(
        'success',
        'Webhook Obrolan WA Aktif!',
        'Pesan masuk WhatsApp dari perangkat WAGate kini otomatis masuk ke menu Obrolan WA.'
      );
      await loadWebhooks();
    } else {
      onNotify('error', 'Gagal mendaftarkan webhook', res.message);
    }
  };

  const handleTestWebhook = async () => {
    if (!isSuperAdmin) return;
    const targetUrl = webhookUrlInput.trim();
    if (!targetUrl) {
      onNotify('error', 'Isi URL Webhook terlebih dahulu.');
      return;
    }
    setIsTestingWebhook(true);
    const res = await testWAGateWebhook(gasUrl, { webhookUrl: targetUrl }, adminToken);
    setIsTestingWebhook(false);
    if (res.status === 'success') {
      onNotify('success', 'Tes Webhook Berhasil', res.message);
    } else {
      onNotify('error', 'Tes Webhook Gagal', res.message);
    }
  };

  const handleDeleteWebhook = async (webhookId: number | string) => {
    if (!isSuperAdmin) return;
    const res = await deleteWAGateWebhook(gasUrl, webhookId, adminToken);
    if (res.status === 'success') {
      onNotify('success', 'Webhook dihapus');
      await loadWebhooks();
    } else {
      onNotify('error', 'Gagal menghapus webhook', res.message);
    }
  };

  const connectedCount = devices.filter((d) => d.status === 'connected').length;

  return (
    <div className="space-y-5">
      {/* Header Metode Koneksi WA (Super Admin dapat switch ReChat <-> WAGate langsung di sini) */}
      <div className="glass-surface rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {isSuperAdmin ? 'Perangkat WA & Koneksi Gateway' : 'Perangkat WhatsApp'}
              </h2>
              {isSuperAdmin ? (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-0.5 text-[11px] font-bold border ${
                    activeProvider === 'wagate'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                  }`}
                >
                  {activeProvider === 'wagate' ? (
                    <Wifi className="h-3 w-3 shrink-0" />
                  ) : (
                    <KeyRound className="h-3 w-3 shrink-0" />
                  )}
                  <span>Mode Aktif: {activeProvider === 'wagate' ? 'WAGate API' : 'ReChat / MiPos'}</span>
                </span>
              ) : (
                activeProvider === 'wagate' &&
                isWAGateConfigured && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-0.5 text-[11px] font-bold border bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 tabular-nums">
                    <Wifi className="h-3 w-3 shrink-0" />
                    <span>
                      {connectedCount} / {devices.length} Terhubung
                    </span>
                  </span>
                )
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 safe-wrap">
              Kelola nomor WhatsApp terhubung via Scan Kode QR atau Kode 8 Digit untuk notifikasi
              otomatis, broadcast, grup WA, dan obrolan donatur.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isSuperAdmin && (
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-1">
                <button
                  type="button"
                  disabled={isSwitchingProvider}
                  onClick={() => void handleSwitchProvider('rechat')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    activeProvider === 'rechat'
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  ReChat
                </button>
                <button
                  type="button"
                  disabled={isSwitchingProvider}
                  onClick={() => void handleSwitchProvider('wagate')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                    activeProvider === 'wagate'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  WAGate
                </button>
              </div>
            )}

            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setShowQuickCreds((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{showQuickCreds ? 'Tutup Token' : 'Atur Token WAGate'}</span>
              </button>
            )}

            {activeProvider === 'wagate' && isWAGateConfigured && (
              <button
                type="button"
                disabled={isLoadingDevices}
                onClick={() => void onRefreshDevices(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoadingDevices ? 'animate-spin' : ''}`} />
                <span>Perbarui Status</span>
              </button>
            )}
          </div>
        </div>

        {/* Quick Token Setup Panel (Super Admin) */}
        {isSuperAdmin && showQuickCreds && (
          <form
            onSubmit={handleSaveWAGateCreds}
            className="mt-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-emerald-950 dark:text-emerald-100">
                Hubungkan Token Aplikasi WAGate (wa.wadahdigital.web.id)
              </p>
              <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                Disimpan aman di server Apps Script
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Token Aplikasi / Perangkat (kwa_... / kwd_...)
                </label>
                <div className="relative">
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={wagateTokenInput}
                    onChange={(e) => setWAGateTokenInput(e.target.value)}
                    placeholder="Tempel Token Aplikasi (Bebas / Semua Perangkat)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-10 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Tampilkan token"
                  >
                    {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Base URL API WAGate
                </label>
                <input
                  type="url"
                  value={wagateBaseUrlInput}
                  onChange={(e) => setWAGateBaseUrlInput(e.target.value)}
                  placeholder={DEFAULT_WAGATE_BASE_URL}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Buat token di dashboard WAGate → menu <strong>Token Aplikasi</strong> → cakupan{' '}
                <strong>Bebas (Semua Perangkat)</strong>.
              </p>
              <button
                type="submit"
                disabled={isSavingCreds}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {isSavingCreds ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Simpan &amp; Aktifkan WAGate</span>
              </button>
            </div>
          </form>
        )}

        {/* Info bila multi-perangkat belum aktif */}
        {activeProvider !== 'wagate' && (
          <div className="mt-4 rounded-xl border border-sky-200 dark:border-sky-800/70 bg-sky-50/70 dark:bg-sky-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
              <p className="text-xs text-sky-900 dark:text-sky-200 safe-wrap">
                {isSuperAdmin ? (
                  <>
                    Saat ini sistem masih menggunakan jalur <strong>ReChat / MiPos</strong>. Fitur
                    tambah perangkat multi-nomor, scan QR / Kode 8 Digit, dan Obrolan WA real-time
                    aktif penuh setelah beralih ke mode <strong>WAGate</strong>.
                  </>
                ) : (
                  'Pengelolaan multi-perangkat WhatsApp belum diaktifkan oleh Super Admin. Hubungi Super Admin bila Anda perlu menautkan nomor WhatsApp di sini.'
                )}
              </p>
            </div>
            {isSuperAdmin && (
              <button
                type="button"
                disabled={isSwitchingProvider}
                onClick={() => void handleSwitchProvider('wagate')}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Wifi className="h-3.5 w-3.5" />
                <span>Beralih ke WAGate</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Konten utama Perangkat WhatsApp */}
      {activeProvider === 'wagate' && (
        <>
          {!isWAGateConfigured ? (
            <div className="glass-surface rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/25 p-6 text-center space-y-2">
              <Smartphone className="h-8 w-8 text-amber-600 dark:text-amber-400 mx-auto" />
              <h3 className="text-sm font-bold text-amber-950 dark:text-amber-100">
                {isSuperAdmin ? 'Token WAGate Belum Dikonfigurasi' : 'Layanan WhatsApp Belum Aktif'}
              </h3>
              <p className="text-xs text-amber-800 dark:text-amber-300 max-w-md mx-auto">
                {isSuperAdmin
                  ? 'Klik tombol "Atur Token WAGate" di atas dan masukkan Token Aplikasi (kwa_...) untuk mulai menghubungkan perangkat WhatsApp.'
                  : 'Hubungi Super Admin untuk mengaktifkan layanan koneksi WhatsApp terlebih dahulu.'}
              </p>
            </div>
          ) : (
            <>
              {/* Kartu Tambah Nomor WhatsApp Baru (dapat digunakan Admin & Super Admin) */}
              <form
                onSubmit={handleStartNewDevice}
                className="glass-surface rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                      Tambah Nomor WhatsApp Baru
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 safe-wrap">
                      {isSuperAdmin ? (
                        <>
                          Cukup isi nama lalu scan langsung di sini — tidak perlu menyalin Token
                          Perangkat satu per satu.{' '}
                        </>
                      ) : (
                        'Tambahkan nomor WhatsApp baru langsung dari sini lalu tautkan via Scan Kode QR atau Kode 8 Digit. '
                      )}
                      {devicesMeta && (
                        <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          Kuota: {devicesMeta.totalDevices} / {devicesMeta.maxDevices} perangkat
                        </span>
                      )}
                    </p>
                  </div>

                  {/* Toggle Mode: Scan Kode QR vs Kode 8 Digit */}
                  <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-1 self-start">
                    <button
                      type="button"
                      onClick={() => setLinkingMode('qr')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                        linkingMode === 'qr'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>Scan Kode QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLinkingMode('pairing')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                        linkingMode === 'pairing'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Hash className="h-3.5 w-3.5" />
                      <span>Kode 8 Digit</span>
                    </button>
                  </div>
                </div>

                {/* Panduan Singkat 3 Langkah */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] rounded-xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3">
                  <div className="flex items-start gap-2">
                    <span className="h-5 w-5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      <strong className="text-slate-900 dark:text-slate-100">Isi Nama</strong>{' '}
                      perangkat lalu pilih cara tautkan (QR atau Kode 8 Digit).
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="h-5 w-5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      <strong className="text-slate-900 dark:text-slate-100">Klik Tambah</strong>{' '}
                      untuk memunculkan Kode QR atau Kode 8 Digit di layar.
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="h-5 w-5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      <strong className="text-slate-900 dark:text-slate-100">Scan di HP</strong>{' '}
                      lewat WhatsApp → Perangkat Tertaut. Status otomatis jadi Terhubung.
                    </p>
                  </div>
                </div>

                <div
                  className={`grid grid-cols-1 ${
                    linkingMode === 'pairing' || isSuperAdmin ? 'md:grid-cols-2' : ''
                  } gap-3`}
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Nama Perangkat
                    </label>
                    <input
                      type="text"
                      value={deviceNameInput}
                      onChange={(e) => setDeviceNameInput(e.target.value)}
                      placeholder="contoh: WhatsApp CS DAIKITA"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  {linkingMode === 'pairing' ? (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Nomor WhatsApp Perangkat (Wajib untuk Kode 8 Digit)
                      </label>
                      <input
                        type="tel"
                        value={pairingPhoneInput}
                        onChange={(e) => setPairingPhoneInput(e.target.value)}
                        placeholder="6281234567890 atau 0812..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  ) : isSuperAdmin ? (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Tautan Notifikasi Pesan Masuk / Webhook (Opsional)
                      </label>
                      <input
                        type="url"
                        value={customWebhookInput}
                        onChange={(e) => setCustomWebhookInput(e.target.value)}
                        placeholder={gasUrl || 'https://script.google.com/macros/s/.../exec'}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="submit"
                    disabled={
                      isStartingSession ||
                      (devicesMeta !== null && devicesMeta.canCreateDevice === false)
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 shadow-sm cursor-pointer"
                  >
                    {isStartingSession ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    <span>
                      {linkingMode === 'pairing'
                        ? 'Tambah & Buat Kode 8 Digit'
                        : 'Tambah & Tampilkan Kode QR'}
                    </span>
                  </button>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {linkingMode === 'pairing'
                      ? 'Di HP: WhatsApp → Perangkat Tertaut → Tautkan dengan nomor telepon → masukkan kode 8 digit.'
                      : 'Di HP: WhatsApp → Perangkat Tertaut → Tautkan Perangkat → arahkan kamera ke QR.'}
                  </p>
                </div>
              </form>

              {/* Daftar Semua Perangkat WA & Status Koneksi */}
              <div className="glass-surface rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                      Status Semua Perangkat WA ({devices.length})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {connectedCount} terhubung · {Math.max(0, devices.length - connectedCount)}{' '}
                      belum terhubung. Anda dapat mengubah nama atau menautkan ulang lewat Scan QR
                      maupun Kode 8 Digit.
                    </p>
                  </div>
                  {hasRestrictedSessions && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 px-2.5 py-1 text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                      Menampilkan status seluruh perangkat WA
                    </span>
                  )}
                </div>

                {devicesError && (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-rose-900 dark:text-rose-200">
                          Gagal membaca daftar perangkat WhatsApp
                        </p>
                        <p className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5 safe-wrap">
                          {isSuperAdmin
                            ? devicesError
                            : 'Koneksi ke layanan WhatsApp sedang mengalami kendala. Klik Perbarui Status atau hubungi Super Admin.'}
                        </p>
                      </div>
                    </div>
                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => setShowQuickCreds(true)}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>Periksa Token WAGate</span>
                      </button>
                    )}
                  </div>
                )}

                {isLoadingDevices && devices.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                    <span>Memuat daftar perangkat WhatsApp...</span>
                  </div>
                ) : devices.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-8 px-4 text-center space-y-2.5">
                    <Smartphone className="h-7 w-7 text-slate-400 mx-auto" />
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Belum ada perangkat WhatsApp yang terbaca.
                    </p>
                    {isSuperAdmin ? (
                      <div className="max-w-xl mx-auto rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-left space-y-2">
                        <p className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                          Sudah ada perangkat di dashboard WAGate tapi di sini masih 0?
                        </p>
                        <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                          {devicesMeta?.diagnosticHint ||
                            'Pastikan Token Aplikasi yang tersimpan di sini bertipe "Bebas / Semua Perangkat" (kwa_...), bukan Token Perangkat lama (kwd_...) atau token khusus 1 perangkat yang sudah dihapus.'}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => setShowQuickCreds(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700 cursor-pointer"
                          >
                            <KeyRound className="h-3 w-3" />
                            <span>Ganti / Cek Token WAGate</span>
                          </button>
                          <button
                            type="button"
                            disabled={isLoadingDevices}
                            onClick={() => void onRefreshDevices(true)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-50 cursor-pointer"
                          >
                            <RefreshCw className={`h-3 w-3 ${isLoadingDevices ? 'animate-spin' : ''}`} />
                            <span>Coba Muat Ulang</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        Masukkan nama perangkat di formulir atas untuk menautkan WhatsApp baru. Jika
                        perangkat sudah ditautkan sebelumnya namun belum tampil, klik{' '}
                        <strong>Perbarui Status</strong> atau hubungi Super Admin.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {devices.map((dev) => {
                      const isConnected = dev.status === 'connected';
                      const isDefault =
                        config.wagateDefaultSessionId &&
                        config.wagateDefaultSessionId === dev.sessionId;
                      const isBusy = busyDeviceId === dev.sessionId;

                      return (
                        <div
                          key={dev.sessionId}
                          className={`rounded-2xl border p-4 space-y-3 transition-all ${
                            isConnected
                              ? 'border-emerald-200/90 dark:border-emerald-800/80 bg-white/95 dark:bg-slate-900/70'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                                  {dev.deviceName || dev.sessionId}
                                </p>
                                {isDefault && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 dark:bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                    <Star className="h-2.5 w-2.5 fill-current" />
                                    Default
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                {dev.phoneNumber ? `+${dev.phoneNumber}` : 'Belum tertaut nomor'}
                              </p>
                            </div>

                            <span
                              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold shrink-0 ${
                                isConnected
                                  ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                                  : dev.status === 'connecting' || dev.status === 'qr_ready'
                                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {isConnected ? (
                                <Wifi className="h-3 w-3" />
                              ) : (
                                <WifiOff className="h-3 w-3" />
                              )}
                              <span>
                                {isConnected
                                  ? 'Terhubung'
                                  : dev.status === 'qr_ready'
                                  ? 'Menunggu Scan'
                                  : dev.status === 'connecting'
                                  ? 'Menghubungkan'
                                  : 'Terputus'}
                              </span>
                            </span>
                          </div>

                          {isSuperAdmin && (
                            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/80 dark:bg-slate-800/70 px-3 py-1.5 text-[11px]">
                              <span className="font-mono text-slate-600 dark:text-slate-300 truncate">
                                ID: {dev.sessionId}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopy(`id-${dev.sessionId}`, dev.sessionId)}
                                className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                              >
                                {copiedKey === `id-${dev.sessionId}` ? (
                                  <Check className="h-3 w-3" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                                <span>{copiedKey === `id-${dev.sessionId}` ? 'Disalin' : 'Salin'}</span>
                              </button>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {!isConnected && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleReconnectDevice(dev, 'qr')}
                                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                >
                                  <QrCode className="h-3.5 w-3.5" />
                                  <span>Scan QR</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleReconnectDevice(dev, 'pairing')}
                                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 cursor-pointer"
                                >
                                  <Hash className="h-3.5 w-3.5" />
                                  <span>Kode 8 Digit</span>
                                </button>
                              </>
                            )}

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleOpenEditDevice(dev)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>

                            {isSuperAdmin && !isDefault && isConnected && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleSetDefaultDevice(dev.sessionId)}
                                className="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                              >
                                <Star className="h-3.5 w-3.5" />
                                <span>Jadikan Default</span>
                              </button>
                            )}

                            {isConnected && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleLogoutDevice(dev)}
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                              >
                                <LogOut className="h-3.5 w-3.5" />
                                <span>Putuskan</span>
                              </button>
                            )}

                            {isSuperAdmin && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteDevice(dev)}
                                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-50 cursor-pointer ml-auto"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Panel Multi-Webhook Live Chat Obrolan WA (Khusus Super Admin) */}
              {isSuperAdmin && (
                <div className="glass-surface rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Webhook className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                          Webhook Pesan Masuk Real-Time (Untuk Obrolan WA)
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 safe-wrap">
                          Daftarkan URL Web App Apps Script Anda ke WAGate agar setiap balasan WA
                          dari donatur otomatis tercatat ke sheet <span className="font-mono">Obrolan_WA</span>{' '}
                          dan tampil di menu Obrolan WA.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isLoadingWebhooks}
                      onClick={() => void loadWebhooks()}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isLoadingWebhooks ? 'animate-spin' : ''}`} />
                      <span>Muat Webhook</span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={webhookUrlInput}
                      onChange={(e) => setWebhookUrlInput(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isRegisteringWebhook}
                      onClick={() => void handleRegisterWebhook()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      {isRegisteringWebhook ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Link2 className="h-3.5 w-3.5" />
                      )}
                      <span>Aktifkan Webhook Obrolan WA</span>
                    </button>
                    <button
                      type="button"
                      disabled={isTestingWebhook}
                      onClick={() => void handleTestWebhook()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      {isTestingWebhook ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span>Tes Webhook</span>
                    </button>
                  </div>

                  {webhooks && webhooks.appWebhooks.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Webhook Terdaftar ({webhooks.appWebhooks.length})
                      </p>
                      <div className="space-y-1.5">
                        {webhooks.appWebhooks.map((wh) => (
                          <div
                            key={wh.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                {wh.appName || 'Webhook Aplikasi'}{' '}
                                <span
                                  className={`ml-1 rounded px-1.5 py-0.5 text-[10px] ${
                                    wh.isActive
                                      ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {wh.isActive ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </p>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                {wh.webhookUrl}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteWebhook(wh.id)}
                              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer shrink-0"
                              aria-label="Hapus webhook"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Modal Input Nomor WA untuk Konek Ulang Kode 8 Digit */}
      {reconnectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                Hubungkan Ulang via Kode 8 Digit
              </h3>
              <button
                type="button"
                onClick={() => setReconnectTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Masukkan nomor WhatsApp yang akan ditautkan ke perangkat{' '}
              <strong>{reconnectTarget.deviceName}</strong>:
            </p>
            <input
              type="tel"
              value={reconnectPhoneInput}
              onChange={(e) => setReconnectPhoneInput(e.target.value)}
              placeholder="6281234567890"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReconnectTarget(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!reconnectPhoneInput.trim()}
                onClick={() =>
                  void handleReconnectDevice(reconnectTarget, 'pairing', reconnectPhoneInput)
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <Hash className="h-3.5 w-3.5" />
                <span>Buat Kode 8 Digit</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Edit Perangkat WhatsApp */}
      {editingDevice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveDeviceEdit}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  Edit Perangkat WhatsApp
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {editingDevice.phoneNumber
                    ? `Nomor tertaut: +${editingDevice.phoneNumber}`
                    : 'Belum tertaut nomor WhatsApp'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDevice(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Nama Perangkat
              </label>
              <input
                type="text"
                value={editDeviceNameInput}
                onChange={(e) => setEditDeviceNameInput(e.target.value)}
                placeholder="contoh: WhatsApp CS DAIKITA"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                autoFocus
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Mengubah nama perangkat tidak memutus koneksi WhatsApp yang sedang aktif.
              </p>
            </div>

            {editingDevice.status !== 'connected' && (
              <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/80 bg-emerald-50/50 dark:bg-emerald-950/30 p-3 space-y-2">
                <p className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                  Perangkat belum terhubung. Tautkan langsung:
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = {
                        ...editingDevice,
                        deviceName: editDeviceNameInput.trim() || editingDevice.deviceName,
                      };
                      setEditingDevice(null);
                      void handleReconnectDevice(target, 'qr');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>Scan Kode QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = {
                        ...editingDevice,
                        deviceName: editDeviceNameInput.trim() || editingDevice.deviceName,
                      };
                      setEditingDevice(null);
                      void handleReconnectDevice(target, 'pairing');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 cursor-pointer"
                  >
                    <Hash className="h-3.5 w-3.5" />
                    <span>Kode 8 Digit</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingDevice(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSavingDeviceEdit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {isSavingDeviceEdit ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Simpan Nama</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Live QR Code / Kode 8 Digit + Auto-Polling */}
      {linkingDevice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                  {linkingDevice.status === 'connected'
                    ? 'WhatsApp Berhasil Terhubung!'
                    : linkingModalMode === 'pairing'
                    ? 'Tautkan dengan Kode 8 Digit'
                    : 'Scan Kode QR WhatsApp'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {linkingDevice.deviceName}
                  {isSuperAdmin && (
                    <>
                      {' '}
                      · <span className="font-mono">{linkingDevice.sessionId}</span>
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLinkingDevice(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {linkingDevice.status === 'connected' ? (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 p-6 text-center space-y-2">
                <CheckCircle2 className="h-12 w-12 text-emerald-600 dark:text-emerald-400 mx-auto" />
                <p className="text-sm font-extrabold text-emerald-950 dark:text-emerald-100">
                  Perangkat Aktif &amp; Siap Digunakan
                </p>
                <p className="text-xs font-mono text-emerald-800 dark:text-emerald-300 tabular-nums">
                  {linkingDevice.phoneNumber
                    ? `+${linkingDevice.phoneNumber}`
                    : linkingDevice.deviceName}
                </p>
              </div>
            ) : linkingModalMode === 'pairing' && linkingDevice.pairingCode ? (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 p-5 text-center space-y-3">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Masukkan kode 8 digit berikut di aplikasi WhatsApp HP Anda:
                </p>
                <div className="rounded-xl bg-white dark:bg-slate-950 border border-emerald-300 dark:border-emerald-700 py-4 px-3">
                  <p className="text-3xl font-black tracking-[0.22em] font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {linkingDevice.pairingCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy('pairing-code', linkingDevice.pairingCode || '')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  {copiedKey === 'pairing-code' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedKey === 'pairing-code' ? 'Kode Disalin!' : 'Salin Kode 8 Digit'}</span>
                </button>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Buka WhatsApp HP → <strong>Perangkat Tertaut</strong> →{' '}
                  <strong>Tautkan Perangkat</strong> → pilih{' '}
                  <strong>Tautkan dengan nomor telepon saja</strong>.
                </p>
              </div>
            ) : linkingDevice.qrCode ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 text-center space-y-3">
                <div className="inline-block rounded-2xl bg-white p-3 shadow-sm border border-slate-200">
                  <img
                    src={linkingDevice.qrCode}
                    alt="Kode QR WhatsApp"
                    className="h-56 w-56 object-contain mx-auto"
                  />
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Buka WhatsApp di HP → <strong>Menu / Setelan</strong> →{' '}
                  <strong>Perangkat Tertaut</strong> → <strong>Tautkan Perangkat</strong> → scan QR
                  di atas.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-6 text-center space-y-2">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Menyiapkan kode penautan WhatsApp...
                </p>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                {linkingDevice.status !== 'connected' && (
                  <Loader2
                    className={`h-3.5 w-3.5 text-emerald-600 ${
                      isPollingStatus ? 'animate-spin' : ''
                    }`}
                  />
                )}
                <span>
                  {linkingDevice.status === 'connected'
                    ? 'WhatsApp sudah terhubung.'
                    : 'Memantau status koneksi otomatis setiap 3 detik...'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setLinkingDevice(null)}
                className="rounded-xl bg-slate-900 dark:bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-white dark:text-slate-900 cursor-pointer"
              >
                {linkingDevice.status === 'connected' ? 'Selesai' : 'Tutup'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Perangkat */}
      {confirmDeleteDevice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4">
            <h3 className="text-sm font-extrabold text-rose-700 dark:text-rose-300">
              Hapus Perangkat WhatsApp?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Perangkat <strong>{confirmDeleteDevice.deviceName}</strong> (
              <span className="font-mono">{confirmDeleteDevice.sessionId}</span>) akan diputuskan
              dan dihapus permanen dari akun WAGate Anda.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteDevice(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyDeviceId === confirmDeleteDevice.sessionId}
                onClick={() => void handleConfirmDeleteDevice()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Ya, Hapus Permanen</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
