require("dotenv").config();
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const aiRoutes = require("./routes/ai");
const agmarknetRoutes = require("./routes/agmarknet");

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" })); // crop photos arrive as base64
app.use(express.static(path.join(__dirname, "../client"))); // one server serves UI + API

const DB_PATH = process.env.VERCEL
  ? path.join(os.tmpdir(), "db.json")
  : path.join(__dirname, "db.json");
const MANDIS = JSON.parse(fs.readFileSync(path.join(__dirname, "data/mandis.json"), "utf-8"));

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, key] = String(stored || "").split(":");
  if (!salt || !key) return false;
  const hash = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(Buffer.from(key, "hex"), hash);
}

const DEFAULT_DB = {
  users: [
    {
      id: "u1",
      name: "Ramesh Gowda",
      role: "farmer",
      mandi: "Shivamogga APMC",
      identifier: "ramesh@kisan.in",
      passwordHash: hashPassword("kisan123")
    },
    {
      id: "u2",
      name: "Suresh Agro Traders",
      role: "trader",
      mandi: "Shivamogga APMC",
      identifier: "suresh@apmc.in",
      passwordHash: hashPassword("trader123")
    }
  ],
  conversations: [
    {
      id: "tr_suresh",
      name: "Suresh Agro Traders",
      location: "Shivamogga APMC",
      crops: "Tomato, Arecanut, Paddy",
      rating: "4.8",
      messages: [
        { id: "m1", sender: "trader", time: "10:15 AM", text: "Namaskara Ramesh! Saw your Grade-A Tomato lot is ready. Can we arrange farm pickup?" },
        { id: "m2", sender: "trader", time: "10:21 AM", type: "offer", offer: { price: 1990, qty: 10, pickup: "Tomorrow, 7:30 AM", status: "pending" } }
      ]
    }
  ],
  expenses: [
    { id: "e1", category: "Seeds & Nursery", amount: 2400 },
    { id: "e2", category: "Fertilizer & Spray", amount: 3100 },
    { id: "e3", category: "Farm Labor", amount: 3700 }
  ],
  tractors: [
    { id: "eq_rotavator", name: "Mahindra 5ft Rotavator", owner: "Prakash Gowda (3.2 km)", rateHr: 850, booked: false },
    { id: "eq_sprayer", name: "Tractor Power Boom Sprayer", owner: "Kisan FPO Hub (4.8 km)", rateHr: 600, booked: false },
    { id: "eq_harvester", name: "Mini Paddy Harvester", owner: "Shree Agro Rentals (6.1 km)", rateHr: 1400, booked: false }
  ]
};

function readDB() {
  if (!fs.existsSync(DB_PATH)) fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
  const db = JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
  if (!Array.isArray(db.users)) {
    db.users = DEFAULT_DB.users;
    writeDB(db);
  }
  return db;
}
function writeDB(d) { fs.writeFileSync(DB_PATH, JSON.stringify(d, null, 2)); }

app.get("/api/health", (req, res) => res.json({ ok: true, gemini: !!process.env.GEMINI_API_KEY }));

// ---- Auth (Register & Login) ----
app.post("/api/auth/register", (req, res) => {
  const { name, role = "farmer", mandi = "Shivamogga APMC", identifier, password } = req.body;
  if (!name || !identifier || !password || String(password).length < 6) {
    return res.status(400).json({ error: "Name, phone/email, and a 6+ character password are required." });
  }
  const db = readDB();
  const key = String(identifier).trim().toLowerCase();
  if (db.users.some((u) => u.identifier === key)) {
    return res.status(409).json({ error: "An account with this phone/email already exists." });
  }
  const user = {
    id: "u_" + Date.now(),
    name: String(name).trim(),
    role: role === "trader" ? "trader" : "farmer",
    mandi: String(mandi),
    identifier: key,
    passwordHash: hashPassword(String(password))
  };
  db.users.push(user);
  writeDB(db);
  const { passwordHash, ...safeUser } = user;
  res.status(201).json({ user: safeUser });
});

app.post("/api/auth/login", (req, res) => {
  const { identifier, password } = req.body;
  const db = readDB();
  const key = String(identifier || "").trim().toLowerCase();
  const user = db.users.find((u) => u.identifier === key);
  if (!user || !verifyPassword(String(password || ""), user.passwordHash)) {
    return res.status(401).json({ error: "Invalid phone/email or password." });
  }
  const { passwordHash, ...safeUser } = user;
  res.json({ user: safeUser });
});

// ---- Chat & offers ----
app.get("/api/chat", (req, res) => res.json(readDB().conversations));

app.post("/api/chat/:convId/messages", (req, res) => {
  const db = readDB();
  const conv = db.conversations.find((c) => c.id === req.params.convId);
  if (!conv) return res.status(404).json({ error: "Conversation not found" });
  const msg = { id: "m_" + Date.now(), time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), ...req.body };
  conv.messages.push(msg);
  writeDB(db);
  res.status(201).json(msg);
});

app.patch("/api/chat/:convId/offers/:msgId", (req, res) => {
  const db = readDB();
  const conv = db.conversations.find((c) => c.id === req.params.convId);
  const msg = conv && conv.messages.find((m) => m.id === req.params.msgId);
  if (!msg || !msg.offer) return res.status(404).json({ error: "Offer not found" });
  msg.offer.status = req.body.status;
  writeDB(db);
  res.json(msg);
});

// ---- Kisan Khata ----
app.get("/api/khata", (req, res) => res.json(readDB().expenses));
app.post("/api/khata", (req, res) => {
  const db = readDB();
  const item = { id: "e_" + Date.now(), category: String(req.body.category || "Other"), amount: Number(req.body.amount) || 0 };
  db.expenses.push(item);
  writeDB(db);
  res.status(201).json(item);
});
app.delete("/api/khata/:id", (req, res) => {
  const db = readDB();
  db.expenses = db.expenses.filter((e) => e.id !== req.params.id);
  writeDB(db);
  res.json({ ok: true });
});

// ---- KisanTractor Pool ----
app.get("/api/tractors", (req, res) => res.json(readDB().tractors));
app.post("/api/tractors/:id/book", (req, res) => {
  const db = readDB();
  const eq = db.tractors.find((t) => t.id === req.params.id);
  if (!eq) return res.status(404).json({ error: "Equipment not found" });
  eq.booked = !eq.booked;
  writeDB(db);
  res.json(eq);
});

// ---- Nearby mandi arbitrage ----
// GET /api/mandis?crop=Tomato&qty=10&base=2140   (qty in quintals, base = your local price)
app.get("/api/mandis", (req, res) => {
  const crop = req.query.crop || "Tomato";
  const qty = Number(req.query.qty) || 10;
  const base = Number(req.query.base) || MANDIS[0].prices[crop];
  const transportPerKm = 12; // Rs per km for the whole lot (small truck share)
  const rows = MANDIS.map((m) => {
    const price = m.prices[crop];
    const transport = m.distanceKm * transportPerKm;
    const netGain = Math.round((price - base) * qty - transport);
    return { name: m.name, distanceKm: m.distanceKm, price, transport, netGain };
  }).sort((a, b) => b.netGain - a.netGain);
  res.json(rows);
});

app.use("/api/ai", aiRoutes);
app.use("/api/agmarknet", agmarknetRoutes);

if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log("Mandi server running on port " + PORT));
}

module.exports = app;