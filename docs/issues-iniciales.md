# Issues iniciales

Borradores de issues para abrir en GitHub y recibir a las primeras personas que contribuyan. Cada uno trae título (en inglés, como los commits), etiquetas, descripción y criterios de aceptación. Al crearlo en GitHub, se copia tal cual y se borra de esta lista.

Ninguno amplía el alcance del piloto: son mejoras de calidad, documentación y pruebas, o tareas que ya están en el backlog. Un cambio de plano sigue pasando por `docs/decisiones.md`.

---

## 1. Timezone picker in the city form

**Etiquetas:** `good first issue`, `admin`

**Descripción.** En **Plataforma → Ciudades** (`apps/admin/src/features/platform/cities-screen.tsx`) la zona horaria es un campo de texto libre. Un error de tipeo (`America/Bogota ` o `bogota`) solo se descubre cuando la base lo rechaza en `create_tenant` (migración `0009`). Un selector con las zonas IANA del navegador (`Intl.supportedValuesOf('timeZone')`) evita el error y no necesita dependencias.

**Criterios de aceptación**

- [ ] El campo es un `<select>` con las zonas IANA, con `America/Bogota` por defecto.
- [ ] La etiqueta sale de `apps/admin/src/messages/es.json`; nada de textos fijos.
- [ ] La prueba de la pantalla cubre que el valor elegido llega en el cuerpo de `POST /v1/admin/tenants`.
- [ ] `pnpm lint`, `pnpm typecheck` y `pnpm test` pasan.

---

## 2. Validate IANA timezones with Zod in the API

**Etiquetas:** `good first issue`, `api`, `shared`

**Descripción.** `createTenantInputSchema` y `updateTenantInputSchema` (`packages/shared/src/schemas/admin-platform.ts`) aceptan cualquier texto de hasta 64 caracteres como zona horaria. La base la valida contra `pg_timezone_names`, pero la regla del proyecto es validar toda entrada con Zod antes de llegar a la base (`CLAUDE.md`, regla 4).

**Criterios de aceptación**

- [ ] Una zona desconocida responde 400 con `details: [{ "path": "timezone", ... }]` sin llegar a la base.
- [ ] La validación usa `Intl` de Node, sin dependencias nuevas.
- [ ] Pruebas en `packages/shared` (válida, inválida, con espacios) y una de integración en la API.

---

## 3. Accessibility checks (axe) in the admin walkthroughs

**Etiquetas:** `good first issue`, `admin`, `accessibility`, `tests`

**Descripción.** Los recorridos de la web pasan cada página por axe (`apps/web/e2e/public-site.spec.ts`), pero los del panel (`apps/admin/e2e`) no. Los editores también usan lector de pantalla y teclado.

**Criterios de aceptación**

- [ ] Los recorridos del panel revisan con axe el inicio de sesión, la lista de lugares, el formulario de lugar y el editor de rutas.
- [ ] Las violaciones que aparezcan se corrigen en el mismo PR o se abren como issues aparte, enlazados.
- [ ] Si hace falta sumar `@axe-core/playwright` a `apps/admin/package.json`, se anota en `docs/decisiones.md` (ya lo usa la web, con la misma versión).
- [ ] `pnpm e2e` pasa en local y en el CI.

---

## 4. English translation of the add-a-city guide

**Etiquetas:** `good first issue`, `documentation`, `i18n`

**Descripción.** `docs/agregar-ciudad.md` es la guía para que alguien monte AndaVibe en su ciudad. Está en español, y muchas ciudades que podrían usarla trabajan en inglés o en portugués.

**Criterios de aceptación**

- [ ] `docs/en/add-a-city.md` traduce la guía completa; rutas, nombres de campos y comandos quedan idénticos.
- [ ] `README.md` (sección en inglés) enlaza la traducción.
- [ ] Una línea al inicio de cada versión enlaza a la otra.

---

## 5. Contributor setup notes for macOS and Linux

**Etiquetas:** `good first issue`, `documentation`

**Descripción.** El proyecto se desarrolló en Windows con PowerShell y las notas de entorno (`CLAUDE.md`, "Entorno local") son de Windows. Falta probar el arranque desde cero en macOS y Linux y anotar lo que difiera: instalación de gitleaks, `corepack`, permisos de Docker, puertos ocupados.

**Criterios de aceptación**

- [ ] Alguien corre los pasos de `CONTRIBUTING.md` desde un clon limpio en macOS o Linux y deja `pnpm test` en verde.
- [ ] `CONTRIBUTING.md` suma una sección corta con lo que fue distinto, o confirma que no hubo diferencias.

