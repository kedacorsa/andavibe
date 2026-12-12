# Agregar una ciudad

Guía paso a paso para que AndaVibe sirva a una ciudad nueva: la tuya. Sirve en dos casos:

- **A. Ya hay una instalación de AndaVibe** y quieres sumar otra ciudad. No hace falta tocar código: lo hace el superadmin desde el panel. Ve a la sección 2.
- **B. Quieres montar tu propia instalación** para tu ciudad, con tu dominio y tu equipo. Empieza en la sección 1.

Una ciudad es un tenant: una fila en `tenants` con su slug, y todo su contenido lleva su `tenant_id`, aislado por RLS (`02-modelo-de-datos.md`). Las categorías son comunes a todas las ciudades; las zonas, los lugares, las rutas, las escapadas, el equipo y el tema son de cada una.

## 1. Montar tu instalación (caso B)

1. Haz fork del repositorio y córrelo en local siguiendo el [README](../README.md). Entra al panel en `http://localhost:3001` con el superadmin de desarrollo.
2. Explora Cali, la ciudad del seed: así ves cómo se ven una ficha completa, una ruta y una escapada antes de cargar las tuyas.
3. Decide el slug de tu ciudad (ver paso 2.1). Si tu instalación va a tener una sola ciudad, o una principal, cámbiala en `DEFAULT_CITY` de `apps/web/src/lib/config.ts`: es a donde la raíz `/` de la web redirige.
4. Para producción, sigue `01-arquitectura.md` (sección "Entornos") y `07-seguridad.md`: cada app con su `.env`, secretos aleatorios de al menos 32 caracteres, `MEDIA_TRANSPORT=cloudinary`, correo con `MAIL_TRANSPORT=resend`, llaves reales de Turnstile, y `CORS_ORIGINS`, `WEB_URL`, `ADMIN_URL` y `SESSION_COOKIE_DOMAIN` con tus dominios. Nunca cargues el seed en producción. La salida a producción del piloto, con sus entornos y el arranque de la API, es el sprint 7 de `09-backlog.md`; hasta entonces, trata esta parte como trabajo en curso.

Si cambias algo del código para tu ciudad que pueda servirle a otras, propónlo como PR: ese es el sentido del proyecto.

## 2. Crear la ciudad

### 2.1 Datos de la ciudad

El superadmin entra a **Plataforma → Ciudades** (`/plataforma/ciudades`) y llena:

| Campo | Regla | Ejemplo |
| --- | --- | --- |
| Slug | 2 a 40 caracteres, minúsculas, números y guiones; único y para siempre (no se puede cambiar). No puede ser un slug reservado (`RESERVED_CITY_SLUGS` en `packages/shared`), como `admin`, `auth`, `ingresar` o `plataforma` | `medellin`, `cartagena`, `quito` |
| Nombre | Hasta 100 caracteres | Medellín |
| Zona horaria | Nombre IANA; la usa la agenda para fechas y horas | `America/Bogota`, `America/Lima` |
| Centro del mapa | Latitud y longitud del punto donde abre el mapa | 6.2442, -75.5812 |
| Zoom | Entero de 1 a 20; 12 suele mostrar la ciudad completa | 12 |

La ciudad nace en estado `draft` (borrador), vacía, con los dos idiomas (español por defecto) y el tema Verde Pacífico. En borrador no aparece en la web ni en `GET /v1/tenants`, pero el equipo ya puede trabajar en el panel.

Sin panel, lo mismo se hace con `POST /v1/admin/tenants` (`03-api.md`, sección "Superadmin"), con una sesión de superadmin que pasó el doble factor.

### 2.2 Equipo

El superadmin actúa como admin en cualquier ciudad. Desde **Equipo** (`/{city}/equipo`) invita por correo a quien va a administrar la ciudad, con rol `admin`, y a los editores. Cada persona acepta la invitación y configura su doble factor la primera vez que entra. Qué puede hacer cada rol está en `05-permisos.md`.

### 2.3 Tema

