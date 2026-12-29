// Casos de prueba de la lógica; estos números nunca se publican.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { ESCALA, aviso, cuadros, dia, diaParecido, elegirPareja, escribirEnlace, fechaDia, fechaLarga, fotosIniciales, imagenVerde, lectura, leerEnlace, rangoBase, resumir, tono } from './calculos.js'
import { duenoDeRueda } from './rueda.js'

const v = (m) => ({ p25: m, mediana: m, p75: m })
const fila = (fecha, periodo, m, despejado = 1) => ({ fecha, periodo, tramos: { x: { n: 50, despejado, verde_rojo: m === null ? null : v(m) } } })
const ficha = (fecha, estado, d) => ({ fecha, periodo: 'actual', estado, despejado: { x: d, c: 1 }, imagenes: estado === 'con_datos' ? { x: 'i' } : {} })
const tramos = [{ id: 'x', medible: true, control: false }, { id: 'c', medible: true, control: true }]

test('el día de temporada calza entre años y cruza el año nuevo', () => {
  assert.equal(dia('2026-10-01'), 0)
  assert.equal(dia('2027-01-01'), 92)
  assert.equal(dia('2023-11-25'), dia('2026-11-25'))
  assert.equal(fechaLarga('2026-12-09'), '9 de diciembre de 2026')
})

test('el rango base ignora 2026, los vacíos y lo visto a medias', () => {
  const s = { fechas: [fila('2023-11-01', 'base', 0.7), fila('2024-11-01', 'base', 0.9), fila('2024-11-09', 'base', 5, 0.2),
    fila('2025-11-01', 'base', null), fila('2026-11-28', 'actual', 1)] }
  assert.deepEqual(rangoBase(s, 'x', 'verde_rojo'), { 11: { mes: '11', min: 0.7, max: 0.9, n: 2 } })
  assert.equal(lectura(s, 'x').lugar, 'sobre')
})

test('una diferencia que no se alcanza a mostrar no cuenta como cambio', () => {
  const s = (m) => ({ fechas: [fila('2023-11-29', 'base', 0.791), fila('2026-11-28', 'actual', m)] })
  assert.equal(lectura(s(0.788), 'x').lugar, 'dentro')
  assert.equal(lectura(s(0.77), 'x').lugar, 'bajo')
})

test('sin años anteriores no se afirma nada', () => {
  assert.equal(lectura({ fechas: [fila('2026-11-28', 'actual', 1)] }, 'x').lugar, 'sin_comparacion')
  assert.equal(lectura({ fechas: [] }, 'x'), null)
})

test('una imagen que sólo muestra el control no cuenta como imagen del agua verde', () => {
  assert.equal(imagenVerde({ tramos, fechas: [ficha('2026-12-28', 'con_datos', 0.1)] }), null)
  assert.equal(imagenVerde({ tramos, fechas: [ficha('2026-12-28', 'con_datos', 0.9)] }).fecha, '2026-12-28')
})

const conFoto = (id, x, actual = true) => ({ id, fecha: id.slice(0, 10), landsat: id.endsWith('L'), actual, visto: { x }, agua: ['x'], cinta: !id.endsWith('L') })

test('el día del inicio no es ni antes ni después', () => {
  const fechas = ['2026-11-13', '2026-11-25', '2026-11-28'].map((f) => conFoto(f, 1))
  assert.deepEqual(fotosIniciales({ fechas }, 'x'), ['2026-11-13', '2026-11-28'])
  assert.deepEqual(fotosIniciales({ fechas: fechas.slice(1, 2) }, 'x'), [null, null])
})

test('la portada no parte con una foto nublada ni de otro año', () => {
  const fechas = [conFoto('2025-11-10', 1, false), conFoto('2026-11-13', 1), conFoto('2026-11-20', 0.6), conFoto('2026-11-28', 1), conFoto('2026-12-23', 0)]
  assert.deepEqual(fotosIniciales({ fechas }, 'x'), ['2026-11-13', '2026-11-28'])
})

