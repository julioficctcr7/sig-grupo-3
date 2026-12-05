# Lista de campo — Museo de Historia (Rectorado 3)

Calle Junín #151, a media cuadra de la Plaza 24 de Septiembre. Lo que no está publicado en la web y solo se consigue en el lugar.

## 1. Afuera, en la puerta

- [ ] Coordenada GPS **en la puerta principal**. En Google Maps: mantener apretado el punto azul y copiar `lat, lon`. En SW Maps: REC → Record Feature, con Averaging.
- [ ] Foto de la fachada entera y foto de la puerta con el letrero.
- [ ] Número de la puerta (la web dice #151; OpenStreetMap, 177).
- [ ] Entrada: ¿a nivel, con gradas o con rampa? (`ACCESIBLE = S/N`)
- [ ] Horario de atención del letrero.

## 2. En recepción

Presentación: *"Somos estudiantes de Informática, materia SIG. Estamos haciendo el mapa de las oficinas de la U. ¿Nos puede dar un par de datos?"*

Para cada unidad: nombre exacto y sigla, responsable y cargo, **piso**, cómo llegar (referencia), horario, teléfono o interno, correo, servicios al público.

| Código | Unidad | Piso | Responsable / cargo | Horario | Teléfono | Referencia |
|---|---|---|---|---|---|---|
| MUSEO-MH-DIR | Dirección del Museo de Historia | | (¿sigue Paula Peña Hasbún?) | | 3346220 | |
| MUSEO-MH-AH | Archivo Histórico | | | | | |
| MUSEO-MH-BH | Biblioteca Histórica | | | | | |
| MUSEO-MH-HEM | Hemeroteca | | | | | |
| MUSEO-MH-CEC | Centro de Estudios Cruceños | | | | | |
| MUSEO-MH-CIHP | Cátedra Iberoamericana de Historia y Política | | | | | |

- [ ] **UNAMAZ (Centro de Estudios Amazónicos): ¿dónde funciona?** Dirección, edificio, piso, teléfono, responsable.

## 3. Croquis (una hoja por piso, y foto de la hoja)

- [ ] Planta de la casona vista desde arriba: puerta, patio(s), pasillos y qué oficina está en cada lado.
- [ ] Cantidad de pisos **contando la planta baja** y si hay ascensor.
- [ ] ¿El patio es jardín (plantas, césped) o piso de cemento/baldosa?

## 4. Seguridad y servicios (marcarlos en el croquis)

| Qué | Anotar |
|---|---|
| Extintor | Piso, agente (PQS, CO2, agua…), kg y **fecha de vencimiento** de la etiqueta (`2027-03`) |
| Botiquín, salida de emergencia, punto de encuentro | Piso y dónde está |
| Baño | Piso, varones/mujeres, si está adaptado (barras, puerta ancha) |
| Bebedero | Piso y si funciona |
| Gradas / rampa | Dónde y a qué piso llevan |

Pedir permiso antes de tomar fotos adentro.

## Después

Pasar los datos (texto, fotos del croquis y la coordenada de la puerta) para actualizar `datos/geojson/*.geojson` y `datos/unidad.csv`, y volver a ejecutar `python scripts/generar.py`. Cada dato confirmado en campo lleva la fecha en `verificado_en`.
