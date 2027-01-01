import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Heart,
  Home,
  MessageCircle,
  Plus,
  Route,
  Search,
  Send,
  Settings,
  Sparkles,
  User,
  UserPlus,
  Users,
  Wand2,
  X,
} from 'lucide-react';

interface PreviewMember {
  id: string;
  name: string;
  role: string;
  personality: string;
  color: string;
  isChar?: boolean;
  isUser?: boolean;
  isAdmin?: boolean;
}

interface PreviewMessage {
  id: string;
  senderName: string;
  isChar?: boolean;
  isUser?: boolean;
  text: string;
  dayLabel: string;
  timeLabel: string;
  replyToSender?: string;
  replyToText?: string;
  reactions?: string[];
}

interface PreviewChat {
  id: string;
  type: 'group' | 'dm';
  name: string;
  emoji: string;
  description: string;
  avatarBg: string;
  contactRole?: string;
  includeUser?: boolean;
  unreadCount: number;
  members: PreviewMember[];
  messages: PreviewMessage[];
}

type PhoneTab = 'feed' | 'whatsapp' | 'studio' | 'plot' | 'profile';
type WaFilter = 'all' | 'groups' | 'dms' | 'unread';

const MEMBER_COLORS = ['#53bdeb', '#fb923c', '#f472b6', '#a78bfa', '#facc15', '#34d399'];

