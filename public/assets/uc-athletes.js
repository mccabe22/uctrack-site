(function () {
  var API = 'https://fghogpajdvpbrhifbedy.supabase.co/functions/v1/athletes';
  var q = document.getElementById('uca-q'), list = document.getElementById('uca-list'), box = document.getElementById('uca-profile');
  var title = document.getElementById('uca-title'), sub = document.getElementById('uca-sub');
  if (!q) return;
  var all = null, SEASON = { xc: 'Cross Country', indoor: 'Winter', outdoor: 'Spring' }, ORDER = ['xc', 'indoor', 'outdoor'];
  var CLS = { Freshman: 'Frosh', Sophomore: 'Soph' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function plain(s) { return s.normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').toLowerCase(); }
  function date(d) { var p = String(d || '').split('-'); return p.length === 3 ? +p[1] + '/' + +p[2] + '/' + p[0] : esc(d); }
  function get(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function years(a) { return a[3] === a[4] ? a[3] : a[3] + '–' + a[4]; }
  function ord(n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function load() { return all ? Promise.resolve(all) : get(API).then(function (j) { all = j.map(function (a) { a[5] = plain(a[1]); return a; }); return all; }); }

  function search() {
    var words = plain(q.value).split(/\s+/).filter(Boolean);
    if (!words.length || words.join('').length < 2) { list.innerHTML = ''; return; }
    load().then(function () {
      var hit = all.filter(function (a) { return words.every(function (w) { return a[5].split(/[\s-]+/).some(function (p) { return p.indexOf(w) === 0; }) || a[5].indexOf(w) === 0; }); });
      hit.sort(function (a, b) { return b[4] - a[4] || (a[1] < b[1] ? -1 : 1); });
      list.innerHTML = hit.length ? hit.slice(0, 40).map(function (a) { return '<a href="?id=' + a[0] + '" data-id="' + a[0] + '">' + esc(a[1]) + '<span>' + years(a) + '</span></a>'; }).join('') + (hit.length > 40 ? '<p class="uca-msg">' + (hit.length - 40) + ' more. Keep typing to narrow it down.</p>' : '')
        : '<p class="uca-msg">No athlete by that name. Try just the last name.</p>';
    }).catch(function () { list.innerHTML = '<p class="uca-msg">The athlete list didn’t load. Try again in a minute.</p>'; });
  }

  function bests(p) {
    if (!p.bests.length) return '';
    return '<h2>Personal bests</h2>' + ORDER.map(function (s) {
      var b = p.bests.filter(function (x) { return x.season === s; }); if (!b.length) return '';
      return '<h3>' + SEASON[s] + '</h3><table class="uca-table uca-pb"><thead><tr><th>' + (s === 'xc' ? 'Course' : 'Event') + '</th><th>Mark</th><th class="hide">Meet</th><th>Date</th></tr></thead><tbody>' + b.map(function (x) {
        return '<tr><td>' + esc(x.event) + '</td><td class="m">' + esc(x.mark) + (x.hand ? '<small>hand timed</small>' : x.wind ? '<small>wind-aided</small>' : '') + '</td><td class="hide">' + esc(x.meet) + '</td><td class="d">' + date(x.date) + '</td></tr>'; }).join('') + '</tbody></table>';
    }).join('');
  }
  // one card per event: school record, class records, then the best list ranks
  function spots(p) {
    var g = {}, keys = [];
    p.lists.forEach(function (l) { if (l.type === 'team_average') return; var k = l.season + '|' + l.event; if (!g[k]) { g[k] = { season: l.season, event: l.event, rec: [], rank: [] }; keys.push(k); }
      var c = l.cls ? (CLS[l.cls] || l.cls) : '';
      if (l.type === 'school_record') g[k].rec.push([c ? 1 : 0, c ? c + ' record' : l.season === 'xc' ? 'UC course record' : 'School record', l.mark]);
      else if (l.rank) g[k].rank.push([l.type === 'class_top10' ? 1 : 0, l.rank, (l.type === 'class_top10' ? c : 'All-time') + ' #' + l.rank, l.mark]); });
    if (!keys.length) return '';
    keys.sort(function (a, b) { return ORDER.indexOf(g[a].season) - ORDER.indexOf(g[b].season); });
    var has = function (o, t) { return o.rec.some(function (r) { return r[1] === t; }); };
    return '<h2>On the record lists</h2><ul class="uca-spots">' + keys.map(function (k) {
      var o = g[k], seen = {}, items = [];
      o.rec.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (r) { items.push(r[1] + ' (' + r[2] + ')'); });
      o.rank.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).forEach(function (r) {
        var c = r[2].split(' #')[0]; if (r[1] === 1 && has(o, r[0] ? c + ' record' : 'School record')) return;
        if (seen[c] && o.season !== 'x' && r[0]) return; seen[c] = 1; items.push(r[2] + ' (' + r[3] + ')'); });
      items = items.filter(function (x, i) { return items.indexOf(x) === i; });
      return '<li class="' + (o.rec.length && !o.rec[0][0] ? 'rec' : '') + '"><b>' + esc(o.event) + '</b><span>' + SEASON[o.season] + '<br>' + items.map(esc).join('<br>') + '</span></li>';
    }).join('') + '</ul>';
  }
  function results(p) {
    if (!p.results.length) return '';
    var g = [], by = {};
    p.results.forEach(function (r) { var k = r.season + r.label; if (!by[k]) { by[k] = { t: r.season === 'xc' ? 'Cross Country ' + r.label : r.season === 'indoor' ? 'Winter ' + r.label : 'Spring ' + r.label, rows: [] }; g.push(by[k]); } by[k].rows.push(r); });
    return '<h2>Results</h2>' + g.map(function (s, i) {
      var last = '', h = '', open = false;
      s.rows.forEach(function (r) {
        var m = r.date + r.meet;
        if (m !== last) { if (open) h += '</tbody></table>'; h += '<h4>' + esc(r.meet) + ' <span>' + date(r.date) + (r.season === 'xc' && r.venue ? ' · ' + esc(r.venue) : '') + '</span></h4><table class="uca-table uca-rs"><tbody>'; open = true; last = m; }
        var leg = r.kind === 'relay_leg', extra = leg ? (r.team ? 'Team ' + r.team : '') : (r.notes || '').replace(/^\s*\d+(st|nd|rd|th)( pl(ace)?)?\s*(–|·|-|$)\s*/i, '');
        h += '<tr><td>' + esc(r.event) + (r.round && !new RegExp(r.round, 'i').test(r.event || '') ? ' (' + esc(r.round) + ')' : '') + (leg ? ' leg' : '') + (extra ? '<small>' + esc(extra) + '</small>' : '') + '</td><td class="m">' + esc(r.mark || r.status || '–') + '</td><td class="p">' + (r.place ? ord(r.place) : '') + '</td></tr>';
      });
      return '<details' + (i === 0 ? ' open' : '') + '><summary>' + esc(s.t) + ' <em>(' + s.rows.length + ')</em></summary>' + h + '</tbody></table></details>';
    }).join('');
  }
  function show(id, push) {
    list.innerHTML = ''; box.innerHTML = '<p class="uca-msg">Loading…</p>';
    if (push) history.pushState(null, '', '?id=' + id);
    get(API + '?id=' + id).then(function (p) {
      var ys = p.results.map(function (r) { return +r.date.slice(0, 4); });
      title.textContent = p.name; sub.textContent = ys.length ? (Math.min.apply(0, ys) === Math.max.apply(0, ys) ? '' + ys[0] : Math.min.apply(0, ys) + '–' + Math.max.apply(0, ys)) + ' · ' + p.results.length + ' results' : '';
      document.title = p.name + ' – Union Catholic Cross Country | Track + Field'; q.value = '';
      box.innerHTML = (bests(p) + spots(p) + results(p) || '<p class="uca-msg">No results on file for this athlete.</p>') + '<p class="uca-note">Results go back to 2004. Relay legs are splits and don’t count as personal bests. Older meets were often hand timed. See something wrong? Tell Coach McCabe.</p>';
      if (push) window.scrollTo(0, 0);
    }).catch(function (e) { box.innerHTML = '<p class="uca-msg">' + (e.message === '404' ? 'That athlete wasn’t found. Search by name above.' : 'This page didn’t load. Try again in a minute.') + '</p>'; });
  }
  function route() {
    var id = new URLSearchParams(location.search).get('id');
    if (id && /^\d+$/.test(id)) show(id); else { box.innerHTML = ''; title.textContent = 'Athletes'; sub.textContent = 'Personal bests, record lists and every result since 2004'; load(); }
  }
  q.addEventListener('input', search);
  list.addEventListener('click', function (e) { var a = e.target.closest('a[data-id]'); if (a && !e.metaKey && !e.ctrlKey) { e.preventDefault(); show(a.getAttribute('data-id'), true); } });
  window.addEventListener('popstate', route);
  route();
})();
