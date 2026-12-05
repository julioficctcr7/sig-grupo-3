"""Recorrido virtual 360° del Museo de Historia: índice de escenas y fotos para el visor propio.

Lee el recorrido que la UAGRM publica en la página del museo (visitasvirtualesbolivia.com),
saca sus 101 escenas en el orden del original (escena N = vista #media=N+1), con sus conexiones
(flechas) y carteles, y escribe web/r360/escenas.js. Con --fotos descarga además las caras del
cubo (6 caras × 2 × 2 mosaicos de 512 px, .avif) en web/r360/NNN/ y la miniatura mini.avif.

    python scripts/r360_escenas.py            # solo el índice (descarga 2 archivos de texto)
    python scripts/r360_escenas.py --fotos    # índice + fotos que falten (~31 MB la primera vez)

Solo biblioteca estándar. Las zonas (salas) se definen a mano en ZONAS, a partir de los carteles
y del menú del recorrido original; si el original cambia, revisar esa tabla.
"""
import concurrent.futures
import json
import os
import re
import sys
import urllib.request

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FUENTE = 'https://www.visitasvirtualesbolivia.com/visitas/museouagrm/'
CACHE = os.path.join(RAIZ, 'datos', 'r360_fuente')
SALIDA = os.path.join(RAIZ, 'web', 'r360')
FILAS = 2          # se usa el nivel de detalle del original con caras de 2 × 2 mosaicos de 512 px (1024 px);
                   # su número cambia según la foto (3 en la mayoría, 2 en la aérea y en las fotos sueltas)
CARAS = 'frbldu'   # frente, derecha, atrás, izquierda, arriba, abajo


def r(a, b):
    return list(range(a, b + 1))


# (nombre, piso 0/1, escenas, códigos del mapa que abren esa zona con «Ver en 360°»)
ZONAS = [
    ('Vista aérea de la casona', 0, [0], ['MUSEO-MH', 'MUSEO-MH-DIR', 'MUSEO-MH-CEC', 'MUSEO-MH-CIHP']),
    ('Ingreso por calle Junín', 0, [1, 2], ['MUSEO-MH-ENT01']),
    ('Sala Gabriel René Moreno', 0, r(3, 14), ['MUSEO-MH-SGRM']),
    ('Sala de Cultura Chiquitana', 0, r(15, 23) + r(49, 52), ['MUSEO-MH-SCHI']),
    ('Exposiciones de planta baja', 0, r(24, 39), []),
    ('Patio y galerías', 0, [40, 41, 42, 43, 45, 46], ['MUSEO-MH-PATIO01']),
    ('Archivo Histórico', 0, [44], ['MUSEO-MH-AH']),
    ('Descanso de la escalera (planta alta)', 1, [47], []),
    ('Biblioteca Histórica', 1, [48], ['MUSEO-MH-BH']),
    ('Historia de Santa Cruz', 1, r(53, 64) + [99, 100], []),
    ('Santa Cruz de antaño (Sala Armando Jordán)', 1, r(65, 72), []),
    ('Galería de planta alta', 1, r(73, 76), []),
    ('Arqueología en Santa Cruz', 1, r(77, 98), []),
]
CAMARA_INICIAL = {0: [5.8, -32.6]}  # yaw, pitch de la vista aérea en el original; las demás 0, 0
CARTELES_OMITIDOS = ('CUESTIONARIO', 'INFORMACI')


def bajar(url, destino):
    if os.path.exists(destino) and os.path.getsize(destino) > 0:
        return False
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    pet = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (proyecto SIG UAGRM)'})
    with urllib.request.urlopen(pet, timeout=60) as resp:
        datos = resp.read()
    with open(destino + '.tmp', 'wb') as f:
        f.write(datos)
    os.replace(destino + '.tmp', destino)
    return True


def objeto(t, idx):
    """Texto del objeto JSON {...} que contiene la posición idx."""
    prof, i = 0, idx
    while i > 0:
        c = t[i]
        if c == '}':
            prof += 1
        elif c == '{':
            if prof == 0:
                break
            prof -= 1
        i -= 1
    ini, prof, j, en_cadena = i, 0, i, False
    while j < len(t):
        c = t[j]
        if en_cadena:
            if c == '\\':
                j += 2
                continue
            if c == '"':
                en_cadena = False
        elif c == '"':
            en_cadena = True
        elif c == '{':
            prof += 1
        elif c == '}':
            prof -= 1
            if prof == 0:
                return t[ini:j + 1]
        j += 1
    return ''


