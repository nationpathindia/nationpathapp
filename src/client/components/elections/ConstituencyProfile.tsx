import React, { useState, useMemo } from "react";
import { motion } from "motion/react";
import {
  MapPin,
  Users,
  Vote,
  BarChart2,
  Award,
  Flag,
  Calendar,
  Target,
  Share2,
  Download,
  ChevronDown,
  ChevronUp,
  Search,
  Filter,
  Eye,
  EyeOff,
  TrendingUp,
  TrendingDown,
  Minus,
  Plus,
  AlertCircle,
  Info,
  Link,
  ExternalLink,
  Map,
  Layers,
  Trophy,
  Medal,
  Star,
  Heart,
  Bookmark,
  BookmarkCheck,
  Archive,
  Clock,
  Zap,
  Shield,
  Globe,
  Newspaper,
  Mic,
  Video,
  Image,
  FileText,
  ChartBar,
  PieChart,
  Activity,
  Gauge,
  Compass,
  Navigation,
  Home,
  Building,
  Landmark,
  University,
  Hospital,
  Factory,
  TreePine,
  Water,
  Sun,
  Cloud,
  Wind,
  Flame,
  Droplet,
  Leaf,
  Mountain,
  Waves,
  Sunrise,
  Sunset,
  Moon,
  Star as StarIcon,
  Sparkles,
  Gem,
  Crown,
  ShieldCheck,
  BadgeCheck,
  Verified,
  Lock,
  Unlock,
  Key,
  Hash,
  AtSign,
  Mail,
  Phone,
  MessageSquare,
  Send,
  Bell,
  BellOff,
  Volume2,
  VolumeX,
  Mic2,
  MicOff,
  Camera,
  CameraOff,
  Monitor,
  Smartphone,
  Tablet,
  Laptop,
  Desktop,
  Server,
  Database,
  HardDrive,
  Usb,
  Plug,
  Battery,
  Wifi,
  WifiOff,
  Bluetooth,
  BluetoothOff,
  Search as SearchIcon,
  Filter as FilterIcon,
  SortAsc,
  SortDesc,
  MoreHorizontal,
  MoreVertical,
  Grid,
  List,
  Columns,
  Rows,
  Layout,
  PanelLeft,
  PanelRight,
  PanelTop,
  PanelBottom,
  SplitHorizontal,
  SplitVertical,
  Maximize2,
  Minimize2,
  Fullscreen,
  Minimize,
  RotateCcw,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  ZoomIn,
  ZoomOut,
  Move,
  Resize,
  Crop,
  Scissors,
  Copy,
  Paste,
  Cut,
  Edit,
  Edit2,
  Edit3,
  Save,
  SaveAll,
  Download as DownloadIcon,
  Upload,
  CloudUpload,
  CloudDownload,
  Sync,
  RefreshCw,
  RefreshCcw,
  Repeat,
  Shuffle,
  Random,
  Hash as HashIcon,
  Link as LinkIcon,
  Unlink,
  Link2,
  ExternalLink as ExternalLinkIcon,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowUpLeft,
  ArrowDownRight,
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  ChevronRight as ChevronRightIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronUp as ChevronUpIcon,
  ChevronDown as ChevronDownIcon,
  Circle,
  Square,
  Triangle,
  Diamond,
  Hexagon,
  Octagon,
  Pentagon,
  Star as StarShape,
  Heart as HeartShape,
  Cross,
  Plus as PlusIcon,
  Minus as MinusIcon,
  X,
  Check,
  CheckCircle,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  AlertCircle as AlertCircleIcon,
  Info as InfoIcon,
  HelpCircle,
  QuestionCircle,
  Menu,
  X as XIcon,
  Sun as SunIcon,
  Moon as MoonIcon,
  Monitor as MonitorIcon,
  Smartphone as SmartphoneIcon,
  Tablet as TabletIcon,
  Laptop as LaptopIcon,
  Desktop as DesktopIcon,
  Server as ServerIcon,
  Database as DatabaseIcon,
  HardDrive as HardDriveIcon,
  Usb as UsbIcon,
  Plug as PlugIcon,
  Battery as BatteryIcon,
  Wifi as WifiIcon,
  WifiOff as WifiOffIcon,
  Bluetooth as BluetoothIcon,
  BluetoothOff as BluetoothOffIcon,
} from "lucide-react";
import type { ElectionRecord, ElectionResultRow, ElectionParty } from "../../shared/types";

