# Prompts para construir AndaVibe

Copia y pega cada prompt en Claude, en el escritorio, con la carpeta del repo abierta. Están en orden de uso.

Hay atajos: los prompts 2, 4, 5 y 6 también existen como comandos del repo en `.claude/commands/`. Si tu versión los reconoce, escribe `/sprint 1`, `/cierre 1`, `/seguridad` o `/plano`. Si no aparecen, pega el prompt y funciona igual.

## Antes del primer prompt

Esto lo haces tú, una sola vez:

1. Crea un repositorio vacío y privado en GitHub llamado `andavibe`.
2. Clónalo en tu computador.
3. Descomprime este paquete dentro de la carpeta, de modo que `CLAUDE.md` quede en la raíz.
4. Haz el primer commit: `docs: add project blueprint`.
5. Abre esa carpeta en Claude.

Así el plano queda en el historial antes que cualquier línea de código.

---

## 1. Arranque del proyecto (sprint 0)

Úsalo una sola vez, para empezar.

```
Vas a construir AndaVibe desde cero en este repositorio. Todavía no hay código, solo el plano.

Antes de escribir nada:
1. Lee CLAUDE.md completo.
2. Lee docs/00-vision-y-alcance.md, docs/01-arquitectura.md, docs/02-modelo-de-datos.md y docs/06-convenciones.md.
3. Lee el Sprint 0 en docs/09-backlog.md.

Después, sin escribir código todavía, respóndeme con:
- Un resumen de máximo 10 líneas de lo que entendiste del proyecto y del sprint 0.
- El plan del sprint 0: tareas en orden, con los archivos y carpetas que vas a crear en cada una.
- Cualquier contradicción o vacío que hayas encontrado en los documentos.
- Las dudas que necesitas que yo resuelva antes de empezar.

Reglas para todo el trabajo:
- El plano manda. Si algo falta o está mal en docs/, para y pregúntame. No improvises.
- No construyas nada que no esté en el sprint 0.
- Trabaja una tarea a la vez y haz commits pequeños con mensaje convencional en inglés.
- Estoy en Windows con PowerShell; ten en cuenta la sección "Entorno local" de CLAUDE.md.

Espera mi visto bueno al plan antes de crear el primer archivo.
```

---

## 2. Iniciar un sprint

Cambia `N` por el número del sprint. Atajo: `/sprint N`.

```
Vamos a trabajar el Sprint N de AndaVibe.

1. Lee CLAUDE.md.
2. Lee el Sprint N en docs/09-backlog.md y todos los documentos que aparecen en su "Lee antes".
3. Revisa el estado real del repo: qué existe, si lint, tipos y pruebas pasan, y si quedó algo pendiente del sprint anterior.

Sin escribir código todavía, respóndeme con:
- Estado del repo en pocas líneas, incluyendo cualquier pendiente del sprint anterior.
- Plan del sprint: tareas en orden, archivos que vas a crear o tocar, y qué prueba demuestra cada criterio de aceptación.
- Diferencias que encuentres entre el plano y lo que hay construido.
- Dudas que necesitas que resuelva.

Si hay criterios del sprint anterior sin cumplir, dímelo primero: no empezamos este sprint hasta cerrarlos.

Espera mi visto bueno antes de empezar.
```

---

## 3. Retomar un sprint en una sesión nueva

Para cuando cierras y vuelves otro día a mitad de sprint.

```
Estamos a mitad del Sprint N de AndaVibe. Retoma donde quedamos.

1. Lee CLAUDE.md y el Sprint N en docs/09-backlog.md.
2. Revisa el historial reciente de git y el estado del repo.
3. Corre lint, tipos y pruebas.

Dime en pocas líneas: qué tareas del sprint ya están hechas, cuál está a medias, cuáles faltan y si algo está roto. Luego propón con cuál seguimos y espera mi confirmación.
```

---

## 4. Cerrar un sprint

Atajo: `/cierre N`.

