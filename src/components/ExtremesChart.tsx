import {
  ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from "recharts";
import type { ExtremesData, Location } from "../types";
import { RECORD_LABELS, RECORD_CATEGORIES } from "../types";

interface Props {
  locations: Location[];
  extremesMap: Map<string, ExtremesData>;
  yearDomain?: [number, number];
}

const CATEGORY_INDICES: Record<string, number> = {};
RECORD_CATEGORIES.forEach((cat, i) => { CATEGORY_INDICES[cat] = i; });

export default function ExtremesChart({ locations, extremesMap, yearDomain }: Props) {
  if (locations.length === 0) return null;

  // Build scatter data: one point per (year, category row) per location
  // Y axis: each category gets a numeric band; locations offset within it
  const locCount = locations.length;
  const catCount = RECORD_CATEGORIES.length;

  const scatterByLoc: Map<string, { year: number; row: number }[]> = new Map();

  for (let li = 0; li < locations.length; li++) {
    const loc = locations[li];
    const d = extremesMap.get(loc.id);
    if (!d) continue;
    const points: { year: number; row: number }[] = [];
    for (let ci = 0; ci < RECORD_CATEGORIES.length; ci++) {
      const cat = RECORD_CATEGORIES[ci];
      const offset = locCount > 1 ? ((li - (locCount - 1) / 2) / locCount) * 0.4 : 0;
      for (const year of d.records[cat]) {
        points.push({ year, row: ci + offset });
      }
    }
    scatterByLoc.set(loc.id, points);
  }

  // Y-axis ticks at integer positions for category labels
  const yTicks = RECORD_CATEGORIES.map((_, i) => i);
  const yTickFormatter = (val: number) => {
    const idx = Math.round(val);
    return idx >= 0 && idx < catCount ? RECORD_LABELS[RECORD_CATEGORIES[idx]] : "";
  };

  const height = Math.max(280, catCount * 52);

  return (
    <div style={{ marginBottom: 32 }}>
      <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 4, color: "#1e293b" }}>
        🔥 Record-Breaking Events Timeline
      </h3>
      <p style={{ fontSize: 13, color: "#64748b", margin: "0 0 4px" }}>
        Each dot marks a year where a monthly all-time record was broken. Clustering toward the right signals increasing volatility.
      </p>
      {/* Legend */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 8, fontSize: 12 }}>
        {locations.map((loc) => (
          <span key={loc.id} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: loc.color, display: "inline-block" }} />
            {loc.name}
          </span>
        ))}
      </div>

      <ResponsiveContainer width="100%" height={height}>
        <ScatterChart margin={{ top: 5, right: 20, bottom: 5, left: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal vertical={false} />
          <XAxis
            dataKey="year"
            type="number"
            domain={yearDomain ?? ["dataMin", "dataMax"]}
            tick={{ fontSize: 12 }}
            name="Year"
          />
          <YAxis
            dataKey="row"
            type="number"
            domain={[-0.5, catCount - 0.5]}
            ticks={yTicks}
            tickFormatter={yTickFormatter}
            tick={{ fontSize: 11 }}
            width={120}
            reversed
          />
          <Tooltip
            content={({ payload }) => {
              if (!payload || payload.length === 0) return null;
              const p = payload[0].payload as { year: number; row: number };
              const catIdx = Math.round(p.row);
              const cat = RECORD_CATEGORIES[catIdx];
              // Find which location this belongs to
              const locName = locations.find((loc) => {
                const pts = scatterByLoc.get(loc.id);
                return pts?.some((pt) => pt.year === p.year && Math.abs(pt.row - p.row) < 0.01);
              })?.name ?? "";
              return (
                <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 8, padding: "6px 10px", fontSize: 13 }}>
                  {locName}: {RECORD_LABELS[cat]} record broken in {p.year}
                </div>
              );
            }}
          />
          {locations.map((loc) => {
            const points = scatterByLoc.get(loc.id) ?? [];
            return (
              <Scatter key={loc.id} data={points} name={loc.name}>
                {points.map((_, idx) => (
                  <Cell key={idx} fill={loc.color} opacity={0.8} r={5} />
                ))}
              </Scatter>
            );
          })}
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
