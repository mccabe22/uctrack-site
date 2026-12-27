/**
 * UC Database: nightly backup, and the records emails.
 *
 * Records emails: every 10 minutes, asks the results database if a new mark belongs on a record or
 * Top 10 list. If so, emails this account a link to approve it. (recordsEmail)
 *
 * Backup: every night, saves the whole results database and training log
 * to a private folder ("UC Database Backups") in this account's Google Drive.
 * Keeps 14 nights, plus the first of each month for a year. Emails only if a night fails.
 *
 * Set up once: paste this file and DatabaseBackup.appsscript.json (as appsscript.json), then run installTriggers().
 * It can only see files it made itself, and it holds no passwords or keys.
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
function recordsEmail() { sendRecords_('mail', ''); }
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
