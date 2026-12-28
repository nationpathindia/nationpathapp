import React, { useState } from "react";
import { motion } from "motion/react";
import {
  Building2,
  Copy,
  CheckCircle2,
  Loader2,
  MapPin,
  MoreHorizontal,
  Navigation2,
  Search,
  Shield,
  Truck,
  Users,
} from "lucide-react";

interface PollingStation {
  id: string;
  psNumber: string;
  psName: string;
  buildingName: string;
  address: string;
  constituencyCode: string;
  constituencyName: string;
  state: string;
  district: string;
  latitude?: number;
  longitude?: number;
  isAccessible: boolean;
  hasRamp: boolean;
  hasVolunteer: boolean;
  queueEstimate?: "low" | "medium" | "high";
  lastUpdated: string;
  isManuallyLocked?: boolean;
}

interface ConstituencyInfo {
  code: string;
  name: string;
  state: string;
  pollingStations: PollingStation[];
}

const STATES = [
  "All States",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

export function PollingBoothLocator() {
  const [searchMode, setSearchMode] = useState<"epic" | "address" | "constituency">("epic");
  const [epicNumber, setEpicNumber] = useState("");
  const [address, setAddress] = useState("");
  const [selectedState, setSelectedState] = useState("All States");
  const [selectedConstituency, setSelectedConstituency] = useState("");
  const [results, setResults] = useState<PollingStation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"list" | "map">("list");

  const handleSearch = async () => {
    setLoading(true);
    setError(null);

    await new Promise((resolve) => setTimeout(resolve, 800));

    setResults([]);
    setLoading(false);

    setError("Polling station data requires ECI electoral roll access. This data is not available in election results feeds. Please use the official ECI links below to find your polling station.");
  };

  const handleClear = () => {
    setEpicNumber("");
    setAddress("");
    setSelectedState("All States");
    setSelectedConstituency("");
    setResults([]);
    setError(null);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const getQueueColor = (queue?: "low" | "medium" | "high") => {
    switch (queue) {
      case "low": return "bg-emerald-500";
      case "medium": return "bg-amber-500";
      case "high": return "bg-rose-500";
      default: return "bg-gray-400";
    }
  };

  const getQueueLabel = (queue?: "low" | "medium" | "high") => {
    switch (queue) {
      case "low": return "Low Wait";
      case "medium": return "Medium Wait";
      case "high": return "High Wait";
      default: return "Unknown";
    }
  };

  return (
    <div className="news-container py-10 space-y-8">
      {/* Header */}
      <header className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FFF6EF] border border-[#EA661B]/30 text-[#EA661B] text-sm font-semibold">
          <MapPin size={16} />
          <span>Polling Booth Locator</span>
        </div>
        <h1 className="news-display">Find Your Polling Station</h1>
        <p className="text-lg text-[#5f6368] max-w-3xl mx-auto">
          Locate your assigned polling booth, check accessibility features, and get directions. Polling station data is sourced from Election Commission of India electoral rolls.
        </p>
      </header>

      {/* Data Source Notice */}
      <div className="news-card p-4 border-amber-200 bg-amber-50">
        <div className="flex items-start gap-3 text-amber-800">
          <Shield size={20} className="shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Data Source Notice</p>
            <p className="text-sm mt-1">Polling station locations, accessibility details, and queue estimates require access to ECI's electoral roll database and polling station master data. This information is not included in standard election results feeds. For official polling station data, please use the Election Commission of India's official portals linked below.</p>
          </div>
        </div>
      </div>

      {/* Search Tabs */}
      <div className="news-card p-4" role="tablist" aria-label="Search methods">
        <div className="flex gap-2" role="tablist">
          {[
            { id: "epic", label: "EPIC Number", icon: <Shield size={16} />, desc: "Search by Voter ID card number" },
            { id: "address", label: "Address Search", icon: <MapPin size={16} />, desc: "Find booth by your address" },
            { id: "constituency", label: "By Constituency", icon: <Building2 size={16} />, desc: "Browse all booths in a seat" },
          ].map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={searchMode === tab.id}
              onClick={() => setSearchMode(tab.id as typeof searchMode)}
              className={`flex-1 p-4 rounded-xl border transition text-left ${
                searchMode === tab.id
                  ? "bg-[#163C80] text-white border-[#163C80]"
                  : "bg-white text-[#5f6368] border-[#E7DFD2] hover:border-[#163C80] hover:text-[#111111]"
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg shrink-0 ${searchMode === tab.id ? "bg-white/20" : "bg-[#FAF7F1]"}`}>
                  {tab.icon}
                </div>
                <div>
                  <p className="font-semibold">{tab.label}</p>
                  <p className="text-xs opacity-80">{tab.desc}</p>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Search Forms */}
      <div className="news-card p-6 space-y-6">
        {searchMode === "epic" && (
          <div className="space-y-4">
            <label htmlFor="epic-search" className="block text-sm font-semibold text-[#111111]">
              Enter Your EPIC (Voter ID) Number
            </label>
            <div className="flex gap-3">
              <input
                id="epic-search"
                type="text"
                value={epicNumber}
                onChange={(e) => setEpicNumber(e.target.value.toUpperCase())}
                placeholder="ABC1234567 (10 characters)"
                maxLength={10}
                className="flex-1 px-4 py-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] focus:outline-none focus:border-[#163C80] font-mono text-lg uppercase tracking-wider"
                aria-describedby="epic-help"
              />
              <button
                type="button"
                onClick={handleSearch}
                disabled={!epicNumber || loading}
                className="px-6 py-3 rounded-lg bg-[#163C80] text-white font-semibold hover:bg-[#133066] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <Search size={18} />
                <span>Find Booth</span>
              </button>
            </div>
            <p id="epic-help" className="text-xs text-[#5f6368]">
              Your EPIC number is printed on your Voter ID card. It's a 10-character alphanumeric code (e.g., XZY1234567).
            </p>
          </div>
        )}

        {searchMode === "address" && (
          <div className="space-y-4">
            <label htmlFor="address-search" className="block text-sm font-semibold text-[#111111]">
              Search by Address or Landmark
            </label>
            <div className="flex gap-3">
              <input
                id="address-search"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g., Vinay Marg, Chanakyapuri, Goregaon West, IIT Powai..."
                className="flex-1 px-4 py-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] focus:outline-none focus:border-[#163C80]"
                aria-describedby="address-help"
              />
              <button
                type="button"
                onClick={handleSearch}
                disabled={!address || loading}
                className="px-6 py-3 rounded-lg bg-[#163C80] text-white font-semibold hover:bg-[#133066] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <Search size={18} />
                <span>Search</span>
              </button>
            </div>
            <p id="address-help" className="text-xs text-[#5f6368]">
              Enter your area, colony, road name, or nearby landmark. Works best with locality names from electoral roll.
            </p>
          </div>
        )}

        {searchMode === "constituency" && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="state-filter" className="block text-sm font-semibold text-[#111111] mb-2">
                  Select State
                </label>
                <select
                  id="state-filter"
                  value={selectedState}
                  onChange={(e) => {
                    setSelectedState(e.target.value);
                    setSelectedConstituency("");
                  }}
                  className="w-full px-4 py-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] focus:outline-none focus:border-[#163C80]"
                >
                  {STATES.map((state) => (
                    <option key={state} value={state}>{state}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="constituency-filter" className="block text-sm font-semibold text-[#111111] mb-2">
                  Select Constituency (Optional)
                </label>
                <select
                  id="constituency-filter"
                  value={selectedConstituency}
                  onChange={(e) => setSelectedConstituency(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] focus:outline-none focus:border-[#163C80]"
                >
                  <option value="">All Constituencies in {selectedState}</option>
                </select>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleSearch}
                disabled={loading}
                className="px-6 py-3 rounded-lg bg-[#163C80] text-white font-semibold hover:bg-[#133066] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <Search size={18} />
                <span>Show All Booths</span>
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="px-6 py-3 rounded-lg border border-[#E7DFD2] bg-white text-[#5f6368] font-semibold hover:border-[#163C80] hover:text-[#111111]"
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Results */}
      {loading && (
        <div className="news-card p-12 text-center">
          <Loader2 size={32} className="mx-auto text-[#163C80] animate-spin" />
          <p className="mt-4 text-[#5f6368]">Searching polling stations...</p>
        </div>
      )}

      {error && !loading && (
        <div className="news-card p-6 border-amber-200 bg-amber-50">
          <div className="flex items-center gap-3 text-amber-800">
            <MapPin size={20} />
            <p>{error}</p>
          </div>
        </div>
      )}

      {results.length > 0 && !loading && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="font-semibold text-[#111111}">
              Found <span className="text-[#163C80]">{results.length}</span> polling station{results.length !== 1 ? "s" : ""}
            </p>
            <div className="flex gap-2" role="tablist" aria-label="View mode">
              {["list", "map"].map((mode) => (
                <button
                  key={mode}
                  role="tab"
                  aria-selected={activeTab === mode}
                  onClick={() => setActiveTab(mode)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold border transition ${
                    activeTab === mode
                      ? "bg-[#163C80] text-white border-[#163C80]"
                      : "bg-white text-[#5f6368] border-[#E7DFD2] hover:border-[#163C80]"
                  }`}
                >
                  {mode === "list" ? "List View" : "Map View"}
                </button>
              ))}
            </div>
          </div>

          {activeTab === "list" && (
            <div className="space-y-4" role="tabpanel">
              {results.map((station) => (
                <motion.div
                  key={station.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="news-card p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="px-3 py-1 rounded-lg bg-[#163C80]/10 text-[#163C80] text-xs font-bold font-mono">
                          PS {station.psNumber}
                        </span>
                        <span className="px-2 py-1 rounded text-xs font-medium bg-[#E7DFD2] text-[#5f6368]">
                          {station.constituencyName} ({station.constituencyCode})
                        </span>
                        <span className="px-2 py-1 rounded text-xs font-medium bg-[#FAF7F1] text-[#5f6368]">
                          {station.state}
                        </span>
                        {station.isManuallyLocked && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[#15803D]">
                            <CheckCircle2 size={10} /> Verified
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-bold text-[#111111] mt-2">{station.psName}</h3>
                      <p className="text-sm text-[#5f6368] mt-1">{station.buildingName}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {station.queueEstimate && (
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase flex items-center gap-1 ${getQueueColor(station.queueEstimate)} text-white`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-white/50" />
                          {getQueueLabel(station.queueEstimate)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-[#E7DFD2] pt-4 space-y-3">
                    <div className="flex items-center gap-3 text-sm text-[#5f6368]">
                      <MapPin size={16} className="shrink-0 text-[#EA661B]" />
                      <span className="flex-1 truncate">{station.address}</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(station.address)}
                        className="p-1.5 rounded-lg border border-[#E7DFD2] hover:border-[#163C80] hover:text-[#163C80] transition"
                        title="Copy address"
                      >
                        <Copy size={14} />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-4 text-sm text-[#5f6368]">
                      <span className="flex items-center gap-1.5">
                        <Building2 size={14} />
                        {station.district}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Users size={14} />
                        {station.isAccessible ? "Wheelchair Accessible" : "Limited Accessibility"}
                      </span>
                      <span className="flex items-center gap-1.5">
                        {station.hasRamp ? (
                          <span className="flex items-center gap-1.5 text-emerald-600">
                            <CheckCircle2 size={14} /> Ramp Available
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5 text-rose-600">
                            <Truck size={14} /> No Ramp
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-1.5">
                        {station.hasVolunteer ? (
                          <span className="flex items-center gap-1.5 text-emerald-600">
                            <CheckCircle2 size={14} /> Volunteer Assistance
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5 text-rose-600">
                            <Users size={14} /> No Volunteer
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-[#8b8f97] border-t border-[#E7DFD2] pt-3">
                      <span>Last updated: {new Date(station.lastUpdated).toLocaleDateString("en-IN")}</span>
                      <span>Source: ECI Electoral Roll</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-2 border-t border-[#E7DFD2]">
                    <button
                      type="button"
                      className="flex-1 sm:flex-none px-4 py-2.5 rounded-lg border border-[#E7DFD2] bg-white text-[#163C80] font-semibold hover:border-[#163C80] hover:bg-[#F0F4FF] transition flex items-center justify-center gap-2"
                    >
                      <Navigation2 size={16} />
                      Get Directions
                    </button>
                    <button
                      type="button"
                      className="flex-1 sm:flex-none px-4 py-2.5 rounded-lg border border-[#E7DFD2] bg-white text-[#5f6368] font-semibold hover:border-[#163C80] hover:text-[#111111] transition flex items-center justify-center gap-2"
                    >
                      <MoreHorizontal size={16} />
                      More Details
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}

          {activeTab === "map" && (
            <div className="news-card p-6" role="tabpanel">
              <div className="aspect-video rounded-xl bg-[#F3F1EA] border border-[#E7DFD2] flex items-center justify-center">
                <div className="text-center p-8">
                  <MapPin size={48} className="mx-auto text-[#EA661B]/50" />
                  <h3 className="text-lg font-semibold text-[#111111] mt-4">Interactive Map View</h3>
                  <p className="text-sm text-[#5f6368] mt-2 max-w-md mx-auto">
                    Map integration with Google Maps / Mapbox showing polling station locations, routing, and real-time queue estimates.
                    Requires API keys configuration.
                  </p>
                  <div className="mt-6 flex flex-wrap gap-2 justify-center">
                    {results.slice(0, 5).map((s) => (
                      <span key={s.id} className="px-2 py-1 rounded text-xs bg-white border border-[#E7DFD2]">
                        PS {s.psNumber}: {s.psName}
                      </span>
                    ))}
                    {results.length > 5 && (
                      <span className="px-2 py-1 rounded text-xs bg-[#FAF7F1] border border-[#E7DFD2] text-[#5f6368]">
                        +{results.length - 5} more
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {!loading && results.length === 0 && !error && (
        <div className="news-card p-12 text-center">
          <Search size={48} className="mx-auto text-[#E7DFD2]" />
          <h3 className="text-lg font-semibold text-[#111111] mt-4">No Results Yet</h3>
          <p className="text-sm text-[#5f6368] mt-2">Enter your EPIC number, address, or select a constituency to find polling stations.</p>
        </div>
      )}

      {/* Help Section */}
      <section className="news-card p-6 space-y-4">
        <h2 className="news-section-title">Official ECI Resources</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <a
            href="tel:1950"
            className="p-4 rounded-xl border border-[#E7DFD2] hover:border-[#EA661B] transition flex flex-col items-center gap-2 text-center"
          >
            <Phone size={24} className="text-[#EA661B]" />
            <span className="font-semibold text-[#111111]">Voter Helpline</span>
            <span className="text-xs text-[#5f6368]">1950 (Toll-Free)</span>
          </a>
          <a
            href="https://voterportal.eci.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="p-4 rounded-xl border border-[#E7DFD2] hover:border-[#163C80] transition flex flex-col items-center gap-2 text-center"
          >
            <MapPin size={24} className="text-[#163C80]" />
            <span className="font-semibold text-[#111111]">ECI Booth Locator</span>
            <span className="text-xs text-[#5f6368]">Official Portal</span>
          </a>
          <a
            href="https://play.google.com/store/apps/details?id=com.eci.voterhelpline"
            target="_blank"
            rel="noopener noreferrer"
            className="p-4 rounded-xl border border-[#E7DFD2] hover:border-[#15803D] transition flex flex-col items-center gap-2 text-center"
          >
            <Shield size={24} className="text-[#15803D]" />
            <span className="font-semibold text-[#111111]">Voter Helpline App</span>
            <span className="text-xs text-[#5f6368]">Android / iOS</span>
          </a>
        </div>
      </section>
    </div>
  );
}

function Phone({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}