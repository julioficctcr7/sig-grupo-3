-- =============================================================================
-- Datos del grupo Rectorado (3): Museo de Historia (y sus 5 sub-unidades) y UNAMAZ.
-- GENERADO por scripts/generar.py el 2026-12-04 — no editar a mano:
-- se editan datos/geojson/*.geojson y datos/unidad.csv y se vuelve a generar.
--
-- Requisitos: haber ejecutado antes 01_modelo_comun.sql.
-- Se puede ejecutar varias veces: cada fila se identifica por su "codigo"
-- (insert ... on conflict (codigo) do update).
-- Sistema de referencia: WGS84 (EPSG:4326).
-- =============================================================================
set search_path = public, extensions;

begin;
insert into public.sede (codigo, nombre, tipo, municipio, direccion, geom, grupo_id) values
  ('MUSEO', 'Museo de Historia', 'instalacion_externa', 'Santa Cruz de la Sierra', 'Calle Junín #151, a media cuadra de la Plaza 24 de Septiembre', 'SRID=4326;MULTIPOLYGON(((-63.1830377 -17.7828883, -63.1830153 -17.7832183, -63.1832894 -17.7832342, -63.1833137 -17.7828981, -63.1830377 -17.7828883)))'::geometry, 3)
on conflict (codigo) do update set
  nombre = excluded.nombre,
  tipo = excluded.tipo,
  municipio = excluded.municipio,
  direccion = excluded.direccion,
  geom = excluded.geom,
  grupo_id = excluded.grupo_id;

insert into public.sede (codigo, nombre, tipo, municipio, direccion, geom, grupo_id) values
  ('FINOR', 'UAGRM Montero - Facultad Integral del Norte (FINOR)', 'sede_provincial', 'Montero', 'Avenida Circunvalación, Montero (provincia Obispo Santistevan)', 'SRID=4326;MULTIPOLYGON(((-63.2669818 -17.3384626, -63.2673227 -17.337655, -63.2688779 -17.337978, -63.2697491 -17.3382825, -63.2690711 -17.3394302, -63.2669818 -17.3384626)))'::geometry, 3)
on conflict (codigo) do update set
  nombre = excluded.nombre,
  tipo = excluded.tipo,
  municipio = excluded.municipio,
  direccion = excluded.direccion,
  geom = excluded.geom,
  grupo_id = excluded.grupo_id;

insert into public.unidad (codigo, nombre, sigla, alias, tipo, padre_id, responsable, cargo_responsable, descripcion, servicios, correo, web, grupo_id) values
  ('RECTORADO', 'Rectorado', 'RECT', array['Rectorado UAGRM']::text[], 'autoridad', null, 'Dr. Reinerio Vargas Banegas', 'Rector', 'Máxima autoridad ejecutiva de la UAGRM. Fila compartida: la completa el grupo Rectorado (1).', '{}'::text[], null, 'https://www.uagrm.edu.bo/unidades-administrativas/rectorado', null)
on conflict (codigo) do nothing;

insert into public.unidad (codigo, nombre, sigla, alias, tipo, padre_id, responsable, cargo_responsable, descripcion, servicios, correo, web, grupo_id) values
  ('MUSEO', 'Museo de Historia', 'MH', array['Museo de Historia Regional', 'Museo de Historia y Archivo Histórico Regional', 'Museo UAGRM']::text[], 'direccion', (select id from public.unidad where codigo = 'RECTORADO'), 'Lic. Paula Peña Hasbún', 'Directora (confirmado en campo, 4-dic-2026)', 'Unidad de la UAGRM abierta al público desde 1996. Su misión es difundir la historia y la cultura del departamento y del país: preserva, investiga, expone y difunde el patrimonio. Agrupa el Archivo, la Biblioteca y la Hemeroteca históricas, el Centro de Estudios Cruceños y la Cátedra Iberoamericana.', array['Exposiciones permanentes y temporales', 'Cursos, talleres, foros y seminarios', 'Presentación de libros y publicaciones', 'Recorrido virtual']::text[], 'museohistoria@uagrm.edu.bo', 'https://www.uagrm.edu.bo/unidades-administrativas/museo-de-historia', 3)
on conflict (codigo) do update set
  nombre = excluded.nombre,
  sigla = excluded.sigla,
  alias = excluded.alias,
  tipo = excluded.tipo,
  padre_id = excluded.padre_id,
  responsable = excluded.responsable,
  cargo_responsable = excluded.cargo_responsable,
  descripcion = excluded.descripcion,
  servicios = excluded.servicios,
  correo = excluded.correo,
  web = excluded.web,
  grupo_id = excluded.grupo_id;

insert into public.unidad (codigo, nombre, sigla, alias, tipo, padre_id, responsable, cargo_responsable, descripcion, servicios, correo, web, grupo_id) values
  ('UNAMAZ', 'Centro de Estudios Amazónicos', 'UNAMAZ', array['Centros de Estudios Amazónicos', 'Estudios Amazónicos']::text[], 'centro', (select id from public.unidad where codigo = 'RECTORADO'), null, null, 'Promueve la integración y la cooperación de la UAGRM con universidades, centros de investigación y organismos vinculados con la región amazónica, mediante programas y proyectos de investigación. Funciona en la UAGRM de Montero (Facultad Integral del Norte, FINOR), según lo informado en el Museo de Historia el 4-dic-2026; falta confirmar el edificio y la oficina.', array['Programas y proyectos de investigación amazónica', 'Eventos científicos y educativos']::text[], null, 'https://www.uagrm.edu.bo/unidades-administrativas/unamaz', 3)
on conflict (codigo) do update set
  nombre = excluded.nombre,
  sigla = excluded.sigla,
  alias = excluded.alias,
  tipo = excluded.tipo,
  padre_id = excluded.padre_id,
  responsable = excluded.responsable,
  cargo_responsable = excluded.cargo_responsable,
  descripcion = excluded.descripcion,
  servicios = excluded.servicios,
  correo = excluded.correo,
  web = excluded.web,
  grupo_id = excluded.grupo_id;

insert into public.unidad (codigo, nombre, sigla, alias, tipo, padre_id, responsable, cargo_responsable, descripcion, servicios, correo, web, grupo_id) values
  ('MUSEO-AH', 'Archivo Histórico', 'AH', array['Archivo Histórico Regional']::text[], 'departamento', (select id from public.unidad where codigo = 'MUSEO'), 'Lic. Paula Peña Hasbún', 'Directora del Museo, a cargo del Archivo de forma interina: el Archivo está acéfalo (4-dic-2026)', 'Custodia el archivo histórico de Santa Cruz, con documentos desde el siglo XVI hasta el XX.', array['Consulta de documentos históricos']::text[], null, 'https://www.uagrm.edu.bo/unidades-administrativas/archivo-historico', 3)
on conflict (codigo) do update set
  nombre = excluded.nombre,
  sigla = excluded.sigla,
  alias = excluded.alias,
  tipo = excluded.tipo,
  padre_id = excluded.padre_id,
  responsable = excluded.responsable,
  cargo_responsable = excluded.cargo_responsable,
  descripcion = excluded.descripcion,
  servicios = excluded.servicios,
  correo = excluded.correo,
  web = excluded.web,
  grupo_id = excluded.grupo_id;

insert into public.unidad (codigo, nombre, sigla, alias, tipo, padre_id, responsable, cargo_responsable, descripcion, servicios, correo, web, grupo_id) values
  ('MUSEO-BH', 'Biblioteca Histórica', 'BH', '{}'::text[], 'departamento', (select id from public.unidad where codigo = 'MUSEO'), 'Lic. Santos Cabrera', 'Responsable (hoja de campo, 4-dic-2026)', 'Biblioteca con libros desde el siglo XVII, incluida parte de la biblioteca jesuita.', array['Consulta en sala']::text[], null, 'https://www.uagrm.edu.bo/unidades-administrativas/biblioteca-historica', 3)
on conflict (codigo) do update set
  nombre = excluded.nombre,
  sigla = excluded.sigla,
  alias = excluded.alias,
  tipo = excluded.tipo,
  padre_id = excluded.padre_id,
  responsable = excluded.responsable,
  cargo_responsable = excluded.cargo_responsable,
  descripcion = excluded.descripcion,
  servicios = excluded.servicios,
  correo = excluded.correo,
  web = excluded.web,
  grupo_id = excluded.grupo_id;

insert into public.unidad (codigo, nombre, sigla, alias, tipo, padre_id, responsable, cargo_responsable, descripcion, servicios, correo, web, grupo_id) values
  ('MUSEO-HEM', 'Hemeroteca', 'HEM', array['Hemeroteca histórica']::text[], 'departamento', (select id from public.unidad where codigo = 'MUSEO'), 'Lic. Santos Cabrera', 'Responsable (hoja de campo, 4-dic-2026)', 'Hemeroteca histórica de Santa Cruz: periódicos desde la llegada de la imprenta en 1864 (La Estrella del Oriente).', array['Consulta de periódicos históricos']::text[], null, 'https://www.uagrm.edu.bo/unidades-administrativas/hemeroteca', 3)
on conflict (codigo) do update set
  nombre = excluded.nombre,
  sigla = excluded.sigla,
  alias = excluded.alias,
  tipo = excluded.tipo,
  padre_id = excluded.padre_id,
  responsable = excluded.responsable,
  cargo_responsable = excluded.cargo_responsable,
  descripcion = excluded.descripcion,
  servicios = excluded.servicios,
  correo = excluded.correo,
  web = excluded.web,
  grupo_id = excluded.grupo_id;

insert into public.unidad (codigo, nombre, sigla, alias, tipo, padre_id, responsable, cargo_responsable, descripcion, servicios, correo, web, grupo_id) values
  ('MUSEO-CEC', 'Centro de Estudios Cruceños', 'CEC', array['Cátedra de Estudios Cruceños']::text[], 'centro', (select id from public.unidad where codigo = 'MUSEO'), 'Lic. Paula Peña Hasbún', 'A cargo de la Dirección del Museo (hoja de campo, 4-dic-2026)', 'Creado en 2007 en el marco de la Cátedra de Estudios Cruceños. Forma jóvenes investigadores en ciencias sociales y genera conocimiento sobre el departamento; ofrece el Máster en Estudios Cruceños.', array['Investigación', 'Máster en Estudios Cruceños']::text[], null, 'https://www.uagrm.edu.bo/unidades-administrativas/museo-de-historia', 3)
on conflict (codigo) do update set
  nombre = excluded.nombre,
  sigla = excluded.sigla,
  alias = excluded.alias,
  tipo = excluded.tipo,
  padre_id = excluded.padre_id,
  responsable = excluded.responsable,
  cargo_responsable = excluded.cargo_responsable,
  descripcion = excluded.descripcion,
  servicios = excluded.servicios,
  correo = excluded.correo,
  web = excluded.web,
  grupo_id = excluded.grupo_id;

insert into public.unidad (codigo, nombre, sigla, alias, tipo, padre_id, responsable, cargo_responsable, descripcion, servicios, correo, web, grupo_id) values
  ('MUSEO-CIHP', 'Cátedra Iberoamericana de Historia y Política', 'CIHP', array['Cátedra Iberoamericana', 'UAGRM - Universidad Complutense']::text[], 'instituto', (select id from public.unidad where codigo = 'MUSEO'), 'Lic. Paula Peña Hasbún', 'A cargo de la Dirección del Museo (hoja de campo, 4-dic-2026)', 'Cátedra conjunta de la UAGRM y la Universidad Complutense de Madrid, dependiente del Museo de Historia.', array['Investigación']::text[], null, 'https://www.uagrm.edu.bo/unidades-administrativas/catedra-iberoamericana-de-historia-y-politica', 3)
on conflict (codigo) do update set
  nombre = excluded.nombre,
  sigla = excluded.sigla,
  alias = excluded.alias,
  tipo = excluded.tipo,
  padre_id = excluded.padre_id,
  responsable = excluded.responsable,
  cargo_responsable = excluded.cargo_responsable,
  descripcion = excluded.descripcion,
  servicios = excluded.servicios,
  correo = excluded.correo,
  web = excluded.web,
  grupo_id = excluded.grupo_id;

insert into public.edificio (codigo, nombre, alias, sede_id, uso, pisos, ascensor, descripcion, geom, grupo_id) values
  ('MUSEO-MH', 'Casona del Museo de Historia', array['Museo de Historia', 'Museo de Historia Regional', 'Casa Gutiérrez Jiménez']::text[], (select id from public.sede where codigo = 'MUSEO'), 'mixto', 2, null, 'Casona de estilo Art Nouveau construida en la segunda década del siglo XX por la familia Gutiérrez Jiménez. Fue Contraloría Departamental y Unidad Sanitaria; el Estado la cedió a la UAGRM (D.S. 21499, 1986) para el Museo Regional y Archivo Histórico. Declarada Patrimonio Histórico Cultural (Ley N° 414, 2013). Está junto al Paraninfo Universitario. Relevamiento de campo (4-dic-2026): dos plantas. En la planta baja hay un patio principal y un patio trasero (de cemento, con plantas en macetas), salas de exposición, un teatro con dos camarines (hoy se usa como sala de reuniones y conferencias), el Archivo, la Biblioteca y la Hemeroteca, dos baños, tres depósitos y las gradas a la planta alta; la Dirección funciona en el primer piso. No tiene extintores, botiquín, salida de emergencia ni bebedero.', 'SRID=4326;MULTIPOLYGON(((-63.1830377 -17.7828883, -63.1830153 -17.7832183, -63.1832894 -17.7832342, -63.1833137 -17.7828981, -63.1830377 -17.7828883)))'::geometry, 3)
on conflict (codigo) do update set
  nombre = excluded.nombre,
  alias = excluded.alias,
  sede_id = excluded.sede_id,
  uso = excluded.uso,
  pisos = excluded.pisos,
  ascensor = excluded.ascensor,
  descripcion = excluded.descripcion,
  geom = excluded.geom,
  grupo_id = excluded.grupo_id;

insert into public.ambiente (codigo, nombre, alias, tipo_ambiente_id, unidad_id, edificio_id, sede_id, piso, referencia, encargado, telefono, horario, servicios, descripcion, verificado_en, geom, grupo_id) values
  ('MUSEO-MH-DIR', 'Dirección del Museo de Historia', array['Museo de Historia', 'Dirección del Museo']::text[], (select id from public.tipo_ambiente where codigo = 'OFICINA'), (select id from public.unidad where codigo = 'MUSEO'), (select id from public.edificio where codigo = 'MUSEO-MH'), null, 1, 'Primer piso (planta alta), confirmado en campo el 4-dic-2026. Punto aproximado: no se dibujó el croquis de la planta alta. Se sube por las gradas del fondo, a la izquierda.', 'Lic. Paula Peña Hasbún', '3346220', null, array['Información al visitante', 'Atención de solicitudes']::text[], 'Oficina de la dirección del Museo de Historia (dependiente del Rectorado).', null, 'SRID=4326;POINT(-63.1832396 -17.7829587)'::geometry, 3),
  ('MUSEO-MH-AH', 'Archivo Histórico', array['Archivo Histórico Regional']::text[], (select id from public.tipo_ambiente where codigo = 'OFICINA'), (select id from public.unidad where codigo = 'MUSEO-AH'), (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, 'Planta baja, en el bloque entre el patio principal y el patio trasero (croquis de campo). La hoja de campo anota «los 2 pisos divididos».', 'Lic. Paula Peña Hasbún (interina)', null, null, array['Consulta de documentos históricos']::text[], null, '2026-12-04', 'SRID=4326;POINT(-63.1831601 -17.7830848)'::geometry, 3),
  ('MUSEO-MH-BH', 'Biblioteca Histórica', '{}'::text[], (select id from public.tipo_ambiente where codigo = 'BIBLIOTECA'), (select id from public.unidad where codigo = 'MUSEO-BH'), (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, 'Planta baja, ala oeste (a la derecha al entrar), frente al Archivo (croquis de campo).', 'Lic. Santos Cabrera', null, null, array['Consulta en sala']::text[], null, '2026-12-04', 'SRID=4326;POINT(-63.1832644 -17.783101)'::geometry, 3),
  ('MUSEO-MH-HEM', 'Hemeroteca', array['Hemeroteca histórica']::text[], (select id from public.tipo_ambiente where codigo = 'BIBLIOTECA'), (select id from public.unidad where codigo = 'MUSEO-HEM'), (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, 'Planta baja, ala este (a la izquierda al entrar): ocupa dos ambientes, el que está frente al Archivo y el contiguo hacia el fondo (croquis de campo). La hoja de campo anota «los 2 pisos divididos».', 'Lic. Santos Cabrera', null, null, array['Consulta de periódicos históricos']::text[], null, '2026-12-04', 'SRID=4326;POINT(-63.1830583 -17.7830946)'::geometry, 3),
  ('MUSEO-MH-CEC', 'Centro de Estudios Cruceños', array['CEC']::text[], (select id from public.tipo_ambiente where codigo = 'INVESTIGACION'), (select id from public.unidad where codigo = 'MUSEO-CEC'), (select id from public.edificio where codigo = 'MUSEO-MH'), null, 1, 'Funciona en la Dirección del Museo, primer piso (hoja de campo del 4-dic-2026). Punto aproximado.', 'Lic. Paula Peña Hasbún', null, null, array['Investigación', 'Máster en Estudios Cruceños']::text[], null, null, 'SRID=4326;POINT(-63.183216 -17.7829587)'::geometry, 3),
  ('MUSEO-MH-CIHP', 'Cátedra Iberoamericana de Historia y Política', array['Cátedra Iberoamericana', 'UAGRM - Universidad Complutense']::text[], (select id from public.tipo_ambiente where codigo = 'INVESTIGACION'), (select id from public.unidad where codigo = 'MUSEO-CIHP'), (select id from public.edificio where codigo = 'MUSEO-MH'), null, 1, 'Funciona en la Dirección del Museo, primer piso (hoja de campo del 4-dic-2026). Punto aproximado.', 'Lic. Paula Peña Hasbún', null, null, array['Investigación']::text[], null, null, 'SRID=4326;POINT(-63.1832632 -17.7829587)'::geometry, 3),
  ('MUSEO-MH-SGRM', 'Sala Gabriel René Moreno', array['Vida y obra de Gabriel René Moreno']::text[], (select id from public.tipo_ambiente where codigo = 'EXTENSION'), (select id from public.unidad where codigo = 'MUSEO'), (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, 'Planta baja, sobre la Calle Junín, a la izquierda del ingreso (croquis de campo: «GRM Exp»).', null, null, null, array['Exposición permanente']::text[], 'Sala de exposición «Vida y obra de Gabriel René Moreno». Nombre confirmado con el recorrido virtual 360° de la web del museo.', '2026-12-04', 'SRID=4326;POINT(-63.1831727 -17.7829251)'::geometry, 3),
  ('MUSEO-MH-SCHI', 'Sala de Cultura Chiquitana', array['Cultura Chiquitana', 'Vivienda chiquitana']::text[], (select id from public.tipo_ambiente where codigo = 'EXTENSION'), (select id from public.unidad where codigo = 'MUSEO'), (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, 'Planta baja, sobre la Calle Junín, a la derecha del ingreso (croquis de campo: «Exp Chi»).', null, null, null, array['Exposición permanente']::text[], 'Sala de exposición sobre la cultura chiquitana. Nombre confirmado con el recorrido virtual 360° de la web del museo.', '2026-12-04', 'SRID=4326;POINT(-63.1832769 -17.7829266)'::geometry, 3),
  ('MUSEO-MH-SEXP1', 'Sala de exposiciones 1 (ala oeste)', '{}'::text[], (select id from public.tipo_ambiente where codigo = 'EXTENSION'), (select id from public.unidad where codigo = 'MUSEO'), (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, 'Planta baja, ala oeste, junto al patio principal (croquis de campo: «Exp»).', null, null, null, array['Exposición']::text[], 'En el recorrido virtual figuran también Pueblos indígenas de Santa Cruz, Historia de Santa Cruz, Santa Cruz de antaño (Armando Jordán) y Arqueología en Santa Cruz: falta confirmar si alguna está en esta sala o en la planta alta.', '2026-12-04', 'SRID=4326;POINT(-63.1832793 -17.7830347)'::geometry, 3),
  ('MUSEO-MH-SEXP2', 'Sala de exposiciones 2 (ala oeste)', '{}'::text[], (select id from public.tipo_ambiente where codigo = 'EXTENSION'), (select id from public.unidad where codigo = 'MUSEO'), (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, 'Planta baja, ala oeste, junto al patio principal, hacia la calle (croquis de campo: «Exp»).', null, null, null, array['Exposición']::text[], 'En el recorrido virtual figuran también Pueblos indígenas de Santa Cruz, Historia de Santa Cruz, Santa Cruz de antaño (Armando Jordán) y Arqueología en Santa Cruz: falta confirmar si alguna está en esta sala o en la planta alta.', '2026-12-04', 'SRID=4326;POINT(-63.1832826 -17.7829876)'::geometry, 3),
  ('MUSEO-MH-TEATRO', 'Teatro', array['Sala de reuniones', 'Sala de conferencias']::text[], (select id from public.tipo_ambiente where codigo = 'AUDITORIO'), (select id from public.unidad where codigo = 'MUSEO'), (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, 'Planta baja, esquina sobre la Calle Junín, a la izquierda al entrar (croquis de campo).', null, null, null, array['Reuniones', 'Conferencias y actos']::text[], 'Teatro con dos camarines contiguos. Como la casona funciona como museo, hoy se usa como sala de reuniones y conferencias.', '2026-12-04', 'SRID=4326;POINT(-63.1830655 -17.782948)'::geometry, 3),
  ('FINOR-UNAMAZ', 'Centro de Estudios Amazónicos (UNAMAZ)', array['UNAMAZ', 'Centros de Estudios Amazónicos']::text[], (select id from public.tipo_ambiente where codigo = 'INVESTIGACION'), (select id from public.unidad where codigo = 'UNAMAZ'), null, (select id from public.sede where codigo = 'FINOR'), null, 'Campus de la UAGRM en Montero (FINOR), según lo informado en el Museo de Historia el 4-dic-2026. Punto aproximado en el edificio principal de la FINOR (OpenStreetMap): falta confirmar el edificio y la oficina.', null, null, null, array['Programas y proyectos de investigación amazónica', 'Eventos científicos y educativos']::text[], null, null, 'SRID=4326;POINT(-63.2687896 -17.338476)'::geometry, 3)
on conflict (codigo) do update set
  nombre = excluded.nombre,
  alias = excluded.alias,
  tipo_ambiente_id = excluded.tipo_ambiente_id,
  unidad_id = excluded.unidad_id,
  edificio_id = excluded.edificio_id,
  sede_id = excluded.sede_id,
  piso = excluded.piso,
  referencia = excluded.referencia,
  encargado = excluded.encargado,
  telefono = excluded.telefono,
  horario = excluded.horario,
  servicios = excluded.servicios,
  descripcion = excluded.descripcion,
  verificado_en = excluded.verificado_en,
  geom = excluded.geom,
  grupo_id = excluded.grupo_id;

insert into public.punto_interes (codigo, tipo_punto_id, nombre, edificio_id, sede_id, piso, accesible, nota, extintor_agente, extintor_kg, extintor_vence, verificado_en, geom, grupo_id) values
  ('MUSEO-MH-ENT01', (select id from public.tipo_punto where codigo = 'ENTRADA'), 'Ingreso principal (Calle Junín)', (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, null, 'Ingreso desde la Calle Junín, a la derecha del centro de la fachada mirando desde la calle (croquis de campo, 4-dic-2026).', null, null, null, '2026-12-04', 'SRID=4326;POINT(-63.1832269 -17.782897)'::geometry, 3),
  ('MUSEO-MH-WC01', (select id from public.tipo_punto where codigo = 'SANITARIO'), 'Baño', (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, null, 'Ala este, al fondo, junto al patio trasero. La hoja de campo indica baño de varones y de mujeres; el croquis no dice cuál es cuál.', null, null, null, '2026-12-04', 'SRID=4326;POINT(-63.1830483 -17.7831786)'::geometry, 3),
  ('MUSEO-MH-WC02', (select id from public.tipo_punto where codigo = 'SANITARIO'), 'Baño', (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, null, 'Ala este, al fondo, junto al patio trasero. La hoja de campo indica baño de varones y de mujeres; el croquis no dice cuál es cuál.', null, null, null, '2026-12-04', 'SRID=4326;POINT(-63.1830499 -17.7831554)'::geometry, 3),
  ('MUSEO-MH-GRA01', (select id from public.tipo_punto where codigo = 'GRADAS'), 'Gradas a la planta alta', (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, null, 'Esquina sureste: al fondo, a la izquierda al entrar (croquis de campo).', null, null, null, '2026-12-04', 'SRID=4326;POINT(-63.1830526 -17.7832075)'::geometry, 3),
  ('MUSEO-MH-PE01', (select id from public.tipo_punto where codigo = 'PUNTO_ENCUENTRO'), 'Punto de encuentro', (select id from public.edificio where codigo = 'MUSEO-MH'), null, 0, null, 'En el centro del patio principal, según lo recordado en la visita (por confirmar).', null, null, null, null, 'SRID=4326;POINT(-63.1831649 -17.783016)'::geometry, 3)
on conflict (codigo) do update set
  tipo_punto_id = excluded.tipo_punto_id,
  nombre = excluded.nombre,
  edificio_id = excluded.edificio_id,
  sede_id = excluded.sede_id,
  piso = excluded.piso,
  accesible = excluded.accesible,
  nota = excluded.nota,
  extintor_agente = excluded.extintor_agente,
  extintor_kg = excluded.extintor_kg,
  extintor_vence = excluded.extintor_vence,
  verificado_en = excluded.verificado_en,
  geom = excluded.geom,
  grupo_id = excluded.grupo_id;

insert into public.area (codigo, tipo_area_id, nombre, sede_id, unidad_id, material, capacidad, acceso, nota, verificado_en, geom, grupo_id) values
  ('CENTRO-PLAZA01', (select id from public.tipo_area where codigo = 'PLAZA'), 'Plaza 24 de Septiembre', null, null, null, null, 'publico', 'Plaza principal (espacio municipal). Se incluye como referencia: el Museo está a media cuadra.', null, 'SRID=4326;MULTIPOLYGON(((-63.1825506 -17.7838814, -63.182647 -17.7827709, -63.1820209 -17.782737, -63.1817156 -17.7827188, -63.1816788 -17.7826918, -63.181588 -17.7837859, -63.1816869 -17.7837939, -63.1817704 -17.7838008, -63.1818595 -17.7838081, -63.1819584 -17.7838161, -63.1819872 -17.7838178, -63.1820291 -17.7838204, -63.1825193 -17.7838582, -63.1825506 -17.7838814)))'::geometry, 3),
  ('MUSEO-MH-PATIO01', (select id from public.tipo_area where codigo = 'PLAZA'), 'Patio principal', null, (select id from public.unidad where codigo = 'MUSEO'), 'cemento', null, 'publico', 'Patio interior de la casona, de cemento con plantas en macetas. El catálogo común no tiene «patio»: se clasifica como plaza (espacio abierto). Contorno según el croquis de campo.', '2026-12-04', 'SRID=4326;MULTIPOLYGON(((-63.1830964 -17.7830456, -63.1832289 -17.7830517, -63.1832338 -17.7829826, -63.1831011 -17.7829771, -63.1830964 -17.7830456)))'::geometry, 3),
  ('MUSEO-MH-PATIO02', (select id from public.tipo_area where codigo = 'PLAZA'), 'Patio trasero', null, (select id from public.unidad where codigo = 'MUSEO'), 'cemento', null, 'publico', 'Patio interior de la casona, de cemento con plantas en macetas. El catálogo común no tiene «patio»: se clasifica como plaza (espacio abierto). Contorno según el croquis de campo.', '2026-12-04', 'SRID=4326;MULTIPOLYGON(((-63.1830929 -17.7831803, -63.1832192 -17.7831873, -63.1832229 -17.7831357, -63.1830964 -17.7831291, -63.1830929 -17.7831803)))'::geometry, 3)
on conflict (codigo) do update set
  tipo_area_id = excluded.tipo_area_id,
  nombre = excluded.nombre,
  sede_id = excluded.sede_id,
  unidad_id = excluded.unidad_id,
  material = excluded.material,
  capacidad = excluded.capacidad,
  acceso = excluded.acceso,
  nota = excluded.nota,
  verificado_en = excluded.verificado_en,
  geom = excluded.geom,
  grupo_id = excluded.grupo_id;

insert into public.via (codigo, tipo_via_id, nombre, sede_id, superficie, techado, accesible, verificado_en, geom, grupo_id) values
  ('CENTRO-V001', (select id from public.tipo_via where codigo = 'CALLE'), 'Calle Junín (Libertad - 21 de Mayo)', null, null, null, null, null, 'SRID=4326;LINESTRING(-63.1826923 -17.7828082, -63.1827515 -17.7828098, -63.1837655 -17.7828752)'::geometry, 3),
  ('CENTRO-V002', (select id from public.tipo_via where codigo = 'CALLE'), 'Calle Libertad (Junín - Ayacucho)', null, null, null, null, null, 'SRID=4326;LINESTRING(-63.1826923 -17.7828082, -63.1826881 -17.7828557, -63.182608 -17.7837639, -63.1826029 -17.7838279)'::geometry, 3),
  ('CENTRO-V003', (select id from public.tipo_via where codigo = 'ACERA'), 'Acera de la Calle Junín (esquina Libertad - puerta del Museo)', null, null, null, null, null, 'SRID=4326;LINESTRING(-63.1827254 -17.7828683, -63.1832269 -17.782886)'::geometry, 3),
  ('CENTRO-V004', (select id from public.tipo_via where codigo = 'ACERA'), 'Acera de la Calle Junín (puerta del Museo - esquina oeste)', null, null, null, null, null, 'SRID=4326;LINESTRING(-63.1832269 -17.782886, -63.1833198 -17.7828893)'::geometry, 3),
  ('CENTRO-V005', (select id from public.tipo_via where codigo = 'ACERA'), 'Cruce peatonal de la Calle Libertad', null, null, null, null, null, 'SRID=4326;LINESTRING(-63.1826386 -17.7828683, -63.1827254 -17.7828683)'::geometry, 3),
  ('CENTRO-V006', (select id from public.tipo_via where codigo = 'SENDERO'), 'Ingreso a la plaza por la esquina Junín / Libertad', null, null, null, null, null, 'SRID=4326;LINESTRING(-63.1825831 -17.7828784, -63.1826386 -17.7828683)'::geometry, 3),
  ('CENTRO-V007', (select id from public.tipo_via where codigo = 'SENDERO'), 'Sendero diagonal de la Plaza 24 de Septiembre', null, null, null, null, null, 'SRID=4326;LINESTRING(-63.1822133 -17.7831706, -63.1823302 -17.7830783, -63.1824352 -17.7829952, -63.1825831 -17.7828784)'::geometry, 3)
on conflict (codigo) do update set
  tipo_via_id = excluded.tipo_via_id,
  nombre = excluded.nombre,
  sede_id = excluded.sede_id,
  superficie = excluded.superficie,
  techado = excluded.techado,
  accesible = excluded.accesible,
  verificado_en = excluded.verificado_en,
  geom = excluded.geom,
  grupo_id = excluded.grupo_id;

commit;

-- Comprobación rápida (debería listar lo cargado por el grupo 3):
-- select 'ambiente' capa, count(*) from ambiente where grupo_id = 3
-- union all select 'punto_interes', count(*) from punto_interes where grupo_id = 3
-- union all select 'via', count(*) from via where grupo_id = 3;
