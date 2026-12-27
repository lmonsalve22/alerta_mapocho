import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { fechaLarga } from './calculos.js'

maplibregl.setWorkerUrl(urlWorker) // MapLibre 6 no encuentra su worker solo al compilar con Vite
const BASE = import.meta.env.BASE_URL
// Se bajan junto con este archivo, antes de que alguien toque el mapa.
if (typeof window !== 'undefined') for (const a of [urlWorker, `data/rios.geojson`]) fetch(a).catch(() => {})
const TEXTOS = {
  'CooperativeGesturesHandler.MobileHelpText': 'Usa dos dedos para mover el mapa',
  'AttributionControl.ToggleAttribution': 'Mostrar fuentes del mapa',
  'Popup.Close': 'Cerrar',
}
// De lejos, el río es una línea azul; de cerca, dos bordes blancos que dejan ver el agua.
const RIO = { id: 'rio', type: 'line', source: 'rios', maxzoom: 11.5, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1f6fd0', 'line-width': 5 } }
const LINEA = { 'line-color': '#ffffff', 'line-opacity': 0.85, 'line-width': 1.5, 'line-gap-width': ['interpolate', ['exponential', 2], ['zoom'], 10, 3, 14, 22, 17, 176] }
const esquinas = ([o, s, e, n]) => [[o, n], [e, n], [e, s], [o, s]]
const encuadre = ([o, s, e, n]) => [[o, s], [e, n]]

// Zoom con que el mapa calza con la foto, que cubre la caja a 3 metros por punto.
function zoomDeFoto(caja, lat) {
  const metros = 3 / Math.max(caja.clientWidth / 1200, caja.clientHeight / 600)
  return Math.log2((78271.517 * Math.cos((lat * Math.PI) / 180)) / metros)
}

// Las calles llegan después y por debajo de las fotos; los nombres de comunas, por encima. Si fallan, el mapa funciona igual.
async function sumarCalles(mapas) {
  const e = await (await fetch('https://tiles.openfreemap.org/styles/positron')).json()
  for (const m of mapas) {
    if (!m.getLayer('rio')) continue // ya se cerró
    if (e.sprite) m.setSprite(e.sprite)
    if (e.glyphs) m.setGlyphs(e.glyphs)
    const abajo = m.getStyle().layers.find((l) => l.type === 'raster')?.id ?? 'rio'
    for (const [k, v] of Object.entries(e.sources)) m.addSource(k, v)
    for (const l of e.layers) if (!l.id.includes('shield')) m.addLayer({ ...l, id: `calles-${l.id}` }, l['source-layer'] === 'place' ? undefined : abajo)
  }
}

function globo(ficha, tramo, escena) {
  const d = document.createElement('div')
  const linea = (texto, clase) => {
    const p = document.createElement('p')
    p.className = clase
    p.textContent = texto
    d.append(p)
  }
  linea(fechaLarga(ficha.fecha), 'globo-fecha')
  if (ficha.visto[tramo] < 0.5) linea('Ese día las nubes taparon el río.', '')
  for (const id of ficha.escenas) {
    linea(id, 'globo-id')
    const a = document.createElement('a')
    Object.assign(a, { href: escena(id), target: '_blank', rel: 'noopener', textContent: 'Ver el origen de la imagen' })
    d.append(a)
  }
  return d
}

// Parte con la foto de portada, que ya está descargada; el tramo entero y la vista general se suman después.
function ponerFoto(m, ficha, tramo, datos, conTramo, conGeneral) {
  const van = []
  const poner = (parte, url, coordinates) => {
    const id = `foto-${ficha.fecha}-${parte}`
    van.push(id)
    if (m.getSource(id)) return
    m.addSource(id, { type: 'image', url: `${BASE}data/${url}`, coordinates })
    m.addLayer({ id, type: 'raster', source: id, paint: { 'raster-fade-duration': 0 } }, 'rio')
  }
  if (conGeneral && ficha.mapa.length) poner('general', `img/${ficha.fecha}/general.webp`, esquinas(datos.cajas.general))
  if (ficha.visto[tramo] !== undefined) poner(`${tramo}-portada`, `foto/${ficha.fecha}/${tramo}.webp`, datos.esquinas[tramo])
  if (conTramo && ficha.mapa.includes(tramo)) poner(tramo, `img/${ficha.fecha}/${tramo}.webp`, esquinas(datos.cajas[tramo]))
  for (const l of m.getStyle().layers) if (l.type === 'raster') m.setLayoutProperty(l.id, 'visibility', van.includes(l.id) ? 'visible' : 'none')
}

export default function Mapa({ antes, despues, tramo, datos, escena, corte, primera, alListo }) {
  const refs = [useRef(null), useRef(null)]
  const mapas = useRef([])
  const actual = useRef({})
  const [estado, setEstado] = useState('cargando')
  const [todo, setTodo] = useState(primera === 'todo')
  actual.current = { antes, despues, tramo, corte }

  const irA = (t) => mapas.current[1]?.jumpTo({ center: datos.centros[t], zoom: zoomDeFoto(refs[1].current, datos.centros[t][1]) })
  const accion = (a) => {
    const m = mapas.current[1]
    if (!m) return
    if (a === 'todo') { setTodo(true); m.fitBounds(encuadre(datos.cajas.general), { padding: { top: 30, left: 24, right: 24, bottom: 90 } }) }
    else if (a === 'volver') irA(actual.current.tramo)
    else m[a === 'acercar' ? 'zoomIn' : 'zoomOut']()
  }

  useEffect(() => {
    let vivo = true
    const creados = []
    try {
      const centro = datos.centros[tramo]
      const comun = {
        locale: TEXTOS, center: centro, zoom: zoomDeFoto(refs[1].current, centro[1]), minZoom: 8, maxZoom: 17,
        dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: false,
        style: {
          version: 8,
          sources: { rios: { type: 'geojson', data: `${BASE}data/rios.geojson` } },
          layers: [{ id: 'fondo', type: 'background', paint: { 'background-color': '#dfe5e2' } }, RIO, { id: 'orillas', type: 'line', source: 'rios', minzoom: 11.5, paint: LINEA }],
        },
      }
      creados.push(new maplibregl.Map({ ...comun, container: refs[0].current, interactive: false }))
      creados.push(new maplibregl.Map({ ...comun, container: refs[1].current, cooperativeGestures: true }))
    } catch {
      setEstado('error')
      return undefined
    }
    const [arriba, abajo] = creados
    mapas.current = creados
    abajo.touchZoomRotate.disableRotation()
    abajo.keyboard.disableRotation()
    abajo.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Copernicus Sentinel' }), 'bottom-left')
    abajo.on('move', () => arriba.jumpTo({ center: abajo.getCenter(), zoom: abajo.getZoom() }))
    abajo.on('click', (e) => {
      const a = actual.current
      const ficha = (e.point.x / abajo.getContainer().clientWidth) * 100 < a.corte ? a.antes : a.despues
      new maplibregl.Popup({ maxWidth: '300px' }).setLngLat(e.lngLat).setDOMContent(globo(ficha, a.tramo, escena)).addTo(abajo)
    })
    Promise.all(creados.map((m) => new Promise((ok) => m.once('style.load', ok)))).then(() => {
      if (!vivo) return
      setEstado('fotos')
      return Promise.all(creados.map((m) => new Promise((ok) => m.once('idle', ok))))
    }).then(() => {
      if (!vivo) return
      setEstado('listo')
      alListo({
        accion,
        alFondo: () => abajo.getZoom() <= abajo.getMinZoom() + 0.01,
        // Los gestos cooperativos quedan puestos para que un dedo siempre pueda bajar por la página.
        // A la rueda del mouse no se le pide Ctrl: se le entrega al mapa como si ya estuviera apretado.
        rueda: ({ deltaX, deltaY, deltaMode, clientX, clientY, shiftKey }) => abajo.getCanvas().dispatchEvent(
          new WheelEvent('wheel', { deltaX, deltaY, deltaMode, clientX, clientY, shiftKey, ctrlKey: true, bubbles: true, cancelable: true })),
      })
      accion(primera)
      // Las fuentes parten plegadas en su botón, para no tapar el río; también están al pie de la página.
      const plegar = () => {
        const f = refs[1].current?.querySelector('.maplibregl-ctrl-attrib')
        f?.classList.remove('maplibregl-compact-show')
        f?.removeAttribute('open')
      }
      sumarCalles(creados).catch(() => {}).then(() => { plegar(); abajo.once('idle', plegar) })
      plegar()
    })
    return () => { vivo = false; mapas.current = []; creados.forEach((m) => m.remove()) }
  }, [])

  const con = estado === 'fotos' || estado === 'listo'
  useEffect(() => { if (con) ponerFoto(mapas.current[0], antes, tramo, datos, estado === 'listo', todo) }, [con, estado, antes, tramo, todo])
  useEffect(() => { if (con) ponerFoto(mapas.current[1], despues, tramo, datos, estado === 'listo', todo) }, [con, estado, despues, tramo, todo])
  const primerTramo = useRef(true)
  useEffect(() => { // al elegir otra parte del río, el mapa viaja hacia allá
    if (primerTramo.current) { primerTramo.current = false; return }
    irA(tramo)
  }, [tramo])

  return (
    <div className={`mapa${estado === 'listo' ? ' mapa-listo' : ''}`} aria-busy={!['listo', 'error'].includes(estado)}>
      <div className="mapa-capa" ref={refs[1]} />
      <div className="mapa-capa mapa-antes" ref={refs[0]} aria-hidden="true" />
      {estado === 'error' && <p className="mapa-aviso" role="alert">Este equipo no puede abrir el mapa. Las fotos funcionan igual.</p>}
      {estado === 'listo' && despues.visto[tramo] < 0.5 && <p className="mapa-aviso" role="status">El {fechaLarga(despues.fecha)} las nubes taparon esta parte del río.</p>}
    </div>
  )
}