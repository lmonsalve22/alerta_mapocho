import { useState } from 'react'
import r from 'virtual:resumen'
import { meta, serie } from 'virtual:detalle'
import { ESCALA, lectura, mes, numero, fechaLarga } from './calculos.js'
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
      <h3>Cómo se pinta el «color exagerado»</h3>
      <p>El río se corta en partes de unos 200 metros. Cada parte lleva el valor del medio (mediana) de verde/rojo de sus puntos de agua: los mismos que se usan en los gráficos. Si una parte tiene menos de {meta.min_pixeles} puntos, queda en gris: no se rellena con sus vecinas.</p>
      <p>La escala es la misma para todas las fechas: café en {numero(ESCALA[0] / 100)} o menos, crema en {numero(ESCALA[1] / 100)} y verde en {numero(ESCALA[2] / 100)} o más. El centro es el valor del medio de las 8.601 partes medidas en el Mapocho entre octubre y el 27 de diciembre de 2023, 2024 y 2025. Más de 99 de cada 100 quedaron entre los dos extremos.</p>
      {r.fechas.some((f) => f.landsat) && <><h3>Por qué «otro satélite» no entra en los gráficos</h3>
      <p>Landsat ve puntos de 30 metros y Sentinel-2, de 10. Además mide los colores de otra forma: en días cercanos da valores algo distintos para la misma agua. Mezclarlos podría parecer un cambio del río cuando sólo cambió el satélite.</p></>}
      <p>El río San Francisco no tiene gráfico: es muy angosto y la medición mezcla agua con orilla.</p>
    </div>
  )
}