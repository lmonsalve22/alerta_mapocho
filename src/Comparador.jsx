import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { aviso, cuadros, fechaBreve, fechaDia, tono } from './calculos.js'
import { pedirCinta, useCinta } from './cinta.js'
import { duenoDeRueda } from './rueda.js'
import Video from './Video.jsx'
import { Leyenda } from './Vistas.jsx'

const pedirMapa = () => import('./Mapa.jsx')
const Mapa = lazy(pedirMapa)
const BASE = import.meta.env.BASE_URL
export const foto = (id, t) => `${BASE}data/foto/${id}/${t}.webp`
export const mini = (id, t) => `${BASE}data/mini/${id}/${t}.webp`
const lugar = (a) => ({ backgroundImage: `url(${a})` })

// Una de las dos fotos, con lo que la vista elegida pone encima.
function Cara({ f, tramo, vista, cinta, partes, nombre, clase }) {
  const pintadas = vista === 'color' && cinta ? partes?.filter(([i]) => cinta[tramo].v[i] !== null) : []
  return (
    <div className={`cara ${clase}`}>
      <img className="foto foto-base" src={foto(f.id, tramo)} style={lugar(mini(f.id, tramo))} width="1200" height="600" fetchPriority="high" draggable="false"
        alt={`${nombre} visto desde el satélite el ${fechaDia(f.fecha)}`} />
      {vista === 'agua' && f.agua.includes(tramo) && <img className="foto" key={f.id + tramo} src={`${BASE}data/agua/${f.id}/${tramo}-foto.webp`} width="1200" height="600" alt="" draggable="false" />}
      {vista === 'color' && partes && f.cinta && (
        <svg className="foco" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <path className="cinta-vacia" d={partes.map(([, d]) => d).join('')} />
          <path className="cinta-borde" d={pintadas.map(([, d]) => d).join('')} />
          {pintadas.map(([i, d]) => <path key={i} className="cinta" d={d} stroke={tono(cinta[tramo].v[i])} />)}
        </svg>
      )}
    </div>
  )
}

