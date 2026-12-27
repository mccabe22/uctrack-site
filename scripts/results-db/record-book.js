// Lays a record book tab out from the database: the page's order and headings (layout) plus the list entries.
// bookRows() gives plain rows in the shape src/lib/records.js already knows how to draw.
const CLS = ["", "", "Senior", "Junior", "Sophomore", "Freshman"]; // matrix columns 2-5
const byRank = (a, b) => (a.rank ?? 1e6) - (b.rank ?? 1e6) || a.row - b.row;
const pairs = (n) => { const o = []; for (let i = 0; i < n.length; i += 2) o.push(n.slice(i, i + 2).join(", ")); return o; };

export function bookRows(kind, layout, entries) {
  const of = (code, cls) => entries.filter((e) => e.code === code && (cls === undefined || (e.cls || null) === (cls || null))).sort(byRank);
  const out = layout.top.map((r) => [...r]);
  for (const s of layout.items) {
    if (s.raw) { out.push([...s.raw]); continue; }
    if (kind === "rec" || kind === "xrec") {
      const cells = [1, 2, 3, 4, 5].map((c) => {
        const code = s.codes[c]; if (!code) return null;
        const e = s.relay ? of(code)[c - 1] : of(code, c === 1 ? null : CLS[c])[0]; if (!e) return null; // tied relay records sit side by side
        const names = s.relay ? String(e.who || "").split(/\s*,\s*/).filter(Boolean) : null;
        return { mark: e.mark, lines: s.relay ? (names.length > 2 ? pairs(names) : names.length ? [names.join(", ")] : []) : [e.who || ""], date: e.date || "" };
      });
      if (!cells.some(Boolean)) continue;
      const na = (c) => (s.na || []).includes(c + 1) ? "N/A" : "";
      const n = Math.max(1, ...cells.map((c) => (c ? c.lines.length : 0)));
      out.push([s.h, ...cells.map((c, i) => (c ? c.mark : na(i)))]);
      if (s.relay) { // each relay column: its name lines, then its year
        const col = cells.map((c) => (c ? [...c.lines, c.date].filter(Boolean) : []));
        for (let i = 0; i < Math.max(...col.map((x) => x.length)); i++) out.push(["", ...col.map((x) => x[i] || "")]);
      } else {
        for (let i = 0; i < n; i++) out.push(["", ...cells.map((c, k) => (c ? c.lines[i] || "" : na(k)))]);
        out.push(["", ...cells.map((c, k) => (c ? c.date : na(k)))]);
      }
      continue;
    }
    if (kind === "flat") { for (const e of of(s.code)) out.push([s.h, String(e.rank ?? ""), e.date, e.mark, e.who, e.meet || "", e.venue || ""]); continue; }
    if (kind === "xavg") {
      const list = of(s.code, s.cls || null); if (!list.length) continue;
      list.forEach((e, i) => out.push([s.side[i] || "", e.date, e.mark, e.who, e.meet || ""]));
      for (let i = list.length; i < s.side.length; i++) if (s.side[i]) out.push([s.side[i], "", "", "", ""]);
      out.push([]);
      continue;
    }
    // top 10, by class, relay history
    out.push([s.h]);
    for (const cls of kind === "cls" ? ["Senior", "Junior", "Sophomore", "Freshman"] : [undefined]) {
      of(s.code, cls).forEach((e, i) => {
        const head = i === 0 && cls ? cls : "";
        out.push(kind === "rel" ? ["", String(e.rank ?? ""), e.date, e.mark, e.who, e.meet || "", e.venue || ""] : [head, String(e.rank ?? ""), e.date, e.who, e.mark, e.meet || "", e.venue || ""]);
      });
      // open places shown as N/A, as on the original lists
      const have = of(s.code, cls).length, want = (s.pad || {})[cls || "all"] || 0;
      for (let i = have; i < want; i++) out.push([i === 0 && cls ? cls : "", String(i + 1), ...Array(5).fill("N/A")]);
    }
    out.push([]);
  }
  return out;
}

