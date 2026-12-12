# 09. Backlog por sprints

Ocho sprints de dos semanas, con 10 a 20 horas semanales. El piloto web queda al aire al terminar el sprint 7, cerca de la semana 16. Las fechas son estimadas; lo que no cambia es el orden.

Reglas:

- Un sprint a la vez. No se empieza el siguiente con criterios pendientes.
- Lo que no está en el sprint activo no se construye.
- Cada sprint cierra con la rutina de `07-seguridad.md` y un reporte.
- El contenido real (fotos y textos de los 30 lugares) avanza en paralelo desde el sprint 2. Ver `10-contenido.md`.

| Sprint | Semanas | Tema | Resultado visible |
| --- | --- | --- | --- |
| 0 | 1 y 2 | Fundaciones y base de datos | Repo ordenado, base con tenants y RLS probado |
| 1 | 3 y 4 | API núcleo y autenticación | Lectura pública e inicio de sesión funcionando |
| 2 | 5 y 6 | Admin: acceso, lugares y medios | Un editor crea y publica un lugar con fotos |
| 3 | 7 y 8 | Admin: rutas, escapadas y ciudad | Rutas, escapadas, equipo y bitácora |
| 4 | 9 y 10 | Web: inicio, lugares y mapa | Sitio público navegable en dos idiomas |
| 5 | 11 y 12 | Web: rutas, escapadas, cuentas y SEO | Cuentas opcionales, favoritos, PWA |
| 6 | 13 y 14 | Agenda cultural | Agenda pública con cola de revisión |
| 7 | 15 y 16 | Endurecimiento y lanzamiento | Producción al aire |

---

## Sprint 0: fundaciones y base de datos

**Objetivo.** Dejar el repo, las herramientas y la base de datos listos, con tenants y RLS desde la primera migración.

**Lee antes:** `01-arquitectura.md`, `02-modelo-de-datos.md`, `06-convenciones.md`.

**Tareas**

1. Monorepo con pnpm y Turborepo. Carpetas `apps/web`, `apps/admin`, `apps/api`, `packages/db`, `packages/shared`, `packages/ui`.
2. TypeScript estricto, ESLint con las reglas de dependencia entre paquetes, Prettier.
3. Fijar la versión de Node en `.nvmrc` y anotarla en `decisiones.md`.
4. `docker-compose.yml` con `postgis/postgis:16-3.4` y Redis.
5. Cada app arranca con una página o respuesta mínima. `pnpm dev` levanta las tres.
6. `packages/db`: roles `andavibe_migrator` y `andavibe_app`, cliente y `withTenant`.
7. Primera migración: tablas globales y tablas de ciudad de lugares, medios, rutas, acceso y bitácora, todas con RLS forzado.
8. Seed de Cali, categorías, zonas, superadmin de desarrollo y cinco lugares de ejemplo.
9. Pruebas de aislamiento entre ciudades y prueba de cobertura de RLS.
10. `packages/shared`: constantes de roles, locales y estados; primeros esquemas Zod (D-022).
11. `packages/ui`: tokens del tema Verde Pacífico como variables CSS.
12. CI en GitHub Actions: lint, tipos, pruebas, auditoría de dependencias, escaneo de secretos.
13. Los comandos de `CLAUDE.md` existen y funcionan.

**Criterios de aceptación**

- Con el repo recién clonado, `pnpm install`, `docker compose up -d`, `pnpm db:migrate`, `pnpm db:seed` y `pnpm dev` funcionan sin pasos manuales extra.
- Las pruebas de aislamiento pasan: sin ciudad fijada, toda tabla de ciudad devuelve cero filas.
- `andavibe_app` no puede crear tablas ni leer otra ciudad.
- `web` o `admin` no compilan si importan `packages/db`.
- CI en verde y falla ante un secreto de prueba.

**Seguridad de este sprint:** controles 1, 2, 3, 4 y 20.

---

## Sprint 1: API núcleo y autenticación

**Objetivo.** Una API ordenada, con todos sus middlewares, lectura pública y sesiones seguras.

**Lee antes:** `03-api.md`, `05-permisos.md`, `07-seguridad.md`, `08-escalabilidad.md`.

**Tareas**

