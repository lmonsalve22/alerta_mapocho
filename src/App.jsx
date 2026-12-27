import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import r from 'virtual:resumen'
import { INICIO, VERDE, fechaCorta, fechaDia, fechaLarga, fotosIniciales } from './calculos.js'
import { CORREO, HITOS, LIMITES, LUGARES, NOMBRES, OFICIALES, REPO } from './contenido.js'
import Comparador, { mini } from './Comparador.jsx'
import Color from './Color.jsx'

const Detalle = lazy(() => import('./Detalle.jsx'))
const escena = (id) => `https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/${id}`
const masVerde = r.medibles.some((t) => r.ultimas[t]?.lugar === 'sobre')
const cielo = (v) => (v >= 0.9 ? 'Despejado' : v >= 0.5 ? 'Algunas nubes' : 'Nublado')
const Externo = ({ href, children, ...p }) => <a href={href} target="_blank" rel="noopener" {...p}>{children}</a>

// La respuesta en una frase, según lo que se midió en la foto elegida.
function Respuesta({ fecha, tramo }) {
  const f = r.fechas.find((x) => x.fecha === fecha)
  const dia = fechaDia(fecha)
  if (f.visto[tramo] < 0.5) return <>El {dia} <strong>las nubes taparon el río.</strong> No se puede saber de qué color estaba el agua.</>
  if (tramo === 'san-francisco') return <><strong>Este río es muy angosto.</strong> Desde el espacio sirve para mirarlo, no para medir su color.</>
  const c = f.color[tramo]
  if (!c || c === 'sin_comparacion') return <>El {dia} se alcanzó a ver <strong>muy poco del río</strong> para medir su color.</>
  const antesDelVerde = tramo !== 'control-maipo' && fecha > INICIO && fecha < VERDE && ' El verde se vio después, el 19 de diciembre.'
  return {
    dentro: <>El {dia} el agua tenía <strong>un color normal para la fecha.</strong>{antesDelVerde}</>,
    sobre: <>El {dia} el agua estaba <strong>más verde que en otros años.</strong></>,
    bajo: <>El {dia} el agua estaba <strong>más café que en otros años.</strong>{antesDelVerde}</>,
  }[c]
}

function Lugares({ grupo, tramo, alElegir }) {
  return (
    <fieldset className="opciones">
      <legend>¿Qué parte quieres ver?</legend>
      {LUGARES.map(([id, n]) => (
        <label key={id}><input type="radio" name={grupo} value={id} checked={id === tramo} onChange={() => alElegir(id)} /><span>{n}</span></label>
      ))}
    </fieldset>
  )
}

