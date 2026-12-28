/**
 * UC Database: nightly backup, the records emails, and the notes in the results Sheet.
 *
 * Records emails: every 10 minutes, asks the results database if a new mark belongs on a record or
 * Top 10 list. If so, emails this account a link to approve it. (recordsEmail)
 *
 * Backup: every night, saves the whole results database and training log
 * to a private folder ("UC Database Backups") in this account's Google Drive.
 * Keeps 14 nights, plus the first of each month for a year. Emails only if a night fails.
 *
 * Notes: after a mark is approved, adds "School #4 · Soph #2" to that line's Notes cell in the season results
 * Sheet. It checks the name and the mark first, and never changes any other cell. (resultsNotes_)
 *
 * Set up once: paste this file and DatabaseBackup.appsscript.json (as appsscript.json), then run installTriggers().
 * It holds no passwords or keys.
 */
var URL_ = 'https://fghogpajdvpbrhifbedy.supabase.co/functions/v1/backup-drive';
var FOLDER = 'UC Database Backups', KEEP_DAYS = 14, KEEP_MONTHS = 12;

function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('nightlyBackup').timeBased().everyDays(1).atHour(2).inTimezone('America/New_York').create();
  ScriptApp.newTrigger('recordsEmail').timeBased().everyMinutes(10).create();
  console.log(ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); }).join(', ') + ' scheduled');
}

var CHECKER = 'https://fghogpajdvpbrhifbedy.supabase.co/functions/v1/checker?';
function recordsEmail() {
  try { sendRecords_('mail', ''); } finally { resultsNotes_(); }
}
/** Sends a sample of whatever is waiting, even in test mode. Marks nothing as sent. */
function sampleRecordsEmail() { sendRecords_('mail=preview', 'SAMPLE: '); }
function sendRecords_(query, prefix) {
  var head = { Authorization: 'Bearer ' + ScriptApp.getIdentityToken() };
  var r = UrlFetchApp.fetch(CHECKER + query, { headers: head, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) { console.log('Checker did not answer: ' + r.getResponseCode()); return; }   // tries again in 10 minutes
  var m = JSON.parse(r.getContentText()); if (!m.send) return;
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), prefix + m.subject, m.text, { htmlBody: m.html, name: 'UC Track Records' });
  if (!prefix) UrlFetchApp.fetch(CHECKER + 'mailed', { method: 'post', contentType: 'application/json', headers: head, payload: JSON.stringify({ ids: m.ids }) });
  console.log(prefix + m.subject);
}