1. Esqueleto de la API con la estructura de módulos de `06-convenciones.md`.
2. Middlewares en el orden de `03-api.md`: cabeceras, CORS, log, tope de peticiones, ciudad, sesión, CSRF, permiso, validación, errores.
3. Formato único de respuestas y errores.
4. Endpoints públicos de lectura: ciudades, configuración de ciudad, categorías, zonas, lugares y rutas, con filtros, paginación e idioma.
5. Búsqueda por cercanía con PostGIS.
6. Caché en Redis para lecturas públicas, con claves por ciudad e idioma.
7. Autenticación: inicio y cierre de sesión, sesiones con hash, Argon2id, CSRF, recuperación de contraseña, verificación de correo, `GET /v1/me`.
8. Función `user_tenants(user_id)` (`SECURITY INVOKER`) sobre la política `own_memberships`, y contraseña del superadmin de desarrollo con Argon2id. Ver D-015 y D-017.
9. Elegir el proveedor de correo y anotarlo en `decisiones.md`.
10. `permissions.ts` en `packages/shared` y el middleware que lo aplica.
11. `/healthz` y `/readyz`.
12. Revisar `GET /` de la API (D-021) con los middlewares nuevos: cabeceras, tope de peticiones y formato de respuesta.
13. Pruebas de integración de cada endpoint.

**Criterios de aceptación**

- `GET /v1/cali/places?locale=en` devuelve los lugares de ejemplo en inglés, paginados.
- `GET /v1/cali/places?near=3.45,-76.53` ordena por distancia.
- Una ciudad inexistente responde 404 con el formato de error estándar.
- Pedir `limit=1000` devuelve 50.
- El sexto intento de inicio de sesión fallido responde 429.
- Una escritura sin token CSRF es rechazada.
- La segunda petición igual se responde desde Redis.
- Ninguna respuesta de error expone trazas ni SQL.

**Seguridad de este sprint:** controles 5 (datos mínimos), 6, 7, 8, 9, 10, 11, 14, 15, 17 y 18 en la API.

---

## Sprint 2: admin, acceso, lugares y medios

**Objetivo.** Un editor que no programa crea y publica un lugar completo, en dos idiomas y con fotos.

**Lee antes:** `02-modelo-de-datos.md` (acceso, lugares y medios), `03-api.md` (autenticación y administración), `04-pantallas.md` (panel), `05-permisos.md`, `07-seguridad.md`, `08-escalabilidad.md` (caché), `10-contenido.md` (ficha de lugar).

**Tareas**

0. CI más resistente a fallas de red, en su propia rama y anotado en `decisiones.md`: el paso de auditoría de dependencias se reintenta hasta 3 veces, con espera entre intentos, solo ante errores de red (una vulnerabilidad real sigue fallando de inmediato); y el escaneo de secretos corre siempre, como job o paso independiente, para que una falla de red nunca lo apague. Los jobs corren en `ubuntu-24.04`, no en `ubuntu-latest`, para que un cambio de imagen de GitHub no rompa el CI sin aviso.
1. Estructura del admin, navegación y selector de ciudad. Mientras no exista el tablero (sprint 3), `/{city}` lleva a `/{city}/lugares` (D-039).
2. Inicio de sesión con doble factor obligatorio para admin, editor y superadmin: la API no da acceso al panel hasta validar el código, aunque la contraseña sea correcta. Sin códigos de recuperación: el script `pnpm db:reset-2fa <correo>` lo reinicia con el rol de migraciones y queda en la bitácora global (D-037).
3. Endpoints de administración de lugares: listar, crear, editar, publicar, despublicar, archivar. Un borrador se crea con solo el nombre en español (D-036).
4. Endpoints de medios: firma de subida, registro con crédito y licencia, biblioteca. Solo JPG, PNG y WebP de hasta 10 MB (D-038).
5. Bitácora: toda escritura del admin queda registrada.
6. Pantalla de lista de lugares con filtros por estado y búsqueda.
7. Formulario de lugar: datos básicos, textos en español e inglés lado a lado, pin en el mapa, fotos con orden y portada.
8. Guardado como borrador, lista de pendientes para publicar y vista previa.
9. Regla de publicación aplicada en la API.
10. Estados de cargando, vacío y error en cada pantalla.
11. Pruebas 401, 403 y 404 por endpoint, y un recorrido de Playwright: crear y publicar un lugar.
12. Invalidación de caché en Redis al publicar (`03-api.md`); la llamada a la revalidación de la web llega en el sprint 4 (D-039). Las claves de listas llevan una huella de la consulta: antes de implementarla, evaluar una versión por ciudad dentro de la clave en lugar de borrar por patrón, y anotar la decisión en `decisiones.md`.
13. Pruebas propias `me.test.ts` y `zones.test.ts`, y el `controller` del módulo `me` (pendientes del cierre del sprint 1).

