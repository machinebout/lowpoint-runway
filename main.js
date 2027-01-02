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
  const s = { cash: 0, start: "", cur: "", months: 24, alert: 6, cut: 20, rev: [], cost: [], gIn: 0, gOut: 0, once: [], scen: [] }, errors = [];
  String(src).split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim(), n = i + 1;
    if (!line || line.charAt(0) === "#" || line.indexOf("//") === 0) return;
    let m = /^(cash|opening|start|currency|months|alert|cut|revenue growth|cost growth)\s*:\s*(.+)$/i.exec(line);
    if (m) {
      const k = m[1].toLowerCase(), v = m[2].trim();
      if (k === "cash" || k === "opening") s.cash = num(v);
      else if (k === "start") { if (parseMonth(v)) s.start = v.replace(/-(\d)$/, "-0$1"); else errors.push(n + ": start must be a month like 2027-01"); }
      else if (k === "currency") s.cur = v;
      else if (k === "months") s.months = Math.min(120, Math.max(3, Math.round(num(v)) || 24));
      else if (k === "alert") s.alert = Math.max(0, num(v));
      else if (k === "cut") { const c = Math.round(num(v)); if (c >= 5 && c <= 100) s.cut = c; else errors.push(n + ": cut must be a percent from 5 to 100"); }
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

// What moves your runway: runway if you lose each revenue line, and if you cut each cost line by `cut` percent.
// Rows sorted from the biggest loss of runway to the biggest gain. Runway beyond the horizon counts as s.months.
function levers(s, cut) {
  const c = Math.max(5, Math.min(100, Math.round(num(cut)) || 20));
  const rw = (r) => (r.runway === null ? s.months : r.runway);
  const base = rw(project(s)), rows = [];
  s.rev.forEach((x, i) => {
    const r = project(Object.assign({}, s, { rev: s.rev.filter((y, j) => j !== i) }));
    rows.push({ kind: "risk", what: x.what || "Revenue " + (i + 1), amount: x.amount, runway: r.runway, months: rw(r), delta: rw(r) - base });
  });
  s.cost.forEach((x, i) => {
    const r = project(Object.assign({}, s, { cost: s.cost.map((y, j) => (j === i ? Object.assign({}, y, { amount: y.amount * (1 - c / 100) }) : y)) }));
    rows.push({ kind: "lever", what: x.what || "Cost " + (i + 1), amount: x.amount, runway: r.runway, months: rw(r), delta: rw(r) - base });
  });
  rows.sort((a, b) => a.delta - b.delta);
  const risks = rows.filter((x) => x.kind === "risk"), gains = rows.filter((x) => x.kind === "lever");
  return { cut: c, base: base, rows: rows, risk: risks.length ? risks[0] : null, lever: gains.length ? gains[gains.length - 1] : null };
}

function moText(v, s) { return v >= s.months ? "more than " + s.months + " months" : (Math.floor(v * 10) / 10).toFixed(1) + " months"; }

function leverHeadline(lv, s) {
  const out = [];
  if (lv.risk && lv.risk.delta < 0) out.push("Losing one revenue line can cut your runway to " + moText(lv.risk.months, s) + ".");
  else if (lv.risk) out.push("No single lost revenue line shortens your runway within " + s.months + " months.");
  if (lv.lever && lv.lever.delta > 0) out.push("Cutting one cost by " + lv.cut + "% can stretch it to " + moText(lv.lever.months, s) + ".");
  else if (lv.lever) out.push("No single " + lv.cut + "% cost cut changes your runway within " + s.months + " months.");
  return out.join(" ");
}

// Free: the headline. Pro: which lines, the whole table. Returns Markdown for Copy as Markdown.
function renderLevers(box, lv, s, cur, plugin) {
  if (!lv.rows.length) return "";
  const pro = !!(plugin && plugin.settings.pro);
  const sec = box.createDiv({ cls: "lr-levers" });
  sec.createEl("strong", { text: "What moves your runway" });
  sec.createSpan({ text: " " + leverHeadline(lv, s) });
  const head = ["Change", "Per month", "Runway", "Difference"];
  const rows = lv.rows.map((x) => [(x.kind === "risk" ? "Lose " : "Cut " + lv.cut + "%: ") + x.what, (x.kind === "risk" ? "revenue " : "cost ") + cur + fmt(x.amount), moText(x.months, s), (x.delta >= 0 ? "+" : "") + x.delta.toFixed(1) + " months"]);
  if (pro) {
    const t = sec.createEl("table", { cls: "lr-table" });
    const hr = t.createEl("thead").createEl("tr");
    head.forEach((h) => hr.createEl("th", { text: h }));
    const tb = t.createEl("tbody");
    rows.forEach((r, k) => { const tr = tb.createEl("tr", { cls: lv.rows[k].delta < 0 ? "lr-neg" : "" }); r.forEach((v) => tr.createEl("td", { text: v })); });
    sec.createDiv({ cls: "lr-note", text: "Each row changes one line only, from the first month. Change the cut with a line like cut: 10" });
  } else if (plugin) {
    const p = sec.createDiv({ cls: "lr-note" });
    p.appendText("Lowpoint Pro shows which revenue line is your biggest risk, which cost is your best lever, and the runway for every line. ");
    const a = p.createEl("a", { text: "See Pro", href: "#" });
    a.onclick = (e) => { e.preventDefault(); new ProModal(plugin.app, plugin).open(); };
  }
  return "**What moves your runway.** " + leverHeadline(lv, s) + "\n\n" + mdTable(head, rows) + "\n";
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


// ---- Lowpoint Pro (optional, paid): license check + Copy as Markdown + Export CSV ----
const PRO_PRODUCT_ID = "SwUTTnDUFGDDcmzZxdZ3Jw==";
const PRO_URL = "https://machinebout.gumroad.com/l/lowpoint-pro-obsidian";
const PRO_DEFAULTS = { licenseKey: "", pro: false };

async function verifyLicense(key) {
  const k = String(key || "").trim();
  if (!k) return { ok: false, msg: "Paste the license key from your receipt first." };
  try {
    const r = await obsidian.requestUrl({
      url: "https://api.gumroad.com/v2/licenses/verify",
      method: "POST",
      contentType: "application/x-www-form-urlencoded",
      body: "product_id=" + encodeURIComponent(PRO_PRODUCT_ID) + "&license_key=" + encodeURIComponent(k) + "&increment_uses_count=false",
      throw: false
    });
    let j = null;
    try { j = r.json; } catch (e) { j = null; }
    const p = j && j.purchase;
    if (j && j.success && p && !p.refunded && !p.chargebacked && !p.disputed) return { ok: true, msg: "Pro is on. Thank you!" };
    return { ok: false, msg: "This key was not accepted. Check it against your receipt email." };
  } catch (e) {
    return { ok: false, msg: "Could not reach the license check. Are you online?" };
  }
}

function mdTable(head, rows) {
  const esc = (v) => String(v).replace(/\|/g, "\\|");
  return ["| " + head.map(esc).join(" | ") + " |", "|" + head.map(() => " --- |").join(""), ...rows.map((r) => "| " + r.map(esc).join(" | ") + " |")].join("\n");
}

function csvText(head, rows) {
  const q = (v) => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return [head, ...rows].map((r) => r.map(q).join(",")).join("\n") + "\n";
}

class ProModal extends obsidian.Modal {
  constructor(app, plugin) { super(app); this.plugin = plugin; }
  onOpen() {
    const c = this.contentEl;
    c.createEl("h3", { text: "Lowpoint Pro" });
    c.createEl("p", { text: "In Lowpoint Runway, Pro shows the full What moves your runway table: which revenue line is your biggest risk, which cost is your best lever, and the runway for every line (set the cut with cut: 10)." });
    c.createEl("p", { text: "Pro also adds Copy as Markdown (summary and tables ready to paste into an update, email or review note) and Export CSV (opens in Excel or Google Sheets) under every Lowpoint block, plus 6 ready money notes. One license key, paid once, works in every Lowpoint plugin (Cash Flow, Runway, Break Even, MRR, Rate, Hire)." });
    const a = c.createEl("a", { text: "Get a license key (paid, US$12)", href: PRO_URL });
    a.setAttr("target", "_blank");
    c.createEl("p", { text: "Already have a key? Paste it here. It is checked once with Gumroad's license service; nothing else is sent." });
    const inp = c.createEl("input", { type: "text", placeholder: "License key" });
    inp.style.width = "100%";
    const msg = c.createDiv();
    const b = c.createEl("button", { text: "Verify", cls: "mod-cta" });
    b.onclick = async () => {
      msg.setText("Checking...");
      const r = await this.plugin.setLicense(inp.value);
      msg.setText(r.msg);
      if (r.ok) setTimeout(() => this.close(), 900);
    };
  }
  onClose() { this.contentEl.empty(); }
}

class ProSettingTab extends obsidian.PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const c = this.containerEl;
    c.empty();
    c.createEl("p", { text: "The calculator is free and complete. Lowpoint Pro (optional, paid once) adds the full What moves your runway table plus Copy as Markdown and Export CSV buttons under each block. Verifying a key sends it once to Gumroad's license service (api.gumroad.com); nothing else leaves your vault." });
    let val = this.plugin.settings.licenseKey;
    const st = new obsidian.Setting(c).setName("License key").setDesc(this.plugin.settings.pro ? "Pro is on." : "Not verified yet.")
      .addText((t) => t.setPlaceholder("License key").setValue(val).onChange((v) => { val = v; }))
      .addButton((b) => b.setButtonText("Verify").setCta().onClick(async () => {
        st.setDesc("Checking...");
        const r = await this.plugin.setLicense(val);
        st.setDesc(r.msg);
      }));
    new obsidian.Setting(c).setName("Get Lowpoint Pro").setDesc("US$12, one time, includes 6 ready money notes.")
      .addButton((b) => b.setButtonText("Open the page").onClick(() => window.open(PRO_URL)));
  }
}

