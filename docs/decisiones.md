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
| Versión de Node | Sprint 0 | D-013 |
| Proveedor de correo transaccional | Sprint 1 | |
| Herramienta de analítica web | Sprint 5 | |
| Proveedor y modelo de IA para la agenda | Sprint 6 | |
| Proveedor de PostgreSQL con PostGIS | Sprint 7 | |
