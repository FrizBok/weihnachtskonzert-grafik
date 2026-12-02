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
	live: { aktiv: 'b', bug: true },
}

test('variables reflect live state and donation total', () => {
	const w = def.variablenWerte(beispiel, true)
	assert.strictEqual(w.live_name, 'Vollbild: QR')
	assert.strictEqual(w.live_kuerzel, 'vollbild-qr')
	assert.strictEqual(w.live_typ, 'Vollbild')
	assert.strictEqual(w.logo, 'an')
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
})

test('presets: one button per graphic, grouped, name via variable', () => {
	const { struktur, defs } = def.presets(beispiel.daten.grafiken, 'wk-grafik')
	assert.deepStrictEqual(struktur.find((s) => s.id === 'bauchbinden').definitions, ['grafik_thommy'])
	assert.deepStrictEqual(struktur.find((s) => s.id === 'vollbild').definitions, ['grafik_vollbild-qr'])
	const p = defs.grafik_thommy
	assert.strictEqual(p.type, 'simple')
	assert.strictEqual(p.style.text, '$(wk-grafik:name_thommy)')
	assert.deepStrictEqual(p.steps[0].down[0], { actionId: 'zeigen', options: { grafik: 'thommy', modus: 'umschalten' } })
	assert.strictEqual(p.feedbacks[0].feedbackId, 'live')
	for (const s of struktur) for (const id of s.definitions) assert.ok(defs[id], `preset ${id} missing`)
})

test('every graphic type and control button gets a PNG icon', () => {
	const typen = ['person', 'titel', 'opener', 'spende', 'fs-qr', 'fs-stand', 'fs-kombi', 'fs-pause', 'fs-ende']
	const grafiken = typen.map((typ, i) => ({ id: String(i), kuerzel: `k${i}x`, name: typ, typ }))
	const { defs } = def.presets(grafiken, 'wk')
	for (const [id, p] of Object.entries(defs)) {
		assert.ok(p.style.png64, `${id} has no icon`)
		const png = Buffer.from(p.style.png64, 'base64')
		assert.strictEqual(png.subarray(1, 4).toString(), 'PNG', `${id}: not a PNG`)
		assert.strictEqual(png.readUInt32BE(16), 72, `${id}: width must be 72`)
		assert.strictEqual(p.style.pngalignment, 'center:top')
	}
})

test('actions call the right server paths', async () => {
	const pfade = []
	const a = def.aktionen({ grafiken: () => beispiel.daten.grafiken, steuere: async (p) => pfade.push(p) })
	await a.zeigen.callback({ options: { grafik: 'thommy', modus: 'umschalten' } })
	await a.zeigen.callback({ options: { grafik: 'thommy', modus: 'ein' } })
	await a.aus.callback({ options: {} })
	await a.logo.callback({ options: { modus: 'an' } })
	assert.deepStrictEqual(pfade, ['/api/zeigen/thommy?toggle', '/api/zeigen/thommy', '/api/aus', '/api/logo/an'])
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
