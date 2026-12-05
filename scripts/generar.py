"""
Generador de productos del grupo Rectorado (3) — SIG UAGRM 2026-2 (INF442-SA).

Fuente única de los datos (se editan a mano, con QGIS/ArcMap o exportados desde la app):
    datos/geojson/{sede,edificio,ambiente,punto_interes,area,via}.geojson   (WGS84, EPSG:4326)
    datos/unidad.csv                                                        (organigrama, sin geometría)

Productos que genera:
    db/02_datos_rect3.sql             datos para Supabase/PostGIS (modelo común del grupo 2)
    web/data/rect3.js                 datos locales de la app (funciona sin base de datos)
    datos/shp/rect3_<capa>.shp        shapefiles para ArcMap (GCS_WGS_1984, campos de la plantilla común)
    datos/tabla-infraestructura.csv   tabla de infraestructura del plano final

Uso (desde la carpeta del proyecto):
    python scripts/generar.py                                   regenera todo a partir de datos/
    python scripts/generar.py --importar rect3_capas.json       primero reemplaza datos/geojson/*.geojson con
                                                                lo exportado desde la app (Tabla → GeoJSON o
                                                                Editar → Exportar GeoJSON) y después regenera.
                                                                Los archivos anteriores quedan en datos/geojson/respaldo-<fecha>/
Los shapefiles necesitan la librería pyshp:  python -m pip install pyshp
"""
import csv, datetime, json, math, os, sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GEO = os.path.join(RAIZ, "datos", "geojson")
GRUPO = {"id": 3, "codigo": "RECT3", "tema": "Oficinas administrativas del Rectorado (3)"}
CAPAS = ["sede", "edificio", "ambiente", "punto_interes", "area", "via"]

