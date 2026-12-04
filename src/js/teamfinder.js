/* Team finder for the Chapters page.
   A visitor types a ZIP code or "City, ST" (looked up in /js/places.json, offline, in the browser),
   or chooses "Use my location": a consent step on the page first, then the browser's own permission
   prompt. The location is used only to sort chapters by distance and is never stored or sent anywhere. */
(function () {
  var root = document.querySelector('[data-teamfinder]');
  if (!root || !window.L) return;
  var $ = function (s) { return root.querySelector(s); };
  var data = JSON.parse($('[data-tf-data]').textContent);
  var joinUrl = $('[data-tf-join]').getAttribute('href');
  var placesUrl = $('[data-tf-places]').getAttribute('href');
  var STATES = {AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming'};
  var NAME2ST = {}; Object.keys(STATES).forEach(function (k) { NAME2ST[STATES[k].toLowerCase()] = k; });

  data.forEach(function (c) {
    var m = c.id.match(/^([A-Z]{2,3}|[A-Za-z .]+?) - (.+)$/);
    c.name = m ? m[2] : c.id;
    c.where = m ? (STATES[m[1]] || (m[1] === 'MEX' ? 'Mexico' : m[1])) : c.id;
    if (!m) c.name = c.id;
  });

  var map = L.map($('[data-tf-map]'), { scrollWheelZoom: false, zoomControl: true, worldCopyJump: true });
  var ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/';
  L.tileLayer(ESRI + 'World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, attribution: 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors' }).addTo(map);
  L.tileLayer(ESRI + 'World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, pane: 'overlayPane' }).addTo(map);
  map.setView([39.5, -96], window.innerWidth < 700 ? 3 : 4);
  map.on('focus', function () { map.scrollWheelZoom.enable(); });
  map.on('blur', function () { map.scrollWheelZoom.disable(); });

  /* The dot is drawn inside the marker, so it can grow without moving the marker Leaflet positions. */
  var icon = function (cls) { return L.divIcon({ className: 'tf__mk ' + (cls || ''), html: '<i class="tf__dot"></i>', iconSize: [18, 18], iconAnchor: [9, 9], popupAnchor: [0, -12] }); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); };
  var popup = function (c) {
    return '<div class="tf__pop"><b>' + esc(c.name) + '</b><span>' + esc(c.where) + (c.approx ? ' · general area' : '') + '</span>' +
      (c.dist != null ? '<span class="tf__pop-d">' + fmt(c.dist) + '</span>' : '') +
      '<a class="btn btn--blue" href="' + joinUrl + '">Join the Team</a><small>Pick “' + esc(c.id) + '” on the Join form.</small></div>';
  };
  data.forEach(function (c) {
    c.marker = L.marker([c.lat, c.lng], { icon: icon(), title: c.name, keyboard: true }).addTo(map).bindPopup(function () { return popup(c); });
    c.marker.on('click', function () { select(c, false); });
  });

  var list = $('[data-tf-list]'), status = $('[data-tf-status]'), none = $('[data-tf-none]'), you = null, current = null;
  var fmt = function (mi) { return mi < 1 ? 'under a mile away' : Math.round(mi).toLocaleString() + (Math.round(mi) === 1 ? ' mile away' : ' miles away'); };
  var dist = function (a, b, c, d) {
    var R = 3958.8, r = Math.PI / 180, x = (c - a) * r, y = (d - b) * r;
    var h = Math.sin(x / 2) * Math.sin(x / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(y / 2) * Math.sin(y / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  };

  function select(c, fly) {
    if (current) current.marker.setIcon(icon());
    current = c; c.marker.setIcon(icon('is-on')); c.marker.setZIndexOffset(1000);
    Array.prototype.forEach.call(list.children, function (li) { li.classList.toggle('is-on', li.dataset.id === c.id); });
    if (fly) { map.flyTo([c.lat, c.lng], Math.max(map.getZoom(), 9), { duration: 0.8 }); setTimeout(function () { c.marker.openPopup(); }, 850); }
  }

  function render(items) {
    list.innerHTML = '';
    items.forEach(function (c, i) {
      var li = document.createElement('li');
      li.dataset.id = c.id; li.style.setProperty('--i', i);
      li.innerHTML = '<button type="button"><span class="tf__n">' + (i + 1) + '</span><span class="tf__t"><b>' + esc(c.name) + '</b><span>' + esc(c.where) + (c.approx ? ' · general area' : '') + '</span></span>' +
        (c.dist != null ? '<span class="tf__d">' + (c.dist < 1 ? '<1' : Math.round(c.dist).toLocaleString()) + '<small>mi</small></span>' : '') + '</button>';
      li.querySelector('button').addEventListener('click', function () { select(c, true); });
      list.appendChild(li);
    });
    var had = root.classList.contains('has-results');
    root.classList.toggle('has-results', items.length > 0);
    if (had !== items.length > 0) setTimeout(function () { map.invalidateSize(); }, 30);
  }

  function near(lat, lng, label) {
    data.forEach(function (c) { c.dist = dist(lat, lng, c.lat, c.lng); });
    var sorted = data.slice().sort(function (a, b) { return a.dist - b.dist; });
    var top = sorted.filter(function (c) { return c.dist <= 150; }).slice(0, 8);
    if (you) map.removeLayer(you);
    you = L.marker([lat, lng], { icon: L.divIcon({ className: 'tf__you', iconSize: [22, 22], iconAnchor: [11, 11] }), interactive: false }).addTo(map);
    if (!top.length) {
      render(sorted.slice(0, 3)); none.hidden = false;
      status.textContent = 'No chapter within 150 miles of ' + label + '. The closest are listed below.';
    } else {
      render(top); none.hidden = true;
      status.textContent = top.length + (top.length === 1 ? ' chapter' : ' chapters') + ' near ' + label + ', closest first.';
    }
    var shown = (top.length ? top : sorted.slice(0, 3)).map(function (c) { return [c.lat, c.lng]; });
    shown.push([lat, lng]);
    map.flyToBounds(L.latLngBounds(shown).pad(0.25), { duration: 0.9, maxZoom: 10 });
  }

  var places = null;
  function loadPlaces() {
    if (places) return Promise.resolve(places);
    status.textContent = 'Looking that up…';
    return fetch(placesUrl).then(function (r) { return r.json(); }).then(function (p) { places = p; return p; });
  }

  function byName(q) {
    var t = q.toLowerCase();
    return data.filter(function (c) { return (c.name + ' ' + c.where + ' ' + c.id).toLowerCase().indexOf(t) !== -1; });
  }

  $('[data-tf-form]').addEventListener('submit', function (e) {
    e.preventDefault();
    var q = $('[data-tf-q]').value.trim();
    if (!q) { status.textContent = 'Type a ZIP code, or a city and state, such as Denver, CO.'; return; }
    var zip = q.match(/^\d{5}/);
    if (zip) {
      loadPlaces().then(function (p) {
        var pt = p.zip[zip[0]];
        if (pt) near(pt[0], pt[1], 'ZIP ' + zip[0]);
        else status.textContent = 'We could not find ZIP ' + zip[0] + '. Try a city and state instead.';
      }).catch(function () { status.textContent = 'The lookup did not load. Please try again.'; });
      return;
    }
    var m = q.match(/^(.+?)[,\s]+([A-Za-z]{2}|[A-Za-z ]{4,})$/);
    var st = m && (m[2].length === 2 ? m[2].toUpperCase() : NAME2ST[m[2].trim().toLowerCase()]);
    if (m && st && STATES[st]) {
      loadPlaces().then(function (p) {
        var pt = p.city[(m[1].trim() + '|' + st).toLowerCase()];
        if (pt) near(pt[0], pt[1], m[1].trim() + ', ' + st);
        else nameSearch(q);
      }).catch(function () { nameSearch(q); });
      return;
    }
    nameSearch(q);
  });

  function nameSearch(q) {
    var hits = byName(q);
    data.forEach(function (c) { c.dist = null; });
    none.hidden = !!hits.length;
    if (!hits.length) { render([]); status.textContent = 'No chapter matches “' + q + '”. Try a ZIP code, or a city and state.'; return; }
    render(hits.slice(0, 12));
    status.textContent = hits.length + (hits.length === 1 ? ' chapter matches' : ' chapters match') + ' “' + q + '”.';
    map.flyToBounds(L.latLngBounds(hits.map(function (c) { return [c.lat, c.lng]; })).pad(0.3), { duration: 0.9, maxZoom: 9 });
  }

  /* Location: our consent step first, then the browser's permission prompt. */
  var me = $('[data-tf-me]'), consent = $('[data-tf-consent]');
  me.addEventListener('click', function () {
    if (!navigator.geolocation) { status.textContent = 'This browser cannot share a location. Type a ZIP code instead.'; return; }
    consent.hidden = false; me.setAttribute('aria-expanded', 'true'); consent.querySelector('[data-tf-allow]').focus();
  });
  $('[data-tf-cancel]').addEventListener('click', function () { consent.hidden = true; me.setAttribute('aria-expanded', 'false'); me.focus(); });
  $('[data-tf-allow]').addEventListener('click', function () {
    consent.hidden = true; me.setAttribute('aria-expanded', 'false');
    status.textContent = 'Waiting for your browser’s permission…';
    navigator.geolocation.getCurrentPosition(function (pos) {
      near(pos.coords.latitude, pos.coords.longitude, 'you');
    }, function (err) {
      status.textContent = err.code === 1
        ? 'Location was not shared. That’s fine: type a ZIP code or a city instead.'
        : 'Your location could not be found. Type a ZIP code or a city instead.';
      $('[data-tf-q]').focus();
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
  });
})();
