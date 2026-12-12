# 03. Contrato de la API

API REST en `apps/api`. Es lo único que toca la base de datos. Base: `https://api.andavibe.com/v1`.

## Convenciones

| Tema | Regla |
| --- | --- |
| Versión | Prefijo `/v1` en todas las rutas |
| Ciudad | En la ruta: `/v1/{city}/...`, donde `{city}` es el slug del tenant. Una ciudad inexistente, en borrador o pausada responde 404 |
| Idioma | `?locale=es` o `?locale=en`. Por defecto, el de la ciudad |
| Formato | JSON, campos en `camelCase` |
| Fechas | ISO 8601 en UTC |
| Coordenadas | `{ "lat": 3.4516, "lng": -76.532 }` |
| Paginación | `?limit=20&cursor=...`. Máximo 50 por página |
| Autenticación | Cookie de sesión `httpOnly`. Sin tokens en `localStorage` |
| Escrituras | Exigen encabezado `X-CSRF-Token` y `Origin` permitido |

### Respuestas

Éxito de un recurso:

```json
{ "data": { "id": "...", "slug": "cristo-rey" } }
```

Éxito de una lista:

```json
{ "data": [], "page": { "nextCursor": null, "limit": 20 } }
```

Error, siempre con la misma forma:

```json
{ "error": { "code": "validation_failed", "message": "Datos inválidos", "details": [] } }
```

| Estado | `code` | Cuándo |
| --- | --- | --- |
| 400 | `validation_failed` | La entrada no cumple el esquema |
| 401 | `unauthenticated` | No hay sesión válida |
| 401 | `mfa_required` | La sesión es de admin, editor o superadmin y todavía no validó el doble factor (D-037) |
| 403 | `forbidden` | Hay sesión pero no permiso |
| 403 | `csrf_failed` | Escritura sin token CSRF válido o con `Origin` no permitido (D-030) |
| 404 | `not_found` | No existe, o existe en otra ciudad |
| 409 | `conflict` | Slug repetido o estado inválido. Toda violación de una restricción única de la base (`23505`) que ningún módulo maneje antes responde así, nunca 500, y sin nombrar la restricción |
| 413 | `payload_too_large` | El cuerpo pasa de 16 KB |
| 422 | `not_publishable` | Falta algo para publicar; `details` dice qué, por ejemplo `{ "path": "translations.en.summary", "code": "required" }` o `{ "path": "media.cover", "code": "real_photo_required" }` |
| 429 | `rate_limited` | Superó el tope de peticiones |
| 500 | `internal_error` | Error inesperado. Nunca expone detalles internos |
| 503 | `unavailable` | `/readyz`: la base o Redis no responden |

Un recurso de otra ciudad responde 404, no 403, para no revelar que existe.

`message` es para quien desarrolla y va en español. Web y admin muestran su propio texto, en el idioma del usuario, según el `code`; nunca muestran `message`.

### Orden de los middlewares

1. Cabeceras de seguridad y CORS
2. Identificador de petición y log
3. Tope de peticiones por IP: el del panel en `/v1/{city}/admin` y `/v1/admin`, el público en el resto de `/v1` (D-042)
4. Resolución de ciudad (`{city}` a `tenant_id`)
5. Sesión
6. CSRF, en escrituras
7. En el panel: tope por usuario y doble factor (D-037)
8. Permiso de rol sobre el recurso
9. Validación con Zod
10. Controlador, dentro de `withTenant`
11. Manejo de errores

El tope por IP corre antes de buscar la sesión: una cookie inventada obliga a consultar la base, y así una IP que manda muchas recibe 429 sin llegar a ella.

### Listas de campos

Cada recurso tiene dos esquemas en `packages/shared`: uno de entrada por rol y uno de salida. La API solo acepta los campos del esquema de entrada y solo devuelve los del de salida. Campos como `tenantId`, `status`, `role`, `isSuperadmin` o `createdBy` nunca se aceptan desde un formulario; cambian solo por su propio endpoint. Las escrituras que no llevan cuerpo, como publicar, firmar una subida o cerrar sesión, validan un cuerpo vacío estricto (`emptyBodySchema`): un cuerpo con cualquier campo responde 400 (control 14).

