import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { ESCALA, TONOS, fechaLarga } from './calculos.js'
import { pedirCinta } from './cinta.js'
import { LUGARES } from './contenido.js'

maplibregl.setWorkerUrl(urlWorker) // MapLibre 6 no encuentra su worker solo al compilar con Vite
const BASE = import.meta.env.BASE_URL
// Quedan listos junto con este archivo, antes de que alguien toque el mapa.
if (typeof window !== 'undefined') {
  maplibregl.prewarm()
  fetch(`${BASE}data/rios.geojson`).catch(() => {})
}
const TEXTOS = {
  'CooperativeGesturesHandler.MobileHelpText': 'Usa dos dedos para mover el mapa',
  'AttributionControl.ToggleAttribution': 'Mostrar fuentes del mapa',
  'Popup.Close': 'Cerrar',
}
const CERCA = 11.5 // desde este acercamiento se dibuja el ancho del río; antes, una línea
const REDONDA = { 'line-cap': 'round', 'line-join': 'round' }
const css = (c) => `rgb(${c.join(',')})`
const ANCHO = (extra) => ['interpolate', ['exponential', 2], ['zoom'], 9, 6 + extra / 3, 13.5, 9 + extra, 17, 80 + extra]
const VALOR = ['coalesce', ['feature-state', 'v'], -1]
// Capas del río según la vista. Normal: línea azul de lejos y dos bordes blancos de cerca, que dejan ver el agua.
const CAPAS = [
  { id: 'rio', type: 'line', source: 'rios', maxzoom: CERCA, layout: REDONDA, paint: { 'line-color': '#5aa7ff', 'line-width': 5 } },
  { id: 'orillas', type: 'line', source: 'rios', minzoom: CERCA, paint: { 'line-color': '#fff', 'line-opacity': 0.85, 'line-width': 1.5, 'line-gap-width': ['interpolate', ['exponential', 2], ['zoom'], 10, 3, 14, 22, 17, 176] } },
  { id: 'vacias', type: 'line', source: 'rios', layout: { visibility: 'none' }, paint: { 'line-color': '#93a39b', 'line-width': 2.5 } },
]
const CINTA = [
  { id: 'cinta-borde', type: 'line', source: 'cinta', layout: REDONDA, paint: { 'line-color': '#fff', 'line-width': ANCHO(4), 'line-opacity': ['case', ['<', VALOR, 0], 0, 1] } },
  { id: 'cinta', type: 'line', source: 'cinta', layout: REDONDA, paint: { 'line-width': ANCHO(0), 'line-opacity': ['case', ['<', VALOR, 0], 0, 1] } },
]
const COLOR = ['interpolate', ['linear'], VALOR, ...ESCALA.flatMap((v, i) => [v, css(TONOS[i])])]
const GRIS = { 'raster-saturation': -1, 'raster-brightness-max': 0.72 }
const REAL = { 'raster-saturation': 0, 'raster-brightness-max': 1 }
const esquinas = ([o, s, e, n]) => [[o, n], [e, n], [e, s], [o, s]]
const encuadre = ([o, s, e, n]) => [[o, s], [e, n]]
const caja = (q) => [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))]

// Zoom con que el mapa calza con la foto, que cubre la caja a 3 metros por punto.
function zoomDeFoto(caja, lat) {
  const metros = 3 / Math.max(caja.clientWidth / 1200, caja.clientHeight / 600)
  return Math.log2((78271.517 * Math.cos((lat * Math.PI) / 180)) / metros)
}

// El mapa base, en los tonos oscuros de la página, para que lo único con color sea el río.
function apagar(l) {
  const p = { ...l.paint }, de = l['source-layer']
  if (l.type === 'background') p['background-color'] = '#17251f'
  if (l.type === 'fill') p['fill-color'] = de === 'water' ? '#0b1411' : de === 'building' ? '#24362e' : '#1d2e27'
  if (l.type === 'line') p['line-color'] = de === 'waterway' ? '#0b1411' : /major|motorway/.test(l.id) ? '#44574d' : '#2f4138'
  if (l.type === 'symbol') Object.assign(p, { 'text-color': de === 'place' ? '#b9c6c0' : '#93a39b', 'text-halo-color': '#0e1a16', 'text-halo-width': 1.4 })
  return { ...l, id: `calles-${l.id}`, paint: p }
}

