import type { Access } from 'payload'

/**
 * Règle de lecture des collections qui ont un champ `status` (brouillon / publié).
 *
 * - Compte connecté (l'admin) : tout est lisible, brouillons compris.
 * - Sans compte (API REST et GraphQL publiques) : seulement les documents publiés. Un brouillon enregistré dans
 *   l'admin ne doit pas pouvoir se lire sur /api/blog avant sa publication.
 *
 * Les pages du site ne passent pas par cette règle : elles lisent la base côté serveur et filtrent déjà sur
 * `status = published`.
 */
export const publishedOrLoggedIn: Access = ({ req }) => (req.user ? true : { status: { equals: 'published' } })
