// Builds Companion actions, feedbacks, variables and presets from the graphics server's state.
// Pure functions (no Companion import) so they can be tested without Companion.
import { ICONS } from './icons.js'

export const FARBE = {
	nacht: 0x0a1430,
	nachtHell: 0x13234d,
	gold: 0xe2bb66,
	rot: 0xe0453a,
	weiss: 0xffffff,
	creme: 0xf3e6c6,
}

const TYP_LABEL = {
	person: 'Person',
	titel: 'Titel / Lied',
	opener: 'Opener',
	spende: 'Spendenbinde',
	'fs-qr': 'Vollbild QR-Code',
	'fs-stand': 'Vollbild Spendenstand',
	'fs-kombi': 'Vollbild QR + Stand',
	'fs-pause': 'Pausentafel',
	'fs-ende': 'Endtafel',
}

export const istVollbild = (g) => String(g.typ).startsWith('fs-')
const euro = (n) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 }).format(Math.round(Number(n) || 0)) + ' €'
/** Companion variable ids allow letters, digits, _ - . ! */
export const varId = (kuerzel) => 'name_' + String(kuerzel).replace(/[^A-Za-z0-9_.!-]/g, '_')

export function grafikAuswahl(grafiken) {
	const liste = grafiken.map((g) => ({ id: g.kuerzel, label: `${g.name} (${TYP_LABEL[g.typ] || g.typ})` }))
	return liste.length ? liste : [{ id: '', label: '– noch keine Grafiken –' }]
}

/** @param {{daten?: object, live?: object}} z */
export function aktiveGrafik(z) {
	const id = z.live?.aktiv
	return id ? (z.daten?.grafiken || []).find((g) => g.id === id) || null : null
}

export function variablenDefinitionen(grafiken) {
	const v = {
		live_name: { name: 'Name der Grafik, die gerade live ist (leer, wenn nichts)' },
		live_kuerzel: { name: 'Kürzel der Grafik, die gerade live ist ("aus", wenn nichts)' },
		live_typ: { name: 'Art der Live-Grafik (Bauchbinde / Vollbild)' },
		logo: { name: 'Logo-Ecke ("an" / "aus")' },
		spendenstand: { name: 'Spendenstand formatiert, z. B. 12.480 €' },
		spendenstand_zahl: { name: 'Spendenstand als Zahl' },
		verbunden: { name: 'Verbindung zum Grafik-Server ("ja" / "nein")' },
	}
	for (const g of grafiken) v[varId(g.kuerzel)] = { name: `Name der Grafik „${g.kuerzel}“` }
	return v
}

export function variablenWerte(z, verbunden) {
	const g = aktiveGrafik(z)
	const s = z.daten?.einstellungen?.spenden || {}
	const gesamt = (Number(s.betrag) || 0) + (Number(s.zusatz) || 0)
	const werte = {
		live_name: g ? g.name : '',
		live_kuerzel: g ? g.kuerzel : 'aus',
		live_typ: g ? (istVollbild(g) ? 'Vollbild' : 'Bauchbinde') : '',
		logo: z.live?.bug ? 'an' : 'aus',
		spendenstand: euro(gesamt),
		spendenstand_zahl: gesamt,
		verbunden: verbunden ? 'ja' : 'nein',
	}
	for (const x of z.daten?.grafiken || []) werte[varId(x.kuerzel)] = x.name
	return werte
}

/**
 * @param {object} ctx
 * @param {() => object[]} ctx.grafiken current graphics
 * @param {(pfad: string) => Promise<void>} ctx.steuere sends a request to the graphics server
 */
export function aktionen({ grafiken, steuere }) {
	const auswahl = grafikAuswahl(grafiken())
	return {
		zeigen: {
			name: 'Grafik einblenden / umschalten',
			description: 'Blendet eine Bauchbinde oder Vollbild-Grafik ein. „Umschalten“: nochmal drücken blendet sie wieder aus.',
			options: [
				{ id: 'grafik', type: 'dropdown', label: 'Grafik', choices: auswahl, default: auswahl[0].id, allowCustom: true, minChoicesForSearch: 8 },
				{ id: 'modus', type: 'dropdown', label: 'Verhalten', default: 'umschalten', choices: [
					{ id: 'umschalten', label: 'Umschalten (ein/aus)' },
					{ id: 'ein', label: 'Nur einblenden' },
				] },
			],
			callback: async (a) => {
				const k = String(a.options.grafik || '').trim()
				if (!k) return
				await steuere(`/api/zeigen/${encodeURIComponent(k)}${a.options.modus === 'ein' ? '' : '?toggle'}`)
			},
		},
		aus: {
			name: 'Alles ausblenden',
			options: [],
			callback: async () => steuere('/api/aus'),
		},
		logo: {
			name: 'Logo-Ecke',
			options: [
				{ id: 'modus', type: 'dropdown', label: 'Aktion', default: 'toggle', choices: [
					{ id: 'toggle', label: 'Umschalten' },
					{ id: 'an', label: 'Einblenden' },
					{ id: 'aus', label: 'Ausblenden' },
				] },
			],
			callback: async (a) => steuere(`/api/logo/${a.options.modus || 'toggle'}`),
		},
	}
}

