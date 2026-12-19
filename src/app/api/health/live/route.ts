/**
 * Contrôle de santé léger : « le serveur Next répond ». C'est lui que le HEALTHCHECK du Dockerfile interroge,
 * et donc lui qui décide, au déploiement, si Coolify bascule sur le nouveau conteneur ou garde l'ancien.
 *
 * Volontairement sans base de données, sans stockage et sans secret : une coupure passagère de PostgreSQL ne
 * doit pas faire déclarer le conteneur malade (les pages déjà générées continuent d'être servies). Le contrôle
 * complet (Payload, base, configuration S3) reste sur /api/health.
 */
export const dynamic = 'force-dynamic'

export function GET() {
	return Response.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } })
}