---

## 6. Example themes for new cities

**Etiquetas:** `good first issue`, `ui`, `documentation`

**Descripción.** Toda ciudad nace con el tema Verde Pacífico de Cali (`VERDE_PACIFICO` en `packages/shared`). Quien monta una ciudad nueva tiene que inventar cinco colores y dos fuentes que cumplan contraste. Unos temas de ejemplo, documentados, le ahorran ese trabajo.

**Criterios de aceptación**

- [ ] Tres temas de ejemplo con la forma de `tenantThemeSchema`, documentados en `docs/agregar-ciudad.md` como JSON para pegar en **Ajustes**.
- [ ] Cada tema pasa la revisión de contraste de `packages/ui/src/contrast.ts` (texto sobre fondo y sobre primario), con una prueba que lo demuestre.
- [ ] Fuentes disponibles en Google Fonts.

---

## 7. Development seed for a second city

**Etiquetas:** `help wanted`, `db`, `multi-tenant`

**Descripción.** El seed solo carga Cali (`packages/db/seeds/data/cali.ts`). Con una sola ciudad es fácil no ver errores que solo aparecen con varias: cachés sin el slug en la clave, enlaces que asumen Cali, el selector de ciudad del panel. Una segunda ciudad pequeña de desarrollo los hace visibles en local y en los recorridos.

**Criterios de aceptación**

- [ ] `packages/db/seeds/data/` suma una ciudad de muestra con 3 lugares, 1 zona y textos en los dos idiomas, con fotos de la nube `demo`.
- [ ] `pnpm db:seed` la carga y sigue siendo idempotente.
- [ ] Las pruebas de aislamiento de `packages/db` y la prueba del seed pasan.
- [ ] Se discute en el issue si la ciudad va en `draft` o `active` antes de escribir código, y se anota en `docs/decisiones.md`.

---

## 8. Load test scripts for the launch gate

**Etiquetas:** `help wanted`, `performance`, `sprint-7`

**Descripción.** El sprint 7 pide una prueba de carga antes de lanzar (`docs/08-escalabilidad.md`, "Prueba de carga"): 500 usuarios simultáneos durante 10 minutos, el mismo escenario con caché frío y una ráfaga de inicios de sesión. Los guiones se pueden escribir y probar en local desde ya.

**Criterios de aceptación**

- [ ] Se propone la herramienta en el issue y se anota en `docs/decisiones.md` antes de agregarla.
- [ ] Guiones para los tres escenarios, que leen la URL base de una variable de entorno y nunca apuntan a producción por defecto.
- [ ] Un comando documentado para correrlos contra `pnpm dev` en local.
- [ ] Los resultados de una corrida local quedan en `docs/` como ejemplo del formato.

---

## 9. City selector at the web root

**Etiquetas:** `help wanted`, `web`, `multi-tenant`

**Descripción.** La raíz `/` de la web redirige a `DEFAULT_CITY` (`apps/web/src/lib/config.ts`). `docs/04-pantallas.md` dice que con más ciudades será un selector. Es la pieza que convierte una instalación en una plataforma multi-ciudad visible. Va después del lanzamiento del piloto: primero se acuerda el diseño en el issue.

**Criterios de aceptación**

- [ ] Con una sola ciudad activa, la raíz sigue redirigiendo como hoy.
- [ ] Con dos o más, muestra las ciudades activas de `GET /v1/tenants` en el idioma del navegador, con su tema.
- [ ] Textos en `apps/web/src/messages/es.json` y `en.json`; pasa axe en escritorio y celular.
- [ ] `docs/04-pantallas.md` actualizado en el mismo PR.

---

## 10. Dev container for one-click setup

**Etiquetas:** `help wanted`, `dx`

**Descripción.** Montar el entorno pide Node 24, pnpm, Docker y gitleaks en la versión correcta. Un dev container (`.devcontainer/`) lo deja listo en VS Code o GitHub Codespaces y baja la barrera para la primera contribución.

**Criterios de aceptación**

- [ ] `.devcontainer/devcontainer.json` con Node de `.nvmrc`, pnpm de `packageManager` y gitleaks con la versión y el SHA-256 del CI.
- [ ] PostgreSQL con PostGIS y Redis desde el `docker-compose.yml` existente, sin duplicar configuración.
- [ ] Al abrirlo, `pnpm install`, `pnpm db:migrate` y `pnpm db:seed` corren solos y `pnpm test` pasa.
- [ ] `CONTRIBUTING.md` explica cómo usarlo; la decisión queda en `docs/decisiones.md`.
