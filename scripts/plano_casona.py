"""Capa «Plano de la planta baja» de la casona del Museo de Historia.

El plano arquitectónico de la planta baja (dibujo CAD, con la Calle Junín abajo) se calcó aquí
como rectángulos en píxeles de la imagen y se pasa a WGS84 con las cuatro esquinas del predio
(sede MUSEO de datos/geojson/sede.geojson). Las proporciones coinciden: 861 × 1072 px en el
plano y 29,3 × 36,5 m en el predio.

Orientación del plano: abajo = norte (fachada sobre la Calle Junín), izquierda = este.

Cada sala se enlaza con el elemento de la base que cae adentro (ambientes y puntos de la planta
baja, patios y la casona), así la app abre su ficha al tocarla.

Genera:
  web/data/plano.js                  capa para la app (window.PLANO_PB)
  datos/geojson/plano_planta_baja.geojson
  datos/shp/rect3_plano_pb.*         para ArcMap (si está instalada pyshp)

Uso:  python scripts/plano_casona.py
"""
import json
import os
from datetime import date

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GEO = os.path.join(RAIZ, "datos", "geojson")

# ---------------------------------------------------------------- marco del plano (px)
X_ESTE, X_OESTE = 47, 908      # muro exterior izquierdo (este) y derecho (oeste)
Y_SUR, Y_NORTE = 8, 1080       # muro del fondo (sur) y fachada sobre la Calle Junín (norte)

# ---------------------------------------------------------------- calco del plano (px: x1, y1, x2, y2)
CASONA = [(47, 8), (870, 8), (870, 340), (908, 340), (908, 1080), (47, 1080)]

GALERIAS = [  # galerías alrededor de los patios, pasos entre patios y zaguanes
    ("Galería del patio trasero", (200, 20, 755, 338)),
    (None, (270, 338, 330, 505)),
    (None, (625, 338, 682, 505)),
    ("Galería del patio principal", (200, 505, 755, 885)),
    ("Zaguán", (262, 885, 330, 1068)),
    ("ingreso", (620, 885, 690, 1068)),
]
PATIOS = [
    ("Patio trasero", (258, 100, 697, 283)),
    ("Patio principal", (258, 562, 697, 800)),
]
SALAS = [  # interiores de las salas (caras internas de los muros)
    (60, 20, 185, 95),      # escalera
    (60, 105, 185, 160), (60, 173, 185, 245), (60, 258, 185, 338),
    (770, 20, 860, 92), (770, 100, 860, 160), (770, 180, 860, 265), (770, 275, 860, 338),
    (60, 352, 248, 490), (345, 355, 610, 490), (705, 352, 895, 490),
    (60, 505, 185, 578), (60, 592, 185, 705),
    [(60, 720), (185, 720), (185, 900), (245, 900), (245, 1068), (60, 1068)],   # en L (teatro)
    (770, 505, 895, 578), (770, 592, 895, 715), (770, 728, 895, 885),
    (345, 900, 605, 1068), (705, 900, 895, 1068),
]
PUERTAS = [  # vanos: atraviesan el muro
    (185, 25, 200, 90), (185, 117, 200, 147), (185, 192, 200, 225), (185, 290, 200, 325),
    (185, 520, 200, 555), (185, 655, 200, 690), (185, 820, 200, 858),
    (755, 117, 770, 147), (755, 195, 770, 230), (755, 295, 770, 328),
    (755, 525, 770, 558), (755, 655, 770, 690), (755, 815, 770, 850),
    (105, 338, 140, 352), (105, 490, 140, 505), (105, 705, 140, 720),
    (375, 340, 410, 355), (550, 340, 588, 355),
    (372, 490, 402, 505), (458, 490, 496, 505), (545, 490, 580, 505),
    (820, 490, 858, 505), (820, 885, 858, 900),
    (248, 400, 270, 440), (682, 400, 705, 440),
    (245, 945, 262, 985), (330, 945, 345, 985), (605, 945, 620, 985), (690, 945, 705, 985),
    (270, 1068, 325, 1080), (625, 1068, 685, 1080),   # puertas de calle
]
_XS = (258, 347, 435, 523, 610, 697)
COLUMNAS = ([(x, y) for x in _XS for y in (100, 283)] + [(x, 192) for x in (258, 697)] +
            [(x, y) for x in _XS for y in (562, 800)] + [(x, y) for x in (258, 697) for y in (645, 725)])
