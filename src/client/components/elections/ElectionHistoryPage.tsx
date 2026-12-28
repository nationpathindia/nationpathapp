import React, { useEffect, useState, useMemo } from "react";
import { motion } from "motion/react";
import { ArrowLeft, Calendar, Vote, TrendingUp, BarChart2, BookOpen, ExternalLink, RefreshCw, AlertCircle, ChevronDown, ChevronUp } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { DynamicAdSlot } from "../AdSlotRenderer";
import type { ElectionRecord, ElectionParty } from "../../shared/types";
import { HISTORICAL_LOK_SABHA_SOURCES, getHistoricalPartyColor, getPartyAllianceAtYear } from "@/src/shared/historicalElectionData";

interface HistoricalElection {
  cycle: number;
  year: number;
  name: string;
  totalSeats: number;
  partyTallies: Array<{
    partyCode: string;
    partyName: string;
    alliance: string;
    colorHex: string;
    won: number;
    voteSharePct: number;
  }>;
  sourceUrl: string;
  sourceDescription: string;
  verificationStatus: "verified" | "partial" | "pending";
  notes: string;
  turnoutPct?: number;
}

export function ElectionHistoryPage() {
  const { } = useApp();
  const [historicalElections, setHistoricalElections] = useState<HistoricalElection[]>([]);
  const [partiesCatalog, setPartiesCatalog] = useState<ElectionParty[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedCycle, setExpandedCycle] = useState<number | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [electionsRes, partiesRes] = await Promise.all([
        fetch("/api/elections"),
        fetch("/api/parties"),
      ]);
      if (electionsRes.ok) {
        const json = await electionsRes.json();
        const historical: HistoricalElection[] = [];
        for (const el of json.elections || []) {
          if (el.electionType === "lok_sabha" && el.year <= 2009) {
            const source = HISTORICAL_LOK_SABHA_SOURCES.find(s => s.year === el.year);
            historical.push({
              cycle: source?.cycle || 0,
              year: el.year,
              name: el.name,
              totalSeats: el.totalSeats,
              partyTallies: el.partyTallies || [],
              sourceUrl: source?.sourceUrl || "",
              sourceDescription: source?.sourceDescription || "ECI Statistical Report",
              verificationStatus: source?.verificationStatus || "pending",
              notes: source?.notes || "",
              turnoutPct: el.turnoutPct,
            });
          }
        }
        historical.sort((a, b) => b.year - a.year);
        setHistoricalElections(historical);
      }
      if (partiesRes.ok) {
        const json = await partiesRes.json();
        setPartiesCatalog(json.parties || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load historical data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const toggleExpand = (cycle: number) => {
    setExpandedCycle(expandedCycle === cycle ? null : cycle);
  };

  const allCyclesComplete = useMemo(() => {
    return historicalElections.length >= 15;
  }, [historicalElections.length]);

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

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="news-container py-16 text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-slate-900 mb-4">Unable to Load Historical Elections</h1>
            <p className="text-slate-500 mb-6">{error}</p>
            <button
              onClick={fetchData}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#163C80] text-white rounded-lg font-medium hover:bg-[#133066] transition"
            >
              <RefreshCw className="w-5 h-5" />
              Retry
            </button>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="news-container py-8">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <a href="/elections" className="inline-flex items-center gap-2 text-slate-500 hover:text-slate-700 mb-4">
                <ArrowLeft className="w-5 h-5" />
                <span>All Elections</span>
              </a>
              <h1 className="news-display">Historical Lok Sabha Elections</h1>
              <p className="text-slate-500 mt-1">
                {historicalElections.length} verified cycles (1951–2009) with ECI-sourced party tallies
              </p>
            </div>
            <DynamicAdSlot code="EH01" section="election" pagePath="/elections/history" className="hidden sm:flex justify-center" />
          </motion.div>
        </div>
      </header>

      <main className="news-container py-10 space-y-8">
        <DynamicAdSlot code="EH02" section="election" pagePath="/elections/history" className="hidden md:flex justify-center" />

        {!allCyclesComplete && (
          <div className="news-card p-6 border-amber-200 bg-amber-50">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-amber-800">Historical Coverage Notice</p>
                <p className="text-sm text-amber-700 mt-1">
                  Constituency-level results and candidate rosters are unavailable for pre-2014 cycles.
                  Party tallies are sourced from ECI Statistical Reports. Data for 1951–2009 reflects
                  verified seat counts only. Detailed results require ECI archival access.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-4">
          {historicalElections.map((el) => {
            const isExpanded = expandedCycle === el.cycle;
            const totals = { NDA: 0, INDIA: 0, UPA: 0, NF: 0, Left: 0, Others: 0 };
            for (const p of el.partyTallies) {
              const alliance = getPartyAllianceAtYear(p.partyCode, el.year);
              if (totals[alliance as keyof typeof totals] !== undefined) {
                totals[alliance as keyof typeof totals] += p.won;
              } else {
                totals.Others += p.won;
              }
            }
            const allianceTotals = totals;

            const totalWon = el.partyTallies.reduce((sum, p) => sum + p.won, 0);

            return (
              <motion.div
                key={el.cycle}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="news-card overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleExpand(el.cycle)}
                  className="w-full p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-left"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-gradient-to-br from-[#163C80] to-[#EA661B] text-white font-bold text-lg shrink-0">
                      {el.cycle}{el.cycle === 1 ? "st" : el.cycle === 2 ? "nd" : el.cycle === 3 ? "rd" : "th"}
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">{el.name}</h3>
                      <div className="flex flex-wrap items-center gap-4 mt-1 text-sm text-slate-500">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-4 h-4" />
                          {el.year}
                        </span>
                        <span className="flex items-center gap-1">
                          <Vote className="w-4 h-4" />
                          {el.totalSeats} seats
                        </span>
                        {el.turnoutPct && (
                          <span className="flex items-center gap-1">
                            <TrendingUp className="w-4 h-4" />
                            {el.turnoutPct}% turnout
                          </span>
                        )}
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 text-emerald-700">
                          {el.verificationStatus === "verified" && "✓ Verified"}
                          {el.verificationStatus === "partial" && "⚠ Partial"}
                          {el.verificationStatus === "pending" && "⏳ Pending"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="hidden lg:flex items-center gap-6 text-sm">
                      <span className="flex items-center gap-1 font-semibold text-[#EA661B]">
                        <BarChart2 className="w-4 h-4" />
                        NDA: {allianceTotals.NDA}
                      </span>
                      <span className="flex items-center gap-1 font-semibold text-[#19AAED]">
                        <BarChart2 className="w-4 h-4" />
                        INDIA: {allianceTotals.INDIA}
                      </span>
                      <span className="flex items-center gap-1 font-semibold text-[#64748B]">
                        <BarChart2 className="w-4 h-4" />
                        Others: {allianceTotals.Others + allianceTotals.UPA + allianceTotals.NF + allianceTotals.Left}
                      </span>
                    </div>
                    <motion.div
                      animate={{ rotate: isExpanded ? 180 : 0 }}
                      transition={{ duration: 0.2 }}
                      className="text-slate-400"
                    >
                      <ChevronDown className="w-5 h-5" />
                    </motion.div>
                  </div>
                </button>

                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: isExpanded ? "auto" : 0, opacity: isExpanded ? 1 : 0 }}
                  transition={{ duration: 0.3, ease: "easeInOut" }}
                  className="overflow-hidden"
                >
                  <div className="border-t border-slate-200 p-6 bg-slate-50/50 space-y-6">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-700 mb-3">Party-Wise Seat Tallies</h4>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                              <th className="py-2 px-3">Party</th>
                              <th className="py-2 px-3">Alliance ({el.year})</th>
                              <th className="py-2 px-3 text-right">Won</th>
                              <th className="py-2 px-3 text-right">Vote %</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {el.partyTallies
                              .filter(p => p.won > 0 || p.voteSharePct > 0)
                              .sort((a, b) => b.won - a.won)
                              .map((p) => {
                                const alliance = getPartyAllianceAtYear(p.partyCode, el.year);
                                return (
                                  <tr key={p.partyCode} className="hover:bg-slate-100/50">
                                    <td className="py-2 px-3 font-medium flex items-center gap-2">
                                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: p.colorHex || getHistoricalPartyColor(p.partyCode) }} />
                                      <span>{p.partyName} ({p.partyCode})</span>
                                    </td>
                                    <td className="py-2 px-3 text-xs">
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                                        alliance === "NDA" ? "bg-orange-100 text-orange-700" :
                                        alliance === "INDIA" ? "bg-green-100 text-green-700" :
                                        alliance === "UPA" ? "bg-blue-100 text-blue-700" :
                                        alliance === "NF" ? "bg-purple-100 text-purple-700" :
                                        alliance === "Left" ? "bg-red-100 text-red-700" :
                                        "bg-slate-100 text-slate-700"
                                      }`}>
                                        {alliance}
                                      </span>
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono tabular-nums">{p.won}</td>
                                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">{p.voteSharePct.toFixed(2)}%</td>
                                  </tr>
                                );
                              })}
                          </tbody>
                          <tfoot>
                            <tr className="bg-slate-100/50 font-semibold">
                              <td className="py-2 px-3">Total</td>
                              <td className="py-2 px-3"></td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums">{totalWon}</td>
                              <td className="py-2 px-3"></td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-slate-200">
                      <a
                        href={el.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm text-[#163C80] hover:text-[#EA661B] transition"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Source: {el.sourceDescription}</span>
                      </a>
                      <span className="text-sm text-slate-500">{el.notes}</span>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            );
          })}
        </div>

        {historicalElections.length === 0 && (
          <div className="news-card p-12 text-center">
            <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">No Historical Data Available</h3>
            <p className="text-slate-500">Historical Lok Sabha election data will appear here once loaded.</p>
          </div>
        )}

        <footer className="bg-slate-50 border-t border-slate-200 py-8">
          <div className="news-container text-center text-sm text-slate-500 space-y-2">
            <p>Data sourced from Election Commission of India Statistical Reports (1951–2009)</p>
            <p>Party alliance mappings reflect historical configurations at the time of each election</p>
            <p className="text-xs">Seat tallies are verified; constituency-level results unavailable for pre-2014 cycles</p>
          </div>
        </footer>
      </main>
    </div>
  );
}

export default ElectionHistoryPage;