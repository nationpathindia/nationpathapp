import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, MapPin, Users, Vote, Award, BarChart2, Flag, Building2, TrendingUp, History, MapPin as MapPinIcon } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { DynamicAdSlot } from "../AdSlotRenderer";
import { PartyProfile } from "./PartyProfile";
import type { ElectionRecord, ElectionResultRow, ElectionParty } from "../../shared/types";

function getPartyColor(partyCode: string): string {
  const colors: Record<string, string> = {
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
  return colors[partyCode] || "#64748B";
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

export function PartyProfilePage({ 
  electionSlug, 
  partyCode 
}: { 
  electionSlug: string; 
  partyCode: string;
}) {
  const [election, setElection] = useState<ElectionRecord | null>(null);
  const [allResults, setAllResults] = useState<ElectionResultRow[]>([]);
  const [allElections, setAllElections] = useState<ElectionRecord[]>([]);
  const [party, setParty] = useState<ElectionParty | null>(null);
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
        setAllElections(json.elections || []);

        // Resolve party: individual party by partyCode, or alliance by aggregating partyTallies.
        const allianceCodes = ["NDA", "INDIA", "Others"];
        if (allianceCodes.includes(partyCode)) {
          const allianceTallies = (targetElection.partyTallies || []).filter((p: ElectionParty) => p.alliance === partyCode);
          const won = allianceTallies.reduce((s: number, p: ElectionParty) => s + p.won, 0);
          const leading = allianceTallies.reduce((s: number, p: ElectionParty) => s + p.leading, 0);
          const allianceVoteShare = allianceTallies.length > 0
            ? allianceTallies.reduce((s: number, p: ElectionParty) => s + p.voteSharePct, 0) / allianceTallies.length
            : 0;
          setParty({
            code: partyCode,
            partyName: getAllianceName(partyCode),
            alliance: partyCode as "NDA" | "INDIA" | "Others",
            colorHex: getAllianceColor(partyCode),
            won,
            leading,
            voteSharePct: allianceVoteShare,
          });
        } else {
          const found = targetElection.partyTallies?.find((p: any) => p.partyCode === partyCode);
          setParty(found ? { code: found.partyCode, name: found.partyName, alliance: found.alliance, colorHex: found.colorHex } : null);
        }
      } else {
        setError("Election not found");
      }

      // Fetch all elections for historical comparison
      const allRes = await fetch("/api/elections");
      if (allRes.ok) {
        const allJson = await allRes.json();
        if (allJson.elections) {
          setAllElections(allJson.elections);
        }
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
  }, [electionSlug, partyCode]);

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

  if (error || !election || !party) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="news-container py-16 text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <h1 className="text-2xl font-bold text-slate-900 mb-4">Party Profile Unavailable</h1>
            <p className="text-slate-500 mb-6">{error || "The requested party profile could not be loaded."}</p>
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
              <h1 className="text-3xl font-bold text-slate-900">{party.partyName}</h1>
              <div className="flex items-center gap-4 mt-2 text-slate-500">
                <span className="px-3 py-1 rounded-full font-medium text-white" style={{ backgroundColor: getPartyColor(party.partyCode) }}>
                  {party.partyCode}
                </span>
                <span className="px-3 py-1 rounded-full text-sm font-medium text-white" style={{ backgroundColor: getAllianceColor(party.alliance) }}>
                  {getAllianceName(party.alliance)}
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </header>

      <main className="news-container py-8">
        <DynamicAdSlot section="election" />
        
        {showProfile && (
          <PartyProfile
            party={party}
            elections={allElections}
            allResults={allResults}
            onClose={() => setShowProfile(false)}
          />
        )}
      </main>
    </div>
  );
}