test('el resumen bota las nubladas y lo no cubierto, pero cuenta que el satélite pasó', () => {
  const nub = { ...ficha('2026-12-23', 'nublado', 0), escenas: [{ id: 'S2' }] }
  const fuera = { ...ficha('2026-12-25', 'sin_cobertura', 0), escenas: [] }
  const s = resumir({ hasta: '2027-03-31', cajas: {}, tramos, fechas: [nub, fuera] }, { fechas: [] }, { rio: {}, fechas: { '2026-12-23': { x: 0, c: null } } })
  assert.deepEqual(s.fechas, [])
  assert.deepEqual(s.desdeVerde, ['2026-12-23'])
  assert.equal(s.verde, null)
  assert.equal(s.ultimas.x, null)
})

test('las fechas de otros años dicen el año', () => {
  assert.equal(fechaDia('2026-11-28'), '28 de noviembre')
  assert.equal(fechaDia('2025-11-28'), '28 de noviembre de 2025')
})

test('la rueda hace zoom en el mapa sin teclas y nunca deja atrapada la página', () => {
  const mapa = { abierto: true, alFondo: false, arriba: true, visible: 1 }
  assert.equal(duenoDeRueda({ ...mapa, baja: false }), 'mapa')
  assert.equal(duenoDeRueda({ ...mapa, baja: true }), 'mapa')
  assert.equal(duenoDeRueda({ ...mapa, baja: true, alFondo: true }), 'pagina')
  assert.equal(duenoDeRueda({ ...mapa, baja: false, alFondo: true }), 'mapa')
  assert.equal(duenoDeRueda({ ...mapa, baja: false, visible: 0.3 }), 'pagina')
  const fotos = { abierto: false, visible: 1 }
  assert.equal(duenoDeRueda({ ...fotos, baja: false, arriba: true }), 'mapa')
  assert.equal(duenoDeRueda({ ...fotos, baja: true, arriba: true }), 'pagina')
  assert.equal(duenoDeRueda({ ...fotos, baja: false, arriba: false }), 'pagina')
})

const otra = (x) => ({ visto: { x }, agua: ['x'], escenas: [{ id: 'HLS' }], revisados: ['HLS'] })
const resumen = (fichas, landsat) => resumir({ hasta: '', cajas: {}, tramos, fechas: fichas.map((f) => ({ ...f, escenas: [{ id: 'S2' }] })) }, { fechas: [] },
  { fechas: Object.fromEntries(fichas.map((f) => [f.fecha, { x: f.despejado.x }])), cielo: Object.fromEntries(fichas.map((f) => [f.fecha, { x: f.cielo ?? 1 }])) }, { fechas: landsat })

test('una foto se muestra sólo si se ve el río y también lo que lo rodea', () => {
  const con = (d, cielo) => resumen([{ ...ficha('2026-12-28', 'con_datos', d), cielo }], {}).fechas.length
  assert.deepEqual([con(1, 1), con(0.9, 0.98), con(0.89, 1), con(1, 0.938)], [1, 1, 0, 0]) // 0,938: Lo Barnechea el 29-10-2026
})

test('con los datos publicados, no llega ninguna foto nublada y toda medición anunciada tiene su foto', () => {
  const leer = (a) => JSON.parse(readFileSync(new URL(`../public/data/${a}.json`, import.meta.url), 'utf8'))
  const fotos = leer('fotos'), r = resumir(leer('metadata'), leer('series'), fotos, leer('landsat'))
  const hay = (fecha, t) => r.fechas.some((f) => f.fecha === fecha && f.visto[t] !== undefined)
  assert.ok(!hay('2026-10-29', 'lo-barnechea') && !hay('2026-10-24', 'aguas-abajo') && !hay('2026-10-09', 'control-maipo'))
  for (const t of Object.keys(r.centros)) {
    assert.ok(fotosIniciales(r, t).every(Boolean), t)
    if (r.ultimas[t]) assert.ok(hay(r.ultimas[t].fecha, t), t)
  }
})

test('el video pasa en orden sólo fotos de esta temporada con color medido', () => {
  const fechas = [conFoto('2025-11-10', 1, false), conFoto('2026-11-13', 1), conFoto('2026-12-20L', 1), conFoto('2026-12-28', 1)]
  assert.deepEqual(cuadros({ partes: { x: [] }, fechas }, 'x').map((f) => f.id), ['2026-11-13', '2026-12-28'])
  assert.deepEqual(cuadros({ partes: { x: [] }, fechas: fechas.slice(0, 2) }, 'x'), [])
  assert.deepEqual(cuadros({ partes: {}, fechas }, 'x'), []) // río muy angosto para medirlo
})

