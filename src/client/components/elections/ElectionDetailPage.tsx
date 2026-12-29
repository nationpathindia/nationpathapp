import React, { useEffect, useState, useMemo } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  BarChart2,
  CalendarClock,
  CheckCircle2,
  MapPin,
  Users,
  Vote,
  Search,
  Bookmark,
  Map,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { applySeoMetadata } from "../../utils/seo";
import { Breadcrumbs } from "../Breadcrumbs";
import { DynamicAdSlot } from "../AdSlotRenderer";
import { ElectionMap } from "./ElectionMap";
import type { ElectionRecord, ElectionResultRow } from "../../shared/types";

const PAGE_SIZE = 25;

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
  OTH: "#64748B",
};

function getPartyColor(partyCode: string): string {
  return PARTY_COLORS[partyCode] || "#64748B";
}

function getStatusBadgeClass(status: string): string {
  if (status === "completed") return "bg-green-100 text-green-700";
  if (status === "live") return "bg-yellow-100 text-yellow-700";
  if (status === "upcoming") return "bg-blue-100 text-blue-700";
  return "bg-slate-100 text-slate-700";
}

function getConfidenceBadgeClass(confidence?: string): string {
  if (confidence === "official") return "bg-emerald-100 text-emerald-700";
  if (confidence === "projected") return "bg-amber-100 text-amber-700";
  return "bg-slate-100 text-slate-700";
}

function getAllianceBadgeClass(alliance: string): string {
  if (alliance === "NDA") return "bg-orange-100 text-orange-700";
  if (alliance === "INDIA") return "bg-green-100 text-green-700";
  return "bg-slate-100 text-slate-700";
}

function getReservedBadgeClass(category: string): string {
  if (category === "SC") return "bg-red-100 text-red-700";
  if (category === "ST") return "bg-green-100 text-green-700";
  return "bg-slate-100 text-slate-700";
}

function getResultStatusBadgeClass(status: string): string {
  if (status === "won") return "bg-green-100 text-green-700";
  if (status === "leading") return "bg-yellow-100 text-yellow-700";
  return "bg-red-100 text-red-700";
}

function getScheduleStatusBadgeClass(status: string): string {
  if (status === "completed") return "bg-green-100 text-green-700";
  if (status === "in_progress") return "bg-yellow-100 text-yellow-700";
  if (status === "scheduled") return "bg-blue-100 text-blue-700";
  return "bg-slate-100 text-slate-700";
}

function formatNumber(n: number): string {
  return n.toLocaleString("en-IN");
}

function StatCard({ title, value, icon: Icon, color }: { title: string; value: string | number; icon: React.ComponentType<React.SVGProps<SVGSVGElement>>; color: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs text-slate-500 uppercase tracking-wide mb-1">{title}</div>
          <div className="font-bold text-2xl text-slate-900">{value}</div>
        </div>
        <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ backgroundColor: `${color}15` }}>
          <Icon className="w-6 h-6" style={{ color }} />
        </div>
      </div>
    </div>
  );
}

