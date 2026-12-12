# 01. Arquitectura

## Idea central

Tres aplicaciones independientes en un solo repositorio. Solo una de ellas, la API, toca la base de datos.

```
Visitante ──> apps/web  (CDN, páginas en caché) ──┐
                                                  ├──> apps/api ──> PostgreSQL + PostGIS (RLS por ciudad)
Editor ─────> apps/admin ─────────────────────────┘        ├──> Redis (caché, límites, cola)
                                                           └──> Cloudinary (imágenes)
```

## Aplicaciones

| App | Qué es | Tecnología | Despliegue | Dominio |
| --- | --- | --- | --- | --- |
| `apps/web` | Sitio público | Next.js (App Router), TypeScript, Tailwind | Vercel | `andavibe.com` |
| `apps/admin` | Panel de administración | Next.js (App Router), TypeScript, Tailwind | Vercel, proyecto aparte | `admin.andavibe.com` |
| `apps/api` | API REST | Node, Express, TypeScript | Railway | `api.andavibe.com` |

Cada app es un proyecto independiente: tiene su `package.json`, su `.env` (con su propio `.env.example`), sus pruebas y su despliegue. `packages/db` tiene también el suyo, con el rol de migraciones, que ninguna app recibe. Un cambio en `admin` no obliga a desplegar `web`.

## Paquetes compartidos

| Paquete | Contenido | Quién lo usa |
| --- | --- | --- |
| `packages/db` | Esquema Drizzle, migraciones SQL, seeds, cliente con transacción por tenant | Solo `apps/api` |
| `packages/shared` | Esquemas Zod, tipos derivados, constantes (roles, locales, estados) | Las tres apps |
| `packages/ui` | Tokens de diseño, tema por ciudad, componentes base | `web` y `admin` |

## Reglas de dependencia

1. `web` y `admin` nunca importan `packages/db`. Hablan con la API por HTTP.
2. `packages/shared` no importa nada de las apps ni de `packages/db`.
3. Las apps no se importan entre sí, y ningún paquete importa una app.
4. `packages/ui` tampoco importa `packages/db`, porque lo usan `web` y `admin`.
5. El linter hace cumplir estas reglas con `no-restricted-imports`, tanto por nombre de paquete como por ruta relativa. Además, `web` y `admin` no declaran `@andavibe/db` como dependencia, así que importarlo tampoco compila.

## Herramientas

| Tema | Decisión |
| --- | --- |
| Monorepo | pnpm workspaces con Turborepo |
| Base de datos | PostgreSQL 16 con PostGIS; en local, imagen `postgis/postgis:16-3.4` |
| Acceso a datos | Drizzle ORM con migraciones en SQL |
| Validación | Zod, esquemas en `packages/shared` |
| Caché, límites y cola | Redis; cola con BullMQ |
| Mapas | MapLibre GL JS con teselas de OpenFreeMap, sin token, cargado solo cuando se abre el mapa (D-065) |
| Imágenes | Cloudinary con subida firmada |
| Pruebas | Vitest para unidad e integración; Playwright para recorridos críticos |
| Logs y errores | pino para logs; Sentry para errores |
| Captcha | Cloudflare Turnstile; llaves de prueba solo en desarrollo (D-081) |
| Analítica web | Cloudflare Web Analytics, sin cookies (D-084) |
| CI | GitHub Actions: lint, tipos, pruebas, auditoría de dependencias y escaneo de secretos con gitleaks |

## Camino de una petición pública

1. El visitante abre `andavibe.com/es/cali/lugares/cristo-rey`.
2. El CDN entrega la página ya generada. Fin, en la mayoría de los casos.
3. Si la página no está en caché o venció, `web` la genera en el servidor llamando a la API.
4. La API valida la ciudad, busca en Redis y, si no está, consulta PostgreSQL dentro de una transacción con el tenant fijado.
5. Cuando un editor publica un cambio, la API avisa a `web` para que regenere solo las páginas afectadas.

## Camino de una petición del admin

1. El editor entra a `admin.andavibe.com/cali/lugares`.
2. El navegador llama a la API con la cookie de sesión.
3. La API valida sesión, ciudad, rol y permiso sobre el recurso, en ese orden.
4. La API valida la entrada con Zod, ejecuta dentro de la transacción del tenant y escribe en la bitácora.

## Tenants

- El tenant sale de la ruta: `/v1/{city}/...` en la API, `/{locale}/{city}/...` en web y `/{city}/...` en admin.
- Un middleware de la API traduce el slug de la ciudad a su `tenant_id`, con caché corto en Redis.
- Toda consulta a tablas de ciudad corre dentro de `withTenant(tenantId, fn)`, que abre la transacción y fija `app.tenant_id`.
- RLS en la base es la segunda barrera: si a alguien se le olvida un filtro, la base igual no devuelve datos de otra ciudad.
- Caché, carpetas de imágenes, sitemaps y analítica llevan el slug de la ciudad en la clave.

## Sesiones entre apps

- La sesión vive en una cookie `httpOnly`, `Secure`, `SameSite=Lax`, con dominio `.andavibe.com`, para que sirva en `web` y `admin`.
- La API guarda solo el hash del token de sesión.
- Protección CSRF: la API revisa el encabezado `Origin` contra la lista permitida y exige un token en toda petición que modifica datos.
- CORS con lista cerrada de orígenes y credenciales habilitadas. Nunca `*`.

## Idiomas

- Locales soportados: `es` y `en`. El locale va siempre en la ruta de `web`.
- Contenido: tablas `*_translations`, una fila por idioma.
- Interfaz: archivos de mensajes por idioma en cada app.
- La API recibe `?locale=es|en`. Si falta una traducción, devuelve la del idioma por defecto de la ciudad y marca `"fallback": true`.
- El admin solo necesita español en el piloto, pero edita el contenido en los dos idiomas, lado a lado.

## Tema por ciudad

El tema vive en `tenants.theme` y se aplica como variables CSS `--av-*` (`--av-color-primary`, `--av-font-heading`, etc.). `packages/ui` las genera con `themeToCssVariables()` y trae `tokens.css` con Verde Pacífico como tema por defecto de la plataforma; los valores salen de `VERDE_PACIFICO` en `packages/shared` (D-024). El de Cali es "Verde Pacífico":

| Token | Valor |
| --- | --- |
| Primario | `#00A86B` |
| Acento | `#7ED957` |
| Oscuro | `#0D2B1F` |
| Fondo | `#F0FAF4` |
| Llamado a la acción | `#FF6B35` |
| Títulos | Montserrat 800 |
| Texto | DM Sans 400 |

## Entornos

| Entorno | Para qué | Datos |
| --- | --- | --- |
| Local | Desarrollo | Docker, seeds de prueba. Credenciales de desarrollo solo válidas contra `localhost` |
| Preview | Revisar cada rama | Base de pruebas |
| Producción | Público | Datos reales, respaldos diarios |

## Decisiones abiertas

No bloquean el sprint 0. Se resuelven en el sprint indicado y se anotan en `decisiones.md`.

| Tema | Sprint |
| --- | --- |
| Proveedor de PostgreSQL gestionado con PostGIS | 7 |
| Proveedor de correo transaccional | 1 |
| ~~Herramienta de analítica web~~ | 5: Cloudflare Web Analytics (D-084) |
| Proveedor y modelo de IA para extraer eventos | 6 |