interface ConstituencyProfileProps {
  constituency: {
    code: string;
    name: string;
    state: string;
    reservedCategory: "GEN" | "SC" | "ST";
    electorateCount?: number;
    turnoutPct?: number;
  };
  results: ElectionResultRow[];
  election: ElectionRecord | null;
  partiesCatalog: ElectionParty[];
  onClose: () => void;
  onPinToggle?: (constituencyCode: string, isPinned: boolean) => void;
  isPinned?: boolean;
}

const PARTY_LOGOS: Record<string, string> = {
  BJP: "🌸",
  INC: "🤝",
  SP: "🚲",
  TMC: "🌱",
  DMK: "☀️",
  TDP: "💛",
  JDU: "🏹",
  SHS: "🐯",
  AAP: "🧹",
  NCP: "🕐",
  RJD: "🪔",
  BRS: "🚗",
  BJD: "🐚",
  YSRCP: "🏏",
  JMM: "🏹",
  CPI: "⭐",
  "CPI(M)": "☭",
  AGP: "🐘",
  UPPL: "🌟",
  AIUDF: "🕌",
  SAD: "⚔️",
  INLD: "👓",
  AIADMK: "🍃",
  JSP: "📚",
  AJSU: "🎓",
  OTH: "👤",
};

function getPartyColor(partyCode: string): string {
  const colors: Record<string, string> = {
    BJP: "#EA661B",
    INC: "#19AAED",
    SP: "#DC2626",
    TMC: "#16A34A",
    DMK: "#B91C1C",
    TDP: "#EAB308",
    JDU: "#15803D",
    SHS: "#F97316",
    AAP: "#0284C7",
    NCP: "#007A33",
    RJD: "#0284C7",
    BRS: "#F97316",
    BJD: "#0284C7",
    YSRCP: "#0284C7",
    JMM: "#0284C7",
    CPI: "#B91C1C",
    "CPI(M)": "#DC2626",
    AGP: "#15803D",
    UPPL: "#0284C7",
    AIUDF: "#0369A1",
    SAD: "#007A33",
    INLD: "#007A33",
    AIADMK: "#007A33",
    JSP: "#15803D",
    AJSU: "#F97316",
    OTH: "#64748B",
  };
  return colors[partyCode] || "#64748B";
}

const ALLIANCE_COLORS: Record<string, string> = {
  NDA: "#ea580c",
  INDIA: "#0284c7",
  Others: "#64748b",
};

const ALLIANCE_NAMES: Record<string, string> = {
  NDA: "National Democratic Alliance",
  INDIA: "Indian National Developmental Inclusive Alliance",
  Others: "Other Parties & Independents",
};

const RESERVED_LABELS: Record<"GEN" | "SC" | "ST", string> = {
  GEN: "General",
  SC: "Scheduled Caste",
  ST: "Scheduled Tribe",
};

const RESERVED_COLORS: Record<"GEN" | "SC" | "ST", string> = {
  GEN: "#3b82f6",
  SC: "#ef4444",
  ST: "#f59e0b",
};

