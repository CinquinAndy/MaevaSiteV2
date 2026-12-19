import { describe, expect, test } from 'bun:test'
import type { AccessArgs, CollectionConfig, Field } from 'payload'
import { Blog } from '@/collections/Blog'
import { Galery } from '@/collections/Galery'
import { Media } from '@/collections/Media'
import { Services } from '@/collections/Services'
import { Testimonials } from '@/collections/Testimonials'
import { Users } from '@/collections/Users'
import { publishedOrLoggedIn } from '@/lib/payload/access'

const collections: CollectionConfig[] = [Users, Media, Blog, Galery, Services, Testimonials]

const visiteur = { req: { user: null } } as unknown as AccessArgs
const admin = { req: { user: { id: 1, email: 'admin@example.com' } } } as unknown as AccessArgs

/** true si la collection a un champ `status` (brouillon / publié), à n'importe quelle profondeur. */
function hasStatusField(fields: Field[]): boolean {
	return fields.some(field => {
		if ('name' in field && field.name === 'status') return true
		return 'fields' in field && Array.isArray(field.fields) ? hasStatusField(field.fields) : false
	})
}

describe('lecture publique des collections (API REST et GraphQL)', () => {
	test('sans compte : seulement les documents publiés', () => {
		expect(publishedOrLoggedIn(visiteur)).toEqual({ status: { equals: 'published' } })
	})

	test('compte connecté : tout, brouillons compris', () => {
		expect(publishedOrLoggedIn(admin)).toBe(true)
	})

	test('toute collection qui a un champ « status » applique cette règle', () => {
		const avecStatut = collections.filter(collection => hasStatusField(collection.fields))
		expect(avecStatut.map(collection => collection.slug).sort()).toEqual(['blog', 'galery', 'services', 'testimonials'])
		for (const collection of avecStatut) {
			expect(collection.access?.read).toBe(publishedOrLoggedIn)
		}
	})

	test('les comptes ne sont pas lisibles sans connexion', async () => {
		// Aucune règle écrite : Payload applique sa règle par défaut (compte connecté exigé). Selon l'ordre des
		// tests, la configuration peut déjà avoir été complétée par Payload : la règle présente doit alors refuser.
		const read = Users.access?.read
		if (read) expect(await read(visiteur)).toBe(false)
	})
})

describe('médiathèque : types de fichiers acceptés', () => {
	const upload = Media.upload
	const mimeTypes = typeof upload === 'object' ? (upload.mimeTypes ?? []) : []

	test('des images seulement, pas de SVG ni de HTML (servis depuis le domaine du site)', () => {
		expect(mimeTypes.length).toBeGreaterThan(0)
		for (const type of mimeTypes) {
			expect(type).toMatch(/^image\/(jpeg|png|webp|avif|gif)$/)
		}
	})
})

describe('cookie de session de l’admin', () => {
	test('marqué « Secure » en production, « SameSite=Lax »', () => {
		const auth = Users.auth
		expect(typeof auth).toBe('object')
		if (typeof auth !== 'object') return
		expect(auth.cookies?.sameSite).toBe('Lax')
		// Même condition que src/collections/Users.ts : le résultat ne dépend pas du NODE_ENV du lancement des tests.
		expect(auth.cookies?.secure).toBe(process.env.NODE_ENV === 'production')
	})
})