# Catálogos de la leyenda: copia exacta de los datos iniciales del modelo común.
LEYENDA = [
    # capa, categoria, codigo, nombre, color, icono, orden
    ("ambiente", "administrativo", "OFICINA", "Oficina administrativa", "#1F6FEB", "briefcase", 10),
    ("ambiente", "administrativo", "SECRETARIA", "Secretaría", "#1F6FEB", "file-text", 11),
    ("ambiente", "administrativo", "CAJA", "Caja", "#1F6FEB", "banknote", 12),
    ("ambiente", "academico", "AULA", "Aula", "#8250DF", "presentation", 20),
    ("ambiente", "academico", "LABORATORIO", "Laboratorio", "#8250DF", "flask-conical", 21),
    ("ambiente", "academico", "BIBLIOTECA", "Biblioteca", "#8250DF", "library", 22),
    ("ambiente", "academico", "AUDITORIO", "Auditorio", "#8250DF", "mic", 23),
    ("ambiente", "investigacion_extension", "INVESTIGACION", "Investigación", "#CF222E", "microscope", 30),
    ("ambiente", "investigacion_extension", "EXTENSION", "Extensión", "#CF222E", "handshake", 31),
    ("ambiente", "investigacion_extension", "CENTRO_INTERNO", "Centro interno", "#CF222E", "landmark", 32),
    ("ambiente", "tecnologia", "CPD", "Centro de procesamiento de datos", "#2DA44E", "server", 40),
    ("ambiente", "tecnologia", "SALA_COMPUTO", "Sala de cómputo", "#2DA44E", "monitor", 41),
    ("ambiente", "servicios", "KIOSCO", "Kiosco", "#BC4C00", "store", 50),
    ("ambiente", "servicios", "FOTOCOPIADORA", "Fotocopiadora", "#BC4C00", "printer", 51),
    ("ambiente", "servicios", "COMEDOR", "Comedor", "#BC4C00", "utensils", 52),
    ("ambiente", "servicios", "GUARDERIA", "Guardería", "#BC4C00", "baby", 53),
    ("ambiente", "salud_seguridad", "CONSULTORIO", "Consultorio médico", "#DB2777", "stethoscope", 60),
    ("ambiente", "salud_seguridad", "ENFERMERIA", "Enfermería", "#DB2777", "heart-pulse", 61),
    ("punto_interes", "acceso", "ENTRADA", "Entrada", "#24292F", "door-open", 10),
    ("punto_interes", "acceso", "RAMPA", "Rampa", "#24292F", "accessibility", 11),
    ("punto_interes", "acceso", "GRADAS", "Gradas", "#24292F", "footprints", 12),
    ("punto_interes", "seguridad", "EXTINTOR", "Extintor", "#D1242F", "fire-extinguisher", 20),
    ("punto_interes", "seguridad", "BOTIQUIN", "Botiquín", "#D1242F", "briefcase-medical", 21),
    ("punto_interes", "seguridad", "SALIDA_EMERGENCIA", "Salida de emergencia", "#D1242F", "log-out", 22),
    ("punto_interes", "seguridad", "PUNTO_ENCUENTRO", "Punto de encuentro", "#D1242F", "users", 23),
    ("punto_interes", "servicios_basicos", "SANITARIO", "Sanitario", "#0969DA", "toilet", 30),
    ("punto_interes", "servicios_basicos", "BEBEDERO", "Bebedero", "#0969DA", "glass-water", 31),
    ("area", "deportivo", "CANCHA_FUTBOL", "Cancha de fútbol", "#1A7F37", "goal", 10),
    ("area", "deportivo", "CANCHA_MULTIPLE", "Cancha múltiple", "#1A7F37", "volleyball", 11),
    ("area", "deportivo", "PISTA_ATLETISMO", "Pista de atletismo", "#1A7F37", "timer", 12),
    ("area", "deportivo", "PISCINA", "Piscina", "#1A7F37", "waves", 13),
    ("area", "area_verde", "JARDIN", "Jardín", "#82C91E", "flower", 20),
    ("area", "area_verde", "AREA_VERDE", "Área verde", "#82C91E", "trees", 21),
    ("area", "area_verde", "PLAZA", "Plaza", "#82C91E", "tree-palm", 22),
    ("area", "estacionamiento", "PARQUEO", "Parqueo", "#8C959F", "square-parking", 30),
    ("via", "peatonal", "SENDERO", "Sendero", "#A0522D", "footprints", 10),
    ("via", "peatonal", "ACERA", "Acera", "#A0522D", "footprints", 11),
    ("via", "peatonal", "PASILLO_TECHADO", "Pasillo techado", "#A0522D", "umbrella", 12),
    ("via", "vehicular", "VIA_INTERNA", "Vía interna", "#444C56", "car", 20),
    ("via", "vehicular", "CALLE", "Calle / avenida", "#444C56", "car", 21),
]
CATEGORIA = {(c, cod): cat for c, cat, cod, *_ in LEYENDA}
TIPO_TABLA = {"ambiente": "tipo_ambiente", "punto_interes": "tipo_punto", "area": "tipo_area", "via": "tipo_via"}


# ----------------------------------------------------------------------------------------------
# Geometría (mismas fórmulas que web/js/geo.js): esfera de radio 6 378 137 m.
# PostGIS usa el elipsoide (geography): la diferencia es menor al 0,5 %.
R = 6378137.0

def area_anillo(anillo):
    """Área de un anillo lon/lat en m² (fórmula de Chamberlain y Duquette, la misma de Turf)."""
    total = 0.0
    n = len(anillo)
    for i in range(n - 1):
        lon1, lat1 = anillo[i]
        lon2, lat2 = anillo[i + 1]
        total += math.radians(lon2 - lon1) * (2 + math.sin(math.radians(lat1)) + math.sin(math.radians(lat2)))
    return abs(total * R * R / 2)

def area_m2(geom):
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    return round(sum(area_anillo(p[0]) - sum(area_anillo(h) for h in p[1:]) for p in polys), 1)

def distancia_m(a, b):
    """Haversine."""
    p1, p2 = math.radians(a[1]), math.radians(b[1])
    dp, dl = p2 - p1, math.radians(b[0] - a[0])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

def longitud_m(geom):
    c = geom["coordinates"]
    return round(sum(distancia_m(c[i], c[i + 1]) for i in range(len(c) - 1)), 1)


