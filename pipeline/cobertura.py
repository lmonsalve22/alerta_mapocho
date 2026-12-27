"""Qué parte de cada tramo se ve de verdad en cada fecha (dentro de la imagen y sin nubes).

El porcentaje de nubes del catálogo no sirve para esto: ignora lo que queda fuera de la franja del satélite.
Uso: cobertura.py AAAA-MM-DD AAAA-MM-DD
"""
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
from rasterio.warp import transform_geom
from rasterio.windows import from_bounds
from shapely.geometry import shape

import sentinel as s


def puntos(eje, paso=50):
    return np.array([eje.interpolate(d).coords[0] for d in np.arange(0, eje.length, paso)])


def scl_en(item, pts):
    """SCL en cada punto; 0 donde la tesela no tiene datos."""
    sal = np.zeros(len(pts), "uint8")
    huella = shape(transform_geom("EPSG:4326", f"EPSG:{s.CFG['epsg']}", item["geometry"]))
    x0, y0 = pts.min(0) - 40
    x1, y1 = pts.max(0) + 40
    with rasterio.open(item["assets"]["scl"]["href"]) as r:
        b = r.bounds
        hx0, hy0, hx1, hy1 = huella.bounds
        c = (max(x0, b.left, hx0), max(y0, b.bottom, hy0), min(x1, b.right, hx1), min(y1, b.top, hy1))
        if c[0] >= c[2] or c[1] >= c[3]:
            return sal
        w = from_bounds(*c, r.transform).round_offsets().round_lengths()
        a, t = r.read(1, window=w), r.window_transform(w)
    col, fil = ((pts[:, 0] - t.c) // t.a).astype(int), ((pts[:, 1] - t.f) // t.e).astype(int)
    ok = (col >= 0) & (fil >= 0) & (col < a.shape[1]) & (fil < a.shape[0])
    sal[ok] = a[fil[ok], col[ok]]
    return sal


def main(desde, hasta):
    items = s.buscar(desde, hasta)
    pts = {t: puntos(e) for t, e in s.ejes().items()}
    todos = np.vstack(list(pts.values()))
    with ThreadPoolExecutor(8) as ex:
        vals = list(ex.map(lambda i: scl_en(i, todos), items))
    fechas = {}
    for i, v in zip(items, vals):
        f = i["properties"]["datetime"][:10]
        a = fechas.setdefault(f, np.zeros(len(todos), "uint8"))
        a[a == 0] = v[a == 0]
    print("fecha      | " + " | ".join(pts) + "   (visto% / despejado%)")
    for f, v in sorted(fechas.items()):
        cel, k = [], 0
        for t, p in pts.items():
            x = v[k:k + len(p)]
            k += len(p)
            cel.append(f"{(x > 0).mean():4.0%}/{(~np.isin(x, s.CFG['scl_descartar'])).mean():4.0%}".rjust(len(t)))
        print(f, "|", " | ".join(cel))


if __name__ == "__main__":
    main(*sys.argv[1:3])
