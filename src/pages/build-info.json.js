// Health check: shows whether the last build read each Google Sheet successfully
// or fell back to a saved copy, plus counts the Google Apps Script watcher compares
// between builds to spot a sheet change that broke a page. Visit /build-info.json after a deploy.
import seasons from '../data/seasons.json';
import { renderSeasonByTabs } from '../lib/seasons.js';
import springSaved from '../data/spring-2026-saved.json';
import { RECORD_BOOKS, renderRecordTab } from '../lib/records.js';

const LIVE = 'live from Google Sheets';
const count = (html, s) => (html ? html.split(s).length - 1 : 0);

export async function GET() {
  const status = {};
  const counts = {};
  const problems = [];
  const ok = (html) => (html && html.length > 200 ? LIVE : 'SAVED COPY (sheet unreachable)');

  const season = async (name, cfg) => {
    const html = await renderSeasonByTabs(cfg);
    status[name] = ok(html);
    counts[name] = {
      meets: count(html, 'class="uc-xc-native-meet"'),
      meetsWithResults: count(html, 'uc-xc-native-status--results'),
      resultRows: count(html, '<tr'),
    };
    if (status[name] !== LIVE) problems.push(`${name}: the sheet could not be read, so the site is showing an older saved copy.`);
    else if (!counts[name].meets) problems.push(`${name}: no meets were found on the schedule tab.`);
  };
  await season('Cross Country ' + seasons.xc.year, { ...seasons.xc, current: true });
  await season('Winter ' + seasons.winter.label, { ...seasons.winter, current: true });
  await season('Spring ' + seasons.spring.label, { ...seasons.spring, saved: springSaved });

  for (const [slug, book] of Object.entries(RECORD_BOOKS)) {
    for (const [tab, cfg] of Object.entries(book.tabs)) {
      const name = `${book.title} – ${cfg.label}`;
      const html = await renderRecordTab(slug, tab);
      status[name] = ok(html);
      counts[name] = { rows: count(html, '<tr') };
      if (status[name] !== LIVE) problems.push(`${name}: the sheet could not be read, so the site is showing an older saved copy.`);
    }
  }
  const body = {
    built: new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }) + ' ET',
    builtAt: Date.now(),
    ok: problems.length === 0,
    problems,
    status,
    counts,
  };
  return new Response(JSON.stringify(body, null, 2), { headers: { 'Content-Type': 'application/json' } });
}
