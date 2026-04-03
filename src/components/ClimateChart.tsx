import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import type { ClimateData, Indicator, Location } from "../types";
import { INDICATOR_LABELS } from "../types";

interface Props {
  indicator: Indicator;
  locations: Location[];
  dataMap: Map<string, ClimateData>;
  yearDomain?: [number, number];
}

/** Simple linear regression: returns [slope, intercept] */
function linReg(xs: number[], ys: number[]): [number, number] {
  const n = xs.length;
  if (n === 0) return [0, 0];
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i]; sy += ys[i]; sxy += xs[i] * ys[i]; sxx += xs[i] * xs[i];
  }
  const denom = n * sxx - sx * sx;
  if (denom === 0) return [0, sy / n];
  const slope = (n * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / n;
  return [slope, intercept];
}

export default function ClimateChart({ indicator, locations, dataMap, yearDomain }: Props) {
  const yearSet = new Set<number>();
  for (const loc of locations) {
    const d = dataMap.get(loc.id);
    if (d) d.years.forEach((y) => yearSet.add(y));
  }
  const years = [...yearSet].sort((a, b) => a - b);

  // Build chart data with raw values and trend values per location
  const trendLines = new Map<string, [number, number]>();
  for (const loc of locations) {
    const d = dataMap.get(loc.id);
    if (!d) continue;
    trendLines.set(loc.id, linReg(d.years, d[indicator]));
  }

  const chartData = years.map((year) => {
    const row: Record<string, number | string> = { year };
    for (const loc of locations) {
      const d = dataMap.get(loc.id);
      if (!d) continue;
      const idx = d.years.indexOf(year);
      if (idx !== -1) row[loc.id] = d[indicator][idx];
      const coeff = trendLines.get(loc.id);
      if (coeff) row[`${loc.id}_trend`] = parseFloat((coeff[0] * year + coeff[1]).toFixed(2));
    }
    return row;
  });

  if (chartData.length === 0) return null;

  // Compute Y-axis domain scoped to data range with a small margin
  let dataMin = Infinity, dataMax = -Infinity;
  for (const loc of locations) {
    const d = dataMap.get(loc.id);
    if (!d) continue;
    for (const v of d[indicator]) {
      if (v < dataMin) dataMin = v;
      if (v > dataMax) dataMax = v;
    }
  }
  const margin = (dataMax - dataMin) * 0.1 || 1;
  const yDomain: [number, number] = [
    parseFloat((dataMin - margin).toFixed(1)),
    parseFloat((dataMax + margin).toFixed(1)),
  ];

  // Compute per-location trend description for subtitle
  const trendDescs = locations
    .map((loc) => {
      const coeff = trendLines.get(loc.id);
      if (!coeff) return null;
      const perDecade = coeff[0] * 10;
      const sign = perDecade >= 0 ? "+" : "";
      const unit = indicator === "precipitation" ? " mm" : indicator === "precipDays" ? " days" : " °C";
      return `${loc.name}: ${sign}${perDecade.toFixed(2)}${unit}/decade`;
    })
    .filter(Boolean);

  return (
    <div style={{ marginBottom: 32 }}>
      <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 2, color: "#1e293b" }}>
        {INDICATOR_LABELS[indicator]}
      </h3>
      {trendDescs.length > 0 && (
        <p style={{ fontSize: 12, color: "#64748b", margin: "0 0 8px" }}>
          {trendDescs.join("  ·  ")}
        </p>
      )}
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={chartData} margin={{ top: 5, right: 20, bottom: 5, left: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="year" tick={{ fontSize: 12 }} domain={yearDomain ?? ["dataMin", "dataMax"]} type="number" />
          <YAxis tick={{ fontSize: 12 }} domain={yDomain} />
          <Tooltip
            contentStyle={{ borderRadius: 8, fontSize: 13 }}
            labelFormatter={(v) => `Year: ${v}`}
          />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          {/* Raw data lines — thin and faded */}
          {locations.map((loc) => (
            <Line
              key={loc.id}
              type="monotone"
              dataKey={loc.id}
              name={loc.name}
              stroke={loc.color + "40"}
              strokeWidth={1}
              dot={false}
              connectNulls
              legendType="none"
            />
          ))}
          {/* Trend lines — bold and primary */}
          {locations.map((loc) => (
            <Line
              key={`${loc.id}_trend`}
              type="monotone"
              dataKey={`${loc.id}_trend`}
              name={`${loc.name} (trend)`}
              stroke={loc.color}
              strokeWidth={3}
              dot={false}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
