# Registro de decisiones

Cada decisión que cambia el plano se anota aquí, con fecha y motivo. Las más nuevas van arriba. Si una decisión reemplaza a otra, se marca la anterior como reemplazada; no se borra.

Formato:

```
## D-000. Título
Fecha: AAAA-MM-DD
Estado: Vigente | Reemplazada por D-000
Decisión: qué se decidió
Motivo: por qué
Consecuencias: qué cambia en docs y código
```

---

## D-089. Páginas de contenido en caché, también con filtros
Fecha: 2026-12-11
Estado: Vigente
Decisión: Las páginas de contenido de la web se guardan en caché al generarse en su primera visita: cada una declara `generateStaticParams` con una lista vacía, sin páginas en el build. Salen con `s-maxage` de 10 minutos o 1 hora, según `04-pantallas.md`, y pueden servirse vencidas un día como máximo mientras se regeneran (`expireTime`). Para que también queden en caché los listados con filtros o con cursor, `proxy.ts` los lleva a una dirección interna con los filtros en la ruta (`places/list/{filtros}`), en un orden fijo; el visitante sigue viendo `?zone=oeste&free=1`, y otros parámetros, como los de una campaña, no crean páginas nuevas. El servidor ya no envía la cookie de idioma en las páginas; la escribe el navegador al cambiar de idioma. La navegación y el selector de idioma toman la página actual de las carpetas (`usePage`) y no de la dirección.
Motivo: El cierre del sprint 5 encontró que en producción todas las páginas de ciudad salían con `no-store` desde el sprint 4: solo los datos estaban en caché. Next genera en cada visita una ruta con parámetros que no declara `generateStaticParams`, y también cualquiera que lea `searchParams`. Una caché compartida no guarda respuestas con `Set-Cookie`. Y una página guardada se genera con su dirección interna, así que leer la dirección daba un valor en el servidor y otro en el navegador.
Consecuencias: `apps/web/e2e-production/cache.spec.ts` corre contra `next start` y falla si una página de contenido sale con `no-store`, con cookie o sin `HIT`. Toma las páginas de `routing.ts`, así que una página nueva entra sola; las que no son de contenido (Buscar y Guardados) se listan ahí. Una página de contenido nueva no puede leer `searchParams` en el servidor: la agenda del sprint 6, que lleva filtros, usa el mismo camino que los listados. Las etiquetas de D-071 expiran la página completa, incluidos los 404 guardados. En Vercel esa invalidación llega también al CDN; con otro CDN delante habría que purgarlo aparte. Actualizados `04-pantallas.md`, `06-convenciones.md` y `08-escalabilidad.md`.

## D-088. Enlaces de idioma repetidos tras navegar en celular (Next 16.4.6)
Fecha: 2026-12-11
Estado: Vigente
Decisión: La prueba de la ficha de ruta (`apps/web/e2e/routes-getaways.spec.ts`) ya no exige un solo `<link rel="alternate" hreflang="en">` en el `<head>`; exige que el de la ruta exista una vez. El problema se deja anotado y se revisa en cada actualización de `next`.
Motivo: Con Next 16.4.6 en desarrollo y el perfil `mobile` de Playwright (Pixel 7), después de dos navegaciones dentro del sitio el `<head>` conserva los enlaces `alternate` de la primera página además de los de la actual. Cómo reproducirlo: `pnpm dev`, luego en `apps/web` `npx playwright test e2e/routes-getaways.spec.ts --project=mobile` con la aserción anterior (`toHaveCount(1)` sobre `link[rel="alternate"][hreflang="en"]`), o a mano: abrir `/es/cali` con emulación de Pixel 7, tocar Rutas en la barra inferior, tocar "Cali en un día" y contar los `alternate`: salen los de `/es/cali` y los de la ruta. En escritorio no pasa, y tampoco con clics por JavaScript en el panel del navegador. Se descartó que venga del sprint 5: falla igual sin el `SessionProvider`, con el layout de ciudad anterior y sin el botón Guardar. Los buscadores cargan cada página por separado, así que no afecta el SEO.
Consecuencias: Al subir la versión de `next`, volver a correr la prueba con la aserción anterior; si pasa en los dos perfiles, se restaura y esta decisión se marca como reemplazada. Si sigue, se reporta a Next con este caso.

## D-087. La entrada con Google se prueba con el cliente real en el sprint 7
Fecha: 2026-12-11
Estado: Vigente
Decisión: En el sprint 5 la entrada con Google queda construida (PKCE, estado en Redis, cuenta nueva o vinculada por correo verificado) y probada con el proveedor simulado `MemoryGoogle` en `signup.test.ts`. La prueba contra el cliente OAuth real pasa a la tarea 17 del sprint 7.
Motivo: Lo pidió el dueño del proyecto al probar el sprint 5. Una prueba con el cliente real exige iniciar sesión con una cuenta de Google de una persona, que no se automatiza.
Consecuencias: Agregada la tarea 17 del sprint 7 en `09-backlog.md`. Sin credenciales de Google la API sigue respondiendo 404 en `/v1/auth/google` fuera de producción; en producción las exige (D-078).

## D-086. Código abierto con AGPL-3.0 y archivos de comunidad
Fecha: 2026-12-10
Estado: Vigente
Decisión: El repo es público con licencia AGPL-3.0-only (`LICENSE` y campo `license` en cada `package.json`). Se suman `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1), `SECURITY.md` (reporte privado por GitHub Security Advisories), `CHANGELOG.md`, plantillas de issues y PR en `.github/`, la guía `docs/agregar-ciudad.md` y los issues iniciales en `docs/issues-iniciales.md`. Los paquetes siguen `private`: nada se publica en npm sin otra decisión. El CI de D-041 no cambia.
Motivo: Que cualquier ciudad pueda montar su propia guía. La AGPL obliga a compartir los cambios también cuando el código solo se sirve por la web, que es como se usa AndaVibe; una licencia permisiva dejaría cerrar una copia servida como SaaS. "Only" deja al dueño del repo decidir si adopta una versión futura de la licencia.
Consecuencias: README reescrito en español e inglés. Los aportes externos entran por PR contra `main` con CI en verde, además de las ramas de sprint de `06-convenciones.md`. Agregados los dos docs nuevos al mapa de `CLAUDE.md`. Sin dependencias nuevas.

## D-085. Captcha del tope por cuenta pasa al sprint 7
Fecha: 2026-12-10
Estado: Vigente
Decisión: El tope suave por cuenta del inicio de sesión (D-034) sigue rechazando con 429 durante 15 minutos. Que pida captcha en lugar de rechazar pasa a la tarea 16 del sprint 7.
Motivo: D-034 lo anunciaba para el sprint 5, pero el backlog del sprint 5 no lo tenía como tarea, y el sprint ya trae registro, Google y captcha en dos formularios.
Consecuencias: Actualizados D-034 y el sprint 7 de `09-backlog.md`.

## D-084. Analítica con Cloudflare Web Analytics
Fecha: 2026-12-10
Estado: Vigente
Decisión: La web mide visitas con Cloudflare Web Analytics: un script (`static.cloudflareinsights.com/beacon.min.js`) que manda a `cloudflareinsights.com`, sin cookies ni almacenamiento en el navegador. El token del sitio va en `NEXT_PUBLIC_CF_ANALYTICS_TOKEN`, que es público por diseño. Vacío, el script no se carga, como en desarrollo y en las pruebas. La CSP de la web suma esos dos orígenes solo cuando hay token. No se instala ningún paquete.
Motivo: Sin cookies no hace falta banner de consentimiento y se recoge lo mínimo (Ley 1581, `07-seguridad.md`). Es gratuita, no depende del hosting de la web y es el mismo proveedor de Turnstile.
Consecuencias: Se cierra la decisión abierta del sprint 5. Actualizados `01-arquitectura.md` y `04-pantallas.md`. Las interacciones por ficha (vista, cómo llegar, compartir) siguen en `interactions_daily`; la analítica solo cuenta visitas y páginas.

## D-083. PWA: instalación en el celular se confirma en el sprint 7
Fecha: 2026-12-10
Estado: Vigente
Decisión: En el sprint 5 la web lleva manifiesto (`app/manifest.ts`), íconos de 192 y 512 px (también *maskable*) y el ícono de Apple, y se prueba que Chrome de escritorio la ofrece para instalar. La instalación en un celular se confirma en el sprint 7, cuando haya HTTPS. Los íconos son provisionales, hechos con los colores del tema de Cali, mientras no haya logo.
Motivo: Un celular solo instala una PWA servida por HTTPS, y en local la web corre en `http://localhost`. Chrome de escritorio acepta `localhost` como origen seguro.
Consecuencias: Ajustado el criterio del sprint 5 y agregada la tarea 15 del sprint 7 en `09-backlog.md`. Sin service worker: el piloto no tiene modo sin conexión. Los íconos no son archivos: los dibuja `apps/web/src/features/pwa/app-icon.tsx` con `next/og` (incluido en Next) a partir de los colores de Verde Pacífico, y se sirven en `/icons/*.png`, `/icon` y `/apple-icon`; el proxy de idiomas no toca esas dos últimas. Cambiar el logo es cambiar ese archivo. La prueba `e2e/pwa.spec.ts` pide a Chrome sus errores de instalación y espera ninguno.

## D-082. BullMQ desde el sprint 5 para volcar interacciones
Fecha: 2026-12-10
Estado: Vigente
Decisión: Se instala `bullmq` en la API. La cola `interactions` tiene un trabajo repetible cada 5 minutos que vuelca los contadores de Redis a `interactions_daily`. `POST /v1/{city}/interactions` suma con `HINCRBY` en un hash por ciudad y día (`interactions:{tenantId}:{día}`), con campos `{tipo}:{id}:{kind}`; ni la clave ni los campos llevan usuario o IP. El volcado escribe el total del día con `GREATEST(actual, nuevo)`, nunca una suma, así que repetirlo deja el mismo número. Cubre hoy y ayer, en la zona horaria de la ciudad, y las claves vencen a los dos días. El trabajador corre en el proceso de la API, con un trabajo a la vez.
Motivo: El plano pide que todo trabajo sea reintentable y seguro de repetir (`08-escalabilidad.md`). Un `setInterval` en cada instancia se repetiría por instancia y no se reintenta. BullMQ ya estaba elegido para la cola (`01-arquitectura.md`) y usa el mismo `ioredis` que la API.
Consecuencias: Dependencia nueva `bullmq` (6.7.13, MIT) en `apps/api`. La conecta `modules/interactions/interactions.queue.ts` desde `server.ts`, con su propio cliente de Redis, que espera si Redis se cae; un volcado que falla se reintenta hasta 3 veces. Al apagar la API se espera a que termine el volcado en curso. El script de instalación de `msgpackr-extract`, que viene con BullMQ, queda bloqueado en `pnpm-workspace.yaml`: es una mejora opcional de velocidad. En el Redis de producción la política de memoria debe ser `noeviction`, como pide BullMQ, o podría borrar la cola al llenarse. Actualizados `03-api.md`, `02-modelo-de-datos.md` y `08-escalabilidad.md`. El sprint 6 suma a esta cola los correos, la extracción y las limpiezas diarias.

## D-081. Turnstile con llaves de prueba solo en desarrollo
Fecha: 2026-12-10
Estado: Vigente
Decisión: `POST /v1/auth/register` y `POST /v1/auth/password/forgot` exigen `captchaToken`, que la API revisa con `siteverify` de Turnstile, con tiempo máximo de 3 segundos, antes de cualquier otra cosa. `.env.example` trae las llaves de prueba públicas de Cloudflare que siempre aprueban (`1x0000000000000000000000000000000AA` en la API y `1x00000000000000000000AA` en la web). La configuración de la API exige `TURNSTILE_SECRET_KEY` y se niega a arrancar en producción con cualquiera de las llaves de prueba de Cloudflare. Las pruebas de la API cambian el verificador por uno en memoria, sin red.
Motivo: El control 12 pide rechazar el registro sin captcha válido. Las llaves de prueba dejan trabajar en local sin cuenta, y negarse a arrancar con ellas en producción evita desplegar un captcha que lo aprueba todo.
Consecuencias: Actualizados `03-api.md` y `01-arquitectura.md`. La CSP de la web suma `challenges.cloudflare.com` en `script-src` y `frame-src`. Si Turnstile no responde a tiempo, el registro responde 503 en vez de dejar pasar.

