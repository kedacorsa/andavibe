# 06. Convenciones del repo

El desorden de la versión anterior vino de no tener reglas. Estas son pocas y se cumplen siempre.

## Idioma

| Qué | Idioma |
| --- | --- |
| Código, tablas, columnas, rutas de API, nombres de archivo | Inglés |
| Mensajes de commit | Inglés |
| Documentación en `docs/` y prompts | Español |
| Rutas visibles de la web | Traducidas por idioma |
| Textos de interfaz | Archivos de mensajes, nunca fijos en componentes |

## Estructura por app

`apps/api`

```
src/
  modules/
    places/
      places.routes.ts      Rutas y middlewares
      places.controller.ts  Recibe y responde; sin lógica de negocio
      places.service.ts     Reglas de negocio
      places.repo.ts        Consultas; siempre recibe la transacción del tenant
      places.test.ts
    interactions/           Además de lo habitual, interactions.queue.ts: la cola que vuelca los contadores cada 5 minutos (D-082)
  middleware/               tenant, session, csrf, rateLimit, authorize, validate, errors
  lib/                      redis, cloudinary, logger, cache
  messages/                 es.json, en.json: textos de los correos
  config.ts                 Variables de entorno validadas al arrancar
  app.ts                    createApp(deps): recibe base, Redis, logger y correo, para poder probarla
  server.ts                 Arranque y apagado ordenado
  mail-last.ts              pnpm mail:last: el último correo guardado en .mail/ (D-059)
  reset-signup-limit.ts     pnpm e2e:reset-signup-limit: vacía el límite de registro de un Redis local antes de los recorridos de la web (D-060)
tests/                      Ayudantes y preparación de las pruebas de integración; panel.ts arma el panel de una ciudad
```

Un módulo por recurso. Los módulos no se importan entre sí por dentro: si uno necesita a otro, usa su servicio.

`apps/web` y `apps/admin`

```
src/
  app/                      Rutas de Next.js
  features/
    places/                 Componentes, hooks y llamadas a la API de ese recurso
  components/               Componentes compartidos dentro de la app
  lib/                      Cliente de API, i18n, utilidades
  messages/                 es.json, en.json
  architecture.test.ts      Falla si la app alcanza packages/db
AGENTS.md                   Lo genera next dev (nextjs-agent-rules); guía técnica de Next, no manda sobre CLAUDE.md ni docs/
e2e/                        Recorridos de Playwright de cada app; en el admin, clean.ts corre pnpm db:clean-e2e antes y después (D-060, D-073)
e2e/reset-signup-limit.ts   En la web: vacía el límite de registro antes de los recorridos (D-060)
e2e-production/             Solo en la web: pruebas contra next build y next start, con su propia configuración (D-089)
```

`packages/db`

```
src/schema/                 Un archivo por grupo de tablas; columns.ts con tipos comunes y la política por ciudad
src/client.ts               Conexión y withTenant
src/env.ts                  Variables obligatorias, sin valores por defecto
src/migrate.ts              Aplica migraciones con el rol de migraciones
src/reset-2fa.ts            pnpm db:reset-2fa: reinicia el doble factor de una cuenta (D-037)
src/clean-e2e.ts            pnpm db:clean-e2e: borra lo que dejan los recorridos, solo en una base local (D-060)
src/index.ts                Lo que importa la API
migrations/                 SQL numerado
seeds/                      Seed de desarrollo; seeds/data con sus datos
tests/                      Aislamiento por ciudad, cobertura de RLS, roles y seed
docker/                     Inicio de la base local: roles, extensiones y bases
```

`packages/shared`

```
src/constants/              Roles, locales, estados, tipos y el tema por defecto
src/schemas/                Esquemas Zod; los tipos se derivan de ellos
src/index.ts
```

`packages/ui`

```
src/theme.ts                Tema de ciudad a variables CSS
src/tokens.css              Generado desde VERDE_PACIFICO; no se edita a mano
scripts/                    write-tokens.ts genera tokens.css
```

## Nombres

| Elemento | Formato | Ejemplo |
| --- | --- | --- |
| Archivos | `kebab-case`, o `recurso.capa.ts` en la API | `place-card.tsx`, `places.service.ts` |
| Componentes React | `PascalCase` | `PlaceCard` |
| Funciones y variables | `camelCase` | `getPlaceBySlug` |
| Constantes | `UPPER_SNAKE_CASE` | `MAX_PAGE_SIZE` |
| Tablas y columnas | `snake_case` | `place_translations`, `tenant_id` |
| Esquemas Zod | `camelCase` con sufijo `Schema` | `createPlaceSchema` |
| Tipos | `PascalCase` | `Place`, `CreatePlaceInput` |
| Variables de entorno | `UPPER_SNAKE_CASE` | `DATABASE_URL` |

