import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { fechaLarga } from './calculos.js'
import { VISTAS } from './contenido.js'

maplibregl.setWorkerUrl(urlWorker) // MapLibre 6 no encuentra su worker solo al compilar con Vite
const BASE = import.meta.env.BASE_URL
const VACIO = { version: 8, sources: {}, layers: [{ id: 'fondo', type: 'background', paint: { 'background-color': '#e8ece9' } }] }
const TEXTOS = {
  'CooperativeGesturesHandler.WindowsHelpText': 'Usa Ctrl y la rueda del mouse para acercar el mapa',
  'CooperativeGesturesHandler.MacHelpText': 'Usa ⌘ y la rueda del mouse para acercar el mapa',
  'CooperativeGesturesHandler.MobileHelpText': 'Usa dos dedos para mover el mapa',
  'NavigationControl.ZoomIn': 'Acercar',
  'NavigationControl.ZoomOut': 'Alejar',
  'AttributionControl.ToggleAttribution': 'Mostrar fuentes del mapa',
  'Popup.Close': 'Cerrar',
}

// Si el mapa base no responde, las imágenes y el río igual se muestran.
async function estiloBase() {
  try {
    const r = await fetch('https://tiles.openfreemap.org/styles/positron', { signal: AbortSignal.timeout(6000) })
    return r.ok ? await r.json() : VACIO
  } catch {
    return VACIO
  }
}

const esquinas = ([o, s, e, n]) => [[o, n], [e, n], [e, s], [o, s]]

// Punto sobre el propio río, a cierta parte del recorrido de oeste a este.
function centro(rios, tramo) {
  const p = rios.features.filter((f) => f.properties.tramo === tramo).flatMap((f) => f.geometry.coordinates).sort((a, b) => a[0] - b[0])
  return p[Math.floor((p.length - 1) * VISTAS[tramo])]
}

function ponerImagen(mapa, ficha, tramo, cajas) {
  if (mapa.getLayer('imagen')) mapa.removeLayer('imagen')
  if (mapa.getSource('imagen')) mapa.removeSource('imagen')
  if (!ficha?.imagenes[tramo]) return
  mapa.addSource('imagen', { type: 'image', url: `${BASE}data/${ficha.imagenes[tramo]}`, coordinates: esquinas(cajas[tramo]) })
  mapa.addLayer({ id: 'imagen', type: 'raster', source: 'imagen', paint: { 'raster-fade-duration': 0 } }, mapa.getLayer('rio') ? 'rio' : undefined)
}

function globo(ficha, tramo) {
  const d = document.createElement('div')
  const linea = (etiqueta, texto, clase) => {
    const p = document.createElement('p')
    if (clase) p.className = clase
    p.textContent = texto
    d.append(p)
  }
  if (!ficha?.imagenes[tramo]) {
    linea('b', 'No hay imagen de este tramo en la fecha elegida.')
    return d
  }
  linea('b', fechaLarga(ficha.fecha), 'globo-fecha')
  for (const e of ficha.escenas) {
    linea('p', e.id, 'globo-id')
    const a = document.createElement('a')
    Object.assign(a, { href: e.url, target: '_blank', rel: 'noopener', textContent: 'Ver el origen de la imagen' })
    d.append(a)
  }
  return d
}

