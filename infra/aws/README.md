# Publicación en AWS

La app y su base de datos publicadas en Amazon Web Services, con https, sin servidores que administrar a mano y con todo descrito como código (CloudFormation). Un solo comando crea todo, lo actualiza o lo borra.

**Publicada en:** <https://sigmuseo.duckdns.org> y <https://d7edzqbgiar0g.cloudfront.net> (la misma app y la misma base). IP fija del servidor: `3.221.241.62`.

## Arquitectura

```text
                 https://dxxxx.cloudfront.net
                              │
                    ┌─────────┴──────────┐
                    │     CloudFront     │  https, http/2 y 3, cabeceras de seguridad,
                    │  (red de entrega)  │  caché en Sudamérica y el resto del mundo
                    └───┬────────────┬───┘
            /* (página) │            │ /rest/* (API; se quita «/rest»)
                        ▼            ▼
        ┌───────────────────┐   ┌───────────────────────────────────────────────┐
        │ S3 (privado)      │   │ EC2 t3.micro · Amazon Linux 2023 · Docker      │
        │ web/  la app y    │   │  ┌──────────────┐    ┌───────────────────────┐ │
        │       las fotos   │   │  │ PostgREST    │───▶│ PostgreSQL 17         │ │
        │ servidor/ (SQL)   │   │  │ :3000 (solo  │    │ PostGIS 3.5           │ │
        │ respaldos/ (30 d) │◀──┼──│ lectura)     │    │ pgRouting 3.7         │ │
        └───────────────────┘   │  └──────────────┘    │ (sin puertos abiertos)│ │
                                │                      └───────────────────────┘ │
                                │  Disco cifrado de 16 GB · copia diaria (7 días) │
                                └───────────────────────────────────────────────┘
```

