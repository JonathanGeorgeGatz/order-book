/* The Order Book engine (Jonathan Gatz, Episode 58). Pure functions: no page, no storage, no clock.
   Money is whole cents. Dates are real calendar dates kept as "YYYY-MM-DD". */
(function (root) {
  "use strict";
  const pad = (n) => String(n).padStart(2, "0");

  // A date is real only if it survives a round trip: 2026-02-30 would roll into March, so it is refused.
  function parseDate(s) {
    if (typeof s !== "string") return null;
    s = s.trim();
    let y, m, d, k;
    if ((k = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) { y = +k[1]; m = +k[2]; d = +k[3]; }
    else if ((k = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) { m = +k[1]; d = +k[2]; y = +k[3]; }
    else return null;
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
    return y + "-" + pad(m) + "-" + pad(d);
  }
  const dayNum = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const addDays = (iso, n) => { const t = new Date((dayNum(iso) + n) * 86400000); return t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate()); };
  const weekday = (iso) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(dayNum(iso) * 86400000).getUTCDay()];

  // "$1,234.50" / "95" / "72.5" -> cents. Anything finer than a cent (12.345) or not a number is refused.
  function parseMoney(v) {
    if (typeof v === "number") v = String(v);
    if (typeof v !== "string") return null;
    const s = v.trim().replace(/^\$/, "").replace(/,/g, "");
    const k = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
    if (!k) return null;
    return Number(k[1]) * 100 + Number((k[2] || "").padEnd(2, "0"));
  }
  const money = (c) => "$" + (Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const paid = (o) => (o.payments || []).reduce((a, p) => a + p.cents, 0);
  // What's left on one order. Never negative: money past the price is "paid over".
  function balance(o) {
    const p = paid(o), left = o.price - p;
    return { price: o.price, paid: p, due: Math.max(0, left), over: Math.max(0, -left) };
  }
  // Two payments of the same amount on the same day look like a double charge or a double entry.
  function twice(o) {
    const seen = new Set();
    for (const p of o.payments || []) { const k = p.cents + "@" + (p.date || ""); if (seen.has(k)) return true; seen.add(k); }
    return false;
  }

  // The board: past due first, then today, this week (the next six days), later. Sorted by the real date.
  function board(orders, today) {
    const weekEnd = addDays(today, 6);
    const open = orders.filter((o) => o.status === "open");
    const byDate = (a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : (a.seq || 0) - (b.seq || 0));
    const g = { pastDue: [], today: [], week: [], later: [] };
    for (const o of open.slice().sort(byDate)) {
      if (o.due < today) g.pastDue.push(o);
      else if (o.due === today) g.today.push(o);
      else if (o.due <= weekEnd) g.week.push(o);
      else g.later.push(o);
    }
    let toCollect = 0, paidIn = 0, over = [];
    for (const o of open) {
      const b = balance(o);
      paidIn += b.paid;
      if (o.due <= weekEnd) toCollect += b.due;
      if (b.over > 0) over.push(o);
    }
    const refunds = orders.filter((o) => o.status === "cancelled" && paid(o) > 0);
    return { groups: g, order: [...g.pastDue, ...g.today, ...g.week, ...g.later], toCollectThisWeek: toCollect, paidIn, paidOver: over, cancelledHoldingMoney: refunds };
  }

  // One sentence of arithmetic for an order.
  function mathLine(o) {
    const b = balance(o), d = (c) => (c / 100).toFixed(2);
    if (b.over > 0) return `${d(b.price)} − ${d(b.paid)} paid = paid over by ${d(b.over)}`;
    if (b.due === 0) return `${d(b.price)} − ${d(b.paid)} paid = paid in full`;
    return `${d(b.price)} − ${d(b.paid)} paid = ${d(b.due)} due ${weekday(o.due)}`;
  }

  // Split one pasted line: tabs (from a spreadsheet) or commas, with "quoted, values" kept whole.
  function cells(line) {
    if (line.includes("\t")) return line.split("\t").map((x) => x.trim());
    const out = []; let cur = "", q = false;
    for (const ch of line) {
      if (ch === '"') q = !q;
      else if (ch === "," && !q) { out.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    out.push(cur.trim()); return out;
  }
  // Import a pasted list (customer, item, due, price, paid). A row that can't be read is set aside and counted, never guessed.
  function parseRows(text) {
    const orders = [], setAside = [];
    const lines = String(text || "").split(/\r?\n/);
    lines.forEach((line, i) => {
      if (!line.trim()) return;
      const f = cells(line);
      if (i === 0 && /customer/i.test(f[0] || "")) return;
      const row = i + 1;
      if (f.length < 4) { setAside.push({ row, line, reason: "not enough columns" }); return; }
      const [customer, item, dueRaw, priceRaw, paidRaw] = f;
      const due = parseDate(dueRaw), price = parseMoney(priceRaw), pd = paidRaw === undefined || paidRaw === "" ? 0 : parseMoney(paidRaw);
      if (!customer) { setAside.push({ row, line, reason: "no customer" }); return; }
      if (!due) { setAside.push({ row, line, reason: `"${dueRaw}" isn't a real date` }); return; }
      if (price === null) { setAside.push({ row, line, reason: `price "${priceRaw}" isn't an amount` }); return; }
      if (pd === null) { setAside.push({ row, line, reason: `paid "${paidRaw}" isn't an amount` }); return; }
      orders.push({ customer, item: item || "", due, price, payments: pd ? [{ cents: pd, date: null }] : [], status: "open" });
    });
    return { orders, setAside };
  }

  const api = { parseDate, parseMoney, money, addDays, weekday, paid, balance, twice, board, mathLine, parseRows };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.OrderEngine = api;
})(typeof self !== "undefined" ? self : this);
