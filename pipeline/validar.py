"""Controles que bloquean la publicación. Termina con error si algo no cuadra."""
import json
import sys
from pathlib import Path

DATOS = Path(__file__).parent.parent / "public" / "data"
MAX_MB = 300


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
        for r in f["imagenes"].values():
            usadas.add(r)
            if not (datos / r).exists():
                e.append(f"falta la imagen {r}")
    fotos = datos / "fotos.json"
    if fotos.exists():
        for fecha, por_tramo in json.loads(fotos.read_text(encoding="utf-8"))["fechas"].items():
            if not fichas.get(fecha, {}).get("escenas"):
                e.append(f"{fecha}: foto sin escena de origen")
            for t, v in por_tramo.items():
                if v is not None:
                    for r in (f"foto/{fecha}/{t}.webp", f"mini/{fecha}/{t}.webp"):
                        usadas.add(r)
                        if not (datos / r).exists():
                            e.append(f"falta la imagen {r}")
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
