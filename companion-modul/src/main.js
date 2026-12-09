// Companion module: Weihnachtskonzert graphics editor.
// Keeps a live connection to the graphics server and always offers the current
// lower thirds and fullscreen graphics as actions, feedbacks and ready-made buttons.
import { InstanceBase, InstanceStatus, Regex } from '@companion-module/base'
import { UpgradeScripts } from './upgrades.js'
import { verbinde, steuere } from './verbindung.js'
import * as def from './definitionen.js'

export { UpgradeScripts }

export default class WeihnachtskonzertGrafik extends InstanceBase {
	zustand = { daten: { grafiken: [] }, live: {} }
	verbunden = false
	signatur = null
	leitung = null
	uhrVersatz = 0
	uhr = null

	async init(config) {
		this.config = config
		this.starte()
	}

	async configUpdated(config) {
		this.config = config
		this.starte()
	}

	async destroy() {
		clearInterval(this.uhr)
		this.leitung?.beenden()
	}

	getConfigFields() {
		return [
			{
				type: 'static-text',
				id: 'info',
				label: 'Grafik-Server',
				value: 'Adresse des Rechners, auf dem start.bat / start.command läuft. Auf demselben Rechner: 127.0.0.1 und Port 8080.',
				width: 12,
			},
			{ type: 'textinput', id: 'host', label: 'Rechner (IP)', width: 8, default: '127.0.0.1', regex: Regex.HOSTNAME },
			{ type: 'textinput', id: 'port', label: 'Port', width: 4, default: '8080', regex: Regex.PORT },
		]
	}

	get basis() {
		return `http://${this.config?.host || '127.0.0.1'}:${this.config?.port || '8080'}`
	}

	grafiken() {
		return this.zustand.daten?.grafiken || []
	}

	starte() {
		this.leitung?.beenden()
		this.verbunden = false
		this.signatur = null
		this.updateStatus(InstanceStatus.Connecting)
		this.aktualisiereDefinitionen()
		// the remaining countdown time changes every second without a new state from the server
		clearInterval(this.uhr)
		this.uhr = setInterval(() => {
			const ziel = this.zustand.daten?.einstellungen?.countdown?.ziel
			if (ziel) this.setVariableValues({ countdown: def.countdownText(ziel, this.jetzt()) })
		}, 250)
		this.leitung = verbinde({
			basis: this.basis,
			beiZustand: (z) => this.neuerZustand(z),
			beiStatus: (ok, meldung) => {
				this.verbunden = ok
				this.updateStatus(ok ? InstanceStatus.Ok : InstanceStatus.ConnectionFailure, ok ? null : meldung)
				this.setVariableValues({ verbunden: ok ? 'ja' : 'nein' })
			},
			log: (t) => this.log('warn', t),
		})
	}

	neuerZustand(z) {
		this.zustand = z
		if (z.live?.serverZeit) this.uhrVersatz = z.live.serverZeit - Date.now()
		// rebuild definitions only when graphics were added, removed or renamed
		if (def.listenSignatur(this.grafiken()) !== this.signatur) this.aktualisiereDefinitionen()
		this.setVariableValues(def.variablenWerte(this.zustand, this.verbunden, this.jetzt()))
		this.checkFeedbacks('live', 'irgendwas_live', 'logo', 'kindertraeume', 'spendenecke', 'spendenqr', 'ecke_option', 'countdown')
	}

	/** current time on the graphics server's clock */
	jetzt() {
		return Date.now() + this.uhrVersatz
	}

	aktualisiereDefinitionen() {
		const grafiken = this.grafiken()
		this.signatur = def.listenSignatur(grafiken)
		const steuer = async (pfad) => {
			try {
				await steuere(this.basis, pfad)
			} catch (e) {
				this.log('error', `${pfad}: ${e.message}`)
			}
		}
		this.setActionDefinitions(def.aktionen({ grafiken: () => this.grafiken(), steuere: steuer }))
		this.setFeedbackDefinitions(def.feedbacks({ grafiken: () => this.grafiken(), zustand: () => this.zustand }))
		this.setVariableDefinitions(def.variablenDefinitionen(grafiken))
		const { struktur, defs } = def.presets(grafiken, this.label)
		this.setPresetDefinitions(struktur, defs)
		this.setVariableValues(def.variablenWerte(this.zustand, this.verbunden, this.jetzt()))
	}
}
