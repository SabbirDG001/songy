import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

/** Writes sw.js with the list of built files, so the whole app is saved on first launch. */
function offline(): Plugin {
  let out = ''
  return {
    name: 'offline', apply: 'build',
    configResolved(c) { out = join(c.root, c.build.outDir) },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => relative(out, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort()
      const h = createHash('sha256')
      for (const f of files) h.update(f).update(readFileSync(join(out, f)))
      writeFileSync(join(out, 'sw.js'), readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('[/* __FILES__ */]', JSON.stringify(files)))
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [offline()],
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev') },
  test: { include: ['tests/**/*.test.ts'] },
} as import('vite').UserConfig)
