"""Pruebas de la lógica. Los números de aquí son casos de prueba, nunca se publican."""
import json
from datetime import date

import numpy as np
import pytest
from shapely.geometry import LineString

import fotos
import procesar as p
import sentinel as s
import validar


def item(aplicado):
    return {"assets": {"red": {"raster:bands": [{"scale": 0.0001, "offset": -0.1}]}},
            "properties": {"earthsearch:boa_offset_applied": aplicado}}


def test_offset_no_se_resta_dos_veces():
    assert s.escala(item(True), "red") == (0.0001, 0.0)
    assert s.escala(item(False), "red") == (0.0001, -0.1)


def test_indices():
    r = p.cifras(np.full(10, .12), np.full(10, .10), np.full(10, .11), 10)
    assert r["verde_rojo"]["mediana"] == 1.2
    assert r["ndti"]["mediana"] == pytest.approx((.10 - .12) / .22, abs=1e-4)
    assert r["ndci"]["mediana"] == pytest.approx((.11 - .10) / .21, abs=1e-4)


def test_umbral_deja_vacio():
    u = np.ones(9)
    assert p.cifras(u, u, u, 10) == {"n": 9, "verde_rojo": None, "ndti": None, "ndci": None}
    assert p.cifras(np.ones(10), np.ones(10), np.ones(10), 10)["verde_rojo"] is not None


def test_teselas_de_un_dia_son_una_fecha():
    it = [{"id": i, "properties": {"datetime": "2026-10-11T14:40:00Z"}} for i in ("b_1", "a_0", "a_0")]
    r = p.agrupar(it)
    assert list(r) == ["2026-10-11"] and [i["id"] for i in r["2026-10-11"]] == ["a_0", "b_1"]


def test_linea_base_usa_los_mismos_meses():
    v = p.ventanas(date(2026, 12, 27), date(2026, 10, 1), date(2027, 3, 31))
    assert v[0] == ("actual", date(2026, 10, 1), date(2026, 12, 27))
    assert [x[1:] for x in v[1:]] == [(date(a, 10, 1), date(a, 12, 31)) for a in (2025, 2024, 2023)]
    v = p.ventanas(date(2027, 2, 5), date(2026, 10, 1), date(2027, 3, 31))
    assert v[3][1:] == (date(2023, 10, 1), date(2024, 2, 28))


def test_agua_turbia_no_se_descarta_y_nube_si():
    n = s.LADO // 10
    d = {k: np.full((n, n), .1, "float32") for k in s.CFG["bandas"]}
    d["nir"][:], d["swir1"][:], d["scl"][:] = .15, .05, 5  # NIR alto: NDWI la botaría
    d["scl"][:, :n // 2] = 9
    m = s.analizar(d, (0, 0, s.LADO, s.LADO), LineString([(0, 2560), (s.LADO, 2560)]), 30)
    assert m["mndwi"][:, n // 2:].sum() == m["cauce"][:, n // 2:].sum() > 0
    assert m["mndwi"][:, :n // 2].sum() == 0


def test_un_vistazo_entre_nubes_no_da_valor():
    f = {"tramos": {"a": {"n": 60, "despejado": .01, "verde_rojo": 1, "ndti": 1, "ndci": 1}, "b": {"n": 60, "despejado": .5, "verde_rojo": 1}}}
    r = p.sin_vistazos(f, .1)["tramos"]
    assert r["a"]["verde_rojo"] is None and r["a"]["n"] == 60 and r["b"]["verde_rojo"] == 1


def test_validador_detecta_problemas(tmp_path):
    v = {"p25": 1, "mediana": 1, "p75": 1}
    meta = {"min_pixeles": 10, "cobertura_minima": .1, "tramos": [{"id": "x", "medible": True}],
            "fechas": [{"fecha": "2026-10-14", "estado": "con_datos", "escenas": [{"id": "e", "url": "u"}], "imagenes": {}}]}
    def correr(n):
        fila = {"n": n, "despejado": 1, "verde_rojo": v, "ndti": v, "ndci": v}
        (tmp_path / "metadata.json").write_text(json.dumps(meta))
        (tmp_path / "series.json").write_text(json.dumps({"fechas": [{"fecha": "2026-10-14", "tramos": {"x": fila}}]}))
        return validar.errores(tmp_path)[0]
    assert correr(10) == []
    assert len(correr(9)) == 3
    (tmp_path / "a.tif").write_bytes(b"x")
    assert any("GeoTIFF" in e for e in correr(10))


def test_validador_exige_origen_y_archivo_en_las_fotos(tmp_path):
    meta = {"min_pixeles": 10, "cobertura_minima": .1, "tramos": [],
            "fechas": [{"fecha": "2026-12-23", "estado": "nublado", "escenas": [{"id": "e", "url": "u"}], "imagenes": {}}]}
    (tmp_path / "metadata.json").write_text(json.dumps(meta))
    (tmp_path / "series.json").write_text('{"fechas": []}')
    (tmp_path / "fotos.json").write_text('{"fechas": {"2026-12-23": {"x": 0}, "2026-12-24": {"x": null}}}')
    e = validar.errores(tmp_path)[0]
    assert sorted(e) == ["2026-12-24: foto sin escena de origen",
                         "falta la imagen foto/2026-12-23/x.webp", "falta la imagen mini/2026-12-23/x.webp"]
    (tmp_path / "mini").mkdir()
    (tmp_path / "mini/suelta.webp").write_bytes(b"x")
    assert "imagen sin ficha de origen: mini/suelta.webp" in validar.errores(tmp_path)[0]


def test_el_contorno_calza_con_la_foto():
    eje = LineString([(0, 0), (10000, 0)])
    caja = fotos.encuadre(eje, 1)
    assert caja == (8200, -900, 11800, 900)
    d = fotos.trazo(eje, caja, 45)
    nums = [tuple(map(int, p.split())) for p in d.strip("MZ").split("L")]
    ys = [y for _, y in nums]
    assert (min(ys), max(ys)) == (285, 315)           # 45 m a cada lado del centro (300), a 3 m por punto
    assert max(x for x, _ in nums) in range(610, 618)  # el río termina en el centro, más el borde redondeado
