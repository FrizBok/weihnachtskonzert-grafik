#!/usr/bin/env node
// Rendert das Intro (Opener) aus intro.html Bild für Bild und baut daraus ein Video mit Transparenz.
// Braucht: Node 18+, Playwright (npm i -D playwright && npx playwright install chromium) und ffmpeg im PATH.
//   node tools/intro/render.js                              -> obs/intro.webm (VP9 mit Alpha, für OBS)
//   node tools/intro/render.js --variante lang --name intro-lang   -> Variante kurz|lang|plakat
//   node tools/intro/render.js --mov                        -> zusätzlich .mov (ProRes 4444 mit Alpha, groß)
//   node tools/intro/render.js --fps 30                     -> andere Bildrate (Standard 60)
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const arg = (n, std) => (args.includes(n) ? args[args.indexOf(n) + 1] : std);
const fps = Number(arg('--fps', 60));
const mitMov = args.includes('--mov');
const variante = arg('--variante', 'kurz');
const name = arg('--name', 'intro');
const root = path.resolve(__dirname, '..', '..');
const ziel = path.join(root, 'obs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'intro-'));

(async () => {
  // file-Zugriff erlauben, damit das Plakat-Bild die Leinwand nicht „verunreinigt“ (sonst kein toDataURL)
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto('file://' + path.join(__dirname, 'intro.html') + '?v=' + variante);
  await page.evaluate(() => window.bereit);
  const { DAUER } = await page.evaluate(() => window.STINGER);
  const frames = Math.round(DAUER / 1000 * fps);
  for (let i = 0; i < frames; i++) {
    const png = await page.evaluate(t => { zeichne(t); return document.getElementById('c').toDataURL('image/png'); }, i * 1000 / fps);
    fs.writeFileSync(path.join(tmp, `f${String(i).padStart(5, '0')}.png`), Buffer.from(png.split(',')[1], 'base64'));
    if (i % 120 === 0) process.stdout.write(`\r${i}/${frames}`);
  }
  await browser.close();
  fs.mkdirSync(ziel, { recursive: true });
  const input = ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(tmp, 'f%05d.png')];
  execFileSync('ffmpeg', [...input, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '20',
    '-row-mt', '1', '-auto-alt-ref', '0', '-metadata:s:v:0', 'alpha_mode=1', path.join(ziel, name + '.webm')], { stdio: 'inherit' });
  if (mitMov) execFileSync('ffmpeg', [...input, '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le',
    '-vendor', 'apl0', path.join(ziel, name + '.mov')], { stdio: 'inherit' });
  if (process.env.INTRO_FRAMES) fs.renameSync(tmp, process.env.INTRO_FRAMES); else fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`\rFertig (${variante}): ${frames} Bilder, ${fps} fps, ${DAUER / 1000} s -> obs/${name}.webm`);
})().catch(e => { console.error(e); process.exit(1); });
