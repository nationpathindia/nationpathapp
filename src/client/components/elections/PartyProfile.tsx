import React, { useState, useMemo } from "react";
import { motion } from "motion/react";
import {
  Users,
  Vote,
  Award,
  TrendingUp,
  TrendingDown,
  MapPin,
  Calendar,
  Clock,
  History,
  BarChart2,
  PieChart,
  Target,
  Flag,
  Shield,
  Star,
  Heart,
  Bookmark,
  Share2,
  Download,
  ExternalLink,
  Search,
  Filter,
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
  Image,
  FileText,
  ChartBar,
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
} from "lucide-react";
import type { ElectionRecord, ElectionResultRow, ElectionParty } from "../../shared/types";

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

const PARTY_NAMES: Record<string, string> = {
  BJP: "Bharatiya Janata Party",
  INC: "Indian National Congress",
  SP: "Samajwadi Party",
  TMC: "All India Trinamool Congress",
  DMK: "Dravida Munnetra Kazhagam",
  TDP: "Telugu Desam Party",
  JDU: "Janata Dal (United)",
  SHS: "Shiv Sena",
  AAP: "Aam Aadmi Party",
  NCP: "Nationalist Congress Party",
  RJD: "Rashtriya Janata Dal",
  BRS: "Bharat Rashtra Samithi",
  BJD: "Biju Janata Dal",
  YSRCP: "YSR Congress Party",
  JMM: "Jharkhand Mukti Morcha",
  CPI: "Communist Party of India",
  "CPI(M)": "Communist Party of India (Marxist)",
  AGP: "Asom Gana Parishad",
  UPPL: "United People's Party Liberal",
  AIUDF: "All India United Democratic Front",
  SAD: "Shiromani Akali Dal",
  INLD: "Indian National Lok Dal",
  AIADMK: "All India Anna Dravida Munnetra Kazhagam",
  JSP: "Jana Sena Party",
  AJSU: "All Jharkhand Students Union",
  OTH: "Other Parties & Independents",
};

interface PartyProfileData {
  fullName: string;
  shortName: string;
  color: string;
  website: string;
  dataSource: "election-results" | "unavailable";
}

const DEFAULT_PARTY_DATA: PartyProfileData = {
  fullName: "Party Information",
  shortName: "PARTY",
  color: "#64748B",
  website: "#",
  dataSource: "unavailable",
};

interface PartyProfileProps {
  party: ElectionParty;
  elections: ElectionRecord[];
  allResults: ElectionResultRow[];
  onClose: () => void;
}

