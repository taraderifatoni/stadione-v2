// Fake PostgREST for local testing only. Seeds realistic venues/courts/slots/bookings. Read-only. Never touches production.
const http = require("http");
const wib = new Date(Date.now() + 7 * 3600e3);
const day = (n) => new Date(wib.getTime() + n * 86400e3).toISOString().slice(0, 10);
const D = process.env.TEST_DATE || day(3);
const ago = (min) => new Date(Date.now() - min * 60e3).toISOString();
const venues = [
  ["v1", "Lapangan Futsal Surabaya", "Surabaya", ["booking"]],
  ["v2", "Kenari Football Area", "Yogyakarta", ["booking"]],
  ["v3", "Basket Hall Jakarta", "Jakarta Selatan", ["booking"]],
  ["v4", "Mini Soccer Sleman", "Yogyakarta", ["booking"]],
  ["v5", "Iron Gym Jakarta", "Jakarta Selatan", ["booking", "membership"]],
].map(([id, name, city, doms]) => ({ id, name, slug: id, city, status: "active", active_domains: doms, created_at: "2026-01-01T00:00:00Z" }));
const courts = [["c1","v1"],["c2","v1"],["c3","v2"],["c4","v3"],["c5","v3"],["c6","v4"],["c7","v5"]].map(([id, venue_id]) => ({ id, venue_id, is_active: true }));
const slots = courts.map((c) => ({ id: "s-" + c.id, court_id: c.id, split_index: 0 }));
const bk = (id, cid, start, end, status, created) => ({ id, court_slot_id: "s-" + cid, booking_date: D, start_time: start, end_time: end, status, created_at: created || ago(5) });
const bookings = [
  // v1: both courts fully taken 19:00-20:00 (paid + confirmed) => v1 NOT available at 19:00
  bk("b1","c1","19:00:00","20:00:00","paid"), bk("b2","c2","18:30:00","20:30:00","confirmed"),
  // v2: only court taken by a FRESH pending hold at 19:00 => not available
  bk("b3","c3","19:00:00","20:00:00","pending", ago(5)),
  // v3: c4 taken, c5 free => available
  bk("b4","c4","19:00:00","21:00:00","paid"),
  // v4: stale pending (45 min old, > 30 min hold) => ignored => available
  bk("b5","c6","19:00:00","20:00:00","pending", ago(45)),
  // v5: cancelled booking => ignored => available
  bk("b6","c7","19:00:00","20:00:00","cancelled"),
];
const pricing = [["c1",100000],["c2",120000],["c3",100000],["c4",150000],["c5",150000],["c6",90000],["c7",80000]].map(([court_id, base_price]) => ({ court_id, base_price, is_active: true }));
const tables = { venues, courts, court_slots: slots, bookings, pricing_rules: pricing };
function match(row, key, val) {
  if (["select", "order", "limit", "offset"].includes(key)) return true;
  const m = val.match(/^(eq|in|neq)\.(.*)$/); if (!m) return true;
  const cell = String(row[key]);
  if (m[1] === "eq") return cell === m[2];
  if (m[1] === "neq") return cell !== m[2];
  const list = m[2].replace(/^\(|\)$/g, "").split(",").map((s) => s.replace(/^"|"$/g, ""));
  return list.includes(cell);
}
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x"); const t = u.pathname.replace("/rest/v1/", "");
  res.setHeader("content-type", "application/json");
  if (req.method !== "GET" && req.method !== "HEAD") { console.log("BLOCKED write", req.method, u.pathname); res.end("[]"); return; }
  if (!tables[t]) { res.end("[]"); return; }
  let rows = tables[t].filter((r) => [...u.searchParams].every(([k, v]) => match(r, k, v)));
  const ord = u.searchParams.get("order"); if (ord) { const [k, d] = ord.split("."); rows = [...rows].sort((a, b) => (a[k] > b[k] ? 1 : -1) * (d === "desc" ? -1 : 1)); }
  const accept = req.headers["accept"] || "";
  res.end(JSON.stringify(accept.includes("vnd.pgrst.object") ? rows[0] || null : rows));
}).listen(3199, "127.0.0.1", () => console.log("fake supabase on 3199, TEST_DATE=" + D));
