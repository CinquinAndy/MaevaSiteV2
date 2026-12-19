import { describe, expect, test } from 'bun:test'
import { CONTACT_MAX_LENGTHS, type ContactFormData, validateContactForm } from '@/lib/contact-validation'

const valide = {
	name: 'Jeanne Test',
	email: 'jeanne@example.com',
	phone: '0600000000',
	message: 'Bonjour, je voudrais un devis.',
}

describe('validateContactForm', () => {
	test('accepte un formulaire complet', () => {
		expect(validateContactForm(valide)).toBeNull()
	})

	test.each(['name', 'email', 'phone', 'message'] as const)('refuse un champ obligatoire vide : %s', champ => {
		expect(validateContactForm({ ...valide, [champ]: '' })?.error).toBe('VALIDATION_ERROR')
	})

	test('refuse un champ fait seulement d’espaces', () => {
		expect(validateContactForm({ ...valide, name: '   ' })?.error).toBe('VALIDATION_ERROR')
	})

	test.each(['jeanne', 'jeanne@', 'jeanne@example', 'jean ne@example.com'])('refuse l’email %s', email => {
		expect(validateContactForm({ ...valide, email })).toEqual({
			message: 'Veuillez entrer une adresse email valide.',
			error: 'INVALID_EMAIL',
		})
	})

	test('les champs facultatifs peuvent manquer', () => {
		expect(validateContactForm({ ...valide, city: undefined, postalCode: undefined })).toBeNull()
	})

	test('accepte des champs à la longueur maximale', () => {
		expect(
			validateContactForm({
				...valide,
				name: 'a'.repeat(CONTACT_MAX_LENGTHS.name),
				message: 'a '.repeat(CONTACT_MAX_LENGTHS.message / 2),
			})
		).toBeNull()
	})

	test('refuse un message trop long, avec la limite dans le texte affiché', () => {
		const erreur = validateContactForm({ ...valide, message: 'a'.repeat(CONTACT_MAX_LENGTHS.message + 1) })
		expect(erreur?.error).toBe('TOO_LONG')
		expect(erreur?.message).toContain('10')
	})

	test.each(['name', 'email', 'phone', 'address', 'city', 'postalCode'] as const)(
		'refuse un champ trop long : %s',
		champ => {
			const valeur =
				champ === 'email'
					? `${'a'.repeat(CONTACT_MAX_LENGTHS.email)}@example.com`
					: 'a'.repeat(CONTACT_MAX_LENGTHS[champ] + 1)
			expect(validateContactForm({ ...valide, [champ]: valeur })?.error).toBe('TOO_LONG')
		}
	)

	test.each([
		['name', { toString: () => 'Jeanne' }],
		['message', ['Bonjour']],
		['phone', 600000000],
		['city', { trim: 'x' }],
	] as const)('refuse un champ qui n’est pas du texte : %s', (champ, valeur) => {
		const formulaire = { ...valide, [champ]: valeur } as unknown as Partial<ContactFormData>
		expect(validateContactForm(formulaire)?.error).toBe('VALIDATION_ERROR')
	})
})
