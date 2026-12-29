// Deja el contenido completo en el HTML: se lee sin JavaScript y lo entienden los buscadores.
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { DESCRIPCION, SITIO, TITULO, html, resumen } from '../dist-ssr/entrada-servidor.js'

const ultima = resumen.fechas.at(-1).fecha
const hoy = new Date().toISOString().slice(0, 10)
const alt = 'El río Mapocho en Santiago visto desde el satélite en dos fechas, con su color exagerado'
// Las dos fotos de la portada, para que también se encuentren al buscar imágenes.
const portada = [...new Set(html().match(/data[/]foto[/][^"]+[.]webp/g))].map((ruta) => SITIO + ruta)
if (portada.length !== 2) throw new Error('No encontré las dos fotos de la portada')
const ld = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', name: 'Mapocho a la vista', url: SITIO, inLanguage: 'es-CL', description: DESCRIPCION },
    {
      '@type': 'WebPage', name: TITULO, url: SITIO, inLanguage: 'es-CL', description: DESCRIPCION, dateModified: hoy,
      about: { '@type': 'RiverBodyOfWater', name: 'Río Mapocho' },
      primaryImageOfPage: { '@type': 'ImageObject', url: `${SITIO}compartir.jpg`, width: 1200, height: 630, caption: alt },
    },
    {
      '@type': 'Dataset', name: 'Color del río Mapocho medido con Sentinel-2', url: SITIO, inLanguage: 'es-CL', isAccessibleForFree: true, dateModified: ultima,
      description: 'Relación entre luz verde y luz roja del agua del río Mapocho, por tramo y fecha, desde octubre de 2026 y en los mismos meses de años anteriores.',
      creator: { '@type': 'Person', name: 'Luis Monsalve' }, spatialCoverage: 'Río Mapocho, Región Metropolitana, Chile',
      temporalCoverage: `${resumen.fechas[0].fecha}/${ultima}`,
      distribution: [{ '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITIO}data/series.json` }],
    },
  ],
}
const letra = readdirSync('dist/assets').find((n) => n.startsWith('figtree-latin-wght-normal'))
if (!letra) throw new Error('Falta la tipografía')
const cabeza = `<link rel="preload" as="font" type="font/woff2" href="/alerta_mapocho/assets/${letra}" crossorigin />
    <meta name="description" content="${DESCRIPCION}" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <link rel="canonical" href="${SITIO}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Mapocho a la vista" />
    <meta property="og:locale" content="es_CL" />
    <meta property="og:url" content="${SITIO}" />
    <meta property="og:title" content="${TITULO}" />
    <meta property="og:description" content="${DESCRIPCION}" />
    <meta property="og:image" content="${SITIO}compartir.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${alt}" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${JSON.stringify(ld).replaceAll('<', '\\u003c')}</script>`

let pagina = readFileSync('dist/index.html', 'utf8')
for (const [marca, valor] of [['<title>Río Mapocho</title>', `<title>${TITULO}</title>`], ['<!--cabeza-->', cabeza], ['<div id="raiz"></div>', `<div id="raiz">${html()}</div>`]]) {
  if (!pagina.includes(marca)) throw new Error(`Falta en index.html: ${marca}`)
  pagina = pagina.replace(marca, () => valor)
}
writeFileSync('dist/index.html', pagina)
writeFileSync('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"><url><loc>${SITIO}</loc><lastmod>${hoy}</lastmod>${[`${SITIO}compartir.jpg`, ...portada].map((u) => `<image:image><image:loc>${u}</image:loc></image:image>`).join('')}</url></urlset>\n`)
rmSync('dist-ssr', { recursive: true })
console.log('HTML listo:', (pagina.length / 1024).toFixed(0), 'KB')