# ----------------------------------------------------------------------------------------------
def leer():
    capas = {}
    for c in CAPAS:
        with open(os.path.join(GEO, c + ".geojson"), encoding="utf-8") as f:
            capas[c] = json.load(f)["features"]
    with open(os.path.join(RAIZ, "datos", "unidad.csv"), encoding="utf-8-sig") as f:
        unidades = []
        for r in csv.DictReader(f):
            lista = lambda s: [x.strip() for x in (s or "").split(";") if x.strip()]
            unidades.append({
                "codigo": r["CODIGO"], "nombre": r["NOMBRE"], "sigla": r["SIGLA"] or None, "alias": lista(r["ALIAS"]),
                "tipo": r["TIPO"], "padre": r["PADRE"] or None, "responsable": r["RESPONSABL"] or None,
                "cargo_responsable": r["CARGO"] or None, "descripcion": r["DESCRIP"] or None,
                "servicios": lista(r["SERVICIOS"]), "correo": r["CORREO"] or None, "web": r["WEB"] or None,
                "grupo_id": int(r["GRUPO"]) if r["GRUPO"] else None})
    validar(capas, unidades)
    return capas, unidades

def validar(capas, unidades):
    import re
    patron = re.compile(r"^[A-Z0-9]+(-[A-Z0-9]+)*$")
    vistos = set()
    errores = []
    for c, feats in capas.items():
        for f in feats:
            p = f["properties"]
            if not patron.match(p["codigo"] or ""):
                errores.append(f"{c}: código inválido {p['codigo']!r}")
            if (c, p["codigo"]) in vistos:
                errores.append(f"{c}: código repetido {p['codigo']}")
            vistos.add((c, p["codigo"]))
            if c in TIPO_TABLA and (c, p["tipo"]) not in CATEGORIA:
                errores.append(f"{c} {p['codigo']}: tipo {p['tipo']!r} no está en el catálogo")
            # Valores fijos del modelo común (check de la tabla area).
            if c == "area" and p.get("material") not in (None, "cesped_natural", "cesped_sintetico", "cemento", "tierra", "pavimento", "ripio"):
                errores.append(f"area {p['codigo']}: material {p['material']!r} no es válido (cesped_natural, cesped_sintetico, cemento, tierra, pavimento o ripio)")
            if c == "area" and p.get("acceso") not in (None, "publico", "restringido"):
                errores.append(f"area {p['codigo']}: acceso {p['acceso']!r} no es válido")
            for lon, lat in iter_coords(f["geometry"]):
                if not (-180 <= lon <= 180 and -90 <= lat <= 90):
                    errores.append(f"{c} {p['codigo']}: coordenada fuera de WGS84 ({lon}, {lat})")
    codigos_unidad = {u["codigo"] for u in unidades}
    for f in capas["ambiente"]:
        u = f["properties"].get("unidad")
        if u and u not in codigos_unidad:
            errores.append(f"ambiente {f['properties']['codigo']}: unidad {u} no existe en unidad.csv")
    if errores:
        sys.exit("Errores en los datos:\n  " + "\n  ".join(errores))

def iter_coords(g):
    t, c = g["type"], g["coordinates"]
    if t == "Point":
        yield c
    elif t == "LineString":
        yield from c
    elif t == "Polygon":
        for r in c: yield from r
    elif t == "MultiPolygon":
        for p in c:
            for r in p: yield from r


# ----------------------------------------------------------------------------------------------
# SQL
def q(v):
    if v is None or v == "":
        return "null"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, list):
        return "'{}'::text[]" if not v else "array[" + ", ".join(q(x) for x in v) + "]::text[]"
    return "'" + str(v).replace("'", "''") + "'"

def wkt(g):
    t, c = g["type"], g["coordinates"]
    pt = lambda p: f"{p[0]} {p[1]}"
    if t == "Point":
        s = f"POINT({pt(c)})"
    elif t == "LineString":
        s = "LINESTRING(" + ", ".join(pt(p) for p in c) + ")"
    elif t == "Polygon":
        s = "MULTIPOLYGON((" + ", ".join("(" + ", ".join(pt(p) for p in r) + ")" for r in c) + "))"
    else:
        s = "MULTIPOLYGON(" + ", ".join("(" + ", ".join("(" + ", ".join(pt(p) for p in r) + ")" for r in pol) + ")" for pol in c) + ")"
    return f"'SRID=4326;{s}'::geometry"

