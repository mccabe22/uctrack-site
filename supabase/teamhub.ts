// Edge function "teamhub": the only door TeamHub (teamhub.uctrack.com) has into the results database.
// TeamHub's server sends POST { "action": "...", ... } with the header x-teamhub-key. The key lives in TeamHub's
// server settings, never in page code. Every change is made by results.hub() and logged with who made it, so it can be undone.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });
const ACTIONS = new Set(["events", "roster", "schedule", "schedule.save", "meet", "lineup.publish", "event.save", "event.delete",
  "entry.save", "entry.delete", "result.save", "result.delete", "athlete.save", "changes", "undo"]);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

let key = "", keyAt = 0;
async function teamhubKey() {
  if (!key || Date.now() - keyAt > 300000) {
    const [k] = await sql`select decrypted_secret s from vault.decrypted_secrets where name = 'teamhub_key'`;
    key = k?.s ?? ""; keyAt = Date.now();
  }
  return key;
}
function same(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ ok: false, error: "POST only" }, 405);
  const want = await teamhubKey();
  if (!want || !same(req.headers.get("x-teamhub-key") ?? "", want)) return json({ ok: false, error: "not allowed" }, 401);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ ok: false, error: "send JSON" }, 400); }
  const action = String(body.action ?? "");
  if (!ACTIONS.has(action)) return json({ ok: false, error: `unknown action "${action}"`, actions: [...ACTIONS] }, 400);
  const who = String(body.user ?? "").replace(/[^\w .@'-]/g, "").slice(0, 40);
  const { action: _a, user: _u, ...input } = body;
  try {
    const [r] = await sql`select results.hub(${action}, ${sql.json(input as never)}::jsonb, ${who ? `teamhub: ${who}` : "teamhub"}) j`;
    return json(Array.isArray(r.j) ? { ok: true, data: r.j } : { ok: true, ...r.j });
  } catch (e) {
    const m = (e as Error).message;
    console.error(action, m);
    return json({ ok: false, error: m.slice(0, 300) }, 400);
  }
});