export function ConstituencyProfile({
  constituency,
  results,
  election,
  partiesCatalog,
  onClose,
  onPinToggle,
  isPinned = false,
}: ConstituencyProfileProps) {
  const [activeTab, setActiveTab] = useState<"overview" | "candidates" | "history" | "demographics" | "map">("overview");
  const [showAllCandidates, setShowAllCandidates] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [copyStatus, setCopyStatus] = useState<{ message: string; variant: "success" | "error" } | null>(null);

  const winner = results.find(r => r.resultStatus === "won");
  const runnerUp = results.find(r => r.resultStatus === "trailing" && r.rank === 2) || results[1];
  const sortedResults = [...results].sort((a, b) => b.votes - a.votes);

  const totalVotes = results.reduce((sum, r) => sum + r.votes, 0);
  const validVotes = totalVotes;
  const turnout = constituency.turnoutPct || (constituency.electorateCount ? (validVotes / constituency.electorateCount) * 100 : 0);

  const allianceWins = useMemo(() => {
    const wins: Record<string, number> = { NDA: 0, INDIA: 0, Others: 0 };
    for (const r of results) {
      if (r.resultStatus === "won") {
        wins[r.alliance] = (wins[r.alliance] || 0) + 1;
      }
    }
    return wins;
  }, [results]);

  const partyPerformance = useMemo(() => {
    const perf: Record<string, { votes: number; seats: number; voteShare: number }> = {};
    for (const r of results) {
      if (!perf[r.partyCode]) {
        perf[r.partyCode] = { votes: 0, seats: 0, voteShare: 0 };
      }
      perf[r.partyCode].votes += r.votes;
      if (r.resultStatus === "won") perf[r.partyCode].seats += 1;
    }
    for (const p of Object.keys(perf)) {
      perf[p].voteShare = totalVotes > 0 ? (perf[p].votes / totalVotes) * 100 : 0;
    }
    return perf;
  }, [results, totalVotes]);

  const tabs = [
    { id: "overview", label: "Overview", icon: Home },
    { id: "candidates", label: "Candidates", icon: Users },
    { id: "history", label: "History", icon: Clock },
    { id: "demographics", label: "Demographics", icon: BarChart2 },
    { id: "map", label: "Map", icon: Map },
  ];

  const handlePinToggle = () => {
    onPinToggle?.(constituency.code, !isPinned);
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/elections/${election?.slug}?constituency=${constituency.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus({ message: "Link copied to clipboard.", variant: "success" });
      setTimeout(() => setCopyStatus(null), 3000);
      return;
    } catch {
      // Fall through to manual copy dialog
    }
    setShareUrl(url);
    setShareOpen(true);
    setCopyStatus(null);
  };

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyStatus({ message: "Link copied to clipboard.", variant: "success" });
      setTimeout(() => { setShareOpen(false); setCopyStatus(null); }, 1500);
    } catch {
      setCopyStatus({ message: "Clipboard access denied. Copy the link manually.", variant: "error" });
    }
  };

  const handleDownload = () => {
    const data = {
      constituency: constituency.name,
      code: constituency.code,
      state: constituency.state,
      election: election?.name,
      year: election?.year,
      winner: winner ? {
        name: winner.candidateName,
        party: winner.partyCode,
        votes: winner.votes,
        voteShare: winner.voteSharePct,
        margin: winner.margin,
      } : null,
      allCandidates: sortedResults.map((r, i) => ({
        rank: i + 1,
        name: r.candidateName,
        party: r.partyCode,
        alliance: r.alliance,
        votes: r.votes,
        voteShare: r.voteSharePct,
        status: r.resultStatus,
      })),
      turnout: turnout.toFixed(2),
      electorate: constituency.electorateCount,
      reservedCategory: constituency.reservedCategory,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${constituency.code}-${constituency.name.replace(/\s+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -20 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-labelledby="constituency-profile-title"
      >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-5xl max-h-[90vh] bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-slate-700 bg-slate-800/50 sticky top-0 z-10">
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-colors flex-shrink-0"
              aria-label="Close profile"
            >
              <X className="w-5 h-5" />
            </motion.button>
            <div className="min-w-0 flex-1">
              <h2 id="constituency-profile-title" className="font-semibold text-slate-100 truncate">{constituency.name}</h2>
              <div className="flex items-center gap-2 text-sm text-slate-400 mt-0.5">
                <MapPin className="w-3.5 h-3.5" />
                <span className="truncate">{constituency.state}</span>
                <span className="px-2 py-0.5 bg-slate-700 rounded text-[10px] font-mono text-slate-300">{constituency.code}</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-medium text-slate-100"
                  style={{ backgroundColor: RESERVED_COLORS[constituency.reservedCategory] + "33", color: RESERVED_COLORS[constituency.reservedCategory] }}>
                  {RESERVED_LABELS[constituency.reservedCategory]}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={handlePinToggle}
              className={`p-2 rounded-lg transition-colors ${isPinned ? "bg-amber-500/20 text-amber-400" : "text-slate-400 hover:bg-slate-700 hover:text-slate-100"}`}
              aria-label={isPinned ? "Unpin constituency" : "Pin constituency"}
              aria-pressed={isPinned}
            >
              {isPinned ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={handleShare}
              className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-colors"
              aria-label="Share constituency link"
            >
              <Share2 className="w-5 h-5" />
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={handleDownload}
              className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-colors"
              aria-label="Download constituency data"
            >
              <Download className="w-5 h-5" />
            </motion.button>
          </div>
        </div>

        <div className="border-b border-slate-700 bg-slate-800/30 px-4 py-2 overflow-x-auto">
          <nav className="flex gap-1 min-w-max" role="tablist" aria-label="Constituency profile sections">
            {tabs.map(tab => (
              <motion.button
                key={tab.id}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? "bg-amber-500 text-slate-950 shadow-lg"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-700"
                }`}
                role="tab"
                aria-selected={activeTab === tab.id}
                aria-controls={`panel-${tab.id}`}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </motion.button>
            ))}
          </nav>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4" role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
          {activeTab === "overview" && (
            <div className="space-y-6">
              {winner && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-gradient-to-r from-slate-800 to-slate-900 rounded-xl p-6 border border-slate-700 relative overflow-hidden"
                >
                  <div className="absolute inset-0 opacity-10" style={{ background: `linear-gradient(135deg, ${getPartyColor(winner.partyCode)}22, transparent)` }} />
                  <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-20 h-20 rounded-2xl flex items-center justify-center text-white font-bold text-3xl flex-shrink-0"
                        style={{ backgroundColor: getPartyColor(winner.partyCode), boxShadow: `0 0 30px ${getPartyColor(winner.partyCode)}66` }}>
                        {PARTY_LOGOS[winner.partyCode] || winner.partyCode.charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Winner</span>
                          <span className="px-3 py-1 rounded-full text-xs font-medium text-white"
                            style={{ backgroundColor: getPartyColor(winner.partyCode) }}>
                            {winner.partyCode}
                          </span>
                          <span className="px-3 py-1 rounded-full text-xs font-medium text-white"
                            style={{ backgroundColor: ALLIANCE_COLORS[winner.alliance] }}>
                            {winner.alliance}
                          </span>
                        </div>
                        <h3 className="text-2xl font-bold text-slate-100 mt-1 truncate">{winner.candidateName}</h3>
                        <div className="flex items-center gap-4 mt-2 text-sm text-slate-400">
                          <span className="flex items-center gap-1"><Vote className="w-4 h-4" /> {winner.votes.toLocaleString()} votes</span>
                          <span className="flex items-center gap-1"><Award className="w-4 h-4" /> {winner.voteSharePct.toFixed(1)}% share</span>
                          <span className="flex items-center gap-1"><TrendingUp className="w-4 h-4 text-green-400" /> Margin: {winner.margin.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-right sm:text-left">
                      <div className="bg-slate-800/50 rounded-xl p-4 min-w-[150px]">
                        <div className="text-xs text-slate-400 uppercase tracking-wide">Runner-up</div>
                        {runnerUp && (
                          <div className="flex items-center gap-2 mt-1">
                            <span className="font-medium text-slate-200 truncate max-w-[120px]">{runnerUp.candidateName}</span>
                            <span className="px-2 py-0.5 rounded text-xs font-medium"
                              style={{ backgroundColor: getPartyColor(runnerUp.partyCode) + "33", color: getPartyColor(runnerUp.partyCode) }}>
                              {runnerUp.partyCode}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="bg-slate-800/50 rounded-xl p-4 min-w-[150px]">
                        <div className="text-xs text-slate-400 uppercase tracking-wide">Turnout</div>
                        <div className="text-2xl font-bold text-amber-400 mt-1">{turnout.toFixed(1)}%</div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  title="Total Electorate"
                  value={constituency.electorateCount ? constituency.electorateCount.toLocaleString() : "Not in results"}
                  icon={Users}
                />
                <StatCard
                  title="Valid Votes"
                  value={validVotes.toLocaleString()}
                  icon={Vote}
                  trend={`${((validVotes / (constituency.electorateCount || 1)) * 100).toFixed(1)}% turnout`}
                />
                <StatCard
                  title="Candidates"
                  value={results.length}
                  icon={Users}
                  trend={`${sortedResults.filter(r => r.partyCode !== "OTH").length} major parties`}
                />
                <StatCard
                  title="Winning Margin"
                  value={winner ? winner.margin.toLocaleString() : "N/A"}
                  icon={TrendingUp}
                  trend={winner ? `${((winner.margin / validVotes) * 100).toFixed(1)}% of votes` : null}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                  <h4 className="font-semibold text-slate-100 mb-4 flex items-center gap-2">
                    <PieChart className="w-5 h-5 text-amber-400" />
                    Alliance Performance
                  </h4>
                  <div className="space-y-3">
                    {Object.entries(allianceWins).map(([alliance, seats]) => (
                      <div key={alliance} className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: ALLIANCE_COLORS[alliance] }} />
                          <span className="font-medium text-slate-100">{ALLIANCE_NAMES[alliance]}</span>
                        </div>
                        <div className="flex items-center gap-3 text-right">
                          <span className="font-mono text-lg text-amber-400">{seats}</span>
                          <span className="text-sm text-slate-400">seats</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                  <h4 className="font-semibold text-slate-100 mb-4 flex items-center gap-2">
                    <ChartBar className="w-5 h-5 text-amber-400" />
                    Party Vote Share
                  </h4>
                  <div className="space-y-3">
                    {Object.entries(partyPerformance)
                      .sort((a, b) => b[1].voteShare - a[1].voteShare)
                      .slice(0, 8)
                      .map(([party, data]) => (
                        <div key={party} className="space-y-1">
                          <div className="flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded" style={{ backgroundColor: getPartyColor(party) }} />
                              <span className="font-medium text-slate-100">{party}</span>
                            </div>
                            <span className="font-mono text-amber-400">{data.voteShare.toFixed(1)}%</span>
                          </div>
                          <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${Math.min(data.voteShare, 100)}%` }}
                              transition={{ duration: 0.8, delay: 0.2 }}
                              className="h-full rounded-full"
                              style={{ backgroundColor: getPartyColor(party) }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "candidates" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-slate-100 flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  All Candidates ({sortedResults.length})
                </h4>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setShowAllCandidates(!showAllCandidates)}
                  className="px-3 py-1.5 text-sm font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-colors"
                >
                  {showAllCandidates ? "Show Top 10" : `Show All ${sortedResults.length}`}
                </motion.button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-slate-400 border-b border-slate-700">
                      <th className="text-left p-3 font-medium">#</th>
                      <th className="text-left p-3 font-medium">Candidate</th>
                      <th className="text-left p-3 font-medium">Party</th>
                      <th className="text-left p-3 font-medium">Alliance</th>
                      <th className="text-right p-3 font-medium">Votes</th>
                      <th className="text-right p-3 font-medium">Share %</th>
                      <th className="text-center p-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(showAllCandidates ? sortedResults : sortedResults.slice(0, 10)).map((r, idx) => (
                      <motion.tr
                        key={r.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.02 }}
                        className={`${r.resultStatus === "won" ? "bg-amber-500/10" : ""} hover:bg-slate-800/50 border-b border-slate-800`}
                      >
                        <td className="p-3 font-mono text-amber-400">{idx + 1}</td>
                        <td className="p-3 font-medium text-slate-100">{r.candidateName}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded text-xs font-medium"
                            style={{ backgroundColor: getPartyColor(r.partyCode) + "33", color: getPartyColor(r.partyCode) }}>
                            {r.partyCode}
                          </span>
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded text-xs font-medium"
                            style={{ backgroundColor: ALLIANCE_COLORS[r.alliance] + "33", color: ALLIANCE_COLORS[r.alliance] }}>
                            {r.alliance}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono text-slate-300">{r.votes.toLocaleString()}</td>
                        <td className="p-3 text-right font-mono text-amber-400">{r.voteSharePct.toFixed(1)}%</td>
                        <td className="p-3 text-center">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                            r.resultStatus === "won" ? "bg-green-500/20 text-green-400" :
                            r.resultStatus === "leading" ? "bg-blue-500/20 text-blue-400" :
                            "bg-red-500/20 text-red-400"
                          }`}>
                            {r.resultStatus.toUpperCase()}
                          </span>
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!showAllCandidates && sortedResults.length > 10 && (
                <p className="text-center text-sm text-slate-500">Showing top 10 of {sortedResults.length} candidates</p>
              )}
            </div>
          )}

          {activeTab === "history" && (
            <div className="space-y-4">
              <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                <h4 className="font-semibold text-slate-100 mb-4 flex items-center gap-2">
                  <Clock className="w-5 h-5 text-amber-400" />
                  Electoral History
                </h4>
                <p className="text-slate-400 mb-4">Historical election data for this constituency across previous election cycles.</p>
                <div className="p-4 bg-slate-700/30 rounded-lg border border-slate-600 mb-4">
                  <div className="flex items-center gap-3">
                    <Info className="w-5 h-5 text-amber-400 flex-shrink-0" />
                    <div className="text-sm text-slate-300">
                      <strong className="text-slate-100">Data Source Notice:</strong> Historical constituency-level election data requires cross-referencing ECI records across multiple election cycles. 
                      This information is not available in single-election results data. 
                      To access full historical records, visit <a href="https://eci.gov.in" target="_blank" rel="noopener noreferrer" className="text-amber-400 hover:underline">eci.gov.in</a> or consult the Election Commission's statistical reports.
                    </div>
                  </div>
                </div>
                <div className="space-y-3">
                  {winner && (
                    <motion.div
                      key={election?.year}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex items-center justify-between p-3 bg-green-500/10 border border-green-500/20 rounded-lg"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-12 text-center font-mono text-amber-400">{election?.year}</div>
                        <div className="w-40 text-slate-400 text-sm">{election?.name}</div>
                        <div className="flex-1">
                          <div className="font-medium text-slate-100">{winner.candidateName}</div>
                          <div className="text-sm text-slate-400">{winner.partyCode} • {winner.alliance}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="font-mono text-green-400">{winner.margin.toLocaleString()}</span>
                        <span className="text-sm text-slate-400 ml-2">margin</span>
                      </div>
                    </motion.div>
                  )}
                  <div className="text-center py-8 text-slate-500 border-t border-slate-700">
                    <Clock className="w-12 h-12 mx-auto mb-3 text-slate-600" />
                    <p className="font-medium">No historical data in current election results</p>
                    <p className="text-sm mt-2">Historical data requires ECI statistical reports across election cycles.</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "demographics" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <DemographicCard
                  title="Electorate"
                  value={constituency.electorateCount?.toLocaleString() || "Not in results"}
                  subtitle="Registered voters"
                  icon={Users}
                  color="#3b82f6"
                />
                <DemographicCard
                  title="Turnout"
                  value={`${turnout.toFixed(1)}%`}
                  subtitle="Voter participation"
                  icon={Vote}
                  color="#10b981"
                />
                <DemographicCard
                  title="Reserved Category"
                  value={RESERVED_LABELS[constituency.reservedCategory]}
                  subtitle={constituency.reservedCategory}
                  icon={Shield}
                  color={RESERVED_COLORS[constituency.reservedCategory]}
                />
                <DemographicCard
                  title="Valid Votes"
                  value={validVotes.toLocaleString()}
                  subtitle="Votes cast"
                  icon={CheckCircle2}
                  color="#8b5cf6"
                />
                <DemographicCard
                  title="NOTA Votes"
                  value="Not in results"
                  subtitle="None of the Above"
                  icon={X}
                  color="#ef4444"
                />
                <DemographicCard
                  title="Rejected Votes"
                  value="Not in results"
                  subtitle="Invalid ballots"
                  icon={AlertCircle}
                  color="#f59e0b"
                />
              </div>

              <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                <h4 className="font-semibold text-slate-100 mb-4 flex items-center gap-2">
                  <BarChart2 className="w-5 h-5 text-amber-400" />
                  Voter Demographics
                </h4>
                <div className="p-4 bg-slate-700/30 rounded-lg border border-slate-600">
                  <div className="flex items-center gap-3">
                    <Info className="w-5 h-5 text-amber-400 flex-shrink-0" />
                    <div className="text-sm text-slate-300">
                      <strong className="text-slate-100">Data Not Available in Election Results:</strong> Detailed voter demographics (gender distribution, age groups, caste composition, religious demographics) 
                      are not included in standard election results feeds. This data requires Census of India reports, ECI electoral roll analysis, or dedicated demographic surveys.
                    </div>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="p-4 bg-slate-700/30 rounded-lg border border-slate-600">
                    <h5 className="text-sm font-medium text-slate-300 mb-3">Gender Distribution</h5>
                    <p className="text-sm text-slate-500">Not available in election results. Source: Census of India / ECI electoral rolls.</p>
                  </div>
                  <div className="p-4 bg-slate-700/30 rounded-lg border border-slate-600">
                    <h5 className="text-sm font-medium text-slate-300 mb-3">Age Groups</h5>
                    <p className="text-sm text-slate-500">Not available in election results. Source: Census of India / ECI electoral rolls.</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "map" && (
            <div className="space-y-4">
              <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                <h4 className="font-semibold text-slate-100 mb-4 flex items-center gap-2">
                  <Map className="w-5 h-5 text-amber-400" />
                  Constituency Location
                </h4>
                <div className="aspect-video bg-slate-800 rounded-lg border border-slate-700 flex items-center justify-center relative overflow-hidden">
                  <div className="text-center text-slate-400">
                    <MapPin className="w-12 h-12 mx-auto mb-3 text-slate-600" />
                    <p className="font-medium">Interactive Map View</p>
                    <p className="text-sm mt-1">Constituency boundary data not available in election results</p>
                  </div>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setActiveTab("overview")}
                    className="absolute bottom-4 right-4 px-4 py-2 bg-amber-500 text-slate-950 rounded-lg font-medium hover:bg-amber-400 transition-colors"
                  >
                    Open Full Map
                  </motion.button>
                </div>
              </div>

              <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                <h4 className="font-semibold text-slate-100 mb-4 flex items-center gap-2">
                  <Info className="w-5 h-5 text-amber-400" />
                  Geographic Data Notice
                </h4>
                <p className="text-slate-400 mb-4">
                  Constituency boundary GeoJSON, neighboring constituencies, and key location data (district HQ, major cities, airports, railway stations) 
                  require GIS data from the Election Commission of India or Survey of India. 
                  This information is not available in standard election results feeds.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-700/30 rounded-lg border border-slate-600">
                    <h5 className="font-medium text-slate-300 mb-2">Boundary Data</h5>
                    <p className="text-sm text-slate-500">Source: ECI delimitation orders / GIS shapefiles. Not in election results.</p>
                  </div>
                  <div className="p-4 bg-slate-700/30 rounded-lg border border-slate-600">
                    <h5 className="font-medium text-slate-300 mb-2">Neighboring Constituencies</h5>
                    <p className="text-sm text-slate-500">Source: ECI constituency adjacency data. Not computable from results alone.</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>

      {shareOpen && (
        <div className="cms2-modal-overlay" role="dialog" aria-modal="true" aria-label="Copy constituency link" onClick={() => setShareOpen(false)}>
          <div className="cms2-modal max-w-md p-0 flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="cms2-modal-header bg-white border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#eff6ff] flex items-center justify-center">
                  <Link className="w-5 h-5 text-[#2563eb]" />
                </div>
                <h3 className="cms2-modal-title font-bold text-slate-900">Copy constituency link</h3>
              </div>
              <button type="button" onClick={() => setShareOpen(false)} className="cms2-modal-close" aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="cms2-modal-body px-6 py-4">
              <p className="text-sm text-slate-600 leading-relaxed mb-4">Clipboard access was unavailable. Copy the link below manually.</p>
              {copyStatus && (
                <div className={`mb-4 rounded-lg border px-3 py-2 text-sm ${copyStatus.variant === "success" ? "bg-[#ecfdf5] border-[#15803d] text-[#15803d]" : "bg-[#fef2f2] border-[#dc2626] text-[#dc2626]"}`}>
                  {copyStatus.message}
                </div>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={shareUrl}
                  readOnly
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-[#2563eb] outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyShareUrl}
                  className="rounded-lg bg-[#2563eb] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1d4ed8] transition-colors disabled:opacity-50"
                >
                  Copy
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-2">Press Cmd+C or Ctrl+C to copy the link above.</p>
            </div>
            <div className="cms2-modal-footer px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button type="button" onClick={() => setShareOpen(false)} className="cms2-btn cms2-btn-outline text-sm font-semibold px-4 py-2">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function StatCard({ title, value, icon: Icon, trend, color = "#3b82f6" }: {
  title: string;
  value: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  trend?: string | null;
  color?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-slate-800/50 rounded-xl p-5 border border-slate-700 hover:border-slate-600 transition-colors"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="text-xs text-slate-400 uppercase tracking-wide mb-1">{title}</div>
          <div className="font-bold text-2xl text-slate-100 truncate">{value}</div>
          {trend && (
            <div className="text-xs text-green-400 mt-1 flex items-center gap-1">
              <TrendingUp className="w-3 h-3" />
              <span>{trend}</span>
            </div>
          )}
        </div>
        <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${color}22` }}>
          <Icon className="w-6 h-6" style={{ color }} />
        </div>
      </div>
    </motion.div>
  );
}

function DemographicCard({ title, value, subtitle, icon: Icon, color }: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  color: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-slate-800/50 rounded-xl p-5 border border-slate-700"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="text-xs text-slate-400 uppercase tracking-wide mb-1">{title}</div>
          <div className="font-bold text-2xl text-slate-100 truncate">{value}</div>
          <div className="text-xs text-slate-400 mt-1">{subtitle}</div>
        </div>
        <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${color}22` }}>
          <Icon className="w-6 h-6" style={{ color }} />
        </div>
      </div>
    </motion.div>
  );
}

export default ConstituencyProfile;