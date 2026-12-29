// Cálculos puros sobre los datos publicados. Nada se rellena ni se interpola.
export const INICIO = '2026-11-25'
export const VERDE = '2026-12-19'
export const PARCIAL = 0.5 // bajo esto se avisa que se vio menos de la mitad del tramo

export const CLARA = 0.9 // parte del río que tiene que verse para mostrar una foto
export const CIELO = 0.98 // y parte de la foto completa sin nubes ni sombras

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const mes = (f) => MESES[+f.slice(5, 7) - 1]
export const fechaLarga = (f) => `${+f.slice(8)} de ${mes(f)} de ${f.slice(0, 4)}`
export const fechaCorta = (f) => `${+f.slice(8)} ${mes(f).slice(0, 3)} ${f.slice(0, 4)}`
export const fechaBreve = (f) => (f.actual ? fechaCorta(f.fecha).slice(0, -5) : fechaCorta(f.fecha))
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

// Pareja de fotos con que parte cada lugar: la última clara de antes y la última clara de después del inicio
// de la emergencia. El mismo día no es ni antes ni después. Landsat sólo se usa si es el único que vio el agua verde.
export function fotosIniciales(r, tramo) {
  const claras = r.fechas.filter((f) => f.actual && f.visto[tramo] >= CLARA)
  const propias = claras.filter((f) => !f.landsat)
  const despues = propias.filter((f) => f.fecha > INICIO).at(-1)
  const verde = claras.filter((f) => f.landsat && f.fecha >= VERDE).at(-1)
  return [propias.filter((f) => f.fecha < INICIO).at(-1)?.id ?? null, (despues?.fecha >= VERDE ? despues : verde ?? despues)?.id ?? null]
}

// Las fechas de un «video»: sólo fotos de esta temporada con el color medido, en orden. Con menos de dos no hay cambio que ver.
export function cuadros(r, tramo) {
  const l = r.partes[tramo] ? r.fechas.filter((f) => f.actual && f.cinta && f.visto[tramo] !== undefined) : []
  return l.length > 1 ? l : []
}

// Una foto se muestra sólo si se ve el río y además está limpio todo lo que lo rodea.
export const seMuestra = (fotos, fecha, tramo) => fotos.fechas[fecha]?.[tramo] >= CLARA && fotos.cielo?.[fecha]?.[tramo] >= CIELO

// Con qué día de otro año se muestra la última medición: mismo mes, sin nubes y con al menos la mitad del agua a la vista.
// Gana el día más parecido y, si hay empate, el que tiene más agua. El color no influye en la elección.
export function diaParecido(serie, fotos, tramo, p) {
  const lejos = (f) => Math.abs(dia(f.fecha) - dia(p.fecha))
  const agua = (f) => f.tramos[tramo].n
  return serie.fechas
    .filter((f) => f.periodo === 'base' && f.fecha.slice(5, 7) === p.fecha.slice(5, 7) && f.tramos[tramo]?.despejado >= 0.9 && agua(f) >= p.n / 2 && seMuestra(fotos, f.fecha, tramo))
    .sort((a, b) => lejos(a) - lejos(b) || agua(b) - agua(a))[0]?.fecha ?? null
}

// Al elegir una foto, la más antigua queda siempre como «antes» y el lado activo sigue a la foto elegida.
export function elegirPareja([a, d], lado, id) {
  if (id === a || id === d) return { fotos: [a, d], lado: id === a ? 'antes' : 'despues' }
  const fotos = (lado === 'antes' ? [id, d] : [a, id]).sort()
  return { fotos, lado: fotos[0] === id ? 'antes' : 'despues' }
}

export const VISTAS = ['normal', 'agua', 'color']

// Un enlace compartido se revisa entero: lo que no existe se ignora y se usa lo de siempre.
export function leerEnlace(busqueda, r) {
  const q = new URLSearchParams(busqueda)
  const tramo = Object.hasOwn(r.centros, q.get('lugar')) ? q.get('lugar') : null
  const vista = VISTAS.includes(q.get('vista')) ? q.get('vista') : null
  const foto = (k) => tramo && (r.fechas.find((f) => f.id === q.get(k) && f.visto[tramo] !== undefined)?.id ?? null)
  const fotos = [foto('antes'), foto('despues')]
  return { tramo, vista, fotos: fotos[0] && fotos[1] && fotos[0] !== fotos[1] ? fotos.sort() : null }
}
export const escribirEnlace = ({ tramo, vista, fotos }) => `?${new URLSearchParams({ lugar: tramo, antes: fotos[0], despues: fotos[1], vista })}`

