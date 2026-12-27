import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { meta, serie } from 'virtual:datos'
import { INICIO, PARCIAL, VERDE, fechaCorta, fechaLarga, fechasConImagen, fechasIniciales, imagenVerde, lectura, mes, numero, relato } from './calculos.js'
import { CORREO, DONDE, HITOS, LIMITES, NOMBRES, OFICIALES, REPO } from './contenido.js'
import Grafico from './Grafico.jsx'

const Mapa = lazy(() => import('./Mapa.jsx'))
const verde = imagenVerde(meta)
const control = meta.tramos.find((t) => t.control).id
const delMapocho = meta.tramos.filter((t) => t.medible && !t.control)
const ultimaPasada = meta.fechas.filter((f) => f.periodo === 'actual' && f.estado !== 'sin_cobertura').at(-1)
const Externo = ({ href, children }) => <a href={href} target="_blank" rel="noopener">{children}</a>

function Lectura({ tramo }) {
  const l = lectura(serie, tramo)
  if (!l) return <p>Todavía no hay una fecha con datos suficientes.</p>
  const { p, base, lugar } = l
  return (
    <p>
      El {fechaLarga(p.fecha)} el valor fue <strong>{numero(p.mediana)}</strong>.{' '}
      {lugar === 'sin_comparacion'
        ? 'No hay datos de años anteriores para comparar ese mes.'
        : <>En {mes(p.fecha)} de otros años estuvo entre {numero(base.min)} y {numero(base.max)}. {{
            dentro: <strong>Está dentro de lo ya visto.</strong>,
            sobre: <strong>Está más hacia el verde que en esos años.</strong>,
            bajo: <strong>Está más hacia el café que en esos años.</strong>,
          }[lugar]}</>}
    </p>
  )
}

function Relato({ alElegir }) {
  const todo = relato(meta, HITOS)
  // Lo anterior a la última imagen clara previa a la emergencia queda plegado: lo importante va primero.
  const corte = todo.findLastIndex((r) => r.tipo === 'imagen' && r.completa && r.fecha < INICIO)
  return (
    <>
      {corte > 0 && <details className="relato-antes">
        <summary>Ver las pasadas del satélite antes de esta emergencia</summary>
        <Pasos filas={todo.slice(0, corte)} alElegir={alElegir} />
      </details>}
      <Pasos filas={todo.slice(Math.max(corte, 0))} alElegir={alElegir} />
    </>
  )
}

function Pasos({ filas, alElegir }) {
  return (
    <ol className="relato">
      {filas.map((r) => (
        <li key={r.tipo + r.fecha} className={`relato-${r.tipo}`}>
          {r.tipo === 'hito' && <>
            <time dateTime={r.fecha}>{fechaLarga(r.fecha)}</time>
            <h3>{r.titulo}</h3>
            <p>{r.texto} <Externo href={r.url}>Fuente: {r.fuente}</Externo></p>
          </>}
          {r.tipo === 'imagen' && <>
            <p><time dateTime={r.fecha}>{fechaLarga(r.fecha)}</time>: {r.completa ? 'el satélite vio el río despejado.' : 'el satélite vio sólo una parte del río, por las nubes.'}</p>
            <button type="button" className="enlace" onClick={() => alElegir(r.fecha)}>Ver esta imagen<span className="oculto"> del {fechaLarga(r.fecha)}</span></button>
          </>}
          {r.tipo === 'nubes' && <p>{r.fechas.length === 1
            ? <>{fechaCorta(r.fecha)}: las nubes taparon el río.</>
            : <>{fechaCorta(r.fechas[0])} al {fechaCorta(r.fechas.at(-1))}: el satélite pasó {r.fechas.length} veces, pero las nubes taparon el río.</>}</p>}
        </li>
      ))}
    </ol>
  )
}

function Fecha({ id, etiqueta, valor, opciones, alCambiar }) {
  const grupo = (g) => opciones.filter((f) => f.periodo === g).reverse()
  const op = (f, t) => <option key={f.fecha} value={f.fecha}>{fechaLarga(f.fecha)}{t}</option>
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <select id={id} value={valor ?? ''} onChange={(e) => alCambiar(e.target.value)}>
        {!valor && <option value="">Sin imagen disponible</option>}
        <optgroup label="Esta temporada">{grupo('actual').map((f) => op(f, ''))}</optgroup>
        <optgroup label="Años anteriores">{grupo('base').map((f) => op(f, ''))}</optgroup>
      </select>
    </div>
  )
}

