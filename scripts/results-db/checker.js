// Records checker: finds results that belong on a record or Top 10 list, and works out what approving one changes.
// Plain functions, no database or network. Used by the "check-records" and "approve" functions and by the tests.
//
// result:  {season, gender, code, kind, block, leg, aid, name, mark, val, status, notes, date, meet, venue, meetId, event, evKind}
// entry:   {id, tab, season, gender, list, code, cls, rank, who, aids, mark, val, date, d, meet, venue, row}   (list = list_type)
const CLASSES = ["Senior", "Junior", "Sophomore", "Freshman"];
const TABS = { indoor: { M: "b", F: "g" }, outdoor: { M: "sb", F: "sg" } };
export const tabOf = (season, gender, list) => season === "xc"
  ? `xc_${gender === "M" ? "b" : "g"}_${list === "team_average" ? "avg" : "rec"}`
  : `${TABS[season][gender]}_${{ top10: "top", class_top10: "cls", relay_history: "rel", school_record: "rec" }[list]}`;
const pc = (r) => r.kind === "individual" ? r.code : r.evKind === "relay_field" ? (r.code.startsWith("JTR") ? "JAV" : r.code.slice(0, 2)) : null;
const isField = (code, evKind) => evKind === "field" || evKind === "relay_field" || evKind === "multi" || /^(LJ|TJ|HJ|PV|SP|WT|DT|JAV|HT|PENT|HEP|DEC)/.test(code);
const better = (a, b, field) => field ? a > b + 1e-6 : a < b - 1e-6;
const same = (a, b) => Math.abs(a - b) < 1e-6;
const EXCLUDE = /time trial|scrimmage/i;

export function seasonYear(d) { return Number(d.slice(0, 4)) + (Number(d.slice(5, 7)) >= 9 ? 1 : 0); }
export function classOf(grad, d) { const i = grad ? grad - seasonYear(d) : -1; return i >= 0 && i <= 3 ? CLASSES[i] : null; }
const usDate = (d) => `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}`;

export function markText(r, code) {
  const evField = isField(code, r.evKind); let t;
  if (/^(PENT|HEP|DEC)$/.test(code)) t = String(Math.round(r.val));
  else if (evField) { const ft = Math.floor(r.val / 12 + 1e-9); t = `${ft}' ${(r.val - ft * 12).toFixed(2).padStart(5, "0")}"`; }
  else { const m = String(r.mark).match(/^[\d:.]+/); t = m ? m[0] : String(r.mark); if (r.season !== "xc" && /\.\d$/.test(t)) t += "0"; } // the Sheet drops a last zero: 7.2 is 7.20
  const w = String(r.notes || "").match(/wind-aided(?:\s*\(([+-]?\d+\.\d+)\))?/i);
  return w ? `${t} (${w[1] ? (/^[+-]/.test(w[1]) ? w[1] : "+" + w[1]) : "w"})` : t;
}

/** Hand times never count: a meet timed to the tenth, or a time with no decimal. A lone 7.2 at an automatic meet is 7.20. */
function handTimed(r, hand) { return r.season !== "xc" && !isField(r.code, r.evKind) && (hand.has(r.meetId) || /^[\d:]+$/.test(String(r.mark).trim())); }
const tenth = (r) => r.season !== "xc" && !isField(r.code, r.evKind) && /\.\d$/.test(String(r.mark).trim());
export function handMeets(results) {
  const n = new Map();
  for (const r of results) if (r.kind === "individual" && r.evKind === "run" && r.season !== "xc" && r.val != null) { const c = n.get(r.meetId) || [0, 0]; c[0]++; if (/\.\d$|\.\d0\D*$/.test(r.mark) || !/\./.test(r.mark)) c[1]++; n.set(r.meetId, c); }
  return new Set([...n].filter(([, c]) => c[0] >= 4 && c[1] / c[0] >= 0.6).map(([k]) => k));
}

