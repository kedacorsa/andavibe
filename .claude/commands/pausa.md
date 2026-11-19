---
description: Deja una nota comprimida para retomar AndaVibe otro día con /retomar. Uso: /pausa
---

Pausamos. Reemplaza `.claude/estado.md` con una nota comprimida: la lee otra sesión de Claude, no una persona. Objetivo: menos de 300 tokens.

Estilo:
- Telegráfico. Sin artículos, sin frases completas, sin cortesía, sin repetir lo que dicen los docs o git.
- Una línea por dato, `clave: valor`. Listas separadas por `;`.
- Rutas cortas desde la raíz, `archivo:línea` cuando sirva. Docs como `02§RLS` (número del doc + sección).
- Abreviaturas: `ok`, `falla`, `pend`, `→` (siguiente), `?` (duda), `S3` (sprint 3), `D49` (decisión).
- Omite cualquier línea vacía de contenido.

Plantilla exacta:

```
fecha: AAAA-MM-DD | commit: abc1234 | rama: feat/x | S3
hecho: ...; ...
curso: tarea — archivos — falta
→ paso1; paso2
leer: 03§Rutas; 02§routes
dec: D49 nueva; ? duda abierta
check: lint ok, typecheck ok, test falla api/x.test.ts (AAAA-MM-DD)
```

Luego confirma en una línea que servidores y contenedores quedaron apagados (CLAUDE.md).
