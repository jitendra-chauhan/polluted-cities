import "dotenv/config.js";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { getCities } from "./services/cities.js";

const app = express();

app.use(helmet());
app.use(express.json());

// Use morgan for logging HTTP requests
app.use(morgan("dev"));

// Health check endpoint
app.get("/health", (_req, res) => res.json({ ok: true }));

// Endpoint to get cities with optional country, page, and limit parameters
// Default country is "PL", default page is 1, and default limit is 10
app.get("/cities", async (req, res) => {
  try {
    let { country, page, limit } = req.query;
    if (!country) {
      country = "PL";
    }
    if (!page) {
      page = 1;
    }
    if (!limit) {
      limit = 10;
    }

    const data = await getCities(country, page, limit);

    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () =>
  console.log(`Server listening on http://localhost:${port}`)
);
