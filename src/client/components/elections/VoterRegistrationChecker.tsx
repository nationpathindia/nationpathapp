import React, { useState } from "react";
import { motion } from "motion/react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  HelpCircle,
  Loader2,
  Mail,
  Phone,
  Search,
  Shield,
  UserCheck,
  UserPlus,
  XCircle,
} from "lucide-react";

interface VoterRegistrationStatus {
  found: boolean;
  epicNumber?: string;
  name?: string;
  fatherHusbandName?: string;
  age?: number;
  gender?: "M" | "F" | "O";
  address?: string;
  constituencyCode?: string;
  constituencyName?: string;
  state?: string;
  district?: string;
  pollingStationNumber?: string;
  pollingStationName?: string;
  pollingStationAddress?: string;
  partNumber?: string;
  serialNumber?: string;
  status?: "active" | "shifted" | "expired" | "deleted" | "duplicate";
  lastUpdated?: string;
  error?: string;
}

export function VoterRegistrationChecker() {
  const [epicNumber, setEpicNumber] = useState("");
  const [searchByName, setSearchByName] = useState(false);
  const [name, setName] = useState("");
  const [fatherName, setFatherName] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState<"M" | "F" | "O">("M");
  const [state, setState] = useState("");
  const [result, setResult] = useState<VoterRegistrationStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm6, setShowForm6] = useState(false);

  const handleSearch = async () => {
    setLoading(true);
    setError(null);
    setResult(null);

    await new Promise((resolve) => setTimeout(resolve, 1000));

    setLoading(false);
    setError("Voter registration data requires access to ECI's electoral roll database. This information is not available in election results feeds. Please use the official ECI links below to check your registration status.");
  };

  const handleClear = () => {
    setEpicNumber("");
    setName("");
    setFatherName("");
    setAge("");
    setGender("M");
    setState("");
    setResult(null);
    setError(null);
    setShowForm6(false);
  };

  const getStatusConfig = (status?: string) => {
    switch (status) {
      case "active":
        return { icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50", border: "border-emerald-200", label: "Active Voter" };
      case "shifted":
        return { icon: AlertCircle, color: "text-amber-600", bg: "bg-amber-50", border: "border-amber-200", label: "Shifted - Update Required" };
      case "expired":
        return { icon: Clock, color: "text-rose-600", bg: "bg-rose-50", border: "border-rose-200", label: "Expired - Re-register" };
      case "deleted":
        return { icon: XCircle, color: "text-rose-600", bg: "bg-rose-50", border: "border-rose-200", label: "Deleted from Roll" };
      case "duplicate":
        return { icon: AlertCircle, color: "text-amber-600", bg: "bg-amber-50", border: "border-amber-200", label: "Duplicate Entry" };
      default:
        return { icon: HelpCircle, color: "text-gray-500", bg: "bg-gray-50", border: "border-gray-200", label: "Unknown Status" };
    }
  };

  return (
    <div className="news-container py-10 space-y-8">
      {/* Header */}
      <header className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FFF6EF] border border-[#EA661B]/30 text-[#EA661B] text-sm font-semibold">
          <UserCheck size={16} />
          <span>Voter Registration Status</span>
        </div>
        <h1 className="news-display">Check Your Voter Registration</h1>
        <p className="text-lg text-[#5f6368] max-w-3xl mx-auto">
          Verify if your name is on the electoral roll, check your polling station details, and confirm your voter status.
          Search by EPIC number or personal details.
        </p>
      </header>

      {/* Data Source Notice */}
      <div className="news-card p-4 border-amber-200 bg-amber-50">
        <div className="flex items-start gap-3 text-amber-800">
          <Shield size={20} className="shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Data Source Notice</p>
            <p className="text-sm mt-1">Voter registration details (EPIC number, name, address, polling station, part/serial numbers) require access to ECI's electoral roll database. This information is not included in standard election results feeds. For official voter registration status, please use the Election Commission of India's official portals linked below.</p>
          </div>
        </div>
      </div>

      {/* Search Method Tabs */}
      <div className="news-card p-4" role="tablist" aria-label="Search methods">
        <div className="flex gap-2">
          {[
            { id: "epic", label: "By EPIC Number", icon: <Shield size={18} />, desc: "Fastest - use your Voter ID card number" },
            { id: "details", label: "By Personal Details", icon: <UserPlus size={18} />, desc: "Name, Father's name, Age, Gender, State" },
          ].map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={(!searchByName && tab.id === "epic") || (searchByName && tab.id === "details")}
              onClick={() => {
                setSearchByName(tab.id === "details");
                setResult(null);
                setError(null);
              }}
              className={`flex-1 p-4 rounded-xl border transition text-left ${
                (!searchByName && tab.id === "epic") || (searchByName && tab.id === "details")
                  ? "bg-[#163C80] text-white border-[#163C80]"
                  : "bg-white text-[#5f6368] border-[#E7DFD2] hover:border-[#163C80] hover:text-[#111111]"
              }`}
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg shrink-0 ${(!searchByName && tab.id === "epic") || (searchByName && tab.id === "details") ? "bg-white/20" : "bg-[#FAF7F1]"}`}>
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
        {!searchByName && (
          <div className="space-y-4">
            <label htmlFor="epic-check" className="block text-sm font-semibold text-[#111111]">
              Enter Your EPIC (Voter ID) Number
            </label>
            <div className="flex gap-3">
              <input
                id="epic-check"
                type="text"
                value={epicNumber}
                onChange={(e) => setEpicNumber(e.target.value.toUpperCase())}
                placeholder="ABC1234567 (10 characters)"
                maxLength={10}
                className="flex-1 px-4 py-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] focus:outline-none focus:border-[#163C80] font-mono text-lg uppercase tracking-wider"
              />
              <button
                type="button"
                onClick={handleSearch}
                disabled={!epicNumber || loading}
                className="px-6 py-3 rounded-lg bg-[#163C80] text-white font-semibold hover:bg-[#133066] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <Search size={18} />
                <span>Check Status</span>
              </button>
            </div>
            <p className="text-xs text-[#5f6368]">
              Your EPIC number is the 10-character alphanumeric code printed on your Voter ID card (e.g., ABC1234567).
            </p>
          </div>
        )}

        {searchByName && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="voter-name" className="block text-sm font-semibold text-[#111111] mb-2">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="voter-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="As on electoral roll"
                  className="w-full px-4 py-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] focus:outline-none focus:border-[#163C80]"
                  required
                />
              </div>
              <div>
                <label htmlFor="father-name" className="block text-sm font-semibold text-[#111111] mb-2">
                  Father's / Husband's Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="father-name"
                  type="text"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="As on electoral roll"
                  className="w-full px-4 py-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] focus:outline-none focus:border-[#163C80]"
                  required
                />
              </div>
              <div>
                <label htmlFor="voter-age" className="block text-sm font-semibold text-[#111111] mb-2">
                  Age <span className="text-rose-500">*</span>
                </label>
                <input
                  id="voter-age"
                  type="number"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="e.g., 28"
                  min="18"
                  max="120"
                  className="w-full px-4 py-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] focus:outline-none focus:border-[#163C80]"
                  required
                />
              </div>
              <div>
                <label htmlFor="voter-gender" className="block text-sm font-semibold text-[#111111] mb-2">
                  Gender <span className="text-rose-500">*</span>
                </label>
                <select
                  id="voter-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as "M" | "F" | "O")}
                  className="w-full px-4 py-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] focus:outline-none focus:border-[#163C80]"
                >
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                  <option value="O">Third Gender</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="voter-state" className="block text-sm font-semibold text-[#111111] mb-2">
                  State <span className="text-rose-500">*</span>
                </label>
                <select
                  id="voter-state"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full px-4 py-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] focus:outline-none focus:border-[#163C80]"
                >
                  <option value="">Select State</option>
                  <option value="Delhi">Delhi</option>
                  <option value="Maharashtra">Maharashtra</option>
                  <option value="Uttar Pradesh">Uttar Pradesh</option>
                  <option value="West Bengal">West Bengal</option>
                  <option value="Bihar">Bihar</option>
                  <option value="Tamil Nadu">Tamil Nadu</option>
                  <option value="Karnataka">Karnataka</option>
                  <option value="Gujarat">Gujarat</option>
                  <option value="Rajasthan">Rajasthan</option>
                  <option value="Madhya Pradesh">Madhya Pradesh</option>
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
                <span>Search Electoral Roll</span>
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

      {/* Loading */}
      {loading && (
        <div className="news-card p-12 text-center">
          <Loader2 size={32} className="mx-auto text-[#163C80] animate-spin" />
          <p className="mt-4 text-[#5f6368]">Searching electoral roll database...</p>
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="news-card p-6 border-amber-200 bg-amber-50"
        >
          <div className="flex items-start gap-3">
            <AlertCircle size={20} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-800">Unable to Access Electoral Roll</p>
              <p className="text-sm text-amber-700 mt-1">{error}</p>
              <div className="mt-3 flex gap-3">
                <button
                  onClick={() => setSearchByName(!searchByName)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 hover:bg-amber-200"
                >
                  Try {searchByName ? "EPIC Number" : "Name-Based"} Search
                </button>
                <a
                  href="https://voters.eci.gov.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-amber-300 bg-white text-amber-800 hover:bg-amber-50"
                >
                  Register on NVSP
                </a>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Results */}
      {result && !loading && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {/* Status Banner */}
          <div className="news-card p-5">
            const statusConfig = getStatusConfig(result.status);
            <div className="flex items-center gap-4">
              <div className={`p-3 rounded-xl ${statusConfig.bg} border ${statusConfig.border}`}>
                <statusConfig.icon size={24} className={statusConfig.color} />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-bold text-[#111111]">
                  {result.name} <span className="font-normal text-sm text-[#5f6368]">({result.fatherHusbandName})</span>
                </h2>
                <div className="flex flex-wrap gap-4 mt-2 text-sm">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${statusConfig.color} ${statusConfig.bg} ${statusConfig.border}`}>
                    {statusConfig.label}
                  </span>
                  <span className="text-[#5f6368]">EPIC: <span className="font-mono font-semibold text-[#111111]">{result.epicNumber}</span></span>
                  <span className="text-[#5f6368]">Age: <span className="font-semibold text-[#111111]">{result.age}</span></span>
                  <span className="text-[#5f6368]">Gender: <span className="font-semibold text-[#111111]">{result.gender === "M" ? "Male" : result.gender === "F" ? "Female" : "Third Gender"}</span></span>
                </div>
              </div>
              <div className="text-right text-xs text-[#8b8f97]">
                <p>Last updated: {result.lastUpdated ? new Date(result.lastUpdated).toLocaleDateString("en-IN") : "N/A"}</p>
                <p>Source: ECI Electoral Roll</p>
              </div>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="news-card p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#EA661B]">
                <UserCheck size={14} />
                <span>Voter Identity</span>
              </div>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">EPIC Number</dt>
                  <dd className="font-mono font-semibold text-[#111111]">{result.epicNumber}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">Name</dt>
                  <dd className="font-semibold text-[#111111] truncate">{result.name}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">Relative's Name</dt>
                  <dd className="font-semibold text-[#111111] truncate">{result.fatherHusbandName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">Age / Gender</dt>
                  <dd className="font-semibold text-[#111111]">{result.age} / {result.gender}</dd>
                </div>
              </dl>
            </div>

            <div className="news-card p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#163C80]">
                <FileText size={14} />
                <span>Electoral Details</span>
              </div>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">Constituency</dt>
                  <dd className="font-semibold text-[#111111]">{result.constituencyName} ({result.constituencyCode})</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">State / District</dt>
                  <dd className="font-semibold text-[#111111]">{result.state} / {result.district}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">Part Number</dt>
                  <dd className="font-mono font-semibold text-[#111111]">{result.partNumber}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">Serial Number</dt>
                  <dd className="font-mono font-semibold text-[#111111]">{result.serialNumber}</dd>
                </div>
              </dl>
            </div>

            <div className="news-card p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#15803D]">
                <MapPin size={14} />
                <span>Polling Station</span>
              </div>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">PS Number</dt>
                  <dd className="font-mono font-semibold text-[#111111]">{result.pollingStationNumber}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">PS Name</dt>
                  <dd className="font-semibold text-[#111111] truncate">{result.pollingStationName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">PS Address</dt>
                  <dd className="font-semibold text-[#111111] truncate">{result.pollingStationAddress}</dd>
                </div>
              </dl>
            </div>

            <div className="news-card p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#8b5cf6]">
                <Shield size={14} />
                <span>Status</span>
              </div>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">Registration Status</dt>
                  <dd className="font-semibold text-[#111111]">{getStatusConfig(result.status).label}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5f6368]">Last Updated</dt>
                  <dd className="font-semibold text-[#111111]">{result.lastUpdated ? new Date(result.lastUpdated).toLocaleDateString("en-IN") : "N/A"}</dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Actions */}
          <div className="news-card p-5 space-y-4">
            <h3 className="font-semibold text-[#111111]">Need to Update Your Details?</h3>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setShowForm6(true)}
                className="px-4 py-2.5 rounded-lg bg-[#163C80] text-white font-semibold hover:bg-[#133066] flex items-center gap-2"
              >
                <FileText size={18} />
                Apply for Correction (Form 8)
              </button>
              <button
                type="button"
                onClick={() => setShowForm6(true)}
                className="px-4 py-2.5 rounded-lg border border-[#E7DFD2] bg-white text-[#5f6368] font-semibold hover:border-[#163C80] hover:text-[#111111] flex items-center gap-2"
              >
                <UserPlus size={18} />
                Register as New Voter (Form 6)
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {!loading && !result && !error && (
        <div className="news-card p-12 text-center">
          <Search size={48} className="mx-auto text-[#E7DFD2]" />
          <h3 className="text-lg font-semibold text-[#111111] mt-4">Enter Details to Search</h3>
          <p className="text-sm text-[#5f6368] mt-2">Use your EPIC number or personal details to check your voter registration status.</p>
        </div>
      )}

      {/* Official Links */}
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
            href="https://voters.eci.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="p-4 rounded-xl border border-[#E7DFD2] hover:border-[#163C80] transition flex flex-col items-center gap-2 text-center"
          >
            <UserCheck size={24} className="text-[#163C80]" />
            <span className="font-semibold text-[#111111]">NVSP Portal</span>
            <span className="text-xs text-[#5f6368]">Register / Check Status</span>
          </a>
          <a
            href="https://electoralsearch.in"
            target="_blank"
            rel="noopener noreferrer"
            className="p-4 rounded-xl border border-[#E7DFD2] hover:border-[#15803D] transition flex flex-col items-center gap-2 text-center"
          >
            <Search size={24} className="text-[#15803D]" />
            <span className="font-semibold text-[#111111]">Electoral Search</span>
            <span className="text-xs text-[#5f6368]">Search by EPIC / Name</span>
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

function MapPin({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}