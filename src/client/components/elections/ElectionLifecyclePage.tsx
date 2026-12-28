import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, Calendar, Clock, RefreshCw, AlertCircle } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { DynamicAdSlot } from "../AdSlotRenderer";
import { ElectionLifecycleTracker } from "./ElectionLifecycleTracker";
import type { ElectionRecord, ElectionParty } from "../../shared/types";

export function ElectionLifecyclePage() {
  const { } = useApp();
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [partiesCatalog, setPartiesCatalog] = useState<ElectionParty[]>([]);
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load lifecycle data");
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
            <h1 className="text-2xl font-bold text-slate-900 mb-4">Unable to Load Lifecycle Tracker</h1>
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
              <h1 className="news-display">Election Lifecycle Tracker</h1>
              <p className="text-slate-500 mt-1">Track notification, nomination, polling, counting, and result phases across cycles</p>
            </div>
            <DynamicAdSlot code="ELC01" section="election" pagePath="/elections/lifecycle" className="hidden sm:flex justify-center" />
          </motion.div>
        </div>
      </header>

      <main className="news-container py-10 space-y-8">
        <DynamicAdSlot code="ELC02" section="election" pagePath="/elections/lifecycle" className="hidden md:flex justify-center" />

        <ElectionLifecycleTracker
          elections={elections}
          partiesCatalog={partiesCatalog}
        />

        <footer className="bg-slate-50 border-t border-slate-200 py-8">
          <div className="news-container text-center text-sm text-slate-500">
            <p>Data sourced from Election Commission of India notifications and schedules</p>
            <p className="mt-1">Phase dates reflect official ECI announcements; postponed/rescheduled phases marked accordingly</p>
          </div>
        </footer>
      </main>
    </div>
  );
}

export default ElectionLifecyclePage;