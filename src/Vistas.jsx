import { TONOS } from './calculos.js'

const VISTAS = [['normal', 'Normal'], ['agua', 'Agua resaltada'], ['color', 'Color exagerado']]
const css = (c) => `rgb(${c.join(' ')})`

export default function Vistas({ vista, alElegir }) {
  return (
    <fieldset className="vistas">
      <legend className="oculto">Cómo ver el río</legend>
      {VISTAS.map(([id, n]) => (
        <label key={id}><input type="radio" name="vista" value={id} checked={id === vista} onChange={() => alElegir(id)} /><span>{n}</span></label>
      ))}
    </fieldset>
  )
}

// Va siempre sobre el mapa: explica con una frase lo que se está mirando.
export function Leyenda({ vista, invitar, alExagerar }) {
  return (
    <div className="nota-vista" aria-live="polite">
      {vista === 'normal' && <>
        <p>Así se ve desde el espacio.</p>
        {invitar && <button type="button" onClick={alExagerar}>¿No ves la diferencia? <span>Exagera el color</span></button>}
      </>}
      {vista === 'agua' && <p>El agua va en azul. Todo lo demás, en gris.</p>}
      {vista === 'color' && <>
        <p>Pintamos el río para notar cambios pequeños. <strong>No es su color real.</strong></p>
        <p className="escala"><span>Más café</span><i style={{ background: `linear-gradient(90deg, ${TONOS.map(css).join(', ')})` }} /><span>Más verde</span></p>
      </>}
    </div>
  )
}