var LIST_NOTE = /^(Ties )?((School|Senior|Junior|Soph|Frosh) (Record|#\d+)|((Senior|Junior|Soph|Frosh) )?Course Record)( \(tie\))?$/;
/** "2nd – PB · NB · 200: 23.15" + "School #4 · Soph #2" = "2nd – PB · School #4 · Soph #2 · NB · 200: 23.15"; "5th" becomes "5th – School #4 · Soph #2" */
function withLists_(cell, lists) {
  var text = String(cell || '').trim(), m = text.match(/^((?:T-?)?\d+(?:st|nd|rd|th))(?:\s+[–-]\s+|(?=\s*·)|$)/i), place = m ? m[1] : '';
  var parts = text.slice(m ? m[0].length : 0).split(/\s*·\s*/).filter(function (p) { return p.trim() && !LIST_NOTE.test(p.trim()); }), at = 0;
  while (at < parts.length && /^(PB|SB)\b|^\d+(st|nd|rd|th) Place$|^Junior flight$/i.test(parts[at])) at++;
  if (lists) parts.splice(at, 0, lists);
  return [place, parts.join(' · ')].filter(String).join(' – ');
}
function letters_(s) { return String(s || '').toLowerCase().replace(/[^a-z]/g, ''); }

/** Writes one note. Boys are columns B to D, girls G to I (either side is checked). Changes only the Notes cell. */
function writeNote_(sheet, n) {
  if (!n.row) return { id: n.id, ok: false, message: 'result not found' };
  if (n.shared) return { id: n.id, ok: false, message: 'the relay has no team line' };
  var last = sheet.getLastRow(), from = Math.max(1, n.row - 12), v = sheet.getRange(from, 1, Math.min(25, last - from + 1), 9).getDisplayValues(), hit = [];
  v.forEach(function (r, i) {
    [1, 6].forEach(function (c) {
      var same = n.type === 'relay' ? !letters_(r[c]) || letters_(r[c]) === letters_(n.name) : letters_(r[c]) && letters_(r[c]) === letters_(n.name);
      if (same && r[c + 1].trim() === String(n.mark).trim()) hit.push({ row: from + i, col: c + 3, off: Math.abs(from + i - n.row) + ((c === 1) === (n.gender === 'M') ? 0 : 0.5) });
    });
  });
  hit.sort(function (a, b) { return a.off - b.off; });
  if (!hit.length) return { id: n.id, ok: false, message: 'the name and mark are not on that line' };
  var cell = sheet.getRange(hit[0].row, hit[0].col), before = cell.getDisplayValue(), after = withLists_(before, n.lists);
  if (cell.getFormula()) return { id: n.id, ok: false, message: 'the Notes cell has a formula' };
  if (after !== before) { cell.setValue(after); SpreadsheetApp.flush(); if (cell.getDisplayValue() !== after) return { id: n.id, ok: false, message: 'the note did not save' }; }
  return { id: n.id, ok: true, lists: n.lists, before: before, after: after };
}
function tab_(book, gid) { return book.getSheets().filter(function (s) { return String(s.getSheetId()) === String(gid); })[0]; }

function resultsNotes_() {
  var head = { Authorization: 'Bearer ' + ScriptApp.getIdentityToken() }, r = UrlFetchApp.fetch(CHECKER + 'notes', { headers: head, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) { console.log('Notes: no answer ' + r.getResponseCode()); return; }
  var list = JSON.parse(r.getContentText()).notes, books = {}; if (!list.length) return;
  var rows = list.map(function (n) {
    try {
      if (!n.sheet) return { id: n.id, ok: false, message: 'result not found' };
      var s = tab_(books[n.sheet] = books[n.sheet] || SpreadsheetApp.openById(n.sheet), n.gid);
      return s ? writeNote_(s, n) : { id: n.id, ok: false, message: 'meet tab not found' };
    } catch (e) { return { id: n.id, ok: false, message: e.message }; }
  });
  UrlFetchApp.fetch(CHECKER + 'noted', { method: 'post', contentType: 'application/json', headers: head, payload: JSON.stringify({ rows: rows }) });
  console.log('Notes: ' + rows.map(function (x) { return x.ok ? x.after : x.message; }).join(' | '));
}

/** Copies every meet tab with list notes to a new practice Sheet, takes the list notes off, puts them back, compares every cell, and bins the copy. */
function testNotes() {
  var from = SpreadsheetApp.openById('1rMiu8Lxe1p2f07VtMHoc0dxZPrnbRzsTOob1kCQaNbY').getSheets(), book = SpreadsheetApp.create('UC notes practice (safe to delete)');
  try { from.filter(function (x) { return /^\d+\/\d+/.test(x.getName()) && x.getLastRow() > 8; }).forEach(function (src) {
    if (!src.getRange(1, 1, src.getLastRow(), 9).getDisplayValues().some(function (r) { return /#\d| Record/.test(r[3] + r[8]); })) return;
    var s = src.copyTo(book), box = s.getRange(1, 1, s.getLastRow(), 9), was = box.getDisplayValues(), todo = [];
    was.forEach(function (r, i) {
      [1, 6].forEach(function (c) {
        var lists = r[c + 2].replace(/^(T-?)?\d+(st|nd|rd|th) – /i, '').split(' · ').filter(function (p) { return LIST_NOTE.test(p); }).join(' · '); if (!lists) return;
        s.getRange(i + 1, c + 3).setValue(withLists_(r[c + 2], '')); todo.push({ id: i, row: i + 1 + (i % 3) - 1, gender: c === 1 ? 'M' : 'F', type: r[c] ? 'mark' : 'relay', name: r[c], mark: r[c + 1], lists: lists });
      });
    });
    SpreadsheetApp.flush();
    var off = 0, mid = box.getDisplayValues(), bad = 0; mid.forEach(function (r, i) { r.forEach(function (x, j) { if (x !== was[i][j]) off++; }); });
    var ok = todo.map(function (n) { return writeNote_(s, n); }).filter(function (x) { return x.ok; }).length;
    box.getDisplayValues().forEach(function (r, i) { r.forEach(function (x, j) { if (x !== was[i][j]) { bad++; console.log((i + 1) + ': "' + was[i][j] + '" became "' + x + '"'); } }); });
    console.log(src.getName() + ': ' + todo.length + ' notes taken off (' + off + ' cells), ' + ok + ' written, cells that differ from the original: ' + bad);
  });
  } finally { Drive.Files.update({ trashed: true }, book.getId()); }
}

function call_(query, opt) {
  opt = opt || {}; opt.muteHttpExceptions = true;
  opt.headers = { Authorization: 'Bearer ' + ScriptApp.getIdentityToken() };
  for (var i = 0; i < 3; i++) {
    var r = UrlFetchApp.fetch(URL_ + '?' + query, opt), c = r.getResponseCode();
    if (c === 200) return r;
    if (c === 401) break;
    Utilities.sleep(4000 * (i + 1));
  }
  throw new Error(query + ': answer ' + c + ' ' + r.getContentText().slice(0, 150));
}

function find_(name, parent) {
  var q = "name='" + name + "' and trashed=false and mimeType='application/vnd.google-apps.folder'" + (parent ? " and '" + parent + "' in parents" : '');
  var f = Drive.Files.list({ q: q, fields: 'files(id,name)' }).files; return f.length ? f[0].id : null;
}
function folder_(name, parent) {
  return find_(name, parent) || Drive.Files.create({ name: name, mimeType: 'application/vnd.google-apps.folder', parents: parent ? [parent] : undefined }, null, { fields: 'id' }).id;
}

function nightlyBackup() {
  var day = Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd'), rows = {}, bytes = 0;
  try {
    var root = folder_(FOLDER), old = find_(day, root);
    if (old) Drive.Files.update({ trashed: true }, old);
    var dir = folder_(day, root), info = JSON.parse(call_('list').getContentText());
    Drive.Files.create({ name: '_columns.json', parents: [dir] }, Utilities.newBlob(JSON.stringify(info.columns), 'application/json'), { fields: 'id' });
    info.tables.forEach(function (t) {
      var r = call_('table=' + encodeURIComponent(t)), h = r.getHeaders(), b = r.getBlob().setContentType('application/octet-stream');
      var size = b.getBytes().length, f = Drive.Files.create({ name: t + '.ndjson.gz', parents: [dir] }, b, { fields: 'id,size' });
      if (Number(f.size) !== size) throw new Error(t + ' did not save completely');
      rows[t] = Number(h['X-Rows'] || h['x-rows']); bytes += size;
    });
    var gone = prune_(root, day);
    log_({ day: day, ok: true, tables: rows, bytes: bytes, message: gone + ' old nights removed' });
    console.log(day + ': ' + info.tables.length + ' tables, ' + bytes + ' bytes saved');
  } catch (e) {
    try { log_({ day: day, ok: false, tables: rows, bytes: bytes, message: e.message }); } catch (x) {}
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'UC database backup did not finish', 'The ' + day + ' backup did not finish: ' + e.message + '\n\nEarlier nights are still in the "' + FOLDER + '" folder in your Google Drive. It will try again tomorrow night.');
    throw e;
  }
}

function log_(o) { call_('log', { method: 'post', contentType: 'application/json', payload: JSON.stringify(o) }); }

function prune_(root, today) {
  var n = 0, age = function (d) { return (Date.parse(today) - Date.parse(d)) / 864e5; };
  Drive.Files.list({ q: "'" + root + "' in parents and trashed=false", pageSize: 200, fields: 'files(id,name)' }).files.forEach(function (f) {
    if (!/^\d{4}-\d\d-\d\d$/.test(f.name)) return;
    var a = age(f.name);
    if (a > KEEP_DAYS && !(/-01$/.test(f.name) && a < KEEP_MONTHS * 31)) { Drive.Files.update({ trashed: true }, f.id); n++; }
  });
  return n;
}

/** Reads tonight's files back out of Drive and proves every one restores. Results are in the log. */
function testRestore() {
  var root = folder_(FOLDER), dirs = Drive.Files.list({ q: "'" + root + "' in parents and trashed=false", orderBy: 'name desc', fields: 'files(id,name)' }).files, bad = 0;
  Drive.Files.list({ q: "'" + dirs[0].id + "' in parents and trashed=false", pageSize: 200, fields: 'files(id,name)' }).files.forEach(function (f) {
    var m = f.name.match(/^(.*)\.ndjson\.gz$/); if (!m) return;
    var b = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + f.id + '?alt=media', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() } }).getContent();
    var r = JSON.parse(call_('verify=' + encodeURIComponent(m[1]), { method: 'post', contentType: 'application/octet-stream', payload: b }).getContentText());
    if (r.different || r.restored !== r.live) bad++;
    console.log(m[1] + ' ' + JSON.stringify(r));
  });
  console.log(dirs[0].name + ' restore test done, tables that differ: ' + bad);
}
