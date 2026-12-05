-- =============================================================================
-- Lo que Supabase trae hecho y un PostgreSQL normal no, para poder ejecutar sin cambios
-- db/01_modelo_comun.sql (modelo común del grupo 2) en nuestro servidor de AWS.
--   * esquema «extensions» (ahí se instalan PostGIS, pgRouting y unaccent);
--   * roles de la API: anon (público, solo lectura), authenticated y authenticator;
--   * tablas mínimas del esquema «storage» (el modelo crea un bucket de fotos y sus políticas).
-- Se puede ejecutar más de una vez.
-- =============================================================================
create schema if not exists extensions;

do $$
begin
  if not exists (select from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select from pg_roles where rolname = 'authenticator') then
    create role authenticator login noinherit;
  end if;
end;
$$;

-- La API (PostgREST) entra como «authenticator» y trabaja siempre como «anon».
-- No se le da «authenticated»: en AWS la API pública es de solo lectura; los cambios
-- se cargan como SQL por el administrador (infra/aws/README.md).
grant anon to authenticator;

create schema if not exists storage;
create table if not exists storage.buckets (
  id     text primary key,
  name   text not null,
  public boolean not null default false
);
create table if not exists storage.objects (
  id        uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name      text
);
alter table storage.objects enable row level security;