function proBar(plugin, box, ctx, kind, getMd, getCsv) {
  if (!plugin) return;
  const bar = box.createDiv({ cls: "lp-pro-bar" });
  const tag = plugin.settings.pro ? "" : " (Pro)";
  const b1 = bar.createEl("button", { text: "Copy as Markdown" + tag });
  const b2 = bar.createEl("button", { text: "Export CSV" + tag });
  b1.onclick = async () => {
    if (!plugin.settings.pro) return new ProModal(plugin.app, plugin).open();
    await navigator.clipboard.writeText(getMd());
    new obsidian.Notice("Copied as Markdown.");
  };
  b2.onclick = async () => {
    if (!plugin.settings.pro) return new ProModal(plugin.app, plugin).open();
    const src = (ctx && ctx.sourcePath) || "Lowpoint.md";
    const base = src.replace(/\.md$/i, "");
    const d = new Date(), day = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const path = obsidian.normalizePath(base + " " + kind + " " + day + ".csv");
    const ex = plugin.app.vault.getAbstractFileByPath(path);
    if (ex instanceof obsidian.TFile) await plugin.app.vault.modify(ex, getCsv()); else await plugin.app.vault.create(path, getCsv());
    new obsidian.Notice("Saved " + path);
  };
}
// ---- end Lowpoint Pro ----

