# Changelog

Todos los cambios notables de AndaVibe se anotan aquí. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Mientras no haya versiones publicadas, cada entrada corresponde a un sprint integrado a `main`. El detalle de cada sprint está en [`docs/09-backlog.md`](docs/09-backlog.md) y el porqué de cada cambio en [`docs/decisiones.md`](docs/decisiones.md).

## [Sin publicar]

### Agregado

- Licencia AGPL-3.0, README bilingüe, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, este changelog y plantillas de issues y PR (D-086).
- Guía [`docs/agregar-ciudad.md`](docs/agregar-ciudad.md) para montar AndaVibe en otra ciudad.

## Sprint 5: web, rutas, escapadas, cuentas y SEO (2026-12-11)

### Agregado

- Rutas en la web, con lista, ficha, trazado en el mapa y paradas numeradas, y escapadas con lista y ficha.
- Cuentas opcionales: registro con captcha (Turnstile), entrada con Google, recuperación, reenvío de la verificación, cambio de nombre e idioma y eliminación de la cuenta. Google está probado con un proveedor simulado; el cliente real se prueba en el sprint 7.
- Favoritos y "ya fui", con su pantalla de Guardados y Row Level Security por usuario.
- Conteo diario de vistas, "cómo llegar" y compartir, sin guardar quién lo hizo, volcado cada 5 minutos con BullMQ.
- Páginas de privacidad, términos y acerca de, y analítica sin cookies con Cloudflare Web Analytics.
- Sitio instalable como PWA desde Chrome de escritorio.
- Prueba contra la compilación de producción que falla si una página de contenido deja de servirse desde caché.

### Corregido

- Las páginas de contenido salían con `no-store` en producción. Ahora se sirven desde caché, también los listados con filtros, y un CDN puede guardarlas.

## Sprint 4: web, inicio, lugares y mapa (2026-12-10)

### Agregado

- Sitio público en español e inglés con `next-intl`: inicio, lista de lugares con filtros y ficha completa.
- Mapa con MapLibre y teselas de OpenFreeMap, sin token, cargado solo al abrirlo, y "cerca de mí".
- Búsqueda de lugares y rutas (`GET /v1/{city}/search`) con su página en la web.
- Base de SEO: títulos, descripciones, `hreflang`, datos estructurados, Open Graph y sitemap por ciudad e idioma.
- Caché de páginas con invalidación desde la API y firma de las lecturas del servidor de la web.
- Recorridos de Playwright de la web con revisión de accesibilidad (axe) en escritorio y celular.

## Sprint 3: admin, rutas, escapadas y ciudad (2026-11-25)

### Agregado

- Rutas con editor de paradas (buscar, reordenar, nota por parada en dos idiomas y trazado en el mapa).
- Escapadas, zonas, equipo con invitaciones, bitácora y ajustes de ciudad.
- Pantallas de plataforma para el superadmin: ciudades y categorías.

## Sprint 2: admin, acceso, lugares y medios (2026-11-18)

### Agregado

- Panel con inicio de sesión y doble factor obligatorio para el equipo.
- Formulario de lugar en un solo flujo, textos lado a lado en los dos idiomas, lista de "falta para publicar" y vista previa.
- Biblioteca de medios con Cloudinary, crédito, licencia y texto alternativo obligatorios.

## Sprint 1: API núcleo y autenticación (2026-10-21)

### Agregado

- API REST versionada con el tenant en la ruta (`/v1/{city}/...`), respuestas estándar y errores tipados.
- Lectura pública de ciudades, categorías, zonas, lugares y rutas, con filtros, paginación e idioma.
- Autenticación con Argon2id, sesiones guardadas como hash en cookie `httpOnly`, CSRF, recuperación de contraseña y verificación de correo.
- CORS cerrado, tope de peticiones y caché de lecturas públicas en Redis, y búsqueda por cercanía con PostGIS.

## Sprint 0: fundaciones y base de datos (2026-10-20)

### Agregado

- Monorepo con pnpm y Turborepo: `apps/web`, `apps/admin`, `apps/api`, `packages/db`, `packages/shared` y `packages/ui`.
- PostgreSQL 16 con PostGIS, migraciones SQL y Row Level Security por ciudad, con pruebas de aislamiento.
- CI con lint, tipos, pruebas, auditoría de dependencias y escaneo de secretos con gitleaks.