## Endpoints públicos

No requieren sesión. Todos se pueden guardar en caché.

| Método | Ruta | Qué hace |
| --- | --- | --- |
| GET | `/v1/tenants` | Ciudades activas |
| GET | `/v1/{city}` | Configuración de la ciudad: nombre, idiomas, centro del mapa, tema |
| GET | `/v1/{city}/categories` | Categorías, con `?kind=place\|event`. Cada una trae su `id`, que el panel manda como `categoryId` (D-045) |
| GET | `/v1/{city}/zones` | Zonas de la ciudad, cada una con su `id`, que el panel manda como `zoneId` |
| GET | `/v1/{city}/places` | Lista de lugares publicados |
| GET | `/v1/{city}/places/{slug}` | Ficha de un lugar, con fotos y rutas que lo incluyen. Trae su `id`, que usan favoritos y visitas (D-080) |
| GET | `/v1/{city}/routes` | Rutas publicadas |
| GET | `/v1/{city}/routes/{slug}` | Ruta con sus paradas en orden. Trae su `id` (D-080) |
| GET | `/v1/{city}/events` | Eventos publicados y vigentes |
| GET | `/v1/{city}/events/{slug}` | Detalle de un evento |
| GET | `/v1/{city}/search` | Búsqueda por nombre en lugares, escapadas y rutas; `?q=`. Eventos desde el sprint 6 (D-067) |
| POST | `/v1/{city}/events/submissions` | Formulario "Publica tu evento". Exige captcha. Crea un evento `pending` |
| POST | `/v1/{city}/interactions` | Registra una interacción anónima: `{ targetType, targetId, kind }`, con `targetType` en `place` o `route` (`event` llega en el sprint 6) y `kind` en `view`, `directions` o `share`. Responde 202 con `{ data: { counted: true } }`. Suma en un contador de Redis por ciudad y día, sin usuario ni IP, que un trabajo de la cola vuelca a `interactions_daily` cada 5 minutos (D-082) |

Las respuestas públicas que pasan por Redis llevan la cabecera `X-Cache: HIT` o `X-Cache: MISS`.

Sin `near`, `/places` ordena por icónicos primero y luego por los publicados más recientes. Con `near`, ordena por distancia. Las paradas (`kind = 'stop'`) no salen en el listado, pero `/places/{slug}` muestra su ficha si están publicadas.

Filtros de `/places`:

| Parámetro | Valores |
| --- | --- |
| `kind` | `place` (por defecto) o `getaway` |
| `category` | slug de categoría |
| `zone` | slug de zona |
| `iconic` | `true` o `false` |
| `free` | `true` o `false` |
| `near` | `lat,lng`; ordena por distancia |
| `radius` | metros, máximo 50.000; requiere `near` |

`/search` recibe `q` (de 2 a 80 caracteres), `locale` y `limit` (por defecto 20, máximo 50), sin paginación por cursor. Busca en el idioma pedido y en el de la ciudad, por parte del nombre o por parecido de palabra con `pg_trgm`, y ordena por parecido. Cada resultado trae `type` (`place` o `route`), `slug`, `kind` de los lugares, `name`, `summary`, `cover` y `fallback`. No pasa por Redis y tiene su propio tope (ver Topes de peticiones). Se construyó en el sprint 4: el contrato lo listaba desde el sprint 1, pero ningún sprint lo tenía como tarea.

Filtros de `/events`: `from`, `to` (fechas), `category`, `free`. Sin fechas, devuelve desde hoy hasta 30 días.

## Autenticación y cuenta

