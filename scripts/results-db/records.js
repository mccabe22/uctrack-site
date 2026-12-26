// Reads the UC winter/spring track records sheets into plain rows. Never writes to the sheet.
const one = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
export function csv(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(one(cell)); cell = ""; }
    else if (c === "\n") { row.push(one(cell)); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell !== "" || row.length) { row.push(one(cell)); rows.push(row); }
  return rows;
}
const PERSON = { "long jump": "LJR", triple: "TJR", "high jump": "HJR", pole: "PVR", shot: "SPR", discus: "DTR", javelin: "JTR" };
function outdoor(e) {
  if (/swedish/.test(e)) return "SWR";
  if (/^3\s*x\s*400/.test(e)) return "3x400H";
  if (/shuttle/.test(e)) return "SHRO";
  if (/medley/.test(e)) return /sprint/.test(e) ? (/^800/.test(e) ? "SMR8" : "SMR") : "DMR";
  if (/relay/.test(e)) for (const k in PERSON) if (e.includes(k)) { const n = (e.match(/(\d) person/) || [])[1] || "2"; return PERSON[k] === "SPR" || PERSON[k] === "DTR" || PERSON[k] === "JTR" ? PERSON[k] + n : PERSON[k] + (n === "2" ? "" : n); }
  const m = e.match(/4x(100|1500|1600)\b/); if (m) return "4x" + m[1];
  if (/discus/.test(e)) return "DT"; if (/javelin/.test(e)) return /old/.test(e) ? "JAVO" : "JAV";
  if (/decath/.test(e)) return "DEC"; if (/heptath/.test(e)) return "HEP";
  if (/^5k$/.test(e)) return "5000";
  if (/400 meter hurdles.*youth/.test(e)) return "400HY";
  return null;
}
export function code(ev, season) {
  const e = ev.toLowerCase().replace(/4\s*x\s*/g, "4x");
  const o = season === "outdoor" ? outdoor(e) : null; if (o) return o;
  if (/shuttle/.test(e)) return /5 hurdles/.test(e) || /^5/.test(e) ? "SHR5" : "SHR4";
  if (/medley/.test(e)) return /sprint/.test(e) ? "SMR" : "DMR";
  let m = e.match(/4x(200|400|800|mile)/); if (m) return "4x" + (m[1] === "mile" ? "Mile" : m[1]);
  for (const [k, c] of [["long jump", "LJ"], ["triple", "TJ"], ["high jump", "HJ"], ["pole", "PV"], ["weight", "WT"], ["pentath", "PENT"], ["shot", "SP"]])
    if (e.includes(k)) return /relay/.test(e) ? c + "R" + (c === "SP" ? (e.match(/[23]/) || [""])[0] : "") : c;
  m = e.match(/^(\d+) (meter|mile)s?( hurdles)?/);
  return m ? m[1] + (m[2] === "mile" ? "Mi" : m[3] ? "H" : "") : null;
}
const iso = (y, m, d) => { y = Number(y); if (y < 100) y += 2000; const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === Number(d) ? t.toISOString().slice(0, 10) : null; };
export function dates(s) {
  let m = s.match(/^(\d+)\/(\d+)\/(\d+)$/); if (m) { const a = iso(m[3], +m[1], +m[2]); return [a, a]; }
  m = s.match(/^(\d+)\/(\d+)\s*-\s*(\d+)\/(\d+)$/); if (m) return [iso(m[4], +m[1], +m[2]), iso(m[4], +m[1], +m[3])];
  m = s.match(/^(\d+)\/(\d+)\s*-\s*(\d+)\/(\d+)\/(\d+)$/); if (m) return [iso(m[5], +m[1], +m[2]), iso(m[5], +m[3], +m[4])];
  return [null, null];
}
const CLS = { SENIOR: "Senior", JUNIOR: "Junior", SOPHOMORE: "Sophomore", SOPH: "Sophomore", FRESHMAN: "Freshman", FROSH: "Freshman" };
const filled = (r) => r.filter((c) => c).length;
const row = (o) => { const [a, b] = dates(o.date); return { cls: null, rank: null, meet: null, venue: null, ...o, d1: a, d2: b }; };

