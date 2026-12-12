# 04. Mapa de pantallas

## Sitio público: `apps/web`

Dirección base: `andavibe.com/{locale}/{city}`. El idioma va siempre en la ruta. Los segmentos se traducen.

| Pantalla | Español | Inglés |
| --- | --- | --- |
| Inicio de ciudad | `/es/cali` | `/en/cali` |
| Lugares | `/es/cali/lugares` | `/en/cali/places` |
| Ficha de lugar | `/es/cali/lugares/{slug}` | `/en/cali/places/{slug}` |
| Rutas | `/es/cali/rutas` | `/en/cali/routes` |
| Detalle de ruta | `/es/cali/rutas/{slug}` | `/en/cali/routes/{slug}` |
| Escapadas | `/es/cali/escapadas` | `/en/cali/getaways` |
| Ficha de escapada | `/es/cali/escapadas/{slug}` | `/en/cali/getaways/{slug}` |
| Agenda | `/es/cali/agenda` | `/en/cali/events` |
| Detalle de evento | `/es/cali/agenda/{slug}` | `/en/cali/events/{slug}` |
| Publica tu evento | `/es/cali/agenda/publicar` | `/en/cali/events/submit` |
| Mapa | `/es/cali/mapa` | `/en/cali/map` |
| Buscar | `/es/cali/buscar` | `/en/cali/search` |
| Mis guardados | `/es/cali/guardados` | `/en/cali/saved` |

Páginas sin ciudad:

| Pantalla | Ruta |
| --- | --- |
| Raíz | `/` redirige a `/{locale}/cali` según el idioma del navegador. Con más ciudades será un selector |
| Ingresar | `/{locale}/ingresar`, `/{locale}/login` |
| Crear cuenta | `/{locale}/registro`, `/{locale}/signup` |
| Recuperar contraseña | `/{locale}/recuperar`, `/{locale}/reset`. Sin `?token=` pide el correo; con `?token=` (el enlace del correo) pide la contraseña nueva |
| Verificar correo | `/{locale}/verificar`, `/{locale}/verify`. Llega con `?token=` desde el correo, confirma al abrir y muestra "correo verificado", o el error con el botón para reenviar (D-078) |
| Mi cuenta | `/{locale}/cuenta`, `/{locale}/account` |
| Acerca de | `/{locale}/acerca`, `/{locale}/about` |
| Privacidad | `/{locale}/privacidad`, `/{locale}/privacy` |
| Términos | `/{locale}/terminos`, `/{locale}/terms` |

Los slugs de contenido no se traducen: `cristo-rey` es el mismo en ambos idiomas.

Cuentas (D-078):

- Ingresar y Crear cuenta reciben `?next=`, la página a la que vuelve el visitante al terminar; solo se aceptan rutas de la web que empiezan por `/es/` o `/en/`. Las dos ofrecen "Continuar con Google". Si el flujo de Google falla, vuelve a Ingresar con `?error=google` y un aviso.
- Crear cuenta pide nombre, correo y contraseña, enlaza los términos y la política de privacidad, y lleva el captcha invisible de Turnstile. Al terminar, el visitante queda con sesión y un aviso le pide verificar el correo, con el botón para reenviarlo.
- Mi cuenta: cambiar nombre e idioma, reenviar la verificación si falta, cerrar sesión y eliminar la cuenta, con una confirmación que dice que se borran favoritos y visitas y no se puede deshacer. Si la API responde 409, muestra el motivo.
- Ninguna de estas pantallas se guarda en caché ni se indexa. Sin sesión, Mi cuenta y Guardados llevan a Ingresar con `next`.

### Qué muestra cada pantalla

| Pantalla | Contenido, en orden | Caché |
| --- | --- | --- |
| Inicio | 1. Lugares icónicos. 2. Agenda: "qué hay para parcharse" esta semana; hasta el sprint 6, un bloque que dice que llega pronto. 3. Rutas temáticas. 4. Escapadas. En escritorio, rutas y escapadas llevan tarjetas con imagen a la altura de los icónicos (D-070) | 10 minutos |
| Lugares | Filtros por categoría, zona, gratis e icónico. Tarjetas con foto, nombre y resumen. Cambio a vista de mapa | 10 minutos |
| Ficha de lugar | Galería, nombre, resumen, por qué ir, cómo llegar, horario, costo, mejor momento, tiempo de visita, tip de seguridad, mapa pequeño, botón "cómo llegar", guardar, "ya fui", compartir (los tres con texto), rutas que lo incluyen, lugares cercanos en tarjetas pequeñas con foto | 1 hora, e invalidación al editar |
| Rutas | Tarjetas con portada, duración, modo y número de paradas | 1 hora |
| Detalle de ruta | Portada, descripción, mapa con el trazado, paradas numeradas con nota y enlace a su ficha | 1 hora |
| Escapadas | Tarjetas con tiempo desde la ciudad | 1 hora |
| Ficha de escapada | Cómo llegar, tiempo de viaje, qué hacer, mejor día, costo aproximado, mapa | 1 hora |
| Agenda | Filtros: hoy, este fin de semana, esta semana, gratis, categoría. Lista por día | 5 minutos |
| Detalle de evento | Título, fecha, lugar, precio, descripción, enlace a la fuente, mapa si tiene ubicación | 5 minutos |
| Publica tu evento | Formulario con captcha. Avisa que pasa por revisión | Sin caché |
| Mapa | Mapa completo con capas de lugares, escapadas y eventos, y "cerca de mí" | 10 minutos |
| Buscar | Campo de búsqueda y resultados de lugares, escapadas y rutas con foto, nombre y tipo; avisos de escribir al menos 2 letras, sin resultados y demasiadas búsquedas. Los resultados los pide el navegador del visitante (D-072) y la página no se indexa | Sin caché |
| Guardados | Dos pestañas, Favoritos y "Ya fui", con tarjetas de foto, nombre y tipo que enlazan a su ficha y un botón para quitar cada una. Requiere sesión; sin ella lleva a Ingresar. Los datos los pide el navegador | Sin caché |

