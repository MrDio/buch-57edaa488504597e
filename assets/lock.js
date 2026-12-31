/* Passwortschutz: fragt das Passwort ab und entschlüsselt Audio- und GME-Dateien im Browser.
   Wird nur im veröffentlichten Paket geladen (siehe tools/build_site.mjs). */
(function () {
  const cfg = window.__lockConfig, STORE = 'jadion-key';
  const T = {
    de: { title: 'Passwort eingeben', text: 'Ton und Hördatei sind geschützt.', ok: 'Öffnen', cancel: 'Abbrechen', wrong: 'Das Passwort stimmt nicht.', wait: 'Einen Moment …', fail: 'Die Datei konnte nicht geladen werden.' },
    pt: { title: 'Introduz a palavra-passe', text: 'O som e o ficheiro áudio estão protegidos.', ok: 'Abrir', cancel: 'Cancelar', wrong: 'A palavra-passe não está correta.', wait: 'Um momento …', fail: 'Não foi possível carregar o ficheiro.' }
  };
  const t = () => T[document.documentElement.lang] || T.de;
  const hex = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16));
  const toHex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
  const dec = (key, buf) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
  const imp = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  let key = null, asking = null;
  const cache = new Map();

  async function accept(raw) { const k = await imp(raw); await dec(k, hex(cfg.check)); key = k; }
  async function derive(pw) {
    const m = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.trim().normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
    return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: hex(cfg.salt), iterations: cfg.iter }, m, 256);
  }
  const ready = (async () => { try { const s = localStorage.getItem(STORE); if (s) await accept(hex(s)); } catch (e) {} })();

  function ask() {
    if (asking) return asking;
    return asking = new Promise(done => {
      const d = document.createElement('dialog'), x = t(); d.className = 'lock';
      d.innerHTML = '<form><h2></h2><p></p><input type="password" autocomplete="off" required><p class="err" role="alert"></p><div><button type="button"></button><button type="submit"></button></div></form>';
      const f = d.querySelector('form'), i = d.querySelector('input'), err = d.querySelector('.err'), [no, ok] = d.querySelectorAll('button');
      d.querySelector('h2').textContent = x.title; d.querySelector('p').textContent = x.text; i.setAttribute('aria-label', x.title);
      no.textContent = x.cancel; ok.textContent = x.ok;
      no.onclick = () => d.close();
      d.onkeydown = e => e.stopPropagation();
      d.onclose = () => { d.remove(); asking = null; done(!!key); };
      f.onsubmit = async e => {
        e.preventDefault(); ok.disabled = true; err.textContent = x.wait;
        try {
          const raw = await derive(i.value); await accept(raw);
          try { localStorage.setItem(STORE, toHex(raw)); } catch (e) {}
          d.close();
        } catch (e) { err.textContent = x.wrong; i.select(); }
        ok.disabled = false;
      };
      document.body.appendChild(d); d.showModal(); i.focus();
    });
  }
  async function load(url) {
    const r = await fetch(url + '.enc'); if (!r.ok) throw new Error(r.status);
    return dec(key, await r.arrayBuffer());
  }
  window.__lock = {
    async audio(url) { // Blob-Adresse oder null
      await ready; if (!key && !await ask()) return null;
      if (!cache.has(url)) cache.set(url, URL.createObjectURL(new Blob([await load(url)], { type: 'audio/mpeg' })));
      return cache.get(url);
    },
    async download(a) {
      await ready; if (!key && !await ask()) return;
      const url = a.getAttribute('href'), old = a.innerHTML; a.textContent = t().wait;
      try {
        const b = URL.createObjectURL(new Blob([await load(url)], { type: 'application/octet-stream' }));
        const l = document.createElement('a'); l.href = b; l.download = url.split('/').pop(); document.body.appendChild(l); l.click(); l.remove();
        setTimeout(() => URL.revokeObjectURL(b), 60000);
      } catch (e) { alert(t().fail); }
      a.innerHTML = old;
    }
  };
})();
