/* Configuración de las pruebas locales (infra/local/levantar.sh): la API en el mismo origen, como en AWS. */
window.CONFIG = {
  REST_URL: '/rest',                       // PostgREST local (contenedor sig-api)
  NOMBRE_BASE: 'PostgreSQL local (Docker)',
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  GRUPO: 3,
};
