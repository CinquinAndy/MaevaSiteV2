export interface ContactFormData {
	name: string
	email: string
	phone: string
	address?: string
	city?: string
	postalCode?: string
	message: string
	/** Prestation souhaitée et « Comment m'avez-vous connue ? » (facultatifs, voir contact-options.ts). */
	prestation?: string
	source?: string
	gardenSize?: string
	/**
	 * Identifiant de l'envoi (UUID créé par le navigateur), repris tel quel quand le formulaire est renvoyé
	 * après une mise à jour du site : sert de clé d'idempotence chez Resend pour ne jamais envoyer deux fois.
	 */
	submissionId?: string
	/** Jeton Cloudflare Turnstile produit par le widget de la page. */
	turnstileToken?: string
	/** Champ piège caché (voir HONEYPOT_FIELD) : vide pour un visiteur. */
	website?: string
}

const SUBMISSION_ID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Renvoie l'identifiant d'envoi s'il a la forme d'un UUID, sinon undefined (valeur ignorée). */
export function normalizeSubmissionId(value: unknown): string | undefined {
	return typeof value === 'string' && SUBMISSION_ID_REGEX.test(value) ? value.toLowerCase() : undefined
}

export type ContactValidationError = {
	message: string
	error: 'VALIDATION_ERROR' | 'INVALID_EMAIL' | 'TOO_LONG'
}

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Longueurs maximales acceptées, en caractères. Volontairement larges : aucun vrai message ne les atteint.
 * Sans elles, l'action serveur (appelable sans passer par la page) acceptait des champs de plusieurs mégaoctets,
 * envoyés tels quels par e-mail.
 */
export const CONTACT_MAX_LENGTHS = {
	name: 200,
	email: 254,
	phone: 50,
	message: 10_000,
	address: 300,
	city: 150,
	postalCode: 20,
} as const

type LimitedField = keyof typeof CONTACT_MAX_LENGTHS

const TEXT_FIELDS = Object.keys(CONTACT_MAX_LENGTHS) as LimitedField[]

/** Renvoie l'erreur à afficher, ou null si le formulaire est valide. */
export function validateContactForm(formData: Partial<ContactFormData>): ContactValidationError | null {
	// L'action reçoit ce que le client envoie, pas forcément ce que le type promet : chaque champ de texte
	// doit être une chaîne (ou absent), sinon `.trim()` plus bas lèverait une erreur.
	const fields: Partial<Record<LimitedField, unknown>> = formData ?? {}
	if (TEXT_FIELDS.some(field => fields[field] != null && typeof fields[field] !== 'string')) {
		return {
			message: 'Le formulaire contient une valeur invalide. Rechargez la page puis réessayez.',
			error: 'VALIDATION_ERROR',
		}
	}

	const name = formData.name?.trim()
	const email = formData.email?.trim()
	const phone = formData.phone?.trim()
	const message = formData.message?.trim()

	if (!name || !email || !phone || !message) {
		return { message: 'Veuillez remplir tous les champs obligatoires.', error: 'VALIDATION_ERROR' }
	}

	if (message.length > CONTACT_MAX_LENGTHS.message) {
		return {
			message: `Votre message est trop long (${CONTACT_MAX_LENGTHS.message.toLocaleString('fr-FR')} caractères au maximum). Merci de le raccourcir.`,
			error: 'TOO_LONG',
		}
	}

	if (TEXT_FIELDS.some(field => (formData[field]?.length ?? 0) > CONTACT_MAX_LENGTHS[field])) {
		return { message: 'Un des champs est trop long. Merci de le raccourcir.', error: 'TOO_LONG' }
	}

	if (!emailRegex.test(email)) {
		return { message: 'Veuillez entrer une adresse email valide.', error: 'INVALID_EMAIL' }
	}

	return null
}
