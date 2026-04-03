import type { ClimateData, ExtremesData, RecordCategory } from "./types";

// ── Station lookup ──

let stationIndex: [string, number, number][] | null = null;

async function loadStations(): Promise<[string, number, number][]> {
  if (stationIndex) return stationIndex;
  const res = await fetch("/stations.json");
  if (!res.ok) throw new Error("Failed to load station index");
  stationIndex = await res.json();
  return stationIndex!;
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Find the N nearest GHCN stations to a lat/lon */
async function findNearestStations(lat: number, lon: number, n = 5): Promise<string[]> {
  const stations = await loadStations();
  const withDist = stations.map(([id, slat, slon]) => ({ id, dist: haversine(lat, lon, slat, slon) }));
  withDist.sort((a, b) => a.dist - b.dist);
  return withDist.slice(0, n).map((s) => s.id);
}

// ── NCEI annual data (no API key, no rate limit) ──

const NCEI_BASE = "https://www.ncei.noaa.gov/access/services/data/v1";

async function fetchNceiAnnual(
  stationIds: string[],
  startYear: number,
  endYear: number
): Promise<{ station: string; rows: { year: number; tavg: number; tmax: number; tmin: number; prcp: number }[] } | null> {
  const params = new URLSearchParams({
    dataset: "global-summary-of-the-year",
    stations: stationIds.join(","),
    startDate: `${startYear}-01-01`,
    endDate: `${endYear}-12-31`,
    dataTypes: "TAVG,TMAX,TMIN,PRCP",
    format: "json",
  });

  const res = await fetch(`${NCEI_BASE}?${params}`);
  if (!res.ok) return null;
  const json: Record<string, string>[] = await res.json();
  if (!Array.isArray(json) || json.length === 0) return null;

  // Group by station, pick the one with the most rows that have TAVG
  const byStation = new Map<string, typeof json>();
  for (const row of json) {
    const sid = row.STATION;
    if (!byStation.has(sid)) byStation.set(sid, []);
    byStation.get(sid)!.push(row);
  }

  let bestStation = "";
  let bestCount = 0;
  let bestRows: typeof json = [];
  for (const [sid, rows] of byStation) {
    const withTemp = rows.filter((r) => r.TAVG && r.TAVG.trim() !== "");
    if (withTemp.length > bestCount) {
      bestStation = sid;
      bestCount = withTemp.length;
      bestRows = rows;
    }
  }

  const parsed = bestRows
    .map((r) => ({
      year: parseInt(r.DATE, 10),
      tavg: parseFloat(r.TAVG ?? ""),
      tmax: parseFloat(r.TMAX ?? ""),
      tmin: parseFloat(r.TMIN ?? ""),
      prcp: parseFloat(r.PRCP ?? ""),
    }))
    .filter((r) => !isNaN(r.tavg))
    .map((r) => ({
      ...r,
      tmax: isNaN(r.tmax) ? r.tavg : r.tmax,
      tmin: isNaN(r.tmin) ? r.tavg : r.tmin,
      prcp: isNaN(r.prcp) ? 0 : r.prcp,
    }))
    .sort((a, b) => a.year - b.year);

  return parsed.length > 0 ? { station: bestStation, rows: parsed } : null;
}

// ── Open-Meteo for daily extremes only ──

const METEO_BASE = "https://archive-api.open-meteo.com/v1/archive";

async function fetchWithRetry(url: string, retries = 5): Promise<Response> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url);
    if (res.status === 429 && attempt < retries) {
      const wait = 2000 * 2 ** attempt;
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    return res;
  }
  throw new Error("Rate limited — please wait a minute and try again");
}

