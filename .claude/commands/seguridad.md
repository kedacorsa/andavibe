---
description: Revisa AndaVibe contra los controles de docs/07-seguridad.md, sin cambiar código
---

Haz una revisión de seguridad de AndaVibe contra docs/07-seguridad.md. Solo revisa; no cambies código.

Para cada uno de los 20 controles y los controles adicionales:

- Estado: en verde, en riesgo o no aplica todavía (según el sprint en que nace).
- Evidencia concreta: archivo, prueba o comando. Verifica de verdad, no asumas.
- Si está en riesgo: qué falta exactamente.

Revisa además:

- Que toda tabla con tenant_id tenga RLS forzado y prueba de aislamiento.
- Que todo endpoint tenga esquema de validación, permiso, tope de peticiones y pruebas 401, 403 y 404.
- Que no haya secretos en el repo ni en el historial de git.
- Que ningún valor secreto llegue al código del navegador.
- Que ninguna consulta a tablas de ciudad ocurra fuera de withTenant.

Entrega una tabla con los hallazgos ordenados por gravedad y una propuesta de arreglo para cada uno. Espera la decisión antes de corregir.
