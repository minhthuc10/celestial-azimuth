import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const STATIC_FILES = [
  'astro.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png',
]

function pwaOfflinePlugin(): Plugin {
  return {
    name: 'celestial-pwa-offline',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const clean = (req.url || '').split('?')[0].replace(/^\//, '')
        if (clean === 'sw.js' || STATIC_FILES.includes(clean)) {
          const fp = path.resolve(__dirname, clean)
          if (fs.existsSync(fp)) {
            const ext = path.extname(clean)
            const types: Record<string, string> = {
              '.js': 'application/javascript; charset=utf-8',
              '.webmanifest': 'application/manifest+json; charset=utf-8',
              '.svg': 'image/svg+xml',
              '.png': 'image/png',
            }
            if (types[ext]) res.setHeader('Content-Type', types[ext])
            res.end(fs.readFileSync(fp))
            return
          }
        }
        next()
      })
    },
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist')
      if (!fs.existsSync(distDir)) return
      for (const f of STATIC_FILES) {
        const src = path.resolve(__dirname, f)
        if (fs.existsSync(src)) fs.copyFileSync(src, path.join(distDir, f))
      }
      // Keep manifest and icon links pointing to root files so manifest start_url & icons resolve cleanly
      const idxPath = path.join(distDir, 'index.html')
      if (fs.existsSync(idxPath)) {
        const html = fs
          .readFileSync(idxPath, 'utf8')
          .replace(/href="\.\/assets\/manifest-[^"]+\.webmanifest"/, 'href="./manifest.webmanifest"')
          .replace(/href="\.\/assets\/icon-[^"]+\.svg"/, 'href="./icon.svg"')
          .replace(/href="\.\/assets\/icon-180-[^"]+\.png"/, 'href="./icon-180.png"')
        fs.writeFileSync(idxPath, html, 'utf8')
      }
      // Collect built assets so sw.js precaches the entire React bundle offline
      const assetsDir = path.join(distDir, 'assets')
      const extraAssets: string[] = []
      if (fs.existsSync(assetsDir)) {
        for (const f of fs.readdirSync(assetsDir)) {
          extraAssets.push(`./assets/${f}`)
        }
      }
      let sw = fs.readFileSync(path.resolve(__dirname, 'sw.js'), 'utf8')
      if (extraAssets.length) {
        const list = extraAssets.map((a) => `'${a}'`).join(', ')
        sw = sw.replace('/*__BUILD_ASSETS__*/', `, ${list}`)
      }
      fs.writeFileSync(path.join(distDir, 'sw.js'), sw, 'utf8')
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), pwaOfflinePlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
