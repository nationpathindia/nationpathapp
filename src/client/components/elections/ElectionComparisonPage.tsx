import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, BarChart2, RefreshCw, AlertCircle } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { DynamicAdSlot } from "../AdSlotRenderer";
import { ElectionComparisonEngine } from "./ElectionComparisonEngine";
import type { ElectionRecord, ElectionResultRow, ElectionParty } from "../../shared/types";

export function ElectionComparisonPage() {
  const { } = useApp();
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [partiesCatalog, setPartiesCatalog] = useState<ElectionParty[]>([]);
  const [allResults, setAllResults] = useState<ElectionResultRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [electionsRes, partiesRes] = await Promise.all([
        fetch("/api/elections"),
        fetch("/api/parties"),
      ]);
      if (electionsRes.ok) {
        const json = await electionsRes.json();
        setElections(json.elections || []);
      }
      if (partiesRes.ok) {
        const json = await partiesRes.json();
        setPartiesCatalog(json.parties || []);
      }
      if (electionsRes.ok) {
        const json = await electionsRes.json();
        const allRes: ElectionResultRow[] = [];
        for (const el of json.elections || []) {
          if (el.results && el.results.length > 0) {
            allRes.push(...el.results.map((r: ElectionResultRow) => ({ ...r, electionSlug: el.slug })));
          }
        }
        setAllResults(allRes);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load comparison data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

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
            <h1 className="text-2xl font-bold text-slate-900 mb-4">Unable to Load Comparison</h1>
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
              <h1 className="news-display">Election Comparison Engine</h1>
              <p className="text-slate-500 mt-1">Compare seat tallies, vote shares, and alliance performance across cycles</p>
            </div>
            <DynamicAdSlot code="EC01" section="election" pagePath="/elections/compare" className="hidden sm:flex justify-center" />
          </motion.div>
        </div>
      </header>

      <main className="news-container py-10 space-y-8">
        <DynamicAdSlot code="EC02" section="election" pagePath="/elections/compare" className="hidden md:flex justify-center" />

        <ElectionComparisonEngine
          elections={elections}
          partiesCatalog={partiesCatalog}
          allResults={allResults}
        />

        <footer className="bg-slate-50 border-t border-slate-200 py-8">
          <div className="news-container text-center text-sm text-slate-500">
            <p>Data sourced from Election Commission of India statistical reports</p>
            <p className="mt-1">Historical comparisons use verified party tallies; constituency-level results available for recent cycles only</p>
          </div>
        </footer>
      </main>
    </div>
  );
}

export default ElectionComparisonPage;