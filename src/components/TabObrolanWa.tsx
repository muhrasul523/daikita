import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronDown,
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
  trailingIncomingCount: number;
}

const AVATAR_TONES = [
  'bg-emerald-600/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  'bg-sky-600/15 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
  'bg-teal-600/15 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300',
  'bg-amber-600/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  'bg-indigo-600/15 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
  'bg-rose-600/15 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
];

function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function getInitials(name: string): string {
  const clean = String(name || '').trim();
  if (!clean) return 'WA';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function normalizePhoneDigits(raw: string): string {
  const check = validateAndNormalizeWA(raw || '');
  if (check.valid) return check.normalized;
  return String(raw || '').replace(/\D/g, '');
}

function parseDatePart(waktu: string): { datePart: string; timePart: string } {
  const s = String(waktu || '').trim();
  if (!s) return { datePart: '', timePart: '' };
  const parts = s.split(/\s+/);
  if (parts.length >= 2) {
    return { datePart: parts[0], timePart: parts[1].slice(0, 5) };
  }
  return { datePart: '', timePart: s.slice(0, 16) };
}

function formatThreadTimeLabel(waktu: string): string {
  const { datePart, timePart } = parseDatePart(waktu);
  if (!datePart) return timePart;
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  if (datePart === todayStr) return timePart;
  if (datePart.startsWith('1970-')) return timePart;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!m) return timePart || datePart;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  return `${Number(m[3])} ${months[monthIdx]}`;
}

