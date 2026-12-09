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
/** Remaining time like the output shows it: "12:34", from one hour on "1:02:03"; "" without a target. */
export function countdownText(ziel, jetzt = Date.now()) {
	if (!ziel) return ''
	const s = Math.max(0, Math.ceil((ziel - jetzt) / 1000))
	const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sek = s % 60
	const zz = (n) => String(n).padStart(2, '0')
	return h ? `${h}:${zz(m)}:${zz(sek)}` : `${zz(m)}:${zz(sek)}`
}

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
		kindertraeume: { name: 'Kinderträume-Logo auf Vollbildern ("an" / "aus")' },
		spendenecke: { name: 'Spendenstand-Ecke ("an" / "aus")' },
		countdown: { name: 'Countdown: verbleibende Zeit, z. B. 12:34 (leer, wenn keine Zeit gesetzt)' },
		countdown_bis: { name: 'Countdown: Zielzeit, z. B. 18:00' },
		countdown_tafel: { name: 'Countdown-Tafel ("an" / "aus")' },
		spendenqr: { name: 'QR-Code-Ecke ("an" / "aus")' },
		qr_groesse: { name: 'Größe der QR-Code-Ecke, z. B. 120 %' },
		spendenstand: { name: 'Spendenstand formatiert, z. B. 12.480 €' },
		spendenstand_zahl: { name: 'Spendenstand als Zahl' },
		verbunden: { name: 'Verbindung zum Grafik-Server ("ja" / "nein")' },
	}
	for (const g of grafiken) v[varId(g.kuerzel)] = { name: `Name der Grafik „${g.kuerzel}“` }
	return v
}

