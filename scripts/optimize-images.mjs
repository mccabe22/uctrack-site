// Makes smaller WebP copies of the images the home page and site header load, and points those
// pages at them. Also makes a card-sized copy ("-card.webp") of each news photo for the news cards.
// Originals are kept (social-media previews and older pages still use them).
// Safe to run again any time:  npm run images
import { readFile, writeFile, stat, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import sharp from 'sharp';

const PUBLIC = new URL('../public', import.meta.url).pathname;
const kb = (n) => Math.round(n / 1024) + ' KB';

/** /wp-content/…/x.jpg → /wp-content/…/x.webp, if the WebP is smaller. Returns the new path or null. */
async function toWebp(url) {
  const src = PUBLIC + url;
  if (!existsSync(src)) return null;
  const outUrl = url.replace(/\.(jpe?g|png)$/i, '.webp');
  const out = PUBLIC + outUrl;
  if (!existsSync(out)) {
    const buf = await sharp(src).webp({ quality: 80, alphaQuality: 90, effort: 5 }).toBuffer();
    const before = (await stat(src)).size;
    if (buf.length >= before * 0.9) return null; // not worth it
    await writeFile(out, buf);
    console.log(`${url}  ${kb(before)} → ${kb(buf.length)}`);
  }
  return outUrl;
}

/** Swap every local JPG/PNG reference in a page's HTML for its WebP copy. */
async function rewrite(html) {
  const urls = [...new Set(html.match(/\/wp-content\/uploads\/[^"'\s,)]+?\.(?:jpe?g|png)(?=[\s"',)])/gi) || [])];
  for (const u of urls) {
    const w = await toWebp(u);
    if (w) html = html.split(u).join(w);
  }
  return html;
}

// Home page body.
const homePath = new URL('../src/data/pages/home.json', import.meta.url);
const home = JSON.parse(await readFile(homePath, 'utf8'));
// Keep the social-share image as JPEG: some apps don't show WebP previews.
home.html = await rewrite(home.html);
await writeFile(homePath, JSON.stringify(home, null, (await readFile(homePath, 'utf8')).startsWith('{\n') ? 2 : undefined));

// Site header and footer (logo is on every page).
const chromePath = new URL('../src/data/chrome.json', import.meta.url);
const chromeRaw = await readFile(chromePath, 'utf8');
const chrome = JSON.parse(chromeRaw);
for (const k of ['header', 'footer']) chrome[k] = await rewrite(chrome[k]);
await writeFile(chromePath, JSON.stringify(chrome, null, chromeRaw.startsWith('{\n') ? 2 : undefined));

// News photos: card-sized copies (news cards are at most ~600px wide; 900px covers sharp screens).
const newsDir = new URL('../src/content/news/', import.meta.url).pathname;
for (const f of await readdir(newsDir)) {
  const m = (await readFile(newsDir + f, 'utf8')).match(/^image:\s*["']?(\/wp-content\/[^"'\n]+)/m);
  if (!m) continue;
  const src = PUBLIC + m[1];
  const card = src.replace(/\.(webp|jpe?g|png)$/i, '-card.webp');
  if (!existsSync(src) || existsSync(card)) continue;
  const before = (await stat(src)).size;
  if (before < 150 * 1024) continue;
  const buf = await sharp(src).resize({ width: 900, withoutEnlargement: true }).webp({ quality: 78, effort: 5 }).toBuffer();
  await writeFile(card, buf);
  console.log(`${m[1]} card  ${kb(before)} → ${kb(buf.length)}`);
}
