import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronDown,
  CornerUpLeft,
  Download,
  FileText,
  History,
  Image as ImageIcon,
  Info,
  Loader2,
  MessageCircle,
  MessageSquarePlus,
  MoreVertical,
  Music,
  Pencil,
  Pin,
  PinOff,
  QrCode,
  Radio,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Smile,
  Trash2,
  Users,
  Video,
  VolumeX,
  X,
} from 'lucide-react';
import {
  deleteWAGateChatMessage,
  editWAGateChatMessage,
  fetchWaChats,
  fetchWAGateChatAvatars,
  fetchWAGateChatInfo,
  fetchWAGateChatList,
  fetchWAGateChatMedia,
  fetchWAGateChatMessages,
  fetchWAGateGroups,
  markWAGateChatRead,
  patchWAGateChat,
  reactWAGateChatMessage,
  requestWAGateLoadOlder,
  sendWaChatMessage,
  syncWAGateChatGroups,
} from '../services/api';
import {
  Donatur,
  LembagaConfig,
  WAGateChatCounts,
  WAGateChatFilter,
  WAGateChatInfo,
  WAGateChatItem,
  WAGateChatMediaResult,
  WAGateChatMessageItem,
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

interface LegacyChatThread {
  chatKey: string;
  chatJid: string;
  noWa: string;
  contactName: string;
  avatarUrl?: string;
  isGroup: boolean;
  sessionId: string;
  deviceName: string;
  lastMessage: WaChatMessage;
  messages: WaChatMessage[];
  matchedDonor?: Donatur;
}

const QUICK_REACTIONS = ['👍', '❤️', '😂', '🙏', '🔥', '😮'];
const QUICK_EMOJIS = ['😊', '🙏', '👍', '❤️', '🤲', '✨', '🎉', '📄', '✅', '💚', '🕌', '🌙'];

const AVATAR_TONES = [
  'bg-emerald-600/20 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300',
  'bg-sky-600/20 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300',
  'bg-teal-600/20 text-teal-700 dark:bg-teal-500/25 dark:text-teal-300',
  'bg-amber-600/20 text-amber-800 dark:bg-amber-500/25 dark:text-amber-300',
  'bg-indigo-600/20 text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-300',
  'bg-rose-600/20 text-rose-700 dark:bg-rose-500/25 dark:text-rose-300',
];

const SENDER_NAME_TONES = [
  'text-emerald-600 dark:text-emerald-400',
  'text-sky-600 dark:text-sky-400',
  'text-amber-600 dark:text-amber-400',
  'text-rose-600 dark:text-rose-400',
  'text-violet-600 dark:text-violet-400',
  'text-cyan-600 dark:text-cyan-400',
  'text-orange-600 dark:text-orange-400',
];

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function getAvatarTone(seed: string): string {
  return AVATAR_TONES[hashSeed(seed) % AVATAR_TONES.length];
}

function getSenderNameTone(seed: string): string {
  return SENDER_NAME_TONES[hashSeed(seed) % SENDER_NAME_TONES.length];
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

function getLocalTimezoneShort(): string {
  try {
    const offsetMin = -new Date().getTimezoneOffset();
    if (offsetMin === 420) return 'WIB';
    if (offsetMin === 480) return 'WITA';
    if (offsetMin === 540) return 'WIT';
    const parts = new Intl.DateTimeFormat('id-ID', { timeZoneName: 'short' }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value || '';
  } catch {
    return '';
  }
}

const LOCAL_TZ_LABEL = getLocalTimezoneShort();

function formatLocalTimeOnly(tsMs: number): string {
  if (!tsMs || tsMs <= 0) return '';
  const d = new Date(tsMs);
  if (isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return LOCAL_TZ_LABEL ? `${hh}:${mm} ${LOCAL_TZ_LABEL}` : `${hh}:${mm}`;
}

function getLocalDateKey(tsMs: number): string {
  if (!tsMs || tsMs <= 0) return '';
  const d = new Date(tsMs);
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatChatListTimestamp(tsMs: number): string {
  if (!tsMs || tsMs <= 0) return '';
  const d = new Date(tsMs);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return formatLocalTimeOnly(tsMs);
  }
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function formatDateDividerLabel(tsMs: number): string {
  if (!tsMs || tsMs <= 0) return 'Riwayat Pesan';
  const d = new Date(tsMs);
  if (isNaN(d.getTime())) return 'Riwayat Pesan';
  const now = new Date();
  const todayKey = getLocalDateKey(now.getTime());
  const yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  const yestKey = getLocalDateKey(yest.getTime());
  const curKey = getLocalDateKey(tsMs);
  if (curKey === todayKey) return 'Hari ini';
  if (curKey === yestKey) return 'Kemarin';
  const days = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getMediaTypeLabel(msgType: string): string {
  const t = String(msgType || '').toLowerCase();
  if (t.includes('image') || t.includes('photo')) return 'Foto';
  if (t.includes('sticker')) return 'Stiker';
  if (t.includes('video')) return 'Video';
  if (t.includes('audio') || t.includes('ptt') || t.includes('voice')) return 'Pesan Suara / Audio';
  if (t.includes('document') || t.includes('file')) return 'Dokumen';
  return 'Lampiran Media';
}

function isPreviewableImageType(msgType: string, mime?: string): boolean {
  const t = String(msgType || '').toLowerCase();
  const m = String(mime || '').toLowerCase();
  return t.includes('image') || t.includes('sticker') || m.startsWith('image/');
}

function groupReactions(reactions?: Record<string, string>): Array<{ emoji: string; count: number; byMe: boolean }> {
  if (!reactions || typeof reactions !== 'object') return [];
  const map = new Map<string, { emoji: string; count: number; byMe: boolean }>();
  Object.entries(reactions).forEach(([sender, emoji]) => {
    if (!emoji) return;
    const prev = map.get(emoji) || { emoji, count: 0, byMe: false };
    prev.count += 1;
    if (sender === 'me' || sender === 'self') prev.byMe = true;
    map.set(emoji, prev);
  });
  return Array.from(map.values());
}

/** Render safe WhatsApp text (bold *...*, italic _..._, clickable http(s) links) without raw HTML */
function renderSafeWaText(text: string): React.ReactNode {
  const raw = String(text || '');
  if (!raw) return null;
  const urlRegex = /(https?:\/\/[^\s<>"']+)/g;
  const segments = raw.split(urlRegex);
  return segments.map((seg, idx) => {
    if (/^https?:\/\/[^\s<>"']+$/.test(seg)) {
      return (
        <a
          key={idx}
          href={seg}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-emerald-500/60 hover:text-emerald-600 dark:hover:text-emerald-300 break-all"
        >
          {seg}
        </a>
      );
    }
    const boldParts = seg.split(/(\*[^*\n]{1,300}\*)/g);
    return (
      <React.Fragment key={idx}>
        {boldParts.map((bp, bIdx) => {
          if (bp.startsWith('*') && bp.endsWith('*') && bp.length > 2) {
            return (
              <strong key={bIdx} className="font-semibold">
                {bp.slice(1, -1)}
              </strong>
            );
          }
          const italicParts = bp.split(/(_[^_\n]{1,300}_)/g);
          return (
            <React.Fragment key={bIdx}>
              {italicParts.map((ip, iIdx) => {
                if (ip.startsWith('_') && ip.endsWith('_') && ip.length > 2) {
                  return (
                    <em key={iIdx} className="italic">
                      {ip.slice(1, -1)}
                    </em>
                  );
                }
                return <React.Fragment key={iIdx}>{ip}</React.Fragment>;
              })}
            </React.Fragment>
          );
        })}
      </React.Fragment>
    );
  });
}

const ChatAvatar: React.FC<{
  name: string;
  avatarUrl?: string;
  isGroup?: boolean;
  sizeClass?: string;
  textClass?: string;
}> = ({ name, avatarUrl, isGroup, sizeClass = 'w-11 h-11', textClass = 'text-xs' }) => {
  const [imgBroken, setImgBroken] = useState(false);

  useEffect(() => {
    setImgBroken(false);
  }, [avatarUrl]);

  const safeSrc = avatarUrl && !imgBroken ? avatarUrl : null;
  if (safeSrc) {
    return (
      <img
        src={safeSrc}
        alt={name || 'Profil WA'}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgBroken(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 border border-slate-200/80 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800`}
      />
    );
  }
  return (
    <div
      className={`${sizeClass} rounded-full shrink-0 flex items-center justify-center font-bold ${textClass} ${getAvatarTone(
        name || 'WA'
      )}`}
    >
      {isGroup ? <Users className="w-5 h-5" /> : getInitials(name)}
    </div>
  );
};

export const TabObrolanWa: React.FC<TabObrolanWaProps> = ({
  gasUrl,
  adminToken,
  config,
  donaturList,
  devices,
  devicesError,
  isLoadingDevices,
  onRefreshDevices,
  onGoToPerangkatWa,
  onNotify,
}) => {
  const isWAGate = config.waProvider === 'wagate';

  // ---------------- Device Selection ----------------
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [showDeviceMenu, setShowDeviceMenu] = useState(false);
  const deviceMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isWAGate) return;
    if (devices.length === 0) return;
    setSelectedSessionId((prev) => {
      if (prev && devices.some((d) => d.sessionId === prev)) return prev;
      const defaultDev =
        config.wagateDefaultSessionId &&
        devices.find((d) => d.sessionId === config.wagateDefaultSessionId);
      if (defaultDev) return defaultDev.sessionId;
      const connected = devices.find((d) => d.status === 'connected');
      return connected ? connected.sessionId : devices[0].sessionId;
    });
  }, [isWAGate, devices, config.wagateDefaultSessionId]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (deviceMenuRef.current && !deviceMenuRef.current.contains(e.target as Node)) {
        setShowDeviceMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeDevice = useMemo(
    () => devices.find((d) => d.sessionId === selectedSessionId) || null,
    [devices, selectedSessionId]
  );

  // ---------------- Donor Phone Lookup ----------------
  const donorByPhone = useMemo(() => {
    const map = new Map<string, Donatur>();
    donaturList.forEach((d) => {
      const digits = normalizePhoneDigits(d.noWa);
      if (digits) map.set(digits, d);
    });
    return map;
  }, [donaturList]);

  const matchDonorForChat = useCallback(
    (phoneOrJid: string, isGroup: boolean): Donatur | undefined => {
      if (isGroup) return undefined;
      const raw = String(phoneOrJid || '').split('@')[0];
      const digits = normalizePhoneDigits(raw);
      return digits ? donorByPhone.get(digits) : undefined;
    },
    [donorByPhone]
  );

  // ---------------- WAGate Live Chat State ----------------
  const [chatFilter, setChatFilter] = useState<'all' | 'unread' | 'groups' | 'archived' | 'donatur'>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [chatItems, setChatItems] = useState<WAGateChatItem[]>([]);
  const [chatCounts, setChatCounts] = useState<WAGateChatCounts>({ all: 0, unread: 0, groups: 0, archived: 0 });
  const [chatPage, setChatPage] = useState(1);
  const [hasMoreChats, setHasMoreChats] = useState(false);
  const [isLoadingChats, setIsLoadingChats] = useState(false);
  const [isLoadingMoreChats, setIsLoadingMoreChats] = useState(false);
  const [chatListError, setChatListError] = useState<string | null>(null);
  const [isSyncingGroups, setIsSyncingGroups] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Avatars cache keyed by `${sessionId}:${jid}`
  const [avatarMap, setAvatarMap] = useState<Record<string, string>>({});
  const fetchedAvatarKeysRef = useRef<Set<string>>(new Set());

  // Selected chat + messages
  const [selectedJid, setSelectedJid] = useState<string>('');
  const [messages, setMessages] = useState<WAGateChatMessageItem[]>([]);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [oldestMessageId, setOldestMessageId] = useState(0);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isLoadingOlderPage, setIsLoadingOlderPage] = useState(false);
  const [isPullingFromPhone, setIsPullingFromPhone] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);

  // Search inside active chat
  const [showInChatSearch, setShowInChatSearch] = useState(false);
  const [inChatSearch, setInChatSearch] = useState('');
  const [debouncedInChatSearch, setDebouncedInChatSearch] = useState('');

  // Chat header menu & Info Drawer
  const [showChatMoreMenu, setShowChatMoreMenu] = useState(false);
  const chatMoreMenuRef = useRef<HTMLDivElement | null>(null);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [chatInfo, setChatInfo] = useState<WAGateChatInfo | null>(null);
  const [isLoadingInfo, setIsLoadingInfo] = useState(false);
  const [participantSearch, setParticipantSearch] = useState('');

  // Media cache & lightbox
  const [mediaCache, setMediaCache] = useState<Record<string, WAGateChatMediaResult>>({});
  const [loadingMediaIds, setLoadingMediaIds] = useState<Record<string, boolean>>({});
  const [mediaErrors, setMediaErrors] = useState<Record<string, string>>({});
  const [lightboxMedia, setLightboxMedia] = useState<{ src: string; caption?: string; fileName?: string } | null>(
    null
  );

  // Composer state (Reply, Edit, QRIS, Tag All, Emoji, Delete confirm)
  const [composerText, setComposerText] = useState('');
  const [replyingTo, setReplyingTo] = useState<WAGateChatMessageItem | null>(null);
  const [editingMsg, setEditingMsg] = useState<WAGateChatMessageItem | null>(null);
  const [attachQris, setAttachQris] = useState(false);
  const [tagAllGroup, setTagAllGroup] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [confirmDeleteMsg, setConfirmDeleteMsg] = useState<WAGateChatMessageItem | null>(null);
  const [isMutatingMsg, setIsMutatingMsg] = useState(false);

  // Compose New Chat Modal
  const [showComposeModal, setShowComposeModal] = useState(false);
  const [composeMode, setComposeMode] = useState<'donatur' | 'grup' | 'manual'>('donatur');
  const [composeDonorSearch, setComposeDonorSearch] = useState('');
  const [composeSelectedDonorId, setComposeSelectedDonorId] = useState('');
  const [composeManualPhone, setComposeManualPhone] = useState('');
  const [composeManualName, setComposeManualName] = useState('');
  const [composeGroupList, setComposeGroupList] = useState<WAGateGroup[]>([]);
  const [isLoadingComposeGroups, setIsLoadingComposeGroups] = useState(false);
  const [composeSelectedGroupId, setComposeSelectedGroupId] = useState('');
  const [composeInitialMessage, setComposeInitialMessage] = useState('');
  const [isSendingCompose, setIsSendingCompose] = useState(false);

  // Legacy ReChat state
  const [legacyMessages, setLegacyMessages] = useState<WaChatMessage[]>([]);
  const [isLoadingLegacy, setIsLoadingLegacy] = useState(false);
  const [selectedLegacyKey, setSelectedLegacyKey] = useState('');

  // Scroll refs
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const shouldStickBottomRef = useRef<boolean>(true);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 320);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedInChatSearch(inChatSearch.trim()), 320);
    return () => window.clearTimeout(t);
  }, [inChatSearch]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (chatMoreMenuRef.current && !chatMoreMenuRef.current.contains(e.target as Node)) {
        setShowChatMoreMenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  // ---------------- Batch Avatar Loader ----------------
  const loadMissingAvatars = useCallback(
    async (sessionId: string, items: WAGateChatItem[]) => {
      if (!sessionId || !gasUrl || items.length === 0) return;
      const missing: string[] = [];
      for (const item of items) {
        if (!item.jid) continue;
        const key = `${sessionId}:${item.jid}`;
        if (item.avatarUrl) {
          fetchedAvatarKeysRef.current.add(key);
          continue;
        }
        if (fetchedAvatarKeysRef.current.has(key)) continue;
        fetchedAvatarKeysRef.current.add(key);
        missing.push(item.jid);
        if (missing.length >= 25) break;
      }
      if (missing.length === 0) return;
      const res = await fetchWAGateChatAvatars(gasUrl, sessionId, missing, adminToken);
      if (res.status === 'success' && res.data?.avatars) {
        const fetched = res.data.avatars;
        if (Object.keys(fetched).length > 0) {
          setAvatarMap((prev) => {
            const next = { ...prev };
            Object.entries(fetched).forEach(([jid, url]) => {
              if (url) next[`${sessionId}:${jid}`] = url;
            });
            return next;
          });
        }
      }
    },
    [gasUrl, adminToken]
  );

  // ---------------- Load WAGate Chat List ----------------
  const loadWAGateChats = useCallback(
    async (opts?: { page?: number; append?: boolean; silent?: boolean; includeCounts?: boolean }) => {
      if (!isWAGate || !selectedSessionId) return;
      const targetPage = opts?.page ?? 1;
      const append = Boolean(opts?.append);
      const silent = Boolean(opts?.silent);
      const apiFilter: WAGateChatFilter = chatFilter === 'donatur' ? 'all' : chatFilter;

      if (!silent) {
        if (append) setIsLoadingMoreChats(true);
        else setIsLoadingChats(true);
        setChatListError(null);
      }

      const res = await fetchWAGateChatList(
        gasUrl,
        {
          sessionId: selectedSessionId,
          filter: apiFilter,
          search: debouncedSearch,
          page: targetPage,
          pageSize: 60,
          includeCounts: opts?.includeCounts ?? (targetPage === 1 && !debouncedSearch),
        },
        adminToken
      );

      if (!silent) {
        setIsLoadingChats(false);
        setIsLoadingMoreChats(false);
      }

      if (res.status !== 'success' || !res.data) {
        if (!silent) setChatListError(res.message || 'Gagal memuat daftar obrolan WA.');
        return;
      }

      const newItems = res.data.items || [];
      setChatPage(res.data.page || targetPage);
      setHasMoreChats(Boolean(res.data.hasMore));
      if (res.data.counts) {
        setChatCounts(res.data.counts);
      }
      setChatItems((prev) => {
        if (!append) return newItems;
        const map = new Map<string, WAGateChatItem>();
        prev.forEach((it) => map.set(it.jid, it));
        newItems.forEach((it) => map.set(it.jid, it));
        return Array.from(map.values());
      });

      // Hydrate avatars in background
      void loadMissingAvatars(selectedSessionId, newItems);
    },
    [isWAGate, selectedSessionId, chatFilter, debouncedSearch, gasUrl, adminToken, loadMissingAvatars]
  );

  // Trigger chat list load whenever session / filter / search changes
  useEffect(() => {
    if (!isWAGate || !selectedSessionId) return;
    void loadWAGateChats({ page: 1, append: false, silent: false, includeCounts: true });
  }, [isWAGate, selectedSessionId, chatFilter, debouncedSearch, loadWAGateChats]);

  // Reset active chat when switching devices
  const prevSessionRef = useRef<string>('');
  useEffect(() => {
    if (prevSessionRef.current && prevSessionRef.current !== selectedSessionId) {
      setSelectedJid('');
      setMessages([]);
      setShowInfoDrawer(false);
      setChatInfo(null);
      setReplyingTo(null);
      setEditingMsg(null);
      setInChatSearch('');
      setShowInChatSearch(false);
    }
    prevSessionRef.current = selectedSessionId;
  }, [selectedSessionId]);

  // ---------------- Load Active Chat Messages ----------------
  const loadActiveChatMessages = useCallback(
    async (opts?: { jid?: string; beforeId?: number; prepend?: boolean; silent?: boolean }) => {
      const targetJid = opts?.jid ?? selectedJid;
      if (!isWAGate || !selectedSessionId || !targetJid) return;
      const prepend = Boolean(opts?.prepend);
      const silent = Boolean(opts?.silent);

      if (!silent) {
        if (prepend) setIsLoadingOlderPage(true);
        else setIsLoadingMessages(true);
        setMessagesError(null);
      }

      const prevScrollHeight = messagesContainerRef.current?.scrollHeight || 0;
      const res = await fetchWAGateChatMessages(
        gasUrl,
        {
          sessionId: selectedSessionId,
          jid: targetJid,
          limit: 80,
          beforeId: opts?.beforeId || 0,
          search: debouncedInChatSearch,
        },
        adminToken
      );

      if (!silent) {
        setIsLoadingMessages(false);
        setIsLoadingOlderPage(false);
      }

      if (res.status !== 'success' || !res.data) {
        if (!silent) setMessagesError(res.message || 'Gagal memuat riwayat pesan.');
        return;
      }

      const incoming = res.data.items || [];
      if (prepend) {
        setHasMoreMessages(Boolean(res.data.hasMore));
        if (res.data.oldestId) setOldestMessageId(res.data.oldestId);
        setMessages((prev) => {
          const map = new Map<string, WAGateChatMessageItem>();
          incoming.forEach((m) => map.set(m.msgId || String(m.id), m));
          prev.forEach((m) => map.set(m.msgId || String(m.id), m));
          return Array.from(map.values()).sort((a, b) =>
            a.timestampMs !== b.timestampMs ? a.timestampMs - b.timestampMs : a.id - b.id
          );
        });
        // Preserve scroll position after prepending older messages
        window.requestAnimationFrame(() => {
          const container = messagesContainerRef.current;
          if (container) {
            const diff = container.scrollHeight - prevScrollHeight;
            if (diff > 0) container.scrollTop = diff;
          }
        });
      } else {
        setMessages((prev) => {
          if (silent && prev.length > 0 && !debouncedInChatSearch) {
            // Merge new messages without discarding older scrolled pages
            const map = new Map<string, WAGateChatMessageItem>();
            prev.forEach((m) => map.set(m.msgId || String(m.id), m));
            incoming.forEach((m) => map.set(m.msgId || String(m.id), m));
            return Array.from(map.values()).sort((a, b) =>
              a.timestampMs !== b.timestampMs ? a.timestampMs - b.timestampMs : a.id - b.id
            );
          }
          setHasMoreMessages(Boolean(res.data?.hasMore));
          setOldestMessageId(res.data?.oldestId || (incoming[0]?.id ?? 0));
          return incoming;
        });
        if (!silent || shouldStickBottomRef.current) {
          window.requestAnimationFrame(() => {
            messagesEndRef.current?.scrollIntoView({ behavior: silent ? 'smooth' : 'auto' });
          });
        }
      }
    },
    [isWAGate, selectedSessionId, selectedJid, debouncedInChatSearch, gasUrl, adminToken]
  );

  // Load messages when selecting a chat or changing in-chat search
  useEffect(() => {
    if (!isWAGate || !selectedSessionId || !selectedJid) return;
    shouldStickBottomRef.current = true;
    void loadActiveChatMessages({ jid: selectedJid, beforeId: 0, prepend: false, silent: false });
  }, [isWAGate, selectedSessionId, selectedJid, debouncedInChatSearch, loadActiveChatMessages]);

  // Auto-refresh polling (every 10 seconds when active)
  useEffect(() => {
    if (!autoRefresh || !gasUrl) return;
    const timer = window.setInterval(() => {
      if (isWAGate && selectedSessionId) {
        void loadWAGateChats({ page: 1, append: false, silent: true, includeCounts: false });
        if (selectedJid && !debouncedInChatSearch) {
          void loadActiveChatMessages({ jid: selectedJid, beforeId: 0, prepend: false, silent: true });
        }
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, gasUrl, isWAGate, selectedSessionId, selectedJid, debouncedInChatSearch, loadWAGateChats, loadActiveChatMessages]);

  // ---------------- Legacy ReChat Loader ----------------
  const loadLegacyChats = useCallback(
    async (silent = false) => {
      if (isWAGate || !gasUrl) return;
      if (!silent) setIsLoadingLegacy(true);
      const res = await fetchWaChats(gasUrl, { limit: 600 }, adminToken);
      if (!silent) setIsLoadingLegacy(false);
      if (res.status === 'success' && res.data?.messages) {
        setLegacyMessages(res.data.messages);
      }
    },
    [isWAGate, gasUrl, adminToken]
  );

  useEffect(() => {
    if (!isWAGate) {
      void loadLegacyChats(false);
    }
  }, [isWAGate, loadLegacyChats]);

  // ---------------- Displayed Chat List (with Avatar & Donor filter) ----------------
  const displayedChatItems = useMemo(() => {
    return chatItems
      .map((item) => {
        const cachedAvatar = avatarMap[`${selectedSessionId}:${item.jid}`] || item.avatarUrl || '';
        const donor = matchDonorForChat(item.phone || item.jid, item.isGroup);
        return { ...item, avatarUrl: cachedAvatar, matchedDonor: donor };
      })
      .filter((item) => {
        if (chatFilter === 'donatur') return Boolean(item.matchedDonor);
        return true;
      });
  }, [chatItems, avatarMap, selectedSessionId, matchDonorForChat, chatFilter]);

  const activeChatItem = useMemo(() => {
    const found = displayedChatItems.find((c) => c.jid === selectedJid);
    if (found) return found;
    const raw = chatItems.find((c) => c.jid === selectedJid);
    if (!raw) return null;
    return {
      ...raw,
      avatarUrl: avatarMap[`${selectedSessionId}:${raw.jid}`] || raw.avatarUrl || '',
      matchedDonor: matchDonorForChat(raw.phone || raw.jid, raw.isGroup),
    };
  }, [displayedChatItems, chatItems, selectedJid, avatarMap, selectedSessionId, matchDonorForChat]);

  // ---------------- Chat Actions ----------------
  const handleSelectChat = useCallback(
    (item: WAGateChatItem) => {
      setSelectedJid(item.jid);
      setReplyingTo(null);
      setEditingMsg(null);
      setAttachQris(false);
      setTagAllGroup(false);
      setInChatSearch('');
      setShowInChatSearch(false);
      setActiveActionMsgId(null);
      setConfirmDeleteMsg(null);
      if (showInfoDrawer) {
        setChatInfo(null);
        setIsLoadingInfo(true);
        void fetchWAGateChatInfo(gasUrl, selectedSessionId, item.jid, adminToken).then((res) => {
          setIsLoadingInfo(false);
          if (res.status === 'success' && res.data) {
            setChatInfo(res.data);
            if (res.data.avatarUrl) {
              setAvatarMap((prev) => ({
                ...prev,
                [`${selectedSessionId}:${item.jid}`]: res.data!.avatarUrl!,
              }));
            }
          }
        });
      }
      if (item.unreadCount > 0) {
        // Optimistic clear unread badge + notify WAGate
        setChatItems((prev) =>
          prev.map((c) => (c.jid === item.jid ? { ...c, unreadCount: 0 } : c))
        );
        setChatCounts((prev) => ({ ...prev, unread: Math.max(0, prev.unread - 1) }));
        void markWAGateChatRead(gasUrl, selectedSessionId, item.jid, adminToken);
      }
    },
    [showInfoDrawer, gasUrl, selectedSessionId, adminToken]
  );

  const handleSyncGroupsAndChats = async () => {
    if (!selectedSessionId) {
      onNotify('info', 'Pilih perangkat WA terlebih dahulu.');
      return;
    }
    setIsSyncingGroups(true);
    const syncRes = await syncWAGateChatGroups(gasUrl, selectedSessionId, adminToken);
    if (syncRes.status === 'success') {
      onNotify('success', 'Sinkronisasi Grup & Kontak Berhasil', syncRes.message);
    } else {
      onNotify('info', 'Memuat ulang daftar obrolan...', syncRes.message);
    }
    await loadWAGateChats({ page: 1, append: false, silent: false, includeCounts: true });
    setIsSyncingGroups(false);
  };

  const handlePullOlderFromPhone = async () => {
    if (!selectedSessionId || !selectedJid || isPullingFromPhone) return;
    setIsPullingFromPhone(true);
    const res = await requestWAGateLoadOlder(gasUrl, selectedSessionId, selectedJid, adminToken);
    if (res.status !== 'success') {
      setIsPullingFromPhone(false);
      onNotify('error', 'Gagal menarik riwayat dari HP', res.message);
      return;
    }
    onNotify('info', 'Meminta riwayat lama dari ponsel...', 'Menunggu respons WhatsApp selama 3 detik.');
    window.setTimeout(async () => {
      await loadActiveChatMessages({ jid: selectedJid, beforeId: 0, prepend: false, silent: false });
      setIsPullingFromPhone(false);
    }, 3000);
  };

  const handleToggleInfoDrawer = async () => {
    if (!selectedJid || !selectedSessionId) return;
    const nextOpen = !showInfoDrawer;
    setShowInfoDrawer(nextOpen);
    if (!nextOpen) return;
    setParticipantSearch('');
    setIsLoadingInfo(true);
    const res = await fetchWAGateChatInfo(gasUrl, selectedSessionId, selectedJid, adminToken);
    setIsLoadingInfo(false);
    if (res.status === 'success' && res.data) {
      setChatInfo(res.data);
      if (res.data.avatarUrl) {
        setAvatarMap((prev) => ({
          ...prev,
          [`${selectedSessionId}:${selectedJid}`]: res.data!.avatarUrl!,
        }));
      }
    } else {
      onNotify('error', 'Gagal memuat info obrolan', res.message);
    }
  };

  const handlePatchChatStatus = async (patch: { isPinned?: boolean; isArchived?: boolean; isMuted?: boolean }) => {
    if (!selectedSessionId || !selectedJid) return;
    setShowChatMoreMenu(false);
    const res = await patchWAGateChat(gasUrl, selectedSessionId, selectedJid, patch, adminToken);
    if (res.status !== 'success') {
      onNotify('error', 'Gagal memperbarui status obrolan', res.message);
      return;
    }
    onNotify('success', 'Status obrolan diperbarui');
    await loadWAGateChats({ page: 1, append: false, silent: true, includeCounts: true });
  };

  const handleLoadMessageMedia = async (msg: WAGateChatMessageItem) => {
    const key = `${selectedSessionId}:${msg.msgId}`;
    if (!msg.msgId || loadingMediaIds[key] || mediaCache[key]) return;
    setLoadingMediaIds((prev) => ({ ...prev, [key]: true }));
    setMediaErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    const res = await fetchWAGateChatMedia(gasUrl, selectedSessionId, msg.msgId, msg.jid || selectedJid, adminToken);
    setLoadingMediaIds((prev) => ({ ...prev, [key]: false }));
    if (res.status === 'success' && res.data) {
      setMediaCache((prev) => ({ ...prev, [key]: res.data! }));
    } else {
      setMediaErrors((prev) => ({ ...prev, [key]: res.message || 'Gagal memuat media.' }));
    }
  };

  const handleReactMessage = async (msg: WAGateChatMessageItem, emoji: string) => {
    if (!selectedSessionId || !selectedJid || !msg.msgId) return;
    setActiveActionMsgId(null);
    const currentMyReaction = msg.reactions?.me || msg.reactions?.self || '';
    const nextEmoji = currentMyReaction === emoji ? '' : emoji;
    const res = await reactWAGateChatMessage(gasUrl, selectedSessionId, selectedJid, msg.msgId, nextEmoji, adminToken);
    if (res.status !== 'success') {
      onNotify('error', 'Gagal mengirim reaksi', res.message);
      return;
    }
    setMessages((prev) =>
      prev.map((m) => {
        if (m.msgId !== msg.msgId) return m;
        const updated = { ...(m.reactions || {}) };
        if (nextEmoji) updated.me = nextEmoji;
        else delete updated.me;
        return { ...m, reactions: res.data?.reactions && Object.keys(res.data.reactions).length > 0 ? res.data.reactions : updated };
      })
    );
  };

  const handleDeleteMessage = async (msg: WAGateChatMessageItem, scope: 'everyone' | 'local') => {
    if (!selectedSessionId || !selectedJid || !msg.msgId) return;
    setIsMutatingMsg(true);
    const res = await deleteWAGateChatMessage(gasUrl, selectedSessionId, selectedJid, msg.msgId, scope, adminToken);
    setIsMutatingMsg(false);
    setConfirmDeleteMsg(null);
    if (res.status !== 'success') {
      onNotify('error', 'Gagal menghapus pesan', res.message);
      return;
    }
    setMessages((prev) => prev.filter((m) => m.msgId !== msg.msgId));
    onNotify('success', scope === 'everyone' ? 'Pesan ditarik untuk semua' : 'Pesan dihapus');
  };

  const handleSendComposer = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = composerText.trim();
    const mediaUrl = attachQris && config.qrisUrl ? config.qrisUrl : '';
    if (!text && !mediaUrl) return;
    if (!selectedSessionId || !selectedJid) return;

    setIsSending(true);

    // Mode Edit Pesan
    if (editingMsg && editingMsg.msgId) {
      const editRes = await editWAGateChatMessage(
        gasUrl,
        selectedSessionId,
        selectedJid,
        editingMsg.msgId,
        text,
        adminToken
      );
      setIsSending(false);
      if (editRes.status !== 'success') {
        onNotify('error', 'Gagal mengedit pesan', editRes.message);
        return;
      }
      setMessages((prev) =>
        prev.map((m) => (m.msgId === editingMsg.msgId ? { ...m, body: text, isEdited: true } : m))
      );
      setEditingMsg(null);
      setComposerText('');
      onNotify('success', 'Pesan berhasil diedit');
      return;
    }

    // Mode Kirim / Balas Pesan
    const res = await sendWaChatMessage(
      gasUrl,
      {
        sessionId: selectedSessionId,
        deviceName: activeDevice?.deviceName || selectedSessionId,
        to: selectedJid,
        contactName: activeChatItem?.name || selectedJid.split('@')[0],
        message: text,
        mediaUrl: mediaUrl || undefined,
        quotedMsgId: replyingTo?.msgId || undefined,
        isGroup: Boolean(activeChatItem?.isGroup || selectedJid.endsWith('@g.us')),
        tagAll: Boolean(activeChatItem?.isGroup && tagAllGroup),
      },
      adminToken
    );
    setIsSending(false);
    if (res.status !== 'success') {
      onNotify('error', 'Gagal mengirim pesan', res.message);
      return;
    }

    setComposerText('');
    setReplyingTo(null);
    setAttachQris(false);
    setTagAllGroup(false);
    setShowEmojiPicker(false);
    shouldStickBottomRef.current = true;

    // Optimistic append + sync fresh messages
    const nowMs = Date.now();
    const waMsg = res.data?.waMessage;
    const optimistic: WAGateChatMessageItem = waMsg || {
      id: nowMs,
      msgId: `local-${nowMs}`,
      jid: selectedJid,
      fromMe: true,
      msgType: mediaUrl ? 'image' : 'text',
      body: text || '[QRIS]',
      hasMedia: Boolean(mediaUrl),
      mediaUrl: mediaUrl || '',
      status: 'sent',
      timestampMs: nowMs,
      quotedMsgId: replyingTo?.msgId || '',
      quotedBody: replyingTo?.body || '',
      quotedSender: replyingTo?.fromMe ? 'Anda' : (replyingTo?.senderName || ''),
    };
    setMessages((prev) => [...prev, optimistic]);
    window.requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    });

    window.setTimeout(() => {
      void loadActiveChatMessages({ jid: selectedJid, beforeId: 0, prepend: false, silent: true });
      void loadWAGateChats({ page: 1, append: false, silent: true, includeCounts: false });
    }, 900);
  };

  // ---------------- Compose New Chat Handlers ----------------
  const handleOpenCompose = () => {
    setShowComposeModal(true);
    setComposeMode('donatur');
    setComposeDonorSearch('');
    setComposeSelectedDonorId('');
    setComposeManualPhone('');
    setComposeManualName('');
    setComposeSelectedGroupId('');
    setComposeInitialMessage('');
    if (isWAGate && selectedSessionId && composeGroupList.length === 0) {
      setIsLoadingComposeGroups(true);
      void fetchWAGateGroups(gasUrl, selectedSessionId, adminToken).then((res) => {
        setIsLoadingComposeGroups(false);
        if (res.status === 'success' && res.data?.groups) {
          setComposeGroupList(res.data.groups);
        }
      });
    }
  };

  const filteredComposeDonors = useMemo(() => {
    const q = composeDonorSearch.trim().toLowerCase();
    const list = q
      ? donaturList.filter(
          (d) =>
            d.namaLengkap.toLowerCase().includes(q) ||
            d.noWa.toLowerCase().includes(q) ||
            d.idDonatur.toLowerCase().includes(q)
        )
      : donaturList;
    return list.slice(0, 40);
  }, [donaturList, composeDonorSearch]);

  const handleSubmitCompose = async (e: React.FormEvent) => {
    e.preventDefault();
    let targetTo = '';
    let targetName = '';
    let isGroupTarget = false;

    if (composeMode === 'donatur') {
      const donor = donaturList.find((d) => d.idDonatur === composeSelectedDonorId);
      if (!donor) {
        onNotify('error', 'Pilih donatur terlebih dahulu.');
        return;
      }
      const norm = validateAndNormalizeWA(donor.noWa);
      if (!norm.valid) {
        onNotify('error', 'Nomor WA donatur tidak valid.');
        return;
      }
      targetTo = `${norm.normalized}@s.whatsapp.net`;
      targetName = donor.namaLengkap;
    } else if (composeMode === 'grup') {
      const grp = composeGroupList.find((g) => g.id === composeSelectedGroupId);
      if (!grp) {
        onNotify('error', 'Pilih grup WhatsApp terlebih dahulu.');
        return;
      }
      targetTo = grp.id;
      targetName = grp.subject;
      isGroupTarget = true;
    } else {
      const norm = validateAndNormalizeWA(composeManualPhone);
      if (!norm.valid) {
        onNotify('error', norm.error || 'Nomor WhatsApp tidak valid.');
        return;
      }
      targetTo = `${norm.normalized}@s.whatsapp.net`;
      targetName = composeManualName.trim() || norm.normalized;
    }

    const initialMsg = composeInitialMessage.trim();
    if (!initialMsg) {
      // Langsung buka ruang obrolan tanpa mengirim dulu
      setShowComposeModal(false);
      if (isWAGate) {
        setChatItems((prev) => {
          if (prev.some((c) => c.jid === targetTo)) return prev;
          return [
            {
              jid: targetTo,
              name: targetName,
              phone: isGroupTarget ? '' : targetTo.split('@')[0],
              isGroup: isGroupTarget,
              lastMessage: '',
              lastMessageTs: Date.now(),
              unreadCount: 0,
              isPinned: false,
              isArchived: false,
              isMuted: false,
            },
            ...prev,
          ];
        });
        setSelectedJid(targetTo);
      }
      return;
    }

    setIsSendingCompose(true);
    const res = await sendWaChatMessage(
      gasUrl,
      {
        sessionId: isWAGate ? selectedSessionId : '',
        deviceName: activeDevice?.deviceName || selectedSessionId,
        to: isGroupTarget ? targetTo : targetTo.split('@')[0],
        contactName: targetName,
        message: initialMsg,
        isGroup: isGroupTarget,
      },
      adminToken
    );
    setIsSendingCompose(false);
    if (res.status !== 'success') {
      onNotify('error', 'Gagal mengirim pesan', res.message);
      return;
    }
    onNotify('success', 'Pesan terkirim', `Pesan ke ${targetName} berhasil dikirim.`);
    setShowComposeModal(false);
    if (isWAGate) {
      setSelectedJid(targetTo);
      void loadWAGateChats({ page: 1, append: false, silent: true, includeCounts: true });
      void loadActiveChatMessages({ jid: targetTo, beforeId: 0, prepend: false, silent: false });
    } else {
      void loadLegacyChats(false);
    }
  };

  // ---------------- Legacy ReChat Threads (when waProvider !== 'wagate') ----------------
  const legacyThreads = useMemo<LegacyChatThread[]>(() => {
    if (isWAGate) return [];
    const map = new Map<string, LegacyChatThread>();
    legacyMessages.forEach((msg) => {
      const key = msg.chatJid || msg.noWa || msg.idPesan;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          chatKey: key,
          chatJid: msg.chatJid || `${normalizePhoneDigits(msg.noWa)}@s.whatsapp.net`,
          noWa: msg.noWa,
          contactName: msg.contactName || msg.noWa,
          avatarUrl: msg.avatarUrl,
          isGroup: msg.isGroup,
          sessionId: msg.sessionId,
          deviceName: msg.deviceName,
          lastMessage: msg,
          messages: [msg],
          matchedDonor: matchDonorForChat(msg.noWa, msg.isGroup),
        });
      } else {
        existing.messages.push(msg);
        existing.lastMessage = msg;
      }
    });
    const list = Array.from(map.values()).reverse();
    if (!debouncedSearch) return list;
    const q = debouncedSearch.toLowerCase();
    return list.filter(
      (t) =>
        t.contactName.toLowerCase().includes(q) ||
        t.noWa.toLowerCase().includes(q) ||
        t.lastMessage.text.toLowerCase().includes(q)
    );
  }, [isWAGate, legacyMessages, matchDonorForChat, debouncedSearch]);

  const activeLegacyThread = useMemo(
    () => legacyThreads.find((t) => t.chatKey === selectedLegacyKey) || null,
    [legacyThreads, selectedLegacyKey]
  );

  const handleSendLegacyMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLegacyThread) return;
    const text = composerText.trim();
    const mediaUrl = attachQris && config.qrisUrl ? config.qrisUrl : '';
    if (!text && !mediaUrl) return;
    setIsSending(true);
    const res = await sendWaChatMessage(
      gasUrl,
      {
        to: activeLegacyThread.isGroup ? activeLegacyThread.chatJid : activeLegacyThread.noWa,
        contactName: activeLegacyThread.contactName,
        message: text,
        mediaUrl: mediaUrl || undefined,
        isGroup: activeLegacyThread.isGroup,
      },
      adminToken
    );
    setIsSending(false);
    if (res.status !== 'success') {
      onNotify('error', 'Gagal mengirim pesan', res.message);
      return;
    }
    setComposerText('');
    setAttachQris(false);
    void loadLegacyChats(true);
  };

  // ---------------- Build Date-Grouped Messages ----------------
  const renderedMessagesWithDividers = useMemo(() => {
    const out: Array<{ type: 'divider'; key: string; label: string } | { type: 'msg'; key: string; msg: WAGateChatMessageItem }> = [];
    let lastDateKey = '';
    messages.forEach((msg, idx) => {
      const dk = getLocalDateKey(msg.timestampMs);
      if (dk && dk !== lastDateKey) {
        lastDateKey = dk;
        out.push({ type: 'divider', key: `div-${dk}-${idx}`, label: formatDateDividerLabel(msg.timestampMs) });
      }
      out.push({ type: 'msg', key: msg.msgId || `id-${msg.id}-${idx}`, msg });
    });
    return out;
  }, [messages]);

  const filteredParticipants = useMemo(() => {
    const list = chatInfo?.participants || [];
    const q = participantSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) => p.name.toLowerCase().includes(q) || p.phone.toLowerCase().includes(q)
    );
  }, [chatInfo, participantSearch]);

  // ============================================================================
  // RENDER: LEGACY RECHAT MODE (ketika provider WA bukan WAGate)
  // ============================================================================
  if (!isWAGate) {
    return (
      <div className="bg-white dark:bg-[#0d181f] border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden flex flex-col lg:flex-row flex-1 min-h-0 h-full w-full">
        {/* Left pane */}
        <div
          className={`${
            activeLegacyThread ? 'hidden lg:flex' : 'flex'
          } flex-col flex-1 lg:flex-none w-full lg:w-[340px] border-r border-slate-200/80 dark:border-slate-800 shrink-0 min-h-0`}
        >
          <div className="p-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Obrolan WhatsApp</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Riwayat pesan keluar &amp; masuk</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleOpenCompose}
                title="Kirim Pesan Baru"
                className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition"
              >
                <MessageSquarePlus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void loadLegacyChats(false)}
                title="Muat Ulang"
                className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
              >
                <RefreshCw className={`w-4 h-4 ${isLoadingLegacy ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
          <div className="p-3 border-b border-slate-200/80 dark:border-slate-800">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari nama, nomor, atau pesan..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-100 dark:bg-[#13232c] border border-transparent focus:border-emerald-500 text-slate-900 dark:text-white outline-none"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto clean-scroll divide-y divide-slate-100 dark:divide-slate-800/70">
            {isLoadingLegacy ? (
              <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
                Memuat obrolan...
              </div>
            ) : legacyThreads.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada riwayat obrolan. Klik tombol + di atas untuk mengirim pesan baru.
              </div>
            ) : (
              legacyThreads.map((t) => (
                <button
                  key={t.chatKey}
                  type="button"
                  onClick={() => setSelectedLegacyKey(t.chatKey)}
                  className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition ${
                    selectedLegacyKey === t.chatKey
                      ? 'bg-emerald-50 dark:bg-emerald-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <ChatAvatar name={t.contactName} avatarUrl={t.avatarUrl} isGroup={t.isGroup} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{t.contactName}</p>
                      <span className="text-[10px] text-slate-400 shrink-0">{t.lastMessage.waktu?.slice(11, 16)}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{t.lastMessage.text}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
        {/* Right pane */}
        <div
          className={`${
            activeLegacyThread ? 'flex' : 'hidden lg:flex'
          } flex-1 flex-col wa-chat-pattern min-w-0`}
        >
          {activeLegacyThread ? (
            <>
              <div className="px-4 py-3 bg-white dark:bg-[#111f28] border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedLegacyKey('')}
                  className="lg:hidden p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <ChatAvatar
                  name={activeLegacyThread.contactName}
                  avatarUrl={activeLegacyThread.avatarUrl}
                  isGroup={activeLegacyThread.isGroup}
                  sizeClass="w-10 h-10"
                />
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {activeLegacyThread.contactName}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{activeLegacyThread.noWa}</p>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto clean-scroll p-4 space-y-2.5">
                {activeLegacyThread.messages.map((m) => (
                  <div key={m.idPesan} className={`flex ${m.direction === 'out' ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm shadow-xs ${
                        m.direction === 'out'
                          ? 'bg-[#d9fdd3] dark:bg-[#005c4b] text-slate-900 dark:text-white rounded-tr-sm'
                          : 'bg-white dark:bg-[#1a2932] text-slate-900 dark:text-slate-100 rounded-tl-sm'
                      }`}
                    >
                      <p className="whitespace-pre-wrap safe-wrap">{renderSafeWaText(m.text)}</p>
                      <p className="text-[10px] opacity-70 text-right mt-1">{m.waktu}</p>
                    </div>
                  </div>
                ))}
              </div>
              <form
                onSubmit={handleSendLegacyMessage}
                className="p-3 bg-white dark:bg-[#111f28] border-t border-slate-200/80 dark:border-slate-800 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  placeholder="Ketik pesan..."
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#1a2a34] text-sm text-slate-900 dark:text-white outline-none"
                />
                <button
                  type="submit"
                  disabled={isSending || !composerText.trim()}
                  className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition"
                >
                  {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3">
                <MessageCircle className="w-7 h-7" />
              </div>
              <p className="text-sm font-bold text-slate-800 dark:text-white">Pilih Obrolan untuk Mulai Membalas</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Klik kontak di sebelah kiri atau buat pesan baru.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER: WAGATE FULL LIVE INBOX (MIRIP APP WAGATE)
  // ============================================================================
  return (
    <div className="flex-1 min-h-0 h-full flex flex-col">
      {/* Main Unified 2-Pane WAGate Chat Shell */}
      <div className="bg-white dark:bg-[#0c171e] border border-slate-200/90 dark:border-[#1d303b] rounded-2xl shadow-sm overflow-hidden flex flex-col lg:flex-row flex-1 min-h-0 h-full w-full">
        {/* ================= LEFT SIDEBAR: DEVICE, SEARCH, FILTERS & CHAT LIST ================= */}
        <div
          className={`${
            selectedJid ? 'hidden lg:flex' : 'flex'
          } flex-col flex-1 lg:flex-none w-full lg:w-[340px] xl:w-[368px] border-r border-slate-200/90 dark:border-[#1d303b] bg-white dark:bg-[#0f1c24] shrink-0 min-h-0`}
        >
          {/* Top Bar: Perangkat Aktif + Actions */}
          <div className="px-3.5 pt-3.5 pb-2.5 space-y-2.5 border-b border-slate-200/80 dark:border-[#1d303b]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                  Perangkat Aktif
                </span>
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    activeDevice?.status === 'connected'
                      ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.75)]'
                      : 'bg-amber-400'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setAutoRefresh((v) => !v)}
                  title={autoRefresh ? 'Pembaruan otomatis aktif (tiap 10 detik)' : 'Pembaruan otomatis dijeda'}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold transition ${
                    autoRefresh
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Radio className="w-3 h-3" />
                  {autoRefresh ? 'Live' : 'Jeda'}
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleOpenCompose}
                  title="Tulis Pesan Baru"
                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2c36] hover:text-emerald-600 dark:hover:text-emerald-400 transition"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSyncGroupsAndChats()}
                  disabled={isSyncingGroups || !selectedSessionId}
                  title="Sinkronkan Grup, Kontak & Muat Ulang Obrolan"
                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2c36] hover:text-emerald-600 dark:hover:text-emerald-400 disabled:opacity-50 transition"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncingGroups || isLoadingChats ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Custom High-Contrast Device Selector (zero white-on-white bug) */}
            <div className="relative" ref={deviceMenuRef}>
              <button
                type="button"
                onClick={() => setShowDeviceMenu((v) => !v)}
                className="w-full px-3 py-2 rounded-xl bg-slate-100/90 dark:bg-[#152630] border border-slate-200 dark:border-[#243b48] hover:border-emerald-500/60 flex items-center justify-between gap-2 text-left transition"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {activeDevice
                      ? `${activeDevice.deviceName}${activeDevice.phoneNumber ? ` — ${activeDevice.phoneNumber}` : ''}`
                      : isLoadingDevices
                      ? 'Memuat perangkat WA...'
                      : 'Pilih perangkat WhatsApp'}
                  </span>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                    showDeviceMenu ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showDeviceMenu && (
                <div className="absolute z-40 left-0 right-0 mt-1.5 rounded-xl bg-white dark:bg-[#13232c] border border-slate-200 dark:border-[#273f4d] shadow-xl overflow-hidden">
                  <div className="max-h-60 overflow-y-auto clean-scroll py-1">
                    {devices.length === 0 ? (
                      <div className="px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400">
                        {devicesError || 'Belum ada perangkat WhatsApp yang terdeteksi.'}
                      </div>
                    ) : (
                      devices.map((dev) => {
                        const isSelected = dev.sessionId === selectedSessionId;
                        const isConnected = dev.status === 'connected';
                        return (
                          <button
                            key={dev.sessionId}
                            type="button"
                            onClick={() => {
                              setSelectedSessionId(dev.sessionId);
                              setShowDeviceMenu(false);
                            }}
                            className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition ${
                              isSelected
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1b2f3b]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    isConnected ? 'bg-emerald-500' : 'bg-amber-400'
                                  }`}
                                />
                                <p className="text-xs font-semibold truncate">{dev.deviceName}</p>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate pl-3.5">
                                {dev.phoneNumber || 'Belum terhubung'} · {isConnected ? 'Aktif' : 'Offline'}
                              </p>
                            </div>
                            {isSelected && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                  <div className="border-t border-slate-200 dark:border-[#233945] px-2.5 py-2 flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#0e1b22]">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeviceMenu(false);
                        void onRefreshDevices(true);
                      }}
                      className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Muat Ulang Perangkat
                    </button>
                    {onGoToPerangkatWa && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowDeviceMenu(false);
                          onGoToPerangkatWa();
                        }}
                        className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                      >
                        Kelola Perangkat →
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari nama, nomor, atau pesan..."
                className="w-full pl-9 pr-8 py-2 text-xs rounded-xl bg-slate-100/90 dark:bg-[#152630] border border-transparent focus:border-emerald-500/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter Pills matching WAGate UI */}
            <div className="flex items-center gap-1.5 overflow-x-auto clean-scroll pb-0.5">
              {(
                [
                  { id: 'all', label: 'Semua', count: chatCounts.all },
                  { id: 'unread', label: 'Belum Dibaca', count: chatCounts.unread },
                  { id: 'groups', label: 'Grup', count: chatCounts.groups },
                  { id: 'archived', label: 'Arsip', count: chatCounts.archived },
                  { id: 'donatur', label: 'Donatur', count: 0 },
                ] as const
              ).map((tab) => {
                const active = chatFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setChatFilter(tab.id)}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold transition tabular-nums ${
                      active
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-[#172934] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#1e3442]'
                    }`}
                  >
                    {tab.label}
                    {tab.count > 0 ? ` (${tab.count})` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chat Thread List */}
          <div className="flex-1 overflow-y-auto clean-scroll divide-y divide-slate-100 dark:divide-[#172832]">
            {!selectedSessionId ? (
              <div className="p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                  <Smartphone className="w-6 h-6" />
                </div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Belum ada perangkat WhatsApp yang dipilih
                </p>
                {onGoToPerangkatWa && (
                  <button
                    type="button"
                    onClick={onGoToPerangkatWa}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                  >
                    Buka Perangkat WA
                  </button>
                )}
              </div>
            ) : isLoadingChats && displayedChatItems.length === 0 ? (
              <div className="p-10 text-center flex flex-col items-center gap-2.5 text-slate-500 dark:text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
                <span className="text-xs font-medium">Memuat daftar obrolan WhatsApp...</span>
              </div>
            ) : chatListError && displayedChatItems.length === 0 ? (
              <div className="p-6 text-center space-y-3">
                <AlertCircle className="w-7 h-7 text-rose-500 mx-auto" />
                <p className="text-xs text-rose-600 dark:text-rose-400">{chatListError}</p>
                <button
                  type="button"
                  onClick={() => void loadWAGateChats({ page: 1, append: false, silent: false, includeCounts: true })}
                  className="px-3.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  Coba Lagi
                </button>
              </div>
            ) : displayedChatItems.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <MessageCircle className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Tidak ada obrolan ditemukan
                </p>
                <p className="text-[11px] text-slate-400">
                  Klik tombol Sinkronkan untuk menarik semua grup &amp; kontak terbaru dari perangkat ini.
                </p>
                <button
                  type="button"
                  onClick={() => void handleSyncGroupsAndChats()}
                  disabled={isSyncingGroups}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGroups ? 'animate-spin' : ''}`} />
                  Sinkronkan Grup &amp; Kontak
                </button>
              </div>
            ) : (
              <>
                {displayedChatItems.map((item) => {
                  const isActive = item.jid === selectedJid;
                  const timeLabel = formatChatListTimestamp(item.lastMessageTs);
                  const previewText = item.lastMessage
                    ? item.isGroup && item.lastMessageSender && !item.lastMessageFromMe
                      ? `${item.lastMessageSender}: ${item.lastMessage}`
                      : item.lastMessage
                    : 'Belum ada pesan';

                  return (
                    <button
                      key={item.jid}
                      type="button"
                      onClick={() => handleSelectChat(item)}
                      className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition ${
                        isActive
                          ? 'bg-emerald-50/90 dark:bg-[#1a2e39]'
                          : 'hover:bg-slate-50 dark:hover:bg-[#14242e]'
                      }`}
                    >
                      <ChatAvatar
                        name={item.name}
                        avatarUrl={item.avatarUrl}
                        isGroup={item.isGroup}
                        sizeClass="w-11 h-11"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[13px] font-bold text-slate-900 dark:text-slate-100 truncate">
                            {item.name || item.phone || item.jid}
                          </p>
                          <span
                            className={`text-[10px] shrink-0 tabular-nums font-medium ${
                              item.unreadCount > 0
                                ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {timeLabel}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <div className="flex items-center gap-1 min-w-0">
                            {item.lastMessageFromMe && item.lastMessage && (
                              <CheckCheck
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  item.lastMessageStatus === 'read'
                                    ? 'text-sky-500'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                              />
                            )}
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{previewText}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {item.matchedDonor && (
                              <span
                                title={`Donatur Terdaftar (${item.matchedDonor.idDonatur})`}
                                className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9px] font-bold"
                              >
                                Donatur
                              </span>
                            )}
                            {item.isMuted && <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
                            {item.isPinned && <Pin className="w-3.5 h-3.5 text-slate-400 rotate-45" />}
                            {item.unreadCount > 0 && (
                              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                                {item.unreadCount > 99 ? '99+' : item.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}

                {hasMoreChats && (
                  <div className="p-3 text-center">
                    <button
                      type="button"
                      disabled={isLoadingMoreChats}
                      onClick={() =>
                        void loadWAGateChats({
                          page: chatPage + 1,
                          append: true,
                          silent: false,
                          includeCounts: false,
                        })
                      }
                      className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#152630] dark:hover:bg-[#1c323f] text-xs font-semibold text-slate-700 dark:text-slate-200 transition flex items-center justify-center gap-2"
                    >
                      {isLoadingMoreChats && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Muat Lebih Banyak Obrolan
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* ================= CENTER PANE: ACTIVE CONVERSATION ================= */}
        <div
          className={`${
            selectedJid ? 'flex' : 'hidden lg:flex'
          } flex-1 flex-col min-w-0 min-h-0 wa-chat-pattern relative`}
        >
          {selectedJid && activeChatItem ? (
            <>
              {/* Chat Header Bar */}
              <div className="px-4 py-2.5 bg-white/95 dark:bg-[#111f28]/95 backdrop-blur-sm border-b border-slate-200/90 dark:border-[#1d303b] flex items-center justify-between gap-3 shrink-0 z-20">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedJid('')}
                    className="lg:hidden p-1.5 -ml-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleInfoDrawer()}
                    className="flex items-center gap-3 min-w-0 text-left group"
                  >
                    <ChatAvatar
                      name={activeChatItem.name}
                      avatarUrl={activeChatItem.avatarUrl}
                      isGroup={activeChatItem.isGroup}
                      sizeClass="w-10 h-10"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition">
                          {activeChatItem.name || activeChatItem.phone || activeChatItem.jid}
                        </h3>
                        {activeChatItem.matchedDonor && (
                          <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold shrink-0">
                            {activeChatItem.matchedDonor.idDonatur}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {activeChatItem.isGroup
                          ? 'Grup WhatsApp · Ketuk untuk lihat anggota'
                          : activeChatItem.phone
                          ? `+${activeChatItem.phone} · Ketuk untuk info kontak`
                          : 'Ketuk untuk info kontak'}
                      </p>
                    </div>
                  </button>
                </div>

                {/* Header Right Tools */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowInChatSearch((v) => !v);
                      if (showInChatSearch) setInChatSearch('');
                    }}
                    title="Cari pesan dalam obrolan ini"
                    className={`p-2 rounded-lg transition ${
                      showInChatSearch
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2c36]'
                    }`}
                  >
                    <Search className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleInfoDrawer()}
                    title={activeChatItem.isGroup ? 'Info Grup & Anggota' : 'Info Kontak'}
                    className={`p-2 rounded-lg transition ${
                      showInfoDrawer
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2c36]'
                    }`}
                  >
                    <Info className="w-4 h-4" />
                  </button>
                  <div className="relative" ref={chatMoreMenuRef}>
                    <button
                      type="button"
                      onClick={() => setShowChatMoreMenu((v) => !v)}
                      title="Opsi obrolan"
                      className="p-2 rounded-lg text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2c36] transition"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                    {showChatMoreMenu && (
                      <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white dark:bg-[#13232c] border border-slate-200 dark:border-[#273f4d] shadow-xl py-1 z-50">
                        <button
                          type="button"
                          onClick={() => void handlePatchChatStatus({ isPinned: !activeChatItem.isPinned })}
                          className="w-full px-3.5 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1b2f3b] flex items-center gap-2.5"
                        >
                          {activeChatItem.isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                          {activeChatItem.isPinned ? 'Lepas Sematan' : 'Sematkan Obrolan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePatchChatStatus({ isArchived: !activeChatItem.isArchived })}
                          className="w-full px-3.5 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1b2f3b] flex items-center gap-2.5"
                        >
                          {activeChatItem.isArchived ? (
                            <ArchiveRestore className="w-3.5 h-3.5" />
                          ) : (
                            <Archive className="w-3.5 h-3.5" />
                          )}
                          {activeChatItem.isArchived ? 'Keluarkan dari Arsip' : 'Arsipkan Obrolan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowChatMoreMenu(false);
                            void handlePullOlderFromPhone();
                          }}
                          className="w-full px-3.5 py-2 text-xs text-left text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1b2f3b] flex items-center gap-2.5"
                        >
                          <History className="w-3.5 h-3.5 text-emerald-500" />
                          Tarik Chat Lama dari HP
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* In-Chat Search Bar */}
              {showInChatSearch && (
                <div className="px-4 py-2 bg-white/95 dark:bg-[#111f28]/95 border-b border-slate-200/80 dark:border-[#1d303b] flex items-center gap-2 z-10">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={inChatSearch}
                    onChange={(e) => setInChatSearch(e.target.value)}
                    placeholder="Cari kata kunci dalam riwayat obrolan ini..."
                    className="flex-1 text-xs bg-transparent text-slate-900 dark:text-white outline-none"
                  />
                  {inChatSearch && (
                    <button
                      type="button"
                      onClick={() => setInChatSearch('')}
                      className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}

              {/* Message Canvas */}
              <div
                ref={messagesContainerRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                  shouldStickBottomRef.current = distFromBottom < 120;
                }}
                onClick={() => setActiveActionMsgId(null)}
                className="flex-1 overflow-y-auto clean-scroll px-3 sm:px-5 py-4 space-y-2.5 min-h-0"
              >
                {/* Load Older Messages Controls */}
                {!isLoadingMessages && !debouncedInChatSearch && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pb-2">
                    {hasMoreMessages && oldestMessageId > 0 && (
                      <button
                        type="button"
                        disabled={isLoadingOlderPage}
                        onClick={() =>
                          void loadActiveChatMessages({
                            jid: selectedJid,
                            beforeId: oldestMessageId,
                            prepend: true,
                            silent: false,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 dark:bg-[#152630]/90 border border-slate-200/80 dark:border-[#243b48] text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/60 shadow-xs transition"
                      >
                        {isLoadingOlderPage ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                        ) : (
                          <History className="w-3.5 h-3.5 text-emerald-500" />
                        )}
                        Muat Pesan Lebih Lama
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isPullingFromPhone}
                      onClick={() => void handlePullOlderFromPhone()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/80 dark:bg-[#152630]/80 border border-slate-200/80 dark:border-[#243b48] text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-500/50 transition"
                    >
                      {isPullingFromPhone ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                      ) : (
                        <Smartphone className="w-3.5 h-3.5" />
                      )}
                      {isPullingFromPhone ? 'Menarik dari HP...' : 'Tarik Chat Lama dari HP'}
                    </button>
                  </div>
                )}

                {isLoadingMessages ? (
                  <div className="py-16 flex flex-col items-center gap-2.5 text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
                    <span className="text-xs font-medium">Memuat riwayat pesan...</span>
                  </div>
                ) : messagesError ? (
                  <div className="py-12 text-center space-y-2.5">
                    <AlertCircle className="w-7 h-7 text-rose-500 mx-auto" />
                    <p className="text-xs text-rose-600 dark:text-rose-400">{messagesError}</p>
                    <button
                      type="button"
                      onClick={() =>
                        void loadActiveChatMessages({ jid: selectedJid, beforeId: 0, prepend: false, silent: false })
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-white dark:bg-[#152630] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                    >
                      Coba Muat Ulang
                    </button>
                  </div>
                ) : renderedMessagesWithDividers.length === 0 ? (
                  <div className="py-16 text-center space-y-2">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {debouncedInChatSearch
                        ? `Tidak ada pesan yang cocok dengan "${debouncedInChatSearch}".`
                        : 'Belum ada riwayat pesan tersimpan di obrolan ini.'}
                    </p>
                    {!debouncedInChatSearch && (
                      <p className="text-[11px] text-slate-400">
                        Klik "Tarik Chat Lama dari HP" di atas untuk mengambil riwayat dari ponsel WhatsApp Anda.
                      </p>
                    )}
                  </div>
                ) : (
                  renderedMessagesWithDividers.map((entry) => {
                    if (entry.type === 'divider') {
                      return (
                        <div key={entry.key} className="flex justify-center my-3">
                          <span className="px-3 py-1 rounded-full bg-white/90 dark:bg-[#15252e]/95 border border-slate-200/70 dark:border-[#233845] text-[11px] font-semibold text-slate-600 dark:text-slate-300 shadow-xs">
                            {entry.label}
                          </span>
                        </div>
                      );
                    }

                    const msg = entry.msg;
                    const mediaKey = `${selectedSessionId}:${msg.msgId}`;
                    const loadedMedia = mediaCache[mediaKey];
                    const isLoadingMedia = Boolean(loadingMediaIds[mediaKey]);
                    const mediaErr = mediaErrors[mediaKey];
                    const groupedReacts = groupReactions(msg.reactions);
                    const showActions = activeActionMsgId === (msg.msgId || String(msg.id));
                    const isGroupIncoming = activeChatItem.isGroup && !msg.fromMe;
                    const senderDisplay =
                      msg.senderName || (msg.senderJid ? msg.senderJid.split('@')[0] : '');

                    return (
                      <div
                        key={entry.key}
                        className={`flex flex-col ${msg.fromMe ? 'items-end' : 'items-start'} group/msg relative`}
                      >
                        <div
                          className={`flex items-end gap-1.5 max-w-[88%] sm:max-w-[76%] ${
                            msg.fromMe ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          {/* Message Bubble */}
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              const idKey = msg.msgId || String(msg.id);
                              setActiveActionMsgId((prev) => (prev === idKey ? null : idKey));
                            }}
                            className={`relative rounded-2xl px-3.5 py-2 shadow-xs cursor-pointer transition ${
                              msg.fromMe
                                ? 'bg-[#d9fdd3] dark:bg-[#005c4b] text-slate-900 dark:text-slate-50 rounded-tr-sm'
                                : 'bg-white dark:bg-[#1b2b34] text-slate-900 dark:text-slate-100 rounded-tl-sm border border-slate-200/70 dark:border-[#243945]'
                            }`}
                          >
                            {/* Group Sender Name */}
                            {isGroupIncoming && senderDisplay && (
                              <p
                                className={`text-[11px] font-bold mb-1 leading-tight ${getSenderNameTone(
                                  senderDisplay
                                )}`}
                              >
                                {senderDisplay}
                              </p>
                            )}

                            {/* Quoted Reply Preview Box (matching WAGate screenshot) */}
                            {(msg.quotedBody || msg.quotedMsgId) && (
                              <div
                                className={`mb-1.5 rounded-lg px-2.5 py-1.5 border-l-[3px] border-emerald-500 text-xs ${
                                  msg.fromMe
                                    ? 'bg-emerald-950/10 dark:bg-black/25'
                                    : 'bg-slate-100 dark:bg-[#111f27]'
                                }`}
                              >
                                <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 truncate">
                                  {msg.quotedSender || 'Balasan Pesan'}
                                </p>
                                <p className="text-[11px] opacity-85 line-clamp-2 safe-wrap">
                                  {msg.quotedBody || 'Pesan yang dikutip'}
                                </p>
                              </div>
                            )}

                            {/* Media Rendering */}
                            {(msg.hasMedia || msg.mediaUrl) && (
                              <div className="mb-1.5">
                                {loadedMedia ? (
                                  loadedMedia.mimeType.startsWith('image/') ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setLightboxMedia({
                                          src: loadedMedia.dataUrl,
                                          caption: msg.body,
                                          fileName: msg.mediaFilename || loadedMedia.fileName,
                                        });
                                      }}
                                      className="block rounded-xl overflow-hidden max-w-[280px] border border-black/10 dark:border-white/10"
                                    >
                                      <img
                                        src={loadedMedia.dataUrl}
                                        alt={msg.mediaFilename || 'Media WA'}
                                        className="max-h-72 w-auto object-contain bg-black/5"
                                      />
                                    </button>
                                  ) : loadedMedia.mimeType.startsWith('audio/') ? (
                                    <audio
                                      controls
                                      src={loadedMedia.dataUrl}
                                      onClick={(e) => e.stopPropagation()}
                                      className="max-w-[260px] h-10"
                                    />
                                  ) : loadedMedia.mimeType.startsWith('video/') ? (
                                    <video
                                      controls
                                      src={loadedMedia.dataUrl}
                                      onClick={(e) => e.stopPropagation()}
                                      className="max-h-72 max-w-[280px] rounded-xl bg-black"
                                    />
                                  ) : (
                                    <a
                                      href={loadedMedia.dataUrl}
                                      download={msg.mediaFilename || loadedMedia.fileName || 'dokumen-wa'}
                                      onClick={(e) => e.stopPropagation()}
                                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-black/5 dark:bg-black/25 hover:bg-black/10 transition text-xs"
                                    >
                                      <FileText className="w-5 h-5 text-emerald-500 shrink-0" />
                                      <div className="min-w-0 flex-1">
                                        <p className="font-semibold truncate">
                                          {msg.mediaFilename || loadedMedia.fileName}
                                        </p>
                                        <p className="text-[10px] opacity-75">
                                          {formatFileSize(loadedMedia.sizeBytes)} · Unduh berkas
                                        </p>
                                      </div>
                                      <Download className="w-4 h-4 shrink-0" />
                                    </a>
                                  )
                                ) : msg.mediaUrl ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setLightboxMedia({ src: msg.mediaUrl!, caption: msg.body });
                                    }}
                                    className="block rounded-xl overflow-hidden max-w-[260px] border border-black/10"
                                  >
                                    <img
                                      src={msg.mediaUrl}
                                      alt="Lampiran WA"
                                      loading="lazy"
                                      referrerPolicy="no-referrer"
                                      className="max-h-64 w-auto object-contain"
                                    />
                                  </button>
                                ) : (
                                  <div
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleLoadMessageMedia(msg);
                                    }}
                                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border cursor-pointer transition ${
                                      msg.fromMe
                                        ? 'bg-emerald-950/10 dark:bg-black/20 border-emerald-700/20 hover:bg-emerald-950/15'
                                        : 'bg-slate-50 dark:bg-[#13222b] border-slate-200 dark:border-[#243945] hover:border-emerald-500/50'
                                    }`}
                                  >
                                    {isLoadingMedia ? (
                                      <Loader2 className="w-4 h-4 animate-spin text-emerald-500 shrink-0" />
                                    ) : isPreviewableImageType(msg.msgType, msg.mediaMime) ? (
                                      <ImageIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                                    ) : msg.msgType.toLowerCase().includes('audio') ||
                                      msg.msgType.toLowerCase().includes('ptt') ? (
                                      <Music className="w-4 h-4 text-sky-500 shrink-0" />
                                    ) : msg.msgType.toLowerCase().includes('video') ? (
                                      <Video className="w-4 h-4 text-amber-500 shrink-0" />
                                    ) : (
                                      <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-semibold truncate">
                                        {msg.mediaFilename || getMediaTypeLabel(msg.msgType)}
                                      </p>
                                      <p className="text-[10px] opacity-75">
                                        {isLoadingMedia
                                          ? 'Mengunduh media...'
                                          : mediaErr
                                          ? mediaErr
                                          : 'Ketuk untuk memuat pratinjau'}
                                      </p>
                                    </div>
                                    <Download className="w-3.5 h-3.5 opacity-70 shrink-0" />
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Message Text Body */}
                            {msg.body && (
                              <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap safe-wrap">
                                {renderSafeWaText(msg.body)}
                              </p>
                            )}

                            {/* Timestamp + Edited + Ticks */}
                            <div className="flex items-center justify-end gap-1.5 mt-1 select-none">
                              {msg.isEdited && <span className="text-[10px] italic opacity-70">diedit</span>}
                              <span className="text-[10px] opacity-70 tabular-nums">
                                {formatLocalTimeOnly(msg.timestampMs)}
                              </span>
                              {msg.fromMe && (
                                <CheckCheck
                                  className={`w-3.5 h-3.5 ${
                                    msg.status === 'read'
                                      ? 'text-sky-500 dark:text-sky-300'
                                      : 'opacity-70'
                                  }`}
                                />
                              )}
                            </div>
                          </div>

                          {/* Hover / Tap Action Trigger */}
                          {msg.msgId && !msg.msgId.startsWith('local-') && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const idKey = msg.msgId || String(msg.id);
                                setActiveActionMsgId((prev) => (prev === idKey ? null : idKey));
                              }}
                              title="Balas, Reaksi, atau Opsi Pesan"
                              className={`p-1 rounded-full bg-white/80 dark:bg-[#152630]/90 border border-slate-200/80 dark:border-[#263d4a] text-slate-500 dark:text-slate-300 shadow-xs transition ${
                                showActions
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover/msg:opacity-100 focus:opacity-100'
                              }`}
                            >
                              <MoreVertical className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Grouped Reactions Pill */}
                        {groupedReacts.length > 0 && (
                          <div
                            className={`flex flex-wrap gap-1 -mt-1.5 z-10 ${
                              msg.fromMe ? 'mr-2' : 'ml-2'
                            }`}
                          >
                            {groupedReacts.map((r) => (
                              <button
                                key={r.emoji}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleReactMessage(msg, r.emoji);
                                }}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs shadow-xs border transition ${
                                  r.byMe
                                    ? 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-400/70'
                                    : 'bg-white dark:bg-[#182933] border-slate-200 dark:border-[#2a414e]'
                                }`}
                              >
                                <span>{r.emoji}</span>
                                {r.count > 1 && <span className="text-[10px] font-bold">{r.count}</span>}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Message Quick Action Bar (Reply / React / Edit / Delete) */}
                        {showActions && msg.msgId && !msg.msgId.startsWith('local-') && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`mt-1.5 z-30 rounded-xl bg-white dark:bg-[#14252f] border border-slate-200 dark:border-[#273f4d] shadow-lg p-1.5 flex flex-wrap items-center gap-1`}
                          >
                            {QUICK_REACTIONS.map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => void handleReactMessage(msg, em)}
                                className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1f3442] text-sm flex items-center justify-center transition"
                              >
                                {em}
                              </button>
                            ))}
                            <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" />
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsg(null);
                                setReplyingTo(msg);
                                setActiveActionMsgId(null);
                                composerInputRef.current?.focus();
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f3442]"
                            >
                              <CornerUpLeft className="w-3.5 h-3.5 text-emerald-500" /> Balas
                            </button>
                            {msg.fromMe && msg.msgType === 'text' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyingTo(null);
                                  setEditingMsg(msg);
                                  setComposerText(msg.body);
                                  setActiveActionMsgId(null);
                                  composerInputRef.current?.focus();
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1f3442]"
                              >
                                <Pencil className="w-3.5 h-3.5 text-sky-500" /> Edit
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteMsg(msg);
                                setActiveActionMsgId(null);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Hapus
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Composer Area */}
              <div className="bg-white/95 dark:bg-[#111f28]/95 border-t border-slate-200/90 dark:border-[#1d303b] shrink-0 z-20">
                {/* Reply / Edit Banner */}
                {(replyingTo || editingMsg) && (
                  <div className="px-4 py-2 bg-slate-50 dark:bg-[#152630] border-b border-slate-200/80 dark:border-[#213744] flex items-center justify-between gap-3">
                    <div className="min-w-0 border-l-[3px] border-emerald-500 pl-2.5">
                      <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        {editingMsg
                          ? 'Mengedit Pesan Terkirim'
                          : `Membalas ${
                              replyingTo?.fromMe ? 'Anda' : replyingTo?.senderName || activeChatItem.name
                            }`}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                        {(editingMsg || replyingTo)?.body || '[Lampiran Media]'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingTo(null);
                        setEditingMsg(null);
                        if (editingMsg) setComposerText('');
                      }}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* QRIS / Tag All Helper Strip */}
                {(attachQris || tagAllGroup) && (
                  <div className="px-4 py-1.5 bg-emerald-50/70 dark:bg-emerald-950/30 border-b border-emerald-200/60 dark:border-emerald-900/40 flex flex-wrap items-center gap-2 text-[11px]">
                    {attachQris && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white font-semibold">
                        <QrCode className="w-3 h-3" /> QRIS Lembaga Dilampirkan
                        <button type="button" onClick={() => setAttachQris(false)}>
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                    {tagAllGroup && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-600 text-white font-semibold">
                        <Users className="w-3 h-3" /> Mention Semua Anggota Grup (Tag All)
                        <button type="button" onClick={() => setTagAllGroup(false)}>
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                  </div>
                )}

                {/* Quick Emoji Popover */}
                {showEmojiPicker && (
                  <div className="px-4 py-2 border-b border-slate-200/80 dark:border-[#1d303b] flex flex-wrap gap-1.5 bg-slate-50 dark:bg-[#0f1c24]">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          setComposerText((prev) => prev + em);
                          composerInputRef.current?.focus();
                        }}
                        className="w-8 h-8 rounded-lg hover:bg-slate-200/80 dark:hover:bg-[#1d313d] text-base flex items-center justify-center transition"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}

                {/* Composer Input Form */}
                <form onSubmit={handleSendComposer} className="px-3 py-2.5 flex items-end gap-2">
                  <div className="flex items-center gap-1 pb-1">
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker((v) => !v)}
                      title="Sisipkan Emoji"
                      className={`p-2 rounded-xl transition ${
                        showEmojiPicker
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1a2c36]'
                      }`}
                    >
                      <Smile className="w-5 h-5" />
                    </button>
                    {!editingMsg && config.qrisUrl && (
                      <button
                        type="button"
                        onClick={() => setAttachQris((v) => !v)}
                        title="Lampirkan Gambar QRIS Resmi"
                        className={`p-2 rounded-xl transition ${
                          attachQris
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1a2c36]'
                        }`}
                      >
                        <QrCode className="w-5 h-5" />
                      </button>
                    )}
                    {!editingMsg && activeChatItem.isGroup && (
                      <button
                        type="button"
                        onClick={() => setTagAllGroup((v) => !v)}
                        title="Mention Semua Anggota Grup (Tag All)"
                        className={`px-2 py-1.5 rounded-xl text-[11px] font-bold transition ${
                          tagAllGroup
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1a2c36]'
                        }`}
                      >
                        @All
                      </button>
                    )}
                  </div>

                  <textarea
                    ref={composerInputRef}
                    rows={1}
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSendComposer();
                      }
                    }}
                    placeholder={
                      editingMsg
                        ? 'Ubah teks pesan lalu tekan Enter...'
                        : 'Ketik pesan... (Enter untuk kirim, Shift+Enter baris baru)'
                    }
                    className="flex-1 max-h-32 min-h-[42px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#172934] border border-slate-200/70 dark:border-[#243b48] focus:border-emerald-500/70 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none resize-none clean-scroll"
                  />

                  <button
                    type="submit"
                    disabled={isSending || (!composerText.trim() && !attachQris)}
                    className="w-10 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition shadow-sm"
                    title={editingMsg ? 'Simpan Edit' : 'Kirim Pesan'}
                  >
                    {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </form>
              </div>
            </>
          ) : (
            /* Empty Right Canvas */
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
                <MessageCircle className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Obrolan WhatsApp Terintegrasi
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1.5 leading-relaxed">
                Pilih percakapan pribadi atau grup di sebelah kiri untuk membaca riwayat pesan lengkap,
                melihat foto profil &amp; anggota grup, serta membalas secara langsung.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
                <button
                  type="button"
                  onClick={handleOpenCompose}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  Tulis Pesan Baru
                </button>
                <button
                  type="button"
                  onClick={() => void handleSyncGroupsAndChats()}
                  disabled={isSyncingGroups || !selectedSessionId}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-[#152630] border border-slate-200 dark:border-[#243b48] text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 text-xs font-semibold transition"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncingGroups ? 'animate-spin' : ''}`} />
                  Sinkronkan Grup &amp; Kontak
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ================= RIGHT INFO DRAWER (KONTAK / ANGGOTA GRUP) ================= */}
        {showInfoDrawer && selectedJid && activeChatItem && (
          <div className="w-full lg:w-[310px] xl:w-[330px] border-t lg:border-t-0 lg:border-l border-slate-200/90 dark:border-[#1d303b] bg-white dark:bg-[#0f1c24] flex flex-col shrink-0 min-h-0 max-h-[55vh] lg:max-h-none">
            <div className="px-4 py-3 border-b border-slate-200/80 dark:border-[#1d303b] flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                {activeChatItem.isGroup ? 'Info Grup WhatsApp' : 'Info Kontak'}
              </h4>
              <button
                type="button"
                onClick={() => setShowInfoDrawer(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1a2c36]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto clean-scroll p-4 space-y-4">
              {isLoadingInfo ? (
                <div className="py-10 flex flex-col items-center gap-2 text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
                  <span className="text-xs">Memuat detail...</span>
                </div>
              ) : (
                <>
                  {/* Profile Header */}
                  <div className="flex flex-col items-center text-center space-y-2">
                    <ChatAvatar
                      name={chatInfo?.name || activeChatItem.name}
                      avatarUrl={chatInfo?.avatarUrl || activeChatItem.avatarUrl}
                      isGroup={activeChatItem.isGroup}
                      sizeClass="w-20 h-20"
                      textClass="text-lg"
                    />
                    <div>
                      <h5 className="text-sm font-bold text-slate-900 dark:text-white safe-wrap">
                        {chatInfo?.name || activeChatItem.name}
                      </h5>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {activeChatItem.isGroup
                          ? `${chatInfo?.participantCount || chatInfo?.participants?.length || 0} Anggota Grup`
                          : chatInfo?.phone || activeChatItem.phone
                          ? `+${chatInfo?.phone || activeChatItem.phone}`
                          : activeChatItem.jid}
                      </p>
                    </div>
                  </div>

                  {/* Quick Pin / Archive Actions */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handlePatchChatStatus({ isPinned: !activeChatItem.isPinned })}
                      className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-[#152630] hover:bg-slate-200 dark:hover:bg-[#1c323f] text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
                    >
                      {activeChatItem.isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                      {activeChatItem.isPinned ? 'Lepas Pin' : 'Sematkan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePatchChatStatus({ isArchived: !activeChatItem.isArchived })}
                      className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-[#152630] hover:bg-slate-200 dark:hover:bg-[#1c323f] text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
                    >
                      {activeChatItem.isArchived ? (
                        <ArchiveRestore className="w-3.5 h-3.5" />
                      ) : (
                        <Archive className="w-3.5 h-3.5" />
                      )}
                      {activeChatItem.isArchived ? 'Keluarkan' : 'Arsipkan'}
                    </button>
                  </div>

                  {/* Matched Donor Card */}
                  {activeChatItem.matchedDonor && (
                    <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/40 space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Donatur Terdaftar DAIKITA
                      </p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {activeChatItem.matchedDonor.namaLengkap} ({activeChatItem.matchedDonor.idDonatur})
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        Komitmen: <strong>{formatRupiah(activeChatItem.matchedDonor.nominalKomitmen)}/bln</strong> · Tgl{' '}
                        {activeChatItem.matchedDonor.tglJatuhTempo}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {activeChatItem.matchedDonor.domisili}, {activeChatItem.matchedDonor.provinsi}
                      </p>
                    </div>
                  )}

                  {/* Bio / Group Description */}
                  {(chatInfo?.about || chatInfo?.description) && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#13222b] border border-slate-200/70 dark:border-[#213643]">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        {activeChatItem.isGroup ? 'Deskripsi Grup' : 'Info / Bio'}
                      </p>
                      <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap safe-wrap">
                        {chatInfo?.description || chatInfo?.about}
                      </p>
                    </div>
                  )}

                  {/* Group Participants List */}
                  {activeChatItem.isGroup && chatInfo && chatInfo.participants.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          Daftar Anggota ({chatInfo.participants.length})
                        </p>
                      </div>
                      {chatInfo.participants.length > 8 && (
                        <input
                          type="text"
                          value={participantSearch}
                          onChange={(e) => setParticipantSearch(e.target.value)}
                          placeholder="Cari anggota grup..."
                          className="w-full px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#152630] text-xs text-slate-900 dark:text-white outline-none"
                        />
                      )}
                      <div className="space-y-1.5 max-h-72 overflow-y-auto clean-scroll pr-1">
                        {filteredParticipants.map((p) => (
                          <div
                            key={p.jid || p.phone}
                            className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#13222b] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {p.name || p.phone}
                              </p>
                              {p.phone && p.name !== p.phone && (
                                <p className="text-[10px] text-slate-400 tabular-nums">+{p.phone}</p>
                              )}
                            </div>
                            {p.isAdmin && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold shrink-0">
                                {p.isSuperAdmin ? 'Pemilik' : 'Admin'}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ================= MODAL: KONFIRMASI HAPUS PESAN ================= */}
      {confirmDeleteMsg && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#111f28] border border-slate-200 dark:border-[#243b48] shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Hapus Pesan Ini?</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                  "{confirmDeleteMsg.body || '[Lampiran Media]'}"
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              {confirmDeleteMsg.fromMe && (
                <button
                  type="button"
                  disabled={isMutatingMsg}
                  onClick={() => void handleDeleteMessage(confirmDeleteMsg, 'everyone')}
                  className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition disabled:opacity-50"
                >
                  {isMutatingMsg ? 'Memproses...' : 'Hapus untuk Semua Orang'}
                </button>
              )}
              <button
                type="button"
                disabled={isMutatingMsg}
                onClick={() => void handleDeleteMessage(confirmDeleteMsg, 'local')}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#1a2c36] dark:hover:bg-[#233a47] text-slate-800 dark:text-slate-100 text-xs font-semibold transition disabled:opacity-50"
              >
                Hapus dari Riwayat Ini Saja
              </button>
              <button
                type="button"
                disabled={isMutatingMsg}
                onClick={() => setConfirmDeleteMsg(null)}
                className="w-full py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: TULIS PESAN BARU ================= */}
      {showComposeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#111f28] border border-slate-200 dark:border-[#243b48] shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-[#1d303b] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="w-4 h-4 text-emerald-500" />
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Tulis Pesan WhatsApp Baru</h4>
              </div>
              <button
                type="button"
                onClick={() => setShowComposeModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1a2c36]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCompose} className="p-5 space-y-4">
              {/* Target Mode Tabs */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#162731]">
                {(
                  [
                    { id: 'donatur', label: 'Donatur' },
                    { id: 'grup', label: 'Grup WA' },
                    { id: 'manual', label: 'Nomor Manual' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setComposeMode(m.id)}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition ${
                      composeMode === m.id
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {composeMode === 'donatur' && (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={composeDonorSearch}
                    onChange={(e) => setComposeDonorSearch(e.target.value)}
                    placeholder="Cari nama donatur, ID, atau nomor WA..."
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#162731] text-xs text-slate-900 dark:text-white outline-none border border-transparent focus:border-emerald-500"
                  />
                  <div className="max-h-40 overflow-y-auto clean-scroll rounded-xl border border-slate-200 dark:border-[#243b48] divide-y divide-slate-100 dark:divide-[#1c303c]">
                    {filteredComposeDonors.map((d) => {
                      const active = composeSelectedDonorId === d.idDonatur;
                      return (
                        <button
                          key={d.idDonatur}
                          type="button"
                          onClick={() => setComposeSelectedDonorId(d.idDonatur)}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition ${
                            active
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182b36]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{d.namaLengkap}</p>
                            <p className="text-[11px] opacity-75">
                              {d.idDonatur} · {d.noWa}
                            </p>
                          </div>
                          {active && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {composeMode === 'grup' && (
                <div className="space-y-2">
                  {isLoadingComposeGroups ? (
                    <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
                      Memuat daftar grup WhatsApp...
                    </div>
                  ) : composeGroupList.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      Belum ada daftar grup WA pada perangkat ini.
                    </p>
                  ) : (
                    <div className="max-h-44 overflow-y-auto clean-scroll rounded-xl border border-slate-200 dark:border-[#243b48] divide-y divide-slate-100 dark:divide-[#1c303c]">
                      {composeGroupList.map((g) => {
                        const active = composeSelectedGroupId === g.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => setComposeSelectedGroupId(g.id)}
                            className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition ${
                              active
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182b36]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{g.subject}</p>
                              <p className="text-[11px] opacity-75">{g.size} anggota</p>
                            </div>
                            {active && <Check className="w-4 h-4 text-emerald-500 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {composeMode === 'manual' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Nomor WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={composeManualPhone}
                      onChange={(e) => setComposeManualPhone(e.target.value)}
                      placeholder="0812xxxxxxxx"
                      className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#162731] text-xs text-slate-900 dark:text-white outline-none border border-transparent focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Nama Kontak (Opsional)
                    </label>
                    <input
                      type="text"
                      value={composeManualName}
                      onChange={(e) => setComposeManualName(e.target.value)}
                      placeholder="Misal: Ust. Ahmad"
                      className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#162731] text-xs text-slate-900 dark:text-white outline-none border border-transparent focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Isi Pesan (Kosongkan jika hanya ingin membuka riwayat obrolan)
                </label>
                <textarea
                  rows={3}
                  value={composeInitialMessage}
                  onChange={(e) => setComposeInitialMessage(e.target.value)}
                  placeholder="Assalamu'alaikum warahmatullahi wabarakatuh..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#162731] text-xs text-slate-900 dark:text-white outline-none border border-transparent focus:border-emerald-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowComposeModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2c36]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSendingCompose}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition"
                >
                  {isSendingCompose ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {composeInitialMessage.trim() ? 'Kirim Pesan' : 'Buka Obrolan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL: IMAGE LIGHTBOX ================= */}
      {lightboxMedia && (
        <div
          onClick={() => setLightboxMedia(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl max-h-[90vh] flex flex-col items-center gap-3"
          >
            <div className="flex items-center gap-2 self-end">
              <a
                href={lightboxMedia.src}
                download={lightboxMedia.fileName || 'gambar-wa.jpg'}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition"
              >
                <Download className="w-4 h-4" /> Unduh
              </a>
              <button
                type="button"
                onClick={() => setLightboxMedia(null)}
                className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={lightboxMedia.src}
              alt={lightboxMedia.caption || 'Pratinjau gambar'}
              className="max-h-[76vh] max-w-full rounded-xl object-contain shadow-2xl"
            />
            {lightboxMedia.caption && (
              <p className="text-xs text-slate-200 bg-black/50 px-4 py-2 rounded-xl max-w-xl text-center">
                {lightboxMedia.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
