// Script version: 3 (raise it with every change: the TV app keeps whichever copy is newer)
// Adds TV remote control to aryplus.tv and works around a playback bug the site has on TVs.
// It moves a highlight and clicks the site's own buttons. Ads and copy protection are left alone.
(function () {
  'use strict';
  // TizenBrew runs this in every frame, including ads.
  if (window !== window.top || !/(^|\.)aryplus\.tv$/.test(location.hostname)) return;
  if (window.__aryRemote) return;
  window.__aryRemote = true;

  // On a TV the site's player detaches the video to show an ad, the site takes that for a failed load and
  // attaches it again, and both stay stuck. Reporting an ordinary browser gives the ad its own video element.
  (function () {
    var real = navigator.userAgent;
    if (!/Tizen|SMART-TV/i.test(real)) return;
    var version = (real.match(/\d+\.\d+\.\d+\.\d+/) || ['94.0.4606.31'])[0];
    var desktop = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + version + ' Safari/537.36';
    Object.defineProperty(Navigator.prototype, 'userAgent', { configurable: true, get: function () { return desktop; } });
  })();

  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, IME_DONE: 65376, IME_CANCEL: 65385,
    PLAY: 415, PAUSE: 19, PLAY_PAUSE: 10252, STOP: 413, FORWARD: 417, REWIND: 412 };
  var TARGETS = 'a[href],button,input,select,textarea,[role="button"],[role="menuitem"],[role="tab"],' +
    '.favorite-icon,.password-toggle-icon,.netflix-player';
  // Card buttons duplicate the card's own link; sliders are covered by the seek keys and the TV's volume.
  var SKIP = '.main-card__action-btn,.main-card__play-icon,.progress-bar,.volume-slider,.swiper-button,' +
    '.slide-dot,[href$="#top"],[disabled],input[type="hidden"]';
  var FOCUS = 'data-ary-remote-focus'; // An attribute, because the site rewrites class names.
  var current = null;
  var ring = null;
  var lastPath = '';
  var userMoved = false; // Until the first press, the starting choice follows the page as it loads.

  function $(sel, root) { return (root || document).querySelector(sel); }
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function addStyle() {
    if ($('#ary-remote-style')) return;
    var s = document.createElement('style');
    s.id = 'ary-remote-style';
    // Smooth scrolling falls behind when a remote button is held down. The site has thousands of blur effects
    // and loading shimmers, which are too heavy for a TV.
    s.textContent = 'html,body{scroll-behavior:auto!important}' +
      '*,*::before,*::after{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}' +
      '[class*="shimmer"],[class*="shimmer"]::before,[class*="shimmer"]::after{animation:none!important}';
    // Rows that are off the screen aren't laid out or painted until they come near.
    s.textContent += '.card-style-slider{content-visibility:auto;contain-intrinsic-size:1px 400px}';
    (document.head || document.documentElement).appendChild(s);
  }

  // ---- What can be selected ----

  function isShown(el) {
    var r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    var cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.pointerEvents !== 'none';
  }

  function scope() {
    if (document.fullscreenElement) return document.fullscreenElement;
    var dialogs = all('.modal.show,[role="dialog"][aria-modal="true"],.offcanvas.show').filter(isShown);
    if (dialogs.length) return dialogs[dialogs.length - 1];
    return fullPlayer() || document;
  }

  // Leaves out distant rows, because measuring them would make the TV lay them out.
  function nearTargets() {
    var far = all('.card-style-slider').filter(function (row) {
      var r = row.getBoundingClientRect();
      return r.bottom < -innerHeight || r.top > innerHeight * 2;
    });
    return all(TARGETS, scope()).filter(function (el) {
      var row = far.length && el.closest('.card-style-slider');
      return !row || far.indexOf(row) === -1;
    });
  }

  // Slow checks, so they run only on the few elements that are about to be chosen.
  function canSelect(el) {
    if (el.matches(SKIP) || el.closest('.slick-cloned')) return false;
    if (el.parentElement && el.parentElement.closest('a[href],button')) return false;
    return fitsPlayer(el) && isShown(el) && isOnTop(el);
  }

  // A player inside a page is one target that opens full screen. Its buttons are used there.
  function fitsPlayer(el) {
    var box = el.closest('.netflix-player');
    return !box || (el === box) !== !!fullPlayer();
  }

  // False when something else, such as the next hero slide or an open menu, is drawn over the element.
  function isOnTop(el) {
    var r = el.getBoundingClientRect();
    var x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (y < 0 || y > innerHeight) return true;
    if (x < 0 || x > innerWidth) return false;
    var hit = document.elementFromPoint(x, y);
    if (!hit || el.contains(hit) || hit.contains(el)) return true;
    var card = el.closest('.main-card');
    // The fixed header can cover an element that scrolling will uncover.
    return !!(card && card.contains(hit)) || !!hit.closest('header');
  }

  // ---- Highlight ----

  // The highlight is a box on top of the page, because the site clips anything drawn around its pictures.
  function drawRing() {
    if (!current || !document.documentElement.contains(current)) {
      if (ring) ring.style.display = 'none';
      return;
    }
    if (!ring) {
      ring = document.createElement('div');
      ring.id = 'ary-remote-ring';
      ring.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483646;pointer-events:none;box-sizing:border-box;' +
        'border:5px solid #b6ff00;border-radius:12px;box-shadow:0 0 0 2px #000';
    }
    // Only elements inside the full-screen element are visible in full screen.
    var parent = document.fullscreenElement || document.documentElement;
    if (ring.parentNode !== parent) parent.appendChild(ring);
    var r = current.getBoundingClientRect();
    var left = Math.max(2, r.left - 5), top = Math.max(2, r.top - 5);
    ring.style.display = 'block';
    ring.style.width = Math.min(innerWidth - 2, r.right + 5) - left + 'px';
    ring.style.height = Math.min(innerHeight - 2, r.bottom + 5) - top + 'px';
    ring.style.transform = 'translate(' + left + 'px,' + top + 'px)';
    if (r.bottom < 0 || r.top > innerHeight) ring.style.display = 'none';
  }

  function select(el) {
    if (current && current !== el) {
      current.removeAttribute(FOCUS);
      heroAutoplay(current, true);
    }
    current = el;
    if (el) {
      el.setAttribute(FOCUS, '');
      heroAutoplay(el, false);
    }
    drawRing();
  }

  function scrollTo(el) {
    for (var p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      if (p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY)) {
        var a = el.getBoundingClientRect(), b = p.getBoundingClientRect();
        if (a.top < b.top || a.bottom > b.bottom) p.scrollTop += a.top - b.top - (b.height - a.height) / 2;
      }
    }
    var r = el.getBoundingClientRect();
    if (el.closest('header') || document.fullscreenElement) return;
    if (r.top < 120 || r.bottom > innerHeight - 60) {
      window.scrollBy(0, r.top - Math.max(120, (innerHeight - r.height) / 2));
    }
  }

  function first() {
    var list = nearTargets().filter(function (el) {
      var r = el.getBoundingClientRect();
      return r.width > 3 && r.top >= 0 && (r.bottom <= innerHeight || el.matches('.netflix-player')) &&
        r.left >= 0 && r.right <= innerWidth && canSelect(el);
    });
    var by = function (sel) { return list.filter(function (el) { return el.matches(sel); })[0]; };
    return by('.play-pause-btn') || by('.netflix-player') || by('.swiper-slide-active a') || by('input') ||
      list.filter(function (el) { return !el.closest('header,nav,footer'); })[0] || list[0] || null;
  }

  function currentIsUsable() {
    return !!current && document.documentElement.contains(current) && isShown(current) && fitsPlayer(current) &&
      (scope() === document || scope().contains(current));
  }

  function isInView(el) {
    var r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight;
  }

  // ---- Carousels ----

  function hero(el) {
    var s = el && el.closest('.swiper');
    return s && s.swiper ? s.swiper : null;
  }

  // The hero banner changes by itself, which would carry the highlight off the screen.
  function heroAutoplay(el, on) {
    var s = hero(el);
    if (s && s.autoplay && s.params.autoplay && s.params.autoplay.enabled) s.autoplay[on ? 'start' : 'stop']();
  }

  function heroMove(s, dir) {
    var before = s.activeIndex;
    if (dir > 0) s.slideNext(200); else s.slidePrev(200);
    if (s.activeIndex === before) return;
    var slide = s.slides[s.activeIndex];
    var next = all(TARGETS, slide).filter(function (el) { return !el.matches(SKIP) && el.tagName === 'A'; });
    if (next.length) select(dir > 0 ? next[0] : next[next.length - 1]);
  }

  function rowMove(el, dir) {
    var slider = el.closest('.slick-slider');
    var slide = el.closest('.slick-slide');
    do { slide = dir > 0 ? slide.nextElementSibling : slide.previousElementSibling; }
    while (slide && slide.classList.contains('slick-cloned'));
    if (!slide) return;
    var next = all(TARGETS, slide).filter(function (t) { return !t.matches(SKIP); })[0];
    if (!next) return;
    select(next);
    bringIntoRow(slider, slide, dir, 6);
  }

  function bringIntoRow(slider, slide, dir, tries) {
    var r = slide.getBoundingClientRect(), box = slider.getBoundingClientRect();
    var right = Math.min(box.right, innerWidth);
    var hidden = dir > 0 ? r.right > right + 12 : r.left < Math.max(box.left, 0) - 12;
    if (!hidden || !tries) return;
    var arrow = $(dir > 0 ? '.swiper-button-next' : '.swiper-button-prev', slider.parentElement);
    if (!arrow || arrow.classList.contains('swiper-button-hidden')) return;
    arrow.click();
    setTimeout(function () {
      if (current && slide.contains(current)) bringIntoRow(slider, slide, dir, tries - 1);
    }, 650);
  }

  // ---- Moving ----

  function nearest(key) {
    var c = current.getBoundingClientRect();
    var vertical = key === KEY.UP || key === KEY.DOWN;
    var scored = [];
    nearTargets().forEach(function (el) {
      if (el === current) return;
      var r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      var mid = r.left + r.width / 2;
      if (mid < 0 || mid > innerWidth) return;
      var gapX = Math.max(0, r.left - c.right, c.left - r.right);
      var gapY = Math.max(0, r.top - c.bottom, c.top - r.bottom);
      var ahead, score;
      if (vertical) {
        ahead = key === KEY.DOWN ? r.top + r.height / 2 - (c.top + c.height / 2) : c.top + c.height / 2 - (r.top + r.height / 2);
        if (ahead < 8 || (gapY === 0 && gapX > 0)) return;
        score = gapY + gapX * 2 + Math.abs(r.left - c.left) * 0.1;
      } else {
        ahead = key === KEY.RIGHT ? mid - (c.left + c.width / 2) : c.left + c.width / 2 - mid;
        if (ahead < 8 || gapY > 20) return;
        score = gapX + gapY * 3 + Math.abs(r.top + r.height / 2 - c.top - c.height / 2) * 0.5;
      }
      scored.push({ el: el, score: score });
    });
    scored.sort(function (a, b) { return a.score - b.score; });
    for (var i = 0; i < scored.length && i < 150; i++) if (canSelect(scored[i].el)) return scored[i].el;
    return null;
  }

  function inFooter(el) { return !!el.closest('footer,[class*="footer"]'); }

  function move(key, isRetry) {
    if (!currentIsUsable() || (!isRetry && !isInView(current))) { select(first()); return; }
    var horizontal = key === KEY.LEFT || key === KEY.RIGHT;
    var dir = key === KEY.RIGHT ? 1 : -1;
    if (horizontal && current.closest('.slick-slide')) { rowMove(current, dir); return; }
    var next = nearest(key);
    if (horizontal && hero(current) && !(next && hero(next) === hero(current))) { heroMove(hero(current), dir); return; }
    // Long lists load more as the page scrolls, so give them a chance before going to the footer.
    if (key === KEY.DOWN && next && !isRetry && inFooter(next) && !inFooter(current)) {
      var from = current;
      window.scrollBy(0, innerHeight / 2);
      setTimeout(function () { if (current === from && currentIsUsable()) move(key, true); }, 700);
      return;
    }
    if (next) { select(next); scrollTo(next); }
    else if (key === KEY.UP) window.scrollTo(0, 0);
    else if (key === KEY.DOWN) window.scrollBy(0, innerHeight / 2);
  }

  // ---- Video ----

  function player() { return $('.netflix-player'); }

  // The player when it fills the screen, otherwise null.
  function fullPlayer() {
    var p = player();
    if (!p) return null;
    if (document.fullscreenElement && (document.fullscreenElement.contains(p) || p.contains(document.fullscreenElement))) return p;
    var r = p.getBoundingClientRect();
    return r.width >= innerWidth * 0.95 && r.height >= innerHeight * 0.95 ? p : null;
  }

  function showControls() {
    var p = player();
    if (p) p.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: innerWidth / 2, clientY: innerHeight / 2 }));
  }

  function press(sel) {
    var b = $(sel);
    if (!b || b.disabled) return false;
    b.click();
    return true;
  }

  function video() {
    var list = all('video').filter(isShown);
    return list.filter(function (v) { return !v.paused; })[0] || list[0];
  }

  function media(key) {
    // While an ad runs, the ad's video plays and the main one is paused.
    var v = video();
    if (!v) return;
    if (key === KEY.FORWARD || key === KEY.REWIND) {
      if (!press(key === KEY.FORWARD ? '.seek-forward' : '.seek-backward') && !player() && isFinite(v.duration)) {
        v.currentTime = Math.max(0, v.currentTime + (key === KEY.FORWARD ? 10 : -10));
      }
    } else {
      var play = key === KEY.PLAY || (key === KEY.PLAY_PAUSE && v.paused);
      if (play === v.paused && !press('.play-pause-btn') && !player()) { if (play) v.play(); else v.pause(); }
    }
    showControls();
  }

  // Videos start muted, so the first OK turns the sound on.
  function unmute() { return press('.autoplay-unmute-pill'); }

  // Full-screen video with no button selected: arrows seek, OK pauses, Up or Down brings up the buttons.
  function watchKey(key) {
    if (key === KEY.LEFT || key === KEY.RIGHT) media(key === KEY.RIGHT ? KEY.FORWARD : KEY.REWIND);
    else if (key === KEY.ENTER) { if (!unmute()) media(KEY.PLAY_PAUSE); }
    else {
      showControls();
      setTimeout(function () { select($('.play-pause-btn') || first()); }, 150);
    }
  }

  // Snips: Up and Down change the clip.
  function snipsKey(key) {
    var v = video();
    if (key === KEY.ENTER) { if (v) v.click(); return true; }
    if (key !== KEY.UP && key !== KEY.DOWN) return false;
    for (var p = v && v.parentElement; p; p = p.parentElement) {
      if (p.scrollHeight > p.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(p).overflowY)) {
        p.scrollBy({ top: (key === KEY.DOWN ? 1 : -1) * v.getBoundingClientRect().height, behavior: 'smooth' });
        return true;
      }
    }
    return false;
  }

  // ---- Back ----

  function back() {
    if (fullPlayer() && $('.settings-item') && isShown($('.settings-item'))) { press('.controls-row [aria-label="Settings"]'); return; }
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    var s = scope();
    if (s !== document && s !== fullPlayer()) {
      if (!press('.modal.show .btn-close,.offcanvas.show .btn-close')) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
      }
      return;
    }
    if (/^\/(home\/?)?$/.test(location.pathname)) {
      if (scrollY > 50) { window.scrollTo(0, 0); select(first()); return; }
      try {
        var app = window.tizen.application.getCurrentApplication();
        // The standalone app stays ready in the background, so that it opens at once next time.
        if (window.__aryKeepOpen) app.hide(); else app.exit();
      } catch (e) { history.back(); }
      return;
    }
    history.back();
  }

  // ---- Keys ----

  function isEditing() {
    var a = document.activeElement;
    return !!a && (a.tagName === 'TEXTAREA' || a.isContentEditable ||
      (a.tagName === 'INPUT' && !/^(button|submit|checkbox|radio|range)$/.test(a.type)));
  }

  function activate() {
    if (!currentIsUsable()) { select(first()); return; }
    if (current.matches('.netflix-player')) {
      // The site has no full-screen button while an ad plays.
      if (!press('.controls-row [aria-label="Fullscreen"]') && current.parentElement.requestFullscreen) {
        current.parentElement.requestFullscreen();
      }
      unmute();
      return;
    }
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(current.tagName) && !/^(submit|button|checkbox|radio)$/.test(current.type)) {
      current.focus(); // Opens the TV's on-screen keyboard.
    } else if (current.click) current.click();
    else current.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }

  function onKey(e) {
    if (!e.isTrusted) return;
    var key = e.keyCode;
    var arrow = key >= KEY.LEFT && key <= KEY.DOWN;
    if (isEditing()) {
      if (key === KEY.LEFT || key === KEY.RIGHT || key === KEY.ENTER) return;
      if (key === KEY.IME_DONE || key === KEY.IME_CANCEL || key === KEY.BACK) {
        document.activeElement.blur();
        if (key === KEY.BACK) { e.preventDefault(); e.stopImmediatePropagation(); }
        return;
      }
      if (arrow) document.activeElement.blur();
    }
    var isMedia = key === KEY.PLAY || key === KEY.PAUSE || key === KEY.PLAY_PAUSE || key === KEY.STOP ||
      key === KEY.FORWARD || key === KEY.REWIND;
    if (!arrow && !isMedia && key !== KEY.ENTER && key !== KEY.BACK) return;
    // The site's own shortcuts would otherwise act on the same press.
    e.preventDefault();
    e.stopImmediatePropagation();

    userMoved = true;
    if (key === KEY.BACK) { back(); return; }
    if (isMedia) { media(key); return; }
    var full = fullPlayer();
    if (full) {
      var usingButtons = currentIsUsable() && full.contains(current) && !full.classList.contains('hide-controls');
      if (!usingButtons) { select(null); watchKey(key); return; }
      showControls();
    }
    if (location.pathname === '/shorts' && !(current && current.closest('header')) && snipsKey(key)) return;
    if (key === KEY.ENTER) activate(); else move(key);
  }

  // Selects something when a page opens, and drops the highlight when its element goes away.
  function tick() {
    if (!document.body) return;
    addStyle();
    if (location.pathname !== lastPath) { lastPath = location.pathname; userMoved = false; select(null); }
    if (isEditing()) return;
    var full = fullPlayer();
    if (full) {
      if (current && (!currentIsUsable() || full.classList.contains('hide-controls'))) select(null);
      return;
    }
    if (location.pathname === '/shorts') return;
    if (!userMoved || !currentIsUsable()) {
      var start = first();
      if (start !== current) select(start);
    }
  }

  window.addEventListener('keydown', onKey, true);
  setInterval(tick, 500);
  setInterval(drawRing, 100); // Follows carousels and late-loading pictures.
  window.addEventListener('scroll', drawRing, true);
  tick();
})();