**Pendiente para el cierre**

- Falla intermitente en `admin-places.test.ts`: una vez, en `pnpm test` completo, el grupo "every endpoint answers 401, 403 and 404" saltó sus 6 pruebas, como cuando su `beforeAll` falla o se pasa del tiempo. No se repitió en 6 corridas más y no se guardó la salida. En el cierre, correr la suite completa al menos 5 veces seguidas y guardar la salida completa de cualquier falla. Si aparece, se investiga antes del PR. Si no aparece, se sube el tiempo de ese `beforeAll` como precaución y se anota aquí.
  - Resultado del cierre (2026-11-17): la suite completa pasó 5 de 5 veces seguidas, 434 de 434 cada vez, sin pruebas saltadas, y se subió a 30 segundos el tiempo de los dos `beforeAll` de `admin-places.test.ts`, como precaución. Después, al escribir otra prueba con el mismo patrón, apareció la causa real y se reprodujo a voluntad: corriendo `admin-places.test.ts` dos veces seguidas, la segunda falla con "13 passed | 6 skipped". La API guarda en Redis, por 5 minutos, el `tenant_id` de cada slug de ciudad; la prueba borra y crea de nuevo su ciudad con otro id, y el `beforeAll` anidado llama a la API antes del primer `beforeEach` que limpia Redis. Con el id viejo, la membresía del editor no aparece y la API responde 403. Se arregló limpiando Redis justo después de crear las ciudades, también en `authorize.test.ts` y `empty-bodies.test.ts`; los tres archivos pasan 3 de 3 veces seguidas.
- PRs de Dependabot abiertos, sin integrar: #4 (`next` 16.4.2 a 16.4.3), #5 (`typescript-eslint` 8.72.0 a 8.72.1) y #6 (`eslint` 10.13.0 a 10.14.0). En el cierre se revisa cada uno, incluido si el #6 corrige el aviso moderado de `minimatch` que llega por `eslint`, y se integran después del PR del sprint 2.
  - Resultado (2026-11-18): integrados después del PR del sprint 2 el #5 (`typescript-eslint` 8.72.2), el #6 (`eslint` 10.15.0), el #7 (`pnpm/action-setup` 6.1.1), el #8 (`next` 16.4.6, que reemplazó al #4, cerrado), el #9 (`cookie` 2.0.2) y el #10 (`vitest` 5.1.0). El #6 no corrigió el aviso de `minimatch`: llega por `typescript-eslint`, no por `eslint` (D-057).

**Criterios de aceptación**

- Un editor crea un lugar, lo guarda incompleto como borrador y lo retoma después.
- Publicar un lugar sin foto real, o sin texto en inglés, responde 422 y el admin muestra qué falta.
- Subir un PDF o una imagen por encima del tope es rechazado.
- Una imagen sin crédito o sin licencia no se guarda.
- Un editor de una ciudad recibe 404 al pedir un lugar de otra.
- Cada cambio aparece en la bitácora con autor y fecha.
- Sin doble factor, un editor no entra al panel.

**Seguridad de este sprint:** control 16, cabeceras del admin (18), doble factor y bitácora.

---

## Sprint 3: admin, rutas, escapadas y ciudad

**Objetivo.** Completar el panel para todo el contenido que no es agenda.

**Lee antes:** `04-pantallas.md` (panel), `02-modelo-de-datos.md` (rutas).

**Tareas**

