import countriesLib from "i18n-iso-countries";

const badTokens = new Set([
  "n/a",
  "na",
  "unknown",
  "null",
  "undefined",
  "test",
  "-",
  "—",
  "0",
]);

/**
 * Quick pre-filter for plausible city names without external calls
 */
export function isLikelyCityName(name) {
  if (!name) return false;
  const n = name.trim();
  const lower = n.toLowerCase();
  if (badTokens.has(lower)) return false;
  if (n.length < 2 || n.length > 64) return false;
  // Allow letters, spaces, dots, hyphens and apostrophes
  if (!/^[a-zA-Z .\-'()]+$/.test(n)) return false;
  // Heuristic: should contain at least one vowel
  if (!/[aeiouAEIOU]/.test(n)) return false;
  // Disallow country-like words by checking against country names to reduce false positives
  const isCountry = Object.values(countriesLib.getNames("en")).some(
    (c) => c.toLowerCase() === lower
  );
  if (isCountry) return false;
  return true;
}

// src/utils/normalize.js
const junkPatterns = [
  /\(station\)/i,
  /\(zone\)/i,
  /\(district\)/i,
  /\(area\)/i,
  /monitoring/i,
  /power\s*plant/i,
  /industrial/i,
  /unknown/i,
  /test/i,
  /zone\s*\d+/i,
  /area\s*\d+/i,
];

function cleanCityName(name) {
  let n = name.normalize("NFC");
  n = n.replace(/\s+/g, " ").trim();
  // Remove junk suffixes
  for (const pat of junkPatterns) {
    n = n.replace(pat, "").trim();
  }
  // Fix casing
  n = n.charAt(0).toUpperCase() + n.slice(1).toLowerCase();
  return n;
}

export function normalizeRecord(rec) {
  if (!rec || !rec.city) return null;
  const pollutionIndex = Number(rec.pollutionIndex);
  if (!Number.isFinite(pollutionIndex)) return null;

  const city = cleanCityName(rec.city);
  console.log('normalizeRecord:: ', rec.city, '->', city);
  
  if (!city || city.length < 2) return null;

  return { country: rec.country, city, pollutionIndex };
}