## D-080. Favoritos y visitas: destinos, consultas por usuario y estado en la ficha
Fecha: 2026-12-10
Estado: Vigente
Decisión: En el sprint 5 la API acepta favoritos de tipo `place` (lugares y escapadas) y `route`; `event` llega con la agenda. El `CHECK` de la tabla ya lo admite, para no migrar otra vez. Toda consulta corre con `withTenant` y el `app.user_id` de la sesión, y la política `own_rows` (`AS RESTRICTIVE`) limita cada fila a su dueño. Se agregan `GET /v1/{city}/me/favorites/{type}/{id}` y `GET /v1/{city}/me/visits/{placeId}`, para que la ficha, que sale de caché, pida en el navegador solo su propio estado y no la lista entera. Guardar un favorito nuevo suma una interacción `save`.
Motivo: El contrato no tenía cómo preguntar por un solo destino, y cargar la lista completa en cada ficha no escala ni respeta el máximo de 50 por página (control 17).
Consecuencias: Actualizados `03-api.md`, `02-modelo-de-datos.md` y `04-pantallas.md`. Como las rutas de favoritos y visitas llevan el `id`, la ficha de lugar y el detalle de ruta lo agregan a su respuesta.

## D-079. Eliminar la cuenta
Fecha: 2026-12-10
Estado: Vigente
Decisión: `DELETE /v1/me` borra al usuario, y la base borra en cascada sus sesiones, tokens, cuentas de Google, membresías, favoritos y visitas. Hay dos casos que no se borran: el superadmin y quien es el único admin de una ciudad. Los dos responden 409, con un mensaje que explica por qué y, para el último admin, qué ciudades quedarían sin admin. La revisión del último admin y el borrado van en la misma transacción.
Motivo: Sin superadmin nadie administra la plataforma, y una ciudad sin admin no puede invitar ni cambiar su equipo. Quien está en ese caso primero nombra otro admin.
Consecuencias: Corregida la tabla de borrados de `02-modelo-de-datos.md`. Actualizados `03-api.md` y `04-pantallas.md`.

## D-078. Cuentas públicas: registro, Google, verificación y pantallas
Fecha: 2026-12-10
Estado: Vigente
Decisión:
- **Registro:** `POST /v1/auth/register` crea la cuenta, abre una sesión de usuario público (30 días) y envía el correo de verificación. Se puede guardar sin verificar el correo; un aviso pide verificarlo. Un correo ya registrado responde 409 `email_taken`. Cuenta con un tope propio de 5 por hora por IP.
- **Reenviar verificación:** `POST /v1/auth/email/resend`, con sesión, 202, máximo 3 correos de verificación por hora por cuenta, y dentro del tope de 5 por hora por IP de recuperación y verificación.
- **Google:** flujo OpenID Connect con `state` y PKCE guardados en Redis por 10 minutos, sin paquetes nuevos: la API cambia el código por los datos del usuario directamente con Google (`fetch`). Solo se acepta un correo que Google marque como verificado; si ya existe una cuenta con ese correo, se vincula. `next` solo admite rutas de la web que empiezan por `/es/` o `/en/`. Nueva variable `API_URL` para armar la dirección de vuelta.
- **Pantallas nuevas:** `/{locale}/verificar` y `/{locale}/verify`, y la página de recuperar con `?token=` para la contraseña nueva.
Motivo: Registrarse sin esperar la verificación quita fricción en una cuenta que solo guarda favoritos. Avisar que un correo ya existe deja saber si alguien tiene cuenta, pero el captcha y el tope por IP lo vuelven lento y caro, y la alternativa (fingir que se creó) confunde a quien olvidó que ya tenía cuenta. Vincular solo correos verificados por Google evita que alguien tome una cuenta ajena con un correo sin confirmar.
Consecuencias: Actualizados `03-api.md` y `04-pantallas.md`. Al topar los correos de verificación aparece el tope por cuenta. Las páginas sin ciudad de la web viven en `/{locale}/{segmento}`, al mismo nivel que `/{locale}/{city}`, así que sus segmentos en los dos idiomas (`login`, `registro`, `privacy`...) se suman a `RESERVED_CITY_SLUGS` y a `create_tenant` (migración `0012`), como pide D-044; `login` ya existía desde el sprint 4 sin estar reservado. Una prueba de `apps/web` falla si una página fija falta en la lista.

## D-064. Aviso de cross-spawn corregido con el lockfile
Fecha: 2026-12-09
Estado: Vigente
Decisión: Se corrigen GHSA-ghv9-86vm-4v8m (crítico), GHSA-m6qr-m48x-3xhh y GHSA-w3gc-668g-rf8f (altos), tres inyecciones de comandos en Windows en `cross-spawn >=7.0.0 <7.1.0`, con `pnpm update -r cross-spawn`: el lockfile pasa de 7.0.6 a 7.1.2, que cabe en el rango que pide `eslint`. No hace falta override. `pnpm why cross-spawn --prod -r` no lo encuentra: llega solo por `eslint`, en desarrollo. Queda anotado, sin corregir, GHSA-3924-r96c-gp9w, un aviso bajo en `minimatch >=11.0.6 <=11.0.9` (la 11.0.8 llega por `eslint` y `typescript-eslint`, solo en desarrollo). El aviso de `esbuild` sigue cubierto por D-026.
Motivo: Los avisos salieron después del último CI verde de `main` (2026-11-26). Desde entonces `pnpm audit --audit-level high` cortaba el CI de `main` y de los seis PRs de Dependabot abiertos.
Consecuencias: Solo cambia `pnpm-lock.yaml`. Si una versión nueva de `eslint` o `typescript-eslint` sube `minimatch` a 11.0.10 o más, el aviso bajo se va solo.

## D-077. Tope en memoria para el endpoint de revalidación de la web
Fecha: 2026-12-10
Estado: Vigente
Decisión: `POST /api/revalidate` de la web acepta 30 llamadas por minuto por IP y responde 429 con `Retry-After` a partir de la 31. Cuenta todas las llamadas antes de revisar el secreto, con o sin secreto correcto. La IP es la primera de `x-forwarded-for`, que pone el proveedor de hosting. El contador vive en la memoria del servidor de la web (`src/lib/request-limit.ts`), con ventanas de un minuto, y borra las IPs vencidas cuando guarda mil.
Motivo: La rutina de cierre pide tope en todo endpoint nuevo. La web no tiene Redis, y la API llama a este endpoint una vez por cambio publicado, muy por debajo de 30 por minuto. El tope frena a quien intente adivinar el secreto.
Consecuencias: Cada instancia del servidor de la web cuenta por su lado. Basta contra un intento de adivinar el secreto, pero no es un tope compartido. Si el hosting que se elija en el sprint 7 no pone `x-forwarded-for`, hay que revisarlo. Actualizado `03-api.md`. Pendiente para el sprint 6 (tarea 13): como cuenta también las llamadas con el secreto correcto, publicar más de 30 cambios en un minuto puede dejar sin revalidar los que pasen de 30.

## D-076. Portada de la ficha y estados de carga sin saltos
Fecha: 2026-12-10
Estado: Vigente
Decisión: El presupuesto de 2,5 segundos de `08-escalabilidad.md` se mide con el 4G lento de Lighthouse (celular simulado, 150 ms de ida y vuelta, 1,6 Mb/s). La meta no cambia. La portada de la ficha carga con `fetchpriority="high"` y precarga, con `srcset` y `sizes`, con `f_auto,q_auto`, y con su espacio reservado y un color de fondo mientras llega. Se agrega el ancho de 800 px, el que pide un celular de 412 px a densidad 1,75; antes bajaba el de 960. `@andavibe/shared/locales` exporta solo las constantes de idioma, y la navegación de la web la usa en vez del índice del paquete, que metía todos los esquemas de Zod en el JavaScript de cada página. Los estados de carga ocupan al menos una pantalla (`min-h-[100svh]`).
Motivo: Muchos visitantes van a usar AndaVibe en la calle, con señal regular. Con la API lenta, el esqueleto de carga dejaba el pie de página a la vista y este bajaba al llegar la página: CLS de 0,163 en la primera visita al inicio y a la lista.
Consecuencias: Medido con el build de producción y fotos de prueba de la nube `demo`. La ficha pasó de 3,2–3,8 s a 2,9–3,2 s, y bajó 34 KB de JavaScript y 17 KB de foto. No llega a 2,5 s, y el peso de la foto ya no es lo que frena: con una portada de 15 KB da 2,9–3,0 s, y sin las demás fotos de la página, 3,1 s. Lo que frena es abrir la conexión con un segundo dominio (`res.cloudinary.com`) en 4G lento. Se probaron `preconnect` y `dns-prefetch` a `res.cloudinary.com` en el `<head>` del layout: la ficha dio 3,1 s en las tres corridas, sin mejora, porque la precarga de la portada ya abre esa conexión al mismo tiempo. No se dejaron. En una prueba que sirvió las fotos desde el dominio de la web, el LCP bajó a 1,1 s. El sprint 4 cierra con el presupuesto como pendiente, y servir las fotos desde un dominio de AndaVibe queda como decisión del sprint 7 (tarea 14 de `09-backlog.md`). El CLS de la primera visita quedó en 0, medido con la API retrasada 1,5 s, y los recorridos lo vigilan.

## D-075. La caché sigue a las fotos editadas
Fecha: 2026-12-10
Estado: Vigente
Decisión: Editar el crédito, la licencia, la fuente, el tipo o el texto alternativo de una foto que usa algún lugar o ruta sube la versión de contenido de su ciudad en Redis y expira `{city}:content` en la web, después de guardar, como publicar un lugar (D-071). Una foto que nadie usa no invalida nada.
Motivo: Las fichas muestran el crédito y el texto alternativo, y un crédito equivocado no puede seguir publicado hasta que venza la caché. Con etiquetas por ciudad no hace falta buscar qué fichas usan la foto.
Consecuencias: Reemplaza la nota de D-071 sobre las fotos. Actualizado `03-api.md`.

## D-074. Lecturas firmadas del servidor de la web
Fecha: 2026-12-10
Estado: Vigente
Decisión: El servidor de la web firma cada lectura a la API con el encabezado `x-andavibe-web`: un HMAC-SHA256 del método y la ruta con su consulta, hecho con `WEB_SIGNING_SECRET`, que comparten la API y la web y que nunca llega al navegador. La API lo verifica en tiempo constante y, si coincide, no descuenta esa lectura del tope público por IP. Solo vale para `GET` y `HEAD`. Una firma de otra ruta, otra consulta, otro método u otro secreto cuenta como una petición más. Sin secreto, nada se salta el tope. En producción la API exige el secreto, de 32 caracteres o más. La firma vive en `@andavibe/shared/web-signature`, solo para Node.
Motivo: Todas las páginas que ve el público las pide el mismo servidor, desde una sola IP. Con el tope de 120 por minuto por IP, una caché fría o un pico de visitas bloqueaban a la propia web. La firma no lleva marca de tiempo porque Next usa los encabezados en la llave de su caché de datos: una firma distinta en cada petición nunca acertaría. A cambio, una firma capturada solo abre esa misma URL, que es una lectura pública.
Consecuencias: Los `.env.example` de `api` y `web` y el job `e2e` de CI traen un secreto de desarrollo que solo sirve en local (D-016). La búsqueda sigue saliendo del navegador (D-072), con el tope por visitante. Actualizado `03-api.md`.

