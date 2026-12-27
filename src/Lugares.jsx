import { LUGARES } from './contenido.js'

// El río dibujado como una línea, de la cordillera hacia abajo. El Maipo es otro río y va aparte.
export default function Lugares({ tramo, alElegir }) {
  return (
    <fieldset className="lugares">
      <legend className="oculto">Qué parte del río ver, de la cordillera hacia abajo</legend>
      {LUGARES.map(([id, n]) => (
        <label key={id} className={id === 'control-maipo' ? 'aparte' : ''}>
          <input type="radio" name="lugar" value={id} checked={id === tramo} onChange={() => alElegir(id)} />
          <i aria-hidden="true" /><span>{n}</span>
        </label>
      ))}
    </fieldset>
  )
}
