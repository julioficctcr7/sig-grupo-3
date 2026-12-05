-- =============================================================================
-- 03 · CONSULTAS DEL GRUPO RECTORADO (3)
-- Funciones que usa la app web (se llaman por la API de Supabase: /rest/v1/rpc/...)
-- y consultas de ejemplo para mostrar en clase.
--
-- Requisitos: 01_modelo_comun.sql y 02_datos_rect3.sql.
-- Solo leen datos: las puede ejecutar cualquiera (anon), como el resto de la app.
-- =============================================================================
set search_path = public, extensions;

-- -----------------------------------------------------------------------------
-- rect3_capas(): todas las capas del grupo en un solo JSON (GeoJSON por capa),
-- más la leyenda y las unidades. Es lo que dibuja la app.
-- -----------------------------------------------------------------------------
create or replace function public.rect3_capas(p_grupo smallint default 3)
returns jsonb
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select jsonb_build_object(
    'fuente',   'supabase',
    'generado', to_char(now() at time zone 'America/La_Paz', 'YYYY-MM-DD"T"HH24:MI'),
    'grupo',    (select jsonb_build_object('id', g.id, 'codigo', g.codigo, 'tema', g.tema) from public.grupo g where g.id = p_grupo),

    'leyenda', (
      select coalesce(jsonb_agg(jsonb_build_object('capa', l.capa, 'categoria', l.categoria, 'codigo', l.codigo,
                                                   'nombre', l.nombre, 'color', l.color, 'icono', l.icono, 'orden', l.orden)
                                order by l.capa, l.orden), '[]'::jsonb)
      from public.v_leyenda l),

    'unidades', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'codigo', u.codigo, 'nombre', u.nombre, 'sigla', u.sigla, 'alias', to_jsonb(u.alias), 'tipo', u.tipo,
               'padre', p.codigo, 'responsable', u.responsable, 'cargo_responsable', u.cargo_responsable,
               'descripcion', u.descripcion, 'servicios', to_jsonb(u.servicios), 'correo', u.correo, 'web', u.web,
               'grupo_id', u.grupo_id) order by u.codigo), '[]'::jsonb)
      from public.unidad u
      left join public.unidad p on p.id = u.padre_id
      where u.grupo_id = p_grupo
         or u.id in (select x.padre_id from public.unidad x where x.grupo_id = p_grupo)),

    'sedes', (
      select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(jsonb_build_object(
               'type', 'Feature', 'geometry', st_asgeojson(s.geom)::jsonb,
               'properties', jsonb_build_object('codigo', s.codigo, 'nombre', s.nombre, 'tipo', s.tipo,
                                                'municipio', s.municipio, 'direccion', s.direccion,
                                                'area_m2', s.area_m2, 'grupo_id', s.grupo_id))), '[]'::jsonb))
      from public.sede s
      where s.geom is not null
        and (s.grupo_id = p_grupo or s.id in (select e.sede_id from public.edificio e where e.grupo_id = p_grupo))),

    'edificios', (
      select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(jsonb_build_object(
               'type', 'Feature', 'geometry', st_asgeojson(e.geom)::jsonb,
               'properties', jsonb_build_object('codigo', e.codigo, 'nombre', e.nombre, 'alias', to_jsonb(e.alias),
                                                'sede', s.codigo, 'uso', e.uso, 'pisos', e.pisos, 'ascensor', e.ascensor,
                                                'descripcion', e.descripcion, 'area_m2', e.area_m2,
                                                'grupo_id', e.grupo_id))), '[]'::jsonb))
      from public.edificio e
      join public.sede s on s.id = e.sede_id
      where e.grupo_id = p_grupo and e.geom is not null),

    'ambientes', (
      select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(jsonb_build_object(
               'type', 'Feature', 'geometry', st_asgeojson(a.geom)::jsonb,
               'properties', jsonb_build_object('codigo', a.codigo, 'nombre', a.nombre, 'alias', to_jsonb(a.alias),
                                                'tipo', a.tipo, 'unidad', a.unidad, 'edificio', a.edificio, 'sede', a.sede,
                                                'piso', a.piso, 'referencia', a.referencia, 'encargado', a.encargado,
                                                'telefono', a.telefono, 'horario', a.horario,
                                                'servicios', to_jsonb(a.servicios), 'descripcion', a.descripcion,
                                                'verificado_en', a.verificado_en, 'grupo_id', a.grupo_id,
                                                'llegada_sin_escaleras', a.llegada_sin_escaleras))
               order by a.codigo), '[]'::jsonb))
      from public.v_ambiente a
      where a.grupo_id = p_grupo),

    'puntos', (
      select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(jsonb_build_object(
               'type', 'Feature', 'geometry', st_asgeojson(p.geom)::jsonb,
               'properties', jsonb_build_object('codigo', p.codigo, 'tipo', p.tipo, 'nombre', p.nombre,
                                                'edificio', p.edificio, 'sede', p.sede, 'piso', p.piso,
                                                'accesible', p.accesible, 'nota', p.nota,
                                                'extintor_agente', p.extintor_agente, 'extintor_kg', p.extintor_kg,
                                                'extintor_vence', p.extintor_vence, 'verificado_en', p.verificado_en,
                                                'grupo_id', p.grupo_id, 'llegada_sin_escaleras', p.llegada_sin_escaleras))
               order by p.codigo), '[]'::jsonb))
      from public.v_punto_interes p
      where p.grupo_id = p_grupo),

    'areas', (
      select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(jsonb_build_object(
               'type', 'Feature', 'geometry', st_asgeojson(ar.geom)::jsonb,
               'properties', jsonb_build_object('codigo', ar.codigo, 'tipo', t.codigo, 'nombre', ar.nombre,
                                                'sede', s.codigo, 'unidad', u.codigo, 'material', ar.material,
                                                'capacidad', ar.capacidad, 'acceso', ar.acceso, 'nota', ar.nota,
                                                'verificado_en', ar.verificado_en, 'area_m2', ar.area_m2,
                                                'grupo_id', ar.grupo_id))
               order by ar.codigo), '[]'::jsonb))
      from public.area ar
      join public.tipo_area t on t.id = ar.tipo_area_id
      left join public.sede s on s.id = ar.sede_id
      left join public.unidad u on u.id = ar.unidad_id
      where ar.grupo_id = p_grupo),

    'vias', (
      select jsonb_build_object('type', 'FeatureCollection', 'features', coalesce(jsonb_agg(jsonb_build_object(
               'type', 'Feature', 'geometry', st_asgeojson(v.geom)::jsonb,
               'properties', jsonb_build_object('codigo', v.codigo, 'tipo', t.codigo, 'nombre', v.nombre,
                                                'sede', s.codigo, 'superficie', v.superficie, 'techado', v.techado,
                                                'accesible', v.accesible, 'verificado_en', v.verificado_en,
                                                'longitud_m', v.longitud_m, 'grupo_id', v.grupo_id))
               order by v.codigo), '[]'::jsonb))
      from public.via v
      join public.tipo_via t on t.id = v.tipo_via_id
      left join public.sede s on s.id = v.sede_id
      where v.grupo_id = p_grupo)
  );