```
Vamos a cerrar el Sprint N de AndaVibe. No escribas funciones nuevas; esto es verificación.

1. Corre lint, tipos y todas las pruebas. Muéstrame el resultado real.
2. Recorre cada criterio de aceptación del Sprint N en docs/09-backlog.md. Para cada uno dime: cumple o no cumple, y la evidencia (la prueba que lo demuestra o el comando que lo verifica). No marques nada como cumplido sin haberlo comprobado.
3. Haz la "Rutina de cierre de sprint" de docs/07-seguridad.md.
4. Revisa que docs/ refleje lo que quedó construido. Lista cualquier diferencia.
5. Busca desorden: TODO, console.log, código muerto, archivos fuera de la estructura de docs/06-convenciones.md, textos fijos sin traducir, dependencias sin anotar en docs/decisiones.md.
6. Confirma que el último CI de la rama del sprint (`sprint-N`) en GitHub está en verde y corresponde a su último commit (`gh run list --branch <rama> --limit 1`). Esa rama es la que se integra en el PR único del sprint (D-061). Sin CI en verde no se abre el PR: `main` no tiene protección automática (D-025).

Entrégame un reporte con:
- Criterios cumplidos y no cumplidos.
- Estado del CI: run, commit y resultado.
- Estado de los controles de seguridad que aplican.
- Lista de arreglos pendientes, del más al menos importante.

No arregles nada todavía. Primero el reporte; yo decido qué se corrige antes de pasar al siguiente sprint.
```

---

## 5. Revisión de seguridad

Úsalo cuando quieras, y siempre antes de un despliegue. Atajo: `/seguridad`.

```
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

Entrégame una tabla con los hallazgos ordenados por gravedad y una propuesta de arreglo para cada uno. Espera mi decisión antes de corregir.
```

---

## 6. Cambiar el plano

Cuando quieras agregar, quitar o cambiar algo que ya está definido. Atajo: `/plano`.

```
Quiero cambiar algo del plano de AndaVibe:

[describe aquí el cambio]

Antes de tocar código:
1. Dime qué documentos de docs/ se ven afectados y qué partes exactas.
2. Dime qué código ya construido tendría que cambiar.
3. Señala riesgos: tenants, permisos, seguridad, caché, idiomas y alcance del sprint.
4. Si hay más de una forma de hacerlo, dame las opciones con su costo y recomienda una.

Cuando yo apruebe:
- Actualiza primero los documentos.
- Anota la decisión en docs/decisiones.md con el siguiente número.
- Solo después cambia el código, con sus pruebas.
```

---

## 7. Cuando algo se desordena

Si sientes que el código se está saliendo del plano.

```
Para. Siento que el trabajo se está desordenando. No escribas código.

1. Relee CLAUDE.md y docs/06-convenciones.md.
2. Compara el repo con el plano y lista todo lo que no coincide: archivos fuera de su carpeta, lógica en la capa equivocada, cosas construidas que no están en ningún sprint, documentos desactualizados, reglas de CLAUDE.md que no se están cumpliendo.
3. Para cada punto, propón: corregir el código o corregir el plano.

Entrégame la lista ordenada por importancia y espera mi decisión.
```

---

## 8. Redactar la ficha de un lugar

Para avanzar el contenido. Funciona en cualquier conversación; no necesita el repo.

```
Ayúdame a redactar la ficha de un lugar para AndaVibe Cali, siguiendo docs/10-contenido.md.

Lugar: [nombre]
Mis notas: [lo que sabes: cómo llegar, horario, costo, qué tiene de especial, cuándo ir, qué tener en cuenta]

Entrégame cada campo de la ficha en español y en inglés:
nombre, resumen (máximo 160 caracteres), por qué ir, cómo llegar, horario, costo, mejor momento y tip de seguridad.

Reglas:
- Voz informal, caleña y directa en español. Inglés claro y natural.
- No inventes datos. Si mis notas no dicen el horario o el costo, deja el campo vacío y dime qué me falta averiguar.
- Sin exagerar ni adornar.
```

---

## Ritmo recomendado

| Momento | Prompt |
| --- | --- |
| Una vez, al empezar | 1 |
| Inicio de cada sprint, del 1 al 7 | 2 |
| Cada vez que vuelves a mitad de sprint | 3 |
| Final de cada sprint | 4 |
| Antes de cada despliegue | 5 |
| Cuando cambia una idea | 6 |
| Cuando algo huele mal | 7 |
| Mientras levantas contenido | 8 |

La regla que evita repetir lo de la versión anterior: **primero el plan, después el código, y al final verificar contra el plano.** Los prompts 2 y 4 son los que la hacen cumplir.
