import React, { useState, useMemo } from "react";
import { motion } from "motion/react";
import { CmsConfirmDialog } from "../CmsInteraction";
import {
  User,
  Vote,
  Award,
  TrendingUp,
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

interface CandidateProfileData {
  name: string;
  partyCode: string;
  constituencyCode: string;
  constituencyName: string;
  state: string;
  age?: number;
  gender?: "Male" | "Female" | "Other";
  education?: string;
  profession?: string;
  assets?: { movable: number; immovable: number; total: number };
  liabilities?: number;
  criminalCases?: number;
  pendingCases?: number;
  convictedCases?: number;
  email?: string;
  phone?: string;
  address?: string;
  socialMedia?: { twitter?: string; facebook?: string; instagram?: string; website?: string };
  photoUrl?: string;
  electionHistory?: Array<{
    year: number;
    election: string;
    constituency: string;
    party: string;
    result: "Won" | "Lost";
    votes: number;
    voteShare: number;
  }>;
  affidavitUrl?: string;
  dataSource: "verified" | "election-results" | "unavailable";
}

const DEFAULT_CANDIDATE_DATA: CandidateProfileData = {
  name: "Candidate",
  partyCode: "OTH",
  constituencyCode: "XX-00",
  constituencyName: "Unknown",
  state: "Unknown",
  age: undefined,
  gender: undefined,
  education: "Information not available from election results",
  profession: "Information not available from election results",
  assets: undefined,
  liabilities: undefined,
  criminalCases: undefined,
  pendingCases: undefined,
  convictedCases: undefined,
  email: undefined,
  phone: undefined,
  address: undefined,
  socialMedia: undefined,
  photoUrl: undefined,
  electionHistory: [],
  affidavitUrl: undefined,
  dataSource: "unavailable",
};

function getPartyAlliance(partyCode: string): "NDA" | "INDIA" | "Others" {
  const alliances: Record<string, "NDA" | "INDIA" | "Others"> = {
    BJP: "NDA", INC: "INDIA", SP: "INDIA", TMC: "INDIA", DMK: "INDIA",
    TDP: "NDA", JDU: "NDA", SHS: "NDA", AAP: "Others", NCP: "INDIA",
    RJD: "INDIA", BRS: "Others", BJD: "Others", YSRCP: "Others",
    JMM: "INDIA", CPI: "INDIA", "CPI(M)": "INDIA", AGP: "NDA",
    UPPL: "NDA", AIUDF: "INDIA", SAD: "Others", INLD: "Others",
    AIADMK: "Others", JSP: "NDA", AJSU: "NDA", OTH: "Others",
  };
  return alliances[partyCode] || "Others";
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("");
}

interface CandidateProfileProps {
  candidateName: string;
  partyCode: string;
  constituencyCode: string;
  constituencyName: string;
  state: string;
  election: ElectionRecord | null;
  allResults: ElectionResultRow[];
  extendedCandidate?: any;
  onClose: () => void;
}

export function CandidateProfile({
  candidateName,
  partyCode,
  constituencyCode,
  constituencyName,
  state,
  election,
  allResults,
  extendedCandidate,
  onClose,
}: CandidateProfileProps) {
  const [activeTab, setActiveTab] = useState<"overview" | "affidavit" | "history" | "assets" | "social">("overview");
  const [affidavitAlertOpen, setAffidavitAlertOpen] = useState(false);

  const candidateResult = allResults.find(r =>
    r.candidateName === candidateName && r.partyCode === partyCode && r.constituencyCode === constituencyCode
  );

  const alliance = getPartyAlliance(partyCode);
  const partyColor = PARTY_COLORS[partyCode] || "#64748B";
  const partyName = PARTY_NAMES[partyCode] || partyCode;

  const candidateData = useMemo((): CandidateProfileData => {
    if (!candidateResult) {
      return {
        ...DEFAULT_CANDIDATE_DATA,
        name: candidateName,
        partyCode,
        constituencyCode,
        constituencyName,
        state,
        dataSource: "unavailable",
      };
    }

    return {
      name: candidateName,
      partyCode,
      constituencyCode,
      constituencyName,
      state,
      age: extendedCandidate?.age ?? undefined,
      gender: extendedCandidate?.gender ?? undefined,
      education: extendedCandidate?.education || "Detailed affidavit data not available in election results. Source: Form 26 affidavit filed with ECI.",
      profession: extendedCandidate?.profession || "Detailed affidavit data not available in election results. Source: Form 26 affidavit filed with ECI.",
      assets: extendedCandidate?.assets ?? undefined,
      liabilities: extendedCandidate?.liabilities ?? undefined,
      criminalCases: extendedCandidate?.criminalCases ?? undefined,
      pendingCases: extendedCandidate?.pendingCases ?? undefined,
      convictedCases: extendedCandidate?.convictedCases ?? undefined,
      email: undefined,
      phone: undefined,
      address: undefined,
      socialMedia: undefined,
      photoUrl: extendedCandidate?.photoUrl ?? undefined,
      electionHistory: [],
      affidavitUrl: extendedCandidate?.affidavitUrl ?? undefined,
      biography: extendedCandidate?.biography ?? undefined,
      dataSource: extendedCandidate ? extendedCandidate.dataSource : "election-results",
      lastUpdated: extendedCandidate?.lastUpdated ?? undefined,
    };
  }, [candidateResult, candidateName, partyCode, constituencyCode, constituencyName, state]);

  const tabs = [
    { id: "overview", label: "Overview", icon: User },
    { id: "affidavit", label: "Affidavit", icon: FileText },
    { id: "history", label: "Electoral History", icon: History },
    { id: "assets", label: "Assets & Liabilities", icon: Briefcase },
    { id: "social", label: "Social Media", icon: Globe },
  ];

  const handleDownloadAffidavit = () => {
    if (candidateData.affidavitUrl) {
      window.open(candidateData.affidavitUrl, "_blank");
    } else {
      setAffidavitAlertOpen(true);
    }
  };

  const isWinner = candidateResult?.resultStatus === "won";
  const resultColor = isWinner ? "#10b981" : "#ef4444";
  const resultBadge = isWinner ? "WINNER" : (candidateResult?.resultStatus?.toUpperCase() || "CANDIDATE");

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 20 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: -20 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="candidate-profile-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-5xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col shadow-xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-6 border-b border-slate-200 bg-slate-50 sticky top-0 z-10" style={{ borderTop: `4px solid ${partyColor}` }}>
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
              <div className="relative">
                <div className="w-16 h-16 rounded-full flex items-center justify-center text-white font-bold text-3xl shadow-lg" style={{ backgroundColor: partyColor }}>
                  {candidateData.photoUrl ? (
                    <img src={candidateData.photoUrl} alt={candidateName} className="w-full h-full rounded-full object-cover" />
                  ) : (
                    getInitials(candidateName)
                  )}
                </div>
                {candidateData.photoUrl ? (
                  <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-white border-2 border-slate-200 flex items-center justify-center shadow-sm">
                    <Verified className="w-4 h-4 text-[#10b981]" />
                  </div>
                ) : null}
              </div>
              <div>
                <h2 id="candidate-profile-title" className="font-bold text-xl text-slate-900 tracking-tight">{candidateName}</h2>
                <div className="flex items-center gap-3 text-sm text-slate-500 mt-1">
                  <span className="px-2.5 py-0.5 rounded-full font-medium text-white" style={{ backgroundColor: partyColor }}>
                    {partyCode}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium text-white" style={{ backgroundColor: ALLIANCE_COLORS[alliance] }}>
                    {ALLIANCE_NAMES[alliance]}
                  </span>
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate text-slate-700">{constituencyName}, {state}</span>
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {candidateData.dataSource !== "unavailable" && (
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={handleDownloadAffidavit}
                className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                aria-label="View affidavit source"
                disabled={!candidateData.affidavitUrl}
              >
                <ExternalLink className="w-5 h-5" />
              </motion.button>
            )}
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
          <nav className="flex gap-1 min-w-max" role="tablist" aria-label="Candidate profile sections">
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
                <StatCard title="Age" value={candidateData.age ? `${candidateData.age} years` : "Not in election results"} icon={User} color="#0284C7" />
                <StatCard title="Gender" value={candidateData.gender || "Not in election results"} icon={User} color="#0284C7" />
                <StatCard title="Party" value={partyCode} icon={Flag} color={partyColor} />
                <StatCard title="Status" value={resultBadge} icon={isWinner ? Award : Target} color={resultColor} />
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
                      This profile is built from <strong className="text-slate-900">election results data</strong>. Extended candidate information below is sourced from ECI Form 26 affidavits and public records where available.
                    </p>
                    <div className="flex items-center gap-3 px-3 py-2 rounded-lg border border-amber-200 bg-amber-100/50">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center text-amber-600 font-bold" style={{ backgroundColor: "#fef3c7" }}>
                        {candidateData.dataSource === "eci-affidavit" ? "📋" : candidateData.dataSource === "public-record" ? "📄" : "📊"}
                      </div>
                      <div>
                        <div className="font-medium text-slate-900 text-sm">
                          Data Source: {candidateData.dataSource === "eci-affidavit" ? "ECI Affidavit (Form 26)" : candidateData.dataSource === "public-record" ? "Public Records" : "Election Results (Basic)"}
                        </div>
                        <div className="text-xs text-slate-500">
                          {candidateData.dataSource === "eci-affidavit"
                            ? "Extended candidate data from Election Commission of India affidavit. Last updated: " + (candidateData.lastUpdated || "Not available")
                            : candidateData.dataSource === "public-record"
                              ? "Extended candidate data from verifiable public records."
                              : "Basic candidate info from official election results. Full affidavit data requires separate ECI Form 26 access."}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {candidateData.biography || candidateData.education || candidateData.profession && (
                <div className="bg-white rounded-xl border border-slate-200 p-6">
                  <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#163C80]" /> Candidate Background
                  </h4>
                  {candidateData.biography && (
                    <div className="mb-4">
                      <p className="text-sm text-slate-600">{candidateData.biography}</p>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {candidateData.age && (
                      <div className="p-4 rounded-xl border border-slate-100 bg-slate-50 text-center">
                        <div className="text-xs text-slate-500 uppercase tracking-wide mb-1">Age</div>
                        <div className="font-mono text-xl text-slate-900">{candidateData.age} years</div>
                      </div>
                    )}
                    {candidateData.gender && (
                      <div className="p-4 rounded-xl border border-slate-100 bg-slate-50 text-center">
                        <div className="text-xs text-slate-500 uppercase tracking-wide mb-1">Gender</div>
                        <div className="font-mono text-xl text-slate-900 capitalize">{candidateData.gender}</div>
                      </div>
                    )}
                    {candidateData.profession && (
                      <div className="p-4 rounded-xl border border-slate-100 bg-slate-50">
                        <div className="text-xs text-slate-500 uppercase tracking-wide mb-1">Profession</div>
                        <div className="font-medium text-slate-900 text-sm">{candidateData.profession}</div>
                      </div>
                    )}
                    {candidateData.education && (
                      <div className="p-4 rounded-xl border border-slate-100 bg-slate-50">
                        <div className="text-xs text-slate-500 uppercase tracking-wide mb-1">Education</div>
                        <div className="font-medium text-slate-900 text-sm">{candidateData.education}</div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {candidateResult && (
                <div className="bg-white rounded-xl border border-slate-200 p-6" style={{ borderLeft: `4px solid ${resultColor}` }}>
                  <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2">
                    {isWinner ? <Award className="w-5 h-5 text-[#10b981]" /> : <Target className="w-5 h-5 text-[#ef4444]" />}
                    Current Election Performance ({election?.year})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div className="text-center p-4 rounded-xl border border-slate-100 bg-slate-50">
                      <div className="font-mono text-3xl text-[#ea580c]">{candidateResult.votes.toLocaleString()}</div>
                      <div className="text-xs text-slate-500 uppercase tracking-wide">Votes Secured</div>
                    </div>
                    <div className="text-center p-4 rounded-xl border border-slate-100 bg-slate-50">
                      <div className="font-mono text-3xl text-[#0284C7]">{candidateResult.voteSharePct.toFixed(1)}%</div>
                      <div className="text-xs text-slate-500 uppercase tracking-wide">Vote Share</div>
                    </div>
                    <div className="text-center p-4 rounded-xl border border-slate-100 bg-slate-50">
                      <div className="font-mono text-3xl text-[#163C80]">{candidateResult.margin.toLocaleString()}</div>
                      <div className="text-xs text-slate-500 uppercase tracking-wide">Winning Margin</div>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="px-3 py-1 rounded bg-slate-100 text-sm text-slate-700 font-medium">Rank: <span className="font-mono text-[#163C80]">{candidateResult.rank || "1"}</span></span>
                    <span className="px-3 py-1 rounded bg-slate-100 text-sm text-slate-700 font-medium">Runner-up: <span className="font-mono text-[#163C80]">{candidateResult.runnerUpName}</span></span>
                    <span className="px-3 py-1 rounded bg-slate-100 text-sm text-slate-700 font-medium">Runner-up Party: <span className="font-mono text-[#163C80]">{candidateResult.runnerUpParty}</span></span>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "affidavit" && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2"><FileText className="w-5 h-5 text-[#163C80]" /> Form 26 Affidavit Details</h4>
                <p className="text-sm text-slate-600 mb-6">
                  Candidates are required to file Form 26 affidavit disclosing criminal cases, assets, liabilities, and educational qualifications. This data is collected by the Election Commission of India and published on their website.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                  <StatCard title="Criminal Cases" value={candidateData.criminalCases ?? "Not available"} icon={Gavel} color="#ef4444" />
                  <StatCard title="Pending Cases" value={candidateData.pendingCases ?? "Not available"} icon={AlertCircle} color="#ea580c" />
                  <StatCard title="Convicted Cases" value={candidateData.convictedCases ?? "Not available"} icon={CheckCircle} color="#10b981" />
                  <StatCard title="Clean Record" value={(candidateData.criminalCases || 0) === 0 ? "Not available" : "Not available"} icon={ShieldCheck} color="#64748b" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="rounded-xl border border-slate-200 p-5 bg-slate-50">
                    <h5 className="font-medium text-slate-900 mb-3">Education</h5>
                    <p className="text-sm text-slate-600">{candidateData.education}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-5 bg-slate-50">
                    <h5 className="font-medium text-slate-900 mb-3">Profession</h5>
                    <p className="text-sm text-slate-600">{candidateData.profession}</p>
                  </div>
                </div>

                <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
                  <h5 className="font-medium text-slate-900 mb-2">How to Access Full Affidavit</h5>
                  <ol className="space-y-1 text-sm text-slate-600 list-decimal list-inside">
                    <li>Visit <a href="https://eci.gov.in" target="_blank" rel="noopener noreferrer" className="text-[#163C80] hover:underline">eci.gov.in</a> or <a href="https://affidavit.eci.gov.in" target="_blank" rel="noopener noreferrer" className="text-[#163C80] hover:underline">affidavit.eci.gov.in</a></li>
                    <li>Navigate to "Candidate Affidavits" section</li>
                    <li>Search by candidate name, constituency, and election year</li>
                    <li>Download Form 26 PDF for complete details</li>
                  </ol>
                </div>

                {candidateData.affidavitUrl && (
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleDownloadAffidavit}
                    className="w-full sm:w-auto px-6 py-3 bg-[#163C80] text-white rounded-xl font-medium hover:bg-[#133066] transition-colors flex items-center justify-center gap-2"
                  >
                    <Download className="w-5 h-5" />
                    Open Affidavit URL
                  </motion.button>
                )}
              </div>
            </div>
          )}

          {activeTab === "history" && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h4 className="font-semibold text-slate-900 mb-4">Electoral History</h4>
                <p className="text-sm text-slate-600 mb-4">
                  Historical election data requires linking candidates across election cycles, which is not available in single-election results data.
                </p>
                {candidateData.electionHistory && candidateData.electionHistory.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-slate-500 border-b border-slate-200">
                          <th className="text-left p-3 font-medium">Year</th>
                          <th className="text-left p-3 font-medium">Election</th>
                          <th className="text-left p-3 font-medium">Constituency</th>
                          <th className="text-left p-3 font-medium">Party</th>
                          <th className="text-center p-3 font-medium">Result</th>
                          <th className="text-right p-3 font-medium">Votes</th>
                          <th className="text-right p-3 font-medium">Vote Share %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {candidateData.electionHistory.map((h, i) => (
                          <motion.tr key={`${h.year}-${h.election}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }} className="border-b border-slate-100 hover:bg-slate-50">
                            <td className="p-3 font-mono text-[#163C80]">{h.year}</td>
                            <td className="p-3 text-slate-700">{h.election}</td>
                            <td className="p-3 text-slate-700">{h.constituency}</td>
                            <td className="p-3">
                              <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: PARTY_COLORS[h.party] + "10", color: PARTY_COLORS[h.party] }}>{h.party}</span>
                            </td>
                            <td className="p-3 text-center">
                              <span className={`px-2 py-0.5 rounded text-xs font-medium ${h.result === "Won" ? "bg-green-100 text-green-700" : "bg-rose-100 text-rose-700"}`}>
                                {h.result}
                              </span>
                            </td>
                            <td className="p-3 text-right font-mono text-slate-700">{h.votes.toLocaleString()}</td>
                            <td className="p-3 text-right font-mono text-[#ea580c]">{h.voteShare.toFixed(1)}%</td>
                          </motion.tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-12 text-slate-500">
                    <History className="w-12 h-12 mx-auto mb-3 text-slate-400" />
                    <p className="text-sm font-medium text-slate-700">No historical electoral data available</p>
                    <p className="text-xs text-slate-500 mt-1">Historical data requires cross-referencing candidate names across multiple election cycles from ECI records.</p>
                  </div>
                )}
              </div>

              {candidateResult && (
                <div className="bg-white rounded-xl border border-slate-200 p-6">
                  <h4 className="font-semibold text-slate-900 mb-4">Current Election Summary</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <StatCard title="Votes" value={candidateResult.votes.toLocaleString()} icon={Vote} color="#0284C7" />
                    <StatCard title="Vote Share" value={`${candidateResult.voteSharePct.toFixed(1)}%`} icon={Award} color="#10b981" />
                    <StatCard title="Margin" value={candidateResult.margin.toLocaleString()} icon={TrendingUp} color="#ea580c" />
                    <StatCard title="Status" value={resultBadge} icon={isWinner ? Award : Target} color={resultColor} />
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "assets" && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2"><Briefcase className="w-5 h-5 text-[#163C80]" /> Assets &amp; Liabilities Declaration</h4>
                <p className="text-sm text-slate-600 mb-6">
                  Asset and liability declarations are part of Form 26 affidavit filed with the Election Commission of India. This data is not included in standard election results feeds.
                </p>
                {candidateData.assets ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <AssetCard title="Movable Assets" value={candidateData.assets.movable} icon={Briefcase} color="#0284C7" />
                      <AssetCard title="Immovable Assets" value={candidateData.assets.immovable} icon={Building2} color="#10b981" />
                      <AssetCard title="Total Assets" value={candidateData.assets.total} icon={Award} color="#ea580c" isTotal />
                    </div>
                    {candidateData.liabilities !== undefined && (
                      <AssetCard title="Total Liabilities" value={candidateData.liabilities} icon={AlertCircle} color="#ef4444" isTotal />
                    )}
                    <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                      <p className="text-sm text-slate-600">Source: Form 26 Affidavit filed with Election Commission of India. Values in Indian Rupees (₹).</p>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12 text-slate-500">
                    <Briefcase className="w-12 h-12 mx-auto mb-3 text-slate-400" />
                    <p className="text-sm font-medium text-slate-700">Asset and liability details not available</p>
                    <p className="text-xs text-slate-500 mt-1">Source: Form 26 affidavit filed with ECI. Access via <a href="https://eci.gov.in" target="_blank" rel="noopener noreferrer" className="text-[#163C80] hover:underline">ECI website</a>.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "social" && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6">
                <h4 className="font-semibold text-slate-900 mb-4 flex items-center gap-2"><Globe className="w-5 h-5 text-[#163C80]" /> Social Media &amp; Contact</h4>
                <p className="text-sm text-slate-600 mb-6">
                  Social media handles and contact information are declared in Form 26 affidavit. This data is not included in standard election results feeds.
                </p>
                {candidateData.socialMedia ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {Object.entries({
                      Twitter: candidateData.socialMedia.twitter,
                      Facebook: candidateData.socialMedia.facebook,
                      Instagram: candidateData.socialMedia.instagram,
                      Website: candidateData.socialMedia.website,
                    }).map(([platform, handle]) => handle && (
                      <motion.a
                        key={platform}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        href={`https://${platform.toLowerCase()}.com/${handle}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 hover:border-[#163C80] hover:bg-slate-50 transition-colors"
                      >
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold" style={{ backgroundColor: getPlatformColor(platform) }}>
                          {platform.charAt(0)}
                        </div>
                        <div className="flex-1">
                          <div className="font-medium text-slate-900">{platform}</div>
                          <div className="text-sm text-slate-500 truncate">@{handle}</div>
                        </div>
                        <ExternalLink className="w-5 h-5 text-slate-400" />
                      </motion.a>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 text-slate-500">
                    <Globe className="w-12 h-12 mx-auto mb-3 text-slate-400" />
                    <p className="text-sm font-medium text-slate-700">Social media handles not available</p>
                    <p className="text-xs text-slate-500 mt-1">Source: Form 26 affidavit filed with ECI.</p>
                  </div>
                )}

                {candidateData.email || candidateData.phone ? (
                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {candidateData.email && (
                      <a href={`mailto:${candidateData.email}`} className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 hover:border-[#163C80] hover:bg-slate-50 transition-colors">
                        <Mail className="w-6 h-6 text-[#ea580c]" />
                        <div>
                          <div className="text-xs text-slate-400 uppercase tracking-wide">Email</div>
                          <div className="font-medium text-slate-900">{candidateData.email}</div>
                        </div>
                      </a>
                    )}
                    {candidateData.phone && (
                      <a href={`tel:${candidateData.phone}`} className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 hover:border-[#163C80] hover:bg-slate-50 transition-colors">
                        <Phone className="w-6 h-6 text-[#ea580c]" />
                        <div>
                          <div className="text-xs text-slate-400 uppercase tracking-wide">Phone</div>
                          <div className="font-medium text-slate-900">{candidateData.phone}</div>
                        </div>
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="mt-6 p-4 rounded-lg border border-slate-200 bg-slate-50">
                    <p className="text-sm text-slate-600">Contact details not available in election results. Source: Form 26 affidavit filed with ECI.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </motion.div>
      <CmsConfirmDialog
        open={affidavitAlertOpen}
        onClose={() => setAffidavitAlertOpen(false)}
        onConfirm={() => {}}
        title="Affidavit Not Available"
        description="Detailed affidavit data (Form 26) must be sourced separately from the Election Commission of India. Visit eci.gov.in or affidavit.eci.gov.in for official records."
        confirmLabel="OK"
        cancelLabel="OK"
        variant="info"
      />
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

function AssetCard({ title, value, icon: Icon, color, isTotal }: { title: string; value: number; icon: React.ComponentType<React.SVGProps<SVGSVGElement>>; color: string; isTotal?: boolean }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={`rounded-xl p-5 border border-slate-200 ${isTotal ? "border-[#ea580c] bg-amber-50" : "bg-white"}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="text-xs text-slate-500 uppercase tracking-wide mb-1">{title}</div>
          <div className={`font-bold text-2xl ${isTotal ? "text-[#ea580c]" : "text-slate-900"}`}>₹{value.toLocaleString("en-IN")}</div>
        </div>
        <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${color}10`, color }}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </motion.div>
  );
}

function getPlatformColor(platform: string): string {
  const colors: Record<string, string> = {
    Twitter: "#1DA1F2",
    Facebook: "#1877F2",
    Instagram: "#E4405F",
    Website: "#3b82f6",
  };
  return colors[platform] || "#64748B";
}