$$;
comment on function public.rect3_capas is 'Grupo Rectorado (3): todas las capas en GeoJSON, la leyenda y las unidades, para la app web.';

-- -----------------------------------------------------------------------------
-- Consulta espacial 1: ¿qué hay DENTRO de un polígono (sede, edificio o área)?
-- Tolerancia de 1 m para incluir lo que está sobre el borde (p. ej. una puerta).
-- -----------------------------------------------------------------------------
create or replace function public.rect3_dentro_de(p_codigo text)
returns table (capa text, codigo text, nombre text, tipo text, categoria text, lon double precision, lat double precision)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with pol as (
    select geom from public.sede     where codigo = p_codigo and geom is not null
    union all
    select geom from public.edificio where codigo = p_codigo and geom is not null
    union all
    select geom from public.area     where codigo = p_codigo
    limit 1
  )
  select 'ambiente', a.codigo, a.nombre, a.tipo, a.categoria, st_x(a.geom), st_y(a.geom)
  from public.v_ambiente a, pol
  where st_dwithin(pol.geom::geography, a.geom::geography, 1)
  union all
  select 'punto_interes', p.codigo, coalesce(p.nombre, p.tipo_nombre), p.tipo, p.categoria, st_x(p.geom), st_y(p.geom)
  from public.v_punto_interes p, pol
  where st_dwithin(pol.geom::geography, p.geom::geography, 1)
  order by 1, 3;
$$;
comment on function public.rect3_dentro_de is 'Consulta espacial: ambientes y puntos de interés dentro de un polígono (por su código).';

