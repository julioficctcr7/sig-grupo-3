/* App web del grupo Rectorado (3): mapa, fichas, búsqueda, consultas, tabla de infraestructura y plano. */
(function () {
  'use strict';

  // ------------------------------------------------------------------ utilidades
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const fmt = (n, d = 1) => (n == null || isNaN(n) ? '—' : Number(n).toLocaleString('es-BO', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const lista = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  const PENDIENTE = '<span class="pendiente">por confirmar</span>';

  const CAPAS = [
    { clave: 'sedes', capa: 'sede', nombre: 'Sedes (predio)', tipoGeom: 'poligono' },
    { clave: 'areas', capa: 'area', nombre: 'Plazas, jardines y canchas', tipoGeom: 'poligono' },
    { clave: 'edificios', capa: 'edificio', nombre: 'Edificios', tipoGeom: 'poligono' },
    { clave: 'vias', capa: 'via', nombre: 'Senderos, aceras y calles', tipoGeom: 'linea' },
    { clave: 'puntos', capa: 'punto_interes', nombre: 'Entradas, seguridad y servicios', tipoGeom: 'punto' },
    { clave: 'ambientes', capa: 'ambiente', nombre: 'Oficinas y ambientes', tipoGeom: 'punto' },
  ];
  const CAPA_POR_NOMBRE = Object.fromEntries(CAPAS.map((c) => [c.capa, c]));
  const CATEGORIAS = {
    administrativo: 'Administrativo', academico: 'Académico', investigacion_extension: 'Investigación y extensión',
    tecnologia: 'Tecnología', servicios: 'Servicios', salud_seguridad: 'Salud', acceso: 'Acceso', seguridad: 'Seguridad',
    servicios_basicos: 'Servicios básicos', deportivo: 'Deportivo', area_verde: 'Áreas verdes', estacionamiento: 'Estacionamiento',
    peatonal: 'Peatonal', vehicular: 'Vehicular',
  };
  const NOMBRE_CAPA = { sede: 'Sede', edificio: 'Edificio', ambiente: 'Ambiente', punto_interes: 'Punto de interés', area: 'Área', via: 'Vía' };
  const USOS = { academico: 'Académico', administrativo: 'Administrativo', servicios: 'Servicios', deportivo: 'Deportivo', mixto: 'Mixto (exposición y oficinas)' };
  const TIPOS_UNIDAD = { autoridad: 'Autoridad', direccion: 'Dirección', departamento: 'Departamento', organo_especial: 'Órgano especial', gremio: 'Gremio', postgrado: 'Postgrado', facultad: 'Facultad', carrera: 'Carrera', instituto: 'Instituto / cátedra', centro: 'Centro' };
  const ABREV = { ENTRADA: 'E', RAMPA: 'R', GRADAS: 'G', EXTINTOR: 'X', BOTIQUIN: '+', SALIDA_EMERGENCIA: 'S', PUNTO_ENCUENTRO: 'P', SANITARIO: 'WC', BEBEDERO: 'B' };
  const ESTILO_EDIFICIO = { color: '#8a5a1f', weight: 2, fillColor: '#f2cc8f', fillOpacity: 0.6 };
  const ESTILO_SEDE = { color: '#57606a', weight: 2, dashArray: '6 4', fill: false };
  const PLAZA = [-63.1822133, -17.7831706]; // centro de la Plaza 24 de Septiembre (nodo del sendero, OSM)

  const S = {
    datos: null, mapa: null, grupos: {}, indice: new Map(), tipos: new Map(), unidades: new Map(),
    temporal: null, seleccion: null, ficha: null, plano: null, verPlano: true, scrollPanel: 0, filtroCategoria: null, filtroPiso: null, esperandoClick: null, etiquetas: false, fondos: {},
  };

  // ------------------------------------------------------------------ catálogo y datos
  const tipoDe = (capa, codigo) => S.tipos.get(capa + '|' + codigo) || { nombre: codigo || '—', color: '#6e7781', categoria: null };

  function prepararDatos(datos) {
    S.datos = datos;
    S.tipos = new Map(datos.leyenda.map((l) => [l.capa + '|' + l.codigo, l]));
    S.unidades = new Map(datos.unidades.map((u) => [u.codigo, u]));
    if (window.Edicion) window.Edicion.aplicar(datos);
    for (const c of CAPAS) {
      for (const f of datos[c.clave].features) {
        const p = f.properties;
        if ((f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon') && (p.area_m2 == null || p._borrador)) p.area_m2 = Math.round(Geo.area(f.geometry) * 10) / 10;
        if (f.geometry.type === 'LineString' && (p.longitud_m == null || p._borrador)) p.longitud_m = Math.round(Geo.longitud(f.geometry) * 10) / 10;
        if ((c.capa === 'ambiente' || c.capa === 'punto_interes') && !p.sede && p.edificio) {
          const e = datos.edificios.features.find((x) => x.properties.codigo === p.edificio);
          if (e) p.sede = e.properties.sede;
        }
      }
    }
  }

  // ------------------------------------------------------------------ mapa
  function crearMapa() {
    const mapa = L.map('mapa', { zoomControl: true, maxZoom: 21, preferCanvas: false });
    S.fondos = {
      'Calles (OpenStreetMap)': L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 21, maxNativeZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }),
      'Satélite (Esri)': L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 21, maxNativeZoom: 19, attribution: 'Imagen &copy; Esri, Maxar, Earthstar Geographics',
      }),
      'Claro (CARTO)': L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 21, maxNativeZoom: 20, subdomains: 'abcd', attribution: '&copy; OpenStreetMap &copy; CARTO',
      }),
      'Sin fondo': L.layerGroup(),
    };
    S.fondos['Calles (OpenStreetMap)'].addTo(mapa);
    L.control.scale({ metric: true, imperial: false, maxWidth: 160 }).addTo(mapa);
    controlNorte().addTo(mapa);
    controlPisos().addTo(mapa);
    controlUbicacion().addTo(mapa);
    controlCoordenadas().addTo(mapa);
    mapa.on('click', alClickMapa);
    S.mapa = mapa;
    // Plano de la planta baja: debajo de las capas de datos; sus nombres, debajo de las etiquetas.
    mapa.createPane('plano').style.zIndex = 390;
    mapa.createPane('plano-rotulos').style.zIndex = 395;
    const zoomPlano = () => {
      const z = mapa.getZoom();
      mapa.getContainer().classList.toggle('plano-cerca', z >= 20);
      mapa.getContainer().classList.toggle('plano-muy-cerca', z >= 21);
      // Los nombres cambian de tamaño con estas clases: se vuelven a centrar en su lugar.
      if (S.plano && mapa.hasLayer(S.plano)) S.plano.eachLayer((l) => { if (l instanceof L.Tooltip) l.update(); });
    };
    mapa.on('zoomend', zoomPlano);
    mapa.whenReady(zoomPlano);
    for (const c of CAPAS) S.grupos[c.clave] = L.featureGroup().addTo(mapa);
    S.temporal = L.featureGroup().addTo(mapa);
    S.seleccion = L.featureGroup().addTo(mapa);
  }

  function controlNorte() {
    const C = L.Control.extend({
      options: { position: 'topright' },
      onAdd() {
        const d = L.DomUtil.create('div', 'norte');
        d.title = 'Norte geográfico';
        d.innerHTML = '<svg viewBox="0 0 20 24"><path d="M10 0 18 22 10 17 2 22z" fill="#1f2328"/><path d="M10 0 10 17 2 22z" fill="#8c959f"/></svg>N';
        return d;
      },
    });
    return new C();
  }

  function controlCoordenadas() {
    const C = L.Control.extend({
      options: { position: 'bottomleft' },
      onAdd(mapa) {
        const d = L.DomUtil.create('div', 'coords');
        d.textContent = 'WGS84';
        mapa.on('mousemove', (e) => { d.textContent = `WGS84  lat ${e.latlng.lat.toFixed(6)}  lon ${e.latlng.lng.toFixed(6)}`; });
        return d;
      },
    });
    return new C();
  }

  /** Selector de planta (como en los mapas de campus): Todos / Planta baja / Planta alta.
   *  Filtra ambientes y puntos de interés por su piso; lo que no tiene piso cargado se ve siempre. */
  function controlPisos() {
    const C = L.Control.extend({
      options: { position: 'topright' },
      onAdd() {
        const d = L.DomUtil.create('div', 'pisos leaflet-bar');
        d.setAttribute('role', 'group');
        d.setAttribute('aria-label', 'Planta del edificio');
        d.innerHTML = [['', 'Todos', 'Todas las plantas'], ['0', 'PB', 'Planta baja'], ['1', 'PA', 'Planta alta (piso 1)']]
          .map(([v, t, title]) => `<button type="button" data-piso="${v}" title="${title}" aria-pressed="${v === ''}">${t}</button>`).join('');
        d.addEventListener('click', (e) => {
          const b = e.target.closest('[data-piso]');
          if (b) elegirPiso(b.dataset.piso === '' ? null : Number(b.dataset.piso));
        });
        L.DomEvent.disableClickPropagation(d);
        return d;
      },
    });
    return new C();
  }
  function elegirPiso(piso) {
    S.filtroPiso = piso;
    document.querySelectorAll('.pisos [data-piso]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.piso === (piso == null ? '' : String(piso)))));
    aplicarFiltroCategoria();
    actualizarPlano();
  }

  /** «Mi ubicación»: punto azul con el círculo de precisión del GPS del dispositivo. */
  function controlUbicacion() {
    const C = L.Control.extend({
      options: { position: 'topleft' },
      onAdd(mapa) {
        const d = L.DomUtil.create('div', 'leaflet-bar ubicarme');
        d.innerHTML = '<a href="#" role="button" title="Mi ubicación" aria-label="Mostrar mi ubicación">' +
          '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/></svg></a>';
        const capa = L.layerGroup().addTo(mapa);
        d.querySelector('a').addEventListener('click', (e) => {
          e.preventDefault();
          mapa.locate({ setView: true, maxZoom: 19, enableHighAccuracy: true });
        });
        mapa.on('locationfound', (e) => {
          capa.clearLayers();
          L.circle(e.latlng, { radius: e.accuracy, color: '#1f6feb', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(capa);
          L.circleMarker(e.latlng, { radius: 7, color: '#fff', weight: 2, fillColor: '#1f6feb', fillOpacity: 1 })
            .bindTooltip(`Usted está aquí (±${Math.round(e.accuracy)} m)`).addTo(capa);
        });
        mapa.on('locationerror', () => aviso('No se pudo obtener su ubicación (permiso denegado, sin GPS o la página no se abrió por HTTPS).'));
        L.DomEvent.disableClickPropagation(d);
        return d;
      },
    });
    return new C();
  }

  function controlLeyenda() {
    const C = L.Control.extend({
      options: { position: 'bottomright' },
      onAdd() {
        const d = L.DomUtil.create('div', 'ley-control');
        d.innerHTML = '<div class="titulo-ley"><span>Leyenda</span><span>▾</span></div><div class="leyenda"></div>';
        if (window.innerWidth < 760) d.classList.add('plegada');
        d.querySelector('.titulo-ley').addEventListener('click', () => d.classList.toggle('plegada'));
        L.DomEvent.disableClickPropagation(d);
        L.DomEvent.disableScrollPropagation(d);
        return d;
      },
    });
    return new C();
  }

  function estiloArea(f) {
    const t = tipoDe('area', f.properties.tipo);
    return { color: t.color, weight: 2, fillColor: t.color, fillOpacity: 0.35, dashArray: f.properties._borrador ? '5 4' : null };
  }
  function estiloVia(f) {
    const t = tipoDe('via', f.properties.tipo);
    const peatonal = t.categoria === 'peatonal';
    return peatonal
      ? { color: t.color, weight: 4, opacity: 0.95, dashArray: f.properties._borrador ? '2 6' : '8 5', lineCap: 'round' }
      : { color: t.color, weight: 7, opacity: 0.45, lineCap: 'round' };
  }
  function iconoPunto(p, numero) {
    const t = tipoDe('punto_interes', p.tipo);
    const txt = numero != null ? numero : ABREV[p.tipo] || '•';
    return L.divIcon({ className: '', html: `<div class="pi" style="background:${t.color}${p._borrador ? ';outline:2px dashed #ffb000' : ''}">${esc(txt)}</div>`, iconSize: [22, 22], iconAnchor: [11, 11] });
  }
  function iconoNumero(color, n, borrador) {
    return L.divIcon({ className: '', html: `<div class="num" style="background:${color}${borrador ? ';outline:2px dashed #ffb000' : ''}">${n}</div>`, iconSize: [22, 22], iconAnchor: [11, 11] });
  }

  /** Crea la capa Leaflet de un elemento. `num` se usa en el plano (marcadores numerados). */
  // Lo que queda lejos del museo (p. ej. UNAMAZ en Montero, a unos 50 km) se dibuja igual,
  // pero no entra en el encuadre inicial del mapa ni en el del plano.
  const RADIO_LOCAL_M = 3000;
  function esLejano(lonlat) {
    const ed = S.datos && S.datos.edificios.features[0];
    return !!ed && Geo.distancia(Geo.centro(ed.geometry), lonlat) > RADIO_LOCAL_M;
  }
  function encuadreLocal(grupos) {
    const capas = grupos.flatMap((g) => g.getLayers()).filter((l) => {
      const ll = l.getLatLng ? l.getLatLng() : l.getBounds().getCenter();
      return !esLejano([ll.lng, ll.lat]);
    });
    return L.featureGroup(capas).getBounds();
  }

  function capaLeaflet(def, f, num) {
    const p = f.properties;
    const g = f.geometry;
    let capa;
    if (def.capa === 'ambiente') {
      const t = tipoDe('ambiente', p.tipo);
      capa = num != null
        ? L.marker([g.coordinates[1], g.coordinates[0]], { icon: iconoNumero(t.color, num, p._borrador) })
        : L.circleMarker([g.coordinates[1], g.coordinates[0]], {
          radius: 9, color: p._borrador ? '#ffb000' : '#ffffff', weight: p._borrador ? 3 : 2, fillColor: t.color, fillOpacity: 0.95,
          dashArray: p._borrador ? '3 3' : null,
        });
    } else if (def.capa === 'punto_interes') {
      capa = L.marker([g.coordinates[1], g.coordinates[0]], { icon: iconoPunto(p, num) });
    } else {
      const estilo = def.capa === 'edificio' ? ESTILO_EDIFICIO : def.capa === 'sede' ? ESTILO_SEDE : def.capa === 'area' ? estiloArea(f) : estiloVia(f);
      capa = L.geoJSON(f, { style: () => (p._borrador && def.capa === 'edificio' ? { ...estilo, dashArray: '5 4' } : estilo) });
    }
    return capa;
  }

  function dibujar() {
    S.indice.clear();
    for (const def of CAPAS) {
      const grupo = S.grupos[def.clave];
      grupo.clearLayers();
      for (const f of S.datos[def.clave].features) {
        const capa = capaLeaflet(def, f);
        const reg = { def, f, capa };
        S.indice.set(def.capa + ':' + f.properties.codigo, reg);
        capa.on('click', (e) => {
          L.DomEvent.stop(e);
          if (window.Edicion && window.Edicion.activo()) return window.Edicion.editar(def.capa, f, e);
          if (S.esperandoClick) return alClickMapa(e);
          abrirFicha(reg, e.latlng);
        });
        if (def.tipoGeom === 'punto' || def.capa === 'edificio') {
          capa.bindTooltip(esc(f.properties.nombre || tipoDe(def.capa, f.properties.tipo).nombre), {
            direction: 'top', offset: [0, -8], className: S.etiquetas ? 'etiqueta' : '', permanent: S.etiquetas && def.tipoGeom === 'punto',
          });
        }
        grupo.addLayer(capa);
      }
    }
    aplicarFiltroCategoria();
    S.grupos.ambientes.bringToFront();
    dibujarPlano();
  }

  // ------------------------------------------------------------------ PLANO de la planta baja (casona)
  // Calco del plano arquitectónico (scripts/plano_casona.py → data/plano.js), ubicado en WGS84.
  // Va en su propio panel, debajo de las demás capas: los puntos, la selección y las rutas quedan encima.
  const COLOR_PLANO = {
    muro: '#3b4048', columna: '#3b4048', galeria: '#eee7da', puerta: '#eee7da',
    escalera: '#e2dbcd', sala: '#fbf8f2', patio: '#dbe8d0',
  };
  /** Color de la categoría, aclarado hacia el blanco cálido del plano. */
  function tenue(hex, t = 0.26) {
    const base = [251, 248, 242];
    return '#' + [1, 3, 5].map((i, k) => Math.round(base[k] + (parseInt(hex.slice(i, i + 2), 16) - base[k]) * t).toString(16).padStart(2, '0')).join('');
  }

  /** Arma la capa del plano. interactivo: fichas al tocar, resaltado y nombres (en el mapa principal). */
  function capaPlano(interactivo) {
    const grupo = L.featureGroup();
    const datos = window.PLANO_PB;
    if (!datos) return grupo;
    const pane = 'plano';
    for (const f of datos.features) {
      const p = f.properties;
      if (f.geometry.type === 'LineString') {
        const estilo = p.clase === 'peldano' ? { color: '#9a917f', weight: 1 } : { color: '#a3bd93', weight: 1, dashArray: '3 6' };
        grupo.addLayer(L.geoJSON(f, { pane, interactive: false, style: () => estilo }));
        continue;
      }
      const reg = p.enlace ? S.indice.get(p.enlace) : null;
      let relleno = COLOR_PLANO[p.clase] || COLOR_PLANO.sala;
      if (p.clase === 'sala' && reg && reg.def.capa === 'ambiente') relleno = tenue(tipoDe('ambiente', reg.f.properties.tipo).color);
      const estilo = { fillColor: relleno, fillOpacity: 1, stroke: p.clase === 'patio', color: '#a3bd93', weight: 1 };
      const clicable = interactivo && p.clase !== 'puerta' && p.clase !== 'columna';
      const capa = L.geoJSON(f, { pane, interactive: clicable, style: () => estilo });
      if (clicable) {
        const destino = reg || S.indice.get('edificio:MUSEO-MH');
        capa.on('click', (e) => {
          // En edición o eligiendo un punto, el clic sigue de largo al mapa.
          if ((window.Edicion && window.Edicion.activo()) || S.esperandoClick) return;
          L.DomEvent.stop(e);
          if (destino) abrirFicha(destino, e.latlng);
        });
        if (['sala', 'escalera', 'patio'].includes(p.clase)) {
          capa.bindTooltip(esc(p.nombre || 'Ambiente sin relevar'), { sticky: true, direction: 'top', offset: [0, -6] });
          capa.on('mouseover', () => capa.setStyle({ stroke: true, color: '#0b3d91', weight: 2 }));
          capa.on('mouseout', () => capa.setStyle(estilo));
        }
      }
      grupo.addLayer(capa);
      if (interactivo && p.corto && p.rotulo) {
        // El nombre se ajusta a su lugar en la sala (--m: ancho en metros, de p.ancho o de la figura;
        // --l: letras de su palabra más larga). A zoom 20 (1 m ≈ 7 px en Santa Cruz, letra de 8 px
        // ≈ 6 px por carácter) se muestra solo si cabe; a zoom 21 siempre, achicando la letra si hace falta.
        const bb = capa.getBounds();
        const metros = p.ancho || bb.getSouthWest().distanceTo([bb.getSouth(), bb.getEast()]);
        const letras = Math.max(...p.corto.split(/\s+/).map((w) => w.length));
        const desde20 = p.clase === 'patio' || letras * 6.1 <= metros * 7 * 0.95;
        const clase = `plano-rotulo${p.clase === 'patio' ? ' patio' : ''}${desde20 ? ' desde20' : ''}`;
        grupo.addLayer(L.tooltip({ permanent: true, direction: 'center', interactive: false, className: clase, pane: 'plano-rotulos' })
          .setLatLng([p.rotulo[1], p.rotulo[0]]).setContent(`<span style="--m:${metros.toFixed(1)};--l:${letras}">${esc(p.corto)}</span>`));
      }
    }
    return grupo;
  }

  function dibujarPlano() {
    if (S.plano) S.mapa.removeLayer(S.plano);
    S.plano = capaPlano(true);
    actualizarPlano();
  }

  /** Muestra el plano si está activo y el selector de planta está en Todos o PB. */
  function actualizarPlano() {
    if (!S.plano) return;
    const ver = S.verPlano && (S.filtroPiso == null || S.filtroPiso === 0);
    if (ver && !S.mapa.hasLayer(S.plano)) S.plano.addTo(S.mapa);
    if (!ver && S.mapa.hasLayer(S.plano)) S.mapa.removeLayer(S.plano);
    // Con el plano a la vista, la casona y sus patios quedan solo como contorno: sin relleno que lo tape.
    const casona = S.indice.get('edificio:MUSEO-MH');
    if (casona) casona.capa.setStyle(ver ? { ...ESTILO_EDIFICIO, fill: false } : { ...ESTILO_EDIFICIO, fill: true });
    for (const c of ['MUSEO-MH-PATIO01', 'MUSEO-MH-PATIO02']) {
      const r = S.indice.get('area:' + c);
      if (r) r.capa.setStyle(ver ? { opacity: 0, fill: false } : { ...estiloArea(r.f), opacity: 1, fill: true });
    }
  }

  // ------------------------------------------------------------------ fichas (información alfanumérica)
  const fila = (dt, dd) => (dd == null || dd === '' ? '' : `<dt>${dt}</dt><dd>${dd}</dd>`);
  const vinculo = (url) => (url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 42))}</a>` : null);
  const coordTxt = (c) => `${c[1].toFixed(6)}, ${c[0].toFixed(6)}`;
  const estadoTxt = (p) => (p.verificado_en
    ? `<p class="estado si">✔ Verificado en campo el ${esc(p.verificado_en)}</p>`
    : '<p class="estado no">● Pendiente de verificar en campo</p>');
  const pisoTxt = (piso) => (piso == null ? PENDIENTE : piso === 0 ? 'Planta baja' : piso < 0 ? `Sótano ${-piso}` : `Piso ${piso}`);
  const siNo = (v) => (v == null ? PENDIENTE : v ? 'Sí' : 'No');

  /** Botón «Ver en 360°» si el elemento tiene una vista en el recorrido virtual (js/recorrido.js). */
  function boton360(codigo) {
    const v = window.Recorrido && window.Recorrido.vistaDe(codigo);
    return v ? `<button data-accion="r360" data-media="${v.media}" title="${esc(v.nombre)}">Ver en 360°</button>` : '';
  }
  /** Foto de cabecera de la ficha: la vista del lugar en el recorrido 360° (abre el recorrido).
   *  Usa la cara frontal del cubo (4 teselas de 512 px, nítida) recortada en formato panorámico 2:1. */
  function foto360(codigo) {
    const v = window.Recorrido && window.Recorrido.vistaDe(codigo);
    if (!v || !window.R360) return '';
    const dir = `${window.R360.base}${String(v.media).padStart(3, '0')}/`;
    const teselas = ['f00', 'f01', 'f10', 'f11'].map((n) => `<img src="${dir}${n}.avif" alt="" decoding="async">`).join('');
    return `<button class="ficha-foto" data-accion="r360" data-media="${v.media}" aria-label="Ver ${esc(v.nombre)} en 360°">` +
      `<span class="cara">${teselas}</span><span class="sello">360°</span>` +
      `<span class="pie">${esc(v.nombre)}<small>Ver en 360° ›</small></span></button>`;
  }

  function fichaHTML(capa, p, geom) {
    const t = tipoDe(capa, p.tipo);
    const cabecera = (titulo, tipo, color) => `<div class="tipo"><i style="background:${color}"></i>${esc(tipo)}</div><h3>${esc(titulo)}</h3>`;
    const borrador = p._borrador ? '<p class="borrador-tag">BORRADOR (sin guardar en la base)</p>' : '';
    let h = '';
    if (capa === 'ambiente') {
      const u = S.unidades.get(p.unidad);
      const padre = u && u.padre ? S.unidades.get(u.padre) : null;
      const ed = S.indice.get('edificio:' + p.edificio);
      h += cabecera(p.nombre, `${t.nombre} · ${CATEGORIAS[t.categoria] || ''}`, t.color) + '<dl>';
      if (u) {
        h += fila('Unidad', `${esc(u.nombre)}${u.sigla ? ` (${esc(u.sigla)})` : ''}${padre ? `<br><small>depende de: ${esc(padre.nombre)}</small>` : ''}`);
        h += fila('Responsable', u.responsable ? `${esc(u.responsable)}${u.cargo_responsable ? ` — ${esc(u.cargo_responsable)}` : ''}` : PENDIENTE);
        h += fila('Qué hace', esc(u.descripcion));
      }
      h += fila('Descripción', esc(p.descripcion));
      const serv = [...lista(p.servicios), ...(u ? lista(u.servicios) : [])].filter((s, i, a) => a.indexOf(s) === i);
      h += fila('Servicios', serv.length ? '<ul>' + serv.map((s) => `<li>${esc(s)}</li>`).join('') + '</ul>' : null);
      h += fila('Edificio', ed ? esc(ed.f.properties.nombre) : esc(p.edificio));
      h += fila('Piso', pisoTxt(p.piso));
      h += fila('Cómo llegar', esc(p.referencia));
      h += fila('Horario', p.horario ? esc(p.horario) : PENDIENTE);
      h += fila('Teléfono', p.telefono ? esc(p.telefono) : PENDIENTE);
      if (u && u.correo) h += fila('Correo', `<a href="mailto:${esc(u.correo)}">${esc(u.correo)}</a>`);
      if (u && u.web) h += fila('Web', vinculo(u.web));
      h += fila('Encargado', esc(p.encargado));
      h += fila('Coordenadas', coordTxt(geom.coordinates) + ' <small>(WGS84)</small>');
      h += fila('Código', `${esc(p.codigo)} · grupo ${esc(p.grupo_id)}`);
      h += '</dl>' + estadoTxt(p);
      h += `<div class="acciones"><button data-accion="ruta" data-codigo="${esc(p.codigo)}">¿Cómo llego?</button><button data-accion="cerca" data-lon="${geom.coordinates[0]}" data-lat="${geom.coordinates[1]}">¿Qué hay cerca?</button>${boton360(p.codigo)}</div>`;
    } else if (capa === 'punto_interes') {
      h += cabecera(p.nombre || t.nombre, `${t.nombre} · ${CATEGORIAS[t.categoria] || ''}`, t.color) + '<dl>';
      const ed = S.indice.get('edificio:' + p.edificio);
      h += fila('Edificio', ed ? esc(ed.f.properties.nombre) : esc(p.edificio));
      h += fila('Piso', pisoTxt(p.piso));
      h += fila('Adaptado', siNo(p.accesible));
      if (p.tipo === 'EXTINTOR') {
        const vencido = p.extintor_vence && new Date(p.extintor_vence) < new Date();
        h += fila('Agente', esc(p.extintor_agente) || PENDIENTE);
        h += fila('Capacidad', p.extintor_kg ? `${fmt(p.extintor_kg)} kg` : PENDIENTE);
        h += fila('Vence', p.extintor_vence ? `${esc(p.extintor_vence)}${vencido ? ' <strong style="color:#cf222e">VENCIDO</strong>' : ''}` : PENDIENTE);
      }
      h += fila('Nota', esc(p.nota));
      h += fila('Coordenadas', coordTxt(geom.coordinates) + ' <small>(WGS84)</small>');
      h += fila('Código', `${esc(p.codigo)} · grupo ${esc(p.grupo_id)}`) + '</dl>' + estadoTxt(p);
      if (boton360(p.codigo)) h += `<div class="acciones">${boton360(p.codigo)}</div>`;
    } else if (capa === 'edificio') {
      const dentro = S.datos.ambientes.features.filter((a) => a.properties.edificio === p.codigo);
      h += cabecera(p.nombre, 'Edificio', ESTILO_EDIFICIO.fillColor) + '<dl>';
      h += fila('También', lista(p.alias).map(esc).join(', '));
      h += fila('Uso', esc(USOS[p.uso] || p.uso));
      h += fila('Pisos', p.pisos == null ? PENDIENTE : esc(p.pisos));
      h += fila('Ascensor', siNo(p.ascensor));
      h += fila('Superficie', `${fmt(p.area_m2)} m²`);
      h += fila('Historia', esc(p.descripcion));
      h += fila('Oficinas', dentro.length ? '<ul>' + dentro.map((a) => `<li>${esc(a.properties.nombre)}</li>`).join('') + '</ul>' : null);
      h += fila('Código', `${esc(p.codigo)} · sede ${esc(p.sede)} · grupo ${esc(p.grupo_id)}`) + '</dl>';
      if (boton360(p.codigo)) h += `<div class="acciones">${boton360(p.codigo)}</div>`;
    } else if (capa === 'sede') {
      h += cabecera(p.nombre, 'Sede · ' + (p.tipo || '').replace('_', ' '), '#57606a') + '<dl>';
      h += fila('Dirección', esc(p.direccion));
      h += fila('Municipio', esc(p.municipio));
      h += fila('Superficie', `${fmt(p.area_m2)} m²`);
      h += fila('Código', `${esc(p.codigo)} · grupo ${esc(p.grupo_id)}`) + '</dl>';
    } else if (capa === 'area') {
      h += cabecera(p.nombre || t.nombre, `${t.nombre} · ${CATEGORIAS[t.categoria] || ''}`, t.color) + '<dl>';
      h += fila('Superficie', `${fmt(p.area_m2)} m² <small>(${fmt(p.area_m2 / 10000, 2)} ha)</small>`);
      h += fila('Material', esc(p.material));
      h += fila('Capacidad', esc(p.capacidad));
      h += fila('Acceso', esc(p.acceso));
      h += fila('Nota', esc(p.nota));
      h += fila('Código', `${esc(p.codigo)} · grupo ${esc(p.grupo_id)}`) + '</dl>';
      if (boton360(p.codigo)) h += `<div class="acciones">${boton360(p.codigo)}</div>`;
    } else if (capa === 'via') {
      h += cabecera(p.nombre || t.nombre, `${t.nombre} · ${CATEGORIAS[t.categoria] || ''}`, t.color) + '<dl>';
      h += fila('Longitud', `${fmt(p.longitud_m)} m`);
      h += fila('Superficie', esc(p.superficie));
      h += fila('Techado', p.techado == null ? null : siNo(p.techado));
      h += fila('Accesible', p.accesible == null ? null : siNo(p.accesible));
      h += fila('Código', `${esc(p.codigo)} · grupo ${esc(p.grupo_id)}`) + '</dl>';
    }
    // «Compartir»: copia el enlace directo a esta ficha (#ver=capa:codigo); va con las demás acciones.
    if (p.codigo && !p._borrador) {
      const b = '<button data-accion="compartir" title="Copiar el enlace directo a esta ficha">Compartir</button>';
      const i = h.lastIndexOf('<div class="acciones">');
      if (i >= 0) { const j = h.indexOf('</div>', i); h = h.slice(0, j) + b + h.slice(j); } else h += `<div class="acciones">${b}</div>`;
    }
    return `<div class="ficha">${foto360(p.codigo)}${borrador}${h}</div>`;
  }

  /** Ficha HTML de un elemento por capa y código (la usa también el visor 360°). */
  function ficha(capa, codigo) {
    const reg = S.indice.get(capa + ':' + codigo);
    return reg ? fichaHTML(capa, reg.f.properties, reg.f.geometry) : '';
  }

  async function compartirFicha(boton) {
    try {
      await navigator.clipboard.writeText(location.href);
      boton.textContent = 'Enlace copiado';
    } catch (_) {
      boton.textContent = 'No se pudo copiar';
    }
    setTimeout(() => { boton.textContent = 'Compartir'; }, 2000);
  }

  // ------------------------------------------------------------------ ficha en el panel lateral
  // Como en los mapas de campus (p. ej. Cambridge): la ficha ocupa el panel y el mapa queda libre
  // al lado, con el elemento resaltado. En el celular el panel es una hoja que sube desde abajo.

  /** Márgenes para encuadrar sin que el panel ni la leyenda tapen el elemento
   *  (en el celular el panel tapa la parte de abajo; en la computadora la leyenda, la de la derecha). */
  function margenMapa() {
    const p = $('#panel');
    const celular = window.innerWidth < 760;
    const abajo = celular && !p.classList.contains('oculto') ? p.offsetHeight : 0;
    // La leyenda (abajo a la derecha): se deja libre su ancho o, si el mapa es angosto, su alto.
    const ley = $('.ley-control');
    const t = S.mapa.getSize();
    let derecha = 0, leyAbajo = 0;
    if (!celular && ley && ley.offsetWidth) {
      if (ley.offsetWidth < t.x / 2) derecha = ley.offsetWidth;
      else if (ley.offsetHeight < t.y / 2) leyAbajo = ley.offsetHeight;
    }
    return { paddingTopLeft: L.point(40, 40), paddingBottomRight: L.point(40 + derecha, Math.max(abajo, leyAbajo) + 40) };
  }

  function centroDe(reg, latlng) {
    const g = reg.f.geometry;
    if (g.type === 'Point') return L.latLng(g.coordinates[1], g.coordinates[0]);
    if (latlng) return latlng;
    const c = Geo.centro(g);
    return L.latLng(c[1], c[0]);
  }

  /** Encuadra el elemento en la parte visible del mapa. */
  function encuadrar(reg, zoomPunto) {
    const g = reg.f.geometry;
    const c = centroDe(reg);
    const b = g.type === 'Point' ? L.latLngBounds(c, c) : reg.capa.getBounds();
    S.mapa.fitBounds(b, { ...margenMapa(), maxZoom: g.type === 'Point' ? Math.max(S.mapa.getZoom(), zoomPunto || 19) : 20 });  }

  function abrirFicha(reg, latlng, mover = true) {
    const g = reg.f.geometry;
    const panel = $('#panel');
    if (!S.ficha) S.scrollPanel = panel.scrollTop;
    const estabaOculto = panel.classList.contains('oculto');
    $('#ficha-panel-cuerpo').innerHTML = fichaHTML(reg.def.capa, reg.f.properties, g);
    $('#ficha-panel').hidden = false;
    panel.classList.add('con-ficha');
    panel.classList.remove('oculto');
    panel.scrollTop = 0;
    $('#ficha-panel').focus({ preventScroll: true });
    S.ficha = { reg, centro: centroDe(reg, latlng) };
    // Resaltado del elemento elegido.
    S.seleccion.clearLayers();
    S.seleccion.addLayer(g.type === 'Point'
      ? L.circleMarker(S.ficha.centro, { radius: 15, color: '#00a2ff', weight: 4, fill: false, interactive: false })
      : L.geoJSON(g, { style: { color: '#00a2ff', weight: 4, fill: false }, interactive: false }));
    if (estabaOculto) S.mapa.invalidateSize({ pan: false });
    if (mover) S.mapa.panInside(S.ficha.centro, margenMapa());
    // Enlace directo a la ficha (…/#ver=capa:codigo): se puede copiar y compartir.
    if (reg.f.properties.codigo) history.replaceState(null, '', `#ver=${reg.def.capa}:${encodeURIComponent(reg.f.properties.codigo)}`);
  }

  function cerrarFicha() {
    if (!S.ficha) return;
    S.ficha = null;
    S.seleccion.clearLayers();
    $('#ficha-panel').hidden = true;
    $('#panel').classList.remove('con-ficha');
    $('#panel').scrollTop = S.scrollPanel || 0;
    if (location.hash.startsWith('#ver=')) history.replaceState(null, '', location.pathname + location.search);
  }

  /** Abre la ficha pedida en la dirección (#ver=capa:codigo), si existe. */
  function abrirDesdeEnlace() {
    const m = location.hash.match(/^#ver=(\w+):(.+)$/);
    if (m && S.indice.has(m[1] + ':' + decodeURIComponent(m[2]))) irA(m[1], decodeURIComponent(m[2]));
  }

  /** Centra el mapa en un elemento (por capa y código) y abre su ficha. */
  function irA(capa, codigo) {
    const reg = S.indice.get(capa + ':' + codigo);
    if (!reg) return;
    // Si el elemento está en otro piso que el elegido en el selector, se vuelve a «Todos».
    if (S.filtroPiso != null && reg.f.properties.piso != null && reg.f.properties.piso !== S.filtroPiso) elegirPiso(null);
    abrirFicha(reg, null, false);   // primero la ficha: el panel cambia la parte visible del mapa
    encuadrar(reg);
  }

  // ------------------------------------------------------------------ resaltado temporal
  function limpiarTemporal() { S.temporal.clearLayers(); }
  function anillo(lon, lat) {
    return L.circleMarker([lat, lon], { radius: 16, color: '#ffb000', weight: 4, fill: false, interactive: false });
  }
  function resaltar(puntos, extra) {
    limpiarTemporal();
    for (const p of puntos) S.temporal.addLayer(anillo(p[0], p[1]));
    for (const e of extra || []) S.temporal.addLayer(e);
    const b = S.temporal.getBounds();
    if (b.isValid()) S.mapa.fitBounds(b, { padding: [50, 50], maxZoom: 19 });
  }

  // ------------------------------------------------------------------ BUSCAR
  function textoAmbiente(f) {
    const p = f.properties;
    const u = S.unidades.get(p.unidad) || {};
    return norm([p.nombre, p.codigo, ...lista(p.alias), ...lista(p.servicios), p.descripcion, tipoDe('ambiente', p.tipo).nombre,
      u.nombre, u.sigla, ...lista(u.alias), ...lista(u.servicios), u.responsable].join(' '));
  }

  async function buscar() {
    const q = $('#q').value.trim();
    const cont = $('#res-buscar');
    if (!q) { cont.innerHTML = ''; limpiarTemporal(); return; }
    const t = norm(q);
    let motor = 'navegador';
    let codigos = null;
    if (S.datos.fuente === 'base') {
      try {
        const r = await Datos.rpc('buscar', { q });
        codigos = r.map((x) => x.capa + ':' + x.codigo);
        motor = 'PostGIS · buscar()';
      } catch (e) { console.warn(e); }
    }
    const res = [];
    for (const f of S.datos.ambientes.features) {
      if (codigos ? codigos.includes('ambiente:' + f.properties.codigo) : textoAmbiente(f).includes(t)) res.push({ capa: 'ambiente', f });
    }
    for (const f of S.datos.edificios.features) {
      const p = f.properties;
      if (codigos ? codigos.includes('edificio:' + p.codigo) : norm([p.nombre, p.codigo, ...lista(p.alias)].join(' ')).includes(t)) res.push({ capa: 'edificio', f });
    }
    for (const f of S.datos.puntos.features) {
      const p = f.properties;
      if (norm([p.nombre, p.codigo, tipoDe('punto_interes', p.tipo).nombre].join(' ')).includes(t)) res.push({ capa: 'punto_interes', f });
    }
    // Unidades sin ubicación en el mapa (p. ej. UNAMAZ): se responden con texto.
    const conAmbiente = new Set(S.datos.ambientes.features.map((f) => f.properties.unidad));
    const sinUbic = S.datos.unidades.filter((u) => !conAmbiente.has(u.codigo) && u.grupo_id != null &&
      norm([u.nombre, u.sigla, ...lista(u.alias), ...lista(u.servicios), u.descripcion].join(' ')).includes(t));

    let h = `<div class="meta">${res.length + sinUbic.length} resultado(s) · consulta en <span class="motor">${esc(motor)}</span></div>`;
    if (!res.length && !sinUbic.length) h += '<div class="vacio">No se encontró nada con ese texto.</div>';
    for (const r of res) h += itemHTML(r.capa, r.f);
    for (const u of sinUbic) {
      h += `<div class="item sin-ubicacion"><span class="punto" style="background:#8c959f"></span><div class="cuerpo"><div class="nombre">${esc(u.nombre)}${u.sigla ? ` (${esc(u.sigla)})` : ''}</div>
        <div class="detalle">${esc(u.descripcion || '')}</div><div class="detalle pendiente">Sin ubicación en el mapa: la web oficial no la publica. Se confirma en campo.</div></div></div>`;
    }
    cont.innerHTML = h;
    resaltar(res.map((r) => (r.f.geometry.type === 'Point' ? r.f.geometry.coordinates : Geo.centro(r.f.geometry))));
    if (res.length === 1) irA(res[0].capa, res[0].f.properties.codigo);
  }

  function itemHTML(capa, f, extra) {
    const p = f.properties;
    const t = capa === 'edificio' ? { nombre: 'Edificio', color: ESTILO_EDIFICIO.fillColor } : tipoDe(capa, p.tipo);
    const u = S.unidades.get(p.unidad);
    let det = esc(t.nombre);
    if (capa === 'ambiente') {
      det += u ? ` · ${esc(u.nombre)}` : '';
      det += ` · ${p.piso == null ? 'piso por confirmar' : pisoTxt(p.piso)}`;
      if (u && u.responsable) det += `<br>Responsable: ${esc(u.responsable)}`;
      if (p.telefono) det += ` · Tel. ${esc(p.telefono)}`;
    }
    const forma = capa === 'punto_interes' ? ' cuadro' : '';
    return `<div class="item" data-ir="${capa}:${esc(p.codigo)}"><span class="punto${forma}" style="background:${t.color}"></span>
      <div class="cuerpo"><div class="nombre">${esc(p.nombre || t.nombre)}${p._borrador ? ' <span class="borrador-tag">borrador</span>' : ''}</div><div class="detalle">${det}</div></div>${extra || ''}</div>`;
  }

  function organigrama() {
    const us = S.datos.unidades;
    const hijos = (c) => us.filter((u) => u.padre === c);
    const amb = (c) => S.datos.ambientes.features.find((f) => f.properties.unidad === c);
    const nodo = (u) => {
      const a = amb(u.codigo);
      const extra = a ? '' : ' <small class="pendiente">sin ubicación</small>';
      const hs = hijos(u.codigo);
      return `<li><span class="nodo${a ? '' : ' sin-ubic'}" ${a ? `data-ir="ambiente:${esc(a.properties.codigo)}"` : ''}>${esc(u.nombre)} <small>${esc(TIPOS_UNIDAD[u.tipo] || u.tipo)}</small>${extra}</span>${hs.length ? '<ul>' + hs.map(nodo).join('') + '</ul>' : ''}</li>`;
    };
    const raices = us.filter((u) => !u.padre || !S.unidades.has(u.padre));
    $('#organigrama').innerHTML = '<ul>' + raices.map(nodo).join('') + '</ul>';
  }

  // ------------------------------------------------------------------ CONSULTAS
  /** origen: 'plaza' | 'gps' | 'mapa' | [lon, lat] (punto ya conocido) */
  function obtenerPunto(origen) {
    return new Promise((resolve, reject) => {
      if (Array.isArray(origen)) return resolve(origen);
      if (origen === 'plaza') return resolve(PLAZA);
      if (origen === 'gps') {
        if (!navigator.geolocation) return reject(new Error('Este navegador no tiene GPS.'));
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve([pos.coords.longitude, pos.coords.latitude, pos.coords.accuracy]),
          (e) => reject(new Error('No se pudo obtener la ubicación (' + e.message + '). En el celular la página tiene que abrirse con https.')),
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
        return;
      }
      aviso('Toque el mapa para elegir el punto.', 'info');
      if (window.innerWidth < 760) $('#panel').classList.add('oculto');
      S.esperandoClick = (ll) => { aviso(null); $('#panel').classList.remove('oculto'); resolve([ll.lng, ll.lat]); };
    });
  }

  function alClickMapa(e) {
    if (window.Edicion && window.Edicion.clickMapa(e)) return;
    if (S.esperandoClick) {
      const fn = S.esperandoClick;
      S.esperandoClick = null;
      fn(e.latlng);
    }
  }

  function marcadorOrigen(pt) {
    return L.circleMarker([pt[1], pt[0]], { radius: 7, color: '#fff', weight: 3, fillColor: '#0b3d91', fillOpacity: 1 }).bindTooltip('Punto de consulta');
  }

  function metaMotor(enBase) {
    return `<div class="meta">Calculado en <span class="motor">${enBase ? `PostGIS (${S.datos.base})` : 'el navegador (algoritmos de geo.js)'}</span></div>`;
  }

  async function consultaDentro() {
    const codigo = $('#sel-poligono').value;
    const reg = S.indice.get(codigo);
    if (!reg) return;
    const cont = $('#res-dentro');
    let filas, enBase = false;
    if (S.datos.fuente === 'base') {
      try { filas = await Datos.rpc('rect3_dentro_de', { p_codigo: reg.f.properties.codigo }); enBase = true; } catch (e) { console.warn(e); }
    }
    if (!filas) {
      filas = [];
      for (const def of [CAPA_POR_NOMBRE.ambiente, CAPA_POR_NOMBRE.punto_interes]) {
        for (const f of S.datos[def.clave].features) {
          if (Geo.distanciaAGeom(f.geometry.coordinates, reg.f.geometry) <= 1) filas.push({ capa: def.capa, codigo: f.properties.codigo });
        }
      }
    }
    const feats = filas.map((r) => S.indice.get(r.capa + ':' + r.codigo)).filter(Boolean);
    let h = metaMotor(enBase) + `<div class="meta"><strong>${feats.length}</strong> elemento(s) dentro de <strong>${esc(reg.f.properties.nombre)}</strong> (${fmt(reg.f.properties.area_m2)} m²)</div>`;
    h += feats.length ? feats.map((r) => itemHTML(r.def.capa, r.f)).join('') : '<div class="vacio">No hay ambientes ni puntos dentro de este polígono.</div>';
    cont.innerHTML = h;
    const contorno = L.geoJSON(reg.f, { style: { color: '#ffb000', weight: 4, fill: false, dashArray: '6 4' }, interactive: false });
    resaltar(feats.map((r) => r.f.geometry.coordinates), [contorno]);
  }

  async function consultaCerca(origen) {
    const radio = Math.max(5, Math.min(5000, Number($('#radio').value) || 100));
    const cont = $('#res-cerca');
    let pt;
    try { pt = await obtenerPunto(origen); } catch (e) { cont.innerHTML = `<div class="vacio">${esc(e.message)}</div>`; return; }
    let filas, enBase = false;
    if (S.datos.fuente === 'base') {
      try { filas = await Datos.rpc('rect3_cercanos', { p_lon: pt[0], p_lat: pt[1], p_radio_m: Math.round(radio) }); enBase = true; } catch (e) { console.warn(e); }
    }
    if (!filas) {
      filas = [];
      for (const def of [CAPA_POR_NOMBRE.ambiente, CAPA_POR_NOMBRE.punto_interes, CAPA_POR_NOMBRE.edificio]) {
        for (const f of S.datos[def.clave].features) {
          const d = Geo.distanciaAGeom(pt, f.geometry);
          if (d <= radio) filas.push({ capa: def.capa, codigo: f.properties.codigo, distancia_m: Math.round(d * 10) / 10 });
        }
      }
      filas.sort((a, b) => a.distancia_m - b.distancia_m);
    }
    const regs = filas.map((r) => ({ r, reg: S.indice.get(r.capa + ':' + r.codigo) })).filter((x) => x.reg);
    let h = metaMotor(enBase) + `<div class="meta"><strong>${regs.length}</strong> elemento(s) a menos de <strong>${fmt(radio, 0)} m</strong> de ${coordTxt(pt)}</div>`;
    h += regs.length
      ? regs.map(({ r, reg }) => itemHTML(reg.def.capa, reg.f, `<span class="dist">${fmt(r.distancia_m, 0)} m</span>`)).join('')
      : '<div class="vacio">No hay nada en ese radio. Pruebe con uno mayor.</div>';
    cont.innerHTML = h;
    const circulo = L.circle([pt[1], pt[0]], { radius: radio, color: '#0b3d91', weight: 2, fillOpacity: 0.07, interactive: false });
    resaltar(regs.filter((x) => x.reg.f.geometry.type === 'Point').map((x) => x.reg.f.geometry.coordinates), [circulo, marcadorOrigen(pt)]);
  }

  async function consultaCercana(origen) {
    const cont = $('#res-cercana');
    let pt;
    try { pt = await obtenerPunto(origen); } catch (e) { cont.innerHTML = `<div class="vacio">${esc(e.message)}</div>`; return; }
    let mejor = null;
    for (const f of S.datos.ambientes.features) {
      const d = Geo.distancia(pt, f.geometry.coordinates);
      if (!mejor || d < mejor.d) mejor = { f, d };
    }
    if (!mejor) { cont.innerHTML = '<div class="vacio">No hay ambientes cargados.</div>'; return; }
    const c = mejor.f.geometry.coordinates;
    const linea = L.polyline([[pt[1], pt[0]], [c[1], c[0]]], { color: '#0b3d91', weight: 3, dashArray: '6 6', interactive: false });
    const precision = pt[2] ? ` (precisión del GPS: ±${fmt(pt[2], 0)} m)` : '';
    cont.innerHTML = metaMotor(false) + `<div class="meta">Oficina más cercana a ${coordTxt(pt)}${precision}:</div>` +
      itemHTML('ambiente', mejor.f, `<span class="dist">${mejor.d < 1000 ? fmt(mejor.d, 0) + ' m' : fmt(mejor.d / 1000, 2) + ' km'}</span>`) +
      '<div class="meta">Distancia en línea recta. Para el recorrido a pie use «¿Cómo llego?».</div>';
    resaltar([c], [linea, marcadorOrigen(pt)]);
  }

  /** Destino de una ruta: la entrada del edificio del ambiente (si está cargada) o el propio punto. */
  function destinoDe(codigo) {
    const reg = S.indice.get('ambiente:' + codigo);
    if (!reg) return null;
    const p = reg.f.properties;
    const entrada = S.datos.puntos.features.find((x) => x.properties.tipo === 'ENTRADA' && p.edificio && x.properties.edificio === p.edificio);
    return { reg, punto: reg.f.geometry.coordinates, entrada: entrada ? entrada.geometry.coordinates : null };
  }

  async function consultaRuta(codigoDestino) {
    const cont = $('#res-ruta');
    const codigo = codigoDestino || $('#sel-destino').value;
    const dest = destinoDe(codigo);
    if (!dest) return;
    let o;
    try { o = await obtenerPunto($('#sel-origen').value); } catch (e) { cont.innerHTML = `<div class="vacio">${esc(e.message)}</div>`; return; }
    const meta = dest.entrada || dest.punto;
    const red = Geo.construirRed(S.datos.vias.features.filter((v) => tipoDe('via', v.properties.tipo).categoria === 'peatonal'));
    // Destino lejos de la red de senderos cargada (p. ej. UNAMAZ, en Montero): no se arma una ruta a pie.
    const cercaDeRed = Geo.nodoMasCercano(red, meta);
    if (!cercaDeRed || cercaDeRed.distancia > 300) {
      cont.innerHTML = metaMotor(false) + `<div class="meta">Hasta <strong>${esc(dest.reg.f.properties.nombre)}</strong></div>
        <div class="item"><div class="cuerpo"><div class="nombre">${fmt(Geo.distancia(o, dest.punto) / 1000, 1)} km en línea recta</div>
        <div class="detalle">Queda fuera de la red de senderos cargada (Calle Junín y Plaza 24 de Septiembre), así que no se calcula una ruta a pie.</div></div></div>`;
      resaltar([dest.punto]);
      return;
    }
    let camino = null, enBase = false, seguridad = [];
    if (S.datos.fuente === 'base') {
      try {
        const r = await Datos.rpc('ruta', { o_lon: o[0], o_lat: o[1], d_lon: meta[0], d_lat: meta[1] });
        if (r && r.encontrada) {
          const g = r.ruta;
          const coords = g.type === 'LineString' ? g.coordinates : g.coordinates.flat();
          camino = { coords: orientar(coords, o), longitud: Number(r.longitud_m) };
          seguridad = r.seguridad || [];
          enBase = true;
        }
      } catch (e) { console.warn(e); }
    }
    let ini = null, fin = null;
    if (!camino) {
      ini = Geo.nodoMasCercano(red, o);
      fin = Geo.nodoMasCercano(red, meta);
      if (ini && fin) camino = Geo.dijkstra(red, ini.nodo.id, fin.nodo.id);
      if (camino) {
        seguridad = S.datos.puntos.features.filter((p) => tipoDe('punto_interes', p.properties.tipo).categoria === 'seguridad' &&
          Geo.distanciaAGeom(p.geometry.coordinates, { type: 'LineString', coordinates: camino.coords.length > 1 ? camino.coords : [camino.coords[0], camino.coords[0]] }) <= 25)
          .map((p) => ({ codigo: p.properties.codigo, tipo: p.properties.tipo, nombre: p.properties.nombre }));
      }
    }
    if (!camino) {
      cont.innerHTML = '<div class="vacio">No se encontró un camino por la red de senderos cargada.</div>';
      return;
    }
    const capas = [];
    const ll = (c) => [c[1], c[0]];
    capas.push(L.polyline(camino.coords.map(ll), { color: '#ffffff', weight: 9, opacity: 0.9, interactive: false }));
    capas.push(L.polyline(camino.coords.map(ll), { color: '#0b3d91', weight: 5, interactive: false }));
    const inicioRed = camino.coords[0], finRed = camino.coords[camino.coords.length - 1];
    const tramoInicial = Geo.distancia(o, inicioRed);
    const tramoFinal = Geo.distancia(finRed, meta) + (dest.entrada ? Geo.distancia(dest.entrada, dest.punto) : 0);
    const punteada = { color: '#0b3d91', weight: 3, dashArray: '4 6', interactive: false };
    if (tramoInicial > 0.5) capas.push(L.polyline([ll(o), ll(inicioRed)], punteada));
    capas.push(L.polyline([ll(finRed), ll(meta), ll(dest.punto)], punteada));
    capas.push(marcadorOrigen(o));
    const total = camino.longitud + tramoInicial + tramoFinal;
    const minutos = Math.max(1, Math.round(total / 1.2 / 60));
    let h = metaMotor(enBase) + `<div class="meta">Hasta <strong>${esc(dest.reg.f.properties.nombre)}</strong></div>`;
    h += `<div class="item"><div class="cuerpo"><div class="nombre">${fmt(total, 0)} m · unos ${minutos} min a pie</div>
      <div class="detalle">${fmt(camino.longitud, 0)} m por senderos y aceras${tramoInicial > 0.5 ? ` + ${fmt(tramoInicial, 0)} m hasta el primer sendero` : ''} + ${fmt(tramoFinal, 0)} m de la acera ${dest.entrada ? 'a la entrada y a la oficina' : 'a la oficina'}.</div></div></div>`;
    if (tramoInicial > 300) h += `<div class="meta pendiente">Usted está a ${fmt(tramoInicial, 0)} m de la red de senderos cargada: la ruta empieza en el punto más cercano.</div>`;
    h += `<div class="meta">Elementos de seguridad a menos de 25 m del recorrido: ${seguridad.length ? seguridad.map((s) => esc(s.nombre || s.tipo)).join(', ') : 'ninguno cargado todavía'}.</div>`;
    cont.innerHTML = h;
    resaltar([dest.punto], capas);
    $('#tab-consultas details:nth-of-type(4)').open = true;
  }
  function orientar(coords, origen) {
    if (coords.length < 2) return coords;
    return Geo.distancia(origen, coords[0]) <= Geo.distancia(origen, coords[coords.length - 1]) ? coords : coords.slice().reverse();
  }

  function clasificacion() {
    const grupos = new Map();
    for (const [def, clave] of [[CAPA_POR_NOMBRE.ambiente, 'ambientes'], [CAPA_POR_NOMBRE.punto_interes, 'puntos']]) {
      for (const f of S.datos[clave].features) {
        const t = tipoDe(def.capa, f.properties.tipo);
        const k = def.capa + '|' + t.categoria;
        if (!grupos.has(k)) grupos.set(k, { capa: def.capa, categoria: t.categoria, color: t.color, tipos: new Map(), total: 0 });
        const g = grupos.get(k);
        g.total++;
        g.tipos.set(t.nombre, (g.tipos.get(t.nombre) || 0) + 1);
      }
    }
    let h = metaMotor(false);
    for (const g of grupos.values()) {
      const activo = S.filtroCategoria === g.capa + '|' + g.categoria;
      h += `<div class="item${activo ? ' btn activo' : ''}" data-filtro="${g.capa}|${g.categoria}"><span class="punto${g.capa === 'punto_interes' ? ' cuadro' : ''}" style="background:${g.color}"></span>
        <div class="cuerpo"><div class="nombre">${esc(CATEGORIAS[g.categoria] || g.categoria)} <small class="etiqueta-tipo">${esc(NOMBRE_CAPA[g.capa])}</small></div>
        <div class="detalle">${[...g.tipos].map(([n, c]) => `${esc(n)}: ${c}`).join(' · ')}</div></div><span class="dist">${g.total}</span></div>`;
    }
    if (S.filtroCategoria) h += '<button class="btn" data-filtro="">Mostrar todas las categorías</button>';
    $('#res-clasif').innerHTML = h;
  }

  function aplicarFiltroCategoria() {
    for (const def of [CAPA_POR_NOMBRE.ambiente, CAPA_POR_NOMBRE.punto_interes]) {
      for (const f of S.datos[def.clave].features) {
        const reg = S.indice.get(def.capa + ':' + f.properties.codigo);
        if (!reg) continue;
        const piso = f.properties.piso;
        const visible = (!S.filtroCategoria || S.filtroCategoria === def.capa + '|' + tipoDe(def.capa, f.properties.tipo).categoria) &&
          (S.filtroPiso == null || piso == null || piso === S.filtroPiso);
        const grupo = S.grupos[def.clave];
        if (visible && !grupo.hasLayer(reg.capa)) grupo.addLayer(reg.capa);
        if (!visible && grupo.hasLayer(reg.capa)) grupo.removeLayer(reg.capa);
      }
    }
  }

  function superficies() {
    const enBase = S.datos.fuente === 'base';
    const pol = [];
    for (const def of [CAPA_POR_NOMBRE.sede, CAPA_POR_NOMBRE.edificio, CAPA_POR_NOMBRE.area]) {
      for (const f of S.datos[def.clave].features) pol.push({ def, f });
    }
    const lin = S.datos.vias.features.map((f) => ({ def: CAPA_POR_NOMBRE.via, f }));
    let h = metaMotor(enBase && !pol.some((x) => x.f.properties._borrador));
    h += '<table class="tabla"><thead><tr><th>Polígono</th><th>Capa</th><th>Área (m²)</th></tr></thead><tbody>';
    for (const { def, f } of pol) h += `<tr data-ir="${def.capa}:${esc(f.properties.codigo)}"><td>${esc(f.properties.nombre || f.properties.codigo)}</td><td>${NOMBRE_CAPA[def.capa]}</td><td class="n">${fmt(f.properties.area_m2)}</td></tr>`;
    h += '</tbody></table><br><table class="tabla"><thead><tr><th>Línea</th><th>Tipo</th><th>Longitud (m)</th></tr></thead><tbody>';
    let total = 0;
    for (const { def, f } of lin) {
      total += Number(f.properties.longitud_m) || 0;
      h += `<tr data-ir="${def.capa}:${esc(f.properties.codigo)}"><td>${esc(f.properties.nombre || f.properties.codigo)}</td><td>${esc(tipoDe('via', f.properties.tipo).nombre)}</td><td class="n">${fmt(f.properties.longitud_m)}</td></tr>`;
    }
    h += `</tbody><tfoot><tr><th colspan="2">Total</th><th class="n">${fmt(total)}</th></tr></tfoot></table>`;
    $('#res-sup').innerHTML = h;
  }

  function llenarSelects() {
    const opts = [];
    for (const def of [CAPA_POR_NOMBRE.edificio, CAPA_POR_NOMBRE.sede, CAPA_POR_NOMBRE.area]) {
      for (const f of S.datos[def.clave].features) opts.push(`<option value="${def.capa}:${esc(f.properties.codigo)}">${esc(NOMBRE_CAPA[def.capa])}: ${esc(f.properties.nombre || f.properties.codigo)}</option>`);
    }
    $('#sel-poligono').innerHTML = opts.join('');
    const actual = $('#sel-destino').value;
    $('#sel-destino').innerHTML = S.datos.ambientes.features.map((f) => `<option value="${esc(f.properties.codigo)}">${esc(f.properties.nombre)}</option>`).join('');
    if (actual) $('#sel-destino').value = actual;
  }

  // ------------------------------------------------------------------ CAPAS y LEYENDA
  function panelCapas() {
    $('#lista-capas').innerHTML = CAPAS.slice().reverse().map((c) => {
      const n = S.datos[c.clave].features.length;
      return `<label><input type="checkbox" data-capa="${c.clave}" ${S.mapa.hasLayer(S.grupos[c.clave]) ? 'checked' : ''}> ${esc(c.nombre)} <small class="etiqueta-tipo">${n}</small></label>`;
    }).join('') + (window.PLANO_PB
      ? `<label title="Calco del plano arquitectónico; se ve con Todos o PB"><input type="checkbox" data-capa="plano" ${S.verPlano ? 'checked' : ''}> Plano de la planta baja (casona) <small class="etiqueta-tipo">PB</small></label>`
      : '');
    const activo = Object.keys(S.fondos).find((k) => S.mapa.hasLayer(S.fondos[k]));
    $('#lista-fondos').innerHTML = Object.keys(S.fondos).map((k) => `<label><input type="radio" name="fondo" value="${esc(k)}" ${k === activo ? 'checked' : ''}> ${esc(k)}</label>`).join('');
  }

  /** Leyenda: solo los tipos que aparecen en los datos (más edificio y sede). */
  function leyendaHTML() {
    const usados = new Set();
    for (const c of CAPAS) for (const f of S.datos[c.clave].features) usados.add(c.capa + '|' + f.properties.tipo);
    const bloques = [
      ['Oficinas y ambientes', 'ambiente'], ['Entradas, seguridad y servicios', 'punto_interes'],
      ['Plazas, jardines y canchas', 'area'], ['Senderos y vías', 'via'],
    ];
    let h = '';
    for (const [titulo, capa] of bloques) {
      const tipos = S.datos.leyenda.filter((l) => l.capa === capa && usados.has(capa + '|' + l.codigo));
      if (!tipos.length) continue;
      h += `<h4>${titulo}</h4>`;
      for (const t of tipos) {
        let sim;
        if (capa === 'ambiente') sim = `<span class="sim"><span class="sim-punto" style="background:${t.color}"></span></span>`;
        else if (capa === 'punto_interes') sim = `<span class="sim"><span class="sim-cuadro sim" style="background:${t.color}">${esc(ABREV[t.codigo] || '')}</span></span>`;
        else if (capa === 'area') sim = `<span class="sim sim-area" style="border-color:${t.color};background:${t.color}59"></span>`;
        else sim = `<span class="sim sim-linea${t.categoria === 'peatonal' ? ' punteada' : ''}" style="border-color:${t.color}${t.categoria === 'vehicular' ? ';border-top-width:6px;opacity:.55' : ''}"></span>`;
        h += `<div class="ley">${sim}<span>${esc(t.nombre)} <small style="color:#8c959f">· ${esc(CATEGORIAS[t.categoria] || '')}</small></span></div>`;
      }
    }
    h += '<h4>Infraestructura</h4>';
    h += `<div class="ley"><span class="sim sim-area" style="border-color:${ESTILO_EDIFICIO.color};background:${ESTILO_EDIFICIO.fillColor}"></span><span>Edificio</span></div>`;
    h += `<div class="ley"><span class="sim sim-linea punteada" style="border-color:${ESTILO_SEDE.color}"></span><span>Límite de la sede</span></div>`;
    if (window.PLANO_PB) {
      const sw = (color, borde) => `<span class="sim sim-area" style="background:${color};border-color:${borde || color}"></span>`;
      h += '<h4>Plano de la planta baja</h4>';
      h += `<div class="ley">${sw(COLOR_PLANO.muro)}<span>Muro</span></div>`;
      h += `<div class="ley">${sw(COLOR_PLANO.galeria, '#cfc6b4')}<span>Galería y zaguán</span></div>`;
      h += `<div class="ley">${sw(COLOR_PLANO.patio, '#a3bd93')}<span>Patio (a cielo abierto)</span></div>`;
      h += `<div class="ley">${sw(COLOR_PLANO.sala, '#cfc6b4')}<span>Sala <small style="color:#8c959f">· teñida con el color de su categoría</small></span></div>`;
    }
    return h;
  }

  // ------------------------------------------------------------------ TABLA de infraestructura
  function filasTabla() {
    const filas = [];
    for (const def of CAPAS.slice().sort((a, b) => ['sede', 'edificio', 'ambiente', 'punto_interes', 'area', 'via'].indexOf(a.capa) - ['sede', 'edificio', 'ambiente', 'punto_interes', 'area', 'via'].indexOf(b.capa))) {
      for (const f of S.datos[def.clave].features) {
        const p = f.properties;
        const t = def.capa === 'edificio' ? { nombre: USOS[p.uso] || p.uso || '', categoria: '' } : def.capa === 'sede' ? { nombre: (p.tipo || '').replace('_', ' '), categoria: '' } : tipoDe(def.capa, p.tipo);
        const c = f.geometry.type === 'Point' ? f.geometry.coordinates : null;
        filas.push({
          capa: def.capa, codigo: p.codigo, CAPA: NOMBRE_CAPA[def.capa], CODIGO: p.codigo, NOMBRE: p.nombre || '', TIPO: t.nombre,
          CATEGORIA: CATEGORIAS[t.categoria] || '', UNIDAD: (S.unidades.get(p.unidad) || {}).nombre || '', PISO: p.piso == null ? '' : p.piso,
          AREA_M2: p.area_m2 ?? '', LONGITUD_M: p.longitud_m ?? '', LAT: c ? c[1].toFixed(6) : '', LON: c ? c[0].toFixed(6) : '',
          VERIFICADO: p.verificado_en || (p._borrador ? 'borrador' : 'pendiente'), GRUPO: p.grupo_id ?? '',
        });
      }
    }
    return filas;
  }

  function tabla() {
    const filas = filasTabla();
    let h = '<thead><tr><th>Capa</th><th>Código</th><th>Nombre</th><th>Tipo</th><th>Piso</th><th>Área m²</th><th>Long. m</th><th>Verificado</th></tr></thead><tbody>';
    for (const r of filas) {
      h += `<tr data-ir="${r.capa}:${esc(r.codigo)}"><td>${esc(r.CAPA)}</td><td>${esc(r.CODIGO)}</td><td>${esc(r.NOMBRE)}</td><td>${esc(r.TIPO)}</td><td class="n">${esc(r.PISO)}</td><td class="n">${r.AREA_M2 === '' ? '' : fmt(r.AREA_M2)}</td><td class="n">${r.LONGITUD_M === '' ? '' : fmt(r.LONGITUD_M)}</td><td>${esc(r.VERIFICADO)}</td></tr>`;
    }
    $('#tabla').innerHTML = h + '</tbody>';
    let u = '<thead><tr><th>Código</th><th>Unidad</th><th>Tipo</th><th>Depende de</th><th>Responsable</th><th>Correo</th></tr></thead><tbody>';
    for (const x of S.datos.unidades) {
      u += `<tr><td>${esc(x.codigo)}</td><td>${esc(x.nombre)}</td><td>${esc(TIPOS_UNIDAD[x.tipo] || x.tipo)}</td><td>${esc(x.padre || '')}</td><td>${esc(x.responsable || '')}</td><td>${esc(x.correo || '')}</td></tr>`;
    }
    $('#tabla-unidades').innerHTML = u + '</tbody>';
  }

  function descargar(nombre, contenido, tipo) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([contenido], { type: tipo }));
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function descargarCSV() {
    const filas = filasTabla();
    const cols = ['CAPA', 'CODIGO', 'NOMBRE', 'TIPO', 'CATEGORIA', 'UNIDAD', 'PISO', 'AREA_M2', 'LONGITUD_M', 'LAT', 'LON', 'VERIFICADO', 'GRUPO'];
    const csv = [cols.join(',')].concat(filas.map((r) => cols.map((c) => `"${String(r[c]).replace(/"/g, '""')}"`).join(','))).join('\r\n');
    descargar('tabla-infraestructura-rect3.csv', '﻿' + csv, 'text/csv;charset=utf-8');
  }

  /** Todas las capas, con los nombres de campo del modelo (las lee scripts/generar.py --importar). */
  function capasParaExportar() {
    const limpiar = (f) => {
      const p = { ...f.properties };
      for (const k of Object.keys(p)) if (k.startsWith('_') || k === 'area_m2' || k === 'longitud_m' || k === 'llegada_sin_escaleras') delete p[k];
      return { type: 'Feature', properties: p, geometry: f.geometry };
    };
    const out = { generado: new Date().toISOString(), crs: 'EPSG:4326', grupo: S.datos.grupo };
    for (const def of CAPAS) out[def.capa] = { type: 'FeatureCollection', features: S.datos[def.clave].features.map(limpiar) };
    return out;
  }

  // ------------------------------------------------------------------ PLANO (producto final)
  let planoMapa = null;
  function abrirPlano() {
    $('#plano').hidden = false;
    $('#plano-fecha').textContent = new Date().toLocaleDateString('es-BO', { year: 'numeric', month: 'long', day: 'numeric' });
    try { $('#plano-integrantes').textContent = localStorage.getItem('rect3_integrantes') || ''; } catch (e) { /* sin almacenamiento */ }
    $('#plano-leyenda').innerHTML = leyendaHTML() + '<h4>Numeración</h4><div class="ley"><span class="sim"><span class="num" style="background:#59636e;width:16px;height:16px;font-size:9px;line-height:13px">1</span></span><span>N.° de la tabla de infraestructura</span></div>';
    if (!planoMapa) {
      planoMapa = L.map('plano-mapa', { zoomControl: false, attributionControl: true, maxZoom: 21, zoomSnap: 0.25 });
      const fondo = Object.keys(S.fondos).find((k) => S.mapa.hasLayer(S.fondos[k])) || 'Calles (OpenStreetMap)';
      const base = S.fondos[fondo];
      if (base.getTileUrl || base._url) L.tileLayer(base._url, base.options).addTo(planoMapa);
      L.control.scale({ metric: true, imperial: false, maxWidth: 200 }).addTo(planoMapa);
      controlNorte().addTo(planoMapa);
    }
    planoMapa.eachLayer((l) => { if (!(l instanceof L.TileLayer)) planoMapa.removeLayer(l); });
    // Plano de la planta baja de la casona: sobre los polígonos y debajo de los números.
    if (window.PLANO_PB) {
      if (!planoMapa.getPane('plano')) planoMapa.createPane('plano').style.zIndex = 450;
      capaPlano(false).addTo(planoMapa);
    }
    const filas = [];
    let n = 0;
    const todo = L.featureGroup().addTo(planoMapa);
    for (const def of CAPAS) {
      for (const f of S.datos[def.clave].features) {
        const numerado = def.tipoGeom === 'punto';
        const num = numerado ? ++n : null;
        const capa = capaLeaflet(def, f, num);
        todo.addLayer(capa);
        if (def.capa === 'edificio') {
          // Nombre del edificio bajo su borde sur, para no tapar los números de adentro.
          const eb = capa.getBounds();
          L.tooltip({ permanent: true, direction: 'bottom', className: 'etiqueta', interactive: false })
            .setLatLng([eb.getSouth(), eb.getCenter().lng]).setContent(esc(f.properties.nombre)).addTo(planoMapa);
        }
        filas.push({ num, def, f });
      }
    }
    setTimeout(() => {
      planoMapa.invalidateSize();
      // Encuadre en la casona (con 16 elementos numerados, a la escala de la plaza se encimaban).
      const b = encuadreLocal([S.grupos.edificios, S.grupos.ambientes, S.grupos.puntos]);
      planoMapa.fitBounds(b, { padding: [40, 40], maxZoom: 21 });
      reticula(planoMapa);
    }, 60);
    // tabla del plano
    const orden = ['ambiente', 'punto_interes', 'edificio', 'sede', 'area', 'via'];
    filas.sort((a, b) => (a.num ?? 999) - (b.num ?? 999) || orden.indexOf(a.def.capa) - orden.indexOf(b.def.capa));
    let h = '<thead><tr><th>N.°</th><th>Capa</th><th>Código</th><th>Nombre</th><th>Tipo / categoría</th><th>Unidad · responsable</th><th>Piso</th><th>Área m² / long. m</th><th>Lat, lon (WGS84)</th></tr></thead><tbody>';
    for (const { num, def, f } of filas) {
      const p = f.properties;
      const t = def.capa === 'edificio' ? { nombre: 'Edificio · ' + (USOS[p.uso] || '') } : def.capa === 'sede' ? { nombre: 'Sede' } : tipoDe(def.capa, p.tipo);
      const u = S.unidades.get(p.unidad);
      const c = f.geometry.type === 'Point' ? coordTxt(f.geometry.coordinates) : '';
      const medida = p.area_m2 != null ? fmt(p.area_m2) + ' m²' : p.longitud_m != null ? fmt(p.longitud_m) + ' m' : '';
      h += `<tr><td class="n">${num ?? ''}</td><td>${esc(NOMBRE_CAPA[def.capa])}</td><td>${esc(p.codigo)}</td><td>${esc(p.nombre || '')}</td><td>${esc(t.nombre)}${t.categoria ? ' · ' + esc(CATEGORIAS[t.categoria]) : ''}</td><td>${u ? esc(u.nombre) + (u.responsable ? ' · ' + esc(u.responsable) : '') : ''}</td><td class="n">${p.piso == null ? '' : esc(p.piso)}</td><td class="n">${medida}</td><td>${c}</td></tr>`;
    }
    $('#plano-tabla').innerHTML = h + '</tbody>';
    const sinUbic = S.datos.unidades.filter((u) => u.grupo_id != null && !S.datos.ambientes.features.some((f) => f.properties.unidad === u.codigo));
    const pend = filas.filter((x) => !x.f.properties.verificado_en).length;
    const lejanos = filas.filter((x) => esLejano(Geo.centro(x.f.geometry)));
    $('#plano-nota').textContent = (sinUbic.length ? `Unidades sin ubicación publicada (no se dibujan): ${sinUbic.map((u) => u.nombre).join(', ')}. ` : '') +
      (lejanos.length ? `Fuera del plano por estar lejos del museo (figuran en la tabla con sus coordenadas): ${lejanos.map((x) => (x.num ? x.num + ' · ' : '') + (x.f.properties.nombre || x.f.properties.codigo)).join('; ')}. ` : '') +
      `${pend} de ${filas.length} elementos están pendientes de verificación en campo. Superficies y longitudes calculadas sobre WGS 84 (metros reales).`;
  }

  function reticula(mapa) {
    const b = mapa.getBounds();
    // Paso de la retícula según el encuadre: al menos 3 líneas (0,0001° ≈ 11 m … 0,001° ≈ 110 m).
    const lado = Math.min(b.getEast() - b.getWest(), b.getNorth() - b.getSouth());
    const paso = [0.001, 0.0005, 0.0002, 0.0001].find((p) => lado / p >= 3) || 0.0001;
    const g = L.layerGroup().addTo(mapa);
    const estilo = { color: '#1f2328', weight: 0.6, opacity: 0.45, dashArray: '2 4', interactive: false };
    for (let x = Math.ceil(b.getWest() / paso) * paso; x < b.getEast(); x += paso) {
      g.addLayer(L.polyline([[b.getSouth(), x], [b.getNorth(), x]], estilo));
      g.addLayer(L.marker([b.getSouth(), x], { icon: L.divIcon({ className: '', html: `<span class="reticula-etq">${x.toFixed(4)}°</span>`, iconAnchor: [24, 14] }), interactive: false }));
    }
    for (let y = Math.ceil(b.getSouth() / paso) * paso; y < b.getNorth(); y += paso) {
      g.addLayer(L.polyline([[y, b.getWest()], [y, b.getEast()]], estilo));
      g.addLayer(L.marker([y, b.getWest()], { icon: L.divIcon({ className: '', html: `<span class="reticula-etq">${y.toFixed(4)}°</span>`, iconAnchor: [0, 7] }), interactive: false }));
    }
  }

  // ------------------------------------------------------------------ interfaz general
  function aviso(texto, tipo) {
    const a = $('#aviso');
    a.hidden = !texto;
    a.textContent = texto || '';
    a.style.background = tipo === 'info' ? '#ddf4ff' : '';
    a.style.borderColor = tipo === 'info' ? '#54aeff' : '';
  }

  function cambiarPestana(nombre) {
    $$('.pestanas button').forEach((b) => b.classList.toggle('activa', b.dataset.tab === nombre));
    $$('.tab').forEach((t) => { t.hidden = t.id !== 'tab-' + nombre; });
    cerrarFicha();
    if (window.Edicion) window.Edicion.pestana(nombre === 'editar');
    if (nombre === 'consultas') { clasificacion(); superficies(); }
    if (nombre === 'tabla') tabla();
  }

  function enlazar() {
    $$('.pestanas button').forEach((b) => b.addEventListener('click', () => cambiarPestana(b.dataset.tab)));
    // En el celular el panel es una hoja sobre el mapa: los controles de abajo (leyenda, escala,
    // créditos) suben para quedar encima de ella (--hoja = alto visible de la hoja).
    if (window.ResizeObserver) {
      new ResizeObserver(() => {
        const h = window.innerWidth < 760 ? $('#panel').offsetHeight : 0;
        document.documentElement.style.setProperty('--hoja', h + 'px');
      }).observe($('#panel'));
    }
    $('#btn-panel').addEventListener('click', () => { $('#panel').classList.toggle('oculto'); setTimeout(() => S.mapa.invalidateSize(), 50); });
    $('#btn-q').addEventListener('click', buscar);
    let temporizador;
    $('#q').addEventListener('input', () => { clearTimeout(temporizador); temporizador = setTimeout(buscar, 350); });
    $('#q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(temporizador); buscar(); } });
    $('#btn-dentro').addEventListener('click', consultaDentro);
    $$('[data-consulta="cerca"]').forEach((b) => b.addEventListener('click', () => consultaCerca(b.dataset.origen)));
    $$('[data-consulta="cercana"]').forEach((b) => b.addEventListener('click', () => consultaCercana(b.dataset.origen)));
    $('#btn-ruta').addEventListener('click', () => consultaRuta());
    $('#btn-csv').addEventListener('click', descargarCSV);
    $('#btn-geojson').addEventListener('click', () => descargar('rect3_capas.json', JSON.stringify(capasParaExportar(), null, 1), 'application/json'));
    $('#btn-plano').addEventListener('click', abrirPlano);
    $('#btn-cerrar-plano').addEventListener('click', () => { $('#plano').hidden = true; });
    $('#btn-imprimir').addEventListener('click', () => window.print());
    $('#plano-integrantes').addEventListener('input', (e) => { try { localStorage.setItem('rect3_integrantes', e.target.textContent); } catch (x) { /* nada */ } });
    $('#chk-etiquetas').addEventListener('change', (e) => { S.etiquetas = e.target.checked; dibujar(); });

    // clics en listas: ir al elemento / filtrar categoría
    document.addEventListener('click', (e) => {
      const ir = e.target.closest('[data-ir]');
      if (ir && !e.target.closest('.leaflet-container')) {
        const [capa, codigo] = ir.dataset.ir.split(':');
        irA(capa, codigo);
        return;
      }
      const filtro = e.target.closest('[data-filtro]');
      if (filtro) {
        S.filtroCategoria = filtro.dataset.filtro && S.filtroCategoria !== filtro.dataset.filtro ? filtro.dataset.filtro : null;
        aplicarFiltroCategoria();
        clasificacion();
      }
    });
    // ficha del elemento seleccionado: cerrar, acercar y botones de acción
    $('#btn-cerrar-ficha').addEventListener('click', cerrarFicha);
    $('#btn-acercar').addEventListener('click', () => { if (S.ficha) encuadrar(S.ficha.reg, 20); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && S.ficha && $('#recorrido').hidden && $('#plano').hidden) cerrarFicha();
    });
    $('#ficha-panel').addEventListener('click', (e) => {
      const b = e.target.closest('.ficha [data-accion]');
      if (!b) return;
      if (b.dataset.accion === 'ruta') {
        cambiarPestana('consultas');
        $('#sel-destino').value = b.dataset.codigo;
        $$('#tab-consultas details.consulta').forEach((d, i) => { d.open = i === 3; });
        $('#panel').classList.remove('oculto');
        consultaRuta(b.dataset.codigo);
      } else if (b.dataset.accion === 'cerca') {
        cambiarPestana('consultas');
        $$('#tab-consultas details.consulta').forEach((d, i) => { d.open = i === 1; });
        $('#panel').classList.remove('oculto');
        S.esperandoClick = null;
        consultaCerca([Number(b.dataset.lon), Number(b.dataset.lat)]);
      } else if (b.dataset.accion === 'compartir') {
        compartirFicha(b);
      }
    });
    $('#lista-capas').addEventListener('change', (e) => {
      if (e.target.dataset.capa === 'plano') { S.verPlano = e.target.checked; actualizarPlano(); return; }
      const g = S.grupos[e.target.dataset.capa];
      if (e.target.checked) g.addTo(S.mapa); else S.mapa.removeLayer(g);
    });
    $('#lista-fondos').addEventListener('change', (e) => {
      for (const k of Object.keys(S.fondos)) S.mapa.removeLayer(S.fondos[k]);
      S.fondos[e.target.value].addTo(S.mapa);
    });
  }

  /** Vuelve a dibujar todo (después de editar o recargar). */
  function refrescar() {
    prepararDatos(S.datosOriginales ? JSON.parse(JSON.stringify(S.datosOriginales)) : S.datos);
    dibujar();
    organigrama();
    llenarSelects();
    panelCapas();
    const ley = leyendaHTML();
    $('#leyenda-panel').innerHTML = ley;
    const lc = $('.ley-control .leyenda');
    if (lc) lc.innerHTML = ley;
    if (!$('#tab-consultas').hidden) { clasificacion(); superficies(); }
    if (!$('#tab-tabla').hidden) tabla();
    calidad();
  }

  /** Metadatos: cuántos elementos están verificados en campo (verificado_en con fecha). */
  function calidad() {
    const el = $('#meta-calidad');
    if (!el) return;
    let total = 0, ver = 0;
    for (const def of CAPAS) {
      for (const f of S.datos[def.clave].features) {
        if (!('verificado_en' in f.properties)) continue;
        total++;
        if (f.properties.verificado_en) ver++;
      }
    }
    el.textContent = total ? `${ver} de ${total} elementos verificados en campo (${Math.round((100 * ver) / total)} %); el resto lo indica su ficha como «pendiente de verificar».` : '—';
  }

  async function iniciar() {
    crearMapa();
    enlazar();
    const { datos, aviso: msg } = await Datos.cargar();
    S.datosOriginales = JSON.parse(JSON.stringify(datos));
    const chip = $('#fuente');
    chip.textContent = datos.fuente === 'base' ? `Base: ${datos.base} (PostGIS)` : 'Datos locales';
    chip.className = 'chip ' + datos.fuente;
    chip.title = datos.fuente === 'base' ? 'Datos leídos en vivo de la base de datos' : `Datos del archivo web/data/rect3.js (generado ${datos.generado || ''})`;
    if (msg) aviso(msg);
    controlLeyenda().addTo(S.mapa);
    refrescar();
    const b = encuadreLocal([S.grupos.edificios, S.grupos.ambientes, S.grupos.puntos, S.grupos.areas]);
    // Sin animación: si no, Leaflet descarta el encuadre del enlace directo (#ver=…) que llega enseguida.
    if (b.isValid()) S.mapa.fitBounds(b, { padding: [20, 20], maxZoom: 19, animate: false }); else S.mapa.setView([-17.7831, -63.1828], 18, { animate: false });
    if (window.innerWidth < 760) $('#panel').classList.add('oculto');
    abrirDesdeEnlace();
  }

  window.App = { S, CAPAS, CAPA_POR_NOMBRE, tipoDe, refrescar, irA, ficha, aviso, descargar, capasParaExportar, esc, fmt, limpiarTemporal, NOMBRE_CAPA, ABREV };
  document.addEventListener('DOMContentLoaded', () => {
    iniciar().catch((e) => { console.error(e); aviso('Error al iniciar la app: ' + e.message); });
  });
})();