test('Landsat se muestra sólo donde nadie más vio el agua verde, y nunca trae color medido', () => {
  const s = resumen([ficha('2026-12-28', 'con_datos', 1)], { '2026-12-28': otra(1), '2026-12-29': { revisados: ['HLS'] } })
  assert.deepEqual(s.fechas.map((f) => f.id), ['2026-12-28'])
  const [l, ...mas] = resumen([ficha('2026-12-23', 'nublado', 0)], { '2026-11-26': otra(1), '2026-12-20': otra(0.6), '2026-12-28': otra(1) }).fechas
  assert.deepEqual([l.id, l.landsat, l.color, l.cinta, l.mapa, mas], ['2026-12-28L', true, {}, false, [], []])
})

test('una foto de Landsat del agua verde se anuncia aparte, no como medición', () => {
  const s = resumen([ficha('2026-12-23', 'nublado', 0)], { '2026-12-20': otra(0), '2026-12-28': otra(1) })
  assert.deepEqual([s.verde, s.verdeLandsat, s.desdeVerde], [null, '2026-12-28', ['2026-12-20', '2026-12-23', '2026-12-28']])
  assert.equal(resumen([ficha('2026-12-28', 'con_datos', 1)], { '2026-12-28': otra(1) }).verdeLandsat, null)
})

test('la portada prefiere el satélite más nítido, salvo que sólo Landsat haya visto el agua verde', () => {
  const f = ['2026-11-13', '2026-11-18L', '2026-11-26L', '2026-11-28'].map((id) => conFoto(id, 1))
  assert.deepEqual(fotosIniciales({ fechas: f }, 'x'), ['2026-11-13', '2026-11-28'])
  assert.deepEqual(fotosIniciales({ fechas: [...f, conFoto('2026-12-28L', 1)] }, 'x'), ['2026-11-13', '2026-12-28L'])
  assert.deepEqual(fotosIniciales({ fechas: [...f, conFoto('2026-12-28', 1), conFoto('2026-12-28L', 1)] }, 'x'), ['2026-11-13', '2026-12-28'])
})

test('un enlace compartido abre lo mismo, y uno inventado se ignora', () => {
  const r = { centros: { x: [0, 0], y: [0, 0] }, fechas: [conFoto('2026-11-13', 1), conFoto('2026-11-26L', 1)] }
  const e = { tramo: 'x', vista: 'color', fotos: ['2026-11-13', '2026-11-26L'] }
  assert.deepEqual(leerEnlace(escribirEnlace(e), r), e)
  assert.deepEqual(leerEnlace('', r), { tramo: null, vista: null, fotos: null })
  assert.deepEqual(leerEnlace('?lugar=toString&vista=<script>&antes=2026-11-13&despues=2026-11-26L', r), { tramo: null, vista: null, fotos: null })
  assert.equal(leerEnlace('?lugar=x&antes=2026-11-13&despues=2027-01-01', r).fotos, null)
  assert.equal(leerEnlace('?lugar=x&antes=2026-11-13&despues=2026-11-13', r).fotos, null)
  assert.equal(leerEnlace('?lugar=y&antes=2026-11-13&despues=2026-11-26L', r).fotos, null) // esa foto no cubre ese lugar
})

test('la tarjeta de color se muestra contra el día más parecido de otro año en que se vio el agua', () => {
  const f = (fecha, n, despejado = 1, periodo = 'base') => ({ fecha, periodo, tramos: { x: { n, despejado, verde_rojo: v(0.8) } } })
  const p = { fecha: '2026-12-03', n: 100 }
  const elegir = (...fechas) => diaParecido({ fechas }, { fechas: Object.fromEntries(fechas.map((x) => [x.fecha, { x: x.sinFoto ? null : 1 }])), cielo: Object.fromEntries(fechas.map((x) => [x.fecha, { x: 1 }])) }, 'x', p)
  assert.equal(elegir(f('2023-12-24', 900), f('2024-12-08', 60)), '2024-12-08')
  assert.equal(elegir(f('2025-12-03', 49), f('2024-12-08', 50)), '2024-12-08') // poca agua: casi nada que pintar
  assert.equal(elegir(f('2025-12-03', 90, 0.6), f('2024-12-08', 60)), '2024-12-08') // con nubes
  assert.equal(elegir({ ...f('2025-12-03', 90), sinFoto: true }, f('2024-12-08', 60)), '2024-12-08')
  assert.equal(elegir(f('2025-12-04', 60), f('2024-12-02', 80)), '2024-12-02')
  assert.equal(elegir(f('2025-11-30', 90), f('2026-12-02', 90, 1, 'actual')), null) // otro mes, esta temporada
})

