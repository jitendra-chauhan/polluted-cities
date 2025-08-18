import { fetchPollutedCities } from "./polluApi.js";
import { enrichCitiesWithWiki } from "./wiki.js";
import { normalizeRecord, isLikelyCityName } from "../utils/normalize.js";

/**
 * Orchestrates fetching, normalizing, filtering and enriching.
 * @returns {Promise<{page:number, limit:number, total:number, cities:Array<{country:string, city:string, pollutionIndex:number, description:string}>}>}
 */
export async function getCities(countryCode = "DE", page = 1, limit = 10) {
  const raw = await fetchPollutedCities(countryCode, page, 50);

  // Normalize and pre-filter obvious junk without external calls
  const normalized = raw
    .map(normalizeRecord)
    .filter(
      (r) => r && r.country && r.city && Number.isFinite(r.pollutionIndex)
    );
  // .filter((r) => isLikelyCityName(r.city));

  console.log("normalized:: ", normalized);

  // Deduplicate by country+city
  const seen = new Set();
  const deduped = normalized.filter((r) => {
    const key = `${r.country}::${r.city}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  console.log("deduped:: ", deduped);
  // Enrich valid cities with Wikipedia descriptions and final validation
  const enriched = await enrichCitiesWithWiki(deduped);

  console.log("enriched:: ", enriched);
  // Only keep entries where Wikipedia confirmed it's a city-ish thing
  const finalEnriched = enriched.filter((e) => Boolean(e.isCity));

  const start = (page - 1) * limit;
  const result = finalEnriched.slice(start, start + limit);

  const finalResult = result.map((r) => {
    return {
      country: r.country,
      city: r.city,
      pollutionIndex: r.pollutionIndex,
      description: r.description || "No description available",
    };
  });
  return {
    page,
    limit,
    total: finalEnriched.length,
    cities: finalResult,
  };
}