def escenas(script, textos):
    pos = {m.group(1): m.start() for m in re.finditer(r'"id":"(\w+)"', script)}
    obj = lambda i: objeto(script, pos[i]) if i in pos else ''
    panos = {}
    for pid in [k for k in pos if k.startswith('panorama_') and not k.endswith('_camera')]:
        o = obj(pid)
        if '"class":"Panorama"' in o:
            lab = re.search(r'"data":\{"label":"([^"]*)"', o)
            panos[pid] = (lab.group(1) if lab else '', o)

    # Orden de la lista principal del original: aérea, 01..48, 4 fotos IMG_20230822, 49..94, 2 fotos IMG_20230901
    def clave(pid):
        lab = panos[pid][0]
        if lab.startswith('PANO AEREO'):
            return (0, 0, '')
        if lab.isdigit():
            n = int(lab)
            return (1, n, '') if n <= 48 else (3, n, '')
        return (2, 0, lab) if lab.startswith('IMG_20230822') else (4, 0, lab)

    orden = sorted(panos, key=clave)
    ix = {pid: n for n, pid in enumerate(orden)}
    res = []
    for n, pid in enumerate(orden):
        o = panos[pid][1]
        adj = []
        m = re.search(r'"adjacentPanoramas":\[(.*?)\],"', o)
        for a in re.finditer(r'\{(?:[^{}]|\{[^{}]*\})*\}', m.group(1) if m else ''):
            s = a.group(0)
            p2 = re.search(r'"panorama":"this\.(panorama_\w+)"', s)
            y = re.search(r'"yaw":(-?[\d.]+)', s)
            if p2 and y and p2.group(1) in ix and not any(x[0] == ix[p2.group(1)] for x in adj):
                adj.append([ix[p2.group(1)], round(float(y.group(1)), 1)])
        tx = []
        ovs = re.search(r'"overlays":\[([^\]]*)\]', o)
        for ov in re.findall(r'this\.(overlay_\w+)', ovs.group(1) if ovs else ''):
            for it in re.findall(r'this\.(\w*TextImage_\w+)', obj(ov)):
                texto = ' '.join((textos.get(it + '.text') or '').split())
                if not texto or texto.upper().startswith(CARTELES_OMITIDOS):
                    continue
                vs = re.findall(r'"yaw":(-?[\d.]+)[^{}]*?"pitch":(-?[\d.]+)|"pitch":(-?[\d.]+)[^{}]*?"yaw":(-?[\d.]+)', obj(it))
                pts = [(float(a or d), float(b or c)) for a, b, c, d in vs]
                if pts:
                    tx.append([texto, round(sum(p[0] for p in pts) / len(pts), 1), round(sum(p[1] for p in pts) / len(pts), 1)])
        # Niveles de detalle de la foto: url …/{face}/<nivel>/{row}_{column}.avif con su rowCount.
        cerca = script[max(0, pos[pid] - 6000): pos[pid] + 6000]
        niveles = re.findall(r'"url":"media/' + pid + r'_0/\{face\}/(\d+)/\{row\}_\{column\}\.avif"[^{}]*?"rowCount":(\d+)', cerca)
        nivel = next((int(nv) for nv, filas in niveles if int(filas) == FILAS), None)
        if nivel is None:
            sys.exit(f'{pid}: no tiene un nivel de {FILAS} × {FILAS} mosaicos ({niveles})')
        res.append({'id': pid, 'adj': adj, 'tx': tx, 'nivel': nivel})
    return res


def main():
    os.makedirs(CACHE, exist_ok=True)
    rs, rt = os.path.join(CACHE, 'script_general.js'), os.path.join(CACHE, 'es.txt')
    bajar(FUENTE + 'script_general.js', rs)
    bajar(FUENTE + 'locale/es.txt', rt)
    script = open(rs, encoding='utf-8', errors='replace').read()
    textos = {}
    for linea in open(rt, encoding='utf-8', errors='replace'):
        if '=' in linea:
            k, v = linea.split('=', 1)
            textos[k.strip()] = re.sub('<[^>]+>', '', v).strip().rstrip('\\').strip()
    esc = escenas(script, textos)

    zona_de = {}
    for z, (_, _, ns, _) in enumerate(ZONAS):
        for n in ns:
            if n in zona_de:
                sys.exit(f'La escena {n} está en dos zonas')
            zona_de[n] = z
    faltan = [n for n in range(len(esc)) if n not in zona_de]
    if faltan:
        sys.exit(f'Escenas sin zona: {faltan}')

    datos = {
        'base': 'r360/',
        'fuente': FUENTE + 'index.htm',
        'zonas': [{'nombre': n, 'piso': p, 'inicio': ns[0], 'codigos': c} for n, p, ns, c in ZONAS],
        'escenas': [],
    }
    for n, e in enumerate(esc):
        x = {'z': zona_de[n], 'adj': e['adj']}
        if e['tx']:
            x['tx'] = e['tx']
        if n in CAMARA_INICIAL:
            x['cam'] = CAMARA_INICIAL[n]
        datos['escenas'].append(x)
    os.makedirs(SALIDA, exist_ok=True)
    with open(os.path.join(SALIDA, 'escenas.js'), 'w', encoding='utf-8') as f:
        f.write('/* Recorrido virtual 360° del Museo de Historia: escenas, conexiones y carteles.\n'
                ' * Generado por scripts/r360_escenas.py a partir del recorrido original (visitasvirtualesbolivia.com).\n'
                ' * Fotos en r360/NNN/{f,r,b,l,u,d}{fila}{col}.avif; NNN = número de escena (media del original − 1). */\n'
                'window.R360 = ' + json.dumps(datos, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(f'{len(esc)} escenas, {len(ZONAS)} zonas -> web/r360/escenas.js')

    if '--fotos' in sys.argv:
        tareas = []
        for n, e in enumerate(esc):
            carpeta = os.path.join(SALIDA, f'{n:03d}')
            tareas.append((f"{FUENTE}media/{e['id']}_t.avif", os.path.join(carpeta, 'mini.avif')))
            for c in CARAS:
                for fila in (0, 1):
                    for col in (0, 1):
                        tareas.append((f"{FUENTE}media/{e['id']}_0/{c}/{e['nivel']}/{fila}_{col}.avif",
                                       os.path.join(carpeta, f'{c}{fila}{col}.avif')))
        nuevas, fallos = 0, []
        with concurrent.futures.ThreadPoolExecutor(4) as ex:
            futuros = {ex.submit(bajar, u, d): u for u, d in tareas}
            for fu in concurrent.futures.as_completed(futuros):
                try:
                    nuevas += bool(fu.result())
                except Exception as err:  # noqa: BLE001 - se informa y se sigue con las demás
                    fallos.append(f'{futuros[fu]}: {err}')
        print(f'fotos: {len(tareas)} en total, {nuevas} descargadas ahora, {len(fallos)} fallos')
        for f in fallos[:20]:
            print('  FALLO', f)


if __name__ == '__main__':
    main()
