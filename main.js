"use strict";
// Lowpoint Runway: cash runway, burn rate and what if scenarios from a ```runway code block in any note.
const obsidian = require("obsidian");

const SVGNS = "http://www.w3.org/2000/svg";

function num(v) { if (typeof v === "number") return isFinite(v) ? v : 0; const x = parseFloat(String(v == null ? "" : v).replace(/[,\s%]/g, "")); return isFinite(x) ? x : 0; }
function pct(v) { return num(v) / 100; }
function thisMonth() { const n = new Date(); return n.getFullYear() + "-" + String(n.getMonth() + 1).padStart(2, "0"); }
function parseMonth(s) { const m = /^(\d{4})-(\d{1,2})$/.exec(String(s || "").trim()); return m && +m[2] >= 1 && +m[2] <= 12 ? { y: +m[1], m: +m[2] } : null; }
function addMonths(start, k) { const p = parseMonth(start), t = p.y * 12 + (p.m - 1) + k; return Math.floor(t / 12) + "-" + String(t % 12 + 1).padStart(2, "0"); }
function monthIndex(start, s) { const a = parseMonth(start), b = parseMonth(s); if (!a || !b) return null; return (b.y * 12 + b.m) - (a.y * 12 + a.m); }
function label(ym) { const p = parseMonth(ym); return p ? new Date(Date.UTC(p.y, p.m - 1, 1)).toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" }) : ""; }

// Block syntax, one item per line:
//   cash: 120000   start: 2027-01   currency: USD   months: 24   alert: 6
//   revenue | 18000 | Subscriptions          (monthly money in, repeatable)
//   cost | 26000 | Salaries                  (monthly money out, repeatable)
//   revenue growth: 4%     cost growth: 1%   (per month)
//   once in | 2027-06 | 50000 | Grant         once out | 2027-03 | 12000 | Laptops
//   scenario | Cut costs 20% | cost -20%
//   scenario | Raise 150k in month 6 | cash +150000 month 6
function parseBlock(src) {
  const s = { cash: 0, start: "", cur: "", months: 24, alert: 6, rev: [], cost: [], gIn: 0, gOut: 0, once: [], scen: [] }, errors = [];
  String(src).split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim(), n = i + 1;
    if (!line || line.charAt(0) === "#" || line.indexOf("//") === 0) return;
    let m = /^(cash|opening|start|currency|months|alert|revenue growth|cost growth)\s*:\s*(.+)$/i.exec(line);
    if (m) {
      const k = m[1].toLowerCase(), v = m[2].trim();
      if (k === "cash" || k === "opening") s.cash = num(v);
      else if (k === "start") { if (parseMonth(v)) s.start = v.replace(/-(\d)$/, "-0$1"); else errors.push(n + ": start must be a month like 2027-01"); }
      else if (k === "currency") s.cur = v;
      else if (k === "months") s.months = Math.min(120, Math.max(3, Math.round(num(v)) || 24));
      else if (k === "alert") s.alert = Math.max(0, num(v));
      else if (k === "revenue growth") s.gIn = pct(v);
      else s.gOut = pct(v);
      return;
    }
    const parts = line.split("|").map((x) => x.trim()), head = parts[0].toLowerCase();
    if (head === "revenue" || head === "cost") {
      if (!num(parts[1])) { errors.push(n + ": expected " + head + " | amount per month | name"); return; }
      (head === "revenue" ? s.rev : s.cost).push({ amount: num(parts[1]), what: parts[2] || "" });
      return;
    }
    m = /^once\s+(in|out)$/.exec(head);
    if (m) {
      if (!parseMonth(parts[1]) || !num(parts[2])) { errors.push(n + ": expected once " + m[1] + " | month (2027-06) | amount | name"); return; }
      s.once.push({ dir: m[1], month: parts[1], amount: num(parts[2]), what: parts[3] || "" });
      return;
    }
    if (head === "scenario") {
      const changes = [], bad = [];
      (parts[2] || "").split(/[,;]/).map((x) => x.trim()).filter(Boolean).forEach((c) => {
        const q = /^(revenue|cost|cash)\s*([+-]\s*[\d,.]+)\s*(%)?(?:\s+(?:from\s+)?month\s+(\d+))?$/i.exec(c);
        if (!q) { bad.push(c); return; }
        changes.push({ what: q[1].toLowerCase(), value: num(q[2].replace(/\s/g, "")), percent: !!q[3], from: q[4] ? Math.max(1, parseInt(q[4], 10)) : 1 });
      });
      if (!parts[1] || !changes.length || bad.length) { errors.push(n + ": expected scenario | name | cost -20%, revenue +3000 from month 4, cash +100000 month 6" + (bad.length ? " (not understood: " + bad.join(", ").slice(0, 40) + ")" : "")); return; }
      s.scen.push({ name: parts[1], changes: changes });
      return;
    }
    errors.push(n + ": not understood: " + line.slice(0, 60));
  });
  if (!s.start) s.start = thisMonth();
  return { state: s, errors: errors };
}

