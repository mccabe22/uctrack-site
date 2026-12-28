/*
 * The WordPress site loaded past seasons and record-book tabs from the server on demand.
 * On the static site those are pre-built files; this maps the old requests onto them
 * so the original page scripts keep working unchanged.
 */
(function () {
  'use strict';
  var nativeFetch = window.fetch;
  if (!nativeFetch || window.__ucStaticArchive) return;
  window.__ucStaticArchive = true;

  function mapUrl(input, init) {
    var url;
    try { url = new URL(typeof input === 'string' ? input : input.url, window.location.href); } catch (e) { return null; }
    var p = url.searchParams;
    if (p.has('uc_xc_year')) return '/archive/xc-' + p.get('uc_xc_year') + '.html';
    if (p.has('uc_spring_legacy_year')) return '/archive/spring-legacy-' + p.get('uc_spring_legacy_year') + '.html';
    if (p.has('uc_spring_year')) return '/archive/spring-' + p.get('uc_spring_year') + '.html';
    if (p.has('uc_winter_legacy')) return '/archive/winter-legacy-' + p.get('uc_winter_legacy') + '.html';
    if (p.has('uc_winter_year')) return '/archive/winter-' + p.get('uc_winter_year') + '.html';
    if (url.pathname.indexOf('/wp-json/uc-records/v1/tab') === 0) {
      return '/records-data/' + encodeURIComponent(p.get('page') || '') + '/' + encodeURIComponent(p.get('tab') || '') + '.json';
    }
    if (url.pathname.indexOf('/wp-admin/admin-ajax.php') === 0 && init && typeof init.body === 'string') {
      var body = new URLSearchParams(init.body);
      if (body.get('action') === 'uc_xc_load_legacy_year') return '/archive/xc-legacy-' + body.get('year') + '.html';
    }
    return null;
  }

  // Past seasons and the record books come from the results database. If it does not answer, the saved copy is shown.
  var API = 'https://fghogpajdvpbrhifbedy.supabase.co/functions/v1/';
  function season(mapped) {
    var b = mapped.match(/^\/records-data\/([^/]+)\/([^/]+)\.json$/);
    if (b) return API + 'records?page=' + b[1] + '&tab=' + b[2];
    var m = mapped.match(/^\/archive\/(xc|spring|winter)(?:-legacy)?-(\d{4}(?:-\d{2})?)\.html$/);
    return m ? API + 'season?s=' + { xc: 'xc-', spring: 'outdoor-', winter: 'indoor-' }[m[1]] + m[2] : '';
  }
  function live(url, saved) {
    var stop = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (stop) stop.abort(); }, 6000);
    return nativeFetch.call(window, url, stop ? { signal: stop.signal } : {}).then(function (r) {
      if (!r.ok) throw new Error('unavailable');
      return r.text();
    }).then(function (html) {
      clearTimeout(timer);
      if (html.indexOf('<div class="uc-xc-native-list') !== 0 && html.indexOf('{"html":"<') !== 0) throw new Error('unexpected');
      return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }).catch(function () { clearTimeout(timer); return nativeFetch.call(window, saved, { credentials: 'same-origin' }); });
  }

  window.fetch = function (input, init) {
    var mapped = mapUrl(input, init);
    var key = mapped && season(mapped);
    if (key) return live(key, mapped);
    if (mapped) return nativeFetch.call(this, mapped, { credentials: 'same-origin' });
    return nativeFetch.apply(this, arguments);
  };

  // The latest finished season is already open on the page: refresh it from the database, unless a meet is open.
  function refresh() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-live-season]'), function (el) {
      var saved = el.getAttribute('data-live-season');
      live(season(saved), saved).then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
        if (html && !el.querySelector('details[open]')) el.innerHTML = html;
      }).catch(function () {});
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh); else refresh();
})();