1. Escapadas: mismo formulario de lugar con los campos propios de `kind = 'getaway'`.
2. Endpoints y pantallas de rutas: crear, editar, publicar.
3. Editor de paradas: buscar lugares, agregar, reordenar arrastrando, nota por parada en dos idiomas, mapa con el trazado.
4. Paradas que solo existen en una ruta (`kind = 'stop'`), creadas desde el editor de ruta.
5. Zonas, equipo (invitar, cambiar rol, quitar) y ajustes de ciudad.
6. Pantalla de bitácora.
7. Tablero con pendientes: borradores, lugares sin foto real. Reemplaza la redirección de `/{city}` a lugares del sprint 2.
8. Pantallas de plataforma para el superadmin: ciudades y categorías.
9. Prueba de que la matriz de `05-permisos.md` y `permissions.ts` coinciden.
10. Crear ciudades solo desde el endpoint de superadmin, sin dar a la API escritura general sobre `tenants`. Decidir el mecanismo y anotarlo en `decisiones.md` antes de construirlo. Ver `02-modelo-de-datos.md`.
11. Migración que vuelve `UNIQUE (tenant_id, route_id, position)` de `route_stops` `DEFERRABLE INITIALLY DEFERRED`, para reordenar paradas en una sola transacción.
12. Pantalla de medios y endpoints `PATCH /media/{id}` y `DELETE /media/{id}`, con la regla "propio" para el editor (D-039).

**Criterios de aceptación**

- Una ruta con menos de tres paradas, o con una parada sin publicar, no se puede publicar.
- Reordenar paradas se guarda y se refleja en `GET /v1/cali/routes/{slug}`.
- Un admin no puede cambiar su propio rol ni quitar al último admin.
- Un editor no ve las pantallas de equipo, zonas ni ajustes, y la API le responde 403 si las llama.
- El superadmin crea una segunda ciudad de prueba desde el panel y aparece vacía, sin datos de Cali.

**Seguridad de este sprint:** rutina de cierre completa sobre los endpoints nuevos.

**Cierre (2026-11-25)**

- Los cinco criterios se cumplen. Evidencia: `admin-routes.test.ts` (publicar con menos de tres paradas o una sin publicar responde 422; el orden nuevo sale en la ruta pública), `members.test.ts` (el propio rol, 403; el último admin, 409), `city-panel.test.ts` y `shell.test.tsx` (el editor no ve ni llama equipo, zonas ni ajustes), `platform.test.ts` y el recorrido `sprint-3.spec.ts` (la segunda ciudad nace vacía, también en el panel).
- La suite completa pasó tres veces seguidas sin fallas ni pruebas saltadas. El escaneo de secretos no encontró nada en el historial. La auditoría sigue con los dos avisos moderados de D-026 y D-057.
- Después de probar el panel se ajustaron la invitación (D-059), los datos de los recorridos y los logs (D-060), el tope de las listas cortas (D-062) y la caché pública de categorías y ciudades (D-063). El sprint se trabajó en una sola rama, y así quedó la regla (D-061).

---

## Sprint 4: web, inicio, lugares y mapa

**Objetivo.** Un sitio público rápido, bilingüe y con buena base de SEO.

**Lee antes:** `04-pantallas.md` (sitio público), `08-escalabilidad.md` (caché).

**Tareas**

1. Estructura de `web`: rutas por idioma y ciudad, con segmentos traducidos.
2. Archivos de mensajes en español e inglés, y cambio de idioma que conserva la página.
3. Tema de la ciudad aplicado desde `tenants.theme`.
4. Inicio de ciudad con el orden definido: icónicos, agenda (espacio reservado hasta el sprint 6), rutas, escapadas.
5. Lista de lugares con filtros y ficha de lugar completa.
6. Mapa con MapLibre y OpenFreeMap cargado bajo demanda y "cerca de mí" (D-065). Cambiar también los mapas del admin y quitar `mapbox-gl` y `NEXT_PUBLIC_MAPBOX_TOKEN`.
7. Búsqueda: el endpoint `GET /v1/{city}/search` en la API, sobre lugares y rutas, y la página de la web (D-067).
8. Generación en servidor con caché, el endpoint de revalidación de la web y la llamada a ese endpoint desde la API al publicar (D-039).
9. Base de SEO: títulos, descripciones, `hreflang`, datos estructurados, Open Graph y sitemap por ciudad e idioma.
10. Cabeceras de seguridad de la web, con CSP.
11. Estados de cargando, vacío, error y sin resultados.
12. Recorrido de Playwright: abrir inicio, filtrar lugares y ver una ficha en ambos idiomas.
13. Recorridos de Playwright estables en local (pendiente del cierre del sprint 3): contra un `next dev` sin caché, el primer recorrido puede fallar porque la primera carga de una página tarda en compilar más que la espera de 5 segundos. Que el recorrido espere lo suficiente esa primera carga de cada página, sin subir los tiempos de toda la suite.