ESCALERA = (95, 22, 185, 62)   # zona de peldaños dentro de la escalera


def esquinas_predio():
    """Esquinas NE, NO, SE, SO del predio del museo (sede MUSEO)."""
    sede = json.load(open(os.path.join(GEO, "sede.geojson"), encoding="utf-8"))
    f = next(f for f in sede["features"] if f["properties"]["codigo"] == "MUSEO")
    g = f["geometry"]
    anillo = (g["coordinates"][0][0] if g["type"] == "MultiPolygon" else g["coordinates"][0])[:4]
    ne = max(anillo, key=lambda p: p[0] + p[1])    # más al este y al norte
    so = min(anillo, key=lambda p: p[0] + p[1])
    no = min(anillo, key=lambda p: p[0] - p[1])
    se = max(anillo, key=lambda p: p[0] - p[1])
    return ne, no, se, so


NE, NO, SE, SO = esquinas_predio()


def a_wgs84(x, y):
    """Píxel del plano → [lon, lat] (interpolación bilineal entre las esquinas del predio)."""
    u = (x - X_ESTE) / (X_OESTE - X_ESTE)          # 0 = este, 1 = oeste
    v = (Y_NORTE - y) / (Y_NORTE - Y_SUR)          # 0 = norte, 1 = sur
    return [round((1 - u) * (1 - v) * NE[i] + u * (1 - v) * NO[i] + (1 - u) * v * SE[i] + u * v * SO[i], 7) for i in (0, 1)]


def a_px(lon, lat):
    """[lon, lat] → píxel del plano (inversa por Newton)."""
    x, y = 478.0, 544.0
    for _ in range(25):
        p = a_wgs84(x, y)
        px, py = a_wgs84(x + 1, y), a_wgs84(x, y + 1)
        a, b, c, d = px[0] - p[0], py[0] - p[0], px[1] - p[1], py[1] - p[1]
        det = a * d - b * c
        rx, ry = lon - p[0], lat - p[1]
        x += (d * rx - b * ry) / det
        y += (-c * rx + a * ry) / det
    return x, y


def anillo(forma):
    pts = [(forma[0], forma[1]), (forma[2], forma[1]), (forma[2], forma[3]), (forma[0], forma[3])] if isinstance(forma, tuple) else forma
    return [a_wgs84(x, y) for x, y in pts] + [a_wgs84(*pts[0])]


def dentro(forma, x, y):
    if isinstance(forma, tuple):
        return forma[0] <= x <= forma[2] and forma[1] <= y <= forma[3]
    c = False
    for i in range(len(forma)):
        (x1, y1), (x2, y2) = forma[i], forma[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def metros(a, b):
    """Distancia en metros entre dos [lon, lat] cercanos."""
    import math
    kx = 111320 * math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * 110574)


# Tamaño del nombre en el mapa a zoom 21 (1 m ≈ 14 px): letra mayúscula de 10,5 px.
M_POR_LETRA = 0.57     # ancho de un carácter, en metros
M_POR_LINEA = 0.86     # alto de un renglón, en metros


def renglones(texto, ancho):
    """Renglones que ocupa el texto partido por palabras en un ancho dado (m)."""
    n, usado = 1, 0.0
    for palabra in texto.split():
        largo = len(palabra) * M_POR_LETRA
        if usado and usado + M_POR_LETRA + largo > ancho:
            n, usado = n + 1, largo
        else:
            usado += (M_POR_LETRA if usado else 0) + largo
    return n


