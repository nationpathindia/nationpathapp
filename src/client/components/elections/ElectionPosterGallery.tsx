import React, { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Image,
  Download,
  Share2,
  ExternalLink,
  Heart,
  Bookmark,
  BookmarkCheck,
  Eye,
  EyeOff,
  Search,
  Filter,
  Grid,
  List,
  ChevronLeft,
  ChevronRight,
  X,
  CheckCircle,
  AlertCircle,
  Info,
  Link,
  Newspaper,
  Mic,
  Video,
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
  Briefcase,
  GraduationCap,
  Stethoscope,
  Scales,
  Gavel,
  Building2,
  Tractor,
  Factory as FactoryIcon,
  Laptop as LaptopIcon,
  Heart as HeartIcon,
  BookOpen,
  Newspaper as NewspaperIcon,
  Tv,
  Radio,
  Globe,
  MapPin as MapPinIcon,
  Car,
  Plane,
  Ship,
  Train,
  Bus,
  Bike,
  Footprints,
  Dumbbell,
  Coffee,
  Utensils,
  Music,
  Film,
  Gamepad2,
  Palette,
  Camera as CameraIcon,
  Mic as MicIcon,
  Headphones,
  Smartphone as SmartphoneIcon,
  Tablet as TabletIcon,
  Laptop as LaptopIcon2,
  Monitor as MonitorIcon2,
  Server as ServerIcon2,
  Database as DatabaseIcon2,
  HardDrive as HardDriveIcon2,
  Usb as UsbIcon2,
  Plug as PlugIcon2,
  Battery as BatteryIcon2,
  Wifi as WifiIcon2,
  WifiOff as WifiOffIcon2,
  Bluetooth as BluetoothIcon2,
  BluetoothOff as BluetoothOffIcon2,
  Layers,
  Tag,
  Flag,
  MapPin,
  Calendar,
  Clock,
  Zap,
  Shield,
  Star,
  Award,
  Medal,
  Trophy,
  MessageCircle,
  Reply,
  Retweet,
  Send as SendIcon,
  MoreHorizontal,
  MoreVertical,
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
  X as XIcon,
  Check,
  CheckCircle as CheckCircleIcon,
  CheckCircle2 as CheckCircle2Icon,
  AlertTriangle,
  AlertOctagon,
  AlertCircle as AlertCircleIcon,
  Info as InfoIcon,
  HelpCircle,
  QuestionCircle,
  Menu,
  X as XIcon2,
} from "lucide-react";
import type { ElectionRecord, ElectionParty } from "../../shared/types";

interface PosterItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  thumbnailUrl: string;
  electionSlug: string;
  electionName: string;
  electionType: "lok_sabha" | "vidhan_sabha" | "presidential" | "vp" | "rajya_sabha" | "local";
  state?: string;
  tags: string[];
  category: "announcement" | "schedule" | "candidate" | "result" | "awareness" | "celebration" | "manifesto" | "other";
  author?: string;
  source?: string;
  publishedAt: string;
  verified: boolean;
  likes: number;
  bookmarks: number;
  views: number;
  r2Key?: string;
  altText?: string;
  dimensions?: { width: number; height: number };
  fileSize?: number;
  format?: string;
}

interface ElectionPosterGalleryProps {
  election?: ElectionRecord;
  posters: PosterItem[];
  partiesCatalog: ElectionParty[];
  onPosterSelect?: (poster: PosterItem) => void;
  className?: string;
}

const CATEGORY_CONFIG: Record<string, { label: string; icon: React.ComponentType<React.SVGProps<SVGSVGElement>>; color: string; bgColor: string }> = {
  announcement: { label: "Announcement", icon: Megaphone, color: "#3b82f6", bgColor: "#1e3a5f" },
  schedule: { label: "Schedule", icon: Calendar, color: "#8b5cf6", bgColor: "#3730a3" },
  candidate: { label: "Candidate", icon: User, color: "#10b981", bgColor: "#064e3b" },
  result: { label: "Result", icon: Trophy, color: "#f59e0b", bgColor: "#78350f" },
  awareness: { label: "Voter Awareness", icon: Lightbulb, color: "#ec4899", bgColor: "#831843" },
  celebration: { label: "Celebration", icon: Sparkles, color: "#ef4444", bgColor: "#7f1d1d" },
  manifesto: { label: "Manifesto", icon: FileText, color: "#64748b", bgColor: "#1e293b" },
  other: { label: "Other", icon: Image, color: "#64748b", bgColor: "#1e293b" },
};

