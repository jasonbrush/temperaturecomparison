import { useState, useRef, useEffect } from "react";
import { searchLocations, type GeoResult } from "../geocode";

interface Props {
  onAdd: (name: string, lat: number, lon: number) => void;
}

export default function LocationSearch({ onAdd }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoResult[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleChange = (val: string) => {
    setQuery(val);
    clearTimeout(timer.current);
    if (val.length < 2) { setResults([]); setOpen(false); return; }
    timer.current = setTimeout(async () => {
      const r = await searchLocations(val);
      setResults(r);
      setOpen(r.length > 0);
    }, 300);
  };

  const pick = (r: GeoResult) => {
    const label = r.admin1 ? `${r.name}, ${r.admin1}, ${r.country}` : `${r.name}, ${r.country}`;
    onAdd(label, r.latitude, r.longitude);
    setQuery("");
    setResults([]);
    setOpen(false);
  };

  return (
    <div ref={ref} style={{ position: "relative", width: 340 }}>
      <input
        type="text"
        value={query}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Search for a city..."
        aria-label="Search for a city"
        style={{
          width: "100%", padding: "10px 14px", fontSize: 15, borderRadius: 8,
          border: "1px solid #d1d5db", outline: "none", boxSizing: "border-box",
        }}
      />
      {open && (
        <ul
          role="listbox"
          style={{
            position: "absolute", top: "100%", left: 0, right: 0, margin: 0, padding: 0,
            listStyle: "none", background: "#fff", border: "1px solid #d1d5db",
            borderRadius: 8, maxHeight: 260, overflowY: "auto", zIndex: 10,
            boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
          }}
        >
          {results.map((r, i) => (
            <li
              key={i}
              role="option"
              aria-selected={false}
              onClick={() => pick(r)}
              style={{
                padding: "10px 14px", cursor: "pointer", fontSize: 14,
                borderBottom: i < results.length - 1 ? "1px solid #f3f4f6" : "none",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = "#f0f4ff")}
              onMouseLeave={(e) => (e.currentTarget.style.background = "#fff")}
            >
              {r.name}{r.admin1 ? `, ${r.admin1}` : ""}, {r.country}
              <span style={{ color: "#9ca3af", fontSize: 12, marginLeft: 8 }}>
                {r.latitude.toFixed(2)}°, {r.longitude.toFixed(2)}°
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
