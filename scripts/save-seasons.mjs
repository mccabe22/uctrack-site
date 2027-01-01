// Before each build, refreshes the saved copies of past seasons (public/archive/*.html) from the results database.
// Visitors see these only if the database does not answer. A season that can't be read keeps its last saved copy.
import fs from 'node:fs';
const DIR = new URL('../public/archive/', import.meta.url);
const API = 'https://fghogpajdvpbrhifbedy.supabase.co/functions/v1/season?s=';
const KIND = { xc: 'xc-', spring: 'outdoor-', winter: 'indoor-' };
const rows = (h) => (h.match(/<td data-label="Athlete">/g) || []).length;
// Seasons that live in the database while they happen: their saved copy is made even if none exists yet.
const CURRENT = ['winter-2026-27.html', 'spring-2027.html'];
const files = [...new Set([...fs.readdirSync(DIR).filter((f) => /^(xc|spring|winter)-.*\.html$/.test(f)), ...CURRENT])];
let saved = 0, kept = 0;
async function one(f) {
  const m = f.match(/^(xc|spring|winter)(?:-legacy)?-(\d{4}(?:-\d{2})?)\.html$/); if (!m) return;
  const old = fs.existsSync(new URL(f, DIR)) ? fs.readFileSync(new URL(f, DIR), 'utf8') : '';
  try {
    const r = await fetch(API + KIND[m[1]] + m[2], { signal: AbortSignal.timeout(15000) });
    const html = r.ok ? await r.text() : '';
    // never replace a good copy with a broken or much shorter one
    if (!html.startsWith('<div class="uc-xc-native-list') || rows(html) < rows(old) * 0.95) throw new Error('not usable');
    if (html !== old) fs.writeFileSync(new URL(f, DIR), html);
    saved++;
  } catch (e) { kept++; console.log(`  ${f}: kept the last saved copy (${e.message})`); }
}
const queue = [...files];
if (process.env.VERCEL || process.argv.includes('--force')) await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await one(queue.shift()); }));
console.log(`Past seasons: ${saved} refreshed from the database, ${kept} kept`);
