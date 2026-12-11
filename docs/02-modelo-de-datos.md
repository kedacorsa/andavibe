# 02. Modelo de datos

PostgreSQL 16 con PostGIS. Una sola base para todas las ciudades. El aislamiento entre ciudades lo garantiza la base con RLS, no solo el código.

## Convenciones

- Tablas en plural y `snake_case`, en inglés.
- Llave primaria `id uuid DEFAULT gen_random_uuid()`.
- `created_at` y `updated_at` en `timestamptz`, siempre. Fechas en UTC; la zona horaria de la ciudad se aplica al mostrar.
- Estados como `text` con `CHECK`, no como tipos `ENUM`, para poder agregar valores sin migraciones riesgosas.
- No se borra contenido: se archiva (`status = 'archived'`). El borrado real es solo para el superadmin.
- Coordenadas en `geography(Point, 4326)`. Ojo: PostGIS guarda longitud primero, latitud después.
- Locales válidos: `es`, `en`.

## Dos tipos de tablas

| Tipo | Lleva `tenant_id` | RLS | Ejemplos |
| --- | --- | --- | --- |
| Globales | No | No | `tenants`, `users`, `sessions`, `categories` |
| De ciudad | Sí, obligatorio | Sí, forzado | `places`, `routes`, `events`, `media`, `memberships` |

## Roles de base de datos

| Rol | Quién lo usa | Permisos |
| --- | --- | --- |
| `andavibe_migrator` | Solo `packages/db` al migrar | Dueño de las tablas |
| `andavibe_app` | `apps/api` en ejecución | `SELECT`, `INSERT`, `UPDATE`, `DELETE` según tabla. Sin `BYPASSRLS`, sin ser dueño, sin DDL |

La API nunca se conecta con el rol de migraciones. Ningún rol tiene `BYPASSRLS`.

Crear roles y las extensiones `postgis`, `citext` y `pg_trgm` exige superusuario, así que no va en las migraciones. En local lo hace el script de inicio de Docker (`packages/db/docker/init.sql`), con contraseñas que solo valen en local. En producción se hace en el proveedor, en el sprint 7. Ver D-016.

## Patrón de aislamiento por ciudad

Toda tabla de ciudad sigue este patrón exacto:

```sql
CREATE TABLE places (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES tenants (id),
  slug       text NOT NULL,
  -- ...columnas propias...
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, slug),
  UNIQUE (tenant_id, id)          -- permite llaves foráneas compuestas
);

ALTER TABLE places ENABLE ROW LEVEL SECURITY;
ALTER TABLE places FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON places
  FOR ALL
  USING      (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
```

La política aplica a todos los roles y `FORCE` la extiende al dueño de la tabla. Por eso los seeds y cualquier script de datos también deben fijar la ciudad; no existe una puerta trasera.

Reglas:

1. **Falla cerrado.** Si `app.tenant_id` no está fijado, la comparación da nulo y la consulta no devuelve ni escribe nada.
2. **Llaves foráneas compuestas** entre tablas de ciudad: `FOREIGN KEY (tenant_id, place_id) REFERENCES places (tenant_id, id)`. Así una fila de una ciudad no puede apuntar a otra.
3. **Slugs únicos por ciudad**, nunca globales.
4. **Todo índice de una tabla de ciudad empieza por `tenant_id`.** Las únicas excepciones son los índices espaciales (GiST) y de trigramas (GIN).
5. **Llaves únicas compuestas con `tenant_id` primero.** Toda tabla, incluidas las de traducción, usa `id uuid` como llave primaria. Las combinaciones únicas de una tabla de ciudad se declaran como `UNIQUE (tenant_id, ...)`, por ejemplo `UNIQUE (tenant_id, place_id, locale)`. Ver D-014.
6. **Una política permisiva adicional en una tabla de ciudad** (como `own_memberships`) siempre exige también la ciudad fijada, o aplica solo cuando no hay ciudad. PostgreSQL combina las políticas permisivas con OR, así que una que no mire la ciudad abre filas de otras ciudades. Una prueba de `packages/db` recorre toda tabla con políticas extra y falla si, con la ciudad A fijada, deja ver filas de B.

En la API, toda consulta a tablas de ciudad pasa por un único ayudante:

```ts
// packages/db/src/client.ts
export function createDbClient(connectionString: string, options: { max?: number } = {}): DbClient {
  const pool = new Pool({ connectionString, max: options.max });
  const db = drizzle(pool);

  async function withTenant<T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', ${ctx.tenantId}, true)`);
      await tx.execute(sql`select set_config('app.user_id', ${ctx.userId ?? ''}, true)`);
      return fn(tx);
    });
  }

  return { db, withTenant, close: () => pool.end() };
}
```

La API crea un solo cliente al arrancar, con `DATABASE_URL`, y usa su `withTenant(ctx, fn)`. Las pruebas crean el suyo contra la base `andavibe_test`. `db` queda expuesto solo para tablas globales.

El tercer argumento `true` hace que el valor dure solo esa transacción. Eso lo vuelve seguro con un pool de conexiones; una prueba lo verifica con un pool de una sola conexión.

### Prueba obligatoria de aislamiento

Vive en `packages/db` y corre en CI. Crea dos ciudades de prueba y verifica:

- Con la ciudad A fijada, no se ven filas de B.
- Con A fijada, insertar una fila con el `tenant_id` de B falla.
- Sin ciudad fijada, toda tabla de ciudad devuelve cero filas.
- Una llave foránea que cruza ciudades falla.

Además, una prueba recorre el catálogo y falla si existe una tabla con columna `tenant_id` sin RLS forzado.

## Tablas globales

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `tenants` | `slug` único (nunca `tenants`, `auth`, `me` ni `admin`, que son rutas de `/v1`, ni `ingresar` ni `plataforma`, que son rutas fijas del admin, ni los segmentos de las páginas sin ciudad de la web en los dos idiomas, como `registro` o `privacy` (D-078, migración `0012`); ver `RESERVED_CITY_SLUGS` en `packages/shared` y D-044), `name`, `status` (`draft`, `active`, `paused`), `default_locale`, `locales text[]`, `timezone`, `center geography`, `default_zoom`, `theme jsonb` (obligatorio, sin valor por defecto, con la forma de `tenantThemeSchema`; ver D-024) | La API solo tiene `SELECT`. Escribe por tres funciones `SECURITY DEFINER` que solo ella puede ejecutar: `create_tenant`, `update_tenant` y `update_tenant_settings`; cada una toca solo sus columnas y valida sus entradas, incluidos los slugs reservados (migración `0009`, D-050) |
| `users` | `email citext` único, `password_hash` nulo si entra con Google, `name`, `locale`, `is_superadmin`, `email_verified_at`, `totp_secret_enc`, `totp_enabled_at`, `totp_last_step`, `status` (`active`, `disabled`) | Una cuenta sirve en todas las ciudades. `totp_secret_enc` va cifrado con AES-256-GCM; `totp_enabled_at` es nulo mientras el secreto no se confirma con un código; `totp_last_step` es el último paso de 30 segundos aceptado, para que un código no sirva dos veces (D-037) |
| `oauth_accounts` | `user_id`, `provider`, `provider_user_id`; único (`provider`, `provider_user_id`) | Por ahora solo `google` |
| `sessions` | `user_id`, `token_hash` único, `expires_at`, `last_seen_at`, `idle_timeout_seconds` (nulo para usuarios públicos), `mfa_verified_at`, `ip`, `user_agent` | Nunca se guarda el token, solo su hash. Duraciones en D-029. Una sesión de admin, editor o superadmin con `mfa_verified_at` nulo no entra al panel (D-037) |
| `auth_tokens` | `user_id`, `kind` (`email_verify`, `password_reset`, `invite`), `token_hash`, `expires_at`, `used_at` | De un solo uso |
| `categories` | `kind` (`place`, `event`), `slug`, `icon`, `position`; único (`kind`, `slug`) | Catálogo común a todas las ciudades |
| `category_translations` | `category_id`, `locale`, `name`; único (`category_id`, `locale`) | |
| `admin_audit_log` | `actor_id`, `action`, `entity_type`, `entity_id`, `changes jsonb`, `ip`, `created_at` | Acciones globales del superadmin, y los scripts que se corren directo en la base, como `db:reset-2fa` (con `actor_id` nulo). La API solo inserta y lee; nadie la edita ni la borra (D-055) |

## Tablas de ciudad

Todas llevan `tenant_id`, RLS forzado y las columnas de fecha. No se repiten abajo.

### Acceso

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `memberships` | `user_id`, `role` (`admin`, `editor`, `business`, `guide`); único (`tenant_id`, `user_id`) | Un usuario sin membresía es un usuario público |
| `audit_log` | `actor_id`, `action`, `entity_type`, `entity_id`, `changes jsonb`, `ip`, `created_at` | Solo `INSERT` y `SELECT` para la API |

Para saber qué ciudades administra un usuario al iniciar sesión, cuando todavía no hay ciudad fijada, `memberships` tiene una segunda política permisiva, solo de `SELECT`:

```sql
CREATE POLICY own_memberships ON memberships
  FOR SELECT
  USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
         AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL);
