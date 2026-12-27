// Reads a UC season results sheet (one tab per meet) into plain rows. No writes to the sheet, ever.
const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
export const isRelay = (n) => /\b3\s*x\s*400\b/i.test(n) || /\brelay\b|\b4\s*x\s*\w+|\b4x\w+|\bmedley\b|\b(?:shr|dmr|smr)\b/i.test(n);

export function csv(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map(clean));
}

export function tabsFromHtml(html) {
  const skip = new Set(["schedule", "names", "name", "roster", "template", "instructions", "settings", "data", "records review", "classes", "records sync log"]);
  const out = [];
  for (const m of html.matchAll(/items\.push\(\{name:\s*"((?:\\.|[^"])*)".*?gid:\s*"([0-9]+)"/gs)) {
    let name; try { name = JSON.parse(`"${m[1]}"`); } catch { name = m[1]; }
    name = clean(name);
    if (name && !skip.has(name.toLowerCase())) out.push({ gid: Number(m[2]), name });
  }
  return out;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
export function parseDate(v, start, end) {
  const s = clean(v).toLowerCase();
  let mo, d, y;
  let m = s.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*[-–]\s*\d{1,2})?(?:,?\s*(\d{4}))?/);
  if (m) { mo = MONTHS.indexOf(m[1]) + 1; d = Number(m[2]); y = m[3] ? Number(m[3]) : (mo >= 7 ? start : end); }
  else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/))) { mo = Number(m[1]); d = Number(m[2]); y = Number(m[3]); if (y < 100) y += 2000; }
  else return null;
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null;
  // "THURSDAY, MARCH 13th" with no year: if the number is one day off the weekday, the weekday wins (last year's heading reused)
  const w = s.match(/^(sun|mon|tue|wed|thu|fri|sat)/);
  if (w && !/\d{4}/.test(s)) {
    const off = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(w[1]) - t.getUTCDay();
    const step = off === -1 || off === 6 ? -1 : off === 1 || off === -6 ? 1 : 0;
    t.setUTCDate(t.getUTCDate() + step);
  }
  return t.toISOString().slice(0, 10);
}

// spring only: events that winter does not have, or that mean something else outdoors
function outdoorCode(raw) {
  const s = clean(raw).toLowerCase().replace(/\([^)]*\)/g, " ").replace(/\b([34])\s*x\s*/g, "$1x");
  if (isRelay(raw)) {
    if (/3x400/.test(s)) return "3x400H";
    if (/shuttle|\bshr\b/.test(s)) return "SHRO";
    if (/swedish/.test(s)) return "SWR";
    if (/sprint medley|\bsmr\b/.test(s)) return /\b800m?\b|short/.test(s) ? "SMR8" : "SMR";
    if (/mixed/.test(s)) return /4x400/.test(s) ? "MX4x400" : null;
    const m = s.match(/4x(1500|1600|100)\b/); if (m) return "4x" + m[1];
    return null;
  }
  if (/discus|^disc$/.test(s.trim())) return "DT"; if (/hammer/.test(s)) return "HT"; if (/decathlon/.test(s)) return "DEC"; if (/heptathlon/.test(s)) return "HEP";
  if (/\b100 dash\b/.test(s)) return "100"; if (/\b1[01]0 hurdles\b/.test(s)) return s.match(/1[01]0/)[0] + "H";
  const m = s.match(/\b(5000)\s*m?/) || s.match(/\b(5)k\b/); if (m) return "5000";
  return null;
}
const PEOPLE = { "long jump": ["LJR", ""], "triple jump": ["TJR", ""], "high jump": ["HJR", ""], "pole vault": ["PVR", ""], shot: ["SPR", "2"], discus: ["DTR", "2"], javelin: ["JTR", "2"] };
export function eventCode(raw, season) {
  const o = season === "outdoor" ? outdoorCode(raw) : null; if (o) return o;
  const s = clean(raw).toLowerCase().replace(/\([^)]*\)/g, " ").replace(/\s[-–—]\s.*$/, " ").replace(/4\s*x\s*/g, "4x");
  if (isRelay(raw)) {
    if (/shuttle|\bshr\b/.test(s)) return /(?<![.\d])5\s*(hurdles|shuttle)|^5\b/.test(raw.toLowerCase()) ? "SHR5" : "SHR4";
    if (/long jump/.test(s)) return "LJR"; if (/triple jump/.test(s)) return "TJR"; if (/high jump/.test(s)) return "HJR"; if (/pole vault/.test(s)) return "PVR";
    if (/shot/.test(s)) return null; // 2 or 3 person: set from the number of throwers
    if (/distance medley|\bdmr\b/.test(s)) return "DMR";
    if (/sprint medley|\bsmr\b/.test(s)) return /\b800m?\b/.test(s) ? "SMR8" : "SMR";
    const m = s.match(/4x(?:1\s*)?(mile|1600|800|400|200)/);
    return m ? "4x" + (m[1] === "mile" || m[1] === "1600" ? "Mile" : m[1]) : null;
  }
  for (const [k, c] of [["long jump", "LJ"], ["triple jump", "TJ"], ["high jump", "HJ"], ["pole vault", "PV"], ["shot put", "SP"], ["weight throw", "WT"], ["javelin", "JAV"], ["pentathlon", "PENT"]]) if (s.includes(k)) return c;
  const ab = s.match(/\b(lj|tj|hj|pv|sp|wt)\b/); if (ab) return ab[1].toUpperCase();
  if (/\b(2|two)[\s-]*mile/.test(s)) return "2Mi";
  if (/\bmile\b/.test(s)) return "1Mi";
  const m = s.match(/\b(\d{2,4})\s*(?:m\b|h\b|hh\b|meter|metre)/) || s.match(/\b(55|60|200|300|400|500|600|800|1000|1500|1600|3000|3200)\b/);
  if (!m) return null;
  return m[1] + (/hurdle|\d\s*hh?\b/.test(s) ? "H" : "");
}

