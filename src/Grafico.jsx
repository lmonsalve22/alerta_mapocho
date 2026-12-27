import { useEffect, useRef, useState } from 'react'
import { INICIO, PARCIAL, VERDE, dia, fechaCorta, numero, puntos, rangoBase } from './calculos.js'

const ALTO = 270
const M = { arr: 34, der: 12, aba: 44, izq: 44 }
const NOMBRE_MES = { 10: 'oct', 11: 'nov', 12: 'dic', '01': 'ene', '02': 'feb', '03': 'mar' }
const ORDEN = ['10', '11', '12', '01', '02', '03']
const LARGO = { 10: 31, 11: 30, 12: 31, '01': 31, '02': 28, '03': 31 }
const inicioMes = (m) => ORDEN.slice(0, ORDEN.indexOf(m)).reduce((s, k) => s + LARGO[k], 0)

export default function Grafico({ serie, meta, tramo, control, medida, titulo }) {
  const caja = useRef(null)
  const [ancho, setAncho] = useState(640)
  const [activo, setActivo] = useState(null)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setAncho(Math.max(280, Math.round(e.contentRect.width))))
    o.observe(caja.current)
    return () => o.disconnect()
  }, [])

  const rio = puntos(serie, tramo, medida)
  const ctl = control ? puntos(serie, control, medida) : []
  const base = rangoBase(serie, tramo, medida)
  const pasadas = meta.fechas.filter((f) => f.periodo === 'actual' && f.estado !== 'sin_cobertura')
  const sinDato = pasadas.filter((f) => !rio.some((p) => p.fecha === f.fecha))
  const ultimo = pasadas.at(-1)?.fecha ?? '2026-12-31'
  const mesesVista = ORDEN.slice(0, Math.max(3, ORDEN.indexOf(ultimo.slice(5, 7)) + 1))
  const totalDias = mesesVista.reduce((s, k) => s + LARGO[k], 0)

  const valores = [...rio, ...ctl].flatMap((p) => [p.p25, p.p75]).concat(Object.values(base).flatMap((b) => [b.min, b.max]))
  if (!valores.length) return <p ref={caja} className="vacio">Sin datos suficientes para este tramo.</p>
  const bruto = [Math.min(...valores), Math.max(...valores)]
  const paso = [0.02, 0.05, 0.1, 0.2, 0.5, 1].find((p) => (bruto[1] - bruto[0]) / p <= 5) ?? 2
  const [y0, y1] = [Math.floor(bruto[0] / paso) * paso, Math.ceil(bruto[1] / paso) * paso]
  const marcas = Array.from({ length: Math.round((y1 - y0) / paso) + 1 }, (_, i) => y0 + i * paso)

  const X = (d) => M.izq + (d / totalDias) * (ancho - M.izq - M.der)
  const Y = (v) => M.arr + (1 - (v - y0) / (y1 - y0)) * (ALTO - M.arr - M.aba)
  const todos = [...ctl.map((p) => ({ ...p, serie: 'Río Maipo', c: true })), ...rio.map((p) => ({ ...p, serie: titulo }))]

  const elegir = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const [x, y] = [((e.clientX - r.left) / r.width) * ancho, ((e.clientY - r.top) / r.height) * ALTO]
    const cerca = todos.map((p) => [Math.hypot(X(dia(p.fecha)) - x, Y(p.mediana) - y), p]).sort((a, b) => a[0] - b[0])[0]
    setActivo(cerca && cerca[0] < 40 ? cerca[1] : null)
  }
  const hito = (f, texto, ancla) => (
    <g>
      <line x1={X(dia(f))} x2={X(dia(f))} y1={M.arr - 8} y2={ALTO - M.aba} className="g-hito" />
      <text x={X(dia(f)) + (ancla === 'end' ? 4 : -4)} y={M.arr - 14} textAnchor={ancla === 'end' ? 'end' : 'middle'} className="g-texto g-fuerte">{texto}</text>
    </g>
  )

  return (
    <figure className="grafico" ref={caja}>
      <svg viewBox={`0 0 ${ancho} ${ALTO}`} width="100%" height={ALTO} role="img"
        aria-label={`${titulo}: ${rio.length} fechas con datos en esta temporada. Los valores están en la tabla de abajo.`}
        onPointerMove={elegir} onPointerDown={elegir} onPointerLeave={(e) => e.pointerType === 'mouse' && setActivo(null)}>
        {marcas.map((v) => (
          <g key={v}>
            <line x1={M.izq} x2={ancho - M.der} y1={Y(v)} y2={Y(v)} className="g-grilla" />
            <text x={M.izq - 6} y={Y(v) + 4} textAnchor="end" className="g-texto">{numero(v)}</text>
          </g>
        ))}
        {mesesVista.map((m) => (
          <g key={m}>
            <text x={X(inicioMes(m) + LARGO[m] / 2)} y={ALTO - 8} textAnchor="middle" className="g-texto">{NOMBRE_MES[m]}</text>
            {base[m] && <rect x={X(inicioMes(m)) + 1} width={X(LARGO[m]) - X(0) - 2} y={Y(base[m].max) - 1} height={Math.max(3, Y(base[m].min) - Y(base[m].max) + 2)} rx="4" className="g-base" />}
          </g>
        ))}
        {hito(INICIO, '25 nov', 'middle')}
        {hito(VERDE, '19 dic', ancho < 420 && mesesVista.length === 3 ? 'middle' : 'middle')}
        {sinDato.map((f) => <path key={f.fecha} d={`M${X(dia(f.fecha)) - 3} ${ALTO - M.aba + 9}l6 6m0-6l-6 6`} className="g-nube" />)}
        {todos.map((p) => (
          <g key={p.serie + p.fecha} className={`${p.c ? 'g-control' : 'g-rio'}${p.despejado < PARCIAL ? ' g-parcial' : ''}`}>
            {!p.c && <line x1={X(dia(p.fecha))} x2={X(dia(p.fecha))} y1={Y(p.p25)} y2={Y(p.p75)} />}
            {p.c ? <rect x={X(dia(p.fecha)) - 4.5} y={Y(p.mediana) - 4.5} width="9" height="9" rx="1.5" transform={`rotate(45 ${X(dia(p.fecha))} ${Y(p.mediana)})`} />
              : <circle cx={X(dia(p.fecha))} cy={Y(p.mediana)} r="6" />}
          </g>
        ))}
        {activo && <circle cx={X(dia(activo.fecha))} cy={Y(activo.mediana)} r="11" className="g-activo" />}
      </svg>
      <p className="grafico-detalle" aria-live="polite">
        {activo
          ? <><strong>{fechaCorta(activo.fecha)}</strong> · {activo.serie}: <strong>{numero(activo.mediana)}</strong>{activo.despejado < PARCIAL && ' · se vio menos de la mitad del tramo'}</>
          : 'Toca un punto para ver su valor.'}
      </p>
      <details>
        <summary>Ver los números en una tabla</summary>
        <div className="tabla">
          <table>
            <thead><tr><th scope="col">Fecha</th><th scope="col">Valor</th><th scope="col">Mitad central</th><th scope="col">Cuadritos de agua</th></tr></thead>
            <tbody>
              {pasadas.map((f) => {
                const p = rio.find((x) => x.fecha === f.fecha)
                return (
                  <tr key={f.fecha}>
                    <th scope="row">{fechaCorta(f.fecha)}</th>
                    {p ? <><td>{numero(p.mediana)}</td><td>{numero(p.p25)} a {numero(p.p75)}</td><td>{p.n.toLocaleString('es-CL')}{p.despejado < PARCIAL ? ' (parcial)' : ''}</td></>
                      : <td colSpan="3">Sin datos suficientes</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