def ref(tabla, codigo):
    return "null" if not codigo else f"(select id from public.{tabla} where codigo = {q(codigo)})"

def upsert(tabla, cols, filas, conflicto="update"):
    if not filas:
        return ""
    cuerpo = ",\n  ".join("(" + ", ".join(f) + ")" for f in filas)
    if conflicto == "nothing":
        accion = "do nothing"
    else:
        accion = "do update set\n  " + ",\n  ".join(f"{c} = excluded.{c}" for c in cols if c != "codigo")
    return f"insert into public.{tabla} ({', '.join(cols)}) values\n  {cuerpo}\non conflict (codigo) {accion};\n\n"

def generar_sql(capas, unidades):
    g = GRUPO["id"]
    out = [f"""-- =============================================================================
-- Datos del grupo Rectorado (3): Museo de Historia (y sus 5 sub-unidades) y UNAMAZ.
-- GENERADO por scripts/generar.py el {datetime.date.today().isoformat()} — no editar a mano:
-- se editan datos/geojson/*.geojson y datos/unidad.csv y se vuelve a generar.
--
-- Requisitos: haber ejecutado antes 01_modelo_comun.sql.
-- Se puede ejecutar varias veces: cada fila se identifica por su "codigo"
-- (insert ... on conflict (codigo) do update).
-- Sistema de referencia: WGS84 (EPSG:4326).
-- =============================================================================
set search_path = public, extensions;

begin;
"""]
    # sede: el modelo común trae MUSEO con grupo_id = 2; el Museo le toca al grupo 3.
    for f in capas["sede"]:
        p = f["properties"]
        out.append(upsert("sede", ["codigo", "nombre", "tipo", "municipio", "direccion", "geom", "grupo_id"],
                          [[q(p["codigo"]), q(p["nombre"]), q(p["tipo"]), q(p.get("municipio")), q(p.get("direccion")),
                            wkt(f["geometry"]), str(g)]]))
    # unidades: padres primero.
    orden, pendientes = [], list(unidades)
    while pendientes:
        listos = {u["codigo"] for u in orden}
        avance = [u for u in pendientes if not u["padre"] or u["padre"] in listos or
                  u["padre"] not in {x["codigo"] for x in unidades}]
        if not avance:
            sys.exit("unidad.csv: hay un ciclo en PADRE")
        orden += avance
        pendientes = [u for u in pendientes if u not in avance]
    cols_u = ["codigo", "nombre", "sigla", "alias", "tipo", "padre_id", "responsable", "cargo_responsable",
              "descripcion", "servicios", "correo", "web", "grupo_id"]
    for u in orden:
        fila = [q(u["codigo"]), q(u["nombre"]), q(u["sigla"]), q(u["alias"]), q(u["tipo"]), ref("unidad", u["padre"]),
                q(u["responsable"]), q(u["cargo_responsable"]), q(u["descripcion"]), q(u["servicios"]),
                q(u["correo"]), q(u["web"]), q(u["grupo_id"])]
        # Las filas sin grupo (p. ej. RECTORADO) son compartidas: no se pisan si otro grupo ya las cargó.
        out.append(upsert("unidad", cols_u, [fila], "nothing" if u["grupo_id"] is None else "update"))

    filas = []
    for f in capas["edificio"]:
        p = f["properties"]
        filas.append([q(p["codigo"]), q(p["nombre"]), q(p.get("alias") or []), ref("sede", p["sede"]), q(p.get("uso")),
                      q(p.get("pisos")), q(p.get("ascensor")), q(p.get("descripcion")), wkt(f["geometry"]), str(g)])
    out.append(upsert("edificio", ["codigo", "nombre", "alias", "sede_id", "uso", "pisos", "ascensor", "descripcion",
                                   "geom", "grupo_id"], filas))

    filas = []
    for f in capas["ambiente"]:
        p = f["properties"]
        filas.append([q(p["codigo"]), q(p["nombre"]), q(p.get("alias") or []), ref("tipo_ambiente", p["tipo"]),
                      ref("unidad", p.get("unidad")), ref("edificio", p.get("edificio")), ref("sede", p.get("sede")),
                      q(p.get("piso")), q(p.get("referencia")), q(p.get("encargado")), q(p.get("telefono")),
                      q(p.get("horario")), q(p.get("servicios") or []), q(p.get("descripcion")),
                      q(p.get("verificado_en")), wkt(f["geometry"]), str(g)])
    out.append(upsert("ambiente", ["codigo", "nombre", "alias", "tipo_ambiente_id", "unidad_id", "edificio_id", "sede_id",
                                   "piso", "referencia", "encargado", "telefono", "horario", "servicios", "descripcion",
                                   "verificado_en", "geom", "grupo_id"], filas))

    filas = []
    for f in capas["punto_interes"]:
        p = f["properties"]
        filas.append([q(p["codigo"]), ref("tipo_punto", p["tipo"]), q(p.get("nombre")), ref("edificio", p.get("edificio")),
                      ref("sede", p.get("sede")), q(p.get("piso")), q(p.get("accesible")), q(p.get("nota")),
                      q(p.get("extintor_agente")), q(p.get("extintor_kg")), q(p.get("extintor_vence")),
                      q(p.get("verificado_en")), wkt(f["geometry"]), str(g)])
    out.append(upsert("punto_interes", ["codigo", "tipo_punto_id", "nombre", "edificio_id", "sede_id", "piso", "accesible",
                                        "nota", "extintor_agente", "extintor_kg", "extintor_vence", "verificado_en",
                                        "geom", "grupo_id"], filas))

    filas = []
    for f in capas["area"]:
        p = f["properties"]
        filas.append([q(p["codigo"]), ref("tipo_area", p["tipo"]), q(p.get("nombre")), ref("sede", p.get("sede")),
                      ref("unidad", p.get("unidad")), q(p.get("material")), q(p.get("capacidad")),
                      q(p.get("acceso") or "publico"), q(p.get("nota")), q(p.get("verificado_en")),
                      wkt(f["geometry"]), str(g)])
    out.append(upsert("area", ["codigo", "tipo_area_id", "nombre", "sede_id", "unidad_id", "material", "capacidad",
                               "acceso", "nota", "verificado_en", "geom", "grupo_id"], filas))

    filas = []
    for f in capas["via"]:
        p = f["properties"]
        filas.append([q(p["codigo"]), ref("tipo_via", p["tipo"]), q(p.get("nombre")), ref("sede", p.get("sede")),
                      q(p.get("superficie")), q(p.get("techado")), q(p.get("accesible")), q(p.get("verificado_en")),
                      wkt(f["geometry"]), str(g)])
    out.append(upsert("via", ["codigo", "tipo_via_id", "nombre", "sede_id", "superficie", "techado", "accesible",
                              "verificado_en", "geom", "grupo_id"], filas))

    out.append("""commit;

-- Comprobación rápida (debería listar lo cargado por el grupo 3):
-- select 'ambiente' capa, count(*) from ambiente where grupo_id = 3
-- union all select 'punto_interes', count(*) from punto_interes where grupo_id = 3
-- union all select 'via', count(*) from via where grupo_id = 3;
""")
    return "".join(out)


