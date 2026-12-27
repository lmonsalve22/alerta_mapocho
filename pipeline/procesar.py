"""Procesa las fechas que faltan y actualiza public/data. No inventa ni interpola: lo que falta queda como null.

Uso: procesar.py [--minutos N] [--solo AAAA-MM-DD ...]
"""
import argparse
import calendar
import json
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import numpy as np
from PIL import Image, ImageFilter
from rasterio.features import geometry_mask
from rasterio.transform import from_bounds as transform_de_caja
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject, transform_bounds, transform_geom
from shapely.geometry import mapping, shape

import cinta
import cobertura
import sentinel as s

DATOS = s.RAIZ.parent / "public" / "data"
BORDE = 200          # metros en que la imagen se desvanece
FRANJA = 1000        # metros a cada lado del río que se ven en la imagen
RES_TRAMO = 12.0     # metros de Web Mercator (≈10 m en el terreno)
METODO = 2           # al subirlo, se rehacen las fechas ya procesadas


# ---------- qué fechas mirar ----------
def correr_anios(d, n):
    return date(d.year - n, d.month, min(d.day, calendar.monthrange(d.year - n, d.month)[1]))


def ventanas(hoy, desde, hasta):
    """La temporada actual y los mismos meses de las tres anteriores (hasta el fin del mes en curso)."""
    fin = min(hoy, hasta)
    cierre = date(fin.year, fin.month, calendar.monthrange(fin.year, fin.month)[1])
    return [("actual", desde, fin)] + [("base", correr_anios(desde, n), correr_anios(cierre, n)) for n in (1, 2, 3)]


def meses(a, b):
    while a <= b:
        f = min(b, date(a.year, a.month, calendar.monthrange(a.year, a.month)[1]))
        yield a, f
        a = date.fromordinal(f.toordinal() + 1)


def agrupar(items):
    """Una entrada por fecha, aunque haya varias teselas o repeticiones (_0_, _1_)."""
    r = {}
    for i in items:
        r.setdefault(i["properties"]["datetime"][:10], {})[i["id"]] = i
    return {f: [v[k] for k in sorted(v)] for f, v in r.items()}


# ---------- cifras ----------
def resumen(v):
    p = np.percentile(v, [25, 50, 75])
    return {"p25": round(float(p[0]), 4), "mediana": round(float(p[1]), 4), "p75": round(float(p[2]), 4)}


def cifras(verde, rojo, borde, minimo):
    """Verde/rojo, NDTI y NDCI de los píxeles de agua. Con menos de `minimo`, null."""
    ok = (verde > 0) & (rojo > 0) & (borde > 0)
    g, r, b = verde[ok].astype("float64"), rojo[ok].astype("float64"), borde[ok].astype("float64")
    n = int(len(g))
    if n < minimo:
        return {"n": n, "verde_rojo": None, "ndti": None, "ndci": None}
    return {"n": n, "verde_rojo": resumen(g / r), "ndti": resumen((r - g) / (r + g)), "ndci": resumen((b - r) / (b + r))}


# ---------- imágenes ----------
def color(d):
    """Color real con el mismo realce en todas las fechas."""
    a = np.stack([d["rojo"], d["verde"], d["azul"]])
    return (np.clip(np.nan_to_num(a) / 0.3, 0, 1) ** (1 / 1.6) * 255).astype("uint8")


def lienzo(caja_utm, res):
    x0, y0, x1, y1 = transform_bounds(f"EPSG:{s.CFG['epsg']}", "EPSG:3857", *caja_utm)
    ancho, alto = round((x1 - x0) / res), round((y1 - y0) / res)
    if max(ancho, alto) > 4096:
        raise ValueError(f"imagen de {ancho}x{alto}: supera los 4096 px que soportan los celulares")
    return (x0, y0, x1, y1), ancho, alto


