"""El río por partes: color del agua cada 200 metros y capa que muestra dónde hay agua.

Usa los mismos píxeles de agua con que se calculan las cifras. Una parte con pocos píxeles queda en null.
"""
import numpy as np
import shapely
from PIL import Image, ImageFilter
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.warp import reproject, transform_geom
from shapely.geometry import box, mapping, shape
from shapely.ops import linemerge, substring

import sentinel as s

LARGO = 200                 # metros de río por parte
AZUL = (0, 116, 232)


def partir(eje):
    """El eje cortado en partes de unos 200 m, siempre en el mismo orden."""
    u = linemerge(eje) if eje.geom_type == "MultiLineString" else eje
    r = []
    for l in getattr(u, "geoms", [u]):
        n = max(1, round(l.length / LARGO))
        r += [substring(l, i / n, (i + 1) / n, normalized=True) for i in range(n)]
    return r


def valores(partes, bloques, minimo):
    """Mediana verde/rojo (por 100) y número de píxeles de agua de cada parte. bloques: [(límites, datos, agua)]."""
    arbol, cual, razon = shapely.STRtree(partes), [np.zeros(0, int)], [np.zeros(0)]
    for lim, d, agua in bloques:
        f, c = np.nonzero(agua & (d["verde"] > 0) & (d["rojo"] > 0) & (d["borde_rojo"] > 0))
        if len(f):
            p = shapely.points(lim[0] + c * 10 + 5, lim[3] - f * 10 - 5)
            cual.append(arbol.query_nearest(p, all_matches=False)[1])
            razon.append(d["verde"][f, c].astype("float64") / d["rojo"][f, c])
    cual, razon = np.concatenate(cual), np.concatenate(razon)
    n = np.bincount(cual, minlength=len(partes))
    return {"v": [round(float(np.median(razon[cual == i])) * 100) if k >= minimo else None for i, k in enumerate(n)],
            "n": [int(k) for k in n]}


def geojson(por_tramo):
    """Las partes para el mapa, livianas: vértices a menos de 3 m de la línea se quitan."""
    r = []
    for t, partes in por_tramo.items():
        for i, p in enumerate(partes):
            g = shape(transform_geom(f"EPSG:{s.CFG['epsg']}", "EPSG:4326", mapping(p.simplify(3))))
            r.append({"type": "Feature", "id": len(r), "properties": {"t": t, "i": i},
                      "geometry": {"type": "LineString", "coordinates": [[round(x, 5), round(y, 5)] for x, y in g.coords]}})
    return {"type": "FeatureCollection", "features": r}


def en_foto(partes, caja):
    """Las partes que caen en la foto, como trazos SVG: [[número de parte, trazo], ...]."""
    k, marco, r = s.PX / s.ANCHO, box(*caja), []
    for i, p in enumerate(partes):
        z = p.simplify(3).intersection(marco)
        d = "".join("M" + "L".join(f"{(x - caja[0]) * k:.0f} {(caja[3] - y) * k:.0f}" for x, y in l.coords)
                    for l in getattr(z, "geoms", [z]) if l.geom_type == "LineString" and l.length > 0)
        if d:
            r.append([i, d])
    return r


def junta(bloques, caja):
    """La máscara de agua de una caja a 10 m, armada con los bloques de lectura."""
    sal = np.zeros((round((caja[3] - caja[1]) / 10), round((caja[2] - caja[0]) / 10)), "uint8")
    for lim, _, agua in bloques:
        c = (max(caja[0], lim[0]), max(caja[1], lim[1]), min(caja[2], lim[2]), min(caja[3], lim[3]))
        if c[0] >= c[2] or c[1] >= c[3]:
            continue
        alto, ancho = round((c[3] - c[1]) / 10), round((c[2] - c[0]) / 10)
        f, k = round((lim[3] - c[3]) / 10), round((c[0] - lim[0]) / 10)
        F, K = round((caja[3] - c[3]) / 10), round((c[0] - caja[0]) / 10)
        sal[F:F + alto, K:K + ancho] = agua[f:f + alto, k:k + ancho] * 255
    return sal


def pintar(mascara, tamano, ruta):
    """Guarda el agua en azul sobre fondo transparente. Agranda suavizando el contorno, sin sumar agua."""
    a = np.asarray(Image.fromarray(mascara).resize(tamano, Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.5)), "float32") / 255
    a = np.clip((a - .5) * 4 + .5, 0, 1)  # el borde queda donde estaba: a la mitad entre agua y tierra
    sal = np.zeros((*a.shape, 4), "uint8")
    sal[..., :3], sal[..., 3] = AZUL, a * 255
    ruta.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(sal, "RGBA").save(ruta, "WEBP", quality=60, alpha_quality=70, method=6)


def capa_mapa(bloques, caja, ancho, alto, t, ruta):
    """El agua de un tramo entero, calzada con la imagen del mapa (Web Mercator)."""
    sal = np.zeros((alto, ancho), "uint8")
    for lim, _, agua in bloques:
        parte = np.zeros_like(sal)
        reproject(agua.astype("uint8") * 255, parte, src_transform=from_origin(lim[0], lim[3], 10, 10),
                  src_crs=f"EPSG:{s.CFG['epsg']}", dst_transform=t, dst_crs="EPSG:3857", resampling=Resampling.bilinear)
        sal = np.maximum(sal, parte)
    rgba = np.zeros((alto, ancho, 4), "uint8")
    rgba[..., :3], rgba[..., 3] = AZUL, sal
    ruta.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgba, "RGBA").save(ruta, "WEBP", quality=60, alpha_quality=70, method=6)