const INITIAL_CHATS: PreviewChat[] = [
  {
    id: 'grp_klinik',
    type: 'group',
    name: 'Geng Klinik Malam',
    emoji: '💊',
    description: 'After-shift supper plans, shift swaps & clinic tea',
    avatarBg: 'linear-gradient(135deg, #00a884, #005c4b)',
    includeUser: false,
    unreadCount: 3,
    members: [
      { id: '__char__', name: 'Maklang', role: 'Phone Owner', personality: 'Observant, warm, sharp wit', color: '#25d366', isChar: true },
      { id: 'm_farah', name: 'Farah', role: 'Senior Nurse', personality: 'Blunt, gossips in bursts, loyal', color: '#fb923c', isAdmin: true },
      { id: 'm_hana', name: 'Hana', role: 'Junior Pharmacist', personality: 'Double-texter, panicked intern energy', color: '#f472b6' },
      { id: 'm_amir', name: 'Dr. Amir', role: 'Clinic Doctor', personality: 'Deadpan one-liners, coffee addict', color: '#53bdeb' },
    ],
    messages: [
      {
        id: 'm1',
        senderName: 'Hana',
        text: 'Kaklin... printer label buat hal lagi pagi ni 😭',
        dayLabel: '3 DAYS AGO',
        timeLabel: '9:14 AM',
      },
      {
        id: 'm2',
        senderName: 'Maklang',
        isChar: true,
        text: 'Tarik plug belakang dia tunggu 10 saat Hana. Jangan ketuk pulak macam minggu lepas haha',
        dayLabel: '3 DAYS AGO',
        timeLabel: '9:16 AM',
        reactions: ['😂'],
      },
      {
        id: 'm3',
        senderName: 'Dr. Amir',
        text: 'Confirm dah ketuk dulu sebelum tanya.',
        dayLabel: '3 DAYS AGO',
        timeLabel: '9:18 AM',
      },
      {
        id: 'm4',
        senderName: 'Farah',
        text: 'Weh malam ni jadi tak mamak seksyen 7 lepas tutup?',
        dayLabel: 'YESTERDAY',
        timeLabel: '8:42 PM',
      },
      {
        id: 'm5',
        senderName: 'Farah',
        text: 'Aku craving roti canai banjir dengan teh ais ikat tepi gila ni',
        dayLabel: 'YESTERDAY',
        timeLabel: '8:42 PM',
      },
      {
        id: 'm6',
        senderName: 'Maklang',
        isChar: true,
        text: 'Onz tapi aku tak boleh lama, Syaheem singgah rumah malam ni.',
        dayLabel: 'YESTERDAY',
        timeLabel: '8:45 PM',
        replyToSender: 'Farah',
        replyToText: 'Weh malam ni jadi tak mamak seksyen 7 lepas tutup?',
      },
      {
        id: 'm7',
        senderName: 'Farah',
        text: 'Ehem ehem 👀 patutlah dari tadi tengok jam je',
        dayLabel: 'TODAY',
        timeLabel: '6:12 PM',
        reactions: ['👀', '😂'],
      },
      {
        id: 'm8',
        senderName: 'Hana',
        text: 'Kaklin balik awal pun sempat lagi pakai tudung kemas-kemas tadi saya nampak haha',
        dayLabel: 'TODAY',
        timeLabel: '6:15 PM',
      },
      {
        id: 'm9',
        senderName: 'Dr. Amir',
        text: 'Tapaukan aku teh o ais limau kalau lalu.',
        dayLabel: 'TODAY',
        timeLabel: '6:18 PM',
      },
    ],
  },
  {
    id: 'dm_user',
    type: 'dm',
    name: 'Syaheem',
    emoji: '❤️',
    description: 'Private chat with You',
    contactRole: 'You',
    avatarBg: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
    includeUser: true,
    unreadCount: 1,
    members: [
      { id: '__char__', name: 'Maklang', role: 'Phone Owner', personality: 'Warm & teasing', color: '#25d366', isChar: true },
      { id: '__user__', name: 'Syaheem', role: 'You', personality: 'Direct, playful', color: '#53bdeb', isUser: true },
    ],
    messages: [
      {
        id: 'u1',
        senderName: 'Syaheem',
        isUser: true,
        text: 'Maklang, shift habis pukul berapa hari ni?',
        dayLabel: 'YESTERDAY',
        timeLabel: '5:30 PM',
      },
      {
        id: 'u2',
        senderName: 'Maklang',
        isChar: true,
        text: 'Pukul 7 macam biasa. Kenapa, nak tumpang makan ke?',
        dayLabel: 'YESTERDAY',
        timeLabel: '5:34 PM',
      },
      {
        id: 'u3',
        senderName: 'Syaheem',
        isUser: true,
        text: 'Saya singgah bawak teh tarik panas sekali. Jangan tidur awal sangat.',
        dayLabel: 'TODAY',
        timeLabel: '7:42 PM',
        reactions: ['❤️'],
      },
      {
        id: 'u4',
        senderName: 'Maklang',
        isChar: true,
        text: 'Eloklah, pintu pagar Maklang tak kunci lagi. Hati-hati jalan licin hujan baru berhenti.',
        dayLabel: 'TODAY',
        timeLabel: '7:45 PM',
      },
    ],
  },
  {
    id: 'grp_family',
    type: 'group',
    name: 'Keluarga Hajah Aminah',
    emoji: '🌙',
    description: 'Family updates, weekend kenduri & forwarded prayers',
    avatarBg: 'linear-gradient(135deg, #7c3aed, #4c1d95)',
    includeUser: false,
    unreadCount: 2,
    members: [
      { id: '__char__', name: 'Maklang', role: 'Phone Owner', personality: 'Calm peacemaker', color: '#25d366', isChar: true },
      { id: 'f_mira', name: 'Kak Mira', role: 'Older Sister', personality: 'Nosy, caring, sends long voice notes', color: '#f472b6', isAdmin: true },
      { id: 'f_paklong', name: 'Pak Long', role: 'Uncle', personality: 'Forwards 6AM quotes & durian photos', color: '#facc15' },
    ],
    messages: [
      {
        id: 'fm1',
        senderName: 'Pak Long',
        text: 'Assalamualaikum semua, buah durian dusun belakang dah mula gugur.',
        dayLabel: '2 DAYS AGO',
        timeLabel: '7:05 AM',
      },
      {
        id: 'fm2',
        senderName: 'Kak Mira',
        text: 'Alin hujung minggu ni free tak? Ibu tanya bila nak balik kampung.',
        dayLabel: 'TODAY',
        timeLabel: '11:20 AM',
      },
      {
        id: 'fm3',
        senderName: 'Maklang',
        isChar: true,
        text: 'Tengok jadual shift Sabtu ni dulu Kak, kalau sempat petang Jumaat Alin gerak.',
        dayLabel: 'TODAY',
        timeLabel: '11:29 AM',
      },
    ],
  },
  {
    id: 'dm_aina',
    type: 'dm',
    name: 'Aina',
    emoji: '🌸',
    description: 'University best friend',
    contactRole: 'Best Friend',
    avatarBg: 'linear-gradient(135deg, #db2777, #9d174d)',
    includeUser: false,
    unreadCount: 0,
    members: [
      { id: '__char__', name: 'Maklang', role: 'Phone Owner', personality: 'Honest with bestie', color: '#25d366', isChar: true },
      { id: 'a1', name: 'Aina', role: 'Best Friend', personality: 'Unfiltered, reads between every line', color: '#f472b6' },
    ],
    messages: [
      {
        id: 'am1',
        senderName: 'Aina',
        text: 'Weiii kau jangan buat-buat lupa nak update aku pasal malam ni.',
        dayLabel: 'TODAY',
        timeLabel: '4:10 PM',
      },
      {
        id: 'am2',
        senderName: 'Maklang',
        isChar: true,
        text: 'Takde apa sangat pun lah Aina, kau ni over betul 😂',
        dayLabel: 'TODAY',
        timeLabel: '4:14 PM',
      },
    ],
  },
];

