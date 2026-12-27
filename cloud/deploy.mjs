// Copies the built game beside the worker and publishes both: node cloud/deploy.mjs
import { copyFileSync, mkdirSync } from 'node:fs'
import { execSync } from 'node:child_process'
const here = new URL('.', import.meta.url)
mkdirSync(new URL('public', here), { recursive: true })
copyFileSync(new URL('../index.html', here), new URL('public/index.html', here))
execSync('npx --yes wrangler@4 deploy', { cwd: here, stdio: 'inherit' })