| Método | Ruta | Qué hace |
| --- | --- | --- |
| POST | `/v1/auth/register` | Crea cuenta con correo y contraseña: `{ email, password, name, locale, captchaToken }`. Exige captcha (D-078) |
| POST | `/v1/auth/login` | Inicia sesión. Tope por IP y por cuenta |
| POST | `/v1/auth/logout` | Cierra la sesión actual |
| GET | `/v1/auth/google` | Inicia el flujo con Google: `?locale=es&next=/es/cali/lugares/cristo-rey` (D-078) |
| GET | `/v1/auth/google/callback` | Termina el flujo con Google y redirige a la web |
| POST | `/v1/auth/email/verify` | Confirma el correo con un token |
| POST | `/v1/auth/email/resend` | Reenvía el correo de verificación a la cuenta de la sesión. Requiere sesión (D-078) |
| POST | `/v1/auth/password/forgot` | Envía enlace de recuperación: `{ email, locale?, captchaToken }`. Exige captcha. Responde igual exista o no la cuenta |
| POST | `/v1/auth/password/reset` | Cambia la contraseña con un token |
| POST | `/v1/auth/invite/accept` | Acepta una invitación al equipo: `{ token, name, password }`. Fija nombre y contraseña, marca el correo como verificado y responde 204 (D-054). Un enlace que no sirve responde 400 en `body.token` con `invalid_token`, `token_used` o `token_expired` (D-059) |
| POST | `/v1/auth/2fa/setup` | Genera el secreto de doble factor, si la cuenta aún no lo tiene activo |
| POST | `/v1/auth/2fa/verify` | Activa o valida el doble factor con un código |
| GET | `/v1/auth/csrf` | Entrega el token CSRF |
| GET | `/v1/me` | Datos del usuario, las ciudades que administra y su estado de doble factor (`mfa`) |
| PATCH | `/v1/me` | Cambia nombre e idioma |
| DELETE | `/v1/me` | Elimina la cuenta y sus datos (D-079) |
| GET | `/v1/{city}/me/favorites` | Favoritos del usuario en la ciudad |
| GET | `/v1/{city}/me/favorites/{type}/{id}` | Si ese destino está guardado: `{ "saved": true }` (D-080) |
| PUT | `/v1/{city}/me/favorites/{type}/{id}` | Guarda un favorito |
| DELETE | `/v1/{city}/me/favorites/{type}/{id}` | Quita un favorito |
| GET | `/v1/{city}/me/visits` | Lugares marcados como "ya fui" |
| GET | `/v1/{city}/me/visits/{placeId}` | Si el lugar está marcado: `{ "visited": true }` (D-080) |
| PUT | `/v1/{city}/me/visits/{placeId}` | Marca "ya fui" |
| DELETE | `/v1/{city}/me/visits/{placeId}` | Desmarca |

Respuestas de autenticación:

- `POST /v1/auth/login` devuelve los mismos datos que `GET /v1/me` y deja la cookie de sesión. Correo desconocido, contraseña errada y cuenta deshabilitada responden el mismo 401, después del mismo trabajo.
- Los fallos se cuentan en tres niveles (D-034): la pareja IP y cuenta (5 en 15 minutos), la IP (20 en 15 minutos) y la cuenta desde cualquier IP (50 por hora). Pasado un tope responde 429 con `Retry-After`. En los dos primeros niveles cada bloqueo nuevo dura el doble que el anterior, hasta 32 veces la ventana; el de cuenta dura siempre 15 minutos. Así nadie puede dejar a otra persona fuera de su cuenta desde una IP distinta. Un inicio correcto borra los fallos de la pareja y de la cuenta.
- `POST /v1/auth/password/forgot` responde siempre 202 con el mismo cuerpo, exista o no la cuenta, y envía el correo después de responder. A la misma cuenta llegan como máximo 3 correos por hora.
- `POST /v1/auth/logout`, `/password/reset`, `/email/verify` e `/invite/accept` responden 204. Un token inválido, usado o vencido responde 400 con `details: [{ "path": "body.token", "code": "invalid_token" }]`.
- Captcha (D-081): `register` y `password/forgot` revisan `captchaToken` con Cloudflare Turnstile antes de todo lo demás. Un token ausente o que Turnstile rechaza responde 400 con `details: [{ "path": "body.captchaToken", "code": "invalid_captcha" }]`.
- `POST /v1/auth/register` responde 201 con los mismos datos que `GET /v1/me`, deja la cookie de una sesión de usuario público y envía el correo de verificación después de responder. La cuenta se usa de una vez, sin esperar la verificación. Un correo ya registrado responde 409 con `details: [{ "path": "body.email", "code": "email_taken" }]` (D-078).
- `POST /v1/auth/email/resend` responde 202 `{ "sent": true }` y envía el correo después de responder. Si el correo ya está verificado responde 409 `conflict`. A la misma cuenta llegan como máximo 3 correos de verificación por hora; pasado el tope, el mismo 202 sin enviar nada.
- `GET /v1/auth/google` guarda en Redis, por 10 minutos, el `state`, el verificador PKCE, el idioma y `next`, deja el `state` en una cookie `httpOnly` y redirige a Google. `next` solo se acepta si es una ruta de la web que empieza por `/es/` o `/en/`; si no, se usa el inicio de la ciudad. El callback exige que el `state` de la cookie y el de Google coincidan, cambia el código por los datos del usuario y exige `email_verified`. Si la cuenta de Google ya está vinculada, entra con ella; si el correo ya existe, la vincula; si no, crea la cuenta con el correo verificado. Abre la sesión igual que `login` (con doble factor pendiente si la cuenta lo necesita) y redirige a `{web}{next}`. Cualquier falla redirige a la página de ingresar con `?error=google`. Sin `GOOGLE_CLIENT_ID` el flujo responde 404; en producción las dos variables son obligatorias.
- `PATCH /v1/me` recibe `{ name?, locale? }` y responde como `GET /v1/me`.
- `DELETE /v1/me` recibe un cuerpo vacío, borra la cuenta con sus sesiones, tokens, cuentas de Google, membresías, favoritos y visitas, borra la cookie y responde 204. El superadmin no puede borrarse: 409 con `details: [{ "path": "user", "code": "superadmin" }]`. Quien es el único admin de una ciudad tampoco: 409 con `details: [{ "path": "user", "code": "last_admin" }]` y el nombre de esas ciudades en el mensaje (D-079). Una cuenta del equipo (admin o editor) necesita una sesión que pasó el doble factor; si no, 401 `mfa_required`, como en el panel.
- Favoritos y visitas (D-080): `{type}` es `place` (incluye escapadas) o `route`; `event` llega en el sprint 6. `PUT` y `DELETE` responden 204 y se pueden repetir. `PUT` responde 404 si el destino no está publicado en la ciudad. Las listas traen, de los destinos que siguen publicados, `type`, `id`, `slug`, `kind`, `name`, `summary`, `cover` y `savedAt` (o `visitedAt`), con `?locale=` y paginación por cursor de máximo 50. La consulta corre con `app.user_id` de la sesión, así que un identificador ajeno nunca devuelve ni cambia nada. Guardar por primera vez suma una interacción `save`.

### Sesiones, contraseñas y CSRF

| Tema | Regla |
| --- | --- |
| Sesión de usuario público | 30 días, se renueva con el uso |
| Sesión de quien tiene membresía o es superadmin | Máximo 12 horas; vence tras 2 horas sin uso |
| Cambio de contraseña | Cierra todas las sesiones del usuario |
| Contraseña | De 10 a 128 caracteres; Argon2id |
| Token de recuperación | 1 hora, un solo uso |
| Token de verificación de correo | 24 horas, un solo uso |
| Token de invitación | 72 horas, un solo uso (D-054) |
| CSRF | `GET /v1/auth/csrf` deja una cookie `httpOnly` y devuelve un token firmado. Toda escritura, incluido el inicio de sesión, lo manda en `X-CSRF-Token` con un `Origin` permitido |

Ver D-029 y D-030.

### Doble factor

Obligatorio para quien tiene membresía de admin o editor en alguna ciudad, y para el superadmin (D-037). Código temporal de seis dígitos (TOTP, RFC 6238, SHA-1, pasos de 30 segundos).

