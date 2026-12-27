"""Prueba de una fecha: cuenta píxeles de agua por tramo y guarda recortes. Uso: prueba.py AAAA-MM-DD [tramo ...]"""
import sys

import numpy as np
from PIL import Image

import sentinel as s


def rgb(d):
    a = np.stack([d["rojo"], d["verde"], d["azul"]], -1)
    return (np.clip(np.nan_to_num(a) / 0.3, 0, 1) ** (1 / 1.6) * 255).astype("uint8")  # mismo realce siempre


def mediana(ds, sel):
    v = np.concatenate([(d["verde"] / d["rojo"])[q] for d, q in zip(ds, sel)])
    return f"{np.median(v):.3f}" if len(v) >= s.CFG["min_pixeles"] else "sin datos suficientes"


def main(fecha, *tramos):
    sal = s.RAIZ / "tmp" / "prueba"
    sal.mkdir(parents=True, exist_ok=True)
    items = s.buscar(fecha, fecha)
    for i in items:
        print(i["id"], "nubes", round(i["properties"]["eo:cloud_cover"], 1), "escala/offset", s.escala(i, "red"), flush=True)
    for t, eje in s.ejes().items():
        if tramos and t not in tramos:
            continue
        bl = list(s.bloques(eje))
        ds = s.leer_todo(items, bl)
        ms = [s.analizar(d, b, eje, s.CFG["tramos"][t]["buffer_m"]) for d, b in zip(ds, bl)]
        n = {k: sum(int(m[k].sum()) for m in ms) for k in ms[0]}
        ambos = [m["mndwi"] & m["ndwi"] for m in ms]
        rojo = np.concatenate([d["rojo"][~np.isnan(d["rojo"])] for d in ds])
        print(f"{fecha} {t}: cauce={n['cauce']} sin_nube={n['limpio']} MNDWI={n['mndwi']} NDWI={n['ndwi']} "
              f"ambos={sum(int(a.sum()) for a in ambos)} | B3/B4 ambos={mediana(ds, ambos)} "
              f"solo_MNDWI={mediana(ds, [m['mndwi'] for m in ms])} | rojo_p0.1={np.percentile(rojo, .1) if len(rojo) else None}",
              flush=True)
        k = s.LADO // 10
        oeste, norte = min(b[0] for b in bl), max(b[3] for b in bl)
        alto, ancho = (norte - min(b[1] for b in bl)) // 10, (max(b[2] for b in bl) - oeste) // 10
        lienzo = np.zeros((alto, ancho, 3), "uint8")
        marca = lienzo.copy()
        for d, m, b in zip(ds, ms, bl):
            f, c = (norte - b[3]) // 10, (b[0] - oeste) // 10
            im = rgb(d)
            lienzo[f:f + k, c:c + k] = im
            im = im.copy()
            im[m["cauce"] & ~m["limpio"]] = (255, 160, 0)               # naranjo: tapado
            im[m["limpio"] & ~m["mndwi"] & ~m["ndwi"]] = (150, 60, 160)  # morado: no parece agua
            im[m["mndwi"] ^ m["ndwi"]] = (255, 255, 0)                   # amarillo: un solo criterio
            im[m["mndwi"] & m["ndwi"]] = (0, 230, 255)                   # celeste: ambos
            marca[f:f + k, c:c + k] = im
        Image.fromarray(lienzo).save(sal / f"{t}_{fecha}.png")
        Image.fromarray(marca).save(sal / f"{t}_{fecha}_mascara.png")


if __name__ == "__main__":
    main(*sys.argv[1:])
