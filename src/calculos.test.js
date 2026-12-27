// Casos de prueba de la lógica; estos números nunca se publican.
import assert from 'node:assert/strict'
import test from 'node:test'
import { dia, fechaDia, fechaLarga, fotosIniciales, imagenVerde, lectura, rangoBase, resumir } from './calculos.js'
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

const conFoto = (fecha, x, actual = true) => ({ fecha, actual, visto: { x } })

test('el día del inicio no es ni antes ni después', () => {
  const fechas = ['2026-11-13', '2026-11-25', '2026-11-28'].map((f) => conFoto(f, 1))
  assert.deepEqual(fotosIniciales({ fechas }, 'x'), ['2026-11-13', '2026-11-28'])
  assert.deepEqual(fotosIniciales({ fechas: fechas.slice(1, 2) }, 'x'), [null, null])
})

test('la portada no parte con una foto nublada ni de otro año', () => {
  const fechas = [conFoto('2025-11-10', 1, false), conFoto('2026-11-13', 1), conFoto('2026-11-20', 0.6), conFoto('2026-11-28', 1), conFoto('2026-12-23', 0)]
  assert.deepEqual(fotosIniciales({ fechas }, 'x'), ['2026-11-13', '2026-11-28'])
})

test('el resumen conserva las nubes, bota lo no cubierto y no inventa color', () => {
  const nub = { ...ficha('2026-12-23', 'nublado', 0), escenas: [{ id: 'S2' }] }
  const fuera = { ...ficha('2026-12-25', 'sin_cobertura', 0), escenas: [] }
  const s = resumir({ hasta: '2027-03-31', cajas: {}, tramos, fechas: [nub, fuera] }, { fechas: [] }, { rio: {}, fechas: { '2026-12-23': { x: 0, c: null } } })
  assert.deepEqual(s.fechas, [{ fecha: '2026-12-23', actual: true, visto: { x: 0 }, escenas: ['S2'], mapa: [], color: {} }])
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
