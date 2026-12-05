/* Recorrido virtual 360° del Museo de Historia, dentro de la app.
 *
 * Las fotos 360° (101 escenas) vienen del recorrido que la UAGRM publica en la página del museo
 * (producido por visitasvirtualesbolivia.com) y se guardaron en web/r360/ con su índice
 * r360/escenas.js (zonas, conexiones y carteles). Se muestran con el visor propio js/visor360.js.
 *
 * Además del visor: tira de salas con miniaturas, sala anterior/siguiente, ficha de la sala con
 * los datos del SIG («Ver en el mapa»), enlace directo a la escena y ángulo (#360=N,yaw,pitch),
 * y el enlace a la misma escena en el recorrido original.
 */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const PISOS = ['Planta baja', 'Planta alta'];
  const EDIFICIO = 'MUSEO-MH';
  let visor = null;
  let zonaActual = 0;

  const datos = () => window.R360;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /** Zona del recorrido que corresponde a un elemento del mapa (por código): { media, nombre } o null.
   *  «media» es el número de escena con la que se abre (desde 0). */
  function vistaDe(codigo) {
    if (!datos()) return null;
    const z = datos().zonas.find((x) => (x.codigos || []).includes(codigo));
    return z ? { media: z.inicio, nombre: z.nombre } : null;
  }

  // Dirección de la misma escena en el recorrido original (?v= obliga a recargar en esa vista).
  const original = (n) => `${datos().fuente}?v=${n + 1}#media=${n + 1}`;

  // ---- enlace directo: …/#360=N  o  …/#360=N,yaw,pitch (escena y hacia dónde se mira)
  const HASH = /^#360=(\d+)(?:,(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?))?$/;
  function fijarHash(n, yaw, pitch) {
    let nuevo = location.pathname + location.search;
    if (n != null) {
      const y = yaw == null ? null : ((Math.round(yaw) % 360) + 540) % 360 - 180;
      nuevo = y == null ? `#360=${n}` : `#360=${n},${y},${Math.round(pitch)}`;
    }
    history.replaceState(null, '', nuevo);
  }

  // ---- ficha de la sala con los datos del SIG
  /** [capa, código] del primer elemento del mapa enlazado a la zona (o el edificio del museo). */
  function elementoDe(z) {
    const S = window.App && window.App.S;
    if (!S || !S.indice) return null;
    for (const cod of [...(z.codigos || []), EDIFICIO]) {
      for (const k of S.indice.keys()) {
        const i = k.indexOf(':');
        if (k.slice(i + 1) === cod) return [k.slice(0, i), cod];
      }
    }
    return null;
  }

  function llenarFicha() {
    const aside = $('#ficha-360');
    if (aside.hidden) return;
    const z = datos().zonas[zonaActual];
    const el = elementoDe(z);
    const propio = el && (z.codigos || []).includes(el[1]);
    let h = `<p class="recorrido-ficha-zona">${esc(z.nombre)} · ${PISOS[z.piso]}</p>`;
    if (!propio) {
      h += '<p class="recorrido-ficha-nota">Sala de exposición del museo: no es una oficina, por eso no tiene ficha propia en la base. Se muestra la del edificio.</p>';
    }
    h += el ? window.App.ficha(el[0], el[1]) : '<p>Los datos del mapa todavía se están cargando.</p>';
    const cuerpo = $('#ficha-360-cuerpo');
    cuerpo.innerHTML = h;
    cuerpo.querySelectorAll('.acciones, .ficha-foto').forEach((x) => x.remove());
    const ir = $('#btn-mapa-360');
    ir.disabled = !el;
    ir.dataset.ir = el ? el.join(':') : '';
  }

  function verFicha(si) {
    $('#ficha-360').hidden = !si;
    $('#btn-ficha-360').setAttribute('aria-pressed', String(si));
    llenarFicha();
  }

  // ---- eventos del visor
  function alCambiar(e) {
    const d = datos();
    const n = d.escenas.indexOf(e);
    const z = d.zonas[e.z];
    const cambioZona = e.z !== zonaActual;
    zonaActual = e.z;
    $('#sel-360').value = String(e.z);
    for (const b of document.querySelectorAll('#salas-360 [data-z]')) {
      const activa = Number(b.dataset.z) === e.z;
      b.classList.toggle('activa', activa);
      if (activa) { b.setAttribute('aria-current', 'true'); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else b.removeAttribute('aria-current');
    }
    $('#lnk-360').href = original(n);
    $('#info-360').textContent = `${z.nombre} · ${PISOS[z.piso]} · escena ${n + 1} de ${d.escenas.length}`;
    $('#btn-ant-360').disabled = e.z === 0;
    $('#btn-sig-360').disabled = e.z === d.zonas.length - 1;
    fijarHash(n);
    if (cambioZona) llenarFicha();
  }

  function alMirar(v) {
    if (!$('#recorrido').hidden) fijarHash(v.n, v.yaw, v.pitch);
  }

  async function compartir() {
    const url = location.href;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: document.title, url });
      else {
        await navigator.clipboard.writeText(url);
        const b = $('#btn-compartir-360');
        b.textContent = 'Enlace copiado';
        setTimeout(() => { b.textContent = 'Compartir'; }, 2000);
      }
    } catch (_) { /* el usuario canceló */ }
  }

  /** Abre el visor en la escena n (desde 0); vista = { yaw, pitch } opcional. */
  function abrir(n, vista) {
    const d = datos();
    if (!d || !window.Visor360) return;
    const caja = $('#recorrido');
    caja.hidden = false;
    if (!visor) visor = window.Visor360.crear($('#visor-360'), { alCambiar, alMirar, pantalla: caja });
    const num = Number.isInteger(Number(n)) && d.escenas[Number(n)] ? Number(n) : 0;
    const cam = d.escenas[num].cam;
    visor.mostrar(num, vista || (cam ? { yaw: cam[0], pitch: cam[1] } : { yaw: 0, pitch: 0 }));
    visor.aplicar();
    $('#visor-360').focus();
  }

  function irZona(paso) {
    const d = datos();
    const z = Math.max(0, Math.min(d.zonas.length - 1, zonaActual + paso));
    if (z !== zonaActual) abrir(d.zonas[z].inicio);
  }

  function cerrar() {
    if (document.fullscreenElement) document.exitFullscreen();
    $('#recorrido').hidden = true;
    fijarHash(null);
  }

  function iniciar() {
    const sel = $('#sel-360');
    if (!sel || !datos()) { const b = $('#btn-360'); if (b) b.hidden = true; return; }
    const d = datos();
    sel.innerHTML = PISOS.map((p, piso) => `<optgroup label="${p}">` +
      d.zonas.map((z, i) => (z.piso === piso ? `<option value="${i}">${esc(z.nombre)}</option>` : '')).join('') +
      '</optgroup>').join('');
    sel.addEventListener('change', () => abrir(d.zonas[Number(sel.value)].inicio));
    $('#btn-ant-360').addEventListener('click', () => irZona(-1));
    $('#btn-sig-360').addEventListener('click', () => irZona(1));

    // Tira de salas con miniatura (la foto 360° reducida de la primera escena de cada zona).
    const tira = $('#salas-360');
    tira.innerHTML = d.zonas.map((z, i) => `<button type="button" data-z="${i}" title="${esc(z.nombre)}">` +
      `<img src="${d.base}${String(z.inicio).padStart(3, '0')}/mini.avif" alt="" loading="lazy">` +
      `<span>${esc(z.nombre)}</span><small>${PISOS[z.piso]}</small></button>`).join('');
    tira.addEventListener('click', (e) => {
      const b = e.target.closest('[data-z]');
      if (b) abrir(d.zonas[Number(b.dataset.z)].inicio);
    });
    $('#btn-salas-360').addEventListener('click', () => {
      const ver = tira.hidden;
      tira.hidden = !ver;
      $('#btn-salas-360').setAttribute('aria-pressed', String(ver));
    });
    if (window.innerWidth < 600 || window.innerHeight < 560) { tira.hidden = true; $('#btn-salas-360').setAttribute('aria-pressed', 'false'); }

    // Ficha de la sala (datos del SIG) y «Ver en el mapa».
    $('#btn-ficha-360').addEventListener('click', () => verFicha($('#ficha-360').hidden));
    $('#btn-cerrar-ficha-360').addEventListener('click', () => verFicha(false));
    $('#btn-mapa-360').addEventListener('click', (e) => {
      const [capa, codigo] = (e.currentTarget.dataset.ir || '').split(':');
      if (!capa) return;
      cerrar();
      window.App.irA(capa, codigo);
    });

    $('#btn-360').addEventListener('click', () => abrir(0));
    $('#btn-cerrar-360').addEventListener('click', cerrar);
    $('#btn-compartir-360').addEventListener('click', compartir);
    document.addEventListener('keydown', (e) => {
      if ($('#recorrido').hidden) return;
      if (e.key === 'Escape') cerrar();
      if (e.key === 'PageUp') { e.preventDefault(); irZona(-1); }
      if (e.key === 'PageDown') { e.preventDefault(); irZona(1); }
    });
    // Botón «Ver en 360°» (y foto) de la ficha del elemento seleccionado.
    $('#ficha-panel').addEventListener('click', (e) => {
      const b = e.target.closest('.ficha [data-accion="r360"]');
      if (b) abrir(b.dataset.media);
    });
    // Enlace directo al abrir la app.
    const m = location.hash.match(HASH);
    if (m) abrir(Number(m[1]), m[2] != null ? { yaw: Number(m[2]), pitch: Number(m[3]) } : null);
  }

  window.Recorrido = { vistaDe, abrir, cerrar };
  document.addEventListener('DOMContentLoaded', iniciar);
})();
