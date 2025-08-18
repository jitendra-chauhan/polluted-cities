import Bottleneck from "bottleneck";

// Pollution API: 5 requests / 10 sec
export const pollutionLimiter = new Bottleneck({
  reservoir: 5,                 // max 5 requests
  reservoirRefreshAmount: 5,
  reservoirRefreshInterval: 10_000, // every 10s
  minTime: 200                  // just to spread them a bit
});

// Wikipedia API: keep concurrency safe (5 at a time)
export const wikiLimiter = new Bottleneck({
  maxConcurrent: 5,
  minTime: 200
});