### Reglas de la web

- Todo funciona sin cuenta. La cuenta solo agrega guardar, "ya fui" y alertas.
- Las páginas de contenido se generan en el servidor en su primera visita y quedan en caché el tiempo de la tabla, también los listados con filtros (D-089). Lo personal (si un lugar está guardado o visitado) se carga después, en el navegador.
- El mapa (MapLibre con OpenFreeMap, D-065) se carga solo cuando el usuario lo abre o llega a él, y muestra siempre los créditos de OpenFreeMap, OpenMapTiles y OpenStreetMap.
- Cada página de contenido lleva título, descripción, `hreflang` entre `es` y `en`, datos estructurados y Open Graph.
- Un sitemap por ciudad e idioma.
- Diseño pensado primero para celular. En celular, una barra inferior fija con Inicio, Lugares, Mapa y Rutas; en escritorio, la navegación va arriba. El selector de idioma resalta el idioma actual (D-070).
- Contraste del tema: sobre el primario y el llamado a la acción el texto va en el color oscuro; el primario y el acento nunca son color de texto sobre el fondo claro (D-068).
- Accesible: contraste suficiente, navegación con teclado, texto alternativo en toda imagen.
- Lo personal se pide desde el navegador. Las páginas de contenido nunca leen cookies ni `searchParams` en el servidor, ni envían cookies, así que con sesión o sin ella se sirven de la misma caché, y un CDN puede guardarlas (D-089). La barra de navegación muestra Ingresar o Mi cuenta según `GET /v1/me`, pedido también en el navegador, y un corazón que lleva a Guardados.
- En la ficha, Guardar y "Ya fui" sin sesión llevan a Ingresar con `next` hacia la ficha. Con sesión cambian de estado en el momento y lo anuncian a los lectores de pantalla.
- Instalable como PWA, con ícono y pantalla de inicio. Sin modo sin conexión en el piloto. En el sprint 5 se prueba la instalación en Chrome de escritorio; la del celular se confirma en el sprint 7, con HTTPS (D-083).
- Analítica con Cloudflare Web Analytics, sin cookies (D-084).

### Estados que toda pantalla debe tener

Cargando, vacío, error y sin resultados. Ninguna pantalla se da por terminada sin los cuatro.

## Panel de administración: `apps/admin`

Dirección base: `admin.andavibe.com`. Interfaz solo en español en el piloto: sus textos viven en `src/messages/es.json`, sin archivo en inglés (D-040). No se indexa en buscadores.

| Pantalla | Ruta | Quién entra |
| --- | --- | --- |
| Ingresar | `/ingresar` | Cualquiera con cuenta |
| Doble factor | `/ingresar/verificar` | Admin, editor y superadmin |
| Aceptar invitación | `/ingresar/invitacion` | Quien recibió el enlace (D-054) |
| Elegir ciudad | `/` | Quien tenga más de una ciudad |
| Tablero | `/{city}` | Editor en adelante |
| Lugares | `/{city}/lugares` | Editor en adelante |
| Nuevo lugar | `/{city}/lugares/nuevo` | Editor en adelante |
| Editar lugar | `/{city}/lugares/{id}` | Editor en adelante |
| Escapadas | `/{city}/escapadas` | Editor en adelante |
| Nueva escapada | `/{city}/escapadas/nueva` | Editor en adelante |
| Editar escapada | `/{city}/escapadas/{id}` | Editor en adelante |
| Rutas | `/{city}/rutas` | Editor en adelante |
| Nueva ruta | `/{city}/rutas/nueva` | Editor en adelante |
| Editar ruta | `/{city}/rutas/{id}` | Editor en adelante |
| Agenda | `/{city}/agenda` | Editor en adelante |
| Cola de revisión | `/{city}/agenda/revision` | Editor en adelante |
| Pegar para extraer | `/{city}/agenda/extraer` | Editor en adelante |
| Fuentes de agenda | `/{city}/agenda/fuentes` | Admin |
| Medios | `/{city}/medios` | Editor en adelante. Biblioteca con filtro por tipo: corregir crédito, licencia y texto alternativo, y borrar una imagen sin uso (el editor, solo las suyas). Se sube desde el formulario de lugar |
| Zonas | `/{city}/zonas` | Admin |
| Equipo | `/{city}/equipo` | Admin |
| Estadísticas | `/{city}/estadisticas` | Admin. Sprint 7 |
| Bitácora | `/{city}/bitacora` | Admin |
| Ajustes de ciudad | `/{city}/ajustes` | Admin |
| Ciudades | `/plataforma/ciudades` | Superadmin |
| Categorías | `/plataforma/categorias` | Superadmin |

