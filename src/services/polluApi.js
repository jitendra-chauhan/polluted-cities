import axios from "axios";
import { LRUCache } from "lru-cache";
import { pollutionLimiter } from "../utils/limiter.js";

const pollutionCache = new LRUCache({ max: 5000, ttl: 1000 * 60 * 5 }); // 5 minutes

const baseURL =
  process.env.POLLUTION_BASE_URL || "https://be-recruitment-task.onrender.com";
const username = process.env.POLLUTION_USERNAME || "testuser";
const password = process.env.POLLUTION_PASSWORD || "testpass";

let accessToken = null;
let refreshToken = null;
let tokenExpiry = 0;

// Login to get the access token and refresh token
// Sets accessToken, refreshToken, and tokenExpiry variables
// Handles token expiry by checking if the current time is past the token expiry time
// Returns a promise that resolves when the login is successful
async function login() {
  const { data } = await axios.post(`${baseURL}/auth/login`, {
    username,
    password,
  });
  accessToken = data.token;
  refreshToken = data.refreshToken;
  // expiry min, store timestamp
  const exp = Number(data.expiresIn) - 5; // 10s buffer

  tokenExpiry = Date.now() + exp * 1000;
}

// Refresh the access token using the refresh token
// If refresh token is not set, fallback to login
// Updates accessToken and refreshToken variables
// Handles token expiry by checking if the current time is past the token expiry time
// Returns a promise that resolves when the token is refreshed
async function refresh() {
  if (!refreshToken) return login();
  const { data } = await axios.post(`${baseURL}/auth/refresh`, {
    refreshToken: refreshToken,
  });
  accessToken = data.accessToken;
  refreshToken = "";
  const exp = Number(data.expiresIn) - 5; // 10s buffer

  tokenExpiry = Date.now() + exp * 1000;
}

// Get the Authorization header with the current access token
// Refreshes token if expired or not set
// Returns an object with the Authorization header
async function getAuthHeader() {
  if (!accessToken || Date.now() > tokenExpiry) {
    await (refreshToken ? refresh() : login());
  }
  return { Authorization: `Bearer ${accessToken}` };
}

/**
 * Fetch polluted cities for a given country.
 * @param {string} countryCode - ISO country code (e.g. "DE")
 * @param {number} page
 * @param {number} limit
 */

// Returns an array of city objects with country, city, and pollutionIndex
// Caches results for 5 minutes to avoid hitting the API too often
// Uses a 10s timeout to avoid long waits
// Handles pagination by fetching all pages until the last one
// Merges results into a single array of city objects
// Uses a limiter to control concurrency and avoid overwhelming the API
// Uses a cache to store results for each country to avoid redundant API calls
// Uses a key format of "country:countryCode" to avoid collisions
export async function fetchPollutedCities(
  countryCode = "DE",
  page = 1,
  limit = 50
) {
  const cached = pollutionCache.get(`country:${countryCode}`);
  console.log("pollutionCache: cached: ", cached);

  if (cached)
    return cached.map((r) => ({
      country: countryCode,
      city: r.name,
      pollutionIndex: r.pollution,
    }));

  let pageTemp = page;
  let results = [];
  console.log("hello :: i'm here");

  while (true) {
    console.log("hello :: i'm here pageTemp", pageTemp);

    try {
      const apiData = await pollutionLimiter.schedule(async () => {
        const headers = await getAuthHeader();

        const { data } = await axios.get(`${baseURL}/pollution`, {
          headers,
          params: { country: countryCode, page: pageTemp, limit },
        });

        console.log("data:: ", data);
        return data;
      });

      results.push(...apiData?.results);

      if (pageTemp >= apiData?.meta?.totalPages) break;
      pageTemp++;
    } catch (error) {
      console.error(
        `Error fetching pollution data for ${countryCode} page ${pageTemp}:`,
        error.message
      );
      break;
    }
  }

  console.log("hello :: i'm here end");
  const apiData = await mergeCityData(results, countryCode);
  return apiData.map((r) => ({
    country: countryCode,
    city: r.name,
    pollutionIndex: r.pollution,
  }));
}

// Merges city data into the cache for a given country code
// If the cache already has data for the country, it appends the new results
// Otherwise, it sets the cache with the new results
// Returns the merged cache for the country
async function mergeCityData(results = [], countryCode) {
  const key = `country:${countryCode}`;
  const cached = pollutionCache.get(key);
  if (cached) {
    const tempCashe = results.concat(cached);
    pollutionCache.set(key, tempCashe);
  } else {
    pollutionCache.set(key, results);
  }
  const data = pollutionCache.get(key);
  console.log("mergeCityData: pollutionCache: data: ", data);
  
  return data
}
