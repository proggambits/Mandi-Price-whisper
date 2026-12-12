const express = require("express");
const { GoogleGenAI } = require("@google/genai");
const router = express.Router();

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const LANG = { en: "English", hi: "Hindi", kn: "Kannada" };
const cache = {}; // last good answer per request, served if Gemini is rate-limited

function parseJSON(text) {
  return JSON.parse(String(text).replace(/```json|```/g, "").trim());
}

// 1) Structured multilingual SELL NOW / WAIT verdict
router.post("/advise", async (req, res) => {
  const { crop, district, modalPrice, series, perishability, lang } = req.body;
  const key = `advise:${crop}:${lang}:${modalPrice}`;
  try {
    const prompt = `You are an agricultural market advisor for Indian farmers.
Crop: ${crop} (perishability: ${perishability})
Mandi: ${district}
Today's modal price: Rs.${modalPrice}/quintal
Last days' modal prices (oldest to newest): ${JSON.stringify(series)}
Decide SELL_NOW or WAIT. Perishable crops lose value fast, so weigh that.
Write "reason" as 2 simple sentences in ${LANG[lang] || "English"}, no markdown.
Return JSON only: {"verdict":"SELL_NOW" or "WAIT","confidence":0-100,"reason":"..."}`;
    const r = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: { responseMimeType: "application/json" }
    });
    const out = parseJSON(r.text);
    cache[key] = out;
    res.json(out);
  } catch (err) {
    if (cache[key]) return res.json({ ...cache[key], cached: true });
    res.status(500).json({ error: "Gemini API error", details: err.message });
  }
});

// 2) Counter-offer drafting for farmer-trader negotiation
router.post("/negotiate", async (req, res) => {
  const { crop, agmarknetRate, traderOffer, lang } = req.body;
  try {
    const prompt = `A farmer is selling ${crop}. The official Agmarknet rate is Rs.${agmarknetRate}/quintal. A trader offered Rs.${traderOffer}/quintal. Write one short, polite counter-offer message from the farmer in ${LANG[lang] || "English"}. Suggest a fair price with one reason. No markdown.`;
    const r = await ai.models.generateContent({ model: MODEL, contents: prompt });
    res.json({ reply: r.text.trim() });
  } catch (err) {
    res.status(500).json({ error: "Gemini API error", details: err.message });
  }
});

// 3) Multimodal crop grading from a photo
router.post("/grade", async (req, res) => {
  const { imageBase64, mimeType, crop, lang } = req.body;
  try {
    const r = await ai.models.generateContent({
      model: MODEL,
      contents: [
        { inlineData: { mimeType: mimeType || "image/jpeg", data: imageBase64 } },
        { text: `This is a photo of harvested ${crop}. Grade it A, B or C for market sale, list visible defects, and give a price adjustment percentage versus the average modal price (A about +5, B about 0, C about -12). Write "defects" and "tip" in ${LANG[lang] || "English"}. Return JSON only: {"grade":"A|B|C","defects":["..."],"priceAdjustPct":0,"tip":"..."}` }
      ],
      config: { responseMimeType: "application/json" }
    });
    res.json(parseJSON(r.text));
  } catch (err) {
    res.status(500).json({ error: "Gemini API error", details: err.message });
  }
});

module.exports = router;