"""Crea public/compartir.jpg (1200x630) con dos recortes reales ya publicados. Uso: compartir.py FECHA1 FECHA2 TRAMO PARTE (0 = oeste, 1 = este)"""
import sys

from PIL import Image, ImageDraw, ImageFont

from procesar import DATOS, leer

MESES = "ene feb mar abr may jun jul ago sep oct nov dic".split()


def fuente(t, negrita=True):
    for n in (["segoeuib.ttf", "DejaVuSans-Bold.ttf"] if negrita else ["segoeui.ttf", "DejaVuSans.ttf"]):
        try:
            return ImageFont.truetype(n, t)
        except OSError:
            pass
    raise SystemExit("no encontré una tipografía con tildes")


def main(f1, f2, tramo, parte):
    p = sorted(c for f in leer("rios.geojson", None)["features"] if f["properties"]["tramo"] == tramo for c in f["geometry"]["coordinates"])
    lon, lat = p[int((len(p) - 1) * float(parte))]
    o, s, e, n = leer("metadata.json", None)["cajas"][tramo]
    x, y = (lon - o) / (e - o), (n - lat) / (n - s)
    hoja = Image.new("RGB", (1200, 630), "#0e1a16")
    g = ImageDraw.Draw(hoja)
    for i, f in enumerate((f1, f2)):
        im = Image.open(DATOS / "img" / f / f"{tramo}.webp").convert("RGB")
        cx, cy, a, h = int(im.width * x), int(im.height * y), 149, 104
        hoja.paste(im.crop((cx - a // 2, cy - h // 2, cx - a // 2 + a, cy - h // 2 + h)).resize((597, 416), Image.LANCZOS), (i * 603, 0))
        t = f"{int(f[8:])} {MESES[int(f[5:7]) - 1]} {f[:4]}"
        ancho = g.textlength(t, font=fuente(30))
        g.rectangle((i * 603 + 16, 16, i * 603 + 40 + ancho, 64), fill="#0e1a16")
        g.text((i * 603 + 28, 20), t, font=fuente(30), fill="white")
    g.text((40, 440), "Río Mapocho: qué pasó y cuándo", font=fuente(56), fill="white")
    g.text((40, 530), "Compara el color del río con imágenes satelitales", font=fuente(34, False), fill="white")
    hoja.save(DATOS.parent / "compartir.jpg", quality=88)


if __name__ == "__main__":
    main(*sys.argv[1:5])
