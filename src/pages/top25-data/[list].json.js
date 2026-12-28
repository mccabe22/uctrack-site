// A copy of each Top 25 list, made at every site build. The page uses it only if the database doesn't answer.
export function getStaticPaths() {
  return ['indoorM', 'indoorF', 'outdoorM', 'outdoorF', 'xcM', 'xcF'].map((list) => ({ params: { list } }));
}
export async function GET({ params }) {
  let body = 'null';
  try {
    const r = await fetch(`https://fghogpajdvpbrhifbedy.supabase.co/functions/v1/top-lists?s=${params.list.slice(0, -1)}&g=${params.list.slice(-1)}`, { signal: AbortSignal.timeout(20000) });
    if (r.ok) body = await r.text();
  } catch { /* the page then says it could not load */ }
  return new Response(body, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