const PARTY_COLORS: Record<string, string> = {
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

function Megaphone({ className = "", ...props }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M11 5.682V19a2 2 0 0 1-1.338 1.82l-8 3.2a.5.5 0 0 1-.694-.454v-25a.5.5 0 0 1 .694-.454l8 3.2A2 2 0 0 1 11 4.318Z" />
      <path d="M15 9a5 5 0 0 1 0 6" />
      <path d="M19 7a9 9 0 0 1 0 10" />
    </svg>
  );
}

function Lightbulb({ className = "", ...props }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1.3.5 2.6 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
      <path d="M9 18h6" />
      <path d="M10 22h4" />
    </svg>
  );
}

function User({ className = "", ...props }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

export function ElectionPosterGallery({
  election,
  posters,
  partiesCatalog,
  onPosterSelect,
  className = "",
}: ElectionPosterGalleryProps) {
  const [viewMode, setViewMode] = useState<"grid" | "list" | "masonry">("grid");
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [filterElection, setFilterElection] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPoster, setSelectedPoster] = useState<PosterItem | null>(null);
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "popular" | "views">("newest");

  const filteredPosters = useMemo(() => {
    return posters
      .filter(p => {
        if (filterCategory !== "all" && p.category !== filterCategory) return false;
        if (filterElection !== "all" && p.electionSlug !== filterElection) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return p.title.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            (Array.isArray(p.tags) ? p.tags : []).some(t => t.toLowerCase().includes(q)) ||
            p.electionName.toLowerCase().includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "newest": return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
          case "oldest": return new Date(a.publishedAt).getTime() - new Date(b.publishedAt).getTime();
          case "popular": return (b.likes + b.bookmarks) - (a.likes + a.bookmarks);
          case "views": return b.views - a.views;
          default: return 0;
        }
      });
  }, [posters, filterCategory, filterElection, searchQuery, sortBy]);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(posters.map(p => p.category)));
    return cats.sort();
  }, [posters]);

  const elections = useMemo(() => {
    const elecs = Array.from(new Set(posters.map(p => ({ slug: p.electionSlug, name: p.electionName, type: p.electionType }))));
    return elecs;
  }, [posters]);

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    e.currentTarget.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'%3E%3Crect fill='%231e293b' width='400' height='300'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%2364748b' font-size='16'%3EImage not available%3C/text%3E%3C/svg%3E";
  };

  const handleLike = (poster: PosterItem) => {
    // In a real app, this would call an API
    console.log("Like:", poster.id);
  };

  const handleBookmark = (poster: PosterItem) => {
    console.log("Bookmark:", poster.id);
  };

  const handleShare = async (poster: PosterItem) => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: poster.title,
          text: poster.description,
          url: window.location.href,
        });
      } catch {}
    } else {
      navigator.clipboard.writeText(window.location.href);
    }
  };

  const handleDownload = (poster: PosterItem) => {
    const link = document.createElement("a");
    link.href = poster.imageUrl;
    link.download = `${poster.title.replace(/[^a-z0-9]/gi, "_")}.${poster.format || "jpg"}`;
    link.target = "_blank";
    link.click();
  };

  return (
    <div className={`${className} space-y-6`}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-100">Election Poster Gallery</h2>
          <p className="text-slate-400 mt-1">{election ? `Posters for ${election.name}` : "All election posters and media assets"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => { console.log("Upload poster"); }}
            className="px-4 py-2 rounded-lg font-medium bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors flex items-center gap-2"
          >
            <Upload className="w-5 h-5" />
            <span>Upload Poster</span>
          </motion.button>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 bg-slate-800/50 rounded-xl border border-slate-700 p-4">
        <div className="flex-1 min-w-[200px]">
          <label className="flex items-center gap-2">
            <Search className="w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search posters..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="bg-slate-700/50 border border-slate-700 rounded-lg px-4 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500 w-full"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={filterCategory}
            onChange={e => setFilterCategory(e.target.value)}
            className="bg-slate-700/50 border border-slate-700 rounded-lg px-4 py-2 text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="all">All Categories</option>
            {categories.map(cat => (
              <option key={cat} value={cat}>
                {CATEGORY_CONFIG[cat]?.label || cat}
              </option>
            ))}
          </select>

          <select
            value={filterElection}
            onChange={e => setFilterElection(e.target.value)}
            className="bg-slate-700/50 border border-slate-700 rounded-lg px-4 py-2 text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="all">All Elections</option>
            {elections.map(e => (
              <option key={e.slug} value={e.slug}>
                {e.name} ({e.type === "lok_sabha" ? "LS" : "VS"})
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as typeof sortBy)}
            className="bg-slate-700/50 border border-slate-700 rounded-lg px-4 py-2 text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="popular">Most Popular</option>
            <option value="views">Most Viewed</option>
          </select>
        </div>

        <div className="flex gap-2 ml-auto">
          {["grid", "list", "masonry"].map(mode => (
            <motion.button
              key={mode}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setViewMode(mode as typeof viewMode)}
              className={`p-2 rounded-lg transition-colors ${viewMode === mode ? "bg-amber-500 text-slate-950" : "bg-slate-700/50 text-slate-400 hover:bg-slate-700 hover:text-slate-100"}`}
              aria-label={`${mode} view`}
            >
              {mode === "grid" && <Grid className="w-5 h-5" />}
              {mode === "list" && <List className="w-5 h-5" />}
              {mode === "masonry" && <Layers className="w-5 h-5" />}
            </motion.button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-sm text-slate-400">
        <span>{filteredPosters.length} poster{filteredPosters.length !== 1 ? "s" : ""} found</span>
        <span>Updated {new Date().toLocaleDateString()}</span>
      </div>

      {viewMode === "grid" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredPosters.map((poster, i) => (
            <PosterCard
              key={poster.id}
              poster={poster}
              index={i}
              onClick={() => { setSelectedPoster(poster); onPosterSelect?.(poster); }}
              onLike={() => handleLike(poster)}
              onBookmark={() => handleBookmark(poster)}
              onShare={() => handleShare(poster)}
              onDownload={() => handleDownload(poster)}
              handleImageError={handleImageError}
            />
          ))}
        </div>
      )}

      {viewMode === "list" && (
        <div className="space-y-3">
          {filteredPosters.map((poster, i) => (
            <PosterListItem
              key={poster.id}
              poster={poster}
              index={i}
              onClick={() => { setSelectedPoster(poster); onPosterSelect?.(poster); }}
              onLike={() => handleLike(poster)}
              onBookmark={() => handleBookmark(poster)}
              onShare={() => handleShare(poster)}
              onDownload={() => handleDownload(poster)}
              handleImageError={handleImageError}
            />
          ))}
        </div>
      )}

      {viewMode === "masonry" && (
        <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4">
          {filteredPosters.map((poster, i) => (
            <PosterMasonryItem
              key={poster.id}
              poster={poster}
              index={i}
              onClick={() => { setSelectedPoster(poster); onPosterSelect?.(poster); }}
              onLike={() => handleLike(poster)}
              onBookmark={() => handleBookmark(poster)}
              onShare={() => handleShare(poster)}
              onDownload={() => handleDownload(poster)}
              handleImageError={handleImageError}
            />
          ))}
        </div>
      )}

      {filteredPosters.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center py-16 bg-slate-800/50 rounded-xl border border-slate-700"
        >
          <Image className="w-16 h-16 mx-auto mb-4 text-slate-600" />
          <h3 className="text-xl font-semibold text-slate-300 mb-2">No posters found</h3>
          <p className="text-slate-500">Try adjusting your filters or search query</p>
        </motion.div>
      )}

      <AnimatePresence>
        {selectedPoster && (
          <PosterModal
            poster={selectedPoster}
            onClose={() => setSelectedPoster(null)}
            onLike={() => handleLike(selectedPoster)}
            onBookmark={() => handleBookmark(selectedPoster)}
            onShare={() => handleShare(selectedPoster)}
            onDownload={() => handleDownload(selectedPoster)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function PosterCard({
  poster,
  index,
  onClick,
  onLike,
  onBookmark,
  onShare,
  onDownload,
  handleImageError,
}: {
  poster: PosterItem;
  index: number;
  onClick: () => void;
  onLike: () => void;
  onBookmark: () => void;
  onShare: () => void;
  onDownload: () => void;
  handleImageError: (e: React.SyntheticEvent<HTMLImageElement>) => void;
}) {
  const config = CATEGORY_CONFIG[poster.category];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03 }}
      onClick={onClick}
      className="bg-slate-800/50 rounded-xl border border-slate-700 overflow-hidden hover:border-slate-600 hover:bg-slate-800 cursor-pointer transition-all group"
    >
      <div className="relative aspect-video overflow-hidden">
        <img
          src={poster.thumbnailUrl || poster.imageUrl}
          alt={poster.altText || poster.title}
          onError={handleImageError}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />
        <div className="absolute top-3 left-3 right-3 flex justify-between">
          <span className="px-2 py-1 rounded-full text-xs font-medium text-white" style={{ backgroundColor: config?.color || "#64748b" }}>
            {config?.label || poster.category}
          </span>
          <div className="flex gap-1">
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={e => { e.stopPropagation(); onLike(); }}
              className="p-1.5 bg-black/50 rounded-full text-slate-300 hover:text-red-400 hover:bg-black/70 transition-colors"
              aria-label="Like"
            >
              <Heart className="w-4 h-4" />
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={e => { e.stopPropagation(); onBookmark(); }}
              className="p-1.5 bg-black/50 rounded-full text-slate-300 hover:text-amber-400 hover:bg-black/70 transition-colors"
              aria-label="Bookmark"
            >
              <Bookmark className="w-4 h-4" />
            </motion.button>
          </div>
        </div>
        <div className="absolute bottom-3 left-3 right-3 flex justify-between">
          <span className="px-2 py-1 bg-black/70 rounded text-xs text-slate-300">
            {poster.electionType === "lok_sabha" ? "LS" : "VS"} {poster.electionName}
          </span>
          {poster.verified && (
            <span className="px-2 py-1 bg-green-500/20 text-green-400 rounded text-xs font-medium flex items-center gap-1">
              <CheckCircle className="w-3 h-3" />
              Verified
            </span>
          )}
        </div>
      </div>
      <div className="p-4 space-y-2">
        <h4 className="font-semibold text-slate-100 line-clamp-1">{poster.title}</h4>
        <p className="text-sm text-slate-400 line-clamp-2">{poster.description}</p>
        <div className="flex flex-wrap gap-1">
          {(Array.isArray(poster.tags) ? poster.tags : []).slice(0, 4).map(tag => (
            <span key={tag} className="px-2 py-0.5 bg-slate-700 rounded text-xs text-slate-300">#{tag}</span>
          ))}
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-slate-700">
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {poster.views?.toLocaleString() || "0"}</span>
            <span className="flex items-center gap-1"><Heart className="w-3 h-3" /> {poster.likes}</span>
            <span className="flex items-center gap-1"><Bookmark className="w-3 h-3" /> {poster.bookmarks}</span>
          </div>
          <span className="text-xs text-slate-500">{poster.publishedAt ? new Date(poster.publishedAt).toLocaleDateString() : "—"}</span>
        </div>
      </div>
    </motion.div>
  );
}

function PosterListItem({
  poster,
  index,
  onClick,
  onLike,
  onBookmark,
  onShare,
  onDownload,
  handleImageError,
}: {
  poster: PosterItem;
  index: number;
  onClick: () => void;
  onLike: () => void;
  onBookmark: () => void;
  onShare: () => void;
  onDownload: () => void;
  handleImageError: (e: React.SyntheticEvent<HTMLImageElement>) => void;
}) {
  const config = CATEGORY_CONFIG[poster.category];

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.02 }}
      onClick={onClick}
      className="bg-slate-800/50 rounded-xl border border-slate-700 overflow-hidden hover:border-slate-600 hover:bg-slate-800 cursor-pointer transition-all flex gap-4 p-3"
    >
      <div className="relative w-32 h-20 flex-shrink-0 rounded-lg overflow-hidden">
        <img
          src={poster.thumbnailUrl || poster.imageUrl}
          alt={poster.altText || poster.title}
          onError={handleImageError}
          className="w-full h-full object-cover"
          loading="lazy"
        />
        <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded text-[10px] font-medium text-white" style={{ backgroundColor: config?.color || "#64748b" }}>
          {config?.label || poster.category}
        </span>
      </div>
      <div className="flex-1 min-w-0 flex flex-col justify-between">
        <div>
          <h4 className="font-semibold text-slate-100 truncate">{poster.title}</h4>
          <p className="text-sm text-slate-400 line-clamp-1 mt-1">{poster.description}</p>
          <div className="flex flex-wrap gap-1 mt-2">
            {(Array.isArray(poster.tags) ? poster.tags : []).slice(0, 3).map(tag => (
              <span key={tag} className="px-2 py-0.5 bg-slate-700 rounded text-xs text-slate-300">#{tag}</span>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-slate-700">
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {poster.views?.toLocaleString() || "0"}</span>
            <span className="flex items-center gap-1"><Heart className="w-3 h-3" /> {poster.likes}</span>
            <span className="flex items-center gap-1"><Bookmark className="w-3 h-3" /> {poster.bookmarks}</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{poster.electionType === "lok_sabha" ? "LS" : "VS"} {poster.electionName}</span>
            <span>{poster.publishedAt ? new Date(poster.publishedAt).toLocaleDateString() : "—"}</span>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={e => { e.stopPropagation(); onLike(); }} className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-700 rounded-lg" aria-label="Like"><Heart className="w-5 h-5" /></motion.button>
        <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={e => { e.stopPropagation(); onBookmark(); }} className="p-2 text-slate-400 hover:text-amber-400 hover:bg-slate-700 rounded-lg" aria-label="Bookmark"><Bookmark className="w-5 h-5" /></motion.button>
        <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={e => { e.stopPropagation(); onShare(); }} className="p-2 text-slate-400 hover:text-blue-400 hover:bg-slate-700 rounded-lg" aria-label="Share"><Share2 className="w-5 h-5" /></motion.button>
        <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={e => { e.stopPropagation(); onDownload(); }} className="p-2 text-slate-400 hover:text-green-400 hover:bg-slate-700 rounded-lg" aria-label="Download"><Download className="w-5 h-5" /></motion.button>
      </div>
    </motion.div>
  );
}

function PosterMasonryItem({
  poster,
  index,
  onClick,
  onLike,
  onBookmark,
  onShare,
  onDownload,
  handleImageError,
}: {
  poster: PosterItem;
  index: number;
  onClick: () => void;
  onLike: () => void;
  onBookmark: () => void;
  onShare: () => void;
  onDownload: () => void;
  handleImageError: (e: React.SyntheticEvent<HTMLImageElement>) => void;
}) {
  const config = CATEGORY_CONFIG[poster.category];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.02 }}
      onClick={onClick}
      className="bg-slate-800/50 rounded-xl border border-slate-700 overflow-hidden hover:border-slate-600 hover:bg-slate-800 cursor-pointer transition-all break-inside-avoid mb-4"
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        <img
          src={poster.thumbnailUrl || poster.imageUrl}
          alt={poster.altText || poster.title}
          onError={handleImageError}
          className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-4">
          <div className="w-full flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="px-2 py-1 rounded-full text-xs font-medium text-white" style={{ backgroundColor: config?.color || "#64748b" }}>
                {config?.label || poster.category}
              </span>
              <div className="flex gap-1">
                <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={e => { e.stopPropagation(); onLike(); }} className="p-2 bg-black/50 rounded-full text-slate-300 hover:text-red-400" aria-label="Like"><Heart className="w-4 h-4" /></motion.button>
                <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={e => { e.stopPropagation(); onBookmark(); }} className="p-2 bg-black/50 rounded-full text-slate-300 hover:text-amber-400" aria-label="Bookmark"><Bookmark className="w-4 h-4" /></motion.button>
              </div>
            </div>
            <h4 className="font-semibold text-slate-100">{poster.title}</h4>
          </div>
        </div>
      </div>
      <div className="p-4 space-y-2">
        <p className="text-sm text-slate-400 line-clamp-2">{poster.description}</p>
        <div className="flex flex-wrap gap-1">
          {(Array.isArray(poster.tags) ? poster.tags : []).slice(0, 4).map(tag => (
            <span key={tag} className="px-2 py-0.5 bg-slate-700 rounded text-xs text-slate-300">#{tag}</span>
          ))}
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-slate-700">
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {poster.views?.toLocaleString() || "0"}</span>
            <span className="flex items-center gap-1"><Heart className="w-3 h-3" /> {poster.likes}</span>
            <span className="flex items-center gap-1"><Bookmark className="w-3 h-3" /> {poster.bookmarks}</span>
          </div>
          <span className="text-xs text-slate-500">{poster.publishedAt ? new Date(poster.publishedAt).toLocaleDateString() : "—"}</span>
        </div>
      </div>
    </motion.div>
  );
}

