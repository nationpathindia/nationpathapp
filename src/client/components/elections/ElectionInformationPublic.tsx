import React, { useState, useEffect, useMemo } from "react";
import { motion } from "motion/react";
import {
  BookOpen,
  Calendar,
  Clock,
  FileText,
  Flag,
  Gavel,
  HelpCircle,
  Info,
  MapPin,
  Scale,
  Search,
  Shield,
  Users,
  Vote,
} from "lucide-react";
import type { ElectionRecord } from "../../shared/types";

interface ElectionInfo {
  id: string;
  name: string;
  slug: string;
  type: "lok_sabha" | "vidhan_sabha" | "rajya_sabha" | "local_body" | "presidential" | "vice_presidential";
  state?: string;
  year: number;
  status: "announced" | "nomination" | "campaign" | "polling" | "counting" | "completed" | "postponed" | "cancelled";
  schedule: {
    phaseName: string;
    notificationDate?: string;
    nominationStart?: string;
    nominationEnd?: string;
    scrutinyDate?: string;
    withdrawalDate?: string;
    pollingDate?: string;
    countingDate?: string;
    resultDate?: string;
  }[];
  totalSeats?: number;
  majorityMark?: number;
  electorateCount?: number;
  keyContestants?: Array<{
    party: string;
    alliance: string;
    leader: string;
  }>;
  description?: string;
}

const STATUS_CONFIG: Record<string, { icon: React.ReactNode; color: string; bg: string; label: string }> = {
  announced: { icon: <Flag size={16} />, color: "text-blue-600", bg: "bg-blue-50", label: "Announced" },
  nomination: { icon: <FileText size={16} />, color: "text-indigo-600", bg: "bg-indigo-50", label: "Nomination Period" },
  campaign: { icon: <Users size={16} />, color: "text-purple-600", bg: "bg-purple-50", label: "Campaign Period" },
  polling: { icon: <Vote size={16} />, color: "text-emerald-600", bg: "bg-emerald-50", label: "Polling Underway" },
  counting: { icon: <Clock size={16} />, color: "text-amber-600", bg: "bg-amber-50", label: "Counting in Progress" },
  completed: { icon: <CheckCircle2 size={16} />, color: "text-emerald-600", bg: "bg-emerald-50", label: "Completed" },
  postponed: { icon: <Clock size={16} />, color: "text-rose-600", bg: "bg-rose-50", label: "Postponed" },
  cancelled: { icon: <XCircle size={16} />, color: "text-rose-600", bg: "bg-rose-50", label: "Cancelled" },
};