def rotulo(forma, texto, punto=None):
    """Dónde va el nombre y cuánto mide de ancho su lugar (m).

    Va en una mitad de la sala que no ocupa su punto, para no taparlo: a un costado del punto o
    arriba/abajo, la primera donde el nombre entra entero; si no entra en ninguna, en la de más ancho."""
    if not isinstance(forma, tuple):                     # sala en L: en la parte ancha, abajo
        xs, ys = [p[0] for p in forma], [p[1] for p in forma]
        a, b, y = min(xs), max(xs), max(ys) - (max(ys) - min(ys)) * 0.2
        return a_wgs84((a + b) / 2, y), round(metros(a_wgs84(a, y), a_wgs84(b, y)), 1)
    x1, y1, x2, y2 = forma
    xm, ym = (x1 + x2) / 2, (y1 + y2) / 2

    def caja(a, b, c, d):   # (centro, ancho m, alto m) de un rectángulo en px
        return a_wgs84((a + b) / 2, (c + d) / 2), metros(a_wgs84(a, c), a_wgs84(b, c)), metros(a_wgs84(a, c), a_wgs84(a, d))

    if punto is None:
        cajas = [caja(x1, x2, y1, y2)]
    else:
        costado = caja(x1, xm, y1, y2) if punto[0] > xm else caja(xm, x2, y1, y2)
        arriba_abajo = caja(x1, x2, y1, ym) if punto[1] > ym else caja(x1, x2, ym, y2)
        cajas = [costado, arriba_abajo] if x2 - x1 >= y2 - y1 else [arriba_abajo, costado]
    largo = max(len(p) for p in texto.split()) * M_POR_LETRA
    for centro, ancho, alto in cajas:
        if largo <= ancho and renglones(texto, ancho) * M_POR_LINEA <= alto:
            return centro, round(ancho, 1)
    centro, ancho, _ = max(cajas, key=lambda c: c[1])
    return centro, round(ancho, 1)


def corto(nombre):
    """Nombre para el plano: sin aclaraciones entre paréntesis."""
    import re
    nombre = re.sub(r"\s*\(.*?\)", "", nombre or "")
    return nombre.replace("Gradas a la planta alta", "Gradas").strip() or None


def elementos_planta_baja():
    """Ambientes y puntos de la planta baja del museo, con su posición en el plano."""
    salida = []
    for capa in ("ambiente", "punto_interes"):
        fc = json.load(open(os.path.join(GEO, capa + ".geojson"), encoding="utf-8"))
        for f in fc["features"]:
            p = f["properties"]
            if not str(p.get("codigo", "")).startswith("MUSEO-MH") or p.get("piso") not in (0, None):
                continue
            x, y = a_px(*f["geometry"]["coordinates"][:2])
            salida.append((capa, p["codigo"], p.get("nombre") or p.get("tipo"), x, y))
    return salida