/** @param {() => {daten?: object, live?: object}} zustand */
export function feedbacks({ grafiken, zustand }) {
	const auswahl = grafikAuswahl(grafiken())
	return {
		live: {
			type: 'boolean',
			name: 'Grafik ist live',
			description: 'Färbt die Taste, solange die gewählte Grafik eingeblendet ist.',
			defaultStyle: { bgcolor: FARBE.rot, color: FARBE.weiss },
			options: [{ id: 'grafik', type: 'dropdown', label: 'Grafik', choices: auswahl, default: auswahl[0].id, allowCustom: true, minChoicesForSearch: 8 }],
			callback: (fb) => {
				const g = aktiveGrafik(zustand())
				return !!g && g.kuerzel === String(fb.options.grafik || '').toLowerCase()
			},
		},
		irgendwas_live: {
			type: 'boolean',
			name: 'Irgendeine Grafik ist live',
			defaultStyle: { bgcolor: FARBE.rot, color: FARBE.weiss },
			options: [
				{ id: 'art', type: 'dropdown', label: 'Art', default: 'alle', choices: [
					{ id: 'alle', label: 'Alle Grafiken' },
					{ id: 'bauchbinde', label: 'Nur Bauchbinden' },
					{ id: 'vollbild', label: 'Nur Vollbilder' },
				] },
			],
			callback: (fb) => {
				const g = aktiveGrafik(zustand())
				if (!g) return false
				if (fb.options.art === 'bauchbinde') return !istVollbild(g)
				if (fb.options.art === 'vollbild') return istVollbild(g)
				return true
			},
		},
		logo: {
			type: 'boolean',
			name: 'Logo-Ecke ist an',
			defaultStyle: { bgcolor: FARBE.rot, color: FARBE.weiss },
			options: [],
			callback: () => !!zustand().live?.bug,
		},
	}
}

/**
 * Presets: one ready-made button per graphic (name from a variable, so renaming in the
 * editor updates the button), plus control buttons. Rebuilt whenever the list changes.
 */
export function presets(grafiken, label) {
	const defs = {}
	const bauchbinden = []
	const vollbilder = []

	for (const g of grafiken) {
		const id = `grafik_${g.kuerzel}`
		defs[id] = {
			type: 'simple',
			name: `${g.name} (${TYP_LABEL[g.typ] || g.typ})`,
			keywords: [g.kuerzel, g.name],
			style: mitIcon(g.typ, {
				text: `$(${label}:${varId(g.kuerzel)})`,
				size: 'auto',
				color: FARBE.creme,
				bgcolor: istVollbild(g) ? FARBE.nachtHell : FARBE.nacht,
			}),
			previewStyle: { text: g.name },
			steps: [{ down: [{ actionId: 'zeigen', options: { grafik: g.kuerzel, modus: 'umschalten' } }], up: [] }],
			feedbacks: [{ feedbackId: 'live', options: { grafik: g.kuerzel }, style: { bgcolor: FARBE.rot, color: FARBE.weiss } }],
		}
		;(istVollbild(g) ? vollbilder : bauchbinden).push(id)
	}

	defs.aus = {
		type: 'simple',
		name: 'Alles ausblenden',
		style: mitIcon('aus', { text: 'AUS', size: '24', color: FARBE.weiss, bgcolor: FARBE.nacht }),
		steps: [{ down: [{ actionId: 'aus', options: {} }], up: [] }],
		feedbacks: [{ feedbackId: 'irgendwas_live', options: { art: 'alle' }, style: { bgcolor: 0x5a1a16, color: FARBE.weiss } }],
	}
	defs.logo = {
		type: 'simple',
		name: 'Logo-Ecke an/aus',
		style: mitIcon('logo', { text: 'LOGO', size: '24', color: FARBE.gold, bgcolor: FARBE.nacht }),
		steps: [{ down: [{ actionId: 'logo', options: { modus: 'toggle' } }], up: [] }],
		feedbacks: [{ feedbackId: 'logo', options: {}, style: { bgcolor: FARBE.rot, color: FARBE.weiss } }],
	}
	defs.anzeige_live = {
		type: 'simple',
		name: 'Anzeige: was ist live?',
		style: mitIcon('live', { text: `$(${label}:live_name)`, size: 'auto', color: FARBE.creme, bgcolor: FARBE.nacht }),
		previewStyle: { text: 'Thommy' },
		steps: [{ down: [], up: [] }],
		feedbacks: [{ feedbackId: 'irgendwas_live', options: { art: 'alle' }, style: { bgcolor: FARBE.rot, color: FARBE.weiss } }],
	}
	defs.anzeige_spenden = {
		type: 'simple',
		name: 'Anzeige: Spendenstand',
		style: mitIcon('spenden', { text: `$(${label}:spendenstand)`, size: 'auto', color: FARBE.gold, bgcolor: FARBE.nacht }),
		previewStyle: { text: '12.480 €' },
		steps: [{ down: [], up: [] }],
		feedbacks: [],
	}

	const struktur = [
		{ id: 'bauchbinden', name: 'Bauchbinden', description: 'Aktuelle Bauchbinden aus dem Grafik-Editor', definitions: bauchbinden },
		{ id: 'vollbild', name: 'Vollbild-Grafiken', description: 'QR-Code, Spendenstand, Pause, Ende', definitions: vollbilder },
		{ id: 'steuerung', name: 'Steuerung & Anzeigen', definitions: ['aus', 'logo', 'anzeige_live', 'anzeige_spenden'] },
	]
	return { struktur, defs }
}

/** Icon on top, label at the bottom (icons are 72×72 PNGs from icons/generator.html). */
const mitIcon = (icon, style) => (ICONS[icon] ? { ...style, png64: ICONS[icon], pngalignment: 'center:top', alignment: 'center:bottom', size: '14' } : style)

/** Signature of everything that changes the definitions (not the live state). */
export const listenSignatur = (grafiken) => JSON.stringify(grafiken.map((g) => [g.kuerzel, g.name, g.typ]))
