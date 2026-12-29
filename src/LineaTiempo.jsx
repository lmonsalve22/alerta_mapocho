import { Fragment, useEffect, useRef } from 'react'
import { INICIO, VERDE, fechaCorta } from './calculos.js'
import { mini } from './Comparador.jsx'

const HITOS = [[INICIO, 'Empieza la emergencia'], [VERDE, 'El agua se ve verde']]

// Las fotos y lo que pasó, en una sola línea. Para el «antes» se suman las de otros años.
export default function LineaTiempo({ datos, tramo, lado, fotos: [antes, despues], alElegir }) {
  const tira = useRef(null)
  const elegida = lado === 'antes' ? antes : despues
  const lista = datos.fechas.filter((f) => f.visto[tramo] !== undefined && (f.actual || lado === 'antes'))
  useEffect(() => { // deja a la vista la foto elegida, sin mover la página
    const t = tira.current, e = t.querySelector(':has(> input:checked)')
    if (e) t.scrollLeft = e.offsetLeft - (t.clientWidth - e.offsetWidth) / 2
  }, [tramo, lado, elegida])
  return (
    <fieldset className="tiempo">
      <legend>Sólo días sin nubes. Toca una fecha para cambiar la foto de <strong>{lado === 'antes' ? 'antes' : 'después'}</strong></legend>
      <div className="tira" ref={tira}>
        {lista.map((f, i) => {
          const previa = lista[i - 1]
          const anio = f.fecha.slice(0, 4)
          return (
            <Fragment key={f.id}>
              {lado === 'antes' && previa?.fecha.slice(0, 4) !== anio && <span className="anio">{anio}</span>}
              {f.actual && HITOS.map(([dia, texto]) => (previa?.actual && previa.fecha < dia && f.fecha >= dia
                ? <a key={dia} className="hito" href="#que-paso"><b>{fechaCorta(dia).slice(0, -5)}</b>{texto}</a> : null))}
              <label className={f.id === antes || f.id === despues ? 'en-uso' : ''}>
                <input type="radio" name="foto" value={f.id} checked={f.id === elegida} onChange={() => alElegir(f.id)} />
                <span className="cuadro">
                  <img src={mini(f.id, tramo)} width="320" height="160" alt="" loading="lazy" />
                  {(f.id === antes || f.id === despues) && <em>{f.id === antes ? 'Antes' : 'Después'}</em>}
                </span>
                <b>{fechaCorta(f.fecha).slice(0, -5)}</b>
                {f.landsat && <span className="detalle-foto">Otro satélite</span>}
              </label>
            </Fragment>
          )
        })}
      </div>
    </fieldset>
  )
}