function sum(a) { return a.reduce((t, x) => t + x.amount, 0); }

// Month by month projection. changes come from a scenario (or none for the base case).
function project(s, changes) {
  changes = changes || [];
  const r = { months: [], cashIn: [], cashOut: [], net: [], close: [], runway: null, zeroMonth: null, breakEven: null };
  const baseIn = sum(s.rev), baseOut = sum(s.cost);
  let cash = s.cash;
  for (let i = 0; i < s.months; i++) {
    const ym = addMonths(s.start, i);
    let inn = baseIn * Math.pow(1 + s.gIn, i), out = baseOut * Math.pow(1 + s.gOut, i), extra = 0;
    changes.forEach((c) => {
      if (i + 1 < c.from) return;
      if (c.what === "cash") { if (i + 1 === c.from) extra += c.value; return; }
      if (c.what === "revenue") inn = c.percent ? inn * (1 + c.value / 100) : inn + c.value;
      else out = c.percent ? out * (1 + c.value / 100) : out + c.value;
    });
    const recIn = Math.max(0, inn), recOut = Math.max(0, out);
    s.once.forEach((o) => {
      let k = monthIndex(s.start, o.month); if (k === null) return; if (k < 0) k = 0;
      if (k === i) { if (o.dir === "in") inn += o.amount; else out += o.amount; }
    });
    inn = Math.max(0, inn); out = Math.max(0, out);
    const open = cash;
    cash = cash + extra + inn - out;
    r.months.push(ym); r.cashIn.push(inn + extra); r.cashOut.push(out); r.net.push(inn + extra - out); r.close.push(cash);
    if (r.breakEven === null && recIn >= recOut && recOut > 0) r.breakEven = i + 1;
    if (r.runway === null && cash < 0) {
      const burn = out - inn - extra, start = open;
      r.runway = start <= 0 ? i : i + Math.min(1, Math.max(0, start / (burn || 1)));
      r.zeroMonth = ym;
    }
  }
  r.burnNow = r.cashOut[0] - (r.cashIn[0]);
  return r;
}

