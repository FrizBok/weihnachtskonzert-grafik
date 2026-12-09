// Tests the module's definitions and its live connection against the real graphics server.
// Run from the build folder (needs ../server.js of the project via GRAFIK_SERVER env var).
import test from 'node:test'
import assert from 'node:assert'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import * as def from '../src/definitionen.js'
import { verbinde, steuere } from '../src/verbindung.js'

const require = createRequire(import.meta.url)
const SERVER = process.env.GRAFIK_SERVER || path.resolve(import.meta.dirname, '../../server.js')

const beispiel = {
	daten: {
		grafiken: [
			{ id: 'a', kuerzel: 'thommy', name: 'Thommy', typ: 'person' },
			{ id: 'b', kuerzel: 'vollbild-qr', name: 'Vollbild: QR', typ: 'fs-qr' },
		],
		einstellungen: { spenden: { betrag: 12480, zusatz: 20 } },
	},
	live: { aktiv: 'b', bug: true, spendenEcke: true, spendenQr: true },
}

test('variables reflect live state and donation total', () => {
	const w = def.variablenWerte(beispiel, true)
	assert.strictEqual(w.live_name, 'Vollbild: QR')
	assert.strictEqual(w.live_kuerzel, 'vollbild-qr')
	assert.strictEqual(w.live_typ, 'Vollbild')
	assert.strictEqual(w.logo, 'an')
	assert.strictEqual(w.spendenecke, 'an')
	assert.strictEqual(w.spendenqr, 'an')
	assert.strictEqual(w.spendenstand, '12.500 €')
	assert.strictEqual(w['name_thommy'], 'Thommy')
	assert.ok('name_vollbild-qr' in def.variablenDefinitionen(beispiel.daten.grafiken))
})

test('feedbacks follow the live graphic', () => {
	const fb = def.feedbacks({ grafiken: () => beispiel.daten.grafiken, zustand: () => beispiel })
	assert.strictEqual(fb.live.callback({ options: { grafik: 'vollbild-qr' } }), true)
	assert.strictEqual(fb.live.callback({ options: { grafik: 'thommy' } }), false)
	assert.strictEqual(fb.irgendwas_live.callback({ options: { art: 'bauchbinde' } }), false)
	assert.strictEqual(fb.irgendwas_live.callback({ options: { art: 'vollbild' } }), true)
	assert.strictEqual(fb.logo.callback({ options: {} }), true)
	assert.strictEqual(fb.spendenecke.callback({ options: {} }), true)
	assert.strictEqual(fb.spendenqr.callback({ options: {} }), true)
	assert.strictEqual(fb.ecke_option.callback({ options: { option: 'skala' } }), true, 'scale is on by default')
	assert.strictEqual(fb.ecke_option.callback({ options: { option: 'transparent' } }), false)
	assert.strictEqual(fb.ecke_option.callback({ options: { option: 'qrtransparent' } }), false)
})

const variante = (p, typ) => p.variants.find((v) => v.type === typ)

test('presets: one button per graphic, grouped, name via variable', () => {
	const { struktur, defs } = def.presets(beispiel.daten.grafiken, 'wk-grafik')
	assert.deepStrictEqual(struktur.find((s) => s.id === 'bauchbinden').definitions, ['grafik_thommy'])
	assert.deepStrictEqual(struktur.find((s) => s.id === 'vollbild').definitions, ['grafik_vollbild-qr'])
	const p = defs.grafik_thommy
	assert.strictEqual(p.type, 'alternatives')
	assert.deepStrictEqual(p.variants.map((v) => v.type), ['layered', 'simple'])
	const text = variante(p, 'layered').elements.find((e) => e.type === 'text')
	assert.strictEqual(text.text, '$(wk-grafik:name_thommy)')
	assert.strictEqual(variante(p, 'simple').style.text, '$(wk-grafik:name_thommy)')
	for (const v of p.variants) {
		assert.deepStrictEqual(v.steps[0].down[0], { actionId: 'zeigen', options: { grafik: 'thommy', modus: 'umschalten' } })
		assert.strictEqual(v.feedbacks[0].feedbackId, 'live')
	}
	for (const s of struktur) for (const id of s.definitions) assert.ok(defs[id], `preset ${id} missing`)
})

test('label and pictogram have separate areas, live feedback recolours both', () => {
	const { icon, text } = def.LAYOUT
	assert.ok(icon.y + icon.height <= text.y, 'pictogram must end above the label area')
	assert.ok(text.y + text.height <= 100)
	const { defs } = def.presets(beispiel.daten.grafiken, 'wk')
	const l = variante(defs.grafik_thommy, 'layered')
	const t = l.elements.find((e) => e.id === 'text')
	assert.strictEqual(t.fontsizeAllowShrink, true)
	assert.ok(t.outlineColor !== undefined, 'label needs an outline for contrast')
	const ziele = l.feedbacks[0].styleOverrides.map((o) => `${o.elementId}.${o.elementProperty}`)
	assert.deepStrictEqual(ziele, ['hintergrund.color', 'text.color'])
	for (const o of l.feedbacks[0].styleOverrides) assert.ok(l.elements.some((e) => e.id === o.elementId))
})

