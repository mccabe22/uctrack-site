// Builds the final HTML for each saved page, filling in the Google-Sheets-driven blocks.
import fs from 'node:fs';
import seasons from '../data/seasons.json';
import { getPosts } from './news.js';
import { renderSeasonByTabs, MEET_STYLE, SYMBOL_KEY } from './seasons.js';
import springSaved from '../data/spring-2026-saved.json';
import { RECORD_BOOKS, renderRecordTab } from './records.js';
import { esc } from './util.js';

const pageFiles = import.meta.glob('../data/pages/*.json', { eager: true, import: 'default' });
const fallbackFiles = import.meta.glob('../data/records-fallback/*.html', { eager: true, query: '?raw', import: 'default' });

export const pages = Object.values(pageFiles);
export const pageByPath = (path) => pages.find((p) => p.path === path);

const warn = (msg) => console.warn(`\n[uctrack] WARNING: ${msg}\n`);

/** Tabs whose sheet can't be reached from the build (kept as a saved copy). */
const SNAPSHOT_TABS = new Set();

const recordCache = new Map();
export async function recordTabHtml(slug, tab) {
  const key = `${slug}/${tab}`;
  if (recordCache.has(key)) return recordCache.get(key);
  const p = (async () => {
    const saved = fallbackFiles[`../data/records-fallback/${slug}__${tab}.html`] || '';
    if (SNAPSHOT_TABS.has(key)) return saved;
    // From the results database, which is the official copy. The records Sheets stopped being updated on Dec 29, 2026: last resort only.
    for (let i = 0; i < 3; i++) {
      try {
        const r = await fetch(`https://fghogpajdvpbrhifbedy.supabase.co/functions/v1/records?page=${slug}&tab=${tab}`, { signal: AbortSignal.timeout(15000) });
        const j = r.ok ? await r.json() : null;
        if (j?.html?.length > 200) return j.html;
      } catch { /* try again */ }
      await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
    }
    if (/^spring-.*relay-history$/.test(key)) { warn(`record book ${key}: the database did not answer; using saved copy`); return saved; } // kept in the database, not the Sheet
    warn(`record book ${key}: the database did not answer; reading the Google Sheet`);
    const html = await renderRecordTab(slug, tab);
    if (!html || html.length < 200) { warn(`record book ${key} could not be read from Google Sheets; using saved copy`); return saved; }
    return html;
  })();
  recordCache.set(key, p);
  return p;
}

/** Every record-book tab (for the static JSON files the tab buttons load). */
export function allRecordTabs() {
  const out = [];
  for (const [slug, book] of Object.entries(RECORD_BOOKS)) {
    for (const tab of Object.keys(book.tabs)) out.push({ slug, tab });
  }
  return out;
}

/** Home page "Latest News" cards (same markup as the old theme). */
export async function homeNewsHtml(count = 4) {
  const posts = await getPosts();
  return posts.slice(0, count).map((p) => {
    const img = p.image?.card
      ? `<img${p.image.card.w ? ` width="${p.image.card.w}" height="${p.image.card.h}"` : ''} src="${esc(p.image.card.src)}" class="attachment-uc-card size-uc-card wp-post-image"${p.image.focus && p.image.focus !== 'center' ? ` style="object-position:center ${p.image.focus === 'top' ? '20%' : '70%'}"` : ''} alt="${esc(p.image.alt)}" decoding="async" loading="lazy" />`
      : '<span>UC</span>';
    let excerpt = p.excerpt.replace(/<[^>]*>/g, '').replace(/&hellip;/g, '…').replace(/&#8217;/g, '’').replace(/&#8216;/g, '‘').replace(/&#8220;/g, '“').replace(/&#8221;/g, '”').replace(/&#8211;/g, '–').replace(/&#8212;/g, '—').replace(/&#038;|&amp;/g, '&').replace(/&nbsp;/g, ' ').trim();
    excerpt = excerpt.replace(/^.{0,100}(?:AM|PM)\s+/s, '');
    const words = excerpt.split(/\s+/).filter(Boolean);
    excerpt = words.slice(0, 24).join(' ') + (words.length > 24 ? '…' : '');
    return `<article class="news-card ${esc(p.classList)}"><a class="news-card__image" href="/${p.slug}/" aria-label="${esc(p.title.replace(/<[^>]*>/g, ''))}">${img}</a><div class="news-card__body"><time>${esc(p.dateText)}</time><h3><a href="/${p.slug}/">${p.title}</a></h3><p>${esc(excerpt)}</p><a class="text-link" href="/${p.slug}/">READ STORY →</a></div></article>`;
  }).join('');
}

/** Fill the LIVE placeholders in a saved page. */
export async function renderPageHtml(page) {
  let html = page.html;
  const fill = (key, value) => { html = html.replace(`<!--LIVE:${key}-->`, () => value); };

  const season = async (key, cfg, label) => {
    if (!html.includes(`<!--LIVE:${key}-->`)) return;
    const live = await renderSeasonByTabs(cfg);
    if (!live) warn(`${label} sheet could not be read; using saved copy`);
    fill(key, live || page.live[key]);
  };
  // 2026 cross country is finished: saved copy here, and static-archive.js swaps in the database's answer.
  if (html.includes('<!--LIVE:xc-2026-->')) {
    const saved = fs.readFileSync('public/archive/xc-2026.html', 'utf8');
    fill('xc-2026', `${MEET_STYLE}<div data-live-season="/archive/xc-2026.html">${saved}</div>`);
  }
  // Winter 2026-27 lives in the results database (schedule from TeamHub, lineups and results from TeamHub and Claude).
  // The saved copy is refreshed from the database before each build; static-archive.js swaps in the live answer on page load.
  if (html.includes('<!--LIVE:winter-2026-27-->')) {
    const file = 'public/archive/winter-2026-27.html';
    const saved = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    fill('winter-2026-27', `${MEET_STYLE}${SYMBOL_KEY}<div data-live-season="/archive/winter-2026-27.html">${saved}</div>`);
  }
  // Spring 2027 lives in the results database too (no Google Sheet): same setup as winter.
  if (html.includes('<!--LIVE:spring-current-->')) {
    const file = 'public/archive/spring-2027.html';
    const saved = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    fill('spring-current', `${MEET_STYLE}${SYMBOL_KEY}<div data-live-season="/archive/spring-2027.html">${saved}</div>`);
  }
  if (html.includes('<!--LIVE:records-->')) {
    const slug = page.path.replace(/\//g, '');
    const first = Object.keys(RECORD_BOOKS[slug].tabs)[0];
    fill('records', await recordTabHtml(slug, first));
  }
  if (html.includes('<!--LIVE:home-news-->')) fill('home-news', await homeNewsHtml());
  return html;
}