# ----------------------------------------------------------------------------------------------
# Datos para la app (mismo formato que devuelve la función rect3_capas() de la base)
def datos_app(capas, unidades):
    def coleccion(c):
        feats = []
        for f in capas[c]:
            p = dict(f["properties"])
            if f["geometry"]["type"] in ("Polygon", "MultiPolygon"):
                p["area_m2"] = area_m2(f["geometry"])
            if f["geometry"]["type"] == "LineString":
                p["longitud_m"] = longitud_m(f["geometry"])
            if c == "ambiente" or c == "punto_interes":
                if not p.get("sede") and p.get("edificio"):
                    p["sede"] = next((e["properties"]["sede"] for e in capas["edificio"]
                                      if e["properties"]["codigo"] == p["edificio"]), None)
            feats.append({"type": "Feature", "properties": p, "geometry": f["geometry"]})
        return {"type": "FeatureCollection", "features": feats}
    return {
        "fuente": "local",
        "generado": datetime.datetime.now().isoformat(timespec="minutes"),
        "grupo": GRUPO,
        "leyenda": [dict(zip(["capa", "categoria", "codigo", "nombre", "color", "icono", "orden"], x)) for x in LEYENDA],
        "unidades": unidades,
        "sedes": coleccion("sede"), "edificios": coleccion("edificio"), "ambientes": coleccion("ambiente"),
        "puntos": coleccion("punto_interes"), "areas": coleccion("area"), "vias": coleccion("via"),
    }