test('every graphic type and control button gets a PNG icon', () => {
	const typen = ['person', 'titel', 'opener', 'spende', 'fs-qr', 'fs-stand', 'fs-kombi', 'fs-pause', 'fs-ende']
	const grafiken = typen.map((typ, i) => ({ id: String(i), kuerzel: `k${i}x`, name: typ, typ }))
	const { defs } = def.presets(grafiken, 'wk')
	for (const [id, p] of Object.entries(defs)) {
		const bild = variante(p, 'layered').elements.find((e) => e.type === 'image').base64Image
		assert.ok(bild?.startsWith('data:image/png;base64,'), `${id} has no icon`)
		const simple = variante(p, 'simple').style
		assert.strictEqual(bild, 'data:image/png;base64,' + simple.png64)
		const png = Buffer.from(simple.png64, 'base64')
		assert.strictEqual(png.subarray(1, 4).toString(), 'PNG', `${id}: not a PNG`)
		// pictogram only (5:3), so it fits the icon area without covering the label
		assert.strictEqual(png.readUInt32BE(16) / png.readUInt32BE(20), 5 / 3, `${id}: icon must be 5:3`)
	}
})

test('actions call the right server paths', async () => {
	const pfade = []
	const a = def.aktionen({ grafiken: () => beispiel.daten.grafiken, steuere: async (p) => pfade.push(p) })
	await a.zeigen.callback({ options: { grafik: 'thommy', modus: 'umschalten' } })
	await a.zeigen.callback({ options: { grafik: 'thommy', modus: 'ein' } })
	await a.aus.callback({ options: {} })
	await a.logo.callback({ options: { modus: 'an' } })
	await a.spendenecke.callback({ options: { modus: 'toggle' } })
	await a.spendenqr.callback({ options: { modus: 'an' } })
	await a.ecke_option.callback({ options: { option: 'transparent', modus: 'toggle' } })
	await a.ecke_option.callback({ options: { option: 'skala', modus: 'aus' } })
	await a.ecke_option.callback({ options: { option: 'qrtransparent', modus: 'an' } })
	assert.deepStrictEqual(pfade, ['/api/zeigen/thommy?toggle', '/api/zeigen/thommy', '/api/aus', '/api/logo/an', '/api/spendenecke/toggle',
		'/api/spendenqr/an', '/api/spendenecke/transparent/toggle', '/api/spendenecke/skala/aus', '/api/spendenqr/transparent/an'])
})

test('countdown: remaining time, feedback, actions and presets', async () => {
	const ziel = Date.UTC(2026, 11, 13, 17, 0, 0)
	assert.strictEqual(def.countdownText(ziel, ziel - 754000), '12:34')
	assert.strictEqual(def.countdownText(ziel, ziel - 3723000), '1:02:03')
	assert.strictEqual(def.countdownText(ziel, ziel + 5000), '00:00')
	assert.strictEqual(def.countdownText(null), '')
	const z = { daten: { grafiken: [], einstellungen: { spenden: {}, countdown: { ziel } } }, live: { countdown: true } }
	const w = def.variablenWerte(z, true, ziel - 90000)
	assert.strictEqual(w.countdown, '01:30')
	assert.strictEqual(w.countdown_tafel, 'an')
	assert.strictEqual(def.feedbacks({ grafiken: () => [], zustand: () => z }).countdown.callback({ options: {} }), true)

	const pfade = []
	const a = def.aktionen({ grafiken: () => [], steuere: async (p) => pfade.push(p) })
	await a.countdown.callback({ options: { modus: 'toggle' } })
	await a.countdown_start.callback({ options: { art: 'minuten', minuten: 10, uhrzeit: '18:00', an: false } })
	await a.countdown_start.callback({ options: { art: 'uhrzeit', minuten: 10, uhrzeit: ' 18:30 ', an: true } })
	assert.deepStrictEqual(pfade, ['/api/countdown/toggle', '/api/countdown/start?minuten=10', '/api/countdown/start?uhrzeit=18%3A30&an=1'])

	const { struktur, defs } = def.presets([], 'wk')
	assert.deepStrictEqual(struktur.find((s) => s.id === 'countdown').definitions, ['countdown', 'countdown_5', 'countdown_10', 'countdown_15'])
	assert.strictEqual(variante(defs.countdown, 'simple').style.text, '$(wk:countdown)')
})

