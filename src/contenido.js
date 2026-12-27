export const SITIO = 'https://lmonsalve22.github.io/alerta_mapocho/'
export const REPO = 'https://github.com/lmonsalve22/alerta_mapocho'
export const CORREO = 'lmonsalve22@gmail.com'
export const TITULO = 'Río Mapocho verde: qué pasó y cuándo, visto desde el satélite'
export const DESCRIPCION = 'Mira cómo cambió el color del río Mapocho desde octubre de 2026. Compara imágenes satelitales del antes y el después, explicadas en palabras simples. Gratis y sin registro.'

export const HITOS = [
  {
    fecha: '2026-11-25',
    titulo: 'Comienza la emergencia',
    texto: 'Se informa de vertimientos desde el sector Los Bronces hacia el estero San Francisco, que llega al Mapocho.',
    fuente: 'BioBioChile',
    url: 'https://www.biobiochile.cl/noticias/nacional/chile/2026/12/21/la-cronologia-del-desastre-ambiental-de-anglo-american-en-el-mapocho-y-que-kast-abordo-26-dias-despues.shtml',
  },
  {
    fecha: '2026-12-19',
    titulo: 'El agua se ve verde',
    texto: 'Vecinos y prensa muestran el río Mapocho de color verde en Santiago.',
    fuente: 'El Mostrador',
    url: 'https://www.elmostrador.cl/noticias/pais/2026/12/19/el-dia-en-que-el-rio-mapocho-se-tino-de-verde-tras-un-nuevo-derrame-de-anglo-american/',
  },
]

// Dónde se abre el mapa en cada tramo: parte del recorrido, de oeste (0) a este (1).
export const VISTAS = { 'san-francisco': 0.12, 'lo-barnechea': 0.5, centro: 0.12, 'aguas-abajo': 0.45, 'control-maipo': 0.3 }

export const NOMBRES = {
  'san-francisco': 'San Francisco',
  'lo-barnechea': 'Lo Barnechea',
  centro: 'Santiago centro',
  'aguas-abajo': 'Aguas abajo',
  'control-maipo': 'Río Maipo',
}

export const DONDE = {
  'san-francisco': 'El río que baja de la cordillera y llega al Mapocho. Es tan angosto que sólo sirve para mirar, no para medir.',
  'lo-barnechea': 'Desde la unión con el San Francisco hasta el límite con Vitacura.',
  centro: 'Desde Vitacura hasta Cerro Navia, cruzando la ciudad.',
  'aguas-abajo': 'Desde Cerro Navia hasta que el Mapocho se une al Maipo.',
  'control-maipo': 'El Maipo antes de recibir al Mapocho. No recibe esa agua, así que sirve para comparar.',
}

export const LIMITES = [
  ['No mide metales.', 'El satélite ve el color del agua. Los metales disueltos no se ven: hay que tomar muestras y analizarlas en un laboratorio.'],
  ['No prueba contaminación ni su causa.', 'Un cambio de color dice que algo cambió, no qué lo produjo ni quién es responsable.'],
  ['Mezcla agua y orilla.', 'Cada cuadrito de la imagen mide 10 metros por lado. Donde el río es angosto, junta agua, piedras y tierra.'],
  ['Los deshielos también cambian el color.', 'En primavera y verano la nieve se derrite y arrastra barro. Por eso comparamos con años anteriores y con el río Maipo.'],
  ['Las nubes tapan el río.', 'Si ese día había nubes, no hay dato. Lo dejamos vacío: nunca inventamos un valor.'],
]

export const OFICIALES = [
  ['Ministerio de Salud', 'Alertas sanitarias y consejos de salud', 'https://www.minsal.cl/'],
  ['Senapred', 'Alertas y emergencias vigentes', 'https://senapred.cl/'],
  ['Superintendencia del Medio Ambiente', 'Fiscalización y sanciones ambientales', 'https://portal.sma.gob.cl/'],
  ['Dirección General de Aguas', 'Información oficial de los ríos', 'https://dga.mop.gob.cl/'],
]
