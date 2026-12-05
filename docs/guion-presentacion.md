# Guion de la presentación — grupo Rectorado (3)

Unos 10 minutos en total. Antes de empezar: app abierta en el navegador en <https://sigmuseo.duckdns.org> (arriba debe decir *Base: PostgreSQL en AWS*; si el nombre fallara, la misma app está en <https://d7edzqbgiar0g.cloudfront.net>), ArcMap con los shapefiles cargados y `db/03_consultas_rect3.sql` a mano. Si falla internet, la app local (`python -m http.server 8642 --directory web`) funciona igual con los datos locales.

## Integrante 1 — Tema y datos (3 min)

1. **Qué nos tocó.** Punto 3: oficinas administrativas del Rectorado. Según la repartición, el Museo de Historia (Calle Junín N.° 151, a media cuadra de la plaza) con sus cinco unidades, y el Centro de Estudios Amazónicos (UNAMAZ).
2. **Sistema de referencia.** Todo en WGS84 (EPSG:4326), como pidió el docente. Las superficies se calculan en metros reales con `geography` sobre el elipsoide, no en grados.
3. **Capas vectoriales** (mostrar la pestaña Capas de la app):

   | Tipo | Capa | Ejemplo |
   | --- | --- | --- |
   | Punto | Oficinas y ambientes | Hemeroteca, Archivo, salas de exposición, teatro |
   | Punto | Entradas, seguridad y servicios | Ingreso, baños, gradas, punto de encuentro |
   | Línea | Senderos, aceras y calles | Acera de la Calle Junín, senderos de la plaza |
   | Polígono | Edificios, sedes, plazas y jardines | Casona del museo, Plaza 24 de Septiembre |

4. **Modelo común.** Usamos el modelo SQL del grupo 2 para que todos los grupos carguen en el mismo formato: códigos únicos (`MUSEO-MH-HEM`), `grupo_id = 3` en cada fila, catálogos de tipos con su color de leyenda.
5. **Fuentes y honestidad de los datos.** Contorno y calles de OpenStreetMap, revisados con imagen satelital. Relevamiento de campo el 4-dic-2026 con croquis de la planta baja; lo confirmado lleva la fecha en `verificado_en` y lo que falta se marca «por confirmar».

## Integrante 2 — Demostración de la app (5 min)

1. **Consulta alfanumérica.** Pestaña Buscar → escribir `hemeroteca`. Responde con texto (unidad, responsable, servicios, horario) y marca el lugar en el mapa. Mostrar que `UNAMAZ` también responde y lleva el mapa hasta Montero (campus de la FINOR, punto aproximado).
2. **Consultas espaciales** (pestaña Consultas):
   - *1 · ¿Qué hay dentro de…?* → la casona: lista las oficinas que caen dentro del polígono.
   - *2 · ¿Qué hay cerca de un punto?* → desde la Plaza 24 de Septiembre con 100 m.
   - *4 · ¿Cómo llego?* → de la plaza a la Hemeroteca: unos 150 m a pie (119 m por la red + el tramo de la puerta a la oficina) por aceras y senderos (algoritmo de Dijkstra; en la base, pgRouting).
   - Abrir *Ver SQL* en una de ellas para mostrar la consulta PostGIS (`st_dwithin`, `st_contains`).
3. **Clasificación y superficies.** *5 · Clasificación de ambientes* (tocar una categoría filtra el mapa) y *6 · Superficies y longitudes* (casona ≈ 1 080 m², plaza ≈ 12 300 m²).
4. **Digitalización en vivo.** Pestaña Editar → *+ Entrada, extintor…* → tocar dentro de la casona. El formulario sugiere el código (`MUSEO-MH-EXT01`), detecta el edificio y valida (por ejemplo, rechaza un punto a más de 10 m del edificio). Guardar → aparece como borrador → *Exportar SQL*.
   - Si hay tiempo: *+ Sendero* desde la acera: el extremo se pega (snapping) a la vía y la corta en dos para que la red quede conectada.
5. **Recorrido virtual 360°.** Abrir la ficha del Archivo Histórico y tocar la foto de cabecera (o *Ver en 360°*): el visor abre en esa sala.
   - Arrastrar para mirar y tocar una flecha para avanzar.
   - Tocar una sala en la tira de abajo, o usar ‹ ›.
   - Botón *Ficha*: los mismos datos de la base (responsable, servicios, piso) junto a la foto. *Ver en el mapa* vuelve al punto.
   - Decir que el visor lo escribimos nosotros, que las fotos son del recorrido del museo, y que lo comparamos con los recorridos del Smithsonian, los Museos Vaticanos y el Rijksmuseum.
6. **Detalles de mapa de campus** (30 s):
   - Tocar una oficina: la ficha se abre en el panel de la izquierda, como en el mapa de la Universidad de Cambridge; el mapa la resalta y no queda tapada. En el celular sale como una hoja desde abajo.
   - **Plano de la planta baja.** Acercar a la casona: aparece el plano arquitectónico con muros, galerías, patios con sus columnas y salas del color de su categoría; al acercar más salen los nombres. Tocar una sala (por ejemplo la Hemeroteca) abre su ficha.
   - Selector *Todos · PB · PA* arriba a la derecha: en *PA* el plano de la planta baja se oculta.
   - *Compartir* en una ficha copia un enlace que abre directo esa oficina.
   - Pestaña Capas → *Metadatos y fuentes*, con el porcentaje de datos verificados en campo.