const saysHurdles = (ev) => /51\.5/.test(ev || "") || /(?<![.\d])[45]\s*-?\s*hurdles?\b/i.test(ev || "");

/** Things worth checking: one per athlete mark, relay, or team average. */
export function candidates(results, grads) {
  const hand = handMeets(results), out = [], blocks = new Map(), auto = new Set(results.filter((r) => /\.\d\d/.test(r.mark || "") && /^(run|relay_run)$/.test(r.evKind)).map((r) => r.meetId));
  const roster = new Map(); for (const r of results) if (r.season === "xc" && r.name) { const k = r.gender + (r.name.split(" ").slice(1).join(" ") || r.name); if (!roster.has(k)) roster.set(k, new Set()); roster.get(k).add(r.name); }
  for (const r of results) {
    if (EXCLUDE.test(r.meet || "") || EXCLUDE.test(r.event || "")) continue;
    const k = `${r.meetId}|${r.gender}|${r.block}`; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(r);
    const code = pc(r);
    if (code && r.name && r.val != null && !r.status) out.push({ type: "mark", season: r.season, gender: r.gender, code, aid: r.aid, who: r.name, cls: classOf(grads[r.aid], r.date), val: r.val, mark: markText({ ...r, code }, code), date: usDate(r.date), d: r.date, meet: r.meet, venue: r.venue || "", field: isField(code, r.evKind), hand: handTimed({ ...r, code }, hand), event: r.event, notes: r.notes || "", warn: tenth({ ...r, code }) && !auto.has(r.meetId) ? ["The time is to the tenth. If it was hand timed, say no."] : [] });
  }
  for (const rows of blocks.values()) {
    const team = rows.filter((r) => r.kind === "relay_team" && r.val != null && !r.status), legs = rows.filter((r) => r.kind === "relay_leg").sort((a, b) => (a.leg ?? 0) - (b.leg ?? 0));
    // field relays and the 3x400 hurdles are often entered with no team line: add the athletes up
    const l0 = legs[0], need = l0 && (l0.evKind === "relay_field" ? (/3$/.test(l0.code || "") ? 3 : 2) : l0.code === "3x400H" ? 3 : 0);
    if (!team.length && need && legs.length === need && legs.every((l) => l.val != null && !l.status) && l0.season === "outdoor") {
      const val = Math.round(legs.reduce((s, l) => s + Number(l.val), 0) * 100) / 100, m = Math.floor(val / 60);
      team.push({ ...l0, kind: "relay_team", leg: null, aid: null, name: null, notes: "", val, mark: l0.code === "3x400H" ? `${m}:${(val - m * 60).toFixed(2).padStart(5, "0")}` : "", added: true });
    }
    for (const r of team) {
      const field = isField(r.code || "", r.evKind); if (!r.code) continue;
      const want = field ? (/3$/.test(r.code) ? 3 : 2) : r.code === "3x400H" ? 3 : 4, notes = [];
      if (legs.length !== want || legs.some((l) => !l.name)) notes.push(`${legs.length} of ${want} names are in the results. Check who ran.`);
      const c = { type: "relay", season: r.season, gender: r.gender, code: r.code, aid: null, aids: legs.map((l) => l.aid), who: legs.map((l) => l.name || "?").join(" / "), cls: null, val: r.val, mark: markText(r, r.code), date: usDate(r.date), d: r.date, meet: r.meet, venue: r.venue || "", field, hand: handTimed(r, hand), event: r.event, notes: r.notes || "", warn: r.added ? [...notes, "There is no team total in the results, so I added the athletes' marks."] : notes, added: r.added || undefined };
      // winter shuttle hurdles have a 4-hurdle list and a 5-hurdle list: when the heading doesn't say which, ask about both
      if (r.season === "indoor" && /^SHR[45]$/.test(r.code) && !saysHurdles(r.event)) for (const n of [4, 5]) out.push({ ...c, code: "SHR" + n, warn: [...c.warn, `The heading doesn't say 4 or 5 hurdles. Say yes only if this was the ${n}-hurdle race.`] });
      else out.push(c);
    }
    // cross country varsity team average: the first five
    const x = rows.filter((r) => r.season === "xc" && r.kind === "individual" && r.val != null && !r.status && r.code);
    if (x.length >= 5 && !/\b(jv|frosh|fresh|soph|novice|junior|senior|open)/i.test(x[0].event)) {
      const five = [...x].sort((a, b) => a.val - b.val).slice(0, 5), v = five.reduce((s, r) => s + r.val, 0) / 5, last = (n) => n.split(" ").slice(1).join(" ") || n;
      const names = five.map((r) => (roster.get(r.gender + last(r.name)) || new Set()).size > 1 ? `${r.name.slice(0, 2)}. ${last(r.name)}` : last(r.name)); // two Kaisers on the team: "Ca. Kaiser"
      const c = Math.round(v * 100) / 100, m = Math.floor(c / 60);
      out.push({ type: "team", season: "xc", gender: x[0].gender, code: x[0].code + "-TEAM", aid: null, who: names.join("/"), cls: null, val: c, mark: `${m}:${(c - m * 60).toFixed(2).padStart(5, "0")}`, date: usDate(x[0].date), d: x[0].date, meet: x[0].meet, venue: x[0].venue || "", field: false, hand: false, event: x[0].event, notes: "" });
    }
  }
  return out;
}

