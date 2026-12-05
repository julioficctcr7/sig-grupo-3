/* Visor 360° propio (sin librerías): muestra fotos esféricas guardadas como cubo de 6 caras
 * (f, r, b, l, u, d), cada cara en 2 × 2 mosaicos .avif, con transformaciones CSS 3D.
 *
 *   const v = Visor360.crear(contenedor, { alCambiar(escena) {...} });
 *   v.mostrar(n, { yaw, pitch });   // n = número de escena de window.R360.escenas
 *
 * Convención de ángulos (la del recorrido original): yaw en grados, positivo hacia la derecha;
 * pitch en grados, positivo hacia arriba.
 */
(function () {
  'use strict';

  const LADO = 1024; // lado de cada cara del cubo, en px CSS
  const CARAS = {
    f: 'rotateY(0deg)', r: 'rotateY(-90deg)', b: 'rotateY(180deg)', l: 'rotateY(90deg)',
    u: 'rotateX(-90deg)', d: 'rotateX(90deg)',
  };
  // Carteles genéricos del original que nuestras flechas ya reemplazan (llevan el nombre del destino).
  const OCULTAR_TEXTOS = /^(CUESTIONARIO|INFORMACI|SALIR|ENTRAR|VOLVER|SUBIR|BAJAR)/i;

  function crear(cont, opciones) {
    const op = opciones || {};
    const datos = window.R360;
    const est = { n: null, yaw: 0, pitch: 0, fov: 80, arrastre: null, toques: new Map(), pinza: null, marcas: [] };

    cont.classList.add('v360');
    cont.tabIndex = 0;
    cont.innerHTML = '<div class="v360-camara"><div class="v360-cubo"></div></div><div class="v360-marcas"></div>' +
      '<div class="v360-zoom">' +
      '<button type="button" data-z="-1" aria-label="Acercar" title="Acercar">+</button>' +
      '<button type="button" data-z="1" aria-label="Alejar" title="Alejar">−</button>' +
      '<button type="button" data-accion="girar" aria-label="Giro automático" aria-pressed="true">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '<button type="button" data-accion="pantalla" aria-label="Pantalla completa" title="Pantalla completa">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '</div>' +
      '<div class="v360-ayuda">Arrastre para mirar · rueda o pellizco para acercar · toque las flechas para avanzar</div>';
    const camara = cont.querySelector('.v360-camara');
    const cubo = cont.querySelector('.v360-cubo');
    const marcas = cont.querySelector('.v360-marcas');

    // Caras: cada una con 2 × 2 mosaicos.
    const imgs = {};
    for (const [cara, giro] of Object.entries(CARAS)) {
      const div = document.createElement('div');
      div.className = 'v360-cara';
      div.style.transform = `${giro} translateZ(${-LADO / 2}px)`;
      for (const f of [0, 1]) for (const c of [0, 1]) {
        const im = document.createElement('img');
        im.alt = ''; im.draggable = false; im.decoding = 'async';
        im.style.left = c * 50 + '%'; im.style.top = f * 50 + '%';
        div.appendChild(im);
        imgs[`${cara}${f}${c}`] = im;
      }
      cubo.appendChild(div);
    }

    const RAD = Math.PI / 180;
    function aplicar() {
      const w = cont.clientWidth || 1, h = cont.clientHeight || 1;
      const d = (h / 2) / Math.tan((est.fov * RAD) / 2);
      cont.style.perspective = d + 'px';
      camara.style.transform = `translateZ(${d}px) rotateX(${est.pitch}deg) rotateY(${est.yaw}deg)`;
      // Marcas en pantalla (siempre derechas y del mismo tamaño): se proyecta su dirección
      // con la misma rotación de la cámara (primero yaw, luego pitch).
      const cy = Math.cos(est.yaw * RAD), sy = Math.sin(est.yaw * RAD);
      const cp = Math.cos(est.pitch * RAD), sp = Math.sin(est.pitch * RAD);
      for (const m of est.marcas) {
        const x = Math.cos(m.pitch * RAD) * Math.sin(m.yaw * RAD), y = -Math.sin(m.pitch * RAD), z = -Math.cos(m.pitch * RAD) * Math.cos(m.yaw * RAD);
        const x1 = cy * x + sy * z, z1 = -sy * x + cy * z;
        const y2 = cp * y - sp * z1, z2 = sp * y + cp * z1;
        if (z2 > -0.2) { m.el.style.display = 'none'; continue; }
        m.el.style.display = '';
        m.el.style.transform = `translate(${w / 2 + (d * x1) / -z2}px, ${h / 2 + (d * y2) / -z2}px) translate(-50%, -50%)`;
      }
      // Aviso de «el usuario dejó de mover la vista» (para guardar el ángulo en el enlace).
      if (op.alMirar) { clearTimeout(est.tMirar); est.tMirar = setTimeout(() => op.alMirar(estado()), 500); }
    }
    const estado = () => ({ n: est.n, yaw: est.yaw, pitch: est.pitch, fov: est.fov });

    // Precarga de las escenas a las que llevan las flechas, para que el paso sea inmediato.
    const precargadas = new Set();
    function precargar(e) {
      for (const [destino] of e.adj.slice(0, 6)) {
        if (precargadas.has(destino)) continue;
        precargadas.add(destino);
        for (const k of Object.keys(imgs)) { const im = new Image(); im.src = ruta(destino, k); }
      }
    }

    function ruta(n, nombre) { return `${datos.base}${String(n).padStart(3, '0')}/${nombre}.avif`; }

    function mostrar(n, vista) {
      const e = datos.escenas[n];
      if (!e) return;
      const anterior = est.n;
      est.n = n;
      // Mirada al llegar: la pedida, o la opuesta a la flecha que vuelve a la escena anterior.
      let yaw = 0, pitch = 0;
      if (vista && vista.yaw != null) { yaw = vista.yaw; pitch = vista.pitch || 0; if (vista.fov) est.fov = vista.fov; }
      else if (anterior != null) {
        const vuelta = e.adj.find((a) => a[0] === anterior);
        if (vuelta) yaw = vuelta[1] + 180;
      } else if (e.cam) { yaw = e.cam[0]; pitch = e.cam[1]; }
      est.yaw = yaw; est.pitch = pitch;
      est.quieto = performance.now();
      cont.classList.add('cargando');
      let faltan = 24;
      const listo = () => { if (--faltan === 0 && est.n === n) { cont.classList.remove('cargando'); precargar(e); } };
      for (const [k, im] of Object.entries(imgs)) {
        im.onload = listo; im.onerror = listo;
        im.src = ruta(n, k);
      }
      dibujarMarcas(e);
      aplicar();
      if (op.alCambiar) op.alCambiar(e);
    }

    function marca(yaw, pitch, html, clase, alClic) {
      const el = document.createElement(alClic ? 'button' : 'div');
      if (alClic) el.type = 'button';
      el.className = 'v360-marca ' + clase;
      el.innerHTML = html;
      if (alClic) el.addEventListener('click', (ev) => { ev.stopPropagation(); alClic(); });
      marcas.appendChild(el);
      est.marcas.push({ el, yaw, pitch });
      return el;
    }

    function dibujarMarcas(e) {
      marcas.innerHTML = '';
      est.marcas = [];
      const zonaActual = e.z;
      for (const [destino, yaw] of e.adj) {
        const zd = datos.escenas[destino].z;
        const nombre = zd !== zonaActual ? datos.zonas[zd].nombre : '';
        marca(yaw, -22, `<span class="v360-flecha" aria-hidden="true">➜</span>${nombre ? `<span class="v360-txt">${nombre}</span>` : ''}`,
          'ir', () => mostrar(destino)).title = nombre || 'Avanzar';
      }
      for (const [texto, yaw, pitch] of e.tx || []) {
        if (OCULTAR_TEXTOS.test(texto)) continue;
        marca(yaw, pitch, `<span class="v360-txt">${texto}</span>`, 'cartel');
      }
    }

    // ---- interacción: arrastrar, rueda, pellizco, teclado
    const grados = () => est.fov / (cont.clientHeight || 1);
    cont.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('button')) return;
      est.toques.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      cont.setPointerCapture(ev.pointerId);
      if (est.toques.size === 1) est.arrastre = { x: ev.clientX, y: ev.clientY };
      if (est.toques.size === 2) {
        const [a, b] = [...est.toques.values()];
        est.pinza = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: est.fov };
      }
    });
    cont.addEventListener('pointermove', (ev) => {
      if (!est.toques.has(ev.pointerId)) return;
      est.toques.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (est.toques.size === 2 && est.pinza) {
        const [a, b] = [...est.toques.values()];
        zoom(est.pinza.fov * est.pinza.d / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), true);
        return;
      }
      if (!est.arrastre) return;
      est.yaw -= (ev.clientX - est.arrastre.x) * grados();
      est.pitch = Math.max(-89, Math.min(89, est.pitch + (ev.clientY - est.arrastre.y) * grados()));
      est.arrastre = { x: ev.clientX, y: ev.clientY };
      aplicar();
    });
    const soltar = (ev) => {
      est.toques.delete(ev.pointerId);
      if (est.toques.size < 2) est.pinza = null;
      if (est.toques.size === 0) est.arrastre = null;
      else { const [a] = [...est.toques.values()]; est.arrastre = { x: a.x, y: a.y }; }
    };
    cont.addEventListener('pointerup', soltar);
    cont.addEventListener('pointercancel', soltar);
    function zoom(valor, absoluto) {
      est.fov = Math.max(30, Math.min(100, absoluto ? valor : est.fov + valor));
      aplicar();
    }
    cont.addEventListener('wheel', (ev) => { ev.preventDefault(); zoom(ev.deltaY > 0 ? 5 : -5); }, { passive: false });
    const controles = cont.querySelector('.v360-zoom');
    controles.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.z) zoom(Number(b.dataset.z) * 10);
      if (b.dataset.accion === 'girar') girar(!est.giro);
      if (b.dataset.accion === 'pantalla') pantallaCompleta();
    });
    cont.addEventListener('keydown', (ev) => {
      const paso = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[ev.key];
      if (paso) { ev.preventDefault(); est.yaw += paso[0]; est.pitch = Math.max(-89, Math.min(89, est.pitch + paso[1])); aplicar(); }
      if (ev.key === '+') zoom(-5);
      if (ev.key === '-') zoom(5);
    });
    new ResizeObserver(() => aplicar()).observe(cont);

    // ---- giro automático: tras unos segundos sin tocar nada (no si el sistema pide «reducir movimiento»)
    const QUIETO_MS = 6000, GRADOS_POR_MS = 0.004;
    est.giro = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    est.quieto = performance.now();
    const tocar = () => { est.quieto = performance.now(); cont.classList.add('usado'); };
    for (const t of ['pointerdown', 'wheel', 'keydown']) cont.addEventListener(t, tocar);
    function girar(si) {
      est.giro = si;
      est.quieto = performance.now();
      const b = controles.querySelector('[data-accion="girar"]');
      b.setAttribute('aria-pressed', String(si));
      b.title = si ? 'Giro automático: activado' : 'Giro automático: desactivado';
    }
    let antes = performance.now();
    (function cuadro(t) {
      const dt = Math.min(100, t - antes);
      antes = t;
      if (est.giro && !est.arrastre && cont.offsetParent !== null && t - est.quieto > QUIETO_MS && !document.hidden) {
        est.yaw += dt * GRADOS_POR_MS;
        est.pitch *= 0.995; // vuelve despacio al horizonte
        aplicar();
      }
      requestAnimationFrame(cuadro);
    })(antes);
    girar(est.giro);

    function pantallaCompleta() {
      const el = op.pantalla || cont;
      if (document.fullscreenElement) document.exitFullscreen();
      else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    }

    if (!document.fullscreenEnabled) controles.querySelector('[data-accion="pantalla"]').hidden = true; // p. ej., iPhone

    return { mostrar, aplicar, girar, estado };
  }

  window.Visor360 = { crear };
})();
