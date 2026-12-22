/**
 * Test de fumée : interroge le site construit et démarré (l'image Docker de production, voir
 * .github/workflows/tests.yml) et vérifie que les pages principales répondent, avec le contenu créé par
 * seed.ts, sans erreur serveur.
 *
 * Lancement : `bun tests/smoke/check.ts http://127.0.0.1:3000`
 * (REVALIDATE_SECRET dans l'environnement pour tester aussi la régénération d'une page à la demande).
 *
 * Le rendu dans un navigateur, l'envoi du formulaire de contact et l'admin sont couverts par tests/e2e, lancé
 * juste après sur le même conteneur. Non couverts : les vrais services externes (Umami, Gemini, ForVoyez).
 */
import { SMOKE } from './fixtures'

const base = (process.argv[2] || process.env.SMOKE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '')

type Check = {
	path: string
	/** Statut attendu (200 par défaut). */
	status?: number
	/** Début attendu de l'en-tête Content-Type. */
	type?: string
	/** Textes qui doivent figurer dans la réponse. */
	has?: string[]
	/** Textes qui ne doivent pas y figurer. */
	hasNot?: string[]
	/** Pour une redirection : fin attendue de l'en-tête Location. */
	location?: string
}

const media = `/api/media/file/${SMOKE.imageName}`
const draft = [SMOKE.draft.title, SMOKE.draft.slug]

const checks: Check[] = [
	// Santé : la route légère du HEALTHCHECK, puis le contrôle complet (Payload, base, configuration S3).
	{ path: '/api/health/live', type: 'application/json', has: ['"status":"ok"'] },
	{ path: '/api/health', type: 'application/json', has: ['"status":"healthy"'] },

	// Pages du site, générées au build à partir de la base.
	{
		path: '/',
		type: 'text/html',
		has: ['Maeva', SMOKE.blog.title, SMOKE.galery.title, SMOKE.service.title],
		hasNot: draft,
	},
	{ path: '/blog', type: 'text/html', has: [SMOKE.blog.title], hasNot: draft },
	{ path: `/blog/${SMOKE.blog.slug}`, type: 'text/html', has: [SMOKE.blog.title, SMOKE.blog.body] },
	{ path: '/galerie', type: 'text/html', has: [SMOKE.galery.title] },
	{ path: `/galerie/${SMOKE.galery.slug}`, type: 'text/html', has: [SMOKE.galery.title, 'fumee-image'] },
	{ path: '/prestations', type: 'text/html', has: [SMOKE.service.title] },
	{ path: `/prestations/${SMOKE.service.slug}`, type: 'text/html', has: [SMOKE.service.title, SMOKE.service.body] },
	{ path: '/contact', type: 'text/html', has: ['name="email"', 'name="message"'] },
	{ path: '/mentions-legales', type: 'text/html', has: ['Mentions légales'] },

	// Fichiers pour les robots.
	{
		path: '/sitemap.xml',
		type: 'application/xml',
		has: [`/blog/${SMOKE.blog.slug}`, `/galerie/${SMOKE.galery.slug}`],
		hasNot: draft,
	},
	{ path: '/robots.txt', type: 'text/plain', has: ['Sitemap:', 'Disallow: /admin/'] },
	{ path: '/llms.txt', type: 'text/plain', has: [SMOKE.blog.title], hasNot: draft },

	// Rendu à la demande, avec lecture de la base : un brouillon et une adresse inconnue donnent 404 (pas 500),
	// une ancienne adresse à la racine redirige vers la page.
	{ path: `/blog/${SMOKE.draft.slug}`, status: 404 },
	{ path: '/blog/zzz-nexiste-pas', status: 404 },
	{ path: '/zzz-nexiste-pas', status: 404 },
	{ path: `/${SMOKE.galery.slug}`, status: 308, location: `/galerie/${SMOKE.galery.slug}` },

	// Images : lecture dans le stockage S3 par Payload, puis redimensionnement par l'optimiseur de Next (sharp).
	{ path: media, type: 'image/jpeg' },
	{ path: `/_next/image?url=${encodeURIComponent(media)}&w=640&q=75`, type: 'image/' },

	// Admin et API de Payload.
	{ path: '/admin/login', type: 'text/html', has: ['password'] },
	{ path: '/api/blog?depth=0&limit=5', type: 'application/json', has: [SMOKE.blog.slug] },
	{ path: '/api/users', status: 403 },
]