## D-073. Recorridos de la web y espera de la primera carga
Fecha: 2026-12-10
Estado: Vigente
Decisión: Los recorridos de la web viven en `apps/web/e2e`, con su propia configuración de Playwright, y corren en escritorio (Desktop Chrome) y en celular (Pixel 7). Recorren el inicio, la lista de lugares filtrada y la ficha, en español e inglés, y pasan cada página por axe. También comprueban que el mapa de la ficha no descarga nada hasta abrirlo y que una ficha que no existe responde 404. `pnpm e2e` corre los del admin y los de la web uno detrás del otro, nunca a la vez, porque comparten la API. Para la primera compilación de `next dev`, solo la primera comprobación después de llegar a una página nueva espera hasta 45 segundos (`FIRST_LOAD`, en `e2e/first-load.ts` de cada app). El resto conserva los 5 segundos por defecto. Los estados de carga (`loading.tsx`) del inicio y de la lista de lugares van en grupos de rutas, `(home)` y `places/(list)`, para que no envuelvan la ficha.
Motivo: Subir todos los tiempos de espera escondería esperas reales. La espera larga solo hace falta la primera vez que se compila cada página. Un `loading.tsx` por encima de la ficha hace que Next empiece a enviar la respuesta antes de saber si el lugar existe, y entonces una ficha inexistente responde 200 con `noindex` en vez de 404.
Consecuencias: El job `e2e` de CI instala Chromium una vez y corre los dos grupos de recorridos con el build de producción de cada app. axe encontró cuatro fallas que quedaron corregidas: el nombre del enlace de la marca no empezaba por el texto visible, faltaba un `h2` antes de las tarjetas de la lista, el carrusel de fotos en celular no se alcanzaba con teclado y había dos regiones con el mismo nombre. El recorrido en celular encontró otra: un texto `sr-only` del carrusel ensanchaba la ficha 16 px. Actualizado `06-convenciones.md`.

## D-072. Búsqueda desde el navegador y parecido de palabra en 0,45
Fecha: 2026-12-10
Estado: Vigente
Decisión: La página de búsqueda de la web pide `/v1/{city}/search` desde el navegador del visitante y no desde el servidor de la web, y valida la respuesta con el esquema compartido. La búsqueda de la API baja el umbral de parecido de palabra de `pg_trgm` de 0,6 (el valor por defecto) a 0,45, solo dentro de su transacción (`set_config` local). En el navegador, `packages/shared` apaga la aceleración de Zod que prueba `new Function` antes de crear sus esquemas (`jitless`). La API la conserva.
Motivo: Desde el servidor de la web, todas las búsquedas saldrían de la misma IP y agotarían el tope de 30 por minuto entre todos los visitantes. Desde el navegador, el tope cuenta por visitante. Con 0,6, una letra de menos en una palabra corta no encontraba nada: `ermta` tiene 0,5 de parecido con `La Ermita`. Con 0,45 sí la encuentra, y en los datos de Cali no aparecieron resultados de más. La prueba de Zod dejaba una violación de la CSP (control 18) en la consola de cada página que valida, aunque Zod la atrapa y sigue igual.
Consecuencias: `CORS_ORIGINS` de la API debe incluir el dominio de la web. La CSP de la web ya permite la API en `connect-src`. El panel también deja de reportar esa violación de la CSP.

## D-071. Revalidación de la web por etiquetas de ciudad
Fecha: 2026-12-10
Estado: Vigente
Decisión: Las lecturas de la web a la API llevan una de tres etiquetas por ciudad: `{city}:content` (lugares y rutas, en listas y fichas), `{city}:catalogs` (categorías y zonas) y `{city}:city` (configuración y tema). Las etiquetas se arman con `cacheTag` de `packages/shared`, igual en las dos apps. Después de guardar un cambio público, la API llama a `POST {web}/api/revalidate` con `Authorization: Bearer REVALIDATE_SECRET` y las etiquetas que el cambio toca: publicar, despublicar, archivar o editar un lugar o una ruta publicados expira `content`; una categoría expira `content` y `catalogs` de todas las ciudades; una zona, `catalogs`; los ajustes o el estado de la ciudad, `city`. La web valida el cuerpo con el esquema compartido y expira cada etiqueta con `revalidateTag(tag, { expire: 0 })`, así la siguiente visita ya ve el cambio. La llamada tiene un tope de 3 segundos y, si falla, solo queda en el log: las páginas siguen su tiempo de caché. Sin secreto, el endpoint responde 401 a todo; la API exige el secreto en producción.
Motivo: Es la misma idea de la versión de contenido en Redis (D-043): un cambio publicado deja atrás todo el contenido de su ciudad. Etiquetas por lugar obligarían a rastrear qué páginas muestran cada cosa (cercanos, rutas que lo incluyen, tarjetas del inicio) y es fácil que se escape una. Con 30 lugares en el piloto, regenerar las páginas de una ciudad cuesta poco.
Consecuencias: Actualizados `03-api.md` y `08-escalabilidad.md`. Los `.env.example` de `api` y `web` traen un secreto de desarrollo que solo sirve en local (D-016). Editar el crédito o el texto alternativo de una foto todavía no invalidaba ninguna caché; lo resuelve D-075.

## D-070. Diseño de la web pública y fotos de prueba
Fecha: 2026-12-09
Estado: Vigente
Decisión: La web sigue la propuesta visual aprobada al iniciar el sprint 4. En celular lleva una barra inferior fija con Inicio, Lugares, Mapa y Rutas. En escritorio la navegación va arriba. El selector de idioma resalta el idioma actual. En el inicio de escritorio, rutas y escapadas llevan tarjetas con imagen a la altura de los icónicos. En la ficha, Guardar, Ya fui y Compartir llevan texto, y "Cerca de aquí" son tarjetas pequeñas con foto. El bloque de agenda del inicio dice que llega pronto, y en el sprint 6 muestra eventos reales. Mientras no haya fotos reales, el seed usa imágenes de prueba cuyo crédito dice "Imagen de prueba" y cuyo texto alternativo lo repite, en los dos idiomas. El contenido real las reemplaza (`10-contenido.md`).
Motivo: Es el primer sprint que ve el público. Medir el presupuesto de imágenes de `08-escalabilidad.md` necesita fotos de verdad, y marcarlas evita que una imagen de prueba se confunda con contenido.
Consecuencias: Actualizado `04-pantallas.md`. Antes del lanzamiento no puede quedar ninguna imagen de prueba publicada; lo revisa la carga de contenido real del sprint 7.

## D-069. Lighthouse y axe para el presupuesto y la accesibilidad
Fecha: 2026-12-09
Estado: Vigente
Decisión: Se agregan como dependencias de desarrollo de `apps/web` `lighthouse` (Apache-2.0), para medir la ficha con celular simulado contra el presupuesto de `08-escalabilidad.md`, y `@axe-core/playwright` (MPL-2.0), para revisar contraste, teclado y texto alternativo dentro de los recorridos de Playwright.
Motivo: Dos criterios del sprint 4 piden la carga en celular simulado y cero errores de contraste. Medirlos a ojo no deja evidencia repetible.
Consecuencias: No llegan al paquete compilado. Lighthouse exige Node 22.19 o más, y `.nvmrc` ya lo cumple. Lighthouse queda en la 13.6.0: la 13.8.0 y sus dependencias salieron el mismo día y no cumplen `minimumReleaseAge`, que no se relaja por esto.

## D-068. Contraste del tema: texto oscuro sobre verde y naranja
Fecha: 2026-12-09
Estado: Vigente
Decisión: Sobre el primario y el llamado a la acción, el texto va en el color oscuro del tema, nunca en blanco. El primario y el acento nunca se usan como color de texto sobre el fondo claro. Una prueba de `packages/ui` calcula el contraste WCAG de cada par permitido para cualquier tema y exige 4,5:1. Con Verde Pacífico, el oscuro sobre el primario da 4,93:1 y sobre el llamado a la acción 5,36:1. El blanco sobre esos mismos colores daba 3,08 y 2,84, y el verde y el acento sobre el fondo, 2,89 y 1,65.
Motivo: "Sin errores de contraste" es criterio del sprint 4. Un tema nuevo de otra ciudad debe fallar en la prueba, no en producción.
Consecuencias: Los números de las paradas del mapa de rutas del admin pasan a texto oscuro. Si un tema no cumple, el tema se corrige: el esquema no cambia.

## D-067. Búsqueda pública sobre lugares y rutas
Fecha: 2026-12-09
Estado: Vigente
Decisión: `GET /v1/{city}/search?q=` se construye en el sprint 4 y no en el 1, como sugería `03-api.md`. Busca por nombre en lugares, escapadas y rutas publicados, en el idioma pedido y en el de la ciudad, con `pg_trgm`: coincidencia por parte del nombre o por parecido de palabra, que tolera tildes y errores pequeños. Las paradas solo salen si están publicadas, como en su ficha. Los eventos se suman en el sprint 6. Lleva el tope de 30 por minuto por IP y no pasa por Redis: cada consulta es distinta.
Motivo: El endpoint estaba en el contrato desde el sprint 1, pero ningún sprint lo tenía como tarea, y la búsqueda de la web lo necesita.
Consecuencias: Una migración agrega el índice trigram sobre `route_translations.name`. Actualizado `03-api.md`.

## D-066. Web con next-intl y Tailwind 4
Fecha: 2026-12-09
Estado: Vigente
Decisión: `apps/web` usa `next-intl` (MIT) para las rutas por idioma con segmentos traducidos (`/es/cali/lugares` y `/en/cali/places`), los mensajes, el cambio de idioma que conserva la página y los enlaces `hreflang`. Para los estilos usa Tailwind CSS 4 con `@tailwindcss/postcss`, igual que el admin (D-040), con los colores y las fuentes de los tokens de `packages/ui`.
Motivo: La web necesita dos idiomas con rutas traducidas, cosa que el admin no tiene. Escribir eso a mano es más código para mantener que la librería. Tailwind ya está probado en el admin.
Consecuencias: Se cierra la decisión abierta de la librería de i18n de la web. `next-intl` trae `@swc/core` y `@parcel/watcher` para su extractor de mensajes, que la web no usa. Los dos traen binarios ya compilados, así que sus scripts de instalación quedan bloqueados en `allowBuilds`, como `esbuild`. En `next-intl` 4.17, `setRequestLocale` y `requestLocale` están obsoletos: el idioma de cada petición sale de `next/root-params`, que Next.js 16 trae activo, porque `[locale]` es el segmento raíz de la web.

## D-065. Mapas con MapLibre y OpenFreeMap
Fecha: 2026-12-09
Estado: Vigente
Decisión: Los mapas de la web y del admin usan MapLibre GL JS (`maplibre-gl`, BSD de 3 cláusulas) con el estilo Liberty de OpenFreeMap, `https://tiles.openfreemap.org/styles/liberty`. No hay token ni cuenta. Se quitan `mapbox-gl` y `NEXT_PUBLIC_MAPBOX_TOKEN`. El mapa sigue cargándose solo cuando se abre o aparece en pantalla. Créditos: el mapa muestra siempre la atribución del estilo, "OpenFreeMap © OpenMapTiles Data from OpenStreetMap", con sus enlaces. MapLibre la pone sola desde la fuente de teselas y no se oculta. El navegador habla con `tiles.openfreemap.org`, que la CSP permite en `connect-src` e `img-src`. MapLibre necesita `worker-src 'self' blob:`. MapLibre 6 arranca su worker desde un archivo junto a su módulo, que el empaquetador no copia: cada app le indica su dirección con `setWorkerUrl` y `new URL(..., import.meta.url)`.
Motivo: El token de Mapbox no se podía restringir por dominio sin poner una tarjeta, y el control 1 lo exige. OpenFreeMap es gratis, no pone límite de vistas y permite uso comercial (condiciones consultadas el 2026-12-09). Sus condiciones de descargas grandes (3.000 teselas, 4 peticiones en paralelo y User-Agent propio) aplican a descargas sin conexión, que el piloto no hace. Se presta "tal como está", sin SLA y sostenido por donaciones.
Consecuencias: Se cierra la tarea 13 del sprint 7 y el pendiente del control 1. Si OpenFreeMap falla o deja de servir, la salida es MapTiler pago o servir las teselas propias con el código abierto de OpenFreeMap, cambiando solo la URL del estilo. Actualizados `01-arquitectura.md`, `04-pantallas.md`, `08-escalabilidad.md`, `07-seguridad.md` y `09-backlog.md`.

