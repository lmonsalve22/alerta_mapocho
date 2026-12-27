export const SITIO = 'https://lmonsalve22.github.io/alerta_mapocho/'
export const REPO = 'https://github.com/lmonsalve22/alerta_mapocho'
export const CORREO = 'lmonsalve22@gmail.com'
export const TITULO = 'Río Mapocho verde: qué pasó y cuándo, visto desde el satélite'
export const DESCRIPCION = 'Mira el río Mapocho desde el espacio, antes y después de la emergencia de noviembre de 2026. Fotos de satélite explicadas en palabras simples. Gratis.'

export const HITOS = [
  {
    fecha: '2026-11-25',
    titulo: 'Comienza la emergencia',
    texto: 'Se informa de vertimientos desde el sector Los Bronces, en la cordillera. Llegan al río San Francisco, que desemboca en el Mapocho.',
    fuente: 'BioBioChile',
    url: 'https://www.biobiochile.cl/noticias/nacional/chile/2026/12/21/la-cronologia-del-desastre-ambiental-de-anglo-american-en-el-mapocho-y-que-kast-abordo-26-dias-despues.shtml',
  },
  {
    fecha: '2026-12-19',
    titulo: 'El agua se ve verde',
    texto: 'Vecinos y prensa muestran el Mapocho de color verde en Santiago.',
    fuente: 'El Mostrador',
    url: 'https://www.elmostrador.cl/noticias/pais/2026/12/19/el-dia-en-que-el-rio-mapocho-se-tino-de-verde-tras-un-nuevo-derrame-de-anglo-american/',
  },
]

export const NOMBRES = {
  'san-francisco': 'Río San Francisco',
  'lo-barnechea': 'Mapocho en Lo Barnechea',
  centro: 'Mapocho en Santiago',
  'aguas-abajo': 'Mapocho hacia el Maipo',
  'control-maipo': 'Río Maipo',
}

// De dónde salió cada imagen: ficha pública de la escena original.
export const origen = (id) => (id.startsWith('HLS')
  ? `https://planetarycomputer.microsoft.com/api/stac/v1/collections/hls2-l30/items/${id}`
  : `https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/${id}`)

// De la cordillera al mar, en el orden en que baja el agua.
export const LUGARES = [
  ['san-francisco', 'San Francisco', 'Baja de la cordillera y llega al Mapocho.'],
  ['lo-barnechea', 'Lo Barnechea', 'Donde el Mapocho entra a la ciudad.'],
  ['centro', 'Santiago', 'El Mapocho cruzando la ciudad, desde Vitacura hasta Cerro Navia.'],
  ['aguas-abajo', 'Hacia el Maipo', 'El Mapocho saliendo de la ciudad, desde Cerro Navia.'],
  ['control-maipo', 'Río Maipo', 'Otro río, que en esta parte no recibe agua del Mapocho. Sirve para comparar.'],
]

export const LIMITES = [
  ['No mide metales ni dice qué mineral hay.', 'Desde el espacio sólo se ve el color, y dos aguas distintas pueden verse iguales. Para saber qué tiene hay que analizarla en un laboratorio.'],
  ['No prueba contaminación ni su causa.', 'Si el color cambia, sabemos que algo cambió. No sabemos qué lo hizo ni quién fue.'],
  ['Mezcla agua y orilla.', 'Cada punto de la foto mide 10 metros. Donde el río es angosto, junta agua, piedras y tierra.'],
  ['El deshielo también cambia el color.', 'En primavera y verano la nieve se derrite y arrastra barro. Por eso comparamos con otros años y con el Maipo.'],
]

export const OFICIALES = [
  ['Ministerio de Salud', 'Consejos y alertas de salud', 'https://www.minsal.cl/'],
  ['Senapred', 'Emergencias vigentes', 'https://senapred.cl/'],
  ['Superintendencia del Medio Ambiente', 'Fiscalización ambiental', 'https://portal.sma.gob.cl/'],
  ['Dirección General de Aguas', 'Información de los ríos', 'https://dga.mop.gob.cl/'],
]