En **Ajustes** (`/{city}/ajustes`) el admin ajusta los colores (primario, acento, oscuro, fondo y llamado a la acción), las tipografías de títulos y texto, el centro del mapa, el zoom y los idiomas. Elige colores con buen contraste entre texto y fondo: los recorridos de la web pasan cada página por axe. Usa fuentes que se puedan cargar en la web, como las de Google Fonts.

### 2.4 Zonas

En **Zonas** (`/{city}/zonas`) crea las zonas de la ciudad, con nombre en español y en inglés: centro, norte, sur, oeste, o los barrios o comunas que tenga sentido agrupar. La zona de un lugar no es obligatoria, pero sirve para filtrar, así que conviene crearlas antes que los lugares.

### 2.5 Categorías

Las categorías (miradores, museos, parques, comida...) son del catálogo común y solo las edita el superadmin en **Plataforma → Categorías**. Revisa que las que ya existen sirvan para tu ciudad. Si falta una, créala ahí: aparecerá en todas las ciudades.

## 3. Cargar el contenido

Antes de escribir, lee `10-contenido.md`: define qué lleva cada ficha, la voz, el largo de los textos y las reglas de las fotos. Las de Cali son el ejemplo.

1. **Lugares** (`/{city}/lugares`): nombre, resumen, por qué ir y cómo llegar en los dos idiomas, categoría, pin en el mapa y una foto real de portada son obligatorios; horario, costo, mejor momento, tip de seguridad y zona son opcionales. La lista "Falta para publicar" dice qué le falta a cada ficha; la API aplica la misma regla.
2. **Fotos**: se suben desde el formulario de lugar. Toda foto lleva crédito, licencia (`own`, `cc0`, `cc-by`, `cc-by-sa` o `permission`) y texto alternativo en los dos idiomas. Sin eso no se guarda. Usa fotos propias o con licencia libre, y guarda el permiso escrito cuando una foto es de otra persona.
3. **Rutas** (`/{city}/rutas`): elige paradas entre los lugares publicados, ordénalas arrastrando y escribe una nota por parada en los dos idiomas.
4. **Escapadas** (`/{city}/escapadas`): planes de un día fuera de la ciudad, con cómo llegar y cuánto tiempo toma.

Un punto de partida razonable: unos 30 lugares, 3 rutas y 5 escapadas, como el piloto de Cali.

## 4. Publicar la ciudad

1. Revisa cada ficha con la vista previa en los dos idiomas.
2. El superadmin cambia el estado de la ciudad a `active` en **Plataforma → Ciudades**. Desde ese momento aparece en la web en `/{locale}/{city}`, en la lista de ciudades y en su sitemap (`/sitemap/{city}-es.xml` y `-en.xml`).
3. Para retirarla un tiempo sin borrar nada, ponla en `paused`.

Cambiar el nombre o el estado invalida la caché de la web sola; no hay que reiniciar nada.

## 5. Datos de desarrollo para tu ciudad (opcional)

Si vas a desarrollar con tu ciudad en local en lugar de Cali, el seed vive en `packages/db/seeds`: `data/cali.ts` tiene la ciudad, unos lugares, una ruta y escapadas de muestra, y `seed.ts` los carga. Puedes agregar un archivo parecido para tu ciudad y cargarlo en `seed.ts`. Recuerda que el seed es solo de desarrollo y que sus fotos son imágenes de prueba de la nube `demo` de Cloudinary.

## Problemas comunes

| Síntoma | Causa |
| --- | --- |
| El slug responde 400 | Tiene mayúsculas, tildes o espacios, o está en `RESERVED_CITY_SLUGS` |
| El slug responde 409 | Ya existe una ciudad con ese slug, en cualquier estado |
| La ciudad no aparece en la web | Sigue en `draft` o `paused` |
| No puedo publicar un lugar | Mira la lista "Falta para publicar": casi siempre es un texto en inglés, la foto de portada o el pin |
| No puedo subir fotos | La API está con `MEDIA_TRANSPORT=memory`; configura Cloudinary en `apps/api/.env` |
| La raíz de la web lleva a Cali | Cambia `DEFAULT_CITY` en `apps/web/src/lib/config.ts` |