# ----------------------------------------------------------------------------------------------
# Shapefiles para ArcMap (nombres de campo de la plantilla común, máximo 10 caracteres)
PRJ = ('GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],'
       'PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]')
CAMPOS = {
    "sede": [("CODIGO", "codigo"), ("NOMBRE", "nombre"), ("TIPO", "tipo"), ("MUNICIPIO", "municipio"),
             ("DIRECCION", "direccion"), ("GRUPO", "grupo_id")],
    "edificio": [("CODIGO", "codigo"), ("NOMBRE", "nombre"), ("ALIAS", "alias"), ("SEDE", "sede"), ("USO", "uso"),
                 ("PISOS", "pisos"), ("ASCENSOR", "ascensor"), ("DESCRIP", "descripcion"), ("GRUPO", "grupo_id")],
    "ambiente": [("CODIGO", "codigo"), ("NOMBRE", "nombre"), ("ALIAS", "alias"), ("TIPO", "tipo"), ("UNIDAD", "unidad"),
                 ("EDIFICIO", "edificio"), ("SEDE", "sede"), ("PISO", "piso"), ("REFERENCIA", "referencia"),
                 ("ENCARGADO", "encargado"), ("TELEFONO", "telefono"), ("HORARIO", "horario"),
                 ("SERVICIOS", "servicios"), ("DESCRIP", "descripcion"), ("VERIFICADO", "verificado_en"),
                 ("GRUPO", "grupo_id")],
    "punto_interes": [("CODIGO", "codigo"), ("TIPO", "tipo"), ("NOMBRE", "nombre"), ("EDIFICIO", "edificio"),
                      ("SEDE", "sede"), ("PISO", "piso"), ("ACCESIBLE", "accesible"), ("NOTA", "nota"),
                      ("EXT_AGENTE", "extintor_agente"), ("EXT_KG", "extintor_kg"), ("EXT_VENCE", "extintor_vence"),
                      ("VERIFICADO", "verificado_en"), ("GRUPO", "grupo_id")],
    "area": [("CODIGO", "codigo"), ("TIPO", "tipo"), ("NOMBRE", "nombre"), ("SEDE", "sede"), ("UNIDAD", "unidad"),
             ("MATERIAL", "material"), ("CAPACIDAD", "capacidad"), ("ACCESO", "acceso"), ("NOTA", "nota"),
             ("VERIFICADO", "verificado_en"), ("GRUPO", "grupo_id")],
    "via": [("CODIGO", "codigo"), ("TIPO", "tipo"), ("NOMBRE", "nombre"), ("SEDE", "sede"), ("SUPERFICIE", "superficie"),
            ("TECHADO", "techado"), ("ACCESIBLE", "accesible"), ("VERIFICADO", "verificado_en"), ("GRUPO", "grupo_id")],
}
NUMERICOS = {"PISOS", "PISO", "EXT_KG", "CAPACIDAD", "GRUPO"}

def valor_dbf(v):
    if v is None:
        return None
    if isinstance(v, bool):
        return "S" if v else "N"
    if isinstance(v, list):
        v = ";".join(v)
    s = str(v)
    # El campo DBF admite 254 bytes (no caracteres): en UTF-8 las tildes ocupan 2 bytes.
    if len(s.encode("utf-8")) <= 254:
        return s
    while len((s + "…").encode("utf-8")) > 254:
        s = s[:-1]
    return s + "…"

