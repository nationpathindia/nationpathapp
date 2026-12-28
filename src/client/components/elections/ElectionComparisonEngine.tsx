import React, { useState, useMemo } from "react";
import { motion } from "motion/react";
import {
  BarChart2,
  PieChart,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Target,
  Award,
  Vote,
  Users,
  MapPin,
  Filter,
  Search,
  Download,
  ExternalLink,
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
} from "lucide-react";
import type { ElectionRecord, ElectionResultRow, ElectionParty } from "../../shared/types";

interface ElectionComparisonEngineProps {
  elections: ElectionRecord[];
  partiesCatalog: ElectionParty[];
  allResults: ElectionResultRow[];
  className?: string;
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

export function ElectionComparisonEngine({
  elections,
  partiesCatalog,
  allResults,
  className = "",
}: ElectionComparisonEngineProps) {
  const [comparisonMode, setComparisonMode] = useState<"party" | "alliance" | "state" | "constituency">("party");
  const [selectedElections, setSelectedElections] = useState<string[]>([]);
  const [selectedParties, setSelectedParties] = useState<string[]>([]);
  const [selectedStates, setSelectedStates] = useState<string[]>([]);
  const [metric, setMetric] = useState<"seats" | "votes" | "voteShare" | "strikeRate">("seats");
  const [chartType, setChartType] = useState<"bar" | "line" | "area" | "pie">("bar");

  const lokSabhaElections = elections.filter(e => e.electionType === "lok_sabha").sort((a, b) => (b.year || 0) - (a.year || 0));
  const assemblyElections = elections.filter(e => e.electionType === "vidhan_sabha").sort((a, b) => (b.year || 0) - (a.year || 0));

  const availableElections = useMemo(() => {
    return [...lokSabhaElections, ...assemblyElections].map(e => ({
      id: e.id,
      name: e.name,
      year: e.year,
      type: e.electionType,
      state: e.state,
      seats: e.totalSeats,
    }));
  }, [lokSabhaElections, assemblyElections]);

  const handleElectionToggle = (electionId: string) => {
    setSelectedElections(prev => prev.includes(electionId) ? prev.filter(id => id !== electionId) : [...prev, electionId]);
  };

  const handlePartyToggle = (partyCode: string) => {
    setSelectedParties(prev => prev.includes(partyCode) ? prev.filter(p => p !== partyCode) : [...prev, partyCode]);
  };

  const handleStateToggle = (state: string) => {
    setSelectedStates(prev => prev.includes(state) ? prev.filter(s => s !== state) : [...prev, state]);
  };

  const comparisonData = useMemo(() => {
    if (selectedElections.length === 0) return [];

    const data: Array<{
      electionId: string;
      electionName: string;
      year: number;
      type: string;
      state: string;
      partyCode: string;
      partyName: string;
      alliance: string;
      seats: number;
      votes: number;
      voteShare: number;
      contested: number;
      strikeRate: number;
    }> = [];

    for (const electionId of selectedElections) {
      const election = elections.find(e => e.id === electionId);
      if (!election) continue;

      const electionResults = allResults.filter(r => r.electionId === electionId);
      const partyPerformance: Record<string, { seats: number; votes: number; contested: number }> = {};

      for (const r of electionResults) {
        if (!partyPerformance[r.partyCode]) {
          partyPerformance[r.partyCode] = { seats: 0, votes: 0, contested: 0 };
        }
        partyPerformance[r.partyCode].contested += 1;
        partyPerformance[r.partyCode].votes += r.votes;
        if (r.resultStatus === "won") partyPerformance[r.partyCode].seats += 1;
      }

      const totalVotes = electionResults.reduce((sum, r) => sum + r.votes, 0);

      for (const [partyCode, perf] of Object.entries(partyPerformance)) {
        if (selectedParties.length > 0 && !selectedParties.includes(partyCode)) continue;

        const party = partiesCatalog.find(p => p.code === partyCode);
        data.push({
          electionId,
          electionName: election.name,
          year: election.year || 0,
          type: election.electionType,
          state: election.state,
          partyCode,
          partyName: party?.name || partyCode,
          alliance: party?.alliance || "Others",
          seats: perf.seats,
          votes: perf.votes,
          voteShare: totalVotes > 0 ? (perf.votes / totalVotes) * 100 : 0,
          contested: perf.contested,
          strikeRate: perf.contested > 0 ? (perf.seats / perf.contested) * 100 : 0,
        });
      }
    }

    return data;
  }, [selectedElections, selectedParties, elections, allResults, partiesCatalog]);

  const chartData = useMemo(() => {
    if (comparisonMode === "party") {
      return comparisonData.map(d => ({
        label: `${d.partyCode} (${d.year})`,
        value: metric === "seats" ? d.seats : metric === "votes" ? d.votes : metric === "voteShare" ? d.voteShare : d.strikeRate,
        partyCode: d.partyCode,
        year: d.year,
        electionName: d.electionName,
      }));
    } else if (comparisonMode === "alliance") {
      const allianceData: Record<string, { seats: number; votes: number; voteShare: number; count: number }> = {};
      for (const d of comparisonData) {
        if (!allianceData[d.alliance]) allianceData[d.alliance] = { seats: 0, votes: 0, voteShare: 0, count: 0 };
        allianceData[d.alliance].seats += d.seats;
        allianceData[d.alliance].votes += d.votes;
        allianceData[d.alliance].voteShare += d.voteShare;
        allianceData[d.alliance].count += 1;
      }
      return Object.entries(allianceData).map(([alliance, data]) => ({
        label: ALLIANCE_NAMES[alliance] || alliance,
        value: metric === "seats" ? data.seats : metric === "votes" ? data.votes : metric === "voteShare" ? data.voteShare / data.count : data.seats / data.count,
        alliance,
      }));
    } else if (comparisonMode === "state") {
      const stateData: Record<string, { seats: number; votes: number; voteShare: number; count: number }> = {};
      for (const d of comparisonData) {
        if (selectedStates.length > 0 && !selectedStates.includes(d.state)) continue;
        if (!stateData[d.state]) stateData[d.state] = { seats: 0, votes: 0, voteShare: 0, count: 0 };
        stateData[d.state].seats += d.seats;
        stateData[d.state].votes += d.votes;
        stateData[d.state].voteShare += d.voteShare;
        stateData[d.state].count += 1;
      }
      return Object.entries(stateData).map(([state, data]) => ({
        label: state,
        value: metric === "seats" ? data.seats : metric === "votes" ? data.votes : metric === "voteShare" ? data.voteShare / data.count : data.seats / data.count,
        state,
      }));
    }
    return [];
  }, [comparisonData, comparisonMode, metric, selectedStates]);

  const handleDownload = () => {
    const csv = [
      ["Election", "Year", "Type", "State", "Party", "Alliance", "Seats Won", "Votes", "Vote Share %", "Contested", "Strike Rate %"],
      ...comparisonData.map(d => [
        d.electionName,
        d.year.toString(),
        d.type,
        d.state,
        d.partyName,
        d.alliance,
        d.seats.toString(),
        d.votes.toString(),
        d.voteShare.toFixed(2),
        d.contested.toString(),
        d.strikeRate.toFixed(2),
      ]),
    ].map(row => row.map(cell => `"${cell}"`).join(",")).join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `election-comparison-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={`${className} space-y-6`}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-100">Election Comparison Engine</h2>
          <p className="text-slate-400 mt-1">Compare party performance, alliances, and trends across multiple elections</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleDownload}
            disabled={comparisonData.length === 0}
            className="px-4 py-2 rounded-lg font-medium bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
          >
            <Download className="w-5 h-5" />
            <span>Export CSV</span>
          </motion.button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-slate-800/50 rounded-xl border border-slate-700 p-5">
            <h4 className="font-semibold text-slate-100 mb-4">Comparison Mode</h4>
            <div className="space-y-2">
              {[
                { id: "party", label: "Party-wise", icon: Users },
                { id: "alliance", label: "Alliance-wise", icon: Users },
                { id: "state", label: "State-wise", icon: MapPin },
              ].map(mode => (
                <motion.button
                  key={mode.id}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => { setComparisonMode(mode.id as typeof comparisonMode); setSelectedParties([]); setSelectedStates([]); }}
                  className={`w-full px-4 py-3 rounded-lg text-left transition-all flex items-center gap-3 ${comparisonMode === mode.id ? "bg-amber-500/20 border-amber-500/30 text-amber-400" : "bg-slate-700/30 border-slate-700 hover:border-slate-600 hover:bg-slate-700/50 text-slate-300"}`}
                >
                  <mode.icon className="w-5 h-5" />
                  <span className="font-medium">{mode.label}</span>
                </motion.button>
              ))}
            </div>
          </div>

          <div className="bg-slate-800/50 rounded-xl border border-slate-700 p-5">
            <h4 className="font-semibold text-slate-100 mb-4">Metric</h4>
            <div className="space-y-2">
              {[
                { id: "seats", label: "Seats Won", icon: Award },
                { id: "votes", label: "Total Votes", icon: Vote },
                { id: "voteShare", label: "Vote Share %", icon: PieChart },
                { id: "strikeRate", label: "Strike Rate %", icon: Target },
              ].map(m => (
                <motion.button
                  key={m.id}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setMetric(m.id as typeof metric)}
                  className={`w-full px-4 py-3 rounded-lg text-left transition-all flex items-center gap-3 ${metric === m.id ? "bg-amber-500/20 border-amber-500/30 text-amber-400" : "bg-slate-700/30 border-slate-700 hover:border-slate-600 hover:bg-slate-700/50 text-slate-300"}`}
                >
                  <m.icon className="w-5 h-5" />
                  <span className="font-medium">{m.label}</span>
                </motion.button>
              ))}
            </div>
          </div>

          <div className="bg-slate-800/50 rounded-xl border border-slate-700 p-5">
            <h4 className="font-semibold text-slate-100 mb-4">Chart Type</h4>
            <div className="flex gap-2">
              {["bar", "line", "area", "pie"].map(type => (
                <motion.button
                  key={type}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setChartType(type as typeof chartType)}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all ${chartType === type ? "bg-amber-500 text-slate-950" : "bg-slate-700/30 text-slate-400 hover:bg-slate-700/50 hover:text-slate-100"}`}
                >
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </motion.button>
              ))}
            </div>
          </div>

          {comparisonMode === "party" && (
            <div className="bg-slate-800/50 rounded-xl border border-slate-700 p-5">
              <h4 className="font-semibold text-slate-100 mb-4 flex items-center justify-between">
                <Users className="w-5 h-5" />
                Select Parties
                {selectedParties.length > 0 && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setSelectedParties([])}
                    className="text-xs text-slate-400 hover:text-slate-100"
                  >
                    Clear all
                  </motion.button>
                )}
              </h4>
              <div className="max-h-64 overflow-y-auto space-y-1">
                {partiesCatalog
                  .filter(p => comparisonData.some(d => d.partyCode === p.code))
                  .map(party => (
                    <motion.label
                      key={party.code}
                      whileHover={{ backgroundColor: "rgba(255,255,255,0.05)" }}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer hover:bg-slate-700/50 transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={selectedParties.includes(party.code)}
                        onChange={() => handlePartyToggle(party.code)}
                        className="w-4 h-4 accent-amber-500"
                      />
                      <div className="w-3 h-3 rounded" style={{ backgroundColor: PARTY_COLORS[party.code] }} />
                      <span className="text-sm text-slate-300">{party.code}</span>
                      <span className="text-xs text-slate-500 ml-auto">{PARTY_NAMES[party.code]}</span>
                    </motion.label>
                  ))}
              </div>
            </div>
          )}

          {comparisonMode === "state" && (
            <div className="bg-slate-800/50 rounded-xl border border-slate-700 p-5">
              <h4 className="font-semibold text-slate-100 mb-4 flex items-center justify-between">
                <MapPin className="w-5 h-5" />
                Select States
                {selectedStates.length > 0 && (
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setSelectedStates([])}
                    className="text-xs text-slate-400 hover:text-slate-100"
                  >
                    Clear all
                  </motion.button>
                )}
              </h4>
              <div className="max-h-64 overflow-y-auto space-y-1">
                {Array.from(new Set(comparisonData.map(d => d.state)))
                  .sort()
                  .map(state => (
                    <motion.label
                      key={state}
                      whileHover={{ backgroundColor: "rgba(255,255,255,0.05)" }}
                      className="flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer hover:bg-slate-700/50 transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={selectedStates.includes(state)}
                        onChange={() => handleStateToggle(state)}
                        className="w-4 h-4 accent-amber-500"
                      />
                      <span className="text-sm text-slate-300">{state}</span>
                    </motion.label>
                  ))}
              </div>
            </div>
          )}

          <div className="bg-slate-800/50 rounded-xl border border-slate-700 p-5">
            <h4 className="font-semibold text-slate-100 mb-4">Select Elections</h4>
            <div className="max-h-64 overflow-y-auto space-y-1">
              {availableElections.map(election => (
                <motion.label
                  key={election.id}
                  whileHover={{ backgroundColor: "rgba(255,255,255,0.05)" }}
                  className="flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer hover:bg-slate-700/50 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={selectedElections.includes(election.id)}
                    onChange={() => handleElectionToggle(election.id)}
                    className="w-4 h-4 accent-amber-500"
                  />
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-xs" style={{ backgroundColor: election.type === "lok_sabha" ? "#163C80" : "#1D4ED8" }}>
                    {election.type === "lok_sabha" ? "LS" : "VS"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-100 truncate">{election.name}</div>
                    <div className="text-xs text-slate-400">{election.year} • {election.seats} seats</div>
                  </div>
                </motion.label>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-3 space-y-6">
          {selectedElections.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-slate-800/50 rounded-xl border border-slate-700 p-12 text-center"
            >
              <BarChart2 className="w-16 h-16 mx-auto mb-4 text-slate-600" />
              <h3 className="text-xl font-semibold text-slate-300 mb-2">Select elections to compare</h3>
              <p className="text-slate-500">Choose 2 or more elections from the sidebar to see comparative analysis</p>
            </motion.div>
          ) : (
            <>
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-slate-800/50 rounded-xl border border-slate-700 p-5"
              >
                <h4 className="font-semibold text-slate-100 mb-4">
                  {comparisonMode === "party" ? "Party Performance Comparison" :
                   comparisonMode === "alliance" ? "Alliance Performance Comparison" :
                   "State-wise Performance Comparison"}
                </h4>
                <div className="h-80 flex items-end justify-center gap-4 px-4">
                  {chartData.map((d, i) => {
                    const maxValue = Math.max(...chartData.map(c => c.value), 1);
                    const height = Math.max((d.value / maxValue) * 300, 4);
                    const color = comparisonMode === "party"
                      ? PARTY_COLORS[d.partyCode] || "#64748B"
                      : comparisonMode === "alliance"
                      ? ALLIANCE_COLORS[d.alliance] || "#64748B"
                      : "#3b82f6";

                    return (
                      <motion.div
                        key={d.label}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: height }}
                        transition={{ delay: i * 0.05, duration: 0.5 }}
                        className="flex flex-col items-center gap-2 flex-1 max-w-32"
                        style={{ height: 340 }}
                      >
                        <div
                          className="rounded-t transition-all"
                          style={{
                            width: "100%",
                            height,
                            background: `linear-gradient(to top, ${color}, ${color}80)`,
                            minHeight: 4,
                          }}
                        />
                        <div className="text-center w-full px-1">
                          <div className="text-xs font-mono text-amber-400 rotate-45 origin-bottom-left whitespace-nowrap" style={{ transform: "rotate(-45deg)" }}>
                            {metric === "voteShare" || metric === "strikeRate" ? d.value.toFixed(1) : metric === "votes" ? (d.value / 100000).toFixed(1) + "L" : d.value}
                          </div>
                          <div className="text-[10px] text-slate-500 rotate-45 origin-bottom-left whitespace-nowrap" style={{ transform: "rotate(-45deg)" }}>
                            {d.label}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
                <div className="flex flex-wrap justify-center gap-2 mt-4">
                  {chartData.slice(0, 10).map(d => (
                    <span key={d.label} className="px-2 py-1 rounded text-xs font-medium flex items-center gap-1" style={{ backgroundColor: (comparisonMode === "party" ? PARTY_COLORS[d.partyCode] : comparisonMode === "alliance" ? ALLIANCE_COLORS[d.alliance] : "#3b82f6") + "33", color: comparisonMode === "party" ? PARTY_COLORS[d.partyCode] : comparisonMode === "alliance" ? ALLIANCE_COLORS[d.alliance] : "#3b82f6" }}>
                      <span className="w-2 h-2 rounded" />
                      {d.label}
                    </span>
                  ))}
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-slate-800/50 rounded-xl border border-slate-700 overflow-hidden"
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-700 bg-slate-800/50">
                        <th className="text-left p-3 font-medium">Election</th>
                        <th className="text-left p-3 font-medium">Party / Alliance / State</th>
                        <th className="text-center p-3 font-medium">Seats Won</th>
                        <th className="text-center p-3 font-medium">Total Votes</th>
                        <th className="text-center p-3 font-medium">Vote Share %</th>
                        <th className="text-center p-3 font-medium">Contested</th>
                        <th className="text-center p-3 font-medium">Strike Rate %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparisonData
                        .sort((a, b) => {
                          if (metric === "seats") return b.seats - a.seats;
                          if (metric === "votes") return b.votes - a.votes;
                          if (metric === "voteShare") return b.voteShare - a.voteShare;
                          return b.strikeRate - a.strikeRate;
                        })
                        .map((d, i) => (
                          <motion.tr key={`${d.electionId}-${d.partyCode}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }} className="border-b border-slate-800 hover:bg-slate-700/50">
                            <td className="p-3">
                              <div className="font-medium text-slate-100">{d.electionName}</div>
                              <div className="text-xs text-slate-400">{d.year} • {d.type === "lok_sabha" ? "Lok Sabha" : "Assembly"}</div>
                            </td>
                            <td className="p-3">
                              <div className="flex items-center gap-2">
                                <span className="w-3 h-3 rounded" style={{ backgroundColor: comparisonMode === "party" ? PARTY_COLORS[d.partyCode] : comparisonMode === "alliance" ? ALLIANCE_COLORS[d.alliance] : "#3b82f6" }} />
                                <span className="font-medium text-slate-100">{comparisonMode === "party" ? d.partyName : comparisonMode === "alliance" ? ALLIANCE_NAMES[d.alliance] : d.state}</span>
                              </div>
                              <div className="text-xs text-slate-400">{d.alliance !== "Others" ? d.alliance : ""}</div>
                            </td>
                            <td className="p-3 text-center font-bold text-green-400">{d.seats}</td>
                            <td className="p-3 text-center font-mono text-slate-300">{(d.votes / 100000).toFixed(1)}L</td>
                            <td className="p-3 text-center font-mono text-amber-400">{d.voteShare.toFixed(2)}%</td>
                            <td className="p-3 text-center text-slate-300">{d.contested}</td>
                            <td className="p-3 text-center font-mono text-blue-400">{d.strikeRate.toFixed(1)}%</td>
                          </motion.tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-slate-800/50 rounded-xl border border-slate-700 p-5"
              >
                <h4 className="font-semibold text-slate-100 mb-4">Key Insights</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <InsightCard
                    title="Top Performer"
                    value={chartData.length > 0 ? chartData.reduce((max, d) => d.value > max.value ? d : max).label : "—"}
                    subtitle={`Highest ${metric === "seats" ? "seats" : metric === "votes" ? "votes" : metric === "voteShare" ? "vote share" : "strike rate"}`}
                    icon={Trophy}
                    color="#f59e0b"
                  />
                  <InsightCard
                    title="Elections Compared"
                    value={selectedElections.length}
                    subtitle="Election cycles analyzed"
                    icon={BarChart2}
                    color="#3b82f6"
                  />
                  <InsightCard
                    title="Parties Analyzed"
                    value={comparisonMode === "party" ? selectedParties.length || chartData.length : "—"}
                    subtitle={comparisonMode === "party" ? "Political parties" : "N/A for this mode"}
                    icon={Users}
                    color="#10b981"
                  />
                  <InsightCard
                    title="Time Span"
                    value={selectedElections.length > 1
                      ? `${Math.min(...availableElections.filter(e => selectedElections.includes(e.id)).map(e => e.year))}–${Math.max(...availableElections.filter(e => selectedElections.includes(e.id)).map(e => e.year))}`
                      : "Single election"
                    }
                    subtitle="Election years covered"
                    icon={Calendar}
                    color="#8b5cf6"
                  />
                </div>
              </motion.div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function InsightCard({ title, value, subtitle, icon: Icon, color }: { title: string; value: string | number; subtitle: string; icon: React.ComponentType<React.SVGProps<SVGSVGElement>>; color: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-slate-800/50 rounded-xl p-5 border border-slate-700">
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

export default ElectionComparisonEngine;