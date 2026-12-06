/* LIFE Runners: small behaviors. Everything here is optional. The pages read fine without it. */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasIO = 'IntersectionObserver' in window;
  function all(sel, el) { return [].slice.call((el || d).querySelectorAll(sel)); }
  function noop() {}

  /* Header: menu, height for sticky offsets, shadow once you scroll, course-progress line */
  var mast = d.querySelector('.masthead'), btn = d.querySelector('.menu-btn'), nav = d.getElementById('nav'), bar = d.querySelector('.masthead__bar');
  if (mast) {
    var setMast = function () { root.style.setProperty('--mast', mast.offsetHeight + 'px'); };
    setMast(); addEventListener('resize', setMast);
    var cssProgress = window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()');
    var ticking = false;
    var onScroll = function () {
      if (ticking) return; ticking = true;
      requestAnimationFrame(function () {
        mast.classList.toggle('is-stuck', scrollY > 24);
        if (bar && !cssProgress) { var max = root.scrollHeight - innerHeight; bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, scrollY / max) : 0) + ')'; }
        ticking = false;
      });
    };
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }
  if (btn && nav && mast) {
    var menu = function (open) {
      nav.style.setProperty('--top', mast.getBoundingClientRect().bottom + 'px');
      btn.setAttribute('aria-expanded', String(open)); d.body.classList.toggle('nav-open', open);
      /* While the menu is open, the page behind it is out of reach of the keyboard and screen readers */
      all('main, .foot, .helpbar').forEach(function (el) { el.inert = open; });
    };
    /* On phones and tablets each menu group opens and closes on a tap. The group you are in starts open. */
    var panel = matchMedia('(max-width: 1120px)');
    all('.has-sub > a', nav).forEach(function (a) {
      var li = a.parentNode;
      if (li.classList.contains('is-here')) li.classList.add('is-open');
      a.addEventListener('click', function (e) {
        if (!panel.matches) return;
        e.preventDefault(); e.stopPropagation();
        var open = !li.classList.contains('is-open');
        li.classList.toggle('is-open', open); a.setAttribute('aria-expanded', String(open));
      });
    });
    btn.addEventListener('click', function () { menu(btn.getAttribute('aria-expanded') !== 'true'); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) menu(false); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && d.body.classList.contains('nav-open')) { menu(false); btn.focus(); } });
  }

  /* Things that arrive in order as they come into view */
  if (hasIO && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    all('[data-reveal]').forEach(function (el) { el.classList.add('pre'); io.observe(el); });
  }

  /* Home film: plays only while on screen, never with reduced motion or data saver, and can always be paused */
  all('[data-film]').forEach(function (film) {
    var v = film.querySelector('video'), t = film.querySelector('[data-film-toggle]'), userPaused = false;
    if (!v) return;
    var saver = navigator.connection && navigator.connection.saveData;
    var label = function () { if (!t) return; var say = v.paused ? 'Play film' : 'Pause film'; t.setAttribute('aria-pressed', String(v.paused)); t.querySelector('span').textContent = say; t.title = say; };
    if (t) {
      t.hidden = false;
      t.addEventListener('click', function () { if (v.paused) { userPaused = false; v.play().catch(noop); } else { userPaused = true; v.pause(); } });
      v.addEventListener('play', label); v.addEventListener('pause', label);
    }
    v.addEventListener('playing', function () { film.classList.add('is-playing'); });
    if (!reduce && !saver && hasIO) {
      var seen = false, go = function () { if (seen && !userPaused && v.paused) v.play().catch(noop); };
      new IntersectionObserver(function (es) {
        es.forEach(function (e) { seen = e.isIntersecting; if (seen) go(); else if (!v.paused) v.pause(); });
      }, { threshold: 0.12 }).observe(v);
      /* Some phones refuse to start a film until the first touch. Try once more then. */
      d.addEventListener('touchstart', go, { once: true, passive: true });
    }
    label();
  });

  /* Relay map: the four arms draw in kickoff order, once, when the map is on screen */
  all('[data-xmap]').forEach(function (m) {
    if (reduce || !hasIO) return;
    var scope = m.closest('section') || d, kick = scope.querySelector('[data-kick]');
    m.classList.add('is-live'); if (kick) kick.classList.add('is-live');
    new IntersectionObserver(function (es, o) {
      if (!es[0].isIntersecting) return;
      m.classList.add('is-drawn'); if (kick) kick.classList.add('is-drawn'); o.disconnect();
    }, { threshold: 0.4 }).observe(m);
  });

  /* Relay page: select a city on the map or in the list to show that leg */
  all('.legpanels').forEach(function (box) {
    var scope = box.closest('section') || d, picks = all('[data-pick]', scope), panels = all('[data-leg]', box);
    var show = function (leg) {
      panels.forEach(function (p) { var off = p.dataset.leg !== leg; p.classList.toggle('is-off', off); p.setAttribute('aria-hidden', off ? 'true' : 'false'); });
      picks.forEach(function (b) { var on = b.dataset.pick === leg; b.classList.toggle('is-on', on); if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    };
    picks.forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.pick); }); });
    scope.classList.add('is-pickable');
    var asked = (location.search.match(/[?&]leg=([a-z]+)/) || [])[1];
    show(asked && box.querySelector('[data-leg="' + asked + '"]') ? asked : panels[0] && panels[0].dataset.leg);
  });

  /* Lists by year (talks, media): pick a year, search by keyword, or show only video, audio or articles */
  all('[data-ylist]').forEach(function (w) {
    var gs = all('.ygroup', w), rail = all('.yrail button', w), ys = w.querySelector('[data-year]'), q = w.querySelector('[data-q]'),
      kinds = all('[data-kind]', w), kind = '', c = w.querySelector('[data-count]'), more = w.querySelector('[data-more]'), none = w.querySelector('[data-none]'),
      one = w.dataset.one, many = w.dataset.many, year = '', limit = 40;
    gs.forEach(function (g) {
      g._li = all('li', g); g._n = g.querySelector('[data-n]'); g._w = g.querySelector('[data-w]');
      g._li.forEach(function (li) { li._t = li.textContent.toLowerCase(); li._k = li.getAttribute('data-k') || ''; li._x = li.hasAttribute('data-x'); });
    });
    var say = function (n) { return n + ' ' + (n === 1 ? one : many); };
    var run = function () {
      var words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean), n = 0, rows = 0, shown = 0, per = {}, total = 0, cap = year ? 1e9 : limit;
      gs.forEach(function (g) {
        var y = g.dataset.y, m = 0, vis = 0, on = !year || y === year;
        g._li.forEach(function (li) {
          var ok = (!kind || li._k === kind) && words.every(function (x) { return li._t.indexOf(x) > -1; });
          if (ok && !li._x) m++;                       /* a cancelled event stays on the list but is not counted */
          if (ok && on) { rows++; if (!li._x) n++; var v = shown < cap; li.hidden = !v; if (v) { shown++; vis++; } } else li.hidden = true;
        });
        per[y] = m; total += m; g.hidden = !vis;
        if (g._n) g._n.textContent = m; if (g._w) g._w.textContent = m === 1 ? one : many;
      });
      rail.forEach(function (b) {
        var y = b.dataset.y, on = y === year, nn = b.querySelector('[data-n]');
        b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on));
        if (y) { nn.textContent = per[y]; b.classList.toggle('is-empty', !per[y]); b.setAttribute('aria-label', y + ', ' + say(per[y])); } else nn.textContent = total;
      });
      if (ys) ys.value = year;
      c.textContent = say(n) + (year ? ' in ' + year : '') + ({ video: ' with video', audio: ' with audio', read: ' with an article' }[kind] || '') + (words.length ? ' for “' + q.value.trim() + '”' : '');
      none.hidden = rows > 0; more.hidden = rows <= shown;
    };
    var pick = function (y) { year = y; limit = 40; run(); };
    rail.forEach(function (b) { b.addEventListener('click', function () { pick(b.dataset.y === year ? '' : b.dataset.y); }); });
    if (ys) ys.addEventListener('change', function () { pick(ys.value); });
    q.addEventListener('input', function () { limit = 40; run(); });
    kinds.forEach(function (b) {
      var k = b.dataset.kind, nn = b.querySelector('[data-kn]');
      if (k) { var cnt = 0; gs.forEach(function (g) { g._li.forEach(function (li) { if (li._k === k) cnt++; }); }); if (!cnt) b.hidden = true; else if (nn) nn.textContent = cnt; }
      b.addEventListener('click', function () {
        kind = k; limit = 40;
        kinds.forEach(function (o) { var on = o === b; o.classList.toggle('is-on', on); o.setAttribute('aria-pressed', String(on)); });
        run();
      });
    });
    more.addEventListener('click', function () { limit += 80; run(); });
    run();
    if (hasIO && !reduce) {
      w.classList.add('is-live');
      new IntersectionObserver(function (es, o) { if (es[0].isIntersecting) { w.classList.add('is-drawn'); o.disconnect(); } }, { threshold: 0.2 }).observe(w.querySelector('.yrail') || w);
    }
  });

  /* Gear: pick a kind of gear or search by name */
  all('[data-shop]').forEach(function (w) {
    var items = all('.shop__grid li', w), cats = all('.shop__cats button', w), q = w.querySelector('[data-q]'), c = w.querySelector('[data-count]'), none = w.querySelector('[data-none]'), cat = '';
    items.forEach(function (li) { li._t = li.textContent.toLowerCase(); li._c = '|' + (li.dataset.cats || '') + '|'; });
    var run = function () {
      var words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean), n = 0;
      items.forEach(function (li) {
        var ok = (!cat || li._c.indexOf('|' + cat + '|') > -1) && words.every(function (x) { return li._t.indexOf(x) > -1; });
        li.hidden = !ok; if (ok) n++;
      });
      cats.forEach(function (b) { var on = b.dataset.cat === cat; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
      c.textContent = n + (n === 1 ? ' item' : ' items') + (cat ? ' in ' + cat : ''); none.hidden = n > 0;
    };
    cats.forEach(function (b) { b.addEventListener('click', function () { cat = b.dataset.cat; run(); }); });
    q.addEventListener('input', run); run();
    /* The jersey block above the catalog: each button shows that group's jerseys in the list and moves down to it */
    all('[data-jump-cat]').forEach(function (b) {
      b.addEventListener('click', function () { cat = b.dataset.jumpCat; q.value = 'jersey'; run(); w.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); });
    });
  });

  /* Forms that come from WordPress (Join, photos): show the right fields, check what is required, then send or explain */
  all('form[data-gf]').forEach(function (form) {
    var fields = all('.gf__field', form), note = form.querySelector('.gf__note');
    var controls = function (f) { return all('input,select,textarea', f).filter(function (c) { return c.type !== 'hidden'; }); };
    var answer = function (id) { var c = form.querySelector('[name="input_' + id + '"]:checked'); return c ? c.value : ''; };
    var sync = function () {
      fields.forEach(function (f) {
        if (!f.dataset.showField) return;
        var show = answer(f.dataset.showField) === f.dataset.showValue;
        f.hidden = !show;
        all('input,select,textarea', f).forEach(function (c) { c.disabled = !show; });
      });
    };
    form.addEventListener('change', sync); sync();
    var fail = function (f, msg) { var e = f.querySelector('.gf__error'); e.textContent = msg; e.hidden = false; f.classList.add('is-bad'); };
    var say = function (html, good) { note.innerHTML = html; note.hidden = false; note.classList.toggle('is-good', !!good); note.focus(); };
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var first = null; note.hidden = true;
      fields.forEach(function (f) {
        f.classList.remove('is-bad'); f.querySelector('.gf__error').hidden = true;
        if (f.hidden) return;
        var cs = controls(f), mail = cs.filter(function (c) { return c.type === 'email' && c.value && !c.checkValidity(); })[0];
        if (mail) { fail(f, 'Please check this email address.'); first = first || f; return; }
        if (!f.hasAttribute('data-required') || !cs.length) return;
        var ok = cs[0].type === 'radio' || cs[0].type === 'checkbox' ? cs.some(function (c) { return c.checked; }) : cs.every(function (c) { return String(c.value).trim() !== ''; });
        if (!ok) { fail(f, cs.length > 1 && cs[0].type !== 'radio' ? 'Please fill in every part of this.' : 'Please answer this one.'); first = first || f; }
      });
      if (first) { first.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); var c = controls(first)[0]; if (c) c.focus({ preventScroll: true }); return; }
      var partner = form.querySelector('[data-partner]'), giveNext = partner && partner.checked;
      if (!form.dataset.live) { if (giveNext) { location.href = form.dataset.give; return; } say('<b>Thank you!</b> Sign-ups start arriving here on launch day.', true); return; }
      var btn = form.querySelector('[type=submit]'), body = new FormData();
      new FormData(form).forEach(function (v, k) { body.append(k.replace(/\./g, '_'), v); });
      btn.disabled = true;
      fetch(form.dataset.endpoint, { method: 'POST', body: body }).then(function (r) { return r.json(); }).then(function (j) {
        btn.disabled = false;
        if (j && j.is_valid) { if (giveNext) location.href = form.dataset.give; else if (form.dataset.done) location.href = form.dataset.done; else { form.reset(); sync(); say(j.confirmation_message || '<b>Thank you.</b> We have it.', true); } return; }
        var msgs = (j && j.validation_messages) || {}, hit = null, box = d.createElement('div');
        Object.keys(msgs).forEach(function (id) { var f = form.querySelector('[data-field="' + id + '"]'); if (f) { box.innerHTML = msgs[id]; fail(f, box.textContent); hit = hit || f; } });
        if (hit) hit.scrollIntoView({ block: 'center' }); else say('<b>This did not send.</b> Please try again in a minute.');
      }).catch(function () { btn.disabled = false; say('<b>This did not send.</b> Please check your connection and try again.'); });
    });
  });

  /* Chapters: find one by state, city, or nation */
  /* Growth chart: point at, touch, or arrow along the line to read a year */
  all('[data-grow]').forEach(function (g) {
    var pts; try { pts = JSON.parse(g.dataset.grow); } catch (e) { return; }
    var plot = g.querySelector('.grow__plot'), svg = g.querySelector('svg'), tip = g.querySelector('.grow__tip'),
      dot = g.querySelector('.grow__dot--hover'), cross = g.querySelector('.grow__cross'), W = svg.viewBox.baseVal.width, at = -1;
    var show = function (i) {
      at = Math.max(0, Math.min(pts.length - 1, i)); var p = pts[at], r = svg.getBoundingClientRect(), k = r.width / W;
      dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.t); cross.setAttribute('x1', p.x); cross.setAttribute('x2', p.x);
      tip.innerHTML = '<b>' + p.y + '</b>' + p.n + ' teammates' + (p.w ? ', ' + p.w : '');
      tip.hidden = false; g.classList.add('is-on');
      var half = tip.offsetWidth / 2, x = Math.max(half, Math.min(r.width - half, p.x * k));
      tip.style.left = x + 'px'; tip.style.top = p.t * k + 'px';
    };
    var hide = function () { g.classList.remove('is-on'); tip.hidden = true; at = -1; };
    var near = function (e) {
      var r = svg.getBoundingClientRect(), x = ((e.touches ? e.touches[0].clientX : e.clientX) - r.left) / r.width * W, best = 0;
      pts.forEach(function (p, i) { if (Math.abs(p.x - x) < Math.abs(pts[best].x - x)) best = i; });
      show(best);
    };
    plot.addEventListener('pointermove', near); plot.addEventListener('pointerdown', near);
    plot.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); });
    plot.addEventListener('blur', hide);
    plot.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show(at < 0 ? pts.length - 1 : at + (e.key === 'ArrowRight' ? 1 : -1)); }
      else if (e.key === 'Escape') hide();
    });
  });

  /* Print button (the Creed page) */
  all('[data-print]').forEach(function (b) { b.hidden = false; b.addEventListener('click', function () { window.print(); }); });

  /* Chapter finder: the list stays folded until someone types a place or asks for all of it */
  all('[data-finder]').forEach(function (w) {
    var rows = all('.finder__list li', w), list = w.querySelector('.finder__list'), q = w.querySelector('[data-q]'),
      none = w.querySelector('[data-none]'), allBtn = w.querySelector('[data-all]'), open = false;
    rows.forEach(function (li) { li._p = li.dataset.place.toLowerCase(); li._i = all('i', li); li._i.forEach(function (i) { i._t = i.textContent.toLowerCase(); }); });
    var show = function () {
      var t = q.value.trim().toLowerCase(), n = 0;
      rows.forEach(function (li) {
        var whole = !t || li._p.indexOf(t) > -1, any = false;
        li._i.forEach(function (i) { var ok = whole || i._t.indexOf(t) > -1; i.hidden = !ok; if (ok) any = true; });
        li.hidden = !any; if (any) n++;
      });
      list.hidden = !t && !open;
      none.hidden = n > 0;
      if (allBtn) { allBtn.hidden = !!t; allBtn.setAttribute('aria-expanded', String(open)); allBtn.textContent = open ? 'Hide the list' : 'Show all chapters'; }
    };
    q.addEventListener('input', show);
    if (allBtn) allBtn.addEventListener('click', function () { open = !open; show(); });
    /* A link straight to the list, such as /chapters/#find from the menu, still starts folded. */
    show();
  });

  /* Help page on phones: once the big numbers scroll away, keep the two 24 hour lines one tap away */
  var callbar = d.getElementById('callbar'), calls = d.getElementById('calls');
  if (callbar && calls && hasIO) {
    new IntersectionObserver(function (es) { var e = es[0]; callbar.classList.toggle('is-on', !e.isIntersecting && e.boundingClientRect.top < 0); }).observe(calls);
  }

  /* A little life as the page scrolls: cards and rows rise into view in turn, big numbers count up once, and the growth line draws itself */
  if (hasIO && !reduce) {
    var cards = '.lanes li, .story, .herocard, .ryear, .milestones li, .dod, .huddle__cards > *, .said li, .repcards li, .fact, .ways__step, .tips > div, .repchunk, .scene__photo, .pacetable, .shop__grid li, .tf__results li, .recog figure, .legs li';
    var rise = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rise.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px' });
    all(cards).forEach(function (el) {
      if (el.hasAttribute('data-reveal') || el.getBoundingClientRect().top < innerHeight * 0.9) return;
      var sib = 0, p = el.previousElementSibling; while (p && sib < 5) { sib++; p = p.previousElementSibling; }
      el.style.setProperty('--stagger', (sib * 70) + 'ms');
      el.classList.add('pre', 'pre--soft'); rise.observe(el);
    });
    var count = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return; count.unobserve(e.target);
        var el = e.target, full = el.textContent, m = full.match(/^(\D*?)([\d,]*\.?\d+)(.*)$/s);
        if (!m) return;
        var end = parseFloat(m[2].replace(/,/g, '')), dec = (m[2].split('.')[1] || '').length, comma = m[2].indexOf(',') > -1, t0 = null, dur = Math.min(1600, 700 + end / 40);
        el.setAttribute('aria-label', full.trim());
        var fmt = function (v) { var x = v.toFixed(dec); if (comma) x = Number(x).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }); return m[1] + x + m[3]; };
        var step = function (ts) { if (!t0) t0 = ts; var k = Math.min(1, (ts - t0) / dur), ease = 1 - Math.pow(1 - k, 3); el.textContent = fmt(end * ease); if (k < 1) requestAnimationFrame(step); else el.textContent = full; };
        el.textContent = fmt(0); requestAnimationFrame(step);
      });
    }, { threshold: 0.6 });
    all('.bib__num, .message__num').forEach(function (el) { if (/\d/.test(el.textContent)) count.observe(el); });
    all('.grow__plot, svg .grow__line').slice(0, 1).forEach(function () {
      var line = d.querySelector('.grow__line'), area = d.querySelector('.grow__area');
      if (!line || !line.getTotalLength) return;
      var len = line.getTotalLength(); line.style.strokeDasharray = len; line.style.strokeDashoffset = len; if (area) area.style.opacity = 0;
      new IntersectionObserver(function (es, o) {
        if (!es[0].isIntersecting) return; o.disconnect();
        line.style.transition = 'stroke-dashoffset 1.8s cubic-bezier(.3,.7,.2,1)'; line.style.strokeDashoffset = 0;
        if (area) { area.style.transition = 'opacity 1.2s ease .9s'; area.style.opacity = ''; }
      }, { threshold: 0.4 }).observe(line.ownerSVGElement || line);
    });
  }
})();
/* Facts of Life: pack the cards into even columns so every column ends on the same line */
(function () {
  var walls = document.querySelectorAll('.factwall');
  if (!walls.length) return;
  walls.forEach(function (wall) {
    var cards = Array.prototype.slice.call(wall.children);
    wall.classList.add('factwall--packed');
    var last = 0;
    function pack() {
      var rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      var n = Math.max(1, Math.min(3, Math.floor((wall.clientWidth + rem) / (17 * rem + rem))));
      if (n === last && wall.dataset.packed) return;
      last = n; wall.dataset.packed = '1';
      wall.innerHTML = '';
      var cols = [], lists = [], h = [];
      for (var i = 0; i < n; i++) {
        var li = document.createElement('li'); li.className = 'factcol';
        var ul = document.createElement('ul'); ul.className = 'factcol__list';
        li.appendChild(ul); wall.appendChild(li); cols.push(li); lists.push(ul); h.push(0);
      }
      wall.classList.add('factwall--packing');
      cards.forEach(function (c) {
        var k = h.indexOf(Math.min.apply(null, h));
        lists[k].appendChild(c); h[k] += c.offsetHeight + rem;
      });
      wall.classList.remove('factwall--packing');
    }
    pack();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { last = 0; pack(); });
    var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(pack, 150); });
  });
})();