export default function Mapa({ izquierda, derecha, tramo, cajas }) {
  const caja = useRef(null)
  const refs = [useRef(null), useRef(null)]
  const mapas = useRef([])
  const rios = useRef(null)
  const actual = useRef({})
  const [corte, setCorte] = useState(50)
  const [estado, setEstado] = useState('cargando')
  actual.current = { izquierda, derecha, tramo, corte }

  useEffect(() => {
    let vivo = true
    const creados = []
    ;(async () => {
      const [estilo, geo] = await Promise.all([estiloBase(), fetch(`${BASE}data/rios.geojson`).then((r) => r.json())])
      if (!vivo) return
      rios.current = geo
      const comun = { style: estilo, center: centro(geo, actual.current.tramo), zoom: 14, minZoom: 9, maxZoom: 17, dragRotate: false, pitchWithRotate: false, touchPitch: false, locale: TEXTOS }
      const abajo = new maplibregl.Map({ ...comun, container: refs[1].current, cooperativeGestures: true, attributionControl: false })
      const arriba = new maplibregl.Map({ ...comun, container: refs[0].current, interactive: false, attributionControl: false })
      creados.push(arriba, abajo)
      mapas.current = creados
      abajo.touchZoomRotate.disableRotation()
      abajo.keyboard.disableRotation()
      abajo.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
      abajo.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Copernicus Sentinel' }), 'bottom-right')
      abajo.on('move', () => arriba.jumpTo({ center: abajo.getCenter(), zoom: abajo.getZoom() }))
      abajo.on('click', (e) => {
        const a = actual.current
        const ficha = (e.point.x / caja.current.clientWidth) * 100 < a.corte ? a.izquierda : a.derecha
        new maplibregl.Popup({ maxWidth: '260px' }).setLngLat(e.lngLat).setDOMContent(globo(ficha, a.tramo)).addTo(abajo)
      })
      await Promise.all(creados.map((m) => new Promise((ok) => m.once('load', ok))))
      if (!vivo) return
      creados.forEach((m, i) => {
        m.addSource('rios', { type: 'geojson', data: geo })
        // Dos líneas a los costados, para no tapar el agua.
        m.addLayer({ id: 'rio', type: 'line', source: 'rios', paint: { 'line-color': '#ffffff', 'line-opacity': 0.85, 'line-width': 1.5, 'line-gap-width': ['interpolate', ['exponential', 2], ['zoom'], 10, 3, 14, 22, 17, 176] } })
        ponerImagen(m, i ? actual.current.derecha : actual.current.izquierda, actual.current.tramo, cajas)
      })
      setEstado('listo')
    })().catch(() => vivo && setEstado('error'))
    return () => {
      vivo = false
      mapas.current = []
      creados.forEach((m) => m.remove())
    }
  }, [])

  const listo = estado === 'listo'
  useEffect(() => { if (listo) ponerImagen(mapas.current[0], izquierda, tramo, cajas) }, [listo, izquierda, tramo])
  useEffect(() => { if (listo) ponerImagen(mapas.current[1], derecha, tramo, cajas) }, [listo, derecha, tramo])
  useEffect(() => { if (listo) mapas.current[1].jumpTo({ center: centro(rios.current, tramo), zoom: 14 }) }, [listo, tramo])

  const mover = (e) => {
    const r = caja.current.getBoundingClientRect()
    setCorte(Math.round(Math.min(97, Math.max(3, ((e.clientX - r.left) / r.width) * 100))))
  }

  return (
    <div className="mapa" ref={caja} aria-busy={estado === 'cargando'}>
      <div className="mapa-capa" ref={refs[1]} />
      <div className="mapa-capa mapa-arriba" ref={refs[0]} style={{ clipPath: `inset(0 ${100 - corte}% 0 0)` }} aria-hidden="true" />
      {estado === 'cargando' && <p className="mapa-aviso" role="status">Cargando el mapa…</p>}
      {estado === 'error' && <p className="mapa-aviso" role="alert">No se pudo cargar el mapa. Revisa tu conexión y recarga la página.</p>}
      <span className="etiqueta etiqueta-izq">Antes</span>
      <span className="etiqueta etiqueta-der">Después</span>
      <div className="cortina" style={{ left: `${corte}%` }}>
        <span className="cortina-mango"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && mover(e)}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      </div>
      <input className="cortina-control" type="range" min="3" max="97" value={corte} onChange={(e) => setCorte(+e.target.value)}
        aria-label="Mover la cortina entre la imagen de antes y la de después" aria-valuetext={`${corte} % muestra el antes`} />
    </div>
  )
}
