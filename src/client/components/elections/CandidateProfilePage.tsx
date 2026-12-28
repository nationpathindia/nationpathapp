import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, MapPin, Users, Vote, Award, FileText, History, Briefcase, Globe, Calendar, TrendingUp } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { DynamicAdSlot } from "../AdSlotRenderer";
import { CandidateProfile } from "./CandidateProfile";
import type { ElectionRecord, ElectionResultRow } from "../../shared/types";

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

function getAllianceColor(alliance: string): string {
  if (alliance === "NDA") return "#ea580c";
  if (alliance === "INDIA") return "#0284c7";
  return "#64748b";
}

function getAllianceName(alliance: string): string {
  if (alliance === "NDA") return "National Democratic Alliance";
  if (alliance === "INDIA") return "Indian National Developmental Inclusive Alliance";
  return "Other Parties & Independents";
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

export function CandidateProfilePage({ 
  electionSlug, 
  candidateName,
  partyCode,
  constituencyCode,
  constituencyName,
  state,
}: { 
  electionSlug: string; 
  candidateName: string;
  partyCode: string;
  constituencyCode: string;
  constituencyName: string;
  state: string;
}) {
  const [election, setElection] = useState<ElectionRecord | null>(null);
  const [allResults, setAllResults] = useState<ElectionResultRow[]>([]);
  const [extendedCandidate, setExtendedCandidate] = useState<any>(null);
  const [resolvedConstituencyName, setResolvedConstituencyName] = useState<string>(constituencyName);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showProfile, setShowProfile] = useState(false);

  const fetchData = async () => {
    try {
      const res = await fetch(`/api/elections?election=${encodeURIComponent(electionSlug)}`);
      if (!res.ok) throw new Error("Failed to fetch election");
      const json = await res.json();
      if (json.elections?.[0]) {
        const targetElection = json.elections[0];
        setElection(targetElection);
        setAllResults(targetElection.results || []);
        const found = (targetElection.results || []).find(
          (r: ElectionResultRow) => r.constituencyCode === constituencyCode
        );
        if (found) setResolvedConstituencyName(found.constituencyName);
      } else {
        setError("Election not found");
      }

      // Fetch extended candidate data (photos, education, assets, criminal cases, etc.)
      const extRes = await fetch(
        `/api/elections/candidate/extended?candidateName=${encodeURIComponent(candidateName)}&partyCode=${encodeURIComponent(partyCode)}&constituencyCode=${encodeURIComponent(constituencyCode)}`
      );
      if (extRes.ok) {
        const extJson = await extRes.json();
        setExtendedCandidate(extJson.extended || null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
      setShowProfile(true);
    }
  };

  useEffect(() => {
    fetchData();
  }, [electionSlug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="news-container py-16">
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-[#0284c7] border-t-transparent" />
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
            <h1 className="text-2xl font-bold text-slate-900 mb-4">Candidate Profile Unavailable</h1>
            <p className="text-slate-500 mb-6">{error || "The requested candidate profile could not be loaded."}</p>
            <a href={`/elections/${electionSlug}`} className="inline-flex items-center gap-2 px-6 py-3 bg-[#0284c7] text-white rounded-lg font-medium hover:bg-[#026aa7] transition">
              <ArrowLeft className="w-5 h-5" />
              Back to Election
            </a>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="news-container py-6">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <a href={`/elections/${electionSlug}`} className="inline-flex items-center gap-2 text-slate-500 hover:text-slate-700 mb-4">
                <ArrowLeft className="w-5 h-5" />
                <span>{election.name}</span>
              </a>
              <h1 className="text-3xl font-bold text-slate-900">{candidateName}</h1>
              <div className="flex items-center gap-4 mt-2 text-slate-500">
                <span className="px-3 py-1 rounded-full font-medium text-white" style={{ backgroundColor: getPartyColor(partyCode) }}>
                  {partyCode}
                </span>
                <span className="flex items-center gap-1">
                  <MapPin className="w-4 h-4" />
                  {resolvedConstituencyName}, {state}
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </header>

      <main className="news-container py-8">
        <DynamicAdSlot section="election" />
        
        {showProfile && (
          <CandidateProfile
            candidateName={candidateName}
            partyCode={partyCode}
            constituencyCode={constituencyCode}
            constituencyName={resolvedConstituencyName}
            state={state}
            election={election}
            allResults={allResults}
            extendedCandidate={extendedCandidate}
            onClose={() => setShowProfile(false)}
          />
        )}
      </main>
    </div>
  );
}