-- -----------------------------------------------------------------------------
-- Consulta espacial 2: ¿qué hay CERCA de un punto? (radio en metros, geography)
-- -----------------------------------------------------------------------------
create or replace function public.rect3_cercanos(p_lon double precision, p_lat double precision, p_radio_m integer default 100)
returns table (capa text, codigo text, nombre text, tipo text, categoria text, distancia_m numeric,
               lon double precision, lat double precision)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with o as (select st_setsrid(st_makepoint(p_lon, p_lat), 4326)::geography as g)
  select * from (
    select 'ambiente' as capa, a.codigo, a.nombre, a.tipo, a.categoria,
           round(st_distance(a.geom::geography, o.g)::numeric, 1) as distancia_m, st_x(a.geom), st_y(a.geom)
    from public.v_ambiente a, o
    where st_dwithin(a.geom::geography, o.g, p_radio_m)
    union all
    select 'punto_interes', p.codigo, coalesce(p.nombre, p.tipo_nombre), p.tipo, p.categoria,
           round(st_distance(p.geom::geography, o.g)::numeric, 1), st_x(p.geom), st_y(p.geom)
    from public.v_punto_interes p, o
    where st_dwithin(p.geom::geography, o.g, p_radio_m)
    union all
    select 'edificio', e.codigo, e.nombre, e.uso, null,
           round(st_distance(e.geom::geography, o.g)::numeric, 1), st_x(e.centro), st_y(e.centro)
    from public.edificio e, o
    where e.geom is not null and st_dwithin(e.geom::geography, o.g, p_radio_m)
  ) r
  order by r.distancia_m, r.nombre;
$$;
comment on function public.rect3_cercanos is 'Consulta espacial: ambientes, puntos y edificios a menos de p_radio_m metros de un punto.';

grant execute on function public.rect3_capas(smallint) to anon, authenticated;
grant execute on function public.rect3_dentro_de(text) to anon, authenticated;
grant execute on function public.rect3_cercanos(double precision, double precision, integer) to anon, authenticated;


-- =============================================================================
-- CONSULTAS DE EJEMPLO PARA LA PRESENTACIÓN (seleccionar una y ejecutarla)
-- =============================================================================

-- 1. Alfanumérica: ¿dónde queda la Hemeroteca? (texto + coordenada para el mapa)
--    select * from buscar('hemeroteca');

-- 2. Alfanumérica: ficha completa de una oficina con su unidad y responsable.
--    select a.nombre, a.tipo_nombre, a.edificio_nombre, a.piso, a.telefono, a.horario,
--           u.nombre as unidad, u.responsable, u.cargo_responsable, u.descripcion, u.correo
--    from v_ambiente a left join unidad u on u.codigo = a.unidad
--    where a.codigo = 'MUSEO-MH-DIR';

-- 3. Organigrama: unidades del Museo de Historia (hijas de MUSEO).
--    select h.codigo, h.nombre, h.tipo from unidad h join unidad p on p.id = h.padre_id
--    where p.codigo = 'MUSEO' order by h.nombre;

-- 4. Espacial: ¿qué hay dentro de la casona del Museo?
--    select * from rect3_dentro_de('MUSEO-MH');

-- 5. Espacial: ¿qué hay a menos de 150 m del centro de la Plaza 24 de Septiembre?
--    select * from rect3_cercanos(-63.1821, -17.7832, 150);

-- 6. Cálculo de superficies: áreas en m² (calculadas por PostGIS con geography).
--    select 'edificio' capa, codigo, nombre, area_m2 from edificio where grupo_id = 3
--    union all select 'sede', codigo, nombre, area_m2 from sede where grupo_id = 3
--    union all select 'area', codigo, nombre, area_m2 from area where grupo_id = 3
--    order by area_m2 desc;

-- 7. Longitud de senderos y vías (m).
--    select v.codigo, v.nombre, t.nombre tipo, v.longitud_m from via v join tipo_via t on t.id = v.tipo_via_id
--    where v.grupo_id = 3 order by v.longitud_m desc;

-- 8. Clasificación de ambientes por categoría (la leyenda del plano).
--    select categoria, tipo_nombre, count(*) from v_ambiente where grupo_id = 3
--    group by categoria, tipo_nombre order by categoria;

-- 9. Distancia en línea recta de la Plaza a cada oficina (m).
--    select a.nombre, round(st_distance(a.geom::geography, st_centroid(ar.geom)::geography)) as metros
--    from v_ambiente a, area ar where ar.codigo = 'CENTRO-PLAZA01' and a.grupo_id = 3 order by metros;

-- 10. Ruta peatonal desde el centro de la Plaza hasta la puerta del Museo (función ruta del modelo, pgRouting).
--    select ruta(-63.1822133, -17.7831706, -63.1831698, -17.7828930);

-- 11. Controles de calidad del modelo: entradas sin sendero y tramos sueltos.
--    select * from v_entrada_sin_via;   select * from v_via_desconectada;

-- 12. Lo que falta verificar en campo.
--    select codigo, nombre from ambiente where grupo_id = 3 and verificado_en is null;
