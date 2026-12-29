"""Fotos livianas del río para la portada: el mismo encuadre en cada pasada del satélite, con nubes incluidas.

Escribe public/data/fotos.json, foto/FECHA/TRAMO.webp y mini/FECHA/TRAMO.webp. Sólo procesa lo que falta.
"""
import json
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
import rasterio.errors
from PIL import Image
from rasterio.enums import Resampling
from rasterio.warp import transform
from rasterio.windows import from_bounds
from shapely.geometry import box

import cinta
import sentinel as s
from procesar import DATOS, color, escribir, leer
from sentinel import ALTO, ANCHO, PX, encuadre

AGUA = 45                  # metros a cada lado del eje que se destacan


def trazo(eje, caja, ancho_m):
    """Contorno del río dentro de la foto, en puntos de la foto (para SVG)."""
    zona = eje.buffer(ancho_m).intersection(box(*caja)).simplify(4)
    k = PX / ANCHO
    anillos = [r for z in getattr(zona, "geoms", [zona]) for r in (z.exterior, *z.interiors)]
    return "".join("M" + "L".join(f"{(x - caja[0]) * k:.0f} {(caja[3] - y) * k:.0f}" for x, y in r.coords[:-1]) + "Z" for r in anillos)


def geo(x, y):
    """De metros UTM a [longitud, latitud], como lo pide el mapa."""
    a, b = transform(f"EPSG:{s.CFG['epsg']}", "EPSG:4326", [x], [y])
    return [round(a[0], 6), round(b[0], 6)]


def recorte(items, caja):
    """Azul, verde, rojo y SCL del encuadre a 10 m, juntando teselas de la misma fecha."""
    alto, ancho = ALTO // 10, ANCHO // 10
    sal = {k: np.full((alto, ancho), np.nan, "float32") for k in ("rojo", "verde", "azul", "scl")}
    for it in items:
        if not np.isnan(sal["rojo"]).any():
            break
        for k in sal:
            activo = s.CFG["bandas"][k]
            with rasterio.open(it["assets"][activo]["href"]) as f:
                a = f.read(1, window=from_bounds(*caja, f.transform), out_shape=(alto, ancho), boundless=True, fill_value=0,
                           resampling=Resampling.nearest if k == "scl" else Resampling.bilinear).astype("float32")
            a[a == 0] = np.nan
            if k != "scl":
                e, o = s.escala(it, activo)
                a = a * e + o
            hueco = np.isnan(sal[k])
            sal[k][hueco] = a[hueco]
    return sal


def visible(scl, eje, caja):
    """Parte del río del encuadre que se ve sin nubes, sombra ni nieve."""
    from rasterio.features import geometry_mask
    from rasterio.transform import from_origin
    m = geometry_mask([eje.buffer(15)], scl.shape, from_origin(caja[0], caja[3], 10, 10), invert=True, all_touched=True)
    v = np.nan_to_num(scl[m])
    return round(float((~np.isin(v, s.CFG["scl_descartar"])).mean()), 2)


def cielo(scl):
    """Parte de la foto completa sin nubes, sombra ni nieve: el río puede verse entero en una foto llena de nubes."""
    return round(float((~np.isin(np.nan_to_num(scl), s.CFG["scl_descartar"])).mean()), 3)


def guardar(d, clave, tramo):
    a = color(d)
    a[:, np.isnan(d["rojo"]) | np.isnan(d["verde"]) | np.isnan(d["azul"])] = 128  # sin dato: gris, para no parecer agua ni sombra
    foto = Image.fromarray(a.transpose(1, 2, 0), "RGB")
    for carpeta, ancho, calidad in (("foto", PX, 70), ("mini", 320, 62)):
        ruta = DATOS / carpeta / clave / f"{tramo}.webp"
        ruta.parent.mkdir(parents=True, exist_ok=True)
        foto.resize((ancho, ancho * ALTO // ANCHO), Image.LANCZOS).save(ruta, "WEBP", quality=calidad, method=6)


def hacer(fecha, items, tramo, eje, caja):
    d = s.con_reintento(recorte, items, caja)
    if np.isnan(d["rojo"]).mean() > 0.01:
        return None, None  # la órbita no cubre el encuadre completo
    guardar(d, fecha, tramo)
    return visible(d["scl"], eje, caja), cielo(d["scl"])


def main():
    t0 = time.time()
    meta, ejes = leer("metadata.json", None), s.ejes()
    fotos = leer("fotos.json", {"fechas": {}})
    cajas = {t: encuadre(e, s.CFG["tramos"][t]["foto"]) for t, e in ejes.items()}
    if fotos.get("cajas") != {t: list(c) for t, c in cajas.items()}:
        fotos["fechas"], fotos["cielo"] = {}, {}  # cambió el encuadre: se rehace todo para que las fotos calcen
    limpias = fotos.setdefault("cielo", {})
    faltan = []
    for f in meta["fechas"]:
        if f["estado"] == "sin_cobertura":
            continue
        listos = limpias.get(f["fecha"], {})
        # De años anteriores sólo interesan los días bien despejados.
        ts = [t for t in ejes if t not in listos and (f["periodo"] == "actual" or f["despejado"][t] >= 0.95)]
        if ts:
            faltan.append((f, ts))
    print(sum(len(t) for _, t in faltan), "fotos por hacer", flush=True)
    meses = sorted({f["fecha"][:7] for f, _ in faltan})
    with ThreadPoolExecutor(4) as ex:
        listas = ex.map(lambda m: s.buscar(f"{m}-01", f"{m}-{31 if m[5:] in ('10', '12', '01', '03') else 30 if m[5:] == '11' else 28}"), meses)
    items = {i["id"]: i for l in listas for i in l}
    trabajos = [(f["fecha"], [items[e["id"]] for e in f["escenas"]], t) for f, ts in faltan for t in ts]
    fallas = 0

    def intentar(w):
        try:
            return hacer(w[0], w[1], w[2], ejes[w[2]], cajas[w[2]]), None
        except rasterio.errors.RasterioIOError as e:
            return None, e  # se anota y queda para la próxima corrida: nunca una foto a medias

    with ThreadPoolExecutor(8) as ex:
        for (fecha, _, t), (v, error) in zip(trabajos, ex.map(intentar, trabajos)):
            if error:
                fallas += 1
                print("pendiente por la red:", fecha, t, flush=True)
            else:
                fotos["fechas"].setdefault(fecha, {})[t], limpias.setdefault(fecha, {})[t] = v
    centros = {t: geo((c[0] + c[2]) / 2, (c[1] + c[3]) / 2) for t, c in cajas.items()}
    esquinas = {t: [geo(c[0], c[3]), geo(c[2], c[3]), geo(c[2], c[1]), geo(c[0], c[1])] for t, c in cajas.items()}
    escribir("fotos.json", {"cajas": {t: list(c) for t, c in cajas.items()}, "centros": centros, "esquinas": esquinas,
                            "rio": {t: trazo(e, cajas[t], max(AGUA, s.CFG["tramos"][t]["buffer_m"])) for t, e in ejes.items()},
                            "partes": {t: cinta.en_foto(cinta.partir(e), cajas[t]) for t, e in ejes.items() if s.CFG["tramos"][t].get("medible", True)},
                            "fechas": {k: fotos["fechas"][k] for k in sorted(fotos["fechas"])},
                            "cielo": {k: limpias[k] for k in sorted(limpias)}}, None)
    print(f"listo en {time.time() - t0:.0f} s; {fallas} fotos pendientes")


if __name__ == "__main__":
    main()