## D-061. Una rama por sprint
Fecha: 2026-11-25
Estado: Vigente
Decisión: Cada sprint se trabaja en una sola rama, `sprint-N`, que nace de `main`. Los commits son pequeños y por tema, y la rama se sube al terminar cada bloque de trabajo para que el CI corra seguido. Al cierre se abre un solo PR, que se integra a `main` con merge commit, y después se borra la rama. Una tarea experimental, que puede descartarse, va en su propia rama desde `sprint-N` y vuelve a ella solo si se queda. Reemplaza a D-035.
Motivo: En el sprint 3, las ramas por tarea de D-035 habrían sido una cadena lineal con un único PR al final: agregaban nombres sin aislar nada. Lo que sí sirve, el CI sobre cada bloque y la revisión del sprint completo, se conserva.
Consecuencias: Actualizados `06-convenciones.md`, `CLAUDE.md`, el prompt de cierre y `/cierre`.

## D-063. Caché pública de categorías y ciudades por versión
Fecha: 2026-11-25
Estado: Vigente
Decisión: El catálogo público de categorías de cada ciudad (`GET /v1/{city}/categories`) guarda su caché bajo la versión de contenido de la ciudad, como lugares y rutas (D-043). Crear o editar una categoría sube, después de guardar, la versión de todas las ciudades, porque las fichas y listas de lugares también la muestran. La lista pública de ciudades (`GET /v1/tenants`) guarda su caché bajo una versión de la plataforma, `platform:cities-version`, que sube al editar el nombre o el estado de una ciudad.
Motivo: Hasta ahora, un cambio en una categoría o una ciudad pausada seguían viéndose hasta 10 minutos, el TTL del catálogo.
Consecuencias: Actualizado `03-api.md`.

## D-062. Tope en las listas cortas del panel
Fecha: 2026-11-25
Estado: Vigente
Decisión: Las listas del panel que no se paginan (`GET /members`, `GET /zones` y las categorías y zonas de `GET /catalogs`) devuelven como máximo 200 elementos (`MAX_SHORT_LIST` de `packages/shared`). Saber si alguien ya tiene rol en la ciudad no depende de esa lista, sino de una consulta directa.
Motivo: El control 17 pide que ninguna respuesta crezca sin límite. Una ciudad tiene pocas zonas y un equipo pequeño, y los formularios necesitan el catálogo completo de una vez; paginarlos complicaría el panel sin ganancia en el piloto.
Consecuencias: Actualizado `03-api.md`. Si una ciudad llega a 200 elementos en alguna de esas listas, se paginan con su propia decisión.

## D-060. Recorridos que no dejan datos y logs con la ruta completa
Fecha: 2026-11-20
Estado: Vigente
Decisión: Todo lo que crean los recorridos de Playwright lleva el prefijo `E2E` en su nombre, y la ciudad de prueba es `prueba-e2e`. `pnpm db:clean-e2e` borra, con el rol de migraciones y solo contra una base local, esos lugares, paradas y rutas, también los de corridas anteriores ("Recorrido 1794…", "Uno 1795…", "Ruta de prueba …"), y la ciudad de prueba con todo lo suyo. Playwright lo corre antes y después de cada corrida. La bitácora conserva sus filas, porque solo se inserta. Los logs de la API registran la ruta completa de la petición (`req.originalUrl` sin la consulta), no lo que queda dentro de un router montado.
Motivo: Los recorridos usan la base de desarrollo cuando reutilizan `pnpm dev`, y la llenaban de restos sin forma de borrarlos por la API. Una base aparte exigiría otra API y otro admin en otros puertos. En los logs, casi todo salía como `"path":"/"`.
Consecuencias: Script nuevo en `packages/db` y comando en `CLAUDE.md`. Crear una ciudad borra la caché de su slug. Desde el sprint 5 también borra las cuentas del recorrido de la web (`e2e-{hora}-{proyecto}@andavibe.test`), que se borran solas desde Mi cuenta salvo que la corrida se corte. Como cada corrida crea dos cuentas y la API permite 5 registros por hora por IP, Playwright de la web corre antes `pnpm e2e:reset-signup-limit`, que vacía solo ese contador y solo en un Redis local.

## D-059. Invitación más fácil de aceptar
Fecha: 2026-11-20
Estado: Vigente
Decisión:
- `POST /v1/auth/invite/accept` valida el formato del token antes de cualquier tope: un enlace mal formado responde 400 sin gastar nada. Después cuenta 5 intentos por hora por enlace (por el hash del token) y 20 enlaces inválidos por hora por IP; los intentos con un enlace válido no gastan el tope de la IP. Un enlace mal copiado nunca bloquea el bueno.
- El error distingue `invalid_token` (no existe), `token_used` (ya se usó) y `token_expired` (venció), en `body.token`. El panel revisa el formato al abrir la página y, si no sirve, dice "Este enlace no es válido. Ábrelo directo desde el correo de invitación." sin llamar a la API.
- Los correos de equipo llevan, además del texto, una versión HTML hecha a partir del mismo texto, con el enlace como botón ("Aceptar invitación" o "Entrar al panel") y escrito debajo. Todo el texto va escapado.
- `pnpm mail:last` muestra en la terminal el último correo de `apps/api/.mail/`, con sus enlaces completos, uno por línea, y las tildes bien. No escribe en los logs.
Motivo: En la prueba de punta a punta, un enlace mal copiado gastaba el tope por IP de recuperación y bloqueaba el enlace correcto, y el mensaje no decía qué pasaba.
Consecuencias: Actualizados `03-api.md` y `CLAUDE.md`. Topes nuevos `inviteByToken` e `inviteFailuresByIp`.

## D-058. Catálogos del panel en una sola petición
Fecha: 2026-11-19
Estado: Vigente
Decisión: `GET /v1/{city}/admin/catalogs`, con permiso `content.viewDrafts`, devuelve lo que necesitan los formularios del panel: las categorías de lugar con su nombre en español, las zonas de la ciudad y el centro y el zoom del mapa. Responde en una ciudad en cualquier estado. Los formularios de lugar, escapada y ruta dejan de leer `/v1/{city}/categories`, `/v1/{city}/zones` y `/v1/{city}`.
Motivo: Esos tres endpoints son públicos y responden 404 en una ciudad en `draft`, así que el panel no podía llenar una ciudad nueva (D-050). Una sola petición, además, carga el formulario más rápido.
Consecuencias: Actualizado `03-api.md`. Prueba sobre una ciudad en `draft`.

## D-057. Aviso moderado de minimatch aceptado en desarrollo
Fecha: 2026-11-18
Estado: Cerrada el 2026-11-25
Decisión: Se acepta GHSA-g3hv-75wg-m249, una denegación de servicio moderada en `minimatch >=7.0.0 <11.0.1`. No se agrega a `auditConfig.ignoreGhsas`: `pnpm audit` la sigue mostrando, y no bloquea el CI porque este falla desde el nivel alto. Llega por un solo camino: `typescript-eslint > @typescript-eslint/typescript-estree@8.72.2 > minimatch@10.2.6`. `pnpm why minimatch --prod --recursive` no la encuentra en ningún paquete: es solo de desarrollo, y los patrones de glob los escribe el proyecto. El aviso de `esbuild` sigue cubierto por D-026; su camino no cambió.
Motivo: `typescript-eslint` 8.73.0 ya usa `minimatch ^11.0.1`, pero Dependabot aún no lo propone. El PR #6 (`eslint`) no lo corrigió porque el paquete vulnerable no llega por `eslint`.
Consecuencias: Se integra el PR de Dependabot de `typescript-eslint` cuando llegue, y entonces esta decisión se cierra. Si el 2026-12-18 sigue abierto, se actualiza a mano, con su propio PR.
Cierre: El PR #15 de Dependabot integró `typescript-eslint` 8.73.0, que usa `minimatch` 11.0.8. Antes, el PR #20 cambió dos pruebas que la regla nueva `no-unsafe-class-instance-assignment` rechazaba. `pnpm why minimatch -r` solo encuentra la 11.0.8, `pnpm audit` deja de mostrar el aviso y GitHub marcó la alerta 6 como resuelta. Solo queda el aviso de `esbuild` de D-026.

## D-056. Editor de paradas sin dependencias nuevas
Fecha: 2026-11-18
Estado: Vigente
Decisión: Las paradas se reordenan con el arrastre nativo de HTML5, más botones de subir y bajar que también sirven con teclado. El mapa del editor une las paradas con líneas rectas, en orden; sin API de direcciones. Sin `NEXT_PUBLIC_MAPBOX_TOKEN` no hay mapa, igual que en el formulario de lugar.
Motivo: Una librería de arrastre sería una dependencia nueva para una sola lista. Los botones hacen accesible el reordenamiento. El trazado real por calles no hace falta para el piloto y costaría otra API.
Consecuencias: Actualizado `04-pantallas.md`.

## D-055. Tablero y bitácora global
Fecha: 2026-11-18
Estado: Vigente
Decisión: El tablero (`/{city}`) lee `GET /v1/{city}/admin/dashboard`, con permiso `dashboard.view`: borradores sin terminar (lugares de cualquier tipo y rutas) y lugares y escapadas sin portada de foto real, sin archivados. Cada grupo trae su total y los 10 cambiados más recientemente. Los eventos por revisar llegan con la agenda (sprint 6) y las fichas más vistas con las estadísticas (sprint 7). La bitácora global queda solo como endpoint, `GET /v1/admin/audit`, sin pantalla en el piloto. `/stats` sigue en el sprint 7.
Motivo: `03-api.md` no tenía de dónde sacar el tablero, y `GET /places` no filtra por foto. La bitácora global se puede consultar sin pantalla mientras haya un solo superadmin.
Consecuencias: Actualizados `03-api.md` y `04-pantallas.md`. La API gana `SELECT` sobre `admin_audit_log`.

## D-054. Equipo: invitaciones, roles y sesiones
Fecha: 2026-11-18
Estado: Vigente
Decisión:
- `POST /members` con `{ email, role }`, donde el rol es `admin` o `editor`. Si la cuenta existe y tiene contraseña, recibe la membresía y un correo de aviso. Si no existe, se crea sin contraseña, y si existe sin contraseña, se conserva; en los dos casos recibe un enlace de invitación. El enlace es un token de `auth_tokens` con `kind = 'invite'`, de un solo uso, que vence a las 72 horas y del que solo se guarda el hash. Ya tener rol en la ciudad responde 409.
- `POST /v1/auth/invite/accept` con `{ token, name, password }` fija nombre y contraseña, marca el correo como verificado y responde 204. Un token inválido, usado o vencido responde 400 `invalid_token`. El panel lo abre en `/ingresar/invitacion`. En el primer ingreso se configura el doble factor, como en cualquier cuenta de equipo (D-037).
- Un admin no puede cambiar su propio rol: 403. No se puede bajar de rol ni quitar al último admin de la ciudad: 409. Quitarse a sí mismo sí se puede si queda otro admin. Nadie da la marca de superadmin por la API.
- Dar, cambiar o quitar una membresía cierra todas las sesiones de esa persona, en la misma transacción, para que su nueva duración aplique (D-029).
Motivo: `03-api.md` decía "invita por correo" sin decir qué pasa con quien no tiene cuenta.
Consecuencias: Actualizados `02-modelo-de-datos.md`, `03-api.md` y `04-pantallas.md`. Migración que suma `invite` a `auth_tokens.kind`. Variable nueva `ADMIN_URL` en `apps/api`, para los enlaces al panel.

## D-053. Cómo se crean escapadas y paradas
Fecha: 2026-11-18
Estado: Vigente
Decisión: `POST /v1/{city}/admin/places` acepta `kind`: `place` (por defecto), `getaway` o `stop`. El tipo no cambia después. Las escapadas tienen su lista y su formulario en `/{city}/escapadas`, con el mismo editor del lugar y sus campos propios. Las paradas se crean desde el editor de ruta, y se editan y publican con el mismo formulario del lugar, en `/{city}/lugares/{id}`. No salen en las listas de lugares ni de escapadas del panel.
Motivo: El plano decía qué son las escapadas y las paradas, pero no cómo se crean.
Consecuencias: Actualizado `03-api.md`.

