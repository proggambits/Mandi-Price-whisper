const express = require("express");
const fs = require("fs");
const path = require("path");
const router = express.Router();

const RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070";
const fallback = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/prices.json"), "utf-8"));

function fromFallback(commodity) {
  const series = fallback[commodity] || fallback.Tomato;
  return { commodity, source: "offline-sample", count: series.length, latestModal: series[series.length - 1], series };
}

// GET /api/agmarknet?commodity=Tomato
router.get("/", async (req, res) => {
  const commodity = req.query.commodity || "Tomato";
  const apiKey = process.env.DATA_GOV_API_KEY;
  if (!apiKey || apiKey.startsWith("your_")) return res.json(fromFallback(commodity));
  try {
    const url = `https://api.data.gov.in/resource/${RESOURCE_ID}?api-key=${encodeURIComponent(apiKey)}&format=json&limit=14&filters[commodity]=${encodeURIComponent(commodity)}`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(url, { signal: ctrl.signal });
    clearTimeout(t);
    const data = await r.json();
    const prices = (data.records || []).map((x) => Number(x.modal_price)).filter((n) => Number.isFinite(n) && n > 0);
    if (prices.length < 3) return res.json(fromFallback(commodity));
    const series = prices.reverse();
    res.json({ commodity, source: "agmarknet-live", count: series.length, latestModal: series[series.length - 1], series });
  } catch (e) {
    res.json(fromFallback(commodity)); // never let the demo depend on a government API
  }
});

module.exports = router;