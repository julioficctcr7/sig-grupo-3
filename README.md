# SIG UAGRM — Oficinas administrativas del Rectorado (grupo 3)

Proyecto de Sistemas de Información Geográfica (INF442-SA, gestión 2-2026). El grupo 3 mapea el **Museo de Historia** (Calle Junín N.° 151) con sus cinco unidades: Archivo Histórico, Biblioteca Histórica, Hemeroteca, Centro de Estudios Cruceños y Cátedra Iberoamericana de Historia y Política. También registra el **Centro de Estudios Amazónicos (UNAMAZ)**, que funciona en la UAGRM de Montero (Facultad Integral del Norte, FINOR).

Todo está en WGS84 (EPSG:4326) y sigue el modelo de datos común del grupo 2 (PostgreSQL + PostGIS + pgRouting). La app está publicada en **AWS** con su propia base de datos (ver `infra/aws/`); también funciona con Supabase.

## Qué hay en la carpeta

| Carpeta / archivo | Para qué sirve |
| --- | --- |
| `datos/geojson/*.geojson`, `datos/unidad.csv` | **Fuente única de los datos.** Todo lo demás se genera desde aquí. |
| `scripts/generar.py` | Genera el SQL, los datos de la app, los shapefiles y la tabla de infraestructura. |
| `scripts/plano_casona.py` | Calco del plano arquitectónico de la planta baja de la casona, ubicado en WGS84 con las esquinas del predio. Genera `web/data/plano.js`, `datos/geojson/plano_planta_baja.geojson` y `datos/shp/rect3_plano_pb.shp`. |
| `db/01_modelo_comun.sql` | Modelo común del grupo 2 (copia exacta) más la extensión PostGIS. |
| `db/02_datos_rect3.sql` | Datos del grupo 3 (generado). |
| `db/03_consultas_rect3.sql` | Funciones de la app (`rect3_capas`, `rect3_dentro_de`, `rect3_cercanos`) y 12 consultas de ejemplo para la presentación. |
| `web/` | La app web (HTML y JavaScript, sin instalar nada). Funciona con la base en AWS o en Supabase o, sin conexión, con `web/data/rect3.js`. |
| `infra/aws/` | Publicación en AWS: plantilla de CloudFormation, scripts para desplegar, ejecutar SQL y borrar todo, e instalación del servidor. Ver `infra/aws/README.md`. |
| `infra/local/levantar.sh` | Levanta en Docker la misma base, API y app que en AWS (<http://localhost:8643>) y corre las pruebas. |
| `infra/probar.sh` | Pruebas de la app y la API (página, consultas espaciales, ruta y que nadie pueda escribir). Las mismas en local, en GitHub Actions y en AWS. |
| `.github/workflows/desplegar.yml` | GitHub Actions: prueba cada cambio y, si llega a `main` y pasa, lo despliega solo en AWS. |
| `web/js/visor360.js` | Visor 360° propio (sin librerías): cubo de 6 caras con CSS 3D, flechas entre escenas, carteles, zoom, giro automático, pantalla completa. |
| `web/js/recorrido.js` | El recorrido dentro de la app: salas con miniaturas, sala anterior/siguiente, ficha de la sala con los datos del SIG, enlace directo. |
| `web/r360/` | Las 101 escenas 360° del museo (caras `.avif`, unos 32 MB) y su índice `escenas.js`. |
| `scripts/r360_escenas.py` | Regenera `web/r360/escenas.js` (zonas, flechas y carteles) desde el recorrido original; con `--fotos` descarga las fotos que falten. |
| `datos/r360_fuente/` | Copia de los datos del recorrido original (`script_general.js`, `es.txt`) de la que sale el índice. No se sube a GitHub: `python scripts/r360_escenas.py` la vuelve a bajar. |
| `datos/shp/` | Shapefiles para ArcMap (GCS_WGS_1984, campos de la plantilla común). |
| `datos/tabla-infraestructura.csv` | Tabla de infraestructura del plano. |
| `docs/relevamiento-museo.pdf` | Carta de presentación y hoja de relevamiento para llenar en el museo. |
| `docs/checklist-campo.md` | Qué anotar en la visita de campo. |
| `docs/guion-presentacion.md` | Guion de la exposición y preguntas probables. |

## 1. Base de datos

### En AWS (la publicada)

**La app publicada: <https://sigmuseo.duckdns.org>** (o <https://d7edzqbgiar0g.cloudfront.net>).

Un comando crea el servidor con PostgreSQL + PostGIS + pgRouting, la API y la página con https, y carga `db/01`, `02` y `03`:

```bash
bash infra/aws/desplegar.sh
```

Arquitectura, seguridad, costos, respaldos y cómo borrarlo: [`infra/aws/README.md`](infra/aws/README.md).

### En Supabase (alternativa)

1. Entrar a [supabase.com](https://supabase.com), crear un proyecto nuevo (región São Paulo, la más cercana) y guardar la contraseña de la base en un lugar seguro.
2. Abrir **SQL Editor**, pegar el contenido de `db/01_modelo_comun.sql` y pulsar **Run**. La primera línea activa PostGIS.
3. Repetir con `db/02_datos_rect3.sql` y luego con `db/03_consultas_rect3.sql`, en ese orden. Los tres se pueden volver a ejecutar sin duplicar datos.
4. **Authentication → Sign In / Providers**: desactivar *Allow new users to sign up*. Así nadie de afuera puede crear una cuenta y modificar los datos (todos pueden leer; solo los usuarios autenticados escriben).
5. **Project Settings → API Keys**: copiar la *Project URL* y la clave pública (*publishable* o *anon*) en `web/js/config.js`:

   ```js
   window.CONFIG = { SUPABASE_URL: 'https://xxxx.supabase.co', SUPABASE_ANON_KEY: 'sb_publishable_…', GRUPO: 3, REST_URL: '' };
   ```

   **Nunca** poner ahí la clave *secret* / *service_role* ni la contraseña de la base: ese archivo lo ve cualquiera que abra la página.
6. Abrir la app: arriba a la derecha debe decir **Base: Supabase (PostGIS)**. Si dice *Datos locales*, revisar la URL y la clave (la app muestra el error en un aviso).

## 2. Abrir la app

Sin instalar nada, desde la carpeta del proyecto:

```powershell
python -m http.server 8642 --directory web
```

y abrir <http://localhost:8642>. Sin Supabase configurado, la app usa los datos locales y las consultas se calculan en el navegador.

Para usarla en el celular (GPS) tiene que estar publicada con **https**: la versión de AWS ya lo está, en <https://sigmuseo.duckdns.org>.

### Flujo de trabajo: probar en local → GitHub → AWS solo

1. **Probar en local** con la misma base y API que en AWS (necesita Docker Desktop):

   ```powershell
   bash infra/local/levantar.sh
   ```

   Levanta PostgreSQL + PostGIS + pgRouting, la API y la app en <http://localhost:8643> (arriba dice *Base: PostgreSQL local (Docker)*) y corre las pruebas de `infra/probar.sh`. Al cambiar algo en `web/` basta recargar la página; al cambiar los datos o el SQL, volver a ejecutarlo. Para apagar: `bash infra/local/levantar.sh detener`.
2. **Subir a GitHub** (`git push` a `main`). GitHub Actions (pestaña *Actions* del repositorio) repite las mismas pruebas en Docker y, si pasan, **despliega solo en AWS** y vuelve a probar la app publicada. Un cambio que rompe las pruebas no llega a AWS. Los cambios solo de documentación (`*.md`, `docs/`) no despliegan.
3. Ver el resultado en <https://sigmuseo.duckdns.org> unos 4 minutos después.

GitHub entra a AWS sin claves guardadas (OIDC): el acceso se creó una vez con `bash infra/aws/github.sh` y solo sirve para la rama `main` de este repositorio. Detalle en [`infra/aws/README.md`](infra/aws/README.md#despliegue-automático-github-actions).

## 3. Qué pide el docente y dónde está

| Requisito | Dónde se ve |
| --- | --- |
| Coordenadas WGS84 | Todo el proyecto; la app muestra lat/lon WGS84 bajo el cursor y en cada ficha. |
| Puntos (entradas, extintores, servicios) | Capa *Entradas, seguridad y servicios* y capa *Oficinas y ambientes*. |
| Líneas (senderos, vías) | Capa *Senderos, aceras y calles*. Forman la red de rutas. |
| Polígonos (edificios, canchas, jardines) | Capas *Edificios*, *Sedes* y *Plazas, jardines y canchas*, y el *Plano de la planta baja* de la casona (muros, galerías, patios y salas). |
| Digitalización | Pestaña **Editar**: dibujar puntos, líneas y polígonos, con snapping y GPS. |
| Edición de atributos | Pestaña **Editar**: tocar un elemento del mapa abre su formulario. |
| Cálculo de superficies | Consultas → *6 · Superficies y longitudes* (PostGIS `geography` o, sin base, fórmula de Chamberlain-Duquette). |
| Clasificación de ambientes | Consultas → *5 · Clasificación de ambientes* (filtra el mapa) y la leyenda. |
| Consulta alfanumérica | Pestaña **Buscar**: responde con texto y marca el lugar en el mapa. |
| Consultas espaciales | Consultas → *1 · ¿Qué hay dentro de…?*, *2 · ¿Qué hay cerca de un punto?*, *3 · ¿Cuál es la oficina más cercana?* y *4 · ¿Cómo llego?* (ruta peatonal). Cada una tiene un botón *Ver SQL*. |
| Plano con leyenda y tabla | Botón **Plano**: mapa con retícula de coordenadas, norte, escala, leyenda y tabla de infraestructura; se imprime o se guarda en PDF. |
| Base de datos | PostgreSQL 17 + PostGIS + pgRouting en AWS (EC2 con Docker y PostgREST, detrás de CloudFront); funciona igual con Supabase. El chip de arriba dice qué base se usa y cada consulta indica si se calculó en la base o en el navegador. |
| Recorrido virtual 360° | Botón **360°** (arriba), la foto de cabecera de las fichas o *Ver en 360°*: abre nuestro visor en esa sala. Dentro del visor: tira de salas, ‹ › para cambiar de sala, *Ficha* (datos del SIG de esa sala) y *Ver en el mapa*. |

### Lo que se tomó de los mapas de campus y de los museos

Antes de la presentación se comparó la app con los mapas de campus de Cambridge, Oxford, Toronto, Stanford, Harvard, MIT, PUC Chile y Wollongong, y con los recorridos virtuales del Smithsonian, los Museos Vaticanos, el Rijksmuseum, el British Museum (Google Arts & Culture), The Met y el Museo Nacional de Antropología de México. Se sumó lo que esos sitios tienen en común y cabía en el proyecto:

| Práctica | Quién la usa | En nuestra app |
| --- | --- | --- |
| Enlace directo a un lugar | Cambridge, MIT, Toronto, NUS | Cada ficha cambia la dirección a `#ver=capa:codigo` y tiene el botón *Compartir*. En el visor: `#360=escena,rumbo,inclinación`. |
| Selector de planta | Toronto, Oxford (MazeMap), Smithsonian | Control *Todos · PB · PA* arriba a la derecha del mapa. |
| Plano del edificio dentro del mapa | Oxford (MazeMap), MIT, Toronto | Capa *Plano de la planta baja (casona)*: muros, galerías, patios con sus columnas y salas teñidas con el color de su categoría. Al acercar aparecen los nombres (cada uno al lado de su punto, del tamaño que entra en la sala) y tocar una sala abre su ficha. Se oculta al elegir *PA* y se apaga en *Capas*. |
| Ubicarme | Cambridge, Oxford, Toronto, PUC Chile | Botón bajo el zoom. Necesita https en el celular. |
| Ficha en un panel, con foto | Cambridge, Toronto, Google Maps | Al tocar un lugar, su ficha se abre en el panel lateral (en el celular, en una hoja que sube desde abajo); el mapa lo resalta y lo deja a la vista, sin taparlo. Arriba va la foto panorámica de su vista 360°. |
| Metadatos y fuentes | Cambridge (licencia, versión, exactitud) | Pestaña *Capas* → *Metadatos y fuentes*, con el % de datos verificados en campo. |
| Menú de salas con miniaturas | Smithsonian, MNA, Google Arts & Culture | Tira de salas bajo el visor. |
| Sala anterior / siguiente | Rijksmuseum, Prado | Botones ‹ › y teclas RePág / AvPág. |
| Giro automático que respeta «reducir movimiento» | MNA (giro) | Empieza a los 6 s sin tocar nada; se apaga si el sistema pide reducir movimiento. |
| Pantalla completa, zoom, teclado | Todos | Botones a la derecha del visor; flechas del teclado, + y −. |
| Información del lugar junto al recorrido | Smithsonian, Louvre, The Met | Botón *Ficha*: los datos de la base de esa sala y *Ver en el mapa*. |

Se dejaron fuera por tiempo: plano con la posición y el cono de visión dentro del visor (falta ubicar cada escena), códigos QR para las puertas (requiere la app publicada), rutas accesibles «sin gradas» e idiomas.

## 4. ArcMap

1. **Add Data** → `datos/shp/rect3_*.shp`. Ya vienen en GCS_WGS_1984 (archivo `.prj`) y con acentos correctos (archivo `.cpg`).
2. **Symbology → Categories → Unique values** por `TIPO` o `CATEGORIA`, con los colores de la leyenda de la app. El plano de la planta baja (`rect3_plano_pb.shp`) va debajo de todo, por `CLASE`: muro y columna gris oscuro, galería y puerta beige, patio verde claro, sala blanco; `ENLACE` dice qué elemento de la base cae en cada sala.
3. Las superficies ya están en `AREA_M2` y las longitudes en `LONG_M`. Para mostrar el cálculo en ArcMap: *Calculate Geometry* sobre un campo nuevo (Area, metros cuadrados).
4. **Layout View**: Insert → Legend, North Arrow, Scale Bar y Grid (Measured Grid en grados). La tabla se arma con `datos/tabla-infraestructura.csv` (Add Data → Open Attribute Table → Add Table to Layout).

## 5. Actualizar los datos

Después de la visita de campo hay dos caminos:

- **Desde la app** (recomendado): pestaña Editar → corregir o agregar → **Exportar SQL** → ejecutarlo en la base (AWS: `bash infra/aws/ejecutar_sql.sh archivo.sql`; Supabase: SQL Editor → Run) → recargar la app. Para que los archivos del proyecto también queden al día: **Exportar GeoJSON** y luego

  ```powershell
  python scripts/generar.py --importar rect3_capas.json
  ```

  Los archivos anteriores quedan guardados en `datos/geojson/respaldo-<fecha>/`.
- **A mano**: editar `datos/geojson/*.geojson` (o en QGIS/ArcMap) y `datos/unidad.csv`, y ejecutar `python scripts/generar.py`. Después `bash infra/aws/desplegar.sh` (o volver a ejecutar `db/02_datos_rect3.sql` en Supabase).

Los shapefiles necesitan la librería pyshp (`python -m pip install pyshp`). Cada dato confirmado en campo lleva la fecha en `verificado_en`.

## 6. Alcance, fuentes y decisiones

- **Recorrido 360°**: las fotos son las del recorrido que la UAGRM publica en la página del museo (producción: visitasvirtualesbolivia.com). Como el proyecto es para el propio museo, se guardaron en `web/r360/` y se muestran con un visor escrito por el grupo; el reproductor original (3DVista) no se copió porque tiene licencia. Las salas se agruparon con los carteles y el menú del recorrido; las que no tienen nombre en el original quedan como «Exposiciones de planta baja» o «Galería de planta alta». Para rehacer el índice: `python scripts/r360_escenas.py` (con `--fotos` baja las fotos que falten).
- **Fuentes**: contorno de la casona, calles, Plaza 24 de Septiembre y campus de la FINOR (Montero) de OpenStreetMap (verificados con la imagen satelital de Esri); nombres, siglas, servicios y contactos de las páginas oficiales de la UAGRM; **relevamiento de campo del 4-dic-2026** (croquis de la planta baja y hoja de relevamiento: pisos, responsables, baños, gradas, seguridad); nombres de las salas, del recorrido virtual 360° de la web del museo; **plano arquitectónico de la planta baja** (dibujo CAD de la casona), calcado a mano en `scripts/plano_casona.py` y ubicado con las cuatro esquinas del predio (sus proporciones, 861 × 1072 px, coinciden con las del predio, 29,3 × 36,5 m).
- **No se inventaron datos.** Lo confirmado en campo lleva `verificado_en = 2026-12-04`. Lo demás lo dice su campo *referencia* o *nota*:
  - Archivo, Biblioteca, Hemeroteca, salas, teatro (hoy sala de reuniones y conferencias), baños, gradas, ingreso y los dos patios (de cemento, con plantas en macetas): ubicados con el croquis de la planta baja;
  - Dirección, Centro de Estudios Cruceños y Cátedra Iberoamericana: primer piso (confirmado), pero el punto es aproximado (no hay croquis de la planta alta);
  - punto de encuentro: en el centro del patio principal, según lo recordado en la visita (por confirmar);
  - **el museo no tiene extintores**, botiquín, salida de emergencia ni bebedero (confirmado en la visita);
  - el Archivo está acéfalo: la directora lo atiende de forma interina;
  - los patios se clasifican como «Plaza» porque el catálogo común no tiene «patio» (lo dice su nota);
  - UNAMAZ: en el campus de la FINOR (Montero), con un punto aproximado; falta el edificio y la oficina. El mapa y el plano encuadran el museo y la tabla lista a UNAMAZ con sus coordenadas.
- **Red de rutas**: aceras de la Calle Junín y senderos de la plaza, cortados en cada cruce y conectados a la puerta del museo, para que funcione la función `ruta()` del modelo común. Las calles Junín y Libertad (ejes de calzada) van aparte. No hay pasillos dentro de la casona: todas las oficinas llegan a la puerta; si el origen ya está en el museo, la app traza el tramo corto en el navegador.
- **Códigos**: `MUSEO-MH-<SIGLA>` para oficinas y salas, `MUSEO-MH-ENT01`, `-WC01`, `-GRA01`, `-PE01` para los puntos, `FINOR-UNAMAZ` para UNAMAZ y `CENTRO-V001`… para las vías. Todas las filas llevan `grupo_id = 3`.

## 7. Pendiente

- [x] Visita de campo al museo (4-dic-2026): croquis de la planta baja, pisos, responsables y servicios.
- [x] Averiguar dónde funciona UNAMAZ: UAGRM Montero (FINOR). Falta el edificio y la oficina (`docs/relevamiento-unamaz.pdf`).
- [x] Confirmar quién dirige el museo: Lic. Paula Peña.
- [ ] Lugar exacto del punto de encuentro y croquis de la planta alta (Dirección, Centro de Estudios Cruceños y Cátedra tienen punto aproximado).
- [ ] Vista 360° de la Hemeroteca: no se encontró en el recorrido. Si está en alguna escena, agregar `MUSEO-MH-HEM` a esa zona en `scripts/r360_escenas.py` y volver a correrlo.
- [ ] Al publicar cambios de la app, subir el número `?v=` de los archivos en `web/index.html` para que los navegadores no usen la versión vieja.
- [x] Publicar la app con base de datos en AWS (4-dic-2026): <https://sigmuseo.duckdns.org> (también <https://d7edzqbgiar0g.cloudfront.net>).
- [ ] Después de la evaluación, borrar lo de AWS para que no siga cobrando: `bash infra/aws/eliminar.sh`.
- [ ] Escribir los nombres de los integrantes en el plano (se escriben directamente en la hoja del plano y quedan guardados en el navegador).