async function fetchDailyExtremes(
  locationId: string,
  lat: number,
  lon: number,
  startYear: number,
  endYear: number
): Promise<ExtremesData> {
  const start = `${startYear}-01-01`;
  const today = new Date();
  today.setDate(today.getDate() - 1);
  const maxEnd = today.toISOString().slice(0, 10);
  const requestedEnd = `${endYear}-12-31`;
  const end = requestedEnd < maxEnd ? requestedEnd : maxEnd;

  const params = new URLSearchParams({
    latitude: lat.toString(),
    longitude: lon.toString(),
    start_date: start,
    end_date: end,
    daily: "temperature_2m_max,temperature_2m_min,precipitation_sum",
    timezone: "auto",
  });

  const res = await fetchWithRetry(`${METEO_BASE}?${params}`);
  if (!res.ok) throw new Error(`Open-Meteo error: ${res.status}`);
  const json = await res.json();

  const daily = json.daily;
  const dates: string[] = daily.time;
  const tMax: (number | null)[] = daily.temperature_2m_max;
  const tMin: (number | null)[] = daily.temperature_2m_min;
  const precip: (number | null)[] = daily.precipitation_sum;

  const hottestDayRec = new Array(12).fill(-Infinity);
  const coldestDayRec = new Array(12).fill(Infinity);
  const hottestNightRec = new Array(12).fill(-Infinity);
  const wettestDayRec = new Array(12).fill(-Infinity);
  const wettestMonthRec = new Array(12).fill(-Infinity);
  const driestStreakRec = new Array(12).fill(0);

  const entries = dates.map((d, i) => ({
    year: parseInt(d.slice(0, 4), 10),
    month: parseInt(d.slice(5, 7), 10) - 1,
    tmax: tMax[i], tmin: tMin[i], precip: precip[i],
  }));

  const ymKey = (y: number, m: number) => y * 12 + m;
  const ymMaxT = new Map<number, number>();
  const ymMinT = new Map<number, number>();
  const ymMaxNight = new Map<number, number>();
  const ymMaxP = new Map<number, number>();
  const ymTotalP = new Map<number, number>();

  for (const e of entries) {
    const k = ymKey(e.year, e.month);
    if (e.tmax != null) ymMaxT.set(k, Math.max(ymMaxT.get(k) ?? -Infinity, e.tmax));
    if (e.tmin != null) {
      ymMinT.set(k, Math.min(ymMinT.get(k) ?? Infinity, e.tmin));
      ymMaxNight.set(k, Math.max(ymMaxNight.get(k) ?? -Infinity, e.tmin));
    }
    if (e.precip != null) {
      ymMaxP.set(k, Math.max(ymMaxP.get(k) ?? -Infinity, e.precip));
      ymTotalP.set(k, (ymTotalP.get(k) ?? 0) + e.precip);
    }
  }

  const ymDryStreak = new Map<number, number>();
  let dryRun = 0;
  for (const e of entries) {
    if (e.precip != null && e.precip < 1) { dryRun++; } else { dryRun = 0; }
    const k = ymKey(e.year, e.month);
    ymDryStreak.set(k, Math.max(ymDryStreak.get(k) ?? 0, dryRun));
  }

  const ymSet = new Set<number>();
  for (const e of entries) ymSet.add(ymKey(e.year, e.month));
  const ymList = [...ymSet].sort((a, b) => a - b);

  const yearSets: Record<RecordCategory, Set<number>> = {
    hottestDay: new Set(), coldestDay: new Set(), hottestNight: new Set(),
    wettestDay: new Set(), wettestMonth: new Set(), driestStreak: new Set(),
  };

  for (const k of ymList) {
    const month = k % 12;
    const year = (k - month) / 12;
    const mt = ymMaxT.get(k);
    if (mt != null && mt > hottestDayRec[month]) { hottestDayRec[month] = mt; yearSets.hottestDay.add(year); }
    const ct = ymMinT.get(k);
    if (ct != null && ct < coldestDayRec[month]) { coldestDayRec[month] = ct; yearSets.coldestDay.add(year); }
    const hn = ymMaxNight.get(k);
    if (hn != null && hn > hottestNightRec[month]) { hottestNightRec[month] = hn; yearSets.hottestNight.add(year); }
    const wp = ymMaxP.get(k);
    if (wp != null && wp > wettestDayRec[month]) { wettestDayRec[month] = wp; yearSets.wettestDay.add(year); }
    const tp = ymTotalP.get(k);
    if (tp != null && tp > wettestMonthRec[month]) { wettestMonthRec[month] = tp; yearSets.wettestMonth.add(year); }
    const ds = ymDryStreak.get(k) ?? 0;
    if (ds > driestStreakRec[month]) { driestStreakRec[month] = ds; yearSets.driestStreak.add(year); }
  }

  const records = {} as Record<RecordCategory, number[]>;
  for (const cat of Object.keys(yearSets) as RecordCategory[]) {
    records[cat] = [...yearSets[cat]].sort((a, b) => a - b);
  }

  return { locationId, records };
}

// ── Cache ──

const climateCache = new Map<string, ClimateData>();
const extremesCache = new Map<string, ExtremesData>();

function cacheKey(locationId: string, startYear: number, endYear: number) {
  return `${locationId}:${startYear}-${endYear}`;
}

const EMPTY_EXTREMES: (locationId: string) => ExtremesData = (locationId) => ({
  locationId,
  records: { hottestDay: [], coldestDay: [], hottestNight: [], wettestDay: [], wettestMonth: [], driestStreak: [] },
});

// ── Public API ──

/** Fast: NCEI annual data (no rate limit) */
export async function fetchClimate(
  locationId: string,
  lat: number,
  lon: number,
  startYear: number,
  endYear: number
): Promise<ClimateData> {
  const key = cacheKey(locationId, startYear, endYear);
  if (climateCache.has(key)) return climateCache.get(key)!;

  const stationIds = await findNearestStations(lat, lon, 15);
  const nceiResult = await fetchNceiAnnual(stationIds, startYear, endYear);

  const climate: ClimateData = nceiResult
    ? {
        locationId,
        years: nceiResult.rows.map((r) => r.year),
        meanTemp: nceiResult.rows.map((r) => r.tavg),
        maxTemp: nceiResult.rows.map((r) => r.tmax),
        minTemp: nceiResult.rows.map((r) => r.tmin),
        precipitation: nceiResult.rows.map((r) => r.prcp),
        precipDays: nceiResult.rows.map(() => 0),
      }
    : { locationId, years: [], meanTemp: [], maxTemp: [], minTemp: [], precipitation: [], precipDays: [] };

  climateCache.set(key, climate);
  return climate;
}

/** Slow: Open-Meteo daily extremes (may be rate limited) */
export async function fetchExtremes(
  locationId: string,
  lat: number,
  lon: number,
  startYear: number,
  endYear: number
): Promise<ExtremesData> {
  const key = cacheKey(locationId, startYear, endYear);
  if (extremesCache.has(key)) return extremesCache.get(key)!;

  try {
    const extremes = await fetchDailyExtremes(locationId, lat, lon, startYear, endYear);
    extremesCache.set(key, extremes);
    return extremes;
  } catch {
    return EMPTY_EXTREMES(locationId);
  }
}

export const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
