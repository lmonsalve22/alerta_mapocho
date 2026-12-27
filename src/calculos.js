// Cálculos puros sobre los datos publicados. Nada se rellena ni se interpola.
export const INICIO = '2026-11-25'
export const VERDE = '2026-12-19'
export const PARCIAL = 0.5 // bajo esto se avisa que se vio menos de la mitad del tramo

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const mes = (f) => MESES[+f.slice(5, 7) - 1]
export const fechaLarga = (f) => `${+f.slice(8)} de ${mes(f)} de ${f.slice(0, 4)}`
export const fechaCorta = (f) => `${+f.slice(8)} ${mes(f).slice(0, 3)} ${f.slice(0, 4)}`
export const numero = (v) => v.toFixed(2).replace('.', ',').replace('-', '−')

// Día dentro de la temporada (0 = 1 de octubre), igual para todos los años.
export function dia(f) {
  const [a, m, d] = f.split('-').map(Number)
  const inicio = m >= 10 ? a : a - 1
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(inicio, 9, 1)) / 864e5)
}

export const actuales = (serie) => serie.fechas.filter((f) => f.periodo === 'actual')

// Mínimo y máximo de los mismos meses en años anteriores. Sin datos, el mes no aparece.
export function rangoBase(serie, tramo, medida) {
  const r = {}
  for (const f of serie.fechas) {
    const v = f.periodo === 'base' && f.tramos[tramo]?.[medida]
    if (!v || f.tramos[tramo].despejado < PARCIAL) continue
    const k = f.fecha.slice(5, 7)
    r[k] ??= { mes: k, min: Infinity, max: -Infinity, n: 0 }
    r[k].min = Math.min(r[k].min, v.mediana)
    r[k].max = Math.max(r[k].max, v.mediana)
    r[k].n++
  }
  return r
}

export function puntos(serie, tramo, medida) {
  return actuales(serie)
    .filter((f) => f.tramos[tramo]?.[medida])
    .map((f) => ({ fecha: f.fecha, ...f.tramos[tramo][medida], n: f.tramos[tramo].n, despejado: f.tramos[tramo].despejado }))
}

// Compara la última fecha bien vista con el rango de años anteriores.
export function lectura(serie, tramo) {
  const p = puntos(serie, tramo, 'verde_rojo').filter((x) => x.despejado >= PARCIAL).at(-1)
  if (!p) return null
  const base = rangoBase(serie, tramo, 'verde_rojo')[p.fecha.slice(5, 7)]
  if (!base) return { p, base: null, lugar: 'sin_comparacion' }
  const c = (v) => Math.round(v * 100) // se compara lo mismo que se muestra: dos decimales
  return { p, base, lugar: c(p.mediana) > c(base.max) ? 'sobre' : c(p.mediana) < c(base.min) ? 'bajo' : 'dentro' }
}

// Primera imagen del Mapocho (no del río de control) bien vista desde el día del agua verde.
export function imagenVerde(meta) {
  const ids = meta.tramos.filter((t) => t.medible && !t.control).map((t) => t.id)
  return meta.fechas.find((f) => f.fecha >= VERDE && f.estado === 'con_datos' && ids.some((t) => f.despejado[t] >= PARCIAL)) ?? null
}

export const fechasConImagen = (meta, tramo) => meta.fechas.filter((f) => f.imagenes[tramo])

export function fechasIniciales(meta, tramo) {
  const buenas = fechasConImagen(meta, tramo).filter((f) => f.periodo === 'actual' && f.despejado[tramo] >= PARCIAL)
  const claras = (l) => l.filter((f) => f.despejado[tramo] >= 0.9).at(-1) ?? l.at(-1) // se prefiere un día bien despejado
  const antes = claras(buenas.filter((f) => f.fecha < INICIO))
  const despues = claras(buenas.filter((f) => f.fecha > INICIO))
  return [antes?.fecha ?? null, despues?.fecha ?? null]
}

// Hitos, imágenes útiles y tandas de pasadas con nubes, en orden.
export function relato(meta, hitos) {
  const ids = meta.tramos.filter((t) => t.medible && !t.control).map((t) => t.id)
  const filas = [
    ...hitos.map((h) => ({ tipo: 'hito', ...h })),
    ...meta.fechas.filter((f) => f.periodo === 'actual' && f.estado !== 'sin_cobertura')
      .map((f) => ({ tipo: Object.values(f.despejado).some((d) => d >= PARCIAL) ? 'imagen' : 'nubes', fecha: f.fecha, completa: ids.every((t) => f.despejado[t] >= PARCIAL) })),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.tipo === 'hito' ? -1 : 1))
  const sal = []
  for (const f of filas) {
    const u = sal.at(-1)
    if (f.tipo === 'nubes' && u?.tipo === 'nubes') u.fechas.push(f.fecha)
    else sal.push(f.tipo === 'nubes' ? { tipo: 'nubes', fecha: f.fecha, fechas: [f.fecha] } : f)
  }
  return sal
}