function Origen({ titulo, ficha, tramo }) {
  if (!ficha) return null
  return (
    <div>
      <dt>{titulo}: {fechaLarga(ficha.fecha)}{ficha.despejado[tramo] < PARCIAL && ' (con muchas nubes)'}</dt>
      {ficha.escenas.map((e) => <dd key={e.id}><Externo href={e.url}>{e.id}</Externo></dd>)}
    </div>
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
    <section id="contacto" className="contacto">
      <h2>Contacto</h2>
      <p>¿Viste un error, tienes una idea o quieres usar esta herramienta? Escríbeme. Es libre y gratuita.</p>
      <p className="correo">{CORREO}</p>
      <div className="botones">
        <a className="boton" href={`mailto:${CORREO}?subject=${encodeURIComponent('Consulta sobre el visor del río Mapocho')}`}>Escribir un correo</a>
        <button type="button" className="boton-suave" onClick={copiar}>Copiar la dirección</button>
      </div>
      <p role="status" className="estado">{copiado}</p>
    </section>
  )
}

export default function App() {
  const [tramo, setTramo] = useState('centro')
  const [[antes, despues], setFechas] = useState(() => fechasIniciales(meta, 'centro'))
  const [medida, setMedida] = useState('verde_rojo')
  const [verMapa, setVerMapa] = useState(false)
  const zona = useRef(null)
  const ficha = (f) => meta.fechas.find((x) => x.fecha === f)
  const opciones = fechasConImagen(meta, tramo)

  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVerMapa(true); o.disconnect() } }, { rootMargin: '400px' })
    o.observe(zona.current)
    return () => o.disconnect()
  }, [])

  const elegirDesdeRelato = (f) => {
    let t = tramo
    if ((ficha(f).despejado[t] ?? 0) < PARCIAL) {
      t = meta.tramos.map((x) => x.id).find((x) => ficha(f).imagenes[x] && ficha(f).despejado[x] >= PARCIAL) ?? t
      setTramo(t)
    }
    setFechas(([a]) => (f < INICIO ? [f, despues] : [a, f]))
    document.getElementById('comparar').scrollIntoView()
  }

  return (
    <>
      <a className="saltar" href="#contenido">Saltar al contenido</a>
      <header className="cabecera">
        <a className="marca" href="#contenido">Mapocho a la vista</a>
        <nav aria-label="Secciones">
          <a href="#que-paso">Qué pasó</a><a href="#comparar">Comparar</a><a href="#graficos">Gráficos</a><a href="#contacto">Contacto</a>
        </nav>
      </header>
      <main id="contenido">
        <section className="portada">
          <h1>¿Qué pasó con el río Mapocho, y cuándo?</h1>
          <p className="bajada">En diciembre de 2026 el agua se vio verde. Aquí puedes mirar el río desde el espacio, antes y después, con imágenes satelitales gratuitas.</p>
          <div className="avisos">
            <div className="aviso aviso-estado">
              <h2>{verde ? 'Ya hay una imagen del río después del 19 de diciembre' : 'Aún no hay una imagen despejada del agua verde'}</h2>
              <p>{verde
                ? <>El satélite vio el río el {fechaLarga(verde.fecha)}. Compárala con las fechas anteriores.</>
                : <>Desde el 19 de diciembre las nubes han tapado el río cada vez que pasó el satélite. La última pasada fue el {fechaLarga(ultimaPasada.fecha)}. Apenas haya una imagen útil, aparecerá aquí.</>}</p>
            </div>
            <div className="aviso aviso-salud">
              <h2>Este sitio no dice si el agua es segura</h2>
              <p>Para saber si puedes tocarla, regar o beberla, sigue sólo a las <a href="#oficiales">autoridades oficiales</a>.</p>
            </div>
          </div>
          <a className="boton" href="#comparar">Comparar antes y después</a>
        </section>

        <section id="que-paso">
          <h2>Qué pasó y cuándo</h2>
          <p>Los hechos informados y los días en que el satélite pudo ver el río.</p>
          <Relato alElegir={elegirDesdeRelato} />
        </section>

        <section id="comparar">
          <h2>Antes y después</h2>
          <p>Elige una parte del río y dos fechas. Luego mueve la cortina con el dedo o el mouse.</p>
          <fieldset className="tramos">
            <legend>Parte del río</legend>
            {meta.tramos.map((t) => (
              <label key={t.id} className={t.id === tramo ? 'elegido' : ''}>
                <input type="radio" name="tramo" value={t.id} checked={t.id === tramo} onChange={() => { setTramo(t.id); setFechas(fechasIniciales(meta, t.id)) }} />
                {NOMBRES[t.id]}
              </label>
            ))}
          </fieldset>
          <p className="donde">{DONDE[tramo]}</p>
          <div className="fechas">
            <Fecha id="f-antes" etiqueta="Antes (izquierda)" valor={antes} opciones={opciones} alCambiar={(v) => setFechas([v, despues])} />
            <Fecha id="f-despues" etiqueta="Después (derecha)" valor={despues} opciones={opciones} alCambiar={(v) => setFechas([antes, v])} />
          </div>
          <div ref={zona} className="mapa-zona">
            {verMapa && <Suspense fallback={<p className="mapa-aviso" role="status">Cargando el mapa…</p>}>
              <Mapa izquierda={ficha(antes)} derecha={ficha(despues)} tramo={tramo} cajas={meta.cajas} />
            </Suspense>}
          </div>
          <p className="ayuda">El río va entre las dos líneas blancas. Toca el mapa para ver la fecha y el origen de cada imagen.</p>
          <dl className="origen">
            <Origen titulo="Izquierda" ficha={ficha(antes)} tramo={tramo} />
            <Origen titulo="Derecha" ficha={ficha(despues)} tramo={tramo} />
          </dl>
        </section>

        <section id="graficos">
          <h2>¿El color es distinto al de otros años?</h2>
          <p>Medimos cuánta luz verde y cuánta luz roja devuelve el agua. <strong>Más arriba: más verde. Más abajo: más café.</strong></p>
          <ul className="leyenda">
            <li><i className="l-rio" />Mapocho, esta temporada</li>
            <li><i className="l-parcial" />Se vio menos de la mitad</li>
            <li><i className="l-control" />Río Maipo, para comparar</li>
            <li><i className="l-base" />Lo visto entre 2023 y 2025</li>
            <li><i className="l-nube">×</i>Pasó el satélite, sin datos suficientes</li>
          </ul>
          {delMapocho.map((t) => (
            <article key={t.id} className="tarjeta">
              <h3>{t.nombre}</h3>
              <Lectura tramo={t.id} />
              <Grafico serie={serie} meta={meta} tramo={t.id} control={control} medida={medida} titulo={NOMBRES[t.id]} />
            </article>
          ))}
          <p className="ayuda">El río San Francisco no tiene gráfico: es muy angosto y la medición mezcla agua con orilla.</p>
          <details className="avanzado" onToggle={(e) => !e.currentTarget.open && setMedida('verde_rojo')}>
            <summary>Para quienes quieren más detalle</summary>
            <p>Puedes cambiar la medida que muestran los gráficos.</p>
            <fieldset className="tramos">
              <legend>Medida</legend>
              {[['verde_rojo', 'Verde / rojo'], ['ndti', 'Turbidez (NDTI)'], ['ndci', 'Posibles algas (NDCI)']].map(([k, n]) => (
                <label key={k} className={k === medida ? 'elegido' : ''}><input type="radio" name="medida" checked={k === medida} onChange={() => setMedida(k)} />{n}</label>
              ))}
            </fieldset>
            <p><strong>NDTI no es una segunda prueba.</strong> Usa los mismos dos colores que verde/rojo, pero al revés: cuando uno sube, el otro baja. NDCI ayuda a sospechar si el verde podría venir de algas.</p>
          </details>
        </section>

        <section id="limites">
          <h2>Qué muestra y qué no</h2>
          <p>Muestra el <strong>color</strong> del río en los días sin nubes. Nada más.</p>
          <ul className="limites">{LIMITES.map(([t, x]) => <li key={t}><h3>{t}</h3><p>{x}</p></li>)}</ul>
          <h3 id="oficiales">¿Dónde informarse sobre la salud y la emergencia?</h3>
          <ul className="oficiales">{OFICIALES.map(([n, d, u]) => <li key={u}><Externo href={u}>{n}</Externo><span>{d}</span></li>)}</ul>
        </section>

        <Contacto />
      </main>
      <footer>
        <p><strong>No es un sitio oficial.</strong> Es una iniciativa personal de Luis Monsalve, libre y gratuita, a disposición del Estado de Chile y de quien la necesite.</p>
        <p>Contiene datos modificados de Copernicus Sentinel 2023-2026, obtenidos de <Externo href="https://earth-search.aws.element84.com/v1">Earth Search</Externo>. Ríos y mapa base: © <Externo href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</Externo>, <Externo href="https://openfreemap.org/">OpenFreeMap</Externo>.</p>
        <p>El sitio busca imágenes nuevas cada 3 días hasta el {fechaLarga(meta.hasta)}. <Externo href={REPO}>Método, código y datos</Externo>.</p>
      </footer>
    </>
  )
}
