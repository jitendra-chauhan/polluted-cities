import axios from "axios";
import { LRUCache } from "lru-cache";
import pLimit from "p-limit";

const WIKI_BASE =
  process.env.WIKIPEDIA_REST_BASE || "https://en.wikipedia.org/api/rest_v1";
const MAX_CONCURRENCY = parseInt(process.env.MAX_WIKI_CONCURRENCY || "5", 10);
const CACHE_TTL = parseInt(
  process.env.WIKI_CACHE_TTL_MS || 7 * 24 * 60 * 60 * 1000,
  10
);

const cache = new LRUCache({
  max: 5000,
  ttl: CACHE_TTL,
});

const limit = pLimit(MAX_CONCURRENCY);

// Fetch a summary from Wikipedia for a given title
// Caches results to avoid hitting the API too often
// Returns null if no summary is found or on error
// Uses a 10s timeout to avoid long waits
// Caches negative results to avoid hammering on typos
// Uses a key format of "sum:cityname" to avoid collisions
// Uses encodeURIComponent to handle special characters in titles
async function wikiSummary(title) {
  const key = `sum:${title.toLowerCase()}`;
  const cached = cache.get(key);
  if (cached) return cached;

  try {
    const { data } = await axios.get(
      `${WIKI_BASE}/page/summary/${encodeURIComponent(title)}`,
      {
        timeout: 8000,
        headers: { Accept: "application/json" },
      }
    );
    cache.set(key, data);

    return data;
  } catch (e) {
    // Cache negative result to avoid hammering on typos
    cache.set(key, null);
    return null;
  }
}

/**
 * Use Wikipedia to both verify that an entry is a city and to obtain a short description.
 * We query with "City, Country" first for specificity, then fall back to "City".
 */
export async function enrichCitiesWithWiki(records) {
  const tasks = records.map((rec) =>
    limit(async () => {
      const candidateTitles = [`${rec.city}, ${rec.country}`, rec.city];

      let summary = null;
      for (const t of candidateTitles) {
        summary = await wikiSummary(t);
        if (summary) break;
      }

      const isCityValid = await isCity(rec.city, rec.country);
      return {
        ...rec,
        description:
          summary && isCityValid
            ? summary.description || summary.extract || "working in progress"
            : "working in progress",
        isCity: isCityValid,
      };
    })
  );

  return Promise.all(tasks);
}

// Check if a name is a city using Nominatim
// This is a fallback to ensure we don't return non-city entries
// It checks if the name is recognized as a city in the specified country
async function isCity(cityName, countryName) {
  try {
    const key = `isCity:${cityName.toLowerCase()}:${countryName.toLowerCase()}`;

    const cityDetails = cache.get(key);
    if (cityDetails && cityDetails.length > 0)
      return cityDetails
        ? cityDetails[0]?.addresstype === "city" ||
            cityDetails[0]?.addresstype === "administrative" ||
            cityDetails[0]?.extratags?.linked_place === "city"
        : false;

    // Use Nominatim for city validation
    const { data } = await axios.get(
      // `${WIKI_BASE}/page/summary/${encodeURIComponent(title)}`,
      `https://nominatim.openstreetmap.org/search?q=${cityName}&countrycodes=${countryName}&extratags=1&limit=1&format=json`,
      {
        timeout: 8000,
        headers: { Accept: "application/json" },
      }
    );
    cache.set(key, data);

    return data.length > 0
      ? data[0]?.addresstype === "city" ||
          data[0]?.addresstype === "administrative" ||
          data[0]?.extratags?.linked_place === "city"
      : false;
  } catch (e) {
    return null;
  }
}
