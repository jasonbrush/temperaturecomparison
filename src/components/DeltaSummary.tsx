import type { ClimateData, Location } from "../types";

interface Props {
  locations: Location[];
  dataMap: Map<string, ClimateData>;
}

/** Show how much each indicator changed from the first decade to the last decade for each location. */
export default function DeltaSummary({ locations, dataMap }: Props) {
  if (locations.length === 0) return null;

  const decadeAvg = (arr: number[], years: number[], startYear: number, endYear: number) => {
    let sum = 0, count = 0;
    for (let i = 0; i < years.length; i++) {
      if (years[i] >= startYear && years[i] <= endYear) { sum += arr[i]; count++; }
    }
    return count > 0 ? sum / count : null;
  };

  const rows: { name: string; color: string; tempDelta: string; precipDelta: string }[] = [];

  for (const loc of locations) {
    const d = dataMap.get(loc.id);
    if (!d || d.years.length < 20) continue;
    const firstStart = d.years[0];
    const firstEnd = firstStart + 9;
    const lastEnd = d.years[d.years.length - 1];
    const lastStart = lastEnd - 9;

    const earlyTemp = decadeAvg(d.meanTemp, d.years, firstStart, firstEnd);
    const lateTemp = decadeAvg(d.meanTemp, d.years, lastStart, lastEnd);
    const earlyPrecip = decadeAvg(d.precipitation, d.years, firstStart, firstEnd);
    const latePrecip = decadeAvg(d.precipitation, d.years, lastStart, lastEnd);

    rows.push({
      name: loc.name,
      color: loc.color,
      tempDelta: earlyTemp != null && lateTemp != null ? `${(lateTemp - earlyTemp) >= 0 ? "+" : ""}${(lateTemp - earlyTemp).toFixed(2)} °C` : "—",
      precipDelta: earlyPrecip != null && latePrecip != null ? `${(latePrecip - earlyPrecip) >= 0 ? "+" : ""}${(latePrecip - earlyPrecip).toFixed(1)} mm` : "—",
    });
  }

  if (rows.length === 0) return null;

  return (
    <div style={{ marginBottom: 32 }}>
      <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8, color: "#1e293b" }}>
        Change Summary (first decade vs. last decade)
      </h3>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <thead>
          <tr style={{ borderBottom: "2px solid #e2e8f0", textAlign: "left" }}>
            <th style={{ padding: "8px 12px" }}>Location</th>
            <th style={{ padding: "8px 12px" }}>Mean Temp Change</th>
            <th style={{ padding: "8px 12px" }}>Precipitation Change</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} style={{ borderBottom: "1px solid #f1f5f9" }}>
              <td style={{ padding: "8px 12px" }}>
                <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: "50%", background: r.color, marginRight: 8 }} />
                {r.name}
              </td>
              <td style={{ padding: "8px 12px", fontWeight: 600, color: r.tempDelta.startsWith("+") ? "#dc2626" : "#2563eb" }}>{r.tempDelta}</td>
              <td style={{ padding: "8px 12px", fontWeight: 600, color: r.precipDelta.startsWith("+") ? "#2563eb" : "#d97706" }}>{r.precipDelta}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
