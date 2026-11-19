---
description: Retoma AndaVibe tras días sin trabajar, gastando pocos tokens. Uso: /retomar
---

Retomamos. Lee lo mínimo; sigue "Lectura económica" de CLAUDE.md.

1. `.claude/estado.md` (nota comprimida de `/pausa`). Si existe, es la verdad: no releas lo que resume.
2. Cambios desde la nota, sin abrir archivos, en una sola orden:
   `git status -sb; git log --oneline -10; git diff --stat <commit>..HEAD | tail -15`
3. Solo lo que diga `leer:` de la nota, por sección. Sin nota: solo el sprint activo de `docs/09-backlog.md`.
   Para ubicar secciones: `grep -n '^##' docs/NN-*.md`.
4. Decisiones: solo las nuevas (`grep -n '^## D-' docs/decisiones.md | head -5`).
5. Nada de lint, tipos, pruebas ni otros docs salvo que la nota o el diff lo pidan.

Responde en el mismo formato comprimido de la nota, máximo 6 líneas:

```
rama: ... | S3 | curso: ...
cambió: ...
→ ...
?: ...
```

Espera instrucciones.
