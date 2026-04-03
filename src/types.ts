export interface Location {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  color: string;
}

export interface ClimateData {
  locationId: string;
  years: number[];
  meanTemp: number[];       // °C annual mean
  maxTemp: number[];        // °C annual max
  minTemp: number[];        // °C annual min
  precipitation: number[];  // mm annual total
  precipDays: number[];     // days with >1mm rain
}

export type Indicator =
  | "meanTemp"
  | "maxTemp"
  | "minTemp"
  | "precipitation"
  | "precipDays";

export const INDICATOR_LABELS: Record<Indicator, string> = {
  meanTemp: "Mean Temperature (°C)",
  maxTemp: "Max Temperature (°C)",
  minTemp: "Min Temperature (°C)",
  precipitation: "Total Precipitation (mm)",
  precipDays: "Precipitation Days (>1mm)",
};

export type RecordCategory =
  | "hottestDay"
  | "coldestDay"
  | "hottestNight"
  | "wettestDay"
  | "wettestMonth"
  | "driestStreak";

export const RECORD_LABELS: Record<RecordCategory, string> = {
  hottestDay: "Hottest Day",
  coldestDay: "Coldest Day",
  hottestNight: "Warmest Night",
  wettestDay: "Wettest Day",
  wettestMonth: "Wettest Month",
  driestStreak: "Longest Dry Streak",
};

export const RECORD_CATEGORIES: RecordCategory[] = [
  "hottestDay", "hottestNight", "coldestDay", "wettestDay", "wettestMonth", "driestStreak",
];

/** For each record category, the set of years in which at least one monthly record was broken. */
export interface ExtremesData {
  locationId: string;
  records: Record<RecordCategory, number[]>; // category -> array of years a record was broken
}

export const LOCATION_COLORS = [
  "#2563eb",
  "#dc2626",
  "#16a34a",
  "#d97706",
  "#7c3aed",
  "#db2777",
  "#0891b2",
  "#65a30d",
];
