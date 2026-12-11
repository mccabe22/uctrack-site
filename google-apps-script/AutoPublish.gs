/**
 * UC Track — auto-publish uctrack.com when a results or records Google Sheet changes.
 *
 * One copy of this script watches every sheet the website reads. When any of them is
 * edited, it waits until editing has stopped for a few minutes, then asks Vercel to
 * rebuild the site (about a minute). It also rebuilds once every night as a safety net.
 *
 * SETUP (one time, about 3 minutes):
 *   1. Go to https://script.google.com → New project. Name it "UC Track Auto-Publish".
 *   2. Delete the sample code and paste in this whole file. Click Save.
 *   3. In Vercel: Project → Settings → Git → Deploy Hooks → name "Google Sheets",
 *      branch "main" → Create. Copy the URL it gives you.
 *   4. Back here: Project Settings (gear icon) → Script Properties → Add property
 *        Property: DEPLOY_HOOK_URL     Value: (paste the Vercel URL)
 *      Save.
 *   5. Choose the function "install" in the toolbar and click Run. Approve the
 *      permission prompt (it needs to read when your sheets were last changed).
 *
 * It also watches each rebuild and EMAILS YOU if a sheet change broke a page (a sheet can't
 * be read, a schedule tab comes up empty, results or records suddenly disappear) or if a
 * rebuild never finishes. Alerts go to the Google account that runs this script; to send
 * them somewhere else, add a script property ALERT_EMAIL (comma-separate several addresses).
 * After pasting in a new copy of this file, run "install" again and approve the new
 * permission (sending email as you).
 *
 * Any time you want the site updated right away: choose "publishNow" and click Run.
 * To check the site right now: choose "checkSiteNow" and click Run (see the log).
 * When a new season's sheet starts, add its ID to SHEETS below (and tell whoever
 * maintains the site so the season page points at it).
 */

const SHEETS = {
  'Cross Country 2026 schedule + results': '1nwcdNnP79GTJ2oOyuho_3OtGSTL8IjFPLcByorqJgp4',
  'Winter 2026-27 schedule + results': '1rMiu8Lxe1p2f07VtMHoc0dxZPrnbRzsTOob1kCQaNbY',
  'Spring 2027 schedule + results': '13pkOkK16goAU_pfKyi6gp-tc1REA2N44sitbYQUEVj4',
  'Cross Country records': '1mbIoosLcV2dlaS5n439sfQ0JEFtkyNn1L_MQWmXP_qA',
  'Winter boys records': '1bbsb1bb727pSgLEgBJdkB7SJkFnKUaba27gbljnUuNA',
  'Winter girls records': '1JAKX8cuBBCyh7QcQV0ZuoryYDyDQNVs79JkSQ_QLh5k',
  'Spring boys records': '19m7JR2KRS5jrw6j55sd2kbM6mquVl6Chuc4VNvCvGFk',
  'Spring girls records': '1KxHDNfW7sArpwP5iS-YOMNBfZXh36QYTcmmRvYMJyYk',
};

/** Minutes of no editing before publishing, so a burst of meet-day edits makes one rebuild. */
const QUIET_MINUTES = 3;

/** The site's health report, written by every build. */
const HEALTH_URL = 'https://www.uctrack.com/build-info.json';

/** A rebuild that hasn't shown up on the site after this many minutes is reported. */
const REBUILD_LATE_MINUTES = 20;

function install() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkForChanges').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('nightlyRebuild').timeBased().atHour(3).everyDays(1).inTimezone('America/New_York').create();
  PropertiesService.getScriptProperties().setProperty('lastPublishedEdit', String(latestEdit_()));
  Logger.log('Installed. Watching %s sheets.', Object.keys(SHEETS).length);
}

function checkForChanges() {
  checkSite_();
  const props = PropertiesService.getScriptProperties();
  const latest = latestEdit_();
  const published = Number(props.getProperty('lastPublishedEdit') || 0);
  if (latest <= published) return;
  if (Date.now() - latest < QUIET_MINUTES * 60 * 1000) return; // still editing; check again next run
  if (rebuild_('sheet edited')) props.setProperty('lastPublishedEdit', String(latest));
}

function publishNow() {
  rebuild_('manual');
  PropertiesService.getScriptProperties().setProperty('lastPublishedEdit', String(latestEdit_()));
}

function nightlyRebuild() {
  rebuild_('nightly');
}

function latestEdit_() {
  let latest = 0;
  Object.keys(SHEETS).forEach((name) => {
    try {
      latest = Math.max(latest, DriveApp.getFileById(SHEETS[name]).getLastUpdated().getTime());
    } catch (e) {
      Logger.log('Could not read "%s": %s', name, e);
    }
  });
  return latest;
}

function rebuild_(reason) {
  const hook = PropertiesService.getScriptProperties().getProperty('DEPLOY_HOOK_URL');
  if (!hook) throw new Error('Add the DEPLOY_HOOK_URL script property first (see setup step 4).');
  const res = UrlFetchApp.fetch(hook, { method: 'post', muteHttpExceptions: true });
  const ok = res.getResponseCode() >= 200 && res.getResponseCode() < 300;
  Logger.log('Rebuild (%s): %s %s', reason, res.getResponseCode(), ok ? 'started' : res.getContentText());
  const props = PropertiesService.getScriptProperties();
  if (ok && !props.getProperty('rebuildRequestedAt')) props.setProperty('rebuildRequestedAt', String(Date.now()));
  if (!ok) alert_('Rebuild request failed', 'Vercel refused the rebuild request (' + reason + '): HTTP ' + res.getResponseCode() + '\n\n' + res.getContentText().slice(0, 500));
  return ok;
}