function CheckCircle2({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function XCircle({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="15" y1="9" x2="9" y2="15" />
      <line x1="9" y1="9" x2="15" y2="15" />
    </svg>
  );
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return "—";
  try {
    return new Date(dateStr).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

export function ElectionInformationPublic() {
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedElection, setSelectedElection] = useState<ElectionInfo | null>(null);
  const [filterType, setFilterType] = useState<"all" | "lok_sabha" | "vidhan_sabha" | "upcoming" | "completed">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"overview" | "schedule" | "parties" | "faq">("overview");

  useEffect(() => {
    const loadElections = async () => {
      try {
        const res = await fetch("/api/elections?summary=1");
        if (res.ok) {
          const json = await res.json();
          setElections(json.elections || []);
        }
      } catch (err) {
        console.error("Failed to load elections:", err);
      } finally {
        setLoading(false);
      }
    };
    loadElections();
  }, []);

  const convertToElectionInfo = (election: ElectionRecord): ElectionInfo => {
    return {
      id: election.id,
      name: election.name,
      slug: election.slug,
      type: election.electionType,
      state: election.state === "India (All States & UTs)" ? undefined : election.state,
      year: election.year || 0,
      status: election.status as ElectionInfo["status"],
      schedule: election.schedules?.map(s => ({
        phaseName: s.phaseName,
        notificationDate: s.notificationDate,
        nominationStart: s.nominationStartDate,
        nominationEnd: s.nominationEndDate,
        scrutinyDate: s.scrutinyDate,
        withdrawalDate: s.withdrawalDate,
        pollingDate: s.pollingDate,
        countingDate: s.countingDate,
        resultDate: s.resultDate,
      })) || [],
      totalSeats: election.totalSeats,
      majorityMark: election.majorityMark,
      electorateCount: election.electorateCount,
      keyContestants: election.partyTallies?.slice(0, 6).map(p => ({
        party: p.partyName || p.partyCode,
        alliance: p.alliance,
        leader: "—", // Leader info not in party tallies
      })) || [],
      description: `${election.name} — ${election.totalSeats} seats, ${election.state}. Status: ${election.status}.`,
    };
  };

  const electionInfos = useMemo(() => elections.map(convertToElectionInfo), [elections]);

  const filteredElections = electionInfos.filter((e) => {
    if (filterType === "lok_sabha" && e.type !== "lok_sabha") return false;
    if (filterType === "vidhan_sabha" && e.type !== "vidhan_sabha") return false;
    if (filterType === "upcoming" && !["announced", "nomination", "campaign", "upcoming"].includes(e.status)) return false;
    if (filterType === "completed" && e.status !== "completed") return false;
    const q = searchQuery.toLowerCase();
    if (q && !e.name.toLowerCase().includes(q) && !e.state?.toLowerCase().includes(q) && !e.slug.toLowerCase().includes(q)) return false;
    return true;
  });

  const handleElectionSelect = (election: ElectionInfo) => {
    setSelectedElection(election);
    setActiveTab("overview");
  };

  if (!selectedElection) {
    if (loading) {
      return (
        <div className="news-container py-10 space-y-8">
          <header className="text-center space-y-4">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FFF6EF] border border-[#EA661B]/30 text-[#EA661B] text-sm font-semibold">
              <Vote size={16} />
              <span>Election Information Hub</span>
            </div>
            <h1 className="news-display">Indian Elections — Official Information</h1>
            <p className="text-lg text-[#5f6368] max-w-3xl mx-auto">
              Comprehensive, verified information on Lok Sabha, State Assembly, and other elections. Schedules, contestants, rules, and FAQs — all sourced from Election Commission of India notifications.
            </p>
          </header>
          <div className="news-card p-12 text-center">
            <Loader2 size={32} className="mx-auto text-[#163C80] animate-spin" />
            <p className="mt-4 text-[#5f6368]">Loading election data...</p>
          </div>
        </div>
      );
    }

    return (
      <div className="news-container py-10 space-y-8">
        {/* Header */}
        <header className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FFF6EF] border border-[#EA661B]/30 text-[#EA661B] text-sm font-semibold">
            <Vote size={16} />
            <span>Election Information Hub</span>
          </div>
          <h1 className="news-display">Indian Elections — Official Information</h1>
          <p className="text-lg text-[#5f6368] max-w-3xl mx-auto">
            Comprehensive, verified information on Lok Sabha, State Assembly, and other elections. Schedules, contestants, rules, and FAQs — all sourced from Election Commission of India notifications.
          </p>
        </header>

        {/* Data Source Notice */}
        <div className="news-card p-4 border-amber-200 bg-amber-50">
          <div className="flex items-start gap-3 text-amber-800">
            <Shield size={20} className="shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Data Source Notice</p>
              <p className="text-sm mt-1">Election schedules, contestant information, and official notifications are sourced from ECI press releases and election metadata. Historical election data for completed elections comes from ECI statistical reports. Some upcoming election dates may be tentative until officially notified by ECI.</p>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="news-card p-4 space-y-4">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Election type filters">
            {[
              { id: "all", label: "All Elections", icon: <Vote size={16} /> },
              { id: "lok_sabha", label: "Lok Sabha", icon: <Flag size={16} /> },
              { id: "vidhan_sabha", label: "State Assemblies", icon: <Scale size={16} /> },
              { id: "upcoming", label: "Upcoming", icon: <Calendar size={16} /> },
              { id: "completed", label: "Completed", icon: <CheckCircle2 size={16} /> },
            ].map((f) => (
              <button
                key={f.id}
                role="tab"
                aria-selected={filterType === f.id}
                onClick={() => setFilterType(f.id as typeof filterType)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold border transition flex items-center gap-2 ${
                  filterType === f.id
                    ? "bg-[#163C80] text-white border-[#163C80]"
                    : "bg-white text-[#5f6368] border-[#E7DFD2] hover:border-[#163C80] hover:text-[#111111]"
                }`}
              >
                {f.icon}
                <span>{f.label}</span>
              </button>
            ))}
          </div>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8b8f97]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, state, year..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] focus:outline-none focus:border-[#163C80] text-sm"
            />
          </div>
        </div>

        {/* Election Cards */}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredElections.map((election) => {
            const statusConfig = STATUS_CONFIG[election.status] ?? { icon: null, color: "text-slate-500", bg: "bg-slate-50", label: election.status ?? "Unknown" };
            return (
              <motion.div
                key={election.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="news-card p-5 space-y-4 group"
                onClick={() => handleElectionSelect(election)}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#EA661B]">
                      {election.type === "lok_sabha" ? <Flag size={12} /> : <Scale size={12} />}
                      <span>{election.type === "lok_sabha" ? "Lok Sabha" : "Vidhan Sabha"}</span>
                      {election.state && (
                        <>
                          <span>·</span>
                          <span className="text-[#5f6368] font-normal">{election.state}</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-bold text-lg text-[#111111] mt-1 group-hover:text-[#163C80] transition">{election.name}</h3>
                    <p className="text-xs text-[#5f6368] mt-1">{election.year}</p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase shrink-0 ${statusConfig.bg} ${statusConfig.color} border ${statusConfig.bg.replace("bg-", "border-").replace("50", "200")}`}
                  >
{statusConfig?.icon}
                    {statusConfig.label}
                  </span>
                </div>

                {election.totalSeats && (
                  <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#E7DFD2]">
                    <div className="text-center">
                      <p className="font-mono text-xl font-bold text-[#163C80]">{election.totalSeats}</p>
                      <p className="text-[10px] uppercase text-[#5f6368]">Total Seats</p>
                    </div>
                    <div className="text-center">
                      <p className="font-mono text-xl font-bold text-[#111111]">{election.majorityMark || "—"}</p>
                      <p className="text-[10px] uppercase text-[#5f6368]">Majority</p>
                    </div>
                    <div className="text-center">
                      <p className="font-mono text-xl font-bold text-[#5f6368]">{election.electorateCount ? (election.electorateCount / 1e7).toFixed(1) + " Cr" : "—"}</p>
                      <p className="text-[10px] uppercase text-[#5f6368]">Electorate</p>
                    </div>
                  </div>
                )}

                <p className="text-sm text-[#5f6368] line-clamp-3">{election.description}</p>

                <div className="flex items-center justify-between pt-2 border-t border-[#E7DFD2]">
                  <span className="text-xs text-[#8b8f97]">Click for details</span>
                  <Info size={16} className="text-[#EA661B]" />
                </div>
              </motion.div>
            );
          })}
        </div>

        {filteredElections.length === 0 && !loading && (
          <div className="news-card p-12 text-center">
            <Search size={48} className="mx-auto text-[#E7DFD2]" />
            <h3 className="text-lg font-semibold text-[#111111] mt-4">No Elections Found</h3>
            <p className="text-sm text-[#5f6368] mt-2">Try adjusting your filters or search terms.</p>
          </div>
        )}

        {/* Quick Links */}
        <section className="news-card p-6 space-y-4">
          <h2 className="news-section-title">Quick Links</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <a href="https://eci.gov.in" target="_blank" rel="noopener noreferrer" className="p-4 rounded-xl border border-[#E7DFD2] hover:border-[#163C80] transition flex flex-col items-center gap-2 text-center">
              <Shield size={24} className="text-[#163C80]" />
              <span className="font-semibold text-[#111111]">ECI Website</span>
              <span className="text-xs text-[#5f6368]">Official Notifications</span>
            </a>
            <a href="https://voters.eci.gov.in" target="_blank" rel="noopener noreferrer" className="p-4 rounded-xl border border-[#E7DFD2] hover:border-[#EA661B] transition flex flex-col items-center gap-2 text-center">
              <UserCheck size={24} className="text-[#EA661B]" />
              <span className="font-semibold text-[#111111]">NVSP Portal</span>
              <span className="text-xs text-[#5f6368]">Voter Services</span>
            </a>
            <a href="https://eci.gov.in" target="_blank" rel="noopener noreferrer" className="p-4 rounded-xl border border-[#E7DFD2] hover:border-[#15803D] transition flex flex-col items-center gap-2 text-center">
              <Scale size={24} className="text-[#15803D]" />
              <span className="font-semibold text-[#111111]">ECI Press Notes</span>
              <span className="text-xs text-[#5f6368]">Official Schedules</span>
            </a>
            <a href="https://eci.gov.in" target="_blank" rel="noopener noreferrer" className="p-4 rounded-xl border border-[#E7DFD2] hover:border-[#8b5cf6] transition flex flex-col items-center gap-2 text-center">
              <FileText size={24} className="text-[#8b5cf6]" />
              <span className="font-semibold text-[#111111]">Statistical Reports</span>
              <span className="text-xs text-[#5f6368]">Historical Data</span>
            </a>
          </div>
        </section>
      </div>
    );
  }

  // Detail view for selected election
  const statusConfig = STATUS_CONFIG[selectedElection.status] ?? { icon: null, color: "text-slate-500", bg: "bg-slate-50", label: selectedElection.status ?? "Unknown" };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="news-container py-10 space-y-8"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setSelectedElection(null)}
          className="px-4 py-2 rounded-lg bg-white text-[#163C80] font-semibold border border-[#E7DFD2] hover:border-[#163C80] hover:bg-[#F0F4FF] flex items-center gap-2 shrink-0"
        >
          <ChevronLeft size={18} />
          Back to Elections
        </motion.button>
        <div className="flex-1">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#EA661B] mb-1">
            {selectedElection.type === "lok_sabha" ? <Flag size={12} /> : <Scale size={12} />}
            <span>{selectedElection.type === "lok_sabha" ? "Lok Sabha" : "Vidhan Sabha"}</span>
            {selectedElection.state && <><span>·</span><span className="text-[#5f6368] font-normal">{selectedElection.state}</span></>}
          </div>
          <h1 className="news-display">{selectedElection.name}</h1>
        </div>
        <span className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase shrink-0 ${statusConfig.bg} ${statusConfig.color} border ${statusConfig.bg.replace("bg-", "border-").replace("50", "200")} flex items-center gap-1`}>
          {statusConfig?.icon}
          {statusConfig.label}
        </span>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Election detail sections">
        {[
          { id: "overview", label: "Overview", icon: <Info size={16} /> },
          { id: "schedule", label: "Schedule", icon: <Calendar size={16} /> },
          { id: "parties", label: "Key Parties", icon: <Users size={16} /> },
          { id: "faq", label: "FAQs", icon: <HelpCircle size={16} /> },
        ].map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`panel-${tab.id}`}
            id={`tab-${tab.id}`}
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold border transition ${activeTab === tab.id ? "bg-[#163C80] text-white border-[#163C80]" : "bg-white text-[#5f6368] border-[#E7DFD2] hover:border-[#163C80] hover:text-[#111111]"}`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      <div className="space-y-6" role="tabpanel">
        {activeTab === "overview" && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-6">
              <div className="news-card p-6">
                <h3 className="font-bold text-lg text-[#111111] mb-4">Election Description</h3>
                <p className="text-[#5f6368] leading-relaxed">{selectedElection.description}</p>
              </div>

              <div className="news-card p-6">
                <h3 className="font-bold text-lg text-[#111111] mb-4">Key Statistics</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <StatItem label="Total Seats" value={selectedElection.totalSeats?.toString() || "—"} color="#163C80" icon={<Flag size={20} />} />
                  <StatItem label="Majority Mark" value={selectedElection.majorityMark?.toString() || "—"} color="#EA661B" icon={<Target size={20} />} />
                  <StatItem label="Electorate" value={selectedElection.electorateCount ? (selectedElection.electorateCount / 1e7).toFixed(1) + " Cr" : "—"} color="#15803D" icon={<Users size={20} />} />
                  <StatItem label="Year" value={selectedElection.year.toString()} color="#64748B" icon={<Calendar size={20} />} />
                </div>
              </div>

              {selectedElection.keyContestants && selectedElection.keyContestants.length > 0 && (
                <div className="news-card p-6">
                  <h3 className="font-bold text-lg text-[#111111] mb-4">Key Contestants (Top Parties)</h3>
                  <div className="space-y-3">
                    {selectedElection.keyContestants.map((party, i) => (
                      <div key={i} className="flex items-center gap-4 p-3 bg-[#FAF7F1] rounded-lg">
                        <span className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-sm" style={{ backgroundColor: getPartyColor(party.alliance) }}>
                          {party.alliance.charAt(0)}
                        </span>
                        <div className="flex-1">
                          <p className="font-semibold text-[#111111]">{party.party}</p>
                          <p className="text-sm text-[#5f6368]">{party.alliance} Alliance</p>
                        </div>
                        <span className="text-xs text-[#5f6368]">Leader: {party.leader}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-6">
              <div className="news-card p-6">
                <h3 className="font-bold text-lg text-[#111111] mb-4">Quick Actions</h3>
                <div className="space-y-3">
                  <a href={`/elections/${selectedElection.slug}`} className="block p-4 rounded-xl border border-[#E7DFD2] hover:border-[#163C80] transition flex items-center gap-3">
                    <BarChart2 size={20} className="text-[#163C80]" />
                    <span className="font-semibold text-[#111111]">View Results & Analytics</span>
                  </a>
                  <a href="https://eci.gov.in" target="_blank" rel="noopener noreferrer" className="block p-4 rounded-xl border border-[#E7DFD2] hover:border-[#EA661B] transition flex items-center gap-3">
                    <Shield size={20} className="text-[#EA661B]" />
                    <span className="font-semibold text-[#111111]">ECI Official Notifications</span>
                  </a>
                  <a href="https://voters.eci.gov.in" target="_blank" rel="noopener noreferrer" className="block p-4 rounded-xl border border-[#E7DFD2] hover:border-[#15803D] transition flex items-center gap-3">
                    <UserCheck size={20} className="text-[#15803D]" />
                    <span className="font-semibold text-[#111111]">Voter Services (NVSP)</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "schedule" && (
          <div className="space-y-6">
            <div className="news-card p-6">
              <h3 className="font-bold text-lg text-[#111111] mb-4">Election Phases & Key Dates</h3>
              {selectedElection.schedule.length > 0 ? (
                <div className="space-y-4">
                  {selectedElection.schedule.map((phase, i) => (
                    <motion.div
                      key={phase.phaseName}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="p-4 bg-[#FAF7F1] rounded-xl border border-[#E7DFD2]"
                    >
                      <div className="flex items-center gap-3 mb-3">
                        <span className="w-8 h-8 rounded-full bg-[#163C80] text-white flex items-center justify-center font-bold text-sm">{i + 1}</span>
                        <h4 className="font-bold text-[#111111]">{phase.phaseName}</h4>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
                        {phase.notificationDate && <DateItem label="Notification" value={formatDate(phase.notificationDate)} icon={<FileText size={14} />} />}
                        {phase.nominationStart && <DateItem label="Nomination Opens" value={formatDate(phase.nominationStart)} icon={<FileText size={14} />} />}
                        {phase.nominationEnd && <DateItem label="Nomination Closes" value={formatDate(phase.nominationEnd)} icon={<XCircle size={14} />} />}
                        {phase.scrutinyDate && <DateItem label="Scrutiny" value={formatDate(phase.scrutinyDate)} icon={<Search size={14} />} />}
                        {phase.withdrawalDate && <DateItem label="Withdrawal" value={formatDate(phase.withdrawalDate)} icon={<Archive size={14} />} />}
                        {phase.pollingDate && <DateItem label="Polling Day" value={formatDate(phase.pollingDate)} icon={<Vote size={14} />} />}
                        {phase.countingDate && <DateItem label="Counting" value={formatDate(phase.countingDate)} icon={<Clock size={14} />} />}
                        {phase.resultDate && <DateItem label="Result" value={formatDate(phase.resultDate)} icon={<CheckCircle2 size={14} />} />}
                      </div>
                    </motion.div>
                  ))}
                </div>
              ) : (
                <p className="text-[#5f6368]">Schedule not yet available. Check ECI notifications for updates.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === "parties" && (
          <div className="news-card p-6">
            <h3 className="font-bold text-lg text-[#111111] mb-4">Participating Parties & Alliances</h3>
            {selectedElection.keyContestants && selectedElection.keyContestants.length > 0 ? (
              <div className="space-y-3">
                {selectedElection.keyContestants.map((party, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="p-4 bg-[#FAF7F1] rounded-xl border border-[#E7DFD2]"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold" style={{ backgroundColor: getPartyColor(party.alliance) }}>
                        {party.alliance.charAt(0)}
                      </div>
                      <div className="flex-1">
                        <p className="font-semibold text-[#111111]">{party.party}</p>
                        <p className="text-sm text-[#5f6368]">{party.alliance} Alliance</p>
                      </div>
                      <div className="text-right">
                        <span className={`px-2 py-1 rounded-full text-xs font-bold uppercase ${getAllianceColors(party.alliance).bg} ${getAllianceColors(party.alliance).color}`}>
                          {party.alliance}
                        </span>
                        <p className="text-xs text-[#5f6368] mt-1">Leader: {party.leader}</p>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            ) : (
              <p className="text-[#5f6368]">Party contestant information not yet available for this election.</p>
            )}
          </div>
        )}

        {activeTab === "faq" && (
          <div className="space-y-4">
            <div className="news-card p-6">
              <h3 className="font-bold text-lg text-[#111111] mb-4">Frequently Asked Questions</h3>
              <div className="space-y-3">
                {FAQS.map((faq, i) => (
                  <motion.details
                    key={i}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03 }}
                    className="group bg-[#FAF7F1] rounded-xl border border-[#E7DFD2]"
                  >
                    <summary className="p-4 font-semibold text-[#111111] cursor-pointer flex items-center justify-between list-none">
                      {faq.q}
                      <ChevronDown size={18} className="text-[#5f6368] group-open:rotate-180 transition-transform" />
                    </summary>
                    <div className="px-4 pb-4 text-[#5f6368] leading-relaxed">{faq.a}</div>
                  </motion.details>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function StatItem({ label, value, color, icon }: { label: string; value: string; color: string; icon: React.ReactNode }) {
  return (
    <div className="p-4 bg-[#FAF7F1] rounded-xl border border-[#E7DFD2]">
      <div className="flex items-center gap-2 mb-1">
        <span style={{ color }}>{icon}</span>
        <span className="text-xs text-[#5f6368] uppercase tracking-wider">{label}</span>
      </div>
      <p className="font-mono text-xl font-bold" style={{ color }}>{value}</p>
    </div>
  );
}

function DateItem({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[#5f6368]">{icon}</span>
      <div>
        <p className="text-xs text-[#5f6368] uppercase tracking-wider">{label}</p>
        <p className="font-semibold text-[#111111]">{value}</p>
      </div>
    </div>
  );
}

function Archive({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8" />
      <path d="M12 17v4" />
    </svg>
  );
}

function Target({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function BarChart2({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10" />
      <line x1="12" y1="20" x2="12" y2="4" />
      <line x1="6" y1="20" x2="6" y2="14" />
    </svg>
  );
}

function UserCheck({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <polyline points="17 11 19 13 23 9" />
    </svg>
  );
}

function ChevronDown({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function Loader2({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
      <path d="M12 2a10 10 0 0 1 10 10" strokeOpacity="1" />
    </svg>
  );
}

function Scale({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      <path d="M22 2 10 14.2" />
      <path d="M14 10.2 2 22" />
      <path d="M16 14.2 22 2" />
    </svg>
  );
}

function getPartyColor(alliance: string): string {
  switch (alliance) {
    case "NDA": return "#ea580c";
    case "INDIA": return "#0284c7";
    default: return "#64748b";
  }
}

function getAllianceColors(alliance: string) {
  switch (alliance) {
    case "NDA": return { bg: "bg-orange-100", color: "text-orange-700" };
    case "INDIA": return { bg: "bg-blue-100", color: "text-blue-700" };
    default: return { bg: "bg-slate-100", color: "text-slate-700" };
  }
}

const FAQS = [
  {
    q: "Where can I find the official election schedule?",
    a: "Official election schedules are published by the Election Commission of India via press notes on eci.gov.in. This page aggregates that information for convenience, but always refer to ECI notifications for authoritative dates.",
  },
  {
    q: "How are election dates decided?",
    a: "The Election Commission of India announces election schedules considering factors like weather, academic calendars, festivals, security requirements, and logistical feasibility. Dates are published through official press conferences and on the ECI website.",
  },
  {
    q: "What is the Model Code of Conduct?",
    a: "The Model Code of Conduct (MCC) is a set of guidelines issued by ECI for political parties and candidates during elections. It comes into effect immediately after the election schedule is announced and remains until results are declared.",
  },
  {
    q: "Can election dates change after announcement?",
    a: "Yes, ECI can reschedule or postpone elections due to unforeseen circumstances (natural disasters, law and order issues, etc.). Any changes are officially notified through ECI press notes and published on eci.gov.in.",
  },
  {
    q: "How many phases are typical for Lok Sabha elections?",
    a: "Lok Sabha elections are typically held in 6-7 phases over 4-6 weeks to manage the massive logistics across India's 543 constituencies. State assembly elections may be single-phase or multi-phase depending on the state size and security needs.",
  },
];

export default ElectionInformationPublic;