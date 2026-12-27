import { fechaDia, mes } from './calculos.js'

const CASILLAS = [['bajo', 'Más café'], ['dentro', 'Normal'], ['sobre', 'Más verde']]

// Una respuesta por lugar: tres casillas y una marcada. Sin números ni ejes.
export default function Color({ nombre, l, alVer }) {
  const sin = !l || l.lugar === 'sin_comparacion'
  return (
    <li className="color">
      <h3>{nombre}</h3>
      {sin ? <p>Todavía no se puede comparar.</p> : <>
        <p>El {fechaDia(l.fecha)}, comparado con {mes(l.fecha)} de otros años:</p>
        <ul className="casillas">
          {CASILLAS.map(([k, n]) => (
            <li key={k} className={`casilla-${k}${k === l.lugar ? ' marcada' : ''}`} aria-hidden={k !== l.lugar}>
              {k === l.lugar && <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 6.5" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              {n}
            </li>
          ))}
        </ul>
        <button type="button" className="enlace" onClick={alVer}>Verlo en el mapa<span className="oculto">: {nombre}</span></button>
      </>}
    </li>
  )
}