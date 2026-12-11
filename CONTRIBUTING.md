# Cómo contribuir a AndaVibe

Gracias por querer aportar. Este proyecto se construye con un plano escrito: antes de cambiar código, mira qué dice `docs/`. Si el plano y lo que propones no coinciden, abre primero un issue para discutirlo.

_English speakers: issues and pull requests in English are welcome. Project docs are in Spanish; code, identifiers and commit messages are in English._

## Antes de empezar

1. Lee [`CLAUDE.md`](CLAUDE.md). Resume las reglas que no se negocian; aplica igual para personas y para agentes de IA.
2. Busca un issue con `good first issue` o `help wanted`, o abre uno nuevo con la plantilla que corresponda. Comenta que lo tomas para no duplicar trabajo.
3. Para cambios grandes (una tabla nueva, un endpoint, una dependencia), espera a que alguien del equipo confirme el enfoque en el issue.

## Montar el entorno

Requisitos: Node 24 (`.nvmrc`), pnpm con `corepack enable`, Docker y [gitleaks](https://github.com/gitleaks/gitleaks).

```bash
git clone https://github.com/<tu-usuario>/andavibe.git && cd andavibe
for d in apps/api apps/web apps/admin packages/db; do cp "$d/.env.example" "$d/.env"; done
pnpm install                 # instala también los ganchos de lefthook
docker compose up -d
pnpm db:migrate && pnpm db:seed
pnpm dev
```

En Windows con PowerShell, copia los `.env` con:

```powershell
"apps/api", "apps/web", "apps/admin", "packages/db" | ForEach-Object { Copy-Item "$_/.env.example" "$_/.env" }
```

y clona en una ruta corta. El [README](README.md) explica cómo entrar al panel con el superadmin de desarrollo.

## Reglas del código

Las completas están en [`docs/06-convenciones.md`](docs/06-convenciones.md). Las que más se olvidan:

- **Solo `apps/api` importa `packages/db`.** La web y el panel hablan con la API por HTTP. El linter lo hace cumplir.
- **Toda tabla de ciudad lleva `tenant_id` y RLS**, y toda consulta corre dentro de `withTenant()`. Una tabla nueva necesita su prueba de aislamiento entre ciudades.
- **Todo texto visible es bilingüe.** Contenido en tablas `*_translations`; textos de interfaz en los archivos de mensajes de cada app (`es` y `en`). Nada de textos fijos en componentes.
- **Toda entrada se valida con Zod** en la API, con esquemas de `packages/shared`.
- **La autorización se decide en la API.** Ocultar un botón no es un control.
- **Cero secretos.** Solo `.env.example` con valores de desarrollo que sirven contra `localhost`.
- **Sin dependencias nuevas sin justificarlas** en `docs/decisiones.md`.
- Identificadores, rutas de API y commits en inglés; documentación en español.
- Sin `console.log`, `TODO` ni código muerto.

## Commits

Commits convencionales en inglés, pequeños y que se entiendan solos:

```
feat(api): add place publish endpoint
fix(web): keep the locale when changing city
docs: explain how to add a city
```

Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`. Antes de cada commit, lefthook corre gitleaks sobre lo preparado; si encuentra algo, no lo saltes: quita el secreto.

## Pruebas

```bash
pnpm lint        # Prettier y ESLint
pnpm typecheck   # tipos
pnpm test        # Vitest; las pruebas de integración usan PostgreSQL y Redis de Docker
pnpm e2e         # Playwright contra pnpm dev, que debe estar arriba
```

La primera vez que corras Playwright, instala el navegador:

```bash
pnpm --filter @andavibe/admin exec playwright install chromium
```

Los recorridos dejan datos en la base local; `pnpm db:clean-e2e` los borra.

- Toda regla de negocio y todo endpoint llevan prueba.
- Las pruebas de integración corren contra PostgreSQL de verdad, nunca contra simulaciones de la base.
- Los recorridos de la web pasan cada página por axe: un cambio de interfaz no puede romper la accesibilidad.

## Pull requests

1. Haz fork y crea una rama desde `main` con un nombre corto: `fix/route-map-zoom`, `docs/add-city-guide`.
2. Corre `pnpm lint`, `pnpm typecheck` y `pnpm test` antes de abrir el PR.
3. Si cambias algo que el plano describe, actualiza el doc en el mismo PR. Si cambias una decisión, anótala en `docs/decisiones.md`.
4. Abre el PR contra `main` y llena la plantilla: qué cambia, por qué, cómo lo probaste e issue relacionado.
5. El CI corre lint, tipos, pruebas, auditoría de dependencias, escaneo de secretos y Playwright. Un PR solo se integra con el CI en verde y la revisión de un mantenedor.
6. Un PR, un tema. Si encuentras otra cosa en el camino, abre otro issue.

## Traducciones y contenido

Los textos de interfaz viven en `apps/web/src/messages`, `apps/admin/src/messages` y `apps/api/src/messages` (el panel es solo en español en el piloto). Las reglas de redacción de fichas, rutas y agenda están en [`docs/10-contenido.md`](docs/10-contenido.md). Toda foto lleva crédito, licencia y texto alternativo en los dos idiomas.

## Seguridad

No abras issues públicos sobre vulnerabilidades. Sigue [`SECURITY.md`](SECURITY.md).

## Conducta

Al participar aceptas el [código de conducta](CODE_OF_CONDUCT.md).

## Licencia

Al contribuir aceptas que tu aporte se publique bajo la [AGPL-3.0](LICENSE), la licencia del proyecto.