1. `POST /v1/auth/login` con la contraseña correcta crea la sesión con `mfa_verified_at` nulo. Esa sesión vence a los 10 minutos si no se valida. La respuesta, igual que `GET /v1/me`, trae `mfa`: `not_required`, `setup_required` (la cuenta no tiene doble factor activo), `verify_required` o `verified`.
2. Si es `setup_required`, `POST /v1/auth/2fa/setup` genera un secreto nuevo, lo guarda cifrado y devuelve `otpauthUri` y `secret` para la app autenticadora. Repetirlo reemplaza el secreto sin confirmar. Si la cuenta ya tiene el doble factor activo responde 409 `conflict`; si la cuenta no lo necesita, 403 `forbidden`.
3. `POST /v1/auth/2fa/verify` con `{ "code": "123456" }` valida el código contra el paso actual, el anterior y el siguiente, con comparación en tiempo constante, y rechaza un paso igual o anterior a `totp_last_step`. Si es válido, activa el doble factor si hacía falta, marca la sesión como verificada, le da la duración de D-029, **cambia el token de la sesión** y responde como `GET /v1/me`. Un código errado o ya usado responde 400 con `details: [{ "path": "body.code", "code": "invalid_code" }]`. Sin secreto configurado responde 409 `conflict`; si la cuenta no necesita doble factor, 403 `forbidden`.
4. Mientras la sesión no esté verificada, todo `/v1/{city}/admin/*` y `/v1/admin/*` responde 401 `mfa_required`. Lo público, `GET /v1/me`, `/v1/auth/2fa/*` y `/v1/auth/logout` siguen funcionando; `DELETE /v1/me` no (D-079).

No hay códigos de recuperación en el piloto. Quien pierda su autenticador pide al dueño correr `pnpm db:reset-2fa <correo>` (ver `packages/db`).

## Administración de ciudad

Prefijo `/v1/{city}/admin`. Exigen sesión con doble factor validado y membresía en esa ciudad. Abren la ciudad en cualquier estado, también en `draft` o `paused`, para poder prepararla antes de activarla (D-050). Los permisos por rol están en `05-permisos.md`. Ninguna respuesta se guarda en caché.

Toda escritura deja una fila en `audit_log` dentro de la misma transacción del cambio, con `recordAudit` de `apps/api/src/lib/audit.ts`: si una de las dos falla, no se guarda ninguna. El autor sale siempre de la sesión. La acción se escribe `{entidad}.{verbo}`, por ejemplo `place.create`, `place.update`, `place.publish`, `place.unpublish`, `place.archive` o `media.create`, y `changes` lleva los campos que llegaron en la petición. Las acciones de superadmin fuera de una ciudad van a `admin_audit_log` con `recordPlatformAudit`.

### Lugares y escapadas

| Método | Ruta | Qué hace |
| --- | --- | --- |
| GET | `/places` | Lista con todos los estados, del cambio más reciente al más viejo; filtros `status`, `kind` y `q` (busca en el nombre en ambos idiomas) |
| POST | `/places` | Crea en borrador y responde 201. `kind` es `place` (por defecto), `getaway` o `stop`, y no cambia después (D-053). Basta el nombre en español; el slug sale de ese nombre, sin tildes, con `-2`, `-3`... si ya existe (D-036). Si otro editor toma el mismo slug al mismo tiempo, se prueba el sufijo siguiente, hasta 10 veces: los dos reciben 201 con slugs distintos |
| GET | `/places/{id}` | Detalle con ambas traducciones, sus fotos y `missing`: lo que falta para publicar |
| PATCH | `/places/{id}` | Edita datos y traducciones; un texto vacío borra el campo. El slug solo cambia si el lugar nunca se publicó; si no, 409. Textos en inglés sin nombre en inglés, 400. En un lugar publicado, un cambio que rompa la regla de publicación responde 422 y no guarda nada |
| POST | `/places/{id}/publish` | Publica, si cumple la regla de publicación de `02-modelo-de-datos.md`; si no, 422 `not_publishable` |
| POST | `/places/{id}/unpublish` | Vuelve a borrador, desde publicado o archivado |
| POST | `/places/{id}/archive` | Archiva, desde borrador o publicado |
| PUT | `/places/{id}/media` | Reemplaza las fotos: `{ "items": [{ "mediaId", "isCover" }] }` en orden, hasta 20, una portada como máximo y solo medios de la ciudad. En un lugar publicado, 422 si deja de cumplir la regla |