export function parseRecords(rows, kind, season = "indoor") {
  const R = rows.map((r) => { const x = r.slice(0, 7); while (x.length < 7) x.push(""); return x; });
  const out = [], unknown = new Set();
  // spring relay history: one line per relay (event, rank, year, mark, athletes)
  if (kind === "rel" && R.some((r) => r[0] === "EVENT" && r[1] === "RANK")) {
    R.forEach((r, i) => {
      if (!r[0] || !/^\d+$/.test(r[1]) || !r[3] || r[3] === "N/A") return;
      const c = code(r[0], season); if (!c) { unknown.add(r[0]); return; }
      out.push(row({ row: i + 1, list: "relay_history", code: c, rank: Number(r[1]), date: r[2], who: r[4], mark: r[3], meet: r[5] || null, venue: r[6] || null }));
    });
    return { rows: out, unknown: [...unknown] };
  }
  if (kind === "rec") {
    const h = R.findIndex((r) => r[0].toUpperCase() === "EVENT"); if (h < 0) return { rows: [], unknown: [] };
    const cols = R[h].map((c) => CLS[c.toUpperCase()] || null); let relay = false, i = h + 1;
    while (i < R.length) {
      const r = R[i];
      if (filled(r) === 1 && /RELAYS$/i.test(r[0])) { relay = true; i++; continue; }
      if (r[0].toUpperCase() === "RELAY") { relay = true; i++; continue; }
      if (!r[0] || /^(EVENT|RECORDS KEY)$/i.test(r[0]) || /^###/.test(r[1])) { i++; continue; }
      let j = i + 1; while (j < R.length && !R[j][0] && filled(R[j])) j++;
      const ev = code(r[0], season); if (!ev) unknown.add(r[0]);
      for (let c = 1; c < 6 && ev; c++) {
        if (!r[c] || r[c] === "N/A") continue;
        const sub = []; for (let k = i + 1; k < j; k++) if (R[k][c]) sub.push(R[k][c]);
        let who, date = "";
        if (sub.length && /^(19|20)\d\d(\s*\/\s*(19|20)\d\d)*$/.test(sub[sub.length - 1])) { date = sub.pop(); }
        if (relay) who = sub.join(", ").replace(/\s*,[\s,]*/g, ", ");
        else {
          const ys = []; who = sub.map((s) => { const m = s.match(/^(.*?)\s+((?:19|20)\d\d)$/); if (m) { ys.push(m[2]); return m[1]; } return s; }).join(" / ");
          if (!date && ys.length) date = ys.join(" / ");
        }
        out.push(row({ row: i + 1, list: "school_record", code: ev, cls: relay ? null : cols[c], who, mark: r[c], date }));
      }
      i = j;
    }
    return { rows: out, unknown: [...unknown] };
  }
  let ev = null, cls = null;
  R.forEach((x, i) => {
    const n = filled(x);
    if (n === 1 && x[0] && !/LISTS/i.test(x[0])) {
      if (CLS[x[0].toUpperCase()]) { cls = CLS[x[0].toUpperCase()]; return; }
      const c = code(x[0], season); if (c) { ev = c; cls = null; } else if (x[0].length > 5) { ev = null; unknown.add(x[0]); }
      return;
    }
    if (n < 3 || !ev) return;
    if (kind === "cls" && CLS[x[0].toUpperCase()]) cls = CLS[x[0].toUpperCase()];
    const [who, mark] = kind === "rel" ? [x[4], x[3]] : [x[3], x[4]];
    if (!mark || mark === "N/A" || who === "N/A" || (kind === "cls" && !cls)) return;
    out.push(row({ row: i + 1, list: { top: "top10", cls: "class_top10", rel: "relay_history" }[kind], code: ev, cls: kind === "cls" ? cls : null, rank: /^\d+$/.test(x[1]) ? Number(x[1]) : null, date: x[2], who, mark, meet: x[5] || null, venue: x[6] || null }));
  });
  return { rows: out, unknown: [...unknown] };
}