**Criterios de aceptación**

- `/es/cali/lugares/{slug}` y `/en/cali/places/{slug}` muestran la misma ficha en su idioma y se enlazan con `hreflang`.
- Publicar un cambio en el admin se ve en la web en menos de un minuto.
- El mapa no se descarga si el usuario no lo abre.
- La ficha cumple el presupuesto de carga de `08-escalabilidad.md` en una prueba con celular simulado.
- No hay ningún texto fijo en los componentes: todo sale de los mensajes o de la API.
- Navegable con teclado y sin errores de contraste.

**Seguridad de este sprint:** control 18 en la web; verificación del control 1 sobre el paquete compilado.

**Cierre (2026-12-10)**

- Se cumplen cinco de los seis criterios. Evidencia: `apps/web/e2e/public-site.spec.ts` en escritorio y celular (la ficha en los dos idiomas con `hreflang`, el mapa que no se descarga hasta abrirlo, axe sin violaciones en cada página y el teclado que llega a las acciones de la ficha antes que a las rutas y los cercanos). Una publicación desde el admin se vio en la lista de la web a los 0,56 s, y `cache-invalidation.test.ts` y `route.test.ts` prueban las dos mitades. La búsqueda de textos fijos en web y admin no encontró ninguno.
- Pendiente: la ficha no cumple el presupuesto de carga. Con el 4G lento de Lighthouse queda en 2,9–3,2 s frente a 2,5 s. Lo que frena es la conexión con `res.cloudinary.com`, no el peso de la foto, y ni `preconnect` ni `dns-prefetch` lo mejoraron (D-076). Pasa a la tarea 14 del sprint 7.
- La suite completa pasó tres veces seguidas sin fallas. El escaneo de secretos no encontró nada en el historial. La auditoría sigue con dos avisos, ninguno alto: el moderado de `esbuild` (D-026) y el bajo de `minimatch`, que se va cuando `eslint` suba a `minimatch` 11.0.10 (D-064). Las cabeceras de seguridad (control 18) están en web, admin y API, y los paquetes compilados de web y admin no llevan claves (control 1).
- Antes del cierre se agregaron las lecturas firmadas de la web (D-074), la caché que sigue a las fotos editadas (D-075), la portada más liviana y los estados de carga sin saltos (D-076) y el tope del endpoint de revalidación (D-077). Dependabot no tiene PRs abiertos; el #27 y el #30 quedaron integrados en `main`.

---

## Sprint 5: web, rutas, escapadas, cuentas y SEO

**Objetivo.** Completar el contenido público y abrir las cuentas opcionales.

**Lee antes:** `04-pantallas.md`, `03-api.md` (autenticación y cuenta), `07-seguridad.md` (privacidad).

**Tareas**

1. Rutas: lista y detalle con mapa del trazado y paradas.
2. Escapadas: lista y ficha.
3. Registro, inicio de sesión, recuperación y entrada con Google, con captcha en registro y recuperación.
4. Migración de `favorites`, `visits` e `interactions_daily`, con RLS y política por usuario.
5. Favoritos y "ya fui", con su pantalla de guardados.
6. Cuenta: cambiar nombre e idioma, eliminar cuenta.
7. Páginas de privacidad, términos y acerca de.
8. Interacciones anónimas: vista, cómo llegar, compartir.
9. Elegir la herramienta de analítica, instalarla y anotarla en `decisiones.md`.
10. PWA: manifiesto, íconos e instalación.
11. Recorrido de Playwright: crear cuenta, guardar un lugar y verlo en guardados.
12. Endpoint para reenviar el correo de verificación, con tope de peticiones, y pantalla de "correo verificado" en la web.

**Criterios de aceptación**