Publicar solo se puede desde borrador; las otras transiciones, desde los estados que dice la tabla. Desde otro estado responde 409 `conflict`. Despublicar o archivar un lugar que es parada de una ruta publicada también responde 409 `conflict` (D-052). `published_at` guarda la primera publicación. La regla de publicación depende de `kind`: lugar, escapada o parada (`10-contenido.md`, D-052). `travelMinutes` solo se acepta en escapadas; en otro tipo, 400. Categoría o zona que no existen en el catálogo o en la ciudad responden 400 con `invalid_reference` en el campo. Los permisos son `content.viewDrafts` para leer, `content.edit` para crear, editar y definir fotos, `content.publish` para publicar y despublicar, y `content.archive` para archivar (`permissions.ts`).

### Rutas

| Método | Ruta | Qué hace |
| --- | --- | --- |
| GET | `/routes` | Lista con todos los estados, del cambio más reciente al más viejo; filtros `status` y `q` |
| POST | `/routes` | Crea en borrador y responde 201. Basta el nombre en español; el slug sale como en lugares |
| GET | `/routes/{id}` | Detalle con ambas traducciones, paradas en orden (con su lugar, estado y notas) y `missing` |
| PATCH | `/routes/{id}` | Edita modo, duración, distancia, portada, slug y traducciones, con las mismas reglas de `PATCH /places/{id}` |
| PUT | `/routes/{id}/stops` | Reemplaza la lista ordenada: `{ "items": [{ "placeId", "note": { "es", "en" } }] }`, hasta 30, sin lugares repetidos y solo lugares de la ciudad que no estén archivados. Conserva las filas de las paradas que siguen (D-051). En una ruta publicada, 422 si deja de cumplir la regla |
| POST | `/routes/{id}/publish` | Publica si cumple la regla de `02-modelo-de-datos.md`; si no, 422 `not_publishable` |
| POST | `/routes/{id}/unpublish` | Vuelve a borrador, desde publicada o archivada |
| POST | `/routes/{id}/archive` | Archiva, desde borrador o publicada |

Las transiciones, los permisos, la bitácora (`route.create`, `route.update`, `route.stops`, `route.publish`...) y la invalidación de caché siguen las reglas de lugares.

### Agenda

| Método | Ruta | Qué hace |
| --- | --- | --- |
| GET | `/events` | Lista; filtro `status`. La cola de revisión es `status=pending` |
| POST | `/events` | Crea un evento manual |
| GET | `/events/{id}` | Detalle |
| PATCH | `/events/{id}` | Edita |
| POST | `/events/{id}/approve` | Publica un evento pendiente |
| POST | `/events/{id}/reject` | Rechaza, con motivo |
| POST | `/events/{id}/archive` | Archiva |
| GET | `/event-sources` | Fuentes de agenda |
| POST | `/event-sources` | Agrega una fuente |
| PATCH | `/event-sources/{id}` | Edita o desactiva |
| POST | `/ingest` | Recibe texto o imagen pegados y los encola para extracción |
| GET | `/ingest` | Elementos en proceso y extraídos |
| POST | `/ingest/{id}/convert` | Convierte lo extraído en un evento `pending` |
| POST | `/ingest/{id}/discard` | Descarta |

### Medios

| Método | Ruta | Qué hace |
| --- | --- | --- |
| POST | `/media/sign` | Devuelve la firma para subir directo a Cloudinary, en la carpeta de la ciudad y solo para JPG, PNG y WebP |
| POST | `/media` | Registra la imagen ya subida, con crédito, licencia y tipo (`photo` o `illustration`) |
| GET | `/media` | Biblioteca de la ciudad. Cada imagen dice quién la subió (`createdBy`), para la regla de "propio" del panel |
| PATCH | `/media/{id}` | Edita crédito, licencia, fuente, tipo y texto alternativo; ninguno puede quedar vacío. Permiso `media.edit` |
| DELETE | `/media/{id}` | Borra la fila y luego la imagen en Cloudinary, solo si ningún lugar ni ruta la usa; si no, 409. El editor solo borra las que subió (`media.deleteOwn`, contra `created_by`); admin y superadmin, cualquiera (`media.deleteAny`). Responde 204 |

Reglas de subida (D-038):