## D-052. Reglas de publicación de escapadas, paradas y rutas
Fecha: 2026-11-18
Estado: Vigente
Decisión:
- **Escapada:** nombre, resumen, "cómo llegar" y "qué hacer" en español y en inglés; tiempo desde la ciudad (`travel_minutes`); categoría, ubicación y una portada que sea foto real.
- **Parada:** nombre y resumen en español y en inglés, categoría y ubicación. La foto es opcional. Lleva resumen porque tiene ficha pública (D-031).
- **Ruta:** nombre, resumen y descripción en español y en inglés; modo; al menos tres paradas, todas con lugares publicados y cada una con su nota en español y en inglés. La portada es opcional y puede ser ilustración.
- Las tres reglas viven en `getPublishMissing` y `getRoutePublishMissing` de `packages/shared`, que usan la API y el panel. En una ruta publicada, un cambio que rompa la regla responde 422 y no guarda nada.
- Despublicar o archivar un lugar que es parada de una ruta publicada responde 409: primero se saca de la ruta o se despublica la ruta.
Motivo: El plano solo fijaba la regla del lugar y el mínimo de paradas. Sin la última regla, despublicar una parada dejaría una ruta publicada rota.
Consecuencias: Actualizados `02-modelo-de-datos.md`, `03-api.md` y `10-contenido.md`.

## D-051. Paradas con orden diferible
Fecha: 2026-11-18
Estado: Vigente
Decisión: La migración `0008` vuelve `route_stops_tenant_route_position_unique` `DEFERRABLE INITIALLY DEFERRED`. `PUT /routes/{id}/stops` conserva las filas de las paradas que siguen en la ruta (con sus notas), les cambia la posición, borra las que salen y crea las nuevas, todo en una transacción. Un mismo lugar no puede estar dos veces en una ruta: 400.
Motivo: Cambiar posiciones fila por fila choca con la unicidad mientras la transacción no termina. Conservar las filas guarda las notas.
Consecuencias: La restricción se declara a mano en la migración: Drizzle no genera `DEFERRABLE`.

## D-050. Escritura en tenants por funciones
Fecha: 2026-11-18
Estado: Vigente
Decisión: `andavibe_app` sigue con solo `SELECT` sobre `tenants`. Escribe por tres funciones `SECURITY DEFINER`, dueñas del rol de migraciones, con `SET search_path = pg_catalog, public, pg_temp`, `EXECUTE` revocado a `PUBLIC` y concedido solo a `andavibe_app`:
- `create_tenant(...)`: crea la ciudad en `draft` y devuelve su id. Valida el formato del slug y rechaza los de `RESERVED_CITY_SLUGS`.
- `update_tenant(id, name, status, timezone)`: lo que edita el superadmin.
- `update_tenant_settings(id, theme, center, default_zoom, locales, default_locale)`: los ajustes de la ciudad que cambia su admin.
Cada una toca solo sus columnas y valida sus entradas; un parámetro nulo deja la columna igual. Quién puede llamarlas lo decide la API. Crear y editar ciudades queda en `admin_audit_log`; los ajustes, en el `audit_log` de la ciudad.
- `/v1/{city}/admin/*` abre la ciudad en cualquier estado, para poder llenar una ciudad nueva en `draft`; lo público sigue respondiendo 404 a una ciudad que no está activa. Al cambiar una ciudad, la API borra sus entradas de caché.
Motivo: El backlog pide crear ciudades sin dar a la API escritura general sobre `tenants`. `PATCH /settings` también escribe en `tenants`, y el plano no lo había visto. Una función solo deja pasar sus columnas, aunque haya una inyección SQL en la API.
Consecuencias: Migración `0009`. Una prueba confirma que `andavibe_app` no puede hacer `INSERT` ni `UPDATE` directo, que solo él puede ejecutar las funciones y que la lista de slugs reservados de la función coincide con `RESERVED_CITY_SLUGS`. Actualizados `02-modelo-de-datos.md` y `03-api.md`.

## D-049. Lectura económica y nota de pausa
Fecha: 2026-11-18
Estado: Vigente
Decisión: Se agregan los atajos `/pausa` y `/retomar`. `/pausa` escribe `.claude/estado.md`, una nota telegráfica de menos de 300 tokens (`clave: valor`, una línea por dato) con commit, sprint, tarea en curso y siguiente paso; el archivo no va al repo. `/retomar` parte de esa nota, de `git log` y del diff desde su commit, y lee solo la sección del sprint activo y las decisiones nuevas. `CLAUDE.md` gana la sección "Lectura económica": buscar antes de leer, leer por sección y no abrir `decisiones.md` entero.
Motivo: Los docs pesan unos 45 000 tokens y cada sesión tras varios días los releía casi completos para saber dónde se había quedado.
Consecuencias: Actualizado `CLAUDE.md`. Nueva línea en `.gitignore`. No cambia código ni dependencias.

## D-048. Texto alternativo obligatorio al subir una imagen
Fecha: 2026-11-17
Estado: Vigente
Decisión: `POST /v1/{city}/admin/media` exige `altEs` y `altEn`, sin vacíos, además del crédito y la licencia. El formulario de subida del panel los pide en los dos idiomas y no deja subir sin ellos. Las columnas `alt_es` y `alt_en` siguen aceptando nulo, por las filas que ya existen; editarlas llega con `PATCH /media` en el sprint 3.
Motivo: `04-pantallas.md` pide texto alternativo en toda imagen de la web, y la web los lee de `media` desde el sprint 4. Pedirlo al subir evita fotos publicadas sin él. La regla vive en la API, no solo en el formulario.
Consecuencias: Actualizados `02-modelo-de-datos.md`, `03-api.md` y `10-contenido.md`. Cambia `registerMediaInputSchema` en `packages/shared`.

## D-047. Aviso alto de picomatch aceptado en desarrollo
Fecha: 2026-11-17
Estado: Vigente. Revisión: 2026-12-17
Decisión: Se acepta GHSA-fc5q-39xc-vjpf, un ReDoS de severidad alta en `picomatch <=4.0.7`. Se ignora solo ese aviso, en `auditConfig.ignoreGhsas` de `pnpm-workspace.yaml`; nunca toda la severidad ni todo el paquete. Cualquier otro aviso alto o crítico, también de `picomatch`, sigue haciendo fallar el CI.
Motivo: No hay versión corregida, así que no se arregla actualizando. Llega por un solo camino: `vitest > vite / tinyglobby > fdir > picomatch`, y `vitest` es dependencia de desarrollo en los seis paquetes del workspace. `pnpm why picomatch --prod --recursive` no lo encuentra en ninguno; como control, la misma orden sí encuentra `zod` en la API y no encuentra `vitest`. No llega a lo que se despliega: ni la API, ni la web, ni el admin en producción. El ataque necesita un patrón de glob armado por quien ataca, y los de las pruebas los escribe el proyecto.
Consecuencias: `pnpm audit` lo muestra como "1 ignored". Dependabot avisa cuando salga el parche; entonces se actualiza y se quita la excepción. Si el 2026-12-17 sigue sin parche, se vuelve a evaluar, y la decisión se renueva o se reemplaza.

## D-046. Recorridos de Playwright en su propio job de CI
Fecha: 2026-11-17
Estado: Vigente
Decisión: Los recorridos viven en `apps/admin/e2e` y corren con `pnpm e2e`, fuera de `pnpm test`, porque necesitan un navegador y los dos servidores arriba. En local reutilizan `pnpm dev` y la base de desarrollo, con el superadmin del seed y su doble factor; cada recorrido archiva al final lo que publicó. En CI corren en un job `e2e` aparte: levanta PostgreSQL y Redis, migra y siembra la base de desarrollo, instala Chromium y arranca la API y el build de producción del admin. Si un recorrido falla, el job guarda el reporte y las trazas de Playwright como artefacto por 7 días, con `actions/upload-artifact` fijado por SHA. El primer recorrido es el del sprint 2: ingresar con doble factor, crear un lugar, guardarlo como borrador, retomarlo, completarlo y publicarlo.
Motivo: `06-convenciones.md` pide recorridos con Playwright y el sprint 2 exige el de crear y publicar un lugar. En un job aparte no frenan ni ensucian las pruebas de cada paquete, y el build de producción del admin, que antes no corría en CI, queda probado de paso.
Consecuencias: Actualizados `06-convenciones.md` y el README. El CI usa los mismos valores de desarrollo de los `.env.example`, que solo sirven contra servicios locales (D-016). Instalar dependencias con `pnpm dev` corriendo puede dejar a Next.js sin sus archivos, porque `@playwright/test` cambia la carpeta de `next` en `node_modules`: después de un `pnpm install` hay que reiniciar `pnpm dev`.

## D-045. Categorías y zonas públicas devuelven su id
Fecha: 2026-11-10
Estado: Vigente
Decisión: `GET /v1/{city}/categories` y `GET /v1/{city}/zones` agregan `id` a cada elemento.
Motivo: El formulario de lugar del panel manda `categoryId` y `zoneId`, y los únicos listados que existen devolvían solo `slug` y nombre. Se comparó con que el panel usara slugs, lo que obligaba a cambiar los endpoints de lugares ya construidos, y con un endpoint nuevo solo para el panel. Los id no son secretos: no dan acceso a nada, porque cada escritura valida sesión, rol y ciudad.
Consecuencias: Actualizado `03-api.md`. Cambian `categoryOutputSchema` y `zoneOutputSchema` en `packages/shared`.

## D-044. Las rutas fijas del admin son slugs reservados
Fecha: 2026-11-10
Estado: Vigente
Decisión: `RESERVED_CITY_SLUGS` suma las rutas fijas de primer nivel del admin: `ingresar`, que ya existe, y `plataforma`, que llega en el sprint 3. Una prueba del admin recorre `apps/admin/src/app` y falla si aparece una carpeta de ruta fija que no esté en la lista.
Motivo: En el admin la ciudad es el primer segmento de la ruta (`/{city}/...`). Una ciudad llamada `ingresar` o `plataforma` quedaría tapada por la ruta fija y nadie podría abrir su panel. Sin la prueba, cada pantalla fija nueva volvería a abrir el mismo hueco sin que nadie lo note.
Consecuencias: Actualizado `02-modelo-de-datos.md`. Todavía nada crea ciudades fuera del seed; el endpoint del sprint 3 debe rechazar estos slugs. La web tendrá el mismo caso con sus páginas sin ciudad (`/{locale}/cuenta`, `/{locale}/acerca` y las demás de `04-pantallas.md`): se resuelve al construirlas, en los sprints 4 y 5.

## D-043. Invalidación de caché con una versión de contenido por ciudad
Fecha: 2026-10-22
Estado: Vigente
Decisión: Las claves de Redis de lugares y rutas, en listas y fichas, llevan la versión de contenido de la ciudad: `cali:es:c7:places:{huella}`. La versión vive en `cali:content-version`. Publicar, despublicar, archivar o editar algo publicado le hace `INCR` después de que la transacción guarda el cambio. Editar un borrador no la sube. Si Redis falla al leer la versión, la lectura va a la base sin caché. Si falla el `INCR`, se registra en el log y las entradas vencen por TTL (10 minutos en listas, una hora en fichas). Categorías, zonas y configuración de ciudad no llevan versión: cambian por sus propios endpoints, en el sprint 3.
Motivo: Las claves de listas llevan una huella de la consulta, así que no se sabe cuáles borrar. Borrar por patrón con `SCAN` recorre todo Redis, tarda más mientras más crece el caché y no es atómico: una lectura que llega en medio puede volver a guardar el dato viejo. Con la versión, invalidar es un solo `INCR` y el costo es un `GET` más por lectura pública. Se usa una sola versión para lugares y rutas porque la ficha de una ruta muestra sus paradas y la de un lugar, sus rutas: con versiones separadas habría que saber qué rutas incluyen cada lugar. Los cambios públicos son de editores, pocos al día, así que vaciar más de lo justo cuesta poco.
Consecuencias: Actualizados `03-api.md` y `08-escalabilidad.md`. La revalidación de la web sigue en el sprint 4 (D-039).

