"""Junta los recortes de prueba.py: mismo lugar en dos fechas, sin y con máscara. Uso: comparar.py FECHA1 FECHA2"""
import sys

import numpy as np
from PIL import Image, ImageDraw

import sentinel as s

N, LADO = 100, 400  # 100 píxeles = 1 km


def agua_por_cuadro(img):
    a = np.asarray(img)
    m = (a == (0, 230, 255)).all(-1) | (a == (255, 255, 0)).all(-1)
    f, c = m.shape[0] // N, m.shape[1] // N
    return m[:f * N, :c * N].reshape(f, N, c, N).sum((1, 3))


def main(*fechas):
    d = s.RAIZ / "tmp" / "prueba"
    tramos = list(s.CFG["tramos"])
    hoja = Image.new("RGB", (4 * LADO, len(tramos) * LADO), "white")
    g = ImageDraw.Draw(hoja)
    for j, t in enumerate(tramos):
        im = [Image.open(d / f"{t}_{f}{x}.png") for x in ("", "_mascara") for f in fechas]
        w = np.minimum(agua_por_cuadro(im[2]), agua_por_cuadro(im[3]))
        f, c = np.unravel_index(w.argmax(), w.shape)
        for i, x in enumerate(im):
            hoja.paste(x.crop((c * N, f * N, c * N + N, f * N + N)).resize((LADO - 6, LADO - 6), 0), (i * LADO, j * LADO))
            g.rectangle((i * LADO, j * LADO, i * LADO + 230, j * LADO + 14), fill="black")
            g.text((i * LADO + 3, j * LADO + 1), f"{t} {fechas[i % 2]}" + (" mascara" if i > 1 else ""), fill="white")
    hoja.save(d / "comparacion.png")


if __name__ == "__main__":
    main(*sys.argv[1:3])
