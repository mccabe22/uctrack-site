// Turns one season, as stored in the database, into the schedule + results list shown on the site (past seasons, and the current one when it lives in the database).
// Used by the database's "season" function (live pages) and by scripts/save-seasons.mjs (saved copies).
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
const ord = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const tidy = (s) => String(s ?? "").replace(/\b(\d{1,3}(?:st|nd|rd|th))\s+pl\.?(?=\W|$)/gi, "$1").trim();
const STATUS = { DNS: "DNS", DNF: "DNF", DQ: "DQ", FS: "False Start", NH: "NH", NM: "No Mark", ND: "ND", SCR: "Scratch", NT: "No Time", FOUL: "Foul" };
const QUAL = new Set(["NB", "NB Prov.", "NB Frosh", "NB Frosh Prov.", "AR"]);
const note = (s) => String(s).split(" \u00b7 ").map((p) => QUAL.has(p.trim()) ? `<span class="uc-qual">${esc(p.trim())}</span>` : esc(p)).join(" \u00b7 ");
const td = (label, html, cls = "") => `<td${cls ? ` class="${cls}"` : ""} data-label="${label}">${html}</td>`;
const mark = (r) => r.mark || STATUS[r.status] || r.status || "";

// place, name, small line, mark, notes
function cells(r, xc) {
  if (r.c) { const [p, n, m, t] = r.c; return { p, n, small: "", m, t }; }
  let t = tidy(r.notes), small = "";
  if (xc) {
    t = t.replace(/ \| /g, " \u00b7 ");
    const pr = t.match(/^PR(?: \([^)]*\))?(?= \u00b7 |$)/);
    if (pr) { small = pr[0]; t = t.slice(pr[0].length).replace(/^ \u00b7 /, ""); }
    return { p: r.place ?? "", n: r.name, small, m: mark(r), t };
  }
  if (r.place != null && !/^T?-?\d+(st|nd|rd|th)?\b/i.test(t)) t = ord(r.place) + (t ? " - " + t : "");
  return { p: "", n: r.name, small, m: mark(r), t };
}

function event(e, xc) {
  const relay = e.relay, m = relay ? "Split / Mark" : "Result";
  let h = xc
    ? `<section class="uc-xc-native-event"><div class="uc-xc-native-event-head"><div><h6>${esc(e.name)}</h6>${e.em ? `<em>${esc(e.em)}</em>` : ""}</div>${e.time ? `<span>${esc(e.time)}</span>` : ""}</div>`
    : `<section class="uc-xc-native-event uc-spring-native-event${relay ? " uc-spring-native-event--relay" : ""}"><div class="uc-xc-native-event-head"><div><h6>${esc(e.name)}</h6></div>${e.time ? `<span class="uc-event-time">${esc(e.time)}</span>` : ""}</div>`;
  if (e.rows.length) {
    h += `<div class="uc-xc-native-table-wrap"><table class="uc-xc-native-table ${xc ? "uc-xc-results-table" : "uc-spring-native-table"}"><thead><tr>${(xc ? ["Pl.", "Athlete", "Result", "Splits"] : ["Athlete", m, "Notes / Splits"]).map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>`;
    for (const r of e.rows) {
      const c = cells(r, xc), who = `<strong>${esc(c.n)}</strong>${c.small ? `<small class="uc-xc-native-athlete-note">${esc(c.small)}</small>` : ""}`;
      h += "<tr>" + (xc
        ? td("Place", esc(c.p)) + td("Athlete", who) + td("Result", `<strong>${esc(c.m)}</strong>`) + td("Splits", esc(c.t))
        : td("Athlete", who) + td(m, `<strong>${esc(c.m)}</strong>`, c.m ? "" : "is-empty") + td("Notes / Splits", `<span>${note(c.t)}</span>`, c.t ? "" : "is-empty")) + "</tr>";
    }
    h += "</tbody></table></div>";
  }
  for (const t of e.teams) h += `<div class="uc-spring-native-team-result"><span>Team Result</span><strong>${esc(t[0])}</strong><em>${note(t[1])}</em></div>`;
  return h + "</section>";
}

// "2027-04-09" -> "Friday, April 9"
const dayName = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

// A database-first meet: its events arrive in order, each with its results (or, before results, its entries).
function dbEvents(meet) {
  return meet.events.map((ev) => {
    const e = { g: ev.g, name: ev.name, time: ev.time, relay: ev.relay, date: ev.date || "", rows: [], teams: [], em: "" };
    for (const r of ev.rows) {
      if (r.kind === "relay_team") e.teams.push([mark(r), cells({ ...r, mark: "" }, false).t]);
      else if (r.kind === "team") e.em = [e.em, tidy(r.notes)].filter(Boolean).join(" \u00b7 ");
      else e.rows.push(r);
    }
    return e;
  }).filter((e) => e.rows.length || e.teams.length);
}

function bySide(out, xc, pdf = () => "") {
  return ["M", "F"].map((g) => { const b = out.filter((e) => e.g === g).map((e) => event(e, xc)).join("") + pdf(g); return b && `<div class="uc-xc-native-team"><h5>${g === "M" ? "BOYS" : "GIRLS"}</h5>${b}</div>`; }).filter(Boolean);
}

