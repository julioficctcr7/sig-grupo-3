/* Acceso a datos: la base (API REST de PostgREST, en Supabase o en nuestro servidor de AWS) o,
   si no está configurada o falla, los datos locales. */
(function () {
  'use strict';
  const cfg = () => window.CONFIG || {};
  const hayBase = () => Boolean(cfg().REST_URL || (cfg().SUPABASE_URL && cfg().SUPABASE_ANON_KEY));
  /** Nombre de la base para mostrar en la app. */
  const nombreBase = () => cfg().NOMBRE_BASE || (cfg().REST_URL ? 'PostgreSQL' : 'Supabase');

  function base() {
    const c = cfg();
    return c.REST_URL ? c.REST_URL.replace(/\/$/, '') : c.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1';
  }

  /** Llama a una función SQL de la base (POST /rpc/<nombre>). */
  async function rpc(nombre, params) {
    const key = cfg().SUPABASE_ANON_KEY || '';
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (key) headers.apikey = key;
    if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key; // claves anon antiguas (JWT)
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(`${base()}/rpc/${nombre}`, {
        method: 'POST', headers, body: JSON.stringify(params || {}), signal: ctl.signal,
      });
      if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }

  /** Carga todas las capas. Devuelve {datos, aviso}. */
  async function cargar() {
    if (hayBase()) {
      try {
        const datos = await rpc('rect3_capas', { p_grupo: cfg().GRUPO || 3 });
        if (!datos || !datos.ambientes) throw new Error('respuesta vacía: ¿se ejecutó db/03_consultas_rect3.sql?');
        datos.fuente = 'base';
        datos.base = nombreBase();
        return { datos, aviso: null };
      } catch (e) {
        console.warn('No se pudo leer la base de datos:', e);
        return { datos: local(), aviso: `No se pudo leer la base (${nombreBase()}: ${e.message}). Se muestran los datos locales.` };
      }
    }
    return { datos: local(), aviso: null };
  }

  function local() {
    if (!window.RECT3_LOCAL) throw new Error('Falta web/data/rect3.js (ejecute scripts/generar.py)');
    return JSON.parse(JSON.stringify(window.RECT3_LOCAL));
  }

  window.Datos = { cargar, rpc, hayBase };
})();