def generar_shp(app):
    try:
        import shapefile
    except ImportError:
        print("  (shapefiles omitidos: instale pyshp con  python -m pip install pyshp)")
        return
    destino = os.path.join(RAIZ, "datos", "shp")
    os.makedirs(destino, exist_ok=True)
    claves = {"sede": "sedes", "edificio": "edificios", "ambiente": "ambientes", "punto_interes": "puntos",
              "area": "areas", "via": "vias"}
    for capa, campos in CAMPOS.items():
        feats = app[claves[capa]]["features"]
        tipo_geom = feats[0]["geometry"]["type"] if feats else "Point"
        shp_tipo = {"Point": shapefile.POINT, "LineString": shapefile.POLYLINE}.get(tipo_geom, shapefile.POLYGON)
        ruta = os.path.join(destino, "rect3_" + capa)
        extra = []
        if capa in CATEGORIA_CAPAS:
            extra.append(("CATEGORIA", None))
        if shp_tipo == shapefile.POLYGON:
            extra.append(("AREA_M2", "area_m2"))
        if shp_tipo == shapefile.POLYLINE:
            extra.append(("LONG_M", "longitud_m"))
        with shapefile.Writer(ruta, shapeType=shp_tipo, encoding="utf-8") as w:
            for nombre, _ in campos + extra:
                if nombre in NUMERICOS:
                    w.field(nombre, "N", 10, 1 if nombre == "EXT_KG" else 0)
                elif nombre in ("AREA_M2", "LONG_M"):
                    w.field(nombre, "N", 14, 1)
                else:
                    w.field(nombre, "C", 254)
            for f in feats:
                p = f["properties"]
                g = f["geometry"]
                if g["type"] == "Point":
                    w.point(*g["coordinates"])
                elif g["type"] == "LineString":
                    w.line([g["coordinates"]])
                else:
                    polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
                    # Shapefile: anillo exterior en sentido horario, huecos antihorarios.
                    anillos = []
                    for pol in polys:
                        for i, r in enumerate(pol):
                            horario = sum((b[0] - a[0]) * (b[1] + a[1]) for a, b in zip(r, r[1:])) > 0
                            anillos.append(r if horario == (i == 0) else list(reversed(r)))
                    w.poly(anillos)
                fila = []
                for nombre, clave in campos + extra:
                    if nombre == "CATEGORIA":
                        fila.append(CATEGORIA.get((capa, p.get("tipo"))))
                    elif nombre in NUMERICOS or nombre in ("AREA_M2", "LONG_M"):
                        fila.append(p.get(clave))
                    else:
                        fila.append(valor_dbf(p.get(clave)) or "")
                w.record(*fila)
        with open(ruta + ".prj", "w") as f:
            f.write(PRJ)
        with open(ruta + ".cpg", "w") as f:
            f.write("UTF-8")
        print(f"  datos/shp/rect3_{capa}.shp ({len(feats)} elementos)")

CATEGORIA_CAPAS = {"ambiente", "punto_interes", "area", "via"}


# ----------------------------------------------------------------------------------------------
def tabla_infraestructura(app):
    nombres_tipo = {(c, cod): nom for c, _, cod, nom, *_ in LEYENDA}
    filas = []
    for capa, clave, etiqueta in [("sede", "sedes", "Sede"), ("edificio", "edificios", "Edificio"),
                                  ("ambiente", "ambientes", "Ambiente"), ("punto_interes", "puntos", "Punto de interés"),
                                  ("area", "areas", "Área"), ("via", "vias", "Vía")]:
        for f in app[clave]["features"]:
            p = f["properties"]
            g = f["geometry"]
            tipo = p.get("tipo")
            filas.append({
                "CAPA": etiqueta, "GEOMETRIA": {"Point": "Punto", "LineString": "Línea"}.get(g["type"], "Polígono"),
                "CODIGO": p["codigo"], "NOMBRE": p.get("nombre") or "",
                "TIPO": nombres_tipo.get((capa, tipo), tipo or p.get("uso") or ""),
                "CATEGORIA": CATEGORIA.get((capa, tipo), ""),
                "UNIDAD": p.get("unidad") or "", "EDIFICIO": p.get("edificio") or "",
                "PISO": "" if p.get("piso") is None else p["piso"],
                "AREA_M2": p.get("area_m2", ""), "LONGITUD_M": p.get("longitud_m", ""),
                "LON": g["coordinates"][0] if g["type"] == "Point" else "",
                "LAT": g["coordinates"][1] if g["type"] == "Point" else "",
                "VERIFICADO": p.get("verificado_en") or "no", "GRUPO": p.get("grupo_id", ""),
            })
    ruta = os.path.join(RAIZ, "datos", "tabla-infraestructura.csv")
    with open(ruta, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(filas[0].keys()))
        w.writeheader()
        w.writerows(filas)
    print(f"  datos/tabla-infraestructura.csv ({len(filas)} filas)")


