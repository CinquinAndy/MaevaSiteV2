/** Contenus créés par seed.ts et recherchés par check.ts dans les pages servies. */
export const SMOKE = {
	imageName: 'fumee-image.jpg',
	imageAlt: 'Image du test de fumée',
	blog: { slug: 'fumee-article', title: 'Article du test de fumée', body: 'Corps de l’article du test de fumée.' },
	draft: { slug: 'fumee-brouillon', title: 'Brouillon du test de fumée' },
	galery: { slug: 'fumee-galerie', title: 'Galerie du test de fumée' },
	service: { slug: 'fumee-prestation', title: 'Prestation du test de fumée', body: 'Détail de la prestation du test.' },
	testimonial: { name: 'Cliente Fumée', body: 'Avis du test de fumée, très contente du maquillage.' },
} as const
