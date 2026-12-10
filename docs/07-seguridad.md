# 07. Seguridad

Los 20 controles son la puerta de lanzamiento: no se publica hasta que todos estén en verde. No se dejan para el final; cada uno nace en el sprint indicado y se vuelve a revisar al cierre de cada sprint.

Dos puntos de la lista original vienen pensados para apps donde el navegador habla directo con la base. Aquí solo la API toca la base, así que el 3 y el 4 cambian de forma.

## Los 20 controles

| # | Control | Cómo se aplica en AndaVibe | Sprint | Cómo se verifica |
| --- | --- | --- | --- | --- |
| 1 | Ocultar claves API | Secretos solo en variables del servidor. Solo llevan `NEXT_PUBLIC_` los valores públicos por diseño. El token de Mapbox se restringe por dominio. Pendiente: el token de desarrollo no tiene restricción y la salida se decide en el sprint 7, tarea 13 | 0 | Buscar claves en el paquete compilado de `web` y `admin` |
| 2 | Eliminar secretos de git | `.env` ignorado desde el primer commit; escaneo de secretos con gitleaks en CI y antes de cada commit con lefthook. Los valores de `.env.example` solo valen contra `localhost` (D-016) | 0 | El escaneo corre sobre todo el historial sin hallazgos |
| 3 | Clave pública de base de datos | No hay clave de base en el navegador. La API usa `andavibe_app`, con permisos mínimos y distinto del rol de migraciones | 0 | `andavibe_app` no puede crear tablas ni saltarse RLS |
| 4 | Activar RLS | RLS forzado con política por `tenant_id` en toda tabla de ciudad | 0 | Prueba de aislamiento y prueba que falla si una tabla con `tenant_id` no tiene RLS |
| 5 | Cifrar datos sensibles | Se guarda lo mínimo: nombre y correo. Tráfico por HTTPS, disco y respaldos cifrados, secreto de doble factor cifrado en la aplicación con AES-256-GCM y la llave `TOTP_ENCRYPTION_KEY` (D-037) | 1, 2 y 7 | Revisión de columnas; confirmar cifrado en el proveedor |
| 6 | Autenticación en el servidor | Cada ruta de admin y cada escritura valida la sesión en la API | 1 | Prueba 401 sin sesión en cada endpoint protegido |
| 7 | Restringir acceso a registros | Se verifican rol, ciudad y dueño en cada consulta. Favoritos y visitas tienen además política por usuario | 1 | Pruebas 403 y 404 de `05-permisos.md` |
| 8 | Bloquear manipulación de campos | Esquema de entrada por rol; `tenantId`, `status`, `role` e `isSuperadmin` nunca se aceptan desde un formulario | 1 | Prueba que envía esos campos y confirma que se ignoran o rechazan |
| 9 | Proteger cookies de sesión | Cookie `httpOnly`, `Secure`, `SameSite=Lax`; token CSRF y validación de `Origin` en escrituras | 1 | Inspección de la cookie; prueba de escritura sin token |
| 10 | Hashear contraseñas | Argon2id. Entrada con Google para manejar menos contraseñas | 1 | Revisión de la tabla: ningún valor legible |
| 11 | Limitar intentos de inicio | Tope por IP y por cuenta, con espera creciente | 1 | Prueba que supera el tope y recibe 429 |
| 12 | Protección contra bots | Captcha invisible en registro, recuperación y "Publica tu evento" | 5 y 6 | Envío sin captcha válido es rechazado |
| 13 | Monitorear consultas | Registro de consultas lentas y alertas de error | 7 | Una consulta lenta provocada aparece en el registro |
| 14 | Validar entradas | Un esquema Zod por endpoint, compartido entre web y API; consultas siempre parametrizadas | 1 | Ningún endpoint sin esquema; prueba con entradas inválidas |
| 15 | Escapar contenido de usuarios | Nada de HTML crudo de usuarios u organizadores. Texto plano o formato limitado, limpiado antes de guardar | 1 y 6 | Enviar una etiqueta `script` en un evento y confirmar que no se ejecuta |
| 16 | Restringir subida de archivos | Solo roles con permiso; solo JPG, PNG y WebP; tope de 10 MB; subida firmada a Cloudinary en la carpeta de la ciudad; la API confirma formato y tamaño con Cloudinary antes de registrar (D-038) | 2 | Subir otro tipo o un archivo grande es rechazado |
| 17 | Limitar respuestas de la API | Paginación con máximo 50, solo campos del esquema de salida, tope de peticiones | 1 | Pedir `limit=1000` devuelve 50 |
| 18 | Cabeceras de seguridad | CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy` y `frame-ancestors`, en web, admin y API | 1, 2 y 4 | Revisión de cabeceras en cada app |
| 19 | Forzar HTTPS | Redirección y HSTS; el proveedor entrega el certificado | 7 | Una petición HTTP redirige a HTTPS |
| 20 | Escanear dependencias | Auditoría en CI y alertas automáticas del repo | 0 | CI falla ante una vulnerabilidad alta o crítica |

## Controles adicionales

| Control | Cómo | Sprint |
| --- | --- | --- |
| Doble factor para admin, editor y superadmin | Código temporal de aplicación autenticadora (TOTP, RFC 6238), con ventana de ±1 paso, comparación en tiempo constante, sin reutilizar códigos y con tope de intentos. Sin códigos de recuperación; el reinicio es un script con el rol de migraciones que queda en la bitácora global (D-037) | 2 |
| Bitácora de cambios | Quién cambió qué en el panel | 2 |
| Respaldos probados | Respaldo automático diario y una restauración de prueba completa | 7 |
| Contenido para IA tratado como dato | Lo que la IA lee para la agenda nunca se ejecuta como instrucción; nada se publica sin revisión humana | 6 |
| Privacidad | Política de tratamiento de datos antes de abrir el registro; se recoge lo mínimo; el usuario puede eliminar su cuenta | 5 |

Sobre privacidad: la política debe cumplir la ley colombiana de protección de datos (Ley 1581 de 2012). Conviene que la revise alguien que sepa del tema antes del lanzamiento.

## Rutina de cierre de sprint

1. Correr el escaneo de secretos y la auditoría de dependencias.
2. Revisar cada control cuyo sprint ya pasó: sigue en verde o se abrió una tarea.
3. Confirmar que todo endpoint nuevo tiene esquema, permiso, pruebas 401, 403 y 404, y tope de peticiones.
4. Confirmar que toda tabla nueva de ciudad tiene `tenant_id`, RLS forzado y prueba de aislamiento.
5. Anotar el resultado en el reporte de cierre.

## Lo que esto no reemplaza

Una lista no es una auditoría. Antes de abrir el SaaS con pagos conviene una revisión externa.