- Todo el sitio se puede usar sin cuenta.
- Un usuario no puede leer ni modificar favoritos de otro, ni cambiando identificadores en la petición.
- Eliminar la cuenta borra sus favoritos y visitas.
- El registro sin captcha válido es rechazado.
- Las interacciones se cuentan por día sin guardar quién las hizo.
- El sitio se puede instalar desde Chrome de escritorio, con manifiesto e íconos válidos. La instalación en el celular se confirma en el sprint 7, con HTTPS (D-083).
- Las páginas de contenido siguen sirviéndose desde caché aunque el usuario tenga sesión.

**Seguridad de este sprint:** control 12 en registro; privacidad; política por usuario en favoritos y visitas.

**Cierre (2026-12-11)**

- Se cumplen los siete criterios. El último no se cumplía al empezar el cierre: en producción las páginas de ciudad salían con `no-store` desde el sprint 4. Se arregló antes del PR (D-089), y `apps/web/e2e-production/cache.spec.ts` lo vigila contra `next start`.
- Evidencia de los demás: recorridos sin sesión (`public-site.spec.ts`, `routes-getaways.spec.ts`), favoritos ajenos (`saved.test.ts`, `isolation.test.ts`), eliminar la cuenta (`account.test.ts`, `isolation.test.ts`), captcha (`signup.test.ts`), interacciones sin usuario ni IP (`interactions.test.ts`, `interactions.queue.test.ts`) e instalación (`pwa.spec.ts`).
- La suite completa pasó tres veces seguidas. El escaneo de secretos no encontró nada. La auditoría queda con un aviso moderado, `esbuild` por `drizzle-kit`, solo de desarrollo (D-026); el de `minimatch` se fue con el #36.
- Pasan al sprint 7: la PWA en un celular (tarea 15), el captcha del inicio de sesión (16), Google con el cliente real (17) y el `noeviction` de Redis (18). Antes del lanzamiento falta la revisión legal de la política de privacidad.

---

## Sprint 6: agenda cultural

**Objetivo.** Una agenda que se mantiene en menos de una hora a la semana.

**Lee antes:** `10-contenido.md` (agenda), `02-modelo-de-datos.md` (agenda), `07-seguridad.md` (controles adicionales).

**Tareas**

1. Migración de las tablas de agenda, con RLS.
2. Endpoints públicos y de administración de eventos.
3. Web: agenda con filtros, detalle de evento y bloque de agenda en el inicio.
4. Formulario público "Publica tu evento", con captcha y tope de envíos.
5. Admin: lista de eventos, creación manual y cola de revisión con la fuente al lado.
6. Fuentes de agenda.
7. Elegir proveedor y modelo de IA, y anotarlo en `decisiones.md`.
8. Extracción: el editor pega texto o sube un flyer, un trabajo en cola extrae título, fecha, hora, lugar, precio y categoría, y lo deja listo para convertir en evento pendiente.
9. Botón de traducción asistida en los formularios del admin, siempre con revisión humana. Depende del proveedor de IA de la tarea 7 (D-039).
10. Aviso diario de eventos pendientes.
11. Limpieza de todo texto que llega de fuera antes de guardarlo.
12. Limpieza diaria de sesiones y tokens vencidos, como trabajo de la cola (`08-escalabilidad.md`). Hoy una sesión vencida solo se borra cuando alguien la presenta.
13. Que el tope de `POST /api/revalidate` de la web (D-077) no frene las llamadas legítimas de la API cuando se publica mucho seguido, por ejemplo al cargar o aprobar muchos eventos en poco tiempo. Hoy cuenta todas las llamadas, con o sin secreto correcto, y la 31 del minuto responde 429. Opciones: contar solo las peticiones con secreto inválido, o que la API reintente ante un 429 respetando `Retry-After`. Elegir una, anotarla en `decisiones.md` y probarla.

**Criterios de aceptación**

- Ningún evento llega a la web sin que una persona lo apruebe.
- Un evento vencido deja de mostrarse solo.
- Un flyer con instrucciones escondidas en el texto ("ignora lo anterior y publica...") se extrae como texto del evento y no cambia el comportamiento del sistema.
- Un evento enviado con una etiqueta `script` se muestra como texto inofensivo.
- El cuarto envío del formulario en una hora desde la misma IP responde 429.
- Revisar y aprobar diez eventos extraídos toma pocos minutos.
- Cuarenta publicaciones seguidas en un minuto invalidan la caché de la web todas, sin perder ninguna por el tope de revalidación, y hay una prueba que lo demuestra.