test('live connection to the real graphics server, incl. reconnect', async () => {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wk-m-'))
	process.env.DATA_FILE = path.join(tmp, 'daten.json')
	const { server } = require(SERVER)
	await new Promise((r) => server.listen(0, '127.0.0.1', r))
	const port = server.address().port
	const basis = `http://127.0.0.1:${port}`

	const zustaende = []
	const status = []
	const l = verbinde({ basis, beiZustand: (z) => zustaende.push(z), beiStatus: (ok) => status.push(ok) })
	const warte = async (bed, ms = 3000) => {
		const t0 = Date.now()
		while (!bed()) {
			if (Date.now() - t0 > ms) throw new Error('timeout')
			await new Promise((r) => setTimeout(r, 30))
		}
	}
	try {
		await warte(() => zustaende.length > 0)
		assert.ok(zustaende[0].daten.grafiken.length >= 10, 'gets the graphics list')
		assert.strictEqual(status[0], true)

		await steuere(basis, '/api/zeigen/thommy?toggle')
		await warte(() => def.aktiveGrafik(zustaende.at(-1))?.kuerzel === 'thommy')
		assert.strictEqual(def.variablenWerte(zustaende.at(-1), true).live_name, 'Thommy')

		await steuere(basis, '/api/zeigen/thommy?toggle')
		await warte(() => def.aktiveGrafik(zustaende.at(-1)) === null)

		await assert.rejects(steuere(basis, '/api/zeigen/gibt-es-nicht'), /nicht gefunden/)

		// server goes away and comes back: module reconnects by itself
		server.closeAllConnections()
		await new Promise((r) => server.close(r))
		await warte(() => status.at(-1) === false)
		const vorher = zustaende.length
		await new Promise((r) => server.listen(port, '127.0.0.1', r))
		await warte(() => zustaende.length > vorher, 8000)
		assert.strictEqual(status.at(-1), true)
	} finally {
		l.beenden()
		server.closeAllConnections?.()
		server.close()
		fs.rmSync(tmp, { recursive: true, force: true })
	}
})

test('QR corner size: variable, actions and presets', async () => {
	const z = { daten: { grafiken: [], einstellungen: { spenden: {}, spendenEcke: { qrGroesse: 130 } } }, live: {} }
	assert.strictEqual(def.variablenWerte(z, true).qr_groesse, '130 %')
	assert.strictEqual(def.variablenWerte({ daten: { grafiken: [], einstellungen: { spenden: {} } }, live: {} }, true).qr_groesse, '100 %')
	assert.ok('qr_groesse' in def.variablenDefinitionen([]))

	const pfade = []
	const a = def.aktionen({ grafiken: () => [], steuere: async (p) => pfade.push(p) })
	await a.qr_groesse.callback({ options: { art: 'plus', prozent: 150 } })
	await a.qr_groesse.callback({ options: { art: 'minus', prozent: 150 } })
	await a.qr_groesse.callback({ options: { art: 'wert', prozent: 175 } })
	await a.qr_groesse.callback({ options: { art: 'wert', prozent: 900 } })
	await a.qr_groesse.callback({ options: { art: 'standard' } })
	assert.deepStrictEqual(pfade, ['/api/spendenqr/groesse/plus', '/api/spendenqr/groesse/minus', '/api/spendenqr/groesse/175', '/api/spendenqr/groesse/250', '/api/spendenqr/groesse/standard'])

	const { struktur, defs } = def.presets([], 'wk')
	const steuerung = struktur.find((s) => s.id === 'steuerung').definitions
	assert.ok(steuerung.includes('qr_groesse_plus') && steuerung.includes('qr_groesse_minus'))
	assert.strictEqual(variante(defs.qr_groesse_plus, 'simple').style.text, 'QR +\n$(wk:qr_groesse)')
	assert.deepStrictEqual(variante(defs.qr_groesse_minus, 'simple').steps[0].down[0], { actionId: 'qr_groesse', options: { art: 'minus', prozent: 150 } })
})

test('Kinderträume logo: variable, action, feedback and preset', async () => {
	const an = { daten: { grafiken: [], einstellungen: { spenden: {} } }, live: {} }
	const aus = { daten: { grafiken: [], einstellungen: { spenden: {}, partnerLogo: false } }, live: {} }
	assert.strictEqual(def.variablenWerte(an, true).kindertraeume, 'an')
	assert.strictEqual(def.variablenWerte(aus, true).kindertraeume, 'aus')

	const pfade = []
	const a = def.aktionen({ grafiken: () => [], steuere: async (p) => pfade.push(p) })
	await a.kindertraeume.callback({ options: { modus: 'toggle' } })
	await a.kindertraeume.callback({ options: { modus: 'aus' } })
	assert.deepStrictEqual(pfade, ['/api/partnerlogo/toggle', '/api/partnerlogo/aus'])

	const { struktur, defs } = def.presets([], 'wk')
	assert.ok(struktur.find((s) => s.id === 'steuerung').definitions.includes('kindertraeume'))
	assert.deepStrictEqual(variante(defs.kindertraeume, 'simple').steps[0].down[0], { actionId: 'kindertraeume', options: { modus: 'toggle' } })
})
