/**
 * Prépare la base vide du test de fumée (voir .github/workflows/tests.yml), AVANT le build :
 * 1. crée le schéma actuel par le « push » de Payload, comme `next dev` sur un poste de développement (les
 *    migrations de src/migrations ne suffisent pas à construire une base neuve, voir src/scripts/migrate.ts) ;
 * 2. y met de quoi afficher chaque type de page : des images (envoyées au stockage S3 de test), un article avec
 *    une image dans son texte, une galerie de plusieurs images, une prestation et un avis, tous publiés, plus un
 *    article en brouillon qui ne doit apparaître nulle part sur le site ;
 * 3. y crée le compte avec lequel tests/e2e se connecte à l'admin.
 *
 * Lancement : `bunx tsx tests/smoke/seed.ts`, avec DATABASE_URI, PAYLOAD_SECRET et les variables S3_*.
 * Refuse de tourner ailleurs que sur une base locale : il écrit dans DATABASE_URI.
 */
import config from '@payload-config'
import { getPayload } from 'payload'
import sharp from 'sharp'
import { SMOKE } from './fixtures'

const databaseHost = new URL(process.env.DATABASE_URI || 'postgres://absent').hostname
if (!['127.0.0.1', 'localhost'].includes(databaseHost)) {
	throw new Error(`Test de fumée : DATABASE_URI doit désigner une base locale (hôte reçu : ${databaseHost}).`)
}
if (process.env.NODE_ENV === 'production') {
	throw new Error('Test de fumée : à lancer sans NODE_ENV=production (le schéma est créé par le « push » de Payload).')
}

/** Texte riche d'un paragraphe, suivi si besoin d'une image de la médiathèque (comme l'éditeur les enregistre). */
const richText = (text: string, imageId?: number) => ({
	root: {
		type: 'root',
		format: '' as const,
		indent: 0,
		version: 1,
		direction: 'ltr' as const,
		children: [
			{
				type: 'paragraph',
				format: '' as const,
				indent: 0,
				version: 1,
				direction: 'ltr' as const,
				textFormat: 0,
				children: [{ type: 'text', text, format: 0, detail: 0, mode: 'normal', style: '', version: 1 }],
			},
			...(imageId
				? [
						{
							type: 'upload',
							format: '' as const,
							version: 3,
							id: 'fumee00000000000000image',
							fields: {},
							relationTo: 'media',
							value: imageId,
						},
					]
				: []),
		],
	},
})

const payload = await getPayload({ config })

async function createImage(name: string, alt: string, width: number, height: number) {
	const image = await sharp({ create: { width, height, channels: 3, background: { r: 190, g: 120, b: 140 } } })
		.jpeg()
		.toBuffer()
	return payload.create({
		collection: 'media',
		// Texte alternatif fourni : le hook de la collection n'appelle alors pas le service de description d'images.
		data: { alt },
		file: { data: image, mimetype: 'image/jpeg', name, size: image.length },
	})
}

const media = await createImage(SMOKE.imageName, SMOKE.imageAlt, 1200, 800)
const galeryImages = [media.id]
for (const { name, alt, width, height } of SMOKE.galeryImages) {
	galeryImages.push((await createImage(name, alt, width, height)).id)
}

await payload.create({ collection: 'users', data: SMOKE.admin })

const publishedDate = '2026-01-15T10:00:00.000Z'

await payload.create({
	collection: 'blog',
	data: {
		title: SMOKE.blog.title,
		slug: SMOKE.blog.slug,
		excerpt: 'Extrait de l’article du test de fumée.',
		content: richText(SMOKE.blog.body, media.id),
		category: 'conseils-maquillage',
		featuredImage: media.id,
		publishedDate,
		status: 'published',
	},
})

await payload.create({
	collection: 'blog',
	data: {
		title: SMOKE.draft.title,
		slug: SMOKE.draft.slug,
		content: richText('Brouillon : ne doit être visible nulle part.'),
		category: 'conseils-maquillage',
		publishedDate,
		status: 'draft',
	},
})

await payload.create({
	collection: 'galery',
	data: {
		title: SMOKE.galery.title,
		slug: SMOKE.galery.slug,
		description: 'Galerie du test de fumée.',
		category: 'mariage',
		coverImage: media.id,
		images: galeryImages,
		publishedDate,
		status: 'published',
	},
})

await payload.create({
	collection: 'services',
	data: {
		title: SMOKE.service.title,
		slug: SMOKE.service.slug,
		shortDescription: 'Prestation du test de fumée.',
		description: richText(SMOKE.service.body),
		category: 'maquillage',
		featuredImage: media.id,
		gridSize: 'normal',
		order: 1,
		status: 'published',
	},
})

await payload.create({
	collection: 'testimonials',
	data: {
		name: SMOKE.testimonial.name,
		content: SMOKE.testimonial.body,
		rating: 5,
		source: 'google',
		featured: true,
		publishedDate,
		status: 'published',
	},
})

payload.logger.info(
	`Test de fumée : base prête (${galeryImages.length} images, 2 articles dont 1 brouillon, 1 galerie, 1 prestation, 1 avis, 1 compte).`
)
await payload.destroy()
process.exit(0)
