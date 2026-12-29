# Mapocho a la vista

Visor web gratuito que muestra cómo cambió el **color** del río Mapocho desde octubre de 2026, con imágenes gratuitas de los satélites Sentinel-2 y Landsat.

**Sitio:** https://lmonsalve22.github.io/alerta_mapocho/ · **Contacto:** lmonsalve22@gmail.com

No es un sitio oficial. No mide metales, no prueba contaminación ni su causa y no dice si el agua es segura.

## Ver el sitio en tu computador

Necesitas Node 24.

```bash
npm ci
npm run dev        # abre la dirección que aparece en pantalla
npm test           # pruebas de los cálculos
npm run build      # versión final en dist/
npm run preview    # revisar la versión final
```

## Actualizar los datos

Necesitas Python 3.12. No se usan claves.

```bash
python -m venv pipeline/.venv
pipeline/.venv/bin/pip install -r pipeline/requirements.txt    # Windows: pipeline\.venv\Scripts\pip
python -m pytest pipeline
python pipeline/procesar.py        # sólo procesa las fechas que faltan
python pipeline/fotos.py           # fotos livianas de la portada, y cuánto cielo limpio tiene cada una
python pipeline/landsat.py         # fotos de Landsat; si su servicio falla, lo demás sigue igual
python pipeline/validar.py         # controles antes de publicar
```

| Archivo | Para qué sirve |
|---|---|
| `pipeline/config.yml` | Fechas, umbrales, bandas y tramos |
| `pipeline/rios.py` | Descarga los ríos desde OpenStreetMap |
| `pipeline/cobertura.py FECHA FECHA` | Qué parte del río se vio cada día |
| `pipeline/prueba.py FECHA` | Recortes con la máscara de agua, para revisarla a ojo |
| `pipeline/cinta.py` | Corta el río en partes y calcula el color de cada una |
| `pipeline/compartir.py` | Imagen que aparece al compartir el enlace |
| `public/data/*.json`, `*.geojson` | `series.json` (medidas), `metadata.json` (escenas), `fotos.json` y `landsat.json` (qué se ve en cada foto), `rios.geojson` y `cinta.geojson` (partes del río) |
| `public/data/` carpetas | `foto/` portada, `mini/` miniaturas, `img/` tramos completos, `agua/` capa azul, `cinta/` color por parte y fecha |

## Método

