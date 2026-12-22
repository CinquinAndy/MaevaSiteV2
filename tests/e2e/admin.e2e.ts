/** Parcours de Maeva dans l'admin : connexion, modification d'un article visible sur le site, envoi d'une image. */
import { SMOKE } from '../smoke/fixtures'
import { expect, test } from './site'

test('connexion, article modifié puis publié, tutoriel, envoi d’une image', async ({
	page,
	problems,
	playwright,
	baseURL,
}) => {
	test.setTimeout(120_000)

	await test.step('connexion et tableau de bord', async () => {
		await page.goto('/admin/login', { waitUntil: 'networkidle' })
		await page.locator('input[name="email"]').fill(SMOKE.admin.email)
		await page.locator('input[name="password"]').fill(SMOKE.admin.password)
		await page.locator('button[type="submit"]').click()
		await expect(page).toHaveURL('/admin')
		await expect(page.getByRole('heading', { name: 'Website overview' })).toBeVisible()
	})

	await test.step('article modifié, page publique à jour', async () => {
		// Titre différent à chaque passage : une relance ne peut pas réussir grâce à la précédente.
		const title = `${SMOKE.blog.title} ${Date.now()}`
		await page.goto('/admin/collections/blog')
		await page.locator('td').getByRole('link', { name: SMOKE.blog.title }).click()
		// L'éditeur de texte est chargé, avec le contenu de l'article.
		await expect(page.locator('[contenteditable="true"]')).toContainText(SMOKE.blog.body)
		await page.locator('input[name="title"]').fill(title)
		const saved = page.waitForResponse(
			response => response.request().method() === 'PATCH' && response.url().includes('/api/blog/')
		)
		await page.locator('#action-save').click()
		expect((await saved).status()).toBe(200)

		// Vu par un visiteur sans session. La page est régénérée en arrière-plan : on la relit jusqu'à la voir changer.
		const visitor = await playwright.request.newContext({ baseURL })
		for (const path of [`/blog/${SMOKE.blog.slug}`, '/blog']) {
			await expect.poll(async () => (await visitor.get(path)).text(), path).toContain(title)
		}
		await visitor.dispose()
	})

	await test.step('/tuto avec une session', async () => {
		await page.goto('/tuto')
		await expect(page).toHaveURL('/tuto')
		await expect(page.locator('h1')).toHaveText(/\S/)
	})

	await test.step('envoi d’une image, relue depuis le stockage', async () => {
		await page.goto('/admin/collections/media')
		// Même appel que l'admin, depuis la page connectée. Avec un texte alternatif : sinon ForVoyez est appelé.
		const upload = await page.evaluate(async () => {
			const canvas = new OffscreenCanvas(640, 480)
			canvas.getContext('2d')?.fillRect(0, 0, 320, 480)
			const form = new FormData()
			form.append('file', await canvas.convertToBlob({ type: 'image/jpeg' }), 'fumee-envoi.jpg')
			form.append('_payload', JSON.stringify({ alt: 'Image envoyée par le test' }))
			const response = await fetch('/api/media', { method: 'POST', body: form })
			return { status: response.status, doc: (await response.json()).doc }
		})
		expect(upload.status).toBe(201)
		expect(upload.doc).toMatchObject({ alt: 'Image envoyée par le test', width: 640, height: 480 })
		const file = new URL(upload.doc.url, baseURL).pathname
		for (const path of [file, `/_next/image?url=${encodeURIComponent(file)}&w=640&q=75`]) {
			const image = await page.request.get(path)
			expect(image.status(), path).toBe(200)
			expect(image.headers()['content-type'], path).toMatch(/^image\//)
		}
	})

	expect(problems).toEqual([])
})
