import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Image as ImageIcon,
  Link2,
  Loader2,
  MessageCircle,
  MessageSquarePlus,
  QrCode,
  Radio,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  fetchWaChats,
  fetchWAGateGroups,
  registerWAGateWebhook,
  sendWaChatMessage,
} from '../services/api';
import {
  Donatur,
  LembagaConfig,
  WAGateDevice,
  WAGateGroup,
  WaChatMessage,
} from '../types';
import { formatRupiah, validateAndNormalizeWA } from '../utils/formatters';

interface TabObrolanWaProps {
  gasUrl: string;
  adminToken: string;
  isSuperAdmin?: boolean;
  config: LembagaConfig;
  donaturList: Donatur[];
  devices: WAGateDevice[];
  devicesError?: string | null;
  isLoadingDevices?: boolean;
  onRefreshDevices: (showFeedback?: boolean) => Promise<void>;
  onGoToPerangkatWa?: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

interface ChatThread {
  chatKey: string;
  chatJid: string;
  noWa: string;
  contactName: string;
  isGroup: boolean;
  sessionId: string;
  deviceName: string;
  lastMessage: WaChatMessage;
  messages: WaChatMessage[];
  matchedDonor?: Donatur;
}

function normalizePhoneDigits(raw: string): string {
  const check = validateAndNormalizeWA(raw || '');
  if (check.valid) return check.normalized;
  return String(raw || '').replace(/\D/g, '');
}

function formatShortTime(waktu: string): string {
  const s = String(waktu || '').trim();
  if (!s) return '';
  const parts = s.split(' ');
  if (parts.length >= 2) {
    return parts[1].slice(0, 5);
  }
  return s.slice(0, 16);
}

export const TabObrolanWa: React.FC<TabObrolanWaProps> = ({
  gasUrl,
  adminToken,
  isSuperAdmin = false,
  config,
  donaturList,
  devices,
  devicesError,
  isLoadingDevices = false,
  onRefreshDevices,
  onGoToPerangkatWa,
  onNotify,
}) => {
  const isWAGate = config.waProvider === 'wagate';
  const connectedDevices = useMemo(
    () => devices.filter((d) => d.status === 'connected'),
    [devices]
  );

  // Filter daftar obrolan: '' = Semua Perangkat (default agar tidak ada chat tersembunyi)
  const [filterSessionId, setFilterSessionId] = useState<string>('');
  // Perangkat aktif yang dipakai untuk mengirim balasan / pesan baru
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [messages, setMessages] = useState<WaChatMessage[]>([]);
  const [isLoadingChats, setIsLoadingChats] = useState(false);
  const [isActivatingWebhook, setIsActivatingWebhook] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'donor' | 'group' | 'incoming'>('all');
  const [activeThreadKey, setActiveThreadKey] = useState<string>('');
  const [replyText, setReplyText] = useState('');
  const [attachQris, setAttachQris] = useState(false);
  const [groupTagAll, setGroupTagAll] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Modal Kirim Pesan Baru (Donatur / Nomor Bebas / Grup WA)
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [composeTargetType, setComposeTargetType] = useState<'donor' | 'manual' | 'group'>('donor');
  const [composeDonorSearch, setComposeDonorSearch] = useState('');
  const [composeSelectedDonorId, setComposeSelectedDonorId] = useState('');
  const [composeManualPhone, setComposeManualPhone] = useState('');
  const [composeManualName, setComposeManualName] = useState('');
  const [composeGroups, setComposeGroups] = useState<WAGateGroup[]>([]);
  const [isLoadingGroups, setIsLoadingGroups] = useState(false);
  const [composeSelectedGroupId, setComposeSelectedGroupId] = useState('');
  const [composeMessage, setComposeMessage] = useState('');
  const [composeAttachQris, setComposeAttachQris] = useState(false);
  const [composeTagAll, setComposeTagAll] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const triedInitialDeviceRefreshRef = useRef(false);

  // Muat perangkat otomatis saat menu Obrolan WA dibuka jika daftar perangkat masih kosong
  useEffect(() => {
    if (isWAGate && devices.length === 0 && !isLoadingDevices && !triedInitialDeviceRefreshRef.current) {
      triedInitialDeviceRefreshRef.current = true;
      void onRefreshDevices(false);
    }
  }, [isWAGate, devices.length, isLoadingDevices, onRefreshDevices]);

  // Auto-select perangkat pengirim pertama yang terhubung / default
  useEffect(() => {
    if (!isWAGate) return;
    if (selectedSessionId && devices.some((d) => d.sessionId === selectedSessionId)) return;
    const preferred =
      connectedDevices.find((d) => d.sessionId === config.wagateDefaultSessionId) ||
      connectedDevices[0] ||
      devices[0];
    if (preferred) {
      setSelectedSessionId(preferred.sessionId);
    }
  }, [isWAGate, devices, connectedDevices, selectedSessionId, config.wagateDefaultSessionId]);

  const donorByPhoneMap = useMemo(() => {
    const map = new Map<string, Donatur>();
    for (const d of donaturList) {
      const norm = normalizePhoneDigits(d.noWa);
      if (norm) map.set(norm, d);
    }
    return map;
  }, [donaturList]);

  const loadChats = useCallback(
    async (silent = false) => {
      if (!silent) setIsLoadingChats(true);
      const res = await fetchWaChats(
        gasUrl,
        {
          sessionId: isWAGate && filterSessionId ? filterSessionId : undefined,
          limit: 400,
        },
        adminToken
      );
      if (!silent) setIsLoadingChats(false);
      if (res.status === 'success' && res.data) {
        setMessages(res.data.messages || []);
      } else if (!silent && res.message) {
        onNotify('error', 'Gagal memuat obrolan WA', res.message);
      }
    },
    [gasUrl, adminToken, isWAGate, filterSessionId, onNotify]
  );

  useEffect(() => {
    void loadChats(false);
  }, [loadChats]);

  const handleQuickRegisterWebhook = async () => {
    if (!isSuperAdmin || !gasUrl.trim()) return;
    setIsActivatingWebhook(true);
    const res = await registerWAGateWebhook(
      gasUrl,
      {
        appName: config.appBrandName || 'DAIKITA — Dakwah Pelosok',
        webhookUrl: gasUrl.trim(),
        target: 'app',
        isActive: true,
      },
      adminToken
    );
    setIsActivatingWebhook(false);
    if (res.status === 'success') {
      onNotify(
        'success',
        'Webhook Obrolan WA Diaktifkan!',
        'Setiap pesan masuk WhatsApp yang baru akan tampil otomatis di Obrolan WA.'
      );
    } else {
      onNotify('error', 'Gagal mengaktifkan webhook', res.message);
    }
  };

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      void loadChats(true);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, loadChats]);

  const threads = useMemo<ChatThread[]>(() => {
    const map = new Map<string, ChatThread>();
    for (const msg of messages) {
      const key =
        msg.chatJid ||
        (msg.isGroup ? msg.noWa : normalizePhoneDigits(msg.noWa) || msg.noWa || msg.idPesan);
      const existing = map.get(key);
      const normPhone = msg.isGroup ? '' : normalizePhoneDigits(msg.noWa);
      const matchedDonor = normPhone ? donorByPhoneMap.get(normPhone) : undefined;
      if (!existing) {
        map.set(key, {
          chatKey: key,
          chatJid: msg.chatJid || key,
          noWa: msg.noWa || key,
          contactName:
            matchedDonor?.namaLengkap ||
            msg.contactName ||
            (msg.isGroup ? 'Grup WA' : msg.noWa || 'Kontak WA'),
          isGroup: msg.isGroup,
          sessionId: msg.sessionId,
          deviceName: msg.deviceName || msg.sessionId,
          lastMessage: msg,
          messages: [msg],
          matchedDonor,
        });
      } else {
        existing.messages.push(msg);
        existing.lastMessage = msg;
        if (!existing.matchedDonor && matchedDonor) {
          existing.matchedDonor = matchedDonor;
          existing.contactName = matchedDonor.namaLengkap;
        } else if (
          !existing.matchedDonor &&
          msg.contactName &&
          msg.contactName !== msg.noWa &&
          existing.contactName === existing.noWa
        ) {
          existing.contactName = msg.contactName;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      String(b.lastMessage.waktu || '').localeCompare(String(a.lastMessage.waktu || ''))
    );
  }, [messages, donorByPhoneMap]);

  const filteredThreads = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return threads.filter((t) => {
      if (filterMode === 'donor' && !t.matchedDonor) return false;
      if (filterMode === 'group' && !t.isGroup) return false;
      if (filterMode === 'incoming' && t.lastMessage.direction !== 'in') return false;
      if (!q) return true;
      return (
        t.contactName.toLowerCase().includes(q) ||
        t.noWa.toLowerCase().includes(q) ||
        t.lastMessage.text.toLowerCase().includes(q) ||
        (t.matchedDonor?.idDonatur || '').toLowerCase().includes(q)
      );
    });
  }, [threads, searchTerm, filterMode]);

  const activeThread = useMemo(
    () => threads.find((t) => t.chatKey === activeThreadKey) || null,
    [threads, activeThreadKey]
  );

  useEffect(() => {
    if (activeThread && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeThread?.chatKey, activeThread?.messages.length]);

  const activeDeviceObj = useMemo(
    () => devices.find((d) => d.sessionId === selectedSessionId) || null,
    [devices, selectedSessionId]
  );

  const handleLoadGroupsForCompose = async () => {
    if (!isWAGate) return;
    setIsLoadingGroups(true);
    const res = await fetchWAGateGroups(gasUrl, selectedSessionId || '', adminToken);
    setIsLoadingGroups(false);
    if (res.status === 'success' && res.data) {
      setComposeGroups(res.data.groups || []);
      if (res.data.groups.length === 0) {
        onNotify('info', 'Belum ada grup ditemukan pada perangkat ini.');
      }
    } else {
      onNotify('error', 'Gagal memuat daftar grup WA', res.message);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread) return;
    const text = replyText.trim();
    const mediaUrl = attachQris && config.qrisUrl ? config.qrisUrl : undefined;
    if (!text && !mediaUrl) return;

    const targetSession = selectedSessionId || activeThread.sessionId || undefined;
    setIsSending(true);
    const res = await sendWaChatMessage(
      gasUrl,
      {
        sessionId: targetSession,
        deviceName: activeDeviceObj?.deviceName || activeThread.deviceName,
        to: activeThread.isGroup ? activeThread.chatJid : activeThread.noWa,
        isGroup: activeThread.isGroup,
        message: text,
        mediaUrl,
        tagAll: activeThread.isGroup && groupTagAll,
        contactName: activeThread.contactName,
      },
      adminToken
    );
    setIsSending(false);

    if (res.status === 'success' && res.data?.message) {
      const created = res.data.message;
      setMessages((prev) => [...prev, created]);
      setReplyText('');
      setAttachQris(false);
      setGroupTagAll(false);
    } else {
      onNotify('error', 'Gagal mengirim pesan', res.message);
    }
  };

  const handleSendCompose = async (e: React.FormEvent) => {
    e.preventDefault();
    let targetTo = '';
    let targetName = '';
    let isGroup = false;

    if (composeTargetType === 'donor') {
      const donor = donaturList.find((d) => d.idDonatur === composeSelectedDonorId);
      if (!donor) {
        onNotify('error', 'Pilih donatur tujuan terlebih dahulu.');
        return;
      }
      targetTo = donor.noWa;
      targetName = donor.namaLengkap;
    } else if (composeTargetType === 'manual') {
      if (!composeManualPhone.trim()) {
        onNotify('error', 'Masukkan nomor WA tujuan (628... atau 08...).');
        return;
      }
      targetTo = composeManualPhone.trim();
      targetName = composeManualName.trim() || composeManualPhone.trim();
    } else {
      const grp = composeGroups.find((g) => g.id === composeSelectedGroupId);
      if (!composeSelectedGroupId.trim()) {
        onNotify('error', 'Pilih Grup WA tujuan terlebih dahulu.');
        return;
      }
      targetTo = composeSelectedGroupId.trim();
      targetName = grp?.subject || composeSelectedGroupId.trim();
      isGroup = true;
    }

    const msg = composeMessage.trim();
    const mediaUrl = composeAttachQris && config.qrisUrl ? config.qrisUrl : undefined;
    if (!msg && !mediaUrl) {
      onNotify('error', 'Isi pesan tidak boleh kosong.');
      return;
    }

    setIsSending(true);
    const res = await sendWaChatMessage(
      gasUrl,
      {
        sessionId: isWAGate ? selectedSessionId || undefined : undefined,
        deviceName: activeDeviceObj?.deviceName,
        to: targetTo,
        isGroup,
        message: msg,
        mediaUrl,
        tagAll: isGroup && composeTagAll,
        contactName: targetName,
      },
      adminToken
    );
    setIsSending(false);

    if (res.status === 'success' && res.data?.message) {
      const created = res.data.message;
      setMessages((prev) => [...prev, created]);
      setActiveThreadKey(created.chatJid || created.noWa);
      setIsComposeOpen(false);
      setComposeMessage('');
      setComposeAttachQris(false);
      setComposeTagAll(false);
      onNotify('success', 'Pesan WA terkirim!', `Terkirim ke ${targetName}.`);
    } else {
      onNotify('error', 'Gagal mengirim pesan WA', res.message);
    }
  };

  const filteredComposeDonors = useMemo(() => {
    const q = composeDonorSearch.trim().toLowerCase();
    const base = donaturList.filter((d) => d.noWa);
    if (!q) return base.slice(0, 40);
    return base
      .filter(
        (d) =>
          d.namaLengkap.toLowerCase().includes(q) ||
          d.noWa.toLowerCase().includes(q) ||
          d.idDonatur.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [donaturList, composeDonorSearch]);

  return (
    <div className="space-y-4">
      {/* Top Toolbar: Device Selector + Auto Refresh + Kirim Pesan Baru */}
      <div className="glass-surface rounded-2xl border border-slate-200/80 dark:border-slate-700/80 p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 shrink-0">
            <MessageCircle className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
              Obrolan WA &amp; Kirim Pesan Langsung
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {isWAGate
                ? 'Pantau pesan masuk & balas langsung melalui perangkat WhatsApp terhubung.'
                : 'Kirim pesan langsung ke donatur & pantau riwayat percakapan.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isWAGate && (
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5">
              <Smartphone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <select
                value={filterSessionId}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setFilterSessionId(nextVal);
                  if (nextVal) setSelectedSessionId(nextVal);
                }}
                aria-label="Filter Perangkat WA"
                className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none max-w-[205px]"
              >
                {devices.length === 0 ? (
                  <option value="">
                    {isLoadingDevices ? 'Memuat perangkat...' : 'Belum ada perangkat'}
                  </option>
                ) : (
                  <>
                    <option value="">Semua Perangkat ({devices.length})</option>
                    {devices.map((d) => (
                      <option key={d.sessionId} value={d.sessionId}>
                        {d.deviceName || d.sessionId}{' '}
                        {d.status === 'connected' ? '● Aktif' : '○ Offline'}
                      </option>
                    ))}
                  </>
                )}
              </select>
              <button
                type="button"
                disabled={isLoadingDevices}
                onClick={() => void onRefreshDevices(true)}
                title="Muat ulang perangkat"
                className="text-slate-400 hover:text-emerald-600 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${isLoadingDevices ? 'animate-spin' : ''}`} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
              autoRefresh
                ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Radio className={`h-3.5 w-3.5 ${autoRefresh ? 'animate-pulse' : ''}`} />
            <span>{autoRefresh ? 'Live 8 dtk' : 'Manual'}</span>
          </button>

          <button
            type="button"
            disabled={isLoadingChats}
            onClick={() => void loadChats(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingChats ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsComposeOpen(true);
              if (isWAGate && composeGroups.length === 0 && selectedSessionId) {
                void handleLoadGroupsForCompose();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 shadow-sm cursor-pointer"
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span>Kirim Pesan Baru</span>
          </button>
        </div>
      </div>

      {/* Banner Status Perangkat & Sinkronisasi Pesan Masuk */}
      {isWAGate && (devicesError || devices.length === 0) && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/75 dark:bg-amber-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-900 dark:text-amber-200 safe-wrap">
              {devicesError
                ? isSuperAdmin
                  ? `Gagal membaca perangkat WAGate: ${devicesError}`
                  : 'Perangkat WhatsApp belum dapat dimuat saat ini. Klik Muat Ulang atau periksa di menu Perangkat WA.'
                : isSuperAdmin
                ? 'Belum ada perangkat WAGate yang terbaca. Pastikan Token Aplikasi di menu Perangkat WA memakai cakupan "Bebas (Semua Perangkat)".'
                : 'Belum ada perangkat WhatsApp yang terbaca. Klik Muat Ulang atau periksa status perangkat di menu Perangkat WA.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isLoadingDevices}
              onClick={() => void onRefreshDevices(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingDevices ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
            {onGoToPerangkatWa && (
              <button
                type="button"
                onClick={onGoToPerangkatWa}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Buka Perangkat WA</span>
              </button>
            )}
          </div>
        </div>
      )}

      {isWAGate && isSuperAdmin && devices.length > 0 && threads.length <= 1 && (
        <div className="rounded-2xl border border-sky-200 dark:border-sky-800/80 bg-sky-50/70 dark:bg-sky-950/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            <p className="text-xs text-sky-900 dark:text-sky-200 safe-wrap">
              <strong>Info Obrolan Real-Time:</strong> Riwayat chat lama di HP tidak ditarik otomatis
              oleh WAGate. Pesan baru yang masuk akan tampil otomatis di sini setelah{' '}
              <strong>Webhook Obrolan WA</strong> diaktifkan.
            </p>
          </div>
          <button
            type="button"
            disabled={isActivatingWebhook}
            onClick={() => void handleQuickRegisterWebhook()}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            {isActivatingWebhook ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Link2 className="h-3.5 w-3.5" />
            )}
            <span>Aktifkan Webhook Obrolan WA</span>
          </button>
        </div>
      )}

      {/* Split-Pane Live Chat Workspace */}
      <div className="glass-surface rounded-2xl border border-slate-200/80 dark:border-slate-700/80 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px] max-h-[72vh]">
        {/* Left Pane: Daftar Obrolan */}
        <div
          className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-700/80 flex flex-col min-h-0 ${
            activeThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-3 border-b border-slate-200/80 dark:border-slate-700/80 space-y-2.5 bg-slate-50/70 dark:bg-slate-900/50">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nama, nomor WA, atau isi pesan..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: `Semua (${threads.length})` },
                  { id: 'donor', label: 'Donatur' },
                  { id: 'incoming', label: 'Pesan Masuk' },
                  { id: 'group', label: 'Grup' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    filterMode === tab.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {isLoadingChats && threads.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                <span>Memuat obrolan...</span>
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2">
                <MessageCircle className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  Belum ada percakapan ditemukan
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isSuperAdmin ? (
                    <>
                      Klik <strong>Kirim Pesan Baru</strong> untuk memulai chat, atau aktifkan
                      Webhook di menu <strong>Perangkat WA</strong> agar pesan masuk tampil otomatis
                      di sini.
                    </>
                  ) : (
                    <>
                      Klik <strong>Kirim Pesan Baru</strong> untuk memulai percakapan dengan donatur
                      atau grup WhatsApp.
                    </>
                  )}
                </p>
              </div>
            ) : (
              filteredThreads.map((t) => {
                const isSelected = activeThreadKey === t.chatKey;
                return (
                  <button
                    key={t.chatKey}
                    type="button"
                    onClick={() => setActiveThreadKey(t.chatKey)}
                    className={`w-full text-left px-3.5 py-3 transition-colors flex items-start gap-2.5 cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border-l-2 border-emerald-600'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div
                      className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 font-bold text-xs ${
                        t.isGroup
                          ? 'bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300'
                          : t.matchedDonor
                          ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t.isGroup ? <Users className="h-4 w-4" /> : <User className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">
                          {t.contactName}
                        </p>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                          {formatShortTime(t.lastMessage.waktu)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        {t.matchedDonor && (
                          <span className="rounded bg-emerald-100 dark:bg-emerald-950 px-1.5 py-0.2 text-[9px] font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                            Donatur
                          </span>
                        )}
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {t.lastMessage.direction === 'out' ? 'Anda: ' : ''}
                          {t.lastMessage.text}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Isi Percakapan & Balasan */}
        <div
          className={`lg:col-span-8 flex flex-col min-h-0 bg-slate-50/40 dark:bg-slate-950/30 ${
            activeThread ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!activeThread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2.5">
              <div className="h-14 w-14 rounded-2xl bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <MessageCircle className="h-7 w-7" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                Pilih Obrolan untuk Mulai Membalas
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                Pilih kontak di sebelah kiri untuk membaca riwayat pesan dan membalas secara
                langsung, atau klik <strong>Kirim Pesan Baru</strong>.
              </p>
            </div>
          ) : (
            <>
              {/* Header Percakapan Aktif */}
              <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveThreadKey('')}
                    className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label="Kembali ke daftar obrolan"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                        {activeThread.contactName}
                      </p>
                      {activeThread.matchedDonor && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>
                            {activeThread.matchedDonor.idDonatur} ·{' '}
                            {formatRupiah(activeThread.matchedDonor.nominalKomitmen)}/bln
                          </span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {activeThread.isGroup ? activeThread.chatJid : `+${activeThread.noWa}`}
                      {activeThread.deviceName ? ` · Perangkat: ${activeThread.deviceName}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              {/* Bubble Pesan */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {activeThread.messages.map((m) => {
                  const isOut = m.direction === 'out';
                  return (
                    <div
                      key={m.idPesan}
                      className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[82%] sm:max-w-[74%] rounded-2xl px-3.5 py-2.5 shadow-sm space-y-1 ${
                          isOut
                            ? 'bg-emerald-600 text-white rounded-br-sm'
                            : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 rounded-bl-sm'
                        }`}
                      >
                        {!isOut && activeThread.isGroup && (m.sentBy || m.contactName) && (
                          <p className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                            {m.sentBy || m.contactName}
                          </p>
                        )}
                        {m.mediaUrl && (
                          <div
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold ${
                              isOut
                                ? 'bg-white/15 text-white'
                                : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200'
                            }`}
                          >
                            <ImageIcon className="h-3 w-3" />
                            <span>Lampiran Media / QRIS</span>
                          </div>
                        )}
                        <p className="text-xs whitespace-pre-wrap break-words leading-relaxed">
                          {m.text}
                        </p>
                        <div
                          className={`flex items-center justify-end gap-1.5 text-[10px] tabular-nums ${
                            isOut ? 'text-emerald-100/90' : 'text-slate-400'
                          }`}
                        >
                          {isOut && m.sentBy && <span>{m.sentBy} ·</span>}
                          <span>{formatShortTime(m.waktu)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>

              {/* Composer Balasan */}
              <form
                onSubmit={handleSendReply}
                className="p-3 border-t border-slate-200/80 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/85 space-y-2"
              >
                <div className="flex flex-wrap items-center gap-2">
                  {config.qrisUrl && (
                    <button
                      type="button"
                      onClick={() => setAttachQris((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        attachQris
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      <span>{attachQris ? 'QRIS Dilampirkan' : '+ Lampirkan QRIS'}</span>
                    </button>
                  )}
                  {activeThread.isGroup && isWAGate && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={groupTagAll}
                        onChange={(e) => setGroupTagAll(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>Sebut Semua Anggota (Tag All)</span>
                    </label>
                  )}
                </div>

                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendReply(e);
                      }
                    }}
                    placeholder="Ketik balasan pesan WA... (Enter kirim, Shift+Enter baris baru)"
                    className="flex-1 resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isSending || (!replyText.trim() && !attachQris)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    {isSending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span className="hidden sm:inline">Kirim</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Modal Kirim Pesan Baru */}
      {isComposeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSendCompose}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                Kirim Pesan WhatsApp Langsung
              </h3>
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isWAGate && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Perangkat WA Pengirim
                </label>
                <select
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {devices.length === 0 ? (
                    <option value="">Belum ada perangkat WA</option>
                  ) : (
                    devices.map((d) => (
                      <option key={d.sessionId} value={d.sessionId}>
                        {d.deviceName || d.sessionId}{' '}
                        {d.phoneNumber ? `(+${d.phoneNumber})` : ''} —{' '}
                        {d.status === 'connected' ? 'Terhubung' : d.status}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            {/* Pilih Jenis Penerima */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              {(
                [
                  { id: 'donor', label: 'Donatur Tetap' },
                  { id: 'manual', label: 'Nomor WA Bebas' },
                  { id: 'group', label: 'Grup WA' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setComposeTargetType(tab.id);
                    if (tab.id === 'group' && isWAGate && composeGroups.length === 0) {
                      void handleLoadGroupsForCompose();
                    }
                  }}
                  className={`rounded-lg py-1.5 text-xs font-bold cursor-pointer transition-all ${
                    composeTargetType === tab.id
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {composeTargetType === 'donor' && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={composeDonorSearch}
                  onChange={(e) => setComposeDonorSearch(e.target.value)}
                  placeholder="Cari nama atau nomor WA donatur..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
                <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredComposeDonors.map((d) => (
                    <button
                      key={d.idDonatur}
                      type="button"
                      onClick={() => setComposeSelectedDonorId(d.idDonatur)}
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 cursor-pointer ${
                        composeSelectedDonorId === d.idDonatur
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 font-bold text-emerald-900 dark:text-emerald-100'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <span className="truncate">
                        {d.namaLengkap} <span className="text-slate-400">({d.idDonatur})</span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        {d.noWa}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {composeTargetType === 'manual' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Nomor WA Tujuan
                  </label>
                  <input
                    type="tel"
                    value={composeManualPhone}
                    onChange={(e) => setComposeManualPhone(e.target.value)}
                    placeholder="6281234567890 / 0812..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Nama Kontak (Opsional)
                  </label>
                  <input
                    type="text"
                    value={composeManualName}
                    onChange={(e) => setComposeManualName(e.target.value)}
                    placeholder="Bapak / Ibu..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {composeTargetType === 'group' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Pilih Grup WA Tujuan
                  </label>
                  {isWAGate && (
                    <button
                      type="button"
                      disabled={isLoadingGroups}
                      onClick={() => void handleLoadGroupsForCompose()}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${isLoadingGroups ? 'animate-spin' : ''}`}
                      />
                      <span>Muat Grup dari WAGate</span>
                    </button>
                  )}
                </div>
                {composeGroups.length > 0 ? (
                  <select
                    value={composeSelectedGroupId}
                    onChange={(e) => setComposeSelectedGroupId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">-- Pilih Grup WA ({composeGroups.length}) --</option>
                    {composeGroups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.subject} ({g.size} anggota)
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={composeSelectedGroupId}
                    onChange={(e) => setComposeSelectedGroupId(e.target.value)}
                    placeholder="Masukkan ID Grup WA (contoh: 120363xxxx@g.us)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                )}
                {isWAGate && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={composeTagAll}
                      onChange={(e) => setComposeTagAll(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    <span>Sebut semua anggota grup (Tag All)</span>
                  </label>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Isi Pesan
              </label>
              <textarea
                rows={4}
                value={composeMessage}
                onChange={(e) => setComposeMessage(e.target.value)}
                placeholder="Assalamu'alaikum warahmatullahi wabarakatuh..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {config.qrisUrl && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={composeAttachQris}
                  onChange={(e) => setComposeAttachQris(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                <span>Lampirkan gambar QRIS resmi lembaga</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {isSending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Kirim Pesan Sekarang</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