export function variablenWerte(z, verbunden, jetzt = Date.now()) {
	const g = aktiveGrafik(z)
	const ziel = z.daten?.einstellungen?.countdown?.ziel
	const s = z.daten?.einstellungen?.spenden || {}
	const gesamt = (Number(s.betrag) || 0) + (Number(s.zusatz) || 0)
	const werte = {
		live_name: g ? g.name : '',
		live_kuerzel: g ? g.kuerzel : 'aus',
		live_typ: g ? (istVollbild(g) ? 'Vollbild' : 'Bauchbinde') : '',
		logo: z.live?.bug ? 'an' : 'aus',
		kindertraeume: z.daten?.einstellungen?.partnerLogo === false ? 'aus' : 'an',
		spendenecke: z.live?.spendenEcke ? 'an' : 'aus',
		countdown: countdownText(ziel, jetzt),
		countdown_bis: ziel ? new Date(ziel).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '',
		countdown_tafel: z.live?.countdown ? 'an' : 'aus',
		spendenqr: z.live?.spendenQr ? 'an' : 'aus',
		qr_groesse: `${Number(z.daten?.einstellungen?.spendenEcke?.qrGroesse) || 100} %`,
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
const OPTION_PFAD = {
	skala: '/api/spendenecke/skala',
	transparent: '/api/spendenecke/transparent',
	qrtransparent: '/api/spendenqr/transparent',
}

const MODUS = { id: 'modus', type: 'dropdown', label: 'Aktion', default: 'toggle', choices: [
	{ id: 'toggle', label: 'Umschalten' },
	{ id: 'an', label: 'Einblenden' },
	{ id: 'aus', label: 'Ausblenden' },
] }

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
		kindertraeume: {
			name: 'Kinderträume-Logo (Vollbilder)',
			description: 'Logo von Kinderträume e.V. neben THOMMYS auf den Vollbildern ein- oder ausblenden. Ohne Logo rückt THOMMYS in die Mitte.',
			options: [MODUS],
			callback: async (a) => steuere(`/api/partnerlogo/${a.options.modus || 'toggle'}`),
		},
		spendenecke: {
			name: 'Spendenstand-Ecke',
			description: 'Spendenstand mit Skala bis zum Ziel in einer Ecke der Ausgabe (Ecke in den Einstellungen des Grafik-Servers).',
			options: [
				{ id: 'modus', type: 'dropdown', label: 'Aktion', default: 'toggle', choices: [
					{ id: 'toggle', label: 'Umschalten' },
					{ id: 'an', label: 'Einblenden' },
					{ id: 'aus', label: 'Ausblenden' },
				] },
			],
			callback: async (a) => steuere(`/api/spendenecke/${a.options.modus || 'toggle'}`),
		},
		countdown: {
			name: 'Countdown-Tafel',
			description: 'Vollbild mit Countdown bis zum Sendebeginn ein- oder ausblenden.',
			options: [
				{ id: 'modus', type: 'dropdown', label: 'Aktion', default: 'toggle', choices: [
					{ id: 'toggle', label: 'Umschalten' },
					{ id: 'an', label: 'Einblenden' },
					{ id: 'aus', label: 'Ausblenden' },
				] },
			],
			callback: async (a) => steuere(`/api/countdown/${a.options.modus || 'toggle'}`),
		},
		countdown_start: {
			name: 'Countdown stellen',
			description: 'Setzt die Zielzeit des Countdowns sofort (wie „Bestätigen“ im Editor): in X Minuten oder um eine feste Uhrzeit.',
			options: [
				{ id: 'art', type: 'dropdown', label: 'Bis', default: 'minuten', choices: [
					{ id: 'minuten', label: 'In X Minuten' },
					{ id: 'uhrzeit', label: 'Um Uhrzeit' },
				] },
				{ id: 'minuten', type: 'number', label: 'Minuten', default: 10, min: 1, max: 1440, isVisibleExpression: `$(options:art) == 'minuten'` },
				{ id: 'uhrzeit', type: 'textinput', label: 'Uhrzeit (HH:MM)', default: '18:00', isVisibleExpression: `$(options:art) == 'uhrzeit'` },
				{ id: 'an', type: 'checkbox', label: 'Tafel gleich einblenden', default: false },
			],
			callback: async (a) => {
				const o = a.options
				const wert = o.art === 'uhrzeit' ? `uhrzeit=${encodeURIComponent(String(o.uhrzeit || '').trim())}` : `minuten=${Number(o.minuten) || 10}`
				await steuere(`/api/countdown/start?${wert}${o.an ? '&an=1' : ''}`)
			},
		},
		spendenqr: {
			name: 'QR-Code-Ecke',
			description: 'Spenden-QR-Code in einer Ecke der Ausgabe (Standard unten links, weicht Bauchbinden aus).',
			options: [MODUS],
			callback: async (a) => steuere(`/api/spendenqr/${a.options.modus || 'toggle'}`),
		},
		ecke_option: {
			name: 'Spenden-Ecken: Skala / Transparent',
			description: 'Schaltet die Skala mit Spendenziel, den transparenten Stil der Spendenstand-Ecke (ohne Kasten) oder den transparenten QR-Code (ohne Kachel) live um.',
			options: [
				{ id: 'option', type: 'dropdown', label: 'Einstellung', default: 'skala', choices: [
					{ id: 'skala', label: 'Skala mit Spendenziel' },
					{ id: 'transparent', label: 'Transparent (ohne Kasten)' },
					{ id: 'qrtransparent', label: 'QR-Code transparent (ohne Kachel)' },
				] },
				MODUS,
			],
			callback: async (a) => steuere(`${OPTION_PFAD[a.options.option] || OPTION_PFAD.skala}/${a.options.modus || 'toggle'}`),
		},
		qr_groesse: {
			name: 'QR-Code-Ecke: Größe',
			description: 'Macht den QR-Code in der Ecke live größer oder kleiner (in 10-%-Schritten, 50 bis 250 %) oder setzt eine feste Größe.',
			options: [
				{ id: 'art', type: 'dropdown', label: 'Aktion', default: 'plus', choices: [
					{ id: 'plus', label: 'Größer (+10 %)' },
					{ id: 'minus', label: 'Kleiner (−10 %)' },
					{ id: 'wert', label: 'Feste Größe' },
					{ id: 'standard', label: 'Normal (100 %)' },
				] },
				{ id: 'prozent', type: 'number', label: 'Größe in %', default: 150, min: 50, max: 250, step: 5, isVisibleExpression: `$(options:art) == 'wert'` },
			],
			callback: async (a) => {
				const o = a.options
				const wert = o.art === 'wert' ? Math.min(250, Math.max(50, Math.round(Number(o.prozent) || 100))) : ['plus', 'minus', 'standard'].includes(o.art) ? o.art : 'plus'
				await steuere(`/api/spendenqr/groesse/${wert}`)
			},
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
		kindertraeume: {
			type: 'boolean',
			name: 'Kinderträume-Logo ist an',
			defaultStyle: { bgcolor: FARBE.rot, color: FARBE.weiss },
			options: [],
			callback: () => zustand().daten?.einstellungen?.partnerLogo !== false,
		},
		spendenecke: {
			type: 'boolean',
			name: 'Spendenstand-Ecke ist an',
			defaultStyle: { bgcolor: FARBE.rot, color: FARBE.weiss },
			options: [],
			callback: () => !!zustand().live?.spendenEcke,
		},
		countdown: {
			type: 'boolean',
			name: 'Countdown-Tafel ist an',
			defaultStyle: { bgcolor: FARBE.rot, color: FARBE.weiss },
			options: [],
			callback: () => !!zustand().live?.countdown,
		},
		spendenqr: {
			type: 'boolean',
			name: 'QR-Code-Ecke ist an',
			defaultStyle: { bgcolor: FARBE.rot, color: FARBE.weiss },
			options: [],
			callback: () => !!zustand().live?.spendenQr,
		},
		ecke_option: {
			type: 'boolean',
			name: 'Spenden-Ecken: Skala / Transparent ist an',
			defaultStyle: { bgcolor: FARBE.gold, color: FARBE.nacht },
			options: [
				{ id: 'option', type: 'dropdown', label: 'Einstellung', default: 'skala', choices: [
					{ id: 'skala', label: 'Skala mit Spendenziel' },
					{ id: 'transparent', label: 'Transparent (ohne Kasten)' },
					{ id: 'qrtransparent', label: 'QR-Code transparent (ohne Kachel)' },
				] },
			],
			callback: (fb) => {
				const k = zustand().daten?.einstellungen?.spendenEcke || {}
				if (fb.options.option === 'qrtransparent') return k.qrTransparent === true
				return fb.options.option === 'transparent' ? k.transparent === true : k.skala !== false
			},
		},
	}
}

/**
 * Button layout, in percent of the area below Companion's top bar: the pictogram sits in the upper
 * part, the label gets its own area below it, so the two never overlap.
 */
export const LAYOUT = {
	icon: { x: 10, y: 4, width: 80, height: 38 },
	text: { x: 2, y: 44, width: 96, height: 55 },
}
/** Label size in percent of the label area's height (two lines fit); longer names shrink to fit. */
const TEXT_GROESSE = 46

const pngUrl = (icon) => (ICONS[icon] ? 'data:image/png;base64,' + ICONS[icon] : null)

/**
 * One button as preset: a layered button (pictogram and label in separate areas, label with a dark
 * outline for contrast on red) and, for Companion versions without layered buttons, a simple button.
 * @param {object} t
 * @param {string} t.name preset name
 * @param {string} t.icon key in ICONS
 * @param {string} t.text label (may contain variables)
 * @param {number} t.color label colour
 * @param {number} t.bgcolor background colour
 * @param {string} [t.vorschau] label shown in the preset list instead of the variable
 * @param {{feedbackId: string, options: object, bgcolor: number, color: number}[]} t.feedbacks
 */
function taste({ name, keywords, icon, text, color, bgcolor, vorschau, steps, feedbacks: fbs }) {
	const layered = {
		type: 'layered',
		name,
		...(keywords ? { keywords } : {}),
		canvas: { decoration: 'default' },
		elements: [
			{ id: 'hintergrund', name: 'Hintergrund', type: 'box', x: 0, y: 0, width: 100, height: 100, color: bgcolor },
			{ id: 'icon', name: 'Piktogramm', type: 'image', ...LAYOUT.icon, base64Image: pngUrl(icon), halign: 'center', valign: 'center', fillMode: 'fit' },
			{
				id: 'text',
				name: 'Beschriftung',
				type: 'text',
				...LAYOUT.text,
				text,
				fontsize: TEXT_GROESSE,
				fontsizeAllowShrink: true,
				weight: 'bold',
				color,
				outlineColor: FARBE.nacht,
				halign: 'center',
				valign: 'center',
			},
		],
		steps,
		feedbacks: fbs.map((f) => ({
			feedbackId: f.feedbackId,
			options: f.options,
			styleOverrides: [
				{ elementId: 'hintergrund', elementProperty: 'color', override: f.bgcolor },
				{ elementId: 'text', elementProperty: 'color', override: f.color },
			],
		})),
	}
	const simple = {
		type: 'simple',
		name,
		...(keywords ? { keywords } : {}),
		style: { text, size: '14', color, bgcolor, ...(ICONS[icon] ? { png64: ICONS[icon], pngalignment: 'center:top' } : {}), alignment: 'center:bottom' },
		...(vorschau ? { previewStyle: { text: vorschau } } : {}),
		steps,
		feedbacks: fbs.map((f) => ({ feedbackId: f.feedbackId, options: f.options, style: { bgcolor: f.bgcolor, color: f.color } })),
	}
	return { type: 'alternatives', variants: [layered, simple] }
}

/**
 * Presets: one ready-made button per graphic (name from a variable, so renaming in the
 * editor updates the button), plus control buttons. Rebuilt whenever the list changes.
 */
export function presets(grafiken, label) {
	const defs = {}
	const bauchbinden = []
	const vollbilder = []
	const keinKlick = () => [{ down: [], up: [] }]

	for (const g of grafiken) {
		const id = `grafik_${g.kuerzel}`
		defs[id] = taste({
			name: `${g.name} (${TYP_LABEL[g.typ] || g.typ})`,
			keywords: [g.kuerzel, g.name],
			icon: g.typ,
			text: `$(${label}:${varId(g.kuerzel)})`,
			color: FARBE.creme,
			bgcolor: istVollbild(g) ? FARBE.nachtHell : FARBE.nacht,
			vorschau: g.name,
			steps: [{ down: [{ actionId: 'zeigen', options: { grafik: g.kuerzel, modus: 'umschalten' } }], up: [] }],
			feedbacks: [{ feedbackId: 'live', options: { grafik: g.kuerzel }, bgcolor: FARBE.rot, color: FARBE.weiss }],
		})
		;(istVollbild(g) ? vollbilder : bauchbinden).push(id)
	}

	defs.aus = taste({
		name: 'Alles ausblenden',
		icon: 'aus',
		text: 'AUS',
		color: FARBE.weiss,
		bgcolor: FARBE.nacht,
		steps: [{ down: [{ actionId: 'aus', options: {} }], up: [] }],
		feedbacks: [{ feedbackId: 'irgendwas_live', options: { art: 'alle' }, bgcolor: 0x5a1a16, color: FARBE.weiss }],
	})
	defs.logo = taste({
		name: 'Logo-Ecke an/aus',
		icon: 'logo',
		text: 'LOGO',
		color: FARBE.gold,
		bgcolor: FARBE.nacht,
		steps: [{ down: [{ actionId: 'logo', options: { modus: 'toggle' } }], up: [] }],
		feedbacks: [{ feedbackId: 'logo', options: {}, bgcolor: FARBE.rot, color: FARBE.weiss }],
	})
	defs.kindertraeume = taste({
		name: 'Kinderträume-Logo an/aus',
		keywords: ['Kinderträume', 'Logo', 'Partner', 'Vollbild'],
		icon: 'partner',
		text: 'KINDER­TRÄUME',
		color: FARBE.gold,
		bgcolor: FARBE.nacht,
		steps: [{ down: [{ actionId: 'kindertraeume', options: { modus: 'toggle' } }], up: [] }],
		feedbacks: [{ feedbackId: 'kindertraeume', options: {}, bgcolor: FARBE.rot, color: FARBE.weiss }],
	})
	defs.spendenecke = taste({
		name: 'Spendenstand-Ecke an/aus',
		keywords: ['Spenden', 'Skala', 'Ziel'],
		icon: 'spenden',
		text: 'SPENDEN ECKE',
		color: FARBE.gold,
		bgcolor: FARBE.nacht,
		steps: [{ down: [{ actionId: 'spendenecke', options: { modus: 'toggle' } }], up: [] }],
		feedbacks: [{ feedbackId: 'spendenecke', options: {}, bgcolor: FARBE.rot, color: FARBE.weiss }],
	})
	defs.countdown = taste({
		name: 'Countdown-Tafel an/aus (zeigt die Restzeit)',
		keywords: ['Countdown', 'Start', 'Uhr'],
		icon: 'countdown',
		text: `$(${label}:countdown)`,
		color: FARBE.gold,
		bgcolor: FARBE.nacht,
		vorschau: '12:34',
		steps: [{ down: [{ actionId: 'countdown', options: { modus: 'toggle' } }], up: [] }],
		feedbacks: [{ feedbackId: 'countdown', options: {}, bgcolor: FARBE.rot, color: FARBE.weiss }],
	})
	for (const min of [5, 10, 15]) {
		defs[`countdown_${min}`] = taste({
			name: `Countdown auf ${min} Minuten stellen`,
			keywords: ['Countdown', 'Minuten'],
			icon: 'countdown',
			text: `${min} MIN`,
			color: FARBE.creme,
			bgcolor: FARBE.nachtHell,
			steps: [{ down: [{ actionId: 'countdown_start', options: { art: 'minuten', minuten: min, uhrzeit: '18:00', an: false } }], up: [] }],
			feedbacks: [],
		})
	}

	defs.spendenqr = taste({
		name: 'QR-Code-Ecke an/aus',
		keywords: ['QR', 'Spenden'],
		icon: 'fs-qr',
		text: 'QR ECKE',
		color: FARBE.gold,
		bgcolor: FARBE.nacht,
		steps: [{ down: [{ actionId: 'spendenqr', options: { modus: 'toggle' } }], up: [] }],
		feedbacks: [{ feedbackId: 'spendenqr', options: {}, bgcolor: FARBE.rot, color: FARBE.weiss }],
	})
	for (const [option, text, icon, name] of [
		['skala', 'SKALA', 'fs-stand', 'Spendenstand-Ecke: Skala an/aus'],
		['transparent', 'TRANSPARENT', 'spenden', 'Spendenstand-Ecke: Transparent an/aus'],
		['qrtransparent', 'QR TRANSPARENT', 'fs-qr', 'QR-Code-Ecke: Transparent an/aus'],
	]) {
		defs[`ecke_${option}`] = taste({
			name,
			keywords: ['Spenden', option],
			icon,
			text,
			color: FARBE.creme,
			bgcolor: FARBE.nacht,
			steps: [{ down: [{ actionId: 'ecke_option', options: { option, modus: 'toggle' } }], up: [] }],
			// gold = setting is on (not red: it is a look, not something on air)
			feedbacks: [{ feedbackId: 'ecke_option', options: { option }, bgcolor: FARBE.gold, color: FARBE.nacht }],
		})
	}
	for (const [art, text, name] of [
		['minus', 'QR −', 'QR-Code-Ecke kleiner (−10 %)'],
		['plus', 'QR +', 'QR-Code-Ecke größer (+10 %)'],
	]) {
		defs[`qr_groesse_${art}`] = taste({
			name,
			keywords: ['QR', 'Größe', 'Spenden'],
			icon: 'fs-qr',
			text: `${text}\n$(${label}:qr_groesse)`,
			color: FARBE.creme,
			bgcolor: FARBE.nacht,
			vorschau: `${text} 100 %`,
			steps: [{ down: [{ actionId: 'qr_groesse', options: { art, prozent: 150 } }], up: [] }],
			feedbacks: [],
		})
	}
	defs.anzeige_live = taste({
		name: 'Anzeige: was ist live?',
		icon: 'live',
		text: `$(${label}:live_name)`,
		color: FARBE.creme,
		bgcolor: FARBE.nacht,
		vorschau: 'Thommy',
		steps: keinKlick(),
		feedbacks: [{ feedbackId: 'irgendwas_live', options: { art: 'alle' }, bgcolor: FARBE.rot, color: FARBE.weiss }],
	})
	defs.anzeige_spenden = taste({
		name: 'Anzeige: Spendenstand',
		icon: 'spenden',
		text: `$(${label}:spendenstand)`,
		color: FARBE.gold,
		bgcolor: FARBE.nacht,
		vorschau: '12.480 €',
		steps: keinKlick(),
		feedbacks: [],
	})

	const struktur = [
		{ id: 'bauchbinden', name: 'Bauchbinden', description: 'Aktuelle Bauchbinden aus dem Grafik-Editor', definitions: bauchbinden },
		{ id: 'vollbild', name: 'Vollbild-Grafiken', description: 'QR-Code, Spendenstand, Pause, Ende', definitions: vollbilder },
		{ id: 'steuerung', name: 'Steuerung & Anzeigen', definitions: ['aus', 'logo', 'kindertraeume', 'spendenecke', 'spendenqr', 'ecke_skala', 'ecke_transparent', 'ecke_qrtransparent', 'qr_groesse_minus', 'qr_groesse_plus', 'anzeige_live', 'anzeige_spenden'] },
		{ id: 'countdown', name: 'Countdown', description: 'Tafel ein/aus mit Restzeit, Countdown auf 5/10/15 Minuten stellen', definitions: ['countdown', 'countdown_5', 'countdown_10', 'countdown_15'] },
	]
	return { struktur, defs }
}

/** Signature of everything that changes the definitions (not the live state). */
export const listenSignatur = (grafiken) => JSON.stringify(grafiken.map((g) => [g.kuerzel, g.name, g.typ]))
