# 08. Escalabilidad

AndaVibe es casi todo lectura. No se cae si la mayoría de las visitas se responde desde caché y nunca llega a la base de datos. Esa es la decisión que más pesa; el resto la acompaña.

## Dimensión real

10.000 usuarios al mes son unos cientos al día. Eso lo aguanta una instancia pequeña con CDN. No hace falta Kubernetes ni microservicios; hace falta que el diseño permita crecer sin reescribir. Los picos llegan con eventos grandes de la ciudad, y ahí el caché hace el trabajo.

## Capas

| Capa | Qué se hace | Qué evita |
| --- | --- | --- |
| Páginas | Contenido generado en el servidor, guardado en el CDN y regenerado por tiempo o al publicar | Que cada visita consulte la base |
| API | Sin estado: nada en memoria del proceso. Puede correr en varias instancias | Que una sola máquina sea el límite |
| Base de datos | Pool de conexiones, índices por ciudad y espaciales, tiempo máximo por consulta | Que se agoten las conexiones en un pico |
| Caché | Redis para respuestas públicas frecuentes y resolución de ciudad | Repetir la misma consulta mil veces |
| Trabajo pesado | Cola para extracción de agenda, correos y conteo de interacciones | Que una tarea lenta frene a los visitantes |
| Imágenes | Cloudinary por CDN, con tamaños y formato automáticos | Páginas pesadas |
| Mapas | MapLibre se carga solo cuando se abre el mapa (D-065) | Descargar un mapa que nadie vio |
| Límites | Tope de peticiones, paginación y tiempos máximos | Que un bot o un abuso tumbe el servicio |

## Reglas de caché

| Dato | Dónde | Duración | Se invalida cuando |
| --- | --- | --- | --- |
| Página de lugar, ruta o escapada | CDN | 1 hora | Se edita o cambia de estado |
| Listados e inicio | CDN | 10 minutos | Se publica o despublica algo |
| Agenda | CDN | 5 minutos | Se aprueba o edita un evento |
| Respuestas públicas de la API | Redis | Igual que su página | Igual que su página |
| Configuración de ciudad, categorías y zonas | Redis | 10 minutos | Se edita la ciudad, una categoría o una zona |
| Slug de ciudad a `tenant_id` | Redis | 5 minutos | Se edita la ciudad |
| Datos del usuario | Sin caché | | |
| Todo el admin | Sin caché | | |

Toda clave de caché empieza por la ciudad y el idioma: `cali:es:place:cristo-rey`. Así dos ciudades nunca comparten una entrada.

Lugares y rutas, en listas y fichas, llevan además la versión de contenido de la ciudad: `cali:es:c7:place:cristo-rey`. Publicar, despublicar, archivar o editar algo publicado sube `cali:content-version` con un `INCR`, y las claves con la versión anterior dejan de leerse y vencen por su TTL. Si Redis no responde al leer la versión, la petición va a la base sin caché: nunca se sirve una entrada que podría estar vieja (D-043).

Las páginas de la web siguen la misma regla con etiquetas por ciudad: `cali:content`, `cali:catalogs` y `cali:city`. La API las expira llamando a la web después de guardar, así que un cambio publicado se ve en la siguiente visita (D-071).

El HTML de cada página de contenido sale con `s-maxage` y sin cookies, con sesión o sin ella. Lo comprueba una prueba contra la compilación de producción (`apps/web/e2e-production`), que falla si alguna sale con `no-store` (D-089).

## Reglas de la API

- **Sin estado.** Sesiones en la base, contadores y caché en Redis. Reiniciar o duplicar una instancia no rompe nada.
- **Tiempo máximo** por petición y por consulta. Una consulta que se pasa se cancela.
- **Sin consultas en bucle.** Una lista se resuelve con un número fijo de consultas, sin importar cuántos elementos tenga.
- **Paginación obligatoria** en toda lista. Máximo 50.
- **Apagado ordenado:** al recibir la señal de cierre, termina las peticiones en curso antes de salir.
- **Salud:** `/healthz` y `/readyz` para que la plataforma sepa cuándo enviar tráfico.

## Base de datos

- Pool de conexiones con tope definido, menor que el máximo del servidor dividido entre instancias.
- `set_config` local por transacción, compatible con un pool en modo transacción.
- Búsquedas por cercanía con el índice espacial, nunca calculando distancias fila por fila.
- Registro de consultas que pasen de 200 milisegundos.

## Trabajo en segundo plano

| Trabajo | Disparador |
| --- | --- |
| Extraer un evento de un texto o imagen | Un editor pega contenido |
| Enviar correos | Registro, recuperación, invitación |
| Volcar contadores de interacciones a la base | Cada 5 minutos |
| Limpiar sesiones y tokens vencidos | Diario |
| Avisar eventos pendientes sin revisar | Diario |

Todo trabajo es reintentable y seguro de repetir.

Hasta el sprint 6 los correos se envían sin cola, con un tiempo máximo y sin bloquear la respuesta. Todo envío pasa por la interfaz `mailer` de la API, así que pasarlo a BullMQ en el sprint 6 no toca los módulos (D-027).

La cola (BullMQ) llega en el sprint 5 con el volcado de interacciones, como trabajo repetible cada 5 minutos (D-082). El trabajador corre dentro del proceso de la API, con un trabajo a la vez; BullMQ garantiza que el trabajo repetible exista una sola vez aunque haya varias instancias. Redis guarda el total del día por ciudad, destino y tipo, y el volcado escribe ese total, nunca una suma: repetir un volcado deja el mismo número. Cada volcado cubre hoy y ayer, y las claves de Redis vencen a los dos días.

## Presupuesto de rendimiento

| Medida | Meta |
| --- | --- |
| Carga del contenido principal en celular con red 4G | Menos de 2,5 segundos |
| Respuesta de la API desde caché | Menos de 100 milisegundos en el percentil 95 |
| Respuesta de la API sin caché | Menos de 400 milisegundos en el percentil 95 |
| Peso de imágenes en una ficha | Tamaños adaptados; ninguna por encima de 300 KB |

La carga del contenido principal se mide con Lighthouse, celular simulado y su 4G lento (150 ms de ida y vuelta, 1,6 Mb/s), sobre el build de producción. La última medición y lo que falta para llegar están en D-076.

## Prueba de carga

Se hace en el sprint 7, antes de lanzar, contra un entorno igual a producción.

| Escenario | Meta |
| --- | --- |
| 500 usuarios simultáneos navegando inicio, listados, fichas y agenda durante 10 minutos | Menos de 1 % de errores; percentil 95 dentro del presupuesto |
| Mismo escenario con el caché frío | Sin errores por conexiones agotadas |
| Ráfaga de inicios de sesión | El tope responde 429 y el servicio sigue en pie |

Los resultados se guardan en `docs/` y los topes de `03-api.md` se ajustan con ellos.

## Operación

| Tema | Mínimo para lanzar |
| --- | --- |
| Caídas | Monitor externo que avisa si el sitio o la API no responden |
| Errores | Registro de errores con alerta |
| Respaldos | Diarios, y una restauración completa probada al menos una vez |
| Despliegue | Automático desde `main`, con vuelta atrás en un paso |
| Migraciones | Respaldo antes de cada una en producción |

## Cuándo crecer

| Señal | Acción |
| --- | --- |
| La API usa más del 70 % de CPU de forma sostenida | Agregar una instancia |
| Las conexiones a la base se acercan al tope | Agregar un pooler externo |
| Las lecturas dominan la carga de la base | Agregar una réplica de lectura |
| Una ciudad concentra casi toda la carga | Revisar índices y caché de esa ciudad antes de pensar en separarla |
