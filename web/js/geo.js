/* Algoritmos geométricos de la app (WGS84, coordenadas [lon, lat]).
 * Son los mismos cálculos que hace PostGIS con "geography", sobre una esfera de radio 6 378 137 m
 * (la diferencia con el elipsoide de PostGIS es menor al 0,5 %). Se usan cuando la app trabaja
 * sin base de datos y para medir mientras se digitaliza. */
(function () {
  'use strict';
  const R = 6378137;
  const rad = (g) => (g * Math.PI) / 180;

  /** Distancia en metros entre dos puntos [lon, lat] (fórmula de Haversine). */
  function distancia(a, b) {
    const p1 = rad(a[1]), p2 = rad(b[1]);
    const dp = p2 - p1, dl = rad(b[0] - a[0]);
    const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  /** Área de un anillo en m² (Chamberlain y Duquette, la misma fórmula que usa Turf). */
  function areaAnillo(anillo) {
    let total = 0;
    for (let i = 0; i < anillo.length - 1; i++) {
      const [lon1, lat1] = anillo[i], [lon2, lat2] = anillo[i + 1];
      total += rad(lon2 - lon1) * (2 + Math.sin(rad(lat1)) + Math.sin(rad(lat2)));
    }
    return Math.abs((total * R * R) / 2);
  }

  function poligonos(geom) {
    if (geom.type === 'Polygon') return [geom.coordinates];
    if (geom.type === 'MultiPolygon') return geom.coordinates;
    return [];
  }

  /** Superficie de un Polygon/MultiPolygon en m² (descontando huecos). */
  function area(geom) {
    return poligonos(geom).reduce((s, p) => s + areaAnillo(p[0]) - p.slice(1).reduce((h, r) => h + areaAnillo(r), 0), 0);
  }

  /** Longitud de una LineString en metros. */
  function longitud(geom) {
    const c = geom.coordinates;
    let s = 0;
    for (let i = 0; i < c.length - 1; i++) s += distancia(c[i], c[i + 1]);
    return s;
  }

  /** ¿El punto está dentro del anillo? (algoritmo del rayo / ray casting) */
  function enAnillo(pt, anillo) {
    let dentro = false;
    for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) dentro = !dentro;
    }
    return dentro;
  }

  /** ¿El punto está dentro del polígono? (dentro del exterior y fuera de los huecos) */
  function puntoEnPoligono(pt, geom) {
    return poligonos(geom).some((p) => enAnillo(pt, p[0]) && !p.slice(1).some((h) => enAnillo(pt, h)));
  }

  /** Distancia en metros de un punto a un segmento (proyección local equirectangular). */
  function distanciaASegmento(pt, a, b) {
    const kx = 111320 * Math.cos(rad(pt[1])), ky = 110574;
    const ax = (a[0] - pt[0]) * kx, ay = (a[1] - pt[1]) * ky;
    const bx = (b[0] - pt[0]) * kx, by = (b[1] - pt[1]) * ky;
    const dx = bx - ax, dy = by - ay;
    const L = dx * dx + dy * dy;
    const t = L === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L));
    return Math.hypot(ax + t * dx, ay + t * dy);
  }

  /** Distancia en metros de un punto a cualquier geometría (0 si está dentro de un polígono). */
  function distanciaAGeom(pt, geom) {
    if (geom.type === 'Point') return distancia(pt, geom.coordinates);
    if ((geom.type === 'Polygon' || geom.type === 'MultiPolygon') && puntoEnPoligono(pt, geom)) return 0;
    const lineas = geom.type === 'LineString' ? [geom.coordinates] : poligonos(geom).flat();
    let min = Infinity;
    for (const l of lineas) for (let i = 0; i < l.length - 1; i++) min = Math.min(min, distanciaASegmento(pt, l[i], l[i + 1]));
    return min;
  }

  /** Punto representativo: el propio punto, el centro de la línea o un punto dentro del polígono. */
  function centro(geom) {
    if (geom.type === 'Point') return geom.coordinates;
    if (geom.type === 'LineString') {
      const c = geom.coordinates;
      return c[Math.floor(c.length / 2)];
    }
    const anillo = poligonos(geom)[0][0];
    const n = anillo.length - 1;
    const c = [anillo.slice(0, n).reduce((s, p) => s + p[0], 0) / n, anillo.slice(0, n).reduce((s, p) => s + p[1], 0) / n];
    return puntoEnPoligono(c, geom) ? c : anillo[0];
  }

  /* ---------------- Red de rutas (igual que armar_red() y ruta() del modelo común) ---------------- */
  const clave = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6); // grilla de ~10 cm, como st_snaptogrid(0.000001)

  /** Arma el grafo a partir de las vías: nodos en los extremos, aristas con su longitud. */
  function construirRed(vias, soloAccesible) {
    const nodos = new Map(); // clave -> {id, p, aristas: [{a, costo, via}]}
    const nodo = (p) => {
      const k = clave(p);
      if (!nodos.has(k)) nodos.set(k, { id: k, p, aristas: [] });
      return nodos.get(k);
    };
    for (const v of vias) {
      if (soloAccesible && v.properties.accesible === false) continue;
      const c = v.geometry.coordinates;
      const a = nodo(c[0]), b = nodo(c[c.length - 1]);
      const costo = longitud(v.geometry);
      a.aristas.push({ a: b.id, costo, via: v, sentido: 1 });
      b.aristas.push({ a: a.id, costo, via: v, sentido: -1 });
    }
    return nodos;
  }

  function nodoMasCercano(red, pt) {
    let mejor = null, d = Infinity;
    for (const n of red.values()) {
      const x = distancia(pt, n.p);
      if (x < d) { d = x; mejor = n; }
    }
    return mejor ? { nodo: mejor, distancia: d } : null;
  }

  /** Camino más corto (Dijkstra). Devuelve {coords, longitud, vias} o null si no hay conexión. */
  function dijkstra(red, origen, destino) {
    const dist = new Map([[origen, 0]]), prev = new Map(), hecho = new Set();
    while (true) {
      let u = null, du = Infinity;
      for (const [k, d] of dist) if (!hecho.has(k) && d < du) { u = k; du = d; }
      if (u === null) return null;
      if (u === destino) break;
      hecho.add(u);
      for (const e of red.get(u).aristas) {
        const alt = du + e.costo;
        if (alt < (dist.get(e.a) ?? Infinity)) { dist.set(e.a, alt); prev.set(e.a, { de: u, e }); }
      }
    }
    const tramos = [];
    for (let k = destino; k !== origen; k = prev.get(k).de) tramos.unshift(prev.get(k).e);
    const coords = [red.get(origen).p];
    for (const t of tramos) {
      const c = t.via.geometry.coordinates;
      coords.push(...(t.sentido === 1 ? c.slice(1) : c.slice(0, -1).reverse()));
    }
    return { coords, longitud: dist.get(destino), vias: tramos.map((t) => t.via) };
  }

  window.Geo = { distancia, area, longitud, puntoEnPoligono, distanciaAGeom, centro, construirRed, nodoMasCercano, dijkstra };
})();