def guardar_imagen(bloques, zona, res, ruta):
    """Junta bloques UTM en un WebP en Web Mercator que se desvanece hacia los bordes de la franja del río."""
    caja, ancho, alto = lienzo(zona.bounds, res)
    t = transform_de_caja(*caja, ancho, alto)
    sal = np.zeros((4, alto, ancho), "uint8")
    for lim, d, _ in bloques:
        con_datos = np.where(np.isnan(d["rojo"]) | np.isnan(d["verde"]) | np.isnan(d["azul"]), 0, 255).astype("uint8")
        fuente = np.concatenate([color(d), con_datos[None]])
        parte = np.zeros_like(sal)
        reproject(fuente, parte, src_transform=from_origin(lim[0], lim[3], 10, 10), src_crs=f"EPSG:{s.CFG['epsg']}",
                  dst_transform=t, dst_crs="EPSG:3857", resampling=Resampling.nearest)
        q = parte[3] > 0
        sal[:, q] = parte[:, q]
    franja = shape(transform_geom(f"EPSG:{s.CFG['epsg']}", "EPSG:3857", mapping(zona.buffer(-BORDE))))
    dentro = geometry_mask([franja], (alto, ancho), t, invert=True).astype("uint8") * 255
    sal[3] = np.minimum(sal[3], np.asarray(Image.fromarray(dentro).filter(ImageFilter.GaussianBlur(BORDE / 25))))
    sal[:, sal[3] == 0] = 0
    ruta.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(sal.transpose(1, 2, 0), "RGBA").save(ruta, "WEBP", quality=76, method=4)
    return caja_geo(caja), (caja, ancho, alto, t)


def caja_geo(caja, de="EPSG:3857"):
    return [round(v, 6) for v in transform_bounds(de, "EPSG:4326", *caja)]