// Las calles llegan después y por debajo de las fotos; los nombres de comunas, por encima. Si fallan, el mapa funciona igual.
async function sumarCalles(mapas) {
  const e = await (await fetch('https://tiles.openfreemap.org/styles/dark')).json()
  for (const m of mapas) {
    if (!m.getLayer('rio')) continue // ya se cerró
    if (e.sprite) m.setSprite(e.sprite)
    if (e.glyphs) m.setGlyphs(e.glyphs)
    const abajo = m.getStyle().layers.find((l) => l.type === 'raster')?.id ?? 'tope'
    for (const [k, v] of Object.entries(e.sources)) m.addSource(k, v)
    for (const l of e.layers) if (!/shield|state|country/.test(l.id)) m.addLayer(apagar(l), l['source-layer'] === 'place' ? undefined : abajo)
  }
}

function globo(ficha, tramo, origen) {
  const d = document.createElement('div')
  const linea = (texto, clase) => {
    const p = document.createElement('p')
    p.className = clase
    p.textContent = texto
    d.append(p)
  }
  linea(fechaLarga(ficha.fecha), 'globo-fecha')
  if (ficha.landsat) linea('Foto de otro satélite, Landsat: es menos nítida.', '')
  if (ficha.visto[tramo] < 0.5) linea('Ese día las nubes taparon el río.', '')
  for (const id of ficha.escenas) {
    linea(id, 'globo-id')
    const a = document.createElement('a')
    Object.assign(a, { href: origen(id), target: '_blank', rel: 'noopener', textContent: 'Ver el origen de la imagen' })
    d.append(a)
  }
  return d
}

// Parte con la foto de portada, que ya está descargada. Las franjas de cada tramo se bajan sólo al tenerlas a la vista.
function ponerFotos(m, ficha, tramo, vista, datos, completo, lejos) {
  const van = new Set()
  const b = m.getBounds()
  const seVe = ([o, s, e, n]) => m.getZoom() >= 10.2 && o < b.getEast() && e > b.getWest() && s < b.getNorth() && n > b.getSouth()
  const poner = (id, url, coordinates, antes) => {
    van.add(id)
    if (m.getSource(id)) return
    m.addSource(id, { type: 'image', url: `${BASE}data/${url}`, coordinates })
    m.addLayer({ id, type: 'raster', source: id, minzoom: 10.2, paint: { 'raster-fade-duration': 0 } }, antes)
  }
  if (!lejos) for (const t of Object.keys(ficha.visto)) { // de lejos se mira sólo el río pintado
    if (t === tramo || (ficha.landsat && seVe(caja(datos.esquinas[t])))) poner(`foto-${ficha.id}-${t}`, `foto/${ficha.id}/${t}.webp`, datos.esquinas[t], 'tope')
  }
  const portada = `foto-${ficha.id}-${tramo}` // más nítida: queda encima de la franja
  if (completo && !lejos) for (const t of ficha.mapa) if (seVe(datos.cajas[t])) poner(`img-${ficha.id}-${t}`, `img/${ficha.id}/${t}.webp`, esquinas(datos.cajas[t]), m.getLayer(portada) ? portada : 'tope')
  if (vista === 'agua' && !lejos) {
    for (const t of ficha.agua) {
      if (ficha.landsat) poner(`agua-${ficha.id}-${t}`, `agua/${ficha.id}/${t}-foto.webp`, datos.esquinas[t], 'rio')
      else if (seVe(datos.cajas[t])) poner(`agua-${ficha.id}-${t}`, `agua/${ficha.id}/${t}.webp`, esquinas(datos.cajas[t]), 'rio')
    }
  }
  for (const l of m.getStyle().layers) {
    if (l.type !== 'raster') continue
    m.setLayoutProperty(l.id, 'visibility', van.has(l.id) ? 'visible' : 'none')
    if (!l.id.startsWith('agua')) for (const [k, v] of Object.entries(vista === 'normal' ? REAL : GRIS)) m.setPaintProperty(l.id, k, v)
  }
}