// Parte como dos fotos simples, que se ven de inmediato. Al acercarse o moverse,
// el mapa completo se abre en el mismo lugar y las reemplaza.
export default function Comparador({ fotos: [antes, despues], tramo, vista, lejos, lado, datos, nombre, origen, alVista, alLado, alLejos, alLugar }) {
  const caja = useRef(null)
  const mapa = useRef(null)
  const [corte, setCorte] = useState(50)
  const [tocado, setTocado] = useState(false)
  const [abierto, setAbierto] = useState(null) // primera acción pedida al mapa
  const [listo, setListo] = useState(false)
  const partes = datos.partes[tramo]
  // El video vale sólo para lo que estaba elegido al abrirlo: al elegir otra cosa se cierra en ese mismo instante.
  const clave = [tramo, antes.id, despues.id, vista, lejos].join()
  const [video, setVideo] = useState(null)
  if (video !== null && video !== clave) setVideo(null)
  const pelicula = cuadros(datos, tramo)
  const cintas = [useCinta(antes, vista === 'color'), useCinta(despues, vista === 'color')]
  const avisos = [antes, despues].map((f, i) => aviso({ foto: f, tramo, vista, cinta: cintas[i], partes }))

  useEffect(() => { // el programa del mapa se baja cuando la página ya está lista
    if (navigator.connection?.saveData) return undefined
    const bajar = () => { reloj = setTimeout(pedirMapa, 300) }
    let reloj
    if (document.readyState === 'complete') bajar()
    else addEventListener('load', bajar, { once: true })
    return () => { clearTimeout(reloj); removeEventListener('load', bajar) }
  }, [])

  useEffect(() => { // los colores de las dos fechas a la vista llegan antes de que alguien los pida
    if (navigator.connection?.saveData) return undefined
    const reloj = setTimeout(() => [antes, despues].forEach((f) => f.cinta && pedirCinta(f.id)), 1200)
    return () => clearTimeout(reloj)
  }, [antes, despues])

  const mover = (v) => { setTocado(true); setCorte(Math.round(Math.min(96, Math.max(4, v)))) }
  const seguir = (e) => {
    const r = caja.current.getBoundingClientRect()
    mover(((e.clientX - r.left) / r.width) * 100)
  }
  const dedo = useRef(null) // dónde partió el dedo, hasta saber si va hacia el lado o hacia abajo
  const arrastre = {
    onPointerDown: (e) => {
      if (e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      dedo.current = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY }
      if (!dedo.current) seguir(e)
    },
    onPointerMove: (e) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
      if (dedo.current) {
        const lado = Math.abs(e.clientX - dedo.current.x)
        if (lado < 6 || lado <= Math.abs(e.clientY - dedo.current.y)) return // está bajando la página
        dedo.current = null
      }
      seguir(e)
    },
  }
  const pedir = (accion) => {
    setTocado(true)
    if (mapa.current) mapa.current.accion(accion)
    else setAbierto((a) => a ?? accion)
  }
  useEffect(() => { if (lejos) { setTocado(true); setAbierto((a) => a ?? 'todo') } }, [lejos])
  const pedirRef = useRef(pedir)
  pedirRef.current = pedir

  useEffect(() => { // la rueda del mouse hace zoom sobre el mapa, sin teclas
    const c = caja.current
    let ultima = -Infinity
    let nueva = true
    let dueno = 'pagina'
    const reloj = (e) => { if (e.isTrusted) { nueva = e.timeStamp - ultima > 500; ultima = e.timeStamp } }
    const rueda = (e) => {
      if (!e.isTrusted) return // reenviada por nosotros
      const m = mapa.current
      if (nueva || e.ctrlKey) {
        const r = c.getBoundingClientRect()
        const visible = (Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / Math.min(r.height, innerHeight)
        dueno = duenoDeRueda({ baja: e.deltaY > 0, tecla: e.ctrlKey, abierto: Boolean(m), alFondo: m?.alFondo(), arriba: scrollY < 2, visible })
      }
      e.stopPropagation() // MapLibre recibe sólo la rueda que le entregamos
      if (dueno === 'pagina') return
      e.preventDefault()
      if (m) m.rueda(e)
      else pedirRef.current('acercar')
    }
    addEventListener('wheel', reloj, { capture: true, passive: true })
    c.addEventListener('wheel', rueda, { capture: true, passive: false })
    return () => { removeEventListener('wheel', reloj, { capture: true }); c.removeEventListener('wheel', rueda, { capture: true }) }
  }, [])
  const igual = avisos[0] && avisos[0] === avisos[1]
  const rotulo = (f, k, texto) => (
    <button type="button" className={`rotulo rotulo-${k}`} aria-pressed={lado === k} onClick={() => alLado(k)}>
      <span>{texto}{f.landsat && ', otro satélite'}</span>
      <b>{fechaBreve(f)}</b>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 9l7 7 7-7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span className="oculto">. Cambiar esta fecha</span>
    </button>
  )

  return (
    <div className={`comparador vista-${vista}${tocado ? '' : ' invita'}${listo ? ' con-mapa' : ''}`} ref={caja} style={{ '--corte': `${corte}%` }}>
      {!listo && <div className="fotos" {...arrastre}>
        <Cara f={despues} clase="cara-despues" {...{ tramo, vista, partes, nombre }} cinta={cintas[1]} />
        <Cara f={antes} clase="cara-antes" {...{ tramo, vista, partes, nombre }} cinta={cintas[0]} />
        {vista === 'normal' && <svg className="foco" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <path d={`M0 0H1200V600H0Z${datos.rio[tramo]}`} fillRule="evenodd" className="foco-sombra" />
          <path d={datos.rio[tramo]} className="foco-borde" />
        </svg>}
      </div>}
      {abierto && <Suspense fallback={null}>
        <Mapa {...{ antes, despues, tramo, vista, lejos, datos, origen, corte, alLugar, alLejos }} primera={abierto}
          alListo={(m) => { mapa.current = m; setListo(true) }} />
      </Suspense>}
      <div className="cortina">
        <span className="cortina-mango" {...arrastre}>
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      </div>
      <input className="cortina-control" type="range" min="4" max="96" value={corte} onChange={(e) => mover(+e.target.value)}
        aria-label="Mover la cortina entre la foto de antes y la de después" aria-valuetext={`${corte} % muestra el antes`} />
      {!lejos && (igual
        ? <p className="tapado tapado-ambos">{avisos[0]}</p>
        : <>
          {avisos[0] && corte > 28 && <p className="tapado tapado-antes">{avisos[0]}</p>}
          {avisos[1] && corte < 72 && <p className="tapado tapado-despues">{avisos[1]}</p>}
        </>)}
      <Leyenda vista={vista} invitar={Boolean(partes) && !avisos[0] && !avisos[1]} alExagerar={() => alVista('color')} />
      {rotulo(antes, 'antes', 'Antes')}
      {rotulo(despues, 'despues', 'Después')}
      <button type="button" className="mando mando-todo" onClick={() => alLejos(!lejos)}>{lejos ? 'Ver de cerca' : 'Ver todo el río'}</button>
      {pelicula.length > 0 && !lejos && <button type="button" className="mando mando-video" onClick={() => { setTocado(true); setVideo(clave) }}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor" /></svg><span>Ver el cambio</span>
      </button>}
      <div className="mandos">
        <button type="button" className="mando" onClick={() => pedir('alejar')} aria-label="Alejar el mapa">−</button>
        <button type="button" className="mando" onClick={() => pedir('acercar')} aria-label="Acercar el mapa">+</button>
      </div>
      {abierto && !listo && <p className="mapa-aviso" role="status">Abriendo el mapa…</p>}
      {video === clave && <Video fechas={pelicula} {...{ tramo, partes, nombre }} alCerrar={() => setVideo(null)} />}
    </div>
  )
}
