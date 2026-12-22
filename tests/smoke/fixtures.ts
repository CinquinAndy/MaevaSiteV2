/** Contenus créés par seed.ts et recherchés dans les pages servies par check.ts et par tests/e2e. */
export const SMOKE = {
	imageName: 'fumee-image.jpg',
	imageAlt: 'Image du test de fumée',
	/** Autres images de la galerie, avec leurs proportions. */
	galeryImages: [
		{ name: 'fumee-portrait.jpg', alt: 'Portrait du test de fumée', width: 800, height: 1200 },
		{ name: 'fumee-carre.jpg', alt: 'Carré du test de fumée', width: 900, height: 900 },
	],
	blog: { slug: 'fumee-article', title: 'Article du test de fumée', body: 'Corps de l’article du test de fumée.' },
	draft: { slug: 'fumee-brouillon', title: 'Brouillon du test de fumée' },
	galery: { slug: 'fumee-galerie', title: 'Galerie du test de fumée' },
	service: { slug: 'fumee-prestation', title: 'Prestation du test de fumée', body: 'Détail de la prestation du test.' },
	testimonial: { name: 'Cliente Fumée', body: 'Avis du test de fumée, très contente du maquillage.' },
	/** Compte de l'admin de test : il n'existe que dans la base jetable. */
	admin: { email: 'fumee@example.com', password: 'mot-de-passe-du-test-de-fumee' },
} as const
