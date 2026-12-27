import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { build } from 'esbuild'

const read = (path) => readFileSync(path, 'utf8')
const sounds = Object.fromEntries(
  readdirSync('audio').map((file) => [
    file.split('.')[0],
    readFileSync('audio/' + file).toString('base64'),
  ]),
)
const result = await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  minify: true,
  write: false,
  target: 'es2022',
  define: { SAMPLES: JSON.stringify(sounds) },
})
const fonts = [
  ['DoHyeon', 400, 'DoHyeon'],
  ['GothicA1', 500, 'GothicA1-Medium'],
  ['GothicA1', 700, 'GothicA1-Bold'],
]
  .map(
    ([family, weight, file]) =>
      `@font-face{font-family:${family};font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync('fonts/' + file + '.woff2').toString('base64')})}`,
  )
  .join('\n')
writeFileSync(
  'index.html',
  read('src/page.html')
    .replace('/*fonts*/', () => fonts)
    .replace('/*style*/', () => read('src/style.css') + '\n' + read('src/hub.css'))
    .replace('/*game*/', () => result.outputFiles[0].text.replaceAll('</script', '<\\/script'))
    .replace('/*license*/', () => read('node_modules/three/LICENSE')),
)