7. **Plano.** Botón Plano: retícula de coordenadas, norte, escala, leyenda y tabla de infraestructura numerada. *Imprimir / Guardar PDF*.

## Integrante 3 — Base de datos y ArcMap (2 min)

1. **Base de datos en AWS.** PostgreSQL 17 + PostGIS + pgRouting en un servidor EC2 con Docker; la app la lee por una API REST (PostgREST, la misma que usa Supabase) y todo va por https: en `sigmuseo.duckdns.org` con un certificado de Let's Encrypt que el servidor renueva solo (Caddy), y en la dirección de CloudFront. Mostrar el diagrama de `infra/aws/README.md` y, en la app, que el chip dice *Base: PostgreSQL en AWS* y que cada consulta dice *Calculado en PostGIS*. Las consultas de ejemplo están en `db/03_consultas_rect3.sql` (la 6 de superficies y la 10 de ruta).
2. **Seguridad.** La API es de solo lectura (rol `anon`: escribir responde *permission denied*), la base no tiene puertos abiertos, al servidor solo entra CloudFront y no hay SSH. Todo el servidor se crea con un comando (CloudFormation) y se respalda solo cada día.
3. **ArcMap.** Los mismos datos como shapefiles en GCS_WGS_1984, simbolizados por categoría, con el plano de la planta baja (`rect3_plano_pb`) debajo y el layout del plano.
4. **Cierre.** Hallazgo del relevamiento: el museo **no tiene extintores**, botiquín ni salida de emergencia, aunque recibe público. Qué falta: croquis de la planta alta y la oficina exacta de UNAMAZ en Montero. Con la hoja de relevamiento se cargan desde la app en minutos.

## Preguntas probables

| Pregunta | Respuesta corta |
| --- | --- |
| ¿Por qué WGS84 y no UTM 20S? | Lo pidió el docente y es el sistema del GPS y de los mapas web. Para medir, PostGIS convierte a `geography` y calcula en metros sobre el elipsoide. |
| ¿Cómo calculan el área? | En la base, `st_area(geom::geography)`. En el navegador, la fórmula esférica de Chamberlain-Duquette; la diferencia es menor al 0,5 %. |
| ¿Qué es el snapping? | Pegar un vértice nuevo al extremo de otra línea si está a pocos píxeles. Sin eso la red de rutas queda cortada y no se puede calcular el camino. |
| ¿Cómo saben que un punto está dentro del edificio? | Algoritmo del rayo (ray casting) en el navegador; `st_contains` / `st_dwithin` en PostGIS. |
| ¿Qué pasa si alguien de afuera entra a la app? | Solo puede leer: la API trabaja con un rol sin permisos de escritura, y encima están las políticas RLS del modelo. Los cambios los carga el administrador con un script. |
| ¿Por qué AWS y no Supabase? | Para tener la base completa bajo nuestro control (PostgreSQL con PostGIS y pgRouting en nuestro servidor), con https, respaldos diarios e infraestructura como código. La app es la misma: funciona con las dos. |
| ¿Cuánto cuesta? | Unos US$13 al mes (servidor t3.micro, disco, IP); la página y CloudFront entran en la capa gratuita. Se paga con créditos y se borra con un comando al terminar. |
| ¿Dónde está UNAMAZ? | En la UAGRM de Montero (FINOR), según nos informaron en el Museo. El punto es aproximado (edificio principal de la FINOR): falta confirmar la oficina. Por eso el plano encuadra el museo y la tabla lista a UNAMAZ con sus coordenadas. |
| ¿Ustedes hicieron el recorrido 360°? | Las fotos son del recorrido que publica la UAGRM (producción: visitasvirtualesbolivia.com); el proyecto es para el museo. El visor sí es nuestro: un cubo de 6 caras con CSS 3D, sin librerías. Las 101 escenas están agrupadas en 13 salas y enlazadas con la base de datos. |
| ¿En qué se basaron para el diseño? | Comparamos la app con los mapas de campus de Cambridge, Oxford, Toronto, Stanford y PUC Chile (enlace directo, selector de planta, ubicarme, metadatos) y con los recorridos del Smithsonian, Vaticano, Rijksmuseum y Google Arts & Culture (tira de salas, sala anterior/siguiente, ficha junto a la foto). La lista está en el README. |
| ¿De dónde sale el plano de la casona? | Del plano arquitectónico de la planta baja (dibujo CAD). Lo calcamos como rectángulos y lo ubicamos en WGS84 con las cuatro esquinas del predio: las proporciones del dibujo y del predio coinciden (29,3 × 36,5 m). Cada sala queda enlazada con el ambiente de la base que cae adentro; también está como shapefile para ArcMap (`rect3_plano_pb`). |
| ¿Por qué los patios son «Plaza»? | El catálogo común no tiene «patio»; usamos el tipo de espacio abierto más cercano y lo explicamos en la nota. Son de cemento, con plantas en macetas. |
| ¿Cómo se integra con los otros grupos? | Mismo modelo SQL, códigos únicos y `grupo_id` en cada fila: se pueden juntar en una sola base sin choques. |