function PosterModal({
  poster,
  onClose,
  onLike,
  onBookmark,
  onShare,
  onDownload,
}: {
  poster: PosterItem;
  onClose: () => void;
  onLike: () => void;
  onBookmark: () => void;
  onShare: () => void;
  onDownload: () => void;
}) {
  const config = CATEGORY_CONFIG[poster.category];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: -20 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-4xl max-h-[90vh] bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-slate-700 bg-slate-800/50 sticky top-0 z-10" style={{ borderTop: `4px solid ${config?.color || "#64748b"}` }}>
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={onClose} className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-colors flex-shrink-0" aria-label="Close"><X className="w-5 h-5" /></motion.button>
            <div>
              <h3 className="font-bold text-lg text-slate-100">{poster.title}</h3>
              <p className="text-sm text-slate-400">{poster.electionName} • {config?.label || poster.category}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={onDownload} className="p-2 text-slate-400 hover:text-green-400 hover:bg-slate-700 rounded-lg" aria-label="Download"><Download className="w-5 h-5" /></motion.button>
            <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={onShare} className="p-2 text-slate-400 hover:text-blue-400 hover:bg-slate-700 rounded-lg" aria-label="Share"><Share2 className="w-5 h-5" /></motion.button>
            <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={onClose} className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg" aria-label="Close"><X className="w-5 h-5" /></motion.button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto flex">
          <div className="w-full md:w-2/3 relative aspect-video bg-slate-800">
            <img
              src={poster.imageUrl}
              alt={poster.altText || poster.title}
              className="w-full h-full object-contain"
            />
          </div>
          <div className="w-full md:w-1/3 p-6 space-y-6 overflow-y-auto">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 rounded-full text-sm font-medium text-white" style={{ backgroundColor: config?.color || "#64748b" }}>
                {config?.label || poster.category}
              </span>
              {poster.verified && <span className="px-2 py-1 bg-green-500/20 text-green-400 rounded text-xs font-medium flex items-center gap-1"><CheckCircle className="w-3 h-3" /> Verified</span>}
            </div>

            <div className="space-y-2">
              <h4 className="text-xl font-bold text-slate-100">{poster.title}</h4>
              <p className="text-slate-300">{poster.description}</p>
            </div>

            <div className="flex flex-wrap gap-1">
              {(Array.isArray(poster.tags) ? poster.tags : []).map(tag => (
                <span key={tag} className="px-2 py-1 bg-slate-700 rounded text-sm text-slate-300">#{tag}</span>
              ))}
            </div>

            <div className="border-t border-slate-700 pt-4 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Election</span>
                <span className="font-medium text-slate-100">{poster.electionName}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Type</span>
                <span className="font-medium text-slate-100">{poster.electionType === "lok_sabha" ? "Lok Sabha" : "Vidhan Sabha"}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">State</span>
                <span className="font-medium text-slate-100">{poster.state || "National"}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Published</span>
                <span className="font-medium text-slate-100">{poster.publishedAt ? new Date(poster.publishedAt).toLocaleDateString() : "—"}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Author</span>
                <span className="font-medium text-slate-100">{poster.author || "ECI / Official"}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Source</span>
                <span className="font-medium text-slate-100">{poster.source || "Official"}</span>
              </div>
              {poster.dimensions && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-400">Dimensions</span>
                  <span className="font-medium text-slate-100">{poster.dimensions.width} × {poster.dimensions.height}</span>
                </div>
              )}
              {poster.fileSize && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-400">File Size</span>
                  <span className="font-medium text-slate-100">{(poster.fileSize / 1024 / 1024).toFixed(1)} MB</span>
                </div>
              )}
              {poster.format && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-400">Format</span>
                  <span className="font-medium text-slate-100">{poster.format.toUpperCase()}</span>
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-4 border-t border-slate-700">
              <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} onClick={onLike} className="flex-1 px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-red-400 transition-colors flex items-center justify-center gap-2"><Heart className="w-5 h-5" /> <span>{poster.likes}</span></motion.button>
              <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} onClick={onBookmark} className="flex-1 px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-amber-400 transition-colors flex items-center justify-center gap-2"><Bookmark className="w-5 h-5" /> <span>{poster.bookmarks}</span></motion.button>
              <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} onClick={onShare} className="flex-1 px-4 py-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-blue-400 transition-colors flex items-center justify-center gap-2"><Share2 className="w-5 h-5" /> Share</motion.button>
              <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} onClick={onDownload} className="flex-1 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors flex items-center justify-center gap-2"><Download className="w-5 h-5" /> Download</motion.button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default ElectionPosterGallery;