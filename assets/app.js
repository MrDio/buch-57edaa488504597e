/* Webbuch-App: sprachunabhängig. Alle Texte kommen aus books/<lang>/book.js (ui), Sprachliste aus books/index.js. */
(function () {
  const $ = id => document.getElementById(id);
  const au = $('au'), stage = $('stage'), pg = $('pg'), cap = $('cap');
  const idx = window.__bookIndex;
  let book = null, cur = 0, lang = null;

  function loadScript(src) {
    return new Promise((ok, fail) => {
      const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => fail(new Error(src)); document.head.appendChild(s);
    });
  }
  const codes = () => idx.languages.map(l => l.code);
  function pickLang() {
    const q = new URLSearchParams(location.search).get('lang');
    if (q && codes().includes(q)) return q;
    try { const s = localStorage.getItem('lang'); if (s && codes().includes(s)) return s; } catch (e) {}
    for (const n of navigator.languages || [navigator.language || '']) {
      const c = n.toLowerCase().split('-')[0]; if (codes().includes(c)) return c;
    }
    return idx.default;
  }
  const fmt = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => o[k]);

  let ticket = 0, primed = false;
  const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
  function stop() { ticket++; au.pause(); au.currentTime = 0; document.querySelectorAll('.hs.play').forEach(e => e.classList.remove('play')); }
  async function play(h) {
    stop(); const mine = ticket; let src = `books/${lang}/${h.audio}`;
    if (window.__lock) { // geschütztes Web-Paket: Passwort abfragen, im Browser entschlüsseln
      if (!primed) { primed = true; au.src = SILENCE; au.play().catch(() => {}); } // iOS: Ton direkt beim Tippen freischalten
      try { src = await window.__lock.audio(src); } catch (e) { src = null; }
      if (!src || mine !== ticket) return;
    }
    au.src = src; au.play().catch(() => {});
    document.querySelectorAll('.hs').forEach(e => { if (e.dataset.orig === h.orig) e.classList.add('play'); });
    cap.textContent = h.text;
  }
  au.onended = () => document.querySelectorAll('.hs.play').forEach(e => e.classList.remove('play'));

  function show(i) {
    stop(); cur = i; const ui = book.ui, total = book.pages.length;
    pg.src = `books/${lang}/` + (i === 0 ? book.cover : book.pages[i - 1].image); pg.alt = ui.pageAlt;
    stage.querySelectorAll('.hs').forEach(e => e.remove());
    (i === 0 ? [] : book.pages[i - 1].hotspots).forEach(h => {
      const d = document.createElement('div'); d.className = 'hs'; d.tabIndex = 0; d.dataset.orig = h.orig; d.title = h.id;
      Object.assign(d.style, { left: h.x / 210 * 100 + '%', top: h.y / 297 * 100 + '%', width: h.w / 210 * 100 + '%', height: h.h / 297 * 100 + '%' });
      d.onclick = () => play(h);
      d.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(h); } };
      stage.appendChild(d);
    });
    $('pn').textContent = i === 0 ? ui.cover : fmt(ui.page, { n: i, total });
    $('prev').disabled = i === 0; $('next').disabled = i === total;
    cap.textContent = i === 0 ? ui.capCover : ui.capIntro;
  }

  function renderChrome() {
    const ui = book.ui, d = book.downloads;
    document.documentElement.lang = lang;
    document.title = 'JADION – ' + book.title;
    $('bookTitle').textContent = book.title;
    $('prev').textContent = ui.prev; $('next').textContent = ui.next; $('stop').textContent = ui.stop;
    $('showhsLabel').textContent = ui.showFields; $('hint').textContent = ui.hint; $('notesTitle').textContent = ui.notesTitle;
    // innerHTML nur mit eigenen, vertrauenswürdigen Texten aus ui.json (kein Nutzerinput)
    $('notes').innerHTML = ui.notes.map(n => '<p>' + n + '</p>').join('');
    const base = `books/${lang}/`;
    $('dl').innerHTML = [
      d.pdf  ? `<a href="${base + d.pdf.file}" download>⬇ ${ui.dlPdf} <small>(${d.pdf.mb} MB)</small></a>` : '',
      d.gme  ? `<a class="alt" href="${base + d.gme.file}" download>⬇ ${ui.dlGme} <small>(${d.gme.mb} MB)</small></a>` : '',
      d.cover? `<a class="alt" href="${base + d.cover.file}" download>⬇ ${ui.dlCover}</a>` : ''
    ].filter(Boolean).join('');
    if (window.__lock) $('dl').querySelectorAll('a[href$=".gme"]').forEach(a => { a.onclick = e => { e.preventDefault(); window.__lock.download(a); }; });
    $('langs').innerHTML = '';
    idx.languages.forEach(l => {
      const b = document.createElement('button'); b.textContent = `${l.flag} ${l.label}`; b.title = l.title;
      b.setAttribute('aria-pressed', l.code === lang); b.onclick = () => setLang(l.code, true);
      $('langs').appendChild(b);
    });
  }

  async function setLang(code, keepPage) {
    const old = cur;
    if (!(window.__books && window.__books[code])) await loadScript(`books/${code}/book.js`);
    lang = code; book = window.__books[code];
    try { localStorage.setItem('lang', code); } catch (e) {}
    const u = new URL(location.href); u.searchParams.set('lang', code); history.replaceState(null, '', u);
    renderChrome(); show(keepPage ? Math.min(old, book.pages.length) : 0);
  }

  $('prev').onclick = () => show(cur - 1);
  $('next').onclick = () => show(cur + 1);
  $('stop').onclick = stop;
  $('showhs').onchange = e => stage.classList.toggle('show', e.target.checked);
  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' && cur < book.pages.length) show(cur + 1);
    if (e.key === 'ArrowLeft' && cur > 0) show(cur - 1);
    if (e.key === 'Escape') stop();
  });
  setLang(pickLang(), false);
})();
