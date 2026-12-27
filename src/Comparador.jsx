import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { fechaDia } from './calculos.js'
import { duenoDeRueda } from './rueda.js'

const pedirMapa = () => import('./Mapa.jsx')
const Mapa = lazy(pedirMapa)
const BASE = import.meta.env.BASE_URL
const foto = (f, t) => `${BASE}data/foto/${f}/${t}.webp`
export const mini = (f, t) => `${BASE}data/mini/${f}/${t}.webp`
const lugar = (a) => ({ backgroundImage: `url(${a})` })

// Parte como dos fotos simples, que se ven de inmediato. Al acercarse o moverse,
// el mapa completo se abre en el mismo lugar y las reemplaza.
export default function Comparador({ antes, despues, tramo, datos, nombre, escena, children }) {
  const caja = useRef(null)
  const mapa = useRef(null)
  const [corte, setCorte] = useState(50)
  const [tocado, setTocado] = useState(false)
  const [abierto, setAbierto] = useState(null) // primera acción pedida al mapa
  const [listo, setListo] = useState(false)
  const [lejos, setLejos] = useState(false) // se está mirando el río completo
  useEffect(() => setLejos(false), [tramo])

  useEffect(() => { // el programa del mapa se baja cuando la página ya está lista
    if (navigator.connection?.saveData) return undefined
    const bajar = () => { reloj = setTimeout(pedirMapa, 300) }
    let reloj
    if (document.readyState === 'complete') bajar()
    else addEventListener('load', bajar, { once: true })
    return () => { clearTimeout(reloj); removeEventListener('load', bajar) }
  }, [])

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
    if (accion === 'todo') setLejos(true)
    if (accion === 'volver') setLejos(false)
    if (mapa.current) mapa.current.accion(accion)
    else setAbierto((a) => a ?? accion)
  }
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
  const ficha = (f) => datos.fechas.find((x) => x.fecha === f)
  const tapado = ficha(despues).visto[tramo] < 0.5

  return (
    <div className={`comparador${tocado ? '' : ' invita'}${listo ? ' con-mapa' : ''}`} style={{ '--corte': `${corte}%` }}>
      <div className="capa" ref={caja}>
        {!listo && <div className="fotos" {...arrastre}>
          <img className="foto" src={foto(despues, tramo)} style={lugar(mini(despues, tramo))} width="1200" height="600" fetchPriority="high" draggable="false"
            alt={`${nombre} visto desde el satélite el ${fechaDia(despues)}`} />
          <img className="foto foto-antes" src={foto(antes, tramo)} style={lugar(mini(antes, tramo))} width="1200" height="600" fetchPriority="high" draggable="false"
            alt={`${nombre} visto desde el satélite el ${fechaDia(antes)}`} />
          <svg className={`foco${tapado ? ' foco-solo-antes' : ''}`} viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <path d={`M0 0H1200V600H0Z${datos.rio[tramo]}`} fillRule="evenodd" className="foco-sombra" />
            <path d={datos.rio[tramo]} className="foco-borde" />
          </svg>
          {tapado && corte < 72 && <p className="tapado">Nubes sobre el río</p>}
        </div>}
        {abierto && <Suspense fallback={null}>
          <Mapa antes={ficha(antes)} despues={ficha(despues)} tramo={tramo} datos={datos} escena={escena} corte={corte} primera={abierto}
            alListo={(m) => { mapa.current = m; setListo(true) }} />
        </Suspense>}
        <div className="cortina">
          <span className="cortina-mango" {...arrastre}>
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
        </div>
        <input className="cortina-control" type="range" min="4" max="96" value={corte} onChange={(e) => mover(+e.target.value)}
          aria-label="Mover la cortina entre la foto de antes y la de después" aria-valuetext={`${corte} % muestra el antes`} />
        <p className="rotulo rotulo-antes"><span>Antes</span>{fechaDia(antes)}</p>
        <p className="rotulo rotulo-despues"><span>Después{tapado && ', nublado'}</span>{fechaDia(despues)}</p>
        <div className="mandos">
          <button type="button" onClick={() => pedir('acercar')} aria-label="Acercar el mapa">+</button>
          <button type="button" onClick={() => pedir('alejar')} aria-label="Alejar el mapa">−</button>
          <button type="button" className="mando-todo" onClick={() => pedir(lejos ? 'volver' : 'todo')}>{lejos ? 'Volver de cerca' : 'Ver todo el río'}</button>
        </div>
        {abierto && !listo && <p className="mapa-aviso" role="status">Abriendo el mapa…</p>}
      </div>
      <div className="titular">{children}</div>
    </div>
  )
}