const BACKFILL_PACKS: PreviewMessage[][] = [
  [
    { id: 'bf1', senderName: 'Farah', text: 'Siapa punya bekas Tupperware merah dalam peti ais klinik ni? Seminggu dah tak bertuan.', dayLabel: 'LAST WEEK', timeLabel: '1:12 PM' },
    { id: 'bf2', senderName: 'Hana', text: 'Eh tu bukan Kaklin punya ke yang bawak sambal paru hari tu??', dayLabel: 'LAST WEEK', timeLabel: '1:14 PM' },
    { id: 'bf3', senderName: 'Maklang', isChar: true, text: 'Astaga patutlah aku cari kat dapur tak jumpa 😭 jangan buang wei mahal Tupperware tu!', dayLabel: 'LAST WEEK', timeLabel: '1:18 PM', reactions: ['😂'] },
    { id: 'bf4', senderName: 'Dr. Amir', text: 'Kalau lambat 5 minit lagi dah selamat jadi hak milik pantri.', dayLabel: 'LAST WEEK', timeLabel: '1:20 PM' },
  ],
  [
    { id: 'bf5', senderName: 'Hana', text: 'Korang, patient bilik 2 tadi puji Kaklin cakap suara tenang je terangkan ubat.', dayLabel: '2 WEEKS AGO', timeLabel: '4:40 PM' },
    { id: 'bf6', senderName: 'Maklang', isChar: true, text: 'Alhamdulillah, pakcik tu memang selalu risau pasal dos darah tinggi dia.', dayLabel: '2 WEEKS AGO', timeLabel: '4:44 PM', reactions: ['❤️'] },
    { id: 'bf7', senderName: 'Farah', text: 'Dia tak tahu je kalau Maklang dah penat belakang kaunter macam mana muka 😂', dayLabel: '2 WEEKS AGO', timeLabel: '4:46 PM' },
  ],
];

