/**
 * Downloads GHCN station list + inventory, filters to stations with TAVG data,
 * and produces a compact JSON index (~280KB, ~80KB gzipped).
 * Run: node scripts/build-stations.mjs
 */

const [stationsRes, inventoryRes] = await Promise.all([
  fetch("https://www.ncei.noaa.gov/pub/data/ghcn/daily/ghcnd-stations.txt"),
  fetch("https://www.ncei.noaa.gov/pub/data/ghcn/daily/ghcnd-inventory.txt"),
]);

const inventoryText = await inventoryRes.text();
const tavgIds = new Set();
for (const line of inventoryText.split("\n")) {
  if (line.includes("TAVG")) tavgIds.add(line.slice(0, 11).trim());
}
console.log(`${tavgIds.size} stations with TAVG in inventory`);

const stationsText = await stationsRes.text();
const stations = [];
for (const line of stationsText.split("\n")) {
  if (!line.trim()) continue;
  const id = line.slice(0, 11).trim();
  if (!tavgIds.has(id)) continue;
  const lat = Math.round(parseFloat(line.slice(12, 20).trim()) * 100) / 100;
  const lon = Math.round(parseFloat(line.slice(21, 30).trim()) * 100) / 100;
  if (isNaN(lat) || isNaN(lon)) continue;
  stations.push([id, lat, lon]);
}

const fs = await import("fs");
const out = JSON.stringify(stations);
fs.writeFileSync("public/stations.json", out);
console.log(`Wrote ${stations.length} stations (${(out.length / 1024).toFixed(0)} KB)`);
