import { describe, expect, test } from 'bun:test'
import nextConfig from '../next.config.mjs'

type RemotePattern = { protocol?: string; hostname: string }

const patterns = (nextConfig.images?.remotePatterns ?? []) as RemotePattern[]

describe('optimiseur d’images : hôtes autorisés (images.remotePatterns)', () => {
	test('seulement le site, le domaine de l’hébergeur et localhost hors production', () => {
		// Même condition que next.config.mjs : la liste attendue ne dépend pas du NODE_ENV du lancement des tests.
		const attendus = ['*.andy-cinquin.fr', '*.cinquin-maeva.com', 'cinquin-maeva.com']
		if (process.env.NODE_ENV !== 'production') attendus.push('localhost')

		expect(patterns.map(pattern => pattern.hostname).sort()).toEqual(attendus.sort())
	})

	test('aucun hôte tiers où n’importe qui peut déposer une image', () => {
		for (const { hostname } of patterns) {
			expect(hostname).not.toMatch(/unsplash|cdnjs|cloudflare|googleusercontent|gravatar/)
			// Jamais de joker sur tout un domaine de premier niveau ni sur tous les hôtes.
			expect(hostname).not.toMatch(/^\*{1,2}$|^\*{1,2}\.[a-z]+$/)
		}
	})

	test('https partout, sauf localhost en développement', () => {
		for (const { protocol, hostname } of patterns) {
			expect(protocol).toBe(hostname === 'localhost' ? 'http' : 'https')
		}
	})
})
