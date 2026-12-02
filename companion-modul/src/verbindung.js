// Live connection to the graphics server: Server-Sent Events from /api/events,
// reconnecting automatically. No Companion dependency, so it can be tested on its own.

/**
 * @param {object} opts
 * @param {string} opts.basis      e.g. "http://127.0.0.1:8080"
 * @param {(zustand: {daten: object, live: object}) => void} opts.beiZustand
 * @param {(verbunden: boolean, meldung?: string) => void} opts.beiStatus
 * @param {(text: string) => void} [opts.log]
 */
export function verbinde({ basis, beiZustand, beiStatus, log = () => {} }) {
	let beendet = false
	let ctrl = null
	let timer = null
	let wartezeit = 1000

	async function lauf() {
		if (beendet) return
		ctrl = new AbortController()
		try {
			const res = await fetch(`${basis}/api/events`, { signal: ctrl.signal, headers: { accept: 'text/event-stream' } })
			if (!res.ok || !res.body) throw new Error(`Grafik-Server antwortet mit ${res.status}`)
			wartezeit = 1000
			beiStatus(true)
			const decoder = new TextDecoder()
			let puffer = ''
			for await (const stueck of res.body) {
				puffer += decoder.decode(stueck, { stream: true }).replace(/\r\n/g, '\n')
				let ende
				while ((ende = puffer.indexOf('\n\n')) !== -1) {
					const block = puffer.slice(0, ende)
					puffer = puffer.slice(ende + 2)
					verarbeite(block)
				}
			}
			throw new Error('Verbindung vom Grafik-Server beendet')
		} catch (e) {
			if (beendet) return
			const meldung = e.cause?.code === 'ECONNREFUSED' ? `Grafik-Server unter ${basis} nicht erreichbar` : e.message
			beiStatus(false, meldung)
			log(`Verbindung: ${meldung} – neuer Versuch in ${wartezeit / 1000} s`)
			timer = setTimeout(lauf, wartezeit)
			wartezeit = Math.min(wartezeit * 2, 10000)
		}
	}

	function verarbeite(block) {
		let typ = 'message'
		const daten = []
		for (const zeile of block.split('\n')) {
			if (zeile.startsWith('event:')) typ = zeile.slice(6).trim()
			else if (zeile.startsWith('data:')) daten.push(zeile.slice(5).trimStart())
		}
		if (typ !== 'zustand' || !daten.length) return
		try {
			beiZustand(JSON.parse(daten.join('\n')))
		} catch (e) {
			log(`Ungültige Daten vom Grafik-Server: ${e.message}`)
		}
	}

	lauf()
	return {
		beenden() {
			beendet = true
			clearTimeout(timer)
			ctrl?.abort()
		},
	}
}

/** Sends a control request to the graphics server (GET endpoints made for Stream Deck). */
export async function steuere(basis, pfad) {
	const ctrl = new AbortController()
	const t = setTimeout(() => ctrl.abort(), 3000)
	try {
		const res = await fetch(basis + pfad, { signal: ctrl.signal })
		if (!res.ok) {
			const j = await res.json().catch(() => ({}))
			throw new Error(j.fehler || `Fehler ${res.status}`)
		}
	} finally {
		clearTimeout(t)
	}
}