1. **Escenas.** Sentinel-2 L2A desde [Earth Search](https://earth-search.aws.element84.com/v1). Se revisan la temporada actual (desde el 1-10-2026) y los mismos meses de las tres temporadas anteriores.
2. **Ríos.** Ejes de OpenStreetMap, sin coordenadas inventadas. Los cortes del Mapocho usan los límites comunales de Vitacura y Cerro Navia. OSM no tiene un "estero San Francisco": se usa "Río San Francisco" completo. En el Maipo de control faltan unos 1,3 km en OSM y no se rellenaron.
3. **Lectura.** Sólo las ventanas de cada COG que tocan el río. Las bandas de 20 m se llevan a la grilla de 10 m.
4. **Reflectancia.** Earth Search entrega el offset ya aplicado (`earthsearch:boa_offset_applied`); en ese caso sólo se usa la escala. Restarlo otra vez arruinaría la comparación.
5. **Nubes.** Se descartan con la capa SCL las nubes, sombras y nieve. El porcentaje de nubes del catálogo no se usa para elegir fechas, porque ignora lo que queda fuera de la franja del satélite: se mide sobre el propio río.
6. **Agua.** MNDWI > 0 dentro de una franja a cada lado del eje. NDWI se descartó porque botaba casi toda el agua turbia (en el centro dejaba 8 píxeles de 8.259 el 14-10-2026). No se ha podido comprobar la máscara con agua verde: al 27-12-2026 no hay imagen despejada posterior al 19-12.
7. **Medidas.** Por tramo y fecha: mediana, p25, p75 y número de píxeles de verde/rojo (B3/B4), NDTI = (B4−B3)/(B4+B3) y NDCI = (B5−B4)/(B5+B4). **Verde/rojo y NDTI son la misma señal invertida**, no dos evidencias.
8. **Vacíos.** Con menos de 10 píxeles válidos el valor es `null`. También si se vio menos del 10 % del tramo, porque los bordes de nube falsean el color. No se interpola ni se rellena. Si ningún tramo se ve al menos en un 10 %, la fecha queda como "nublado".
9. **Fotos que se muestran.** Sólo las que dejan ver al menos el 90 % del río del encuadre y tienen al menos el 98 % de la foto completa sin nubes, sombra ni nieve (`cielo` en `fotos.json`, medido con SCL). Hacen falta las dos: el 29-10-2026 en Lo Barnechea el río se veía entero bajo una foto llena de nubes. Las nubladas se guardan, pero no llegan al sitio; si un enlace antiguo apunta a una, se abre la pareja de siempre. Las cifras de "Para especialistas" no cambian con este filtro.
   **Encuadre.** Cada tramo tiene un encuadre fijo de 3,6 × 1,8 km centrado en el propio río (`foto` en `config.yml`). Se amplían de 10 a 3 m por punto sólo para verlas suaves: no agregan detalle. El sitio oscurece lo que rodea al río. Las fotos del tramo completo se desvanecen en el borde de la franja.
10. **Comparación.** "Más café", "Normal" y "Más verde" salen de comparar verde/rojo con la franja gris del gráfico, que es el mínimo y el máximo del mismo mes en años anteriores, sólo con fechas en que se vio al menos la mitad del tramo.
11. **Color exagerado.** El río se corta en partes de unos 200 m y cada una lleva la mediana de verde/rojo de sus píxeles de agua, los mismos del punto 7. Con menos de 10 píxeles queda en `null` y se dibuja en gris. La escala es igual para todas las fechas (0,70 café, 0,83 crema, 1,10 verde): el centro es la mediana de las 8.601 partes medidas entre octubre y el 27 de diciembre de 2023 a 2025, y más del 99 % cae entre los extremos (`npm test` lo recalcula). Los colores se distinguen con daltonismo. No es el color real del río, y el sitio lo dice sobre el mapa. Es la vista con que abre el sitio. **"Ver el cambio"** pasa como un video las fechas claras de la temporada con esa misma escala: el fundido entre dos fechas es sólo visual, no hay mediciones entre medio, y la barra ubica cada foto según su día.
12. **Agua resaltada.** Pinta de azul los píxeles de agua del punto 6 sobre la foto en gris. Sirve para ubicar el río, no para medirlo.
13. **Landsat.** Fotos HLS L30 de la temporada actual desde [Planetary Computer](https://planetarycomputer.microsoft.com/dataset/hls2-l30), con un permiso anónimo que se pide en cada corrida y no se guarda. Sus archivos llevan una `L` después de la fecha, porque los dos satélites pueden pasar el mismo día. **No entran en `series.json` ni en "Color exagerado":** ven puntos de 30 m y dan valores algo distintos para la misma agua, y eso parecería un cambio del río. Como son borrosas, sólo se muestran en los lugares que Sentinel-2 no ha visto despejados desde el 19-12-2026.

El **San Francisco se muestra sólo como imagen**: es tan angosto que sus píxeles mezclan agua, orilla y camino.

## Cómo carga el sitio

La primera pantalla son dos fotos simples con una cortina, incluidas en el HTML, con las vistas, los lugares y las fechas a mano. Abre en "Color exagerado"; el color por parte y la capa azul se bajan aparte. MapLibre se baja después y se abre en el mismo lugar cuando alguien se acerca o pide ver todo el río. Los gráficos y las cifras completas se bajan sólo si se abre "Para especialistas".

La dirección de la página recuerda lo elegido (`?lugar=centro&antes=2026-11-13&despues=2026-11-28&vista=color`), así que un enlace compartido abre lo mismo. Lo que no exista se ignora.

## Publicación

- `publicar.yml` controla los datos, compila y publica en GitHub Pages.
- `actualizar.yml` busca imágenes una vez al día, procesa sólo las que faltan, hace commit y publica. Se detiene después del 31-03-2027.
- Si un control falla, no se publica y GitHub avisa por correo.
- Los GeoTIFF nunca se guardan y `public/data` no puede pasar de 300 MB.

## Fuentes

Contiene datos modificados de Copernicus Sentinel 2023-2027. Ríos y límites: © colaboradores de OpenStreetMap (ODbL). Landsat: HLS L30, NASA y USGS, vía Microsoft Planetary Computer. Mapa base: OpenFreeMap.