// Reads the layout once from the original Sheet rows and the entries parsed from them.
export function layoutOf(kind, rows, entries) {
  const at = (r, c) => String(rows[r]?.[c] ?? "").trim(), full = (r) => (rows[r] || []).filter((x) => String(x).trim()).length;
  const top = [], items = [], used = new Set();
  const codes = (r) => { const o = {}; for (const e of entries.filter((x) => x.row === r + 1)) { const c = e.cls ? CLS.indexOf(e.cls) : 1; o[c] = e.code; } return o; };
  if (kind === "rec" || kind === "xrec") {
    let i = 0, relay = false; const h = rows.findIndex((r) => /^(EVENT|COURSE)$/i.test(String(r[0]).trim()));
    let last = h; if (kind === "rec") rows.forEach((r, k) => { if (/^EVENT$/i.test(String(r[0]).trim())) last = k; });
    for (; i <= last; i++) top.push(rows[i]);
    while (i < rows.length) {
      const c = codes(i);
      if (Object.keys(c).length) {
        const na = [1, 2, 3, 4, 5].filter((k) => at(i, k) === "N/A"); const it = { h: at(i, 0), codes: c }; if (na.length) it.na = na; if (relay) it.relay = true;
        if (kind === "xrec") { const base = c[1] || c[2] || c[3] || c[4]; if (base) for (let k = 1; k < 5; k++) c[k] = c[k] || base; if (base && !c[5]) c[5] = base; } else for (let k = 1; k < 6; k++) c[k] = c[k] || Object.values(c)[0];
        items.push(it); i++; while (i < rows.length && !at(i, 0) && full(i)) i++; continue;
      }
      if (/RELAYS$/i.test(at(i, 0)) || at(i, 0).toUpperCase() === "RELAY") relay = true;
      if (full(i)) items.push({ raw: rows[i] });
      i++;
    }
    return { top, items };
  }
  if (kind === "xavg") {
    let i = 0; const seen = {};
    while (i < rows.length) {
      const e = entries.find((x) => x.row === i + 1);
      let j = i; while (j < rows.length && full(j)) j++;
      if (j === i) { i++; continue; }
      const block = entries.filter((x) => x.row > i && x.row <= j);
      if (!block.length) { for (let k = i; k < j; k++) items.push({ raw: rows[k] }); items.push({ raw: [] }); i = j; continue; }
      if (!entries.some((x) => x.row === i + 1)) { items.push({ raw: rows[i] }); i++; continue; }
      items.push({ code: block[0].code, cls: block[0].cls || null, side: rows.slice(i, j).map((r) => String(r[0] || "").trim()) }); i = j;
    }
    return { top, items };
  }
  const flat = kind === "rel" && rows.some((r) => r[0] === "EVENT" && r[1] === "RANK");
  if (flat) { const h = rows.findIndex((r) => r[0] === "EVENT"); top.push(...rows.slice(0, h + 1)); for (const e of entries) if (!used.has(e.code)) { used.add(e.code); items.push({ h: at(e.row - 1, 0), code: e.code }); } return { flat: true, top, items }; }
  top.push(rows[0]); let cur = null;
  let cls = null;
  rows.forEach((r, k) => {
    if (k && full(k) === 1 && at(k, 0) && !/^(Senior|Junior|Soph|Fresh|Frosh)/i.test(at(k, 0))) { cur = { h: at(k, 0), code: null }; items.push(cur); cls = null; return; }
    if (/^(Senior|Junior|Soph|Fresh|Frosh)/i.test(at(k, 0))) cls = { s: "Senior", j: "Junior", o: "Sophomore", f: "Freshman" }[/^so/i.test(at(k, 0)) ? "o" : at(k, 0)[0].toLowerCase()];
    if (cur && /^\d+$/.test(at(k, 1)) && (at(k, 3) || at(k, 4))) { const key = kind === "cls" ? cls : "all"; cur.n = cur.n || {}; cur.n[key] = (cur.n[key] || 0) + 1; if (at(k, 3) === "N/A") (cur.pad = cur.pad || {})[key] = cur.n[key]; }
    const e = entries.find((x) => x.row === k + 1); if (e && cur && !cur.code) cur.code = e.code;
  });
  return { top, items: items.filter((x) => x.code).map(({ n, ...x }) => x) };
}