- La firma fija la carpeta `andavibe/{city}` y los formatos permitidos (`allowed_formats=jpg,png,webp`). Responde `uploadUrl`, `apiKey`, `timestamp`, `folder`, `allowedFormats` y `signature`; Cloudinary acepta la firma durante una hora.
- Al registrar, la API pide a Cloudinary los datos reales de la imagen; formato, tamaño y medidas nunca salen del navegador. Todo error responde 400 `validation_failed` con `details` en `body.publicId`: `outside_city_folder` si el `publicId` no está en la carpeta de la ciudad, `not_uploaded` si Cloudinary no lo tiene, `unsupported_format` si no es una imagen JPG, PNG o WebP y `file_too_large` si pasa de 10 MB. En los dos últimos casos la API también borra la imagen de Cloudinary.
- Sin crédito, sin licencia o sin texto alternativo en español y en inglés (`altEs`, `altEn`), 400 y no se guarda nada (D-048). Registrar dos veces la misma imagen responde 409.
- Los tres endpoints exigen `media.upload` (`permissions.ts`). `GET /media` lista de la más nueva a la más vieja, con filtro `kind`.

### Ciudad

| Método | Ruta | Qué hace |
| --- | --- | --- |
| GET | `/catalogs` | Lo que necesitan los formularios del panel: categorías de lugar y zonas con su nombre en español, y el centro y el zoom del mapa. También en una ciudad en `draft` (D-058). Permiso `content.viewDrafts` |
| GET | `/dashboard` | Pendientes del tablero: borradores y lugares sin foto real, con su total y los 10 más recientes (D-055). Permiso `dashboard.view` |
| GET | `/zones` | Zonas, con nombre en los dos idiomas |
| POST | `/zones` | Crea una zona: `slug`, `position` y nombre en español e inglés |
| PATCH | `/zones/{id}` | Edita |
| GET | `/members` | Personas con rol en la ciudad |
| POST | `/members` | Invita por correo y asigna rol `admin` o `editor` (D-054). Responde 201 |
| PATCH | `/members/{id}` | Cambia el rol. El propio, 403; el último admin, 409 |
| DELETE | `/members/{id}` | Quita el acceso. El último admin, 409. Responde 204 |
| GET | `/audit` | Bitácora de cambios, de la más nueva a la más vieja, con autor; filtro `entityType` |
| GET | `/stats` | Vistas e interacciones por ficha y por día. Sprint 7 |
| GET | `/settings` | Ajustes actuales, también de una ciudad en `draft` |
| PATCH | `/settings` | Tema, centro del mapa, zoom e idiomas, por `update_tenant_settings` (D-050) |

Las listas de zonas, miembros y catálogos no se paginan y devuelven como máximo 200 elementos (D-062). Zonas usan `zones.manage`, miembros `members.manage`, bitácora `audit.view` y ajustes `settings.manage`. Dar, cambiar o quitar una membresía cierra todas las sesiones de esa persona en la misma transacción (D-054).

## Superadmin

Prefijo `/v1/admin`. Solo para `isSuperadmin`.

| Método | Ruta | Qué hace |
| --- | --- | --- |
| GET | `/tenants` | Todas las ciudades |
| POST | `/tenants` | Crea una ciudad |
| PATCH | `/tenants/{id}` | Edita nombre, zona horaria o estado (`draft`, `active`, `paused`). El slug no cambia |
| GET | `/categories` | Catálogo global, con filtro `kind` |
| POST | `/categories` | Crea una categoría: `kind`, `slug`, `icon`, `position` y nombre en español e inglés |
| PATCH | `/categories/{id}` | Edita; `kind` no cambia |
| GET | `/audit` | Bitácora global, de la más nueva a la más vieja. Sin pantalla en el piloto (D-055) |

`POST /tenants` recibe `slug`, `name`, `timezone`, centro, zoom, idiomas y tema, y crea la ciudad en `draft`, vacía: sin zonas, lugares ni miembros. Un slug reservado (`RESERVED_CITY_SLUGS`) o con formato inválido responde 400; uno que ya existe, 409. La API escribe en `tenants` solo por las funciones de D-050. Crear y editar ciudades y categorías queda en `admin_audit_log`.

## Raíz

| Método | Ruta | Qué hace |
| --- | --- | --- |
| GET | `/` | Nombre del servicio en el formato estándar: `{ "data": { "name": "andavibe-api" } }`. Lleva las cabeceras de seguridad y el tope de lectura pública. Revisada en el sprint 1 (D-021) |

