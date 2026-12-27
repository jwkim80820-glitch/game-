import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const { version } = JSON.parse(readFileSync('package.json'))
const path = 'Breakline-Setup.exe'
const file = readFileSync('release/' + path)
const sha512 = createHash('sha512').update(file).digest('base64')
writeFileSync(
  'release/latest.yml',
  JSON.stringify(
    {
      version,
      path,
      sha512,
      files: [{ url: path, sha512, size: file.length }],
      releaseDate: new Date().toISOString(),
    },
    null,
    2,
  ),
)
