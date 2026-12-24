/** Page de test commune aux parcours : réseau extérieur coupé et erreurs du navigateur relevées. */
import { test as base, expect, type Page, type Route } from '@playwright/test'
import { baseURL } from './playwright.config'

const site = new URL(baseURL)

/** Image transparente de 1 pixel. */
const PIXEL = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')

/** Réponse vide, du type attendu par le navigateur : une requête coupée donnerait une erreur dans la console. */
function emptyResponse(route: Route) {
	const headers = { 'access-control-allow-origin': '*' }
	switch (route.request().resourceType()) {
		case 'script':
			return route.fulfill({ headers, contentType: 'text/javascript', body: '' })
		case 'stylesheet':
			return route.fulfill({ headers, contentType: 'text/css', body: '' })
		case 'image':
			return route.fulfill({ headers, contentType: 'image/gif', body: PIXEL })
		case 'document':
			return route.fulfill({ headers, contentType: 'text/html', body: '<!doctype html><title>Simulé</title>' })
		default:
			return route.fulfill({ headers, contentType: 'application/json', body: '{}' })
	}
}

/**
 * Rien ne sort de la machine : ni polices, ni carte, ni statistiques (Google, et Umami par le relais /v/ du site).
 *
 * Les adresses des médias sont absolues (NEXT_PUBLIC_SERVER_URL). En ligne l'optimiseur d'images les accepte, car
 * leur hôte est dans `remotePatterns` ; ici l'hôte est 127.0.0.1, refusé à juste titre en production. L'adresse est
 * donc rendue relative : le reste de la chaîne (Payload, S3, sharp) est bien celui de la production.
 */
async function isolate(route: Route) {
	const url = new URL(route.request().url())
	if (url.origin !== site.origin || url.pathname.startsWith('/v/')) return emptyResponse(route)
	const image = url.pathname === '/_next/image' ? url.searchParams.get('url') : null
	if (image?.startsWith(`${site.origin}/`)) {
		url.searchParams.set('url', image.slice(site.origin.length))
		return route.continue({ url: url.href })
	}
	return route.continue()
}

/** Relève ce qu'un visiteur ne voit pas toujours : erreurs JavaScript, erreurs de console, réponses en échec. */
function watch(page: Page) {
	const problems: string[] = []
	page.on('pageerror', error => problems.push(`erreur JavaScript : ${error.message}`))
	page.on('console', message => {
		// Un fichier en échec est déjà relevé, avec son adresse et son statut, par « response » ci-dessous.
		if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
			problems.push(`console : ${message.text()}`)
		}
	})
	page.on('response', response => {
		if (response.status() >= 400) problems.push(`réponse ${response.status()} : ${response.url()}`)
	})
	return problems
}

export const test = base.extend<{ problems: string[] }>({
	context: async ({ context }, use) => {
		await context.route('**/*', isolate)
		await use(context)
	},
	problems: async ({ page }, use) => use(watch(page)),
})

export { expect }

/** Descend toute la page, écran par écran, comme un visiteur : charge les images et joue les animations. */
export async function scrollToEnd(page: Page) {
	await page.evaluate(async () => {
		const step = Math.round(window.innerHeight * 0.6)
		for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
			window.scrollTo({ top: y, behavior: 'instant' })
			await new Promise(resolve => setTimeout(resolve, 120))
		}
		window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
	})
}

/** Images de la page qui ne s'affichent pas : en échec, ou visibles mais pas encore chargées. */
export function imagesNotShown(page: Page) {
	return page.evaluate(() =>
		[...document.images]
			.filter(image => (image.complete ? image.currentSrc && !image.naturalWidth : image.checkVisibility()))
			.map(image => image.currentSrc || image.src)
	)
}

/** Blocs animés (src/components/animations) restés transparents : leur contenu est là, mais invisible. */
export function blocksStillHidden(page: Page) {
	return page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>('[style*="will-change"]')]
			.filter(block => block.checkVisibility() && Number(getComputedStyle(block).opacity) < 0.99)
			.map(block => (block.textContent || block.outerHTML).trim().slice(0, 80))
	)
}

/** Styles calculés que seule la feuille du site donne : une feuille vide ou incomplète laisse les textes et les statuts 200. */
export function siteStyles(page: Page) {
	return page.evaluate(() => {
		const { fontFamily, backgroundColor } = getComputedStyle(document.body)
		const footer = document.querySelector('footer > div')
		return { fontFamily, backgroundColor, footer: footer && getComputedStyle(footer).display }
	})
}

export const SITE_STYLES = {
	fontFamily: expect.stringContaining('Kalam'),
	backgroundColor: expect.not.stringContaining('rgba(0, 0, 0, 0)'),
	footer: 'grid',
}

/** Nombre de pixels du grand titre du bandeau qui sortent de l'écran à droite (0 sans bandeau). */
export function titleCut(page: Page) {
	return page.locator('.hero-title').evaluateAll(([title]) => {
		if (!title) return 0
		const range = document.createRange()
		range.selectNodeContents(title)
		return Math.max(0, Math.round(range.getBoundingClientRect().right - document.documentElement.clientWidth))
	})
}
