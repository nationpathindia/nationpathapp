import React, { useEffect, useRef, useState, useMemo } from "react";
import { motion } from "motion/react";
import {
  MapPin,
  Search,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Download,
  Info,
  Map,
  Layers,
  Target,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import type { ElectionRecord, ElectionResultRow } from "../../shared/types";

interface IndiaMapProps {
  election: ElectionRecord | null;
  constituencies: Array<{
    constituencyName: string;
    constituencyCode: string;
    state: string;
    reservedCategory: "GEN" | "SC" | "ST";
    electorateCount?: number;
    turnoutPct?: number;
  }>;
  results: ElectionResultRow[];
  onConstituencySelect: (constituency: {
    code: string;
    name: string;
    state: string;
    result: ElectionResultRow | null;
    allResults: ElectionResultRow[];
  }) => void;
  onClose?: () => void;
  className?: string;
}

interface GeoJSONState {
  type: "Feature";
  properties: {
    name: string;
    code: string;
  };
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][];
  };
}

interface GeoJSONData {
  type: "FeatureCollection";
  features: GeoJSONState[];
}

const STATE_COLORS: Record<string, string> = {
  "Andhra Pradesh": "#1e3a8a",
  "Arunachal Pradesh": "#065f46",
  "Assam": "#92400e",
  "Bihar": "#7f1d1d",
  "Chhattisgarh": "#166534",
  "Goa": "#1e40af",
  "Gujarat": "#b45309",
  "Haryana": "#0f766e",
  "Himachal Pradesh": "#3730a3",
  "Jharkhand": "#1f2937",
  "Karnataka": "#7c2d12",
  "Kerala": "#0e7490",
  "Madhya Pradesh": "#991b1b",
  "Maharashtra": "#163c80",
  "Manipur": "#0f172a",
  "Meghalaya": "#115e59",
  "Mizoram": "#422006",
  "Nagaland": "#365314",
  "Odisha": "#78350f",
  "Punjab": "#9d174d",
  "Rajasthan": "#b45309",
  "Sikkim": "#14532d",
  "Tamil Nadu": "#991b1b",
  "Telangana": "#1e3a8a",
  "Tripura": "#7f1d1d",
  "Uttar Pradesh": "#78350f",
  "Uttarakhand": "#3730a3",
  "West Bengal": "#92400e",
  "Delhi NCR": "#1e40af",
  "Jammu & Kashmir": "#0f172a",
  "Ladakh": "#1f2937",
  "Chandigarh": "#1e40af",
  "Puducherry": "#1e3a8a",
  "Andaman & Nicobar Islands": "#0e7490",
  "Dadra & Nagar Haveli and Daman & Diu": "#166534",
  "Lakshadweep": "#0e7490",
};

const RESERVED_COLORS: Record<"GEN" | "SC" | "ST", string> = {
  GEN: "#3b82f6",
  SC: "#ef4444",
  ST: "#f59e0b",
};

const ALLIANCE_COLORS: Record<string, string> = {
  NDA: "#ea580c",
  INDIA: "#0284c7",
  Others: "#64748b",
};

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
  return colors[partyCode] || "#64748b";
}

function latLonToSvg(lat: number, lon: number, width: number, height: number): [number, number] {
  const minLat = 6.5, maxLat = 37.5;
  const minLon = 68.0, maxLon = 97.5;
  const x = ((lon - minLon) / (maxLon - minLon)) * width;
  const y = ((maxLat - lat) / (maxLat - minLat)) * height;
  return [x, y];
}

function polygonToPath(coordinates: number[][]): string {
  return coordinates
    .map((ring, i) => {
      const points = ring.map(([lon, lat]) => {
        const [x, y] = latLonToSvg(lat, lon, 900, 1000);
        return `${x},${y}`;
      });
      return (i === 0 ? "M" : "m") + points.join(" L") + " Z";
    })
    .join(" ");
}

function multiPolygonToPath(coordinates: number[][][]): string {
  return coordinates
    .map(polygon => polygonToPath(polygon))
    .join(" ");
}