function render(src, el, ctx, plugin) {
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
  const leverMd = renderLevers(box, levers(s, s.cut), s, cur, plugin);
  proBar(plugin, box, ctx, "runway", () => {
    const out = ["**Runway: " + runwayText(base, s) + "** (as of " + label(base.months[0]) + ")", "", lines.join(" "), ""];
    if (scen.length) {
      const rr = [base].concat(scen.map((x) => x.r)), nn = ["Base case"].concat(scen.map((x) => x.name));
      out.push(mdTable(["Scenario", "Runway", "Cash runs out", "Break even"], rr.map((r, k) => [nn[k], runwayText(r, s), r.zeroMonth ? label(r.zeroMonth) : "not within " + s.months + " months", r.breakEven ? "month " + r.breakEven : "none"])), "");
    }
    if (leverMd) out.push(leverMd);
    out.push(mdTable(["Month", "Money in", "Money out", "Net", "Cash at end"], base.months.map((m, i) => [label(m), fmt(base.cashIn[i]), fmt(base.cashOut[i]), fmt(base.net[i]), fmt(base.close[i])])));
    return out.join("\n") + "\n";
  }, () => csvText(["Month", "Money in", "Money out", "Net", "Cash at end"], base.months.map((m, i) => [m, Math.round(base.cashIn[i]), Math.round(base.cashOut[i]), Math.round(base.net[i]), Math.round(base.close[i])])));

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
  "cut: 20",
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
    this.settings = Object.assign({}, PRO_DEFAULTS, await this.loadData());
    this.addSettingTab(new ProSettingTab(this.app, this));
    this.registerMarkdownCodeBlockProcessor("runway", (src, el, ctx) => render(src, el, ctx, this));
    this.addCommand({
      id: "insert-runway",
      name: "Insert a runway calculator",
      editorCallback: (editor) => editor.replaceSelection(template())
    });
  }
}

LowpointRunway.prototype.setLicense = async function (key) {
  const r = await verifyLicense(key);
  this.settings.licenseKey = String(key || "").trim();
  this.settings.pro = r.ok;
  await this.saveData(this.settings);
  return r;
};

module.exports = LowpointRunway;
module.exports._test = { levers: levers, leverHeadline: leverHeadline, renderLevers: renderLevers, mdTable: mdTable, csvText: csvText, verifyLicense: verifyLicense, parseBlock: parseBlock, project: project, template: template, addMonths: addMonths };