const FIELD = new Set(["LJ", "TJ", "HJ", "PV", "SP", "WT", "JAV", "LJR", "TJR", "HJR", "PVR", "SPR2", "SPR3", "DT", "HT", "LJR3", "TJR3", "HJR3", "PVR3", "DTR2", "DTR3", "JTR2", "JTR3"]);
export function markValue(text, code, split = false, season = "indoor") {
  let t = clean(text).replace(/[’‘]/g, "'").replace(/[“”]/g, '"');
  if (season === "outdoor") {
    t = t.replace(/(\d)\s*½/, "$1.5").replace(/(\d)\s*¼/, "$1.25").replace(/(\d)\s*¾/, "$1.75");
    t = t.replace(/\s*\([+-]?\d+(\.\d+)?\)\s*$/, ""); // wind
    if (/^(LJ|TJ)R?3?$/.test(code) && /^\d{1,2}\.\d{2}$/.test(t)) t += "m"; // 6.93 typed for 6.93m
    if (FIELD.has(code) && /^\d{2,3}'?$/.test(t)) t = t.replace("'", "") + "-0"; // 46 typed for 46-0
    if (!FIELD.has(code)) {
      t = t.replace(/^(\d{1,2}),(\d{2})$/, "$1.$2").replace(/^(\d{1,2}):(\d{2}):(\d{2})$/, "$1:$2.$3"); // 11,68 and 1:01:02
      if (/^(100|200|100H|110H)$/.test(code)) t = t.replace(/^([12]\d):(\d{2})$/, "$1.$2"); // 15:05 typed for 15.05
    }
    if (/^(DEC|HEP)$/.test(code)) return /^\d{3,4}$/.test(t) ? Number(t) : null;
  }
  if (FIELD.has(code)) {
    let m = t.match(/^(\d{1,3})\s*(?:'\s*-?|-)\s*(\d{1,2}(?:\.\d+)?)?/) || t.match(/^(\d{1,3})\.(\d{2}(?:\.\d+)?)$/); // 38.06 or 31.02.25 typed for 38-6, 31-2.25
    if (m && Number(m[2] || 0) < 12) return +(Number(m[1]) * 12 + Number(m[2] || 0)).toFixed(2);
    m = t.match(/^(\d{1,2}\.\d{1,2})\s*m$/i);
    return m ? +(Math.floor(Number(m[1]) * 39.3701 * 4) / 4).toFixed(2) : null;
  }
  if (code === "PENT") { const m = t.match(/^\d{3,4}$/); return m ? Number(t) : null; }
  let m = t.match(/^(\d{1,2})\.([0-5]\d\.\d{1,3})$/); // 5.02.20 typed for 5:02.20
  if (m) return +(Number(m[1]) * 60 + Number(m[2])).toFixed(3);
  m = t.match(/^(?:(\d{1,3}):)?(\d{1,3}(?:\.\d+)?)(?![\d:])/);
  return m && (m[1] || split || (/^\d\d$/.test(t) && /^(200|300|400)$/.test(code)) || /\./.test(t)) ? +(Number(m[1] || 0) * 60 + Number(m[2])).toFixed(3) : null;
}

const status = (t) => { const m = clean(t).match(/^(DNS|DNF|DQ|FS|NH|NM|ND|SCR|NT|FOUL|F)$|^(DNS|DNF|DQ|NH|SCR)\b/i); if (!m) return null; const x = (m[1] || m[2]).toUpperCase(); return x === "F" ? "FOUL" : x; };
const fixMark = (v) => { if (/^-+$/.test(v)) return ""; const m = v.match(/^(\d{1,2}):(\d{2}):00$/); return m ? `${m[1]}.${m[2]}` : v; };
const placeOut = (col, note) => { for (const v of [col, note]) { const m = clean(v).match(/^T?-?(\d{1,3})(?:st|nd|rd|th)\b/i) || (v === col && clean(v).match(/^T?-?(\d{1,3})$/i)); if (m) return Number(m[1]); } return null; };
const DAYRE = /^(day \d+\b|(sun|mon|tues|wednes|thurs|fri|satur)day\b)/i;
const WD = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const placeOf = (col, note) => { if (/^\d+$/.test(col)) return Number(col); const m = clean(note).match(/^(\d{1,3})(?:st|nd|rd|th)\b/i); return m ? Number(m[1]) : null; };
const roundOf = (n) => /prelim|trial/i.test(n) ? "prelim" : /semi/i.test(n) ? "semi" : /final/i.test(n) ? "final" : null;

export function parseMeet(rows, { start, end, tab = "", season = "indoor" }) {
  const out = season === "outdoor";
  const at = (r, c) => (rows[r] && rows[r][c]) || "";
  const name = at(0, 0), venue = at(1, 0);
  let date = null;
  for (let r = 0; r < 6 && !date; r++) for (const c of rows[r] || []) { date = parseDate(c, start, end); if (date) break; }
  // a tab named 12/22 whose heading was copied from another meet: the tab name wins
  const tn = clean(tab).match(/^(\d{1,2})\/(\d{1,2})(?!\d|\s*[-–])/);
  if (tn) { const td = parseDate(`${tn[1]}/${tn[2]}/${Number(tn[1]) >= 7 ? start : end}`, start, end); if (td && td !== date) date = td; }
  const results = []; let block = 0;
  for (const [c0, side] of [[0, "M"], [5, "F"]]) {
    let gender = side, ev = null, day = date, legs = 0;
    for (let r = 3; r < rows.length; r++) {
      const [a, b, c, d] = [at(r, c0), at(r, c0 + 1), fixMark(at(r, c0 + 2)), at(r, c0 + 3)];
      if (/^(BOYS|GIRLS)$/i.test(a)) { gender = /^B/i.test(a) ? "M" : "F"; ev = null; continue; }
      if (/^-{3,}/.test(a)) continue;
      if (out) { // "DAY 2 - FRIDAY", "DAY 2" or "FRIDAY" with no date: count on from the first day of the meet
        const own = !c0 || rows.some((q, i) => i > 3 && DAYRE.test(clean(q[c0])));
        const src = DAYRE.test(a) && !b ? a : !own && DAYRE.test(at(r, 0)) && !at(r, 1) ? at(r, 0) : ""; // boys side heading stands for both
        if (src) {
          const n = src.match(/^day (\d+)\b/i), wd = src.match(/^(?:day \d+\s*-\s*)?(sun|mon|tues|wednes|thurs|fri|satur)day\b/i), t = new Date((date || "1970-01-01") + "T00:00:00Z");
          const full = n && n[1] === "1" ? date : parseDate(src, start, end);
          if (full) day = full;
          else if (date) { t.setUTCDate(t.getUTCDate() + (wd ? (WD.indexOf(wd[1].slice(0, 3).toLowerCase()) - t.getUTCDay() + 7) % 7 : Number(n[1]) - 1)); day = t.toISOString().slice(0, 10); }
          if (src === a || (!a && !b)) { ev = null; continue; }
        }
      }
      if (/^(mon|tues|wednes|thurs|fri|satur|sun)day\b/i.test(a) && !b) { day = parseDate(a, start, end) || day; ev = null; continue; }
      if (/^(name|scratch(ed)?)$/i.test(b)) continue;
      if (a && !b && !/^\d+$/.test(a)) {
        const next = at(r + 1, c0 + 1);
        // an event title counts with its "Name" row, or when results follow it directly
        const at1 = next ? r + 1 : r + 2;
        const bare = at(at1, c0 + 1) && a.length < 50 && (eventCode(a, season) || isRelay(a)) && /^\d/.test(at(at1, c0 + 2));
        if (/^name$/i.test(next) || bare) { ev = { text: a, code: eventCode(a, season), relay: isRelay(a), round: roundOf(a), block: ++block }; legs = 0; }
        continue;
      }
      if (!ev || (!b && !c && !d)) continue;
      if (!b && !ev.relay) continue;
      const label = /\brecord\b|all[- ]time|#\s*\d/i.test(b); // "NATIONAL RECORD" typed in the name column of the team row
      if (label && !ev.relay) continue;
      const kind = !ev.relay ? "individual" : b && !label ? "relay_leg" : "relay_team";
      results.push({ gender, event_text: ev.text, code: ev.code, round: ev.round, block: ev.block, kind, leg: kind === "relay_leg" ? ++legs : null,
        athlete: label ? null : b || null, place: (out ? placeOut : placeOf)(a, d), mark_text: c || null, mark_value: c ? markValue(c, ev.code, kind === "relay_leg", season) : null, status: status(c) || status(d), notes: (label ? [d, b].filter(Boolean).join(" · ") : d) || null, date: day, row: r + 1 });
    }
  }
  // "Mingo / Williams" on one leg: we don't know who ran, so it is kept as a note
  for (const x of results) if (x.kind === "relay_leg" && x.athlete && x.athlete.includes("/")) { x.notes = [x.athlete, x.notes].filter(Boolean).join(" · "); x.athlete = null; }
  // team time typed on the last runner's row
  const TEAM = { "4x200": 80, "4x400": 185, "4x800": 430, "4xMile": 900, SMR: 195, SMR8: 95, DMR: 560 };
  for (const b of new Set(results.filter((x) => x.kind !== "individual").map((x) => x.block))) {
    const g = results.filter((x) => x.block === b); if (g.some((x) => x.kind === "relay_team" && x.mark_text)) continue;
    const l = g[g.length - 1]; if (!l || !TEAM[l.code] || !(l.mark_value >= TEAM[l.code])) continue;
    results.push({ ...l, kind: "relay_team", leg: null, athlete: null }); l.mark_text = l.mark_value = l.place = l.notes = null;
  }
  // spring field relays: 2 or 3 people
  if (out) for (const x of results) if (isRelay(x.event_text)) for (const k in PEOPLE) if (x.event_text.toLowerCase().includes(k)) {
    const n = results.filter((y) => y.block === x.block && y.kind === "relay_leg").length;
    x.code = PEOPLE[k][0] + (n === 3 ? "3" : PEOPLE[k][1]); if (x.mark_text) x.mark_value = markValue(x.mark_text, x.code, false, season);
  }
  // shot put relays: 2 or 3 throwers
  for (const x of results) if (x.code === null && /shot/i.test(x.event_text) && isRelay(x.event_text)) {
    const n = results.filter((y) => y.block === x.block && y.kind === "relay_leg").length;
    x.code = n === 3 ? "SPR3" : "SPR2"; if (x.mark_text) x.mark_value = markValue(x.mark_text, x.code);
  }
  // a stray unnamed split above the relay's team time is not the team time
  // "Wyche, Maya"
  if (out) for (const x of results) if (x.athlete) x.athlete = x.athlete.replace(/^([^,]+), ([^,]+)$/, "$2 $1").replace(/-PIerre\b/, "-Pierre");
  const last = new Map(); for (const x of results) if (x.kind === "relay_team" && x.mark_value) last.set(x.block, Math.max(last.get(x.block) || 0, x.row));
  const keep = (x) => x.kind !== "relay_team" || !last.has(x.block) || x.row >= last.get(x.block) || !x.mark_text;
  return { name, venue, date, results: results.filter(keep).filter((x) => x.mark_text || x.status || x.kind === "relay_leg") };
}