// One meet: results rows grouped by event, plus the page-only details kept with the meet.
function sides(meet, xc) {
  if (meet.events) {
    const evs = dbEvents(meet), dates = [...new Set(evs.map((e) => e.date))].sort();
    if (dates.length < 2) return bySide(evs, xc);
    // multi-day meet: one block per competition day (events without a date first)
    return dates.map((d) => { const b = bySide(evs.filter((e) => e.date === d), xc);
      return `<div class="uc-meet-day" style="grid-column:1/-1">${d ? `<h5 class="uc-meet-day-title" style="margin:6px 0 10px">${esc(dayName(d))}</h5>` : ""}<div class="uc-xc-native-team-grid${b.length === 1 ? " uc-spring-native-team-grid--single" : ""}">${b.join("")}</div></div>`; });
  }
  const x = meet.extra || {}, own = String(meet.gid), groups = new Map();
  for (const r of [...meet.results].sort((a, b) => a.gid - b.gid || a.row - b.row || (a.leg ?? 99) - (b.leg ?? 99) || a.id - b.id)) {
    const k = (String(r.gid) === own ? "" : r.gid + ":") + r.gender + r.block;
    if (!groups.has(k)) groups.set(k, { k, g: r.gender, name: r.event, relay: false, rows: [], teams: [], em: "", at: r.row });
    const e = groups.get(k);
    if (r.kind === "relay_team") { e.relay = true; e.teams.push([mark(r), cells({ ...r, mark: "" }, false).t]); }
    else if (r.kind === "team") e.em = [e.em, cells({ ...r, place: null }, true)].map((v) => typeof v === "string" ? v : [v.small, v.t].filter(Boolean).join(" \u00b7 ")).filter(Boolean).join(" \u00b7 ");
    else { if (r.kind === "relay_leg") e.relay = true; e.rows.push(r); }
  }
  const out = [...groups.values()];
  for (const [k, v] of Object.entries(x.ev || {})) {
    const e = groups.get(k); if (!e) continue;
    if (v.time) e.time = v.time; if (v.em && !e.em) e.em = v.em;
    if (v.team && !e.teams.length) e.teams.push(v.team);
    for (const t of [...(v.text || [])].reverse()) { let i = e.rows.findIndex((r) => r.row > t.after); if (i < 0) i = e.rows.length; e.rows.splice(i, 0, { c: t.c }); }
  }
  // events listed with no results (names only)
  for (const t of x.tev || []) {
    const e = { k: "", g: t.g, name: t.h, relay: t.relay, rows: t.rows.map((c) => ({ c })), teams: t.team ? [t.team] : [], em: t.em || "", time: t.time };
    let i = t.after ? out.findIndex((o) => o.k === t.after) + 1 : out.findIndex((o) => o.g === t.g);
    while (i > 0 && i < out.length && out[i].k === "") i++;
    out.splice(i < 0 ? out.length : i, 0, e);
  }
  const pdf = (g) => ((x.pdf || {})[g] || []).filter((u) => /^\//.test(u)).map((u) => `<a class="uc-xc-native-source-link" href="${esc(u)}" target="_blank" rel="noopener">Original PDF</a>`).join("");
  return bySide(out, xc, pdf);
}

// results = at least one mark or status; entries = names only; idle = nothing yet
function state(m) {
  if (!m.events) return null;
  const rows = m.events.flatMap((e) => e.rows);
  return rows.some((r) => !r.entry && (r.mark || r.status)) ? "results" : rows.length ? "entries" : "idle";
}

export function renderSeason({ season, meets, current }) {
  const xc = season === "xc";
  let h = `<div class="uc-xc-native-list${xc ? "" : " uc-spring-native-list"}">`;
  for (const m of meets) {
    const s = sides(m, xc), st = state(m);
    const names = st ? st === "entries" : !m.results.length && !JSON.stringify(m.extra?.tev || []).match(/"\d/); // names only, no marks
    const badge = !current ? "" : st === "results" || (!st && s.length && !names) ? '<span class="uc-xc-native-status uc-xc-native-status--results">Results Posted</span>'
      : s.length ? '<span class="uc-xc-native-status uc-xc-native-status--entries">Entries Posted</span>' : '<span class="uc-xc-native-status">Upcoming</span>';
    h += `<article class="uc-xc-native-meet"><div class="uc-xc-native-meet-main"><div class="uc-xc-native-date">${esc(m.date)}</div><div><h5>${esc(m.name)}</h5><div class="uc-xc-native-meta">${m.meta.filter((x) => !/^(n\/a|tbd)$/i.test(String(x).trim())).map((x) => `<span>${esc(x)}</span>`).join("")}</div></div>${badge}</div>`;
    if (s.length) h += `<details class="uc-xc-native-toggle${xc ? "" : " uc-spring-native-toggle"}${names ? " uc-xc-native-toggle--entries" : ""}"><summary>${names ? "View Entries" : "View Meet Results"}</summary><div class="uc-xc-native-results-panel${xc ? "" : " uc-spring-native-results-panel"}"><div class="uc-xc-native-results-intro"><div></div>${m.note ? `<b>${esc(m.note)}</b>` : ""}</div><div class="uc-xc-native-team-grid${s.length === 1 ? " uc-spring-native-team-grid--single" : ""}">${s.join("")}</div></div></details>`;
    else h += `<div class="uc-meet-bar">${current ? "Upcoming" : "No Results"}</div>`;
    h += "</article>";
  }
  return h + "</div>";
}