El panel habla con la API desde el navegador, con la cookie de sesión y el token CSRF (`src/lib/api.ts`). Cada pantalla se muestra solo a quien le toca: sin sesión se va a `/ingresar`; con contraseña pero sin código, a `/ingresar/verificar`, que la primera vez muestra el QR para configurar la app autenticadora; una cuenta sin rol de editor o admin ve "Tu cuenta no tiene acceso al panel". Quien tiene una sola ciudad salta el selector y entra directo a ella. Una ciudad que no existe se ve igual que una en la que no se tiene rol. Esto es comodidad: quien decide es la API. Cada pantalla del panel tiene estado de carga, de vacío y de error. El error dice qué pasó según el código de la API y ofrece la salida que sirve: volver a ingresar si se perdió la sesión, volver atrás si la respuesta no va a cambiar (por ejemplo, un lugar que no existe) y reintentar en lo demás.

Los formularios leen sus catálogos de `GET /v1/{city}/admin/catalogs`, que también responde en una ciudad en `draft` (D-058). Publicar con pendientes no llama a la API: muestra arriba del recuadro "No se puede publicar todavía: faltan N datos", desplaza la pantalla hasta la lista de pendientes y le pasa el foco.

### Qué debe lograr el admin

Un editor que no programa debe poder crear y publicar un lugar completo sin ayuda. Para eso:

- **Formulario de lugar en un solo flujo:** datos básicos, textos en español e inglés lado a lado, ubicación con un pin que se arrastra en el mapa (o latitud y longitud escritas, si el mapa no carga), fotos con crédito y licencia.
- **Traducción asistida (sprint 6):** un botón propone el texto en inglés a partir del español; el editor lo revisa y lo guarda. Nunca se publica una traducción sin que alguien la vea. Depende del proveedor de IA (D-039).
- **Guardado como borrador** en cualquier momento, aunque falten campos.
- **Lista de pendientes para publicar:** el botón "Publicar" muestra qué falta, con enlace a cada campo.
- **Vista previa** de la ficha tal como se verá en la web, en ambos idiomas.
- **Editor de ruta:** buscar lugares, agregarlos y reordenarlos arrastrando o con los botones de subir y bajar, que sirven con teclado; crear ahí mismo una parada que solo existe en la ruta; una nota por parada en español e inglés; el mapa une las paradas en orden con líneas rectas (D-056).
- **Cola de revisión de eventos:** aprobar, corregir o rechazar con un clic, viendo la fuente original al lado.
- **Confirmación** antes de archivar o despublicar.
- **Mensajes claros** al guardar y al fallar. Nada de errores técnicos crudos.

### Formulario de lugar

`/{city}/lugares/nuevo` muestra el formulario vacío; el primer "Guardar borrador" crea el lugar con solo el nombre en español y lleva a `/{city}/lugares/{id}`, donde se retoma. Las fotos se agregan después de ese primer guardado: se eligen de la biblioteca de la ciudad o se suben con crédito, licencia y tipo, y la primera queda de portada. La lista "Falta para publicar" se calcula con lo que hay en pantalla, guardado o no, con la misma regla de la API, y cada pendiente enlaza a su campo. "Publicar" guarda primero y luego publica; con pendientes, lleva a la lista en vez de llamar a la API. La vista previa muestra la ficha en los dos idiomas con lo que hay en pantalla. El mapa de MapLibre no necesita token; las coordenadas también se pueden escribir a mano. Sin `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` las fotos se ven como un recuadro con su crédito.

### Tablero

Muestra lo que pide acción: eventos por revisar, borradores sin terminar, lugares sin foto real y las fichas más vistas de la semana. Desde el sprint 3 muestra los borradores y los lugares y escapadas sin foto real, de `GET /dashboard`; los eventos llegan en el sprint 6 y las más vistas en el sprint 7 (D-055). Las paradas que solo existen en una ruta se editan en `/{city}/lugares/{id}` y no salen en las listas de lugares ni de escapadas (D-053).
