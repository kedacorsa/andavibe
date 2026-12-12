# AndaVibe: guía para agentes

Lee este archivo completo antes de tocar código. Es corto a propósito.

## Qué es

AndaVibe es una guía bilingüe (español e inglés) de lugares, rutas, escapadas y agenda cultural por ciudad. Cada ciudad es un tenant. Cali es la ciudad piloto. El alcance completo está en `docs/00-vision-y-alcance.md`.

## Regla principal: el plano manda

La versión anterior de este proyecto se construyó sin estructura y quedó desordenada. Por eso aquí el orden es fijo:

1. Lo que vas a construir ya está descrito en `docs/`. Léelo antes de escribir.
2. Si falta algo, o el plano está equivocado, **para**. Explica el problema, propón el cambio y espera aprobación. Luego actualiza el doc y anota la decisión en `docs/decisiones.md`. Solo después escribes el código.
3. Nunca dejes código que contradiga un doc. Si cambian juntos, van en el mismo commit.
4. No amplíes el alcance. Lo que no está en el sprint activo de `docs/09-backlog.md` no se construye, aunque parezca fácil.

## Mapa de documentos

| Necesitas saber | Lee |
| --- | --- |
| Qué entra y qué no en el piloto | `docs/00-vision-y-alcance.md` |
| Apps, paquetes, dominios y despliegue | `docs/01-arquitectura.md` |
| Tablas, tenants y RLS | `docs/02-modelo-de-datos.md` |
| Endpoints y formato de respuestas | `docs/03-api.md` |
| Rutas y pantallas de web y admin | `docs/04-pantallas.md` |
| Qué puede hacer cada rol | `docs/05-permisos.md` |
| Carpetas, nombres, ramas, pruebas | `docs/06-convenciones.md` |
| Los 20 controles de seguridad | `docs/07-seguridad.md` |
| Caché, límites y prueba de carga | `docs/08-escalabilidad.md` |
| Sprints y criterios de aceptación | `docs/09-backlog.md` |
| Fichas, lugares, rutas y agenda | `docs/10-contenido.md` |
| Cómo montar una ciudad nueva | `docs/agregar-ciudad.md` |
| Issues para recibir contribuciones | `docs/issues-iniciales.md` |
| Por qué se decidió cada cosa | `docs/decisiones.md` |

## Estructura del repo

```
apps/
  web/      Sitio público (Next.js). Solo lee de la API.
  admin/    Panel de administración (Next.js). Solo habla con la API.
  api/      API REST (Node, Express, TypeScript). Lo único que toca la base.
packages/
  db/       Esquema, migraciones SQL, seeds y cliente de base de datos.
  shared/   Esquemas Zod, tipos y constantes que comparten las tres apps.
  ui/       Tokens de diseño y componentes base.
docs/       El plano. Fuente de verdad.
prompts/    Prompts para arrancar y cerrar cada sprint.
.claude/commands/   Atajos de esos prompts: /sprint, /cierre, /seguridad, /plano, /pausa, /retomar.
```

Las tres apps son proyectos independientes: cada una tiene su `package.json`, sus variables de entorno, sus pruebas y su despliegue, y debe poder compilar sola.

`apps/web/AGENTS.md` y `apps/admin/AGENTS.md` los genera `next dev` (bloque `nextjs-agent-rules`, en `node_modules/next/dist/server/lib/generate-agent-files.js`) y se guardan en el repo para que el árbol quede limpio. Solo sirven como guía técnica de Next.js: ante cualquier diferencia mandan este archivo y `docs/`. No se editan a mano.

## Reglas que no se negocian

1. **Solo `apps/api` importa `packages/db`.** Ni `web` ni `admin` tocan la base de datos.
2. **Toda tabla de ciudad lleva `tenant_id` y RLS.** Toda consulta corre dentro de una transacción que fija `app.tenant_id`. Detalle en `docs/02-modelo-de-datos.md`.
3. **Todo texto visible es bilingüe.** El contenido va en tablas `*_translations`; los textos de interfaz en archivos de mensajes. Nada de textos fijos en componentes. La interfaz del admin es solo en español en el piloto, pero también sale de su archivo de mensajes (D-040).
4. **Toda entrada se valida con Zod** en la API, con esquemas de `packages/shared`. Nunca confíes en lo que llega del cliente.
5. **La autorización se decide en la API**, nunca en el cliente. Ocultar un botón no es un control.
6. **Cero secretos en el repo.** Solo archivos `.env.example`, uno por app y uno en `packages/db`. Sus valores son de desarrollo y solo sirven contra `localhost` (D-016, D-023).
7. **Sin dependencias nuevas sin justificarlas** en `docs/decisiones.md`.
8. **Identificadores en inglés, documentación en español.** Tablas, columnas, variables, rutas de API y commits en inglés.

