import React, { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Calendar,
  Clock,
  AlertCircle,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Info,
  MapPin,
  Users,
  Vote,
  FileText,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Download,
  ExternalLink,
  Bell,
  BellOff,
  Eye,
  EyeOff,
  RefreshCw,
  Settings,
  Share2,
  Link,
  Map,
  Layers,
  Target,
  Trophy,
  Medal,
  Star,
  Heart,
  Bookmark,
  Archive,
  Zap,
  Shield,
  Globe,
  Newspaper,
  Mic,
  Video,
  Image,
  FileText as FileTextIcon,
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
} from "lucide-react";
import type { ElectionRecord, ElectionParty } from "../../shared/types";

interface ElectionSchedule {
  phaseName: string;
  phaseOrder: number;
  notificationDate?: string;
  nominationStartDate?: string;
  nominationEndDate?: string;
  scrutinyDate?: string;
  withdrawalDate?: string;
  pollingDate?: string;
  countingDate?: string;
  resultDate?: string;
  status: "scheduled" | "in_progress" | "completed" | "postponed" | "rescheduled" | "cancelled";
}

interface ElectionLifecycleTrackerProps {
  elections: ElectionRecord[];
  partiesCatalog: ElectionParty[];
  onElectionSelect?: (election: ElectionRecord) => void;
  className?: string;
}

const PHASE_LABELS: Record<string, { label: string; icon: React.ComponentType<React.SVGProps<SVGSVGElement>>; color: string }> = {
  notification: { label: "Notification", icon: FileText, color: "#3b82f6" },
  nominationStart: { label: "Nomination Opens", icon: FileText, color: "#8b5cf6" },
  nominationEnd: { label: "Nomination Closes", icon: XCircle, color: "#ef4444" },
  scrutiny: { label: "Scrutiny", icon: Search, color: "#f59e0b" },
  withdrawal: { label: "Withdrawal", icon: Archive, color: "#64748b" },
  polling: { label: "Polling Day", icon: Vote, color: "#10b981" },
  counting: { label: "Counting", icon: ChartBar, color: "#8b5cf6" },
  result: { label: "Result Declaration", icon: Trophy, color: "#f59e0b" },
};

const STATUS_CONFIG: Record<string, { label: string; color: string; bgColor: string; icon: React.ComponentType<React.SVGProps<SVGSVGElement>> }> = {
  scheduled: { label: "Scheduled", color: "#3b82f6", bgColor: "#1e3a5f", icon: Calendar },
  in_progress: { label: "In Progress", color: "#f59e0b", bgColor: "#78350f", icon: AlertTriangle },
  completed: { label: "Completed", color: "#10b981", bgColor: "#064e3b", icon: CheckCircle },
  postponed: { label: "Postponed", color: "#ef4444", bgColor: "#7f1d1d", icon: AlertCircle },
  rescheduled: { label: "Rescheduled", color: "#8b5cf6", bgColor: "#3730a3", icon: RefreshCw },
  cancelled: { label: "Cancelled", color: "#64748b", bgColor: "#1e293b", icon: XCircle },
};

