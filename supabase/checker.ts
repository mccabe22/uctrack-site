// Records checker service (Supabase edge function "checker"). The rules are in scripts/results-db/checker.js.
// POST ?run      (scheduled job, private key)      finds marks that belong on a list and saves them as alerts
// POST ?dry      (private key)                     tries one approval, reports the lists before and after, then undoes it
// GET  ?mail     (Mike's Google Apps Script)       the email to send, if anything is new; POST ?mailed marks it sent
// GET  ?notes    (Mike's Google Apps Script)       notes to write in the results Sheet; POST ?noted reports what was written
// POST ?approve  (the private link in that email)  shows what is waiting, approves or turns down one mark
import postgres from "npm:postgres@3.4.5";
import { add, check, classOf, describe, place, seasonYear, standing } from "../scripts/results-db/checker.js";
// deno-lint-ignore no-explicit-any
type Any = any;

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 1, idle_timeout: 20 });
const OWNER = "mmccabe@unioncatholic.org", PAGE = "https://www.uctrack.com/approve/#";
const cors = { "Access-Control-Allow-Origin": "https://www.uctrack.com", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type" };
const out = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");
const SEASON: Record<string, string> = { indoor: "Winter", outdoor: "Spring", xc: "Cross Country" };
const CLS = ["Senior", "Junior", "Sophomore", "Freshman"];

async function input(q: Any, seasons: string[]) {
  const [r] = await q`select results.checker_input(${seasons}::text[]) j`;
  const j = r.j, has = (tab: string, code: string, cls: string | null) => (j.layouts?.[tab] ?? []).some((s: Any) => s.code === code || (s.codes && s.codes[String(cls ? CLS.indexOf(cls) + 2 : 1)] === code));
  for (const e of j.entries) { e.val = Number(e.val); e.aids = e.aids ?? []; }
  return { ...j, has };
}

async function run() {
  const seasons = (await sql`select distinct season from results.season_sheets where active`).map((r) => r.season as string);
  if (!seasons.length) return { found: 0 };
  const d = await input(sql, seasons), test = d.mode !== "live";
  const asked = (k: string) => { const s = d.asked[k]; return !s || s === "withdrawn" ? null : s === "pending" || s === "test" ? "pending" : "done"; };
  const { alerts, keys } = check(d.results, d.entries, d.grads, d.has, asked as Any) as Any;
  for (const a of alerts) await sql`insert into results.record_alerts(key, season, gender, kind, mark, lists, warn, status) values (${a.key}, ${a.c.season}, ${a.c.gender}, ${a.kind}, ${sql.json({ ...a.c, hits: a.hits } as never)}, ${a.lists}, ${a.warn}, ${test ? "test" : "pending"}) on conflict (key) do update set kind = excluded.kind, mark = excluded.mark, lists = excluded.lists, warn = excluded.warn, status = excluded.status, found_at = now(), emailed_at = null, decided_at = null`;
  // a result that was corrected or removed takes its question with it
  const gone = Object.entries(d.asked).filter(([k, s]) => (s === "pending" || s === "test") && !keys.has(k)).map(([k]) => k);
  if (gone.length) await sql`update results.record_alerts set status = 'withdrawn', decided_at = now(), result = 'The result was changed or removed' where key = any(${gone}) and status in ('pending','test')`;
  return { found: alerts.length, withdrawn: gone.length, mode: d.mode };
}

async function owner(req: Request) {
  const t = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(t)) return false;
  const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + t);
  if (!r.ok) { await r.body?.cancel(); return false; }
  const c = await r.json(), [k] = await sql`select value from results.app_config where key = 'drive_backup_client'`;
  return /^(https:\/\/)?accounts\.google\.com$/.test(c.iss) && c.email === OWNER && String(c.email_verified) === "true" && Number(c.exp) * 1000 > Date.now() && !!k?.value && k.value === c.aud;
}

const titles = async (rows: Any[]) => Object.fromEntries((await sql`select code, name from results.events where code = any(${[...new Set(rows.map((r) => r.mark.code as string))]})`).map((r) => [r.code, r.name]));

