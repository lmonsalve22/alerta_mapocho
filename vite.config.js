import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resumir } from './src/calculos.js'

const leer = (n) => JSON.parse(readFileSync(new URL(`./public/data/${n}.json`, import.meta.url), 'utf8'))

// `virtual:resumen` lleva lo justo para la portada; `virtual:detalle`, todas las cifras, sólo si alguien las abre.
const datos = {
  name: 'datos',
  resolveId: (id) => (id.startsWith('virtual:') ? '\0' + id : null),
  load(id) {
    if (id === '\0virtual:resumen') return `export default ${JSON.stringify(resumir(leer('metadata'), leer('series'), leer('fotos'), leer('landsat')))}`
    if (id === '\0virtual:detalle') return `export const serie = ${JSON.stringify(leer('series'))};\nexport const meta = ${JSON.stringify(leer('metadata'))}`
    return null
  },
}

export default defineConfig({
  base: '/alerta_mapocho/', // nombre del repositorio
  plugins: [react(), datos],
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1200 },
})