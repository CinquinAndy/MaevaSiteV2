import type { CollectionConfig } from 'payload'

export const Users: CollectionConfig = {
	slug: 'users',
	admin: {
		useAsTitle: 'email',
	},
	auth: {
		cookies: {
			// Cookie de session envoyé seulement en HTTPS en production (le site y est toujours servi en HTTPS).
			// En local (http://localhost), il reste utilisable.
			secure: process.env.NODE_ENV === 'production',
			sameSite: 'Lax',
		},
	},
	fields: [
		// Email added by default
		// Add more fields as needed
	],
}
