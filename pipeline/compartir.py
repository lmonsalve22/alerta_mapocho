"""Crea public/compartir.jpg (1200x630): el mismo lugar en dos fechas, con el color exagerado del sitio. Uso: compartir.py FECHA1 FECHA2 TRAMO"""
import re
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFont

from procesar import DATOS, leer

MESES = "ene feb mar abr may jun jul ago sep oct nov dic".split()
JS = (DATOS.parent.parent / "src" / "calculos.js").read_text(encoding="utf-8")
ESCALA = [int(n) for n in re.search(r"ESCALA = \[(.*?)\]", JS)[1].split(",")]  # la misma del sitio, no una copia
TONOS = [[int(n) for n in t.split(",")] for t in re.findall(r"\[+(\d+, \d+, \d+)\]", re.search(r"TONOS = (.*)", JS)[1])]


def tono(v):
    a, m, b = ESCALA
    x, y, k = (TONOS[0], TONOS[1], (v - a) / (m - a)) if v < m else (TONOS[1], TONOS[2], (v - m) / (b - m))
    return tuple(round(p + (q - p) * min(1, max(0, k))) for p, q in zip(x, y))


def fuente(t, negrita=True):
    for n in (["segoeuib.ttf", "DejaVuSans-Bold.ttf"] if negrita else ["segoeui.ttf", "DejaVuSans.ttf"]):
        try:
            return ImageFont.truetype(n, t)
        except OSError:
            pass
    raise SystemExit("no encontré una tipografía con tildes")


def pintada(fecha, tramo):
    """La foto en gris con cada parte del río en el color medido ese día."""
    im = ImageEnhance.Brightness(Image.open(DATOS / "foto" / fecha / f"{tramo}.webp").convert("L").convert("RGB")).enhance(0.72)
    g, v = ImageDraw.Draw(im), leer(f"cinta/{fecha}.json", None)[tramo]["v"]
    lineas = [([tuple(map(float, p.split())) for p in s.split("L")], v[i])
              for i, d in leer("fotos.json", None)["partes"][tramo] for s in d.split("M") if s and v[i] is not None]
    for ancho, color in ((26, lambda _: "white"), (18, tono)):
        for puntos, valor in lineas:
            g.line(puntos, fill=color(valor), width=ancho, joint="curve")
            for x, y in (puntos[0], puntos[-1]):
                g.ellipse((x - ancho / 2, y - ancho / 2, x + ancho / 2, y + ancho / 2), fill=color(valor))
    return im


def main(f1, f2, tramo):
    hoja = Image.new("RGB", (1200, 630), "#0e1a16")
    g = ImageDraw.Draw(hoja)
    for i, f in enumerate((f1, f2)):
        hoja.paste(pintada(f, tramo).crop((300, 80, 897, 496)), (i * 603, 0))
        t = f"{int(f[8:])} {MESES[int(f[5:7]) - 1]} {f[:4]}"
        g.rectangle((i * 603 + 16, 16, i * 603 + 40 + g.textlength(t, font=fuente(30)), 64), fill="#0e1a16")
        g.text((i * 603 + 28, 20), t, font=fuente(30), fill="white")
    g.text((40, 430), "¿Qué pasó con el río Mapocho?", font=fuente(56), fill="white")
    g.text((40, 514), "Mira cómo cambió su color desde el satélite", font=fuente(34, False), fill="white")
    g.text((40, 572), "Color exagerado para notar el cambio. No es el real.", font=fuente(24, False), fill="#c3cfc9")
    hoja.save(DATOS.parent / "compartir.jpg", quality=88)


if __name__ == "__main__":
    main(*sys.argv[1:4])
