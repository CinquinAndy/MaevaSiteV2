/**
 * Parcours dans un vrai navigateur, sur le site construit et démarré : l'image Docker de production, avec les
 * contenus de tests/smoke/seed.ts (voir le job « smoke » de .github/workflows/tests.yml).
 *
 * Lancement : `bunx playwright test --config tests/e2e/playwright.config.ts`
 * - SMOKE_URL : adresse du site, http://127.0.0.1:3000 par défaut. Garder l'hôte de NEXT_PUBLIC_SERVER_URL.
 * - RESEND_BASE_URL : adresse locale donnée au conteneur, où contact.e2e.ts lance un faux Resend.
 */
import { defineConfig, devices } from '@playwright/test'

export const baseURL = (process.env.SMOKE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '')

if (!['127.0.0.1', 'localhost'].includes(new URL(baseURL).hostname)) {
	throw new Error(`Ces parcours écrivent dans l'admin : SMOKE_URL doit désigner un site local (reçu : ${baseURL}).`)
}

export default defineConfig({
	testDir: '.',
	// Pas de nom en « .test.ts » : `bun test tests` les lancerait.
	testMatch: '*.e2e.ts',
	outputDir: '../../test-results',
	workers: 1,
	fullyParallel: false,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	timeout: 60_000,
	expect: { timeout: 15_000 },
	reporter: process.env.CI ? [['list'], ['github']] : 'list',
	use: { baseURL, locale: 'fr-FR', trace: 'off', screenshot: 'off' },
	projects: [
		{ name: 'bureau', testIgnore: 'admin.e2e.ts', use: devices['Desktop Chrome'] },
		{ name: 'mobile', testIgnore: 'admin.e2e.ts', use: devices['Pixel 7'] },
		// En dernier : il modifie l'article que les autres parcours lisent.
		{ name: 'admin', testMatch: 'admin.e2e.ts', use: devices['Desktop Chrome'] },
	],
})