## TypeScript

- Modo estricto en todo el repo.
- Sin `any`. Si de verdad hace falta, lleva un comentario que explique por qué.
- Los tipos de entrada y salida se derivan de los esquemas Zod; no se escriben dos veces.
- Funciones cortas, con un solo propósito. Si un archivo pasa de unas 300 líneas, se divide.

## Git

- Rama principal: `main`, siempre desplegable.
- Una rama por sprint: `sprint-N`, por ejemplo `sprint-4`, que nace de `main`. Se sube al terminar cada bloque de trabajo, para que el CI corra seguido (D-061).
- Una tarea experimental, que puede descartarse, va en su propia rama desde `sprint-N` y vuelve a ella solo si se queda.
- Un PR por sprint: después del cierre, la rama del sprint se integra a `main` con merge commit, para conservar los commits pequeños, y luego se borra. Los sprints 1 y 2 usaron una rama por tarea (D-035).
- Commits convencionales en inglés: `feat(api): add place publish endpoint`.
- Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`.
- Commits pequeños. Un commit, un cambio que se entiende solo.
- Se integra a `main` por pull request, con CI en verde. El cierre de sprint verifica el CI antes de abrir el PR, y el ruleset de `main` propuesto en D-025 lo exige cuando esté activo.
- Nunca se hace commit de `.env`, respaldos ni credenciales.
- Antes de cada commit, lefthook corre gitleaks sobre los cambios preparados (D-020).

## Pruebas

| Tipo | Herramienta | Qué cubre |
| --- | --- | --- |
| Unidad | Vitest | Servicios, validaciones, permisos |
| Integración | Vitest con base real en Docker | Endpoints, RLS, aislamiento entre ciudades |
| Recorridos | Playwright | Ver un lugar, iniciar sesión, crear y publicar un lugar, aprobar un evento. Viven en `apps/admin/e2e` y `apps/web/e2e` y corren con `pnpm e2e`, uno detrás del otro, seguidos de la prueba de caché de `apps/web/e2e-production` (D-089), y fuera de `pnpm test` (D-046, D-073). Los de la web pasan cada página por axe y corren en escritorio y en celular |

- Toda regla de negocio y todo endpoint tienen prueba.
- Las pruebas de integración corren contra PostgreSQL de verdad, nunca contra simulaciones de la base.
- Una tarea sin pruebas no está terminada.

## Calidad automática

CI corre en cada push y en cada pull request, en `ubuntu-24.04` fijo, con dos jobs (D-041):

- `ci`, en este orden: instalación, lint, tipos, pruebas, pruebas de los scripts del CI y auditoría de dependencias (`pnpm audit`, falla ante vulnerabilidades altas o críticas). La auditoría se reintenta hasta 3 veces, con espera creciente, solo si no pudo llegar al registro; una vulnerabilidad falla de inmediato.
- `secrets`: escaneo de secretos (gitleaks sobre todo el historial). Corre aparte, así que una falla del otro job nunca lo apaga.
- `e2e`: los recorridos de Playwright contra la API, la base sembrada y el build de producción del admin y de la web (D-046, D-073).

Si algo falla, no se integra.

## Dependencias

- Antes de agregar una, revisa si ya hay algo en el repo que lo resuelva.
- Toda dependencia nueva se anota en `decisiones.md` con el motivo.
- Versiones fijas en `package.json`. Las actualizaciones van en su propia rama. Al subir `next`, revisar los pendientes que dependen de su versión (D-088).

## Errores y logs

- La API lanza errores tipados con `code`; un solo manejador los convierte en la respuesta estándar.
- Nunca se devuelve al cliente un mensaje interno, una traza ni una consulta SQL.
- Logs en JSON con identificador de petición y ciudad. Nunca se registran contraseñas, tokens, cookies ni correos completos.
- Sin `console.log` en código integrado; se usa el logger.

## Comentarios

Se comenta el porqué, no el qué. Si el código necesita un comentario para entenderse, primero intenta nombrarlo mejor.

## Cuando el plano y la realidad no coinciden

1. Para.
2. Describe la diferencia y propón una salida.
3. Con el visto bueno, actualiza el doc y anótalo en `decisiones.md`.
4. Después, el código.
