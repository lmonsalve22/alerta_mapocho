"""Busca escenas y lee sólo las ventanas de cada COG que tocan el río."""
import json
import os
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", AWS_NO_SIGN_REQUEST="YES", GDAL_HTTP_TIMEOUT="90",
                  GDAL_HTTP_MAX_RETRY="3", GDAL_HTTP_RETRY_DELAY="1", GDAL_CACHEMAX="256",
                  VSI_CACHE="TRUE", CPL_VSIL_CURL_CACHE_SIZE="268435456")  # un pedazo del COG se baja una sola vez
import numpy as np
import rasterio
import rasterio.errors
import yaml
from rasterio.enums import Resampling
from rasterio.features import geometry_mask
from rasterio.transform import from_origin
from rasterio.warp import transform_geom
from rasterio.windows import from_bounds
from shapely.geometry import box, shape
from shapely.ops import unary_union

RAIZ = Path(__file__).parent
CFG = yaml.safe_load((RAIZ / "config.yml").read_text(encoding="utf-8"))
LADO = 5120  # metros por bloque de lectura
ANCHO, ALTO = 3600, 1800   # metros en el terreno de cada foto de portada
PX = 1200                  # la foto se amplía de 10 m a 3 m por punto sólo para verla suave: no agrega detalle


def ejes():
    g = json.loads((RAIZ / "geo/rios.geojson").read_text(encoding="utf-8"))
    r = {}
    for f in g["features"]:
        r.setdefault(f["properties"]["tramo"], []).append(
            shape(transform_geom("EPSG:4326", f"EPSG:{CFG['epsg']}", f["geometry"])))
    return {t: unary_union(l) for t, l in r.items()}


def encuadre(eje, parte):
    """Caja centrada en un punto del propio río, a cierta parte del recorrido de oeste a este."""
    lineas = getattr(eje, "geoms", [eje])
    p = sorted(c for l in lineas for c in l.coords)
    x, y = (round(v / 10) * 10 for v in p[int((len(p) - 1) * parte)][:2])
    return x - ANCHO // 2, y - ALTO // 2, x + ANCHO // 2, y + ALTO // 2


def buscar(desde, hasta):
    cuerpo = {"collections": [CFG["coleccion"]], "bbox": [-71.03, -33.75, -70.28, -33.2], "limit": 200,
              "datetime": f"{desde}T00:00:00Z/{hasta}T23:59:59Z"}
    r = urllib.request.Request(CFG["stac"] + "/search", json.dumps(cuerpo).encode(),
                               {"Content-Type": "application/json"})
    d = json.load(urllib.request.urlopen(r, timeout=40))
    if d["context"]["matched"] > len(d["features"]):
        raise RuntimeError("faltan páginas del STAC")
    return sorted(d["features"], key=lambda i: i["id"])


def escala(item, activo):
    """Factor y offset a aplicar. Si el proveedor ya aplicó el offset, no se resta otra vez."""
    rb = item["assets"][activo]["raster:bands"][0]
    aplicado = item["properties"].get("earthsearch:boa_offset_applied", False)
    return rb["scale"], 0.0 if aplicado else rb.get("offset", 0.0)


def bloques(eje, contexto=300):
    zona = eje.buffer(contexto)
    x0, y0, x1, y1 = zona.bounds
    for i in range(int(x0 // LADO), int(x1 // LADO) + 1):
        for j in range(int(y0 // LADO), int(y1 // LADO) + 1):
            b = (i * LADO, j * LADO, (i + 1) * LADO, (j + 1) * LADO)
            if zona.intersects(box(*b)):
                yield b


def leer(items, limites):
    """Reflectancia y SCL (NaN = vacío) de un bloque a 10 m, juntando teselas de la misma fecha."""
    n = LADO // 10
    sal = {k: np.full((n, n), np.nan, "float32") for k in CFG["bandas"]}
    x0, y0, x1, y1 = limites
    for it in items:
        for k, activo in CFG["bandas"].items():
            with rasterio.open(it["assets"][activo]["href"]) as s:
                b = s.bounds
                c = (max(x0, b.left), max(y0, b.bottom), min(x1, b.right), min(y1, b.top))
                if c[0] >= c[2] or c[1] >= c[3]:
                    break
                alto, ancho = round((c[3] - c[1]) / 10), round((c[2] - c[0]) / 10)
                a = s.read(1, window=from_bounds(*c, s.transform), out_shape=(alto, ancho),
                           resampling=Resampling.nearest if k == "scl" else Resampling.bilinear).astype("float32")
            a[a == 0] = np.nan
            if k != "scl":
                e, o = escala(it, activo)
                a = a * e + o
            f, col = round((y1 - c[3]) / 10), round((c[0] - x0) / 10)
            d = sal[k][f:f + alto, col:col + ancho]
            hueco = np.isnan(d)
            d[hueco] = a[hueco]
    return sal


def con_reintento(f, *a, veces=4):
    for i in range(veces):
        try:
            return f(*a)
        except rasterio.errors.RasterioIOError:
            if i == veces - 1:
                raise  # nunca seguir con datos a medias
            time.sleep(3 * (i + 1))


def con_hilos(f, lista, hilos=4):
    with ThreadPoolExecutor(hilos) as ex:
        return list(ex.map(f, lista))


def leer_todo(items, lista, hilos=4):
    with ThreadPoolExecutor(hilos) as ex:
        return list(ex.map(lambda b: con_reintento(leer, items, b), lista))


def analizar(d, limites, eje, buffer_m):
    """Máscaras booleanas del bloque: cauce, limpio y cada criterio de agua."""
    t = from_origin(limites[0], limites[3], 10, 10)
    f = d["scl"].shape
    zona = eje.buffer(buffer_m).intersection(box(*limites))
    cauce = np.zeros(f, bool) if zona.is_empty else geometry_mask([zona], f, t, invert=True)
    limpio = cauce & ~np.isin(d["scl"], CFG["scl_descartar"])
    for k in d:
        limpio &= ~np.isnan(d[k])
    with np.errstate(all="ignore"):
        mndwi = (d["verde"] - d["swir1"]) / (d["verde"] + d["swir1"])
        ndwi = (d["verde"] - d["nir"]) / (d["verde"] + d["nir"]) if "nir" in d else np.full(f, np.nan)
        return {"cauce": cauce, "limpio": limpio,
                "mndwi": limpio & (mndwi > CFG["umbral_mndwi"]), "ndwi": limpio & (ndwi > CFG["umbral_ndwi"])}
