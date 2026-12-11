// Builds the site search index (Pagefind) after every Astro build.
// Indexes every page's main content, plus each past season's saved results (public/archive),
// which point back to the season on its Schedule + Results page.
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pagefind from 'pagefind';

const SKIP = [/^category\//, /^news\//, /^404/];

/** Every index.html under dir, as site-relative paths ("foo/index.html"). */
async function htmlPages(dir) {
  const out = [];
  for (const e of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || e.name !== 'index.html') continue;
    const rel = relative(dir, join(e.parentPath ?? e.path, e.name)).split(sep).join('/');
    if (/^(wp-content|Reports|pagefind|archive|records-data)\//.test(rel)) continue;
    if (SKIP.some((r) => r.test(rel))) continue;
    out.push(rel);
  }
  return out;
}

const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&#8217;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#\d+;/g, ' ');
const text = (html) => decode(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(td|th|li|p|div|h\d|tr|summary)>/gi, '$& ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/** "xc-legacy-2009.html" → where that season lives on the site. */
function archiveTarget(file) {
  const m = file.match(/^(xc|winter|spring)(?:-legacy)?-(\d{4}(?:-\d{2})?)\.html$/);
  if (!m) return null;
  const [, sport, year] = m;
  const page = { xc: 'cross-country', winter: 'winter-track-field', spring: 'spring-track-field' }[sport];
  const label = { xc: 'Cross Country', winter: 'Winter Track & Field', spring: 'Spring Track & Field' }[sport];
  return { url: `/scheduleresults/${page}-scheduleresults/#season-${year}`, title: `${label} ${year} – Schedule + Results` };
}

export async function buildSearchIndex(distUrl, log = console) {
  const dist = fileURLToPath(distUrl);
  const { index } = await pagefind.createIndex({
    rootSelector: 'main',
    excludeSelectors: ['.uc-meet-print', '.uc-meet-close', '.inner-hero__overlay'],
  });
  let pages = 0;
  for (const rel of await htmlPages(dist)) {
    const content = await readFile(join(dist, rel), 'utf8');
    if (/<meta name="robots" content="noindex/.test(content)) continue;
    const url = '/' + rel.replace(/index\.html$/, '');
    // Tag each page for the search filters: Results, Records, News, or Pages.
    const type = url.startsWith('/scheduleresults/') ? 'Results'
      : /records\/$/.test(url) ? 'Records'
      : /class="article article--single[^"]*type-post/.test(content) ? 'News' : 'Pages';
    await index.addHTMLFile({ url, content: content.replace(/<main\b/, `<main data-pagefind-filter="type:${type}"`) });
    pages++;
  }
  let seasons = 0;
  const archiveDir = join(dist, 'archive');
  for (const file of (await readdir(archiveDir)).sort()) {
    const t = archiveTarget(file);
    if (!t) continue;
    const content = text(await readFile(join(archiveDir, file), 'utf8'));
    if (!content) continue;
    await index.addCustomRecord({ url: t.url, content, language: 'en-us', meta: { title: t.title }, filters: { type: ['Results'] } });
    seasons++;
  }
  await index.writeFiles({ outputPath: join(dist, 'pagefind') });
  await pagefind.close();
  log.info(`search index: ${pages} pages + ${seasons} past seasons`);
}

/** Astro integration: run after the build writes dist/. */
export default function searchIndex() {
  return {
    name: 'uc-search-index',
    hooks: { 'astro:build:done': async ({ dir, logger }) => buildSearchIndex(dir, logger) },
  };
}
