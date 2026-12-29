"""Controles que bloquean la publicación. Termina con error si algo no cuadra."""
import json
import sys
from pathlib import Path

DATOS = Path(__file__).parent.parent / "public" / "data"
MAX_MB = 300


def errores_cinta(datos, meta, serie):
    """El color por partes: mismos píxeles que las cifras, nunca un valor con menos del mínimo, y sólo de Sentinel-2."""
    e = []
    for f in meta["fechas"]:
        ajenas = [x["id"] for x in f["escenas"] if not x.get("id", "").startswith("S2")]
        if ajenas:
            e.append(f"{f['fecha']}: escena de otro satélite entre las cifras: {ajenas[0]}")
    filas = {f["fecha"]: f["tramos"] for f in serie["fechas"]}
    hay = {p.stem for p in (datos / "cinta").glob("*.json")}
    e += [f"{f}: cinta sin cifras que la respalden" for f in sorted(hay - set(filas))]
    e += [f"{f}: falta la cinta de color" for f in sorted(set(filas) - hay)]
    if not hay:
        return e
    partes = {}
    for g in json.loads((datos / "cinta.geojson").read_text(encoding="utf-8"))["features"]:
        partes[g["properties"]["t"]] = partes.get(g["properties"]["t"], 0) + 1
    for f in sorted(hay & set(filas)):
        cinta = json.loads((datos / f"cinta/{f}.json").read_text(encoding="utf-8"))
        if {t: len(c["v"]) for t, c in cinta.items()} != partes:
            e.append(f"{f}: la cinta no calza con las partes del mapa")
        for t, c in cinta.items():
            pocos = filas[f][t]["despejado"] < meta["cobertura_minima"]
            if sum(c["n"]) != filas[f][t]["n"]:
                e.append(f"{f} {t}: la cinta usa otros píxeles que las cifras")
            if any((v is None) != (pocos or n < meta["min_pixeles"]) for v, n in zip(c["v"], c["n"])):
                e.append(f"{f} {t}: la cinta no respeta el mínimo de píxeles")
    return e


def errores(datos):
    e = []
    meta = json.loads((datos / "metadata.json").read_text(encoding="utf-8"))
    serie = json.loads((datos / "series.json").read_text(encoding="utf-8"))
    fichas = {f["fecha"]: f for f in meta["fechas"]}
    if len(fichas) != len(meta["fechas"]) or len({f["fecha"] for f in serie["fechas"]}) != len(serie["fechas"]):
        e.append("hay fechas repetidas")
    medibles = {t["id"] for t in meta["tramos"] if t["medible"]}
    for f in serie["fechas"]:
        if fichas.get(f["fecha"], {}).get("estado") != "con_datos":
            e.append(f"{f['fecha']}: tiene cifras pero no ficha de origen")
        if set(f["tramos"]) != medibles:
            e.append(f"{f['fecha']}: tramos inesperados")
        for t, v in f["tramos"].items():
            for k in ("verde_rojo", "ndti", "ndci"):
                if (v[k] is None) != (v["n"] < meta["min_pixeles"] or v["despejado"] < meta["cobertura_minima"]):
                    e.append(f"{f['fecha']} {t} {k}: no respeta el mínimo de píxeles")
                elif v[k] and not v[k]["p25"] <= v[k]["mediana"] <= v[k]["p75"]:
                    e.append(f"{f['fecha']} {t} {k}: percentiles desordenados")
    usadas = set()
    for f in meta["fechas"]:
        if f["estado"] == "con_datos" and not all(x.get("id") and x.get("url") for x in f["escenas"] or [{}]):
            e.append(f"{f['fecha']}: falta la escena de origen")
        for r in [*f["imagenes"].values(), *(r for l in f.get("agua", {}).values() for r in l)]:
            usadas.add(r)
            if not (datos / r).exists():
                e.append(f"falta la imagen {r}")
    e += errores_cinta(datos, meta, serie)
    def exigir(clave, tramos, carpetas=("foto", "mini"), final=""):
        for t in tramos:
            for c in carpetas:
                r = f"{c}/{clave}/{t}{final}.webp"
                usadas.add(r)
                if not (datos / r).exists():
                    e.append(f"falta la imagen {r}")

    fotos, landsat = datos / "fotos.json", datos / "landsat.json"
    if fotos.exists():
        f = json.loads(fotos.read_text(encoding="utf-8"))
        for fecha, por_tramo in f["fechas"].items():
            medido = f.get("cielo", {}).get(fecha, {})
            e += [f"{fecha} {t}: foto sin medir sus nubes" for t, v in por_tramo.items() if (v is None) != (medido.get(t) is None)]
            if not fichas.get(fecha, {}).get("escenas"):
                e.append(f"{fecha}: foto sin escena de origen")
            exigir(fecha, [t for t, v in por_tramo.items() if v is not None])
    if landsat.exists():
        for fecha, f in json.loads(landsat.read_text(encoding="utf-8"))["fechas"].items():
            if "visto" not in f:
                continue  # pasó por el lado del río: no hay fotos que mostrar
            if not f["escenas"] or not all(x.get("id", "").startswith("HLS.L30.") and x.get("url") for x in f["escenas"]):
                e.append(f"{fecha}: foto de Landsat sin escena de origen")
            exigir(f"{fecha}L", f["visto"])
            exigir(f"{fecha}L", f["agua"], ("agua",), "-foto")
    archivos = [p for p in datos.rglob("*") if p.is_file()]
    for p in archivos:
        r = p.relative_to(datos).as_posix()
        if p.suffix.lower() in (".tif", ".tiff"):
            e.append(f"no se publican GeoTIFF: {r}")
        if r.endswith(".webp") and r not in usadas:
            e.append(f"imagen sin ficha de origen: {r}")
    mb = sum(p.stat().st_size for p in archivos) / 1e6
    if mb >= MAX_MB:
        e.append(f"public/data pesa {mb:.0f} MB (máximo {MAX_MB})")
    return e, mb


if __name__ == "__main__":
    lista, mb = errores(DATOS)
    print(*lista, sep="\n")
    print(f"{len(lista)} errores; public/data pesa {mb:.1f} MB")
    sys.exit(bool(lista))
