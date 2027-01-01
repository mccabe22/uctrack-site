// Edge function "season" (deployed with scripts/results-db/season-page.js beside it).
// Public, read-only: one season's schedule and results as HTML for uctrack.com. ?s=outdoor-2024, or ?s=indoor-2026-27 for the current season.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";
import { renderSeason } from "./season-page.js";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET" };
const out = (body: string, status = 200, age = 120) => new Response(body, { status, headers: { ...cors, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": status === 200 ? `public, max-age=${age}` : "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "GET") return out("GET only", 405);
  const m = (new URL(req.url).searchParams.get("s") ?? "").match(/^(indoor|outdoor|xc)-(\d{4}(?:-\d{2})?)$/);
  if (!m) return out("Not found", 404);
  try {
    const [r] = await sql`select results.season_page(${m[1]}::text, ${m[2]}::text) j`;
    // the current season changes during meets, so browsers keep it for 30 seconds only
    return r?.j ? out(renderSeason(r.j), 200, r.j.current ? 30 : 120) : out("Not found", 404);
  } catch (e) {
    console.error((e as Error).message);
    return out("Try again in a minute", 500);
  }
});
