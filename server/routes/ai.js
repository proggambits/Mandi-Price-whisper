const express = require('express');
const router = express.Router();
const { GoogleGenAI } = require('@google/genai');

router.post('/analyze', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is missing in server/.env' });
    }

    const ai = new GoogleGenAI({ apiKey });
    const {
      crop,
      mandi,
      currentModal,
      pctChange7d,
      perishability,
      lotQty,
      recent14DayPrices,
      bestNearbyMandi,
      language = 'English',
      prompt
    } = req.body;

    const finalPrompt =
      prompt ||
      `You are a Karnataka APMC market advisor. Respond in ${language} with 3 concise bullet points (under 75 words total) advising whether to SELL NOW or HOLD for ${lotQty} quintals of ${crop} (perishability: ${perishability}) at ${mandi}, current modal price ₹${currentModal}/qtl (${pctChange7d}% 7d change), 14-day prices [${(recent14DayPrices || []).join(', ')}], and best nearby mandi ${bestNearbyMandi?.mandi || mandi} at ₹${bestNearbyMandi?.netPrice || currentModal}/qtl net.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: finalPrompt
    });

    res.json({ advice: response.text });
  } catch (error) {
    console.error('Gemini AI route error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate AI advice' });
  }
});

module.exports = router;