// El río: su línea, o cada parte pintada con lo que se midió ese día. Lo que no se midió queda en gris cortado.
function ponerRio(m, vista, cinta, partes) {
  const pintar = vista !== 'normal'
  for (const id of ['rio', 'orillas']) m.setLayoutProperty(id, 'visibility', pintar ? 'none' : 'visible')
  m.setLayoutProperty('vacias', 'visibility', pintar ? 'visible' : 'none')
  m.setLayerZoomRange('vacias', 0, vista === 'agua' ? CERCA : 24)
  if (!pintar) { for (const { id } of CINTA) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none'); return }
  if (!m.getSource('cinta')) {
    m.addSource('cinta', { type: 'geojson', data: partes })
    for (const l of CINTA) m.addLayer(l)
  }
  for (const { id } of CINTA) {
    m.setLayoutProperty(id, 'visibility', 'visible')
    m.setLayerZoomRange(id, 0, vista === 'agua' ? CERCA : 24)
  }
  m.setPaintProperty('cinta', 'line-color', vista === 'agua' ? '#0074e8' : COLOR)
  m.removeFeatureState({ source: 'cinta' })
  if (cinta) for (const f of partes.features) m.setFeatureState({ source: 'cinta', id: f.id }, { v: cinta[f.properties.t].v[f.properties.i] ?? -1 })
}

const guardar = (url) => { let p; return () => (p ??= fetch(BASE + url).then((r) => r.json()).catch((e) => { p = null; throw e })) }
const pedirPartes = guardar('data/cinta.geojson')
const pedirRios = guardar('data/rios.geojson')

// Dónde va el nombre de cada lugar al mirar el río entero: en un punto del propio río, a mitad de su recorrido.
const LADOS = { 'san-francisco': ['right', [-10, 0]], 'lo-barnechea': ['top', [0, 8]], centro: ['bottom', [0, -8]], 'aguas-abajo': ['left', [10, 26]], 'control-maipo': ['left', [10, 0]] }
const mitad = (rios, tramo) => {
  const c = rios.features.filter((f) => f.properties.tramo === tramo).flatMap((f) => f.geometry.coordinates).sort((a, b) => a[0] - b[0])
  return c[c.length >> 1]
}

export default function Mapa({ antes, despues, tramo, vista, lejos, datos, origen, corte, primera, alListo, alLugar, alLejos }) {
  const refs = [useRef(null), useRef(null)]
  const mapas = useRef([])
  const actual = useRef({})
  const globoAbierto = useRef(null)
  const solo = useRef(false) // la persona se acercó por su cuenta: no se le mueve el mapa
  const [estado, setEstado] = useState('cargando')
  actual.current = { antes, despues, tramo, vista, lejos, corte, estado, alLugar, alLejos }

  const irA = () => {
    const m = mapas.current[1]
    const { tramo: t, lejos: l } = actual.current
    if (!m) return
    if (l) m.fitBounds(encuadre(datos.cajas[l === 'tramo' ? t : 'general']), { maxZoom: CERCA - 0.1, padding: refs[1].current.clientWidth < 700 ? { top: 78, left: 96, right: 24, bottom: 132 } : { top: 60, left: 60, right: 60, bottom: 60 }, animate: false })
    else m.jumpTo({ center: datos.centros[t], zoom: zoomDeFoto(refs[1].current, datos.centros[t][1]) })
  }
  const accion = (a) => { if (a !== 'todo') mapas.current[1]?.[a === 'acercar' ? 'zoomIn' : 'zoomOut']() }
  const repintar = () => {
    const a = actual.current
    if (!['fotos', 'listo'].includes(a.estado)) return
    mapas.current.forEach((m, i) => ponerFotos(m, i ? a.despues : a.antes, a.tramo, a.vista, datos, a.estado === 'listo', a.lejos))
  }

  useEffect(() => {
    let vivo = true
    const creados = []
    try {
      const centro = datos.centros[tramo]
      const comun = {
        locale: TEXTOS, center: centro, zoom: zoomDeFoto(refs[1].current, centro[1]), minZoom: 7, maxZoom: 17,
        dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: false,
        style: {
          version: 8,
          sources: { rios: { type: 'geojson', data: `${BASE}data/rios.geojson` } },
          layers: [{ id: 'fondo', type: 'background', paint: { 'background-color': '#17251f' } }, { id: 'tope', type: 'background', layout: { visibility: 'none' } }, ...CAPAS],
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
    abajo.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Copernicus Sentinel, Landsat' }), 'top-right')
    abajo.on('move', () => arriba.jumpTo({ center: abajo.getCenter(), zoom: abajo.getZoom() }))
    abajo.on('moveend', () => {
      if (actual.current.lejos && abajo.getZoom() > CERCA) { solo.current = true; actual.current.alLejos(false) }
      repintar()
    })
    abajo.on('click', (e) => {
      const a = actual.current
      if (a.lejos) { // tocar una parte del río lleva a ella
        const { x, y } = e.point
        const t = abajo.queryRenderedFeatures([[x - 16, y - 16], [x + 16, y + 16]], { layers: ['rio', 'vacias'] })[0]?.properties.tramo
        if (t) a.alLugar(t)
        return
      }
      const ficha = (e.point.x / abajo.getContainer().clientWidth) * 100 < a.corte ? a.antes : a.despues
      globoAbierto.current = new maplibregl.Popup({ maxWidth: '300px' }).setLngLat(e.lngLat).setDOMContent(globo(ficha, a.tramo, origen)).addTo(abajo)
    })
    Promise.all(creados.map((m) => new Promise((ok) => m.once('style.load', ok)))).then(() => {
      if (!vivo) return
      if (primera === 'todo') irA()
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
  useEffect(() => { globoAbierto.current?.remove(); if (con) repintar() }, [con, estado, antes, despues, tramo, vista, lejos])
  useEffect(() => { // el color del río, cuando ya se sabe el de cada fecha
    if (!con) return undefined
    if (vista === 'normal') { mapas.current.forEach((m) => ponerRio(m, vista)); return undefined }
    let vivo = true
    pedirPartes().then((partes) => [antes, despues].forEach((f, i) => {
      if (!vivo) return
      ponerRio(mapas.current[i], vista, null, partes)
      if (f.cinta) pedirCinta(f.id).then((c) => vivo && c && ponerRio(mapas.current[i], vista, c, partes))
    })).catch(() => {})
    return () => { vivo = false }
  }, [con, antes, despues, vista])

  const primero = useRef(true)
  useEffect(() => { // al elegir otra parte del río, o el río entero, el mapa viaja hacia allá
    if (primero.current) { primero.current = false; return }
    if (solo.current) solo.current = false
    else irA()
  }, [tramo, lejos])
  useEffect(() => { // en el río entero, cada lugar lleva su nombre y se puede tocar
    if (!con || lejos !== 'todo') return undefined
    let marcas = [], vivo = true
    pedirRios().then((rios) => {
      if (!vivo) return
      marcas = LUGARES.map(([id, n]) => {
        const b = document.createElement('button')
        Object.assign(b, { type: 'button', className: 'sitio', textContent: n })
        b.addEventListener('click', (e) => { e.stopPropagation(); actual.current.alLugar(id) })
        return new maplibregl.Marker({ element: b, anchor: LADOS[id][0], offset: LADOS[id][1] }).setLngLat(mitad(rios, id)).addTo(mapas.current[1])
      })
    }).catch(() => {})
    return () => { vivo = false; marcas.forEach((m) => m.remove()) }
  }, [con, lejos])

  return (
    <div className={`mapa${estado === 'listo' ? ' mapa-listo' : ''}`} aria-busy={!['listo', 'error'].includes(estado)}>
      <div className="mapa-capa" ref={refs[1]} />
      <div className="mapa-capa mapa-antes" ref={refs[0]} aria-hidden="true" />
      {estado === 'error' && <p className="mapa-aviso" role="alert">Este equipo no puede abrir el mapa. Las fotos funcionan igual.</p>}
    </div>
  )
}
