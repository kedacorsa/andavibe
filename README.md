# AndaVibe

[![CI](https://github.com/kedacorsa/andavibe/actions/workflows/ci.yml/badge.svg)](https://github.com/kedacorsa/andavibe/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Node 24](https://img.shields.io/badge/node-24-339933.svg)](.nvmrc)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

**Español** · [English](#english)

Guía bilingüe (español e inglés) de lugares, rutas, escapadas y agenda cultural por ciudad. Una sola instalación sirve a muchas ciudades, cada una aislada de las demás. Cali es la ciudad piloto.

## El problema

En muchas ciudades latinoamericanas la información sobre qué hacer está regada entre Instagram, TikTok, grupos de WhatsApp y blogs desactualizados. Quien vive allí no se entera de los planes nuevos, y quien llega de visita no encuentra en inglés lo que vale la pena. Montar una guía propia cuesta: hace falta un sitio rápido, un panel para editar, fotos con sus créditos, dos idiomas y seguridad.

AndaVibe es esa plataforma, abierta y multi-ciudad: una ciudad nueva es un registro en la base, no una copia del código. Cada ciudad tiene su equipo, su tema visual y su contenido, y la base de datos garantiza que una ciudad nunca vea datos de otra.

## Funcionalidades

- **Sitio público** en español e inglés: lugares con filtros, búsqueda, mapa con "cerca de mí" y ficha completa, SEO con `hreflang`, datos estructurados y sitemaps por ciudad e idioma. Las rutas a pie y las escapadas llegan a la web en el sprint 5.
- **Panel de administración** para editores que no programan: lugares, rutas con editor de paradas, escapadas, zonas, equipo y ajustes; fichas con textos lado a lado en los dos idiomas, pin en el mapa, fotos con crédito, licencia y texto alternativo, lista de "falta para publicar" y vista previa.
- **Multi-ciudad (multi-tenant)** con Row Level Security de PostgreSQL: el aislamiento lo hace la base, no solo el código.
- **Roles** de superadmin, admin y editor por ciudad, con doble factor obligatorio para el equipo y bitácora de cambios.
- **Tema por ciudad**: colores y tipografías en variables CSS, con revisión de contraste.
- **Cuentas opcionales** para guardar lugares (en curso).
- **Agenda cultural** con cola de revisión (planeada).

## Stack

| Capa | Tecnología |
| --- | --- |
| Web y panel | Next.js (App Router), React, TypeScript, Tailwind, next-intl |
| API | Node 24, Express, TypeScript, Zod |
| Datos | PostgreSQL 16 con PostGIS, Drizzle ORM, migraciones SQL, Redis |
| Mapas | MapLibre GL con teselas de OpenFreeMap, sin token |
| Imágenes | Cloudinary con subida firmada |
| Calidad | Vitest, Playwright con axe, ESLint, Prettier, gitleaks, GitHub Actions |
| Monorepo | pnpm workspaces y Turborepo |

## Arquitectura

```mermaid
flowchart LR
  visitor([Visitante]) --> web["apps/web<br/>Next.js · sitio público"]
  team([Equipo de la ciudad]) --> admin["apps/admin<br/>Next.js · panel"]
  web -- HTTP --> api["apps/api<br/>Express · REST /v1/{city}"]
  admin -- "HTTP + cookie + CSRF" --> api
  api -- "withTenant(): transacción con app.tenant_id" --> pg[("PostgreSQL + PostGIS<br/>RLS por ciudad")]
  api --> redis[("Redis<br/>caché y límites")]
  api --> cloudinary[[Cloudinary]]
  subgraph packages
    shared["packages/shared<br/>Zod, tipos, permisos"]
    db["packages/db<br/>esquema, migraciones, seeds"]
    ui["packages/ui<br/>tokens y tema"]
  end
  shared -.-> web & admin & api
  ui -.-> web & admin
  db -.-> api
```

Reglas clave: solo la API toca la base; toda tabla de ciudad lleva `tenant_id` y RLS; toda entrada se valida con Zod; la autorización se decide en la API. El detalle está en [`docs/01-arquitectura.md`](docs/01-arquitectura.md) y [`docs/02-modelo-de-datos.md`](docs/02-modelo-de-datos.md).

## Correrlo en local

Necesitas Node 24 (`.nvmrc`), pnpm (versión en `packageManager` de `package.json`, con `corepack enable`), Docker y [gitleaks](https://github.com/gitleaks/gitleaks) para el gancho de antes de cada commit.

```bash
git clone https://github.com/kedacorsa/andavibe.git && cd andavibe
for d in apps/api apps/web apps/admin packages/db; do cp "$d/.env.example" "$d/.env"; done
pnpm install
docker compose up -d        # PostgreSQL con PostGIS y Redis
pnpm db:migrate
pnpm db:seed                # Cali, categorías, zonas, lugares de prueba y un superadmin de desarrollo
pnpm dev                    # web :3000, admin :3001, api :4000
```

En PowerShell, el segundo paso es:

```powershell
"apps/api", "apps/web", "apps/admin", "packages/db" | ForEach-Object { Copy-Item "$_/.env.example" "$_/.env" }
```

Los valores de los `.env.example` son de desarrollo y solo sirven contra `localhost`. El seed nunca se carga en producción.

- **Panel:** entra a `http://localhost:3001` con `superadmin@andavibe.test` y la contraseña `SEED_SUPERADMIN_PASSWORD` de `packages/db/.env`. Pide doble factor: agrega la clave `SEED_SUPERADMIN_TOTP_SECRET` del mismo archivo a tu app autenticadora.
- **Fotos:** con `MEDIA_TRANSPORT=memory` la API arranca sin Cloudinary, pero no registra imágenes reales. Para subir fotos, usa `MEDIA_TRANSPORT=cloudinary` y las variables `CLOUDINARY_*` de tu cuenta en `apps/api/.env`.
- **Windows:** clona en una ruta corta (por ejemplo `C:\dev\andavibe`); con rutas largas, `pnpm db:migrate` falla con `os error 3`.
- Si cambias los scripts de `packages/db/docker`, recrea el volumen con `docker compose down -v` y vuelve a migrar y sembrar.

### Comandos

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` | Levanta web, admin y api |
| `pnpm lint` | Prettier y ESLint, con las reglas de dependencia entre paquetes |
| `pnpm typecheck` | Tipos en todos los paquetes |
| `pnpm test` | Pruebas unitarias y de integración; necesitan Docker arriba |
| `pnpm e2e` | Recorridos de Playwright contra `pnpm dev`. La primera vez: `pnpm --filter @andavibe/admin exec playwright install chromium` |
| `pnpm db:migrate` / `pnpm db:seed` | Migraciones y datos de desarrollo |
| `pnpm db:reset-2fa <correo>` | Reinicia el doble factor de una cuenta |
| `pnpm format` | Corrige el formato con Prettier |

## Agregar una ciudad

Una ciudad nueva no necesita código: el superadmin la crea en `/plataforma/ciudades` del panel, con su slug, zona horaria, centro del mapa, idiomas y tema. Nace en borrador; el equipo carga zonas, lugares, rutas y escapadas, y cuando está lista se activa. La guía completa, incluido cómo montar tu propia instalación, está en [`docs/agregar-ciudad.md`](docs/agregar-ciudad.md).

## Roadmap

| Etapa | Estado |
| --- | --- |
| Sprint 0: monorepo, base con ciudades y RLS | Hecho |
| Sprint 1: API núcleo y autenticación con doble factor | Hecho |
| Sprint 2: panel, lugares y medios | Hecho |
| Sprint 3: rutas, escapadas, equipo y bitácora | Hecho |
| Sprint 4: sitio público, lugares y mapa | Hecho |
| Sprint 5: rutas y escapadas en la web, cuentas, SEO y PWA | En curso |
| Sprint 6: agenda cultural con cola de revisión | Planeado |
| Sprint 7: endurecimiento, prueba de carga y lanzamiento de Cali | Planeado |
| Después: segunda ciudad, fichas para negocios, app móvil | Ideas |

El detalle y los criterios de aceptación están en [`docs/09-backlog.md`](docs/09-backlog.md).

## Contribuir

Los aportes son bienvenidos: código, traducciones, documentación y pruebas. Empieza por [`CONTRIBUTING.md`](CONTRIBUTING.md) y busca los issues marcados `good first issue`. El proyecto se construye con un plano escrito: los documentos de [`docs/`](docs/) son la fuente de verdad, y [`CLAUDE.md`](CLAUDE.md) resume las reglas para personas y agentes de IA.

Para reportar una vulnerabilidad, lee [`SECURITY.md`](SECURITY.md); no abras un issue público. Al participar aceptas el [código de conducta](CODE_OF_CONDUCT.md).

## Licencia

[AGPL-3.0](LICENSE). Puedes usar, modificar y servir AndaVibe para tu ciudad; si ofreces una versión modificada por la web, compartes su código con la misma licencia.

---

<a id="english"></a>

# AndaVibe (English)

A bilingual (Spanish and English) guide to places, walking routes, day trips and cultural events, organized by city. One installation serves many cities, each isolated from the others. Cali, Colombia, is the pilot city.

## The problem

In many Latin American cities, information about what to do is scattered across Instagram, TikTok, WhatsApp groups and stale blogs. Locals miss new plans, and visitors can't find what's worth it in English. Building a guide of your own is expensive: it needs a fast site, an editing panel, photo credits, two languages and real security.

AndaVibe is that platform, open source and multi-city: a new city is a database row, not a fork. Each city has its own team, visual theme and content, and the database guarantees one city never sees another's data.

## Features

- **Public site** in Spanish and English: places with filters, search, a map with "near me" and full detail pages, SEO with `hreflang`, structured data and sitemaps per city and language. Walking routes and day trips reach the site in sprint 5.
- **Admin panel** for non-technical editors: places, routes with a stop editor, day trips, zones, team and settings; side-by-side texts in both languages, a draggable map pin, photos with credit, license and alt text, a "missing before publishing" checklist and preview.
- **Multi-tenant** through PostgreSQL Row Level Security: isolation is enforced by the database, not just the code.
- **Roles**: superadmin, plus admin and editor per city, with mandatory two-factor authentication for staff and an audit log.
- **Per-city theme**: colors and fonts as CSS variables, with contrast checks.
- **Optional user accounts** to save places (in progress).
- **Cultural agenda** with a review queue (planned).

## Stack

Next.js (App Router), React, TypeScript and Tailwind for the site and panel; Node 24, Express and Zod for the API; PostgreSQL 16 with PostGIS, Drizzle ORM and Redis for data; MapLibre GL with OpenFreeMap tiles; Cloudinary for images; Vitest, Playwright with axe, ESLint, Prettier, gitleaks and GitHub Actions for quality; pnpm workspaces and Turborepo. The architecture diagram above applies as is.

## Run it locally

You need Node 24, pnpm (via `corepack enable`), Docker and gitleaks.

```bash
git clone https://github.com/kedacorsa/andavibe.git && cd andavibe
for d in apps/api apps/web apps/admin packages/db; do cp "$d/.env.example" "$d/.env"; done
pnpm install
docker compose up -d
pnpm db:migrate
pnpm db:seed
pnpm dev                    # web :3000, admin :3001, api :4000
```

The `.env.example` values are for development only and work against `localhost` only. Sign in to the panel at `http://localhost:3001` as `superadmin@andavibe.test` with `SEED_SUPERADMIN_PASSWORD` from `packages/db/.env`, and add `SEED_SUPERADMIN_TOTP_SECRET` to your authenticator app. On Windows, clone into a short path.

## Add a city

No code needed: the superadmin creates it at `/plataforma/ciudades` in the panel. It starts as a draft, the team loads zones, places, routes and day trips, and then it is switched to active. The full step-by-step guide, including running your own instance, is in [`docs/agregar-ciudad.md`](docs/agregar-ciudad.md) (Spanish).

## Roadmap

Sprints 0 to 4 are done (foundations, API and auth, admin panel, public site and map). Sprint 5 (accounts, SEO, PWA) is in progress, followed by the cultural agenda (sprint 6) and hardening plus launch of Cali (sprint 7). See [`docs/09-backlog.md`](docs/09-backlog.md).

## Contributing

Contributions are welcome: code, translations, docs and tests. Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and look for `good first issue`. Project docs are written in Spanish; code, identifiers and commit messages are in English. Report vulnerabilities privately as described in [`SECURITY.md`](SECURITY.md). Participation is governed by the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[AGPL-3.0](LICENSE). You may use, modify and host AndaVibe for your city; if you offer a modified version over a network, you share its source under the same license.