async function mail(preview: boolean) {
  const rows = await sql`select id, season, gender, kind, mark, lists, warn, status from results.record_alerts where ${preview ? sql`status in ('pending','test')` : sql`status = 'pending' and emailed_at is null`} order by season, (mark->>'d'), gender, id limit 60`;
  if (!rows.length) return { send: false };
  const names = await titles(rows);
  const raw = [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, "0")).join("");
  await sql`insert into results.approve_links(token_hash) values (${await sha(raw)})`; await sql`delete from results.approve_links where expires_at < now()`;
  const link = PAGE + raw, line = (r: Any) => `${r.gender === "M" ? "Boys" : "Girls"} ${names[r.mark.code] ?? r.mark.event}`;
  const seasons = [...new Set(rows.map((r) => SEASON[r.season as string]))].join(" and "), n = rows.length;
  const subject = `UC ${seasons} records: ${n} ${n === 1 ? "mark" : "marks"} to approve`;
  const text = rows.map((r) => `${line(r)}: ${r.mark.who} ${r.mark.mark} (${r.mark.meet}, ${r.mark.date})\n  ${r.lists}${r.warn.map((w: string) => "\n  " + w).join("")}`).join("\n\n") + `\n\nApprove or turn them down here:\n${link}\n\nNothing goes on a list until you approve it.`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;color:#031222"><p style="margin:0 0 14px"><a href="${link}" style="display:inline-block;background:#0756d8;color:#fff;font-weight:bold;text-decoration:none;padding:13px 22px;border-radius:8px">Review and approve</a></p>${rows.map((r) => `<div style="border:1px solid #d9e1ec;border-radius:10px;padding:12px 14px;margin:0 0 10px"><div style="font-size:13px;color:#56637a">${esc(line(r))}</div><div style="font-size:17px;font-weight:bold;margin:2px 0">${esc(r.mark.who)} &nbsp;${esc(r.mark.mark)}</div><div style="color:#0756d8;font-weight:bold;font-size:14px">${esc(r.lists)}</div><div style="font-size:13px;color:#56637a">${esc(r.mark.meet)}, ${esc(r.mark.date)}</div>${r.warn.map((w: string) => `<div style="font-size:13px;background:#fff6e0;border-radius:6px;padding:6px 8px;margin-top:6px">${esc(w)}</div>`).join("")}</div>`).join("")}<p style="font-size:13px;color:#56637a">Nothing goes on a list until you approve it. This link is only for you, so please don't forward this email.</p></div>`;
  return { send: true, ids: rows.map((r) => Number(r.id)), subject, text, html };
}

async function view(mode: string) {
  const rows = await sql`select id, season, gender, kind, mark, lists, warn from results.record_alerts where status = ${mode === "live" ? "pending" : "test"} order by season, (mark->>'d'), gender, id limit 200`;
  const recent = await sql`select mark->>'who' who, mark->>'mark' m, result from results.record_alerts where status in ('approved','rejected','skipped') order by decided_at desc limit 12`;
  const names = await titles(rows);
  return { test: mode !== "live", recent: recent.map((r) => `${r.who} ${r.m}: ${r.result}`), pending: rows.map((r) => ({ id: Number(r.id), who: r.mark.who, mark: r.mark.mark, event: `${SEASON[r.season as string]} \u00b7 ${r.gender === "M" ? "Boys" : "Girls"} ${names[r.mark.code] ?? r.mark.event}`, cls: r.mark.cls, meet: r.mark.meet, date: r.mark.date, lists: r.lists, warn: r.warn, canAdd: mode === "live" && r.kind === "add", needsClass: r.mark.type === "mark" && !r.mark.cls && r.kind === "add", old: (r.mark.hits ?? []).filter((h: Any) => h.record && h.old).map((h: Any) => `${h.tie ? "Ties" : "Old"} ${h.cls ? h.cls + " " : ""}record: ${h.old}`) })) };
}

