# 05. Roles y permisos

La autorización se decide siempre en la API. El cliente solo oculta lo que el usuario no puede hacer, para comodidad; nunca es el control.

## Roles

| Rol | Alcance | Quién es |
| --- | --- | --- |
| Visitante | Público | Cualquiera, sin cuenta |
| Usuario | Global | Tiene cuenta; guarda favoritos y "ya fui" |
| Editor | Una ciudad | Crea y mantiene contenido |
| Admin | Una ciudad | Curador líder de la ciudad; maneja equipo y ajustes |
| Superadmin | Toda la plataforma | El dueño; crea ciudades y categorías |
| Negocio | Una ciudad | Fase 3. Existe en el modelo, sin permisos activos |
| Guía | Una ciudad | Fase 3. Existe en el modelo, sin permisos activos |

- Editor, admin, negocio y guía se guardan en `memberships`, por usuario y ciudad. Un editor de Cali no edita otra ciudad.
- Superadmin es una marca en `users` (`is_superadmin`). Puede actuar en cualquier ciudad con permisos de admin.
- Admin, editor y superadmin entran con doble factor obligatorio.

## Matriz

Sí: permitido. Propio: solo lo suyo. Vacío: no permitido.

### Contenido público

| Acción | Visitante | Usuario | Editor | Admin | Superadmin |
| --- | --- | --- | --- | --- | --- |
| Ver contenido publicado | Sí | Sí | Sí | Sí | Sí |
| Buscar y usar el mapa | Sí | Sí | Sí | Sí | Sí |
| Enviar un evento por el formulario | Sí | Sí | Sí | Sí | Sí |
| Guardar favoritos y "ya fui" | | Propio | Propio | Propio | Propio |
| Editar o eliminar su cuenta | | Propio | Propio | Propio | Propio |

### Lugares, escapadas y rutas

| Acción | Editor | Admin | Superadmin |
| --- | --- | --- | --- |
| Ver borradores y archivados | Sí | Sí | Sí |
| Crear y editar | Sí | Sí | Sí |
| Publicar y despublicar | Sí | Sí | Sí |
| Archivar | Sí | Sí | Sí |
| Borrar definitivamente | | | Sí |

### Agenda

| Acción | Editor | Admin | Superadmin |
| --- | --- | --- | --- |
| Crear y editar eventos | Sí | Sí | Sí |
| Aprobar o rechazar la cola | Sí | Sí | Sí |
| Pegar contenido para extraer | Sí | Sí | Sí |
| Administrar fuentes de agenda | | Sí | Sí |

### Medios

| Acción | Editor | Admin | Superadmin |
| --- | --- | --- | --- |
| Subir imágenes | Sí | Sí | Sí |
| Editar crédito, licencia y texto alternativo | Sí | Sí | Sí |
| Borrar una imagen sin uso | Propio | Sí | Sí |

### Ciudad

| Acción | Editor | Admin | Superadmin |
| --- | --- | --- | --- |
| Ver el tablero | Sí | Sí | Sí |
| Administrar zonas | | Sí | Sí |
| Invitar, cambiar rol y quitar miembros | | Sí | Sí |
| Ver estadísticas | | Sí | Sí |
| Ver la bitácora | | Sí | Sí |
| Cambiar ajustes de la ciudad | | Sí | Sí |

### Plataforma

| Acción | Superadmin |
| --- | --- |
| Crear, pausar y editar ciudades | Sí |
| Administrar categorías globales | Sí |
| Ver la bitácora global | Sí |
| Dar o quitar la marca de superadmin | Solo directo en la base, nunca por la API |

## Reglas

1. **Un admin no puede darse más permisos.** No puede crear superadmins ni cambiar su propio rol.
2. **Un admin no puede quitar al último admin** de una ciudad.
3. **Cada verificación tiene dos partes:** que el rol permita la acción y que el recurso pertenezca a la ciudad de la ruta. La segunda la refuerza RLS.
4. **"Propio" se verifica contra el usuario de la sesión**, nunca contra un identificador que venga en la petición.
5. **Toda acción de escritura del admin queda en la bitácora:** quién, qué, sobre qué y cuándo.
6. **Los permisos viven en un solo archivo** de `packages/shared` (`permissions.ts`), como una tabla de rol por acción. La API lo aplica; el admin lo usa para ocultar botones. Esta matriz y ese archivo deben coincidir, y una prueba lo verifica.

## Pruebas obligatorias

Por cada endpoint de escritura hay una prueba que confirma que:

- Sin sesión responde 401.
- Con un rol insuficiente responde 403.
- Con el rol correcto pero sobre un recurso de otra ciudad responde 404.
- Con el rol correcto en su ciudad funciona.