function formatDayDivider(waktu: string): string {
  const { datePart } = parseDatePart(waktu);
  if (!datePart || datePart.startsWith('1970-')) return 'Riwayat Pesan';
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const yesterday = new Date(now.getTime() - 86400000);
  const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(yesterday.getDate()).padStart(2, '0')}`;
  if (datePart === todayStr) return 'Hari Ini';
  if (datePart === yesterdayStr) return 'Kemarin';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!m) return datePart;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  return `${Number(m[3])} ${months[monthIdx]} ${m[1]}`;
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
  const [isDeviceDropdownOpen, setIsDeviceDropdownOpen] = useState(false);
  // Perangkat aktif yang dipakai untuk mengirim balasan / pesan baru
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [messages, setMessages] = useState<WaChatMessage[]>([]);
  const [groupNameMap, setGroupNameMap] = useState<Record<string, string>>({});
  const [isLoadingChats, setIsLoadingChats] = useState(false);
  const [isActivatingWebhook, setIsActivatingWebhook] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'incoming' | 'donor' | 'group'>('all');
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
  const deviceDropdownRef = useRef<HTMLDivElement | null>(null);
  const triedInitialDeviceRefreshRef = useRef(false);
  const fetchedGroupsForSessionRef = useRef<Set<string>>(new Set());

  // Tutup dropdown perangkat saat klik di luar
  useEffect(() => {
    if (!isDeviceDropdownOpen) return;
    const handleClickOutside = (ev: MouseEvent) => {
      if (deviceDropdownRef.current && !deviceDropdownRef.current.contains(ev.target as Node)) {
        setIsDeviceDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isDeviceDropdownOpen]);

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

  // Tarik nama asli Grup WA di latar belakang agar chat grup tidak hanya tampil "Grup WA"
  useEffect(() => {
    if (!isWAGate || connectedDevices.length === 0 || !gasUrl.trim()) return;
    const targetDev =
      connectedDevices.find((d) => d.sessionId === (filterSessionId || selectedSessionId)) ||
      connectedDevices[0];
    if (!targetDev || fetchedGroupsForSessionRef.current.has(targetDev.sessionId)) return;
    fetchedGroupsForSessionRef.current.add(targetDev.sessionId);

    void fetchWAGateGroups(gasUrl, targetDev.sessionId, adminToken).then((res) => {
      if (res.status === 'success' && res.data?.groups?.length) {
        const nextMap: Record<string, string> = {};
        for (const g of res.data.groups) {
          if (g.id && g.subject) {
            nextMap[g.id] = g.subject;
          }
        }
        setGroupNameMap((prev) => ({ ...prev, ...nextMap }));
        setComposeGroups((prev) => (prev.length > 0 ? prev : res.data!.groups));
      }
    });
  }, [isWAGate, connectedDevices, filterSessionId, selectedSessionId, gasUrl, adminToken]);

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
      const resolvedGroupName = msg.isGroup ? groupNameMap[msg.chatJid] || '' : '';
      const cleanMsgContact =
        msg.contactName && msg.contactName !== 'Grup WA' ? msg.contactName : '';

      if (!existing) {
        map.set(key, {
          chatKey: key,
          chatJid: msg.chatJid || key,
          noWa: msg.noWa || key,
          contactName:
            matchedDonor?.namaLengkap ||
            resolvedGroupName ||
            cleanMsgContact ||
            (msg.isGroup ? 'Grup WhatsApp' : msg.noWa || 'Kontak WA'),
          isGroup: msg.isGroup,
          sessionId: msg.sessionId,
          deviceName: msg.deviceName || msg.sessionId,
          lastMessage: msg,
          messages: [msg],
          matchedDonor,
          trailingIncomingCount: msg.direction === 'in' ? 1 : 0,
        });
      } else {
        existing.messages.push(msg);
        existing.lastMessage = msg;
        if (msg.direction === 'in') {
          existing.trailingIncomingCount += 1;
        } else {
          existing.trailingIncomingCount = 0;
        }
        if (resolvedGroupName) {
          existing.contactName = resolvedGroupName;
        } else if (!existing.matchedDonor && matchedDonor) {
          existing.matchedDonor = matchedDonor;
          existing.contactName = matchedDonor.namaLengkap;
        } else if (
          !existing.matchedDonor &&
          cleanMsgContact &&
          cleanMsgContact !== msg.noWa &&
          (existing.contactName === existing.noWa || existing.contactName === 'Grup WhatsApp')
        ) {
          existing.contactName = cleanMsgContact;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      String(b.lastMessage.waktu || '').localeCompare(String(a.lastMessage.waktu || ''))
    );
  }, [messages, donorByPhoneMap, groupNameMap]);

  const counts = useMemo(() => {
    let incoming = 0;
    let donor = 0;
    let group = 0;
    for (const t of threads) {
      if (t.lastMessage.direction === 'in') incoming += 1;
      if (t.matchedDonor) donor += 1;
      if (t.isGroup) group += 1;
    }
    return { all: threads.length, incoming, donor, group };
  }, [threads]);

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

  // Jika memilih thread yang punya sessionId aktif, sinkronkan perangkat pengirim
  useEffect(() => {
    if (!activeThread || !isWAGate) return;
    if (
      activeThread.sessionId &&
      connectedDevices.some((d) => d.sessionId === activeThread.sessionId)
    ) {
      setSelectedSessionId(activeThread.sessionId);
    }
  }, [activeThread?.chatKey, activeThread?.sessionId, isWAGate, connectedDevices]);

  useEffect(() => {
    if (activeThread && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeThread?.chatKey, activeThread?.messages.length]);

  const activeDeviceObj = useMemo(
    () => devices.find((d) => d.sessionId === selectedSessionId) || null,
    [devices, selectedSessionId]
  );

  const filterDeviceObj = useMemo(
    () => devices.find((d) => d.sessionId === filterSessionId) || null,
    [devices, filterSessionId]
  );

  const handleLoadGroupsForCompose = async () => {
    if (!isWAGate) return;
    setIsLoadingGroups(true);
    const res = await fetchWAGateGroups(gasUrl, selectedSessionId || '', adminToken);
    setIsLoadingGroups(false);
    if (res.status === 'success' && res.data) {
      setComposeGroups(res.data.groups || []);
      const nextMap: Record<string, string> = {};
      for (const g of res.data.groups || []) {
        if (g.id && g.subject) nextMap[g.id] = g.subject;
      }
      setGroupNameMap((prev) => ({ ...prev, ...nextMap }));
      if (res.data.groups.length === 0) {
        onNotify('info', 'Belum ada grup ditemukan pada perangkat ini.');
      }
    } else {
      onNotify('error', 'Gagal memuat daftar grup WA', res.message);
    }
  };

  const handleOpenComposeModal = () => {
    setIsComposeOpen(true);
    if (isWAGate && composeGroups.length === 0 && (selectedSessionId || connectedDevices[0])) {
      void handleLoadGroupsForCompose();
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
    <div className="space-y-3">
      {/* Banner Peringatan hanya muncul jika ada kendala perangkat */}
      {isWAGate && (devicesError || devices.length === 0) && (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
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

      {/* Bantuan cepat aktivasi Webhook khusus Super Admin jika chat masih kosong */}
      {isWAGate && isSuperAdmin && devices.length > 0 && threads.length === 0 && (
        <div className="rounded-2xl border border-sky-200 dark:border-sky-800/80 bg-sky-50/75 dark:bg-sky-950/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            <p className="text-xs text-sky-900 dark:text-sky-200 safe-wrap">
              <strong>Info Obrolan Real-Time:</strong> Riwayat chat lama di HP tidak ditarik otomatis.
              Pesan baru akan langsung tampil di sini setelah <strong>Webhook Obrolan WA</strong>{' '}
              diaktifkan.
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

      {/* Ruang Kerja Obrolan WA Bergaya WAGate / WhatsApp Web */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0c161c] shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 h-[calc(100vh-160px)] min-h-[560px]">
        {/* Panel Kiri: Perangkat Aktif + Pencarian + Daftar Obrolan */}
        <div
          className={`lg:col-span-4 xl:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 flex flex-col min-h-0 bg-white dark:bg-[#0e1a21] ${
            activeThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Header Panel Kiri (seperti WAGate) */}
          <div className="p-3.5 border-b border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                  {isWAGate ? 'Perangkat Aktif' : 'Obrolan WA'}
                </span>
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    !isWAGate || connectedDevices.length > 0
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setAutoRefresh((v) => !v)}
                  title={autoRefresh ? 'Pembaruan otomatis aktif (tiap 8 detik)' : 'Pembaruan manual'}
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                    autoRefresh
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                  }`}
                >
                  <Radio className={`h-3 w-3 ${autoRefresh ? 'animate-pulse' : ''}`} />
                  <span>{autoRefresh ? 'Live' : 'Manual'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleOpenComposeModal}
                  title="Mulai Obrolan Baru"
                  className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={isLoadingChats}
                  onClick={() => {
                    void loadChats(false);
                    if (isWAGate) void onRefreshDevices(false);
                  }}
                  title="Segarkan Obrolan & Perangkat"
                  className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-4 w-4 ${isLoadingChats ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Pemilih Perangkat Kustom (Kontras sempurna di Light & Dark Mode) */}
            {isWAGate && (
              <div ref={deviceDropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsDeviceDropdownOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700/90 bg-slate-50 dark:bg-[#091318] px-3 py-2.5 text-left text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-emerald-500/70 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        filterDeviceObj
                          ? filterDeviceObj.status === 'connected'
                            ? 'bg-emerald-500'
                            : 'bg-amber-400'
                          : connectedDevices.length > 0
                          ? 'bg-emerald-500'
                          : 'bg-slate-400'
                      }`}
                    />
                    <span className="truncate">
                      {devices.length === 0
                        ? isLoadingDevices
                          ? 'Memuat perangkat...'
                          : 'Belum ada perangkat'
                        : filterDeviceObj
                        ? `${filterDeviceObj.deviceName || filterDeviceObj.sessionId}${
                            filterDeviceObj.phoneNumber ? ` — ${filterDeviceObj.phoneNumber}` : ''
                          }`
                        : `Semua Perangkat (${devices.length}) · ${connectedDevices.length} Aktif`}
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                      isDeviceDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isDeviceDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#112029] shadow-xl py-1.5 max-h-64 overflow-y-auto clean-scroll">
                    <button
                      type="button"
                      onClick={() => {
                        setFilterSessionId('');
                        setIsDeviceDropdownOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        filterSessionId === ''
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span className="truncate">Semua Perangkat ({devices.length})</span>
                      {filterSessionId === '' && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>

                    {devices.map((d) => {
                      const isPicked = filterSessionId === d.sessionId;
                      const isOnline = d.status === 'connected';
                      return (
                        <button
                          key={d.sessionId}
                          type="button"
                          onClick={() => {
                            setFilterSessionId(d.sessionId);
                            setSelectedSessionId(d.sessionId);
                            setIsDeviceDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isPicked
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <span
                              className={`h-2 w-2 rounded-full shrink-0 ${
                                isOnline ? 'bg-emerald-500' : 'bg-amber-400'
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold">
                                {d.deviceName || d.sessionId}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate tabular-nums">
                                {d.phoneNumber ? `+${d.phoneNumber}` : 'Belum tertaut nomor'} ·{' '}
                                {isOnline ? 'Aktif' : 'Belum terhubung'}
                              </p>
                            </div>
                          </div>
                          {isPicked && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      );
                    })}

                    <div className="mt-1 pt-1 border-t border-slate-100 dark:border-slate-800 px-2 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        disabled={isLoadingDevices}
                        onClick={() => {
                          setIsDeviceDropdownOpen(false);
                          void onRefreshDevices(true);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <RefreshCw className={`h-3 w-3 ${isLoadingDevices ? 'animate-spin' : ''}`} />
                        <span>Muat Ulang</span>
                      </button>
                      {onGoToPerangkatWa && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsDeviceDropdownOpen(false);
                            onGoToPerangkatWa();
                          }}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
                        >
                          <Smartphone className="h-3 w-3" />
                          <span>Kelola Perangkat</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Kotak Pencarian */}
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nama, nomor, atau pesan..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#091318] pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Filter Kategori Obrolan */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 clean-scroll">
              {(
                [
                  { id: 'all', label: `Semua (${counts.all})` },
                  { id: 'incoming', label: `Masuk (${counts.incoming})` },
                  { id: 'donor', label: `Donatur (${counts.donor})` },
                  { id: 'group', label: `Grup (${counts.group})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors tabular-nums ${
                    filterMode === tab.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700/80'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Daftar Percakapan */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 clean-scroll">
            {isLoadingChats && threads.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                <span>Memuat obrolan WhatsApp...</span>
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="py-14 px-5 text-center space-y-2.5">
                <div className="h-11 w-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Belum ada obrolan ditemukan
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Mulai percakapan baru dengan donatur atau tunggu pesan masuk dari WhatsApp.
                </p>
                <button
                  type="button"
                  onClick={handleOpenComposeModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  <span>Mulai Obrolan Baru</span>
                </button>
              </div>
            ) : (
              filteredThreads.map((t) => {
                const isSelected = activeThreadKey === t.chatKey;
                const isIncomingLatest = t.lastMessage.direction === 'in';
                const tone = getAvatarTone(t.chatKey);
                const groupSenderPrefix =
                  t.isGroup && isIncomingLatest && t.lastMessage.sentBy
                    ? `${t.lastMessage.sentBy}: `
                    : '';

                return (
                  <button
                    key={t.chatKey}
                    type="button"
                    onClick={() => setActiveThreadKey(t.chatKey)}
                    className={`w-full text-left px-3.5 py-3 transition-colors flex items-center gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/45'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/45'
                    }`}
                  >
                    <div
                      className={`h-11 w-11 rounded-full flex items-center justify-center shrink-0 font-extrabold text-xs ${tone}`}
                    >
                      {t.isGroup ? (
                        <Users className="h-4.5 w-4.5" />
                      ) : (
                        <span>{getInitials(t.contactName)}</span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13px] font-bold text-slate-900 dark:text-slate-100 truncate">
                          {t.contactName}
                        </p>
                        <span
                          className={`text-[11px] shrink-0 tabular-nums font-medium ${
                            isIncomingLatest && !isSelected
                              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {formatThreadTimeLabel(t.lastMessage.waktu)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 min-w-0">
                          {!isIncomingLatest && (
                            <CheckCheck className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                          )}
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {groupSenderPrefix}
                            {t.lastMessage.text}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {t.matchedDonor && (
                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                              Donatur
                            </span>
                          )}
                          {t.trailingIncomingCount > 0 && !isSelected && (
                            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                              {t.trailingIncomingCount > 99 ? '99+' : t.trailingIncomingCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Panel Kanan: Kanvas Obrolan WA */}
        <div
          className={`lg:col-span-8 xl:col-span-8 flex flex-col min-h-0 wa-chat-pattern ${
            activeThread ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!activeThread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
              <div className="h-14 w-14 rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/20 flex items-center justify-center">
                <MessageCircle className="h-7 w-7" />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  Obrolan WA {config.appBrandName || 'DAIKITA'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Pilih salah satu obrolan di sebelah kiri untuk membaca dan membalas pesan secara
                  langsung, atau mulai percakapan baru ke donatur maupun grup WhatsApp.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenComposeModal}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 shadow-sm transition-colors cursor-pointer"
              >
                <MessageSquarePlus className="h-4 w-4" />
                <span>Mulai Obrolan Baru</span>
              </button>
            </div>
          ) : (
            <>
              {/* Header Percakapan Aktif */}
              <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0e1a21]/95 backdrop-blur-sm flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveThreadKey('')}
                    className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label="Kembali ke daftar obrolan"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div
                    className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 font-extrabold text-xs ${getAvatarTone(
                      activeThread.chatKey
                    )}`}
                  >
                    {activeThread.isGroup ? (
                      <Users className="h-4 w-4" />
                    ) : (
                      <span>{getInitials(activeThread.contactName)}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                      {activeThread.contactName}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums truncate">
                        {activeThread.isGroup ? 'Grup WhatsApp' : `+${activeThread.noWa}`}
                      </span>
                      {activeThread.matchedDonor && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {activeThread.matchedDonor.idDonatur} ({formatRupiah(activeThread.matchedDonor.nominalKomitmen)}/bln)
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Pilihan Perangkat Pengirim Balasan */}
                {isWAGate && devices.length > 0 && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hidden sm:inline">
                      Balas via:
                    </span>
                    <select
                      value={selectedSessionId}
                      onChange={(e) => setSelectedSessionId(e.target.value)}
                      aria-label="Pilih perangkat untuk membalas"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091318] px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none max-w-[190px]"
                    >
                      {devices.map((d) => (
                        <option key={d.sessionId} value={d.sessionId}>
                          {d.deviceName || d.sessionId} ({d.status === 'connected' ? 'Aktif' : 'Offline'})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Daftar Bubble Pesan dengan Pemisah Tanggal */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2 clean-scroll">
                {activeThread.messages.map((m, idx) => {
                  const isOut = m.direction === 'out';
                  const currentDay = formatDayDivider(m.waktu);
                  const prevDay =
                    idx > 0 ? formatDayDivider(activeThread.messages[idx - 1].waktu) : '';
                  const showDivider = idx === 0 || currentDay !== prevDay;
                  const { timePart } = parseDatePart(m.waktu);

                  return (
                    <React.Fragment key={m.idPesan}>
                      {showDivider && (
                        <div className="flex justify-center py-2">
                          <span className="rounded-lg bg-white/90 dark:bg-[#112029]/95 border border-slate-200/80 dark:border-slate-800 px-3 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 shadow-xs">
                            {currentDay}
                          </span>
                        </div>
                      )}
                      <div className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[84%] sm:max-w-[72%] rounded-2xl px-3.5 py-2.5 shadow-xs space-y-1 ${
                            isOut
                              ? 'bg-emerald-600 dark:bg-emerald-700 text-white rounded-br-sm'
                              : 'bg-white dark:bg-[#13232c] text-slate-900 dark:text-slate-100 border border-slate-200/70 dark:border-slate-800 rounded-bl-sm'
                          }`}
                        >
                          {!isOut && activeThread.isGroup && (m.sentBy || m.contactName) && (
                            <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                              {m.sentBy || m.contactName}
                            </p>
                          )}
                          {m.mediaUrl && (
                            <div
                              className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                                isOut
                                  ? 'bg-white/15 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-200'
                              }`}
                            >
                              <ImageIcon className="h-3.5 w-3.5" />
                              <span>Lampiran Media / QRIS</span>
                            </div>
                          )}
                          <p className="text-[13px] whitespace-pre-wrap break-words leading-relaxed">
                            {m.text}
                          </p>
                          <div
                            className={`flex items-center justify-end gap-1 text-[10px] tabular-nums pt-0.5 ${
                              isOut ? 'text-emerald-100/90' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {isOut && m.sentBy && <span>{m.sentBy} ·</span>}
                            <span>{timePart}</span>
                            {isOut && <CheckCheck className="h-3 w-3" />}
                          </div>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}
                <div ref={chatEndRef} />
              </div>

              {/* Composer Balasan */}
              <form
                onSubmit={handleSendReply}
                className="px-4 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0e1a21]/95 space-y-2"
              >
                {(config.qrisUrl || (activeThread.isGroup && isWAGate)) && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {config.qrisUrl && (
                      <button
                        type="button"
                        onClick={() => setAttachQris((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                          attachQris
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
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
                )}

                <div className="flex items-end gap-2">
                  <textarea
                    rows={1}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendReply(e);
                      }
                    }}
                    placeholder="Ketik pesan... (Enter kirim, Shift+Enter baris baru)"
                    className="flex-1 resize-none rounded-xl border border-slate-200 dark:border-slate-700/90 bg-slate-50 dark:bg-[#091318] px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none min-h-[42px] max-h-28"
                  />
                  <button
                    type="submit"
                    disabled={isSending || (!replyText.trim() && !attachQris)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 h-[42px] text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 shrink-0 transition-colors cursor-pointer"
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

      {/* Modal Mulai Obrolan / Kirim Pesan Baru */}
      {isComposeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSendCompose}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0e1a21] p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto clean-scroll"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                Mulai Obrolan / Kirim Pesan Baru
              </h3>
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#091318] px-3 py-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {devices.length === 0 ? (
                    <option value="">Belum ada perangkat WA</option>
                  ) : (
                    devices.map((d) => (
                      <option key={d.sessionId} value={d.sessionId}>
                        {d.deviceName || d.sessionId}{' '}
                        {d.phoneNumber ? `(+${d.phoneNumber})` : ''} —{' '}
                        {d.status === 'connected' ? 'Terhubung' : 'Belum terhubung'}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            {/* Pilih Jenis Penerima */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 dark:bg-[#091318] p-1">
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
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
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
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091318] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
                <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 clean-scroll">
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
                      <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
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
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091318] px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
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
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091318] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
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
                      <span>Muat Daftar Grup</span>
                    </button>
                  )}
                </div>
                {composeGroups.length > 0 ? (
                  <select
                    value={composeSelectedGroupId}
                    onChange={(e) => setComposeSelectedGroupId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091318] px-3 py-2.5 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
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
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091318] px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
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
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#091318] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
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

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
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
