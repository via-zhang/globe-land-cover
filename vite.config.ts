import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * GitHub Pages cannot send headers, so the policy ships as a meta tag. Build
 * only: the dev server relies on inline scripts. A new outside service has to
 * be added here or the browser will block it.
 */
const POLICY = {
  'default-src': "'none'",
  'script-src': "'self'",
  'style-src': "'self'",
  'font-src': "'self' data:",
  'img-src':
    "'self' data: blob: https://data.globe.gov https://planetarycomputer.microsoft.com https://tiles.openfreemap.org",
  'connect-src':
    "'self' https://tiles.openfreemap.org https://planetarycomputer.microsoft.com",
  // MapLibre starts its tile worker from a blob.
  'worker-src': 'blob:',
  'child-src': 'blob:',
  'base-uri': "'none'",
  'form-action': "'none'",
}

const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: Object.entries(POLICY)
          .map(([directive, value]) => `${directive} ${value}`)
          .join('; '),
      },
      injectTo: 'head-prepend',
    },
  ],
}

export default defineConfig({
  // GitHub Pages serves a project site from /<repo>/, so the bundle and the
  // data files need that prefix. Set BASE_PATH in CI; local dev stays at /.
  base: process.env.BASE_PATH || '/',
  plugins: [react(), tailwindcss(), contentSecurityPolicy],
  // MapLibre is about 1 MB on its own; it loads after the page shell.
  build: { chunkSizeWarningLimit: 1100 },
})