// Color exagerado: verde/rojo por 100, siempre con la misma escala para todas las fechas. El centro es la mediana
// de las partes del Mapocho entre octubre y diciembre de 2023 a 2025; los extremos dejan afuera menos del 1 %.
export const ESCALA = [70, 83, 110]
export const TONOS = [[143, 74, 20], [240, 234, 218], [0, 148, 131]] // se distinguen también con daltonismo
export function tono(v) {
  const [a, m, b] = ESCALA
  const [x, y, k] = v < m ? [TONOS[0], TONOS[1], (v - a) / (m - a)] : [TONOS[1], TONOS[2], (v - m) / (b - m)]
  const c = Math.min(1, Math.max(0, k))
  return `rgb(${x.map((n, i) => Math.round(n + (y[i] - n) * c)).join(' ')})`
}

// Por qué una foto no muestra lo que pide la vista. `cinta` es undefined mientras carga y null si falló.
export function aviso({ foto, tramo, vista, cinta, partes }) {
  if (vista === 'normal') return null
  if (vista === 'agua') return foto.agua.includes(tramo) ? null : 'El río es tan angosto aquí que no se distingue el agua'
  if (!partes) return 'Este río es muy angosto para medir su color'
  if (foto.landsat) return 'Esta foto es de otro satélite y no sirve para medir el color'
  if (!foto.cinta) return 'Se vio muy poca agua para medir su color'
  if (cinta === undefined) return null
  if (cinta === null) return 'No se pudo cargar el color. Revisa tu conexión.'
  return partes.some(([i]) => cinta[tramo].v[i] !== null) ? null : 'Se vio muy poca agua para medir su color'
}

// Lo justo para la portada: qué fotos claras hay y cómo salió el color del río. Las nubladas no llegan al sitio.
export function resumir(meta, serie, fotos, landsat = { fechas: {} }) {
  const algo = (f) => Object.keys(f.visto).length > 0
  const tramos = meta.tramos.map((t) => t.id)
  const medibles = meta.tramos.filter((t) => t.medible && !t.control).map((t) => t.id)
  const pasadas = meta.fechas.filter((f) => f.periodo === 'actual' && f.estado !== 'sin_cobertura')
  const corta = (l, t) => l && { otro: diaParecido(serie, fotos, t, l.p), fecha: l.p.fecha, valor: l.p.mediana, min: l.base?.min ?? null, max: l.base?.max ?? null, lugar: l.lugar }
  const propias = meta.fechas.map((f) => ({
    id: f.fecha,
    fecha: f.fecha,
    actual: f.periodo === 'actual',
    visto: Object.fromEntries(Object.entries(fotos.fechas[f.fecha] ?? {}).filter(([t]) => seMuestra(fotos, f.fecha, t))),
    escenas: (f.escenas ?? []).map((e) => e.id),
    mapa: tramos.filter((t) => f.imagenes?.[t]),
    agua: Object.keys(f.agua ?? {}),
    cinta: f.estado === 'con_datos',
    color: f.periodo === 'actual' ? Object.fromEntries(tramos.map((t) => [t, lectura(serie, t, f.fecha)?.lugar]).filter(([, l]) => l)) : {},
  })).filter(algo)
  // La última medición que se anuncia siempre tiene una foto clara que mostrar.
  const ultima = (t) => propias.filter((f) => f.actual && f.visto[t] !== undefined).map((f) => lectura(serie, t, f.fecha)).filter(Boolean).at(-1) ?? null
  // De Landsat van sólo las fotos: nunca un color medido.
  const otras = Object.entries(landsat.fechas).filter(([, f]) => f.visto).map(([fecha, f]) => ({
    id: `${fecha}L`, fecha, landsat: true, actual: true, visto: f.visto, escenas: f.escenas.map((e) => e.id), mapa: [], agua: f.agua, cinta: false, color: {},
  }))
  const verde = imagenVerde(meta)?.fecha ?? null
  // Landsat es borroso: se muestra sólo donde es el único que ha visto el río desde el agua verde.
  const falta = (t) => !propias.some((f) => f.fecha >= VERDE && f.visto[t] !== undefined)
  const borrosas = otras.map((f) => ({ ...f, visto: Object.fromEntries(Object.entries(f.visto).filter(([t, v]) => f.fecha >= VERDE && v >= CLARA && falta(t))) })).filter(algo)
  return {
    hasta: meta.hasta,
    rio: fotos.rio,
    partes: fotos.partes,
    centros: fotos.centros,
    esquinas: fotos.esquinas,
    cajas: meta.cajas,
    medibles,
    verde,
    verdeLandsat: verde ? null : otras.find((f) => f.fecha >= VERDE && medibles.some((t) => f.visto[t] >= PARCIAL))?.fecha ?? null,
    desdeVerde: [...pasadas.map((f) => f.fecha), ...otras.map((f) => f.fecha)].filter((f) => f >= VERDE).sort(),
    ultimas: Object.fromEntries(tramos.map((t) => [t, corta(ultima(t), t)])),
    fechas: [...propias, ...borrosas].sort((a, b) => (a.id < b.id ? -1 : 1)),
  }
}