export function LivePhonePreviewTab() {
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('whatsapp');
  const [chats, setChats] = useState<PreviewChat[]>(INITIAL_CHATS);
  const [activeChatId, setActiveChatId] = useState<string>('');
  const [filter, setFilter] = useState<WaFilter>('all');
  const [search, setSearch] = useState<string>('');
  const [showCurate, setShowCurate] = useState<boolean>(false);
  const [direction, setDirection] = useState<string>('');
  const [draftMsg, setDraftMsg] = useState<string>('');
  const [sendAsId, setSendAsId] = useState<string>('__char__');
  const [newMemberName, setNewMemberName] = useState<string>('');
  const [newMemberRole, setNewMemberRole] = useState<string>('');
  const [newMemberPers, setNewMemberPers] = useState<string>('');
  const [backfillIndex, setBackfillIndex] = useState<number>(0);
  const [statusBanner, setStatusBanner] = useState<string>('');

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId],
  );

  const unreadTotal = useMemo(
    () => chats.reduce((sum, c) => sum + c.unreadCount, 0),
    [chats],
  );

  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats.filter((c) => {
      if (filter === 'groups' && c.type !== 'group') return false;
      if (filter === 'dms' && c.type !== 'dm') return false;
      if (filter === 'unread' && c.unreadCount <= 0) return false;
      if (q) {
        const last = c.messages[c.messages.length - 1]?.text || '';
        const mems = c.members.map((m) => m.name).join(' ');
        if (!`${c.name} ${c.description} ${mems} ${last}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [chats, filter, search]);

  const flashStatus = (msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => {
      setStatusBanner((prev) => (prev === msg ? '' : prev));
    }, 2400);
  };

  const openChat = (chat: PreviewChat) => {
    setActiveChatId(chat.id);
    setShowCurate(false);
    setSendAsId('__char__');
    if (chat.unreadCount > 0) {
      setChats((prev) => prev.map((c) => (c.id === chat.id ? { ...c, unreadCount: 0 } : c)));
    }
  };

  const handleBackfillHistory = () => {
    if (!activeChat) return;
    const pack = BACKFILL_PACKS[backfillIndex % BACKFILL_PACKS.length];
    const stamp = Date.now();
    const mapped = pack.map((m, i) => ({
      ...m,
      id: `bf_${stamp}_${i}`,
      senderName: activeChat.type === 'dm' && !m.isChar ? activeChat.name : m.senderName,
    }));
    setChats((prev) =>
      prev.map((c) =>
        c.id === activeChat.id ? { ...c, messages: [...mapped, ...c.messages] } : c,
      ),
    );
    setBackfillIndex((n) => n + 1);
    flashStatus(`Prepended ${mapped.length} earlier multi-day history messages`);
  };

  const handleContinueChat = () => {
    if (!activeChat) return;
    const dir = direction.trim();
    const other = activeChat.members.find((m) => !m.isChar) || activeChat.members[0];
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const generated: PreviewMessage[] = [
      {
        id: `gen_${Date.now()}_1`,
        senderName: other.name,
        isUser: other.isUser,
        text: dir
          ? `Eh betul ke ni — "${dir}"? Cerita habis sikit 👀`
          : activeChat.type === 'group'
            ? 'Korang jangan senyap je, jadi tak hujung minggu ni?'
            : 'Dah sampai rumah ke belum tu?',
        dayLabel: 'TODAY',
        timeLabel: nowTime,
        reactions: ['👀'],
      },
      {
        id: `gen_${Date.now()}_2`,
        senderName: 'Maklang',
        isChar: true,
        text: dir
          ? 'Sabar lah haha nanti aku cerita satu-satu, baru je duduk ni.'
          : 'Baru sampai ni, bagi aku tarik nafas 5 minit dulu haha.',
        dayLabel: 'TODAY',
        timeLabel: nowTime,
      },
    ];
    setChats((prev) =>
      prev.map((c) =>
        c.id === activeChat.id ? { ...c, messages: [...c.messages, ...generated] } : c,
      ),
    );
    setDirection('');
    flashStatus('Generated live replies using active Tauri preset style');
  };

  const handleSendMessage = () => {
    if (!activeChat || !draftMsg.trim()) return;
    const chosen = activeChat.members.find((m) => m.id === sendAsId);
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newMsg: PreviewMessage = {
      id: `msg_${Date.now()}`,
      senderName: chosen ? chosen.name : 'Maklang',
      isChar: chosen ? Boolean(chosen.isChar) : true,
      isUser: chosen ? Boolean(chosen.isUser) : false,
      text: draftMsg.trim(),
      dayLabel: 'TODAY',
      timeLabel: nowTime,
    };
    setChats((prev) =>
      prev.map((c) =>
        c.id === activeChat.id ? { ...c, messages: [...c.messages, newMsg] } : c,
      ),
    );
    setDraftMsg('');
  };

  const handleAddMember = () => {
    if (!activeChat || !newMemberName.trim()) return;
    const member: PreviewMember = {
      id: `mem_${Date.now()}`,
      name: newMemberName.trim(),
      role: newMemberRole.trim() || 'Friend',
      personality: newMemberPers.trim() || 'Sharp, playful texter',
      color: MEMBER_COLORS[activeChat.members.length % MEMBER_COLORS.length],
    };
    setChats((prev) =>
      prev.map((c) =>
        c.id === activeChat.id ? { ...c, members: [...c.members, member] } : c,
      ),
    );
    setNewMemberName('');
    setNewMemberRole('');
    setNewMemberPers('');
    flashStatus(`Curated "${member.name}" into ${activeChat.name}`);
  };

  const handleRemoveMember = (memberId: string) => {
    if (!activeChat) return;
    setChats((prev) =>
      prev.map((c) =>
        c.id === activeChat.id
          ? { ...c, members: c.members.filter((m) => m.isChar || m.id !== memberId) }
          : c,
      ),
    );
  };

  const toggleReaction = (msgId: string, emoji: string) => {
    if (!activeChat) return;
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== activeChat.id) return c;
        return {
          ...c,
          messages: c.messages.map((m) => {
            if (m.id !== msgId) return m;
            const cur = m.reactions || [];
            const next = cur.includes(emoji) ? cur.filter((x) => x !== emoji) : [...cur, emoji];
            return { ...m, reactions: next };
          }),
        };
      }),
    );
  };

  const isWa = phoneTab === 'whatsapp';

  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
      {/* Left: Interactive Live Phone Shell */}
      <div className="lg:col-span-6 flex justify-center">
        <div
          className={`w-full max-w-[430px] h-[min(740px,calc(100dvh-150px))] min-h-[540px] rounded-[22px] border flex flex-col overflow-hidden shadow-2xl transition-colors ${
            isWa
              ? 'bg-[#0b141a] border-[#24343e]'
              : 'bg-[#09090b] border-[#27272a]'
          }`}
        >
          {/* Polished Frosted Top Bar */}
          <div
            className={`flex items-center justify-between px-4 py-3 border-b shrink-0 backdrop-blur-md ${
              isWa
                ? 'bg-[#111b21]/95 border-[#222e35]'
                : 'bg-[#0f0f12]/90 border-[#222226]'
            }`}
          >
            <div className="flex items-center gap-2">
              {isWa ? (
                <span className="flex items-center gap-2 text-[17px] font-bold tracking-tight text-[#25d366]">
                  <MessageCircle className="h-5 w-5" aria-hidden="true" />
                  WhatsApp
                </span>
              ) : (
                <span className="text-[17px] font-bold tracking-tight bg-gradient-to-r from-[#f09433] via-[#dc2743] to-[#bc1888] bg-clip-text text-transparent">
                  CharGram
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (isWa) {
                    const id = `grp_custom_${Date.now()}`;
                    const fresh: PreviewChat = {
                      id,
                      type: 'group',
                      name: 'Weekend Cafe Hopping',
                      emoji: '☕',
                      description: 'New curated group chat',
                      avatarBg: 'linear-gradient(135deg, #ea580c, #9a3412)',
                      unreadCount: 0,
                      members: [
                        { id: '__char__', name: 'Maklang', role: 'Phone Owner', personality: 'Main character', color: '#25d366', isChar: true },
                        { id: 'c_nina', name: 'Nina', role: 'Cafe Buddy', personality: 'Aesthetic food photographer', color: '#a78bfa', isAdmin: true },
                      ],
                      messages: [
                        { id: `cm_${Date.now()}`, senderName: 'Nina', text: 'Sabtu ni cuba matcha baru dekat Subang jom!', dayLabel: 'TODAY', timeLabel: '10:05 AM' },
                      ],
                    };
                    setChats((prev) => [fresh, ...prev]);
                    setActiveChatId(id);
                    setShowCurate(true);
                    flashStatus('Created new curated group');
                  } else {
                    setPhoneTab('studio');
                  }
                }}
                aria-label="Quick create"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#e2e8f0] hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => flashStatus('Settings gear lives cleanly in the top bar (v3.15.0)')}
                aria-label="Settings"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#e2e8f0] hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Main Scrollable Viewport */}
          <div className="flex-1 overflow-y-auto flex flex-col min-h-0">
            {phoneTab === 'whatsapp' && !activeChat && (
              <div className="flex flex-col flex-1 bg-[#0b141a]">
                <div className="bg-[#111b21] border-b border-[#222e35] px-3.5 py-2.5 space-y-2.5">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-[#8696a0] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search Maklang's groups, DMs, or members..."
                      className="w-full rounded-xl bg-[#202c33] pl-8 pr-3 py-2 text-xs text-[#e9edef] placeholder:text-[#8696a0] border border-transparent focus:border-[#00a884] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {([
                      ['all', `All (${chats.length})`],
                      ['groups', `Groups (${chats.filter((c) => c.type === 'group').length})`],
                      ['dms', `Personal DMs (${chats.filter((c) => c.type === 'dm').length})`],
                      ['unread', `Unread (${chats.filter((c) => c.unreadCount > 0).length})`],
                    ] as Array<[WaFilter, string]>).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setFilter(id)}
                        className={`rounded-full px-3 py-1 text-[11.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          filter === id
                            ? 'bg-[#0a332c] text-[#25d366] font-semibold'
                            : 'bg-[#202c33] text-[#aebac1] hover:text-[#e9edef]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {statusBanner && (
                    <div className="text-[11px] font-medium text-[#25d366]">{statusBanner}</div>
                  )}
                </div>

                <div className="divide-y divide-[#222e35]/70">
                  {filteredChats.map((chat) => {
                    const last = chat.messages[chat.messages.length - 1];
                    return (
                      <button
                        key={chat.id}
                        type="button"
                        onClick={() => openChat(chat)}
                        className="w-full text-left flex items-center gap-3 px-3.5 py-3 hover:bg-[#182229] transition-colors cursor-pointer"
                      >
                        <div
                          className="relative h-12 w-12 rounded-full flex items-center justify-center text-lg shrink-0 shadow-md"
                          style={{ background: chat.avatarBg }}
                        >
                          <span>{chat.emoji}</span>
                          <span className="absolute -right-0.5 -bottom-0.5 h-4 w-4 rounded-full bg-[#0b141a] border border-[#222e35] flex items-center justify-center text-[#25d366]">
                            {chat.type === 'group' ? (
                              <Users className="h-2.5 w-2.5" aria-hidden="true" />
                            ) : (
                              <User className="h-2.5 w-2.5" aria-hidden="true" />
                            )}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[13.5px] font-semibold text-[#e9edef] truncate">
                              {chat.name}
                            </span>
                            <span
                              className={`text-[10.5px] tabular-nums shrink-0 ${
                                chat.unreadCount > 0 ? 'text-[#25d366] font-semibold' : 'text-[#8696a0]'
                              }`}
                            >
                              {last ? (last.dayLabel === 'TODAY' ? last.timeLabel : last.dayLabel) : ''}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <span className="text-xs text-[#8696a0] truncate">
                              {last?.isChar ? (
                                <span className="text-[#53bdeb] mr-1">✓✓</span>
                              ) : chat.type === 'group' && last ? (
                                <span className="text-[#cbd5e1]">{last.senderName}: </span>
                              ) : null}
                              {last?.text || chat.description}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-[10px] text-[#667781] tabular-nums">
                                {chat.messages.length}
                              </span>
                              {chat.unreadCount > 0 && (
                                <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#25d366] px-1 text-[10px] font-bold text-[#0b141a] tabular-nums">
                                  {chat.unreadCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {phoneTab === 'whatsapp' && activeChat && (
              <div className="flex flex-col flex-1 bg-[#0b141a] min-h-0">
                {/* Chat Header */}
                <div className="sticky top-0 z-10 flex items-center gap-2 bg-[#1f2c34] border-b border-[#293841] px-2.5 py-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveChatId('')}
                    aria-label="Back to WhatsApp chats"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#e9edef] hover:bg-white/10 cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <div
                    className="h-9 w-9 rounded-full flex items-center justify-center text-base shrink-0"
                    style={{ background: activeChat.avatarBg }}
                  >
                    {activeChat.emoji}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCurate((v) => !v)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="text-[13.5px] font-semibold text-[#e9edef] truncate">
                      {activeChat.name}
                    </div>
                    <div className="text-[11px] text-[#8696a0] truncate">
                      {activeChat.type === 'group'
                        ? activeChat.members.map((m) => m.name).join(', ')
                        : activeChat.contactRole || 'Personal DM'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCurate((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      showCurate
                        ? 'bg-[#00a884] text-[#052215]'
                        : 'bg-[#2a3942] text-[#e9edef] hover:bg-[#344651]'
                    }`}
                  >
                    <Users className="h-3 w-3" aria-hidden="true" />
                    Curate
                  </button>
                </div>

                {/* History & Direction Action Strip */}
                <div className="bg-[#111b21] border-b border-[#222e35] px-2.5 py-2 space-y-1.5 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleBackfillHistory}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#202c33] hover:bg-[#2a3942] px-2.5 py-1.5 text-[11px] font-semibold text-[#e9edef] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Clock className="h-3 w-3 text-[#25d366]" aria-hidden="true" />
                      +15 Earlier History
                    </button>
                    <button
                      type="button"
                      onClick={handleContinueChat}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#00a884] hover:bg-[#06b68f] px-2.5 py-1.5 text-[11px] font-semibold text-[#052215] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Continue (+8)
                    </button>
                  </div>
                  <input
                    type="text"
                    value={direction}
                    onChange={(e) => setDirection(e.target.value)}
                    placeholder="Steer next replies / drama (optional)..."
                    className="w-full rounded-lg bg-[#0b141a] border border-[#26343d] px-2.5 py-1.5 text-[11.5px] text-[#e9edef] placeholder:text-[#667781] focus:border-[#00a884] focus:outline-none"
                  />
                  {statusBanner && (
                    <div className="text-[11px] font-medium text-[#25d366]">{statusBanner}</div>
                  )}
                </div>

                {/* Member Curation Drawer */}
                {showCurate && (
                  <div className="bg-[#111b21] border-b border-[#293841] p-3 space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#25d366]">
                        Curate {activeChat.type === 'group' ? `Members (${activeChat.members.length})` : 'Contact'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCurate(false)}
                        className="text-xs text-[#8696a0] hover:text-white cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {activeChat.members.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#182229] border border-[#26343d] px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="text-xs font-semibold truncate"
                                style={{ color: m.color }}
                              >
                                {m.name}
                              </span>
                              <span className="text-[10px] text-[#8696a0] truncate">
                                · {m.role}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-[#aebac1] truncate">
                              {m.personality}
                            </div>
                          </div>
                          {!m.isChar && (
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m.id)}
                              aria-label={`Remove ${m.name}`}
                              className="text-[#8696a0] hover:text-[#f87171] p-1 cursor-pointer shrink-0"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    {activeChat.type === 'group' && (
                      <div className="rounded-lg border border-dashed border-[#2d424d] bg-[#141e24] p-2 space-y-1.5">
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={newMemberName}
                            onChange={(e) => setNewMemberName(e.target.value)}
                            placeholder="New member name"
                            className="flex-1 min-w-0 rounded-md bg-[#0b141a] border border-[#26343d] px-2 py-1 text-[11.5px] text-[#e9edef] focus:border-[#00a884] focus:outline-none"
                          />
                          <input
                            type="text"
                            value={newMemberRole}
                            onChange={(e) => setNewMemberRole(e.target.value)}
                            placeholder="Role"
                            className="w-24 rounded-md bg-[#0b141a] border border-[#26343d] px-2 py-1 text-[11.5px] text-[#e9edef] focus:border-[#00a884] focus:outline-none"
                          />
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={newMemberPers}
                            onChange={(e) => setNewMemberPers(e.target.value)}
                            placeholder="Personality / texting vibe"
                            className="flex-1 min-w-0 rounded-md bg-[#0b141a] border border-[#26343d] px-2 py-1 text-[11.5px] text-[#e9edef] focus:border-[#00a884] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleAddMember}
                            className="inline-flex items-center gap-1 rounded-md bg-[#00a884] px-2.5 py-1 text-[11px] font-semibold text-[#052215] whitespace-nowrap cursor-pointer"
                          >
                            <UserPlus className="h-3 w-3" aria-hidden="true" />
                            Add
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Scrollable Message Thread */}
                <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5">
                  {activeChat.messages.map((m, idx) => {
                    const prevDay = idx > 0 ? activeChat.messages[idx - 1].dayLabel : '';
                    const showDay = m.dayLabel !== prevDay;
                    const isOut = Boolean(m.isChar);
                    const senderObj = activeChat.members.find((x) => x.name === m.senderName);
                    return (
                      <div key={m.id} className="flex flex-col">
                        {showDay && (
                          <div className="self-center my-1.5 rounded-lg bg-[#182229] border border-[#24323b] px-2.5 py-0.5 text-[10px] font-semibold text-[#8696a0] tracking-wide">
                            {m.dayLabel}
                          </div>
                        )}
                        <div
                          className={`max-w-[84%] flex flex-col ${
                            isOut ? 'self-end items-end' : 'self-start items-start'
                          }`}
                        >
                          <div
                            onClick={() => toggleReaction(m.id, '😂')}
                            title="Tap bubble to toggle reaction"
                            className={`rounded-xl px-2.5 py-1.5 text-[12.5px] leading-snug shadow-sm cursor-pointer ${
                              isOut
                                ? 'bg-[#005c4b] text-[#e9edef] rounded-tr-sm'
                                : 'bg-[#202c33] text-[#e9edef] rounded-tl-sm'
                            }`}
                          >
                            {!isOut && activeChat.type === 'group' && (
                              <div
                                className="text-[11px] font-bold mb-0.5"
                                style={{ color: senderObj?.color || '#53bdeb' }}
                              >
                                {m.senderName}
                              </div>
                            )}
                            {m.replyToText && (
                              <div className="mb-1 rounded-md bg-black/25 border-l-2 border-[#25d366] px-2 py-1 text-[11px]">
                                <div className="font-semibold text-[#25d366] text-[10.5px]">
                                  {m.replyToSender}
                                </div>
                                <div className="text-[#cbd5e1] truncate">{m.replyToText}</div>
                              </div>
                            )}
                            <div>{m.text}</div>
                            <div className="mt-0.5 flex items-center justify-end gap-1 text-[9.5px] text-[#e9edef]/60 tabular-nums">
                              <span>{m.timeLabel}</span>
                              {isOut && <span className="text-[#53bdeb] tracking-tighter">✓✓</span>}
                            </div>
                          </div>
                          {m.reactions && m.reactions.length > 0 && (
                            <div className="-mt-1.5 mr-1 rounded-full bg-[#182229] border border-[#2a3942] px-1.5 py-0.5 text-[10.5px] shadow">
                              {m.reactions.join(' ')}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Sticky Composer */}
                <div className="bg-[#1f2c34] border-t border-[#293841] px-2.5 py-2 space-y-1.5 shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] text-[#8696a0] whitespace-nowrap">Send as:</span>
                    <select
                      value={sendAsId}
                      onChange={(e) => setSendAsId(e.target.value)}
                      className="flex-1 rounded-md bg-[#2a3942] border border-[#354752] px-2 py-1 text-[11px] text-[#e9edef] focus:outline-none"
                    >
                      {activeChat.members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} {m.isChar ? '(Her)' : m.isUser ? '(You)' : `(${m.role})`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={draftMsg}
                      onChange={(e) => setDraftMsg(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSendMessage();
                      }}
                      placeholder="Type a message..."
                      className="flex-1 rounded-full bg-[#2a3942] px-3.5 py-2 text-xs text-[#e9edef] placeholder:text-[#8696a0] border border-transparent focus:border-[#00a884] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSendMessage}
                      aria-label="Send message"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#00a884] text-[#052215] hover:brightness-110 transition cursor-pointer shrink-0"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {phoneTab === 'feed' && (
              <div className="p-4 space-y-4 bg-[#09090b] flex-1">
                <div className="flex items-center gap-3 overflow-x-auto pb-2 border-b border-[#222]">
                  {[
                    { name: 'maklang', ring: true, note: 'Lepas shift kopi?' },
                    { name: 'Your Story', ring: false, note: '' },
                  ].map((s) => (
                    <div key={s.name} className="flex flex-col items-center gap-1 shrink-0">
                      <div
                        className={`h-14 w-14 rounded-full p-[2.5px] ${
                          s.ring
                            ? 'bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888]'
                            : 'bg-[#2a2a2e]'
                        }`}
                      >
                        <div className="h-full w-full rounded-full bg-[#18181b] flex items-center justify-center text-sm font-bold text-white border-2 border-[#09090b]">
                          {s.name.slice(0, 1).toUpperCase()}
                        </div>
                      </div>
                      <span className="text-[11px] text-[#d4d4d8]">{s.name}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-[#222226] bg-[#121216] overflow-hidden">
                  <div className="flex items-center justify-between px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-7 w-7 rounded-full bg-gradient-to-tr from-[#f09433] to-[#bc1888] flex items-center justify-center text-xs font-bold text-white">
                        M
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-white">maklang</div>
                        <div className="text-[10px] text-[#8e8e93]">Shah Alam · 2h ago</div>
                      </div>
                    </div>
                    <span className="text-[10.5px] text-[#4ade80] font-medium">Vision Active</span>
                  </div>
                  <div className="h-44 bg-gradient-to-br from-[#1f2937] via-[#172554] to-[#0f172a] flex flex-col items-center justify-center p-5 text-center">
                    <span className="text-xs font-medium text-[#93c5fd]">CharGram Post Preview</span>
                    <p className="mt-1.5 text-sm text-[#f1f5f9] max-w-[260px]">
                      Polished cards, 5-tab navigation, and instant switch into her WhatsApp chats.
                    </p>
                  </div>
                  <div className="p-3 space-y-1.5">
                    <div className="flex items-center gap-3 text-[#f4f4f5]">
                      <Heart className="h-4 w-4 text-[#f43f5e] fill-[#f43f5e]" aria-hidden="true" />
                      <span className="text-xs font-semibold">1,284 likes</span>
                    </div>
                    <p className="text-xs text-[#e4e4e7]">
                      <strong className="mr-1.5">maklang</strong>
                      Hujan baru berhenti, sempat lagi minum kopi panas tepi tingkap.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {phoneTab !== 'whatsapp' && phoneTab !== 'feed' && (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[#09090b] space-y-2">
                <div className="text-sm font-semibold text-white capitalize">{phoneTab} Tab</div>
                <p className="text-xs text-[#a1a1aa] max-w-[260px]">
                  All existing CharGram Studio, Plot Director, and Profile features remain intact—tap the WhatsApp tab below to explore groups, history backfill, and member curation.
                </p>
                <button
                  type="button"
                  onClick={() => setPhoneTab('whatsapp')}
                  className="mt-2 rounded-lg bg-[#00a884] px-3.5 py-2 text-xs font-semibold text-[#052215] cursor-pointer"
                >
                  Open WhatsApp Preview
                </button>
              </div>
            )}
          </div>

          {/* Polished 5-Tab Bottom Navigation Bar */}
          <div
            className={`flex items-stretch border-t shrink-0 backdrop-blur-md ${
              isWa
                ? 'bg-[#111b21]/95 border-[#222e35]'
                : 'bg-[#0f0f12]/95 border-[#222226]'
            }`}
          >
            {([
              { id: 'feed', label: 'Feed', icon: Home, badge: '' },
              { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle, badge: unreadTotal ? String(unreadTotal) : '' },
              { id: 'studio', label: 'Studio', icon: Wand2, badge: '' },
              { id: 'plot', label: 'Plot', icon: Route, badge: '68%' },
              { id: 'profile', label: 'Profile', icon: User, badge: '' },
            ] as Array<{ id: PhoneTab; label: string; icon: typeof Home; badge: string }>).map((tab) => {
              const Icon = tab.icon;
              const active = phoneTab === tab.id;
              const isWaBtn = tab.id === 'whatsapp';
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setPhoneTab(tab.id);
                    if (tab.id !== 'whatsapp') setActiveChatId('');
                  }}
                  className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-medium transition-colors cursor-pointer ${
                    active
                      ? isWaBtn
                        ? 'text-[#25d366]'
                        : 'text-white'
                      : 'text-[#8e8e93] hover:text-[#d4d4d8]'
                  }`}
                >
                  {active && (
                    <span
                      className={`absolute top-0 left-1/2 -translate-x-1/2 h-[2.5px] w-7 rounded-b-full ${
                        isWaBtn
                          ? 'bg-[#25d366]'
                          : 'bg-gradient-to-r from-[#f09433] via-[#dc2743] to-[#bc1888]'
                      }`}
                    />
                  )}
                  <Icon className="h-[17px] w-[17px]" aria-hidden="true" />
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`absolute top-1.5 right-2 rounded-full px-1.5 text-[9px] font-bold leading-[15px] tabular-nums ${
                        isWaBtn ? 'bg-[#25d366] text-[#052215]' : 'bg-[#e1306c] text-white'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: Interactive Walkthrough & TauriTavern Capabilities */}
      <div className="lg:col-span-6 space-y-6">
        <div className="space-y-2">
          <div className="text-xs font-mono text-[#4ade80]">v3.15.0 LIVE PREVIEW</div>
          <h2 className="text-xl font-semibold tracking-tight text-[#f8fafc] sm:text-2xl">
            WhatsApp (CharWA) + Polished Phone UI
          </h2>
          <p className="text-sm leading-relaxed text-[#94a3b8]">
            Try the interactive phone on the left—open <strong className="text-[#e2e8f0]">Geng Klinik Malam</strong> or <strong className="text-[#e2e8f0]">Syaheem</strong>, click <strong className="text-[#e2e8f0]">+15 Earlier History</strong> to build multi-day backstory, tap <strong className="text-[#e2e8f0]">Curate</strong> to add or remove group members, or send a message as any character.
          </p>
        </div>

        <div className="divide-y divide-[#1f2533] rounded-xl border border-[#1f2533] bg-[#111520]">
          {[
            {
              title: 'Auto-Populate Her Phone Inside Tauri',
              body: 'One click generates 3–4 realistic WhatsApp Groups she belongs to plus 3–4 Personal DMs, all rooted in her Character Card, Lorebook, Plot Director, and your active Chat Completion Preset.',
            },
            {
              title: 'Tons of Multi-Day Message History',
              body: 'Tap +15 Earlier History repeatedly to backfill older days (LAST WEEK, 2 WEEKS AGO, YESTERDAY, TODAY) with quoted replies, double-texting, and reactions—or tap Continue (+8) with a blunt topic or drama prompt.',
            },
            {
              title: 'Full Group & Member Curation',
              body: 'Edit group names, icons, and descriptions, toggle whether You are in the group (or peek privately), customize every member’s role and texting style, or click AI Add Member to invent someone new.',
            },
            {
              title: 'Personal Messages & Share to RP Chat',
              body: 'Generate private 1-on-1 DMs with You or people from her life, send messages as Her, You, or any member, attach photos, and share peeking snippets straight into your TauriTavern RP chat.',
            },
          ].map((item) => (
            <div key={item.title} className="p-4 space-y-1">
              <h3 className="text-sm font-semibold text-[#f1f5f9]">{item.title}</h3>
              <p className="text-xs leading-relaxed text-[#94a3b8]">{item.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
