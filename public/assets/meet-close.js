/* Adds a "Close results" bar to the bottom of each open meet, so long results can be closed without scrolling back up,
   and a small "Print" button (desktop only) beside the GIRLS heading that prints just that meet. */
(function () {
  function printMeet(d) {
    var card = d.closest('.uc-xc-native-meet') || d;
    var marked = [];
    function mark(el, cls) { el.classList.add(cls); marked.push([el, cls]); }
    // Hide everything on the page except this meet: every sibling along the path from the meet up to <body>.
    for (var el = card; el && el !== document.body && el.parentElement; el = el.parentElement) {
      if (el !== card) mark(el, 'uc-print-path');
      Array.prototype.forEach.call(el.parentElement.children, function (c) { if (c !== el) mark(c, 'uc-print-hide'); });
    }
    mark(card, 'uc-print-meet');
    mark(document.documentElement, 'uc-printing');
    var done = function () {
      window.removeEventListener('afterprint', done);
      marked.forEach(function (m) { m[0].classList.remove(m[1]); });
    };
    window.addEventListener('afterprint', done);
    window.print();
  }

  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (!(d instanceof HTMLDetailsElement) || !d.classList.contains('uc-xc-native-toggle') || !d.open) return;
    if (d.querySelector(':scope > .uc-meet-close')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'uc-meet-close';
    b.innerHTML = 'Close Results <span aria-hidden="true">&ndash;</span>';
    b.addEventListener('click', function () {
      d.open = false;
      var card = d.closest('.uc-xc-native-meet') || d;
      var top = card.getBoundingClientRect().top;
      if (top < 80) window.scrollBy(0, top - 90);
      var s = d.querySelector(':scope > summary'); if (s) s.focus({ preventScroll: true });
    });
    d.appendChild(b);

    // Print button: top-right of the last team column (GIRLS), on the same line as its heading.
    var teams = d.querySelectorAll('.uc-xc-native-team');
    var team = teams[teams.length - 1];
    if (team && !team.querySelector(':scope > .uc-meet-print')) {
      var p = document.createElement('button');
      p.type = 'button';
      p.className = 'uc-meet-print';
      p.setAttribute('aria-label', 'Print these results');
      p.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/></svg>Print';
      p.addEventListener('click', function () { printMeet(d); });
      team.appendChild(p);
    }
  }, true);
})();

/* Arriving from site search: open the season in the link (#season-2019), then open the meets
   that mention the searched words (?q=...) and highlight them. */
(function () {
  var params = new URLSearchParams(location.search);
  var q = params.getAll('q').join(' ').trim();
  var m = location.hash.match(/^#season-([\d-]+)$/);
  if (!q && !m) return;
  var terms = q.toLowerCase().split(/\s+/).filter(function (t) { return t.length > 1; });

  function markIn(root) {
    if (!terms.length) return [];
    var re = new RegExp('(' + terms.map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'gi');
    var test = new RegExp(re.source, 'i'), hits = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [], n;
    while ((n = walker.nextNode())) if (test.test(n.nodeValue) && !n.parentNode.closest('summary,script,style,mark')) nodes.push(n);
    nodes.forEach(function (node) {
      var frag = document.createDocumentFragment();
      node.nodeValue.split(re).forEach(function (part, i) {
        if (i % 2) { var mk = document.createElement('mark'); mk.className = 'uc-hit'; mk.textContent = part; frag.appendChild(mk); hits.push(mk); }
        else if (part) frag.appendChild(document.createTextNode(part));
      });
      node.parentNode.replaceChild(frag, node);
    });
    return hits;
  }

  // A meet matches when its text contains every searched word.
  function openMatches(root) {
    var meets = root.querySelectorAll('.uc-xc-native-meet');
    var scope = [];
    Array.prototype.forEach.call(meets, function (meet) {
      var t = meet.textContent.toLowerCase();
      if (terms.length && terms.every(function (w) { return t.indexOf(w) >= 0; })) {
        var d = meet.querySelector('details.uc-xc-native-toggle'); if (d) d.open = true;
        scope.push(meet);
      }
    });
    if (!scope.length) scope = [root];
    var hits = [];
    scope.forEach(function (s) { hits = hits.concat(markIn(s)); });
    var target = hits[0] || root;
    setTimeout(function () { target.scrollIntoView({ block: 'center' }); }, 50);
  }

  function run() {
    var season = m && document.querySelector('details[data-year="' + m[1] + '"], details[data-legacy-year="' + m[1] + '"]');
    if (!season) {
      var current = document.querySelector('details.uc-xc-native-season[open]') || document.querySelector('.article__content') || document.body;
      if (terms.length) openMatches(current);
      return;
    }
    if (!season.open) season.open = true;
    var tries = 0;
    (function wait() {
      // Past seasons load when opened; wait for their results to arrive.
      var body = season.querySelector('.uc-xc-native-meet, table');
      if (body || tries++ > 60) { if (terms.length) openMatches(season); else season.scrollIntoView(); return; }
      setTimeout(wait, 150);
    })();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
