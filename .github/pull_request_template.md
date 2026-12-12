## Qué cambia / What changes

<!-- Resumen corto. Enlaza el issue: Closes #123 -->

## Por qué / Why

## Cómo lo probé / How I tested it

<!-- Pruebas nuevas, recorridos de Playwright, capturas de pantalla para cambios visuales. -->

## Lista / Checklist

- [ ] `pnpm lint`, `pnpm typecheck` y `pnpm test` pasan.
- [ ] Tiene pruebas para la regla o el endpoint nuevo.
- [ ] Respeta tenants: tabla de ciudad con `tenant_id` y RLS, consultas dentro de `withTenant()`.
- [ ] Todo texto visible está en español e inglés (archivos de mensajes o `*_translations`).
- [ ] Toda entrada nueva se valida con Zod en la API; la autorización se decide en la API.
- [ ] Sin secretos, `console.log`, `TODO` ni código muerto.
- [ ] Si cambia algo del plano, actualicé `docs/` y, si aplica, `docs/decisiones.md`.
- [ ] Sin dependencias nuevas, o están justificadas en `docs/decisiones.md`.
