/* Shared renderer for editor preview and OBS output.
   WK.build(grafik, einstellungen) → HTMLElement inside a 1920×1080 .wk-stage. */
(function (global) {
  'use strict';

  // Graphic types: group, label, form fields [key, label, kind] and the text a new graphic starts with.
  const TYPEN = {
    person:   { gruppe: 'bauchbinde', label: 'Person',        felder: [['name', 'Name'], ['rolle', 'Rolle (max. 5 Wörter)'], ['ausrichtung', 'Ausrichtung', 'ausr']],
      vorlage: { name: 'Vorname Nachname', rolle: 'Gesang' } },
    titel:    { gruppe: 'bauchbinde', label: 'Titel / Lied',  felder: [['kicker', 'Kicker (Schreibschrift)'], ['titel', 'Titel'], ['info', 'Info-Zeile'], ['ausrichtung', 'Ausrichtung', 'ausr']],
      vorlage: { kicker: 'Jetzt live', titel: 'Liedtitel', info: 'Interpret' } },
    opener:   { gruppe: 'bauchbinde', label: 'Opener',        felder: [['oben', 'Wortmarke oben'], ['script', 'Schreibschrift'], ['unten', 'Unterzeile'], ['ausrichtung', 'Ausrichtung', 'ausr']],
      vorlage: { oben: 'THOMMYS', script: 'Weihnachtskonzert', unten: 'Benefiz-Gala · Live aus dem Löwenbräukeller München' } },
    spende:   { gruppe: 'bauchbinde', label: 'Spendenbinde',  felder: [['kicker', 'Kicker'], ['titel', 'Empfänger / Titel'], ['info', 'Dankessatz (wenn kein Stand)'], ['zeigeQR', 'QR-Code zeigen', 'bool'], ['zeigeStand', 'Spendenstand statt Dankessatz', 'bool'], ['ausrichtung', 'Ausrichtung', 'ausr']],
      vorlage: { kicker: 'Jetzt spenden für', titel: 'Kinderträume e.V.', info: 'Jeder Euro schenkt Kinderträume – Danke!' } },
    'fs-qr':   { gruppe: 'vollbild', label: 'Vollbild QR-Code',     felder: [['kicker', 'Kicker'], ['titel', 'Titel'], ['text', 'Hinweis'], ['zeigeLink', 'Link als Text zeigen', 'bool'], ['zeigeLogo', 'Logo Kinderträume e.V. zeigen', 'bool'], ['hintergrund', 'Hintergrund', 'bg']],
      vorlage: { kicker: 'Jetzt spenden für', titel: 'Kinderträume e.V.', text: 'Code mit dem Handy scannen' } },
    'fs-stand':{ gruppe: 'vollbild', label: 'Vollbild Spendenstand', felder: [['kicker', 'Kicker'], ['titel', 'Überschrift'], ['text', 'Zeile unter dem Betrag'], ['zeigeZiel', 'Fortschritt zum Ziel zeigen', 'bool'], ['zeigeLogo', 'Logo Kinderträume e.V. zeigen', 'bool'], ['hintergrund', 'Hintergrund', 'bg']],
      vorlage: { kicker: 'Danke!', titel: 'Bisher gespendet', text: 'für Kinderträume e.V.' } },
    'fs-kombi':{ gruppe: 'vollbild', label: 'Vollbild QR + Stand',   felder: [['kicker', 'Kicker'], ['titel', 'Titel'], ['text', 'Zeile'], ['zeigeZiel', 'Fortschritt zum Ziel zeigen', 'bool'], ['zeigeLink', 'Link als Text zeigen', 'bool'], ['zeigeLogo', 'Logo Kinderträume e.V. zeigen', 'bool'], ['hintergrund', 'Hintergrund', 'bg']],
      vorlage: { kicker: 'Jetzt spenden für', titel: 'Kinderträume e.V.', text: 'Jeder Euro schenkt Kinderträume' } },
    'fs-pause':{ gruppe: 'vollbild', label: 'Pausentafel',           felder: [['kicker', 'Kicker'], ['titel', 'Titel'], ['text', 'Zeile'], ['weiter', 'Pausen-Countdown: Minuten oder Uhrzeit (leer = ohne)', 'zeit'], ['zeigeQR', 'QR-Code zeigen', 'bool'], ['zeigeStand', 'Spendenstand zeigen', 'bool'], ['zeigeLogo', 'Logo Kinderträume e.V. zeigen', 'bool'], ['hintergrund', 'Hintergrund', 'bg']],
      vorlage: { kicker: 'Kleine Pause', titel: 'Gleich geht’s weiter', text: 'Zeit für Glühwein – und eine Spende für Kinderträume e.V.', weiter: '15', hintergrund: 'lichter' } },
    'fs-ende': { gruppe: 'vollbild', label: 'Endtafel',              felder: [['kicker', 'Kicker'], ['titel', 'Titel'], ['text', 'Zeile'], ['zeigeQR', 'QR-Code zeigen', 'bool'], ['zeigeStand', 'Spendenstand zeigen', 'bool'], ['zeigeLogo', 'Logo Kinderträume e.V. zeigen', 'bool'], ['hintergrund', 'Hintergrund', 'bg']],
      vorlage: { kicker: 'Von Herzen', titel: 'Danke fürs Zuschauen', text: 'Frohe Weihnachten aus München' } },
  };

  // ----- lower third alignment: per graphic, else the default from the settings; the Opener is centered by default -----
  const AUSRICHTUNGEN = { links: 'Linksbündig', mitte: 'Mittig', rechts: 'Rechtsbündig' };
  const standardAusrichtung = (typ, e) => typ === 'opener' ? 'mitte'
    : (AUSRICHTUNGEN[e && e.bauchbinden && e.bauchbinden.ausrichtung] ? e.bauchbinden.ausrichtung : 'links');
  function ausrichtung(g, e) {
    const a = g && g.felder && g.felder.ausrichtung;
    return AUSRICHTUNGEN[a] ? a : standardAusrichtung(g && g.typ, e);
  }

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

  // ----- QR codes: style from the settings page ("QR-Code gestalten") -----
  const QR_STIL = { muster: 'quadrat', ecken: 'quadrat', farbe: '#0a1430', farbe2: '', verlauf: 'keiner', eckenFarbe: '', hintergrund: '#fff8e6', mitte: 'stern', logo: '' };
  const qrStil = (e) => Object.assign({}, QR_STIL, (e && e.qrStil) || {});

  /** WCAG contrast of two #rrggbb colours (1 … 21). */
  function kontrast(a, b) {
    const lum = (h) => {
      const n = parseInt(String(h).slice(1, 7), 16);
      return [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
        .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    };
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  }
  /**
   * How readable a style is: the weakest contrast between background and every code colour, and
   * whether the code is lighter than its background (inverted, harder for some phones).
   * stufe: "gut" (>= 4.5), "knapp" (>= 3, works but test it), "schlecht" (< 3, not used).
   */
  function qrLesbarkeit(stil) {
    const s = Object.assign({}, QR_STIL, stil || {});
    const farben = [s.farbe, s.verlauf !== 'keiner' && s.farbe2, s.eckenFarbe].filter(Boolean);
    const werte = farben.map((f) => kontrast(f, s.hintergrund));
    const wert = Math.min(...werte);
    const hell = (h) => { const n = parseInt(h.slice(1), 16); return (n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114; };
    const invertiert = farben.some((f) => hell(f) > hell(s.hintergrund));
    return { wert, invertiert, stufe: wert >= 4.5 ? 'gut' : wert >= 3 ? 'knapp' : 'schlecht' };
  }

  /** Rounded rectangle path with one radius per corner [tl, tr, br, bl]; counter-clockwise when gegen. */
  function eckigRund(c, x, y, w, h, r, gegen) {
    const [a, b, d, e] = r;
    if (!gegen) {
      c.moveTo(x + a, y); c.lineTo(x + w - b, y); c.arcTo(x + w, y, x + w, y + b, b); c.lineTo(x + w, y + h - d);
      c.arcTo(x + w, y + h, x + w - d, y + h, d); c.lineTo(x + e, y + h); c.arcTo(x, y + h, x, y + h - e, e); c.lineTo(x, y + a); c.arcTo(x, y, x + a, y, a);
    } else {
      c.moveTo(x + a, y); c.arcTo(x, y, x, y + a, a); c.lineTo(x, y + h - e); c.arcTo(x, y + h, x + e, y + h, e); c.lineTo(x + w - d, y + h);
      c.arcTo(x + w, y + h, x + w, y + h - d, d); c.lineTo(x + w, y + b); c.arcTo(x + w, y, x + w - b, y, b); c.lineTo(x + a, y);
    }
    c.closePath();
  }

  /** One dark module in the chosen pattern, added to the current path. */
  function modulForm(c, muster, x, y, s) {
    const m = s / 2;
    if (muster === 'punkte') { c.moveTo(x + s, y + m); c.arc(x + m, y + m, m * 0.98, 0, Math.PI * 2); }
    else if (muster === 'klein') { c.moveTo(x + m + m * 0.78, y + m); c.arc(x + m, y + m, m * 0.78, 0, Math.PI * 2); }
    else if (muster === 'raute') { c.moveTo(x + m, y - s * 0.04); c.lineTo(x + s * 1.04, y + m); c.lineTo(x + m, y + s * 1.04); c.lineTo(x - s * 0.04, y + m); c.closePath(); }
    else if (muster === 'abgerundet') eckigRund(c, x, y, s, s, [s * 0.3, s * 0.3, s * 0.3, s * 0.3]);
    else c.rect(x, y, s, s);
  }

  /** Finder pattern ("Ecke") at module (mx, my): ring 7×7 and centre 3×3 in the chosen shape. */
  function eckeForm(c, form, mx, my, s, pos) {
    const x = mx * s, y = my * s, a = 7 * s, i = 3 * s;
    const r = (k) => {
      if (form === 'rund') return [k / 2, k / 2, k / 2, k / 2];
      if (form === 'abgerundet') return [k * 0.3, k * 0.3, k * 0.3, k * 0.3];
      if (form === 'blatt') {
        // leaf: the corner pointing to the middle of the code stays square
        const q = k * 0.45;
        return pos === 'ol' ? [q, q, 0, q] : pos === 'or' ? [q, q, q, 0] : [q, 0, q, q];
      }
      return [0, 0, 0, 0];
    };
    eckigRund(c, x, y, a, a, r(a));
    eckigRund(c, x + s, y + s, a - 2 * s, a - 2 * s, r(a - 2 * s), true); // hole (counter-clockwise)
    eckigRund(c, x + 2 * s, y + 2 * s, i, i, r(i));
  }

  /** Five-pointed star with softly rounded tips, centred at (cx, cy). */
  function stern(c, cx, cy, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const w = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
      c.lineTo(cx + Math.cos(w) * rr, cy + Math.sin(w) * rr);
    }
    c.closePath();
    c.fillStyle = c.strokeStyle = '#e2bb66'; // flat gold, no gradient
    c.lineJoin = 'round'; c.lineWidth = r * 0.16;
    c.fill(); c.stroke();
  }

  const logoBilder = {};
  /** Loads an uploaded logo once; calls fertig() when it becomes ready later. */
  function logoBild(src, fertig) {
    let b = logoBilder[src];
    if (!b) { b = logoBilder[src] = new Image(); b.warte = []; b.onload = () => { b.warte.forEach((f) => f()); b.warte = []; }; b.src = src; }
    if (!b.complete) b.warte.push(fertig);
    return b;
  }

  /**
   * Donation QR code in the style from the settings (pattern, corners, colours, middle). With a
   * star or logo in the middle the modules there are left out: error correction Q (repairs up to
   * 25 %) makes up for it, the middle covers 5 to 6 % of the code. Q instead of H keeps the code
   * less dense, which reads better in the small corner tile. A style with too little contrast is
   * never drawn: the default colours are used instead.
   * hell: transparent background, code in the background colour (inverted code for the
   * transparent QR corner).
   */
  /** The style as the output uses it: one with too little contrast falls back to the default colours. */
  function sichererStil(stilRoh) {
    const st = qrStil({ qrStil: stilRoh });
    return qrLesbarkeit(st).stufe === 'schlecht' ? Object.assign({}, st, { farbe: QR_STIL.farbe, farbe2: '', eckenFarbe: '', hintergrund: QR_STIL.hintergrund }) : st;
  }

  function drawQR(cv, text, modul, hell, stilRoh, ohneSchutz) {
    let st = ohneSchutz ? qrStil({ qrStil: stilRoh }) : sichererStil(stilRoh);
    const q = global.qrcode(0, 'Q'); q.addData(text); q.make();
    const n = q.getModuleCount(), s = modul || 8, w = n * s;
    cv.width = cv.height = w;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, w, w);
    if (!hell) { c.fillStyle = st.hintergrund; c.fillRect(0, 0, w, w); }
    // transparent tile: the light colour draws the code. Usually that is the background colour;
    // with an inverted style (light code on dark ground) the code keeps its own colours.
    const hellRoh = hell;
    if (hell && qrLesbarkeit(st).invertiert) hell = false;
    const farbe = (f1, f2) => {
      if (hell) return st.hintergrund;
      if (!f2 || st.verlauf === 'keiner') return f1;
      const g = st.verlauf === 'senkrecht' ? c.createLinearGradient(0, 0, 0, w) : c.createLinearGradient(0, 0, w, w);
      g.addColorStop(0, f1); g.addColorStop(1, f2);
      return g;
    };
    // middle: an odd number of modules, about 22 % of the width
    let frei = 0;
    if (st.mitte === 'stern' || (st.mitte === 'logo' && st.logo)) { frei = Math.round(n * 0.22); if (frei % 2 === 0) frei += 1; }
    const a = (n - frei) / 2, b = a + frei;
    const inEcke = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
    c.beginPath();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (inEcke(x, y) || (frei && x >= a && x < b && y >= a && y < b)) continue;
      if (q.isDark(y, x)) modulForm(c, st.muster, x * s, y * s, s);
    }
    c.fillStyle = farbe(st.farbe, st.farbe2);
    c.fill();
    c.beginPath();
    eckeForm(c, st.ecken, 0, 0, s, 'ol'); eckeForm(c, st.ecken, n - 7, 0, s, 'or'); eckeForm(c, st.ecken, 0, n - 7, s, 'ul');
    c.fillStyle = st.eckenFarbe ? (hell ? st.hintergrund : st.eckenFarbe) : farbe(st.farbe, st.farbe2);
    c.fill();
    if (st.mitte === 'stern') stern(c, w / 2, w / 2 + s * 0.15, (frei * s) / 2 * 0.92);
    if (st.mitte === 'logo' && st.logo) {
      const bild = logoBild(st.logo, () => drawQR(cv, text, modul, hellRoh, stilRoh, ohneSchutz));
      if (bild.complete && bild.naturalWidth) {
        const max = frei * s * 0.9, f = Math.min(max / bild.naturalWidth, max / bild.naturalHeight);
        const bw = bild.naturalWidth * f, bh = bild.naturalHeight * f;
        c.drawImage(bild, (w - bw) / 2, (w - bh) / 2, bw, bh);
      }
    }
  }

  /**
   * A stand-in for a canvas 2D context that records what drawQR draws as SVG, so the download
   * is the very same code as on screen, only as vectors. Knows exactly the calls drawQR uses.
   */
  function svgKontext() {
    const z = (v) => String(Math.round(v * 1000) / 1000);
    const xml = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const teile = [], defs = [];
    let d = '', px = null, py = null, sx = 0, sy = 0, nr = 0;
    const farbe = (f) => (f && f.id ? `url(#${f.id})` : xml(f));
    const ctx = {
      fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineJoin: 'miter',
      beginPath() { d = ''; px = py = null; },
      moveTo(x, y) { d += `M${z(x)} ${z(y)}`; px = sx = x; py = sy = y; },
      lineTo(x, y) { if (px === null) return ctx.moveTo(x, y); d += `L${z(x)} ${z(y)}`; px = x; py = y; },
      closePath() { d += 'Z'; px = sx; py = sy; },
      rect(x, y, w, h) { ctx.moveTo(x, y); d += `h${z(w)}v${z(h)}h${z(-w)}Z`; },
      arc(cx, cy, r, a0, a1) { // clockwise, as drawQR uses it
        const pt = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
        ctx.lineTo(...pt(a0));
        const bogen = (a, gross) => { const [x, y] = pt(a); d += `A${z(r)} ${z(r)} 0 ${gross ? 1 : 0} 1 ${z(x)} ${z(y)}`; px = x; py = y; };
        if (a1 - a0 >= Math.PI * 2 - 1e-9) { bogen(a0 + Math.PI, false); bogen(a0, false); } // full circle: two halves
        else bogen(a1, a1 - a0 > Math.PI);
      },
      arcTo(x1, y1, x2, y2, r) {
        if (px === null) ctx.moveTo(x1, y1);
        const ax = px - x1, ay = py - y1, bx = x2 - x1, by = y2 - y1, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
        const kreuz = ax * by - ay * bx;
        if (!r || !la || !lb || Math.abs(kreuz) < 1e-9) return ctx.lineTo(x1, y1);
        const winkel = Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb))));
        const t = r / Math.tan(winkel / 2);
        ctx.lineTo(x1 + (ax / la) * t, y1 + (ay / la) * t);
        const ex = x1 + (bx / lb) * t, ey = y1 + (by / lb) * t;
        d += `A${z(r)} ${z(r)} 0 0 ${kreuz < 0 ? 1 : 0} ${z(ex)} ${z(ey)}`; px = ex; py = ey;
      },
      fill() { if (d) teile.push(`<path d="${d}" fill="${farbe(ctx.fillStyle)}"/>`); },
      stroke() { if (d) teile.push(`<path d="${d}" fill="none" stroke="${farbe(ctx.strokeStyle)}" stroke-width="${z(ctx.lineWidth)}" stroke-linejoin="${xml(ctx.lineJoin)}"/>`); },
      fillRect(x, y, w, h) { teile.push(`<rect x="${z(x)}" y="${z(y)}" width="${z(w)}" height="${z(h)}" fill="${farbe(ctx.fillStyle)}"/>`); },
      clearRect() {},
      createLinearGradient(x1, y1, x2, y2) {
        const g = { id: 'verlauf' + ++nr, stops: [], addColorStop(o, f) { g.stops.push(`<stop offset="${z(o)}" stop-color="${xml(f)}"/>`); } };
        defs.push(() => `<linearGradient id="${g.id}" gradientUnits="userSpaceOnUse" x1="${z(x1)}" y1="${z(y1)}" x2="${z(x2)}" y2="${z(y2)}">${g.stops.join('')}</linearGradient>`);
        return g;
      },
      drawImage(bild, x, y, w, h) { teile.push(`<image href="${xml(bild.src)}" x="${z(x)}" y="${z(y)}" width="${z(w)}" height="${z(h)}" preserveAspectRatio="none"/>`); },
      /** The finished SVG: drawing moved in by rand, on a tile of the background colour. */
      svg(innen, rand, hintergrund) {
        const g = innen + 2 * rand;
        return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${z(g)}" height="${z(g)}" viewBox="0 0 ${z(g)} ${z(g)}">` +
          (defs.length ? `<defs>${defs.map((f) => f()).join('')}</defs>` : '') +
          `<rect width="${z(g)}" height="${z(g)}" fill="${xml(hintergrund)}"/><g transform="translate(${z(rand)} ${z(rand)})">${teile.join('')}</g></svg>\n`;
      },
    };
    return ctx;
  }

  /**
   * The donation QR code as a file for print or the web: art "svg" (vectors, any size) or "png"
   * (about px pixels wide). Same style as on screen, with the quiet zone of 4 modules around it
   * that scanners need. Resolves to { blob, name, px }.
   */
  async function qrDatei(text, stilRoh, art, px) {
    const st = sichererStil(stilRoh);
    if (st.mitte === 'logo' && st.logo) {
      const b = logoBild(st.logo, () => {});
      if (!b.complete) await new Promise((ok) => { b.warte.push(ok); b.addEventListener('error', ok, { once: true }); });
    }
    const q = global.qrcode(0, 'Q'); q.addData(text); q.make();
    const n = q.getModuleCount(), rand = 4, module = n + 2 * rand;
    if (art === 'svg') {
      const ctx = svgKontext();
      drawQR({ getContext: () => ctx }, text, 10, false, stilRoh);
      const blob = new Blob([ctx.svg(n * 10, rand * 10, st.hintergrund)], { type: 'image/svg+xml' });
      return { blob, name: 'spenden-qr.svg', px: module * 10 };
    }
    const s = Math.max(1, Math.round((px || 4000) / module));
    const innen = document.createElement('canvas');
    drawQR(innen, text, s, false, stilRoh);
    const cv = document.createElement('canvas');
    cv.width = cv.height = module * s;
    const c = cv.getContext('2d');
    c.fillStyle = st.hintergrund; c.fillRect(0, 0, cv.width, cv.height);
    c.drawImage(innen, rand * s, rand * s);
    const blob = await new Promise((ok, fehler) => cv.toBlob((b) => (b ? ok(b) : fehler(new Error('PNG zu groß für den Browser'))), 'image/png'));
    return { blob, name: `spenden-qr-${cv.width}px.png`, px: cv.width };
  }

  // stars sit on the border lines at the open end of the panel (left end when right-aligned)
  const deco = (seite) => `<span class="line top"></span><span class="line bot"></span>
    <span class="spark" style="${seite}:34px;top:-11px"></span>
    <span class="spark" style="${seite}:120px;bottom:-11px;animation-delay:1.4s"></span>
    <div class="dots">${Array.from({ length: 9 }, (_, i) => `<i style="left:${15 + i * 9}%;bottom:${10 + (i * 37) % 60}%;animation-delay:${(i * 0.7) % 6}s"></i>`).join('')}</div>`;

  function bauchbinde(g, e) {
    const f = g.felder || {}, el = document.createElement('div');
    const a = ausrichtung(g, e);
    el.className = `lt lt--${a} ` + ({ opener: 'event', spende: 'donate' }[g.typ] || '');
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
    el.innerHTML = `<div class="bar"></div><div class="panel">${deco(a === 'rechts' ? 'left' : 'right')}${inner}</div>`;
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

  /** Kinderträume logo on a fullscreen board: switched on for the graphic and by the live switch (Editor / Companion). */
  const partnerAn = (g, e) => !!(g && /^fs-/.test(g.typ) && g.felder && g.felder.zeigeLogo && (!e || e.partnerLogo !== false));

  const HINTERGRUENDE = { nacht: 'Nachtblau', lichter: 'Goldene Lichter', plakat: 'Plakat (unscharf)' };

  // ----- pause countdown: "15" = minutes from the moment the board goes on air, "21:15" = time of day -----
  function pauseLesen(text) {
    const t = String(text ?? '').trim().toLowerCase().replace(/\s*uhr$/, '');
    if (!t) return null;
    let m = t.match(/^(\d{1,2})[:.](\d{2})$/) || (/uhr/.test(String(text).toLowerCase()) && t.match(/^(\d{1,2})()$/));
    if (m) {
      const h = Number(m[1]), min = Number(m[2] || 0);
      return h < 24 && min < 60 ? { h, min, text: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` } : null;
    }
    m = t.match(/^\d+(?:[.,]\d+)?$/);
    const min = m ? Number(t.replace(',', '.')) : NaN;
    return min > 0 && min <= 600 ? { minuten: min } : null;
  }
  /** Target time (ms): minutes count from `seit` (when the board went on air), a time of day is today's. */
  function pauseZiel(pz, seit) {
    if (pz.minuten) return seit + Math.round(pz.minuten * 60000);
    const d = new Date(seit);
    d.setHours(pz.h, pz.min, 0, 0);
    return d.getTime();
  }
  /** Ticks the pause countdown of a board on air; jetzt and seit on the server's clock. */
  function pauseStellen(el, seit, jetzt) {
    const box = el && el.querySelector('[data-pause]');
    if (!box) return;
    const pz = pauseLesen(box.dataset.pause);
    if (!pz || !seit) return;
    const ziel = pauseZiel(pz, seit), rest = ziel - jetzt;
    const text = countdownText(rest);
    const z = box.querySelector('[data-pz-zeit]');
    if (z.dataset.text !== text) { z.innerHTML = ziffern(text); z.dataset.text = text; }
    box.classList.toggle('pz-null', rest <= 0);
    const sub = `um ${new Date(ziel).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
    const s = box.querySelector('[data-pz-sub]');
    if (s.textContent !== sub) s.textContent = sub;
  }

  function vollbild(g, e) {
    const f = g.felder || {}, el = document.createElement('div');
    el.className = 'fs fs--' + g.typ + (partnerAn(g, e) ? ' fs--partner' : '');
    const bg = HINTERGRUENDE[f.hintergrund] ? f.hintergrund : 'nacht';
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
      // pause countdown (Pausentafel only): sits between QR code and total, or alone in the row
      const pz = g.typ === 'fs-pause' && pauseLesen(f.weiter);
      // preview before it is on air: full length, or the time left until the given time of day
      const vorab = pz && (pz.minuten ? pz.minuten * 60000 : pauseZiel(pz, Date.now()) - Date.now());
      const uhr = pz ? r(1.05, `<div class="fs-col pz${vorab <= 0 ? ' pz-null' : ''}" data-pause="${esc(f.weiter)}">
          <div class="pz-label">Weiter in</div>
          <div class="pz-zeit goldtext" data-pz-zeit>${ziffern(countdownText(vorab))}</div>
          <div class="pz-los">Weiter geht’s!</div>
          <div class="pz-sub" data-pz-sub>${pz.minuten ? `${String(pz.minuten).replace('.', ',')} Minuten Pause` : `um ${pz.text} Uhr`}</div>
        </div>`) : '';
      const extras = (qr || f.zeigeStand || uhr) ? `<div class="fs-extras${uhr ? ' mit-uhr' : ''}">
          ${qr ? r(1.0, `<div class="fs-qr s"><canvas data-qr></canvas></div>`) : ''}
          ${uhr}
          ${f.zeigeStand ? `<div class="fs-col">${r(1.1, `<div class="fs-text flat">Bisher gespendet</div>`)}${r(1.2, `<div class="fs-amount s goldtext" data-betrag>${euro(s.gesamt)}</div>`)}${qr && e.spenden.link ? r(1.3, `<div class="fs-text hint">${linkText(e)}</div>`) : ''}</div>` : ''}
        </div>` : '';
      body = `<div class="fs-col">
          ${r(0.45, `<div class="fs-kicker">${esc(f.kicker)}</div>`)}
          ${r(0.6, `<div class="fs-title goldtext">${esc(f.titel)}</div>`)}
          ${r(0.75, `<div class="fs-text">${esc(f.text)}</div>`)}
          ${extras}
        </div>`;
    }

    el.innerHTML = `<div class="fs-bg ${bg === 'lichter' ? 'nacht' : bg}"></div>${bg === 'plakat' ? '<div class="fs-veil"></div>' : ''}${bg === 'lichter' ? bokeh() : ''}
      <div class="dots">${Array.from({ length: 9 }, (_, i) => `<i style="left:${8 + i * 10.5}%;bottom:${6 + (i * 29) % 40}%;animation-delay:${(i * 1.1) % 9}s"></i>`).join('')}</div>
      <span class="spark" style="left:300px;top:203px"></span>
      <span class="spark" style="right:300px;bottom:139px;animation-delay:1.6s"></span>
      <span class="fs-rule top"></span><span class="fs-rule bot"></span>
      <div class="fs-kopf"><div class="fs-mark rise" style="--d:.3s"><div class="b1 goldtext">THOMMYS</div><div class="b2">Weihnachtskonzert</div></div></div>
      ${f.zeigeLogo ? `<div class="fs-partner-box"><span class="fs-partner-linie"></span><div class="fs-partner rise" style="--d:.45s"><div class="fs-partner-label">zugunsten von</div><img src="img/kindertraeume.png" alt="Kinderträume e.V."></div></div>` : ''}
      <div class="fs-body">${body}</div>
      ${e.fusszeile ? `<div class="fs-foot rise" style="--d:1.2s">${esc(e.fusszeile)}</div>` : ''}`;
    return el;
  }

  // ----- donation corner (Spendenstand mit Skala), switched on/off independently of the graphics -----
  const ECKE_STANDARD = { position: 'unten-rechts', titel: 'Bisher gespendet', skala: true, transparent: false, qrPosition: 'unten-links', qrTransparent: false, qrGroesse: 100 };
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
  /** Transparent QR as a class (CSS cross-fades tile and light code) and the size as a CSS variable. */
  function qrOptionen(el, e) {
    const k = ecke(e);
    el.classList.toggle('sq--transparent', !!k.qrTransparent);
    // size in percent of the normal tile; CSS scales code, padding and text with a transition
    el.style.setProperty('--sq-s', String((Number(k.qrGroesse) || 100) / 100));
  }
  const qrSignatur = (e) => JSON.stringify([ecke(e).qrPosition, e && e.spenden && e.spenden.link, e && e.spenden && e.spenden.linkAnzeige, e && e.qrStil]);

  /** After the element is in the DOM: draw QR codes and set progress bar width. */
  function fertigstellen(el, e, fuellVerzoegerung) {
    const st = qrStil(e);
    el.querySelectorAll('canvas[data-qr]').forEach((cv) => { try { drawQR(cv, e.spenden.link, 10, false, st); } catch (err) { console.error('QR', err); } });
    el.querySelectorAll('canvas[data-qr-hell]').forEach((cv) => { try { drawQR(cv, e.spenden.link, 10, true, st); } catch (err) { console.error('QR', err); } });
    // tiles around the codes take the code's background colour, text under the code its colour
    if (el.style) { el.style.setProperty('--qr-bg', st.hintergrund); el.style.setProperty('--qr-fg', st.farbe); }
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
      out += `<i class="${art}" style="--s:${gr.toFixed(0)}px;--a:${a.toFixed(2)};--t:${t.toFixed(0)}s;--dx:${((rnd() - .5) * 260).toFixed(0)}px;left:${(rnd() * 100).toFixed(1)}%;--v1:${d.toFixed(1)}s;--v2:${(-rnd() * 4).toFixed(1)}s"></i>`;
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

  global.WK = { TYPEN, standardFelder, AUSRICHTUNGEN, ausrichtung, standardAusrichtung, build, fertigstellen, aktualisiereStand, markiereWerte, euro, stand, esc, drawQR, qrDatei, qrStil, qrLesbarkeit, QR_STIL, spendenEcke, eckeSignatur, eckeOptionen, ecke, spendenQr, qrOptionen, qrSignatur, countdownTafel, countdownStellen, countdownText, HINTERGRUENDE, partnerAn, pauseLesen, pauseZiel, pauseStellen };
})(window);
