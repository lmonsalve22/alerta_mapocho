"""Fotos de Landsat 8 y 9, otro satélite gratuito, para tener más días con vista del río.

Es menos nítido (30 m por punto) y da valores de color algo distintos: sus fotos se muestran aparte
y nunca entran a series.json ni a los gráficos. Si el servicio falla, se anota y se sigue con lo que hay.
Escribe public/data/landsat.json y las imágenes en foto/, mini/ y agua/ con la clave AAAA-MM-DDL.
"""
import json
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import numpy as np
import rasterio
import rasterio.errors
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT

import cinta
import fotos
import sentinel as s
from procesar import DATOS, METODO, agrupar, escribir, leer

API = "https://planetarycomputer.microsoft.com/api"
COLECCION = "hls2-l30"  # Landsat ya corregido por la NASA para compararse con Sentinel-2
BANDAS = {"azul": "B02", "verde": "B03", "rojo": "B04", "swir1": "B06", "scl": "Fmask"}


def pedir(url, cuerpo=None):
    r = urllib.request.Request(url, cuerpo and json.dumps(cuerpo).encode(), {"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(r, timeout=60))


def buscar(desde, hasta):
    d = pedir(f"{API}/stac/v1/search", {"collections": [COLECCION], "bbox": [-71.03, -33.75, -70.28, -33.2], "limit": 500,
                                        "datetime": f"{desde}T00:00:00Z/{hasta}T23:59:59Z"})
    if any(l["rel"] == "next" for l in d.get("links", [])):
        raise RuntimeError("faltan páginas del STAC")
    return sorted(d["features"], key=lambda i: i["id"])


def a_scl(fmask):
    """Traduce la máscara de nubes de Landsat a los códigos de Sentinel-2, para usar las mismas funciones."""
    q = np.nan_to_num(fmask, nan=255).astype("uint8")
    sal = np.full(q.shape, 4, "float32")
    sal[(q & 0b110) > 0] = 9          # nube o borde de nube
    sal[(q & 0b1000) > 0] = 3         # sombra
    sal[(q & 0b10000) > 0] = 11       # nieve
    sal[q == 255] = np.nan
    return sal


def recorte(items, caja, permiso):
    """Lo mismo que fotos.recorte, pero desde Landsat: se lleva de 30 m a la grilla de 10 m sin sumar detalle."""
    alto, ancho = s.ALTO // 10, s.ANCHO // 10
    sal = {k: np.full((alto, ancho), np.nan, "float32") for k in BANDAS}
    for it in items:
        if not np.isnan(sal["rojo"]).any():
            break
        for k, b in BANDAS.items():
            with rasterio.open(f"{it['assets'][b]['href']}?{permiso}") as r, WarpedVRT(
                    r, crs=f"EPSG:{s.CFG['epsg']}", transform=from_origin(caja[0], caja[3], 10, 10), width=ancho, height=alto,
                    nodata=255 if k == "scl" else -9999, resampling=Resampling.nearest if k == "scl" else Resampling.bilinear) as v:
                a = v.read(1, masked=True).astype("float32").filled(np.nan)
            if k != "scl":
                a = np.maximum(a * 0.0001, 0)  # la corrección deja algunos puntos oscuros apenas bajo cero
            hueco = np.isnan(sal[k])
            sal[k][hueco] = a[hueco]
    sal["scl"] = a_scl(sal["scl"])
    return sal


def hacer(clave, items, tramo, eje, caja, permiso):
    """[parte del río a la vista, si se distingue agua], o None si la pasada no cubre la foto."""
    d = s.con_reintento(recorte, items, caja, permiso)
    if np.isnan(d["rojo"]).mean() > 0.01:
        return None
    fotos.guardar(d, clave, tramo)
    agua = s.analizar(d, caja, eje, s.CFG["tramos"][tramo]["buffer_m"])["mndwi"]
    hay = bool(s.CFG["tramos"][tramo].get("medible", True) and agua.sum() >= s.CFG["min_pixeles"])
    if hay:
        cinta.pintar(agua.astype("uint8") * 255, (s.PX, s.PX * s.ALTO // s.ANCHO), DATOS / f"agua/{clave}/{tramo}-foto.webp")
    return [fotos.visible(d["scl"], eje, caja), hay]


def main():
    t0, hoy, ejes = time.time(), date.today(), s.ejes()
    cajas = {t: s.encuadre(e, s.CFG["tramos"][t]["foto"]) for t, e in ejes.items()}
    marca = {"metodo": METODO, "cajas": {t: list(c) for t, c in cajas.items()}}
    previo = leer("landsat.json", {})
    fechas = previo.get("fechas", {}) if {k: previo.get(k) for k in marca} == marca else {}
    try:
        por_fecha = agrupar(buscar(s.CFG["desde"], min(hoy, s.CFG["hasta"])))
        permiso = pedir(f"{API}/sas/v1/token/{COLECCION}")["token"]  # anónimo, gratuito y de corta duración
    except Exception as e:  # el sitio no depende de este servicio
        print("Landsat no respondió, se intentará en la próxima corrida:", type(e).__name__)
        return
    trabajos = [(f, its, t) for f, its in por_fecha.items() for t in ejes
                if fechas.get(f, {}).get("revisados") != [i["id"] for i in its]]
    print(len({f for f, *_ in trabajos}), "pasadas de Landsat por hacer", flush=True)

    def intentar(w):
        try:
            return hacer(f"{w[0]}L", w[1], w[2], ejes[w[2]], cajas[w[2]], permiso)
        except rasterio.errors.RasterioError:
            return "falla"  # sin detalle: el mensaje traería el permiso en la dirección

    with ThreadPoolExecutor(8) as ex:
        r = {(f, t): v for (f, _, t), v in zip(trabajos, ex.map(intentar, trabajos))}
    for f in dict.fromkeys(f for f, *_ in trabajos):
        ids = [i["id"] for i in por_fecha[f]]
        v = {t: r[f, t] for t in ejes}
        if "falla" in v.values():
            print("pendiente por la red:", f)
            continue
        v = {t: x for t, x in v.items() if x is not None}
        if not v:  # pasó por el lado: no fotografió ninguna parte del río
            fechas[f] = {"revisados": ids}
            continue
        fechas[f] = {"revisados": ids, "visto": {t: x[0] for t, x in v.items()}, "agua": [t for t, x in v.items() if x[1]],
                     "escenas": [{"id": i["id"], "hora": i["properties"]["datetime"], "url": f"{API}/stac/v1/collections/{COLECCION}/items/{i['id']}"}
                                 for i in por_fecha[f]]}
        print(f, fechas[f]["visto"], fechas[f]["agua"], flush=True)
    escribir("landsat.json", {"fuente": "NASA HLS L30 v2.0 (Landsat 8 y 9, USGS/NASA), vía Planetary Computer", **marca,
                              "fechas": {k: fechas[k] for k in sorted(fechas)}}, None)
    print(f"listo en {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
