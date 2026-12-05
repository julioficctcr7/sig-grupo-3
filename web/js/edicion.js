/* Edición: digitalización (puntos, líneas y polígonos) y edición de atributos.
   Los cambios quedan como BORRADOR en este navegador (localStorage) y se exportan:
   - como SQL (insert ... on conflict (codigo) do update), para ejecutar en la base (Supabase o AWS);
   - como GeoJSON, para ArcMap o para  python scripts/generar.py --importar rect3_capas.json  */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const A = () => window.App;
  const CLAVE = 'rect3_borradores';
  const PATRON = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;
  const SNAP_PX = 14; // tolerancia del snapping, en píxeles de pantalla
  const CLAVE_CAPA = { sede: 'sedes', edificio: 'edificios', ambiente: 'ambientes', punto_interes: 'puntos', area: 'areas', via: 'vias' };
  const TABLA_TIPO = { ambiente: 'tipo_ambiente', punto_interes: 'tipo_punto', area: 'tipo_area', via: 'tipo_via' };
  const ABREV_AMB = { OFICINA: 'OF', SECRETARIA: 'SEC', CAJA: 'CAJA', AULA: 'AULA', LABORATORIO: 'LAB', BIBLIOTECA: 'BIB', AUDITORIO: 'AUD', INVESTIGACION: 'INV', EXTENSION: 'EXT', CENTRO_INTERNO: 'CI', CPD: 'CPD', SALA_COMPUTO: 'SC', KIOSCO: 'KIOSCO', FOTOCOPIADORA: 'FOTO', COMEDOR: 'COMEDOR', GUARDERIA: 'GUARD', CONSULTORIO: 'CONS', ENFERMERIA: 'ENF' };
  const ABREV_PI = { ENTRADA: 'ENT', RAMPA: 'RAM', GRADAS: 'GRA', EXTINTOR: 'EXT', BOTIQUIN: 'BOT', SALIDA_EMERGENCIA: 'SAL', PUNTO_ENCUENTRO: 'PE', SANITARIO: 'WC', BEBEDERO: 'BEB' };
  const ABREV_AREA = { CANCHA_FUTBOL: 'CANCHA', CANCHA_MULTIPLE: 'CANCHA', PISTA_ATLETISMO: 'PISTA', PISCINA: 'PISCINA', JARDIN: 'JARDIN', AREA_VERDE: 'VERDE', PLAZA: 'PLAZA', PARQUEO: 'PARQUEO' };

  const E = { activo: false, items: leerAlmacen(), dibujo: null, form: null, resalte: null };

  // ------------------------------------------------------------------ almacenamiento
  function leerAlmacen() {
    try {
      const j = JSON.parse(localStorage.getItem(CLAVE) || '{}');
      return j && j.items ? j.items : {};
    } catch (e) { return {}; }
  }
  function guardarAlmacen() {
    try { localStorage.setItem(CLAVE, JSON.stringify({ version: 1, items: E.items })); } catch (e) { A().aviso('No se pudo guardar el borrador en este navegador: ' + e.message); }
  }

  const grupoId = () => (A().S.datos && A().S.datos.grupo && A().S.datos.grupo.id) || (window.CONFIG && window.CONFIG.GRUPO) || 3;
  const coleccion = (capa) => A().S.datos[CLAVE_CAPA[capa]].features;
  const original = (capa, codigo) => (A().S.datosOriginales ? A().S.datosOriginales[CLAVE_CAPA[capa]].features.find((f) => f.properties.codigo === codigo) : null);
  const red7 = (n) => Math.round(n * 1e7) / 1e7;
  const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const limpiarProps = (p) => {
    const o = {};
    for (const [k, v] of Object.entries(p)) if (!k.startsWith('_') && !['area_m2', 'longitud_m', 'llegada_sin_escaleras'].includes(k)) o[k] = v;
    return o;
  };

  // ------------------------------------------------------------------ campos por capa (mismos nombres que el modelo común)
  const SINO = [['', '— sin dato —'], ['true', 'Sí'], ['false', 'No']];
  const opTipo = (capa) => () => A().S.datos.leyenda.filter((l) => l.capa === capa).map((l) => [l.codigo, l.nombre]);
  const opUnidad = () => [['', '— ninguna —']].concat(A().S.datos.unidades.map((u) => [u.codigo, u.nombre]));
  const opEdificio = () => [['', '(ninguno: al aire libre)']].concat(A().S.datos.edificios.features.map((f) => [f.properties.codigo, f.properties.nombre]));
  const opSede = () => [['', '— ninguna —']].concat(A().S.datos.sedes.features.map((f) => [f.properties.codigo, f.properties.nombre]));
  const esExtintor = (p) => p.tipo === 'EXTINTOR';
  const C = (k, et, t, extra) => ({ k, et, t, ...(extra || {}) });

  const CAMPOS = {
    ambiente: [
      C('codigo', 'Código', 'codigo', { req: true }), C('nombre', 'Nombre', 'texto', { req: true }),
      C('tipo', 'Tipo de ambiente', 'sel', { op: opTipo('ambiente'), req: true }), C('unidad', 'Unidad del organigrama', 'sel', { op: opUnidad }),
      C('edificio', 'Edificio', 'sel', { op: opEdificio }), C('sede', 'Sede (si no está en un edificio)', 'sel', { op: opSede, si: (p) => !p.edificio }),
      C('piso', 'Piso (0 = planta baja, 1 = primer piso)', 'entero', { min: -3, max: 30 }), C('referencia', 'Cómo llegar', 'texto'),
      C('horario', 'Horario', 'texto'), C('telefono', 'Teléfono o interno', 'texto'), C('encargado', 'Encargado', 'texto'),
      C('servicios', 'Servicios (separados por ;)', 'lista'), C('alias', 'Otros nombres (separados por ;)', 'lista'),
      C('descripcion', 'Descripción', 'largo'), C('verificado_en', 'Verificado en campo el', 'fecha'),
    ],
    punto_interes: [
      C('codigo', 'Código', 'codigo', { req: true }), C('tipo', 'Tipo', 'sel', { op: opTipo('punto_interes'), req: true }),
      C('nombre', 'Nombre', 'texto'), C('edificio', 'Edificio', 'sel', { op: opEdificio }),
      C('sede', 'Sede (si no está en un edificio)', 'sel', { op: opSede, si: (p) => !p.edificio }),
      C('piso', 'Piso (0 = planta baja)', 'entero', { min: -3, max: 30 }),
      C('accesible', 'Adaptado (rampa, baño adaptado…)', 'sino'),
      C('extintor_agente', 'Agente del extintor', 'sel', { op: () => [['', '— sin dato —'], ['PQS', 'PQS (polvo químico seco)'], ['CO2', 'CO2'], ['AGUA', 'Agua'], ['ESPUMA', 'Espuma'], ['K', 'Clase K']], si: esExtintor }),
      C('extintor_kg', 'Capacidad (kg)', 'decimal', { min: 0.1, max: 999.9, si: esExtintor }),
      C('extintor_vence', 'Vence el (si la etiqueta dice solo mes y año, use el día 1)', 'fecha', { si: esExtintor }),
      C('nota', 'Nota', 'largo'), C('verificado_en', 'Verificado en campo el', 'fecha'),
    ],
    area: [
      C('codigo', 'Código', 'codigo', { req: true }), C('tipo', 'Tipo', 'sel', { op: opTipo('area'), req: true }), C('nombre', 'Nombre', 'texto'),
      C('unidad', 'Unidad responsable', 'sel', { op: opUnidad }),
      C('material', 'Material', 'sel', { op: () => [['', '— sin dato —'], ['cesped_natural', 'Césped natural'], ['cesped_sintetico', 'Césped sintético'], ['cemento', 'Cemento'], ['tierra', 'Tierra'], ['pavimento', 'Pavimento'], ['ripio', 'Ripio']] }),
      C('capacidad', 'Capacidad (personas o vehículos)', 'entero', { min: 0, max: 32767 }),
      C('acceso', 'Acceso', 'sel', { op: () => [['publico', 'Público'], ['restringido', 'Restringido']] }),
      C('nota', 'Nota', 'largo'), C('verificado_en', 'Verificado en campo el', 'fecha'),
    ],
    via: [
      C('codigo', 'Código', 'codigo', { req: true }), C('tipo', 'Tipo', 'sel', { op: opTipo('via'), req: true }), C('nombre', 'Nombre', 'texto'),
      C('superficie', 'Superficie', 'sel', { op: () => [['', '— sin dato —'], ['asfalto', 'Asfalto'], ['cemento', 'Cemento'], ['adoquin', 'Adoquín'], ['tierra', 'Tierra'], ['ripio', 'Ripio']] }),
      C('techado', 'Techado', 'sino'), C('accesible', 'Accesible en silla de ruedas (sin gradas)', 'sino'),
      C('verificado_en', 'Verificado en campo el', 'fecha'),
    ],
    edificio: [
      C('codigo', 'Código', 'codigo', { req: true }), C('nombre', 'Nombre', 'texto', { req: true }), C('alias', 'Otros nombres (separados por ;)', 'lista'),
      C('uso', 'Uso', 'sel', { op: () => [['', '— sin dato —'], ['academico', 'Académico'], ['administrativo', 'Administrativo'], ['servicios', 'Servicios'], ['deportivo', 'Deportivo'], ['mixto', 'Mixto']] }),
      C('pisos', 'Cantidad de plantas (contando la planta baja)', 'entero', { min: 1, max: 30 }), C('ascensor', 'Ascensor', 'sino'),
      C('descripcion', 'Descripción', 'largo'),
    ],
  };

  // ------------------------------------------------------------------ borradores sobre los datos
  /** Mezcla los borradores con los datos (lo llama app.js antes de dibujar). */
  function aplicar(datos) {
    let limpiados = 0;
    for (const [clave, it] of Object.entries(E.items)) {
      const lista = datos[CLAVE_CAPA[it.capa]] && datos[CLAVE_CAPA[it.capa]].features;
      if (!lista) continue;
      const i = lista.findIndex((f) => f.properties.codigo === it.codigo);
      // Si la base (o los archivos) ya tienen el cambio, el borrador sobra.
      if ((it.accion === 'eliminado' && i < 0) || (it.accion !== 'eliminado' && i >= 0 && igual(it.capa, lista[i], it.feature))) {
        delete E.items[clave];
        limpiados++;
        continue;
      }
      if (it.accion === 'eliminado') { lista.splice(i, 1); continue; }
      const f = JSON.parse(JSON.stringify(it.feature));
      f.properties._borrador = true;
      f.properties._accion = it.accion;
      if (i >= 0) lista[i] = f; else lista.push(f);
    }
    if (limpiados) guardarAlmacen();
    listaBorradores();
  }

  function normal(v) {
    if (v === undefined || v === null || v === '') return null;
    if (Array.isArray(v)) return v.length ? v.join(';') : null;
    if (typeof v === 'number') return Math.round(v * 1000) / 1000;
    return typeof v === 'string' ? v.trim() : v;
  }
  function igual(capa, a, b) {
    const g = (f) => JSON.stringify(f.geometry, (k, v) => (typeof v === 'number' ? red7(v) : v));
    if (g(a) !== g(b)) return false;
    return (CAMPOS[capa] || []).every((c) => normal(a.properties[c.k]) === normal(b.properties[c.k]));
  }

  // ------------------------------------------------------------------ dibujo (digitalización)
  function iniciarDibujo(tipoGeom, alTerminar) {
    cancelarDibujo();
    const mapa = A().S.mapa;
    E.dibujo = { tipoGeom, puntos: [], grupo: L.layerGroup().addTo(mapa), guia: L.layerGroup().addTo(mapa), alTerminar, snap: null };
    mapa.doubleClickZoom.disable();
    mapa.getContainer().classList.add('dibujando');
    mapa.on('mousemove', moverGuia);
    mapa.on('dblclick', alDobleClic);
    pintarBarra();
    const ayuda = {
      punto: 'Toque el mapa en el lugar exacto. En campo puede usar el GPS del celular (precisión de 3 a 10 m al aire libre; dentro de la casona es peor).',
      linea: 'Toque cada vértice siguiendo el centro del sendero. Los extremos se pegan (snapping) a los extremos de otros senderos y a las entradas: así la red de rutas queda conectada. Si termina sobre el medio de otra vía, esa vía se corta en dos.',
      poligono: 'Toque cada esquina del jardín, cancha o patio. Las esquinas se pegan a las de edificios y áreas cercanas para que no queden huecos ni solapes.',
    }[tipoGeom];
    $('#dibujo').innerHTML = `<strong>Digitalizando.</strong> ${ayuda} <span class="medida"></span>`;
    $('#dibujo').hidden = false;
    if (window.innerWidth < 760) { $('#panel').classList.add('oculto'); setTimeout(() => mapa.invalidateSize(), 60); }
  }

  function cancelarDibujo() {
    const D = E.dibujo;
    if (!D) return;
    const mapa = A().S.mapa;
    mapa.removeLayer(D.grupo);
    mapa.removeLayer(D.guia);
    mapa.off('mousemove', moverGuia);
    mapa.off('dblclick', alDobleClic);
    mapa.doubleClickZoom.enable();
    mapa.getContainer().classList.remove('dibujando');
    const b = $('.barra-dibujo');
    if (b) b.remove();
    $('#dibujo').hidden = true;
    E.dibujo = null;
  }

  function pintarBarra() {
    const D = E.dibujo;
    let b = $('.barra-dibujo');
    if (!b) {
      b = L.DomUtil.create('div', 'barra-dibujo', A().S.mapa.getContainer());
      L.DomEvent.disableClickPropagation(b);
      L.DomEvent.disableScrollPropagation(b);
      b.addEventListener('click', clicBarra);
    }
    const instr = { punto: 'Toque el mapa donde está el elemento.', linea: 'Toque cada vértice del sendero.', poligono: 'Toque cada esquina; toque la primera para cerrar.' }[D.tipoGeom];
    const botones = D.tipoGeom === 'punto'
      ? '<button data-b="gps">Usar mi GPS</button><button data-b="cancelar">Cancelar</button>'
      : '<button data-b="deshacer">Deshacer</button><button data-b="terminar" class="ok">Terminar</button><button data-b="cancelar">Cancelar</button>';
    b.innerHTML = `<span>${instr}</span><span class="medida"></span><span class="snap"></span>${botones}`;
  }

  function clicBarra(e) {
    const accion = e.target.closest('button') && e.target.closest('button').dataset.b;
    if (accion === 'cancelar') { cancelarDibujo(); $('#panel').classList.remove('oculto'); }
    if (accion === 'deshacer') deshacer();
    if (accion === 'terminar') terminar();
    if (accion === 'gps') usarGPS();
  }

  function usarGPS() {
    if (!navigator.geolocation) return A().aviso('Este navegador no tiene GPS.');
    A().aviso('Buscando la señal GPS…', 'info');
    navigator.geolocation.getCurrentPosition((pos) => {
      const prec = pos.coords.accuracy;
      A().aviso(`Coordenada del GPS con precisión de ±${Math.round(prec)} m.${prec > 15 ? ' Es poca precisión: salga a cielo abierto o espere unos segundos y repita.' : ''}`, 'info');
      if (!E.dibujo) return;
      E.dibujo.puntos = [[red7(pos.coords.longitude), red7(pos.coords.latitude)]];
      E.dibujo.precisionGPS = prec;
      terminar();
    }, (err) => A().aviso('No se pudo leer el GPS (' + err.message + '). En el celular la página tiene que abrirse con https.'),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }

  /** Busca a qué pegar (snapping) el punto tocado. */
  function buscarSnap(latlng) {
    const D = E.dibujo;
    const mapa = A().S.mapa;
    const datos = A().S.datos;
    const cp = mapa.latLngToContainerPoint(latlng);
    const px = (c) => cp.distanceTo(mapa.latLngToContainerPoint([c[1], c[0]]));
    let mejor = null;
    const probar = (pt, prioridad, desc) => {
      const d = px(pt);
      if (d <= SNAP_PX && (!mejor || prioridad < mejor.prioridad || (prioridad === mejor.prioridad && d < mejor.d))) mejor = { pt: pt.slice(0, 2), d, prioridad, desc };
    };
    if (D.tipoGeom === 'linea' || D.tipoGeom === 'punto') {
      for (const v of datos.vias.features) {
        const c = v.geometry.coordinates;
        c.forEach((q, i) => {
          const extremo = i === 0 || i === c.length - 1;
          probar(q, extremo ? 1 : 2, `${extremo ? 'extremo' : 'vértice'} de ${v.properties.codigo}`);
        });
      }
    }
    if (D.tipoGeom === 'linea') {
      for (const p of datos.puntos.features) if (p.properties.tipo === 'ENTRADA') probar(p.geometry.coordinates, 1, `entrada ${p.properties.codigo}`);
      if (!mejor) {
        // sobre el medio de un tramo: se proyecta el toque sobre el segmento
        for (const v of datos.vias.features) {
          const c = v.geometry.coordinates;
          for (let i = 0; i < c.length - 1; i++) {
            const a = mapa.latLngToContainerPoint([c[i][1], c[i][0]]);
            const b = mapa.latLngToContainerPoint([c[i + 1][1], c[i + 1][0]]);
            const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
            if (!l2) continue;
            const t = Math.max(0, Math.min(1, ((cp.x - a.x) * dx + (cp.y - a.y) * dy) / l2));
            const proy = L.point(a.x + t * dx, a.y + t * dy);
            const ll = mapa.containerPointToLatLng(proy);
            probar([red7(ll.lng), red7(ll.lat)], 3, `sobre ${v.properties.codigo}`);
          }
        }
      }
    }
    if (D.tipoGeom === 'poligono') {
      for (const clave of ['edificios', 'areas', 'sedes']) {
        for (const f of datos[clave].features) {
          const g = f.geometry;
          const anillos = g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : [];
          for (const r of anillos) for (const q of r) probar(q, 2, `esquina de ${f.properties.codigo}`);
        }
      }
    }
    return mejor;
  }

  function agregarVertice(latlng) {
    const D = E.dibujo;
    const s = buscarSnap(latlng);
    const pt = s ? s.pt : [red7(latlng.lng), red7(latlng.lat)];
    if (D.tipoGeom === 'punto') { D.puntos = [pt]; terminar(); return; }
    if (D.tipoGeom === 'poligono' && D.puntos.length >= 3) {
      const mapa = A().S.mapa;
      const p0 = D.puntos[0];
      if (mapa.latLngToContainerPoint(latlng).distanceTo(mapa.latLngToContainerPoint([p0[1], p0[0]])) <= SNAP_PX) { terminar(); return; }
    }
    const ult = D.puntos[D.puntos.length - 1];
    if (ult && Geo.distancia(ult, pt) < 0.2) return; // doble toque en el mismo lugar
    D.puntos.push(pt);
    redibujar();
  }

  function deshacer() {
    if (!E.dibujo || !E.dibujo.puntos.length) return;
    E.dibujo.puntos.pop();
    redibujar();
  }

  function medidaTexto(pts) {
    const D = E.dibujo;
    if (D.tipoGeom === 'linea' && pts.length >= 2) return `${A().fmt(Geo.longitud({ type: 'LineString', coordinates: pts }))} m`;
    if (D.tipoGeom === 'poligono' && pts.length >= 3) {
      const anillo = pts.concat([pts[0]]);
      return `${A().fmt(Geo.area({ type: 'Polygon', coordinates: [anillo] }))} m² · perímetro ${A().fmt(Geo.longitud({ type: 'LineString', coordinates: anillo }))} m`;
    }
    return '';
  }

  function redibujar(cursor) {
    const D = E.dibujo;
    const ll = (c) => [c[1], c[0]];
    D.grupo.clearLayers();
    const pts = D.puntos;
    if (D.tipoGeom === 'poligono' && pts.length >= 3) D.grupo.addLayer(L.polygon(pts.map(ll), { color: '#ffb000', weight: 3, fillOpacity: 0.2, interactive: false }));
    else if (pts.length >= 2) D.grupo.addLayer(L.polyline(pts.map(ll), { color: '#ffb000', weight: 4, interactive: false }));
    pts.forEach((p, i) => D.grupo.addLayer(L.circleMarker(ll(p), {
      radius: i === 0 && D.tipoGeom === 'poligono' ? 7 : 5, color: '#3b2300', weight: 2, fillColor: '#ffb000', fillOpacity: 1, interactive: false,
    })));
    const conCursor = cursor ? pts.concat([cursor]) : pts;
    const txt = medidaTexto(conCursor);
    document.querySelectorAll('.barra-dibujo .medida, #dibujo .medida').forEach((el) => { el.textContent = txt; });
  }

  function moverGuia(e) {
    const D = E.dibujo;
    if (!D) return;
    D.guia.clearLayers();
    const s = buscarSnap(e.latlng);
    const cursor = s ? s.pt : [e.latlng.lng, e.latlng.lat];
    const sn = $('.barra-dibujo .snap');
    if (sn) sn.textContent = s ? '⊙ ' + s.desc : '';
    if (s) D.guia.addLayer(L.circleMarker([s.pt[1], s.pt[0]], { radius: 9, color: '#1a7f37', weight: 3, fill: false, interactive: false }));
    const pts = D.puntos;
    if (D.tipoGeom !== 'punto' && pts.length) {
      const ult = pts[pts.length - 1];
      const linea = [[ult[1], ult[0]], [cursor[1], cursor[0]]];
      if (D.tipoGeom === 'poligono' && pts.length >= 2) linea.push([pts[0][1], pts[0][0]]);
      D.guia.addLayer(L.polyline(linea, { color: '#3b2300', weight: 2, dashArray: '4 6', interactive: false }));
      redibujar(cursor);
    }
  }

  function alDobleClic() { if (E.dibujo && E.dibujo.tipoGeom !== 'punto') terminar(); }

  /** ¿Se cruzan los segmentos p1-p2 y p3-p4 (sin contar extremos compartidos)? */
  function cruzan(p1, p2, p3, p4) {
    const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    return o(p1, p2, p3) * o(p1, p2, p4) < 0 && o(p3, p4, p1) * o(p3, p4, p2) < 0;
  }
  function autointerseca(anillo) {
    const n = anillo.length - 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue; // segmentos vecinos (cierre)
        if (cruzan(anillo[i], anillo[i + 1], anillo[j], anillo[j + 1])) return true;
      }
    }
    return false;
  }

  function terminar() {
    const D = E.dibujo;
    if (!D) return;
    const pts = D.puntos;
    let geom;
    if (D.tipoGeom === 'punto') {
      if (!pts.length) return;
      geom = { type: 'Point', coordinates: pts[0] };
    } else if (D.tipoGeom === 'linea') {
      if (pts.length < 2) return A().aviso('Una línea necesita al menos 2 vértices.', 'info');
      geom = { type: 'LineString', coordinates: pts };
    } else {
      if (pts.length < 3) return A().aviso('Un polígono necesita al menos 3 esquinas.', 'info');
      const anillo = pts.concat([pts[0]]);
      if (autointerseca(anillo)) return A().aviso('El polígono se cruza a sí mismo. Use «Deshacer» y corrija las esquinas.', 'info');
      geom = { type: 'Polygon', coordinates: [anillo] };
    }
    const fn = D.alTerminar;
    const precision = D.precisionGPS;
    cancelarDibujo();
    A().aviso(null);
    $('#panel').classList.remove('oculto');
    setTimeout(() => A().S.mapa.invalidateSize(), 60);
    fn(geom, precision);
  }

  // ------------------------------------------------------------------ valores iniciales y códigos
  const contiene = (clave, pt) => A().S.datos[clave].features.find((f) => Geo.puntoEnPoligono(pt, f.geometry));
  const sinAcentos = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  function prefijoVias() {
    const cuenta = {};
    for (const v of A().S.datos.vias.features) {
      const pre = v.properties.codigo.replace(/-V\d+$/, '');
      cuenta[pre] = (cuenta[pre] || 0) + 1;
    }
    const top = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0];
    return top ? top[0] : 'RECT3';
  }
  function siguiente(base, usados, ancho) {
    for (let i = 1; i < 10000; i++) {
      const c = base + String(i).padStart(ancho, '0');
      if (!usados.has(c)) return c;
    }
    return base + Date.now();
  }

  function sugerirCodigo(capa, p, geom, codigoPropio) {
    const usados = new Set(coleccion(capa).map((f) => f.properties.codigo).filter((c) => c !== codigoPropio));
    for (const it of Object.values(E.items)) if (it.capa === capa && it.codigo !== codigoPropio) usados.add(it.codigo);
    const pt = geom.type === 'Point' ? geom.coordinates : Geo.centro(geom);
    const sede = p.sede || (contiene('sedes', pt) || { properties: {} }).properties.codigo;
    const pre = sinAcentosGuion(p.edificio || sede || prefijoVias());
    if (capa === 'ambiente') {
      const u = A().S.unidades.get(p.unidad);
      const sigla = sinAcentos(u && u.sigla && u.codigo !== 'MUSEO' ? u.sigla : ABREV_AMB[p.tipo] || p.tipo || 'AMB');
      const base = `${pre}-${sigla}`;
      return usados.has(base) ? siguiente(base, usados, 1) : base;
    }
    if (capa === 'punto_interes') return siguiente(`${pre}-${ABREV_PI[p.tipo] || 'P'}`, usados, 2);
    if (capa === 'area') return siguiente(`${sinAcentosGuion(sede || prefijoVias())}-${ABREV_AREA[p.tipo] || 'AREA'}`, usados, 2);
    if (capa === 'via') return siguiente(`${sinAcentosGuion(sede || prefijoVias())}-V`, usados, 3);
    return p.codigo || '';
  }
  const sinAcentosGuion = (s) => String(s).split('-').map(sinAcentos).filter(Boolean).join('-');

  function valoresIniciales(capa, geom) {
    const pt = geom.type === 'Point' ? geom.coordinates : Geo.centro(geom);
    const ed = contiene('edificios', pt);
    const sd = contiene('sedes', pt);
    const p = { grupo_id: grupoId() };
    if (capa === 'ambiente') Object.assign(p, { tipo: 'OFICINA', edificio: ed ? ed.properties.codigo : null, sede: ed ? ed.properties.sede : sd ? sd.properties.codigo : null, alias: [], servicios: [] });
    if (capa === 'punto_interes') Object.assign(p, { tipo: ed ? 'EXTINTOR' : 'ENTRADA', edificio: ed ? ed.properties.codigo : null, sede: ed ? ed.properties.sede : sd ? sd.properties.codigo : null });
    if (capa === 'area') Object.assign(p, { tipo: 'JARDIN', acceso: 'publico', sede: sd ? sd.properties.codigo : null });
    if (capa === 'via') Object.assign(p, { tipo: 'SENDERO', sede: sd ? sd.properties.codigo : null });
    p.codigo = sugerirCodigo(capa, p, geom, null);
    return p;
  }

  // ------------------------------------------------------------------ formulario de atributos
  function nuevo(capa) {
    cerrarForm();
    const def = A().CAPA_POR_NOMBRE[capa];
    iniciarDibujo(def.tipoGeom, (geom, precision) => {
      const p = valoresIniciales(capa, geom);
      if (precision) p.nota = `Coordenada GPS con precisión de ±${Math.round(precision)} m.`;
      abrirForm(capa, { type: 'Feature', properties: p, geometry: geom }, true);
    });
  }

  /** Lo llama app.js al tocar un elemento del mapa con la pestaña Editar abierta. */
  function editar(capa, f, e) {
    if (E.dibujo) { if (e && e.latlng) agregarVertice(e.latlng); return; }
    if (capa === 'sede') { A().aviso('La sede (predio) no se edita desde la app: se corrige en datos/geojson/sede.geojson.', 'info'); return; }
    abrirForm(capa, JSON.parse(JSON.stringify(f)), !original(capa, f.properties.codigo));
  }

  function abrirForm(capa, f, esNuevo) {
    f.properties = limpiarProps(f.properties);
    E.form = { capa, f, nuevo: esNuevo, codigoOriginal: f.properties.codigo || null, codigoManual: !esNuevo || Boolean(E.items[capa + ':' + f.properties.codigo]) };
    pintarForm();
    resaltar(f);
    $('#panel').classList.remove('oculto');
    if (!$('#tab-editar').hidden) $('#form-edicion').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function geomTexto(g) {
    if (g.type === 'Point') return `Punto · lat ${g.coordinates[1].toFixed(7)}, lon ${g.coordinates[0].toFixed(7)} (WGS84)`;
    if (g.type === 'LineString') return `Línea · ${g.coordinates.length} vértices · ${A().fmt(Geo.longitud(g))} m`;
    return `Polígono · ${A().fmt(Geo.area(g))} m²`;
  }

  function controlHTML(c, v, F) {
    const esc = A().esc;
    const nombre = `name="${c.k}"`;
    if (c.t === 'codigo') {
      const soloLectura = !F.nuevo;
      return `<div class="campo-codigo"><input type="text" ${nombre} value="${esc(v || '')}" ${soloLectura ? 'readonly title="El código de un elemento que ya está en la base no se cambia: elimínelo y cree otro."' : ''} autocomplete="off" spellcheck="false">${soloLectura ? '' : '<button type="button" class="btn" data-acc="sugerir">Sugerir</button>'}</div>`;
    }
    if (c.t === 'sel' || c.t === 'sino') {
      const ops = c.t === 'sino' ? SINO : c.op();
      const actual = v === true ? 'true' : v === false ? 'false' : v == null ? '' : String(v);
      return `<select ${nombre}>${ops.map(([val, et]) => `<option value="${esc(val)}" ${val === actual ? 'selected' : ''}>${esc(et)}</option>`).join('')}</select>`;
    }
    if (c.t === 'entero' || c.t === 'decimal') return `<input type="number" ${nombre} value="${v == null ? '' : esc(v)}" min="${c.min}" max="${c.max}" step="${c.t === 'entero' ? 1 : 0.1}">`;
    if (c.t === 'fecha') return `<div class="campo-codigo"><input type="date" ${nombre} value="${esc(v || '')}">${c.k === 'verificado_en' ? '<button type="button" class="btn" data-acc="hoy">Hoy</button>' : ''}</div>`;
    if (c.t === 'lista') return `<input type="text" ${nombre} value="${esc((v || []).join('; '))}">`;
    if (c.t === 'largo') return `<textarea ${nombre}>${esc(v || '')}</textarea>`;
    return `<input type="text" ${nombre} value="${esc(v || '')}">`;
  }

  function pintarForm() {
    const F = E.form;
    const p = F.f.properties;
    const borrador = E.items[F.capa + ':' + F.codigoOriginal];
    let h = `<h4>${F.nuevo ? 'Nuevo' : 'Editar'}: ${A().NOMBRE_CAPA[F.capa]}${borrador ? ' <span class="borrador-tag">(borrador)</span>' : ''}</h4>`;
    h += `<p class="geom">${geomTexto(F.f.geometry)}</p>`;
    for (const c of CAMPOS[F.capa]) {
      h += `<div class="campo" data-k="${c.k}"><label>${A().esc(c.et)}${c.req ? ' *' : ''}</label>${controlHTML(c, p[c.k], F)}</div>`;
    }
    h += '<p class="error" id="form-error" hidden></p><div class="botones">';
    h += '<button type="submit" class="btn primario">Guardar borrador</button>';
    h += `<button type="button" class="btn" data-acc="geom">${F.f.geometry.type === 'Point' ? 'Mover el punto' : 'Redibujar'}</button>`;
    h += '<button type="button" class="btn" data-acc="cancelar">Cancelar</button>';
    if (!F.nuevo && F.capa !== 'edificio') h += '<button type="button" class="btn peligro" data-acc="eliminar">Eliminar</button>';
    if (F.nuevo && borrador) h += '<button type="button" class="btn peligro" data-acc="eliminar">Quitar este borrador</button>';
    h += '</div>';
    const form = $('#form-edicion');
    form.innerHTML = h;
    form.hidden = false;
    visibilidad();
  }

  function leerForm() {
    const F = E.form;
    const form = $('#form-edicion');
    const p = {};
    for (const c of CAMPOS[F.capa]) {
      const el = form.elements[c.k];
      if (!el) continue;
      const v = el.value.trim();
      if (c.t === 'codigo') p[c.k] = v.toUpperCase();
      else if (c.t === 'entero') p[c.k] = v === '' ? null : parseInt(v, 10);
      else if (c.t === 'decimal') p[c.k] = v === '' ? null : Math.round(parseFloat(v.replace(',', '.')) * 10) / 10;
      else if (c.t === 'sino') p[c.k] = v === '' ? null : v === 'true';
      else if (c.t === 'lista') p[c.k] = v.split(';').map((x) => x.trim()).filter(Boolean);
      else p[c.k] = v === '' ? null : v;
    }
    return p;
  }

  function visibilidad() {
    const p = leerForm();
    for (const c of CAMPOS[E.form.capa]) {
      const div = $(`#form-edicion .campo[data-k="${c.k}"]`);
      if (div) div.hidden = Boolean(c.si && !c.si(p));
    }
  }

  function alCambiarForm(e) {
    if (!E.form) return;
    const k = e.target.name;
    if (k === 'codigo') { E.form.codigoManual = true; e.target.value = e.target.value.toUpperCase(); }
    visibilidad();
    if (!E.form.codigoManual && ['tipo', 'edificio', 'unidad', 'sede'].includes(k)) {
      const el = $('#form-edicion').elements.codigo;
      el.value = sugerirCodigo(E.form.capa, leerForm(), E.form.f.geometry, E.form.codigoOriginal);
    }
  }

  function validar(F, p) {
    const err = [];
    const S = A().S;
    for (const c of CAMPOS[F.capa]) {
      const vacio = p[c.k] == null || p[c.k] === '' || (Array.isArray(p[c.k]) && !p[c.k].length);
      if (c.req && vacio) err.push(`Falta «${c.et}».`);
      if ((c.t === 'entero' || c.t === 'decimal') && p[c.k] != null && (isNaN(p[c.k]) || p[c.k] < c.min || p[c.k] > c.max)) err.push(`«${c.et}» debe estar entre ${c.min} y ${c.max}.`);
    }
    if (p.codigo && !PATRON.test(p.codigo)) err.push('El código solo lleva MAYÚSCULAS, números y guiones (ej.: MUSEO-MH-EXT01).');
    if (p.codigo && F.nuevo) {
      const repetido = coleccion(F.capa).some((f) => f.properties.codigo === p.codigo && p.codigo !== F.codigoOriginal);
      if (repetido) err.push(`Ya existe un elemento con el código ${p.codigo}.`);
    }
    if (TABLA_TIPO[F.capa] && p.tipo && !S.tipos.has(F.capa + '|' + p.tipo)) err.push('El tipo no está en el catálogo.');
    const g = F.f.geometry;
    if ((F.capa === 'ambiente' || F.capa === 'punto_interes')) {
      if (p.edificio) {
        const ed = coleccion('edificio').find((f) => f.properties.codigo === p.edificio);
        if (ed) {
          const d = Geo.distanciaAGeom(g.coordinates, ed.geometry);
          if (d > 10) err.push(`El punto está a ${Math.round(d)} m del edificio ${p.edificio}: se aceptan hasta 10 m (error del GPS). Revise el edificio o mueva el punto.`);
          if (p.piso != null && ed.properties.pisos != null && p.piso > ed.properties.pisos - 1) err.push(`El edificio tiene ${ed.properties.pisos} planta(s): el piso más alto es ${ed.properties.pisos - 1}.`);
        }
      } else if (!p.sede) {
        const sd = contiene('sedes', g.coordinates);
        if (sd) p.sede = sd.properties.codigo;
        else err.push('Indique el edificio o la sede: el punto no está dentro de ninguna sede.');
      }
    }
    if (g.type === 'LineString' && Geo.longitud(g) < 0.5) err.push('La línea mide menos de 50 cm.');
    if (g.type === 'Polygon' && Geo.area(g) < 0.5) err.push('El polígono mide menos de 0,5 m².');
    return err;
  }

  function guardarForm(ev) {
    ev.preventDefault();
    const F = E.form;
    if (!F) return;
    const p = leerForm();
    const err = validar(F, p);
    const caja = $('#form-error');
    if (err.length) { caja.innerHTML = err.map(A().esc).join('<br>'); caja.hidden = false; return; }
    const props = { ...F.f.properties, ...p, grupo_id: grupoId() };
    if ((F.capa === 'ambiente' || F.capa === 'punto_interes') && props.edificio) {
      const ed = coleccion('edificio').find((f) => f.properties.codigo === props.edificio);
      props.sede = ed ? ed.properties.sede : props.sede;
    }
    for (const c of CAMPOS[F.capa]) if (c.si && !c.si(props)) props[c.k] = null; // campos que no corresponden (p. ej. extintor en una entrada)
    const f = { type: 'Feature', properties: props, geometry: F.f.geometry };
    if (F.codigoOriginal && F.codigoOriginal !== props.codigo) delete E.items[F.capa + ':' + F.codigoOriginal];
    E.items[F.capa + ':' + props.codigo] = { capa: F.capa, codigo: props.codigo, accion: F.nuevo ? 'nuevo' : 'editado', feature: f, fecha: new Date().toISOString() };
    let msg = `Guardado como borrador: ${props.codigo}.`;
    if (F.capa === 'via') {
      const cortes = cortarVias(f);
      if (cortes.length) msg += ' Para conectar la red se cortó: ' + cortes.join(', ') + '.';
    }
    guardarAlmacen();
    cerrarForm();
    A().refrescar();
    A().aviso(msg + ' Exporte el SQL para pasarlo a la base.', 'info');
  }

  /** Regla del modelo: las vías se cortan donde se conectan. Si un extremo del sendero nuevo cae
      en medio de otra vía, esa vía se divide en dos (la segunda parte recibe un código nuevo). */
  function cortarVias(nueva) {
    const hechos = [];
    const extremos = [nueva.geometry.coordinates[0], nueva.geometry.coordinates[nueva.geometry.coordinates.length - 1]];
    for (const pt of extremos) {
      for (const v of coleccion('via')) {
        if (v.properties.codigo === nueva.properties.codigo) continue;
        const c = v.geometry.coordinates;
        if (Geo.distancia(pt, c[0]) < 0.05 || Geo.distancia(pt, c[c.length - 1]) < 0.05) continue;
        let i = -1;
        for (let k = 0; k < c.length - 1; k++) if (Geo.distanciaAGeom(pt, { type: 'LineString', coordinates: [c[k], c[k + 1]] }) < 0.05) { i = k; break; }
        if (i < 0) continue;
        let parte1, parte2;
        if (Geo.distancia(pt, c[i + 1]) < 0.05) { parte1 = c.slice(0, i + 1).concat([pt]); parte2 = [pt].concat(c.slice(i + 2)); }
        else if (Geo.distancia(pt, c[i]) < 0.05) { parte1 = c.slice(0, i).concat([pt]); parte2 = [pt].concat(c.slice(i + 1)); }
        else { parte1 = c.slice(0, i + 1).concat([pt]); parte2 = [pt].concat(c.slice(i + 1)); }
        if (parte1.length < 2 || parte2.length < 2) continue;
        const base = limpiarProps(v.properties);
        const codigoNuevo = sugerirCodigo('via', { sede: base.sede }, { type: 'LineString', coordinates: parte2 }, null);
        const clave1 = 'via:' + base.codigo;
        const previo = E.items[clave1];
        E.items[clave1] = { capa: 'via', codigo: base.codigo, accion: previo ? previo.accion : (original('via', base.codigo) ? 'editado' : 'nuevo'), feature: { type: 'Feature', properties: base, geometry: { type: 'LineString', coordinates: parte1 } }, fecha: new Date().toISOString() };
        E.items['via:' + codigoNuevo] = { capa: 'via', codigo: codigoNuevo, accion: 'nuevo', feature: { type: 'Feature', properties: { ...base, codigo: codigoNuevo }, geometry: { type: 'LineString', coordinates: parte2 } }, fecha: new Date().toISOString() };
        // que el resto del cálculo vea la vía ya cortada
        v.geometry = { type: 'LineString', coordinates: parte1 };
        coleccion('via').push(E.items['via:' + codigoNuevo].feature);
        hechos.push(`${base.codigo} → ${base.codigo} + ${codigoNuevo}`);
        break;
      }
    }
    return hechos;
  }

  function clicForm(e) {
    const b = e.target.closest('[data-acc]');
    if (!b || !E.form) return;
    const F = E.form;
    const form = $('#form-edicion');
    const acc = b.dataset.acc;
    if (acc === 'hoy') form.elements.verificado_en.value = hoy();
    if (acc === 'sugerir') { form.elements.codigo.value = sugerirCodigo(F.capa, leerForm(), F.f.geometry, F.codigoOriginal); F.codigoManual = false; }
    if (acc === 'cancelar') cerrarForm();
    if (acc === 'geom') {
      Object.assign(F.f.properties, leerForm()); // no perder lo escrito
      const def = A().CAPA_POR_NOMBRE[F.capa];
      form.hidden = true;
      iniciarDibujo(def.tipoGeom, (geom, precision) => {
        F.f.geometry = geom;
        if (precision) F.f.properties.nota = [F.f.properties.nota, `Coordenada GPS con precisión de ±${Math.round(precision)} m.`].filter(Boolean).join(' ');
        pintarForm();
        resaltar(F.f);
      });
    }
    if (acc === 'eliminar') {
      const clave = F.capa + ':' + F.codigoOriginal;
      if (F.nuevo) {
        if (!confirm(`¿Quitar el borrador ${F.codigoOriginal}?`)) return;
        delete E.items[clave];
      } else {
        if (!confirm(`¿Eliminar ${F.codigoOriginal}? Queda marcado como borrador; se borra de la base recién cuando ejecute el SQL exportado.`)) return;
        const orig = original(F.capa, F.codigoOriginal);
        E.items[clave] = { capa: F.capa, codigo: F.codigoOriginal, accion: 'eliminado', feature: { type: 'Feature', properties: limpiarProps(orig.properties), geometry: orig.geometry }, fecha: new Date().toISOString() };
      }
      guardarAlmacen();
      cerrarForm();
      A().refrescar();
    }
  }

  function cerrarForm() {
    E.form = null;
    const form = $('#form-edicion');
    if (form) { form.hidden = true; form.innerHTML = ''; }
    quitarResalte();
  }

  function resaltar(f) {
    quitarResalte();
    E.resalte = L.geoJSON(f, {
      style: { color: '#ffb000', weight: 5, fill: false, dashArray: '6 4' },
      pointToLayer: (ft, ll) => L.circleMarker(ll, { radius: 15, color: '#ffb000', weight: 4, fill: false, interactive: false }),
      interactive: false,
    }).addTo(A().S.mapa);
  }
  function quitarResalte() {
    if (E.resalte) { A().S.mapa.removeLayer(E.resalte); E.resalte = null; }
  }

  // ------------------------------------------------------------------ lista de borradores
  const ACCION = { nuevo: 'Nuevo', editado: 'Editado', eliminado: 'Eliminado' };
  function listaBorradores() {
    const cont = $('#lista-borradores');
    if (!cont || !A()) return;
    const items = Object.entries(E.items).sort((a, b) => (a[1].fecha < b[1].fecha ? 1 : -1));
    if (!items.length) {
      cont.innerHTML = '<div class="vacio">No hay borradores. Use los botones de arriba o toque un elemento del mapa para editarlo.</div>';
      return;
    }
    const esc = A().esc;
    cont.innerHTML = `<div class="meta">${items.length} cambio(s) sin pasar a la base</div>` + items.map(([clave, it]) => {
      const p = it.feature.properties;
      const t = it.capa === 'edificio' ? { color: '#f2cc8f' } : A().tipoDe(it.capa, p.tipo);
      return `<div class="item"><span class="punto" style="background:${t.color}"></span><div class="cuerpo">
        <div class="nombre">${esc(p.nombre || p.codigo)}</div>
        <div class="detalle"><span class="borrador-accion ${it.accion}">${ACCION[it.accion]}</span> · ${esc(A().NOMBRE_CAPA[it.capa])} · ${esc(it.codigo)}</div></div>
        <div class="acciones-borrador">${it.accion !== 'eliminado' ? `<button class="btn mini" data-b-ver="${esc(clave)}">Ver</button>` : ''}<button class="btn mini" data-b-quitar="${esc(clave)}" title="Deshacer este cambio">Deshacer</button></div></div>`;
    }).join('');
  }

  function clicLista(e) {
    const ver = e.target.closest('[data-b-ver]');
    const quitar = e.target.closest('[data-b-quitar]');
    if (ver) {
      const [capa, codigo] = ver.dataset.bVer.split(/:(.*)/);
      A().irA(capa, codigo);
    }
    if (quitar) {
      delete E.items[quitar.dataset.bQuitar];
      guardarAlmacen();
      cerrarForm();
      A().refrescar();
    }
  }

  // ------------------------------------------------------------------ exportar
  function q(v) {
    if (v === undefined || v === null || v === '') return 'null';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (typeof v === 'number') return String(v);
    if (Array.isArray(v)) return v.length ? 'array[' + v.map(q).join(', ') + ']::text[]' : "'{}'::text[]";
    return "'" + String(v).replace(/'/g, "''") + "'";
  }
  const ref = (tabla, codigo) => (codigo ? `(select id from public.${tabla} where codigo = ${q(codigo)})` : 'null');
  function wkt(g) {
    const pt = (p) => `${p[0]} ${p[1]}`;
    const anillos = (pol) => '(' + pol.map((r) => '(' + r.map(pt).join(', ') + ')').join(', ') + ')';
    let s;
    if (g.type === 'Point') s = `POINT(${pt(g.coordinates)})`;
    else if (g.type === 'LineString') s = 'LINESTRING(' + g.coordinates.map(pt).join(', ') + ')';
    else if (g.type === 'Polygon') s = 'MULTIPOLYGON(' + anillos(g.coordinates) + ')';
    else s = 'MULTIPOLYGON(' + g.coordinates.map(anillos).join(', ') + ')';
    return `'SRID=4326;${s}'::geometry`;
  }

  // Mismas columnas y el mismo orden que scripts/generar.py
  const COLUMNAS = {
    edificio: [['codigo', (p) => q(p.codigo)], ['nombre', (p) => q(p.nombre)], ['alias', (p) => q(p.alias || [])], ['sede_id', (p) => ref('sede', p.sede)],
      ['uso', (p) => q(p.uso)], ['pisos', (p) => q(p.pisos)], ['ascensor', (p) => q(p.ascensor)], ['descripcion', (p) => q(p.descripcion)]],
    ambiente: [['codigo', (p) => q(p.codigo)], ['nombre', (p) => q(p.nombre)], ['alias', (p) => q(p.alias || [])], ['tipo_ambiente_id', (p) => ref('tipo_ambiente', p.tipo)],
      ['unidad_id', (p) => ref('unidad', p.unidad)], ['edificio_id', (p) => ref('edificio', p.edificio)], ['sede_id', (p) => (p.edificio ? 'null' : ref('sede', p.sede))],
      ['piso', (p) => q(p.piso)], ['referencia', (p) => q(p.referencia)], ['encargado', (p) => q(p.encargado)], ['telefono', (p) => q(p.telefono)],
      ['horario', (p) => q(p.horario)], ['servicios', (p) => q(p.servicios || [])], ['descripcion', (p) => q(p.descripcion)], ['verificado_en', (p) => q(p.verificado_en)]],
    punto_interes: [['codigo', (p) => q(p.codigo)], ['tipo_punto_id', (p) => ref('tipo_punto', p.tipo)], ['nombre', (p) => q(p.nombre)],
      ['edificio_id', (p) => ref('edificio', p.edificio)], ['sede_id', (p) => (p.edificio ? 'null' : ref('sede', p.sede))], ['piso', (p) => q(p.piso)],
      ['accesible', (p) => q(p.accesible)], ['nota', (p) => q(p.nota)], ['extintor_agente', (p) => q(p.extintor_agente)], ['extintor_kg', (p) => q(p.extintor_kg)],
      ['extintor_vence', (p) => q(p.extintor_vence)], ['verificado_en', (p) => q(p.verificado_en)]],
    area: [['codigo', (p) => q(p.codigo)], ['tipo_area_id', (p) => ref('tipo_area', p.tipo)], ['nombre', (p) => q(p.nombre)], ['sede_id', (p) => ref('sede', p.sede)],
      ['unidad_id', (p) => ref('unidad', p.unidad)], ['material', (p) => q(p.material)], ['capacidad', (p) => q(p.capacidad)], ['acceso', (p) => q(p.acceso || 'publico')],
      ['nota', (p) => q(p.nota)], ['verificado_en', (p) => q(p.verificado_en)]],
    via: [['codigo', (p) => q(p.codigo)], ['tipo_via_id', (p) => ref('tipo_via', p.tipo)], ['nombre', (p) => q(p.nombre)], ['sede_id', (p) => ref('sede', p.sede)],
      ['superficie', (p) => q(p.superficie)], ['techado', (p) => q(p.techado)], ['accesible', (p) => q(p.accesible)], ['verificado_en', (p) => q(p.verificado_en)]],
  };

  function upsert(capa, feats, g) {
    const cols = COLUMNAS[capa].concat([['geom', null], ['grupo_id', null]]);
    const filas = feats.map((f) => '(' + COLUMNAS[capa].map(([, fn]) => fn(f.properties)).concat([wkt(f.geometry), String(g)]).join(', ') + ')');
    const nombres = cols.map(([c]) => c);
    return `insert into public.${capa} (${nombres.join(', ')}) values\n  ${filas.join(',\n  ')}\non conflict (codigo) do update set\n  ${nombres.filter((c) => c !== 'codigo').map((c) => `${c} = excluded.${c}`).join(',\n  ')};\n\n`;
  }

  function generarSQL() {
    const items = Object.values(E.items);
    const g = grupoId();
    let s = `-- =============================================================================
-- Cambios hechos en la app del grupo Rectorado (${g}) — exportado el ${new Date().toLocaleString('es-BO')}
-- Supabase: SQL Editor → pegar todo → Run.  AWS: bash infra/aws/ejecutar_sql.sh <este archivo>.
-- Se puede ejecutar más de una vez.
-- Después recargue la app: los borradores que ya están en la base se quitan solos.
--
${items.map((it) => `--   ${ACCION[it.accion].padEnd(9)} ${it.capa.padEnd(13)} ${it.codigo}`).join('\n')}
-- =============================================================================
set search_path = public, extensions;

begin;

`;
    for (const capa of ['edificio', 'area', 'via', 'ambiente', 'punto_interes']) {
      const feats = items.filter((it) => it.capa === capa && it.accion !== 'eliminado').map((it) => it.feature);
      if (feats.length) s += upsert(capa, feats, g);
    }
    for (const capa of ['punto_interes', 'ambiente', 'via', 'area']) {
      for (const it of items.filter((x) => x.capa === capa && x.accion === 'eliminado')) s += `delete from public.${capa} where codigo = ${q(it.codigo)} and grupo_id = ${g};\n`;
    }
    return s + '\ncommit;\n';
  }

  function exportarSQL() {
    if (!Object.keys(E.items).length) return A().aviso('No hay borradores para exportar.', 'info');
    const d = new Date();
    const sello = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
    A().descargar(`rect3_cambios_${sello}.sql`, generarSQL(), 'application/sql;charset=utf-8');
  }

  function descartar() {
    const n = Object.keys(E.items).length;
    if (!n) return;
    if (!confirm(`¿Descartar ${n} borrador(es)? Se pierden los cambios que todavía no pasó a la base.`)) return;
    E.items = {};
    guardarAlmacen();
    cerrarForm();
    A().refrescar();
  }

  // ------------------------------------------------------------------ interfaz con app.js
  function clickMapa(e) {
    if (!E.dibujo) return false;
    agregarVertice(e.latlng);
    return true;
  }
  function pestana(activa) {
    E.activo = activa;
    const mapa = A() && A().S.mapa;
    if (mapa) mapa.getContainer().classList.toggle('modo-edicion', activa);
    if (!activa) { cancelarDibujo(); cerrarForm(); } else listaBorradores();
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-nuevo]').forEach((b) => b.addEventListener('click', () => nuevo(b.dataset.nuevo)));
    const form = $('#form-edicion');
    form.addEventListener('submit', guardarForm);
    form.addEventListener('change', alCambiarForm);
    form.addEventListener('input', (e) => { if (e.target.name === 'codigo') alCambiarForm(e); });
    form.addEventListener('click', clicForm);
    $('#lista-borradores').addEventListener('click', clicLista);
    $('#btn-exp-sql').addEventListener('click', exportarSQL);
    $('#btn-exp-geojson').addEventListener('click', () => A().descargar('rect3_capas.json', JSON.stringify(A().capasParaExportar(), null, 1), 'application/json'));
    $('#btn-descartar').addEventListener('click', descartar);
    document.addEventListener('keydown', (e) => {
      if (!E.dibujo) return;
      const enCampo = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (e.key === 'Escape') { cancelarDibujo(); $('#panel').classList.remove('oculto'); }
      else if (e.key === 'Enter' && !enCampo) terminar();
      else if (!enCampo && (e.key === 'Backspace' || (e.key === 'z' && (e.ctrlKey || e.metaKey)))) { e.preventDefault(); deshacer(); }
    });
  });

  window.Edicion = { aplicar, activo: () => E.activo, editar, clickMapa, pestana, generarSQL, _E: E };
})();
