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