function fmt(n) { const v = Math.round(n); return (v < 0 ? "-" : "") + Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
function runwayText(r, s) { return r.runway === null ? "more than " + s.months + " months" : (Math.floor(r.runway * 10) / 10).toFixed(1) + " months"; }

function svg(tag, attrs, parent) {
  const e = document.createElementNS(SVGNS, tag);
  Object.keys(attrs).forEach((k) => e.setAttribute(k, String(attrs[k])));
  if (parent) parent.appendChild(e);
  return e;
}

function drawChart(el, base, scen) {
  const w = 640, h = 190, pad = 10, n = base.close.length;
  const all = base.close.concat([0]); scen.forEach((x) => all.push.apply(all, x.r.close));
  const max = Math.max.apply(null, all), min = Math.min.apply(null, all), span = (max - min) || 1;
  const x = (i) => pad + (w - 2 * pad) * (n === 1 ? 0 : i / (n - 1)), y = (v) => pad + (h - 2 * pad) * (1 - (v - min) / span);
  const s = svg("svg", { viewBox: "0 0 " + w + " " + h, class: "lr-chart", role: "img", "aria-label": "Cash at the end of each month" }, el);
  if (min < 0) svg("rect", { x: 0, y: y(0), width: w, height: Math.max(0, h - y(0)), class: "lr-danger" }, s);
  svg("line", { x1: 0, x2: w, y1: y(0), y2: y(0), class: "lr-zero" }, s);
  scen.forEach((sc, k) => svg("polyline", { points: sc.r.close.map((v, i) => x(i) + "," + y(v)).join(" "), class: "lr-line lr-s" + (k % 4) }, s));
  svg("polyline", { points: base.close.map((v, i) => x(i) + "," + y(v)).join(" "), class: "lr-line lr-base" }, s);
}

function render(src, el) {
  const p = parseBlock(src), s = p.state, base = project(s), cur = s.cur ? s.cur + " " : "";
  const box = el.createDiv({ cls: "lr-box" });
  const head = box.createDiv({ cls: "lr-summary" });
  const big = head.createDiv({ cls: "lr-big" });
  big.createSpan({ cls: "lr-num" + (base.runway !== null && base.runway < s.alert ? " lr-alert" : ""), text: runwayText(base, s) });
  big.createSpan({ text: " of runway" });
  const lines = [];
  lines.push(base.burnNow > 0 ? "Net burn in " + label(base.months[0]) + ": " + cur + fmt(base.burnNow) + " a month." : "No net burn in " + label(base.months[0]) + ": you take in " + cur + fmt(-base.burnNow) + " more than you spend.");
  lines.push(base.zeroMonth ? "Cash runs out in " + label(base.zeroMonth) + "." : "Cash stays above zero for all " + s.months + " months shown.");
  lines.push(base.breakEven ? "Break even (monthly revenue covers monthly costs) in month " + base.breakEven + ", " + label(base.months[base.breakEven - 1]) + "." : "No break even month within " + s.months + " months.");
  if (base.runway !== null && base.runway < s.alert) lines.push("That is under your alert of " + s.alert + " months.");
  head.createDiv({ cls: "lr-lines", text: lines.join(" ") });
  const scen = s.scen.map((x) => ({ name: x.name, r: project(s, x.changes) }));
  drawChart(box, base, scen);
  if (scen.length) {
    const lg = box.createDiv({ cls: "lr-legend" });
    lg.createSpan({ cls: "lr-key lr-kbase", text: "Base case" });
    scen.forEach((x, k) => lg.createSpan({ cls: "lr-key lr-k" + (k % 4), text: x.name }));
    const t = box.createEl("table", { cls: "lr-table lr-scen" });
    const hr = t.createEl("thead").createEl("tr");
    ["Scenario", "Runway", "Cash runs out", "Break even", "Change"].forEach((h) => hr.createEl("th", { text: h }));
    const tb = t.createEl("tbody");
    const row = (name, r) => {
      const d = (r.runway === null ? s.months : r.runway) - (base.runway === null ? s.months : base.runway);
      const tr = tb.createEl("tr");
      [name, runwayText(r, s), r.zeroMonth ? label(r.zeroMonth) : "not within " + s.months + " months", r.breakEven ? "month " + r.breakEven : "none", r === base ? "" : (d >= 0 ? "+" : "") + d.toFixed(1) + " months"]
        .forEach((v) => tr.createEl("td", { text: v }));
    };
    row("Base case", base);
    scen.forEach((x) => row(x.name, x.r));
  }
  const det = box.createEl("details", { cls: "lr-details" });
  det.createEl("summary", { text: "Month by month" });
  const t = det.createEl("table", { cls: "lr-table" });
  const hr = t.createEl("thead").createEl("tr");
  ["Month", "Money in", "Money out", "Net", "Cash at end"].forEach((h) => hr.createEl("th", { text: h }));
  const tb = t.createEl("tbody");
  for (let i = 0; i < base.months.length; i++) {
    const tr = tb.createEl("tr", { cls: base.close[i] < 0 ? "lr-neg" : "" });
    [label(base.months[i]), fmt(base.cashIn[i]), fmt(base.cashOut[i]), fmt(base.net[i]), fmt(base.close[i])].forEach((v) => tr.createEl("td", { text: v }));
  }
  box.createDiv({ cls: "lr-note", text: "Runway counts whole months plus the part of the month the remaining cash covers. Growth rates compound monthly." });
  if (p.errors.length) {
    const er = box.createDiv({ cls: "lr-errors" });
    er.createEl("strong", { text: "Lines skipped" });
    p.errors.forEach((x) => er.createDiv({ text: "Line " + x }));
  }
}

const TEMPLATE = [
  "```runway",
  "cash: 90000",
  "start: START",
  "currency: USD",
  "alert: 6",
  "# money in every month: revenue | amount | name",
  "revenue | 14000 | Subscriptions",
  "revenue | 4000 | Consulting",
  "# money out every month: cost | amount | name",
  "cost | 26000 | Salaries",
  "cost | 3500 | Rent and software",
  "revenue growth: 2%",
  "cost growth: 1%",
  "# one off items: once in / once out | month | amount | name",
  "once out | M2 | 9000 | Laptops",
  "once in | M5 | 15000 | Grant",
  "# what if: scenario | name | changes",
  "scenario | Cut costs 15% | cost -15%",
  "scenario | Lose the consulting client | revenue -4000 from month 3",
  "scenario | Raise 150k in month 6 | cash +150000 month 6",
  "```",
  ""
].join("\n");

function template() {
  const s = thisMonth();
  return TEMPLATE.replace("START", s).replace(/M(\d+)/g, (m, d) => addMonths(s, parseInt(d, 10) - 1));
}

class LowpointRunway extends obsidian.Plugin {
  async onload() {
    this.registerMarkdownCodeBlockProcessor("runway", (src, el) => render(src, el));
    this.addCommand({
      id: "insert-runway",
      name: "Insert a runway calculator",
      editorCallback: (editor) => editor.replaceSelection(template())
    });
  }
}

module.exports = LowpointRunway;
module.exports._test = { parseBlock: parseBlock, project: project, template: template, addMonths: addMonths };