# ---------- una fecha ----------
def procesar(fecha, items, ejes, partes, puntos, periodo):
    utm = f"EPSG:{s.CFG['epsg']}"
    ficha = {"fecha": fecha, "periodo": periodo, "estado": None, "revisados": [i["id"] for i in items],
             "escenas": [], "imagenes": {}, "agua": {}, "metodo": METODO}
    utiles = [i for i in items
              if any(shape(transform_geom("EPSG:4326", utm, i["geometry"])).intersects(e) for e in ejes.values())]
    todos = np.vstack(list(puntos.values()))
    scl = np.zeros(len(todos), "uint8")
    for v in s.con_hilos(lambda i: s.con_reintento(cobertura.scl_en, i, todos), utiles):
        scl[scl == 0] = v[scl == 0]
    if not utiles or not (scl > 0).any():
        ficha["estado"] = "sin_cobertura"
        return ficha, None, {}
    ficha["escenas"] = [{"id": i["id"], "hora": i["properties"]["datetime"],
                         "nubes": round(i["properties"]["eo:cloud_cover"], 1),
                         "url": next(l["href"] for l in i["links"] if l["rel"] == "self")} for i in utiles]
    despejado, k = {}, 0
    for t, p in puntos.items():
        despejado[t] = round(float((~np.isin(scl[k:k + len(p)], s.CFG["scl_descartar"])).mean()), 3)
        k += len(p)
    ficha["despejado"] = despejado
    if max(despejado.values()) < s.CFG["despejado_minimo"]:
        ficha["estado"] = "nublado"
        return ficha, None, {}

    por_tramo = {t: list(s.bloques(e, FRANJA)) for t, e in ejes.items()}
    unicos = sorted({b for l in por_tramo.values() for b in l})
    datos = dict(zip(unicos, s.leer_todo(utiles, unicos, 8)))
    fila, cajas, color_partes = {}, {}, {}
    for t, e in ejes.items():
        c = s.CFG["tramos"][t]
        medible = c.get("medible", True)
        bl = [(b, datos[b], s.analizar(datos[b], b, e, c["buffer_m"])["mndwi"]) for b in por_tramo[t]]
        if medible:
            v = (np.concatenate([d[x][m] for _, d, m in bl]) for x in ("verde", "rojo", "borde_rojo"))
            fila[t] = {"despejado": despejado[t], **cifras(*v, s.CFG["min_pixeles"])}
            color_partes[t] = cinta.valores(partes[t], bl, s.CFG["min_pixeles"])
            if despejado[t] < s.CFG["cobertura_minima"]:
                color_partes[t]["v"] = [None] * len(partes[t])
        if despejado[t] >= s.CFG["despejado_minimo"]:
            ruta = f"img/{fecha}/{t}.webp"
            cajas[t], marco = guardar_imagen(bl, e.buffer(FRANJA), RES_TRAMO, DATOS / ruta)
            ficha["imagenes"][t] = ruta
            if medible and any(m.any() for *_, m in bl):
                ruta = f"agua/{fecha}/{t}"
                cinta.capa_mapa(bl, *marco, DATOS / f"{ruta}.webp")
                foto = cinta.junta(bl, s.encuadre(e, c["foto"]))
                cinta.pintar(foto, (s.PX, s.PX * s.ALTO // s.ANCHO), DATOS / f"{ruta}-foto.webp")
                ficha["agua"][t] = [f"{ruta}.webp", f"{ruta}-foto.webp"]
    ficha["estado"] = "con_datos"
    escribir(f"cinta/{fecha}.json", color_partes, None)
    return ficha, {"fecha": fecha, "periodo": periodo, "tramos": fila}, cajas


def sin_vistazos(fila, cobertura_minima):
    """Quita el valor (queda null) si se vio muy poco del tramo."""
    for v in fila["tramos"].values():
        if v["despejado"] < cobertura_minima:
            v.update(verde_rojo=None, ndti=None, ndci=None)
    return fila


def escribir(nombre, obj, sangria=1):
    (DATOS / nombre).parent.mkdir(parents=True, exist_ok=True)
    (DATOS / nombre).write_text(json.dumps(obj, ensure_ascii=False, indent=sangria) + "\n", encoding="utf-8", newline="\n")


def leer(nombre, defecto):
    p = DATOS / nombre
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else defecto


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--minutos", type=float, default=100, help="deja de tomar fechas nuevas pasado este tiempo")
    a.add_argument("--solo", nargs="*", default=[])
    a = a.parse_args()
    inicio, hoy = time.time(), date.today()
    if hoy > s.CFG["hasta"] and not a.solo:
        print("El monitoreo terminó el", s.CFG["hasta"])
        return
    meta = leer("metadata.json", {"cajas": {}, "fechas": []})
    serie = leer("series.json", {"fechas": []})
    fichas = {f["fecha"]: f for f in meta["fechas"]}
    filas = {f["fecha"]: f for f in serie["fechas"]}
    ejes = s.ejes()
    puntos = {t: cobertura.puntos(e) for t, e in ejes.items()}
    partes = {t: cinta.partir(e) for t, e in ejes.items() if s.CFG["tramos"][t].get("medible", True)}

    consultas = [(p, m) for p, d, h in ventanas(hoy, s.CFG["desde"], s.CFG["hasta"]) for m in meses(d, h)]
    with ThreadPoolExecutor(4) as ex:
        listas = list(ex.map(lambda q: s.buscar(*q[1]), consultas))
    pendientes = []
    for (periodo, _), items in zip(consultas, listas):
        for f, its in agrupar(items).items():
            v = fichas.get(f, {})
            vieja = v.get("estado") == "con_datos" and v.get("metodo") != METODO
            if (not a.solo or f in a.solo) and (vieja or v.get("revisados") != [i["id"] for i in its]):
                pendientes.append((periodo, f, its))
    pendientes.sort(key=lambda p: (p[0] != "actual", p[1]))
    print(len(pendientes), "fechas por revisar", flush=True)

    todo = np.array([e.bounds for e in ejes.values()])
    general = caja_geo((*todo[:, :2].min(0), *todo[:, 2:].max(0)), f"EPSG:{s.CFG['epsg']}")

    def guardar():
        escribir("series.json", {"fechas": [sin_vistazos(filas[k], s.CFG["cobertura_minima"]) for k in sorted(filas)]})

    for n, (periodo, f, its) in enumerate(pendientes):
        if time.time() - inicio > a.minutos * 60:
            print("Se acabó el tiempo; quedan", len(pendientes) - n, "para la próxima corrida")
            break
        ficha, fila, cajas = procesar(f, its, ejes, partes, puntos, periodo)
        print(f, periodo, ficha["estado"], {t: v["n"] for t, v in fila["tramos"].items()} if fila else "",
              f"{time.time() - inicio:.0f}s", flush=True)
        fichas[f] = ficha
        filas.pop(f, None)
        if fila:
            filas[f] = fila
        meta["cajas"].update(cajas, general=general)
        escribir("metadata.json", {
            "fuente": "Copernicus Sentinel-2 L2A, vía Earth Search (Element 84) en AWS",
            "min_pixeles": s.CFG["min_pixeles"], "cobertura_minima": s.CFG["cobertura_minima"], "hasta": str(s.CFG["hasta"]),
            "tramos": [{"id": t, "nombre": c["nombre"], "medible": c.get("medible", True),
                        "control": c.get("control", False)} for t, c in s.CFG["tramos"].items()],
            "cajas": meta["cajas"], "fechas": [fichas[k] for k in sorted(fichas)]})
        guardar()
    guardar()
    g = json.loads((s.RAIZ / "geo/rios.geojson").read_text(encoding="utf-8"))
    for f in g["features"]:  # más liviano para celulares: se quitan vértices a menos de 3 m de la línea
        c = shape(f["geometry"]).simplify(0.00003).coords
        f["geometry"]["coordinates"] = [[round(x, 5), round(y, 5)] for x, y, *_ in c]
    escribir("rios.geojson", g, None)
    escribir("cinta.geojson", cinta.geojson(partes), None)


if __name__ == "__main__":
    main()
