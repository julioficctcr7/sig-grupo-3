-- =============================================================================
-- Permisos de la API pública (rol «anon») en el servidor de AWS.
-- Supabase los da por defecto; en un PostgreSQL normal hay que darlos a mano.
-- anon puede LEER tablas y vistas y EJECUTAR las funciones de consulta; no puede escribir.
-- Las políticas RLS del modelo común siguen activas encima de estos permisos.
-- Se ejecuta después de 01, 02 y 03, y se puede repetir.
-- =============================================================================
grant usage on schema public, extensions to anon;
grant select on all tables in schema public to anon;
grant execute on all functions in schema public to anon;
grant select on all tables in schema extensions to anon;
grant execute on all functions in schema extensions to anon;

-- Por si algún permiso de escritura quedó de antes: la API pública no escribe.
revoke insert, update, delete, truncate on all tables in schema public from anon;

-- Que PostgREST vuelva a leer el esquema (funciones nuevas o cambiadas).
notify pgrst, 'reload schema';
