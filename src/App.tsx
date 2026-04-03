import { useState, useCallback } from "react";
import LocationSearch from "./components/LocationSearch";
import ClimateChart from "./components/ClimateChart";
import DeltaSummary from "./components/DeltaSummary";
import { fetchClimate, fetchExtremes, delay } from "./api";
import ExtremesChart from "./components/ExtremesChart";
import type { Location, ClimateData, ExtremesData, Indicator } from "./types";
import { INDICATOR_LABELS, LOCATION_COLORS } from "./types";

const INDICATORS: Indicator[] = ["meanTemp", "maxTemp", "minTemp", "precipitation"];
const YEAR_RANGES: [number, number][] = [[1950, 2025], [1970, 2025], [1990, 2025], [2000, 2025]];

export default function App() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [dataMap, setDataMap] = useState<Map<string, ClimateData>>(new Map());
  const [extremesMap, setExtremesMap] = useState<Map<string, ExtremesData>>(new Map());
  const [selectedIndicators, setSelectedIndicators] = useState<Indicator[]>(["meanTemp", "precipitation"]);
  const [yearRange, setYearRange] = useState<[number, number]>([1970, 2025]);
  const [loading, setLoading] = useState(false);
  const [loadingName, setLoadingName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const addLocation = useCallback(async (name: string, lat: number, lon: number) => {
    const id = `${lat.toFixed(2)}_${lon.toFixed(2)}`;
    if (locations.find((l) => l.id === id)) return;

    const color = LOCATION_COLORS[locations.length % LOCATION_COLORS.length];
    const loc: Location = { id, name, latitude: lat, longitude: lon, color };

    setLocations((prev) => [...prev, loc]);
    setLoading(true);
    setLoadingName(name);
    setError(null);
    try {
      // Fast: NCEI climate data (no rate limit)
      const climate = await fetchClimate(id, lat, lon, yearRange[0], yearRange[1]);
      setDataMap((prev) => new Map(prev).set(id, climate));
      setLoading(false);
      setLoadingName(null);

      // Slow: Open-Meteo extremes (background, non-blocking)
      fetchExtremes(id, lat, lon, yearRange[0], yearRange[1]).then((extremes) => {
        setExtremesMap((prev) => new Map(prev).set(id, extremes));
      });
    } catch (e) {
      setError(`Failed to load data for ${name}. ${e instanceof Error ? e.message : ""}`);
      setLoading(false);
      setLoadingName(null);
    }
  }, [locations, yearRange]);

  const removeLocation = (id: string) => {
    setLocations((prev) => prev.filter((l) => l.id !== id));
    setDataMap((prev) => { const m = new Map(prev); m.delete(id); return m; });
    setExtremesMap((prev) => { const m = new Map(prev); m.delete(id); return m; });
  };

  const changeYearRange = async (range: [number, number]) => {
    setYearRange(range);
    setLoading(true);
    setLoadingName("all locations");
    setError(null);
    try {
      const newMap = new Map<string, ClimateData>();
      const newExtMap = new Map<string, ExtremesData>();
      // Fast pass: NCEI climate data for all locations
      for (const loc of locations) {
        const climate = await fetchClimate(loc.id, loc.latitude, loc.longitude, range[0], range[1]);
        newMap.set(loc.id, climate);
      }
      setDataMap(newMap);
      setLoading(false);
      setLoadingName(null);

      // Slow pass: Open-Meteo extremes in background
      for (let i = 0; i < locations.length; i++) {
        if (i > 0) await delay(500);
        const loc = locations[i];
        const extremes = await fetchExtremes(loc.id, loc.latitude, loc.longitude, range[0], range[1]);
        newExtMap.set(loc.id, extremes);
        setExtremesMap(new Map(newExtMap));
      }
    } catch {
      setError("Failed to reload data for new year range.");
      setLoading(false);
      setLoadingName(null);
    }
  };

  const toggleIndicator = (ind: Indicator) => {
    setSelectedIndicators((prev) =>
      prev.includes(ind) ? prev.filter((i) => i !== ind) : [...prev, ind]
    );
  };

  // Compute a shared year domain so all charts align on the same X axis
  const globalYearDomain: [number, number] | undefined = (() => {
    let min = Infinity, max = -Infinity;
    for (const d of dataMap.values()) {
      for (const y of d.years) { if (y < min) min = y; if (y > max) max = y; }
    }
    return min <= max ? [min, max] as [number, number] : undefined;
  })();

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", fontFamily: "system-ui, sans-serif" }}>
      <header style={{ background: "#0f172a", color: "#fff", padding: "20px 32px" }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>🌍 Climate Trends Explorer</h1>
        <p style={{ margin: "4px 0 0", fontSize: 14, color: "#94a3b8" }}>
          Compare historical climate indicators across locations
        </p>
      </header>

      <main style={{ maxWidth: 1100, margin: "0 auto", padding: "24px 16px" }}>
        {/* Controls */}
        <section style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start", marginBottom: 24 }}>
          <LocationSearch onAdd={addLocation} />

          <div>
            <label style={{ fontSize: 13, color: "#64748b", display: "block", marginBottom: 4 }}>
              Year Range
            </label>
            <select
              value={`${yearRange[0]}-${yearRange[1]}`}
              onChange={(e) => {
                const [s, end] = e.target.value.split("-").map(Number);
                changeYearRange([s, end]);
              }}
              aria-label="Select year range"
              style={{ padding: "10px 14px", fontSize: 14, borderRadius: 8, border: "1px solid #d1d5db" }}
            >
              {YEAR_RANGES.map(([s, e]) => (
                <option key={`${s}-${e}`} value={`${s}-${e}`}>{s} – {e}</option>
              ))}
            </select>
          </div>
        </section>

        {/* Location chips */}
        {locations.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
            {locations.map((loc) => (
              <span
                key={loc.id}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px",
                  borderRadius: 20, fontSize: 13, fontWeight: 500,
                  background: loc.color + "18", color: loc.color, border: `1px solid ${loc.color}40`,
                }}
              >
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: loc.color }} />
                {loc.name}
                <button
                  onClick={() => removeLocation(loc.id)}
                  aria-label={`Remove ${loc.name}`}
                  style={{
                    background: "none", border: "none", cursor: "pointer", color: loc.color,
                    fontSize: 16, lineHeight: 1, padding: 0, marginLeft: 2,
                  }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Indicator toggles */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 24 }}>
          {INDICATORS.map((ind) => (
            <button
              key={ind}
              onClick={() => toggleIndicator(ind)}
              style={{
                padding: "6px 14px", borderRadius: 20, fontSize: 13, cursor: "pointer",
                border: selectedIndicators.includes(ind) ? "2px solid #2563eb" : "1px solid #d1d5db",
                background: selectedIndicators.includes(ind) ? "#eff6ff" : "#fff",
                color: selectedIndicators.includes(ind) ? "#2563eb" : "#64748b",
                fontWeight: selectedIndicators.includes(ind) ? 600 : 400,
              }}
            >
              {INDICATOR_LABELS[ind]}
            </button>
          ))}
        </div>

        {loading && (
          <div style={{
            display: "flex", alignItems: "center", padding: "12px 16px",
            background: "#eff6ff", borderRadius: 8, marginBottom: 16, fontSize: 14, color: "#475569",
          }}>
            <span className="spinner" />
            Loading data for {loadingName}...
          </div>
        )}
        {error && <p style={{ color: "#dc2626" }}>{error}</p>}

        {locations.length === 0 && !loading && (
          <div style={{
            textAlign: "center", padding: "60px 20px", color: "#94a3b8",
            border: "2px dashed #e2e8f0", borderRadius: 12, marginTop: 20,
          }}>
            <p style={{ fontSize: 18, marginBottom: 8 }}>Search and add locations to get started</p>
            <p style={{ fontSize: 14 }}>Try "Los Angeles", "Berlin", "Tokyo"...</p>
          </div>
        )}

        {/* Delta summary table */}
        <DeltaSummary locations={locations} dataMap={dataMap} />

        {/* Extremes / volatility chart */}
        {locations.length > 0 && (
          <ExtremesChart locations={locations} extremesMap={extremesMap} yearDomain={globalYearDomain} />
        )}

        {/* Charts */}
        {selectedIndicators.map((ind) => (
          <ClimateChart key={ind} indicator={ind} locations={locations} dataMap={dataMap} yearDomain={globalYearDomain} />
        ))}
      </main>
    </div>
  );
}