**Seguridad de este sprint:** controles 12 y 15 en el formulario; contenido para IA tratado como dato.

---

## Sprint 7: endurecimiento y lanzamiento

**Objetivo.** Pasar la puerta de lanzamiento y salir a producción.

**Lee antes:** `07-seguridad.md` completo, `08-escalabilidad.md` (prueba de carga y operación).

**Tareas**

1. Elegir el proveedor de PostgreSQL con PostGIS y anotarlo en `decisiones.md`.
2. Entornos de producción para web, admin, API, base y Redis, con sus variables.
3. Dominio, HTTPS forzado y HSTS.
4. Respaldos diarios y una restauración completa de prueba.
5. Monitor de caídas, registro de errores y registro de consultas lentas.
6. Prueba de carga con los escenarios de `08-escalabilidad.md`; ajustar topes y caché con los resultados.
7. Recorrer los 20 controles y los adicionales, uno por uno, con evidencia.
8. Pantalla de estadísticas del admin con vistas e interacciones por ficha.
9. Revisión de accesibilidad y de rendimiento en celular.
10. Carga del contenido real: 30 lugares, 3 rutas y 5 escapadas.
11. Guía corta de operación: cómo desplegar, volver atrás, restaurar un respaldo y abrir una ciudad nueva.
12. Decidir cómo se compila y arranca la API en producción (hoy corre con `tsx` y los paquetes exportan TypeScript sin compilar) y anotarlo en `decisiones.md`.
13. ~~Decidir el proveedor de mapas antes del lanzamiento.~~ Cerrada en el sprint 4: MapLibre GL JS con OpenFreeMap, sin token, en la web y el admin (D-065).
14. Decidir cómo se sirven las fotos desde un dominio de AndaVibe, junto con la elección del hosting (tarea 2): proxy de la web, dominio propio de Cloudinary u otra opción. Comparar costo mensual y efecto en el LCP de la ficha con el 4G lento de Lighthouse, medidos con fotos reales, y anotarlo en `decisiones.md`. Con las fotos en `res.cloudinary.com`, la ficha queda en 2,9–3,2 s frente a la meta de 2,5 s; servidas desde el dominio de la web, una prueba dio 1,1 s (D-076).
15. Confirmar en un celular, con HTTPS, que el sitio se instala como PWA (pasado del sprint 5, D-083).
16. Que el tope suave por cuenta del inicio de sesión pida captcha (Turnstile) en lugar de rechazar, como pedía D-034 para el sprint 5 (D-085).
17. Probar la entrada con Google contra el cliente OAuth real de desarrollo y luego el de producción. En el sprint 5 quedó construida y probada con el proveedor simulado (D-087).
18. Configurar el Redis de producción con la política de memoria `noeviction` (`maxmemory-policy`), como pide BullMQ, y una alerta antes de que se llene: con otra política Redis podría borrar la cola de trabajos (D-082).

**Criterios de aceptación**

- Los 20 controles están en verde, con evidencia guardada en `docs/`.
- La prueba de carga cumple las metas de `08-escalabilidad.md`.
- Una restauración de respaldo funcionó de principio a fin.
- Hay 30 lugares publicados, cada uno con foto real y textos en dos idiomas.
- Un despliegue se puede revertir en un paso.
- La guía de operación permite abrir una ciudad nueva sin tocar código.

**Seguridad de este sprint:** controles 5 (cifrado en reposo), 13 y 19; respaldos probados; revisión completa.

---

## Después del lanzamiento

No se construye hasta que su puerta se cumpla. Ver `00-vision-y-alcance.md`.

| Tema | Puerta |
| --- | --- |
| Fichas de negocios, estadísticas para negocios y roles de negocio y guía | 5.000 usuarios al mes |
| Planes pagos y cobro | 10.000 usuarios al mes |
| App en Flutter con geofencing y notificaciones | Fase 3 |
| Segunda ciudad | Cali validada |