async function decide(tx: Any, id: number, action: string, cls: string) {
  await tx`select pg_advisory_xact_lock(7710)`;
  const [a] = await tx`select * from results.record_alerts where id = ${id} and status = 'pending' for update`;
  if (!a) return;
  if (action === "reject") { await tx`update results.record_alerts set status = 'rejected', decided_at = now(), result = 'Not added' where id = ${id}`; return; }
  if (a.kind !== "add") return;
  const c = a.mark; delete c.hits;
  if (!c.cls && CLS.includes(cls) && c.aid) { // Mike gave the class: remember the graduation year
    c.cls = cls; const grad = seasonYear(c.d) + CLS.indexOf(cls);
    await tx`insert into results.athlete_class(athlete_id, grad_year, source) values (${c.aid}, ${grad}, 'Mike, approval page') on conflict (athlete_id) do update set grad_year = excluded.grad_year, source = excluded.source`;
  }
  const d = await input(tx, [c.season]);
  if (!c.cls && c.aid) c.cls = classOf(d.grads[c.aid], c.d);
  const hits = place(c, d.entries, d.has);
  if (!hits.length) { await tx`update results.record_alerts set status = 'skipped', decided_at = now(), result = 'No longer makes a list' where id = ${id}`; return; }
  const ch = add(c, hits, d.entries) as Any;
  if (ch.drop.length) await tx`delete from results.list_entries where id = any(${ch.drop.map((e: Any) => e.id)}::bigint[])`;
  for (const r of ch.rerank) await tx`update results.list_entries set list_rank = ${r.rank} where id = ${r.id}`;
  for (const e of ch.ins) await tx`insert into results.list_entries(season,gender,list_type,event_code,class_year,list_rank,mark_text,mark_value,date_text,date_start,date_end,athlete_text,meet,venue,source_tab,source_row) values (${e.season},${e.gender},${e.list},${e.code},${e.cls},${e.rank ?? null},${e.mark},${e.val},${e.date},${e.d},${e.d},${e.who},${e.meet},${e.venue},${e.tab},${Math.round(e.row)})`;
  await tx`select results.link_new_entries()`;
  await tx`insert into results.list_changes(alert_id, removed, added, reranked) values (${id}, ${tx.json(ch.drop)}, ${tx.json(ch.ins)}, ${tx.json(ch.rerank)})`;
  await note(tx, id, c, ch.next);
  await tx`update results.record_alerts set status = 'approved', decided_at = now(), mark = ${tx.json({ ...c, hits })}, result = ${"Added: " + describe(hits, c)} where id = ${id}`;
}

/** Queues the note for this mark, and corrects notes already queued or written for teammates at the same meet. */
async function note(tx: Any, id: number, c: Any, entries: Any[]) {
  const put = (i: number, lists: string) => tx`insert into results.sheet_notes(alert_id, lists) values (${i}, ${lists}) on conflict (alert_id) do update set lists = excluded.lists, status = 'waiting', tries = 0, updated_at = now() where results.sheet_notes.lists <> excluded.lists`;
  if (c.type !== "team" && !c.added) await put(id, describe(standing(c, entries), c));
  const rest = await tx`select a.id, a.mark from results.sheet_notes n join results.record_alerts a on a.id = n.alert_id where a.id <> ${id} and a.season = ${c.season} and a.gender = ${c.gender} and a.mark->>'code' = ${c.code} and a.mark->>'d' = ${c.d}`;
  for (const r of rest) await put(Number(r.id), describe(standing(r.mark, entries), r.mark));
}

/** Where each waiting note goes. The script checks the name and mark again in the Sheet before it writes. */
const places = (q: Any) => q`select a.id::int id, n.lists, s.sheet_id sheet, m.tab_gid::bigint::text gid, m.tab_name tab, r.source_row "row", r.gender, a.mark->>'type' "type", coalesce(r.athlete_name, '') "name", r.mark_text mark,
    exists(select 1 from results.results x where x.meet_id = r.meet_id and x.gender = r.gender and x.source_row = r.source_row and x.kind = 'relay_leg' and r.kind = 'relay_team') shared
  from results.sheet_notes n join results.record_alerts a on a.id = n.alert_id
  left join lateral (select r.* from results.results r join results.meets m on m.id = r.meet_id join results.season_sheets s on s.id = m.season_sheet_id
    where s.active and s.season = a.season and r.gender = a.gender and r.event_text = a.mark->>'event' and m.name = a.mark->>'meet' and coalesce(r.result_date, m.meet_date)::text = a.mark->>'d' and r.mark_value = (a.mark->>'val')::numeric
      and case when a.mark->>'type' = 'relay' then r.kind = 'relay_team' else r.kind <> 'relay_team' and (r.athlete_id = (a.mark->>'aid')::bigint or r.athlete_name = a.mark->>'who') end
    order by r.source_row limit 1) r on true
  left join results.meets m on m.id = r.meet_id left join results.season_sheets s on s.id = m.season_sheet_id
  where n.status = 'waiting' order by a.id limit 100`;

