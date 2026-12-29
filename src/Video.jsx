import { useEffect, useRef, useState } from 'react'
import { INICIO, TONOS, VERDE, dia, fechaDia, tono } from './calculos.js'
import { pedirCinta } from './cinta.js'
import { foto } from './Comparador.jsx'

const PAUSA = 2000 // lo que dura cada fecha, con su fundido
const momento = (f) => (f >= VERDE ? 'Después de verse verde' : f >= INICIO ? 'Después de empezar la emergencia' : 'Antes de la emergencia')
const cargarFoto = (url) => new Promise((ok, mal) => { const i = new Image(); i.onload = ok; i.onerror = mal; i.src = url })

// Las fechas claras de la temporada, una tras otra. Cada una muestra sólo lo que se midió ese día.
export default function Video({ fechas, tramo, partes, nombre, alCerrar }) {
  const [cintas, setCintas] = useState(undefined) // undefined: cargando; null: falló
  const [i, setI] = useState(0)
  const [anda, setAnda] = useState(true)
  const boton = useRef(null)
  const fin = i === fechas.length - 1

  useEffect(() => { // parte cuando está todo: un video a medias mostraría saltos que no existen
    let vivo = true
    Promise.all([Promise.all(fechas.map((f) => pedirCinta(f.id))), ...fechas.map((f) => cargarFoto(foto(f.id, tramo)))])
      .then(([c]) => vivo && setCintas(c.every(Boolean) ? c : null), () => vivo && setCintas(null))
    boton.current?.focus({ preventScroll: true })
    return () => { vivo = false }
  }, [])
  useEffect(() => {
    if (!cintas || !anda) return undefined
    const reloj = setTimeout(() => (fin ? setAnda(false) : setI(i + 1)), PAUSA)
    return () => clearTimeout(reloj)
  }, [cintas, anda, i])

  const f = fechas[i]
  const tocar = () => { if (fin && !anda) setI(0); setAnda(!anda) }
  const [a, b] = [dia(fechas[0].fecha), dia(fechas.at(-1).fecha)]
  const lugar = (x) => ({ left: `${((dia(x) - a) / (b - a)) * 100}%` })
  return (
    <div className="video" role="group" aria-label={`El cambio de color: ${nombre}`} onKeyDown={(e) => e.key === 'Escape' && alCerrar()}>
      {fechas.map((x, n) => <img key={x.id} className={`foto${n <= i ? ' a-la-vista' : ''}`} src={foto(x.id, tramo)} width="1200" height="600" alt="" draggable="false" />)}
      {cintas && <svg className="foco" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path className="cinta-vacia" d={partes.map(([, d]) => d).join('')} />
        {['cinta-borde', 'cinta'].map((c) => partes.map(([p, d]) => {
          const v = cintas[i][tramo].v[p]
          return <path key={c + p} className={c} d={d} style={{ opacity: v === null ? 0 : 1, ...(c === 'cinta' && v !== null && { stroke: tono(v) }) }} />
        }))}
      </svg>}
      <div className="video-arriba">
        <p className="video-fecha" aria-live="polite"><b>{fechaDia(f.fecha)}</b>{momento(f.fecha)}</p>
        <p className="escala"><span>Más café</span><i style={{ background: `linear-gradient(90deg, ${TONOS.map((c) => `rgb(${c.join(' ')})`).join(', ')})` }} /><span>Más verde</span></p>
        <p>Color exagerado. <strong>No es el real.</strong></p>
      </div>
      <button type="button" className="mando video-cerrar" onClick={alCerrar} aria-label="Cerrar el video">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
      </button>
      {!cintas && <p className="video-espera" role="status">{cintas === null ? 'No se pudo cargar el video. Revisa tu conexión.' : 'Cargando el video…'}</p>}
      <div className="video-abajo">
        <button type="button" className="mando" ref={boton} onClick={tocar} disabled={!cintas}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={anda ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 4l13 8-13 8z'} fill="currentColor" /></svg>
          {anda ? 'Pausar' : fin ? 'Ver de nuevo' : 'Seguir'}
        </button>
        <div className="video-linea" aria-hidden="true">
          {[INICIO, VERDE].filter((h) => dia(h) > a && dia(h) < b).map((h) => <i key={h} className="hito-video" style={lugar(h)} />)}
          {fechas.map((x, n) => <i key={x.id} className={n <= i ? 'paso' : ''} style={lugar(x.fecha)} />)}
        </div>
      </div>
    </div>
  )
}
