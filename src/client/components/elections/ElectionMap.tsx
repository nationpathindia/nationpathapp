import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Users,
  X,
  BarChart3,
  Filter,
  Globe,
  HelpCircle,
} from "lucide-react";
import type { ElectionRecord, ElectionResultRow } from "../../shared/types";

interface MapConstituency {
  constituencyName: string;
  constituencyCode: string;
  state: string;
  reservedCategory: "GEN" | "SC" | "ST";
  electorateCount?: number;
  turnoutPct?: number;
}

interface MapProps {
  election: ElectionRecord | null;
  constituencies: MapConstituency[];
  results: ElectionResultRow[];
  onConstituencySelect: (c: {
    code: string;
    name: string;
    state: string;
    result: ElectionResultRow | null;
    allResults: ElectionResultRow[];
  }) => void;
  className?: string;
}

interface GeoJSONFeature {
  type: "Feature";
  properties: {
    pc_name: string;
    st_name: string;
    st_code: string;
    pc_no: number;
    pc_category: string;
    constituency_code: string;
    source: string;
    unique_id?: string;
    match_key?: string;
  };
  geometry: { type: string; coordinates: any };
}

interface GeoJSONData {
  type: "FeatureCollection";
  features: GeoJSONFeature[];
}

const ALLIANCE_COLORS: Record<string, string> = {
  NDA: "#ea580c",
  INDIA: "#0284c7",
  Others: "#64748b",
};

const VOTE_SHARE_BANDS = [
  { min: 0, max: 30, label: "Below 30%" },
  { min: 30, max: 50, label: "30–50%" },
  { min: 50, max: 70, label: "50–70%" },
  { min: 70, max: 100, label: "Above 70%" },
] as const;

function bandForVoteShare(vs: number): number {
  if (vs < 30) return 0;
  if (vs < 50) return 1;
  if (vs < 70) return 2;
  return 3;
}

function allianceFill(alliance: string, band: number): string {
  const base = ALLIANCE_COLORS[alliance] ?? "#64748b";
  const shades: Record<string, string[]> = {
    NDA: ["#fecaca", "#f97316", "#ea580c", "#c2410c"],
    INDIA: ["#bfdbfe", "#0284c7", "#0369a1", "#1e3a8a"],
    Others: ["#f1f5f9", "#64748b", "#475569", "#1e293b"],
  };
  const s = shades[alliance] ?? shades.Others;
  return s[band];
}