- **La página** (HTML, JavaScript y las 101 escenas 360°) está en un bucket S3 privado; solo CloudFront puede leerlo (Origin Access Control).
- **La API** es [PostgREST](https://postgrest.org): la misma que usa Supabase, así que la app funciona igual. Expone las funciones del modelo (`rect3_capas`, `buscar`, `rect3_cercanos`, `rect3_dentro_de`, `ruta`) y la lectura de tablas, con el rol `anon`.
- **La base** es la misma imagen probada en local (`pgrouting/pgrouting:17-3.5-3.7.3`). Se carga con `db/01`, `02` y `03` sin cambios; `servidor/00_compat.sql` crea lo que Supabase trae hecho (esquema `extensions`, roles `anon`/`authenticated`, tablas mínimas de `storage`) y `servidor/04_permisos.sql` da permisos de solo lectura a `anon`.
- La app usa la API en el mismo dominio (`/rest`), así que no hay problemas de CORS y todo va por https.
- **Nombre propio (opcional, DuckDNS):** DuckDNS solo apunta a una IP, no a CloudFront. Por eso el nombre apunta a la IP fija del servidor, y ahí un tercer contenedor, `sig-web` ([Caddy](https://caddyserver.com)), atiende https en el 443 con un certificado de Let's Encrypt que pide y renueva solo. `/rest/*` va directo a PostgREST y el resto lo pide a CloudFront, así que la página es la misma.

```text
  https://sigmuseo.duckdns.org ──▶ EC2 :443  Caddy (sig-web) ─┬─ /rest/* ─▶ PostgREST ─▶ PostgreSQL
                                                              └─ /*      ─▶ CloudFront ─▶ S3
```

## Seguridad

| Medida | Cómo |
| --- | --- |
| Nadie puede modificar los datos por internet | La API trabaja con el rol `anon`: solo `select` y `execute`; `insert`, `update` y `delete` están revocados. Encima siguen las políticas RLS del modelo común. Probado: un `POST` o `DELETE` responde *401 permission denied*. |
| La base no está expuesta | El contenedor de PostgreSQL no publica ningún puerto; solo la API lo ve, por la red interna de Docker. |
| Puertos mínimos | El puerto 3000 (API) se abre únicamente a la lista de IPs de CloudFront (`com.amazonaws.global.cloudfront.origin-facing`). Con nombre propio se abren además el 80 (solo para Let's Encrypt y para pasar a https) y el 443 (Caddy). No hay SSH: el puerto 22 está cerrado y se administra con AWS Systems Manager. |
| Contraseñas | Se generan en el servidor la primera vez (`/etc/sig/secretos.env`, solo root) y nunca salen de ahí ni se suben a git. |
| https y cabeceras | CloudFront y Caddy redirigen a https y agregan HSTS, `X-Content-Type-Options`, `X-Frame-Options` y `Referrer-Policy`. El certificado del nombre propio es de Let's Encrypt (90 días, Caddy lo renueva solo). |
| Bucket privado | Bloqueo de acceso público, cifrado, y una política que rechaza conexiones sin TLS. |
| Servidor | IMDSv2 obligatorio, disco cifrado, permisos IAM mínimos (leer `servidor/`, escribir `respaldos/`). |

## Costo aproximado (us-east-1)

| Recurso | US$/mes |
| --- | --- |
| EC2 t3.micro (730 h) | 7,6 |
| IP pública (fija) | 3,7 |
| Disco gp3 de 16 GB | 1,3 |
| Copias del disco (incrementales) | ≈ 0,2 |
| S3 (≈ 35 MB), CloudFront (capa gratuita: 1 TB y 10 millones de pedidos al mes), Systems Manager | ≈ 0 |
| **Total** | **≈ 13** |

Se paga con los créditos de la cuenta. Después de la presentación y la evaluación conviene **borrar todo** (ver abajo) para que no siga cobrando. Recomendado: crear una alerta de presupuesto en la consola (*Billing → Budgets*).

## Desplegar

Requisitos: [AWS CLI v2](https://aws.amazon.com/cli/), Git Bash (viene con Git para Windows) y una sesión iniciada:

```powershell
aws configure set region us-east-1
aws login
```

Después, desde la carpeta del proyecto (en Git Bash, o en PowerShell con `bash`):

```bash
bash infra/aws/desplegar.sh
```

La primera vez tarda unos 15 minutos (CloudFront demora en crearse). Al final muestra la dirección pública, por ejemplo `https://d1234abcd.cloudfront.net`, y prueba que la página y la API respondan. Arriba a la derecha la app debe decir **Base: PostgreSQL en AWS (PostGIS)**.

El script:

1. crea o actualiza la pila `sig-grupo-3` con `plantilla.yaml` (VPC por defecto, en una zona que tenga t3.micro);
2. sube `servidor/*` y `db/01–03` al bucket, espera a que el servidor aparezca en Systems Manager y ejecuta `servidor/instalar.sh` (Docker, base, datos, permisos, API y respaldo diario);
3. sube `web/` con su tipo de contenido y caché, y un `js/config.js` propio de AWS (`REST_URL: '/rest'`); el `config.js` del repositorio no se toca;
4. limpia la caché de CloudFront y prueba la página y la API.

Se puede volver a ejecutar cuando se quiera: no duplica nada.

### Despliegue automático (GitHub Actions)

Cada `git push` a `main` corre `.github/workflows/desplegar.yml`:

1. **probar**: en una máquina de GitHub levanta con Docker la misma base, API y app (`infra/local/levantar.sh`) y corre `infra/probar.sh`; también revisa los scripts y las plantillas (`cfn-lint`). Corre además en cada pull request.
2. **desplegar**: solo si las pruebas pasaron y el cambio está en `main`. Entra a AWS con un token de GitHub de corta duración (OIDC: **no hay claves de AWS guardadas en GitHub**), corre `desplegar.sh` y prueba la app publicada.

El acceso se crea una sola vez, con sesión iniciada:

```bash
bash infra/aws/github.sh
```

y el ARN que muestra se guarda en GitHub: *Settings → Secrets and variables → Actions → New repository secret*, nombre `AWS_ROLE_ARN`.

| Qué crea `github.yaml` | Para qué | Límites |
| --- | --- | --- |
| Proveedor OIDC `token.actions.githubusercontent.com` | AWS confía en los tokens de GitHub Actions | — |
| Rol `sig-grupo-3-github` | Lo asume GitHub Actions | Solo la rama `main` de `julioficctcr7/sig-grupo-3`, reconocido también por los números de dueño y repositorio que GitHub pone en el token (otro repositorio con el mismo nombre no entra). Puede actualizar la pila `sig-grupo-3`, subir `web/` y `servidor/` al bucket, ejecutar comandos solo en el servidor con la etiqueta `Proyecto=sig-grupo-3` y limpiar la caché de CloudFront. No puede borrar la pila, leer los respaldos ni crear usuarios o claves. |
| Rol `sig-grupo-3-cloudformation` | CloudFormation crea o cambia los recursos de la plantilla con él | Solo puede tocar los roles de la app (`sig-grupo-3-Rol…`) y adjuntarles únicamente las dos políticas de AWS que usa la plantilla (no puede darse permisos de administrador). |

Los registros de Actions son públicos (el repositorio es público): `desplegar.sh` muestra solo los últimos 4 dígitos de la cuenta y las contraseñas nunca salen del servidor.

### Nombre propio con DuckDNS

1. En [duckdns.org](https://www.duckdns.org), crear el subdominio y poner en *current ip* la IP fija del servidor (la muestra el script, o en la consola: salida `IpServidor` de la pila). No instalar el actualizador automático de DuckDNS en una computadora: pondría la IP de esa conexión.
2. Desplegar con el nombre (se guarda en la pila; las siguientes veces basta `bash infra/aws/desplegar.sh`):

   ```bash
   DOMINIO=sigmuseo.duckdns.org bash infra/aws/desplegar.sh
   ```

   El script espera hasta 10 minutos a que el nombre apunte al servidor antes de pedir el certificado (Let's Encrypt limita los intentos fallidos) y al final prueba la página y la API en las dos direcciones. Para quitar el nombre: `DOMINIO=quitar bash infra/aws/desplegar.sh`.

## Actualizar los datos

- **Cambios en los archivos** (`datos/geojson`, `datos/unidad.csv`): `python scripts/generar.py` y después `bash infra/aws/desplegar.sh`. Vuelve a cargar `db/02` y `db/03` y sube la página.
- **Cambios hechos en la app** (pestaña Editar → *Exportar SQL*):

  ```bash
  bash infra/aws/ejecutar_sql.sh ~/Downloads/rect3_cambios_AAAAMMDD-HHMM.sql
  ```

  Para que no se pierdan en el próximo despliegue, exportar también el GeoJSON (`rect3_capas.json`) y correr `python scripts/generar.py --importar rect3_capas.json`.
- **Solo la página** (HTML, CSS, JS): `bash infra/aws/desplegar.sh` (lo que no cambió no se vuelve a subir). Recordar subir el `?v=` en `web/index.html`.

## Respaldos

- **Copia del disco completo** todos los días a las 06:00 UTC; se guardan 7 (Data Lifecycle Manager).
- **Copia de la base** (`pg_dump`) todos los días a las 07:00 UTC en `s3://<bucket>/respaldos/`; se borran a los 30 días.

Para restaurar una copia de la base, en *Systems Manager → Run Command* (documento `AWS-RunShellScript`) sobre el servidor:

```bash
aws s3 cp s3://<bucket>/respaldos/sig-AAAA-MM-DD.dump - | docker exec -i sig-db pg_restore -U postgres -d sig --clean --if-exists
```

## Entrar al servidor

No hay SSH. Desde la consola: *EC2 → la instancia `sig-grupo-3-servidor` → Connect → Session Manager*, o con la CLI y el [plugin de Session Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html):

```bash
aws ssm start-session --target <id-del-servidor>
sudo docker logs sig-api          # registro de la API
sudo docker exec -it sig-db psql -U postgres -d sig
```

## Borrar todo

```bash
bash infra/aws/eliminar.sh
```

Pide escribir el nombre de la pila para confirmar. Antes descarga las copias de la base a `respaldos-aws/`; después vacía el bucket, borra la pila (servidor, disco, IP, CloudFront, bucket, permisos), las copias del disco y, al final, el acceso de GitHub Actions (para que un `git push` posterior no vuelva a crear todo). No se puede deshacer. El nombre de DuckDNS queda apuntando a una IP que ya no es nuestra: conviene borrarlo en duckdns.org.

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `plantilla.yaml` | CloudFormation: S3, CloudFront (con la función que quita `/rest`), grupo de seguridad, permisos IAM, EC2, IP fija y copias diarias. Revisado con `cfn-lint`. |
| `desplegar.sh` | Crea o actualiza todo y lo prueba (con `infra/probar.sh`). Lo corre GitHub Actions en cada cambio en `main`. |
| `github.yaml`, `github.sh` | Acceso de GitHub Actions a AWS por OIDC (sin claves), solo para la rama `main`. Se crea una vez. |
| `ejecutar_sql.sh` | Ejecuta un archivo SQL en la base del servidor (por Systems Manager). |
| `eliminar.sh` | Borra todo, con confirmación. |
| `servidor/instalar.sh` | Corre en el servidor: contenedores, carga de la base, permisos, API y respaldo diario. Se probó en local con las mismas imágenes de Docker. |
| `servidor/00_compat.sql` | Lo que Supabase trae hecho y PostgreSQL no (para usar `db/01` sin cambios). |
| `servidor/04_permisos.sql` | Permisos de solo lectura para la API. |
