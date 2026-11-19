# AndaVibe

Guía bilingüe de parches, rutas, escapadas y agenda cultural por ciudad. Cali es la ciudad piloto: AndaVibe Cali.

## Estado

Sprint 0 (fundaciones y base de datos) construido: monorepo, base con ciudades y RLS probado, apps mínimas y CI. El avance de cada sprint está en `docs/09-backlog.md`.

## Cómo empezar

1. Lee `CLAUDE.md`. Aplica igual para personas y agentes.
2. Abre `prompts/PROMPTS.md` y usa el prompt de arranque.
3. Sigue los sprints de `docs/09-backlog.md` en orden.

## Qué hay aquí

| Carpeta | Contenido |
| --- | --- |
| `apps/web` | Sitio público |
| `apps/admin` | Panel de administración |
| `apps/api` | API REST |
| `packages/db` | Esquema, migraciones y seeds |
| `packages/shared` | Validaciones y tipos compartidos |
| `packages/ui` | Tokens de diseño y componentes base |
| `docs` | El plano del proyecto |
| `prompts` | Prompts para trabajar cada sprint |

Las carpetas `apps/` y `packages/` se crean en el sprint 0.

## Requisitos

- Node 24 (fijado en `.nvmrc`)
- pnpm (versión fijada en `packageManager` de `package.json`)
- Docker Desktop
- gitleaks, para el escaneo de secretos antes de cada commit (`winget install gitleaks`)
- Una ruta corta para el repo, como `C:Users<tú>Documentsdevandavibe`. Ver "Rutas largas en Windows" abajo

## Entorno local

1. Copia cada `.env.example` a `.env` en su misma carpeta (`apps/api`, `apps/web`, `apps/admin` y `packages/db`). Sus valores son de desarrollo y solo sirven contra `localhost`; nunca se usan en producción. En PowerShell, desde la raíz:

   ```powershell
   "apps/api", "apps/web", "apps/admin", "packages/db" | ForEach-Object { Copy-Item "$_/.env.example" "$_/.env" }
   ```

2. `pnpm install`
3. `docker compose up -d`
4. `pnpm db:migrate`
5. `pnpm db:seed`
6. `pnpm dev`

Los scripts de `packages/db/docker` crean los roles, las extensiones y las bases `andavibe`, `andavibe_test` (pruebas de `packages/db`) y `andavibe_api_test` (pruebas de la API). Solo corren cuando se crea el volumen; si los cambias, recrea la base local con `docker compose down -v` y `docker compose up -d`, y vuelve a correr `pnpm db:migrate` y `pnpm db:seed`.

**Si clonaste el repo antes del sprint 1**, recrea el volumen una vez para que exista `andavibe_api_test` (D-032). Eso borra los datos locales, que se recuperan con el seed.

El seed carga datos de prueba (Cali, categorías, zonas, un superadmin de desarrollo y cinco lugares con medios de prueba). **Es solo para desarrollo y nunca se carga en producción.**

El superadmin de desarrollo entra con doble factor (D-037). Agrega a tu app autenticadora la clave `SEED_SUPERADMIN_TOTP_SECRET` de `packages/db/.env` y usa el código que te muestre. Ese valor solo sirve contra `localhost`.

Con `MEDIA_TRANSPORT=memory`, que es el valor de `apps/api/.env.example`, la API arranca sin cuenta de Cloudinary pero no puede registrar imágenes reales. Para subir fotos, pon `MEDIA_TRANSPORT=cloudinary` y las tres variables `CLOUDINARY_*` de tu cuenta en `apps/api/.env` (D-038).

## Comandos

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` | Levanta web (3000), admin (3001) y api (4000) |
| `pnpm lint` | Prettier y ESLint, con las reglas de dependencia entre paquetes |
| `pnpm typecheck` | Tipos en todos los paquetes |
| `pnpm test` | Pruebas; las de `packages/db` necesitan Docker arriba |
| `pnpm format` | Corrige el formato con Prettier |
| `pnpm db:migrate` | Aplica migraciones con el rol de migraciones |
| `pnpm db:seed` | Carga los datos de desarrollo |
| `pnpm e2e` | Corre los recorridos de Playwright contra `pnpm dev`, que debe estar arriba. La primera vez: `pnpm --filter @andavibe/admin exec playwright install chromium` (D-046) |
| `pnpm db:reset-2fa <correo>` | Reinicia el doble factor de una cuenta, con el rol de migraciones; queda en la bitácora global (D-037) |
| `pnpm --filter @andavibe/db generate` | Genera una migración desde el esquema; luego se revisa a mano |
| `pnpm --filter @andavibe/ui tokens` | Regenera `tokens.css` desde `VERDE_PACIFICO` |

## Rutas largas en Windows

Windows limita las rutas a 260 caracteres si `LongPathsEnabled` está apagado. pnpm 12 escribe archivos de estado dentro de `node_modules` con nombres largos, y `pnpm db:migrate` o `pnpm db:seed` fallan con `os error 3` si el repo está en una ruta muy larga. Clona el repo en una ruta corta.
