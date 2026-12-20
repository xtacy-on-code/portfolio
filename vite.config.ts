import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'
import { renderDialog, renderFooter, renderMain, renderRuler } from './src/content/render.ts'

/** Puts the generated content into index.html, so the page reads without JavaScript. */
function content(): Plugin {
  return {
    name: 'site-content',
    transformIndexHtml(html) {
      return html
        .replace('<!-- @ruler -->', renderRuler())
        .replace('<!-- @main -->', renderMain())
        .replace('<!-- @footer -->', renderFooter())
        .replace('<!-- @dialog -->', renderDialog())
    },
  }
}

export default defineConfig({
  // Relative asset paths: the build works from any folder or host, including previews.
  base: './',
  plugins: [tailwindcss(), content()],
  build: {
    target: 'es2022',
    // three.js is the one large chunk; it loads lazily after the text, so the warning is noise.
    chunkSizeWarningLimit: 700,
    assetsInlineLimit: 0,
  },
  worker: { format: 'es' },
})
