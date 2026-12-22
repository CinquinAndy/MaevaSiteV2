/**
 * Génération SEO de l'admin (src/lib/gemini/generate-seo.ts) avec les vraies bibliothèques `ai` et
 * `@ai-sdk/google` : seul le réseau est simulé. Ces deux paquets changent souvent et se mettent à jour seuls.
 */
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { generateSeoContent } from '@/lib/gemini/generate-seo'

type Appel = { url: string; headers: Headers; body: { contents?: { parts?: { text?: string }[] }[] } }

const TITRE = 'Maquillage de mariée à Thonon | Maeva Cinquin'
const DESCRIPTION = 'Je réalise votre maquillage de mariage en Haute-Savoie et en Suisse. Devis gratuit.'

/** Réponse de l'API Gemini (generateContent) réduite à ce que le fournisseur lit. */
const reponseGemini = (text: string) =>
	Response.json({
		candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP', index: 0 }],
		usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
	})

describe('generateSeoContent', () => {
	const fetchAvant = globalThis.fetch
	const cleAvant = process.env.GEMINI_API_KEY
	let appels: Appel[] = []
	let texte = ''
	let consoleError: ReturnType<typeof spyOn>

	beforeEach(() => {
		appels = []
		texte = `TITLE: ${TITRE}\nDESCRIPTION: ${DESCRIPTION}`
		process.env.GEMINI_API_KEY = 'cle-de-test'
		consoleError = spyOn(console, 'error').mockImplementation(() => {})
		globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
			const request = new Request(input, init)
			appels.push({ url: request.url, headers: request.headers, body: await request.json() })
			return reponseGemini(texte)
		}) as unknown as typeof fetch
	})

	afterEach(() => {
		globalThis.fetch = fetchAvant
		if (cleAvant === undefined) delete process.env.GEMINI_API_KEY
		else process.env.GEMINI_API_KEY = cleAvant
		consoleError.mockRestore()
	})

	test('appelle Gemini avec la clé et le contenu de la page, et rend le titre et la description', async () => {
		const seo = await generateSeoContent({ pageType: 'blog-post', title: 'Maquillage de mariée' })

		expect(consoleError).not.toHaveBeenCalled()
		expect(seo).toEqual({ title: TITRE, description: DESCRIPTION })
		expect(appels).toHaveLength(1)
		expect(appels[0].url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent')
		expect(appels[0].headers.get('x-goog-api-key')).toBe('cle-de-test')
		expect(appels[0].body.contents?.[0]?.parts?.[0]?.text).toContain('Article de blog - Maquillage de mariée')
	})

	test('raccourcit un titre et une description trop longs pour les champs de Payload', async () => {
		texte = `TITLE: ${'a'.repeat(80)}\nDESCRIPTION: ${'b'.repeat(200)}`
		const seo = await generateSeoContent({ pageType: 'homepage' })
		expect(seo).toEqual({ title: `${'a'.repeat(57)}...`, description: `${'b'.repeat(152)}...` })
	})

	test('sans clé : aucun appel, null', async () => {
		delete process.env.GEMINI_API_KEY
		expect(await generateSeoContent({ pageType: 'homepage' })).toBeNull()
		expect(appels).toHaveLength(0)
	})
})