export function ElectionDetailPage({ electionSlug }: { electionSlug: string }) {
  const { pinnedConstituencies, togglePinConstituency } = useApp();
  const [election, setElection] = useState<ElectionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stateFilter, setStateFilter] = useState<string>("All");
  const [allianceFilter, setAllianceFilter] = useState<"All" | "NDA" | "INDIA" | "Others">("All");
  const [query, setQuery] = useState<string>("");
  const [page, setPage] = useState<number>(1);

  const fetchElection = async () => {
    try {
      const res = await fetch(`/api/elections?election=${encodeURIComponent(electionSlug)}`);
      if (!res.ok) throw new Error("Failed to fetch election");
      const json = await res.json();
      if (json.elections && json.elections.length > 0) {
        setElection(json.elections[0]);
      } else {
        setError("Election not found");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchElection();
  }, [electionSlug]);

  useEffect(() => {
    if (!election) return;
    const baseUrl = "https://nationpathindia.com";
    applySeoMetadata(
      {
        title: `${election.name} — Election Results & Constituency Tracker`,
        description: `Detailed results for ${election.name}: ${election.totalSeats} seats, ${election.constituencies?.length || 0} constituencies.`,
        canonicalPath: `/elections/${electionSlug}`,
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: baseUrl },
            { "@type": "ListItem", position: 2, name: "Elections", item: `${baseUrl}/elections` },
            { "@type": "ListItem", position: 3, name: election.name, item: `${baseUrl}/elections/${electionSlug}` },
          ],
        },
      },
      undefined,
      false
    );
  }, [election, electionSlug]);

  // Memoized values (must be before early returns to satisfy Rules of Hooks)
  const states = useMemo(() => {
    if (!election?.results) return ["All"];
    const stateSet = new Set<string>();
    election.results.forEach(r => stateSet.add(r.state));
    return ["All", ...Array.from(stateSet).sort()];
  }, [election?.results]);

  const filteredResults = useMemo(() => {
    if (!election?.results) return [];
    return election.results
      .filter(r => {
        if (stateFilter !== "All" && r.state !== stateFilter) return false;
        if (allianceFilter !== "All" && r.alliance !== allianceFilter) return false;
        if (query && !(
          r.constituencyName.toLowerCase().includes(query.toLowerCase()) ||
          r.constituencyCode.toLowerCase().includes(query.toLowerCase()) ||
          r.candidateName.toLowerCase().includes(query.toLowerCase()) ||
          r.partyCode.toLowerCase().includes(query.toLowerCase()) ||
          r.state.toLowerCase().includes(query.toLowerCase())
        )) return false;
        return true;
      })
      .sort((a, b) => a.constituencyName.localeCompare(b.constituencyName));
  }, [election?.results, stateFilter, allianceFilter, query]);

  const paginatedResults = useMemo(() => {
    if (!filteredResults.length) return [];
    const totalPages = Math.max(1, Math.ceil(filteredResults.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * PAGE_SIZE;
    return filteredResults.slice(startIdx, startIdx + PAGE_SIZE);
  }, [filteredResults, page]);

  const totalPages = useMemo(() => {
    if (!filteredResults.length) return 1;
    return Math.max(1, Math.ceil(filteredResults.length / PAGE_SIZE));
  }, [filteredResults.length]);

  const allianceTotals = useMemo(() => {
    if (!election?.partyTallies) return { NDA: 0, INDIA: 0, Others: 0 };
    const totals = { NDA: 0, INDIA: 0, Others: 0 };
    election.partyTallies.forEach(p => {
      totals[p.alliance as keyof typeof totals] += p.won;
    });
    return totals;
  }, [election?.partyTallies]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="news-container py-16">
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-[#163C80] border-t-transparent" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !election) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="news-container py-16 text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <h1 className="text-2xl font-bold text-slate-900 mb-4">Election Not Found</h1>
            <p className="text-slate-500 mb-6">{error || "The requested election could not be found."}</p>
            <a href="/elections" className="inline-flex items-center gap-2 px-6 py-3 bg-[#163C80] text-white rounded-lg font-medium hover:bg-[#133066] transition">
              <ArrowLeft className="w-5 h-5" />
              Back to Elections Hub
            </a>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Hero Section */}
      <header className="bg-white border-b border-slate-200">
        <div className="news-container py-8">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Elections", href: "/elections" }, { label: election.name }]} className="mb-4" />
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <a href="/elections" className="inline-flex items-center gap-2 text-slate-500 hover:text-slate-700 mb-4">
                <ArrowLeft className="w-5 h-5" />
                <span>All Elections</span>
              </a>
              <h1 className="text-3xl sm:text-4xl font-bold text-slate-900">{election.name}</h1>
              <div className="flex flex-wrap items-center gap-3 mt-3 text-sm">
                <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                  {election.electionType === "lok_sabha" ? "Lok Sabha" : "Vidhan Sabha"}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                  {election.year}
                </span>
                <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusBadgeClass(election.status)}`}>
                  {election.status.charAt(0).toUpperCase() + election.status.slice(1)}
                </span>
                <span className={`px-3 py-1 rounded-full text-xs font-medium ${getConfidenceBadgeClass(election.dataConfidence)}`}>
                  {election.dataConfidence || "Official"}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <DynamicAdSlot placement="EL01" className="hidden sm:block" />
            </div>
          </motion.div>
        </div>
      </header>

      {/* Key Stats */}
      <section className="bg-white border-b border-slate-200">
        <div className="news-container py-6">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <StatCard title="Total Seats" value={election.totalSeats} icon={Vote} color="#163C80" />
            <StatCard title="Majority Mark" value={election.majorityMark} icon={CheckCircle2} color="#EA661B" />
            <StatCard title="Turnout" value={`${election.turnoutPct}%`} icon={Users} color="#15803D" />
            <StatCard title="Constituencies" value={election.results.length} icon={MapPin} color="#8B6A25" />
          </motion.div>
        </div>
      </section>

      {/* Alliance Gauge */}
      <section className="bg-slate-50 border-b border-slate-200">
        <div className="news-container py-6">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-xl border border-slate-200 p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">Alliance Seat Share</h3>
            <div className="h-8 bg-slate-100 rounded-full overflow-hidden relative">
              <div
                className="absolute top-0 left-0 h-full bg-gradient-to-r from-[#EA661B] via-[#19AAED] to-[#64748B] rounded-full transition-all duration-1000"
                style={{
                  width: `${((allianceTotals.NDA / election.totalSeats) * 100)}%`,
                }}
              />
              <div
                className="absolute top-0 left-0 h-full bg-[#16A34A] rounded-full transition-all duration-1000"
                style={{
                  left: `${((allianceTotals.NDA / election.totalSeats) * 100)}%`,
                  width: `${((allianceTotals.INDIA / election.totalSeats) * 100)}%`,
                }}
              />
              <div
                className="absolute top-0 left-0 h-full bg-[#64748B] rounded-full transition-all duration-1000"
                style={{
                  left: `${(((allianceTotals.NDA + allianceTotals.INDIA) / election.totalSeats) * 100)}%`,
                  width: `${((allianceTotals.Others / election.totalSeats) * 100)}%`,
                }}
              />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <span className="font-mono text-lg font-bold text-white text-shadow">
                  {election.majorityMark} Majority Mark
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-6 mt-4 text-sm">
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded bg-[#EA661B]" />
                <span className="font-medium text-slate-700">NDA: <span className="font-bold text-[#EA661B]">{allianceTotals.NDA}</span></span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded bg-[#16A34A]" />
                <span className="font-medium text-slate-700">INDIA: <span className="font-bold text-[#16A34A]">{allianceTotals.INDIA}</span></span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded bg-[#64748B]" />
                <span className="font-medium text-slate-700">Others: <span className="font-bold text-[#64748B]">{allianceTotals.Others}</span></span>
              </div>
             </div>
           </motion.div>
         </div>
       </section>

       {/* India Map */}
       <section className="bg-slate-50 border-b border-slate-200">
         <div className="news-container py-6">
           <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
             <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
               <Map className="w-5 h-5 text-[#163C80]" />
               Constituency Map
             </h3>
              <ElectionMap
                election={election}
                constituencies={election.constituencies || []}
                results={election.results || []}
                onConstituencySelect={(c) => {
                  // Navigation handled by the modal in the map
                }}
                className="rounded-xl border border-slate-200 bg-white"
              />
           </motion.div>
         </div>
       </section>

       {/* Party Tallies */}
      <section className="bg-white border-b border-slate-200">
        <div className="news-container py-6">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
              <BarChart2 className="w-5 h-5 text-[#163C80]" />
              Party-wise Performance
            </h3>
            <DynamicAdSlot placement="EL02" className="mb-4" />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-200">
                    <th className="text-left p-3 font-medium">Party</th>
                    <th className="text-center p-3 font-medium">Alliance</th>
                    <th className="text-center p-3 font-medium">Won</th>
                    <th className="text-center p-3 font-medium">Leading</th>
                    <th className="text-center p-3 font-medium">Vote Share</th>
                  </tr>
                </thead>
                <tbody>
                  {election.partyTallies
                    .filter(p => p.won > 0 || p.leading > 0)
                    .sort((a, b) => b.won - a.won)
                    .map(p => (
                      <tr key={p.partyCode} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="p-3 flex items-center gap-3">
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: p.colorHex }} />
                          <span className="font-medium text-slate-900">{p.partyName} ({p.partyCode})</span>
                        </td>
                        <td className="p-3 text-center">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${getAllianceBadgeClass(p.alliance)}`}>
                            {p.alliance}
                          </span>
                        </td>
                        <td className="p-3 text-center font-bold text-slate-900">{p.won}</td>
                        <td className="p-3 text-center text-slate-500">{p.leading}</td>
                        <td className="p-3 text-center font-mono text-[#163C80]">{p.voteSharePct}%</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Constituency Results */}
      <section className="bg-slate-50">
        <div className="news-container py-8">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
              <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <MapPin className="w-6 h-6 text-[#EA661B]" />
                Constituency Results ({filteredResults.length} of {election.results.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                <select
                  value={stateFilter}
                  onChange={e => { setStateFilter(e.target.value); setPage(1); }}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-[#163C80]"
                >
                  <option value="All">All States</option>
                  {states.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <select
                  value={allianceFilter}
                  onChange={e => { setAllianceFilter(e.target.value as "All" | "NDA" | "INDIA" | "Others"); setPage(1); }}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-[#163C80]"
                >
                  <option value="All">All Alliances</option>
                  <option value="NDA">NDA</option>
                  <option value="INDIA">INDIA</option>
                  <option value="Others">Others</option>
                </select>
                <input
                  type="text"
                  placeholder="Search constituency, candidate, party..."
                  value={query}
                  onChange={e => { setQuery(e.target.value); setPage(1); }}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-[#163C80] min-w-[200px]"
                />
              </div>
            </div>

            <DynamicAdSlot placement="EL03" className="mb-4" />

            {paginatedResults.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
                <Search className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                <p className="text-slate-500">No constituencies match your filters</p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto bg-white rounded-xl border border-slate-200">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-500 border-b border-slate-200 bg-slate-50">
                        <th className="text-left p-3 font-medium">Constituency</th>
                        <th className="text-left p-3 font-medium">State</th>
                        <th className="text-center p-3 font-medium">Reserved</th>
                        <th className="text-left p-3 font-medium">Winner</th>
                        <th className="text-center p-3 font-medium">Party</th>
                        <th className="text-center p-3 font-medium">Alliance</th>
                        <th className="text-right p-3 font-medium">Votes</th>
                        <th className="text-right p-3 font-medium">Margin</th>
                        <th className="text-center p-3 font-medium">Status</th>
                        <th className="text-center p-3 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedResults.map((r, i) => (
                        <tr key={r.id || r.constituencyCode} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="p-3 font-medium text-slate-900">{r.constituencyName}</td>
                          <td className="p-3 text-slate-600">{r.state}</td>
                          <td className="p-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${getReservedBadgeClass(r.reservedCategory)}`}>
                              {r.reservedCategory}
                            </span>
                          </td>
                          <td className="p-3 text-slate-900">{r.candidateName}</td>
                          <td className="p-3 text-center">
                            <span className="font-medium" style={{ color: getPartyColor(r.partyCode) }}>
                              {r.partyCode}
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${getAllianceBadgeClass(r.alliance)}`}>
                              {r.alliance}
                            </span>
                          </td>
                          <td className="p-3 text-right font-mono text-slate-700">{formatNumber(r.votes)}</td>
                          <td className="p-3 text-right font-mono text-amber-600">+{formatNumber(r.margin)}</td>
                          <td className="p-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${getResultStatusBadgeClass(r.resultStatus)}`}>
                              {r.resultStatus}
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                const isPinned = pinnedConstituencies.some(p => p.constituencyCode === r.constituencyCode && p.electionSlug === election.slug);
                                togglePinConstituency(election.slug, r.constituencyCode, !isPinned);
                              }}
                              className={`p-2 rounded-lg transition-colors ${
                                pinnedConstituencies.some(p => p.constituencyCode === r.constituencyCode && p.electionSlug === election.slug)
                                  ? "bg-amber-100 text-amber-600"
                                  : "text-slate-400 hover:text-amber-500 hover:bg-slate-100"
                              }`}
                              aria-label={pinnedConstituencies.some(p => p.constituencyCode === r.constituencyCode && p.electionSlug === election.slug) ? "Unpin" : "Pin"}
                            >
                              <Bookmark className="w-5 h-5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 mt-6">
                    <button
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-100"
                    >
                      Previous
                    </button>
                    <span className="px-4 py-2 text-sm font-medium text-slate-700">
                      Page {page} of {totalPages}
                    </span>
                    <button
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                      className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-100"
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </div>
      </section>

      {/* Schedules */}
      {election.schedules && election.schedules.length > 0 && (
        <section className="bg-white border-t border-slate-200">
          <div className="news-container py-8">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
                <CalendarClock className="w-6 h-6 text-[#163C80]" />
                Election Schedule
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-200">
                      <th className="text-left p-3 font-medium">Phase</th>
                      <th className="text-left p-3 font-medium">Notification</th>
                      <th className="text-left p-3 font-medium">Nominations</th>
                      <th className="text-left p-3 font-medium">Scrutiny</th>
                      <th className="text-left p-3 font-medium">Withdrawal</th>
                      <th className="text-left p-3 font-medium">Polling</th>
                      <th className="text-left p-3 font-medium">Counting</th>
                      <th className="text-left p-3 font-medium">Result</th>
                      <th className="text-center p-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {election.schedules
                      .sort((a, b) => a.phaseOrder - b.phaseOrder)
                      .map(s => (
                        <tr key={s.phaseName} className="border-b border-slate-100">
                          <td className="p-3 font-medium text-slate-900">{s.phaseName}</td>
                          <td className="p-3 text-slate-600">{s.notificationDate || "—"}</td>
                          <td className="p-3 text-slate-600">{s.nominationStartDate && s.nominationEndDate ? `${s.nominationStartDate} – ${s.nominationEndDate}` : "—"}</td>
                          <td className="p-3 text-slate-600">{s.scrutinyDate || "—"}</td>
                          <td className="p-3 text-slate-600">{s.withdrawalDate || "—"}</td>
                          <td className="p-3 font-medium text-amber-600">{s.pollingDate || "—"}</td>
                          <td className="p-3 text-slate-600">{s.countingDate || "—"}</td>
                          <td className="p-3 text-slate-600">{s.resultDate || "—"}</td>
                          <td className="p-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${getScheduleStatusBadgeClass(s.status)}`}>
                              {s.status.replace("_", " ")}
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          </div>
        </section>
      )}

      {/* Footer */}
      <footer className="bg-slate-50 border-t border-slate-200 py-8">
        <div className="news-container text-center text-sm text-slate-500">
          <p>Data sourced from Election Commission of India</p>
          <p className="mt-1">Last synced: {new Date(election.lastSyncedAt).toLocaleDateString("en-IN")}</p>
        </div>
      </footer>
    </div>
  );
}

export default ElectionDetailPage;