/** Toutes les pages publiques, en bureau et en mobile : affichées en entier, sans erreur dans le navigateur. */
import { SMOKE } from '../smoke/fixtures'
import { blocksStillHidden, expect, imagesNotShown, SITE_STYLES, scrollToEnd, siteStyles, test, titleCut } from './site'

test('toutes les pages du sitemap', async ({ page, problems, request, isMobile }) => {
	test.setTimeout(180_000)
	const sitemap = await (await request.get('/sitemap.xml')).text()
	// Le chemin seul : l'adresse complète pourrait désigner le site en ligne.
	const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => new URL(match[1]).pathname)
	expect(paths).toEqual(
		expect.arrayContaining([
			'/',
			'/blog',
			'/galerie',
			'/prestations',
			'/contact',
			'/mentions-legales',
			`/blog/${SMOKE.blog.slug}`,
			`/galerie/${SMOKE.galery.slug}`,
			`/prestations/${SMOKE.service.slug}`,
		])
	)

	for (const path of paths) {
		await test.step(path, async () => {
			const response = await page.goto(path)
			expect.soft(response?.status(), `statut de ${path}`).toBe(200)
			await expect.soft(page, `titre de ${path}`).toHaveTitle(/Maeva/)
			await expect.soft(page.locator('h1'), `h1 de ${path}`).toHaveText(/\S/)
			expect.soft(await siteStyles(page), `styles de ${path}`).toEqual(SITE_STYLES)
			await scrollToEnd(page)
			await expect.soft.poll(() => imagesNotShown(page), `images non affichées sur ${path}`).toEqual([])
			await expect.soft.poll(() => blocksStillHidden(page), `blocs restés invisibles sur ${path}`).toEqual([])
			if (isMobile) {
				// Mesuré sur <body> : il masque ce qui dépasse (global.css), la page ne défile donc jamais de côté, mais le
				// contenu est coupé. Plusieurs essais : les blocs animés entrent par le côté.
				// Tolérance sur l'accueil : les coins de la photo inclinée dépassent de 8 px, sans gêne.
				const overflow = () => page.evaluate(() => document.body.scrollWidth - document.body.clientWidth)
				await expect.soft
					.poll(overflow, `contenu coupé à droite sur ${path}, en pixels`)
					.toBeLessThanOrEqual(path === '/' ? 8 : 0)
				// Le bandeau masque aussi ce qui dépasse : le titre se mesure sur son texte.
				expect.soft(await titleCut(page), `titre coupé à droite sur ${path}, en pixels`).toBe(0)
			}
			expect.soft(problems.splice(0), `erreurs du navigateur sur ${path}`).toEqual([])
		})
	}
})

test('menu, paillettes et photo en grand', async ({ page, problems }) => {
	await page.goto('/')
	// Le décor WebGL disparaît sans bruit s'il échoue (DecorBoundary) : sa présence se vérifie ici.
	await expect(page.locator('canvas')).toBeVisible()
	await page.getByRole('list', { name: 'Main navigation' }).getByText('Galerie').click()
	await expect(page).toHaveURL('/galerie')
	await page.getByRole('link', { name: SMOKE.galery.title }).first().click()
	await expect(page).toHaveURL(`/galerie/${SMOKE.galery.slug}`)

	const total = SMOKE.galeryImages.length + 1
	const count = page.getByText(new RegExp(`^\\d / ${total}$`))
	await page.getByRole('button', { name: SMOKE.galeryImages[0].alt }).click()
	await expect(count).toHaveText(`2 / ${total}`)
	await page.getByRole('button', { name: 'Image suivante' }).click()
	await expect(count).toHaveText(`3 / ${total}`)
	await expect.poll(() => imagesNotShown(page)).toEqual([])
	await page.keyboard.press('Escape')
	await expect(count).toBeHidden()
	expect(problems).toEqual([])
})

test('page de connexion de l’admin', async ({ page, problems }) => {
	expect((await page.goto('/admin/login'))?.status()).toBe(200)
	await expect(page.locator('input[name="password"]')).toBeVisible()
	// L'admin a sa propre feuille de style, celle de Payload.
	await expect(page.locator('.template-minimal')).toHaveCSS('display', 'flex')
	expect(problems).toEqual([])
})

test('/tuto sans session renvoie à la connexion', async ({ page, problems }) => {
	await page.goto('/tuto')
	await expect(page).toHaveURL(/\/admin\/login/)
	await expect(page.locator('input[name="password"]')).toBeVisible()
	expect(problems).toEqual([])
})

test('page introuvable', async ({ page, problems, baseURL }) => {
	const path = '/zzz-nexiste-pas'
	expect((await page.goto(path))?.status()).toBe(404)
	await expect(page.locator('h1')).toHaveText(/\S/)
	expect(await siteStyles(page)).toEqual(SITE_STYLES)
	// Le seul échec attendu est celui de la page elle-même.
	expect(problems).toEqual([`réponse 404 : ${baseURL}${path}`])
})

test('redirections et manifeste', async ({ request }) => {
	// Les pages d'arrivée n'existent pas dans la base de test : on lit la redirection sans la suivre.
	for (const [from, to] of [
		['/mi-ange-mi-demon', '/galerie/collection-mi-ange-mi-demon'],
		['/maquillage-mariage', '/prestations/maquillages-mariage'],
	]) {
		const response = await request.get(from, { maxRedirects: 0 })
		expect(response.status(), from).toBe(308)
		expect(response.headers().location, from).toBe(to)
	}

	const manifest = await request.get('/manifest.json')
	expect(manifest.status()).toBe(200)
	const { name, icons } = await manifest.json()
	expect(name).toBe('Maeva Cinquin')
	expect(icons.length).toBeGreaterThan(0)
	for (const icon of icons) expect((await request.get(icon.src)).status(), icon.src).toBe(200)
})