## Cómo se trabaja un sprint

1. Lee este archivo, el sprint en `docs/09-backlog.md` y los docs que ese sprint cita.
2. Presenta un plan corto: tareas en orden, archivos que vas a crear y dudas. Espera el visto bueno.
3. Trabaja una tarea a la vez en la rama del sprint, `sprint-N`. Commits pequeños con mensaje convencional, y sube la rama al terminar cada bloque (D-061).
4. Antes de dar una tarea por terminada, corre `pnpm lint`, `pnpm typecheck` y `pnpm test`.
5. Al cierre, recorre la lista de `docs/07-seguridad.md` que aplique al sprint y los criterios de aceptación. Reporta qué pasó y qué no, con evidencia.

## Definición de terminado

Una tarea está terminada cuando:

- Cumple su criterio de aceptación de `docs/09-backlog.md`.
- Tiene pruebas, y `lint`, `typecheck` y `test` pasan.
- Respeta tenants, idiomas, validación y permisos.
- Los docs reflejan lo que quedó construido.
- No dejó `TODO`, código muerto ni `console.log`.

## Lectura económica

Los docs suman unos 45 000 tokens; no se leen enteros por costumbre (D-049).

- Busca antes de leer: `grep -n` para ubicar y luego lee solo ese rango (`Read` con `offset` y `limit`, o `sed -n 'a,bp'`).
- Lee los docs por sección: `grep -n '^#' doc.md` y después `awk -v h="## Título" 'index($0,h)==1{p=1;print;next} p&&/^##? /{exit} p' doc.md`.
- `docs/decisiones.md` nunca entero: busca la D-0xx que necesitas.
- No releas un archivo que ya está en el contexto ni lo leas de nuevo después de editarlo.
- Salidas largas de comandos, filtradas: `| tail -30`, `--reporter=dot`, `git diff --stat` antes que el diff completo.
- Al terminar el día, `/pausa`. Al volver, `/retomar`.

## Comandos

Existen desde el sprint 0. Si alguno no está, créalo en vez de inventar otro nombre.

```
pnpm install            Instala todo
docker compose up -d    Levanta PostgreSQL con PostGIS y Redis
pnpm dev                Levanta web, admin y api
pnpm lint               Linter
pnpm typecheck          Tipos
pnpm test               Pruebas
pnpm db:migrate         Aplica migraciones
pnpm db:seed            Carga datos de prueba (tenant Cali)
pnpm db:reset-2fa <correo>  Reinicia el doble factor de una cuenta (D-037)
pnpm db:clean-e2e       Borra de la base local lo que dejan los recorridos de Playwright (D-060)
pnpm e2e:reset-signup-limit  Vacía el límite de registros del Redis local; lo corre Playwright de la web (D-060)
pnpm mail:last          Muestra el último correo guardado en apps/api/.mail/ con sus enlaces (D-059)
```

## Entorno local

El desarrollo es en Windows con PowerShell. Fallas ya conocidas:

- La imagen de base de datos es `postgis/postgis:16-3.4`, no `postgres:16`.
- En PowerShell el operador `<` no sirve para redirigir a `docker exec`. Usa `Get-Content archivo.sql | docker exec -i contenedor psql ...`.
- Si Next.js se queda sin memoria en desarrollo, usa `NODE_OPTIONS=--max-old-space-size=4096`.
- La versión de Node se fija en `.nvmrc` en el sprint 0 y no se cambia sin anotarlo en `docs/decisiones.md`.
- Con el repo en una ruta muy larga, los comandos con `pnpm --filter` (`db:migrate`, `db:seed`) fallan con `os error 3`: pnpm 12 supera el límite de 260 caracteres de Windows. Trabaja en una ruta corta.
- Justo después de `winget install`, una terminal ya abierta no ve el programa nuevo en el `PATH`. Abre otra.
- Al terminar, apaga siempre los servidores de desarrollo que levantaste (`pnpm dev`, o la API y el admin por separado) y los contenedores con `docker compose stop`. Confirma que los puertos 3000, 3001 y 4000 quedaron libres.
- Antes de instalar o actualizar dependencias, apaga los servidores de desarrollo. Con `next dev` corriendo, el cambio en `node_modules` lo deja sin sus archivos y responde 500 hasta reiniciarlo (D-046).
