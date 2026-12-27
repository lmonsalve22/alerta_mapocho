// Cálculos puros sobre los datos publicados. Nada se rellena ni se interpola.
export const INICIO = '2026-11-25'
export const VERDE = '2026-12-19'
export const PARCIAL = 0.5 // bajo esto se avisa que se vio menos de la mitad del tramo

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const mes = (f) => MESES[+f.slice(5, 7) - 1]
export const fechaLarga = (f) => `${+f.slice(8)} de ${mes(f)} de ${f.slice(0, 4)}`
export const fechaCorta = (f) => `${+f.slice(8)} ${mes(f).slice(0, 3)} ${f.slice(0, 4)}`
export const fechaDia = (f) => `${+f.slice(8)} de ${mes(f)}${f < '2026-10' ? ` de ${f.slice(0, 4)}` : ''}`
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

// Compara una fecha (o la última bien vista) con el rango de años anteriores.
export function lectura(serie, tramo, fecha) {
  const p = puntos(serie, tramo, 'verde_rojo').filter((x) => x.despejado >= PARCIAL && (!fecha || x.fecha === fecha)).at(-1)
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

export const visto = (r, fecha, tramo) => r.fechas.find((f) => f.fecha === fecha)?.visto[tramo] ?? 0

// Últimas fotos claras de antes y de después del inicio de la emergencia. El mismo día no es ni antes ni después.
export function fotosIniciales(r, tramo) {
  const claras = r.fechas.filter((f) => f.actual && f.visto[tramo] >= 0.9)
  return [claras.filter((f) => f.fecha < INICIO).at(-1)?.fecha ?? null, claras.filter((f) => f.fecha > INICIO).at(-1)?.fecha ?? null]
}

// Lo justo para la portada: qué fotos hay, cuánto se ve el río en cada una y cómo salió su color.
export function resumir(meta, serie, fotos) {
  const tramos = meta.tramos.map((t) => t.id)
  const pasadas = meta.fechas.filter((f) => f.periodo === 'actual' && f.estado !== 'sin_cobertura')
  const corta = (l) => l && { fecha: l.p.fecha, valor: l.p.mediana, min: l.base?.min ?? null, max: l.base?.max ?? null, lugar: l.lugar }
  return {
    hasta: meta.hasta,
    rio: fotos.rio,
    centros: fotos.centros,
    esquinas: fotos.esquinas,
    cajas: meta.cajas,
    medibles: meta.tramos.filter((t) => t.medible && !t.control).map((t) => t.id),
    verde: imagenVerde(meta)?.fecha ?? null,
    desdeVerde: pasadas.filter((f) => f.fecha >= VERDE).map((f) => f.fecha),
    ultimas: Object.fromEntries(tramos.map((t) => [t, corta(lectura(serie, t))])),
    fechas: meta.fechas.filter((f) => Object.values(fotos.fechas[f.fecha] ?? {}).some((v) => v !== null)).map((f) => ({
      fecha: f.fecha,
      actual: f.periodo === 'actual',
      visto: Object.fromEntries(Object.entries(fotos.fechas[f.fecha]).filter(([, v]) => v !== null)),
      escenas: f.escenas.map((e) => e.id),
      mapa: tramos.filter((t) => f.imagenes[t]),
      color: f.periodo === 'actual' ? Object.fromEntries(tramos.map((t) => [t, lectura(serie, t, f.fecha)?.lugar]).filter(([, l]) => l)) : {},
    })),
  }
}