# Mandi Price Whisperer

A voice-enabled, multilingual (English, Hindi, Kannada) web app that helps Indian farmers decide **when and where to sell**, negotiate **directly with traders**, and manage **farm costs**, powered by the Google Gemini API.

Team: Prateek (Frontend) · Prajwal (Backend) · Saiganesh (Gemini AI and data) · Prashanth (DevOps and demo)

---

## The problem

- Farmers often sell at a loss because they cannot tell whether prices are rising or falling.
- Middlemen take commissions, and farmers rarely see what a fair offer looks like.
- Most market tools are in English, while many farmers are most comfortable in Kannada or Hindi.

## Our solution

One mobile-friendly, local-language tool with three tabs:

1. **Prices:** today's modal price, a 14-day trend chart, a Gemini SELL NOW / WAIT verdict, voice readout, photo-based crop grading, and nearby mandi profit after transport.
2. **Traders:** a direct chat with structured price offer cards. Accept, decline, or ask Gemini to draft a counter-offer.
3. **Toolkit:** Kisan Khata (expenses, net profit, P&L export), KisanTractor Pool (shared machinery with a 25% neighbor-split discount) and SpraySafe (weather-based spray windows).

---

## How we use Google Gemini

All Gemini calls live in [`server/routes/ai.js`](server/routes/ai.js). The API key stays on the server and is never exposed to the browser.

| Endpoint | Gemini feature | What it does |
|---|---|---|
| `POST /api/ai/advise` | Text + **JSON mode** | Reads the price trend and crop perishability, and returns `{verdict, confidence, reason}` in the farmer's language |
| `POST /api/ai/negotiate` | Text generation | Drafts a polite, reasoned counter-offer against the Agmarknet rate |
| `POST /api/ai/grade` | **Multimodal (image input)** | Grades a crop photo A/B/C, lists defects, and returns a price adjustment that feeds back into the advice and the nearby-mandi table |

Model: `gemini-2.5-flash` (override with `GEMINI_MODEL` in `.env`).

Reliability: the last good answer is cached and served if Gemini is rate-limited, and the UI falls back to a rule-based verdict labelled "AI offline" if the call fails.

---

## Architecture

```
Browser (client/index.html + api.js)
        │  fetch("/api/...")
        ▼
Express server (server/index.js)
   ├── server/db.json            chat, offers, expenses, tractors
   ├── routes/ai.js          →   Google Gemini API
   ├── routes/agmarknet.js   →   data.gov.in (falls back to data/prices.json)
   └── data/mandis.json          nearby mandi prices and distances
```

Express serves both the API and the `client/` folder, so the whole app deploys as one service.

## Tech stack

Node.js 18+, Express, `@google/genai`, Chart.js, Web Speech API (`speechSynthesis`), Open-Meteo (weather, no key), JSON file storage.

## Project structure

```
mandi-price-whisperer/
├── README.md
├── .gitignore
├── client/
│   ├── index.html        UI, tabs, chart, voice, all page logic
│   └── api.js            fetch wrapper (window.MandiAPI)
└── server/
    ├── package.json
    ├── .env.example
    ├── index.js          REST APIs, persistence, arbitrage
    ├── routes/
    │   ├── ai.js         Gemini endpoints
    │   └── agmarknet.js  price data with offline fallback
    └── data/
        ├── prices.json   sample 14-day prices
        └── mandis.json   nearby mandi data
```

---

## Run locally

Requirements: Node.js 18 or newer, and a free Gemini API key from [Google AI Studio](https://aistudio.google.com).

```bash
git clone https://github.com/<your-username>/mandi-price-whisperer.git
cd mandi-price-whisperer/server
npm install
cp .env.example .env        # then edit .env
node index.js
```

Open **http://localhost:5000** (do not open `index.html` directly).

`.env` values:

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Yes | Gemini access |
| `DATA_GOV_API_KEY` | No | Live Agmarknet prices (sample data is used without it) |
| `PORT` | No | Defaults to 5000 |
| `GEMINI_MODEL` | No | Defaults to `gemini-2.5-flash` |

## API reference

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Server and Gemini key check |
| GET | `/api/agmarknet?commodity=Tomato` | 14-day modal prices |
| GET | `/api/mandis?crop=Tomato&qty=10&base=2140` | Net gain per nearby mandi |
| POST | `/api/ai/advise` | Gemini verdict |
| POST | `/api/ai/negotiate` | Gemini counter-offer |
| POST | `/api/ai/grade` | Gemini crop-photo grading |
| GET | `/api/chat` | Conversations |
| POST | `/api/chat/:convId/messages` | Send message |
| PATCH | `/api/chat/:convId/offers/:msgId` | Accept or decline offer |
| GET / POST / DELETE | `/api/khata` | Expenses |
| GET | `/api/tractors` | Equipment list |
| POST | `/api/tractors/:id/book` | Toggle booking |

## Deploy (Render)

1. Push the repo to GitHub and create a **Web Service** on Render.
2. Root Directory: `server` · Build Command: `npm install` · Start Command: `node index.js`
3. Add `GEMINI_API_KEY` (and optionally `DATA_GOV_API_KEY`) as environment variables.
4. The Render URL serves the full app.

Free-tier notes: the service sleeps when idle (open it a few minutes before a demo), and `db.json` resets on restart.

## Demo flow (4 minutes)

1. **Prices:** select Tomato, switch to Kannada, tap **Ask Gemini AI**, then **Listen**. Upload a crop photo and show the grade changing the price. Show the nearby-mandi table.
2. **Traders:** tap **Suggest counter-offer** (Gemini drafts it), accept an offer, then refresh the page to show it persisted.
3. **Toolkit:** add an expense, watch Net Profit update, export the P&L, book a tractor with the neighbor split.
4. **How it works:** show `server/routes/ai.js` and the architecture above.

## Known limitations

- Price history and nearby-mandi data fall back to sample data when the Agmarknet API is unavailable. The source is labelled on screen.
- Trader accounts are a single seeded conversation (prototype).
- Voice readout depends on the device having a voice for the chosen language.
- Data is stored in a local JSON file, which is fine for a prototype, not for production.
