---
description: Cierra un sprint de AndaVibe verificando criterios y seguridad. Uso: /cierre 1
---

Vamos a cerrar el Sprint $ARGUMENTS de AndaVibe. No escribas funciones nuevas; esto es verificación.

1. Corre lint, tipos y todas las pruebas. Muestra el resultado real.
2. Recorre cada criterio de aceptación del Sprint $ARGUMENTS en docs/09-backlog.md. Para cada uno: cumple o no cumple, y la evidencia (la prueba que lo demuestra o el comando que lo verifica). No marques nada como cumplido sin haberlo comprobado.
3. Haz la "Rutina de cierre de sprint" de docs/07-seguridad.md.
4. Revisa que docs/ refleje lo que quedó construido. Lista cualquier diferencia.
5. Busca desorden: TODO, console.log, código muerto, archivos fuera de la estructura de docs/06-convenciones.md, textos fijos sin traducir, dependencias sin anotar en docs/decisiones.md.
6. Confirma que el último CI de la rama del sprint (`sprint-N`) en GitHub está en verde y corresponde a su último commit (`gh run list --branch <rama> --limit 1`). Esa rama es la que se integra en el PR único del sprint (D-061). Sin CI en verde no se abre el PR: `main` no tiene protección automática (D-025).

Entrega un reporte con:

- Criterios cumplidos y no cumplidos.
- Estado del CI: run, commit y resultado.
- Estado de los controles de seguridad que aplican.
- Lista de arreglos pendientes, del más al menos importante.

No arregles nada todavía. Primero el reporte.
