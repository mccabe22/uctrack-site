/* Adds a "Close results" bar to the bottom of each open meet, so long results can be closed without scrolling back up. */
(function () {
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
  }, true);
})();
