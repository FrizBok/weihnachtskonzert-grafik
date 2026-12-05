#!/usr/bin/env node
// Rendert den OBS-Stinger aus stinger.html Bild für Bild und baut daraus ein Video mit Transparenz.
// Braucht: Node 18+, Playwright (npm i -D playwright && npx playwright install chromium) und ffmpeg im PATH.
//   node tools/stinger/render.js            -> obs/stinger.webm (VP9 mit Alpha, für OBS)
//   node tools/stinger/render.js --mov      -> zusätzlich obs/stinger.mov (ProRes 4444 mit Alpha, groß)
//   node tools/stinger/render.js --fps 30   -> andere Bildrate (Standard 60)
//   node tools/stinger/render.js --variante ohne --name stinger-ohne   -> Variante schrift|ohne|stern|lang
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const fps = Number(args.includes('--fps') ? args[args.indexOf('--fps') + 1] : 60);
const mitMov = args.includes('--mov');
const variante = args.includes('--variante') ? args[args.indexOf('--variante') + 1] : 'schrift';
const name = args.includes('--name') ? args[args.indexOf('--name') + 1] : 'stinger';
const root = path.resolve(__dirname, '..', '..');
const ziel = path.join(root, 'obs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stinger-'));

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto('file://' + path.join(__dirname, 'stinger.html') + '?v=' + variante);
  await page.evaluate(() => window.bereit);
  const { DAUER, UEBERGANG } = await page.evaluate(() => window.STINGER);
  const frames = Math.round(DAUER / 1000 * fps);
  for (let i = 0; i < frames; i++) {
    const png = await page.evaluate(t => { zeichne(t); return document.getElementById('c').toDataURL('image/png'); }, i * 1000 / fps);
    fs.writeFileSync(path.join(tmp, `f${String(i).padStart(4, '0')}.png`), Buffer.from(png.split(',')[1], 'base64'));
  }
  await browser.close();
  fs.mkdirSync(ziel, { recursive: true });
  const input = ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(tmp, 'f%04d.png')];
  execFileSync('ffmpeg', [...input, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '18',
    '-row-mt', '1', '-auto-alt-ref', '0', '-metadata:s:v:0', 'alpha_mode=1', path.join(ziel, name + '.webm')], { stdio: 'inherit' });
  if (mitMov) execFileSync('ffmpeg', [...input, '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le',
    '-vendor', 'apl0', path.join(ziel, name + '.mov')], { stdio: 'inherit' });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`Fertig (${variante}): ${frames} Bilder, ${fps} fps, ${DAUER} ms. Übergangspunkt in OBS: ${UEBERGANG} ms`);
})().catch(e => { console.error(e); process.exit(1); });
