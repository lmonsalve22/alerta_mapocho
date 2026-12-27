import { lazy, Suspense, useEffect, useState } from 'react'
import r from 'virtual:resumen'
import { INICIO, PARCIAL, VERDE, elegirPareja, escribirEnlace, fechaDia, fechaLarga, fotosIniciales, leerEnlace } from './calculos.js'
import { CORREO, HITOS, LIMITES, LUGARES, NOMBRES, OFICIALES, REPO, SITIO, origen } from './contenido.js'
import Comparador from './Comparador.jsx'
import Color from './Color.jsx'
import Compartir from './Compartir.jsx'
import LineaTiempo from './LineaTiempo.jsx'
import Lugares from './Lugares.jsx'
import Vistas from './Vistas.jsx'

const Detalle = lazy(() => import('./Detalle.jsx'))
const masVerde = r.medibles.some((t) => r.ultimas[t]?.lugar === 'sobre')
const ficha = (id) => r.fechas.find((f) => f.id === id)
const Externo = ({ href, children, ...p }) => <a href={href} target="_blank" rel="noopener" {...p}>{children}</a>

// La respuesta en una frase, según lo que se midió en la foto elegida.
function Respuesta({ foto: f, tramo, entero }) {
  const dia = fechaDia(f.fecha)
  if (f.visto[tramo] < PARCIAL && !(entero && f.color[tramo])) return <>El {dia} <strong>las nubes taparon el río.</strong> No se puede saber de qué color estaba el agua.</>
  if (tramo === 'san-francisco') return <><strong>Este río es muy angosto.</strong> Desde el espacio sirve para mirarlo, no para medir su color.</>
  const maipo = tramo === 'control-maipo'
  const falta = !maipo && f.actual && f.fecha > INICIO && f.fecha < VERDE && (r.verde || r.verdeLandsat
    ? ' El verde se vio después, el 19 de diciembre.'
    : ' El verde se vio el 19 de diciembre; desde entonces, sólo nubes.')
  if (f.landsat) return <>La foto del {dia} es de <strong>otro satélite, menos nítido.</strong> Sirve para mirar, no para medir el color.</>
  const c = f.color[tramo]
  if (!c || c === 'sin_comparacion') return <>El {dia} se alcanzó a ver <strong>muy poco del río</strong> para medir su color.</>
  return {
    dentro: <>El {dia} el agua tenía <strong>un color normal para la fecha.</strong>{falta}</>,
    sobre: <>El {dia} el agua estaba <strong>más verde que en otros años.</strong></>,
    bajo: <>El {dia} el agua estaba <strong>más café que en otros años.</strong>{falta}</>,
  }[c]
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

function ultimoMomento() {
  const { verde, verdeLandsat, desdeVerde } = r
  const dia = verde ?? verdeLandsat ?? desdeVerde.at(-1)
  return <>
    <time dateTime={dia}>{fechaDia(dia)}</time>
    {verde || verdeLandsat
      ? <><h3>El satélite ve el río</h3><p>Es la primera foto sin nubes desde que el agua se vio verde.{verdeLandsat && !verde && ' La tomó otro satélite, menos nítido: sirve para mirar, no para medir el color.'}</p></>
      : <><h3>Las nubes tapan el río</h3><p>{desdeVerde.length === 1 ? 'Un satélite pasó, pero estaba nublado.' : `Los satélites ya pasaron ${desdeVerde.length} veces, siempre con nubes.`} Cuando haya una foto clara, aparecerá aquí.</p></>}
    <a href="#contenido">Ver las fotos</a>
  </>
}

export default function App() {
  const [tramo, setTramo] = useState('centro')
  const [fotos, setFotos] = useState(() => fotosIniciales(r, 'centro'))
  const [vista, setVista] = useState('normal')
  const [lado, setLado] = useState('despues') // qué foto cambia la línea de tiempo
  const [lejos, setLejos] = useState(null) // mirando el río entero o un tramo completo: guarda la vista a la que se vuelve
  const [detalle, setDetalle] = useState(false)
  const [tocado, setTocado] = useState(false)
  const [antes, despues] = fotos.map(ficha)
  const enlace = escribirEnlace({ tramo, vista, fotos })

  useEffect(() => { // un enlace compartido abre el mismo lugar, las mismas fechas y la misma vista
    const e = leerEnlace(location.search, r)
    if (e.tramo) { setTramo(e.tramo); setFotos(e.fotos ?? fotosIniciales(r, e.tramo)) }
    if (e.vista) setVista(e.vista)
  }, [])
  useEffect(() => { if (tocado) history.replaceState(null, '', enlace + location.hash) }, [tocado, enlace])

  const con = (f) => (...a) => { setTocado(true); f(...a) }
  const irALugar = con((t) => {
    setLejos(null)
    if (t === tramo) return
    setTramo(t)
    setFotos(fotosIniciales(r, t))
  })
  const elegirFoto = con((id) => { const p = elegirPareja(fotos, lado, id); setFotos(p.fotos); setLado(p.lado) })
  const verEntero = con((si, porZoom) => { // de lejos el río sólo se distingue pintado
    if (si) { setLejos({ modo: 'todo', vista }); setVista('color') } else { if (!porZoom && lejos) setVista(lejos.vista); setLejos(null) }
  })
  const verColor = con((t) => {
    const { fecha, otro } = r.ultimas[t]
    setTramo(t)
    setLejos({ modo: 'tramo', vista: 'color' }) // la tarjeta habla del tramo completo, no sólo de la foto
    setFotos([otro ?? fotosIniciales(r, t)[0], fecha])
    setVista('color')
    document.getElementById('contenido').scrollIntoView()
  })

  return (
    <>
      <a className="saltar" href="#contenido">Saltar al contenido</a>
      <main id="contenido">
        <section className="visor oscuro">
          <header className="cabecera">
            <div>
              <p className="marca">Mapocho a la vista</p>
              <h1>¿Qué pasó con el río Mapocho?</h1>
            </div>
            <nav aria-label="Secciones"><a href="#que-paso">Qué pasó</a><a href="#color">Color del agua</a><a href="#limites">Qué muestra</a><a href="#contacto">Contacto</a></nav>
            <Compartir enlace={() => SITIO + enlace} />
          </header>
          <Comparador fotos={[antes, despues]} datos={r} nombre={NOMBRES[tramo]} lejos={lejos?.modo ?? null} {...{ tramo, vista, lado, origen }}
            alVista={con(setVista)} alLado={setLado} alLejos={verEntero} alLugar={irALugar} />
          <div className="panel">
            <div className="panel-vista">
              <Vistas vista={vista} alElegir={con(setVista)} />
              <p className="respuesta" aria-live="polite"><Respuesta foto={despues} tramo={tramo} entero={Boolean(lejos)} /></p>
            </div>
            <div className="panel-donde">
              <Lugares tramo={tramo} alElegir={irALugar} />
              <LineaTiempo datos={r} alElegir={elegirFoto} {...{ tramo, lado, fotos }} />
            </div>
          </div>
        </section>
        <p className="origen ancho">{LUGARES.find(([id]) => id === tramo)[2]} Origen de las fotos: {[antes, despues].map((f, i) => (
          <span key={f.id}>{i > 0 && ' y '}<Externo href={origen(f.escenas[0])}>{fechaDia(f.fecha)}</Externo></span>))}.</p>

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
            <li>{ultimoMomento()}</li>
          </ol>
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

        <section id="color" className="franja">
          <div className="ancho">
            <h2>¿El agua está más verde que otros años?</h2>
            <p className="grande">{masVerde ? 'Sí, en al menos una parte del río, en el último día sin nubes.' : 'No, en el último día sin nubes.'}{!r.verde && ' Pero todavía falta ver cómo está el agua desde el 19 de diciembre.'}</p>
            <ul className="colores">{r.medibles.map((t) => <Color key={t} nombre={NOMBRES[t]} l={r.ultimas[t]} alVer={() => verColor(t)} />)}</ul>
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
          <p>Contiene datos modificados de Copernicus Sentinel 2023-2026, obtenidos de <Externo href="https://earth-search.aws.element84.com/v1">Earth Search</Externo>. Las fotos marcadas «otro satélite» son de Landsat 8 y 9 (NASA y USGS), producto <Externo href="https://doi.org/10.5067/HLS/HLSL30.002">HLS</Externo>, obtenidas de <Externo href="https://planetarycomputer.microsoft.com/dataset/hls2-l30">Planetary Computer</Externo>. Las fotos se ampliaron; en la vista normal, su color no se retocó por fecha. Ríos y mapa base: © <Externo href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</Externo>, <Externo href="https://openfreemap.org/">OpenFreeMap</Externo>.</p>
          <p>Busca fotos nuevas una vez al día hasta el {fechaLarga(r.hasta)}. <Externo href={REPO}>Método, código y datos</Externo>.</p>
        </div>
      </footer>
    </>
  )
}