## D-042. El panel tiene su propio tope por IP
Fecha: 2026-10-22
Estado: Vigente
Decisión: `/v1/{city}/admin` y `/v1/admin` salen del tope público de 120 por minuto por IP. En su lugar llevan un tope por IP de 1.200 por minuto, que corre antes de buscar la sesión, y después el de 300 por minuto por usuario. El resto de `/v1` sigue con el tope público.
Motivo: Con el tope público delante, un editor llegaba a 120 y nunca a sus 300, y un equipo detrás de una sola IP de oficina compartía esas 120. Quitar el tope por IP del todo tampoco sirve: cada cookie, aunque sea inventada, obliga a buscar la sesión en la base, y sin tope por IP alguien podría cargar la base con cookies falsas.
Consecuencias: Actualizado `03-api.md` (orden de middlewares y tabla de topes). Una prueba manda muchas peticiones con cookies inventadas desde una IP y confirma que terminan en 429 sin seguir consultando la base. El valor se ajusta con la prueba de carga del sprint 7.

## D-041. CI resistente a fallas de red y con runner fijo
Fecha: 2026-10-22
Estado: Vigente
Decisión:
- La auditoría de dependencias corre con `.github/scripts/audit-with-retry.sh`: hasta 3 intentos, con 15 y 30 segundos de espera, solo si la salida muestra un error de red (`ERR_PNPM_AUDIT_BAD_RESPONSE`, que pnpm da cuando no pudo consultar el registro, o códigos como `ECONNRESET` y `ETIMEDOUT`). Si la salida dice que encontró vulnerabilidades, o el error es de otro tipo, falla en el primer intento. Una prueba del script, con una auditoría falsa, corre en el CI antes de la auditoría.
- El escaneo de secretos pasa a su propio job, `secrets`, que no depende del otro: una falla de red en la auditoría, o cualquier otra falla, ya no lo salta. La descarga de gitleaks también se reintenta (`curl --retry 3`), y su suma SHA-256 se sigue verificando.
- Los dos jobs corren en `ubuntu-24.04` en lugar de `ubuntu-latest`.
Motivo: Una falla momentánea del registro de npm ponía el CI en rojo sin que hubiera un problema real, y como el escaneo era el último paso del mismo job, esa falla lo dejaba sin correr. Con `ubuntu-latest`, el paso de GitHub a Ubuntu 26 cambiaría la imagen del CI sin aviso; con la versión fija, ese cambio se hace a propósito, en su propia rama.
Consecuencias: Actualizados `.github/workflows/ci.yml` y `06-convenciones.md`. El cierre del sprint revisa que los dos jobs estén en verde. Cuando GitHub anuncie que retira `ubuntu-24.04`, se abre una tarea para pasar a la versión siguiente.

## D-040. Dependencias del admin del sprint 2 y admin solo en español
Fecha: 2026-10-22
Estado: Vigente
Decisión: Se agregan:
- `tailwindcss` (con su integración de PostCSS) en `apps/admin`: el estilo que ya pedía `01-arquitectura.md`.
- `mapbox-gl` en `apps/admin`: el pin que se arrastra en el formulario de lugar, cargado solo en esa pantalla.
- `@playwright/test`: los recorridos de `06-convenciones.md`, empezando por crear y publicar un lugar.
- `qrcode` en `apps/admin`, con sus tipos `@types/qrcode`: dibuja en el navegador el QR del secreto de doble factor, sin enviarlo a un tercero.
No se agregan librerías para el TOTP ni para la firma de Cloudinary: se escriben con `node:crypto` y `fetch`, con pruebas (D-037, D-038). El admin no usa librería de i18n: sigue con su `messages.ts` y solo `es.json`, porque en el piloto su interfaz es solo en español (`04-pantallas.md`). Se borra `apps/admin/src/messages/en.json`.
Motivo: Son las piezas que no conviene escribir a mano. El TOTP y la firma son pocas líneas, fáciles de probar con vectores conocidos.
Consecuencias: Versiones fijas en cada `package.json`. Queda decidida la librería de i18n del admin; la de la web sigue abierta hasta el sprint 4. La regla 3 de `CLAUDE.md` aclara que el admin es solo en español en el piloto.

## D-039. Alcance movido fuera del sprint 2
Fecha: 2026-10-22
Estado: Vigente
Decisión:
- El tablero (`/{city}`) pasa al sprint 3. Hasta entonces `/{city}` lleva a `/{city}/lugares`.
- La pantalla de medios y los endpoints `PATCH /media/{id}` y `DELETE /media/{id}` pasan al sprint 3. En el sprint 2 la biblioteca se usa desde el formulario de lugar.
- La traducción asistida pasa al sprint 6, porque depende del proveedor de IA que se elige ahí.
- La llamada de la API a la revalidación de la web pasa al sprint 4, cuando exista ese endpoint. En el sprint 2 la invalidación es solo en Redis.
Motivo: Ninguna de estas piezas está en las tareas del sprint 2, y dos dependen de cosas que aún no existen (el proveedor de IA y la web).
Consecuencias: Actualizados `09-backlog.md` (sprints 2, 3, 4 y 6), `04-pantallas.md` y `03-api.md`.

