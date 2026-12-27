import { useState } from 'react'
import { meta, serie } from 'virtual:detalle'
import { lectura, mes, numero, fechaLarga } from './calculos.js'
import { NOMBRES } from './contenido.js'
import Grafico from './Grafico.jsx'

const control = meta.tramos.find((t) => t.control).id
const MEDIDAS = [['verde_rojo', 'Verde / rojo'], ['ndti', 'Turbidez (NDTI)'], ['ndci', 'Posibles algas (NDCI)']]

// Todas las cifras, para quien quiera revisarlas.
export default function Detalle() {
  const [medida, setMedida] = useState('verde_rojo')
  return (
    <div className="detalle">
      <p>El satélite mide cuánta luz verde y cuánta luz roja devuelve el agua. Aquí se divide la verde por la roja: un número más alto es agua más verde y uno más bajo, más café.</p>
      <fieldset className="opciones">
        <legend>Medida</legend>
        {MEDIDAS.map(([k, n]) => <label key={k}><input type="radio" name="medida" checked={k === medida} onChange={() => setMedida(k)} /><span>{n}</span></label>)}
      </fieldset>
      <p><strong>NDTI no es una segunda prueba.</strong> Usa los mismos dos colores que verde/rojo, pero al revés: cuando uno sube, el otro baja. NDCI ayuda a sospechar si el verde podría venir de algas.</p>
      <ul className="leyenda">
        <li><i className="l-rio" />Mapocho, esta temporada</li>
        <li><i className="l-parcial" />Se vio menos de la mitad</li>
        <li><i className="l-control" />Río Maipo, para comparar</li>
        <li><i className="l-base" />Lo visto entre 2023 y 2025</li>
        <li><i className="l-nube">×</i>Pasó el satélite, sin datos suficientes</li>
      </ul>
      {meta.tramos.filter((t) => t.medible && !t.control).map((t) => {
        const l = lectura(serie, t.id)
        return (
          <article key={t.id} className="tarjeta">
            <h3>{NOMBRES[t.id]}</h3>
            {l?.base && <p>El {fechaLarga(l.p.fecha)} el valor verde/rojo fue {numero(l.p.mediana)}. En {mes(l.p.fecha)} de otros años estuvo entre {numero(l.base.min)} y {numero(l.base.max)}.</p>}
            <Grafico serie={serie} meta={meta} tramo={t.id} control={control} medida={medida} titulo={NOMBRES[t.id]} />
          </article>
        )
      })}
      <p>El río San Francisco no tiene gráfico: es muy angosto y la medición mezcla agua con orilla.</p>
    </div>
  )
}