const listsFor = (c) => c.type === "team" ? [["team_average", null]] : c.type === "relay" ? [["relay_history", null], ["school_record", null]]
  : c.season === "xc" ? [["school_record", null], ["school_record", c.cls]] : [["top10", null], ["class_top10", c.cls], ["school_record", null], ["school_record", c.cls]];

/** The entries of one list, best first. */
export function listRows(entries, c, list, cls) {
  const tab = tabOf(c.season, c.gender, list);
  return entries.filter((e) => e.tab === tab && e.code === c.code && (e.cls || null) === (cls || null)).sort((a, b) => (c.field ? b.val - a.val : a.val - b.val) || (a.rank ?? 99) - (b.rank ?? 99) || a.row - b.row);
}
const owns = (e, c) => c.aid != null && (e.aids || []).includes(c.aid) || String(e.who || "").split(/\s+\/\s+/).some((n) => n.toLowerCase() === c.who.toLowerCase());
const near = (a, b) => a && b && Math.abs(Date.parse(a) - Date.parse(b)) <= 3 * 864e5;

/** Where a mark lands on every list it can be on. has(tab, code, cls) says whether that list exists on the page. */
export function place(c, entries, has) {
  const hits = [];
  for (const [list, cls] of listsFor(c)) {
    if ((list === "class_top10" || (list === "school_record" && cls)) && !cls) continue;
    if (c.type === "mark" && list === "class_top10" && !c.cls) continue;
    if (!has(tabOf(c.season, c.gender, list), c.code, cls)) continue;
    const rows = listRows(entries, c, list, cls);
    if (list === "school_record") {
      const top = rows[0];
      if (!top) { hits.push({ list, cls, rank: 1, record: true, tie: false, old: "" }); continue; }
      if (better(c.val, top.val, c.field)) hits.push({ list, cls, rank: 1, record: true, tie: false, old: `${top.who} ${top.mark} (${top.date})`, symbol: /[*#@]/.test(top.mark) });
      else if (same(c.val, top.val) && !rows.some((e) => same(e.val, c.val) && (c.type === "relay" ? String(e.date) === c.d.slice(0, 4) || near(e.d, c.d) : owns(e, c)))) hits.push({ list, cls, rank: 1, record: true, tie: true, old: `${top.who} ${top.mark} (${top.date})` });
      continue;
    }
    if (c.type !== "mark" && rows.some((e) => Math.abs(e.val - c.val) < (c.type === "team" ? 1.01 : 0.011) && (near(e.d, c.d) || (!e.d && String(e.date).includes(c.d.slice(0, 4)))))) continue; // already there
    const own = c.type === "mark" ? rows.find((e) => owns(e, c)) : null;
    if (own && !better(c.val, own.val, c.field)) continue;
    const others = rows.filter((e) => e !== own), rank = 1 + others.filter((e) => better(e.val, c.val, c.field)).length;
    if (rank > 10) continue;
    hits.push({ list, cls, rank, tie: others.some((e) => same(e.val, c.val)), old: own ? own.mark : "", size: others.length });
  }
  return hits;
}

/** Entries after the mark goes on the lists it earned. Returns the new full set and the changes to make. */
export function add(c, hits, entries, id = "new") {
  const drop = new Set(), ins = [], rank = new Map();
  for (const h of hits) {
    const rows = listRows(entries, c, h.list, h.cls), tab = tabOf(c.season, c.gender, h.list);
    const base = { tab, season: c.season, gender: c.gender, list: h.list, code: c.code, cls: h.cls || null, who: c.who, aids: c.aid != null ? [c.aid] : c.aids || [], mark: c.mark, val: c.val, date: c.date, d: c.d, meet: c.meet, venue: c.venue, row: 1 + Math.max(0, ...rows.map((e) => e.row)) };
    if (h.list === "school_record") {
      base.who = c.type === "relay" ? c.who.replace(/ \/ /g, ", ") : c.who; base.date = c.d.slice(0, 4); base.d = null; base.meet = null; base.venue = null; base.rank = c.season === "xc" ? 1 : null;
      const top = rows[0];
      if (h.tie && top && c.type === "mark") { base.who = `${top.who} / ${c.who}`; base.date = top.date === base.date ? top.date : `${top.date} / ${base.date}`; base.mark = top.mark; base.aids = [...(top.aids || []), c.aid]; }
      if (top) base.row = top.row;
      if (!(h.tie && c.type === "relay")) rows.forEach((e) => drop.add(e)); else base.row = top.row + 0.5;
      ins.push(base); continue;
    }
    const keep = rows.filter((e) => !(c.type === "mark" && owns(e, c)));
    keep.push(base); keep.sort((a, b) => (c.field ? b.val - a.val : a.val - b.val) || (a === base) - (b === base) || a.row - b.row);
    let last = null, r = 0; const cap = h.list === "top10" || h.list === "class_top10" || h.list === "relay_history" && c.season === "outdoor"; // the winter relay lists run longer than ten
    keep.forEach((e, i) => { if (last == null || !same(last, e.val)) r = i + 1; last = e.val; if (cap && r > 10) return; if (e === base) base.rank = r; else rank.set(e, r); });
    rows.filter((e) => !rank.has(e)).forEach((e) => drop.add(e));
    ins.push(base);
  }
  ins.forEach((e, i) => { e.id = `${id}.${i}`; });
  const next = entries.filter((e) => !drop.has(e)).map((e) => rank.has(e) && rank.get(e) !== e.rank ? { ...e, rank: rank.get(e) } : e).concat(ins);
  return { next, drop: [...drop], ins, rerank: [...rank].filter(([e, r]) => e.rank !== r).map(([e, r]) => ({ id: e.id, rank: r })) };
}

/** Looks impossible beside the record: more likely a typing mistake. */
function odd(c, entries) {
  const list = c.type === "relay" ? "relay_history" : c.type === "team" ? "team_average" : c.season === "xc" ? "school_record" : "top10";
  const top = listRows(entries, c, list, null)[0]; if (!top) return "";
  return (c.field ? c.val > top.val * 1.12 : c.val < top.val * (c.type === "mark" ? 0.9 : 0.93)) ? `This looks impossible next to the record (${top.mark}). Check the results Sheet for a typing mistake.` : "";
}

const LABEL = { Senior: "Senior", Junior: "Junior", Sophomore: "Soph", Freshman: "Frosh" };
export function describe(hits, c) {
  const rec = (cls) => hits.find((h) => h.list === "school_record" && (h.cls || null) === cls), o = [];
  const say = (h, cls) => (h.tie ? "Ties " : "") + (c.season === "xc" ? (cls ? `${LABEL[cls]} Course Record` : "Course Record") : cls ? `${LABEL[cls]} Record` : "School Record");
  if (rec(null)) o.push(say(rec(null), null)); if (c.cls && rec(c.cls)) o.push(say(rec(c.cls), c.cls));
  for (const h of hits) if (h.list !== "school_record") {
    if (h.rank === 1 && h.list !== "team_average" && rec(h.cls || null)) continue;
    o.push(`${h.list === "class_top10" ? LABEL[h.cls] : h.list === "team_average" ? "Team Average" : "School"} #${h.rank}${h.tie ? " (tie)" : ""}`);
  }
  return o.join(" · ");
}

/** The lists a mark is on right now, for the note in the results Sheet. A teammate's faster mark at the same meet moves it down. */
export function standing(c, entries) {
  const hits = [];
  for (const [list, cls] of listsFor(c)) {
    if (cls === null && list === "class_top10") continue;
    const rows = listRows(entries, c, list, cls), who = c.who.replace(/ \/ /g, ", ").toLowerCase();
    const e = rows.find((x) => same(x.val, c.val) && (c.type === "mark" ? owns(x, c) : [c.who.toLowerCase(), who].includes(String(x.who).toLowerCase()) || near(x.d, c.d)));
    if (!e || hits.some((h) => h.list === list && (h.cls || null) === (cls || null))) continue;
    const others = rows.filter((x) => x !== e && same(x.val, c.val));
    if (list === "school_record") hits.push({ list, cls, rank: 1, record: true, tie: others.length > 0 || c.type === "mark" && / \/ /.test(e.who) });
    else hits.push({ list, cls, rank: 1 + rows.filter((x) => better(x.val, c.val, c.field)).length, tie: others.length > 0 });
  }
  return hits;
}

export const keyOf = (c) => [c.season, c.gender, c.code, c.type, String(c.aid ?? c.who).toLowerCase(), c.val, c.d].join("|");

/** Everything new, best marks first so teammates count in each other's ranks. asked(key): "pending", "done" or nothing. */
export function check(results, entries, grads, has, asked = () => null) {
  const list = candidates(results, grads).sort((a, b) => a.season < b.season ? -1 : a.season > b.season ? 1 : a.gender < b.gender ? -1 : a.gender > b.gender ? 1 : a.code < b.code ? -1 : a.code > b.code ? 1 : (a.field ? b.val - a.val : a.val - b.val) || (a.d < b.d ? -1 : 1));
  const out = []; let cur = entries;
  for (const c of list) {
    const key = keyOf(c), was = asked(key); if (was === "done") continue;
    const hits = place(c, cur, has); if (!hits.length) continue;
    if (was) { if (!c.hand && !odd(c, cur)) cur = add(c, hits, cur, key).next; continue; }
    const warn = [...(c.warn || [])], o = odd(c, cur);
    const kind = o ? "odd" : c.hand ? "hand" : "add";
    if (o) warn.push(o);
    if (c.hand) warn.push("This looks hand timed, so it can't go on the lists.");
    if (c.type === "mark" && !c.cls) warn.push("I don't know this athlete's class, so I couldn't check the class lists.");
    if (hits.some((h) => h.symbol)) warn.push("The old record is marked as a state, county or national mark. Tell me if this one should be too.");
    if (kind === "add") cur = add(c, hits, cur, key).next;
    out.push({ key, kind, c, hits, lists: describe(hits, c), warn });
  }
  return { alerts: out, entries: cur, keys: new Set(list.map(keyOf)) };
}
