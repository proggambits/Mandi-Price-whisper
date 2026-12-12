const API_BASE = "/api"; // relative: Express serves this page too

async function call(path, opts) {
  const res = await fetch(API_BASE + path, opts);
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}
const post = (path, body) => call(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

window.MandiAPI = {
  getPrices: (crop) => call(`/agmarknet?commodity=${encodeURIComponent(crop)}`),
  getMandis: (crop, qty, base) => call(`/mandis?crop=${encodeURIComponent(crop)}&qty=${qty}&base=${base}`),
  askMandiAI: (p) => post("/ai/advise", p),
  suggestCounterOffer: (p) => post("/ai/negotiate", p),
  gradeCrop: (p) => post("/ai/grade", p),
  getConversations: () => call("/chat"),
  sendChatMessage: (id, p) => post(`/chat/${id}/messages`, p),
  updateOffer: (convId, msgId, status) =>
    call(`/chat/${convId}/offers/${msgId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }),
  getExpenses: () => call("/khata"),
  addExpense: (category, amount) => post("/khata", { category, amount }),
  deleteExpense: (id) => call(`/khata/${id}`, { method: "DELETE" }),
  getTractors: () => call("/tractors"),
  toggleTractorBooking: (id) => post(`/tractors/${id}/book`, {})
};