export function PartyProfile({ party, elections, allResults, onClose }: PartyProfileProps) {
  const [activeTab, setActiveTab] = useState<"overview" | "electoral" | "alliances" | "states">("overview");

  const partyColor = PARTY_COLORS[party.code] || party.colorHex || "#64748B";
  const partyFullName = PARTY_NAMES[party.code] || party.name;

  const isAlliance = party.code === "NDA" || party.code === "INDIA" || party.code === "Others";
  const partyResults = allResults.filter(r =>
    isAlliance ? r.alliance === party.code : r.partyCode === party.code
  );
  const wonResults = partyResults.filter(r => r.resultStatus === "won");
  const totalVotes = partyResults.reduce((sum, r) => sum + r.votes, 0);
  const totalSeats = isAlliance ? ((party as any).won || wonResults.length) : wonResults.length;
  const contestedSeats = isAlliance ? (((party as any).won || 0) + ((party as any).leading || 0)) : partyResults.length;

  const statePerformance = useMemo(() => {
    const states: Record<string, { seats: number; votes: number; contested: number; voteShare: number }> = {};
    for (const r of partyResults) {
      if (!states[r.state]) states[r.state] = { seats: 0, votes: 0, contested: 0, voteShare: 0 };
      states[r.state].contested += 1;
      states[r.state].votes += r.votes;
      if (r.resultStatus === "won") states[r.state].seats += 1;
    }
    for (const s of Object.keys(states)) {
      const totalStateVotes = allResults.filter(r => r.state === s).reduce((sum, r) => sum + r.votes, 0);
      states[s].voteShare = totalStateVotes > 0 ? (states[s].votes / totalStateVotes) * 100 : 0;
    }
    return states;
  }, [partyResults, allResults]);

  const electionHistory = useMemo(() => {
    const history: Record<number, { year: number; election: string; seats: number; voteShare: number; contested: number }> = {};
    for (const r of partyResults) {
      const election = elections.find(e => e.id === r.electionId);
      if (!election) continue;
      const key = election.year;
      if (!history[key]) history[key] = { year: election.year, election: election.name, seats: 0, voteShare: 0, contested: 0 };
      history[key].contested += 1;
      if (r.resultStatus === "won") history[key].seats += 1;
    }
    return Object.values(history).sort((a, b) => b.year - a.year);
  }, [partyResults, elections]);

  const partyData: PartyProfileData = useMemo(() => ({
    fullName: partyFullName,
    shortName: party.code,
    color: partyColor,
    website: party.website || `#`,
    dataSource: partyResults.length > 0 ? "election-results" : "unavailable",
  }), [partyFullName, party.code, partyColor, party.website, partyResults.length]);

  const tabs = [
    { id: "overview", label: "Overview", icon: Home },
    { id: "electoral", label: "Electoral History", icon: History },
    { id: "alliances", label: "Alliances", icon: Users },
    { id: "states", label: "State Performance", icon: MapPin },
  ];

  const fmt = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) ? n.toLocaleString("en-IN") : "0");

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: -20 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="party-profile-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-5xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col shadow-xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-6 border-b border-slate-200 bg-slate-50 sticky top-0 z-10" style={{ borderTop: `4px solid ${partyData.color}` }}>
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors flex-shrink-0"
              aria-label="Close profile"
            >
              <X className="w-5 h-5" />
            </motion.button>
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-bold text-3xl" style={{ backgroundColor: partyData.color }}>
                {party.code}
              </div>
              <div>
                <h2 id="party-profile-title" className="font-bold text-xl text-slate-900 tracking-tight">{partyData.fullName}</h2>
                <div className="flex items-center gap-3 text-sm text-slate-500 mt-1">
                  <span className="px-2.5 py-0.5 rounded-full font-medium text-white" style={{ backgroundColor: partyData.color }}>
                    {party.code}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium text-white" style={{ backgroundColor: ALLIANCE_COLORS[party.alliance] }}>
                    {ALLIANCE_NAMES[party.alliance]}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a href={partyData.website} target="_blank" rel="noopener noreferrer" className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors" aria-label="Visit party website">
              <ExternalLink className="w-5 h-5" />
            </a>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </motion.button>
          </div>
        </div>

        <div className="border-b border-slate-200 bg-white px-6 py-3 overflow-x-auto">
          <nav className="flex gap-1 min-w-max" role="tablist" aria-label="Party profile sections">
            {tabs.map(tab => (
              <motion.button
                key={tab.id}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? `bg-[#0284c7] text-white shadow-sm`
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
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

        <div className="flex-1 overflow-y-auto p-6 space-y-6" role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Total Seats Won" value={fmt(totalSeats)} icon={Award} color={partyData.color} />
                <StatCard title="Contested" value={fmt(contestedSeats)} icon={Target} color="#0284C7" />
                <StatCard title="Total Votes" value={fmt(totalVotes)} icon={Vote} color="#10b981" />
                <StatCard title="Strike Rate" value={contestedSeats > 0 ? `${((totalSeats / contestedSeats) * 100).toFixed(1)}%` : "0.0%"} icon={TrendingUp} color="#ea580c" />
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-xl p-6">
                <div className="flex items-start gap-3">
                  <Info className="w-5 h-5 text-amber-500 shrink-0" />
                  <div>
                    <h4 className="font-semibold text-slate-900 mb-1 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-amber-500" />
                      Data Source
                    </h4>
                    <p className="text-sm text-slate-600 mb-3">
                      This profile is built from <strong className="text-slate-900">election results data</strong>. Detailed party metadata (founding date, founders, headquarters, ideology, symbol, leadership) requires separate ECI or party sources.
                    </p>
                    <div className="flex items-center gap-3 px-3 py-2 rounded-lg border border-amber-200 bg-amber-100/50">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center text-amber-600 font-bold" style={{ backgroundColor: "#fef3c7" }}>
                        {partyData.dataSource === "election-results" ? "📊" : "⚠️"}
                      </div>
                      <div>
                        <div className="font-medium text-slate-900 text-sm">
                          Data Source: {partyData.dataSource === "election-results" ? "Election Results (Basic)" : "Unavailable"}
                        </div>
                        <div className="text-xs text-slate-500">
                          {partyData.dataSource === "election-results"
                            ? "Basic party performance from official election results."
                            : "No results found for this party in the loaded election data."}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl border border-slate-200 p-6">
                  <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
                    <BarChart2 className="w-5 h-5 text-[#163C80]" /> Electoral Performance
                  </h4>
                  <div className="space-y-3">
                    {electionHistory.slice(0, 5).map((h, i) => (
                      <motion.div key={h.year} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="flex items-center justify-between p-3 rounded-lg border border-slate-100 bg-slate-50">
                        <div className="flex items-center gap-4">
                          <div className="w-16 text-center font-mono text-[#163C80]">{h.year}</div>
                          <div className="text-sm text-slate-600">{h.election}</div>
                        </div>
                        <div className="flex items-center gap-6 text-right">
                          <div><div className="font-mono text-lg text-[#163C80]">{h.seats}</div><div className="text-xs text-slate-500">Seats Won</div></div>
                          <div><div className="font-mono text-lg text-[#0284C7]">{h.contested}</div><div className="text-xs text-slate-500">Contested</div></div>
                          <div><div className="font-mono text-lg text-[#ea580c]">{((h.seats / Math.max(h.contested, 1)) * 100).toFixed(1)}%</div><div className="text-xs text-slate-500">Strike Rate</div></div>
                        </div>
                      </motion.div>
                    ))}
                    {electionHistory.length === 0 && (
                      <p className="text-center text-slate-500 py-8">No election history in loaded data</p>
                    )}
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-6">
                  <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#163C80]" /> Current Election Candidates
                  </h4>
                  <div className="space-y-2">
                    {wonResults.slice(0, 6).map((r, i) => (
                      <motion.div key={r.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="flex items-center justify-between p-3 rounded-lg border border-slate-100 bg-white hover:bg-slate-50 transition-colors">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm" style={{ backgroundColor: partyData.color }}>{i + 1}</div>
                          <div>
                            <div className="font-medium text-slate-900">{r.candidateName}</div>
                            <div className="text-sm text-slate-500">{r.constituencyName} • {r.constituencyCode}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-4 text-right">
                          <div className="text-right"><div className="font-mono text-lg text-[#ea580c]">{r.votes.toLocaleString()}</div><div className="text-xs text-slate-500">Votes</div></div>
                          <div className="text-right"><div className="font-mono text-lg text-[#0284C7]">{r.voteSharePct.toFixed(1)}%</div><div className="text-xs text-slate-500">Share</div></div>
                          <div className="text-right"><div className="font-mono text-lg text-[#163C80]">{r.margin.toLocaleString()}</div><div className="text-xs text-slate-500">Margin</div></div>
                        </div>
                      </motion.div>
                    ))}
                    {wonResults.length === 0 ? (
                      <p className="text-center text-slate-500 py-4">No winning candidates in current election</p>
                    ) : wonResults.length > 6 && (
                      <p className="text-center text-sm text-slate-500 py-2">Showing top 6 of {wonResults.length} won constituencies</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "electoral" && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h4 className="font-semibold text-slate-900 mb-4">Detailed Electoral History</h4>
                <p className="text-sm text-slate-500 mb-4">Historical data limited to elections currently loaded in the system.</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-500 border-b border-slate-200">
                        <th className="text-left p-3 font-medium">Year</th>
                        <th className="text-left p-3 font-medium">Election</th>
                        <th className="text-right p-3 font-medium">Seats Won</th>
                        <th className="text-right p-3 font-medium">Contested</th>
                        <th className="text-right p-3 font-medium">Strike Rate</th>
                        <th className="text-left p-3 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {electionHistory.map((h, i) => (
                        <motion.tr key={h.year} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="p-3 font-mono text-[#163C80]">{h.year}</td>
                          <td className="p-3 text-slate-700">{h.election}</td>
                          <td className="p-3 text-right font-bold text-slate-900">{h.seats}</td>
                          <td className="p-3 text-right text-slate-600">{h.contested}</td>
                          <td className="p-3 text-right font-mono text-[#ea580c]">{h.contested > 0 ? ((h.seats / h.contested) * 100).toFixed(1) : 0}%</td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${h.seats > 0 ? "bg-green-100 text-green-700" : "bg-slate-100 text-slate-500"}`}>
                              {h.seats > 0 ? "Won seats" : "No seats"}
                            </span>
                          </td>
                        </motion.tr>
                      ))}
                      {electionHistory.length === 0 && (
                        <tr><td colSpan={6} className="text-center py-8 text-slate-500">No election history in loaded data</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h4 className="font-semibold text-slate-900 mb-4">Current Election Performance</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                  <StatCard title="Seats Won" value={fmt(totalSeats)} icon={Award} color={partyData.color} />
                  <StatCard title="Total Votes" value={fmt(totalVotes)} icon={Vote} color="#10b981" />
                  <StatCard title="Avg Votes/Seat" value={totalSeats > 0 ? (totalVotes / totalSeats).toLocaleString() : "N/A"} icon={TrendingUp} color="#10b981" />
                </div>
                <div className="space-y-2">
                  {wonResults.slice(0, 10).map((r, i) => (
                    <motion.div key={r.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="flex items-center justify-between p-3 rounded-lg border border-slate-100 bg-white hover:bg-slate-50 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm" style={{ backgroundColor: partyData.color }}>{i + 1}</div>
                        <div>
                          <div className="font-medium text-slate-900">{r.constituencyName}</div>
                          <div className="text-sm text-slate-500">{r.state} • {r.constituencyCode}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-right">
                        <div className="text-right"><div className="font-mono text-lg text-[#ea580c]">{r.votes.toLocaleString()}</div><div className="text-xs text-slate-500">Votes</div></div>
                        <div className="text-right"><div className="font-mono text-lg text-[#0284C7]">{r.voteSharePct.toFixed(1)}%</div><div className="text-xs text-slate-500">Share</div></div>
                        <div className="text-right"><div className="font-mono text-lg text-[#163C80]">{r.margin.toLocaleString()}</div><div className="text-xs text-slate-500">Margin</div></div>
                      </div>
                    </motion.div>
                  ))}
                  {wonResults.length > 10 && <p className="text-center text-sm text-slate-500 py-2">Showing top 10 of {wonResults.length} won constituencies</p>}
                  {wonResults.length === 0 && <p className="text-center text-slate-500 py-4">No winning constituencies in current election</p>}
                </div>
              </div>
            </div>
          )}

          {activeTab === "alliances" && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <Info className="w-5 h-5 text-[#163C80]" /> Alliance Information
                </h4>
                <p className="text-sm text-slate-600 mb-4">Current alliance affiliation from election metadata.</p>
                <div className="flex items-center gap-4 p-4 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold text-lg" style={{ backgroundColor: ALLIANCE_COLORS[party.alliance] }}>
                    {party.alliance}
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900">{ALLIANCE_NAMES[party.alliance]}</div>
                    <div className="text-sm text-slate-500">Current alliance partner (election metadata)</div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h4 className="font-semibold text-slate-900 mb-4">Alliance History</h4>
                <p className="text-sm text-slate-600 mb-4">Alliance history based on election metadata. Verified historical records require ECI sources.</p>
                <div className="space-y-3">
                  {[
                    { period: "2024–present", alliance: party.alliance, role: "Current alliance (from election metadata)" },
                    { period: "2019–2024", alliance: "—", role: "Historical data not in election results" },
                    { period: "2014–2019", alliance: "—", role: "Historical data not in election results" },
                    { period: "2004–2014", alliance: "—", role: "Historical data not in election results" },
                  ].map((a, i) => (
                    <motion.div key={a.period} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className="flex items-center justify-between p-3 rounded-lg border border-slate-100 bg-white">
                      <div className="flex items-center gap-4">
                        <div className="w-28 text-center font-mono text-[#163C80]">{a.period}</div>
                        <span className={`px-3 py-1 rounded-full text-sm font-medium text-white ${a.alliance !== "—" ? `bg-[${ALLIANCE_COLORS[a.alliance as keyof typeof ALLIANCE_COLORS]}]` : "bg-slate-200 text-slate-600"}`}>{a.alliance}</span>
                      </div>
                      <span className="text-sm text-slate-600">{a.role}</span>
                    </motion.div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h4 className="font-semibold text-slate-900 mb-4">Coalition Partners &amp; Rivals</h4>
                <p className="text-sm text-slate-600 mb-4">Coalition analysis requires verified party records from ECI or party sources.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <div className="text-xs text-slate-400 uppercase tracking-wide mb-2">Allies</div>
                    <div className="p-4 rounded-lg border border-slate-200 bg-slate-50">
                      <p className="text-sm text-slate-500">Alliance partner data requires party-specific metadata from ECI.</p>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 uppercase tracking-wide mb-2">Rivals</div>
                    <div className="p-4 rounded-lg border border-slate-200 bg-slate-50">
                      <p className="text-sm text-slate-500">Political rival analysis requires verified political records.</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "states" && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h4 className="font-semibold text-slate-900 mb-4">State-wise Performance</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-500 border-b border-slate-200">
                        <th className="text-left p-3 font-medium">State</th>
                        <th className="text-right p-3 font-medium">Seats Won</th>
                        <th className="text-right p-3 font-medium">Contested</th>
                        <th className="text-right p-3 font-medium">Strike Rate</th>
                        <th className="text-right p-3 font-medium">Votes</th>
                        <th className="text-right p-3 font-medium">Vote Share %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(statePerformance)
                        .sort((a, b) => b[1].seats - a[1].seats)
                        .map(([state, data], i) => (
                          <motion.tr key={state} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }} className="border-b border-slate-100 hover:bg-slate-50">
                            <td className="p-3 font-medium text-slate-900">{state}</td>
                            <td className="p-3 text-right font-bold text-slate-900">{data.seats}</td>
                            <td className="p-3 text-right text-slate-600">{data.contested}</td>
                            <td className="p-3 text-right font-mono text-[#ea580c]">{data.contested > 0 ? ((data.seats / data.contested) * 100).toFixed(1) : 0}%</td>
                            <td className="p-3 text-right font-mono text-slate-700">{data.votes.toLocaleString()}</td>
                            <td className="p-3 text-right font-mono text-[#163C80]">{data.voteShare.toFixed(1)}%</td>
                          </motion.tr>
                        ))}
                      {Object.keys(statePerformance).length === 0 && (
                        <tr><td colSpan={6} className="text-center py-8 text-slate-500">No state performance data in current election</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

function StatCard({ title, value, icon: Icon, color }: { title: string; value: string | number; icon: React.ComponentType<React.SVGProps<SVGSVGElement>>; color: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-xl border border-slate-200 p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="text-xs text-slate-500 uppercase tracking-wide mb-1">{title}</div>
          <div className="font-bold text-2xl text-slate-900 truncate">{value}</div>
        </div>
        <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${color}10`, color }}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </motion.div>
  );
}