function formatDate(dateStr?: string): string {
  if (!dateStr) return "—";
  try {
    return new Date(dateStr).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

function formatDateTime(dateStr?: string): string {
  if (!dateStr) return "—";
  try {
    return new Date(dateStr).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {
    return dateStr;
  }
}

function getDaysUntil(dateStr?: string): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr).getTime();
  const now = Date.now();
  const diff = target - now;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function getPhaseStatus(phase: ElectionSchedule, now: Date): "scheduled" | "in_progress" | "completed" {
  if (phase.status === "completed" || phase.status === "cancelled") return "completed";
  if (phase.status === "in_progress") return "in_progress";

  const pollingDate = phase.pollingDate ? new Date(phase.pollingDate) : null;
  const resultDate = phase.resultDate ? new Date(phase.resultDate) : null;

  if (pollingDate && now >= pollingDate) {
    if (resultDate && now < resultDate) return "in_progress";
    return "completed";
  }
  return "scheduled";
}

export function ElectionLifecycleTracker({
  elections,
  partiesCatalog,
  onElectionSelect,
  className = "",
}: ElectionLifecycleTrackerProps) {
  const [selectedElection, setSelectedElection] = useState<ElectionRecord | null>(null);
  const [viewMode, setViewMode] = useState<"timeline" | "calendar" | "phases" | "upcoming">("timeline");
  const [filterStatus, setFilterStatus] = useState<"all" | "upcoming" | "live" | "completed">("all");
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<Array<{ id: string; message: string; time: Date; type: "info" | "warning" | "success" | "error" }>>([]);

  const now = useMemo(() => new Date(), []);

  const upcomingElections = useMemo(() => {
    return elections
      .filter(e => e.status === "upcoming" || e.status === "live" || (e.schedules && e.schedules.some(s => new Date(s.pollingDate || "") > now)))
      .sort((a, b) => {
        const aDate = a.schedules?.[0]?.pollingDate ? new Date(a.schedules[0].pollingDate).getTime() : Infinity;
        const bDate = b.schedules?.[0]?.pollingDate ? new Date(b.schedules[0].pollingDate).getTime() : Infinity;
        return aDate - bDate;
      });
  }, [elections, now]);

  const liveElections = useMemo(() => {
    return elections.filter(e => e.status === "live" || (e.schedules && e.schedules.some(s => {
      const polling = s.pollingDate ? new Date(s.pollingDate) : null;
      const result = s.resultDate ? new Date(s.resultDate) : null;
      return polling && now >= polling && (!result || now < result);
    })));
  }, [elections, now]);

  const completedElections = useMemo(() => {
    return elections.filter(e => e.status === "completed").sort((a, b) => (b.year || 0) - (a.year || 0));
  }, [elections]);

  const addNotification = (message: string, type: "info" | "warning" | "success" | "error" = "info") => {
    const id = `notif-${Date.now()}`;
    setNotifications(prev => [{ id, message, time: new Date(), type }, ...prev].slice(0, 5));
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 10000);
  };

  const handleElectionClick = (election: ElectionRecord) => {
    setSelectedElection(election);
    onElectionSelect?.(election);
    addNotification(`Opened ${election.name}`, "info");
  };

  const getUpcomingPhases = (election: ElectionRecord) => {
    if (!election.schedules) return [];
    return election.schedules
      .filter(s => s.pollingDate && new Date(s.pollingDate) > now)
      .sort((a, b) => (a.phaseOrder || 0) - (b.phaseOrder || 0));
  };

  const getCurrentPhase = (election: ElectionRecord) => {
    if (!election.schedules) return null;
    const phases = election.schedules
      .filter(s => s.pollingDate)
      .sort((a, b) => new Date(a.pollingDate!).getTime() - new Date(b.pollingDate!).getTime());

    for (const phase of phases) {
      const polling = phase.pollingDate ? new Date(phase.pollingDate) : null;
      const result = phase.resultDate ? new Date(phase.resultDate) : null;
      if (polling && now >= polling && (!result || now < result)) {
        return phase;
      }
    }
    return null;
  };

  const tabs = [
    { id: "timeline", label: "Timeline", icon: Clock },
    { id: "calendar", label: "Calendar", icon: Calendar },
    { id: "phases", label: "Phases", icon: Layers },
    { id: "upcoming", label: "Upcoming", icon: AlertTriangle },
  ];

  return (
    <div className={`${className} space-y-6`}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-100">Election Lifecycle Tracker</h2>
          <p className="text-slate-400 mt-1">Track election schedules, phases, and key dates across all elections</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => { setShowNotifications(!showNotifications); addNotification("Notifications panel toggled", "info"); }}
            className={`px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2 ${showNotifications ? "bg-amber-500 text-slate-950" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
          >
            <Bell className="w-5 h-5" />
            <span>Notifications</span>
            {notifications.length > 0 && <span className="w-2 h-2 bg-red-500 rounded-full" />}
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => { addNotification("Data refreshed", "success"); }}
            className="px-4 py-2 rounded-lg font-medium bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors flex items-center gap-2"
          >
            <RefreshCw className="w-5 h-5" />
            <span>Refresh</span>
          </motion.button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 bg-slate-800/50 rounded-lg p-1">
        {tabs.map(tab => (
          <motion.button
            key={tab.id}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setViewMode(tab.id as typeof viewMode)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${viewMode === tab.id ? "bg-amber-500 text-slate-950 shadow-lg" : "text-slate-400 hover:text-slate-100 hover:bg-slate-700"}`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </motion.button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 bg-slate-800/50 rounded-lg p-2">
        {["all", "upcoming", "live", "completed"].map(status => (
          <motion.button
            key={status}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setFilterStatus(status as typeof filterStatus)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${filterStatus === status ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-slate-100 hover:bg-slate-700"}`}
          >
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </motion.button>
        ))}
      </div>

      {showNotifications && notifications.length > 0 && (
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed bottom-6 right-6 z-50 w-96 max-h-96 overflow-y-auto bg-slate-900 rounded-xl border border-slate-700 shadow-2xl"
          >
            <div className="flex items-center justify-between p-4 border-b border-slate-700">
              <h4 className="font-semibold text-slate-100 flex items-center gap-2">
                <Bell className="w-5 h-5 text-amber-400" />
                Notifications
              </h4>
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => setShowNotifications(false)}
                className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </motion.button>
            </div>
            <div className="p-4 space-y-3 max-h-64 overflow-y-auto">
              {notifications.map(notif => (
                <motion.div
                  key={notif.id}
                  initial={{ opacity: 0, x: 50 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -50 }}
                  className={`flex items-start gap-3 p-3 rounded-lg ${notif.type === "success" ? "bg-green-500/10 border border-green-500/20" : notif.type === "warning" ? "bg-yellow-500/10 border border-yellow-500/20" : notif.type === "error" ? "bg-red-500/10 border border-red-500/20" : "bg-slate-700/30 border border-slate-700"}`}
                >
                  <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${notif.type === "success" ? "bg-green-500" : notif.type === "warning" ? "bg-yellow-500" : notif.type === "error" ? "bg-red-500" : "bg-blue-500"}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-100">{notif.message}</p>
                    <p className="text-xs text-slate-500 mt-1">{notif.time.toLocaleTimeString()}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      )}

      {viewMode === "timeline" && (
        <div className="space-y-6">
          {filterStatus === "all" || filterStatus === "upcoming" ? (
            <section>
              <h3 className="text-lg font-semibold text-slate-100 mb-4 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
                Upcoming Elections
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {upcomingElections.slice(0, 6).map((election, i) => (
                  <ElectionTimelineCard
                    key={election.id}
                    election={election}
                    now={now}
                    onClick={() => handleElectionClick(election)}
                    delay={i * 0.05}
                  />
                ))}
              </div>
              {upcomingElections.length > 6 && (
                <p className="text-center text-slate-500 mt-4">+{upcomingElections.length - 6} more upcoming elections</p>
              )}
            </section>
          ) : null}

          {filterStatus === "all" || filterStatus === "live" ? (
            <section>
              <h3 className="text-lg font-semibold text-slate-100 mb-4 flex items-center gap-2">
                <Zap className="w-5 h-5 text-green-400" />
                Live Elections
              </h3>
              {liveElections.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {liveElections.map((election, i) => (
                    <ElectionTimelineCard
                      key={election.id}
                      election={election}
                      now={now}
                      onClick={() => handleElectionClick(election)}
                      delay={i * 0.05}
                      isLive
                    />
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 bg-slate-800/50 rounded-xl border border-slate-700">
                  <Zap className="w-12 h-12 mx-auto mb-4 text-slate-600" />
                  <p className="text-slate-400">No live elections at the moment</p>
                </div>
              )}
            </section>
          ) : null}

          {filterStatus === "all" || filterStatus === "completed" ? (
            <section>
              <h3 className="text-lg font-semibold text-slate-100 mb-4 flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-blue-400" />
                Recent Completed Elections
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {completedElections.slice(0, 6).map((election, i) => (
                  <ElectionTimelineCard
                    key={election.id}
                    election={election}
                    now={now}
                    onClick={() => handleElectionClick(election)}
                    delay={i * 0.05}
                    isCompleted
                  />
                ))}
              </div>
              {completedElections.length > 6 && (
                <p className="text-center text-slate-500 mt-4">+{completedElections.length - 6} more completed elections</p>
              )}
            </section>
          ) : null}
        </div>
      )}

      {viewMode === "calendar" && (
        <div className="bg-slate-800/50 rounded-xl border border-slate-700 p-6">
          <h3 className="text-lg font-semibold text-slate-100 mb-4">Election Calendar</h3>
          <div className="space-y-4">
            {[
              { label: "This Month", elections: upcomingElections.filter(e => e.schedules?.some(s => s.pollingDate && new Date(s.pollingDate!).getMonth() === now.getMonth() && new Date(s.pollingDate!).getFullYear() === now.getFullYear())) },
              { label: "Next Month", elections: upcomingElections.filter(e => e.schedules?.some(s => s.pollingDate && new Date(s.pollingDate!).getMonth() === (now.getMonth() + 1) % 12 && new Date(s.pollingDate!).getFullYear() === (now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear()))) },
              { label: "This Quarter", elections: upcomingElections.filter(e => e.schedules?.some(s => {
                  if (!s.pollingDate) return false;
                  const pollDate = new Date(s.pollingDate);
                  const quarterStart = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
                  const quarterEnd = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3 + 3, 0);
                  return pollDate >= quarterStart && pollDate <= quarterEnd;
                })) },
            ].map(({ label, elections: es }) => (
              <div key={label} className="bg-slate-700/30 rounded-lg p-4">
                <h4 className="font-medium text-amber-400 mb-3">{label}</h4>
                {es.length > 0 ? (
                  <div className="space-y-2">
                    {es.slice(0, 5).map(e => (
                      <motion.div
                        key={e.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="flex items-center justify-between p-2 bg-slate-800/50 rounded-lg hover:bg-slate-700/50 cursor-pointer"
                        onClick={() => handleElectionClick(e)}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-sm" style={{ backgroundColor: PARTY_COLORS[e.partyTallies[0]?.partyCode || "OTH"] }}>
                            {e.electionType === "lok_sabha" ? "LS" : "VS"}
                          </div>
                          <div>
                            <div className="font-medium text-slate-100 text-sm">{e.name}</div>
                            <div className="text-xs text-slate-400">{e.schedules?.[0]?.pollingDate ? formatDate(e.schedules[0].pollingDate) : "TBD"}</div>
                          </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-slate-400" />
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-500 text-sm">No elections scheduled</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {viewMode === "phases" && selectedElection && (
        <ElectionPhaseDetail
          election={selectedElection}
          now={now}
          onClose={() => setSelectedElection(null)}
          partiesCatalog={partiesCatalog}
        />
      )}

      {viewMode === "upcoming" && (
        <div className="space-y-6">
          <h3 className="text-lg font-semibold text-slate-100">All Upcoming Elections</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700">
                  <th className="text-left p-3 font-medium">Election</th>
                  <th className="text-left p-3 font-medium">Type</th>
                  <th className="text-left p-3 font-medium">State</th>
                  <th className="text-center p-3 font-medium">Seats</th>
                  <th className="text-center p-3 font-medium">Next Phase</th>
                  <th className="text-center p-3 font-medium">Polling Date</th>
                  <th className="text-center p-3 font-medium">Days Left</th>
                  <th className="text-center p-3 font-medium">Status</th>
                  <th className="text-center p-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {upcomingElections.map((election, i) => {
                  const nextPhase = election.schedules?.find(s => s.pollingDate && new Date(s.pollingDate) > now);
                  const daysLeft = nextPhase?.pollingDate ? getDaysUntil(nextPhase.pollingDate) : null;
                  return (
                    <motion.tr key={election.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }} className="border-b border-slate-800 hover:bg-slate-800/50 cursor-pointer" onClick={() => handleElectionClick(election)}>
                      <td className="p-3 font-medium text-slate-100 max-w-xs truncate">{election.name}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded text-xs font-medium bg-blue-500/20 text-blue-400">{election.electionType === "lok_sabha" ? "Lok Sabha" : "Vidhan Sabha"}</span>
                      </td>
                      <td className="p-3 text-slate-300">{election.state}</td>
                      <td className="p-3 text-center font-mono text-amber-400">{election.totalSeats}</td>
                      <td className="p-3 text-center text-sm text-slate-300">{nextPhase?.phaseName || "—"}</td>
                      <td className="p-3 text-center font-mono text-slate-300">{nextPhase?.pollingDate ? formatDate(nextPhase.pollingDate) : "TBD"}</td>
                      <td className="p-3 text-center">
                        {daysLeft !== null ? (
                          <span className={`font-mono ${daysLeft <= 7 ? "text-red-400" : daysLeft <= 30 ? "text-yellow-400" : "text-green-400"}`}>
                            {daysLeft} days
                          </span>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${election.status === "upcoming" ? "bg-blue-500/20 text-blue-400" : election.status === "live" ? "bg-green-500/20 text-green-400" : "bg-slate-700 text-slate-400"}`}>
                          {election.status}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <motion.button
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          onClick={(e) => { e.stopPropagation(); handleElectionClick(election); }}
                          className="p-2 text-slate-400 hover:text-amber-400 hover:bg-slate-700 rounded-lg transition-colors"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </motion.button>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function ElectionTimelineCard({
  election,
  now,
  onClick,
  delay,
  isLive = false,
  isCompleted = false,
}: {
  election: ElectionRecord;
  now: Date;
  onClick: () => void;
  delay: number;
  isLive?: boolean;
  isCompleted?: boolean;
}) {
  const nextPhase = election.schedules?.find(s => s.pollingDate && new Date(s.pollingDate) > now);
  const currentPhase = election.schedules?.find(s => {
    const polling = s.pollingDate ? new Date(s.pollingDate) : null;
    const result = s.resultDate ? new Date(s.resultDate) : null;
    return polling && now >= polling && (!result || now < result);
  });
  const daysLeft = nextPhase?.pollingDate ? getDaysUntil(nextPhase.pollingDate) : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      onClick={onClick}
      className={`bg-slate-800/50 rounded-xl border border-slate-700 p-5 hover:border-slate-600 hover:bg-slate-800 cursor-pointer transition-all ${isLive ? "ring-2 ring-green-500/50" : isCompleted ? "border-blue-500/30" : ""}`}
    >
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold text-sm" style={{ backgroundColor: PARTY_COLORS[election.partyTallies[0]?.partyCode || "OTH"] }}>
            {election.electionType === "lok_sabha" ? "LS" : "VS"}
          </div>
          <div>
            <h4 className="font-semibold text-slate-100 truncate max-w-[200px]">{election.name}</h4>
            <p className="text-xs text-slate-400">{election.state}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isLive && (
            <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-400 animate-pulse flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400" />
              LIVE
            </span>
          )}
          {isCompleted && (
            <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-500/20 text-blue-400">
              COMPLETED
            </span>
          )}
          {!isLive && !isCompleted && daysLeft !== null && daysLeft <= 30 && (
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${daysLeft <= 7 ? "bg-red-500/20 text-red-400" : "bg-yellow-500/20 text-yellow-400"}`}>
              {daysLeft}d
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="bg-slate-700/30 rounded-lg p-3">
          <div className="text-xs text-slate-400 uppercase tracking-wide">Total Seats</div>
          <div className="font-bold text-xl text-amber-400">{election.totalSeats}</div>
        </div>
        <div className="bg-slate-700/30 rounded-lg p-3">
          <div className="text-xs text-slate-400 uppercase tracking-wide">Majority Mark</div>
          <div className="font-bold text-xl text-amber-400">{election.majorityMark}</div>
        </div>
      </div>

      {currentPhase && (
        <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3 mb-4">
          <div className="flex items-center gap-2 text-green-400 mb-1">
            <Zap className="w-4 h-4" />
            <span className="font-medium">Current Phase: {currentPhase.phaseName}</span>
          </div>
          <div className="text-sm text-slate-300">
            Polling: {currentPhase.pollingDate ? formatDate(currentPhase.pollingDate) : "TBD"}
            {currentPhase.resultDate && <span className="ml-4">Counting: {formatDate(currentPhase.resultDate)}</span>}
          </div>
        </div>
      )}

      {nextPhase && !currentPhase && (
        <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3 mb-4">
          <div className="flex items-center gap-2 text-blue-400 mb-1">
            <Calendar className="w-4 h-4" />
            <span className="font-medium">Next Phase: {nextPhase.phaseName}</span>
          </div>
          <div className="flex items-center gap-4 text-sm text-slate-300">
            <span>Polling: {nextPhase.pollingDate ? formatDate(nextPhase.pollingDate) : "TBD"}</span>
            {daysLeft !== null && (
              <span className={`font-mono ${daysLeft <= 7 ? "text-red-400" : daysLeft <= 30 ? "text-yellow-400" : "text-green-400"}`}>
                {daysLeft} days left
              </span>
            )}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-3 border-t border-slate-700">
        <div className="flex items-center gap-4 text-xs text-slate-400">
          <span className="flex items-center gap-1">{election.partyTallies.length} parties</span>
          <span className="flex items-center gap-1">{election.schedules?.length || 0} phases</span>
        </div>
        <ExternalLink className="w-5 h-5 text-slate-400 hover:text-amber-400 transition-colors" />
      </div>
    </motion.div>
  );
}

function ElectionPhaseDetail({
  election,
  now,
  onClose,
  partiesCatalog,
}: {
  election: ElectionRecord;
  now: Date;
  onClose: () => void;
  partiesCatalog: ElectionParty[];
}) {
  const phases = election.schedules || [];
  const completedPhases = phases.filter(p => p.status === "completed" || (p.pollingDate && new Date(p.pollingDate) < now && p.resultDate && new Date(p.resultDate) < now));
  const currentPhase = phases.find(p => p.pollingDate && new Date(p.pollingDate) <= now && (!p.resultDate || new Date(p.resultDate) > now));
  const upcomingPhases = phases.filter(p => p.pollingDate && new Date(p.pollingDate) > now);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: -20 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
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
        <div className="flex items-center justify-between p-4 border-b border-slate-700 bg-slate-800/50 sticky top-0 z-10" style={{ borderTop: `4px solid ${PARTY_COLORS[election.partyTallies[0]?.partyCode || "OTH"]}` }}>
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={onClose} className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-colors flex-shrink-0" aria-label="Close"><X className="w-5 h-5" /></motion.button>
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold" style={{ backgroundColor: PARTY_COLORS[election.partyTallies[0]?.partyCode || "OTH"] }}>{election.electionType === "lok_sabha" ? "LS" : "VS"}</div>
              <div>
                <h3 className="font-bold text-lg text-slate-100">{election.name}</h3>
                <p className="text-sm text-slate-400">{election.state} • {election.totalSeats} seats • {phases.length} phases</p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard title="Completed Phases" value={completedPhases.length} icon={CheckCircle} color="#10b981" />
            <StatCard title="Current Phase" value={currentPhase ? 1 : 0} icon={Zap} color="#f59e0b" />
            <StatCard title="Upcoming Phases" value={upcomingPhases.length} icon={Calendar} color="#3b82f6" />
          </div>

          <div className="space-y-4">
            <h4 className="font-semibold text-slate-100 flex items-center gap-2"><Layers className="w-5 h-5 text-amber-400" /> Election Phases</h4>
            <div className="space-y-3">
              {phases.map((phase, i) => {
                const isCurrent = phase === currentPhase;
                const isCompleted = completedPhases.includes(phase);
                const isUpcoming = upcomingPhases.includes(phase);
                const phaseStatus = getPhaseStatus(phase, now);
                const statusConfig = STATUS_CONFIG[phaseStatus] ?? { icon: null, color: "text-slate-400", bgColor: "bg-slate-700", label: phaseStatus ?? "Unknown" };

                return (
                  <motion.div
                    key={phase.phaseName}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className={`relative flex items-center gap-4 p-4 rounded-xl border transition-all ${isCurrent ? "bg-green-500/10 border-green-500/30 ring-2 ring-green-500/20" : isCompleted ? "bg-blue-500/5 border-blue-500/20" : "bg-slate-800/50 border-slate-700 hover:border-slate-600"}`}
                  >
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold text-sm flex-shrink-0" style={{ backgroundColor: isCurrent ? "#10b981" : isCompleted ? "#3b82f6" : "#64748b" }}>
                      {phase.phaseOrder}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3">
                        <h5 className="font-semibold text-slate-100">{phase.phaseName}</h5>
                        {statusConfig?.icon && <statusConfig.icon className="w-4 h-4" style={{ color: statusConfig.color }} />}
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${isCurrent ? "bg-green-500/20 text-green-400 animate-pulse" : isCompleted ? "bg-blue-500/20 text-blue-400" : "bg-slate-700 text-slate-400"}`}>
                          {statusConfig.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-4 mt-2 text-sm text-slate-400">
                        {phase.notificationDate && <span className="flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Notification: {formatDate(phase.notificationDate)}</span>}
                        {phase.nominationStartDate && <span className="flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Nominations: {formatDate(phase.nominationStartDate)} – {formatDate(phase.nominationEndDate)}</span>}
                        {phase.scrutinyDate && <span className="flex items-center gap-1"><Search className="w-3.5 h-3.5" /> Scrutiny: {formatDate(phase.scrutinyDate)}</span>}
                        {phase.withdrawalDate && <span className="flex items-center gap-1"><Archive className="w-3.5 h-3.5" /> Withdrawal: {formatDate(phase.withdrawalDate)}</span>}
                        {phase.pollingDate && <span className="flex items-center gap-1"><Vote className="w-3.5 h-3.5" /> <span className="font-medium text-amber-400">Polling: {formatDate(phase.pollingDate)}</span></span>}
                        {phase.countingDate && <span className="flex items-center gap-1"><ChartBar className="w-3.5 h-3.5" /> Counting: {formatDate(phase.countingDate)}</span>}
                        {phase.resultDate && <span className="flex items-center gap-1"><Trophy className="w-3.5 h-3.5" /> Result: {formatDate(phase.resultDate)}</span>}
                      </div>
                    </div>
                    {isCurrent && (
                      <div className="text-right">
                        <div className="font-mono text-lg text-green-400">IN PROGRESS</div>
                        <div className="text-xs text-slate-500">Polling underway</div>
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
            <h4 className="font-semibold text-slate-100 mb-4 flex items-center gap-2"><ChartBar className="w-5 h-5 text-amber-400" /> Key Statistics</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard title="Total Phases" value={phases.length} icon={Layers} color="#3b82f6" />
              <StatCard title="Polling Days" value={phases.filter(p => p.pollingDate).length} icon={Calendar} color="#10b981" />
              <StatCard title="States/UTs" value={election.state === "India (All States & UTs)" ? "36" : "1"} icon={MapPin} color="#8b5cf6" />
              <StatCard title="Turnout (Est.)" value={`${election.turnoutPct || "—"}%`} icon={Users} color="#f59e0b" />
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function StatCard({ title, value, icon: Icon, color }: { title: string; value: string | number; icon: React.ComponentType<React.SVGProps<SVGSVGElement>>; color: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-slate-800/50 rounded-xl p-5 border border-slate-700">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="text-xs text-slate-400 uppercase tracking-wide mb-1">{title}</div>
          <div className="font-bold text-2xl text-slate-100 truncate">{value}</div>
        </div>
        <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${color}22` }}>
          <Icon className="w-6 h-6" style={{ color }} />
        </div>
      </div>
    </motion.div>
  );
}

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

export default ElectionLifecycleTracker;