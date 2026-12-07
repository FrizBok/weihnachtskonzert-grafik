/* Shared renderer for editor preview and OBS output.
   WK.build(grafik, einstellungen) → HTMLElement inside a 1920×1080 .wk-stage. */
(function (global) {
  'use strict';

  // Graphic types: group, label, form fields [key, label, kind] and the text a new graphic starts with.
  const TYPEN = {
    person:   { gruppe: 'bauchbinde', label: 'Person',        felder: [['name', 'Name'], ['rolle', 'Rolle (max. 5 Wörter)']],
      vorlage: { name: 'Vorname Nachname', rolle: 'Gesang' } },
    titel:    { gruppe: 'bauchbinde', label: 'Titel / Lied',  felder: [['kicker', 'Kicker (Schreibschrift)'], ['titel', 'Titel'], ['info', 'Info-Zeile']],
      vorlage: { kicker: 'Jetzt live', titel: 'Liedtitel', info: 'Interpret' } },
    opener:   { gruppe: 'bauchbinde', label: 'Opener',        felder: [['oben', 'Wortmarke oben'], ['script', 'Schreibschrift'], ['unten', 'Unterzeile']],
      vorlage: { oben: 'THOMMYS', script: 'Weihnachtskonzert', unten: 'Benefiz-Gala · Live aus dem Löwenbräukeller München' } },
    spende:   { gruppe: 'bauchbinde', label: 'Spendenbinde',  felder: [['kicker', 'Kicker'], ['titel', 'Empfänger / Titel'], ['info', 'Dankessatz (wenn kein Stand)'], ['zeigeQR', 'QR-Code zeigen', 'bool'], ['zeigeStand', 'Spendenstand statt Dankessatz', 'bool']],
      vorlage: { kicker: 'Jetzt spenden für', titel: 'Kinderträume e.V.', info: 'Jeder Euro schenkt Kinderträume – Danke!' } },
    'fs-qr':   { gruppe: 'vollbild', label: 'Vollbild QR-Code',     felder: [['kicker', 'Kicker'], ['titel', 'Titel'], ['text', 'Hinweis'], ['zeigeLink', 'Link als Text zeigen', 'bool'], ['hintergrund', 'Hintergrund', 'bg']],
      vorlage: { kicker: 'Jetzt spenden für', titel: 'Kinderträume e.V.', text: 'Code mit dem Handy scannen' } },
    'fs-stand':{ gruppe: 'vollbild', label: 'Vollbild Spendenstand', felder: [['kicker', 'Kicker'], ['titel', 'Überschrift'], ['text', 'Zeile unter dem Betrag'], ['zeigeZiel', 'Fortschritt zum Ziel zeigen', 'bool'], ['hintergrund', 'Hintergrund', 'bg']],
      vorlage: { kicker: 'Danke!', titel: 'Bisher gespendet', text: 'für Kinderträume e.V.' } },
    'fs-kombi':{ gruppe: 'vollbild', label: 'Vollbild QR + Stand',   felder: [['kicker', 'Kicker'], ['titel', 'Titel'], ['text', 'Zeile'], ['zeigeZiel', 'Fortschritt zum Ziel zeigen', 'bool'], ['zeigeLink', 'Link als Text zeigen', 'bool'], ['hintergrund', 'Hintergrund', 'bg']],
      vorlage: { kicker: 'Jetzt spenden für', titel: 'Kinderträume e.V.', text: 'Jeder Euro schenkt Kinderträume' } },
    'fs-pause':{ gruppe: 'vollbild', label: 'Pausentafel',           felder: [['kicker', 'Kicker'], ['titel', 'Titel'], ['text', 'Zeile'], ['zeigeQR', 'QR-Code zeigen', 'bool'], ['zeigeStand', 'Spendenstand zeigen', 'bool'], ['hintergrund', 'Hintergrund', 'bg']],
      vorlage: { kicker: 'Kleine Pause', titel: 'Gleich geht’s weiter', text: 'Gleich spielen wir weiter' } },
    'fs-ende': { gruppe: 'vollbild', label: 'Endtafel',              felder: [['kicker', 'Kicker'], ['titel', 'Titel'], ['text', 'Zeile'], ['zeigeQR', 'QR-Code zeigen', 'bool'], ['zeigeStand', 'Spendenstand zeigen', 'bool'], ['hintergrund', 'Hintergrund', 'bg']],
      vorlage: { kicker: 'Von Herzen', titel: 'Danke fürs Zuschauen', text: 'Frohe Weihnachten aus München' } },
  };

  /** Fields of a new graphic: checkboxes on, background night blue, text from the type's template. */
  function standardFelder(typ) {
    const f = {};
    for (const [k, , art] of TYPEN[typ].felder) f[k] = art === 'bool' ? true : art === 'bg' ? 'nacht' : '';
    return Object.assign(f, TYPEN[typ].vorlage);
  }

  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const fmt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
  /** 12480 → "12.480 €" (design system: thousands dot, space before €) */
  const euro = (n) => fmt.format(Math.round(Number(n) || 0)) + ' €';

  function stand(e) {
    const s = (e && e.spenden) || {};
    const gesamt = (Number(s.betrag) || 0) + (Number(s.zusatz) || 0);
    const ziel = Number(s.ziel) || 0;
    return { gesamt, ziel, prozent: ziel > 0 ? Math.min(100, (gesamt / ziel) * 100) : 0 };
  }

  /** Five-pointed star with softly rounded tips, centred at (cx, cy). */
  function stern(c, cx, cy, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const w = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
      c.lineTo(cx + Math.cos(w) * rr, cy + Math.sin(w) * rr);
    }
    c.closePath();
    const g = c.createLinearGradient(cx, cy - r, cx, cy + r);
    g.addColorStop(0, '#fbeab4'); g.addColorStop(0.45, '#e2bb66'); g.addColorStop(1, '#c9973f');
    c.fillStyle = g; c.strokeStyle = g;
    c.lineJoin = 'round'; c.lineWidth = r * 0.16;
    c.fill(); c.stroke();
  }

  /**
   * Donation QR code with a golden star in the middle. Error correction Q (repairs up to 25 %)
   * lets the code lose its centre: the modules there are left out (5 to 6 % of the code) and the
   * star sits on the free square. Q instead of H keeps the code less dense (33 instead of 37
   * modules for the PayPal link), which reads better in the small corner tile. hell: light modules on a transparent background (inverted code for the
   * transparent QR corner).
   */
  function drawQR(cv, text, modul, hell) {
    const q = global.qrcode(0, 'Q'); q.addData(text); q.make();
    const n = q.getModuleCount(), s = modul || 8;
    cv.width = cv.height = n * s;
    const c = cv.getContext('2d');
    if (!hell) { c.fillStyle = '#fff8e6'; c.fillRect(0, 0, cv.width, cv.height); }
    // free square in the middle: an odd number of modules, about 22 % of the width
    let frei = Math.round(n * 0.22); if (frei % 2 === 0) frei += 1;
    const a = (n - frei) / 2, b = a + frei;
    c.fillStyle = hell ? '#fff8e6' : '#0a1430';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (x >= a && x < b && y >= a && y < b) continue;
      if (q.isDark(y, x)) c.fillRect(x * s, y * s, s, s);
    }
    stern(c, (n * s) / 2, (n * s) / 2 + s * 0.15, (frei * s) / 2 * 0.92);
  }

  const deco = () => `<span class="line top"></span><span class="line bot"></span>
    <span class="spark" style="right:34px;top:-11px"></span>
    <span class="spark" style="right:120px;bottom:-11px;animation-delay:1.4s"></span>
    <div class="dots">${Array.from({ length: 9 }, (_, i) => `<i style="left:${15 + i * 9}%;bottom:${10 + (i * 37) % 60}%;animation-delay:${(i * 0.7) % 6}s"></i>`).join('')}</div>`;

  function bauchbinde(g, e) {
    const f = g.felder || {}, el = document.createElement('div');
    el.className = 'lt ' + ({ opener: 'event', spende: 'donate' }[g.typ] || '');
    let inner = '';
    if (g.typ === 'person') inner = `<div class="txt"><div class="name goldtext">${esc(f.name)}</div><div class="role">${esc(f.rolle)}</div></div>`;
    if (g.typ === 'titel') inner = `<div class="txt"><div class="kicker">${esc(f.kicker)}</div><div class="title goldtext">${esc(f.titel)}</div><div class="sub">${esc(f.info)}</div></div>`;
    if (g.typ === 'opener') inner = `<div class="txt"><div class="ev-top goldtext">${esc(f.oben)}</div><div class="ev-script">${esc(f.script)}</div><div class="ev-sub">${esc(f.unten)}</div></div>`;
    if (g.typ === 'spende') {
      const link = e.spenden.link;
      inner = (f.zeigeQR && link ? `<div class="qr"><canvas data-qr></canvas></div>` : '') +
        `<div class="txt"><div class="kicker">${esc(f.kicker)}</div><div class="title goldtext">${esc(f.titel)}</div>` +
        (f.zeigeStand ? `<div class="amount goldtext">Bisher gespendet: <span data-betrag>${euro(stand(e).gesamt)}</span></div>` : `<div class="sub">${esc(f.info)}</div>`) + '</div>';
    }
    el.innerHTML = `<div class="bar"></div><div class="panel">${deco()}${inner}</div>`;
    return el;
  }

  // ----- fullscreen helpers -----
  // Adds the staggered rise-in animation (delay d seconds) to an element string starting with <div class="…">
  const r = (d, html) => html.replace(/^<div class="/, `<div style="--d:${d}s" class="rise `);
  const qrTile = (e, groesse, d) => e.spenden.link
    ? r(d, `<div class="fs-qr ${groesse}"><canvas data-qr></canvas></div>`)
    : r(d, `<div class="fs-noqr">QR-Code erscheint, sobald der Spendenlink in den Einstellungen eingetragen ist.</div>`);
  const linkText = (e) => esc(e.spenden.linkAnzeige || (e.spenden.link || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''));
  function zielBlock(e, groesse, d) {
    const s = stand(e);
    if (!s.ziel) return '';
    return r(d, `<div class="fs-goal ${groesse}"><div class="fs-track"><div class="fs-fill" data-fill></div></div>
      <div class="fs-goal-row"><span><b data-prozent>${Math.floor(s.prozent)} %</b> erreicht</span><span>Ziel ${euro(s.ziel)}</span></div></div>`);
  }

  function vollbild(g, e) {
    const f = g.felder || {}, el = document.createElement('div');
    el.className = 'fs fs--' + g.typ;
    const bg = f.hintergrund === 'plakat' ? 'plakat' : 'nacht';
    let body = '';
    const s = stand(e);

    if (g.typ === 'fs-qr') {
      body = `${qrTile(e, '', 0.45)}
        <div class="fs-col left">
          ${r(0.6, `<div class="fs-kicker">${esc(f.kicker)}</div>`)}
          ${r(0.75, `<div class="fs-title m goldtext">${esc(f.titel)}</div>`)}
          ${r(0.9, `<div class="fs-text">${esc(f.text)}</div>`)}
          ${f.zeigeLink && e.spenden.link ? r(1.05, `<div class="fs-link">${linkText(e)}</div>`) : ''}
        </div>`;
    }
    if (g.typ === 'fs-stand') {
      body = `<div class="fs-col">
          ${r(0.45, `<div class="fs-kicker">${esc(f.kicker)}</div>`)}
          ${r(0.6, `<div class="fs-label goldtext">${esc(f.titel)}</div>`)}
          ${r(0.75, `<div class="fs-amount goldtext" data-betrag>${euro(s.gesamt)}</div>`)}
          ${r(0.9, `<div class="fs-text">${esc(f.text)}</div>`)}
          ${f.zeigeZiel ? zielBlock(e, '', 1.05) : ''}
        </div>`;
    }
    if (g.typ === 'fs-kombi') {
      body = `<div class="fs-col">${qrTile(e, 'm', 0.45)}${f.zeigeLink && e.spenden.link ? r(0.6, `<div class="fs-qr-hint">${linkText(e)}</div>`) : ''}</div>
        <div class="fs-col left">
          ${r(0.6, `<div class="fs-kicker">${esc(f.kicker)}</div>`)}
          ${r(0.75, `<div class="fs-title m goldtext">${esc(f.titel)}</div>`)}
          ${r(0.9, `<div class="fs-text tight">${esc(f.text)}</div>`)}
          ${r(1.0, `<div class="fs-amount m goldtext gap" data-betrag>${euro(s.gesamt)}</div>`)}
          ${r(1.05, `<div class="fs-text after">bisher gespendet</div>`)}
          ${f.zeigeZiel ? zielBlock(e, 'm', 1.15) : ''}
        </div>`;
    }
    if (g.typ === 'fs-pause' || g.typ === 'fs-ende') {
      const qr = f.zeigeQR && e.spenden.link;
      const extras = (qr || f.zeigeStand) ? `<div class="fs-extras">
          ${qr ? r(1.0, `<div class="fs-qr s"><canvas data-qr></canvas></div>`) : ''}
          ${f.zeigeStand ? `<div class="fs-col">${r(1.1, `<div class="fs-text flat">Bisher gespendet</div>`)}${r(1.2, `<div class="fs-amount s goldtext" data-betrag>${euro(s.gesamt)}</div>`)}${qr && e.spenden.link ? r(1.3, `<div class="fs-text hint">${linkText(e)}</div>`) : ''}</div>` : ''}
        </div>` : '';
      body = `<div class="fs-col">
          ${r(0.45, `<div class="fs-kicker">${esc(f.kicker)}</div>`)}
          ${r(0.6, `<div class="fs-title goldtext">${esc(f.titel)}</div>`)}
          ${r(0.75, `<div class="fs-text">${esc(f.text)}</div>`)}
          ${extras}
        </div>`;
    }

    el.innerHTML = `<div class="fs-bg ${bg}"></div>${bg === 'plakat' ? '<div class="fs-veil"></div>' : ''}
      <div class="dots">${Array.from({ length: 9 }, (_, i) => `<i style="left:${8 + i * 10.5}%;bottom:${6 + (i * 29) % 40}%;animation-delay:${(i * 1.1) % 9}s"></i>`).join('')}</div>
      <span class="spark" style="left:300px;top:203px"></span>
      <span class="spark" style="right:300px;bottom:139px;animation-delay:1.6s"></span>
      <span class="fs-rule top"></span><span class="fs-rule bot"></span>
      <div class="fs-mark rise" style="--d:.3s"><div class="b1 goldtext">THOMMYS</div><div class="b2">Weihnachtskonzert</div></div>
      <div class="fs-body">${body}</div>
      ${e.fusszeile ? `<div class="fs-foot rise" style="--d:1.2s">${esc(e.fusszeile)}</div>` : ''}`;
    return el;
  }

  // ----- donation corner (Spendenstand mit Skala), switched on/off independently of the graphics -----
  const ECKE_STANDARD = { position: 'unten-rechts', titel: 'Bisher gespendet', skala: true, transparent: false, qrPosition: 'unten-links', qrTransparent: false };
  const ecke = (e) => Object.assign({}, ECKE_STANDARD, (e && e.spendenEcke) || {});
  /** 25000 → "25.000" (scale marks; the amount above carries the € sign) */
  const zahl = (n) => fmt.format(Math.round(n));

  /** Everything that changes the corner's layout (not the amount, which updates in place). */
  function eckeSignatur(e) {
    const k = ecke(e);
    // scale and transparent are not part of it: they switch with a transition on the same element
    return JSON.stringify([k.position, k.titel, stand(e).ziel]);
  }

  function spendenEcke(e) {
    const k = ecke(e), s = stand(e), el = document.createElement('div');
    const rechts = /rechts$/.test(k.position);
    el.className = `se se--${k.position}${rechts ? ' se--rechts' : ''}`;
    const skala = s.ziel > 0; // the scale is always built when there is a goal and only hidden by class
    // ticks every 25 %; labels are thinned out for long numbers so they never overlap the goal
    const laenge = zahl(s.ziel).length;
    const stufen = laenge <= 5 ? [0, 25, 50, 75, 100] : laenge <= 7 ? [0, 25, 50, 100] : [0, 50, 100];
    const marken = stufen.map((p) => `<span class="se-marke${p === 0 ? ' erste' : p === 100 ? ' letzte' : ''}" style="left:${p}%">${zahl((s.ziel * p) / 100)}</span>`).join('');
    el.innerHTML = `<div class="se-bar"></div><div class="se-panel"><span class="se-kasten"></span><span class="se-line"></span>
      <div class="se-kopf"><span class="se-titel">${esc(k.titel)}</span>${skala ? '<span class="se-prozent" data-prozent>' + Math.floor(s.prozent) + ' %</span>' : ''}</div>
      <div class="se-betrag goldtext" data-betrag>${euro(s.gesamt)}</div>
      ${skala ? `<div class="se-skala"><div class="se-track"><div class="se-fill" data-fill></div>${[25, 50, 75].map((p) => `<i style="left:${p}%"></i>`).join('')}</div><div class="se-marken">${marken}</div></div>` : ''}
    </div>`;
    eckeOptionen(el, e);
    return el;
  }

  /** Applies scale / transparent as classes, so CSS can animate the change. Returns true if the scale just appeared. */
  function eckeOptionen(el, e) {
    const k = ecke(e);
    const ohne = !(k.skala && stand(e).ziel > 0);
    const kamDazu = el.classList.contains('se--ohne-skala') && !ohne;
    el.classList.toggle('se--ohne-skala', ohne);
    el.classList.toggle('se--transparent', !!k.transparent);
    return kamDazu;
  }

  /** QR tile for the same corner; sits next to the donation corner when both are on. null without a link. */
  function spendenQr(e) {
    const link = e && e.spenden && e.spenden.link;
    if (!link) return null;
    const k = ecke(e), el = document.createElement('div');
    el.className = `sq sq--${k.qrPosition}`;
    // text under the code: the short link from the settings ("Link als Text"); empty = no text
    const text = String(e.spenden.linkAnzeige || '').trim();
    el.innerHTML = `<div class="sq-kachel${text ? '' : ' ohne-text'}"><span class="sq-kasten"></span>
      <div class="sq-code"><canvas data-qr></canvas><canvas data-qr-hell></canvas></div>${text ? `<div class="sq-text">${esc(text)}</div>` : ''}</div>`;
    qrOptionen(el, e);
    return el;
  }
  /** Transparent QR as a class, so CSS can cross-fade between the tile and the light code. */
  function qrOptionen(el, e) { el.classList.toggle('sq--transparent', !!ecke(e).qrTransparent); }
  const qrSignatur = (e) => JSON.stringify([ecke(e).qrPosition, e && e.spenden && e.spenden.link, e && e.spenden && e.spenden.linkAnzeige]);

  /** After the element is in the DOM: draw QR codes and set progress bar width. */
  function fertigstellen(el, e, fuellVerzoegerung) {
    el.querySelectorAll('canvas[data-qr]').forEach((cv) => { try { drawQR(cv, e.spenden.link, 10); } catch (err) { console.error('QR', err); } });
    el.querySelectorAll('canvas[data-qr-hell]').forEach((cv) => { try { drawQR(cv, e.spenden.link, 10, true); } catch (err) { console.error('QR', err); } });
    const s = stand(e);
    const fuellen = () => el.querySelectorAll('[data-fill]').forEach((f) => { f.style.width = s.prozent + '%'; });
    if (fuellVerzoegerung) setTimeout(fuellen, fuellVerzoegerung); else fuellen();
  }

  function build(g, e) {
    const t = TYPEN[g.typ];
    if (!t) { const d = document.createElement('div'); return d; }
    return t.gruppe === 'vollbild' ? vollbild(g, e) : bauchbinde(g, e);
  }

  /** Update donation figures in place; counts up from the shown value. */
  function aktualisiereStand(el, e, animiert) {
    const s = stand(e);
    el.querySelectorAll('[data-betrag]').forEach((n) => {
      const von = Number(n.dataset.wert ?? s.gesamt);
      n.dataset.wert = s.gesamt;
      if (!animiert || von === s.gesamt) { n.textContent = euro(s.gesamt); return; }
      // timer-based (not requestAnimationFrame) so it also finishes in hidden/throttled browser sources
      const t0 = Date.now(), dauer = 1800, ziel = String(s.gesamt);
      const iv = setInterval(() => {
        if (n.dataset.wert !== ziel) { clearInterval(iv); return; }
        const p = Math.min(1, (Date.now() - t0) / dauer), k = 1 - Math.pow(1 - p, 3);
        n.textContent = euro(von + (s.gesamt - von) * k);
        if (p >= 1) clearInterval(iv);
      }, 33);
    });
    el.querySelectorAll('[data-fill]').forEach((f) => { f.style.width = s.prozent + '%'; });
    el.querySelectorAll('[data-prozent]').forEach((p) => { p.textContent = Math.floor(s.prozent) + ' %'; });
  }

  function markiereWerte(el, e) {
    const s = stand(e);
    el.querySelectorAll('[data-betrag]').forEach((n) => { n.dataset.wert = s.gesamt; });
  }


  // ----- Countdown to the start of the broadcast (fullscreen, with golden bokeh lights) -----
  /** "12:34", or "1:02:03" from one hour on. Every digit in its own fixed-width box so nothing jitters. */
  function countdownText(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sek = s % 60;
    const zz = (n) => String(n).padStart(2, '0');
    return h ? `${h}:${zz(m)}:${zz(sek)}` : `${zz(m)}:${zz(sek)}`;
  }
  const ziffern = (t) => [...t].map((c) => (c === ':' ? '<b class="cd-sep">:</b>' : `<b>${c}</b>`)).join('');
  function bokeh() {
    let seed = 1312, out = '';
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const licht = (gr, a, t, art) => {
      const d = -rnd() * t;
      out += `<i class="${art}" style="--s:${gr.toFixed(0)}px;--a:${a.toFixed(2)};--t:${t.toFixed(0)}s;--dx:${((rnd() - .5) * 260).toFixed(0)}px;left:${(rnd() * 100).toFixed(1)}%;animation-delay:${d.toFixed(1)}s,${(-rnd() * 4).toFixed(1)}s"></i>`;
    };
    for (let i = 0; i < 26; i++) licht(90 + rnd() * 220, .06 + rnd() * .14, 70 + rnd() * 50, 'gross');
    for (let i = 0; i < 26; i++) licht(16 + rnd() * 34, .25 + rnd() * .35, 40 + rnd() * 30, 'mittel');
    for (let i = 0; i < 70; i++) licht(3 + rnd() * 5, .55 + rnd() * .45, 26 + rnd() * 20, 'klein');
    return `<div class="bokeh">${out}</div>`;
  }
  function countdownTafel(e) {
    const c = e.countdown || {};
    const el = document.createElement('div');
    el.className = 'fs cd-tafel';
    el.innerHTML = `<div class="fs-bg nacht"></div>${bokeh()}
      <div class="cd-logo rise" style="--d:.3s"><div class="cd-b1 goldtext">THOMMYS</div><div class="cd-b2">Weihnachtskonzert</div><div class="cd-b3 goldtext">BENEFIZ-GALA</div></div>
      <span class="fs-rule cd-rule"></span>
      <div class="cd-uhr rise" style="--d:.7s">
        <div class="cd-titel" data-cd-titel>${esc(c.titel)}</div>
        <div class="cd-zeit goldtext" data-cd-zeit></div>
        <div class="cd-los" data-cd-los>Gleich geht’s los</div>
        <div class="cd-sub" data-cd-sub></div>
      </div>
      ${e.fusszeile ? `<div class="fs-foot rise" style="--d:1s">${esc(e.fusszeile)}</div>` : ''}`;
    return el;
  }
  /** Updates digits and the start line; jetzt = current time on the server's clock. */
  function countdownStellen(el, e, jetzt) {
    const c = e.countdown || {};
    const rest = c.ziel ? c.ziel - jetzt : 0;
    const text = countdownText(rest);
    const z = el.querySelector('[data-cd-zeit]');
    if (z.dataset.text !== text) { z.innerHTML = ziffern(text); z.dataset.text = text; }
    el.classList.toggle('cd-null', !!c.ziel && rest <= 0);
    el.classList.toggle('cd-ohne', !c.ziel);
    const t = el.querySelector('[data-cd-titel]');
    if (t.textContent !== (c.titel || '')) t.textContent = c.titel || '';
    const sub = c.ziel ? `Beginn ${new Date(c.ziel).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr` : '';
    const s = el.querySelector('[data-cd-sub]');
    if (s.textContent !== sub) s.textContent = sub;
  }

  global.WK = { TYPEN, standardFelder, build, fertigstellen, aktualisiereStand, markiereWerte, euro, stand, esc, spendenEcke, eckeSignatur, eckeOptionen, ecke, spendenQr, qrOptionen, qrSignatur, countdownTafel, countdownStellen, countdownText };
})(window);
