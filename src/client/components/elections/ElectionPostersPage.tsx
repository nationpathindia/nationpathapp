import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, Image, RefreshCw, AlertCircle, ChevronLeft, ChevronRight, Download, ExternalLink, Search, Filter, X } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { DynamicAdSlot } from "../AdSlotRenderer";
import { ElectionPosterGallery } from "./ElectionPosterGallery";
import type { ElectionRecord, ElectionParty, PosterDesign } from "../../shared/types";

export function ElectionPostersPage() {
  const { } = useApp();
  const [elections, setElections] = useState<ElectionRecord[]>([]);
  const [partiesCatalog, setPartiesCatalog] = useState<ElectionParty[]>([]);
  const [posters, setPosters] = useState<PosterDesign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedElectionSlug, setSelectedElectionSlug] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const fetchData = async () => {
    try {
      setLoading(true);
      const [electionsRes, partiesRes, postersRes] = await Promise.all([
        fetch("/api/elections?summary=1"),
        fetch("/api/parties"),
        fetch("/api/posters"),
      ]);
      if (electionsRes.ok) {
        const json = await electionsRes.json();
        setElections(json.elections || []);
      }
      if (partiesRes.ok) {
        const json = await partiesRes.json();
        setPartiesCatalog(json.parties || []);
      }
      if (postersRes.ok) {
        const json = await postersRes.json();
        setPosters(json.posters || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load poster gallery");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredPosters = posters.filter((poster) => {
    if (selectedElectionSlug !== "all" && poster.electionId !== selectedElectionSlug) return false;
    if (categoryFilter !== "all" && poster.category !== categoryFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      if (!poster.title.toLowerCase().includes(q) &&
          !poster.description?.toLowerCase().includes(q) &&
          !poster.electionId?.toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  const categories = ["all", ...Array.from(new Set(posters.map(p => p.category).filter(Boolean)))];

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
            <h1 className="text-2xl font-bold text-slate-900 mb-4">Unable to Load Poster Gallery</h1>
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

  const selectedElection = elections.find(e => e.slug === selectedElectionSlug);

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
              <h1 className="news-display">Election Poster Gallery</h1>
              <p className="text-slate-500 mt-1">Campaign artwork, announcements, schedules, and voter awareness materials</p>
            </div>
            <DynamicAdSlot code="EP01" section="election" pagePath="/elections/posters" className="hidden sm:flex justify-center" />
          </motion.div>
        </div>
      </header>

      <main className="news-container py-10 space-y-8">
        <DynamicAdSlot code="EP02" section="election" pagePath="/elections/posters" className="hidden md:flex justify-center" />

        {/* Filters */}
        <div className="news-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search posters by title, description, or election..."
                className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#163C80]"
              />
            </div>
            <select
              value={selectedElectionSlug}
              onChange={(e) => setSelectedElectionSlug(e.target.value)}
              className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm min-w-[200px]"
            >
              <option value="all">All Elections</option>
              {elections.map((el) => (
                <option key={el.slug} value={el.slug}>
                  {el.electionType === "lok_sabha" ? `LS ${el.year}` : `${el.state} ${el.year}`}
                </option>
              ))}
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm min-w-[180px]"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === "all" ? "All Categories" : cat.charAt(0).toUpperCase() + cat.slice(1)}
                </option>
              ))}
            </select>
            {(searchQuery || selectedElectionSlug !== "all" || categoryFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedElectionSlug("all");
                  setCategoryFilter("all");
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-600 hover:border-[#163C80] hover:text-[#163C80] transition"
              >
                <X className="w-4 h-4" />
                Clear
              </button>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Showing {filteredPosters.length} of {posters.length} posters
            {selectedElectionSlug !== "all" && selectedElection && ` · ${selectedElection.name}`}
          </p>
        </div>

        {/* Poster Gallery */}
        <ElectionPosterGallery
          election={selectedElectionSlug !== "all" ? selectedElection : undefined}
          posters={filteredPosters}
          partiesCatalog={partiesCatalog}
        />

        {filteredPosters.length === 0 && (
          <div className="news-card p-12 text-center">
            <Image className="w-12 h-12 text-slate-300 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">No Posters Found</h3>
            <p className="text-slate-500">
              {searchQuery || selectedElectionSlug !== "all" || categoryFilter !== "all"
                ? "Try adjusting your filters or search query."
                : "No campaign posters available yet. Posters will appear as elections are configured."}
            </p>
          </div>
        )}

        <footer className="bg-slate-50 border-t border-slate-200 py-8">
          <div className="news-container text-center text-sm text-slate-500 space-y-1">
            <p>Poster gallery includes official ECI campaign materials, party announcements, and voter awareness artwork</p>
            <p>Upload new posters via Admin CMS → ElectionMaster → Posters tab</p>
          </div>
        </footer>
      </main>
    </div>
  );
}

export default ElectionPostersPage;