function normalizeName(s: string): string {
  return (s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

function latLonToSvg(lat: number, lon: number, width: number, height: number): [number, number] {
  const minLat = 6.5, maxLat = 37.5;
  const minLon = 68.0, maxLon = 97.5;
  const x = ((lon - minLon) / (maxLon - minLon)) * width;
  const y = ((maxLat - lat) / (maxLat - minLat)) * height;
  return [x, y];
}

function polygonToPath(coordinates: number[][][]): string {
  return coordinates
    .map((ring) => {
      const points = ring.map(([lon, lat]) => {
        const [x, y] = latLonToSvg(lat, lon, 900, 1000);
        return `${x},${y}`;
      });
      return "M" + points.join(" L") + " Z";
    })
    .join(" ");
}

function multiPolygonToPath(coordinates: number[][][][]): string {
  return coordinates.map(polygonToPath).join(" ");
}

function geometryToPath(geometry: { type: string; coordinates: any }): string {
  if (geometry.type === "Polygon") return polygonToPath(geometry.coordinates);
  if (geometry.type === "MultiPolygon") return multiPolygonToPath(geometry.coordinates);
  return "";
}

function calculateCentroid(geometry: { type: string; coordinates: any }): [number, number] {
  const coords = geometry.type === "MultiPolygon" ? geometry.coordinates[0] : geometry.coordinates;
  const ring = coords[0];
  let sumX = 0, sumY = 0, count = 0;
  for (const [lon, lat] of ring) {
    const [x, y] = latLonToSvg(lat, lon, 900, 1000);
    sumX += x; sumY += y; count++;
  }
  return count > 0 ? [sumX / count, sumY / count] : [450, 500];
}

export function ElectionMap({
  election,
  constituencies,
  results,
  onConstituencySelect,
  className = "",
}: MapProps) {
  const [geoData, setGeoData] = useState<GeoJSONData | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"lok_sabha" | "vidhan_sabha">("lok_sabha");
  const [colorMode, setColorMode] = useState<"alliance" | "party" | "voteshare">("alliance");
  const [partyFilter, setPartyFilter] = useState<string>("all");
  const [hoveredFeature, setHoveredFeature] = useState<GeoJSONFeature | null>(null);
  const [selectedFeature, setSelectedFeature] = useState<GeoJSONFeature | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [electionYear, setElectionYear] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const fetchGeoJSON = async () => {
      try {
        const res = await fetch("/india-constituencies.geojson");
        if (!res.ok) throw new Error(`Failed to fetch GeoJSON: ${res.status}`);
        const data = await res.json();
        // Add match_key to each feature
        const features = data.features.map((f: GeoJSONFeature) => ({
          ...f,
          properties: {
            ...f.properties,
            match_key: `${normalizeName(f.properties.st_name)}|${normalizeName(f.properties.pc_name)}`,
          },
        }));
        setGeoData({ ...data, features });
      } catch (err) {
        setGeoError(err instanceof Error ? err.message : "Failed to load geographic data");
      }
    };
    fetchGeoJSON();
  }, []);

  useEffect(() => {
    if (election) setElectionYear(election.year);
  }, [election]);

  const resultsByKey = useMemo(() => {
    const map: Record<string, ElectionResultRow[]> = {};
    for (const r of results) {
      const key = `${normalizeName(r.state)}|${normalizeName(r.constituencyName)}`;
      if (!map[key]) map[key] = [];
      map[key].push(r);
    }
    return map;
  }, [results]);

  const constituenciesByKey = useMemo(() => {
    const map: Record<string, MapConstituency> = {};
    for (const c of constituencies) {
      const key = `${normalizeName(c.state)}|${normalizeName(c.constituencyName)}`;
      map[key] = c;
    }
    return map;
  }, [constituencies]);

  const availablePartyCodes = useMemo(() => {
    const set = new Set<string>();
    for (const r of results) set.add(r.partyCode);
    return [...set].sort();
  }, [results]);

  const filteredFeatures = useMemo(() => {
    if (!geoData) return [];
    const q = searchQuery.toLowerCase().replace(/[^a-z0-9]/g, "");
    return geoData.features.filter((f) => {
      if (partyFilter !== "all" && f.properties.pc_category !== partyFilter) return false;
      if (!q) return true;
      const name = normalizeName(f.properties.pc_name);
      const state = normalizeName(f.properties.st_name);
      return name.includes(q) || state.includes(q);
    });
  }, [geoData, searchQuery, partyFilter]);

  const getFeatureResult = (f: GeoJSONFeature): ElectionResultRow | null => {
    const key = f.properties.match_key;
    const rows = resultsByKey[key];
    if (!rows || rows.length === 0) return null;
    return rows.find((r) => r.resultStatus === "won") || rows[0] || null;
  };

  const getFeatureAllResults = (f: GeoJSONFeature): ElectionResultRow[] => {
    const key = f.properties.match_key;
    return resultsByKey[key] || [];
  };

  const getFeatureFill = (f: GeoJSONFeature): { fill: string; hatched: boolean; isAvailable: boolean } => {
    const result = getFeatureResult(f);
    if (!result) return { fill: "#e2e8f0", hatched: true, isAvailable: false };

    if (colorMode === "voteshare") {
      const band = bandForVoteShare(result.voteSharePct);
      return {
        fill: allianceFill(result.alliance, band),
        hatched: false,
        isAvailable: true,
      };
    }

    if (colorMode === "party") {
      const partyColors: Record<string, string> = {
        BJP: "#EA661B", INC: "#19AAED", SP: "#DC2626", TMC: "#16A34A", DMK: "#B91C1C",
        TDP: "#EAB308", JDU: "#15803D", SHS: "#F97316", AAP: "#0284C7", NCP: "#007A33",
        RJD: "#0284C7", BRS: "#F97316", BJD: "#0284C7", YSRCP: "#0284C7", JMM: "#0284C7",
        CPI: "#B91C1C", "CPI(M)": "#DC2626", AGP: "#15803D", OTH: "#64748B",
      };
      return { fill: partyColors[result.partyCode] ?? "#64748b", hatched: false, isAvailable: true };
    }

    // alliance mode (default)
    const band = bandForVoteShare(result.voteSharePct);
    if (partyFilter !== "all" && result.alliance !== partyFilter) {
      return { fill: "#cbd5e1", hatched: false, isAvailable: true };
    }
    return { fill: allianceFill(result.alliance, band), hatched: false, isAvailable: true };
  };

  const handleWheel = useCallback(
    (e: React.WheelEvent<SVGSVGElement>) => {
      e.preventDefault();
      setZoom((prev) => Math.max(0.4, Math.min(6, prev - e.deltaY * 0.001)));
    },
    []
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const startX = e.clientX - pan.x;
      const startY = e.clientY - pan.y;
      const moveHandler = (e: MouseEvent) => setPan({ x: e.clientX - startX, y: e.clientY - startY });
      const upHandler = () => {
        window.removeEventListener("mousemove", moveHandler);
        window.removeEventListener("mouseup", upHandler);
      };
      window.addEventListener("mousemove", moveHandler);
      window.addEventListener("mouseup", upHandler);
    },
    [pan]
  );

  const handleFeatureClick = useCallback(
    (f: GeoJSONFeature) => {
      const result = getFeatureResult(f);
      const allResults = getFeatureAllResults(f);
      const c = constituenciesByKey[f.properties.match_key] || {
        constituencyName: f.properties.pc_name,
        constituencyCode: f.properties.constituency_code,
        state: f.properties.st_name,
        reservedCategory: f.properties.pc_category as "GEN" | "SC" | "ST",
      };
      const data = {
        code: c.constituencyCode,
        name: c.constituencyName,
        state: c.state,
        result,
        allResults,
      };
      setSelectedFeature(f);
      onConstituencySelect(data);
    },
    [constituenciesByKey, getFeatureResult, getFeatureAllResults, onConstituencySelect]
  );

  const partyOptions = useMemo(() => [
    { label: "All Alliances", value: "all" },
    { label: "NDA", value: "NDA" },
    { label: "INDIA", value: "INDIA" },
    { label: "Others", value: "Others" },
  ], []);

  if (geoError) {
    return (
      <div className={`w-full h-full bg-slate-900 rounded-xl border border-slate-700 flex items-center justify-center ${className}`} role="alert">
        <div className="text-center p-6">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-slate-100 mb-2">Unable to load map data</h3>
          <p className="text-slate-400 text-sm mb-4">{geoError}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-amber-500 text-slate-950 rounded-lg font-medium"
          >
            <RefreshCw className="w-4 h-4 inline mr-2" /> Retry
          </button>
        </div>
      </div>
    );
  }

  if (!geoData) {
    return (
      <div className={`w-full h-full bg-slate-900 rounded-xl border border-slate-700 flex items-center justify-center ${className}`}>
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-amber-500 border-t-transparent mx-auto mb-4" />
          <p className="text-slate-400">Loading constituency map...</p>
        </div>
      </div>
    );
  }

  const totalFeatures = geoData.features.length;
  const matchedCount = geoData.features.filter((f) => getFeatureResult(f) !== null).length;
  const unavailableCount = totalFeatures - matchedCount;

  return (
    <div className={`relative w-full h-full ${className}`}>
      {/* Toolbar */}
      <div className="absolute top-4 left-4 right-4 flex flex-wrap gap-2 justify-between z-20 pointer-events-none">
        <div className="flex gap-1 bg-slate-900/90 backdrop-blur-sm rounded-lg p-1 border border-slate-700 pointer-events-auto">
          {(["lok_sabha", "vidhan_sabha"] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                viewMode === mode
                  ? "bg-amber-500 text-slate-950 shadow-lg"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              }`}
            >
              {mode === "lok_sabha" ? <Globe className="w-3 h-3 inline mr-1" /> : <Map className="w-3 h-3 inline mr-1" />}
              {mode.charAt(0).toUpperCase() + mode.slice(1).replace("_", " ")}
            </button>
          ))}
        </div>

        <div className="flex gap-1 bg-slate-900/90 backdrop-blur-sm rounded-lg p-1 border border-slate-700 pointer-events-auto">
          {["alliance", "party", "voteshare"].map((mode) => (
            <button
              key={mode}
              onClick={() => setColorMode(mode as "alliance" | "party" | "voteshare")}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                colorMode === mode
                  ? "bg-amber-500 text-slate-950 shadow-lg"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              }`}
            >
              {mode === "alliance" ? <Users className="w-3 h-3 inline mr-1" /> : mode === "party" ? <BarChart3 className="w-3 h-3 inline mr-1" /> : <Filter className="w-3 h-3 inline mr-1" />}
              {mode.charAt(0).toUpperCase() + mode.slice(1)}
            </button>
          ))}
        </div>

        <div className="flex gap-1 bg-slate-900/90 backdrop-blur-sm rounded-lg p-1 border border-slate-700 pointer-events-auto">
          {partyOptions.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setPartyFilter(opt.value)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors ${
                partyFilter === opt.value
                  ? "bg-amber-500 text-slate-950 shadow-lg"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex gap-1 bg-slate-900/90 backdrop-blur-sm rounded-lg p-1 border border-slate-700 pointer-events-auto">
          <input
            type="text"
            placeholder="Search constituency..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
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

      {/* Zoom controls */}
      <div className="absolute bottom-4 left-4 flex flex-col gap-1 pointer-events-none">
        <div className="flex gap-1 bg-slate-900/90 backdrop-blur-sm rounded-lg p-1 border border-slate-700 pointer-events-auto">
          <button
            onClick={() => setZoom(1)}
            onMouseDown={(e) => e.stopPropagation()}
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800"
            aria-label="Reset zoom"
          >
            <Minimize2 className="w-5 h-5" />
          </button>
          <button
            onClick={() => setShowFullscreen(true)}
            onMouseDown={(e) => e.stopPropagation()}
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

        {/* State boundaries overlay (subtle) */}
        {viewMode === "lok_sabha" && (
          <g stroke="#334155" strokeWidth="0.5" fill="none" opacity={0.3}>
            {geoData.features.map((f) => (
              <path key={f.properties.unique_id || f.properties.constituency_code} d={geometryToPath(f.geometry)} />
            ))}
          </g>
        )}

        {/* Defs for hatch patterns */}
        <defs>
          <pattern
            id="hatch-unavailable"
            patternUnits="userSpaceOnUse"
            width={8}
            height={8}
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="8" stroke="#94a3b8" strokeWidth="1" />
          </pattern>
        </defs>

        {/* State boundaries overlay (subtle) */}
        {viewMode === "lok_sabha" && (
          <g stroke="#334155" strokeWidth="0.5" fill="none" opacity={0.3}>
            {geoData.features.map((f) => (
              <path key={f.properties.unique_id || f.properties.constituency_code} d={geometryToPath(f.geometry)} />
            ))}
          </g>
        )}

        {/* Constituency choropleth */}
        <g>
          {filteredFeatures.map((f) => {
            const { fill, hatched, isAvailable } = getFeatureFill(f);
            const isSelected = selectedFeature?.properties.unique_id === f.properties.unique_id;
            const isHovered = hoveredFeature?.properties.unique_id === f.properties.unique_id;
            const result = getFeatureResult(f);

            const path = geometryToPath(f.geometry);
            const pathFill = hatched ? "url(#hatch-unavailable)" : fill;

            return (
              <path
                key={f.properties.unique_id || f.properties.constituency_code}
                d={path}
                fill={pathFill}
                stroke={isSelected ? "#fbbf24" : isHovered ? "#f1f5f9" : "#334155"}
                strokeWidth={isSelected || isHovered ? 2 : 0.5}
                fillOpacity={isAvailable ? 0.85 : 0.6}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredFeature(f)}
                onMouseLeave={() => setHoveredFeature(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleFeatureClick(f);
                }}
                style={{
                  transition: "all 0.2s ease",
                  filter: isHovered ? "brightness(1.1)" : "none",
                }}
                data-constituency={f.properties.pc_name}
                data-state={f.properties.st_name}
                data-available={String(isAvailable)}
              >
                <title>
                  {f.properties.pc_name} ({f.properties.st_name})
                  {result
                    ? `\nWinner: ${result.candidateName} (${result.partyCode}, ${result.alliance})\nVotes: ${result.votes.toLocaleString()}\nVote Share: ${result.voteSharePct.toFixed(1)}%\nMargin: ${result.margin.toLocaleString()}`
                    : "\nData: Unavailable"
                  }
                </title>
              </path>
            );
          })}
        </g>
      </svg>

      {/* Hover tooltip */}
      {hoveredFeature && !showFullscreen && (
        <div className="fixed bottom-4 right-4 bg-slate-900/95 backdrop-blur-sm rounded-lg p-3 border border-slate-700 min-w-[220px] z-30 pointer-events-auto shadow-xl">
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ALLIANCE_COLORS[getFeatureResult(hoveredFeature)?.alliance ?? "Others"] }} />
            <span className="font-semibold text-slate-100 text-sm">{hoveredFeature.properties.pc_name}</span>
          </div>
          <div className="text-xs text-slate-400 mb-2">{hoveredFeature.properties.st_name}</div>
          <div className="text-xs text-slate-400 mb-1">
            <span className="font-mono text-amber-400">{hoveredFeature.properties.constituency_code}</span>
            <span className="text-slate-500"> • </span>
            <span className="font-mono">{hoveredFeature.properties.pc_category}</span>
          </div>
          {getFeatureResult(hoveredFeature) ? (
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>Winner</span>
                <span className="font-semibold text-slate-100">{getFeatureResult(hoveredFeature)!.candidateName}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Party</span>
                <span className="font-mono text-amber-400">{getFeatureResult(hoveredFeature)!.partyCode}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Alliance</span>
                <span className="font-mono">{getFeatureResult(hoveredFeature)!.alliance}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Vote Share</span>
                <span className="font-mono text-amber-400">{getFeatureResult(hoveredFeature)!.voteSharePct.toFixed(1)}%</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Votes</span>
                <span className="font-mono text-slate-100">{getFeatureResult(hoveredFeature)!.votes.toLocaleString()}</span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500 italic">Result data unavailable</div>
          )}
        </div>
      )}

      {/* Selected constituency modal */}
      {selectedFeature && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setSelectedFeature(null)} role="dialog" aria-modal="true">
          <div className="w-full max-w-md max-h-[85vh] bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-slate-700 bg-slate-800/50 sticky top-0 z-10">
              <div className="flex items-center gap-4 min-w-0 flex-1">
                <h2 className="font-semibold text-slate-100 truncate">{selectedFeature.properties.pc_name}</h2>
                <div className="flex items-center gap-2 text-sm text-slate-400">
                  <MapPin className="w-3.5 h-3.5" />
                  <span className="truncate">{selectedFeature.properties.st_name}</span>
                  <span className="px-2 py-0.5 bg-slate-700 rounded text-[10px] font-mono text-slate-300">{selectedFeature.properties.constituency_code}</span>
                </div>
              </div>
              <button onClick={() => setSelectedFeature(null)} className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-colors" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {getFeatureResult(selectedFeature) ? (
                <>
                  <div className="bg-gradient-to-r from-slate-800 to-slate-900 rounded-xl p-5 border border-slate-700">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold text-2xl" style={{ backgroundColor: ALLIANCE_COLORS[getFeatureResult(selectedFeature)!.alliance] ?? "#64748b" }}>
                        {getFeatureResult(selectedFeature)!.partyCode.charAt(0)}
                      </div>
                      <div>
                        <div className="text-xs text-slate-400 uppercase tracking-wide">Winner</div>
                        <div className="font-semibold text-slate-100">{getFeatureResult(selectedFeature)!.candidateName}</div>
                        <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium text-white" style={{ backgroundColor: ALLIANCE_COLORS[getFeatureResult(selectedFeature)!.alliance] }}>
                            {getFeatureResult(selectedFeature)!.partyCode}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium text-white" style={{ backgroundColor: ALLIANCE_COLORS[getFeatureResult(selectedFeature)!.alliance] }}>
                            {getFeatureResult(selectedFeature)!.alliance}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="bg-slate-800/50 rounded-lg p-3">
                        <div className="font-mono text-xl text-amber-400">{getFeatureResult(selectedFeature)!.votes.toLocaleString()}</div>
                        <div className="text-xs text-slate-400">Votes</div>
                      </div>
                      <div className="bg-slate-800/50 rounded-lg p-3">
                        <div className="font-mono text-xl text-green-400">{getFeatureResult(selectedFeature)!.voteSharePct.toFixed(1)}%</div>
                        <div className="text-xs text-slate-400">Vote Share</div>
                      </div>
                      <div className="bg-slate-800/50 rounded-lg p-3">
                        <div className="font-mono text-xl text-blue-400">{getFeatureResult(selectedFeature)!.margin.toLocaleString()}</div>
                        <div className="text-xs text-slate-400">Margin</div>
                      </div>
                    </div>
                  </div>
                  <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
                    <h4 className="font-medium text-slate-300 mb-3">All Candidates</h4>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {getFeatureAllResults(selectedFeature).map((r, i) => (
                        <div key={r.id} className="flex items-center justify-between p-2 bg-slate-700/30 rounded-lg hover:bg-slate-700/50">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-amber-400 w-6">{i + 1}</span>
                            <span className="text-sm text-slate-100 truncate max-w-[140px]">{r.candidateName}</span>
                            <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: ALLIANCE_COLORS[r.alliance] + "33", color: ALLIANCE_COLORS[r.alliance] }}>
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
                </>
              ) : (
                <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700 text-center">
                  <HelpCircle className="w-8 h-8 text-slate-500 mx-auto mb-3" />
                  <h3 className="text-slate-300 font-medium">Result Data Unavailable</h3>
                  <p className="text-slate-500 text-sm mt-2">
                    Authentic boundary data exists for {selectedFeature.properties.pc_name}, but no election result
                    data has been matched for this constituency.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Legend (bottom right) */}
      {!showFullscreen && (
        <div className="absolute bottom-4 right-4 bg-slate-900/90 backdrop-blur-sm rounded-lg p-4 border border-slate-700 z-30 pointer-events-auto">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Legend</h3>
          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded" style={{ backgroundColor: allianceFill("NDA", 1) }} />
              <span className="text-slate-300">NDA (orange gradient)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded" style={{ backgroundColor: allianceFill("INDIA", 1) }} />
              <span className="text-slate-300">INDIA (blue gradient)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded" style={{ backgroundColor: allianceFill("Others", 1) }} />
              <span className="text-slate-300">Others (grey gradient)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-6 h-6" style={{ backgroundColor: "#e2e8f0", maskImage: "linear-gradient(45deg, #94a3b8 25%, transparent 25%, transparent 50%, #94a3b8 50%, #94a3b8 75%, transparent 75%, transparent 100%)", maskSize: "8px 8px" }} />
              <span className="text-slate-300">Data unavailable (hatched)</span>
            </div>
            <div className="border-t border-slate-700 mt-2 pt-2">
              <div className="flex items-center gap-1 mb-1">
                <span className="text-[10px] text-slate-500">Vote-share intensity:</span>
              </div>
              {VOTE_SHARE_BANDS.map((b, i) => (
                <div key={b.label} className="flex items-center gap-1">
                  <div className="w-4 h-1" style={{ backgroundColor: allianceFill("NDA", i) }} />
                  <span className="text-[10px] text-slate-500">{b.label}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="border-t border-slate-700 mt-3 pt-2">
            <div className="flex justify-between text-[10px] text-slate-500 mb-1">
              <span>Total: {totalFeatures}</span>
              <span>Matched: {matchedCount}</span>
              <span className="text-amber-400">Unmatched: {unavailableCount}</span>
            </div>
          </div>
        </div>
      )}

      {showFullscreen && (
        <div className="fixed inset-0 z-50 bg-slate-900 flex items-center justify-center p-4" onClick={() => setShowFullscreen(false)}>
          <button
            onClick={() => setShowFullscreen(false)}
            className="absolute top-4 right-4 text-slate-400 hover:text-white p-2 rounded hover:bg-slate-800"
            aria-label="Exit fullscreen"
          >
            <Minimize2 className="w-6 h-6" />
          </button>
          <div className="relative w-[90vw] h-[80vh] bg-white rounded-lg overflow-hidden shadow-2xl">
            <svg
              viewBox="0 0 900 1000"
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-full"
              onWheel={handleWheel}
              onMouseDown={handleMouseDown}
              style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
            >
              <rect width="900" height="1000" fill="#0f172a" />
              <g stroke="#334155" strokeWidth="0.5" fill="none" opacity={0.3}>
                {geoData.features.map((f) => (
                  <path key={f.properties.unique_id || f.properties.constituency_code} d={geometryToPath(f.geometry)} />
                ))}
              </g>
              <g>
                {filteredFeatures.map((f) => {
                  const { fill, hatched } = getFeatureFill(f);
                  const path = geometryToPath(f.geometry);
                  const pathFill = hatched ? "url(#hatch-unavailable)" : fill;
                  return (
                    <path
                      key={f.properties.unique_id || f.properties.constituency_code}
                      d={path}
                      fill={pathFill}
                      stroke="#334155"
                      strokeWidth={0.5}
                      fillOpacity={0.85}
                      onMouseEnter={() => setHoveredFeature(f)}
                      onMouseLeave={() => setHoveredFeature(null)}
                      onClick={(e) => { e.stopPropagation(); handleFeatureClick(f); }}
                    >
                      <title>
                        {f.properties.pc_name} ({f.properties.st_name})
                      </title>
                    </path>
                  );
                })}
              </g>
            </svg>
          </div>
        </div>
      )}
    </div>
  );
}
