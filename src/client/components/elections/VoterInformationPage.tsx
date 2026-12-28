import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import { ChevronDown, ChevronLeft, Vote } from "lucide-react";
import { VoterGuide } from "./VoterGuide";
import { PollingBoothLocator } from "./PollingBoothLocator";
import { VoterRegistrationChecker } from "./VoterRegistrationChecker";
import { ElectionInformationPublic } from "./ElectionInformationPublic";
import { useApp } from "../../context/AppContext";

type VoterTab = "guide" | "booth" | "registration" | "elections";

const TAB_CONFIG: Record<VoterTab, { label: string; icon: React.ReactNode; description: string }> = {
  guide: {
    label: "Voter Guide",
    icon: <Vote size={18} />,
    description: "Complete step-by-step guide to voting in India",
  },
  booth: {
    label: "Find Booth",
    icon: <MapPin size={18} />,
    description: "Locate your polling station and check accessibility",
  },
  registration: {
    label: "Check Status",
    icon: <UserCheck size={18} />,
    description: "Verify your voter registration and electoral roll details",
  },
  elections: {
    label: "Elections Info",
    icon: <BookOpen size={18} />,
    description: "Official schedules, contestants, and FAQs for all elections",
  },
};

function MapPin({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function UserCheck({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <polyline points="17 11 19 13 23 9" />
    </svg>
  );
}

function BookOpen({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

export function VoterInformationPage() {
  const { route } = useApp();
  const [activeTab, setActiveTab] = useState<VoterTab>("guide");

  useEffect(() => {
    const params = new URLSearchParams(route.split("?")[1] || "");
    const tab = params.get("tab");
    if (tab && ["guide", "booth", "registration", "elections"].includes(tab)) {
      setActiveTab(tab as VoterTab);
    }
  }, [route]);

  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <header className="relative bg-gradient-to-b from-[#FFF6EF] to-white py-16 sm:py-24 border-b border-[#E7DFD2]">
        <div className="news-container">
          <div className="max-w-4xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/80 backdrop-blur border border-[#EA661B]/30 text-[#EA661B] text-sm font-semibold">
              <Vote size={16} />
              <span>Citizen Participation Portal</span>
            </div>
            <h1 className="news-display">Your Voice, Your Vote, Your Democracy</h1>
            <p className="text-lg text-[#5f6368] max-w-2xl mx-auto leading-relaxed">
              Access verified election information, locate your polling booth, check voter registration status,
              and learn about the voting process — all sourced from the Election Commission of India.
            </p>

            {/* Quick Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8">
              <div className="p-4 rounded-xl bg-white/80 backdrop-blur border border-[#E7DFD2]">
                <p className="font-mono text-3xl font-bold text-[#163C80]">96.88 Cr</p>
                <p className="text-xs text-[#5f6368] uppercase tracking-wider">Registered Voters (2024)</p>
              </div>
              <div className="p-4 rounded-xl bg-white/80 backdrop-blur border border-[#E7DFD2]">
                <p className="font-mono text-3xl font-bold text-[#EA661B]">10.5 Lakh</p>
                <p className="text-xs text-[#5f6368] uppercase tracking-wider">Polling Stations</p>
              </div>
              <div className="p-4 rounded-xl bg-white/80 backdrop-blur border border-[#E7DFD2]">
                <p className="font-mono text-3xl font-bold text-[#15803D]">543</p>
                <p className="text-xs text-[#5f6368] uppercase tracking-wider">Lok Sabha Seats</p>
              </div>
              <div className="p-4 rounded-xl bg-white/80 backdrop-blur border border-[#E7DFD2]">
                <p className="font-mono text-3xl font-bold text-[#64748B]">4,120</p>
                <p className="text-xs text-[#5f6368] uppercase tracking-wider">MLA Seats (All States)</p>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="news-container -mt-6 mb-8" role="tablist" aria-label="Voter information sections">
          <div className="bg-white/95 backdrop-blur rounded-2xl border border-[#E7DFD2] shadow-xl p-2 max-w-5xl mx-auto">
            <div className="flex gap-1" role="tablist">
              {(Object.entries(TAB_CONFIG) as [VoterTab, typeof TAB_CONFIG[VoterTab]][]).map(([tab, config]) => (
                <button
                  key={tab}
                  role="tab"
                  aria-selected={activeTab === tab}
                  aria-controls={`panel-${tab}`}
                  id={`tab-${tab}`}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 px-4 py-3 rounded-xl text-sm font-semibold transition flex items-center justify-center gap-2 ${
                    activeTab === tab
                      ? "bg-[#163C80] text-white shadow-lg"
                      : "text-[#5f6368] hover:text-[#111111] hover:bg-[#FAF7F1]"
                  }`}
                >
                  {config.icon}
                  <span>{config.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Tab Panels */}
      <main className="news-container pb-16 -mt-6" role="tabpanel">
        <motion.div
          id={`panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-8"
        >
          {activeTab === "guide" && <VoterGuide />}
          {activeTab === "booth" && <PollingBoothLocator />}
          {activeTab === "registration" && <VoterRegistrationChecker />}
          {activeTab === "elections" && <ElectionInformationPublic />}
        </motion.div>

        {/* Footer CTA */}
        <section className="news-card p-8 text-center mt-12" style={{ background: "linear-gradient(135deg, #163C80 0%, #133066 100%)" }}>
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-4">Stay Informed, Participate Actively</h2>
          <p className="text-blue-100 mb-6 max-w-2xl mx-auto">
            Bookmark this page for the latest election schedules, voter guides, and official updates from the Election Commission of India.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <a
              href="https://voters.eci.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              className="px-6 py-3 rounded-lg bg-white text-[#163C80] font-semibold hover:bg-blue-50 transition"
            >
              Register on NVSP
            </a>
            <a
              href="https://eci.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              className="px-6 py-3 rounded-lg border-2 border-white text-white font-semibold hover:bg-white/10 transition"
            >
              Visit ECI Website
            </a>
            <a
              href="tel:1950"
              className="px-6 py-3 rounded-lg border-2 border-white text-white font-semibold hover:bg-white/10 transition flex items-center gap-2"
            >
              <Phone size={18} />
              Call 1950
            </a>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#FAF7F1] border-t border-[#E7DFD2] py-8">
        <div className="news-container text-center text-xs text-[#5f6368] space-y-2">
          <p>
            Data sourced from <a href="https://eci.gov.in" className="text-[#163C80] hover:underline" target="_blank" rel="noopener noreferrer">Election Commission of India</a>
            | Voter services via <a href="https://voters.eci.gov.in" className="text-[#163C80] hover:underline" target="_blank" rel="noopener noreferrer">NVSP Portal</a>
          </p>
          <p>
            For official notifications and legal references, visit <a href="https://eci.gov.in" className="text-[#163C80] hover:underline" target="_blank" rel="noopener noreferrer">eci.gov.in</a>
          </p>
          <p>This is a public information service. Not affiliated with any political party or candidate.</p>
        </div>
      </footer>
    </div>
  );
}

function Phone({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}