def construir():
    feats = []

    def poligono(clase, forma, **props):
        feats.append({"type": "Feature", "properties": {"clase": clase, **props},
                      "geometry": {"type": "Polygon", "coordinates": [anillo(forma)]}})

    def linea(clase, pts):
        feats.append({"type": "Feature", "properties": {"clase": clase},
                      "geometry": {"type": "LineString", "coordinates": [a_wgs84(x, y) for x, y in pts]}})

    elementos = elementos_planta_baja()

    def enlace_de(forma):
        for capa, codigo, nombre, x, y in elementos:
            if dentro(forma, x, y):
                return f"{capa}:{codigo}", nombre, (x, y)
        return None, None, None

    poligono("muro", CASONA, nombre="Casona del Museo de Historia", enlace="edificio:MUSEO-MH")
    for nombre, r in GALERIAS:
        if nombre == "ingreso":   # el punto del ingreso está sobre la línea de fachada
            enl, nom, _ = enlace_de((r[0], r[1], r[2], Y_NORTE))
            pos, ancho = rotulo(r, "Ingreso")
            poligono("galeria", r, nombre=nom, enlace=enl, corto="Ingreso", rotulo=pos, ancho=ancho)
        else:
            poligono("galeria", r, nombre=nombre)
    for r in PUERTAS:
        poligono("puerta", r)
    for nombre, r in PATIOS:
        codigo = "MUSEO-MH-PATIO01" if nombre == "Patio principal" else "MUSEO-MH-PATIO02"
        poligono("patio", r, nombre=nombre, corto=nombre, enlace="area:" + codigo,
                 rotulo=a_wgs84((r[0] + r[2]) / 2, r[1] + (r[3] - r[1]) * 0.3))
        linea("patio_x", [(r[0], r[1]), (r[2], r[3])])
        linea("patio_x", [(r[0], r[3]), (r[2], r[1])])
    for i, forma in enumerate(SALAS):
        enl, nom, pt = enlace_de(forma)
        pos, ancho = rotulo(forma, corto(nom), pt) if nom else (None, None)
        poligono("escalera" if i == 0 else "sala", forma, nombre=nom, corto=corto(nom), enlace=enl,
                 rotulo=pos, ancho=ancho)
    x1, y1, x2, y2 = ESCALERA
    for x in range(x1 + 8, x2, 9):
        linea("peldano", [(x, y1), (x, y2)])
    for x, y in COLUMNAS:
        poligono("columna", (x - 7, y - 7, x + 7, y + 7))
    for f in feats:   # sin nulos (más liviano)
        f["properties"] = {k: v for k, v in f["properties"].items() if v is not None}
    return {"type": "FeatureCollection", "features": feats}


def escribir_shp(fc, ruta):
    try:
        import shapefile
    except ImportError:
        print("  (sin pyshp: no se generó el shapefile)")
        return
    from generar import PRJ   # misma proyección que las demás capas
    with shapefile.Writer(ruta, shapeType=shapefile.POLYGON, encoding="utf-8") as w:
        w.field("CLASE", "C", 12)
        w.field("NOMBRE", "C", 80)
        w.field("ENLACE", "C", 40)
        for f in fc["features"]:
            if f["geometry"]["type"] != "Polygon":
                continue
            p = f["properties"]
            w.poly(f["geometry"]["coordinates"])
            w.record(p["clase"], p.get("nombre", ""), p.get("enlace", ""))
    with open(ruta + ".prj", "w") as fh:
        fh.write(PRJ)
    with open(ruta + ".cpg", "w") as fh:
        fh.write("UTF-8")


def main():
    fc = construir()
    hoy = date.today().isoformat()
    meta = {"fuente": "Plano arquitectónico de la planta baja de la casona, calcado y ubicado con las esquinas del predio",
            "generado": hoy}
    with open(os.path.join(GEO, "plano_planta_baja.geojson"), "w", encoding="utf-8") as f:
        json.dump(fc, f, ensure_ascii=False)
    with open(os.path.join(RAIZ, "web", "data", "plano.js"), "w", encoding="utf-8") as f:
        f.write("// GENERADO por scripts/plano_casona.py: plano de la planta baja de la casona (WGS84).\n")
        f.write("window.PLANO_PB = " + json.dumps({**meta, **fc}, ensure_ascii=False) + ";\n")
    escribir_shp(fc, os.path.join(RAIZ, "datos", "shp", "rect3_plano_pb"))
    salas = [f["properties"] for f in fc["features"] if f["properties"]["clase"] in ("sala", "escalera", "galeria", "patio")]
    print(f"{len(fc['features'])} elementos; enlazados:")
    for p in salas:
        if p.get("enlace"):
            print(f"  {p['clase']:9} {p.get('nombre', ''):45} → {p['enlace']}")


if __name__ == "__main__":
    import sys
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    main()
