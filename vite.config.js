import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Las cifras se incluyen al compilar, para que estén en el HTML desde el inicio.
const datos = {
  name: 'datos',
  resolveId: (id) => (id === 'virtual:datos' ? '\0datos' : null),
  load(id) {
    if (id !== '\0datos') return null
    const leer = (n) => JSON.stringify(JSON.parse(readFileSync(new URL(`./public/data/${n}.json`, import.meta.url), 'utf8')))
    return `export const serie = ${leer('series')};\nexport const meta = ${leer('metadata')};`
  },
}

export default defineConfig({
  base: '/alerta_mapocho/', // nombre del repositorio
  plugins: [react(), datos],
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1200 },
})
