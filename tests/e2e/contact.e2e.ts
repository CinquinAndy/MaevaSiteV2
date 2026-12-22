/**
 * Formulaire de contact, de la page jusqu'à l'e-mail remis à Resend.
 *
 * - Turnstile : widget simulé dans le navigateur, car Cloudflare reconnaît et refuse les navigateurs pilotés. Le
 *   serveur, lui, interroge vraiment Cloudflare avec la clé secrète de test publique « réussit toujours » :
 *   https://developers.cloudflare.com/turnstile/troubleshooting/testing/
 * - Resend : faux serveur local (RESEND_BASE_URL). Le destinataire est la vraie boîte de Maeva : jamais de vrai jeton.
 */
import { createServer, type Server } from 'node:http'
import { expect, test } from './site'

const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js*'
/** Le seul jeton que les clés de test de Cloudflare déclarent accepter. */
const DUMMY_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX'

/** Comme le vrai widget : un jeton peu après l'affichage, un autre après chaque `reset`. */
const fakeTurnstile = `
	window.turnstile = {
		render(element, options) {
			this.give = () => setTimeout(() => {
				options.callback('${DUMMY_TOKEN}')
				element.dataset.jetons = Number(element.dataset.jetons || 0) + 1
			}, 50)
			this.give()
			return 'widget-de-test'
		},
		reset() { this.give() },
		remove() {},
	}`

type Email = { to: string[]; reply_to: string; subject: string; html: string }

let resend: Server
let emails: Email[] = []

test.beforeAll(async () => {
	const { hostname, port } = new URL(process.env.RESEND_BASE_URL || 'http://127.0.0.1:4010')
	resend = createServer(async (request, response) => {
		let body = ''
		for await (const chunk of request) body += chunk
		if (request.method === 'POST' && request.url === '/emails') emails.push(JSON.parse(body))
		response.setHeader('Content-Type', 'application/json')
		response.end(JSON.stringify({ id: 'email-de-test' }))
	})
	await new Promise<void>((resolve, reject) => {
		resend.once('error', reject)
		resend.listen(Number(port), hostname, resolve)
	})
})

test.afterAll(async () => {
	resend.closeAllConnections()
	await new Promise(resolve => resend.close(resolve))
})

test('envoi d’une demande depuis la page', async ({ page, problems }) => {
	emails = []
	await page.route(TURNSTILE_SCRIPT, route => route.fulfill({ contentType: 'text/javascript', body: fakeTurnstile }))
	await page.goto('/contact')
	await expect(page.locator('[data-jetons="1"]')).toBeAttached()

	const message = 'Bonjour, je me marie en juin et je cherche une maquilleuse.'
	await page.locator('#name').fill('Jeanne Essai')
	await page.locator('#email').fill('jeanne@example.com')
	await page.locator('#phone').fill('0600000000')
	await page.locator('#city').fill('Annecy')
	await page.locator('#prestation').selectOption('mariage')
	await page.locator('#message').fill(message)
	await page.getByRole('button', { name: 'Envoyer le message' }).click()

	await expect(page.getByText('Message envoyé !')).toBeVisible()
	// Le filtre anti-robot affiche le même succès sans rien envoyer : seul l'e-mail reçu fait foi.
	expect(emails).toHaveLength(1)
	expect(emails[0].to).toEqual(['maevacinquin1@gmail.com'])
	expect(emails[0].reply_to).toBe('jeanne@example.com')
	expect(emails[0].subject).toBe('Nouvelle demande de contact de Jeanne Essai')
	for (const text of [message, '0600000000', 'Annecy', 'Maquillage de mariage']) expect(emails[0].html).toContain(text)

	// Prêt pour un autre envoi : formulaire vidé et nouveau jeton demandé.
	await expect(page.locator('#message')).toHaveValue('')
	await expect(page.locator('[data-jetons="2"]')).toBeAttached()
	expect(problems).toEqual([])
})