## Salud

| Método | Ruta | Qué hace |
| --- | --- | --- |
| GET | `/healthz` | Responde 200 si el proceso vive |
| GET | `/readyz` | Responde 200 si base y Redis responden |

`/healthz` y `/readyz` no tienen tope de peticiones: la plataforma las consulta para decidir a dónde manda tráfico.

## Invalidación de caché

Cuando se publica, despublica, archiva o edita algo publicado, la API:

1. Invalida en Redis ese recurso y sus listas subiendo la versión de contenido de la ciudad (D-043). Lugares y rutas, en listas y fichas, guardan su caché bajo esa versión, así que un `INCR` deja fuera todas las entradas viejas y estas vencen solas por su TTL. La versión sube después de que la transacción guarda el cambio, nunca antes. Editar un borrador no la sube: no cambia nada público. Editar el crédito, la licencia o el texto alternativo de una foto que usa algún lugar o ruta sí la sube, y expira `{city}:content` en la web (D-075).
   Crear o editar una categoría sube la versión de todas las ciudades, y el catálogo de categorías de cada ciudad también se guarda bajo su versión. La lista pública de ciudades se guarda bajo `platform:cities-version`, que sube al cambiar el nombre o el estado de una ciudad (D-063).
2. Llama a `POST {web}/api/revalidate` con `Authorization: Bearer REVALIDATE_SECRET` y las etiquetas de ciudad que el cambio toca (D-071): `cali:content` para lugares y rutas, `cali:catalogs` para categorías y zonas, `cali:city` para los ajustes y el estado de la ciudad. Cuerpo: `{ "tags": ["cali:content"] }`. La web responde 200, 400 si el cuerpo no cumple el esquema, 401 si el secreto no coincide o 429 después de 30 llamadas en un minuto desde una IP (D-077). Si la web no responde en 3 segundos, la API sigue y lo anota en el log.

## Topes de peticiones

| Grupo | Tope inicial |
| --- | --- |
| Lectura pública | 120 por minuto por IP, en todo `/v1` menos el panel. Las lecturas `GET` del servidor de la web, firmadas con `x-andavibe-web`, no cuentan (D-074) |
| Búsqueda | 30 por minuto por IP |
| Interacciones | 60 por minuto por IP |
| Inicio de sesión, por IP y cuenta | 5 fallos por 15 minutos, con espera creciente (D-034) |
| Inicio de sesión, por IP | 20 fallos por 15 minutos contra cualquier cuenta, con espera creciente |
| Inicio de sesión, por cuenta | 50 fallos por hora desde cualquier IP; bloqueo fijo de 15 minutos |
| Registro | 5 por hora por IP, contados aparte de la recuperación |
| Recuperación y verificación | 5 por hora por IP, sumando `password/forgot`, `password/reset`, `email/verify` y `email/resend` |
| Correos de recuperación | 3 por hora por cuenta; pasado el tope, el mismo 202 sin enviar nada |
| Correos de verificación | 3 por hora por cuenta, contando el del registro; pasado el tope, el mismo 202 sin enviar nada |
| Flujo con Google | Lectura pública; el `state` vence a los 10 minutos y sirve una sola vez |
| Favoritos y visitas | Lectura pública, y 120 escrituras por minuto por usuario |
| Aceptar invitación, por enlace | 5 intentos por hora por token; un token mal formado responde 400 antes (D-059) |
| Aceptar invitación, por IP | 20 enlaces inválidos por hora; los intentos con un enlace válido no cuentan (D-059) |
| Códigos de doble factor | 5 fallos por 15 minutos por cuenta, con espera creciente (D-037) |
| Formulario de eventos | 3 por hora por IP |
| Admin, por IP | 1.200 por minuto por IP, sumando `/v1/{city}/admin` y `/v1/admin`. Corre antes de buscar la sesión y alcanza para una oficina con varios editores (D-042) |
| Admin, por usuario | 300 por minuto por usuario, sumando `/v1/{city}/admin` y `/v1/admin`. Se cuenta después de la sesión, porque necesita al usuario; sin sesión responde 401 sin gastar el tope de nadie |

Son valores de partida; se ajustan con la prueba de carga del sprint 7.