## D-038. Subida de imágenes: formatos, tope y verificación
Fecha: 2026-10-22
Estado: Vigente
Decisión: Solo JPG, PNG y WebP, de hasta 10 MB. `POST /media/sign` firma la subida con la carpeta `andavibe/{city}` y los formatos permitidos. `POST /media` no confía en lo que diga el navegador: pide a Cloudinary el formato, el tamaño y las medidas reales, rechaza con 400 lo que no cumpla y borra esa imagen de Cloudinary, y rechaza un `publicId` fuera de la carpeta de la ciudad. `media` guarda `format` y `bytes`, con `CHECK`. La firma y las llamadas a Cloudinary se escriben a mano con `node:crypto` y `fetch`, detrás de una interfaz con una versión falsa para las pruebas, como el `mailer`.
Motivo: El plano pedía un tope de tamaño sin fijarlo. Con subida directa, la API no ve el archivo; la única forma segura de hacer cumplir el control 16 es verificar contra Cloudinary al registrar. La carpeta por ciudad impide registrar en Cali una imagen subida para otra ciudad.
Consecuencias: Actualizados `02-modelo-de-datos.md`, `03-api.md`, `07-seguridad.md` y `10-contenido.md`. Variables nuevas en `apps/api`: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` y `MEDIA_TRANSPORT` (`cloudinary`, o `memory` para pruebas y para trabajar en local sin cuenta; producción exige `cloudinary`). Migración `0007` para las columnas de `media`: las filas que ya existían, como los medios de prueba del seed, quedan con `jpg` y 0 bytes.

## D-037. Doble factor: flujo, almacenamiento y reinicio
Fecha: 2026-10-22
Estado: Vigente
Decisión:
- Obligatorio para admin, editor y superadmin. TOTP de RFC 6238 escrito a mano con `node:crypto`: SHA-1, seis dígitos, pasos de 30 segundos, ventana de ±1 paso y comparación en tiempo constante. Se prueba con los vectores del RFC.
- La sesión gana `mfa_verified_at`. El inicio de sesión con contraseña deja una sesión sin verificar que vence a los 10 minutos; todo `/v1/{city}/admin/*` y `/v1/admin/*` responde 401 `mfa_required` hasta validar el código. Al validarlo, la sesión toma la duración de D-029 y cambia de token.
- `users` gana `totp_enabled_at` y `totp_last_step`: el secreto sin confirmar se puede regenerar, y un código ya aceptado no sirve otra vez.
- El secreto se guarda cifrado con AES-256-GCM y la llave `TOTP_ENCRYPTION_KEY` de `apps/api`.
- Tope de 5 códigos errados por 15 minutos por cuenta, con espera creciente.
- Sin códigos de recuperación en el piloto. El script `pnpm db:reset-2fa <correo>` de `packages/db`, que corre con `DATABASE_MIGRATOR_URL`, borra el secreto, cierra las sesiones de esa cuenta y deja una fila en `admin_audit_log` con `actor_id` nulo y la acción `user.reset_2fa`.
- `packages/db/.env.example` lleva `SEED_SUPERADMIN_TOTP_SECRET` y la misma `TOTP_ENCRYPTION_KEY` de desarrollo de la API. El seed deja al superadmin con el doble factor activo, para el uso local y Playwright. Esos valores solo sirven contra `localhost` (D-016).
Motivo: `03-api.md` listaba los endpoints sin definir el flujo, el estado de la sesión ni cómo se evita reutilizar un código. Cambiar el token al validar evita que una sesión robada antes del segundo paso gane acceso al panel.
Consecuencias: Actualizados `02-modelo-de-datos.md`, `03-api.md` y `07-seguridad.md`. Migración `0005` para `sessions` y `users`. Código de error nuevo `mfa_required` en `packages/shared`. El TOTP y el cifrado viven en `packages/shared` como `@andavibe/shared/totp` y `@andavibe/shared/secret-box`: solo para Node, fuera de la raíz del paquete para que no lleguen a los paquetes del navegador, y así los usan la API, el seed y luego Playwright. Los topes con espera creciente del inicio de sesión y del doble factor comparten `lib/blocking-limit.ts` en la API.

## D-036. Borradores incompletos y regla de publicación de lugares
Fecha: 2026-10-22
Estado: Vigente
Decisión: Un lugar se crea con solo el nombre en español; el slug sale de ese nombre y solo se puede cambiar mientras el lugar nunca se ha publicado. `places.category_id` y `places.location` aceptan nulo, con un `CHECK` que los exige fuera de `draft`. Para publicar se exigen los obligatorios de la ficha de `10-contenido.md`, en español y en inglés: nombre, resumen, "por qué ir" y "cómo llegar"; además categoría, ubicación y una portada que sea foto real. Lo verifica `getPublishMissing` en `packages/shared`, que usan la API (422 con `details`) y el admin (lista de pendientes y `missing` en el detalle).
Motivo: La base exigía categoría y ubicación desde la creación, lo que contradecía "guardado como borrador en cualquier momento". `02-modelo-de-datos.md` y `10-contenido.md` daban dos reglas de publicación distintas.
Consecuencias: Actualizados `02-modelo-de-datos.md`, `03-api.md` y `10-contenido.md`. Migración `0006` para `places`. Las escapadas suman sus campos propios en el sprint 3.

## D-035. Una rama por tarea y un PR por sprint
Fecha: 2026-10-21
Estado: Reemplazada por D-061
Decisión: Cada tarea va en su rama `s{sprint}/{tarea-corta}`, y dentro de un sprint cada rama nace de la anterior. Después del cierre, la última rama del sprint se integra a `main` en un solo PR, con merge commit para conservar los commits pequeños, y luego se borran todas las ramas del sprint. Reemplaza a D-018.
Motivo: Las tareas de un sprint dependen unas de otras; un PR por tarea obligaba a integrar en cadena sin ganar revisión real, y el cierre se hace sobre el sprint completo.
Consecuencias: Actualizados `06-convenciones.md` y el prompt de cierre, que verifica el CI de la última rama del sprint.

## D-034. Topes de inicio de sesión en tres niveles
Fecha: 2026-10-21
Estado: Vigente
Decisión:
- **Duro por IP y cuenta juntas:** 5 fallos en 15 minutos bloquean esa pareja, con espera creciente (cada bloqueo nuevo dura el doble, hasta 32 veces).
- **Duro por IP:** 20 fallos en 15 minutos contra cualquier cuenta bloquean la IP, con espera creciente.
- **Suave por cuenta:** 50 fallos en una hora desde cualquier IP bloquean la cuenta 15 minutos fijos, nunca más. Este nivel pedirá captcha (Turnstile) en lugar de rechazar; se pasó del sprint 5 al 7 (D-085).
- **Recuperación por cuenta:** además de 5 por hora por IP, máximo 3 correos de recuperación por hora a la misma cuenta. Pasado el tope responde el mismo 202 sin enviar nada.
Motivo: Con el tope solo por cuenta, cualquiera podía dejar al superadmin sin acceso con 5 peticiones cada 8 horas desde una sola IP. Con la pareja IP y cuenta, el dueño entra desde su propia IP; el tope por IP frena a quien prueba muchas cuentas, y el suave por cuenta frena ataques repartidos en muchas IP sin dejar a nadie fuera más de 15 minutos. Desde el sprint 2, el doble factor obligatorio quita valor a adivinar la contraseña de quien tiene acceso al panel.
Consecuencias: Actualizado `03-api.md`. El criterio "el sexto intento fallido responde 429" se cumple con la pareja IP y cuenta.

## D-033. Contraseña del superadmin de desarrollo
Fecha: 2026-10-20
Estado: Vigente
Decisión: `packages/db/.env.example` lleva `SEED_SUPERADMIN_PASSWORD` con un valor que solo sirve contra `localhost` (D-016). El seed la hashea con Argon2id cada vez que corre, aunque la ciudad `cali` ya exista.
Motivo: El superadmin necesita poder iniciar sesión desde el sprint 1, sin poner un hash ni una contraseña real en el código.
Consecuencias: `packages/db` usa `@node-rs/argon2` con los mismos parámetros que la API, tomados de `packages/shared`. Reemplaza la parte de D-017 que dejaba el superadmin sin contraseña.

## D-032. Base de pruebas separada para la API
Fecha: 2026-10-20
Estado: Vigente
Decisión: Las pruebas de `apps/api` usan la base `andavibe_api_test`; las de `packages/db` siguen en `andavibe_test`. Las crea el script de inicio de Docker. Redis de pruebas usa la base lógica 1.
Motivo: Turborepo corre las pruebas de los paquetes en paralelo, y la prueba del seed borra y recrea Cali en `andavibe_test`.
Consecuencias: Quien ya tenga el volumen local debe recrearlo una vez con `docker compose down -v`. Ver README.

## D-031. Ajustes al contrato de la API del sprint 1
Fecha: 2026-10-20
Estado: Vigente
Decisión:
- Código `csrf_failed` (403) para escrituras sin token CSRF válido o con `Origin` no permitido.
- Código `payload_too_large` (413). El cuerpo JSON tiene un tope de 16 KB.
- Cabecera `X-Cache: HIT | MISS` en las respuestas públicas que pasan por Redis.
- Orden por defecto de `/places`: icónicos primero, luego los publicados más recientes.
- Las paradas (`kind = 'stop'`) no salen en el listado, pero tienen ficha pública si están publicadas.
- Configuración de ciudad, categorías y zonas: 10 minutos en caché, como los listados.
- Código `unavailable` (503) para `/readyz` cuando la base o Redis no responden.
Motivo: `03-api.md` no definía estos puntos y el sprint 1 los necesita.
Consecuencias: Actualizados `03-api.md` y `08-escalabilidad.md`.

## D-030. CSRF con token firmado y verificación de `Origin`
Fecha: 2026-10-20
Estado: Vigente
Decisión: `GET /v1/auth/csrf` deja una cookie `httpOnly` con un valor aleatorio y devuelve en el cuerpo un token firmado con HMAC (`CSRF_SECRET`) sobre ese valor. Toda escritura exige el token en `X-CSRF-Token` y un `Origin` de la lista permitida. Si falta o no coincide, responde 403 `csrf_failed`. El inicio de sesión también lo exige.
Motivo: D-009 pide token CSRF y validación de `Origin`, pero no definía el mecanismo. Este no guarda estado en el servidor y protege también el inicio de sesión.
Consecuencias: Variable nueva `CSRF_SECRET` en `apps/api`.

## D-029. Sesiones, contraseñas y tokens
Fecha: 2026-10-20
Estado: Vigente
Decisión:
- **Usuario público** (sin membresías ni superadmin): la sesión dura 30 días y se renueva con el uso.
- **Usuario con alguna membresía, o superadmin:** la sesión dura como máximo 12 horas y vence tras 2 horas sin uso. Esto se fija al iniciar sesión.
- Cambiar la contraseña cierra todas las sesiones del usuario.
- Contraseñas de 10 a 128 caracteres.
- Argon2id con los parámetros de OWASP: 19 MiB de memoria, 2 iteraciones, paralelismo 1.
- Token de recuperación: 1 hora. Token de verificación de correo: 24 horas. Los dos son de un solo uso y solo se guarda su hash.
Motivo: `03-api.md` no definía duraciones ni políticas. Las cuentas con acceso al panel deben exponerse menos tiempo.
Consecuencias: `sessions` gana la columna `idle_timeout_seconds` (nula para usuarios públicos). Cuando cambien las membresías de un usuario (sprint 3), se cierran sus sesiones para que la nueva duración aplique.

## D-028. Dependencias de la API del sprint 1
Fecha: 2026-10-20
Estado: Vigente
Decisión: Se agregan:
- `ioredis`: cliente de Redis para caché, topes y resolución de ciudad.
- `@node-rs/argon2`: Argon2id con binarios ya compilados, sin scripts de instalación.
- `rate-limiter-flexible`: topes de peticiones en Redis, con espera creciente por IP y por cuenta.
- `cookie`: lectura y escritura segura de cookies.
Las cabeceras de seguridad, CORS, el identificador de petición y el log se escriben a mano, con pruebas que cubren el preflight, un origen no permitido y las credenciales.
Motivo: Son las piezas que no conviene escribir a mano. El resto son pocas líneas, fáciles de probar.
Consecuencias: Versiones fijas en `apps/api/package.json`.

## D-027. Correo con Resend, detrás de una sola interfaz
Fecha: 2026-10-20
Estado: Vigente
Decisión: El correo transaccional sale por Resend, llamado con `fetch` y sin SDK. Todo envío pasa por una sola interfaz (`mailer`) con tres transportes: Resend en producción, archivos en `apps/api/.mail/` (ignorada por git) en local, y memoria en las pruebas. Ningún correo ni token se escribe en el log. En el sprint 1 no hay cola: el envío tiene un tiempo máximo y no bloquea la respuesta.
Motivo: Resend es simple, tiene plan gratis suficiente para el piloto y no exige SDK. Con la interfaz única, el sprint 6 cambia el envío a BullMQ sin tocar los módulos.
Consecuencias: Variables nuevas `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_TRANSPORT` y `WEB_URL` en `apps/api`. Actualizado `08-escalabilidad.md`.

## D-026. Vulnerabilidad moderada de esbuild aceptada en desarrollo
Fecha: 2026-10-20
Estado: Vigente
Decisión: Se acepta la vulnerabilidad moderada de `esbuild <=0.24.2`, que llega por `drizzle-kit > @esbuild-kit/esm-loader > @esbuild-kit/core-utils > esbuild`.
Motivo: Solo afecta al servidor de desarrollo de esbuild (`esbuild serve`): un sitio web podría enviarle peticiones y leer sus respuestas. AndaVibe no usa ese servidor. `drizzle-kit` es dependencia de desarrollo de `packages/db`, solo genera migraciones y no se despliega. El CI falla desde el nivel alto (`pnpm audit --audit-level high`).
Consecuencias: Se revisa cuando Dependabot proponga una versión de `drizzle-kit` sin ese `esbuild`. Si la vulnerabilidad sube a alta o crítica, el CI la bloquea y se atiende antes de integrar.

## D-025. Protección de `main` en GitHub
Fecha: 2026-10-20. Actualizada: 2026-12-11
Estado: Vigente
Decisión: El repo es público desde D-086, así que GitHub ya permite proteger `main` con el plan gratis. La regla propuesta es un ruleset sobre la rama por defecto, sin excepciones ni para el dueño:

- Todo entra por pull request. Cero aprobaciones obligatorias: hay un solo responsable y GitHub no deja aprobar un PR propio.
- Los trabajos `ci`, `secrets` y `e2e` de GitHub Actions en verde.
- Sin `push --force` y sin borrar la rama.

La activa el dueño del repo en GitHub. Mientras tanto sigue la regla por proceso: nada se integra con el CI en rojo, y el cierre de sprint verifica el último CI de la rama antes de abrir el PR; ese paso se queda después, porque detecta la falla antes. Dependabot está activado. El CI de toda persona externa espera aprobación en cada PR, ningún workflow usa `pull_request_target`, el token de Actions es de solo lectura y GitHub tiene activos el escaneo de secretos y la protección de push.
Motivo: Con el repo privado y el plan gratis GitHub no dejaba forzar la regla, y se cumplía por proceso. Con el repo público llegan PRs de terceros y la regla ya se puede forzar.
Consecuencias: Actualizados `06-convenciones.md`, `.claude/commands/cierre.md` y `prompts/PROMPTS.md`. Si entra otra persona con permiso de escritura, se sube a una aprobación obligatoria.

## D-024. El tema de ciudad vive en un solo lugar
Fecha: 2026-10-20
Estado: Vigente
Decisión: `packages/shared` define la forma del tema con el esquema Zod `tenantThemeSchema` y la constante `VERDE_PACIFICO`. El seed toma de ahí el tema de Cali. `packages/ui` convierte cualquier tema en variables CSS y trae un `tokens.css` con Verde Pacífico como tema por defecto de la plataforma.
Motivo: Los colores y fuentes estaban escritos a la vez en el seed y en `packages/ui`.
Consecuencias: Abrir otra ciudad sigue siendo un registro con su propio `theme`, sin tocar código. La API valida los temas con el mismo esquema. Se construye en las tareas 10 y 11 del sprint 0.

## D-023. Un `.env.example` por app y uno en `packages/db`
Fecha: 2026-10-20
Estado: Vigente
Decisión: `apps/api`, `apps/web`, `apps/admin` y `packages/db` tienen cada uno su `.env.example`, solo con sus variables. No hay `.env.example` en la raíz. El README trae una línea de PowerShell que copia los cuatro. Las apps y scripts cargan su `.env` con la opción `--env-file` de Node o con la carga propia de Next.js, no con `dotenv`.
Motivo: Con un solo archivo copiado a cada app, cada una recibía también los secretos de las otras, y la API recibía la URL del rol de migraciones.
Consecuencias: Corregidos `CLAUDE.md` (regla 6), `01-arquitectura.md` y el README. `dotenv` sale de D-019.

## D-022. Primeros esquemas Zod del sprint 0
Fecha: 2026-10-20
Estado: Vigente
Decisión: `packages/shared` arranca con constantes de roles, locales y estados, y con cuatro esquemas base: `localeSchema`, `slugSchema`, `uuidSchema` y `paginationSchema` (límite por defecto 20, máximo 50; un valor mayor se recorta a 50).
Motivo: El backlog pedía "primeros esquemas Zod" sin decir cuáles. Estos son los que usa cualquier endpoint desde el sprint 1.
Consecuencias: Los esquemas de cada recurso se agregan en el sprint que construye su endpoint.

## D-021. Apps mínimas del sprint 0
Fecha: 2026-10-20
Estado: Vigente
Decisión: `web` y `admin` muestran una página mínima cuyos textos salen de `src/messages/es.json` y `en.json`, sin librería de i18n. La API responde `GET /` con el nombre del servicio, en el formato estándar de éxito.
Motivo: No hay textos fijos en componentes, pero tampoco se adelanta una decisión de i18n que corresponde a los sprints 2 (admin) y 4 (web). `/healthz` y `/readyz` son del sprint 1.
Consecuencias: La librería de i18n se elige en el sprint 2 para `admin` y en el 4 para `web`, y se anota aquí.

## D-020. Escaneo de secretos con gitleaks y lefthook
Fecha: 2026-10-20
Estado: Vigente
Decisión: gitleaks escanea todo el historial en CI. Antes de cada commit, un hook de lefthook corre gitleaks sobre los cambios preparados. La prueba de que CI falla ante un secreto se hace en una rama desechable que nunca se integra y se borra.
Motivo: El control 2 pide escaneo en CI y antes de cada commit. Un secreto de prueba en `main` dejaría el escaneo del historial en rojo para siempre.
Consecuencias: Para que el hook funcione en local, gitleaks debe estar instalado. Ver README. El hook se instala solo con `pnpm install` (script `prepare`), y CI lo desactiva con `LEFTHOOK=0`. CI descarga gitleaks en una versión fija y verifica su checksum; las acciones de GitHub se fijan por SHA. El secreto de prueba es claramente ficticio (`ANDAVIBE_FAKE_SECRET=fictitious-andavibe-...`), nunca con formato de un proveedor real, y lo detecta la regla genérica de gitleaks.

## D-019. Dependencias base del sprint 0
Fecha: 2026-10-20
Estado: Vigente
Decisión: Además del stack de `01-arquitectura.md`, se agregan:
- `turbo`: orquesta tareas del monorepo.
- `pg` (node-postgres): driver de PostgreSQL para Drizzle y para las pruebas de roles.
- `drizzle-kit`: genera las migraciones SQL que luego se revisan a mano.
- `tsx`: corre TypeScript sin compilar en scripts de base y en desarrollo de la API.
- `typescript-eslint`, `@eslint/js` y `eslint-config-prettier`: TS estricto en el linter y convivencia con Prettier. Las reglas de dependencia entre paquetes se aplican con la regla nativa `no-restricted-imports`, sin plugin extra.
- `@types/node`, `@types/express`, `@types/react`, `@types/react-dom` y `@types/pg`: tipos de Node 24, Express 5, React 19 y node-postgres.
- `eslint` y `typescript` también como dependencias de desarrollo de `web` y `admin`: su prueba de fronteras (`src/architecture.test.ts`) usa sus API para comprobar que no alcanzan `packages/db`.
`ioredis` no se instala en el sprint 0 porque nada usa Redis todavía; entra en el sprint 1 con la caché y los topes de peticiones.
- `lefthook`: hooks de git. Ver D-020.
TypeScript va en 6.0.x: la 7 ya salió, pero `typescript-eslint` todavía exige una versión menor que 6.1. Se sube cuando lo soporte.
Next.js va en la versión estable actual (16.x), compatible con Node 24. No se usa la 14, que dio problemas con Node 24 en la versión anterior del proyecto. React va en 19, la que pide Next 16.
Tailwind y el plugin de ESLint de Next.js se instalan cuando haya interfaz que los use (sprints 2 y 4), no en el sprint 0.
pnpm bloquea los scripts de instalación; solo se permiten los que se listen en `allowBuilds` de `pnpm-workspace.yaml`. El de `esbuild` queda bloqueado: solo verifica el binario, que ya llega como dependencia opcional. El de `lefthook` también: los hooks los instala el script `prepare`.
Motivo: Son las piezas mínimas para que los comandos de `CLAUDE.md` funcionen y para aplicar las reglas de dependencia.
Consecuencias: Versiones fijas en cada `package.json`. Lo que no esté aquí ni en `01-arquitectura.md` necesita su propia decisión.

## D-018. Una sola rama para el sprint 0
Fecha: 2026-10-20
Estado: Reemplazada por D-035
Decisión: El sprint 0 se trabaja en la rama `s0/foundations`, con commits pequeños por tarea y un solo pull request al final.
Motivo: El CI que exige la convención de un PR por tarea no existe hasta la tarea 12 del sprint 0.
Consecuencias: Excepción anotada en `06-convenciones.md`. Desde el sprint 1 vuelve la regla de una rama por tarea.

## D-017. El seed es solo para desarrollo
Fecha: 2026-10-20
Estado: Vigente
Decisión: El seed crea Cali, categorías, zonas, un superadmin de desarrollo y cinco lugares icónicos del borrador de `10-contenido.md`. Nunca se carga en producción: se niega a correr si `NODE_ENV=production` o si la base no está en `localhost`. El superadmin queda con `password_hash` nulo hasta el sprint 1, cuando llega Argon2id. Cada lugar lleva un medio de prueba marcado como tal en su crédito y su `source_url`.
Motivo: Hacen falta datos para ver pantallas y probar la API, sin mezclar datos falsos con el contenido real.
Consecuencias: El superadmin no puede iniciar sesión en el sprint 0. Los medios de prueba se reemplazan por fotos reales al cargar contenido. Desde el sprint 1 el superadmin tiene contraseña (D-033).

## D-016. Entorno local con valores de desarrollo explícitos
Fecha: 2026-10-20
Estado: Vigente
Decisión: `.env.example` lleva valores de desarrollo que solo sirven contra `localhost`. Copiar `.env.example` a `.env` es un paso documentado del README. El código no tiene valores por defecto para credenciales: si falta una variable, falla al arrancar. Los roles `andavibe_migrator` y `andavibe_app` y las extensiones (`postgis`, `citext`, `pg_trgm`) los crea en local un script de inicio de Docker, porque exigen superusuario.
Motivo: El criterio "sin pasos manuales extra" se cumple con un paso documentado, y nunca se usan credenciales de desarrollo en producción por accidente.
Consecuencias: Las contraseñas de Docker solo valen en local. En producción, roles y extensiones se crean en el proveedor (sprint 7).

## D-015. Consultar membresías propias sin saltarse RLS
Fecha: 2026-10-20
Estado: Vigente
Decisión: `memberships` lleva una segunda política permisiva, solo de `SELECT`: `user_id = NULLIF(current_setting('app.user_id', true), '')::uuid AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL`. Aplica solo sin ciudad fijada (corregido en el sprint 1 con la migración `0003`: la versión sin la segunda condición dejaba ver, dentro de una ciudad, las membresías del usuario en otras ciudades). `user_tenants(user_id)` es una función normal (`SECURITY INVOKER`) que la API llama en una transacción que fija solo `app.user_id`. Ningún rol tiene `BYPASSRLS`.
Motivo: Con `FORCE ROW LEVEL SECURITY`, una función `SECURITY DEFINER` también queda sujeta a la política por ciudad y devolvería cero filas al iniciar sesión, cuando aún no hay ciudad. Un rol con `BYPASSRLS` sería una puerta trasera.
Consecuencias: La política se crea con la tabla en el sprint 0; la función y su uso al iniciar sesión, en el sprint 1. El código que busca el rol de un usuario filtra además por ciudad de forma explícita. Regla general en `02-modelo-de-datos.md`: toda política permisiva adicional exige la ciudad o aplica solo sin ella.

## D-014. Llaves de traducción y excepciones a la regla de índices
Fecha: 2026-10-20
Estado: Vigente
Decisión: Toda tabla, incluidas las de traducción, usa `id uuid` como llave primaria. En tablas de ciudad, las llaves únicas compuestas empiezan por `tenant_id`, por ejemplo `UNIQUE (tenant_id, place_id, locale)` y `UNIQUE (tenant_id, route_id, position)`. Los índices espaciales (GiST) y de trigramas (GIN) son las únicas excepciones a la regla de que todo índice de tabla de ciudad empieza por `tenant_id`.
Motivo: El modelo pedía llaves como (`place_id`, `locale`), que contradecían la regla de índices y la convención de llave primaria.
Consecuencias: Corregido en `02-modelo-de-datos.md`.

## D-013. Node 24 LTS y pnpm fijados
Fecha: 2026-10-20
Estado: Vigente
Decisión: Node 24 (LTS) en `.nvmrc` y en `engines`. pnpm se fija en la raíz con el campo `packageManager`, en la versión instalada en el equipo de desarrollo.
Motivo: Node 24 tiene soporte LTS hasta 2028 y es el que ya está instalado.
Consecuencias: Cambiar de versión exige una nueva decisión.

## D-012. Catálogo de categorías global, zonas por ciudad
Fecha: 2026-10-10
Estado: Vigente
Decisión: Las categorías son un catálogo común a todas las ciudades. Las zonas son de cada ciudad.
Motivo: Las categorías deben ser comparables entre ciudades; las zonas son geografía local.
Consecuencias: `categories` no lleva `tenant_id`; `zones` sí.

## D-011. Roles: superadmin global y admin por ciudad
Fecha: 2026-10-10
Estado: Vigente
Decisión: Superadmin para toda la plataforma; admin y editor por ciudad. Negocio y guía existen en el modelo sin permisos activos hasta la fase 3.
Motivo: Con varias ciudades hace falta separar al dueño de la plataforma del curador de cada ciudad.
Consecuencias: `users.is_superadmin` y `memberships.role`. Ver `05-permisos.md`.

## D-010. Drizzle con migraciones en SQL
Fecha: 2026-10-10
Estado: Vigente
Decisión: Drizzle ORM para el esquema y las consultas; migraciones como archivos SQL revisados a mano.
Motivo: RLS, políticas y PostGIS se escriben en SQL. Se necesita control total de cada migración.
Consecuencias: Toda migración de tabla de ciudad incluye su RLS en el mismo archivo.

## D-009. Sesiones en cookie, no tokens en el navegador
Fecha: 2026-10-10
Estado: Vigente
Decisión: Sesión en cookie `httpOnly` con dominio `.andavibe.com`; el hash del token vive en la base.
Motivo: Un token en `localStorage` queda expuesto ante cualquier script. La cookie sirve para web y admin a la vez.
Consecuencias: CSRF y validación de `Origin` en toda escritura.

## D-008. Idioma siempre en la ruta, slugs sin traducir
Fecha: 2026-10-10
Estado: Vigente
Decisión: `/es/cali/lugares/{slug}` y `/en/cali/places/{slug}`. Los segmentos se traducen; el slug del contenido es el mismo.
Motivo: Rutas claras para buscadores en ambos idiomas, sin mantener dos slugs por contenido.
Consecuencias: Mapa de segmentos en `web`; `hreflang` entre versiones.

## D-007. Traducciones en tablas aparte
Fecha: 2026-10-10
Estado: Vigente
Decisión: El contenido bilingüe vive en tablas `*_translations`, una fila por idioma.
Motivo: Permite agregar idiomas sin cambiar el esquema y validar qué falta para publicar.
Consecuencias: Toda entidad con texto visible tiene su tabla de traducciones.

## D-006. Panel de administración propio
Fecha: 2026-10-10
Estado: Vigente
Decisión: El panel se construye en `apps/admin`. No se usa un gestor de contenido externo.
Motivo: En la versión anterior, tener un gestor externo y un panel propio duplicaba trabajo y permisos.
Consecuencias: Una sola fuente de datos y un solo sistema de permisos, en la API.

## D-005. Tres apps independientes en un monorepo
Fecha: 2026-10-10
Estado: Vigente
Decisión: `web`, `admin` y `api` son proyectos independientes dentro de un solo repo. Solo `api` toca la base.
Motivo: Cada parte se despliega y se entiende por separado, sin perder los tipos y validaciones compartidos.
Consecuencias: Reglas de dependencia aplicadas por el linter. Ver `01-arquitectura.md`.

## D-004. Tenants en base compartida con RLS
Fecha: 2026-10-10
Estado: Vigente
Decisión: Una ciudad es un tenant. Una sola base, `tenant_id` en cada tabla de ciudad y RLS forzado.
Motivo: Abrir una ciudad debe ser crear un registro. Un esquema o una base por ciudad multiplica la operación sin necesidad.
Consecuencias: `withTenant` obligatorio; pruebas de aislamiento en CI.

## D-003. Ciudad por ruta, un solo dominio
Fecha: 2026-10-10
Estado: Vigente
Decisión: `andavibe.com/{locale}/{city}`. No hay un dominio por ciudad.
Motivo: Una sola marca que registrar y un solo dominio que posicionar; cada ciudad nueva hereda la autoridad.
Consecuencias: El tenant se resuelve desde la ruta en web, admin y API.

## D-002. La marca es AndaVibe
Fecha: 2026-10-10
Estado: Vigente
Decisión: La plataforma se llama AndaVibe, con la ciudad de apellido. Reemplaza a CaliVibe.
Motivo: Un nombre por ciudad es difícil de proteger y obliga a registrar una marca por cada una. CaliVibe además chocaba con dominios y marcas existentes.
Consecuencias: Dominio `andavibe.com`. Pendiente: confirmar redes sociales y antecedentes de marca.

## D-001. Repo nuevo, documentación primero
Fecha: 2026-10-10
Estado: Vigente
Decisión: Se empieza un repo nuevo. El anterior queda solo como referencia. Ningún código se escribe sin que su parte del plano exista.
Motivo: La versión anterior se ejecutó sin estructura y quedó desordenada.
Consecuencias: `CLAUDE.md` y `docs/` son la fuente de verdad. Se mantiene el stack.

---

## Decisiones abiertas

| Tema | Se decide en | Anotar como |
| --- | --- | --- |
| Librería de i18n para `web` (la del `admin` quedó en D-040) | Sprint 4 | D-066 |
| ~~Herramienta de analítica web~~ | Sprint 5 | D-084 |
| Proveedor y modelo de IA para la agenda | Sprint 6 | |
| Proveedor de PostgreSQL con PostGIS | Sprint 7 | |