```

Es solo de lectura y solo aplica sin ciudad fijada. Con una ciudad fijada, `tenant_isolation` decide sola: sin la segunda condición, dentro de Cali un usuario vería también sus membresías de otras ciudades (migración `0003`, D-015).

La función `user_tenants(user_id)` es normal (`SECURITY INVOKER`), devuelve solo ciudad y rol, y la API la llama con `withUser(userId, fn)` de `packages/db`, una transacción que fija solo `app.user_id`. No se usa `SECURITY DEFINER`: con `FORCE ROW LEVEL SECURITY` también quedaría sujeta a la política por ciudad. La política se crea con la tabla en el sprint 0; la función, en el sprint 1. Ver D-015.

### Lugares y escapadas

Las escapadas son lugares con `kind = 'getaway'`. Las paradas que solo existen dentro de una ruta (una panadería de la Ruta del Pandebono) son `kind = 'stop'` y no salen en el listado general.

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `zones` | `slug`, `position` | Zonas de la ciudad: centro, oeste, sur |
| `zone_translations` | `zone_id`, `locale`, `name`; único (`tenant_id`, `zone_id`, `locale`) | |
| `places` | `slug`, `kind` (`place`, `getaway`, `stop`), `category_id` nulo en borrador, `zone_id` nulo, `location` nulo en borrador, `address`, `is_iconic`, `is_free`, `visit_minutes`, `travel_minutes` (solo escapadas), `website_url`, `status` (`draft`, `published`, `archived`), `published_at`, `created_by`, `updated_by` | Un borrador puede no tener categoría ni ubicación; un `CHECK` las exige fuera de `draft` (D-036) |
| `place_translations` | `place_id`, `locale`, `name`, `summary` (máximo 160 caracteres), `why_go`, `how_to_get`, `what_to_do`, `hours_text`, `cost_text`, `best_time`, `safety_tip`; único (`tenant_id`, `place_id`, `locale`) | Horarios como texto en el piloto. La fila de un idioma existe solo cuando ese idioma tiene nombre |
| `media` | `public_id` de Cloudinary, `width`, `height`, `format` (`jpg`, `png`, `webp`), `bytes` (hasta 10 MB), `kind` (`photo`, `illustration`), `credit` obligatorio, `license` (`own`, `cc0`, `cc-by`, `cc-by-sa`, `permission`), `source_url`, `alt_es`, `alt_en`, `created_by` | Sin crédito y licencia no se guarda. Formato y tamaño los confirma la API con Cloudinary al registrar (D-038). Toda imagen nueva se registra con texto alternativo en español y en inglés (D-048); las columnas aceptan nulo por las filas anteriores |
| `place_media` | `place_id`, `media_id`, `position`, `is_cover` | Una sola portada por lugar |

**Regla de publicación:** un lugar no pasa a `published` sin los campos obligatorios de la ficha de `10-contenido.md`: nombre, resumen, "por qué ir" y "cómo llegar" en español y en inglés; categoría y ubicación; y una portada que sea foto real (`kind = 'photo'`). "Es icónico" siempre tiene valor. La API lo valida al publicar con la función `getPublishMissing` de `packages/shared`, la misma que usa el admin para la lista de pendientes (D-036). Las escapadas y las paradas tienen su propia regla, en la misma función y en `10-contenido.md` (D-052). Despublicar o archivar un lugar que es parada de una ruta publicada se rechaza.

**Borradores:** para crear un lugar basta el nombre en español; el slug se genera de ese nombre. El resto puede faltar mientras el lugar está en `draft`. El slug se puede cambiar solo mientras el lugar nunca se ha publicado (`published_at` nulo), para no romper enlaces.

### Rutas

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `routes` | `slug`, `mode` (`walk`, `car`, `mixed`), `duration_minutes`, `distance_km`, `cover_media_id`, `status`, `published_at`, `created_by`, `updated_by` | La portada puede ser ilustración |
| `route_translations` | `route_id`, `locale`, `name`, `summary`, `description`; único (`tenant_id`, `route_id`, `locale`) | |
| `route_stops` | `route_id`, `place_id`, `position`; único (`tenant_id`, `route_id`, `position`) | Las paradas son lugares. La restricción es `DEFERRABLE INITIALLY DEFERRED` desde la migración `0008`, para reordenar paradas en una sola transacción. Un lugar no se repite dentro de una ruta (D-051) |
| `route_stop_translations` | `stop_id`, `locale`, `note`; único (`tenant_id`, `stop_id`, `locale`) | Qué pedir o qué mirar en esa parada |

Una ruta se publica solo si tiene nombre, resumen y descripción en los dos idiomas, modo y al menos tres paradas, todas con lugares publicados y con nota en los dos idiomas. La función es `getRoutePublishMissing` de `packages/shared` (D-052).

### Agenda

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `events` | `slug`, `status` (`pending`, `published`, `rejected`, `archived`), `origin` (`manual`, `form`, `ingest`), `source_url`, `starts_at`, `ends_at`, `all_day`, `venue_place_id` nulo, `venue_name`, `venue_address`, `location` nulo, `is_free`, `price_text`, `category_id`, `cover_media_id`, `submitter_name`, `submitter_email`, `reviewed_by`, `reviewed_at`, `reject_reason` | Nada se publica sin revisión humana |
| `event_translations` | `event_id`, `locale`, `title`, `description` | |
| `event_sources` | `name`, `kind` (`web`, `social`, `press`), `url`, `is_active`, `last_checked_at` | Lista fija de fuentes de la ciudad |
| `event_ingest_items` | `source_id` nulo, `raw_text`, `raw_media_id` nulo, `extracted jsonb`, `status` (`new`, `extracted`, `converted`, `discarded`), `event_id` nulo, `created_by` | Lo que la IA lee es dato, nunca instrucción |

Los eventos vencidos no se borran: las consultas públicas filtran por fecha y dejan de mostrarlos solos.

### Usuario

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `favorites` | `user_id` (borrado en cascada con el usuario), `target_type` (`place`, `route`, `event`), `target_id`, `created_at`; único (`tenant_id`, `user_id`, `target_type`, `target_id`) | La API valida que el destino esté publicado en la ciudad. El `CHECK` ya admite `event`; la API lo acepta desde el sprint 6 (D-080). `target_id` no tiene llave foránea porque apunta a varias tablas: un favorito cuyo destino ya no está publicado no se muestra |
| `visits` | `user_id` (borrado en cascada con el usuario), `place_id` con llave (`tenant_id`, `place_id`) a `places` y borrado en cascada, `visited_at`; único (`tenant_id`, `user_id`, `place_id`) | El "ya fui" |

En estas dos tablas la política exige además `user_id = NULLIF(current_setting('app.user_id', true), '')::uuid`. Un usuario no puede leer favoritos ajenos ni por error de código. Esa condición se suma a la de ciudad con una política `AS RESTRICTIVE` llamada `own_rows`, nunca como una permisiva aparte (regla 6). La prueba de aislamiento cubre las dos condiciones: otra ciudad y otro usuario.

### Medición

| Tabla | Columnas clave | Notas |
| --- | --- | --- |
| `interactions_daily` | `day`, `target_type` (`place`, `route`, `event`), `target_id`, `kind` (`view`, `directions`, `save`, `share`, `open_source`), `count`; llave (`tenant_id`, `day`, `target_type`, `target_id`, `kind`) | Los contadores se acumulan en Redis y un trabajo de la cola los vuelca cada 5 minutos (D-082). `save` lo suma la API al guardar un favorito nuevo; `open_source` llega con la agenda en el sprint 6 |

No se guarda quién hizo cada interacción. Solo conteos por día. La tabla no tiene columna de usuario ni de IP, y el contador de Redis tampoco las lleva en su clave.

## Índices mínimos

| Tabla | Índice |
| --- | --- |
| `places` | (`tenant_id`, `status`, `kind`); GiST sobre `location`; trigramas sobre `place_translations.name` |
| `events` | (`tenant_id`, `status`, `starts_at`) |
| `routes` | (`tenant_id`, `status`) |
| `route_stops` | (`tenant_id`, `route_id`, `position`) |
| `sessions` | (`token_hash`), (`expires_at`) |
| `audit_log` | (`tenant_id`, `created_at` descendente) |

## Restricciones y borrados

Además de las llaves de cada tabla, la base hace cumplir:

- **Valores permitidos** con `CHECK`, tomados de las constantes de `packages/shared`: estados, tipos, roles, licencias, proveedores y locales.
- **`tenants`:** `locales` solo contiene `es` y `en`, y `default_locale` está en `locales`.
- **`places`:** `travel_minutes` solo con `kind = 'getaway'`; `category_id` y `location` no nulos salvo en `status = 'draft'`.
- **`place_translations`:** `summary` de máximo 160 caracteres.
- **`media`:** `credit` no vacío; `format` en `jpg`, `png` o `webp`; `bytes` hasta 10 MB; único (`tenant_id`, `public_id`).
- **`place_media`:** único (`tenant_id`, `place_id`, `media_id`) y una sola portada por lugar (índice único parcial donde `is_cover`).
- **Llaves compuestas:** `zones`, `places`, `media`, `routes` y `route_stops` llevan único (`tenant_id`, `id`) para recibirlas.

Qué pasa al borrar:

| Se borra | Efecto |
| --- | --- |
| Un registro con traducciones (zona, lugar, ruta, parada, categoría) | Sus traducciones se borran en cascada |
| Un lugar | Sus filas de `place_media` y sus visitas se borran; si es parada de una ruta, el borrado se rechaza |
| Una ruta | Sus paradas y las traducciones de las paradas se borran |
| Un medio, una zona o una categoría en uso | Se rechaza |
| Un usuario | Se borran en cascada sus sesiones, tokens, cuentas de Google, membresías, favoritos y visitas; `created_by`, `updated_by` y `actor_id` quedan en nulo. La API no borra al superadmin ni al único admin de una ciudad (D-079) |
| Una ciudad con datos | Se rechaza |

## Reservado para la fase 3

Previsto, **no se crea todavía**: `businesses`, `business_translations`, `guides`, `plans`, `subscriptions`. Los roles `business` y `guide` existen en `memberships` para no migrar después, pero no tienen pantallas ni permisos activos.

## Migraciones

- Archivos SQL numerados en `packages/db/migrations`, generados con Drizzle y revisados a mano.
- Toda migración que crea una tabla de ciudad incluye en el mismo archivo el RLS y la política. La política se declara en el esquema de Drizzle con `tenantIsolation()`; `FORCE ROW LEVEL SECURITY` y los `GRANT` a `andavibe_app` no los genera Drizzle y se agregan a mano al final del archivo.
- Al revisar, quita las comillas que drizzle-kit pone a tipos con paréntesis: `"geography(Point, 4326)"` debe quedar `geography(Point, 4326)`.
- `pnpm db:migrate` aplica las migraciones con `DATABASE_MIGRATOR_URL`. Es idempotente: correrlo dos veces no cambia nada.
- Nunca se edita una migración ya aplicada: se crea una nueva.
- Antes de cada despliegue a producción hay respaldo.

## Datos iniciales

El seed es **solo para desarrollo y pruebas**. Nunca se carga en producción: se niega a correr si `NODE_ENV=production` o si la base no está en `localhost`. Corre en una sola transacción y, si la ciudad `cali` ya existe, no hace nada. Crea la ciudad piloto:

| Campo | Valor |
| --- | --- |
| `slug` | `cali` |
| `name` | `Cali` |
| `timezone` | `America/Bogota` |
| `center` | longitud -76.5320, latitud 3.4516 |
| `default_zoom` | 12 |
| `default_locale` | `es` |
| `locales` | `es`, `en` |
| `theme` | Verde Pacífico, ver `01-arquitectura.md` |

También crea las categorías base, las zonas de Cali, un superadmin de desarrollo y cinco lugares icónicos de ejemplo para poder ver las pantallas. El superadmin recibe en cada corrida la contraseña de `SEED_SUPERADMIN_PASSWORD`, hasheada con Argon2id (D-033). Cada lugar lleva un medio de prueba marcado como tal en su crédito y su `source_url`. Ver D-017. Las pruebas usan una segunda ciudad ficticia para verificar el aislamiento.
