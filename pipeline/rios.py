"""Descarga el eje de los ríos y los límites comunales desde OpenStreetMap y define los tramos.

No inventa coordenadas: sólo corta las líneas de OSM. Usa sólo la biblioteca estándar.
"""
import json
import math
import sys
import urllib.parse
import urllib.request
from pathlib import Path

GEO = Path(__file__).parent / "geo"
URL = "https://overpass-api.de/api/interpreter"
CAJA = "(-33.85,-71.25,-33.1,-70.05)"
CONTROL_ESTE = -70.70  # el control va desde aquí hasta la confluencia


def overpass(q):
    r = urllib.request.Request(URL, urllib.parse.urlencode({"data": "[out:json][timeout:50];" + q}).encode(),
                               {"User-Agent": "river-viewer/0.1"})
    return json.load(urllib.request.urlopen(r, timeout=55))["elements"]


def dist(a, b):
    return math.hypot((a[0] - b[0]) * 92800, (a[1] - b[1]) * 111000)


def partir(coords, cortes):
    """Corta una línea en las longitudes dadas, interpolando sobre el propio segmento."""
    partes, actual = [], [coords[0]]
    for a, b in zip(coords, coords[1:]):
        dentro = [c for c in cortes if min(a[0], b[0]) < c < max(a[0], b[0])]
        for c in sorted(dentro, reverse=a[0] > b[0]):
            t = (c - a[0]) / (b[0] - a[0])
            p = [c, a[1] + t * (b[1] - a[1])]
            partes.append(actual + [p])
            actual = [p]
        actual.append(b)
    return partes + [actual]


def linea(v):
    return [[g["lon"], g["lat"]] for g in v["geometry"]]


def nombre(v):
    return v["tags"]["name"]


def main():
    vias = overpass('way["waterway"~"^(river|stream)$"]["name"~"^Río (Mapocho|San Francisco|Maipo)$"]'
                    + CAJA + ";out tags geom;")
    comunas = overpass('rel["boundary"="administrative"]["admin_level"="8"]["name"~"^(Vitacura|Cerro Navia)$"]'
                       + CAJA + ";out tags bb;")
    lim = {c["tags"]["name"]: c["bounds"] for c in comunas}
    if not vias or len(lim) < 2:
        sys.exit("OSM no devolvió los ríos o las comunas esperadas")
    este = lim["Vitacura"]["maxlon"]      # Lo Barnechea | centro
    oeste = lim["Cerro Navia"]["minlon"]  # centro | aguas abajo

    # Confluencia: extremo del Mapocho más cercano a un vértice del Maipo
    maipo = [p for v in vias if nombre(v) == "Río Maipo" for p in linea(v)]
    extremos = [p for v in vias if nombre(v) == "Río Mapocho" for p in (linea(v)[0], linea(v)[-1])]
    conf, d = min(((p, min(dist(p, q) for q in maipo)) for p in extremos), key=lambda x: x[1])
    print(f"cortes: este={este:.5f} oeste={oeste:.5f}; confluencia {conf} a {d:.0f} m del Maipo")

    fs = []
    for v in vias:
        n = nombre(v)
        for c in partir(linea(v), [este, oeste] if n == "Río Mapocho" else [conf[0], CONTROL_ESTE]):
            x = (min(p[0] for p in c) + max(p[0] for p in c)) / 2
            if n == "Río San Francisco":
                t = "san-francisco"
            elif n == "Río Mapocho":
                t = "lo-barnechea" if x > este else "centro" if x > oeste else "aguas-abajo"
            elif conf[0] < x < CONTROL_ESTE:
                t = "control-maipo"
            else:
                continue
            fs.append({"type": "Feature", "properties": {"tramo": t, "osm_id": v["id"], "nombre": n},
                       "geometry": {"type": "LineString", "coordinates": c}})

    todos = [f["geometry"]["coordinates"] for f in fs]
    for t in dict.fromkeys(f["properties"]["tramo"] for f in fs):
        ls = [f["geometry"]["coordinates"] for f in fs if f["properties"]["tramo"] == t]
        km = sum(dist(a, b) for l in ls for a, b in zip(l, l[1:])) / 1000
        sueltos = [e for l in ls for e in (l[0], l[-1])
                   if not any(o is not l and min(dist(e, q) for q in o) < 1 for o in todos)]
        print(f"{t}: {len(ls)} vías, {km:.1f} km, extremos sin conexión {[[round(z, 4) for z in e] for e in sueltos]}")

    GEO.mkdir(exist_ok=True)
    (GEO / "rios.geojson").write_text(json.dumps(
        {"type": "FeatureCollection", "attribution": "© OpenStreetMap contributors, ODbL", "features": fs},
        ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
