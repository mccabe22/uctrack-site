// School record books. The pages come from the results database; this Google Sheets reader is the build-time backup.
import { csvRows } from './sheets.js';
import { RECORD_BOOKS, renderRows } from './record-draw.js';
export { RECORD_BOOKS, renderRows };

/** Render one tab. Returns '' when the sheet cannot be read. */
export async function renderRecordTab(slug, tabKey) {
  const book = RECORD_BOOKS[slug]; const tab = book?.tabs[tabKey];
  if (!tab) return '';
  let rows = await csvRows(book.sheet, tab.gid, ['export', 'gviz']);
  if (!rows.length) return '';
  return renderRows(tab, rows);
}