/* ------------------------------------------------------------------ */
/* Watching the site after each rebuild                                */
/* ------------------------------------------------------------------ */

/** Run by hand to see the current health report in the log. */
function checkSiteNow() {
  const h = fetchHealth_();
  Logger.log(h ? JSON.stringify({ built: h.built, ok: h.ok, problems: h.problems }, null, 2) : 'Could not read ' + HEALTH_URL);
  checkSite_();
}

function fetchHealth_() {
  try {
    const res = UrlFetchApp.fetch(HEALTH_URL + '?t=' + Date.now(), { muteHttpExceptions: true, headers: { 'Cache-Control': 'no-cache' } });
    if (res.getResponseCode() !== 200) return null;
    return JSON.parse(res.getContentText());
  } catch (e) {
    return null;
  }
}

/** Compares the newest build's report with the last one and emails when something broke. */
function checkSite_() {
  const props = PropertiesService.getScriptProperties();
  const h = fetchHealth_();
  const requested = Number(props.getProperty('rebuildRequestedAt') || 0);

  if (!h || !h.builtAt) {
    if (requested && Date.now() - requested > REBUILD_LATE_MINUTES * 60000) {
      alertOnce_('health-unreadable', 'uctrack.com health check unreadable', 'The site\'s health report (' + HEALTH_URL + ') could not be read. The site may be down or the last rebuild may have failed. Check Vercel → Deployments.');
    }
    return;
  }
  const lastSeen = Number(props.getProperty('lastBuiltAt') || 0);
  if (h.builtAt <= lastSeen) {
    // No new build yet. Report a rebuild that never arrived.
    if (requested && Date.now() - requested > REBUILD_LATE_MINUTES * 60000) {
      alertOnce_('late-' + requested, 'uctrack.com rebuild did not finish', 'A rebuild was requested ' + Math.round((Date.now() - requested) / 60000) + ' minutes ago but the site still shows the build from ' + h.built + '.\n\nThe build probably failed. Check Vercel → Deployments for the error. Your sheet edits are safe; the site is showing the last good version.');
      props.deleteProperty('rebuildRequestedAt');
    }
    return;
  }

  // A new build is live: look for problems and for things that disappeared since the last build.
  props.deleteProperty('rebuildRequestedAt');
  const problems = (h.problems || []).slice();
  const before = JSON.parse(props.getProperty('lastCounts') || '{}');
  Object.keys(h.counts || {}).forEach((name) => {
    const now = h.counts[name]; const was = before[name];
    if (!was) return;
    if (was.meetsWithResults > now.meetsWithResults) {
      problems.push(name + ': ' + (was.meetsWithResults - now.meetsWithResults) + ' meet(s) no longer show results (' + was.meetsWithResults + ' → ' + now.meetsWithResults + '). A results tab may have been renamed, moved, hidden, or re-dated so it no longer matches its meet.');
    }
    if (was.resultRows >= 20 && now.resultRows < was.resultRows * 0.85) {
      problems.push(name + ': result rows dropped from ' + was.resultRows + ' to ' + now.resultRows + '. Columns on a results tab may have moved.');
    }
    if (was.meets && now.meets < was.meets) {
      problems.push(name + ': schedule went from ' + was.meets + ' to ' + now.meets + ' meets. (Fine if you removed a meet on purpose.)');
    }
    if (was.rows >= 5 && now.rows < was.rows - 2) {
      problems.push(name + ': records table went from ' + was.rows + ' to ' + now.rows + ' rows. Rows or columns on that tab may have moved.');
    }
  });
  props.setProperty('lastBuiltAt', String(h.builtAt));
  props.setProperty('lastCounts', JSON.stringify(h.counts || {}));
  if (problems.length) {
    alertOnce_('problems-' + problems.join('|'), 'uctrack.com: ' + problems.length + ' problem(s) after the latest update',
      'The site rebuilt at ' + h.built + ' and found:\n\n• ' + problems.join('\n\n• ') +
      '\n\nWhat to do: check the Google Sheet named above (an edit in the last few minutes is the likely cause), fix it, and the site rebuilds on its own a few minutes later. Pages that could not be read keep showing their last good version.\n\nFull report: ' + HEALTH_URL);
  } else {
    props.deleteProperty('lastAlertKey');
  }
}

/** Sends an alert unless the very same one was already sent (so a lasting problem emails once). */
function alertOnce_(key, subject, body) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('lastAlertKey') === key) return;
  alert_(subject, body);
  props.setProperty('lastAlertKey', key);
}

function alert_(subject, body) {
  const to = PropertiesService.getScriptProperties().getProperty('ALERT_EMAIL') || Session.getEffectiveUser().getEmail();
  if (!to) { Logger.log('ALERT (no email address): %s\n%s', subject, body); return; }
  MailApp.sendEmail(to, subject, body);
  Logger.log('Alert emailed to %s: %s', to, subject);
}