/** Marques d'une erreur de rendu dans une page servie avec un statut 200. */
const ERROR_MARKERS = ['Application error', 'Internal Server Error', 'NEXT_HTTP_ERROR_FALLBACK;500']

const failures: string[] = []

async function get(path: string) {
	const response = await fetch(`${base}${path}`, { redirect: 'manual', signal: AbortSignal.timeout(30_000) })
	const isText = /text|json|xml/.test(response.headers.get('content-type') ?? '')
	return { response, body: isText ? await response.text() : '' }
}

async function run(check: Check) {
	const expected = check.status ?? 200
	const problems: string[] = []
	try {
		const { response, body } = await get(check.path)
		const type = response.headers.get('content-type') ?? ''
		if (response.status !== expected) problems.push(`statut ${response.status}, attendu ${expected}`)
		if (check.type && response.status === expected && !type.startsWith(check.type)) {
			problems.push(`type « ${type} », attendu « ${check.type}… »`)
		}
		if (check.location && !(response.headers.get('location') ?? '').endsWith(check.location)) {
			problems.push(`redirection vers « ${response.headers.get('location')} », attendu « …${check.location} »`)
		}
		if (response.status === 200) {
			for (const text of check.has ?? []) if (!body.includes(text)) problems.push(`texte absent : « ${text} »`)
			for (const text of check.hasNot ?? []) if (body.includes(text)) problems.push(`texte en trop : « ${text} »`)
			for (const marker of ERROR_MARKERS)
				if (body.includes(marker)) problems.push(`erreur dans la page : « ${marker} »`)
		}
	} catch (error) {
		problems.push(`pas de réponse (${error instanceof Error ? error.message : error})`)
	}
	console.log(
		`${problems.length ? 'ÉCHEC' : 'ok   '}  ${check.path}${problems.length ? ` : ${problems.join(' ; ')}` : ''}`
	)
	if (problems.length) failures.push(check.path)
}

for (const check of checks) await run(check)

// En-têtes de sécurité posés par next.config.mjs, sur une page et sur un fichier de la médiathèque.
for (const path of ['/', media]) {
	const { response } = await get(path)
	const expectedHeaders: Record<string, string> = {
		'x-content-type-options': 'nosniff',
		'x-frame-options': 'SAMEORIGIN',
		'referrer-policy': 'strict-origin-when-cross-origin',
		'strict-transport-security': 'max-age=31536000',
		'content-security-policy': "frame-ancestors 'self'",
	}
	const problems = Object.entries(expectedHeaders)
		.filter(([name, value]) => !(response.headers.get(name) ?? '').includes(value))
		.map(([name]) => `en-tête ${name} absent ou changé`)
	if (response.headers.has('x-powered-by')) problems.push('en-tête x-powered-by présent')
	console.log(
		`${problems.length ? 'ÉCHEC' : 'ok   '}  en-têtes de sécurité de ${path}${problems.length ? ` : ${problems.join(' ; ')}` : ''}`
	)
	if (problems.length) failures.push(`en-têtes ${path}`)
}

// Régénération à la demande (ce que fait l'admin à chaque enregistrement) : la page est reconstruite par le
// serveur qui tourne, à partir de la base, et doit toujours contenir l'article.
if (process.env.REVALIDATE_SECRET) {
	const response = await fetch(`${base}/api/revalidate`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ secret: process.env.REVALIDATE_SECRET, collection: 'blog', slug: SMOKE.blog.slug }),
		signal: AbortSignal.timeout(30_000),
	})
	if (response.status !== 200) {
		console.log(`ÉCHEC  POST /api/revalidate : statut ${response.status}`)
		failures.push('/api/revalidate')
	} else {
		console.log('ok     POST /api/revalidate')
		await run({ path: '/blog', type: 'text/html', has: [SMOKE.blog.title], hasNot: draft })
		await run({ path: `/blog/${SMOKE.blog.slug}`, type: 'text/html', has: [SMOKE.blog.title, SMOKE.blog.body] })
		await run({ path: '/', type: 'text/html', has: ['Maeva', SMOKE.blog.title], hasNot: draft })
	}
} else {
	console.log('—      POST /api/revalidate non testé (REVALIDATE_SECRET absent)')
}

if (failures.length) {
	console.error(`\nTest de fumée : ${failures.length} échec(s) sur ${base}.`)
	process.exit(1)
}
console.log(`\nTest de fumée : tout répond comme attendu sur ${base}.`)
