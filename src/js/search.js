/* Site search. Pagefind builds the index at the end of each build.
   This draws the box and the results: the site's own pages first, then team updates, then devotions. */
const root = document.querySelector('[data-find]');
if (root) start();

function start() {
  const base = root.dataset.base || '/';
  const input = root.querySelector('[data-find-q]');
  const form = root.querySelector('form');
  const status = root.querySelector('[data-find-status]');
  const out = root.querySelector('[data-find-out]');
  const GROUPS = [
    { type: 'Pages', one: 'page', many: 'pages', first: 5 },
    { type: 'Team updates', one: 'team update', many: 'team updates', first: 5 },
    { type: 'Devotions', one: 'devotion', many: 'devotions', first: 5 }
  ];
  const MORE = 10;

  /* The index loads while the page is already usable, so typing straight away still gets an answer. */
  const ready = (async () => {
    const pf = await import(base + 'pagefind/pagefind.js');
    await pf.options({ baseUrl: base, excerptLength: 26 });
    pf.init();
    return pf;
  })();
  ready.catch(() => { status.textContent = 'Search is not working right now. The menu at the top reaches every page.'; });

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const count = (n, g) => n.toLocaleString('en-US') + ' ' + (n === 1 ? g.one : g.many);

  async function row(result, g) {
    const d = await result.data();
    const li = el('li');
    const a = el('a');
    a.href = d.url;
    a.append(el('b', '', (d.meta && d.meta.title) || d.url));
    if (d.meta && d.meta.date) a.append(el('span', 'find__when', d.meta.date));
    const p = el('p');
    if (g.type === 'Pages' && d.meta && d.meta.description) p.textContent = d.meta.description;
    else p.innerHTML = d.excerpt; /* Pagefind escapes the page text and adds only <mark> */
    a.append(p);
    li.append(a);
    return li;
  }

  let turn = 0;
  async function search(q) {
    const mine = ++turn;
    q = q.trim();
    const url = new URL(location.href);
    if (q) url.searchParams.set('q', q); else url.searchParams.delete('q');
    history.replaceState(null, '', url);
    if (q.length < 2) { out.replaceChildren(); status.textContent = ''; return; }

    let pagefind;
    try { pagefind = await ready; } catch (e) { return; }
    if (mine !== turn) return;
    const found = await Promise.all(GROUPS.map((g) => pagefind.search(q, { filters: { Type: g.type } })));
    if (mine !== turn) return;
    const parts = [];
    const sections = [];
    for (let i = 0; i < GROUPS.length; i++) {
      const g = GROUPS[i], results = found[i].results;
      if (!results.length) continue;
      parts.push(count(results.length, g));
      const sec = el('section', 'find__group');
      const h = el('h2', '', g.type + ' ');
      h.append(el('small', '', results.length.toLocaleString('en-US')));
      const list = el('ul', 'find__list');
      sec.append(h, list);
      let shown = 0;
      const more = el('button', 'btn btn--ghost find__more');
      more.type = 'button';
      const add = async (n) => {
        const rows = await Promise.all(results.slice(shown, shown + n).map((r) => row(r, g)));
        if (mine !== turn) return;
        list.append(...rows);
        shown += rows.length;
        const left = results.length - shown;
        if (left > 0) { more.textContent = 'Show ' + Math.min(MORE, left) + ' more ' + g.many; if (!more.isConnected) sec.append(more); }
        else more.remove();
      };
      more.addEventListener('click', () => add(MORE));
      await add(g.first);
      if (mine !== turn) return;
      sections.push(sec);
    }
    out.replaceChildren(...sections);
    const last = parts.pop();
    status.textContent = last
      ? (parts.length ? parts.join(', ') + ' and ' : '') + last + ' for “' + q + '”.'
      : 'Nothing matches “' + q + '”. Try a shorter word, or use the menu at the top.';
  }

  let timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => search(input.value), 220); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearTimeout(timer);
    search(input.value);
    if (matchMedia('(pointer: coarse)').matches) input.blur(); /* put the phone keyboard away so the results show */
  });

  const q = new URLSearchParams(location.search).get('q');
  if (q) { input.value = q; search(q); }
  else if (matchMedia('(pointer: fine)').matches) input.focus();
}
