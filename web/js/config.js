/* Configuración de la app.
 *
 * Sin datos de Supabase la app usa los datos locales (web/data/rect3.js) y funciona igual,
 * incluso sin internet (salvo el mapa de fondo).
 *
 * Para leer la base de datos: Supabase → Project Settings → API (o "Data API") y copiar:
 *   - Project URL                  → SUPABASE_URL
 *   - anon / publishable key       → SUPABASE_ANON_KEY  (es pública por diseño: la protege RLS)
 * ¡Nunca poner aquí la service_role / secret key ni la contraseña de la base!
 */
window.CONFIG = {
  SUPABASE_URL: '',        // p. ej. 'https://abcdefghijklmnop.supabase.co'
  SUPABASE_ANON_KEY: '',   // p. ej. 'eyJhbGciOi...'  o  'sb_publishable_...'
  GRUPO: 3,                // Rectorado (3)
  REST_URL: '',            // API PostgREST propia en vez de Supabase (en AWS: '/rest'; ver infra/aws)
  NOMBRE_BASE: '',         // nombre que muestra la app; vacío = 'Supabase' o 'PostgreSQL'
};