function geometryToPath(geometry: GeoJSONState["geometry"]): string {
  if (geometry.type === "Polygon") {
    return polygonToPath(geometry.coordinates);
  } else if (geometry.type === "MultiPolygon") {
    return multiPolygonToPath(geometry.coordinates);
  }
  return "";
}

function calculateCentroid(coordinates: number[][]): [number, number] {
  let sumX = 0, sumY = 0, count = 0;
  for (const ring of coordinates) {
    for (const [lon, lat] of ring) {
      const [x, y] = latLonToSvg(lat, lon, 900, 1000);
      sumX += x;
      sumY += y;
      count++;
    }
  }
  return count > 0 ? [sumX / count, sumY / count] : [450, 500];
}

export function IndiaMap({
  election,
  constituencies,
  results,
  onConstituencySelect,
  onClose,
  className = "",
}: IndiaMapProps) {
  const [geoData, setGeoData] = useState<GeoJSONData | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"states" | "constituencies" | "results" | "alliances">("states");
  const [hoveredState, setHoveredState] = useState<GeoJSONState | null>(null);
  const [selectedConstituency, setSelectedConstituency] = useState<{
    code: string;
    name: string;
    state: string;
    result: ElectionResultRow | null;
    allResults: ElectionResultRow[];
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [animationKey, setAnimationKey] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const fetchGeoJSON = async () => {
      try {
        const response = await fetch("/india-states.geojson");
        if (!response.ok) {
          throw new Error(`Failed to fetch GeoJSON: ${response.status}`);
        }
        const data = await response.json();
        setGeoData(data);
      } catch (err) {
        setGeoError(err instanceof Error ? err.message : "Failed to load geographic data");
      }
    };
    fetchGeoJSON();
  }, []);

  const constituenciesByState = useMemo(() => {
    const grouped: Record<string, typeof constituencies> = {};
    for (const c of constituencies) {
      if (!grouped[c.state]) grouped[c.state] = [];
      grouped[c.state].push(c);
    }
    return grouped;
  }, [constituencies]);

  const resultsByConstituency = useMemo(() => {
    const map: Record<string, ElectionResultRow[]> = {};
    for (const r of results) {
      if (!map[r.constituencyCode]) map[r.constituencyCode] = [];
      map[r.constituencyCode].push(r);
    }
    return map;
  }, [results]);

  const filteredConstituencies = useMemo(() => {
    if (!searchQuery.trim()) return constituencies;
    const q = searchQuery.toLowerCase();
    return constituencies.filter(c =>
      c.constituencyName.toLowerCase().includes(q) ||
      c.constituencyCode.toLowerCase().includes(q) ||
      c.state.toLowerCase().includes(q)
    );
  }, [constituencies, searchQuery]);

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    setZoom(prev => Math.max(0.5, Math.min(5, prev - e.deltaY * 0.001)));
  };

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    const startX = e.clientX - pan.x;
    const startY = e.clientY - pan.y;
    const moveHandler = (e: MouseEvent) => {
      setPan({ x: e.clientX - startX, y: e.clientY - startY });
    };
    const upHandler = () => {
      window.removeEventListener("mousemove", moveHandler);
      window.removeEventListener("mouseup", upHandler);
    };
    window.addEventListener("mousemove", moveHandler);
    window.addEventListener("mouseup", upHandler);
  };

  const handleConstituencyClick = (c: typeof constituencies[0]) => {
    const constituencyResults = resultsByConstituency[c.constituencyCode] || [];
    const winner = constituencyResults.find(r => r.resultStatus === "won") || constituencyResults[0] || null;
    const data = {
      code: c.constituencyCode,
      name: c.constituencyName,
      state: c.state,
      result: winner,
      allResults: constituencyResults,
    };
    setSelectedConstituency(data);
    onConstituencySelect(data);
  };

  const getStateResults = (stateName: string) => {
    const stateConstituencies = constituenciesByState[stateName] || [];
    const stateResults = stateConstituencies.flatMap(c => resultsByConstituency[c.constituencyCode] || []);
    const partyWins: Record<string, number> = {};
    for (const r of stateResults) {
      if (r.resultStatus === "won") {
        partyWins[r.partyCode] = (partyWins[r.partyCode] || 0) + 1;
      }
    }
    return partyWins;
  };

  const getStateAllianceWins = (stateName: string) => {
    const stateConstituencies = constituenciesByState[stateName] || [];
    const stateResults = stateConstituencies.flatMap(c => resultsByConstituency[c.constituencyCode] || []);
    const allianceWins: Record<string, number> = { NDA: 0, INDIA: 0, Others: 0 };
    for (const r of stateResults) {
      if (r.resultStatus === "won") {
        allianceWins[r.alliance] = (allianceWins[r.alliance] || 0) + 1;
      }
    }
    return allianceWins;
  };

  const renderStatePaths = () => {
    if (!geoData) return null;

    return geoData.features.map(state => {
      const isHovered = hoveredState?.properties.name === state.properties.name;
      const stateResults = getStateResults(state.properties.name);
      const stateAllianceWins = getStateAllianceWins(state.properties.name);

      let fillColor = STATE_COLORS[state.properties.name] || "#374151";
      let strokeColor = "#1f2937";
      let strokeWidth = 1.5;

      if (isHovered) {
        strokeColor = "#fbbf24";
        strokeWidth = 2.5;
      }

      if (viewMode === "results" && Object.keys(stateResults).length > 0) {
        const winningParty = Object.entries(stateResults).sort((a, b) => b[1] - a[1])[0][0];
        fillColor = getPartyColor(winningParty);
      } else if (viewMode === "alliances" && Object.values(stateAllianceWins).some(v => v > 0)) {
        const winningAlliance = Object.entries(stateAllianceWins).sort((a, b) => b[1] - a[1])[0][0];
        fillColor = ALLIANCE_COLORS[winningAlliance] || fillColor;
      }

      const path = geometryToPath(state.geometry);

      return (
        <path
          key={state.properties.name}
          d={path}
          fill={fillColor}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          onMouseEnter={() => setHoveredState(state)}
          onMouseLeave={() => setHoveredState(null)}
          onClick={() => setViewMode(prev => prev === "states" ? "constituencies" : "states")}
          style={{
            cursor: "pointer",
            transition: "all 0.2s ease",
            filter: isHovered ? "brightness(1.15)" : "none",
          }}
          data-state={state.properties.name}
        />
      );
    });
  };

  const renderConstituencyDots = () => {
    if (viewMode !== "constituencies" && viewMode !== "results" && viewMode !== "alliances") return null;

    return filteredConstituencies.map(c => {
      const stateFeature = geoData?.features.find(f => f.properties.name === c.state);
      let [x, y] = [450, 500];
      
      if (stateFeature) {
        const centroid = calculateCentroid(stateFeature.geometry.coordinates[0]);
        const hash = c.constituencyCode.split("").reduce((a, b) => a + b.charCodeAt(0), 0);
        const angle = (hash % 360) * Math.PI / 180;
        const radius = 80 + (hash % 20) * 5;
        x = centroid[0] + Math.cos(angle) * radius;
        y = centroid[1] - Math.sin(angle) * radius * 1.3;
      }

      const constituencyResults = resultsByConstituency[c.constituencyCode] || [];
      const winner = constituencyResults.find(r => r.resultStatus === "won");

      let fillColor = RESERVED_COLORS[c.reservedCategory];
      let size = 6;
      let strokeWidth = 1;

      if (viewMode === "results" && winner) {
        fillColor = getPartyColor(winner.partyCode);
        size = 8;
        strokeWidth = 2;
      } else if (viewMode === "alliances" && winner) {
        fillColor = ALLIANCE_COLORS[winner.alliance] || fillColor;
        size = 8;
        strokeWidth = 2;
      }

      const isSelected = selectedConstituency?.code === c.constituencyCode;
      if (isSelected) {
        size += 4;
        strokeWidth = 3;
      }

      return (
        <circle
          key={c.constituencyCode}
          cx={x}
          cy={y}
          r={size}
          fill={fillColor}
          stroke={isSelected ? "#fbbf24" : "#0f172a"}
          strokeWidth={strokeWidth}
          onClick={(e) => {
            e.stopPropagation();
            handleConstituencyClick(c);
          }}
          onMouseEnter={() => setHoveredState(null)}
          style={{
            cursor: "pointer",
            transition: "all 0.2s ease",
            filter: isSelected ? "brightness(1.2)" : "none",
          }}
        >
          <title>{c.constituencyName} ({c.constituencyCode})</title>
        </circle>
      );
    });
  };

  if (geoError) {
    return (
      <div className={`w-full h-full bg-slate-900 rounded-xl border border-slate-700 flex items-center justify-center ${className}`} role="alert">
        <div className="text-center p-6">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-slate-100 mb-2">Unable to load map data</h3>
          <p className="text-slate-400 text-sm mb-4">{geoError}</p>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-amber-500 text-slate-950 rounded-lg font-medium"
          >
            <RefreshCw className="w-4 h-4 inline mr-2" />
            Retry
          </motion.button>
        </div>
      </div>
    );
  }

  if (!geoData) {
    return (
      <div className={`w-full h-full bg-slate-900 rounded-xl border border-slate-700 flex items-center justify-center ${className}`}>
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-amber-500 border-t-transparent mx-auto mb-4" />
          <p className="text-slate-400">Loading India map...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full h-full ${className}`}>
      <div className="absolute top-4 left-4 right-4 flex flex-wrap gap-2 justify-between z-10 pointer-events-none">
        <div className="flex gap-1 bg-slate-900/90 backdrop-blur-sm rounded-lg p-1 border border-slate-700 pointer-events-auto">
          {(["states", "constituencies", "results", "alliances"] as const).map(mode => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                viewMode === mode
                  ? "bg-amber-500 text-slate-950 shadow-lg"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              }`}
            >
              {mode === "states" && <Map className="w-3 h-3 inline mr-1" />}
              {mode === "constituencies" && <Target className="w-3 h-3 inline mr-1" />}
              {mode === "results" && <Layers className="w-3 h-3 inline mr-1" />}
              {mode === "alliances" && <Users className="w-3 h-3 inline mr-1" />}
              {mode.charAt(0).toUpperCase() + mode.slice(1)}
            </button>
          ))}
        </div>

        <div className="flex gap-1 bg-slate-900/90 backdrop-blur-sm rounded-lg p-1 border border-slate-700 pointer-events-auto">
          <input
            type="text"
            placeholder="Search constituencies..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="px-3 py-1.5 text-sm bg-slate-800 border-none outline-none text-slate-100 placeholder-slate-500 rounded-l-lg w-48"
            aria-label="Search constituencies"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="px-3 py-1.5 text-sm text-slate-400 hover:text-slate-100 bg-slate-800 rounded-r-lg"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="absolute bottom-4 left-4 right-4 flex flex-wrap gap-2 justify-center pointer-events-none">
        <div className="flex gap-1 bg-slate-900/90 backdrop-blur-sm rounded-lg p-1 border border-slate-700 pointer-events-auto">
          <button
            onClick={() => setZoom(1)}
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800"
            aria-label="Reset zoom"
          >
            <Minimize2 className="w-5 h-5" />
          </button>
          <button
            onClick={() => setShowFullscreen(true)}
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800"
            aria-label="Fullscreen"
          >
            <Maximize2 className="w-5 h-5" />
          </button>
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox="0 0 900 1000"
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full cursor-grab active:cursor-grabbing"
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: "center center",
          transition: "transform 0.1s ease-out",
        }}
      >
        <rect width="900" height="1000" fill="#0f172a" />
        <g>{renderStatePaths()}</g>
        <g>{renderConstituencyDots()}</g>
      </svg>

      {hoveredState && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="fixed bottom-4 right-4 bg-slate-900/95 backdrop-blur-sm rounded-lg p-3 border border-slate-700 min-w-[200px] z-20 pointer-events-auto"
        >
          <div className="font-semibold text-slate-100">{hoveredState.properties.name}</div>
          <div className="text-xs text-slate-400 mt-1">
            {viewMode === "results" ? (
              <div>
                <span>Party Wins: </span>
                <span className="font-mono text-amber-400">
                  {Object.entries(getStateResults(hoveredState.properties.name))
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 3)
                    .map(([p, c]) => `${p}:${c}`)
                    .join(", ") || "No results"}
                </span>
              </div>
            ) : viewMode === "alliances" ? (
              <div>
                <span>Alliance Wins: </span>
                <span className="font-mono text-amber-400">
                  {Object.entries(getStateAllianceWins(hoveredState.properties.name))
                    .map(([a, c]) => `${a}:${c}`)
                    .join(", ") || "No results"}
                </span>
              </div>
            ) : (
              <div>
                Constituencies:{" "}
                <span className="font-mono text-amber-400">
                  {constituenciesByState[hoveredState.properties.name]?.length || 0}
                </span>
              </div>
            )}
          </div>
        </motion.div>
      )}

      {selectedConstituency && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: -20 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => setSelectedConstituency(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="constituency-detail-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md max-h-[80vh] bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-slate-700 bg-slate-800/50 sticky top-0 z-10">
              <div className="flex items-center gap-4 min-w-0 flex-1">
                <h2 id="constituency-detail-title" className="font-semibold text-slate-100 truncate">{selectedConstituency.name}</h2>
                <div className="flex items-center gap-2 text-sm text-slate-400">
                  <MapPin className="w-3.5 h-3.5" />
                  <span className="truncate">{selectedConstituency.state}</span>
                  <span className="px-2 py-0.5 bg-slate-700 rounded text-[10px] font-mono text-slate-300">{selectedConstituency.code}</span>
                </div>
              </div>
              <button
                onClick={() => setSelectedConstituency(null)}
                className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-colors"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {selectedConstituency.result && (
                <div className="bg-gradient-to-r from-slate-800 to-slate-900 rounded-xl p-5 border border-slate-700">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold text-2xl" style={{ backgroundColor: getPartyColor(selectedConstituency.result.partyCode) }}>
                      {selectedConstituency.result.partyCode.charAt(0)}
                    </div>
                    <div>
                      <div className="text-xs text-slate-400 uppercase tracking-wide">Winner</div>
                      <div className="font-semibold text-slate-100">{selectedConstituency.result.candidateName}</div>
                      <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                        <span className="px-2 py-0.5 rounded text-[10px] font-medium text-white" style={{ backgroundColor: getPartyColor(selectedConstituency.result.partyCode) }}>
                          {selectedConstituency.result.partyCode}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-medium text-white" style={{ backgroundColor: ALLIANCE_COLORS[selectedConstituency.result.alliance] }}>
                          {selectedConstituency.result.alliance}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="bg-slate-800/50 rounded-lg p-3">
                      <div className="font-mono text-xl text-amber-400">{selectedConstituency.result.votes.toLocaleString()}</div>
                      <div className="text-xs text-slate-400">Votes</div>
                    </div>
                    <div className="bg-slate-800/50 rounded-lg p-3">
                      <div className="font-mono text-xl text-green-400">{selectedConstituency.result.voteSharePct.toFixed(1)}%</div>
                      <div className="text-xs text-slate-400">Vote Share</div>
                    </div>
                    <div className="bg-slate-800/50 rounded-lg p-3">
                      <div className="font-mono text-xl text-blue-400">{selectedConstituency.result.margin.toLocaleString()}</div>
                      <div className="text-xs text-slate-400">Margin</div>
                    </div>
                  </div>
                </div>
              )}
              <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
                <h4 className="font-medium text-slate-300 mb-3">All Candidates</h4>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {selectedConstituency.allResults.map((r, i) => (
                    <div key={r.id} className="flex items-center justify-between p-2 bg-slate-700/30 rounded-lg hover:bg-slate-700/50">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-amber-400 w-6">{i + 1}</span>
                        <span className="text-sm text-slate-100 truncate max-w-[140px]">{r.candidateName}</span>
                        <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: getPartyColor(r.partyCode) + "33", color: getPartyColor(r.partyCode) }}>
                          {r.partyCode}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-right text-xs">
                        <span className="font-mono text-slate-300">{r.votes.toLocaleString()}</span>
                        <span className="font-mono text-amber-400">{r.voteSharePct.toFixed(1)}%</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${r.resultStatus === "won" ? "bg-green-500/20 text-green-400" : r.resultStatus === "leading" ? "bg-blue-500/20 text-blue-400" : "bg-red-500/20 text-red-400"}`}>
                          {r.resultStatus}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </div>
  );
}

import { Users, X } from "lucide-react";