test('el antes nunca queda después del después', () => {
  const p = ['2026-11-13', '2026-11-28']
  assert.deepEqual(elegirPareja(p, 'despues', '2026-12-23'), { fotos: ['2026-11-13', '2026-12-23'], lado: 'despues' })
  assert.deepEqual(elegirPareja(p, 'antes', '2024-11-28'), { fotos: ['2024-11-28', '2026-11-28'], lado: 'antes' })
  assert.deepEqual(elegirPareja(p, 'antes', '2026-12-23'), { fotos: ['2026-11-28', '2026-12-23'], lado: 'despues' })
  assert.deepEqual(elegirPareja(p, 'despues', '2026-10-09'), { fotos: ['2026-10-09', '2026-11-13'], lado: 'antes' })
  assert.deepEqual(elegirPareja(p, 'antes', '2026-11-28'), { fotos: p, lado: 'despues' })
  const r = { centros: { x: [0, 0] }, fechas: p.map((id) => conFoto(id, 1)) }
  assert.deepEqual(leerEnlace(`?lugar=x&antes=${p[1]}&despues=${p[0]}`, r).fotos, p)
})

test('la escala sale de lo medido entre octubre y el 27 de diciembre de 2023, 2024 y 2025', () => {
  const leer = (a) => JSON.parse(readFileSync(new URL(`../public/data/${a}`, import.meta.url), 'utf8'))
  const m = leer('metadata.json')
  const mapocho = m.tramos.filter((t) => t.medible && !t.control).map((t) => t.id)
  const fechas = m.fechas.filter((f) => f.periodo === 'base' && f.estado === 'con_datos' && dia(f.fecha) <= dia('2026-12-27'))
  const v = fechas.flatMap((f) => { const c = leer(`cinta/${f.fecha}.json`); return mapocho.flatMap((t) => c[t].v) }).filter((x) => x !== null).sort((x, y) => x - y)
  assert.equal(ESCALA[1], v[Math.floor(v.length / 2)])
  assert.ok(v.filter((x) => x >= ESCALA[0] && x <= ESCALA[2]).length / v.length > 0.99)
})

test('la escala de color va de café a verde y no se sale de sus extremos', () => {
  assert.equal(tono(ESCALA[0]), 'rgb(143 74 20)')
  assert.equal(tono(ESCALA[1]), 'rgb(240 234 218)')
  assert.equal(tono(ESCALA[2]), 'rgb(0 148 131)')
  assert.equal(tono(20), tono(ESCALA[0]))
  assert.equal(tono(400), tono(ESCALA[2]))
})

test('cada vista explica lo que no puede mostrar', () => {
  const s2 = conFoto('2026-11-28', 1), l = conFoto('2026-11-26L', 1), partes = [[0, 'M'], [1, 'M']]
  const ver = (foto, vista, cinta, p = partes) => aviso({ foto, tramo: 'x', vista, cinta, partes: p })
  assert.equal(ver(s2, 'normal'), null)
  assert.match(ver(l, 'color'), /otro satélite/)
  assert.equal(ver(l, 'agua'), null)
  assert.equal(ver(s2, 'color', { x: { v: [null, 80] } }), null)
  assert.match(ver(s2, 'color', { x: { v: [null, null, 80] } }), /muy poca agua/) // el dato está fuera de la foto
  assert.match(ver(s2, 'color', null), /conexión/)
  assert.match(ver(s2, 'color', undefined, null), /angosto/)
  assert.match(ver({ ...s2, agua: [] }, 'agua'), /no se distingue/)
})