function Tira({ tramo, elegida, alElegir }) {
  const tira = useRef(null)
  const fotos = r.fechas.filter((f) => f.actual && f.visto[tramo] !== undefined)
  useEffect(() => { // deja a la vista la foto elegida, sin mover la página
    const t = tira.current, e = t.querySelector(':has(input:checked)')
    if (e) t.scrollLeft = e.offsetLeft - (t.clientWidth - e.offsetWidth) / 2
  }, [tramo])
  return (
    <fieldset className="tira-grupo">
      <legend>Todas las fotos desde octubre. Toca una para verla.</legend>
      <div className="tira" ref={tira}>
        {fotos.map((f) => (
          <label key={f.fecha} className={f.fecha >= INICIO ? 'tras-inicio' : ''}>
            <input type="radio" name="foto" value={f.fecha} checked={f.fecha === elegida} onChange={() => alElegir(f.fecha)} />
            <img src={mini(f.fecha, tramo)} width="320" height="160" alt="" loading="lazy" />
            {f.visto[tramo] < 0.5 && <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M7 19a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 9.6 4.75 4.75 0 0 1 17.5 19z" fill="currentColor" /></svg>}
            <b>{fechaCorta(f.fecha).slice(0, -5)}</b>
            <span>{cielo(f.visto[tramo])}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Contacto() {
  const [copiado, setCopiado] = useState('')
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(CORREO)
      setCopiado('Dirección copiada.')
    } catch {
      setCopiado('No se pudo copiar. Mantén presionada la dirección para copiarla.')
    }
  }
  return (
    <section id="contacto" className="ancho">
      <h2>¿Una duda, un error, una idea?</h2>
      <p className="grande">Escríbeme. Esta herramienta es libre y gratuita.</p>
      <p className="correo">{CORREO}</p>
      <div className="botones">
        <a className="boton" href={`mailto:${CORREO}?subject=${encodeURIComponent('Consulta sobre el visor del río Mapocho')}`}>Escribir un correo</a>
        <button type="button" className="boton boton-suave" onClick={copiar}>Copiar la dirección</button>
      </div>
      <p role="status" className="estado">{copiado}</p>
    </section>
  )
}

export default function App() {
  const [tramo, setTramoSolo] = useState('centro')
  const [[antes, despues], setFechas] = useState(() => fotosIniciales(r, 'centro'))
  const [detalle, setDetalle] = useState(false)
  const setTramo = (t) => { setTramoSolo(t); setFechas(fotosIniciales(r, t)) }
  const paraAntes = r.fechas.filter((f) => f.visto[tramo] >= 0.9 && f.fecha !== despues).reverse()
  const ultima = r.desdeVerde.at(-1)
  const lugar = LUGARES.find(([id]) => id === tramo)

  return (
    <>
      <a className="saltar" href="#contenido">Saltar al contenido</a>
      <header className="cabecera oscuro">
        <a className="marca" href="#contenido">Mapocho a la vista</a>
        <nav aria-label="Secciones"><a href="#que-paso">Qué pasó</a><a href="#color">Color del agua</a><a href="#limites">Qué muestra</a><a href="#contacto">Contacto</a></nav>
      </header>
      <main id="contenido">
        <section className="portada oscuro">
          <Comparador antes={antes} despues={despues} tramo={tramo} datos={r} nombre={NOMBRES[tramo]} escena={escena}>
            <h1>¿Qué pasó con el río Mapocho, y cuándo?</h1>
            <p className="grande">El 19 de diciembre el agua se vio verde. {r.verde
              ? <>El satélite logró fotografiar el río el {fechaDia(r.verde)}.</>
              : <>Desde entonces el satélite sólo ha visto nubes: <strong>aún no hay una foto clara del agua verde.</strong></>}</p>
          </Comparador>
          <div className="ancho panel">
            <Lugares grupo="lugar" tramo={tramo} alElegir={setTramo} />
            <p className="respuesta" aria-live="polite"><Respuesta fecha={despues} tramo={tramo} /></p>
            <p className="donde">{lugar[2]}</p>
            <Tira tramo={tramo} elegida={despues} alElegir={(f) => setFechas(([a]) => [a === f ? despues : a, f])} />
            <div className="pie-foto">
              <label htmlFor="f-antes">Comparar con la foto del</label>
              <select id="f-antes" value={antes} onChange={(e) => setFechas([e.target.value, despues])}>
                {[['Esta temporada', true], ['Años anteriores', false]].map(([n, a]) => (
                  <optgroup key={n} label={n}>{paraAntes.filter((f) => f.actual === a).map((f) => <option key={f.fecha} value={f.fecha}>{fechaLarga(f.fecha)}</option>)}</optgroup>
                ))}
              </select>
              <Externo href={escena(r.fechas.find((f) => f.fecha === despues).escenas[0])}>Origen de la foto del {fechaDia(despues)}</Externo>
            </div>
          </div>
        </section>

        <aside className="salud" aria-labelledby="salud-t">
          <div className="ancho">
            <div>
              <h2 id="salud-t">¿Puedo tocar o usar el agua?</h2>
              <p>Este sitio <strong>no lo sabe</strong>: una foto no dice si el agua es segura. Pregunta a las autoridades.</p>
            </div>
            <ul>{OFICIALES.map(([n, d, u]) => <li key={u}><Externo href={u}>{n}<span>{d}</span></Externo></li>)}</ul>
          </div>
        </aside>

        <section id="que-paso" className="ancho">
          <h2>Qué pasó, en tres momentos</h2>
          <ol className="momentos">
            {HITOS.map((h) => (
              <li key={h.fecha}>
                <time dateTime={h.fecha}>{fechaDia(h.fecha)}</time>
                <h3>{h.titulo}</h3>
                <p>{h.texto}</p>
                <Externo href={h.url}>Leer en {h.fuente}</Externo>
              </li>
            ))}
            <li>
              <time dateTime={r.verde ?? ultima}>{fechaDia(r.verde ?? ultima)}</time>
              {r.verde
                ? <><h3>El satélite ve el río</h3><p>Es la primera foto sin nubes desde que el agua se vio verde.</p></>
                : <><h3>Las nubes tapan el río</h3><p>{r.desdeVerde.length === 1 ? 'El satélite pasó, pero estaba nublado.' : `El satélite ya pasó ${r.desdeVerde.length} veces, siempre con nubes.`} Cuando haya una foto clara, aparecerá aquí.</p></>}
              <a href="#contenido">Ver las fotos</a>
            </li>
          </ol>
        </section>

        <section id="color" className="franja">
          <div className="ancho">
            <h2>¿El agua está más verde que otros años?</h2>
            <p className="grande">{masVerde ? 'Sí, en al menos una parte del río, en el último día sin nubes.' : 'No, en el último día sin nubes.'}{!r.verde && ' Pero todavía falta ver cómo está el agua desde el 19 de diciembre.'}</p>
            <ul className="colores">{r.medibles.map((t) => <Color key={t} nombre={NOMBRES[t]} l={r.ultimas[t]} />)}</ul>
          </div>
        </section>

        <section id="limites" className="ancho">
          <h2>Qué muestra y qué no</h2>
          <p className="grande">Muestra el color del río en los días sin nubes. Nada más.</p>
          <ul className="limites">{LIMITES.map(([t, x]) => <li key={t}><h3>{t}</h3><p>{x}</p></li>)}</ul>
          <details onToggle={(e) => e.currentTarget.open && setDetalle(true)}>
            <summary>Para especialistas: gráficos y todas las mediciones</summary>
            {detalle && <Suspense fallback={<p role="status">Cargando…</p>}><Detalle /></Suspense>}
          </details>
        </section>

        <Contacto />
      </main>
      <footer className="oscuro">
        <div className="ancho">
          <p><strong>No es un sitio oficial.</strong> Es una iniciativa personal de Luis Monsalve, libre y gratuita, a disposición del Estado de Chile y de quien la necesite.</p>
          <p>Contiene datos modificados de Copernicus Sentinel 2023-2026, obtenidos de <Externo href="https://earth-search.aws.element84.com/v1">Earth Search</Externo>. Las fotos se ampliaron y se oscureció lo que rodea al río; su color no se retocó por fecha. Ríos y mapa base: © <Externo href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</Externo>, <Externo href="https://openfreemap.org/">OpenFreeMap</Externo>.</p>
          <p>Busca fotos nuevas una vez al día hasta el {fechaLarga(r.hasta)}. <Externo href={REPO}>Método, código y datos</Externo>.</p>
        </div>
      </footer>
    </>
  )
}