async function noted(rows: Any[]) {
  for (const r of rows) {
    if (r.ok) await sql`update results.sheet_notes set status = case when lists = ${String(r.lists)} then 'done' else 'waiting' end, cell_before = ${String(r.before ?? "")}, cell_after = ${String(r.after ?? "")}, message = null, updated_at = now() where alert_id = ${Number(r.id)}`;
    else { // tries for about four hours, then says so on the approval page
      const [x] = await sql`update results.sheet_notes set tries = tries + 1, message = ${String(r.message ?? "").slice(0, 200)}, status = case when tries >= 24 then 'failed' else status end, updated_at = now() where alert_id = ${Number(r.id)} and status = 'waiting' returning status`;
      if (x?.status === "failed") await sql`update results.record_alerts set result = result || ' (the note could not be added to the results Sheet)' where id = ${Number(r.id)}`;
    }
  }
}

async function dry(c: Any) {
  let r: Any = {};
  const look = (tx: Any) => tx`select l.source_tab t, l.class_year c, l.list_rank r, l.athlete_text who, l.mark_text m, l.date_text d, l.meet, (select count(*) from results.entry_athletes ea where ea.entry_id = l.id and ea.athlete_id is not null)::int linked from results.list_entries l where l.season = ${c.season} and l.gender = ${c.gender} and l.event_code = ${c.code} and (l.class_year is null or l.class_year = ${c.cls ?? null}) order by 1, 2 nulls first, 3, l.source_row`;
  try {
    await sql.begin(async (tx: Any) => {
      if (c.forget) await tx`delete from results.list_entries where season = ${c.season} and gender = ${c.gender} and event_code = ${c.code} and athlete_text = ${c.who}`; delete c.forget;
      const before = await look(tx);
      const [a] = await tx`insert into results.record_alerts(key, season, gender, kind, mark, lists) values ('dry', ${c.season}, ${c.gender}, 'add', ${tx.json(c)}, '') returning id`;
      await decide(tx, a.id, "approve", c.say ?? "");
      const [s] = await tx`select status, result from results.record_alerts where id = ${a.id}`;
      r = { ...s, notes: await places(tx), before, after: await look(tx) };
      throw new Error("undo");
    });
  } catch (e) { if ((e as Error).message !== "undo") r = { error: (e as Error).message }; }
  return r;
}

export async function handler(req: Request) {
  const q = new URL(req.url).searchParams;
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    if (q.has("run") || q.has("dry")) {
      const [k] = await sql`select decrypted_secret s from vault.decrypted_secrets where name = 'results_sync_key'`;
      if (!k?.s || req.headers.get("x-sync-key") !== k.s) return out({ error: "Not allowed" }, 401);
      return out(q.has("run") ? await run() : await dry(await req.json()));
    }
    if (q.has("mail") || q.has("mailed")) {
      if (!(await owner(req))) return out({ error: "Not allowed" }, 401);
      if (q.has("mail")) return out(await mail(q.get("mail") === "preview"));
      const ids = ((await req.json()).ids ?? []).map(Number).filter(Number.isInteger);
      await sql`update results.record_alerts set emailed_at = now() where id = any(${ids}::bigint[])`;
      return out({ ok: true });
    }
    if (q.has("notes") || q.has("noted")) {
      if (!(await owner(req))) return out({ error: "Not allowed" }, 401);
      if (q.has("notes")) return out({ notes: await places(sql) });
      await noted(((await req.json()).rows ?? []).slice(0, 100));
      return out({ ok: true });
    }
    if (q.has("approve") && req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      if (!/^[a-f0-9]{64}$/.test(b.t ?? "")) return out({ error: "Open this page from the link in your records email." }, 401);
      const [l] = await sql`select 1 x from results.approve_links where token_hash = ${await sha(b.t)} and expires_at > now()`;
      if (!l) return out({ error: "This link has expired. Use the one in your latest records email." }, 401);
      const [m] = await sql`select value from results.app_config where key = 'records_mode'`;
      if (b.id && (b.action === "approve" || b.action === "reject")) {
        if (m.value !== "live") return out({ error: "Test mode: nothing can be approved yet." }, 409);
        await sql.begin((tx: Any) => decide(tx, Number(b.id), b.action, String(b.cls ?? "")));
      }
      return out(await view(m.value));
    }
    return out({ error: "Not found" }, 404);
  } catch (e) {
    console.error((e as Error).message);
    return out({ error: "Something went wrong. Try again in a minute." }, 500);
  }
}
