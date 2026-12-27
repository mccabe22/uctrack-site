// Reads the cross country records sheet: courses instead of events. Never writes to the sheet.
const PLACES = [["holmdel", "HOLMDEL"], ["warinanco", "WARINANCO"], ["oak ridge", "OAKRIDGE"], ["bowdoin", "BOWDOIN"], ["glendoveer", "GLENDOVEER"], ["greystone", "GREYSTONE"], ["goddard", "GODDARD"], ["cortlandt", "VCP"], ["ocean county", "OCP"], ["lehigh", "LEHIGH"], ["sayreville", "SAYREVILLE"], ["freedom", "FREEDOM"], ["rahway", "RAHWAY"], ["horseshoe", "HORSESHOE"], ["huntsville", "HUNTSVILLE"], ["thompson", "THOMPSON"], ["great park", "GREATPARK"], ["pole green", "POLEGREEN"], ["portland meadows", "PORTLAND"], ["pleasant valley", "PLEASANTVALLEY"], ["bucks mill", "BUCKSMILL"], ["six flags", "SIXFLAGS"], ["sanfordville", "SANFORDVILLE"]];
const place = (s) => { const t = s.toLowerCase(); const p = PLACES.find(([k]) => t.includes(k)); return p ? p[1] : null; };
export function distance(s) {
  const t = s.toLowerCase();
  let m = t.match(/(\d(?:\.\d+)?)\s*mi/); if (m) return m[1].replace(/\.0$/, "") + "MI";
  m = t.match(/\b(5000|5150|5250|3200|4000|1600|2500|3000|2655)\b/); if (m) return m[1] === "5000" ? "5K" : m[1] === "3000" ? "3K" : m[1];
  m = t.match(/\b(\d)\s*k\b/); return m ? m[1] + "K" : null;
}
const TIME = /^(\d{1,2}:\d\d(?:\.\d+)?)/;
const COLS = [null, "Senior", "Junior", "Sophomore", "Freshman"];
export function parseXc(rows, kind) {
  const R = rows.map((r) => { const x = r.slice(0, 7); while (x.length < 7) x.push(""); return x; });
  const out = [], unknown = new Set();
  if (kind === "xrec") {
    R.forEach((r, i) => {
      if (!r[0] || !r.slice(1, 6).some((c) => TIME.test(c))) return;
      const p = place(r[0]), d = distance(r[0].replace(/\(Freshman race.*?\)/i, "")); if (!p || !d) { unknown.add(r[0]); return; }
      const frosh = !r.slice(2, 6).some(Boolean); // the freshman courses have one column
      const fr = (r[0].match(/\(Freshman race:(.*?)\)/i) || [])[1];
      for (let c = 1; c < 6; c++) {
        if (!TIME.test(r[c])) continue;
        const cls = frosh ? "Freshman" : COLS[c - 1];
        out.push({ row: i + 1, list: "school_record", code: p + "-" + (cls === "Freshman" && fr ? distance(fr) : d), cls, rank: 1, who: (R[i + 1] || [])[c] || "", mark: r[c], date: (R[i + 2] || [])[c] || "", meet: null, venue: null, d1: null, d2: null });
      }
    });
    return { rows: out, unknown: [...unknown] };
  }
  // team averages: blocks of rows; course and distance are typed down the first column
  let i = 0, last = null;
  const iso = (s) => { const m = s.match(/^(\d+)\/(\d+)\/(\d{4})$/); return m ? `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}` : null; };
  while (i < R.length) {
    if (!iso(R[i][1])) { if (/ PARK|COURSE,/.test(R[i][0]) && place(R[i][0])) last = place(R[i][0]); i++; continue; }
    let j = i; while (j < R.length && (iso(R[j][1]) || (R[j][0] && !R[j][1] && !/,/.test(R[j][0]) && R[j][0] !== R[j][0].toUpperCase()) || (R[j][0] && distance(R[j][0])))) j++;
    const label = R.slice(i, j).map((r) => r[0]).join(" ");
    const p = place(label) || last, d = distance(label) || "5K";
    if (!p) unknown.add(label); else {
      let n = 0; const b = R.slice(i, j).filter((r) => iso(r[1]) && TIME.test(r[2]));
      const v = (r) => { const [m, s] = r[2].match(TIME)[1].split(":"); return +m * 60 + +s; };
      R.slice(i, j).forEach((r, k) => { if (!iso(r[1]) || !TIME.test(r[2])) return; n++;
        out.push({ row: i + k + 1, list: "team_average", code: `${p}-${d}-TEAM`, cls: /frosh|fresh/i.test(label) ? "Freshman" : null, rank: 1 + b.filter((q) => v(q) < v(r)).length, who: r[3], mark: r[2], date: r[1], meet: r[4] || null, venue: null, d1: iso(r[1]), d2: iso(r[1]) }); });
    }
    last = null; i = Math.max(j, i + 1);
  }
  return { rows: out, unknown: [...unknown] };
}