def importar(ruta):
    """Reparte el JSON exportado por la app (claves sede, edificio, ambiente, punto_interes, area, via)
    en datos/geojson/<capa>.geojson. Solo conserva los campos del modelo común."""
    import shutil
    with open(ruta, encoding="utf-8-sig") as f:
        d = json.load(f)
    faltan = [c for c in CAPAS if c not in d]
    if faltan:
        sys.exit(f"{ruta}: faltan las capas {', '.join(faltan)} (¿es el archivo rect3_capas.json de la app?)")
    respaldo = os.path.join(GEO, "respaldo-" + datetime.datetime.now().strftime("%Y%m%d-%H%M%S"))
    os.makedirs(respaldo)
    redondear = lambda c: [redondear(x) for x in c] if isinstance(c, list) else round(c, 7)
    for c in CAPAS:
        destino = os.path.join(GEO, c + ".geojson")
        if os.path.exists(destino):
            shutil.copy2(destino, respaldo)
        campos = [clave for _, clave in CAMPOS[c]]
        feats = []
        for f in d[c]["features"]:
            p = f["properties"]
            props = {k: p.get(k) for k in campos}
            for k in ("alias", "servicios"):
                if k in props and props[k] is None:
                    props[k] = []
            # La app completa la sede a partir del edificio; en los archivos se deja vacía (la deduce la base).
            if c in ("ambiente", "punto_interes") and props.get("edificio"):
                props["sede"] = None
            g = {"type": f["geometry"]["type"], "coordinates": redondear(f["geometry"]["coordinates"])}
            feats.append({"type": "Feature", "properties": props, "geometry": g})
        with open(destino, "w", encoding="utf-8", newline="\n") as f:
            json.dump({"type": "FeatureCollection",
                       "crs": {"type": "name", "properties": {"name": "urn:ogc:def:crs:EPSG::4326"}},
                       "features": feats}, f, ensure_ascii=False, indent=1)
            f.write("\n")
        print(f"  datos/geojson/{c}.geojson ({len(feats)} elementos)")
    print(f"  (copia de los archivos anteriores en {os.path.relpath(respaldo, RAIZ)})")


def main():
    if len(sys.argv) > 1:
        if sys.argv[1] in ("--importar", "-i") and len(sys.argv) == 3:
            print(f"Importando {sys.argv[2]}...")
            importar(sys.argv[2])
        else:
            sys.exit("Uso: python scripts/generar.py [--importar rect3_capas.json]")
    capas, unidades = leer()
    print("Generando productos del grupo Rectorado (3)...")
    sql = generar_sql(capas, unidades)
    with open(os.path.join(RAIZ, "db", "02_datos_rect3.sql"), "w", encoding="utf-8", newline="\n") as f:
        f.write(sql)
    print("  db/02_datos_rect3.sql")
    app = datos_app(capas, unidades)
    with open(os.path.join(RAIZ, "web", "data", "rect3.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("// GENERADO por scripts/generar.py: datos locales de la app (se usan si no hay Supabase).\n")
        f.write("window.RECT3_LOCAL = " + json.dumps(app, ensure_ascii=False, indent=1) + ";\n")
    print("  web/data/rect3.js")
    generar_shp(app)
    tabla_infraestructura(app)
    print("Listo.")


if __name__ == "__main__":
    main()
