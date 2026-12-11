import { defineConfig, type Plugin } from 'vite'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

/**
 * Emit the list of built assets so the service worker can precache the whole
 * app shell (hashed JS/CSS/worker included) at install time.
 */
function precacheManifest(): Plugin {
  return {
    name: 'gomoku-precache-manifest',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = new Set<string>(['./index.html'])
      for (const file of Object.keys(bundle)) {
        if (file.endsWith('precache-manifest.json')) continue
        files.add(`./${file}`)
      }
      this.emitFile({
        type: 'asset',
        fileName: 'precache-manifest.json',
        source: JSON.stringify([...files]),
      })
    },
  }
}

/**
 * Stamp the built service worker with a hash of the precache manifest. A new
 * deploy therefore installs a new SW with a new cache name, and the activate
 * handler removes the previous `gomoku-*` caches instead of letting them grow.
 */
function swBuildId(): Plugin {
  let root = process.cwd()
  let outDir = 'dist'

  return {
    name: 'gomoku-sw-build-id',
    apply: 'build',
    configResolved(config) {
      root = config.root
      outDir = config.build.outDir
    },
    closeBundle() {
      const dir = isAbsolute(outDir) ? outDir : join(root, outDir)
      const swPath = join(dir, 'sw.js')
      const manifestPath = join(dir, 'precache-manifest.json')
      if (!existsSync(swPath)) return

      const source = existsSync(manifestPath)
        ? readFileSync(manifestPath)
        : Buffer.from(String(Date.now()))
      const id = createHash('sha256').update(source).digest('hex').slice(0, 10)
      const sw = readFileSync(swPath, 'utf8')
      if (!sw.includes('__BUILD_ID__')) return
      writeFileSync(swPath, sw.replace('__BUILD_ID__', id))
    },
  }
}

// `base: './'` keeps every asset URL relative, so the same build works on a
// GitHub Pages project site (https://<user>.github.io/<repo>/) and on a
// custom domain without extra configuration.
export default defineConfig({
  base: './',
  plugins: [vue(), tailwindcss(), precacheManifest(), swBuildId()],
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 800,
  },
})
